"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Avatar } from "@/components/avatar";
import { changeRule, relativeTime, RULE_LABEL } from "@/lib/learner-rules";
import { clock, utcToZoned } from "@/lib/slots";
import { cancelClass, rescheduleClass } from "../actions";
import { ButtonSpinner } from "@/components/loading";

export type ClassItem = {
  id: string;
  startsAt: string;
  endsAt: string;
  status: "booked" | "cancelled";
  cancelledBy: "learner" | "teacher" | null;
  /** On a class that wasn't cancelled: the teacher never joined, so the class credit came back. */
  creditReturned: boolean;
  teacherId: string;
  teacherName: string;
  teacherPhoto: string | null;
  subject: string;
};

const fmt = (zone: string, o: Intl.DateTimeFormatOptions) => (iso: string) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: zone }).format(new Date(iso));

export function ClassesView({
  items,
  slots,
  zone,
  nowIso,
  studentName,
  isSelf,
  readOnly = false,
}: {
  items: ClassItem[];
  slots: Record<string, string[]>;
  zone: string;
  nowIso: string;
  studentName: string;
  isSelf: boolean;
  /** A child signed in as themselves: they can join classes, but only their parent can move or cancel them. */
  readOnly?: boolean;
}) {
  const now = new Date(nowIso);
  const upcoming = useMemo(
    () => items.filter((i) => i.status === "booked" && Date.parse(i.endsAt) > now.getTime()).sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, nowIso],
  );
  const past = useMemo(
    () => items.filter((i) => !(i.status === "booked" && Date.parse(i.endsAt) > now.getTime())).sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, nowIso],
  );
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const list = tab === "upcoming" ? upcoming : past;
  const [selectedId, setSelectedId] = useState<string | null>(upcoming[0]?.id ?? null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const selected = items.find((i) => i.id === selectedId) ?? null;

  const weekday = fmt(zone, { weekday: "short" });
  const dayNum = fmt(zone, { day: "numeric" });
  const today = utcToZoned(now, zone).date;
  const span = (i: ClassItem) => `${clock(i.startsAt, zone)} – ${clock(i.endsAt, zone)}`;

  function open(id: string) {
    setSelectedId(id);
    setSheetOpen(true);
  }

  return (
    <div className="flex flex-wrap items-start gap-5">
      <section aria-label="Classes" className="box-border flex min-w-0 flex-[999_1_560px] flex-col gap-4 rounded-3xl bg-white p-[clamp(16px,2.4vw,28px)]">
        <div role="tablist" aria-label="Which classes" className="flex gap-1 self-start rounded-full bg-surface p-1">
          {(["upcoming", "past"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`min-h-11 cursor-pointer rounded-full border-0 px-[18px] text-[15px] ${tab === t ? "bg-white font-semibold text-ink shadow-[0_1px_3px_rgba(16,24,40,0.12)]" : "bg-transparent font-medium text-muted"}`}
            >
              {t === "upcoming" ? `Upcoming (${upcoming.length})` : "Past"}
            </button>
          ))}
        </div>

        {list.length === 0 ? (
          <p className="m-0 rounded-2xl bg-surface px-5 py-6 text-center text-[15px] text-muted">
            {tab === "upcoming" ? "No classes booked yet." : "No past classes yet."}
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {list.map((i) => {
              const on = i.id === selectedId;
              const isPast = tab === "past";
              const rule = changeRule(i.startsAt, now);
              const chip = isPast
                ? i.status === "cancelled"
                  ? i.cancelledBy === "teacher"
                    ? { text: `Cancelled by ${i.teacherName.split(" ")[0]}`, cls: "bg-surface text-muted" }
                    : { text: "Cancelled", cls: "bg-surface text-muted" }
                  : i.creditReturned
                    ? { text: `${i.teacherName.split(" ")[0]} didn't join`, cls: "bg-surface text-muted" }
                    : { text: "Done", cls: "bg-[#ECFDF3] text-[#067647]" }
                : Date.parse(i.startsAt) <= now.getTime()
                  ? { text: "In class now", cls: "bg-sky-tint text-brand-dark" }
                  : rule === "move_only"
                  ? { text: RULE_LABEL.move_only, cls: "bg-warn-tint text-[#93370D]" }
                  : rule === "locked"
                    ? { text: RULE_LABEL.locked, cls: "bg-sky-tint text-brand-dark" }
                    : { text: RULE_LABEL.cancel_or_move, cls: "bg-surface text-ink" };
              const sub = isPast
                ? i.status === "cancelled" || i.creditReturned
                  ? "Class credit returned"
                  : "Summary not sent yet"
                : relativeTime(i.startsAt, now, utcToZoned(new Date(i.startsAt), zone).date === today);
              return (
                <li key={i.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => open(i.id)}
                    className={`flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border bg-white p-3 text-left text-ink ${on ? "border-brand bg-sky-tint/40 shadow-[0_0_0_1px_var(--color-brand)]" : "border-line hover:border-line-strong"}`}
                  >
                    <span className={`flex w-14 flex-none flex-col items-center rounded-xl py-1.5 ${isPast ? "bg-surface text-muted" : "bg-surface"}`}>
                      <span className="text-[13px]">{weekday(i.startsAt)}</span>
                      <span className="text-[22px] leading-none font-semibold">{dayNum(i.startsAt)}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-base font-semibold ${i.status === "cancelled" ? "text-muted line-through" : ""}`}>{span(i)}</span>
                      <span className="block truncate text-sm text-muted">{sub}</span>
                    </span>
                    <span className={`flex-none rounded-full px-2.5 py-1 text-[13px] font-semibold whitespace-nowrap ${chip.cls}`}>{chip.text}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <p className="m-0 flex gap-2.5 rounded-2xl bg-surface px-4 py-3.5 text-sm leading-[1.6]">
          <span aria-hidden="true" className="mt-0.5 flex size-[18px] flex-none items-center justify-center rounded-full border-[1.5px] border-brand text-[11px] font-bold text-brand">
            i
          </span>
          <span>
            <strong>Class rules:</strong> 24 hours or more before a class, you can cancel it (you get the class credit back) or move it. Between 1 and 24 hours,
            you can only move it. Less than 1 hour before, it can&apos;t be changed.{" "}
            <Link href="/terms#class-rules" className="font-semibold text-brand-dark underline underline-offset-2">
              Full rules
            </Link>
          </span>
        </p>
      </section>

      {selected && (
        <>
          {sheetOpen && <div aria-hidden="true" onClick={() => setSheetOpen(false)} className="fixed inset-0 z-30 hidden bg-ink/40 max-sm:block" />}
          <ClassPanel
            key={selected.id}
            c={selected}
            now={now}
            zone={zone}
            who={isSelf ? "You" : studentName}
            slots={slots[selected.teacherId] ?? []}
            readOnly={readOnly}
            open={sheetOpen}
            onClose={() => setSheetOpen(false)}
          />
        </>
      )}
    </div>
  );
}

function ClassPanel({
  c,
  now,
  zone,
  who,
  slots,
  readOnly,
  open,
  onClose,
}: {
  c: ClassItem;
  now: Date;
  zone: string;
  who: string;
  slots: string[];
  readOnly: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"view" | "move" | "cancel" | "done">("view");
  const [target, setTarget] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [doneText, setDoneText] = useState("");
  const [pending, start] = useTransition();

  const isUpcoming = c.status === "booked" && Date.parse(c.endsAt) > now.getTime();
  const rule = changeRule(c.startsAt, now);
  const longDay = fmt(zone, { weekday: "long", day: "numeric", month: "long" })(c.startsAt);
  const isToday = utcToZoned(new Date(c.startsAt), zone).date === utcToZoned(now, zone).date;
  const joinAt = clock(new Date(Date.parse(c.startsAt) - 10 * 60_000).toISOString(), zone);
  const teacherFirst = c.teacherName.split(" ")[0];

  // Free times grouped by day (the class's own time is left out).
  const groups = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const s of slots) {
      if (s === c.startsAt) continue;
      const d = utcToZoned(new Date(s), zone).date;
      m.set(d, [...(m.get(d) ?? []), s]);
    }
    return [...m.entries()].slice(0, 14);
  }, [slots, zone, c.startsAt]);

  function move() {
    if (!target) return;
    setError("");
    start(async () => {
      const res = await rescheduleClass(c.id, target, zone).catch(() => ({ ok: false as const, error: "Check your connection and try again.", refresh: false }));
      if (res.ok) {
        setDoneText(`Moved to ${fmt(zone, { weekday: "long", day: "numeric", month: "short" })(target)} at ${clock(target, zone)}. We've told ${teacherFirst}.`);
        setMode("done");
        router.refresh();
      } else {
        setError(res.error);
        if (res.refresh) router.refresh();
      }
    });
  }

  function cancel() {
    setError("");
    start(async () => {
      const res = await cancelClass(c.id, reason).catch(() => ({ ok: false as const, error: "Check your connection and try again.", refresh: false }));
      if (res.ok) {
        setDoneText(
          `Cancelled. ${who} ${who === "You" ? "get" : "gets"} the class credit back${typeof res.creditsLeft === "number" ? ` (${res.creditsLeft} ${res.creditsLeft === 1 ? "class credit" : "class credits"} left)` : ""}. We've told ${teacherFirst}.`,
        );
        setMode("done");
        router.refresh();
      } else {
        setError(res.error);
        if (res.refresh) router.refresh();
      }
    });
  }

  const btn = "flex min-h-12 w-full cursor-pointer items-center justify-center rounded-[12px] text-base font-semibold";

  return (
    <aside
      aria-labelledby="class-panel-heading"
      className={`sticky top-24 box-border flex min-w-0 flex-[1_1_320px] flex-col gap-4 rounded-3xl bg-white p-6 shadow-[0_12px_32px_rgba(16,24,40,0.06)] max-sm:fixed max-sm:inset-x-0 max-sm:top-auto max-sm:bottom-0 max-sm:z-40 max-sm:max-h-[85vh] max-sm:overflow-y-auto max-sm:rounded-b-none max-sm:pb-8 ${
        open ? "" : "max-sm:hidden"
      }`}
    >
      <div aria-hidden="true" className="mx-auto -mt-2 hidden h-1.5 w-10 rounded-full bg-line-strong max-sm:block" />
      <div className="flex items-start gap-3">
        <Avatar url={c.teacherPhoto} name={c.teacherName} size={48} />
        <div className="min-w-0 flex-1">
          <h2 id="class-panel-heading" className="m-0 text-xl leading-tight font-semibold">
            {longDay}
          </h2>
          <p className="m-0 text-sm text-muted">
            {clock(c.startsAt, zone)} – {clock(c.endsAt, zone)} · {c.subject} with {teacherFirst}
          </p>
        </div>
        <button type="button" onClick={onClose} className="hidden min-h-11 cursor-pointer border-0 bg-transparent px-2 text-[15px] font-semibold text-brand-dark max-sm:block">
          Close
        </button>
      </div>

      {mode === "done" ? (
        <p role="status" className="m-0 rounded-2xl bg-[#ECFDF3] px-4 py-3.5 text-[15px] text-[#067647]">
          {doneText}
        </p>
      ) : !isUpcoming ? (
        <p className="m-0 text-[15px] leading-[1.6] text-muted">
          {c.status === "cancelled"
            ? c.cancelledBy === "teacher"
              ? `${teacherFirst} cancelled this class. ${who} got the class credit back.`
              : `This class was cancelled. ${who} got the class credit back.`
            : c.creditReturned
              ? `${teacherFirst} didn't join this class, so ${who === "You" ? "you" : who} got the class credit back.`
              : `This class has ended. ${teacherFirst}'s summary hasn't been sent yet.`}
        </p>
      ) : (
        <>
          <span className="self-start rounded-full bg-sky-tint px-3 py-1 text-[13px] font-semibold text-brand-dark">
            {relativeTime(c.startsAt, now, isToday)}
          </span>
          {Date.parse(c.startsAt) - 10 * 60_000 <= now.getTime() ? (
            <Link
              href={`/learn/class/${c.id}`}
              className="flex min-h-12 items-center justify-center rounded-[12px] bg-brand text-base font-semibold text-white hover:bg-brand-dark"
            >
              Join class
            </Link>
          ) : (
            isToday && (
              <p className="m-0 rounded-2xl bg-surface px-4 py-3 text-[15px]">
                <strong>Join opens at {joinAt}.</strong>{" "}
                <Link href={`/learn/class/${c.id}`} className="font-semibold text-brand-dark underline">
                  Get ready
                </Link>
              </p>
            )
          )}

          {readOnly && (
            <p className="m-0 text-[15px] leading-[1.6] text-muted">If this class needs to move or be cancelled, ask your parent. They can change it from their account.</p>
          )}

          {mode === "view" && !readOnly && (
            <>
              <p className="m-0 text-[15px] leading-[1.6] text-muted">
                {rule === "cancel_or_move"
                  ? `This class is more than 24 hours away. You can cancel it and ${who === "You" ? "get" : `${who} gets`} the class credit back, or move it to another time.`
                  : rule === "move_only"
                    ? "Too late to cancel. You can still move it."
                    : Date.parse(c.startsAt) <= now.getTime()
                      ? "This class has started, so it can't be changed now."
                      : "This class starts within the hour, so it can't be changed now."}
              </p>
              {rule !== "locked" && (
                <button type="button" onClick={() => setMode("move")} className={`${btn} border-0 bg-brand text-white hover:bg-brand-dark`}>
                  Reschedule
                </button>
              )}
              {rule === "cancel_or_move" && (
                <button type="button" onClick={() => setMode("cancel")} className={`${btn} border border-line-strong bg-white text-[#B42318] hover:border-[#B42318]`}>
                  Cancel class
                </button>
              )}
            </>
          )}

          {mode === "move" && (
            <div className="flex flex-col gap-3">
              <p className="m-0 text-[15px] font-semibold">Pick a new time</p>
              {groups.length === 0 ? (
                <p className="m-0 text-sm text-muted">{teacherFirst} has no other free times right now.</p>
              ) : (
                <div className="flex max-h-[320px] flex-col gap-3 overflow-y-auto pr-1">
                  {groups.map(([d, list]) => (
                    <div key={d} role="group" aria-label={fmt("UTC", { weekday: "long", day: "numeric", month: "long" })(`${d}T12:00:00Z`)}>
                      <p className="m-0 mb-1.5 text-[13px] font-semibold text-muted">
                        {fmt("UTC", { weekday: "short", day: "numeric", month: "short" })(`${d}T12:00:00Z`)}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {list.map((s) => (
                          <button
                            key={s}
                            type="button"
                            aria-pressed={target === s}
                            onClick={() => setTarget(s)}
                            className={`min-h-11 cursor-pointer rounded-[10px] border px-3 text-[15px] font-semibold tabular-nums ${target === s ? "border-brand bg-brand text-white" : "border-line-strong bg-white text-ink hover:border-ink"}`}
                          >
                            {clock(s, zone)}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <button type="button" disabled={!target || pending}
              aria-busy={pending} onClick={move} className={`${btn} border-0 bg-brand text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-line disabled:text-muted aria-busy:cursor-wait aria-busy:bg-brand aria-busy:text-white`}>
                <ButtonSpinner pending={pending} pendingLabel="Moving…">
                  {target ? `Move to ${fmt(zone, { weekday: "short", day: "numeric", month: "short" })(target)}, ${clock(target, zone)}` : "Pick a time"}
                </ButtonSpinner>
              </button>
              <button type="button" onClick={() => setMode("view")} className="min-h-11 cursor-pointer border-0 bg-transparent text-[15px] font-semibold text-brand-dark">
                Back
              </button>
            </div>
          )}

          {mode === "cancel" && (
            <div className="flex flex-col gap-3 rounded-2xl border border-[#FDA29B] p-4">
              <p className="m-0 text-[15px]">
                Cancel this class? {who} {who === "You" ? "get" : "gets"} the class credit back to book another time.
              </p>
              <label htmlFor="cancel-reason" className="text-sm font-semibold">
                Reason for {teacherFirst} <span className="font-normal text-muted">(optional)</span>
              </label>
              <textarea
                id="cancel-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
                rows={3}
                className="box-border w-full rounded-[10px] border border-line-strong p-3 text-[15px]"
              />
              <button type="button" disabled={pending} onClick={cancel} className={`${btn} border-0 bg-[#B42318] text-white disabled:opacity-60`}>
                <ButtonSpinner pending={pending} pendingLabel="Cancelling…">
                  Yes, cancel class
                </ButtonSpinner>
              </button>
              <button type="button" onClick={() => setMode("view")} className="min-h-11 cursor-pointer border-0 bg-transparent text-[15px] font-semibold text-ink">
                Keep it
              </button>
            </div>
          )}
        </>
      )}

      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}
    </aside>
  );
}
