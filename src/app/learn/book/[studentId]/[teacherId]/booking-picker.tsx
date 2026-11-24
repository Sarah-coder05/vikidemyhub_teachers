"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { FormAlert } from "@/components/auth/ui";
import { Avatar } from "@/components/avatar";
import { todayIn } from "@/lib/availability";
import { addDays, classTime, clock, mondayOf, utcToZoned, type Slot } from "@/lib/slots";
import { downloadIcs, shortZoneName, useDeviceTimeZone } from "@/lib/use-time-zone";
import { bookClasses, rescheduleClass } from "../../../actions";
import { ButtonSpinner } from "@/components/loading";

type Props = {
  studentId: string;
  teacherId: string;
  studentName: string;
  isSelf: boolean;
  teacher: { fullName: string; firstName: string; photoUrl: string | null; slug: string | null };
  slots: Slot[];
  /** Class credits not yet booked. */
  creditsLeft: number;
  minNoticeHours: number;
  /** Set when moving one booked class to a new time. */
  move: { id: string; startsAt: string } | null;
  nowIso: string;
  /** The learner's chosen time zone; the device's zone is used when not set. */
  zone?: string | null;
};

const dayHead = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  return {
    dow: new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(d),
    long: new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(d),
    num: d.getUTCDate(),
  };
};

/** "16 – 22 Nov", "30 Nov – 6 Dec" */
function weekLabel(monday: string) {
  const end = addDays(monday, 6);
  const f = (s: string, month: boolean) =>
    new Intl.DateTimeFormat("en-GB", { day: "numeric", month: month ? "short" : undefined, timeZone: "UTC" }).format(new Date(`${s}T12:00:00Z`));
  return monday.slice(5, 7) === end.slice(5, 7) ? `${f(monday, false)} – ${f(end, true)}` : `${f(monday, true)} – ${f(end, true)}`;
}

export function BookingPicker(props: Props) {
  const device = useDeviceTimeZone();
  const zone = device && (props.zone || device);
  if (!zone) {
    return <div aria-busy="true" className="h-[420px] rounded-3xl bg-white" />;
  }
  return <Picker {...props} zone={zone} />;
}

function Picker({ studentId, teacherId, studentName, isSelf, teacher, slots, creditsLeft: left, minNoticeHours, move, nowIso, zone }: Props & { zone: string }) {
  const router = useRouter();
  const whose = isSelf ? "Your" : `${studentName}'s`;
  const max = move ? 1 : left;

  // Slots grouped by the learner's own dates.
  const byDate = useMemo(() => {
    const m = new Map<string, Slot[]>();
    for (const s of slots) {
      const { date } = utcToZoned(new Date(s.start), zone);
      m.set(date, [...(m.get(date) ?? []), s]);
    }
    return m;
  }, [slots, zone]);
  const openSet = useMemo(() => new Set(slots.filter((s) => !s.tooSoon).map((s) => s.start)), [slots]);

  const firstWeek = mondayOf(todayIn(zone, new Date(nowIso)));
  const lastDate = slots.length ? utcToZoned(new Date(slots[slots.length - 1].start), zone).date : firstWeek;
  const lastWeek = mondayOf(lastDate);
  // Start on the first week that has an open time.
  const firstOpen = slots.find((s) => !s.tooSoon);
  const [week, setWeek] = useState(firstOpen ? mondayOf(utcToZoned(new Date(firstOpen.start), zone).date) : firstWeek);

  const [picks, setPicks] = useState<string[]>([]);
  const [repeat, setRepeat] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<string[] | null>(null);
  const [pending, start] = useTransition();

  // "Repeat every week": the same times in later weeks, while they're free, until the classes run out.
  const planned = useMemo(() => {
    const sorted = [...picks].sort();
    if (!repeat || !sorted.length || move) return sorted;
    const out = [...sorted];
    for (let k = 1; k <= 12 && out.length < max; k++) {
      for (const p of sorted) {
        if (out.length >= max) break;
        const next = new Date(Date.parse(p) + k * 7 * 86_400_000).toISOString();
        if (openSet.has(next) && !out.includes(next)) out.push(next);
      }
    }
    return out.sort();
  }, [picks, repeat, max, openSet, move]);
  const weeksSpan = planned.length
    ? Math.floor((Date.parse(planned[planned.length - 1]) - Date.parse(mondayOf(utcToZoned(new Date(planned[0]), zone).date))) / (7 * 86_400_000)) + 1
    : 0;

  function toggle(s: string) {
    setError("");
    setPicks((list) => {
      if (list.includes(s)) return list.filter((x) => x !== s);
      if (move) return [s];
      return list.length < max ? [...list, s] : list;
    });
  }

  function confirm() {
    if (!planned.length) return;
    setError("");
    start(async () => {
      if (move) {
        const res = await rescheduleClass(move.id, planned[0], zone).catch(() => ({ ok: false as const, error: "We couldn't move the class. Check your connection and try again.", refresh: false }));
        if (res.ok) setDone(planned);
        else {
          setError(res.error);
          if (res.refresh) {
            setPicks([]);
            router.refresh();
          }
        }
        return;
      }
      const res = await bookClasses(studentId, teacherId, planned, zone).catch(() => ({
        ok: false as const,
        error: "We couldn't book. Check your connection and try again.",
        refresh: false,
      }));
      if (res.ok) {
        setDone(res.starts);
        router.refresh();
      } else {
        setError(res.error);
        if (res.refresh) {
          setPicks([]);
          router.refresh();
        }
      }
    });
  }

  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const n = planned.length;

  return (
    <div className="flex flex-wrap items-start gap-5">
      {/* Calendar ---------------------------------------------------------------------- */}
      <section aria-labelledby="book-heading" className="box-border flex min-w-0 flex-[999_1_640px] flex-col gap-5 rounded-3xl bg-white p-[clamp(18px,2.4vw,28px)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Avatar url={teacher.photoUrl} name={teacher.fullName} size={44} />
            <div>
              <h1 id="book-heading" className="m-0 text-[clamp(22px,2.6vw,26px)] font-medium tracking-[-0.01em]">
                {move ? (isSelf ? "Move your class" : `Move ${studentName}'s class`) : `Book with ${teacher.firstName}`}
              </h1>
              <p className="m-0 text-sm text-muted">Times in your time zone: {shortZoneName(zone)}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Previous week"
              disabled={week <= firstWeek}
              onClick={() => setWeek(addDays(week, -7))}
              className="flex size-11 cursor-pointer items-center justify-center rounded-full border border-line-strong bg-white text-lg disabled:cursor-default disabled:opacity-40"
            >
              ‹
            </button>
            <span aria-live="polite" className="min-w-[110px] text-center text-[15px] font-semibold tabular-nums">
              {weekLabel(week)}
            </span>
            <button
              type="button"
              aria-label="Next week"
              disabled={week >= lastWeek}
              onClick={() => setWeek(addDays(week, 7))}
              className="flex size-11 cursor-pointer items-center justify-center rounded-full border border-line-strong bg-white text-lg disabled:cursor-default disabled:opacity-40"
            >
              ›
            </button>
          </div>
        </div>

        {slots.length === 0 ? (
          <p className="m-0 rounded-2xl bg-surface px-5 py-6 text-center text-[15px] text-muted">
            {teacher.firstName} has no free times to book right now. Please check back soon.
          </p>
        ) : (
          <div className="-mx-1 overflow-x-auto px-1 pb-1">
            <div className="grid min-w-[700px] grid-cols-7 gap-2.5">
              {days.map((d) => {
                const head = dayHead(d);
                const daySlots = byDate.get(d) ?? [];
                const anySoon = daySlots.some((s) => s.tooSoon);
                return (
                  <div key={d} role="group" aria-label={head.long} className="flex flex-col gap-2">
                    <div className="rounded-xl bg-surface py-2 text-center">
                      <p className="m-0 text-[13px] text-muted">{head.dow}</p>
                      <p className="m-0 text-xl font-semibold">{head.num}</p>
                    </div>
                    {daySlots.map((s) => {
                      const on = picks.includes(s.start);
                      const repeated = !on && planned.includes(s.start);
                      const label = clock(s.start, zone);
                      return (
                        <button
                          key={s.start}
                          type="button"
                          aria-pressed={on || repeated}
                          disabled={s.tooSoon}
                          onClick={() => toggle(s.start)}
                          aria-label={`${head.long}, ${label}${s.tooSoon ? ", too soon to book" : repeated ? ", repeats weekly" : ""}`}
                          className={`min-h-11 rounded-[10px] border text-[15px] font-semibold tabular-nums ${
                            s.tooSoon
                              ? "cursor-not-allowed border-dashed border-line-strong bg-surface text-muted line-through opacity-70"
                              : on
                                ? "cursor-pointer border-brand bg-brand text-white"
                                : repeated
                                  ? "cursor-pointer border-brand bg-sky-tint text-brand-dark"
                                  : "cursor-pointer border-line-strong bg-white text-ink hover:border-ink"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                    {daySlots.length === 0 && <p className="m-0 px-1 py-3 text-center text-[13px] text-muted">No times</p>}
                    {anySoon && (
                      <p className="m-0 text-center text-xs leading-[1.4] text-muted">Book at least {minNoticeHours} hours ahead</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Summary ----------------------------------------------------------------------- */}
      <aside
        aria-label={move ? "Your new time" : "Your bookings"}
        className="sticky top-6 box-border flex min-w-0 flex-[1_1_320px] flex-col gap-4 rounded-3xl rounded-bl-md bg-white p-6 shadow-[0_12px_32px_rgba(16,24,40,0.08)] max-[960px]:static"
      >
        {done ? (
          <div role="status" className="flex flex-col items-center gap-3 py-3 text-center">
            <span aria-hidden="true" className="flex size-[60px] items-center justify-center rounded-full bg-brand text-white">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </span>
            <p className="m-0 text-xl font-semibold">
              {move
                ? "Class moved"
                : `${done.length} ${done.length === 1 ? "class" : "classes"} booked${isSelf ? "" : ` for ${studentName}`}`}
            </p>
            <p className="m-0 text-[15px] leading-[1.6] text-muted">
              {move
                ? `It's now on ${classTime(done[0], zone, { weekday: "long" })}. We've let ${teacher.firstName} know.`
                : `We've emailed you and ${teacher.firstName} the times.`}
            </p>
            <button
              type="button"
              onClick={() => downloadIcs("vikidemy-classes.ics", `Class with ${teacher.firstName}`, done)}
              className="flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[10px] border border-line-strong bg-white text-base font-semibold text-ink hover:border-ink"
            >
              Add to my calendar
            </button>
            <Link
              href="/learn"
              className="flex min-h-[52px] w-full items-center justify-center rounded-[10px] bg-brand text-base font-semibold text-white hover:bg-brand-dark"
            >
              Go to my classes
            </Link>
          </div>
        ) : move ? (
          <>
            <h2 className="m-0 text-xl font-semibold">Pick a new time</h2>
            <p className="m-0 rounded-2xl bg-surface px-4 py-3 text-[15px]">
              <span className="text-muted">Now: </span>
              <span className="font-semibold">{classTime(move.startsAt, zone)}</span>
              {planned[0] && (
                <>
                  <br />
                  <span className="text-muted">New: </span>
                  <span className="font-semibold text-brand-dark">{classTime(planned[0], zone)}</span>
                </>
              )}
            </p>
            {error && <FormAlert error={error} />}
            <button
              type="button"
              onClick={confirm}
              disabled={!n || pending}
              aria-busy={pending}
              className="flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[10px] border-0 bg-brand text-base font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-line disabled:text-muted aria-busy:cursor-wait aria-busy:bg-brand aria-busy:text-white"
            >
              <ButtonSpinner pending={pending} pendingLabel="Moving…">
                {n ? "Move class" : "Pick a time"}
              </ButtonSpinner>
            </button>
            <Link href="/learn" className="text-center text-sm font-semibold text-brand-dark underline-offset-2 hover:underline">
              Keep the current time
            </Link>
          </>
        ) : left === 0 ? (
          <>
            <h2 className="m-0 text-xl font-semibold">{whose} classes</h2>
            <p className="m-0 text-[15px] leading-[1.6] text-muted">
              {isSelf ? "You have" : `${studentName} has`} no class credits left with {teacher.firstName}. Every class credit is booked or used.
            </p>
            {teacher.slug && (
              <Link
                href={`/t/${teacher.slug}/buy`}
                className="flex min-h-[52px] items-center justify-center rounded-[10px] bg-brand text-base font-semibold text-white hover:bg-brand-dark"
              >
                Buy more class credits
              </Link>
            )}
            <Link href="/learn" className="text-center text-sm font-semibold text-brand-dark underline-offset-2 hover:underline">
              Go to my classes
            </Link>
          </>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="m-0 text-xl font-semibold">{whose} classes</h2>
              <span className="text-sm whitespace-nowrap text-muted tabular-nums">
                Uses {n} of {isSelf ? "your" : `${studentName}'s`} {left} {left === 1 ? "class credit" : "class credits"}
              </span>
            </div>
            <div aria-hidden="true" className="h-2 rounded-full bg-line">
              <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${Math.round((n / left) * 100)}%` }} />
            </div>
            {n === 0 ? (
              <p className="m-0 rounded-2xl bg-surface px-5 py-6 text-center text-[15px] text-muted">Tap a time on the calendar to add it here.</p>
            ) : (
              <ul className="m-0 flex max-h-[260px] list-none flex-col gap-1.5 overflow-y-auto p-0">
                {planned.map((s) => (
                  <li key={s} className="flex items-center justify-between gap-2 rounded-xl bg-surface py-1 pr-1 pl-3.5 text-[15px]">
                    <span>
                      <span className="font-semibold">{classTime(s, zone)}</span>
                      {!picks.includes(s) && <span className="text-[13px] text-muted"> · weekly</span>}
                    </span>
                    {picks.includes(s) && (
                      <button
                        type="button"
                        onClick={() => toggle(s)}
                        aria-label={`Remove ${classTime(s, zone)}`}
                        className="flex size-9 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-base hover:bg-white"
                      >
                        ×
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {left > 1 && (
              <label className="flex cursor-pointer items-start gap-3 text-[15px]">
                <input
                  type="checkbox"
                  checked={repeat}
                  disabled={!picks.length}
                  onChange={(e) => setRepeat(e.target.checked)}
                  className="mt-0.5 size-5 flex-none accent-brand"
                />
                <span>
                  Repeat these times every week
                  <span className="block text-[13px] text-muted">
                    {!picks.length
                      ? "Pick at least one time first"
                      : repeat
                        ? `Books ${n} ${n === 1 ? "class" : "classes"} over ${weeksSpan} ${weeksSpan === 1 ? "week" : "weeks"}${
                            n < left ? ` (the other weeks aren't free)` : ""
                          }`
                        : `Repeats your picks each week until your ${left} class credits are used`}
                  </span>
                </span>
              </label>
            )}
            {error && <FormAlert error={error} />}
            <button
              type="button"
              onClick={confirm}
              disabled={!n || pending}
              aria-busy={pending}
              className="flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[10px] border-0 bg-brand text-base font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-line disabled:text-muted aria-busy:cursor-wait aria-busy:bg-brand aria-busy:text-white"
            >
              <ButtonSpinner pending={pending} pendingLabel="Booking…">
                {n ? `Book ${n} ${n === 1 ? "class" : "classes"}` : "Pick a time"}
              </ButtonSpinner>
            </button>
            <p className="m-0 text-[13px] leading-[1.5] text-muted">
              Cancel 24 hours or more before a class and you get the class credit back. From 1 to 24 hours before, you can reschedule.
            </p>
          </>
        )}
      </aside>
    </div>
  );
}
