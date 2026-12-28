import "server-only";
import { cookies } from "next/headers";
import { getLearnerViewer } from "./auth/dal";
import { createAdminClient } from "./supabase/admin";
import { createClient } from "./supabase/server";
import type { CreditBalance, Learner, Student } from "@/types/database";

/** Which learner (child) the account holder is looking at. */
export const STUDENT_COOKIE = "vt_student";
export const DEFAULT_ZONE = "Africa/Lagos";

export type TeacherInfo = {
  id: string;
  fullName: string;
  firstName: string;
  photoUrl: string | null;
  slug: string | null;
  isPublic: boolean;
  timezone: string;
  /** For the personalised learner pages: their banner, colour and what they teach. */
  bannerUrl: string | null;
  brandColor: string | null;
  subjects: string[];
  grades: string[];
};

export type StudentSummary = Student & {
  /** Their main bundle (most recently active teacher), if they have one. */
  balance: CreditBalance | null;
  teacher: TeacherInfo | null;
  creditsLeft: number;
  booked: number;
  used: number;
};

export type LearnerContext = {
  /** "child": a child signed in as themselves. They see only their own classes and chat, never payments. */
  viewer: "parent" | "child";
  /** The account holder (for a child, their parent). */
  learner: Learner;
  students: StudentSummary[];
  selected: StudentSummary | null;
  /** All class times on the learner pages use this zone. */
  zone: string;
  now: Date;
};

/** Everything the learner pages share. Reads cookies, so call it inside <Suspense>. */
export async function getLearnerContext(): Promise<LearnerContext> {
  const who = await getLearnerViewer();
  const { learner } = who;
  const supabase = await createClient();
  const now = new Date();
  const [{ data: students }, { data: balances }, { data: upcoming }, cookieStore] = await Promise.all([
    who.kind === "child"
      ? Promise.resolve({ data: [who.student] })
      : supabase.from("students").select("*").eq("learner_id", learner.id).order("created_at"),
    supabase.from("credit_balances").select("*").order("updated_at", { ascending: false }),
    supabase
      .from("bookings")
      .select("student_id, teacher_id")
      .eq("learner_id", learner.id)
      .eq("status", "booked")
      .gt("ends_at", now.toISOString()),
    cookies(),
  ]);

  const teacherIds = [...new Set((balances ?? []).map((b) => b.teacher_id))];
  const { data: teachers } = teacherIds.length
    ? await createAdminClient().from("teachers").select("id, full_name, photo_url, public_slug, is_public, timezone, banner_url, brand_color, subjects, grades").in("id", teacherIds)
    : { data: [] };
  const teacherById = new Map(
    (teachers ?? []).map((t) => [
      t.id,
      {
        id: t.id,
        fullName: t.full_name ?? "Your teacher",
        firstName: t.full_name?.trim().split(/\s+/)[0] ?? "your teacher",
        photoUrl: t.photo_url,
        slug: t.public_slug,
        isPublic: t.is_public,
        timezone: t.timezone,
        bannerUrl: t.banner_url,
        brandColor: t.brand_color,
        subjects: t.subjects,
        grades: t.grades,
      } satisfies TeacherInfo,
    ]),
  );

  const summaries: StudentSummary[] = (students ?? []).map((s) => {
    const mine = (balances ?? []).filter((b) => b.student_id === s.id && b.credits_purchased > 0);
    const balance = mine[0] ?? null;
    const booked = balance ? (upcoming ?? []).filter((u) => u.student_id === s.id && u.teacher_id === balance.teacher_id).length : 0;
    const creditsLeft = balance ? balance.credits_purchased - balance.credits_used : 0;
    return {
      ...s,
      balance,
      teacher: balance ? (teacherById.get(balance.teacher_id) ?? null) : null,
      creditsLeft,
      booked,
      used: balance ? Math.max(0, balance.credits_used - booked) : 0,
    };
  });

  const chosen = cookieStore.get(STUDENT_COOKIE)?.value;
  const selected = summaries.find((s) => s.id === chosen) ?? summaries.find((s) => s.balance) ?? summaries[0] ?? null;
  const zone = learner.timezone || selected?.teacher?.timezone || DEFAULT_ZONE;
  return { viewer: who.kind, learner, students: summaries, selected, zone, now };
}

/** "Lagos time (WAT)" */
export function zoneName(zone: string) {
  const city = (zone.split("/").pop() ?? zone).replaceAll("_", " ");
  let abbr = "";
  for (const locale of ["en-US", "en-NG", "en-GB"]) {
    try {
      const n = new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: "short" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value;
      if (n && !/^(GMT|UTC)[+\-−]/.test(n)) {
        abbr = n;
        break;
      }
    } catch {
      break;
    }
  }
  return abbr ? `${city} time (${abbr})` : `${city} time`;
}

/** "Grace" or "you" style helpers. */
export const possessive = (s: Pick<Student, "first_name" | "is_self">) => (s.is_self ? "Your" : `${s.first_name}'s`);
