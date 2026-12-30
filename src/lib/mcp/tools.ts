import type { McpServer } from "@modelcontextprotocol/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { clientForToken } from "./auth";
import { answersReleased, assignmentStatusLabel, matchStudent, mostMissed, scoreText, unreadByChat, type StudentRef } from "./rules";
import {
  addDays,
  formatDate,
  formatDateTime,
  naira,
  parseLocalDate,
  startOfDayInZone,
  todayInZone,
} from "./format";

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

type Teacher = {
  id: string;
  full_name: string | null;
  timezone: string;
  public_slug: string | null;
  is_public: boolean;
  accepts_requests: boolean;
  class_price_ngn: number | null;
};

export type TutorContext = { db: SupabaseClient; teacher: Teacher };

export type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

const text = (t: string): ToolResult => ({ content: [{ type: "text", text: t }] });
const fail = (t: string): ToolResult => ({ content: [{ type: "text", text: t }], isError: true });

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

/** Context for one tool call: a tutor-scoped DB client and the tutor's row. */
export async function forTutor(ctx: unknown): Promise<TutorContext | ToolResult> {
  const auth = (ctx as { http?: { authInfo?: { token?: string; extra?: { userId?: string } } } }).http?.authInfo;
  const token = auth?.token;
  const userId = auth?.extra?.userId;
  if (!token || !userId) return fail("Not signed in. Reconnect the Vikidemy Teachers connector.");

  const db = clientForToken(token);
  // By id: an admin can read other teachers' rows, so never rely on "the one row RLS lets me see".
  const { data, error } = await db
    .from("teachers")
    .select("id, full_name, timezone, public_slug, is_public, accepts_requests, class_price_ngn")
    .eq("id", userId)
    .maybeSingle();

  if (error) return fail(`Could not load your account: ${error.message}`);
  if (!data) return fail("This account isn't a Vikidemy Teachers tutor account.");
  return { db, teacher: data as Teacher };
}

const isResult = (x: unknown): x is ToolResult =>
  typeof x === "object" && x !== null && "content" in x;

/**
 * Tutors can't read the `students` table directly (RLS keeps it private to
 * the parent/learner), but every payment stores the student's name for the
 * tutor. Build a student_id -> name map from those.
 */
async function studentNames(db: SupabaseClient, teacherId: string): Promise<Map<string, string>> {
  const { data } = await db
    .from("payments")
    .select("student_id, student_name, created_at")
    .eq("teacher_id", teacherId)
    .not("student_id", "is", null)
    .order("created_at", { ascending: false });

  const names = new Map<string, string>();
  for (const row of data ?? []) {
    if (row.student_id && !names.has(row.student_id)) names.set(row.student_id, row.student_name);
  }
  return names;
}

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

/** "1 class credit", "8 class credits": the wording the Vikidemy Teachers app uses everywhere. */
function classCredits(n: number) {
  return `${n} ${n === 1 ? "class credit" : "class credits"}`;
}

export function registerTools(server: McpServer) {
  // 1. Schedule ---------------------------------------------------------------
  server.registerTool(
    "get_my_schedule",
    {
      title: "Get my class schedule",
      description:
        "List the tutor's booked classes for a date range, in the tutor's own timezone. " +
        "Defaults to the next 7 days starting today.",
      inputSchema: z.object({
        from: dateString.optional().describe("First day, YYYY-MM-DD. Defaults to today."),
        days: z.number().int().min(1).max(31).default(7).describe("How many days to include (1-31)."),
        include_cancelled: z.boolean().default(false),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ from, days, include_cancelled }, ctx) => {
      const c = await forTutor(ctx);
      if (isResult(c)) return c;
      const { db, teacher } = c;
      const tz = teacher.timezone;

      const today = todayInZone(tz);
      const start = from ? parseLocalDate(from, tz) : startOfDayInZone(today.y, today.m, today.d, tz);
      const end = addDays(start, days);

      let query = db
        .from("bookings")
        .select("id, student_id, starts_at, ends_at, status, cancelled_by, rescheduled_at")
        .eq("teacher_id", teacher.id)
        .gte("starts_at", start.toISOString())
        .lt("starts_at", end.toISOString())
        .order("starts_at");
      if (!include_cancelled) query = query.eq("status", "booked");

      const { data, error } = await query;
      if (error) return fail(`Could not load bookings: ${error.message}`);
      if (!data?.length) {
        return text(`No ${include_cancelled ? "" : "booked "}classes between ${formatDate(start.toISOString(), tz)} and ${formatDate(addDays(end, -1).toISOString(), tz)}.`);
      }

      const names = await studentNames(db, teacher.id);
      const lines = data.map((b) => {
        const who = names.get(b.student_id) ?? "Student";
        const flags = [
          b.status === "cancelled" ? `cancelled by ${b.cancelled_by ?? "unknown"}` : null,
          b.rescheduled_at ? "rescheduled" : null,
        ].filter(Boolean);
        return `- ${formatDateTime(b.starts_at, tz)}: ${who}${flags.length ? ` (${flags.join(", ")})` : ""} [booking ${b.id}]`;
      });

      return text(`${data.length} class(es), times in ${tz}:\n${lines.join("\n")}`);
    },
  );

  // 2. Students and credits -------------------------------------------------
  server.registerTool(
    "list_my_students",
    {
      title: "List my students and their class credits",
      description:
        "List the tutor's students with class credits bought, used and remaining, plus each " +
        "student's next booked class. Set only_running_low to see students with 1 or fewer class credits left.",
      inputSchema: z.object({
        only_running_low: z.boolean().default(false),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ only_running_low }, ctx) => {
      const c = await forTutor(ctx);
      if (isResult(c)) return c;
      const { db, teacher } = c;

      const [{ data: balances, error }, names, { data: upcoming }] = await Promise.all([
        db.from("credit_balances").select("student_id, credits_purchased, credits_used").eq("teacher_id", teacher.id),
        studentNames(db, teacher.id),
        db
          .from("bookings")
          .select("student_id, starts_at")
          .eq("teacher_id", teacher.id)
          .eq("status", "booked")
          .gte("starts_at", new Date().toISOString())
          .order("starts_at"),
      ]);
      if (error) return fail(`Could not load class credits: ${error.message}`);

      const nextClass = new Map<string, string>();
      for (const b of upcoming ?? []) if (!nextClass.has(b.student_id)) nextClass.set(b.student_id, b.starts_at);

      const rows = (balances ?? [])
        .map((b) => ({
          id: b.student_id as string,
          name: names.get(b.student_id) ?? "Student",
          bought: b.credits_purchased as number,
          used: b.credits_used as number,
          left: (b.credits_purchased as number) - (b.credits_used as number),
        }))
        .filter((r) => !only_running_low || r.left <= 1)
        .sort((a, b) => a.left - b.left);

      if (!rows.length) {
        return text(only_running_low ? "No students are running low on class credits." : "You don't have any students with class credits yet.");
      }

      const lines = rows.map((r) => {
        const next = nextClass.get(r.id);
        return `- ${r.name}: ${classCredits(r.left)} left (${r.used} used of ${r.bought})` +
          (next ? `; next class ${formatDateTime(next, teacher.timezone)}` : "; no class booked");
      });
      return text(`${rows.length} student(s):\n${lines.join("\n")}`);
    },
  );

  // 3. Earnings -------------------------------------------------------------
  server.registerTool(
    "get_earnings",
    {
      title: "Get my earnings",
      description:
        "Sum the tutor's share of successful payments for a date range (after Paystack and Vikidemy fees). " +
        "Defaults to the current calendar month. Live and test-mode payments are reported separately.",
      inputSchema: z.object({
        from: dateString.optional().describe("Start date, YYYY-MM-DD. Defaults to the 1st of this month."),
        to: dateString.optional().describe("End date inclusive, YYYY-MM-DD. Defaults to today."),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ from, to }, ctx) => {
      const c = await forTutor(ctx);
      if (isResult(c)) return c;
      const { db, teacher } = c;
      const tz = teacher.timezone;

      const today = todayInZone(tz);
      const start = from ? parseLocalDate(from, tz) : startOfDayInZone(today.y, today.m, 1, tz);
      const endExclusive = addDays(to ? parseLocalDate(to, tz) : startOfDayInZone(today.y, today.m, today.d, tz), 1);
      if (endExclusive <= start) return fail("`to` must be on or after `from`.");

      const { data, error } = await db
        .from("payments")
        .select("student_name, credits, amount_kobo, teacher_share_kobo, paystack_mode, paid_at")
        .eq("teacher_id", teacher.id)
        .eq("status", "success")
        .gte("paid_at", start.toISOString())
        .lt("paid_at", endExclusive.toISOString());
      if (error) return fail(`Could not load payments: ${error.message}`);

      const range = `${formatDate(start.toISOString(), tz)} to ${formatDate(addDays(endExclusive, -1).toISOString(), tz)}`;
      if (!data?.length) return text(`No successful payments from ${range}.`);

      const summarise = (mode: "live" | "test") => {
        const rows = data.filter((p) => p.paystack_mode === mode);
        if (!rows.length) return null;
        const share = rows.reduce((s, p) => s + p.teacher_share_kobo, 0);
        const paid = rows.reduce((s, p) => s + p.amount_kobo, 0);
        const credits = rows.reduce((s, p) => s + p.credits, 0);
        const byStudent = new Map<string, number>();
        for (const p of rows) byStudent.set(p.student_name, (byStudent.get(p.student_name) ?? 0) + p.teacher_share_kobo);
        const top = [...byStudent.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([name, kobo]) => `  - ${name}: ${naira(kobo)}`);
        return [
          `${mode === "live" ? "Live" : "Test mode (not real money)"}: you earned ${naira(share)} from ${rows.length} payment(s) ` +
            `(${credits} class credits; parents paid ${naira(paid)} in total).`,
          ...top,
        ].join("\n");
      };

      return text([`Earnings ${range}:`, summarise("live"), summarise("test")].filter(Boolean).join("\n\n"));
    },
  );

  // 4. Class requests -------------------------------------------------------
  server.registerTool(
    "list_class_requests",
    {
      title: "List class requests",
      description: "List class requests sent to the tutor from their public profile. Defaults to new (unanswered) requests.",
      inputSchema: z.object({
        status: z.enum(["new", "accepted", "declined", "all"]).default("new"),
        limit: z.number().int().min(1).max(50).default(20),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ status, limit }, ctx) => {
      const c = await forTutor(ctx);
      if (isResult(c)) return c;
      const { db, teacher } = c;

      let query = db
        .from("class_requests")
        .select("id, name, email, subject, level, message, status, created_at")
        .eq("teacher_id", teacher.id)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (status !== "all") query = query.eq("status", status);

      const { data, error } = await query;
      if (error) return fail(`Could not load requests: ${error.message}`);
      if (!data?.length) return text(status === "new" ? "No new class requests." : "No class requests found.");

      const lines = data.map((r) =>
        [
          `- ${r.name} <${r.email}>, ${formatDate(r.created_at, teacher.timezone)}, ${r.status} [request ${r.id}]`,
          r.subject || r.level ? `  Subject/level: ${[r.subject, r.level].filter(Boolean).join(", ")}` : null,
          r.message ? `  Message: ${r.message}` : null,
        ]
          .filter(Boolean)
          .join("\n"),
      );
      return text(lines.join("\n"));
    },
  );

  server.registerTool(
    "respond_to_class_request",
    {
      title: "Accept or decline a class request",
      description:
        "Mark a new class request as accepted or declined. Use the request id from list_class_requests. " +
        "Confirm with the tutor before calling. This only changes the request's status; " +
        "it does not email the requester or create a booking.",
      inputSchema: z.object({
        request_id: z.string().uuid(),
        decision: z.enum(["accepted", "declined"]),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ request_id, decision }, ctx) => {
      const c = await forTutor(ctx);
      if (isResult(c)) return c;
      const { db, teacher } = c;

      const { data, error } = await db
        .from("class_requests")
        .update({ status: decision })
        .eq("id", request_id)
        .eq("teacher_id", teacher.id)
        .eq("status", "new")
        .select("name, email")
        .maybeSingle();
      if (error) return fail(`Could not update the request: ${error.message}`);
      if (!data) return fail("No new request with that id. It may already have been answered.");

      const next =
        decision === "accepted"
          ? ` Next step: reply to ${data.email} with your booking link (get_booking_link).`
          : "";
      return text(`Marked ${data.name}'s request as ${decision}.${next}`);
    },
  );

  // 5. Reviews --------------------------------------------------------------
  server.registerTool(
    "get_my_reviews",
    {
      title: "Get my reviews and feedback",
      description:
        "Ratings, tags and written reviews learners left after classes, with the average rating. " +
        "Tags are private to the tutor; only reviews marked public appear on the profile.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(100).default(20),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ limit }, ctx) => {
      const c = await forTutor(ctx);
      if (isResult(c)) return c;
      const { db, teacher } = c;

      const { data, error } = await db
        .from("class_feedback")
        .select("rating, tags, review, reviewer_name, is_public, hidden_at, created_at")
        .eq("teacher_id", teacher.id)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) return fail(`Could not load feedback: ${error.message}`);
      if (!data?.length) return text("No feedback yet.");

      const avg = data.reduce((s, f) => s + f.rating, 0) / data.length;
      const tagCounts = new Map<string, number>();
      for (const f of data) for (const t of f.tags ?? []) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
      const tags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} (${n})`);

      const lines = data.map((f) => {
        const vis = f.hidden_at ? "hidden" : f.is_public ? "public" : "private";
        return `- ${"★".repeat(f.rating)}${"☆".repeat(5 - f.rating)} ${formatDate(f.created_at, teacher.timezone)}` +
          `${f.reviewer_name ? `, ${f.reviewer_name}` : ""} (${vis})${f.review ? `: "${f.review}"` : ""}`;
      });

      return text(
        [
          `Average ${avg.toFixed(1)}/5 across the last ${data.length} rating(s).`,
          tags.length ? `Most common tags: ${tags.join(", ")}` : null,
          lines.join("\n"),
        ]
          .filter(Boolean)
          .join("\n"),
      );
    },
  );

  // 6. Booking link ---------------------------------------------------------
  server.registerTool(
    "get_booking_link",
    {
      title: "Get my booking link and prices",
      description:
        "The tutor's public profile link, where parents book and pay through Vikidemy's normal checkout, " +
        "plus the current class price and bundle discounts. Use it when the tutor wants to send a parent a link.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (_args, ctx) => {
      const c = await forTutor(ctx);
      if (isResult(c)) return c;
      const { db, teacher } = c;

      if (!teacher.public_slug || !teacher.is_public) {
        return fail("Your profile isn't public yet. Publish it in Vikidemy Teachers first.");
      }
      const site = (process.env.NEXT_PUBLIC_APP_URL || "https://teachers.vikidemyhub.com").replace(/\/$/, "");
      const url = `${site}/t/${encodeURIComponent(teacher.public_slug)}`;

      const { data: bundles } = await db
        .from("teacher_bundles")
        .select("credits, discount_percent, enabled")
        .eq("teacher_id", teacher.id)
        .eq("enabled", true)
        .order("credits");

      const price = teacher.class_price_ngn;
      const lines = [`Booking link: ${url}`];
      if (price) {
        lines.push(`Price per class: ${naira(price * 100)} (1 class credit = 1 hour of class)`);
        for (const b of bundles ?? []) {
          const total = Math.round(price * b.credits * (1 - b.discount_percent / 100));
          lines.push(`- ${classCredits(b.credits)}: ${naira(total * 100)}${b.discount_percent ? ` (${b.discount_percent}% off)` : ""}`);
        }
      }
      if (!teacher.accepts_requests) lines.push("Note: your profile is set to not accept new class requests.");
      return text(lines.join("\n"));
    },
  );

  registerSchoolworkTools(server);
}

// ---------------------------------------------------------------------------
// Schoolwork, messages and per-student overview (read-only)
// ---------------------------------------------------------------------------

/**
 * The tutor's students (class credits with them, or paid them: the app's teacher-student rule), id -> name.
 * Names come from the students table (RLS: is_my_student), falling back to the name on a payment.
 */
export async function myStudents(db: SupabaseClient, teacherId: string): Promise<StudentRef[]> {
  const [{ data: balances }, { data: paid }] = await Promise.all([
    db.from("credit_balances").select("student_id").eq("teacher_id", teacherId),
    db.from("payments").select("student_id, student_name, created_at").eq("teacher_id", teacherId).eq("status", "success").order("created_at", { ascending: false }),
  ]);
  const fallback = new Map<string, string>();
  for (const p of paid ?? []) if (p.student_id && !fallback.has(p.student_id)) fallback.set(p.student_id, p.student_name);
  const ids = [...new Set([...(balances ?? []).map((b) => b.student_id as string), ...fallback.keys()])].filter(Boolean);
  if (!ids.length) return [];
  const { data: rows } = await db.from("students").select("id, first_name, last_name").in("id", ids);
  const names = new Map((rows ?? []).map((r) => [r.id as string, [r.first_name, r.last_name].filter(Boolean).join(" ")]));
  return ids.map((id) => ({ id, name: names.get(id) || fallback.get(id) || "Student" }));
}

type AssignmentRow = { id: string; title: string; due_at: string | null; score_out_of: number | null; created_at: string };
type RecipientRow = { assignment_id: string; student_id: string; status: string; handed_in_at: string | null; late: boolean; score: number | null; marked_at: string | null };

async function assignmentsWithCopies(db: SupabaseClient, teacherId: string, studentId?: string) {
  const { data: assignments, error } = await db
    .from("assignments")
    .select("id, title, due_at, score_out_of, created_at")
    .eq("teacher_id", teacherId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return { error: `Could not load assignments: ${error.message}` };
  const list = (assignments ?? []) as AssignmentRow[];
  if (!list.length) return { assignments: list, copies: [] as RecipientRow[] };
  let q = db
    .from("assignment_recipients")
    .select("assignment_id, student_id, status, handed_in_at, late, score, marked_at")
    .in("assignment_id", list.map((a) => a.id));
  if (studentId) q = q.eq("student_id", studentId);
  const { data: copies, error: e2 } = await q;
  if (e2) return { error: `Could not load assignments: ${e2.message}` };
  return { assignments: list, copies: (copies ?? []) as RecipientRow[] };
}

/** Resolves the optional `student` argument to one of the tutor's students. */
async function pickStudent(c: TutorContext, query: string | undefined, students?: StudentRef[]) {
  if (!query) return { student: undefined, students: students ?? (await myStudents(c.db, c.teacher.id)) };
  const all = students ?? (await myStudents(c.db, c.teacher.id));
  const m = matchStudent(all, query);
  if ("error" in m) return { error: m.error };
  return { student: m.student, students: all };
}

const studentArg = z.string().min(1).max(100).describe("A student's name (e.g. \"Grace\") or student id.");

/** Plain-text answers for the schoolwork tools; exported so the tests can call them directly. */
export const schoolwork = {
  async workToMark(c: TutorContext): Promise<ToolResult> {
    const { db, teacher } = c;
    const tz = teacher.timezone;
    const r = await assignmentsWithCopies(db, teacher.id);
    if ("error" in r) return fail(r.error as string);
    if (!r.assignments.length) return text("You haven't set any assignments yet.");
    const students = await myStudents(db, teacher.id);
    const name = (id: string) => students.find((s) => s.id === id)?.name ?? "Student";
    const byId = new Map(r.assignments.map((a) => [a.id, a]));
    const toMark = r.copies.filter((x) => x.status === "handed_in").sort((a, b) => ((a.handed_in_at ?? "") < (b.handed_in_at ?? "") ? -1 : 1));
    const waiting = r.copies.filter((x) => x.status === "set");
    const nowIso = new Date().toISOString();
    const overdue = waiting.filter((x) => {
      const due = byId.get(x.assignment_id)?.due_at;
      return due && due < nowIso;
    }).length;
    const lines = [
      toMark.length
        ? `${toMark.length} piece(s) of work to mark, oldest first:\n` +
          toMark
            .map((x) => `- ${name(x.student_id)}: "${byId.get(x.assignment_id)?.title}", handed in ${x.handed_in_at ? formatDateTime(x.handed_in_at, tz) : "(time unknown)"}${x.late ? " (late)" : ""}`)
            .join("\n")
        : "Nothing is waiting to be marked.",
      waiting.length
        ? `${waiting.length} not handed in yet${overdue ? ` (${overdue} past the due date)` : ""}.`
        : "Every assignment you set has been handed in.",
    ];
    return text(lines.join("\n\n"));
  },

  async listAssignments(c: TutorContext, args: { student?: string }): Promise<ToolResult> {
    const { db, teacher } = c;
    const tz = teacher.timezone;
    const p = await pickStudent(c, args.student);
    if ("error" in p) return fail(p.error as string);
    const r = await assignmentsWithCopies(db, teacher.id, p.student?.id);
    if ("error" in r) return fail(r.error as string);
    const name = (id: string) => p.students.find((s) => s.id === id)?.name ?? "Student";
    const blocks = r.assignments
      .map((a) => {
        const copies = r.copies.filter((x) => x.assignment_id === a.id);
        if (!copies.length) return null;
        const head = `- "${a.title}"${a.due_at ? `, due ${formatDateTime(a.due_at, tz)}` : ", no due date"}${a.score_out_of ? `, out of ${a.score_out_of}` : ""}`;
        const rows = copies.map((x) => {
          const score = x.status === "marked" ? scoreText(x.score, a.score_out_of) : null;
          return `  - ${name(x.student_id)}: ${assignmentStatusLabel(x.status, x.late)}${score ? `, score ${score}` : ""}`;
        });
        return [head, ...rows].join("\n");
      })
      .filter(Boolean);
    if (!blocks.length) return text(p.student ? `No assignments set for ${p.student.name}.` : "You haven't set any assignments yet.");
    return text(`${blocks.length} assignment(s)${p.student ? ` for ${p.student.name}` : ""}, newest first:\n${blocks.join("\n")}`);
  },

  async assessmentResults(c: TutorContext, args: { assessment?: string; student?: string }): Promise<ToolResult> {
    const { db, teacher } = c;
    const tz = teacher.timezone;
    const p = await pickStudent(c, args.student);
    if ("error" in p) return fail(p.error as string);
    const { data: all, error } = await db
      .from("assessments")
      .select("id, title, reveal, created_at")
      .eq("teacher_id", teacher.id)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) return fail(`Could not load assessments: ${error.message}`);
    const assessments = all ?? [];
    if (!assessments.length) return text("You haven't set any assessments yet.");
    const name = (id: string) => p.students.find((s) => s.id === id)?.name ?? "Student";

    let chosen = assessments;
    if (args.assessment) {
      const q = args.assessment.trim().toLowerCase();
      const byId = assessments.filter((a) => a.id === q);
      const exact = assessments.filter((a) => a.title.toLowerCase() === q);
      chosen = byId.length ? byId : exact.length ? exact : assessments.filter((a) => a.title.toLowerCase().includes(q));
      if (!chosen.length) return fail(`None of your assessments is called "${args.assessment}".`);
      if (chosen.length > 1) return fail(`More than one assessment matches: ${chosen.map((a) => `"${a.title}" [assessment ${a.id}]`).join(", ")}. Use the assessment id.`);
    } else if (!p.student) {
      // Neither given: a short list to choose from.
      const { data: copies } = await db.from("assessment_recipients").select("assessment_id, submitted_at").in("assessment_id", assessments.map((a) => a.id));
      const lines = assessments.map((a) => {
        const cs = (copies ?? []).filter((x) => x.assessment_id === a.id);
        return `- "${a.title}": ${cs.filter((x) => x.submitted_at).length} of ${cs.length} submitted [assessment ${a.id}]`;
      });
      return text(`Your assessments (name one, or a student, for results):\n${lines.join("\n")}`);
    }

    let q = db
      .from("assessment_recipients")
      .select("assessment_id, student_id, started_at, submitted_at, answers, score, total, released_at, attempt")
      .in("assessment_id", chosen.map((a) => a.id));
    if (p.student) q = q.eq("student_id", p.student.id);
    const { data: copies, error: e2 } = await q;
    if (e2) return fail(`Could not load results: ${e2.message}`);

    const blocks: string[] = [];
    for (const a of chosen) {
      const cs = (copies ?? []).filter((x) => x.assessment_id === a.id);
      if (!cs.length) continue;
      const rows = cs.map((x) => {
        if (!x.submitted_at) return `  - ${name(x.student_id)}: ${x.started_at ? "started, not submitted yet" : "not started yet"}`;
        const released = answersReleased(a.reveal, x);
        return `  - ${name(x.student_id)}: ${x.score ?? "?"}/${x.total ?? "?"}, submitted ${formatDateTime(x.submitted_at, tz)}${(x.attempt ?? 1) > 1 ? ` (attempt ${x.attempt})` : ""}; answers ${released ? "released" : "not released yet"}`;
      });
      const block = [`- "${a.title}"`, ...rows];
      if (!p.student) {
        const { data: questions } = await db.from("assessment_questions").select("position, text, correct_index, marks").eq("assessment_id", a.id).order("position");
        const missed = mostMissed(
          (questions ?? []).map((qq) => ({ position: qq.position, text: qq.text, correct: qq.correct_index, marks: qq.marks })),
          cs.map((x) => ({ answers: x.answers as Record<string, number> | null, submitted_at: x.submitted_at })),
        );
        if (missed.length) {
          block.push(`  Most missed: ${missed.map((m) => `Q${m.position} "${m.text.length > 60 ? `${m.text.slice(0, 60)}…` : m.text}" (${m.missed} of ${m.of} wrong)`).join("; ")}`);
        }
      }
      blocks.push(block.join("\n"));
    }
    if (!blocks.length) return text(p.student ? `${p.student.name} hasn't been set any of these assessments.` : "Nobody has been set this assessment yet.");
    return text(blocks.join("\n"));
  },

  async unreadMessages(c: TutorContext): Promise<ToolResult> {
    const { db, teacher } = c;
    const { data: chats, error } = await db.from("conversations").select("id, student_name").eq("teacher_id", teacher.id);
    if (error) return fail(`Could not load chats: ${error.message}`);
    if (!chats?.length) return text("You don't have any chats yet.");
    const ids = chats.map((x) => x.id);
    const { data: reads } = await db.from("message_reads").select("conversation_id, last_read_at").eq("user_id", teacher.id).in("conversation_id", ids);
    const lastRead = new Map((reads ?? []).map((r) => [r.conversation_id as string, r.last_read_at as string]));
    // Only messages newer than the oldest "last read" can be unread (chats never read: all of them).
    const oldest = ids.every((id) => lastRead.has(id)) ? [...lastRead.values()].sort()[0] : null;
    let q = db
      .from("messages")
      .select("conversation_id, sender_user_id, sender_role, body, attachment_name, created_at")
      .in("conversation_id", ids)
      .neq("sender_role", "system")
      .order("created_at", { ascending: false })
      .limit(2000);
    if (oldest) q = q.gt("created_at", oldest);
    const { data: messages, error: e2 } = await q;
    if (e2) return fail(`Could not load messages: ${e2.message}`);
    const unread = unreadByChat(messages ?? [], lastRead, teacher.id);
    if (!unread.length) return text("No unread messages.");
    const who = new Map(chats.map((x) => [x.id, x.student_name as string]));
    const lines = unread.map((u) => `- ${who.get(u.conversationId) ?? "Student"}: ${u.count} unread, latest ${formatDateTime(u.at, teacher.timezone)}: "${u.preview}"`);
    return text(`${unread.length} chat(s) with unread messages:\n${lines.join("\n")}`);
  },

  async studentOverview(c: TutorContext, args: { student: string }): Promise<ToolResult> {
    const { db, teacher } = c;
    const tz = teacher.timezone;
    const p = await pickStudent(c, args.student);
    if ("error" in p) return fail(p.error as string);
    const s = p.student as StudentRef;
    const nowIso = new Date().toISOString();

    const [{ data: balance }, { data: upcoming }, { data: past }, work, { data: chat }] = await Promise.all([
      db.from("credit_balances").select("credits_purchased, credits_used").eq("teacher_id", teacher.id).eq("student_id", s.id).maybeSingle(),
      db.from("bookings").select("starts_at").eq("teacher_id", teacher.id).eq("student_id", s.id).eq("status", "booked").gt("ends_at", nowIso).order("starts_at"),
      db.from("bookings").select("starts_at").eq("teacher_id", teacher.id).eq("student_id", s.id).eq("status", "booked").lte("ends_at", nowIso).order("starts_at", { ascending: false }).limit(1),
      assignmentsWithCopies(db, teacher.id, s.id),
      db.from("conversations").select("id").eq("teacher_id", teacher.id).eq("student_id", s.id).maybeSingle(),
    ]);

    const purchased = balance?.credits_purchased ?? 0;
    const used = balance?.credits_used ?? 0;
    const booked = upcoming?.length ?? 0;
    const toBook = Math.max(0, purchased - used);
    const lines = [`${s.name}:`, `- Class credits: ${classCredits(toBook)} to book, ${booked} booked`];
    lines.push(`- Next class: ${upcoming?.[0] ? formatDateTime(upcoming[0].starts_at, tz) : "none booked"}`);
    lines.push(`- Last class: ${past?.[0] ? formatDateTime(past[0].starts_at, tz) : "none yet"}`);

    if (!("error" in work)) {
      const byId = new Map(work.assignments.map((a) => [a.id, a]));
      const notIn = work.copies.filter((x) => x.status === "set");
      const toMark = work.copies.filter((x) => x.status === "handed_in");
      const parts = [
        notIn.length ? `${notIn.length} not handed in (${notIn.map((x) => `"${byId.get(x.assignment_id)?.title}"`).join(", ")})` : null,
        toMark.length ? `${toMark.length} handed in, waiting for you to mark` : null,
      ].filter(Boolean);
      lines.push(`- Assignments: ${parts.length ? parts.join("; ") : "nothing outstanding"}`);
    }

    const { data: mine } = await db.from("assessments").select("id, title").eq("teacher_id", teacher.id);
    if (mine?.length) {
      const { data: latest } = await db
        .from("assessment_recipients")
        .select("assessment_id, score, total, submitted_at")
        .in("assessment_id", mine.map((a) => a.id))
        .eq("student_id", s.id)
        .not("submitted_at", "is", null)
        .order("submitted_at", { ascending: false })
        .limit(1);
      const l = latest?.[0];
      lines.push(`- Latest assessment: ${l ? `"${mine.find((a) => a.id === l.assessment_id)?.title}" ${l.score}/${l.total}, ${formatDate(l.submitted_at as string, tz)}` : "none submitted yet"}`);
    } else lines.push("- Latest assessment: none set");

    if (chat?.id) {
      const [{ data: read }, { data: msgs }] = await Promise.all([
        db.from("message_reads").select("last_read_at").eq("conversation_id", chat.id).eq("user_id", teacher.id).maybeSingle(),
        db.from("messages").select("conversation_id, sender_user_id, sender_role, body, attachment_name, created_at").eq("conversation_id", chat.id).neq("sender_role", "system").order("created_at", { ascending: false }).limit(500),
      ]);
      const u = unreadByChat(msgs ?? [], new Map(read?.last_read_at ? [[chat.id, read.last_read_at]] : []), teacher.id);
      lines.push(`- Unread messages: ${u[0]?.count ?? 0}`);
    } else lines.push("- Unread messages: no chat yet");

    return text(lines.join("\n"));
  },
};

function registerSchoolworkTools(server: McpServer) {
  const ro = { readOnlyHint: true, openWorldHint: false } as const;
  const run =
    <A,>(fn: (c: TutorContext, args: A) => Promise<ToolResult>) =>
    async (args: A, ctx: unknown) => {
      const c = await forTutor(ctx);
      if (isResult(c)) return c;
      return fn(c, args);
    };

  server.registerTool(
    "get_work_to_mark",
    {
      title: "Get work to mark",
      description: "Assignments students have handed in that are waiting to be marked (student, title, when handed in, late or not), and how many aren't handed in yet.",
      inputSchema: z.object({}),
      annotations: ro,
    },
    run(async (c) => schoolwork.workToMark(c)),
  );

  server.registerTool(
    "list_assignments",
    {
      title: "List assignments",
      description: "The tutor's assignments with each student's status (set, handed in, marked), the due date and score. Optionally for one student.",
      inputSchema: z.object({ student: studentArg.optional() }),
      annotations: ro,
    },
    run((c, args: { student?: string }) => schoolwork.listAssignments(c, args)),
  );

  server.registerTool(
    "get_assessment_results",
    {
      title: "Get assessment (quiz) results",
      description:
        "Results of the tutor's multiple-choice assessments: each student's score out of the total, when they submitted, " +
        "whether answers have been released, and which questions most students got wrong. Name an assessment, a student, or both; " +
        "with neither, lists the assessments.",
      inputSchema: z.object({
        assessment: z.string().min(1).max(200).optional().describe("Assessment title (or part of it) or assessment id."),
        student: studentArg.optional(),
      }),
      annotations: ro,
    },
    run((c, args: { assessment?: string; student?: string }) => schoolwork.assessmentResults(c, args)),
  );

  server.registerTool(
    "get_unread_messages",
    {
      title: "Get unread messages",
      description: "Chats with messages the tutor hasn't read: the student's name, how many are unread, and the start of the latest one.",
      inputSchema: z.object({}),
      annotations: ro,
    },
    run(async (c) => schoolwork.unreadMessages(c)),
  );

  server.registerTool(
    "get_student_overview",
    {
      title: "Get a student overview",
      description:
        "One student at a glance: class credits to book and booked, next and last class, assignments outstanding, " +
        "latest assessment score and unread messages.",
      inputSchema: z.object({ student: studentArg }),
      annotations: ro,
    },
    run((c, args: { student: string }) => schoolwork.studentOverview(c, args)),
  );
}

export const MCP_INSTRUCTIONS =
  "Tools for a tutor on Vikidemy Teachers: their class schedule, students and class credits, earnings, class requests, " +
  "reviews and booking link, plus schoolwork and messages: work to mark (get_work_to_mark), assignments (list_assignments), " +
  "quiz results (get_assessment_results), unread messages (get_unread_messages) and a one-student summary (get_student_overview). " +
  "Times are in the tutor's own time zone and money is in naira. Everything is read-only except respond_to_class_request: " +
  "ask the tutor before accepting or declining a class request. These tools can't send messages, mark work or change scores.";
