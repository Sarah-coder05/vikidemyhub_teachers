"use client";

import { useState } from "react";

/** Adds or removes a value from a list. */
export function toggle(list: string[], v: string) {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

export function Chip({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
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

/** A labelled group of toggle chips, submitted as hidden inputs named `name`. */
export function ChipGroup({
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

/** "+ Add another" chip that turns into a small text box. */
export function AddChip({ onAdd, placeholder }: { onAdd: (value: string) => void; placeholder: string }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");

  function commit() {
    const v = draft.trim().replace(/\s+/g, " ").slice(0, 60);
    setDraft("");
    setAdding(false);
    if (v) onAdd(v);
  }

  if (!adding) {
    return (
      <button
        type="button"
        onClick={() => setAdding(true)}
        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-line-dashed bg-white px-4 text-[15px] font-semibold text-brand"
      >
        + Add another
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <input
        aria-label="Another subject"
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Escape") {
            setAdding(false);
            setDraft("");
          }
        }}
        placeholder={placeholder}
        maxLength={60}
        className="h-11 w-44 rounded-full border-[1.5px] border-line-strong px-4 text-[15px] focus:border-sky focus:outline-2 focus:outline-offset-1 focus:outline-sky"
      />
      <button
        type="button"
        onClick={commit}
        className="min-h-11 cursor-pointer rounded-full border-0 bg-brand px-4 text-[15px] font-semibold text-white"
      >
        Add
      </button>
    </span>
  );
}
