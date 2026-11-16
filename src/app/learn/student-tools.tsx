"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { inputClass, labelClass } from "@/components/auth/ui";
import { LEARNER_LEVELS, STUDENT_NAME_MAX } from "@/lib/learner-options";
import { addStudent, moveClasses } from "./actions";

const smallButton =
  "inline-flex min-h-11 cursor-pointer items-center rounded-[10px] border border-line-strong bg-white px-4 text-sm font-semibold text-ink hover:border-ink";
const primaryButton =
  "inline-flex min-h-11 cursor-pointer items-center rounded-[10px] border-0 bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark disabled:cursor-wait disabled:opacity-60";

/** "Move classes to another child": unused classes with one teacher go to a sibling on the same account. */
export function MoveClasses({
  fromStudent,
  fromName,
  isSelf,
  teacherId,
  teacherFirst,
  unused,
  others,
}: {
  fromStudent: string;
  fromName: string;
  isSelf: boolean;
  teacherId: string;
  teacherFirst: string;
  unused: number;
  others: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState(others[0]?.id ?? "");
  const [count, setCount] = useState(unused);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [pending, start] = useTransition();

  if (!others.length || unused < 1) return null;

  if (!open) {
    return (
      <div className="flex flex-col gap-1">
        <button type="button" onClick={() => { setOpen(true); setDone(""); }} className={`${smallButton} self-start`}>
          Move classes to another child
        </button>
        {done && <p role="status" className="m-0 text-sm font-semibold text-[#067647]">{done}</p>}
      </div>
    );
  }

  function move() {
    setError("");
    const target = others.find((o) => o.id === to);
    start(async () => {
      const res = await moveClasses(fromStudent, to, teacherId, count).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
      if (res.ok) {
        setOpen(false);
        setDone(`Moved ${count} ${count === 1 ? "class" : "classes"} to ${target?.name ?? "them"}.`);
        router.refresh();
      } else setError(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line p-4">
      <p className="m-0 text-[15px] font-semibold">
        Move {isSelf ? "your" : `${fromName}'s`} unused classes with {teacherFirst}
      </p>
      <div className="flex flex-wrap gap-3">
        <div className="min-w-[160px] flex-1">
          <label htmlFor={`move-to-${fromStudent}-${teacherId}`} className={labelClass}>
            To
          </label>
          <select id={`move-to-${fromStudent}-${teacherId}`} value={to} onChange={(e) => setTo(e.target.value)} className={inputClass}>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </div>
        <div className="w-[140px]">
          <label htmlFor={`move-count-${fromStudent}-${teacherId}`} className={labelClass}>
            How many
          </label>
          <select
            id={`move-count-${fromStudent}-${teacherId}`}
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            className={inputClass}
          >
            {Array.from({ length: unused }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="m-0 text-[13px] text-muted">Only classes that aren&apos;t booked can move. Booked classes stay with {isSelf ? "you" : fromName}.</p>
      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={move} disabled={pending} className={primaryButton}>
          {pending ? "Moving…" : `Move ${count} ${count === 1 ? "class" : "classes"}`}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={smallButton}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** "Add a child" on the learner dashboard. */
export function AddStudent() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [level, setLevel] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${smallButton} self-start`}>
        + Add a child
      </button>
    );
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    start(async () => {
      const res = await addStudent(name, level).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
      if (res.ok) {
        setOpen(false);
        setName("");
        setLevel("");
        router.refresh();
      } else setError(res.error);
    });
  }

  return (
    <form onSubmit={save} className="box-border flex flex-col gap-4 rounded-3xl bg-white p-[clamp(20px,3vw,28px)]">
      <h2 className="m-0 text-xl font-semibold">Add a child</h2>
      <div className="flex flex-wrap gap-3">
        <div className="min-w-[200px] flex-1">
          <label htmlFor="new-student-name" className={labelClass}>
            First name
          </label>
          <input
            id="new-student-name"
            required
            autoFocus
            maxLength={STUDENT_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="min-w-[200px] flex-1">
          <label htmlFor="new-student-level" className={labelClass}>
            Class or level <span className="font-normal text-muted">(optional)</span>
          </label>
          <select id="new-student-level" value={level} onChange={(e) => setLevel(e.target.value)} className={inputClass}>
            <option value="">Choose…</option>
            {LEARNER_LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "Adding…" : "Add child"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={smallButton}>
          Cancel
        </button>
      </div>
    </form>
  );
}
