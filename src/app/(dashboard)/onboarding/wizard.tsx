"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import { logOut } from "@/app/(auth)/actions";
import { FormAlert, fieldClass, inputClass, labelClass } from "@/components/auth/ui";
import { BrandLogo } from "@/components/brand-logo";
import { splitE164 } from "@/lib/phone";
import { createClient } from "@/lib/supabase/client";
import { CURRICULA, DEFAULT_TIMEZONE, LEVELS, PHONE_COUNTRIES, SUBJECTS } from "@/lib/teacher-options";
import type { Teacher } from "@/types/database";
import { completeOnboarding, saveAboutYou, saveTeaching, type StepState } from "./actions";
import { cityName, compareTimes, timezoneLabel } from "./timezones";

type WizardTeacher = Pick<
  Teacher,
  "id" | "email" | "full_name" | "photo_url" | "phone" | "subjects" | "levels" | "curricula" | "timezone"
>;

/** What the student-facing preview card shows; updated live as the teacher fills in each step. */
type Preview = { name: string; photoUrl: string; subjects: string[]; levels: string[] };

export function OnboardingWizard({ teacher }: { teacher: WizardTeacher }) {
  const [step, setStep] = useState(1);
  const [preview, setPreview] = useState<Preview>({
    name: teacher.full_name ?? "",
    photoUrl: teacher.photo_url ?? "",
    subjects: teacher.subjects,
    levels: teacher.levels,
  });
  const update = (p: Partial<Preview>) => setPreview((prev) => ({ ...prev, ...p }));

  return (
    <div className="flex min-h-screen w-full flex-col bg-surface text-ink">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-4 px-6 py-4 max-sm:px-4">
          <Link href="/" className="inline-flex text-ink max-sm:hidden">
            <BrandLogo />
          </Link>
          <div className="flex max-w-[360px] flex-1 flex-col gap-2">
            <p className="m-0 text-center text-[13px] font-semibold text-muted">Step {step} of 3</p>
            <div aria-hidden="true" className="grid grid-cols-3 gap-1.5">
              {[1, 2, 3].map((i) => (
                <span key={i} className={`h-1.5 rounded-full ${i <= step ? "bg-brand" : "bg-line"}`} />
              ))}
            </div>
          </div>
          <form action={logOut}>
            <button
              type="submit"
              className="cursor-pointer border-0 bg-transparent px-1 py-3 text-[15px] font-semibold text-muted hover:text-ink"
            >
              Log out
            </button>
          </form>
        </div>
      </header>

      <div className="mx-auto box-border flex w-full max-w-[1120px] flex-1 flex-wrap items-start gap-8 px-6 py-12 max-sm:px-4 max-sm:py-6">
        <section className="vt-in box-border flex min-w-0 flex-[1_1_520px] flex-col gap-7 rounded-[28px_28px_28px_6px] bg-white p-[clamp(24px,4vw,44px)]">
          {step === 1 && <AboutYouStep teacher={teacher} preview={preview} update={update} onDone={() => setStep(2)} />}
          {step === 2 && (
            <TeachingStep teacher={teacher} update={update} onDone={() => setStep(3)} onBack={() => setStep(1)} />
          )}
          {step === 3 && <TimezoneStep teacher={teacher} onBack={() => setStep(2)} />}
        </section>
        <StudentPreview preview={preview} email={teacher.email} showLevels={step >= 2} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------

/** Wraps a step action so a successful save moves to the next step. */
function useStep(action: (prev: StepState, fd: FormData) => Promise<StepState>, onDone?: () => void) {
  return useActionState(async (prev: StepState, fd: FormData) => {
    const result = await action(prev, fd);
    if (result?.ok) onDone?.();
    return result;
  }, undefined);
}

function StepHeading({ title, intro }: { title: string; intro: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="m-0 text-[30px] leading-[1.2] font-medium tracking-[-0.02em] max-sm:text-[26px]">{title}</h1>
      <p className="m-0 text-base leading-[1.6] text-muted">{intro}</p>
    </div>
  );
}

function ArrowRight() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

function StepFooter({
  onBack,
  pending,
  label = "Continue",
  disabled = false,
}: {
  onBack?: () => void;
  pending: boolean;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line pt-2">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="mt-4 inline-flex min-h-12 cursor-pointer items-center border-0 bg-transparent px-2 text-base font-semibold text-muted hover:text-ink"
        >
          Back
        </button>
      ) : (
        <span />
      )}
      <button
        type="submit"
        disabled={pending || disabled}
        className="mt-4 inline-flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-[10px] border-0 bg-brand px-7 text-base font-semibold text-white hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Saving…" : label}
        {!pending && <ArrowRight />}
      </button>
    </div>
  );
}

function initialsOf(name: string, email: string) {
  return (
    (name || email)
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?"
  );
}

function Avatar({ url, name, email, size }: { url: string; name: string; email: string; size: number }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- user photo from Supabase Storage or Google
    <img src={url} alt="" width={size} height={size} className="flex-none rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      className="flex flex-none items-center justify-center rounded-full bg-sky-tint font-semibold text-brand-dark"
      style={{ width: size, height: size, fontSize: size / 3 }}
    >
      {initialsOf(name, email)}
    </span>
  );
}

function StudentPreview({ preview, email, showLevels }: { preview: Preview; email: string; showLevels: boolean }) {
  const name = preview.name.trim() || "Your name";
  const first = preview.name.trim().split(/\s+/)[0] || "you";
  return (
    <aside
      className="vt-in flex min-w-0 flex-[0_1_340px] flex-col gap-3 max-[960px]:hidden"
      style={{ animationDelay: ".15s" }}
      aria-label="Preview of what your students will see"
    >
      <p className="m-0 text-[13px] font-semibold tracking-[0.06em] text-muted uppercase">What your students will see</p>
      <div className="vt-float flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-[0_12px_32px_rgba(16,24,40,0.08)]">
        <div className="flex items-center gap-3.5">
          <Avatar url={preview.photoUrl} name={preview.name} email={email} size={60} />
          <div className="min-w-0">
            <p className="m-0 truncate text-lg font-semibold">{name}</p>
            <p className="mt-0.5 mb-0 text-sm text-muted">Your tutor</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {(preview.subjects.length ? preview.subjects : ["Pick a subject"]).map((s) => (
            <span key={s} className="rounded-full bg-surface px-3 py-1.5 text-[13px] font-semibold">
              {s}
            </span>
          ))}
        </div>
        {showLevels && (
          <p className="m-0 text-sm text-muted">
            {preview.levels.length ? preview.levels.join(" · ") : "Pick the levels you teach"}
          </p>
        )}
        <div className="flex items-center gap-2.5 rounded-xl bg-sky-tint p-3 text-sm font-semibold text-brand-dark">
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M3 10h18" />
          </svg>
          Book a class with {first}
        </div>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// Step 1: about you
// ---------------------------------------------------------------------------

function AboutYouStep({
  teacher,
  preview,
  update,
  onDone,
}: {
  teacher: WizardTeacher;
  preview: Preview;
  update: (p: Partial<Preview>) => void;
  onDone: () => void;
}) {
  const [state, action, pending] = useStep(saveAboutYou, onDone);
  const initialPhone = splitE164(teacher.phone);
  const [country, setCountry] = useState(initialPhone.country);
  const [phone, setPhone] = useState(initialPhone.local);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  async function onPhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setUploadError("Please choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError("Please choose an image under 5 MB.");
      return;
    }

    setUploading(true);
    const supabase = createClient();
    const ext = file.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${teacher.id}/avatar-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("avatars").upload(path, file, {
      cacheControl: "3600",
      contentType: file.type,
    });
    setUploading(false);
    if (error) {
      setUploadError("Upload failed. Please try again.");
      return;
    }
    update({ photoUrl: supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl });
  }

  return (
    <form action={action} className="flex flex-col gap-7">
      <StepHeading title="Tell us about you" intro="This is what your students and their parents will see." />
      {state?.error && <FormAlert error={state.error} />}

      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center gap-5">
          <span className="rounded-full border-4 border-sky-tint">
            <Avatar url={preview.photoUrl} name={preview.name} email={teacher.email} size={88} />
          </span>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="w1-photo"
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-[10px] border border-line-strong px-4 text-[15px] font-semibold hover:border-ink has-[+input:focus-visible]:outline-2 has-[+input:focus-visible]:outline-sky"
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
              {uploading ? "Uploading…" : preview.photoUrl ? "Change photo" : "Add photo"}
            </label>
            <input
              id="w1-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={onPhotoChange}
              disabled={uploading}
              className="sr-only"
            />
            <span className="text-[13px] text-muted">JPG or PNG, up to 5 MB. A friendly face helps parents trust you.</span>
            {uploadError && (
              <span role="alert" className="text-[13px] font-semibold text-[#B42318]">
                {uploadError}
              </span>
            )}
          </div>
          <input type="hidden" name="photo_url" value={preview.photoUrl} />
        </div>

        <div>
          <label htmlFor="w1-name" className={labelClass}>
            Full name
          </label>
          <input
            id="w1-name"
            name="full_name"
            autoComplete="name"
            value={preview.name}
            onChange={(e) => update({ name: e.target.value })}
            required
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="w1-phone" className={labelClass}>
            Phone or WhatsApp number <span className="font-medium text-muted">(optional)</span>
          </label>
          <div className="flex gap-2">
            <label htmlFor="w1-cc" className="sr-only">
              Country code
            </label>
            <select
              id="w1-cc"
              name="phone_country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className={`${fieldClass} w-28 flex-none pr-2`}
            >
              {PHONE_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              id="w1-phone"
              name="phone"
              type="tel"
              autoComplete="tel-national"
              placeholder="801 234 5678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={`${fieldClass} min-w-0 flex-1`}
            />
          </div>
          <p className="mt-2 mb-0 text-[13px] leading-[1.5] text-muted">
            Only used for support and class reminders. Never shown to students.
          </p>
        </div>
      </div>

      <StepFooter pending={pending} disabled={uploading} />
    </form>
  );
}

// ---------------------------------------------------------------------------
// Step 2: what you teach
// ---------------------------------------------------------------------------

function Chip({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] px-[18px] text-[15px] ${
        on
          ? "border-brand bg-brand font-semibold text-white"
          : "border-line-strong bg-white font-medium text-ink hover:border-ink"
      }`}
    >
      {on && <span aria-hidden="true">✓</span>}
      {label}
    </button>
  );
}

function ChipGroup({
  legend,
  options,
  selected,
  onToggle,
  name,
  children,
}: {
  legend: string;
  options: readonly string[];
  selected: string[];
  onToggle: (v: string) => void;
  name: string;
  children?: React.ReactNode;
}) {
  return (
    <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
      <legend className="mb-3 p-0 text-base font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2.5">
        {options.map((o) => (
          <Chip key={o} label={o} on={selected.includes(o)} onToggle={() => onToggle(o)} />
        ))}
        {children}
      </div>
      {selected.map((v) => (
        <input key={v} type="hidden" name={name} value={v} />
      ))}
    </fieldset>
  );
}

function toggle(list: string[], v: string) {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function TeachingStep({
  teacher,
  update,
  onDone,
  onBack,
}: {
  teacher: WizardTeacher;
  update: (p: Partial<Preview>) => void;
  onDone: () => void;
  onBack: () => void;
}) {
  const [state, action, pending] = useStep(saveTeaching, onDone);
  // Hide an error (e.g. "choose a subject") as soon as the teacher changes their picks.
  const [dismissed, setDismissed] = useState<StepState>(undefined);
  const error = state !== dismissed ? state?.error : undefined;
  const [subjects, setSubjects] = useState(teacher.subjects);
  const [levels, setLevels] = useState(teacher.levels.filter((l) => (LEVELS as readonly string[]).includes(l)));
  const [curricula, setCurricula] = useState(
    teacher.curricula.filter((c) => (CURRICULA as readonly string[]).includes(c)),
  );
  // Subjects the teacher typed themselves, shown as extra chips.
  const [custom, setCustom] = useState(teacher.subjects.filter((s) => !(SUBJECTS as readonly string[]).includes(s)));
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");

  const setSubjectList = (next: string[]) => {
    setSubjects(next);
    update({ subjects: next });
    setDismissed(state);
  };
  const setLevelList = (next: string[]) => {
    setLevels(next);
    update({ levels: next });
    setDismissed(state);
  };

  function addCustom() {
    const v = draft.trim().replace(/\s+/g, " ").slice(0, 60);
    setDraft("");
    setAdding(false);
    if (!v) return;
    const existing = [...SUBJECTS, ...custom].find((s) => s.toLowerCase() === v.toLowerCase());
    const label = existing ?? v;
    if (!existing) setCustom((c) => [...c, v]);
    if (!subjects.includes(label)) setSubjectList([...subjects, label]);
  }

  return (
    <form action={action} className="flex flex-col gap-7">
      <StepHeading title="What do you teach?" intro="Pick everything that applies. You can change this later." />
      {error && <FormAlert error={error} />}

      <div className="flex flex-col gap-[26px]">
        <ChipGroup
          legend="Subjects"
          name="subjects"
          options={[...SUBJECTS, ...custom]}
          selected={subjects}
          onToggle={(v) => setSubjectList(toggle(subjects, v))}
        >
          {adding ? (
            <span className="inline-flex items-center gap-2">
              <label htmlFor="w2-custom" className="sr-only">
                Another subject
              </label>
              <input
                id="w2-custom"
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustom();
                  } else if (e.key === "Escape") {
                    setAdding(false);
                    setDraft("");
                  }
                }}
                placeholder="e.g. Economics"
                maxLength={60}
                className="h-11 w-44 rounded-full border-[1.5px] border-line-strong px-4 text-[15px] focus:border-sky focus:outline-2 focus:outline-offset-1 focus:outline-sky"
              />
              <button
                type="button"
                onClick={addCustom}
                className="min-h-11 cursor-pointer rounded-full border-0 bg-brand px-4 text-[15px] font-semibold text-white"
              >
                Add
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-line-dashed bg-white px-4 text-[15px] font-semibold text-brand"
            >
              + Add another
            </button>
          )}
        </ChipGroup>
        <ChipGroup
          legend="Levels"
          name="levels"
          options={LEVELS}
          selected={levels}
          onToggle={(v) => setLevelList(toggle(levels, v))}
        />
        <ChipGroup
          legend="Curricula"
          name="curricula"
          options={CURRICULA}
          selected={curricula}
          onToggle={(v) => setCurricula(toggle(curricula, v))}
        />
      </div>

      <StepFooter onBack={onBack} pending={pending} />
    </form>
  );
}

// ---------------------------------------------------------------------------
// Step 3: time zone
// ---------------------------------------------------------------------------

function TimezoneStep({ teacher, onBack }: { teacher: WizardTeacher; onBack: () => void }) {
  const [state, action, pending] = useActionState(completeOnboarding, undefined);
  // This step only ever renders in the browser (after step 2), so Intl reflects the device here.
  const [device] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [timezone, setTimezone] = useState(() =>
    teacher.timezone === DEFAULT_TIMEZONE && device ? device : teacher.timezone,
  );
  const options = useMemo(() => {
    const zones = Intl.supportedValuesOf("timeZone");
    const list = zones.includes(timezone) ? zones : [timezone, ...zones];
    return list.map((z) => ({ value: z, label: timezoneLabel(z) }));
    // Labels only need computing once; `timezone` is only used to make sure the initial value is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Live clocks: refresh at the start of every minute.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    let interval: ReturnType<typeof setInterval> | undefined;
    const timeout = setTimeout(() => {
      tick();
      interval = setInterval(tick, 60_000);
    }, 60_000 - (Date.now() % 60_000));
    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
    };
  }, []);
  const times = useMemo(() => compareTimes(timezone, now), [timezone, now]);

  return (
    <form action={action} className="flex flex-col gap-7">
      <StepHeading
        title="Where are you teaching from?"
        intro="We use this to show every class at the right time for you and your students."
      />
      {state?.error && <FormAlert error={state.error} />}

      <div className="flex flex-col gap-[22px]">
        <div>
          <label htmlFor="w3-tz" className={labelClass}>
            Your time zone
          </label>
          <select
            id="w3-tz"
            name="timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className={inputClass}
          >
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {timezone === device && (
            <p className="mt-2.5 mb-0 inline-flex items-center gap-2 rounded-full bg-sky-tint px-3 py-1.5 text-[13px] font-semibold text-brand-dark">
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M3 12h18" />
                <path d="M12 3a14 14 0 0 1 0 18" />
                <path d="M12 3a14 14 0 0 0 0 18" />
              </svg>
              Detected from your device
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3.5 rounded-[18px] bg-surface p-5">
          <p className="m-0 text-[15px] font-semibold">How your students see your times</p>
          <p className="-mt-2 mb-0 text-sm text-muted">Right now:</p>
          <div className="grid grid-cols-3 gap-2.5 max-sm:grid-cols-1">
            {times.map((t, i) => (
              <div key={t.zone} className={`rounded-[14px] p-3.5 ${i === 0 ? "bg-brand text-white" : "bg-white"}`}>
                <p className={`m-0 text-[13px] ${i === 0 ? "opacity-90" : "text-muted"}`}>
                  {i === 0 ? `You, ${cityName(t.zone)}` : `Student in ${cityName(t.zone)}`}
                </p>
                <p className="mt-1 mb-0 text-[22px] font-semibold">{t.time}</p>
              </div>
            ))}
          </div>
          <p className="m-0 text-sm leading-[1.55] text-muted">
            We convert every class time for you, so no one turns up an hour early.
          </p>
        </div>
      </div>

      <StepFooter onBack={onBack} pending={pending} label="Finish setup" />
    </form>
  );
}
