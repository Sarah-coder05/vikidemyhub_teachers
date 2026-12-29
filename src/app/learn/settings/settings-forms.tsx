"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { logOut } from "@/app/(auth)/actions";
import { inputClass, labelClass } from "@/components/auth/ui";
import { DownloadIcon } from "@/components/dashboard/nav-icons";
import { LEARNER_LEVELS } from "@/lib/learner-options";
import { LearnerAvatar } from "../learner-switcher";
import { ChildSignIn } from "./child-sign-in-forms";
import { addChild, changePassword, deleteAccount, saveDetails, setPreference, updateChild, type Pref } from "./actions";
import { ButtonSpinner } from "@/components/loading";

type Prefs = Record<Pref, boolean>;
type StudentRow = {
  id: string;
  firstName: string;
  lastName: string;
  age: number | null;
  level: string;
  subject: string;
  isSelf: boolean;
  teacherFirst: string | null;
  creditsLeft: number;
  booked: number;
  /** The child's own sign-in, if set up. */
  username: string | null;
};

const card = "box-border flex flex-col gap-4 rounded-3xl bg-white p-[clamp(18px,2.4vw,28px)]";
const primary =
  "inline-flex min-h-12 cursor-pointer items-center justify-center rounded-[12px] border-0 bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-dark disabled:cursor-wait disabled:opacity-60";
const secondary =
  "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-line-strong bg-white px-5 text-[15px] font-semibold text-ink hover:border-ink";

function Status({ ok, text }: { ok: boolean; text: string }) {
  if (!text) return null;
  return (
    <p role={ok ? "status" : "alert"} className={`m-0 text-sm font-semibold ${ok ? "text-[#067647]" : "text-[#B42318]"}`}>
      {text}
    </p>
  );
}

export function AccountSettings({
  learner,
  students,
  teacherFirst,
  zones,
  hasPassword,
  google,
}: {
  learner: { fullName: string; email: string; phone: string; timezone: string; prefs: Prefs };
  students: StudentRow[];
  teacherFirst: string | null;
  zones: { value: string; label: string }[];
  hasPassword: boolean;
  google: boolean;
}) {
  return (
    <div className="flex flex-wrap items-start gap-5">
      <div className="flex min-w-0 flex-[999_1_620px] flex-col gap-5">
        <Details learner={learner} zones={zones} />
        <Learners students={students} teacherFirst={teacherFirst} />
        <EmailPrefs email={learner.email} prefs={learner.prefs} teacherFirst={teacherFirst} hasSelf={students.some((s) => s.isSelf)} hasChild={students.some((s) => !s.isSelf)} />
        <section aria-labelledby="classroom-heading" className={card}>
          <h2 id="classroom-heading" className="m-0 text-xl font-semibold">
            Classroom
          </h2>
          <PrefRow
            pref="save_data_default"
            initial={learner.prefs.save_data_default}
            title="Save data by default"
            body="Classes start in lower video quality, which is easier on mobile data"
          />
        </section>
      </div>
      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">
        <SignIn hasPassword={hasPassword} google={google} />
        <YourData students={students} />
        <form action={logOut}>
          <button type="submit" className={`${secondary} w-full`}>
            Log out
          </button>
        </form>
      </div>
    </div>
  );
}

// --- Your details -------------------------------------------------------------------------------------

function Details({ learner, zones }: { learner: { fullName: string; email: string; phone: string; timezone: string }; zones: { value: string; label: string }[] }) {
  const router = useRouter();
  const [v, setV] = useState({ fullName: learner.fullName, email: learner.email, phone: learner.phone, timezone: learner.timezone });
  const [msg, setMsg] = useState({ ok: true, text: "" });
  const [pending, start] = useTransition();

  function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg({ ok: true, text: "" });
    start(async () => {
      const res = await saveDetails(v).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
      setMsg(res.ok ? { ok: true, text: res.message ?? "Saved." } : { ok: false, text: res.error });
      if (res.ok) router.refresh();
    });
  }

  return (
    <form onSubmit={save} aria-labelledby="details-heading" className={card}>
      <h2 id="details-heading" className="m-0 text-xl font-semibold">
        Your details
      </h2>
      <div className="grid grid-cols-3 gap-4 max-md:grid-cols-1">
        <div>
          <label htmlFor="acc-name" className={labelClass}>
            Full name
          </label>
          <input id="acc-name" required maxLength={80} value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} className={inputClass} autoComplete="name" />
        </div>
        <div>
          <label htmlFor="acc-email" className={labelClass}>
            Email
          </label>
          <input id="acc-email" type="email" required value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} className={inputClass} autoComplete="email" />
        </div>
        <div>
          <label htmlFor="acc-phone" className={labelClass}>
            Phone or WhatsApp <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id="acc-phone" type="tel" placeholder="+234 …" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} className={inputClass} autoComplete="tel" />
        </div>
      </div>
      <div className="max-w-[340px]">
        <label htmlFor="acc-tz" className={labelClass}>
          Time zone
        </label>
        <select id="acc-tz" value={v.timezone} onChange={(e) => setV({ ...v, timezone: e.target.value })} className={inputClass} aria-describedby="acc-tz-hint">
          {zones.map((z) => (
            <option key={z.value} value={z.value}>
              {z.label}
            </option>
          ))}
        </select>
        <p id="acc-tz-hint" className="mt-1.5 mb-0 text-[13px] text-muted">
          Class times everywhere are shown in this time zone.
        </p>
      </div>
      {v.email.trim().toLowerCase() !== learner.email.toLowerCase() && (
        <p className="m-0 text-sm text-muted">We&apos;ll send a link to the new address. Your email changes once you click it.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={primary}>
          <ButtonSpinner pending={pending} pendingLabel="Saving…">
            Save details
          </ButtonSpinner>
        </button>
        <Status {...msg} />
      </div>
    </form>
  );
}

// --- Learners ------------------------------------------------------------------------------------------

function Learners({ students, teacherFirst }: { students: StudentRow[]; teacherFirst: string | null }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <section id="learners" aria-labelledby="learners-heading" className={`${card} scroll-mt-24`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="learners-heading" className="m-0 text-xl font-semibold">
            Learners
          </h2>
          <p className="mt-1 mb-0 text-sm text-muted">Each child has their own classes and bundle{teacherFirst ? ` with ${teacherFirst}` : ""}.</p>
        </div>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className={secondary}>
            + Add a child
          </button>
        )}
      </div>
      {adding && <ChildForm mode="add" teacherFirst={teacherFirst} onDone={() => setAdding(false)} />}
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {students.map((s, i) =>
          editing === s.id ? (
            <li key={s.id}>
              <ChildForm mode="edit" student={s} teacherFirst={s.teacherFirst} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-4">
              <LearnerAvatar name={s.firstName} index={i} size={44} />
              <div className="min-w-0 flex-1">
                <p className="m-0 font-semibold">
                  {[s.firstName, s.lastName].filter(Boolean).join(" ")}
                  {s.isSelf && <span className="font-normal text-muted"> (me)</span>}
                </p>
                <p className="m-0 truncate text-sm text-muted">
                  {[s.age ? String(s.age) : "", s.level, s.subject && s.teacherFirst ? `${s.subject} with ${s.teacherFirst}` : s.subject].filter(Boolean).join(" · ") || "No details yet"}
                </p>
              </div>
              <button type="button" onClick={() => setEditing(s.id)} className="min-h-11 cursor-pointer rounded-[10px] border border-line-strong bg-white px-4 text-[15px] font-semibold">
                Edit<span className="sr-only"> {s.firstName}</span>
              </button>
              {!s.isSelf && <ChildSignIn studentId={s.id} firstName={s.firstName} username={s.username} />}
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

function ChildForm({ mode, student, teacherFirst, onDone }: { mode: "add" | "edit"; student?: StudentRow; teacherFirst: string | null; onDone: () => void }) {
  const router = useRouter();
  const [v, setV] = useState({
    firstName: student?.firstName ?? "",
    lastName: student?.lastName ?? "",
    age: student?.age ? String(student.age) : "",
    level: student?.level ?? "",
    subject: student?.subject ?? "",
  });
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const id = student?.id ?? "new";
  const isSelf = student?.isSelf ?? false;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (mode === "add" && !consent) {
      setError("Please tick the box to confirm you're their parent or guardian.");
      return;
    }
    const payload = { ...v, age: v.age ? Number(v.age) : null };
    start(async () => {
      const res = await (mode === "add" ? addChild({ ...payload, consent }) : updateChild(id, payload)).catch(() => ({
        ok: false as const,
        error: "Check your connection and try again.",
      }));
      if (res.ok) {
        onDone();
        router.refresh();
      } else setError(res.error);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl border border-brand p-4">
      <p className="m-0 font-semibold">{mode === "add" ? "Add a child" : `Edit ${student?.firstName}`}</p>
      <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
        <div>
          <label htmlFor={`c-first-${id}`} className={labelClass}>
            First name
          </label>
          <input id={`c-first-${id}`} required maxLength={40} value={v.firstName} onChange={(e) => setV({ ...v, firstName: e.target.value })} className={inputClass} />
        </div>
        <div>
          <label htmlFor={`c-last-${id}`} className={labelClass}>
            Last name <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id={`c-last-${id}`} maxLength={40} value={v.lastName} onChange={(e) => setV({ ...v, lastName: e.target.value })} className={inputClass} />
        </div>
        {!isSelf && (
          <div>
            <label htmlFor={`c-age-${id}`} className={labelClass}>
              Age
            </label>
            <input id={`c-age-${id}`} type="number" inputMode="numeric" min={3} max={120} value={v.age} onChange={(e) => setV({ ...v, age: e.target.value })} className={inputClass} />
          </div>
        )}
        <div>
          <label htmlFor={`c-level-${id}`} className={labelClass}>
            Grade
          </label>
          <select id={`c-level-${id}`} value={v.level} onChange={(e) => setV({ ...v, level: e.target.value })} className={inputClass}>
            <option value="">Choose…</option>
            {LEARNER_LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-full">
          <label htmlFor={`c-subject-${id}`} className={labelClass}>
            Subject{teacherFirst ? ` with ${teacherFirst}` : ""} <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id={`c-subject-${id}`} maxLength={60} placeholder="e.g. Mathematics" value={v.subject} onChange={(e) => setV({ ...v, subject: e.target.value })} className={inputClass} />
        </div>
      </div>
      {mode === "add" && (
        <label className="flex cursor-pointer items-start gap-3 text-sm leading-[1.5]">
          <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 flex-none accent-brand" />
          <span>
            I&apos;m this child&apos;s parent or guardian and I agree to their details being used as the{" "}
            <Link href="/privacy" target="_blank" className="font-semibold text-brand-dark underline underline-offset-2">
              Privacy Policy
            </Link>{" "}
            describes.
          </span>
        </label>
      )}
      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={primary}>
          <ButtonSpinner pending={pending} pendingLabel="Saving…">
            {mode === "add" ? "Add child" : "Save"}
          </ButtonSpinner>
        </button>
        <button type="button" onClick={onDone} className={secondary}>
          Cancel
        </button>
      </div>
    </form>
  );
}

// --- Emails and reminders ------------------------------------------------------------------------------

function EmailPrefs({ email, prefs, teacherFirst, hasSelf, hasChild }: { email: string; prefs: Prefs; teacherFirst: string | null; hasSelf: boolean; hasChild: boolean }) {
  return (
    <section aria-labelledby="emails-heading" className={card}>
      <div>
        <h2 id="emails-heading" className="m-0 text-xl font-semibold">
          Emails and reminders
        </h2>
        <p className="mt-1 mb-0 text-sm text-muted">Sent to {email}.</p>
      </div>
      <div className="flex flex-col">
        <div className="flex items-center justify-between gap-4 border-t border-line py-4">
          <div>
            <p className="m-0 font-semibold">Booking confirmations and changes</p>
            <p className="m-0 text-sm text-muted">When a class is booked, moved or cancelled</p>
          </div>
          <span className="rounded-full bg-surface px-3 py-1 text-[13px] font-semibold text-muted whitespace-nowrap">Always on</span>
        </div>
        <PrefRow pref="email_day_before" initial={prefs.email_day_before} title="Reminder the day before" body="With the time and the teacher" />
        <PrefRow pref="email_hour_before" initial={prefs.email_hour_before} title="Reminder 1 hour before" body="With the Join button" />
        <PrefRow pref="email_summaries" initial={prefs.email_summaries} title={`Class summaries${teacherFirst ? ` from ${teacherFirst}` : ""}`} body="What was covered and the homework" />
        <PrefRow pref="email_running_low" initial={prefs.email_running_low} title="Running-low reminders" body="When a child has 2 class credits or fewer left" />
        {hasSelf && (
          <PrefRow pref="email_messages" initial={prefs.email_messages} title="New messages from your teacher" body="If you haven't read a message after 15 minutes. At most one email per chat every 3 hours." />
        )}
        {hasSelf && (
          <PrefRow pref="email_schoolwork" initial={prefs.email_schoolwork} title="Assignments" body="When your teacher sets work, the day before it's due, and when it's marked" />
        )}
        {hasChild && (
          <PrefRow
            pref="email_child_schoolwork"
            initial={prefs.email_child_schoolwork}
            title="Email me about my child's assignments"
            body="New work, a reminder the day before it's due if it isn't handed in, and when it's marked"
          />
        )}
        {hasChild && (
          <PrefRow
            pref="email_child_messages"
            initial={prefs.email_child_messages}
            title="Email me when my child gets a message"
            body="When their teacher writes to them. You can always read their chats under Messages."
          />
        )}
        <PrefRow pref="marketing" initial={prefs.marketing} title="News and tips from Vikidemy" body="Now and then. You can turn this off any time." />
      </div>
    </section>
  );
}

function PrefRow({ pref, initial, title, body }: { pref: Pref; initial: boolean; title: string; body: string }) {
  const [on, setOn] = useState(initial);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const id = `pref-${pref}`;

  function toggle() {
    const next = !on;
    setOn(next);
    setError("");
    start(async () => {
      const res = await setPreference(pref, next).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
      if (!res.ok) {
        setOn(!next);
        setError(res.error);
      }
    });
  }

  return (
    <div className="flex items-center justify-between gap-4 border-t border-line py-4 first:border-t-0">
      <div>
        <p id={`${id}-label`} className="m-0 font-semibold">
          {title}
        </p>
        <p id={`${id}-desc`} className="m-0 text-sm text-muted">
          {body}
        </p>
        {error && (
          <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
            {error}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-desc`}
        disabled={pending}
        onClick={toggle}
        className={`relative h-7 w-12 flex-none cursor-pointer rounded-full border-0 p-0 transition-colors motion-reduce:transition-none ${on ? "bg-brand" : "bg-line-strong"}`}
      >
        <span aria-hidden="true" className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${on ? "translate-x-5" : ""}`} />
      </button>
    </div>
  );
}

// --- Sign-in ---------------------------------------------------------------------------------------------

function SignIn({ hasPassword, google }: { hasPassword: boolean; google: boolean }) {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState({ ok: true, text: "" });
  const [pending, start] = useTransition();

  function save(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await changePassword(pw).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
      setMsg(res.ok ? { ok: true, text: res.message ?? "Password changed." } : { ok: false, text: res.error });
      if (res.ok) {
        setPw("");
        setOpen(false);
      }
    });
  }

  return (
    <section aria-labelledby="signin-heading" className={card}>
      <h2 id="signin-heading" className="m-0 text-xl font-semibold">
        Sign-in
      </h2>
      <p className="m-0 text-[15px]">{google && !hasPassword ? "Signed in with Google" : google ? "Google, and email and password" : "Email and password"}</p>
      {hasPassword &&
        (open ? (
          <form onSubmit={save} className="flex flex-col gap-3">
            <label htmlFor="new-pw" className={labelClass}>
              New password
            </label>
            <input id="new-pw" type="password" minLength={8} required autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className={inputClass} />
            <div className="flex gap-2">
              <button type="submit" disabled={pending} className={primary}>
                <ButtonSpinner pending={pending} pendingLabel="Saving…">
                  Save password
                </ButtonSpinner>
              </button>
              <button type="button" onClick={() => setOpen(false)} className={secondary}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className={`${secondary} w-full`}>
            Change password
          </button>
        ))}
      <Status {...msg} />
    </section>
  );
}

// --- Your data -------------------------------------------------------------------------------------------

function YourData({ students }: { students: StudentRow[] }) {
  const [step, setStep] = useState<"idle" | "confirm">("idle");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const withClasses = students.filter((s) => s.creditsLeft > 0 || s.booked > 0);

  function remove() {
    setError("");
    start(async () => {
      const res = await deleteAccount(typed).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
      if (res && !res.ok) setError(res.error);
    });
  }

  return (
    <section aria-labelledby="data-heading" className={card}>
      <h2 id="data-heading" className="m-0 text-xl font-semibold">
        Your data
      </h2>
      <p className="m-0 text-sm leading-[1.6] text-muted">
        You can get a copy of your family&apos;s data, ask us to correct it, or delete your account.{" "}
        <Link href="/privacy" className="font-semibold text-brand-dark underline underline-offset-2">
          Privacy Policy
        </Link>
      </p>
      <a href="/learn/settings/export" className={`${secondary} w-full`}>
        <DownloadIcon size={18} />
        Download my data
      </a>
      {step === "idle" ? (
        <button type="button" onClick={() => setStep("confirm")} className={`${secondary} w-full text-[#B42318] hover:border-[#B42318]`}>
          Delete account
        </button>
      ) : (
        <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-[#FDA29B] bg-[#FEF3F2] p-4 text-sm leading-[1.6]">
          <p className="m-0 font-semibold text-[#B42318]">Deleting your account can&apos;t be undone.</p>
          <ul className="m-0 flex flex-col gap-1 pl-5">
            {withClasses.map((s) => (
              <li key={s.id}>
                {s.firstName}&apos;s {s.creditsLeft + s.booked} unused {s.creditsLeft + s.booked === 1 ? "class credit" : "class credits"} will be lost
                {s.booked ? ` (${s.booked} already booked)` : ""}.
              </li>
            ))}
            <li>All payments for class credits are final and non-refundable.</li>
            <li>Booked classes will be cancelled and the teacher told.</li>
            <li>We keep payment records, as the law requires.</li>
            <li>Chats with teachers are kept for 2 years as a safety record, then deleted.</li>
          </ul>
          <label htmlFor="delete-confirm" className="font-semibold">
            Type DELETE to confirm
          </label>
          <input id="delete-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className={inputClass} />
          {error && <p className="m-0 font-semibold text-[#B42318]">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={typed !== "DELETE" || pending}
              onClick={remove}
              className="inline-flex min-h-12 cursor-pointer items-center rounded-[12px] border-0 bg-[#B42318] px-5 text-[15px] font-semibold text-white disabled:opacity-50"
            >
              <ButtonSpinner pending={pending} pendingLabel="Deleting…">
                Delete my account
              </ButtonSpinner>
            </button>
            <button type="button" onClick={() => setStep("idle")} className={secondary}>
              Keep my account
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
