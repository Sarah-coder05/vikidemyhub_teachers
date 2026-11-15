"use client";

// Plain, unstyled placeholder. The real onboarding design replaces this markup;
// the server actions stay the same.

import { useActionState, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { CURRICULA, DEFAULT_TIMEZONE, LEVELS, SUBJECTS } from "@/lib/teacher-options";
import type { Teacher } from "@/types/database";
import { completeOnboarding, saveAboutYou, saveTeaching, type StepState } from "./actions";

type WizardTeacher = Pick<
  Teacher,
  "id" | "full_name" | "photo_url" | "phone" | "subjects" | "levels" | "curricula" | "timezone"
>;

export function OnboardingWizard({ teacher }: { teacher: WizardTeacher }) {
  const [step, setStep] = useState(1);

  return (
    <main>
      <p>Step {step} of 3</p>
      {step === 1 && <AboutYouStep teacher={teacher} onDone={() => setStep(2)} />}
      {step === 2 && <TeachingStep teacher={teacher} onDone={() => setStep(3)} onBack={() => setStep(1)} />}
      {step === 3 && <TimezoneStep teacher={teacher} onBack={() => setStep(2)} />}
    </main>
  );
}

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const arr = (v: string | string[] | undefined) => (Array.isArray(v) ? v : []);

function Status({ state }: { state: StepState }) {
  return state?.error ? <p role="alert">{state.error}</p> : null;
}

/** Wraps a step action so a successful save moves to the next step. */
function useStep(action: (prev: StepState, fd: FormData) => Promise<StepState>, onDone?: () => void) {
  return useActionState(async (prev: StepState, fd: FormData) => {
    const result = await action(prev, fd);
    if (result?.ok) onDone?.();
    return result;
  }, undefined);
}

// ---------------------------------------------------------------------------

function AboutYouStep({ teacher, onDone }: { teacher: WizardTeacher; onDone: () => void }) {
  const [state, action, pending] = useStep(saveAboutYou, onDone);
  const [photoUrl, setPhotoUrl] = useState(teacher.photo_url ?? "");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  async function onPhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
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
    setPhotoUrl(supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl);
  }

  return (
    <form action={action}>
      <h1>About you</h1>
      <Status state={state} />
      <p>
        <label>
          Full name{" "}
          <input
            name="full_name"
            defaultValue={str(state?.fields?.full_name) ?? teacher.full_name ?? ""}
            autoComplete="name"
            required
          />
        </label>
      </p>
      <p>
        {/* eslint-disable-next-line @next/next/no-img-element -- placeholder preview of a user upload */}
        {photoUrl && <img src={photoUrl} alt="Your photo" width={96} height={96} />}
        <br />
        <label>
          Photo <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onPhotoChange} />
        </label>
        {uploading && <span> Uploading…</span>}
        {uploadError && <span role="alert"> {uploadError}</span>}
        <input type="hidden" name="photo_url" value={photoUrl} />
      </p>
      <p>
        <label>
          Phone / WhatsApp (optional){" "}
          <input
            name="phone"
            type="tel"
            defaultValue={str(state?.fields?.phone) ?? teacher.phone ?? ""}
            placeholder="0801 234 5678"
            autoComplete="tel"
          />
        </label>
      </p>
      <button type="submit" disabled={pending || uploading}>
        {pending ? "Saving…" : "Continue"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------

function Checkboxes({ name, options, selected }: { name: string; options: readonly string[]; selected: string[] }) {
  return (
    <>
      {options.map((o) => (
        <label key={o} style={{ display: "block" }}>
          <input type="checkbox" name={name} value={o} defaultChecked={selected.includes(o)} /> {o}
        </label>
      ))}
    </>
  );
}

function TeachingStep({
  teacher,
  onDone,
  onBack,
}: {
  teacher: WizardTeacher;
  onDone: () => void;
  onBack: () => void;
}) {
  const [state, action, pending] = useStep(saveTeaching, onDone);
  // After an error, show what was just submitted rather than what's saved.
  const f = state?.fields;
  const subjects = f ? arr(f.subjects) : teacher.subjects;
  const otherSubjects = f
    ? (str(f.other_subjects) ?? "")
    : teacher.subjects.filter((s) => !(SUBJECTS as readonly string[]).includes(s)).join(", ");

  return (
    <form action={action}>
      <h1>What do you teach?</h1>
      <Status state={state} />
      <fieldset>
        <legend>Subjects</legend>
        <Checkboxes name="subjects" options={SUBJECTS} selected={subjects} />
        <label>
          Other subjects (comma separated){" "}
          <input name="other_subjects" defaultValue={otherSubjects} />
        </label>
      </fieldset>
      <fieldset>
        <legend>Levels</legend>
        <Checkboxes name="levels" options={LEVELS} selected={f ? arr(f.levels) : teacher.levels} />
      </fieldset>
      <fieldset>
        <legend>Curricula</legend>
        <Checkboxes name="curricula" options={CURRICULA} selected={f ? arr(f.curricula) : teacher.curricula} />
      </fieldset>
      <button type="button" onClick={onBack}>
        Back
      </button>{" "}
      <button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Continue"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------

function TimezoneStep({ teacher, onBack }: { teacher: WizardTeacher; onBack: () => void }) {
  const [state, action, pending] = useActionState(completeOnboarding, undefined);
  // This step only ever renders in the browser (after step 2), so Intl here reflects the device.
  const [zones] = useState(() => Intl.supportedValuesOf("timeZone"));
  const [initial] = useState(() => {
    const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return teacher.timezone === DEFAULT_TIMEZONE && device ? device : teacher.timezone;
  });
  const options = zones.includes(initial) ? zones : [initial, ...zones];

  return (
    <form action={action}>
      <h1>Your timezone</h1>
      <p>Students see your free slots converted to their own time.</p>
      <Status state={state} />
      <p>
        <label>
          Timezone{" "}
          <select name="timezone" defaultValue={str(state?.fields?.timezone) ?? initial}>
            {options.map((z) => (
              <option key={z} value={z}>
                {z.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
      </p>
      <button type="button" onClick={onBack}>
        Back
      </button>{" "}
      <button type="submit" disabled={pending}>
        {pending ? "Finishing…" : "Finish"}
      </button>
    </form>
  );
}
