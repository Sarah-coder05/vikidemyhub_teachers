"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { LearnerAvatar } from "@/app/learn/learner-switcher";
import { PaperclipIcon } from "@/components/dashboard/nav-icons";
import { ButtonSpinner } from "@/components/loading";
import { createAssignment, startWorksheetUpload } from "@/lib/assignment-actions";
import { MAX_INSTRUCTIONS, MAX_TITLE } from "@/lib/assignment-rules";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { createClient } from "@/lib/supabase/client";

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,application/pdf";
const input = "box-border h-12 w-full rounded-[10px] border border-line-strong px-3.5 text-base font-normal focus:border-brand focus:outline-2 focus:outline-offset-1 focus:outline-brand";
const label = "flex flex-col gap-2 text-sm font-semibold";

export function NewAssignmentForm({
  students,
  preselected,
  teacherFirst,
  zoneLabel,
  defaultDate,
  themeStyle,
}: {
  students: { id: string; fullName: string; firstName: string }[];
  preselected: string[];
  teacherFirst: string;
  zoneLabel: string;
  defaultDate: string;
  themeStyle: React.CSSProperties;
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<Set<string>>(new Set(preselected.length ? preselected : students.length === 1 ? [students[0].id] : []));
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [dueDate, setDueDate] = useState(defaultDate);
  const [dueTime, setDueTime] = useState("16:00");
  const [outOf, setOutOf] = useState("10");
  const [allowFiles, setAllowFiles] = useState(true);
  const [allowText, setAllowText] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const chosen = students.filter((s) => picked.has(s.id));
  const n = chosen.length;
  const first = n === 1 ? chosen[0].firstName : null;
  const dueShown = dueDate
    ? new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${dueDate}T12:00:00Z`)) +
      (dueTime ? `, ${new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(`${dueDate}T${dueTime}:00Z`))}` : "")
    : "";

  function toggle(id: string) {
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    start(async () => {
      try {
        let worksheet: { path: string; name: string } | null = null;
        if (file) {
          const f = await shrinkPhoto(file);
          const ticket = await startWorksheetUpload({ name: f.name, type: f.type, size: f.size });
          if (!ticket.ok) return setError(ticket.error);
          const { error: upErr } = await createClient().storage.from("assignment-files").uploadToSignedUrl(ticket.path, ticket.token, f, { contentType: f.type });
          if (upErr) return setError("The worksheet didn't upload. Check your connection and try again.");
          worksheet = { path: ticket.path, name: file.name };
        }
        const res = await createAssignment({
          studentIds: [...picked],
          title,
          instructions,
          dueDate,
          dueTime,
          scoreOutOf: outOf.trim() === "" ? null : Number(outOf),
          allowFiles,
          allowText,
          worksheet,
        });
        if (!res.ok) return setError(res.error);
        router.push("/assignments");
        router.refresh();
      } catch {
        setError("Check your connection and try again.");
      }
    });
  }

  return (
    <div className="flex flex-wrap items-start gap-5">
      <form onSubmit={submit} className="box-border flex min-w-0 flex-[999_1_480px] flex-col gap-5 rounded-3xl bg-white p-6 max-sm:p-4">
        <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
          <legend className="mb-2.5 p-0 text-sm font-semibold">For</legend>
          <div className="flex flex-wrap gap-2">
            {students.map((s, i) => {
              const on = picked.has(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(s.id)}
                  className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full py-0 pr-3.5 pl-1.5 text-[15px] font-semibold ${
                    on ? "border-[1.5px] border-brand bg-sky-tint text-brand-dark" : "border border-line-strong bg-white text-ink"
                  }`}
                >
                  <LearnerAvatar name={s.fullName} index={i} size={28} />
                  {s.fullName}
                </button>
              );
            })}
          </div>
          <p className="m-0 text-[13px] text-muted">Pick one student or several. Each gets their own copy and hands in separately.</p>
        </fieldset>

        <label className={label}>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={MAX_TITLE} required placeholder="For example: Comprehension, finding the main idea" className={input} />
        </label>
        <label className={label}>
          Instructions
          <textarea
            rows={4}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            maxLength={MAX_INSTRUCTIONS}
            required
            placeholder="What should they do, and how?"
            className="box-border w-full resize-y rounded-xl border border-line-strong px-3.5 py-3 text-[15px] leading-[1.5] font-normal"
          />
        </label>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">
            Worksheet or reading <span className="font-medium text-muted">(optional)</span>
          </span>
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const f = e.target.files?.[0];
              setError("");
              if (!f) return;
              if (!ACCEPT.split(",").includes(f.type)) return setError("Add a photo (JPG, PNG, WebP or HEIC) or a PDF.");
              if (f.size > 10 * 1024 * 1024 && f.type === "application/pdf") return setError("That PDF is over 10 MB.");
              setFile(f);
            }}
          />
          {file ? (
            <div className="flex items-center gap-2.5 rounded-xl bg-surface px-3.5 py-3 text-sm">
              <PaperclipIcon size={18} />
              <span className="min-w-0 flex-1 truncate font-semibold">{file.name}</span>
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  if (fileRef.current) fileRef.current.value = "";
                }}
                className="cursor-pointer border-0 bg-transparent font-semibold text-muted hover:text-ink"
              >
                Remove
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex min-h-[72px] cursor-pointer items-center justify-center gap-2.5 rounded-[14px] border-[1.5px] border-dashed border-line-strong bg-[#F9FAFB] text-[15px] font-semibold text-ink"
            >
              <PaperclipIcon />
              Add a PDF or photo, up to 10 MB
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-3.5">
          <label className={`${label} flex-[1_1_180px]`}>
            Due date
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required className={input} />
          </label>
          <label className={`${label} flex-[1_1_140px]`}>
            Time
            <input type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} required className={input} />
          </label>
          <label className={`${label} flex-[1_1_140px]`}>
            Score out of
            <input type="number" min={1} max={1000} value={outOf} onChange={(e) => setOutOf(e.target.value)} placeholder="Comment only" className={input} />
          </label>
        </div>
        <p className="-mt-2.5 mb-0 text-[13px] text-muted">Leave the score empty to send back a comment only. Times are in {zoneLabel}.</p>

        <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
          <legend className="mb-2.5 p-0 text-sm font-semibold">How they hand it in</legend>
          <label className="flex min-h-11 items-center gap-2.5 text-[15px]">
            <input type="checkbox" checked={allowFiles} onChange={(e) => setAllowFiles(e.target.checked)} className="size-5 accent-[var(--color-brand)]" />A photo or PDF of their work
          </label>
          <label className="flex min-h-11 items-center gap-2.5 text-[15px]">
            <input type="checkbox" checked={allowText} onChange={(e) => setAllowText(e.target.checked)} className="size-5 accent-[var(--color-brand)]" />
            Typing their answer
          </label>
        </fieldset>

        <p className="m-0 rounded-[14px] bg-sky-tint px-3.5 py-3 text-sm leading-[1.5] text-brand-dark">
          {first ? `${first} gets` : "Each student gets"} an email and sees it on their Home page. Parents can see it too. We remind them the day before it&apos;s due.
        </p>

        {error && (
          <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2.5">
          <Link href="/assignments" className="inline-flex min-h-12 items-center rounded-[10px] border border-line-strong px-4.5 text-[15px] font-semibold text-ink no-underline">
            Cancel
          </Link>
          <button type="submit" disabled={pending || n === 0} className="min-h-12 cursor-pointer rounded-[10px] border-0 bg-brand px-5.5 text-[15px] font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60">
            <ButtonSpinner pending={pending} pendingLabel="Setting…">
              {n > 1 ? `Set for ${n} students` : "Set assignment"}
            </ButtonSpinner>
          </button>
        </div>
      </form>

      <aside aria-label="Preview" className="flex max-w-[400px] min-w-0 flex-[1_1_320px] flex-col gap-2.5">
        <p className="m-0 text-[13px] font-semibold tracking-[0.06em] text-muted uppercase">What {first ?? "students"} will see</p>
        <div style={themeStyle} className="flex flex-col gap-3 rounded-3xl border-t-[6px] border-brand bg-white p-5">
          <span className="self-start rounded-full bg-[var(--accent-soft,#E8F6FB)] px-2.5 py-1 text-[13px] font-semibold text-brand-dark">
            New from {teacherFirst}
            {dueShown ? ` · due ${dueShown}` : ""}
          </span>
          <p className="m-0 text-lg font-semibold">{title || "Your title"}</p>
          <p className="m-0 text-[15px] leading-[1.55] whitespace-pre-line text-muted">{instructions || "Your instructions"}</p>
          {file && (
            <span className="flex items-center gap-2 text-sm font-semibold">
              <PaperclipIcon size={16} />
              {file.name}
            </span>
          )}
          <span className="flex min-h-11 items-center justify-center rounded-[10px] bg-brand text-[15px] font-semibold text-white">Hand in my work</span>
        </div>
      </aside>
    </div>
  );
}
