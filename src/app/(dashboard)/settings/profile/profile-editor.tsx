"use client";

import Link from "next/link";
import { ButtonSpinner } from "@/components/loading";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { inputClass, labelClass } from "@/components/auth/ui";
import { AddChip, ChipGroup, toggle } from "@/components/chips";
import { SaveBar } from "@/components/dashboard/save-bar";
import { SettingsTabs } from "@/components/dashboard/settings-tabs";
import { countryNames } from "@/lib/countries";
import {
  ABOUT_MAX,
  HEADLINE_MAX,
  VIDEO_MAX_BYTES,
  VIDEO_MAX_MB,
  VIDEO_TOO_BIG,
  formatBytes,
  formatDuration,
  isValidSlug,
  missingForPublic,
  slugify,
  strengthItems,
} from "@/lib/profile";
import { createClient } from "@/lib/supabase/client";
import { compressGrades, GRADES, sortGrades } from "@/lib/grades";
import {
  HOUSE_RULE_MAX_LENGTH,
  HOUSE_RULES_MAX,
  HOUSE_RULES_NOTE,
  POPULAR_HOUSE_RULES,
  type HouseRuleKind,
  type HouseRules,
} from "@/lib/house-rules";
import { CURRICULA, SUBJECTS } from "@/lib/teacher-options";
import { BRAND_COLORS, DEFAULT_BRAND_COLOR, bannerFor, checkBannerFile } from "@/lib/branding";
import { TeacherBanner } from "@/components/teacher-banner";
import type { Certification, Teacher } from "@/types/database";
import {
  type CertificationInput,
  deleteCertification,
  getVideoUploadParams,
  removeIntroVideo,
  saveCertification,
  processBanner,
  saveIntroVideo,
  saveProfile,
} from "./actions";

type Props = {
  teacher: Teacher;
  houseRules: HouseRules;
  certifications: Certification[];
  suggestedSlug: string;
  videoUploadsEnabled: boolean;
};

/** Everything the "Save changes" bar covers. Video and certifications save on their own. */
type FormValues = {
  full_name: string;
  photo_url: string;
  years_teaching: string;
  headline: string;
  city: string;
  country: string;
  languages: string[];
  about: string;
  subjects: string[];
  grades: string[];
  curricula: string[];
  public_slug: string;
  is_public: boolean;
  accepts_requests: boolean;
  rules_do: string[];
  rules_dont: string[];
  banner_url: string;
  brand_color: string;
};

function initialValues(t: Teacher, suggestedSlug: string, rules: HouseRules): FormValues {
  return {
    full_name: t.full_name ?? "",
    photo_url: t.photo_url ?? "",
    years_teaching: t.years_teaching?.toString() ?? "",
    headline: t.headline ?? "",
    city: t.city ?? "",
    country: t.country ?? "",
    languages: t.languages,
    about: t.about ?? "",
    subjects: t.subjects,
    grades: sortGrades(t.grades),
    curricula: t.curricula,
    public_slug: t.public_slug ?? (isValidSlug(suggestedSlug) ? suggestedSlug : ""),
    is_public: t.is_public,
    accepts_requests: t.accepts_requests,
    rules_do: rules.do,
    rules_dont: rules.dont,
    banner_url: t.banner_url ?? "",
    brand_color: t.brand_color ?? "",
  };
}

const sectionClass =
  "box-border flex flex-col gap-5 rounded-3xl bg-white p-[clamp(20px,3vw,32px)]";
const smallButton =
  "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[10px] border border-line-strong bg-white px-4 text-[15px] font-semibold text-ink hover:border-ink disabled:cursor-wait disabled:opacity-60";
const hint = "mt-1.5 mb-0 text-[13px] leading-[1.5] text-muted";

export function ProfileEditor({ teacher, houseRules, certifications, suggestedSlug, videoUploadsEnabled }: Props) {
  const router = useRouter();
  const [, startRefresh] = useTransition();
  const [saved, setSaved] = useState(() => initialValues(teacher, suggestedSlug, houseRules));
  const [values, setValues] = useState(saved);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  // What was saved before the last save, for Undo.
  const [previous, setPrevious] = useState<FormValues | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const undoing = useRef(false);
  const valuesRef = useRef(values);
  const savedRef = useRef(saved);
  useEffect(() => {
    valuesRef.current = values;
    savedRef.current = saved;
    // Undo: the old values are now in the form, so save them.
    if (undoing.current) {
      undoing.current = false;
      formRef.current?.requestSubmit();
    }
  }, [values, saved]);
  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  const dirty = useMemo(() => JSON.stringify(values) !== JSON.stringify(saved), [values, saved]);

  const [state, action, pending] = useActionState(async (prev: Awaited<ReturnType<typeof saveProfile>>, fd: FormData) => {
    const result = await saveProfile(prev, fd);
    if (result?.ok) {
      setPrevious(undoing.current ? null : savedRef.current);
      setSaved(valuesRef.current);
      setSavedAt(Date.now());
      // Pull the saved link and public status back from the server.
      startRefresh(() => router.refresh());
    }
    return result;
  }, undefined);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const strength = strengthItems({
    photo_url: values.photo_url || null,
    headline: values.headline,
    about: values.about,
    subjects: values.subjects,
    hasVideo: Boolean(teacher.intro_video_url),
    certificationCount: certifications.length,
  });
  const pct = Math.round((strength.filter((s) => s.done).length / strength.length) * 100);
  const missing = missingForPublic({
    photo_url: values.photo_url || null,
    headline: values.headline,
    about: values.about,
    subjects: values.subjects,
  });


  return (
    <main className="box-border flex flex-col gap-[22px] px-[clamp(20px,3vw,44px)] pt-7 pb-8">
      <header className="flex flex-col gap-3.5">
        <p className="m-0 text-sm text-muted">Settings / Profile</p>
        <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em]">Your profile</h1>
        <SettingsTabs current="/settings/profile" />
      </header>

      {/* React resets a form after each action; every field here is controlled, so that's harmless. */}
      <form ref={formRef} action={action} className="flex flex-col gap-[22px]">
        <div className="flex flex-wrap items-start gap-[22px]">
          <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-[18px]">
            <BrandSection teacher={teacher} values={values} set={set} />

            <BasicsSection teacher={teacher} values={values} set={set} />

            <section id="about" className={sectionClass}>
              <h2 className="m-0 text-xl font-semibold">About me</h2>
              <div>
                <div className="flex items-baseline justify-between gap-3">
                  <label htmlFor="ep-about" className={labelClass}>
                    Tell parents and students how you teach
                  </label>
                  <span className="flex-none text-[13px] text-muted">
                    {values.about.length} / {ABOUT_MAX}
                  </span>
                </div>
                <textarea
                  id="ep-about"
                  name="about"
                  rows={6}
                  maxLength={ABOUT_MAX}
                  value={values.about}
                  onChange={(e) => set("about", e.target.value)}
                  className={`${inputClass} h-auto resize-y py-3.5 leading-[1.6]`}
                />
                <p className={hint}>
                  Good bios mention your experience, how a typical class runs, and what parents get after each lesson.
                </p>
              </div>
            </section>

            <VideoSection teacher={teacher} enabled={videoUploadsEnabled} />

            <TeachSection values={values} set={set} />

            <HouseRulesSection values={values} set={set} />

            <CertificationsSection teacherId={teacher.id} certifications={certifications} />

            <PublicSection
              values={values}
              set={set}
              savedSlug={teacher.public_slug}
              savedPublic={teacher.is_public}
              missing={missing}
            />
          </div>

          <aside className="sticky top-6 flex min-w-0 flex-[1_1_300px] flex-col gap-4 max-[960px]:static">
            <div className="flex flex-col gap-4 rounded-3xl bg-white p-6">
              <div className="flex items-center gap-4">
                <div
                  aria-hidden="true"
                  className="flex size-[72px] flex-none items-center justify-center rounded-full"
                  style={{ background: `conic-gradient(#11809F ${pct * 3.6}deg, #E5E7EB 0)` }}
                >
                  <span className="flex size-14 items-center justify-center rounded-full bg-white text-base font-bold">
                    {pct}%
                  </span>
                </div>
                <div>
                  <p className="m-0 text-base font-semibold">Profile strength</p>
                  <p className="mt-0.5 mb-0 text-[13px] text-muted">
                    {pct === 100
                      ? "Your profile is complete"
                      : `Add ${strength
                          .filter((s) => !s.done)
                          .map((s) => s.label.toLowerCase())
                          .join(", ")} to reach 100%`}
                  </p>
                </div>
              </div>
              <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                {strength.map((s) => (
                  <li key={s.label} className="flex items-center gap-2.5 text-sm">
                    {s.done ? (
                      <span className="text-brand">
                        <Check />
                      </span>
                    ) : (
                      <span className="box-border size-[18px] rounded-full border-2 border-line-strong" />
                    )}
                    {s.label}
                    <span className="sr-only">{s.done ? " (done)" : " (to do)"}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-3.5 rounded-3xl bg-white p-5">
              <p className="m-0 text-[13px] font-semibold tracking-[0.06em] text-muted uppercase">Preview</p>
              <div className="flex items-center gap-3">
                <Avatar url={values.photo_url} name={values.full_name || teacher.email} size={52} />
                <div className="min-w-0">
                  <p className="m-0 truncate text-base font-semibold">{values.full_name || "Your name"}</p>
                  <p className="mt-0.5 mb-0 text-[13px] leading-[1.4] text-muted">
                    {values.headline || "Add a headline"}
                  </p>
                </div>
              </div>
              {teacher.public_slug ? (
                <Link
                  href={`/t/${teacher.public_slug}`}
                  target="_blank"
                  className="flex min-h-11 items-center justify-center rounded-[10px] border border-line-strong text-[15px] font-semibold text-ink hover:border-ink"
                >
                  {teacher.is_public ? "View public page" : "Preview your page"}
                </Link>
              ) : (
                <p className="m-0 text-[13px] text-muted">Save a link below to preview your page.</p>
              )}
            </div>
          </aside>
        </div>

        <SaveBar
          dirty={dirty}
          pending={pending}
          savedAt={savedAt}
          text={state?.error && dirty ? state.error : undefined}
          error={Boolean(state?.error && dirty)}
          onDiscard={() => setValues(saved)}
          onUndo={
            previous
              ? () => {
                  undoing.current = true;
                  setPrevious(null);
                  setValues(previous);
                }
              : undefined
          }
        />
      </form>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------

function Check() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function Avatar({ url, name, size }: { url: string; name: string; size: number }) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?";
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- user photo from Supabase Storage or Google
    <img src={url} alt="" className="flex-none rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      className="flex flex-none items-center justify-center rounded-full bg-sky-tint font-semibold text-brand-dark"
      style={{ width: size, height: size, fontSize: size / 3 }}
    >
      {initials}
    </span>
  );
}

type SetValue = <K extends keyof FormValues>(key: K, value: FormValues[K]) => void;

// ---------------------------------------------------------------------------
// Banner and colour (saved with "Save changes")
// ---------------------------------------------------------------------------

function BrandSection({ teacher, values, set }: { teacher: Teacher; values: FormValues; set: SetValue }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const banner = bannerFor({
    banner_url: values.banner_url || null,
    full_name: values.full_name,
    photo_url: values.photo_url || null,
    subjects: values.subjects,
    gradesLine: compressGrades(values.grades).join(", "),
  });
  const color = values.brand_color || DEFAULT_BRAND_COLOR;

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    const problem = checkBannerFile(file);
    if (problem) return setError(problem);
    setUploading(true);
    try {
      const ext = file.type.split("/")[1].replace("jpeg", "jpg");
      const path = `${teacher.id}/upload-${Date.now()}.${ext}`;
      const { error: upError } = await createClient().storage.from("banners").upload(path, file, { contentType: file.type });
      if (upError) return setError("Upload failed. Please try again.");
      const res = await processBanner(path);
      if ("error" in res) return setError(res.error);
      set("banner_url", res.url);
    } catch {
      setError("Upload failed. Check your connection and try again.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <section id="banner" className={sectionClass}>
      <div>
        <h2 className="m-0 text-xl font-semibold">Banner and colour</h2>
        <p className={hint}>Your banner sits at the top of your profile and your learners&apos; dashboard, so it feels like your own classroom.</p>
      </div>

      <TeacherBanner banner={banner} color={color} name={values.full_name || "Your"} />

      <div className="flex flex-wrap items-center gap-2.5">
        <label htmlFor="ep-banner" className="sr-only">
          Banner image
        </label>
        <input
          ref={inputRef}
          id="ep-banner"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={onFile}
          disabled={uploading}
          className="sr-only"
        />
        <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} aria-busy={uploading} className={smallButton}>
          <ButtonSpinner pending={uploading} pendingLabel="Uploading…">
            {values.banner_url ? "Replace banner" : "Upload a banner"}
          </ButtonSpinner>
        </button>
        {values.banner_url && (
          <button
            type="button"
            onClick={() => set("banner_url", "")}
            disabled={uploading}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-[10px] border-0 bg-transparent px-4 text-[15px] font-semibold text-[#B42318] disabled:opacity-60"
          >
            Remove
          </button>
        )}
        {!values.banner_url && <span className="text-[13px] text-muted">No banner yet, so learners see this automatic one.</span>}
      </div>
      {error && (
        <p role="alert" className="m-0 text-sm font-medium text-[#B42318]">
          {error}
        </p>
      )}
      <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-[13px] leading-[1.5] text-muted">
        <li>Best size 1600 × 440 px, JPG or PNG, under 5 MB.</li>
        <li>Keep words and your face on the left two-thirds. Phones crop the right side.</li>
        <li>Use your own photos and logo only.</li>
      </ul>
      <input type="hidden" name="banner_url" value={values.banner_url} />

      <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
        <legend className="mb-1 p-0 text-base font-semibold">Your colour</legend>
        <p className="m-0 text-[13px] text-muted">Used for buttons and highlights on your learners&apos; dashboard.</p>
        <div className="flex flex-wrap gap-3">
          {BRAND_COLORS.map((c) => {
            const on = color === c.hex;
            return (
              <button
                key={c.hex}
                type="button"
                aria-pressed={on}
                aria-label={c.name}
                title={c.name}
                onClick={() => set("brand_color", c.hex)}
                className={`flex size-11 cursor-pointer items-center justify-center rounded-full border-0 p-0 ring-offset-2 ${on ? "ring-[3px]" : "ring-0 hover:ring-2"}`}
                style={{ background: c.hex, ["--tw-ring-color" as string]: c.hex }}
              >
                {on && (
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
        <input type="hidden" name="brand_color" value={values.brand_color} />
      </fieldset>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Basics
// ---------------------------------------------------------------------------

function BasicsSection({ teacher, values, set }: { teacher: Teacher; values: FormValues; set: SetValue }) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [langDraft, setLangDraft] = useState("");
  const countries = useMemo(() => countryNames(), []);

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return setUploadError("Please choose a JPG, PNG or WebP image.");
    if (file.size > 5 * 1024 * 1024) return setUploadError("Please choose an image under 5 MB.");
    setUploading(true);
    const supabase = createClient();
    const path = `${teacher.id}/avatar-${Date.now()}.${file.type.split("/")[1].replace("jpeg", "jpg")}`;
    const { error } = await supabase.storage.from("avatars").upload(path, file, { cacheControl: "3600", contentType: file.type });
    setUploading(false);
    if (error) return setUploadError("Upload failed. Please try again.");
    set("photo_url", supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl);
  }

  function addLanguage(raw: string) {
    const v = raw.trim().replace(/\s+/g, " ").slice(0, 40);
    setLangDraft("");
    if (!v || values.languages.length >= 15) return;
    if (values.languages.some((l) => l.toLowerCase() === v.toLowerCase())) return;
    set("languages", [...values.languages, v]);
  }

  return (
    <section id="basics" className={sectionClass}>
      <h2 className="m-0 text-xl font-semibold">Basics</h2>
      <div className="flex flex-wrap items-center gap-5">
        <span className="rounded-full border-4 border-sky-tint">
          <Avatar url={values.photo_url} name={values.full_name || teacher.email} size={88} />
        </span>
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="ep-photo"
            className="inline-flex min-h-11 cursor-pointer items-center self-start rounded-[10px] border border-line-strong px-4 text-[15px] font-semibold hover:border-ink"
          >
            {uploading ? "Uploading…" : values.photo_url ? "Change photo" : "Add photo"}
          </label>
          <input id="ep-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={onPhoto} disabled={uploading} className="sr-only" />
          {uploadError && (
            <span role="alert" className="text-[13px] font-semibold text-[#B42318]">
              {uploadError}
            </span>
          )}
        </div>
        <input type="hidden" name="photo_url" value={values.photo_url} />
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-[18px]">
        <div>
          <label htmlFor="ep-name" className={labelClass}>
            Full name
          </label>
          <input id="ep-name" name="full_name" autoComplete="name" required value={values.full_name} onChange={(e) => set("full_name", e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="ep-years" className={labelClass}>
            Years teaching
          </label>
          <input
            id="ep-years"
            name="years_teaching"
            type="number"
            inputMode="numeric"
            min={0}
            max={70}
            value={values.years_teaching}
            onChange={(e) => set("years_teaching", e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="ep-headline" className={labelClass}>
            Headline
          </label>
          <span className="flex-none text-[13px] text-muted">
            {values.headline.length} / {HEADLINE_MAX}
          </span>
        </div>
        <input
          id="ep-headline"
          name="headline"
          maxLength={HEADLINE_MAX}
          value={values.headline}
          onChange={(e) => set("headline", e.target.value)}
          placeholder="e.g. Maths and English tutor for primary and junior secondary"
          className={inputClass}
        />
        <p className={hint}>One line under your name. Say what you teach and who you teach.</p>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-[18px]">
        <div>
          <label htmlFor="ep-city" className={labelClass}>
            City
          </label>
          <input id="ep-city" name="city" maxLength={80} autoComplete="address-level2" value={values.city} onChange={(e) => set("city", e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="ep-country" className={labelClass}>
            Country
          </label>
          <select id="ep-country" name="country" value={values.country} onChange={(e) => set("country", e.target.value)} className={inputClass}>
            <option value="">Choose a country</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="ep-lang" className={labelClass}>
          Languages you teach in
        </label>
        <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line-strong p-2 focus-within:border-sky focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-sky">
          {values.languages.map((l) => (
            <span key={l} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-sky-tint pr-1 pl-3.5 text-sm font-semibold text-brand-dark">
              {l}
              <button
                type="button"
                aria-label={`Remove ${l}`}
                onClick={() => set("languages", values.languages.filter((x) => x !== l))}
                className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-brand-dark hover:bg-white"
              >
                ×
              </button>
              <input type="hidden" name="languages" value={l} />
            </span>
          ))}
          <input
            id="ep-lang"
            value={langDraft}
            onChange={(e) => setLangDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addLanguage(langDraft);
              } else if (e.key === "Backspace" && !langDraft && values.languages.length) {
                set("languages", values.languages.slice(0, -1));
              }
            }}
            onBlur={() => langDraft && addLanguage(langDraft)}
            placeholder={values.languages.length ? "Add another" : "Add a language, then press Enter"}
            className="h-10 min-w-[140px] flex-1 border-0 bg-transparent text-[15px] outline-none"
          />
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Intro video (uploads straight to Cloudinary, then the server checks it)
// ---------------------------------------------------------------------------

const CHUNK = 20 * 1024 * 1024;

function readDuration(file: File) {
  return new Promise<number | null>((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(v.duration) ? v.duration : null);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    v.src = url;
  });
}

function uploadPart(url: string, body: FormData, headers: Record<string, string>, onProgress: (loaded: number) => void) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) resolve(json);
        else reject(new Error(json?.error?.message ?? "Upload failed"));
      } catch {
        reject(new Error("Upload failed"));
      }
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection."));
    xhr.send(body);
  });
}

function VideoSection({ teacher, enabled }: { teacher: Teacher; enabled: boolean }) {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "uploading" | "checking" | "removing">("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(false);
  const [, startTransition] = useTransition();
  const busy = status !== "idle";

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    if (!["video/mp4", "video/quicktime"].includes(file.type)) return setError("Please choose an MP4 or MOV video.");
    if (file.size > VIDEO_MAX_BYTES) return setError(VIDEO_TOO_BIG);
    const duration = await readDuration(file);
    if (duration !== null && duration > 120.5) return setError("Please keep your intro video to 2 minutes or less.");

    const signed = await getVideoUploadParams();
    if ("error" in signed) return setError(signed.error);
    const p = signed.params;

    setStatus("uploading");
    setProgress(0);
    try {
      const endpoint = `https://api.cloudinary.com/v1_1/${p.cloudName}/video/upload`;
      const uploadId = `${p.public_id}-${Math.random().toString(36).slice(2)}`;
      let result: Record<string, unknown> = {};
      // Cloudinary needs files over 100 MB in chunks; chunk everything over 20 MB for steadier progress.
      for (let start = 0; start < file.size; start += CHUNK) {
        const end = Math.min(start + CHUNK, file.size);
        const body = new FormData();
        body.append("file", file.slice(start, end), file.name);
        body.append("api_key", p.apiKey);
        body.append("timestamp", String(p.timestamp));
        body.append("signature", p.signature);
        body.append("folder", p.folder);
        body.append("public_id", p.public_id);
        const headers: Record<string, string> =
          file.size > CHUNK ? { "X-Unique-Upload-Id": uploadId, "Content-Range": `bytes ${start}-${end - 1}/${file.size}` } : {};
        result = await uploadPart(endpoint, body, headers, (loaded) =>
          setProgress(Math.min(99, Math.round(((start + loaded) / file.size) * 100))),
        );
      }
      setStatus("checking");
      const publicId = typeof result.public_id === "string" ? result.public_id : `${p.folder}/${p.public_id}`;
      const saved = await saveIntroVideo(publicId, file.name);
      if (saved?.error) setError(saved.error);
      else startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed. Please try again.");
    } finally {
      setStatus("idle");
    }
  }

  async function onRemove() {
    if (!confirm("Remove your intro video?")) return;
    setStatus("removing");
    setError("");
    const result = await removeIntroVideo();
    setStatus("idle");
    if (result?.error) setError(result.error);
    else startTransition(() => router.refresh());
  }

  const hasVideo = Boolean(teacher.intro_video_url);
  const uploaded = teacher.intro_video_uploaded_at
    ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(teacher.intro_video_uploaded_at))
    : null;

  return (
    <section id="video" className={sectionClass}>
      <div>
        <h2 className="m-0 text-xl font-semibold">Intro video</h2>
        <p className={hint}>Up to 2 minutes. Profiles with a video get a face-to-face feel before the first class.</p>
      </div>

      {error && (
        <p role="alert" className="m-0 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3 text-sm font-medium text-[#B42318]">
          {error}
        </p>
      )}

      {status === "uploading" || status === "checking" ? (
        <div className="flex flex-col gap-2.5 rounded-[18px] bg-[#F9FAFB] p-5" role="status">
          <p className="m-0 text-[15px] font-semibold">
            {status === "uploading" ? `Uploading… ${progress}%` : "Checking your video…"}
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${status === "checking" ? 100 : progress}%` }} />
          </div>
          <p className="m-0 text-[13px] text-muted">Keep this page open until it finishes.</p>
        </div>
      ) : hasVideo ? (
        <div className="flex flex-wrap items-center gap-[18px]">
          <div className="relative aspect-video w-[220px] flex-none overflow-hidden rounded-[14px] bg-ink">
            {playing ? (
              <video src={teacher.intro_video_url!} controls autoPlay className="size-full object-cover" />
            ) : (
              <button type="button" onClick={() => setPlaying(true)} aria-label="Play your intro video" className="group size-full cursor-pointer border-0 bg-transparent p-0">
                {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary frame */}
                <img src={posterFor(teacher.intro_video_url!)} alt="" className="size-full object-cover" />
                <span className="absolute top-1/2 left-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-ink">
                  <Play />
                </span>
                {teacher.intro_video_duration_s && (
                  <span className="absolute right-2 bottom-2 rounded-full bg-ink/75 px-2 py-[3px] text-xs font-semibold text-white">
                    {formatDuration(teacher.intro_video_duration_s)}
                  </span>
                )}
              </button>
            )}
          </div>
          <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-2.5">
            <p className="m-0 truncate text-[15px] font-semibold">{teacher.intro_video_filename ?? "Intro video"}</p>
            <p className="m-0 text-[13px] text-muted">
              {[
                teacher.intro_video_duration_s &&
                  `${Math.floor(teacher.intro_video_duration_s / 60)} min ${teacher.intro_video_duration_s % 60} s`,
                teacher.intro_video_bytes && formatBytes(teacher.intro_video_bytes),
                uploaded && `Uploaded ${uploaded}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div className="flex flex-wrap gap-2">
              <label htmlFor="ep-video" className={`${smallButton} ${busy || !enabled ? "pointer-events-none opacity-60" : ""}`}>
                Replace
              </label>
              <button
                type="button"
                onClick={onRemove}
                disabled={busy}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[10px] border-0 bg-transparent px-4 text-[15px] font-semibold text-[#B42318] disabled:opacity-60"
              >
                <ButtonSpinner pending={status === "removing"} pendingLabel="Removing…">
                  Remove
                </ButtonSpinner>
              </button>
            </div>
          </div>
        </div>
      ) : enabled ? (
        <label
          htmlFor="ep-video"
          className="flex cursor-pointer flex-col items-center gap-2.5 rounded-[18px] border-[1.5px] border-dashed border-line-dashed px-5 py-8 text-center text-brand hover:border-brand"
        >
          <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="6" width="14" height="12" rx="2" />
            <path d="m16 10 6-3v10l-6-3" />
          </svg>
          <span className="text-base font-semibold">Upload your intro video</span>
          <span className="text-[13px] text-muted">MP4 or MOV, up to 2 minutes and {VIDEO_MAX_MB} MB</span>
        </label>
      ) : (
        <p className="m-0 rounded-[18px] bg-[#F9FAFB] p-5 text-sm text-muted">Video uploads are being set up and will be available soon.</p>
      )}
      <input id="ep-video" type="file" accept="video/mp4,video/quicktime" onChange={onFile} disabled={busy || !enabled} className="sr-only" />

      <details className="rounded-[14px] bg-[#F9FAFB] px-4 py-3.5">
        <summary className="cursor-pointer text-sm font-semibold">Tips for a great intro video</summary>
        <ul className="mt-2.5 mb-0 pl-[18px] text-sm leading-[1.7] text-muted">
          <li>Film in landscape, facing a window for good light.</li>
          <li>Say who you are, what you teach and how a class with you feels.</li>
          <li>Keep it under 2 minutes and smile.</li>
        </ul>
      </details>
    </section>
  );
}

function posterFor(videoUrl: string) {
  return videoUrl.replace("/video/upload/q_auto,vc_auto/", "/video/upload/so_1,q_auto,f_jpg/").replace(/\.mp4$/, ".jpg");
}

function Play() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M7 4v16l13-8z" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// What you teach
// ---------------------------------------------------------------------------

function TeachSection({ values, set }: { values: FormValues; set: SetValue }) {
  const [editing, setEditing] = useState(false);
  const custom = values.subjects.filter((s) => !(SUBJECTS as readonly string[]).includes(s));
  const rows: [string, string[]][] = [
    ["Subjects", values.subjects],
    ["Grades", compressGrades(values.grades)],
    ["Curricula", values.curricula],
  ];

  return (
    <section id="teach" className={sectionClass}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-xl font-semibold">What you teach</h2>
        <button type="button" onClick={() => setEditing((e) => !e)} className="cursor-pointer border-0 bg-transparent text-[15px] font-semibold text-brand hover:text-brand-dark">
          {editing ? "Done" : "Edit"}
        </button>
      </div>
      {editing ? (
        <div className="flex flex-col gap-[22px]">
          <ChipGroup legend="Subjects" name="subjects" options={[...SUBJECTS, ...custom]} selected={values.subjects} onToggle={(v) => set("subjects", toggle(values.subjects, v))}>
            <AddChip
              placeholder="e.g. Economics"
              onAdd={(v) => {
                const existing = [...SUBJECTS, ...custom].find((s) => s.toLowerCase() === v.toLowerCase());
                const label = existing ?? v;
                if (!values.subjects.includes(label)) set("subjects", [...values.subjects, label]);
              }}
            />
          </ChipGroup>
          <ChipGroup legend="Grades you teach" name="grades" options={GRADES} selected={values.grades} onToggle={(v) => set("grades", sortGrades(toggle(values.grades, v)))} />
          <ChipGroup legend="Curricula" name="curricula" options={CURRICULA} selected={values.curricula} onToggle={(v) => set("curricula", toggle(values.curricula, v))} />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4 text-sm">
            {rows.map(([label, items]) => (
              <div key={label}>
                <p className="mt-0 mb-2 font-semibold text-muted">{label}</p>
                <p className="m-0">{items.length ? items.join(", ") : "Not set"}</p>
              </div>
            ))}
          </div>
          {/* Keep submitting the values while the editor is closed */}
          {(["subjects", "grades", "curricula"] as const).flatMap((name) =>
            values[name].map((v) => <input key={`${name}-${v}`} type="hidden" name={name} value={v} />),
          )}
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// House rules (saved with "Save changes")
// ---------------------------------------------------------------------------

const RULE_LISTS: { kind: HouseRuleKind; key: "rules_do" | "rules_dont"; title: string; placeholder: string }[] = [
  { kind: "do", key: "rules_do", title: "Please do", placeholder: "e.g. Have your exercise book ready" },
  { kind: "dont", key: "rules_dont", title: "Please don't", placeholder: "e.g. Use your phone during class" },
];

function HouseRulesSection({ values, set }: { values: FormValues; set: SetValue }) {
  const has = (text: string) =>
    [...values.rules_do, ...values.rules_dont].some((r) => r.trim().toLowerCase() === text.toLowerCase());
  const popular = POPULAR_HOUSE_RULES.filter((p) => !has(p.text));

  return (
    <section id="house-rules" className={sectionClass}>
      <div>
        <h2 className="m-0 text-xl font-semibold">House rules</h2>
        <p className={hint}>
          What you expect in your classes, and what you don&apos;t allow. Parents and learners see these on your page and agree to them when
          they buy class credits.
        </p>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-[22px]">
        {RULE_LISTS.map(({ kind, key, title, placeholder }) => {
          const list = values[key];
          const full = list.length >= HOUSE_RULES_MAX;
          return (
            <fieldset key={kind} className="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0">
              <legend className="mb-2.5 p-0 text-base font-semibold">
                {title} <span className="text-sm font-medium text-muted">({list.length} of {HOUSE_RULES_MAX})</span>
              </legend>
              {list.map((rule, i) => (
                <div key={i} className="flex items-center gap-2">
                  <label htmlFor={`hr-${kind}-${i}`} className="sr-only">
                    {title} rule {i + 1}
                  </label>
                  <input
                    id={`hr-${kind}-${i}`}
                    name={`rule_${kind}`}
                    value={rule}
                    maxLength={HOUSE_RULE_MAX_LENGTH}
                    placeholder={placeholder}
                    onChange={(e) => set(key, list.map((r, j) => (j === i ? e.target.value : r)))}
                    className={`${inputClass} min-w-0 flex-1`}
                  />
                  <button
                    type="button"
                    aria-label={`Delete rule: ${rule || `${title} rule ${i + 1}`}`}
                    onClick={() => set(key, list.filter((_, j) => j !== i))}
                    className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-[10px] border border-line-strong bg-white text-muted hover:border-ink hover:text-ink"
                  >
                    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </div>
              ))}
              <button
                type="button"
                disabled={full}
                onClick={() => set(key, [...list, ""])}
                className="inline-flex min-h-11 cursor-pointer items-center self-start rounded-[10px] border-[1.5px] border-dashed border-line-dashed bg-white px-4 text-[15px] font-semibold text-brand disabled:cursor-not-allowed disabled:opacity-50"
              >
                + Add a rule
              </button>
              {full && <p className="m-0 text-[13px] text-muted">That&apos;s the most for this list.</p>}
            </fieldset>
          );
        })}
      </div>

      {popular.length > 0 && (
        <div>
          <p className="mt-0 mb-2.5 text-sm font-semibold text-muted">Popular rules</p>
          <div className="flex flex-wrap gap-2.5">
            {popular.map((p) => {
              const key = p.kind === "do" ? "rules_do" : "rules_dont";
              const full = values[key].filter((r) => r.trim()).length >= HOUSE_RULES_MAX;
              return (
                <button
                  key={p.text}
                  type="button"
                  disabled={full}
                  title={`Adds "${p.text}" to ${p.kind === "do" ? "Please do" : "Please don't"}`}
                  onClick={() => set(key, [...values[key].filter((r) => r.trim()), p.text])}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-white px-4 text-[15px] font-medium text-ink hover:border-ink disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span aria-hidden="true">+</span> {p.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <p className="m-0 rounded-xl bg-surface p-4 text-[13px] leading-[1.55] text-muted">{HOUSE_RULES_NOTE}</p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Certifications (each one saves on its own)
// ---------------------------------------------------------------------------

function CertificationsSection({ teacherId, certifications }: { teacherId: string; certifications: Certification[] }) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();

  async function onDelete(c: Certification) {
    if (!confirm(`Delete "${c.title}"?`)) return;
    setDeleting(c.id);
    setError("");
    const result = await deleteCertification(c.id);
    setDeleting(null);
    if (result?.error) setError(result.error);
    else startTransition(() => router.refresh());
  }

  return (
    <section id="certs" className={sectionClass}>
      <div>
        <h2 className="m-0 text-xl font-semibold">Certifications</h2>
        <p className={hint}>Degrees, teaching registration (e.g. TRCN) and courses. Parents can open the file you upload.</p>
      </div>
      {error && (
        <p role="alert" className="m-0 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3 text-sm font-medium text-[#B42318]">
          {error}
        </p>
      )}
      {certifications.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {certifications.map((c) =>
            editingId === c.id ? (
              <li key={c.id}>
                <CertificationForm teacherId={teacherId} initial={c} onDone={() => setEditingId(null)} />
              </li>
            ) : (
              <li key={c.id} className="flex flex-wrap items-center gap-3.5 rounded-[14px] border border-line p-3.5">
                <span className="flex size-11 flex-none items-center justify-center rounded-xl bg-sky-tint text-brand">
                  <CertIcon />
                </span>
                <div className="min-w-0 flex-[1_1_200px]">
                  <p className="m-0 text-[15px] font-semibold">{c.title}</p>
                  <p className="mt-0.5 mb-0 truncate text-[13px] text-muted">
                    {[c.issuer, c.year].filter(Boolean).join(" · ")}
                    {c.file_url && (
                      <>
                        {(c.issuer || c.year) && " · "}
                        <a href={c.file_url} target="_blank" rel="noopener noreferrer" className="text-brand">
                          {c.file_name ?? "View file"}
                        </a>
                      </>
                    )}
                  </p>
                </div>
                <button type="button" onClick={() => setEditingId(c.id)} className="inline-flex min-h-11 cursor-pointer items-center border-0 bg-transparent px-2.5 text-sm font-semibold text-brand">
                  Edit
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${c.title}`}
                  onClick={() => onDelete(c)}
                  disabled={deleting === c.id}
                  className="flex size-11 cursor-pointer items-center justify-center rounded-[10px] border-0 bg-transparent text-[#B42318] hover:bg-[#FEF3F2] disabled:opacity-50"
                >
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 6h18" />
                    <path d="M8 6V4h8v2" />
                    <path d="M19 6l-1 14H6L5 6" />
                  </svg>
                </button>
              </li>
            ),
          )}
        </ul>
      )}
      {editingId === "new" ? (
        <CertificationForm teacherId={teacherId} onDone={() => setEditingId(null)} />
      ) : (
        <button
          type="button"
          onClick={() => setEditingId("new")}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-[10px] border-[1.5px] border-dashed border-line-dashed bg-white px-4 text-[15px] font-semibold text-brand"
        >
          + Add a certification
        </button>
      )}
    </section>
  );
}

function CertIcon() {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="9" r="5" />
      <path d="m9 13.5-1.5 7.5L12 18.5l4.5 2.5L15 13.5" />
    </svg>
  );
}

/**
 * Add or edit one certification. Fields have no `name`, so they never ride along
 * with the main profile form; this saves on its own.
 */
function CertificationForm({ teacherId, initial, onDone }: { teacherId: string; initial?: Certification; onDone: () => void }) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [issuer, setIssuer] = useState(initial?.issuer ?? "");
  const [year, setYear] = useState(initial?.year?.toString() ?? "");
  const [file, setFile] = useState({ url: initial?.file_url ?? null, path: initial?.file_path ?? null, name: initial?.file_name ?? null });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => titleRef.current?.focus(), []);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setError("");
    if (!["application/pdf", "image/jpeg", "image/png"].includes(f.type)) return setError("Please choose a PDF, JPG or PNG file.");
    if (f.size > 10 * 1024 * 1024) return setError("Please choose a file under 10 MB.");
    setUploading(true);
    const supabase = createClient();
    const ext = f.type === "application/pdf" ? "pdf" : f.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${teacherId}/cert-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("certificates").upload(path, f, { contentType: f.type, cacheControl: "3600" });
    setUploading(false);
    if (upErr) return setError("Upload failed. Please try again.");
    setFile({ url: supabase.storage.from("certificates").getPublicUrl(path).data.publicUrl, path, name: f.name });
  }

  async function onSave() {
    setSaving(true);
    setError("");
    const input: CertificationInput = {
      id: initial?.id,
      title,
      issuer,
      year,
      file_url: file.url,
      file_path: file.path,
      file_name: file.name,
    };
    const result = await saveCertification(input);
    setSaving(false);
    if (result?.error) return setError(result.error);
    startTransition(() => router.refresh());
    onDone();
  }

  const fileInputId = `ec-file-${initial?.id ?? "new"}`;
  return (
    <div className="flex flex-col gap-3.5 rounded-[18px] bg-[#F9FAFB] p-5">
      <p className="m-0 text-[15px] font-semibold">{initial ? "Edit certification" : "Add a certification"}</p>
      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
        <div>
          <label htmlFor={`ec-title-${initial?.id ?? "new"}`} className={labelClass}>
            Title
          </label>
          <input ref={titleRef} id={`ec-title-${initial?.id ?? "new"}`} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. B.Sc. (Ed.) Mathematics" className={inputClass} />
        </div>
        <div>
          <label htmlFor={`ec-issuer-${initial?.id ?? "new"}`} className={labelClass}>
            Issued by
          </label>
          <input id={`ec-issuer-${initial?.id ?? "new"}`} value={issuer} maxLength={120} onChange={(e) => setIssuer(e.target.value)} placeholder="e.g. University of Lagos" className={inputClass} />
        </div>
        <div>
          <label htmlFor={`ec-year-${initial?.id ?? "new"}`} className={labelClass}>
            Year
          </label>
          <input id={`ec-year-${initial?.id ?? "new"}`} type="number" inputMode="numeric" min={1950} max={2100} value={year} onChange={(e) => setYear(e.target.value)} className={inputClass} />
        </div>
      </div>
      <label htmlFor={fileInputId} className="flex cursor-pointer items-center gap-3.5 rounded-[14px] border-[1.5px] border-dashed border-line-dashed p-4 text-brand hover:border-brand">
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 16V4" />
          <path d="m7 9 5-5 5 5" />
          <path d="M4 20h16" />
        </svg>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[15px] font-semibold">
            {uploading ? "Uploading…" : file.name ? `${file.name} (change)` : "Upload certificate"}
          </span>
          <span className="text-[13px] text-muted">PDF, JPG or PNG, up to 10 MB</span>
        </span>
      </label>
      <input id={fileInputId} type="file" accept="application/pdf,image/png,image/jpeg" onChange={onFile} disabled={uploading} className="sr-only" />
      <div className="flex justify-end gap-2.5">
        <button type="button" onClick={onDone} className="min-h-11 cursor-pointer border-0 bg-transparent px-4 text-[15px] font-semibold text-muted">
          Cancel
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saving || uploading || !title.trim()}
          className="min-h-11 cursor-pointer rounded-[10px] border-0 bg-brand px-5 text-[15px] font-semibold text-white disabled:cursor-default disabled:opacity-60"
        >
          <ButtonSpinner pending={saving} pendingLabel="Saving…">
            {initial ? "Save certification" : "Add certification"}
          </ButtonSpinner>
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Public profile link
// ---------------------------------------------------------------------------

function PublicSection({
  values,
  set,
  savedSlug,
  savedPublic,
  missing,
}: {
  values: FormValues;
  set: SetValue;
  savedSlug: string | null;
  savedPublic: boolean;
  missing: string[];
}) {
  const [copied, setCopied] = useState(false);
  const slugOk = values.public_slug === "" || isValidSlug(values.public_slug);

  async function copy() {
    if (!savedSlug) return;
    await navigator.clipboard.writeText(`${window.location.origin}/t/${savedSlug}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section id="public" className={sectionClass}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="m-0 text-xl font-semibold">Public profile link</h2>
          <p className={hint}>
            Share it on WhatsApp, Instagram or your CV. Anyone with the link can see your profile and request a class.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={values.is_public}
          aria-label="Public profile"
          onClick={() => set("is_public", !values.is_public)}
          className={`relative h-[30px] w-[52px] flex-none cursor-pointer rounded-full border-0 p-0 ${values.is_public ? "bg-brand" : "bg-line-strong"}`}
        >
          <span
            className={`absolute top-[3px] size-6 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.25)] transition-[left] ${values.is_public ? "left-[25px]" : "left-[3px]"}`}
          />
        </button>
        {values.is_public && <input type="hidden" name="is_public" value="on" />}
      </div>

      <div>
        <label htmlFor="ep-slug" className={labelClass}>
          Your link
        </label>
        <div className="flex flex-wrap gap-2">
          <div
            className={`flex min-w-0 flex-[1_1_280px] items-center overflow-hidden rounded-[10px] border bg-white focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-sky ${slugOk ? "border-line-strong" : "border-[#F04438]"}`}
          >
            <span className="pr-1 pl-3.5 text-[15px] whitespace-nowrap text-muted max-sm:text-[13px]">teachers.vikidemyhub.com/t/</span>
            <input
              id="ep-slug"
              name="public_slug"
              value={values.public_slug}
              onChange={(e) => set("public_slug", e.target.value.toLowerCase().replace(/\s+/g, "-"))}
              onBlur={() => values.public_slug && set("public_slug", slugify(values.public_slug))}
              maxLength={40}
              aria-invalid={!slugOk}
              aria-describedby="ep-slug-hint"
              className="h-12 min-w-20 flex-1 border-0 bg-transparent text-[15px] font-semibold text-ink outline-none"
            />
          </div>
          <button
            type="button"
            onClick={copy}
            disabled={!savedSlug}
            title={savedSlug ? undefined : "Save your link first"}
            className="min-h-[50px] cursor-pointer rounded-[10px] border border-line-strong bg-white px-[18px] text-[15px] font-semibold text-ink disabled:cursor-default disabled:opacity-50"
          >
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
        <p id="ep-slug-hint" className={`${hint} ${slugOk ? "" : "font-semibold text-[#B42318]"}`}>
          {slugOk ? "Lowercase letters, numbers and hyphens." : "Use 3 to 40 lowercase letters, numbers and hyphens."}
        </p>
      </div>

      <label className="flex cursor-pointer items-start gap-3 text-[15px]">
        <input
          type="checkbox"
          name="accepts_requests"
          checked={values.accepts_requests}
          onChange={(e) => set("accepts_requests", e.target.checked)}
          className="mt-px size-5 flex-none accent-brand"
        />
        <span>
          Let new parents and students send me class requests
          <span className="mt-0.5 block text-[13px] text-muted">
            Requests arrive by email and in your dashboard. You decide who to accept.
          </span>
        </span>
      </label>

      {missing.length > 0 ? (
        <p className="m-0 flex gap-2.5 rounded-xl bg-[#FFFAEB] px-3.5 py-3 text-sm leading-[1.5] text-ink">
          <Info />
          <span>
            Your link goes live once your profile has a photo, headline, About me and at least one subject. Still
            needed: {missing.join(", ")}.
          </span>
        </p>
      ) : savedPublic && savedSlug ? (
        <p className="m-0 flex gap-2.5 rounded-xl bg-sky-tint px-3.5 py-3 text-sm leading-[1.5] text-ink">
          <span className="text-brand">
            <Check />
          </span>
          <span>
            Your profile is live at{" "}
            <Link href={`/t/${savedSlug}`} target="_blank" className="font-semibold text-brand">
              teachers.vikidemyhub.com/t/{savedSlug}
            </Link>
          </span>
        </p>
      ) : (
        <p className="m-0 flex gap-2.5 rounded-xl bg-[#F9FAFB] px-3.5 py-3 text-sm leading-[1.5] text-muted">
          <Info />
          <span>Your profile is ready. Switch it on above and save to make your link live.</span>
        </p>
      )}
    </section>
  );
}

function Info() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#B54708" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-px flex-none">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8h.01" />
      <path d="M11 12h1v4h1" />
    </svg>
  );
}
