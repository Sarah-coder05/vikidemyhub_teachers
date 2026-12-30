"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ChevronDownIcon } from "@/components/dashboard/nav-icons";
import { isRunningLow } from "@/lib/learner-rules";
import { selectStudent } from "./select-student";

type Item = { id: string; name: string; subject: string; creditsLeft: number; booked: number; hasBundle: boolean };

const COLOURS = ["bg-[#1EA8D1] text-ink", "bg-[#F5A623] text-ink", "bg-[#6941C6] text-white", "bg-[#12B76A] text-ink", "bg-[#EE46BC] text-ink"];

export function LearnerAvatar({ name, index, size = 32 }: { name: string; index: number; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className={`flex flex-none items-center justify-center rounded-full font-semibold ${COLOURS[index % COLOURS.length]}`}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

/** The pill in the header that picks which learner every page shows. */
export function LearnerSwitcher({ students, selectedId, inSidebar = false }: { students: Item[]; selectedId: string; inSidebar?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const selectedIndex = Math.max(0, students.findIndex((s) => s.id === selectedId));
  const selected = students[selectedIndex];

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function choose(id: string) {
    setOpen(false);
    if (id === selectedId) return;
    start(async () => {
      await selectStudent(id);
      router.refresh();
    });
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Showing ${selected?.name ?? "learner"}. Switch learner`}
        onClick={() => setOpen((o) => !o)}
        className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line-strong bg-white py-1 pr-3 pl-1 text-[15px] font-semibold text-ink ${inSidebar ? "w-full" : ""} ${pending ? "opacity-60" : ""}`}
      >
        <LearnerAvatar name={selected?.name ?? "?"} index={selectedIndex} />
        <span className={`truncate ${inSidebar ? "flex-1 text-left" : "max-w-[120px]"}`}>{selected?.name}</span>
        <ChevronDownIcon size={16} />
      </button>
      {open && (
        <div role="menu" className={`absolute z-30 mt-2 w-[280px] rounded-2xl border border-line bg-white p-2 shadow-[0_16px_40px_rgba(16,24,40,0.16)] ${inSidebar ? "left-0" : "right-0"}`}>
          {students.map((s, i) => (
            <button
              key={s.id}
              type="button"
              role="menuitemradio"
              aria-checked={s.id === selectedId}
              onClick={() => choose(s.id)}
              className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border-0 px-3 py-2.5 text-left ${s.id === selectedId ? "bg-sky-tint" : "bg-transparent hover:bg-surface"}`}
            >
              <LearnerAvatar name={s.name} index={i} size={36} />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold text-ink">{s.name}</span>
                <span className="block truncate text-[13px] text-muted">
                  {s.subject ? `${s.subject} · ` : ""}
                  {!s.hasBundle ? (
                    "No class credits yet"
                  ) : s.creditsLeft === 0 ? (
                    <span className="font-semibold text-[#B54708]">No class credits left</span>
                  ) : (
                    <span className={isRunningLow(s.creditsLeft) ? "font-semibold text-[#B54708]" : ""}>
                      {s.creditsLeft} {s.creditsLeft === 1 ? "class credit" : "class credits"} left
                    </span>
                  )}
                </span>
              </span>
            </button>
          ))}
          <Link
            href="/learn/settings#learners"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="mt-1 flex min-h-11 items-center gap-2 rounded-xl border-t border-line px-3 pt-2 text-[15px] font-semibold text-brand-dark hover:bg-surface"
          >
            + Add a child
          </Link>
        </div>
      )}
    </div>
  );
}
