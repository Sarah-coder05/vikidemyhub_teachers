import "server-only";
import { subjectLine, subjectsFor } from "./bookings";
import { escapeHtml, sendEmail } from "./email";
import { shouldWarnRunningLow } from "./learner-rules";
import { trialEmailDue, type TrialEmail } from "./trial";
import { naira } from "./pricing";
import { loadTeacherOffer } from "./offers";
import { classesIcs } from "./classroom-rules";
import { classTime, clock } from "./slots";
import { createAdminClient } from "./supabase/admin";
import type { Booking } from "@/types/database";

// Class emails for learners (parents) and teachers. Best effort: a failed email never undoes a change.
// Learner emails respect the switches in /learn/settings; booking confirmations and changes are always sent.

const SITE = process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ? process.env.NEXT_PUBLIC_APP_URL : "https://teachers.vikidemyhub.com";

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

function layout(body: string, footer: { reply?: string; settingsHref: string; note?: string }) {
  // Learner emails show just the Vikidemy Hub mark; teacher emails keep the full wordmark.
  const forLearner = footer.settingsHref === LEARNER_SETTINGS;
  return `<!doctype html><html><body style="margin:0;background:#f3f4f6;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;color:#101828">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:552px;background:#ffffff;border-radius:16px">
<tr><td style="padding:24px 32px;border-bottom:1px solid #e5e7eb">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
${forLearner ? `    <td><img src="${SITE}/email/logo-mark.png" alt="Vikidemy Hub" width="34" height="29" style="display:block"></td>` : `    <td style="padding-right:10px"><img src="${SITE}/email/logo-mark.png" alt="" width="44" height="37" style="display:block"></td>
    <td style="line-height:1.15"><span style="font-size:15px;font-weight:600;color:#101828">Vikidemy Hub</span><br><span style="font-size:11px;font-weight:700;letter-spacing:1.2px;color:#11809f">TEACHERS</span></td>`}
  </tr></table>
</td></tr>
<tr><td style="padding:28px 32px 32px">${body}</td></tr></table>
<p style="margin:18px 0 0;font-size:12px;line-height:1.7;color:#4a5565;text-align:center">${forLearner ? "Classes run on Vikidemy Hub" : "Vikidemy Hub Teachers"}${footer.reply ? `<br>${footer.reply}` : ""}${footer.note ? `<br>${footer.note}` : ""}<br><a href="${footer.settingsHref}" style="color:#4a5565">Email settings</a></p>
</td></tr></table></body></html>`;
}

const hi = (name: string | null | undefined) => `<p style="margin:0 0 6px;font-size:15px;color:#4a5565">Hi ${first(name)},</p>`;
const h1 = (html: string) => `<h1 style="margin:0 0 10px;font-size:26px;line-height:1.25;font-weight:500;color:#101828">${html}</h1>`;
const para = (html: string, extra = "") => `<p style="margin:0 0 18px;font-size:16px;line-height:1.6;color:#4a5565;${extra}">${html}</p>`;
const small = (html: string) => `<p style="margin:18px 0 0;font-size:14px;line-height:1.6;color:#4a5565">${html}</p>`;
const button = (href: string, label: string) =>
  `<a href="${href}" style="display:block;background:#11809f;color:#ffffff;text-align:center;text-decoration:none;font-weight:600;font-size:16px;padding:15px 20px;border-radius:12px;margin:4px 0 20px">${label}</a>`;
const secondary = (href: string, label: string) =>
  `<a href="${href}" style="display:block;border:1px solid #d1d5dc;color:#101828;text-align:center;text-decoration:none;font-weight:600;font-size:15px;padding:13px 20px;border-radius:12px;margin:0 0 4px">${label}</a>`;
const box = (rows: [string, string][]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border-radius:12px;padding:8px 18px;margin:0 0 18px">${rows
    .map(
      ([a, b]) =>
        `<tr><td style="padding:8px 0;font-size:15px;font-weight:600;color:#101828;border-bottom:1px solid #eef0f3">${a}</td><td align="right" style="padding:8px 0;font-size:15px;color:#4a5565;border-bottom:1px solid #eef0f3">${b}</td></tr>`,
    )
    .join("")}</table>`;

const first = (name: string | null | undefined, fallback = "there") => escapeHtml(name?.trim().split(/\s+/)[0] || fallback);
const city = (zone: string) => (zone.split("/").pop() ?? zone).replaceAll("_", " ");
function zoneAbbr(zone: string) {
  for (const locale of ["en-US", "en-NG", "en-GB"]) {
    try {
      const n = new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: "short" }).formatToParts(new Date()).find((x) => x.type === "timeZoneName")?.value;
      if (n && !/^(GMT|UTC)[+\-−]/.test(n)) return n;
    } catch {
      return "";
    }
  }
  return "";
}
const zoneLong = (zone: string) => `${city(zone)} time${zoneAbbr(zone) ? ` (${zoneAbbr(zone)})` : ""}`;
const dayShort = (iso: string, zone: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: zone }).format(new Date(iso));
const weekday = (iso: string, zone: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: zone }).format(new Date(iso));
const span = (iso: string, zone: string) => `${clock(iso, zone)} – ${clock(new Date(Date.parse(iso) + 3_600_000).toISOString(), zone)}`;
const classRows = (starts: string[], zone: string): [string, string][] => starts.map((s) => [escapeHtml(dayShort(s, zone)), escapeHtml(span(s, zone))]);

/** "Tue 17, Mon 23 and Thu 26 Nov" */
function joinDays(starts: string[], zone: string) {
  const parts = starts.map((s) => dayShort(s, zone));
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

const LEARNER_SETTINGS = `${SITE}/learn/settings`;
const TEACHER_SETTINGS = `${SITE}/settings/profile`;
const TEACHER_NOTE = "You're getting this because you teach on Vikidemy Teachers.";

// ---------------------------------------------------------------------------
// Who's involved
// ---------------------------------------------------------------------------

export type ClassPeople = {
  teacher: { id: string; email: string; full_name: string | null; timezone: string; public_slug: string | null; is_public: boolean };
  learner: {
    id: string;
    email: string;
    full_name: string | null;
    timezone: string | null;
    email_day_before: boolean;
    email_hour_before: boolean;
    email_running_low: boolean;
  };
  student: { id: string; first_name: string; last_name: string | null; is_self: boolean };
};

export async function classPeople(b: Pick<Booking, "teacher_id" | "learner_id" | "student_id">): Promise<ClassPeople | null> {
  const admin = createAdminClient();
  const [{ data: teacher }, { data: learner }, { data: student }] = await Promise.all([
    admin.from("teachers").select("id, email, full_name, timezone, public_slug, is_public").eq("id", b.teacher_id).maybeSingle(),
    admin
      .from("learners")
      .select("id, email, full_name, timezone, email_day_before, email_hour_before, email_running_low")
      .eq("id", b.learner_id)
      .maybeSingle(),
    admin.from("students").select("id, first_name, last_name, is_self").eq("id", b.student_id).maybeSingle(),
  ]);
  if (!teacher || !learner || !student) return null;
  return { teacher, learner, student };
}

/** Class credits left (not yet booked), upcoming booked classes, and the class credits bought, for one learner with one teacher. */
export async function creditCounts(studentId: string, teacherId: string) {
  const admin = createAdminClient();
  const [{ data: bal }, { data: upcoming }] = await Promise.all([
    admin.from("credit_balances").select("*").eq("student_id", studentId).eq("teacher_id", teacherId).maybeSingle(),
    admin
      .from("bookings")
      .select("starts_at")
      .eq("student_id", studentId)
      .eq("teacher_id", teacherId)
      .eq("status", "booked")
      .gt("starts_at", new Date().toISOString())
      .order("starts_at"),
  ]);
  return {
    creditsLeft: bal ? bal.credits_purchased - bal.credits_used : 0,
    booked: upcoming?.length ?? 0,
    upcoming: (upcoming ?? []).map((u) => u.starts_at),
    purchased: bal?.credits_purchased ?? 0,
    warnedAtPurchased: bal?.low_warned_at_purchased ?? null,
  };
}

const learnerZone = (p: ClassPeople) => p.learner.timezone || p.teacher.timezone;
const name = (p: ClassPeople) => escapeHtml(p.student.first_name);
const whose = (p: ClassPeople) => (p.student.is_self ? "your" : `${name(p)}'s`);
const Whose = (p: ClassPeople) => (p.student.is_self ? "Your" : `${name(p)}'s`);
const teacherFirst = (p: ClassPeople) => first(p.teacher.full_name, "your teacher");
const replyLine = (p: ClassPeople) => `Questions about your classes? Reply to reach ${teacherFirst(p)}.`;
const learnerFooter = (p: ClassPeople) => ({ reply: replyLine(p), settingsHref: LEARNER_SETTINGS });
const teacherFooter = { settingsHref: TEACHER_SETTINGS, note: TEACHER_NOTE };
const classes = (n: number) => `${n} ${n === 1 ? "class" : "classes"}`;
const credits = (n: number) => (n === 0 ? "no class credits" : `${n} ${n === 1 ? "class credit" : "class credits"}`);

// ---------------------------------------------------------------------------
// Booked
// ---------------------------------------------------------------------------

/** One email to each side per booking action (not one per class). */
export async function emailClassesBooked(p: ClassPeople, starts: string[], bookingIds: string[]) {
  const subjects = await subjectsFor(p.student.id, p.teacher.id);
  const subject = subjectLine(subjects);
  const counts = await creditCounts(p.student.id, p.teacher.id);
  const lz = learnerZone(p);
  const { data: lastPayment } = await createAdminClient()
    .from("payments")
    .select("credits, paid_at")
    .eq("student_id", p.student.id)
    .eq("teacher_id", p.teacher.id)
    .eq("status", "success")
    .order("paid_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const payer = first(p.learner.full_name, "A parent");
  const studentFull = escapeHtml([p.student.first_name, p.student.last_name].filter(Boolean).join(" "));
  const ics = `${SITE}/learn/calendar?ids=${bookingIds.join(",")}`;
  // The same classes as a calendar file attached to each email, so adding them needs no login.
  const { data: booked } = bookingIds.length
    ? await createAdminClient().from("bookings").select("id, starts_at, ends_at").in("id", bookingIds).order("starts_at")
    : { data: [] };
  const calendarFile = (title: string, path: (id: string) => string) =>
    booked?.length
      ? [
          {
            filename: booked.length === 1 ? "vikidemy-class.ics" : "vikidemy-classes.ics",
            contentType: "text/calendar; charset=utf-8; method=PUBLISH",
            content: classesIcs(booked.map((b) => ({ id: b.id, startsAt: b.starts_at, endsAt: b.ends_at, title, url: `${SITE}${path(b.id)}` }))),
          },
        ]
      : undefined;
  const teacherFirst = p.teacher.full_name?.split(" ")[0] ?? "your teacher";

  await Promise.all([
    sendEmail({
      to: p.learner.email,
      replyTo: p.teacher.email,
      attachments: calendarFile(`${subject || "Class"} with ${teacherFirst}`, (id) => `/learn/class/${id}`),
      subject: `${classes(starts.length)} booked for ${p.student.is_self ? "you" : p.student.first_name}`,
      html: layout(
        `${hi(p.learner.full_name)}${h1(`${classes(starts.length)} booked for ${p.student.is_self ? "you" : name(p)}`)}${para(
          `${subject ? `${escapeHtml(subject)} with ` : "With "}${escapeHtml(p.teacher.full_name ?? "your teacher")}. Times are in ${escapeHtml(zoneLong(lz))}.`,
        )}${button(`${SITE}/learn/classes`, `See ${whose(p)} classes`)}${box(classRows(starts, lz))}${secondary(ics, "Add to my calendar")}${small(
          `${p.student.is_self ? "You have" : `${name(p)} has`} ${credits(counts.creditsLeft)} left. We'll remind you the day before and 1 hour before each class. Need to change one? Cancel 24 hours or more ahead and you get the class credit back. Between 1 and 24 hours you can only move it.`,
        )}`,
        learnerFooter(p),
      ),
    }),
    sendEmail({
      to: p.teacher.email,
      attachments: calendarFile(`${subject || "Class"} with ${p.student.first_name}`, (id) => `/classroom/${id}`),
      subject: `${p.learner.full_name?.split(" ")[0] ?? p.student.first_name} booked ${classes(starts.length)} for ${p.student.first_name}`,
      html: layout(
        `${hi(p.teacher.full_name)}${h1(p.student.is_self ? `${name(p)} booked ${classes(starts.length)}` : `${payer} booked ${classes(starts.length)} for ${name(p)}`)}${para(
          [studentFull, subject ? escapeHtml(subject) : "", lastPayment?.paid_at ? `bought ${lastPayment.credits} class credits on ${escapeHtml(dayShort(lastPayment.paid_at, p.teacher.timezone))}` : ""]
            .filter(Boolean)
            .join(" · ") + ".",
        )}${button(`${SITE}/schedule`, "Open my schedule")}${box(classRows(starts, p.teacher.timezone))}${small(
          `${name(p)} has ${credits(counts.creditsLeft)} left with you (1 class credit = 1 hour of class). You'll get an email whenever a class is booked, moved or cancelled. Times are in your time zone (${escapeHtml(city(p.teacher.timezone))}).`,
        )}`,
        teacherFooter,
      ),
    }),
  ]);
}

// ---------------------------------------------------------------------------
// Cancelled / moved
// ---------------------------------------------------------------------------

export async function emailClassCancelled(p: ClassPeople, startsAt: string, by: "learner" | "teacher", message: string | null) {
  const msg = message?.trim() ? escapeHtml(message.trim()) : "";
  if (by === "teacher") {
    const lz = learnerZone(p);
    const counts = await creditCounts(p.student.id, p.teacher.id);
    const subject = subjectLine(await subjectsFor(p.student.id, p.teacher.id));
    const others = counts.upcoming.filter((s) => s !== startsAt);
    await sendEmail({
      to: p.learner.email,
      replyTo: p.teacher.email,
      subject: `${p.teacher.full_name?.split(" ")[0] ?? "Your teacher"} cancelled ${weekday(startsAt, lz)}'s class`,
      html: layout(
        `${hi(p.learner.full_name)}${h1(`${teacherFirst(p)} cancelled ${escapeHtml(weekday(startsAt, lz))}'s class`)}${para(
          `${subject ? `${escapeHtml(subject)} for ` : "The class for "}${p.student.is_self ? "you" : name(p)}, ${escapeHtml(dayShort(startsAt, lz))} at ${escapeHtml(clock(startsAt, lz))} has been cancelled. ${p.student.is_self ? "You got" : `${name(p)} got`} the class credit back, so you haven't lost it.`,
        )}${button(`${SITE}/learn/book/${p.student.id}/${p.teacher.id}`, "Book another time")}${
          msg
            ? `<div style="background:#f9fafb;border-radius:12px;padding:14px 18px;margin:0 0 18px"><p style="margin:0 0 4px;font-size:13px;font-weight:600;color:#4a5565">Message from ${teacherFirst(p)}</p><p style="margin:0;font-size:15px;line-height:1.6;color:#101828">${msg}</p></div>`
            : ""
        }${box([[`${Whose(p)} class credits`, `${counts.creditsLeft} left · ${counts.booked} ${counts.booked === 1 ? "class" : "classes"} booked`]])}${
          others.length ? small(`${Whose(p)} other classes are still on: ${escapeHtml(joinDays(others, lz))}.`) : ""
        }`,
        learnerFooter(p),
      ),
    });
  } else {
    await sendEmail({
      to: p.teacher.email,
      subject: `${p.student.first_name} cancelled a class`,
      html: layout(
        `${hi(p.teacher.full_name)}${h1(`${name(p)} cancelled a class`)}${para(
          `The class on <strong>${escapeHtml(classTime(startsAt, p.teacher.timezone, { weekday: "long" }))}</strong> is cancelled and the time is free again. ${name(p)} got the class credit back.`,
        )}${
          msg ? `<div style="background:#f9fafb;border-radius:12px;padding:14px 18px;margin:0 0 18px"><p style="margin:0 0 4px;font-size:13px;font-weight:600;color:#4a5565">Their reason</p><p style="margin:0;font-size:15px;line-height:1.6">${msg}</p></div>` : ""
        }${button(`${SITE}/schedule`, "Open my schedule")}`,
        teacherFooter,
      ),
    });
  }
}

/**
 * The learner joined but the teacher never did: the class credit has come back (see the
 * return_credits_for_teacher_absences database function). One email to each side.
 */
export async function emailTeacherAbsent(p: ClassPeople, startsAt: string) {
  const lz = learnerZone(p);
  const counts = await creditCounts(p.student.id, p.teacher.id);
  await sendEmail({
    to: p.learner.email,
    replyTo: p.teacher.email,
    subject: `${p.teacher.full_name?.split(" ")[0] ?? "Your teacher"} didn't join ${weekday(startsAt, lz)}'s class: class credit returned`,
    html: layout(
      `${hi(p.learner.full_name)}${h1(`You've got the class credit back`)}${para(
        `${teacherFirst(p)} didn't join the class on ${escapeHtml(dayShort(startsAt, lz))} at ${escapeHtml(clock(startsAt, lz))}, so ${p.student.is_self ? "you get" : `${name(p)} gets`} the class credit back to book another time. We're sorry about the wasted time.`,
      )}${button(`${SITE}/learn/book/${p.student.id}/${p.teacher.id}`, "Book another time")}${box([
        [`${Whose(p)} class credits`, `${counts.creditsLeft} left · ${counts.booked} ${counts.booked === 1 ? "class" : "classes"} booked`],
      ])}`,
      learnerFooter(p),
    ),
  });
  await sendEmail({
    to: p.teacher.email,
    subject: `You missed ${p.student.first_name}'s class: the class credit went back`,
    html: layout(
      `${hi(p.teacher.full_name)}${h1(`You missed ${name(p)}'s class`)}${para(
        `${name(p)} joined the class on <strong>${escapeHtml(classTime(startsAt, p.teacher.timezone, { weekday: "long" }))}</strong>, but you didn't. Under the class rules, ${name(p)} got the class credit back to book another time.`,
      )}${para(`If something went wrong, a quick message to the family helps. If you can't make a class, cancel it ahead of time from your schedule.`)}${button(`${SITE}/schedule`, "Open my schedule")}`,
      teacherFooter,
    ),
  });
}

export async function emailClassMoved(p: ClassPeople, from: string, to: string, by: "learner" | "teacher", reason?: string | null) {
  const why = reason?.trim() ? escapeHtml(reason.trim()) : "";
  if (by === "teacher") {
    const lz = learnerZone(p);
    await sendEmail({
      to: p.learner.email,
      replyTo: p.teacher.email,
      subject: `${p.student.is_self ? "Your" : `${p.student.first_name}'s`} class has a new time`,
      html: layout(
        `${hi(p.learner.full_name)}${h1(`${Whose(p)} class has a new time`)}${para(
          `${escapeHtml(p.teacher.full_name ?? "Your teacher")} moved the class from ${escapeHtml(classTime(from, lz))} to <strong>${escapeHtml(
            classTime(to, lz, { weekday: "long" }),
          )}</strong>. Times are in ${escapeHtml(zoneLong(lz))}.`,
        )}${button(`${SITE}/learn/classes`, `See ${whose(p)} classes`)}${small("If the new time doesn't work, you can move it from your classes up to 1 hour before.")}`,
        learnerFooter(p),
      ),
    });
  } else {
    await sendEmail({
      to: p.teacher.email,
      subject: `${p.student.first_name} moved a class`,
      html: layout(
        `${hi(p.teacher.full_name)}${h1(`${name(p)} moved a class`)}${para(
          `From ${escapeHtml(classTime(from, p.teacher.timezone))} to <strong>${escapeHtml(classTime(to, p.teacher.timezone, { weekday: "long" }))}</strong>.`,
        )}${why ? para(`Their reason: ${why}`) : ""}${button(`${SITE}/schedule`, "Open my schedule")}`,
        teacherFooter,
      ),
    });
  }
}

/** To the teacher when a parent moves unused class credits between their children. */
export async function emailClassesMovedToSibling(
  teacher: { email: string; full_name: string | null },
  payerName: string | null,
  fromName: string,
  toName: string,
  count: number,
) {
  await sendEmail({
    to: teacher.email,
    subject: `${count} ${count === 1 ? "class credit" : "class credits"} moved from ${fromName} to ${toName}`,
    html: layout(
      `${hi(teacher.full_name)}${h1(`${count} ${count === 1 ? "class credit" : "class credits"} moved from ${escapeHtml(fromName)} to ${escapeHtml(toName)}`)}${para(
        `${first(payerName, "A parent")} moved ${count} unused ${count === 1 ? "class credit" : "class credits"} from ${escapeHtml(fromName)} to ${escapeHtml(toName)}. Booked classes don't change.`,
      )}${button(`${SITE}/schedule`, "Open my schedule")}`,
      teacherFooter,
    ),
  });
}

// ---------------------------------------------------------------------------
// Reminders and running low (called every 10 minutes by the scheduler)
// ---------------------------------------------------------------------------

export async function emailHourBefore(p: ClassPeople, startsAt: string) {
  const subjects = subjectLine(await subjectsFor(p.student.id, p.teacher.id));
  const lz = learnerZone(p);
  const joinFrom = clock(new Date(Date.parse(startsAt) - 10 * 60_000).toISOString(), lz);
  const moveUntil = clock(new Date(Date.parse(startsAt) - 3_600_000).toISOString(), lz);
  const tasks: Promise<unknown>[] = [
    sendEmail({
      to: p.teacher.email,
      subject: `Reminder: class with ${p.student.first_name} at ${clock(startsAt, p.teacher.timezone)}`,
      html: layout(
        `${hi(p.teacher.full_name)}${h1(`Class with ${name(p)} in about an hour`)}${para(
          `${subjects ? `${escapeHtml(subjects)}, ` : ""}<strong>${escapeHtml(classTime(startsAt, p.teacher.timezone, { weekday: "long" }))}</strong>.`,
        )}${button(`${SITE}/schedule`, "Open my schedule")}`,
        teacherFooter,
      ),
    }),
  ];
  if (p.learner.email_hour_before) {
    tasks.push(
      sendEmail({
        to: p.learner.email,
        replyTo: p.teacher.email,
        subject: `${p.student.is_self ? "Your" : `${p.student.first_name}'s`} class starts in 1 hour`,
        html: layout(
          `${hi(p.learner.full_name)}${h1(`${Whose(p)} class starts in 1 hour`)}${para(
            `<strong>${subjects ? `${escapeHtml(subjects)} with ` : "With "}${escapeHtml(p.teacher.full_name ?? "your teacher")}</strong><br>Today, ${escapeHtml(
              dayShort(startsAt, lz),
            )} · ${escapeHtml(span(startsAt, lz))} (${escapeHtml(city(lz))})`,
          )}${button(`${SITE}/learn`, "Join class")}${para(`The Join button works from ${escapeHtml(joinFrom)}.`, "font-size:14px;margin-top:-10px")}<p style="margin:0 0 6px;font-size:15px;font-weight:600">Before the class</p><ul style="margin:0 0 16px;padding-left:20px;font-size:15px;line-height:1.7;color:#4a5565"><li>Use Chrome on a laptop or phone. No app to install.</li><li>Charge the device and find a quiet spot.</li><li>On mobile data? Turn on Save data in the class.</li></ul>${small(
            `It's too late to cancel this class, but you can still move it until ${escapeHtml(moveUntil)}.`,
          )}`,
          learnerFooter(p),
        ),
      }),
    );
  }
  await Promise.all(tasks);
}

export async function emailDayBefore(p: ClassPeople, startsAt: string) {
  if (!p.learner.email_day_before) return;
  const subjects = subjectLine(await subjectsFor(p.student.id, p.teacher.id));
  const lz = learnerZone(p);
  const moveUntil = clock(new Date(Date.parse(startsAt) - 3_600_000).toISOString(), lz);
  await sendEmail({
    to: p.learner.email,
    replyTo: p.teacher.email,
    subject: `Tomorrow: ${p.student.is_self ? "your" : `${p.student.first_name}'s`} class at ${clock(startsAt, lz)}`,
    html: layout(
      `${hi(p.learner.full_name)}${h1(`${Whose(p)} class is tomorrow`)}${para(
        `<strong>${subjects ? `${escapeHtml(subjects)} with ` : "With "}${escapeHtml(p.teacher.full_name ?? "your teacher")}</strong><br>${escapeHtml(
          weekday(startsAt, lz),
        )}, ${escapeHtml(dayShort(startsAt, lz))} · ${escapeHtml(span(startsAt, lz))} (${escapeHtml(city(lz))})`,
      )}${button(`${SITE}/learn/classes`, `See ${whose(p)} classes`)}${small(
        `Can't make it? It's too late to cancel, but you can move it until ${escapeHtml(moveUntil)} tomorrow. We'll send the Join link 1 hour before.`,
      )}`,
      learnerFooter(p),
    ),
  });
}

async function emailRunningLow(p: ClassPeople, left: number, lastClass: string | null) {
  const offer = p.teacher.public_slug && p.teacher.is_public ? await loadTeacherOffer(p.teacher.public_slug).catch(() => null) : null;
  const lz = learnerZone(p);
  const subjects = subjectLine(await subjectsFor(p.student.id, p.teacher.id));
  const buy = p.teacher.public_slug && p.teacher.is_public ? `${SITE}/t/${p.teacher.public_slug}/buy` : `${SITE}/learn`;
  const prices: [string, string][] =
    offer?.bundles.map((b) => [`${b.credits} class credits${b.discountPercent ? ` · ${b.discountPercent}% off` : ""}`, naira(b.totalNgn)] as [string, string]) ?? [];
  const who = p.student.is_self ? "You have" : `${name(p)} has`;
  const missWeek = `so ${p.student.is_self ? "you don't" : `${name(p)} doesn't`} miss a week.`;
  await sendEmail({
    to: p.learner.email,
    replyTo: p.teacher.email,
    subject: `${p.student.is_self ? "You have" : `${p.student.first_name} has`} ${credits(left)} left with ${p.teacher.full_name?.split(" ")[0] ?? "your teacher"}`,
    html: layout(
      `${hi(p.learner.full_name)}${h1(`${who} ${credits(left)} left with ${teacherFirst(p)}`)}${para(
        lastClass
          ? `${p.student.is_self ? "Your" : `${Whose(p)}`} last booked ${subjects ? `${escapeHtml(subjects)} ` : ""}class is ${escapeHtml(classTime(lastClass, lz, { weekday: "long" }))}. Buy more class credits now ${missWeek}`
          : `Buy more class credits now ${missWeek}`,
      )}${button(buy, "Buy more class credits")}${prices.length ? box(prices) : ""}${small(
        `1 class credit = 1 hour of class. Prices are set by ${teacherFirst(p)}. All payments for class credits are final and non-refundable. Class credits never expire while ${teacherFirst(p)}'s account is open.`,
      )}`,
      learnerFooter(p),
    ),
  });
}

/**
 * Every 10 minutes: 1-hour reminders, day-before reminders and running-low emails.
 * Each booking or bundle is marked before emailing, so two runs never send twice.
 */
export async function sendDueReminders(now = new Date()) {
  const admin = createAdminClient();
  const iso = (ms: number) => new Date(now.getTime() + ms).toISOString();
  const H = 3_600_000;

  // 1 hour before (classes starting within the next 70 minutes).
  const { data: hour } = await admin
    .from("bookings")
    .update({ reminder_sent_at: now.toISOString() })
    .eq("status", "booked")
    .is("reminder_sent_at", null)
    .gt("starts_at", now.toISOString())
    .lte("starts_at", iso(70 * 60_000))
    .select("*");

  // The day before (classes 20–24 hours away that were booked well before that).
  const { data: day } = await admin
    .from("bookings")
    .update({ day_before_sent_at: now.toISOString() })
    .eq("status", "booked")
    .is("day_before_sent_at", null)
    .gt("starts_at", iso(20 * H))
    .lte("starts_at", iso(24 * H))
    .lt("created_at", iso(-2 * H))
    .select("*");

  let sent = 0;
  for (const b of hour ?? []) {
    const p = await classPeople(b);
    if (p) await emailHourBefore(p, b.starts_at).then(() => sent++).catch((e) => console.warn("Hour reminder failed", b.id, e instanceof Error ? e.message : e));
  }
  for (const b of day ?? []) {
    const p = await classPeople(b);
    if (p) await emailDayBefore(p, b.starts_at).then(() => sent++).catch((e) => console.warn("Day reminder failed", b.id, e instanceof Error ? e.message : e));
  }

  // The learner joined but the teacher didn't: the class credit goes back (once per class, in the database).
  const { data: absent, error: absentError } = await admin.rpc("return_credits_for_teacher_absences");
  if (absentError) console.warn("Returning credits for missed classes failed", absentError.message);
  let returned = 0;
  for (const b of (absent ?? []) as Booking[]) {
    returned++;
    const p = await classPeople(b);
    if (p) await emailTeacherAbsent(p, b.starts_at).catch((e) => console.warn("Teacher-absent email failed", b.id, e instanceof Error ? e.message : e));
  }

  // Running low: 2 or fewer unbooked credits, once per purchase.
  const { data: balances } = await admin.from("credit_balances").select("*").gt("credits_purchased", 0);
  let low = 0;
  for (const bal of balances ?? []) {
    if (bal.low_warned_at_purchased === bal.credits_purchased) continue;
    const counts = await creditCounts(bal.student_id, bal.teacher_id);
    if (!shouldWarnRunningLow({ purchased: counts.purchased, creditsLeft: counts.creditsLeft, warnedAtPurchased: counts.warnedAtPurchased })) continue;
    // Claim it first (only if nobody else has), then email.
    const { data: claimed } = await admin
      .from("credit_balances")
      .update({ low_warned_at_purchased: bal.credits_purchased })
      .eq("student_id", bal.student_id)
      .eq("teacher_id", bal.teacher_id)
      .eq("credits_purchased", bal.credits_purchased)
      .or(`low_warned_at_purchased.is.null,low_warned_at_purchased.neq.${bal.credits_purchased}`)
      .select("student_id");
    if (!claimed?.length) continue;
    const { data: student } = await admin.from("students").select("learner_id").eq("id", bal.student_id).maybeSingle();
    if (!student) continue;
    const p = await classPeople({ teacher_id: bal.teacher_id, learner_id: student.learner_id, student_id: bal.student_id });
    if (!p || !p.learner.email_running_low) continue;
    await emailRunningLow(p, counts.creditsLeft, counts.upcoming[counts.upcoming.length - 1] ?? null)
      .then(() => low++)
      .catch((e) => console.warn("Running-low email failed", e instanceof Error ? e.message : e));
  }

  const freeMonth = await sendTrialEmails(now);
  return { hour: hour?.length ?? 0, day: day?.length ?? 0, sent, creditsReturned: returned, runningLow: low, freeMonth };
}

// ---------------------------------------------------------------------------
// Free month (see src/lib/trial.ts): 7 days before it ends, 1 day before, and when it ends
// ---------------------------------------------------------------------------

async function sendTrialEmails(now: Date) {
  const admin = createAdminClient();
  // Free months ending within the next 7 days or in the last 2 (a late run still sends the "ended" email).
  const { data: teachers } = await admin
    .from("teachers")
    .select("id, email, full_name, timezone, trial_started_at, trial_ends_at, trial_email_sent")
    .not("trial_ends_at", "is", null)
    .lte("trial_ends_at", new Date(now.getTime() + 7 * 86_400_000).toISOString())
    .gte("trial_ends_at", new Date(now.getTime() - 2 * 86_400_000).toISOString());
  let sent = 0;
  for (const t of teachers ?? []) {
    const due = trialEmailDue({ trialStartedAt: t.trial_started_at, trialEndsAt: t.trial_ends_at }, t.trial_email_sent, now);
    if (!due) continue;
    // Claim it first, so two runs never send the same email.
    let claim = admin.from("teachers").update({ trial_email_sent: due }).eq("id", t.id);
    claim = t.trial_email_sent ? claim.eq("trial_email_sent", t.trial_email_sent) : claim.is("trial_email_sent", null);
    const { data: claimed } = await claim.select("id");
    if (!claimed?.length) continue;
    await emailTrialReminder(t, due)
      .then(() => sent++)
      .catch((e) => console.warn("Free month email failed", t.id, e instanceof Error ? e.message : e));
  }
  return sent;
}

export async function emailTrialReminder(
  t: { email: string; full_name: string | null; timezone: string; trial_ends_at: string | null },
  which: TrialEmail,
) {
  const ends = t.trial_ends_at
    ? new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true, timeZone: t.timezone }).format(
        new Date(t.trial_ends_at),
      )
    : "";
  const copy = {
    "7d": {
      subject: "Your free month ends in 7 days",
      title: "7 days left of your free month",
      body: `Until ${escapeHtml(ends)} there's no Vikidemy fee: you keep everything from each payment except Paystack's charge. After that, Vikidemy's 5% applies to new payments, and learners can buy bundles of more than 8 class credits again.`,
    },
    "1d": {
      subject: "Your free month ends tomorrow",
      title: "Your free month ends tomorrow",
      body: `It ends ${escapeHtml(ends)}. Payments made before then still have no Vikidemy fee. From then on, Vikidemy's 5% applies to new payments, and learners can buy bundles of more than 8 class credits again.`,
    },
    ended: {
      subject: "Your free month has ended",
      title: "Your free month has ended",
      body: `From now on Vikidemy's 5% applies to new payments, and Paystack's charge still comes out of your side as before. Learners can now buy every bundle you offer, including bundles of more than 8 class credits. Payments made during your free month aren't affected.`,
    },
  }[which];
  await sendEmail({
    to: t.email,
    subject: copy.subject,
    html: layout(`${hi(t.full_name)}${h1(copy.title)}${para(copy.body)}${button(`${SITE}/earnings`, "See my earnings")}`, teacherFooter),
  });
}

/** To a teacher when a family deletes their account: which future classes were cancelled. */
export async function emailAccountClosed(teacherId: string, payerName: string | null, cancelled: { startsAt: string; name: string }[]) {
  if (!cancelled.length) return;
  const { data: t } = await createAdminClient().from("teachers").select("email, full_name, timezone").eq("id", teacherId).maybeSingle();
  if (!t) return;
  await sendEmail({
    to: t.email,
    subject: `${cancelled.length} ${cancelled.length === 1 ? "class" : "classes"} cancelled: a family closed their account`,
    html: layout(
      `${hi(t.full_name)}${h1("A family closed their account")}${para(
        `${first(payerName, "A parent")} deleted their Vikidemy account, so these classes are cancelled and the times are free again. Times are in your time zone (${escapeHtml(city(t.timezone))}).`,
      )}${box(cancelled.map((c) => [escapeHtml(c.name), escapeHtml(classTime(c.startsAt, t.timezone))]))}${button(`${SITE}/schedule`, "Open my schedule")}`,
      teacherFooter,
    ),
  });
}

// ---------------------------------------------------------------------------
// Chat outside class
// ---------------------------------------------------------------------------

/** "New message from Ngozi": the first 140 characters and a link to the chat (at most one per chat every 3 hours). */
export async function emailNewMessage(m: {
  to: string;
  toName: string | null;
  from: string;
  preview: string;
  href: string;
  audience: "teacher" | "learner" | "parent";
  /** Parents: whose chat it is ("Grace's chat with Ngozi"). */
  context?: string;
}) {
  const preview = m.preview.length > 140 ? `${m.preview.slice(0, 139).trimEnd()}…` : m.preview;
  const settingsHref = m.audience === "teacher" ? TEACHER_SETTINGS : LEARNER_SETTINGS;
  return sendEmail({
    to: m.to,
    subject: `New message from ${m.from}`,
    html: layout(
      `${hi(m.toName)}${h1(`New message from ${escapeHtml(m.from)}`)}${m.context ? para(escapeHtml(m.context)) : ""}<div style="background:#f9fafb;border-radius:12px;padding:14px 18px;margin:0 0 18px"><p style="margin:0;font-size:15px;line-height:1.6;color:#101828;white-space:pre-line">${escapeHtml(preview)}</p></div>${button(m.href, "Open the chat")}${small("Messages can't be edited or deleted once sent.")}`,
      m.audience === "teacher" ? teacherFooter : { settingsHref },
    ),
  });
}

/** Tells Vikidemy's admin that someone reported a chat. */
export async function emailChatReport(r: { to: string; reporter: string; role: string; reason: string; note: string | null; chat: string; href: string }) {
  return sendEmail({
    to: r.to,
    subject: `Chat reported: ${r.chat}`,
    html: layout(
      `${h1("A chat was reported")}${box([
        ["Chat", escapeHtml(r.chat)],
        ["Reported by", `${escapeHtml(r.reporter)} (${escapeHtml(r.role)})`],
        ["Reason", escapeHtml(r.reason)],
      ])}${r.note ? para(escapeHtml(r.note), "white-space:pre-line") : ""}${button(r.href, "Open the report")}`,
      teacherFooter,
    ),
  });
}

// ---------------------------------------------------------------------------
// Assignments, and the teacher's 7 AM summary
// ---------------------------------------------------------------------------

type SchoolworkTo = { to: string; toName: string | null; forChild: string | null };

/** "Ngozi set an assignment": the title, the due time and a link. */
export async function emailAssignmentSet(m: SchoolworkTo & { teacherFirst: string; title: string; due: string; href: string }) {
  const whose = m.forChild ? `${escapeHtml(m.forChild)} has` : "You have";
  return sendEmail({
    to: m.to,
    subject: `New assignment from ${m.teacherFirst}: ${m.title}`,
    html: layout(
      `${hi(m.toName)}${h1(`${whose} a new assignment`)}${box([
        ["Assignment", escapeHtml(m.title)],
        ["Due", escapeHtml(m.due)],
      ])}${button(m.href, "Open the assignment")}`,
      { settingsHref: LEARNER_SETTINGS },
    ),
  });
}

/** "Due tomorrow": only sent to students who haven't handed in. */
export async function emailAssignmentReminder(m: SchoolworkTo & { teacherFirst: string; title: string; due: string; href: string }) {
  return sendEmail({
    to: m.to,
    subject: `Due soon: ${m.title}`,
    html: layout(
      `${hi(m.toName)}${h1(`${escapeHtml(m.title)} is due soon`)}${para(
        `${m.forChild ? `${escapeHtml(m.forChild)} hasn't` : "You haven't"} handed it in yet. It's due ${escapeHtml(m.due)}.`,
      )}${button(m.href, "Hand it in")}`,
      { settingsHref: LEARNER_SETTINGS },
    ),
  });
}

/** "Ngozi marked your work": the score and comment. */
export async function emailAssignmentMarked(m: SchoolworkTo & { teacherFirst: string; title: string; score: string | null; comment: string | null; href: string; updated: boolean }) {
  const whose = m.forChild ? `${escapeHtml(m.forChild)}'s` : "your";
  return sendEmail({
    to: m.to,
    subject: m.updated ? `${m.teacherFirst} updated the mark: ${m.title}` : `${m.teacherFirst} marked ${m.forChild ? `${m.forChild}'s` : "your"} work: ${m.title}`,
    html: layout(
      `${hi(m.toName)}${h1(`${escapeHtml(m.teacherFirst)} ${m.updated ? "updated the mark for" : "marked"} ${whose} work`)}${box([
        ["Assignment", escapeHtml(m.title)],
        ...(m.score ? ([["Score", escapeHtml(m.score)]] as [string, string][]) : []),
      ])}${m.comment ? `<div style="background:#f9fafb;border-radius:12px;padding:14px 18px;margin:0 0 18px"><p style="margin:0 0 4px;font-size:13px;font-weight:600;color:#4a5565">Comment from ${escapeHtml(m.teacherFirst)}</p><p style="margin:0;font-size:15px;line-height:1.6;color:#101828;white-space:pre-line">${escapeHtml(m.comment)}</p></div>` : ""}${button(m.href, "See it")}`,
      { settingsHref: LEARNER_SETTINGS },
    ),
  });
}

/** The teacher's 7 AM email: work waiting to be marked (and, later, assessments submitted). Not sent when there's nothing. */
export async function emailTeacherDailySummary(m: { to: string; name: string | null; toMark: { student: string; title: string; late: boolean }[]; extraLines?: string[] }) {
  const rows = m.toMark
    .slice(0, 15)
    .map((r) => `<li style="margin:0 0 6px">${escapeHtml(r.student)}: ${escapeHtml(r.title)}${r.late ? " <span style=\"color:#b54708\">(late)</span>" : ""}</li>`)
    .join("");
  const more = m.toMark.length > 15 ? `<li>and ${m.toMark.length - 15} more</li>` : "";
  const n = m.toMark.length;
  return sendEmail({
    to: m.to,
    subject: n ? `${n} ${n === 1 ? "piece" : "pieces"} of work to mark` : "Your morning summary",
    html: layout(
      `${hi(m.name)}${h1("Your morning summary")}${n ? `${para(`${n} ${n === 1 ? "piece of work is" : "pieces of work are"} waiting for you to mark:`)}<ul style="margin:0 0 18px;padding-left:20px;font-size:15px;line-height:1.5;color:#101828">${rows}${more}</ul>` : ""}${(m.extraLines ?? []).map((l) => para(escapeHtml(l))).join("")}${button(`${SITE}/assignments`, "Open Assignments")}`,
      teacherFooter,
    ),
  });
}

// ---------------------------------------------------------------------------
// Assessments
// ---------------------------------------------------------------------------

/** "Ngozi sent an assessment": title, number of questions, time limit and a link. */
export async function emailAssessmentSet(m: SchoolworkTo & { teacherFirst: string; title: string; questions: number; timeLimit: number | null; href: string }) {
  const whose = m.forChild ? `${escapeHtml(m.forChild)} has` : "You have";
  return sendEmail({
    to: m.to,
    subject: `New assessment from ${m.teacherFirst}: ${m.title}`,
    html: layout(
      `${hi(m.toName)}${h1(`${whose} a new assessment`)}${box([
        ["Assessment", escapeHtml(m.title)],
        ["Questions", String(m.questions)],
        ["Time limit", m.timeLimit ? `${m.timeLimit} minutes, from when ${m.forChild ? "they open" : "you open"} it` : "None"],
      ])}${button(m.href, "Open the assessment")}`,
      { settingsHref: LEARNER_SETTINGS },
    ),
  });
}

/** "Ngozi released the answers": the score and a link to see which were right. */
export async function emailAnswersReleased(m: SchoolworkTo & { teacherFirst: string; title: string; score: string; href: string }) {
  return sendEmail({
    to: m.to,
    subject: `Answers released: ${m.title}`,
    html: layout(
      `${hi(m.toName)}${h1(`${escapeHtml(m.teacherFirst)} released the answers`)}${para(
        `${m.forChild ? `${escapeHtml(m.forChild)} scored` : "You scored"} <strong>${escapeHtml(m.score)}</strong> on ${escapeHtml(m.title)}. You can now see which answers were right.`,
      )}${button(m.href, "See the answers")}`,
      { settingsHref: LEARNER_SETTINGS },
    ),
  });
}
