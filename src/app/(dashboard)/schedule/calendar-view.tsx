"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { FormAlert } from "@/components/auth/ui";
import { addDays, classTime, clock, utcToZoned } from "@/lib/slots";
import { teacherCancelClass, teacherRescheduleClass } from "./actions";
import { ButtonSpinner } from "@/components/loading";
import { roomClosesAt, roomOpensAt } from "@/lib/classroom-rules";

export type CalendarClass = {
  id: string;
  startsAt: string;
  endsAt: string;
  studentName: string;
  payerName: string | null;
  learnerTz: string | null;
  subject: string;
  creditsLeft: number;
  creditsBought: number;
  colour: { bg: string; fg: string };
  /** For a class that has ended: what happened (see pastClassOutcome in src/lib/students.ts). */
  ended?: { chip: string; line: string };
};

type Band = { date: string; start: number; end: number };

const HOUR_PX = 52;
const STRIPES = "repeating-linear-gradient(135deg, #E8F6FB, #E8F6FB 8px, #F3FAFD 8px, #F3FAFD 16px)";

function hourLabel(h: number) {
  const hh = h % 24;
  return `${hh % 12 === 0 ? 12 : hh % 12} ${hh < 12 ? "AM" : "PM"}`;
}

function longWeekLabel(monday: string) {
  const end = addDays(monday, 6);
  const f = (s: string, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(new Date(`${s}T12:00:00Z`));
  return monday.slice(5, 7) === end.slice(5, 7)
    ? `${f(monday, { day: "numeric" })} – ${f(end, { day: "numeric", month: "long" })}`
    : `${f(monday, { day: "numeric", month: "short" })} – ${f(end, { day: "numeric", month: "short" })}`;
}

const dayHead = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(d);
  return { dow: f({ weekday: "short" }), num: d.getUTCDate(), long: f({ weekday: "long", day: "numeric", month: "long" }) };
};

const city = (zone: string) => (zone.split("/").pop() ?? zone).replaceAll("_", " ");

type State = "done" | "live" | "soon" | "up";
function stateOf(c: CalendarClass, now: number): State {
  const s = Date.parse(c.startsAt);
  const e = Date.parse(c.endsAt);
  if (e <= now) return "done";
  if (s <= now) return "live";
  if (s - now <= 60 * 60_000) return "soon";
  return "up";
}

export function CalendarView({
  week,
  today,
  timezone,
  nowIso,
  bands,
  classes,
  freeThisWeek,
  moveSlots,
  hasAvailability,
}: {
  week: string;
  today: string;
  timezone: string;
  nowIso: string;
  bands: Band[];
  classes: CalendarClass[];
  freeThisWeek: number;
  moveSlots: string[];
  hasAvailability: boolean;
}) {
  // A clock that ticks every 30 seconds, for "Starting in…" and the red now-line.
  const [now, setNow] = useState(() => Date.parse(nowIso));
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(week, i)), [week]);
  const inWeek = days.includes(today);
  const [view, setView] = useState<"week" | "day">("week");
  const [focusDay, setFocusDay] = useState(inWeek ? today : week);
  const shownDays = view === "week" ? days : [focusDay];

  const placed = useMemo(
    () =>
      classes.map((c) => {
        const z = utcToZoned(new Date(c.startsAt), timezone);
        return { ...c, date: z.date, minutes: z.minutes };
      }),
    [classes, timezone],
  );

  // Hours shown: 8 AM – 8 PM, stretched to fit any availability or class.
  const mins = [...bands.map((b) => b.start), ...placed.map((c) => c.minutes)];
  const maxs = [...bands.map((b) => b.end), ...placed.map((c) => c.minutes + 60)];
  const firstHour = Math.min(8, ...mins.map((m) => Math.floor(m / 60)));
  const lastHour = Math.max(20, ...maxs.map((m) => Math.ceil(m / 60)));
  const hours = Array.from({ length: lastHour - firstHour + 1 }, (_, i) => firstHour + i);
  const gridHeight = (lastHour - firstHour) * HOUR_PX;
  const top = (minutes: number) => ((minutes - firstHour * 60) / 60) * HOUR_PX;
  const nowZ = utcToZoned(new Date(now), timezone);

  const defaultSelected = placed.find((c) => stateOf(c, now) !== "done") ?? placed[0];
  const [selectedId, setSelectedId] = useState<string | null>(defaultSelected?.id ?? null);
  const selected = placed.find((c) => c.id === selectedId) ?? null;

  return (
    <main className="box-border flex flex-col gap-[18px] px-[clamp(20px,3vw,44px)] pt-7 pb-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em]">{longWeekLabel(week)}</h1>
          <nav aria-label="Weeks" className="flex items-center gap-2">
            <Link
              href={`/schedule?week=${addDays(week, -7)}`}
              aria-label="Previous week"
              className="flex size-11 items-center justify-center rounded-full border border-line-strong bg-white text-lg text-ink hover:border-ink"
            >
              ‹
            </Link>
            <Link
              href="/schedule"
              aria-current={inWeek ? "page" : undefined}
              className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-white px-4 text-[15px] font-semibold text-ink hover:border-ink"
            >
              Today
            </Link>
            <Link
              href={`/schedule?week=${addDays(week, 7)}`}
              aria-label="Next week"
              className="flex size-11 items-center justify-center rounded-full border border-line-strong bg-white text-lg text-ink hover:border-ink"
            >
              ›
            </Link>
          </nav>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div role="group" aria-label="View" className="flex rounded-full bg-line p-1">
            {(["day", "week"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={`min-h-9 cursor-pointer rounded-full border-0 px-4 text-[15px] font-semibold ${
                  view === v ? "bg-white text-ink shadow-sm" : "bg-transparent text-muted"
                }`}
              >
                {v === "day" ? "Day" : "Week"}
              </button>
            ))}
          </div>
          <Link
            href="/schedule/availability"
            className="inline-flex min-h-11 items-center rounded-[12px] bg-brand px-4 text-[15px] font-semibold text-white hover:bg-brand-dark"
          >
            Edit availability
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap gap-2.5">
        <span className="rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold">
          {classes.length} {classes.length === 1 ? "class" : "classes"} this week
        </span>
        <span className="rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold">
          {freeThisWeek} free {freeThisWeek === 1 ? "slot" : "slots"} left
        </span>
      </div>

      {!hasAvailability && (
        <p className="m-0 rounded-2xl bg-warn-tint px-5 py-3.5 text-[15px]">
          Learners can&apos;t book you yet.{" "}
          <Link href="/schedule/availability" className="font-semibold text-ink underline">
            Set your weekly hours
          </Link>{" "}
          so free times appear here.
        </p>
      )}

      <div className="flex flex-wrap items-start gap-5">
        <section aria-label="Calendar" className="box-border min-w-0 flex-[999_1_640px] rounded-3xl bg-white p-5 max-sm:p-3.5">
          <ul className="m-0 mb-3 flex list-none flex-wrap gap-x-5 gap-y-1.5 p-0 text-sm text-muted">
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="size-3.5 rounded-[4px] border-l-[3px] border-[#A5DDEE]" style={{ background: STRIPES }} />
              Free for booking
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="size-3.5 rounded-[4px] bg-[#1EA8D1]" />
              Booked (colour per learner)
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="size-3.5 rounded-[4px] bg-[#1EA8D1] opacity-45" />
              Done
            </li>
          </ul>

          <div className="overflow-x-auto">
            <div className={view === "week" ? "min-w-[640px]" : ""}>
              {/* Day headings */}
              <div className="flex pl-[56px]">
                {(view === "week" ? days : days).map((d) => {
                  const h = dayHead(d);
                  const isToday = d === today;
                  const isFocus = view === "day" && d === focusDay;
                  const Tag = view === "day" ? "button" : "div";
                  return (
                    <Tag
                      key={d}
                      {...(view === "day" ? { type: "button" as const, onClick: () => setFocusDay(d), "aria-pressed": isFocus } : {})}
                      className={`m-0.5 flex flex-1 flex-col items-center gap-0.5 rounded-xl border-0 py-2 font-[inherit] ${
                        isToday ? "bg-ink text-white" : isFocus ? "bg-sky-tint text-ink" : "bg-transparent text-ink"
                      } ${view === "day" ? "cursor-pointer" : ""}`}
                    >
                      <span className="text-[13px]">{h.dow}</span>
                      <span className="text-[22px] leading-none font-semibold">{h.num}</span>
                    </Tag>
                  );
                })}
              </div>

              {/* Grid */}
              <div className="relative mt-2 flex" style={{ height: gridHeight + 24 }}>
                <div aria-hidden="true" className="w-[56px] flex-none">
                  {hours.map((h) => (
                    <div key={h} className="h-[52px] -translate-y-[7px] pr-2 text-right text-xs text-muted">
                      {hourLabel(h)}
                    </div>
                  ))}
                </div>
                {shownDays.map((d) => {
                  const h = dayHead(d);
                  const dayClasses = placed.filter((c) => c.date === d);
                  return (
                    <div key={d} role="group" aria-label={h.long} className="relative flex-1 border-l border-line">
                      {hours.slice(0, -1).map((hr) => (
                        <div key={hr} aria-hidden="true" className="h-[52px] border-t border-line" />
                      ))}
                      {bands
                        .filter((b) => b.date === d)
                        .map((b, i) => (
                          <div
                            key={i}
                            aria-hidden="true"
                            className="absolute right-0 left-0 border-l-[3px] border-[#A5DDEE]"
                            style={{ top: top(b.start), height: ((b.end - b.start) / 60) * HOUR_PX, background: STRIPES }}
                          />
                        ))}
                      {dayClasses.map((c) => {
                        const st = stateOf(c, now);
                        const on = c.id === selectedId;
                        const tag = st === "done" ? (c.ended?.chip ?? "Done") : st === "soon" ? "Starting soon" : st === "live" ? "In class now" : c.subject || "Class";
                        return (
                          <button
                            key={c.id}
                            type="button"
                            aria-pressed={on}
                            aria-label={`${c.studentName}${c.subject ? `, ${c.subject}` : ""}, ${h.long} ${clock(c.startsAt, timezone)}${
                              st === "done" ? ", done" : ""
                            }`}
                            onClick={() => setSelectedId(c.id)}
                            className="absolute right-1 left-1 z-[2] box-border flex cursor-pointer flex-col items-start justify-center overflow-hidden rounded-[10px] border-0 px-2 py-1 text-left font-[inherit]"
                            style={{
                              top: top(c.minutes) + 2,
                              height: HOUR_PX - 4,
                              background: c.colour.bg,
                              color: c.colour.fg,
                              opacity: st === "done" ? 0.45 : 1,
                              boxShadow: st === "soon" || st === "live" ? `0 0 0 3px #fff, 0 0 0 5px ${c.colour.bg}` : undefined,
                              outline: on ? "3px solid #101828" : undefined,
                              outlineOffset: 1,
                            }}
                          >
                            <span className="max-w-full truncate text-sm font-semibold">{c.studentName}</span>
                            <span className="max-w-full truncate text-xs">{tag}</span>
                          </button>
                        );
                      })}
                      {d === today && nowZ.minutes >= firstHour * 60 && nowZ.minutes <= lastHour * 60 && (
                        <div aria-hidden="true" className="absolute right-0 left-0 z-[3] h-0.5 bg-[#D92D20]" style={{ top: top(nowZ.minutes) }}>
                          <span className="absolute -top-[4px] -left-[5px] size-2.5 rounded-full bg-[#D92D20]" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          {classes.length === 0 && (
            <p className="m-0 mt-2 text-center text-[15px] text-muted">
              No classes booked this week{hasAvailability ? ". Learners book the striped times." : "."}
            </p>
          )}
        </section>

        <ClassPanel key={selected?.id ?? "none"} c={selected} now={now} timezone={timezone} moveSlots={moveSlots} />
      </div>
    </main>
  );
}

function ClassPanel({ c, now, timezone, moveSlots }: { c: CalendarClass | null; now: number; timezone: string; moveSlots: string[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "move" | "cancel">("idle");
  const [target, setTarget] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  // Free times to move to, grouped by date in the teacher's zone.
  const groups = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const s of moveSlots) {
      const d = utcToZoned(new Date(s), timezone).date;
      m.set(d, [...(m.get(d) ?? []), s]);
    }
    return [...m.entries()];
  }, [moveSlots, timezone]);

  if (!c) {
    return (
      <aside className="box-border flex min-w-0 flex-[1_1_320px] flex-col gap-2 rounded-3xl bg-white p-6">
        <h2 className="m-0 text-xl font-semibold">Class details</h2>
        <p className="m-0 text-[15px] text-muted">Pick a class on the calendar to see it here.</p>
      </aside>
    );
  }

  const st = stateOf(c, now);
  const minsLeft = Math.ceil((Date.parse(c.startsAt) - now) / 60_000);
  const badge =
    st === "done"
      ? { text: c.ended?.chip ?? "Done", cls: c.ended && c.ended.chip !== "Done" ? "bg-warn-tint text-[#B54708]" : "bg-surface text-ink" }
      : st === "live"
        ? { text: "In class now", cls: "bg-sky-tint text-brand-dark" }
        : st === "soon"
          ? { text: `Starting in ${minsLeft} ${minsLeft === 1 ? "minute" : "minutes"}`, cls: "bg-sky-tint text-brand-dark" }
          : { text: "Upcoming", cls: "bg-surface text-muted" };
  const sameZone = !c.learnerTz || clock(c.startsAt, c.learnerTz) === clock(c.startsAt, timezone);
  const learnerTime = !c.learnerTz
    ? `Same as yours (${city(timezone)})`
    : sameZone
      ? `Same as yours (${city(timezone)})`
      : `${clock(c.startsAt, c.learnerTz)} in ${city(c.learnerTz)}`;
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: timezone }).format(new Date(c.startsAt));
  const canChange = st === "up" || st === "soon";

  function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setError("");
    start(async () => {
      const res = await fn().catch(() => ({ ok: false, error: "Something went wrong. Check your connection and try again." }));
      if (res.ok) {
        setMode("idle");
        router.refresh();
      } else setError(res.error ?? "Something went wrong.");
    });
  }

  return (
    <aside
      aria-labelledby="class-heading"
      aria-live="polite"
      className="sticky top-6 box-border flex min-w-0 flex-[1_1_320px] flex-col gap-4 rounded-3xl bg-white p-6 shadow-[0_12px_32px_rgba(16,24,40,0.06)] max-[960px]:static"
    >
      <div className="flex items-center gap-3.5">
        <span
          aria-hidden="true"
          className="flex size-[52px] flex-none items-center justify-center rounded-full text-xl font-semibold"
          style={{ background: c.colour.bg, color: c.colour.fg }}
        >
          {c.studentName.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <h2 id="class-heading" className="m-0 text-xl leading-tight font-semibold">
            {c.subject ? `${c.subject} with ${c.studentName}` : `Class with ${c.studentName}`}
          </h2>
          <p className="m-0 text-sm text-muted">
            {day} · {clock(c.startsAt, timezone)} – {clock(c.endsAt, timezone)}
          </p>
        </div>
      </div>
      <span className={`self-start rounded-full px-3 py-1.5 text-[13px] font-semibold ${badge.cls}`}>{badge.text}</span>

      <dl className="m-0 flex flex-col gap-2 rounded-2xl bg-surface p-4 text-[15px]">
        {c.payerName && c.payerName.split(" ")[0] !== c.studentName && (
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Booked by</dt>
            <dd className="m-0 text-right">{c.payerName}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <dt className="text-muted">Learner&apos;s time</dt>
          <dd className="m-0 text-right">{learnerTime}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted">Class credits left</dt>
          <dd className="m-0 font-semibold tabular-nums">
            {c.creditsLeft} of {c.creditsBought}
          </dd>
        </div>
      </dl>

      {now <= roomClosesAt(c.endsAt).getTime() && (
        <div className="flex flex-col gap-1.5">
          {now >= roomOpensAt(c.startsAt).getTime() ? (
            <Link
              href={`/classroom/${c.id}`}
              className="flex min-h-[52px] items-center justify-center rounded-[12px] bg-brand text-base font-semibold text-white hover:bg-brand-dark"
            >
              Join class
            </Link>
          ) : (
            <>
              <button
                type="button"
                disabled
                className="flex min-h-[52px] cursor-not-allowed items-center justify-center rounded-[12px] border-0 bg-brand text-base font-semibold text-white opacity-50"
              >
                Join class
              </button>
              <p className="m-0 text-center text-[13px] text-muted">
                Join opens at {clock(roomOpensAt(c.startsAt).toISOString(), timezone)}, 10 minutes before the class.
              </p>
            </>
          )}
        </div>
      )}

      {canChange && mode === "idle" && (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setMode("move")}
              className="min-h-12 cursor-pointer rounded-[12px] border border-line-strong bg-white text-[15px] font-semibold text-ink hover:border-ink"
            >
              Reschedule
            </button>
            <button
              type="button"
              onClick={() => setMode("cancel")}
              className="min-h-12 cursor-pointer rounded-[12px] border border-line-strong bg-white text-[15px] font-semibold text-[#B42318] hover:border-[#B42318]"
            >
              Cancel class
            </button>
          </div>
          <p className="m-0 text-[13px] leading-[1.5] text-muted">
            If you cancel, the learner gets the class credit back and they&apos;re emailed straight away.
          </p>
        </>
      )}

      {canChange && mode === "cancel" && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#FDA29B] p-4">
          <p className="m-0 text-[15px]">
            Cancel {c.studentName}&apos;s class on {classTime(c.startsAt, timezone)}? {c.studentName} gets the class credit back and we email them.
          </p>
          <label htmlFor="cancel-note" className="text-sm font-semibold">
            Message to the family <span className="font-normal text-muted">(optional)</span>
          </label>
          <textarea
            id="cancel-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="e.g. I'm sorry, I have to travel on Thursday. Can we do Friday at 4 instead?"
            className="box-border w-full rounded-[10px] border border-line-strong p-3 text-[15px]"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => teacherCancelClass(c.id, note))}
              className="min-h-11 cursor-pointer rounded-[10px] border-0 bg-[#B42318] px-4 text-[15px] font-semibold text-white disabled:opacity-60"
            >
              <ButtonSpinner pending={pending} pendingLabel="Cancelling…">
                Yes, cancel class
              </ButtonSpinner>
            </button>
            <button
              type="button"
              onClick={() => setMode("idle")}
              className="min-h-11 cursor-pointer rounded-[10px] border border-line-strong bg-white px-4 text-[15px] font-semibold"
            >
              Keep it
            </button>
          </div>
        </div>
      )}

      {canChange && mode === "move" && (
        <div className="flex flex-col gap-3 rounded-2xl border border-line p-4">
          <label htmlFor="move-to" className="text-[15px] font-semibold">
            Move to
          </label>
          {groups.length ? (
            <select
              id="move-to"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="min-h-11 rounded-[10px] border border-line-strong bg-white px-3 text-[15px]"
            >
              <option value="">Pick a free time</option>
              {groups.map(([d, list]) => (
                <optgroup key={d} label={dayHead(d).long}>
                  {list.map((s) => (
                    <option key={s} value={s}>
                      {clock(s, timezone)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          ) : (
            <p className="m-0 text-sm text-muted">There are no free times in your availability to move this class to.</p>
          )}
          <p className="m-0 text-[13px] text-muted">We email {c.studentName}&apos;s family the new time.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!target || pending}
              onClick={() => run(() => teacherRescheduleClass(c.id, target))}
              className="min-h-11 cursor-pointer rounded-[10px] border-0 bg-brand px-4 text-[15px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ButtonSpinner pending={pending} pendingLabel="Moving…">
                Move class
              </ButtonSpinner>
            </button>
            <button
              type="button"
              onClick={() => setMode("idle")}
              className="min-h-11 cursor-pointer rounded-[10px] border border-line-strong bg-white px-4 text-[15px] font-semibold"
            >
              Back
            </button>
          </div>
        </div>
      )}

      {error && <FormAlert error={error} />}
      {st === "done" && <p className="m-0 text-[15px] text-muted">{c.ended?.line ?? "This class has ended."}</p>}
    </aside>
  );
}
