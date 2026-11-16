"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { FormAlert, inputClass, labelClass } from "@/components/auth/ui";
import { SaveBar } from "@/components/dashboard/save-bar";
import {
  AHEAD_WEEKS,
  BREAK_MINUTES,
  DAYS,
  DEFAULT_RANGE,
  MAX_DAYS_OFF,
  MAX_RANGES_PER_DAY,
  NOTICE_HOURS,
  TIME_OPTIONS,
  dayOffLabel,
  nextRange,
  rangeProblem,
  slotsInDay,
  slotsInRange,
  timeLabel,
  zoneChipLabel,
  type AvailabilityValue,
  type DayOff,
  type Range,
  type Weekly,
} from "@/lib/availability";
import { saveAvailability } from "./actions";

/** Each day keeps its hours while switched off, so switching it back on restores them. */
type DayState = { on: boolean; ranges: Range[] };
type Days = Record<number, DayState>;
type Snapshot = { days: Days; timezone: string; zoneLabel: string; rules: Rules; daysOff: DayOff[] };
type Rules = { minNoticeHours: number; bookAheadWeeks: number; breakMinutes: number };

const sectionClass = "box-border flex flex-col gap-5 rounded-3xl bg-white p-[clamp(20px,3vw,32px)]";
const hint = "mt-1.5 mb-0 text-[13px] leading-[1.5] text-muted";
const selectClass =
  "box-border min-h-11 cursor-pointer rounded-[10px] border border-line-strong bg-white px-3 text-[15px] text-ink focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/30";
const BAR_TEXT = "Changes apply to new bookings. Booked classes don't move.";

function daysFrom(weekly: Weekly): Days {
  const out: Days = {};
  for (const { day } of DAYS) {
    const ranges = weekly[String(day)] ?? [];
    out[day] = { on: ranges.length > 0, ranges: ranges.length ? ranges : [DEFAULT_RANGE] };
  }
  return out;
}

function weeklyFrom(days: Days): Weekly {
  const out: Weekly = {};
  for (const { day } of DAYS) if (days[day].on && days[day].ranges.length) out[String(day)] = days[day].ranges;
  return out;
}

const key = (s: Snapshot) =>
  JSON.stringify([weeklyFrom(s.days), s.timezone, s.rules, s.daysOff]);

export function AvailabilityForm({
  initial,
  initialTimezone,
  initialZoneLabel,
  today,
}: {
  initial: AvailabilityValue;
  initialTimezone: string;
  initialZoneLabel: string;
  today: string;
}) {
  const start: Snapshot = {
    days: daysFrom(initial.weekly),
    timezone: initialTimezone,
    zoneLabel: initialZoneLabel,
    rules: { minNoticeHours: initial.minNoticeHours, bookAheadWeeks: initial.bookAheadWeeks, breakMinutes: initial.breakMinutes },
    daysOff: initial.daysOff,
  };
  const [days, setDays] = useState<Days>(start.days);
  const [timezone, setTimezone] = useState(start.timezone);
  const [zoneLabel, setZoneLabel] = useState(start.zoneLabel);
  const [rules, setRules] = useState<Rules>(start.rules);
  const [daysOff, setDaysOff] = useState<DayOff[]>(start.daysOff);
  const [saved, setSaved] = useState<Snapshot>(start);
  const [previous, setPrevious] = useState<Snapshot | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [pending, startSave] = useTransition();

  const current: Snapshot = { days, timezone, zoneLabel, rules, daysOff };
  const dirty = key(current) !== key(saved);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const problems = useMemo(() => {
    const out: Record<number, string> = {};
    for (const { day } of DAYS) {
      if (!days[day].on) continue;
      const p = rangeProblem(days[day].ranges);
      if (p) out[day] = p;
    }
    return out;
  }, [days]);

  const perDay = DAYS.map(({ day, short }) => ({
    day,
    short,
    slots: days[day].on && !problems[day] ? slotsInDay(days[day].ranges, rules.breakMinutes) : 0,
  }));
  const totalSlots = perDay.reduce((n, d) => n + d.slots, 0);
  const maxSlots = Math.max(...perDay.map((d) => d.slots), 1);

  function edit(fn: () => void) {
    setError("");
    fn();
  }

  function setDay(day: number, patch: Partial<DayState>) {
    edit(() => setDays((d) => ({ ...d, [day]: { ...d[day], ...patch } })));
  }

  function setRange(day: number, i: number, which: 0 | 1, minutes: number) {
    const ranges = days[day].ranges.map((r, j) => (j === i ? ((which === 0 ? [minutes, r[1]] : [r[0], minutes]) as Range) : r));
    setDay(day, { ranges });
  }

  function removeRange(day: number, i: number) {
    const ranges = days[day].ranges.filter((_, j) => j !== i);
    // Removing the last block switches the day off (and keeps a default block for next time).
    setDay(day, ranges.length ? { ranges } : { on: false, ranges: [DEFAULT_RANGE] });
  }

  function addRange(day: number) {
    const next = nextRange(days[day].ranges);
    if (next) setDay(day, { ranges: [...days[day].ranges, next] });
  }

  function apply(s: Snapshot) {
    setDays(s.days);
    setTimezone(s.timezone);
    setZoneLabel(s.zoneLabel);
    setRules(s.rules);
    setDaysOff(s.daysOff);
  }

  function discard() {
    setError("");
    apply(saved);
  }

  function send(s: Snapshot, onDone: () => void) {
    startSave(async () => {
      const res = await saveAvailability({
        weekly: weeklyFrom(s.days),
        ...s.rules,
        daysOff: s.daysOff,
        timezone: s.timezone,
      }).catch(() => ({ ok: false as const, error: "We couldn't save. Check your connection and try again." }));
      if (res.ok) {
        onDone();
        setSaved(s);
        setSavedAt(Date.now());
      } else {
        setError(res.error);
      }
    });
  }

  function onSave() {
    const bad = DAYS.find(({ day }) => problems[day]);
    if (bad) {
      setError(`${bad.name}: ${problems[bad.day].charAt(0).toLowerCase()}${problems[bad.day].slice(1)}`);
      document.getElementById(`day-${bad.day}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const before = saved;
    send(current, () => setPrevious(before));
  }

  function onUndo() {
    if (!previous) return;
    const back = previous;
    setPrevious(null);
    apply(back);
    send(back, () => {});
  }

  return (
    <main className="box-border flex flex-col gap-[22px] px-[clamp(20px,3vw,44px)] pt-7 pb-10">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="m-0 text-sm text-muted">
            <Link href="/schedule" className="text-muted underline underline-offset-2 hover:text-ink">
              Schedule
            </Link>{" "}
            / Availability
          </p>
          <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em]">When can learners book you?</h1>
        </div>
        <Link
          href="/schedule"
          className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong bg-white px-4 text-[15px] font-semibold text-ink hover:border-ink"
        >
          View my calendar
        </Link>
      </header>

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
          {/* Weekly hours ---------------------------------------------------------------- */}
          <section aria-labelledby="weekly-heading" className={sectionClass}>
            <div className="flex flex-col gap-3">
              <div>
                <h2 id="weekly-heading" className="m-0 text-xl font-semibold">
                  Weekly hours
                </h2>
                <p className="mt-1 mb-0 text-sm text-muted">
                  Learners can book any 60-minute slot inside these hours. Times are in your time zone.
                </p>
              </div>
              <TimezoneChip
                timezone={timezone}
                label={zoneLabel}
                onChange={(z) =>
                  edit(() => {
                    setTimezone(z);
                    setZoneLabel(zoneChipLabel(z));
                  })
                }
              />
            </div>

            <ul className="m-0 flex list-none flex-col p-0">
              {DAYS.map(({ day, name }) => {
                const d = days[day];
                const problem = problems[day];
                return (
                  <li
                    key={day}
                    id={`day-${day}`}
                    className="flex flex-wrap items-start gap-x-4 gap-y-3 border-t border-line py-5 first:border-t-0 first:pt-1"
                  >
                    <div className="flex min-h-11 w-[170px] flex-none items-center gap-3">
                      <Switch
                        on={d.on}
                        label={`${name} available`}
                        onToggle={() => setDay(day, { on: !d.on })}
                      />
                      <span className="text-base font-semibold">{name}</span>
                    </div>

                    {d.on ? (
                      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2.5">
                        {d.ranges.map((r, i) => (
                          <div key={i} className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <select
                              aria-label={`${name} start time${d.ranges.length > 1 ? ` ${i + 1}` : ""}`}
                              value={r[0]}
                              onChange={(e) => setRange(day, i, 0, Number(e.target.value))}
                              className={selectClass}
                            >
                              {TIME_OPTIONS.slice(0, -1).map((t) => (
                                <option key={t} value={t}>
                                  {timeLabel(t)}
                                </option>
                              ))}
                            </select>
                            <span className="text-[15px] text-muted">to</span>
                            <select
                              aria-label={`${name} end time${d.ranges.length > 1 ? ` ${i + 1}` : ""}`}
                              value={r[1]}
                              onChange={(e) => setRange(day, i, 1, Number(e.target.value))}
                              className={selectClass}
                            >
                              {TIME_OPTIONS.slice(1).map((t) => (
                                <option key={t} value={t}>
                                  {timeLabel(t)}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => removeRange(day, i)}
                              aria-label={`Remove ${timeLabel(r[0])} to ${timeLabel(r[1])} on ${name}`}
                              className="flex size-11 cursor-pointer items-center justify-center rounded-[10px] border-0 bg-transparent text-lg text-muted hover:bg-surface hover:text-ink"
                            >
                              ×
                            </button>
                            <span className="text-[13px] text-muted tabular-nums">
                              {(() => {
                                const n = slotsInRange(r, rules.breakMinutes);
                                return `${n} ${n === 1 ? "slot" : "slots"}`;
                              })()}
                            </span>
                          </div>
                        ))}
                        {problem && (
                          <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
                            {problem}
                          </p>
                        )}
                        {d.ranges.length < MAX_RANGES_PER_DAY && nextRange(d.ranges) && (
                          <button
                            type="button"
                            onClick={() => addRange(day)}
                            className="cursor-pointer self-start border-0 bg-transparent p-0 py-1 text-[15px] font-semibold text-brand-dark hover:underline"
                          >
                            + Add more hours
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="m-0 flex min-h-11 items-center text-[15px] text-muted">Not available</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Booking rules --------------------------------------------------------------- */}
          <section aria-labelledby="rules-heading" className={sectionClass}>
            <h2 id="rules-heading" className="m-0 text-xl font-semibold">
              Booking rules
            </h2>
            <div className="grid grid-cols-3 gap-4 max-md:grid-cols-1">
              <div>
                <label htmlFor="notice" className={labelClass}>
                  Minimum notice
                </label>
                <select
                  id="notice"
                  value={rules.minNoticeHours}
                  onChange={(e) => edit(() => setRules((r) => ({ ...r, minNoticeHours: Number(e.target.value) })))}
                  className={inputClass}
                  aria-describedby="notice-hint"
                >
                  {NOTICE_HOURS.map((h) => (
                    <option key={h} value={h}>
                      {h} hours
                    </option>
                  ))}
                </select>
                <p id="notice-hint" className={hint}>
                  No one can book a class starting sooner than this.
                </p>
              </div>
              <div>
                <label htmlFor="ahead" className={labelClass}>
                  Book up to
                </label>
                <select
                  id="ahead"
                  value={rules.bookAheadWeeks}
                  onChange={(e) => edit(() => setRules((r) => ({ ...r, bookAheadWeeks: Number(e.target.value) })))}
                  className={inputClass}
                  aria-describedby="ahead-hint"
                >
                  {AHEAD_WEEKS.map((w) => (
                    <option key={w} value={w}>
                      {w} weeks ahead
                    </option>
                  ))}
                </select>
                <p id="ahead-hint" className={hint}>
                  How far into the future learners can book.
                </p>
              </div>
              <div>
                <label htmlFor="break" className={labelClass}>
                  Break between classes
                </label>
                <select
                  id="break"
                  value={rules.breakMinutes}
                  onChange={(e) => edit(() => setRules((r) => ({ ...r, breakMinutes: Number(e.target.value) })))}
                  className={inputClass}
                  aria-describedby="break-hint"
                >
                  {BREAK_MINUTES.map((m) => (
                    <option key={m} value={m}>
                      {m === 0 ? "No break" : `${m} minutes`}
                    </option>
                  ))}
                </select>
                <p id="break-hint" className={hint}>
                  Time kept free after each class.
                </p>
              </div>
            </div>
            <p className="m-0 rounded-2xl bg-surface px-4 py-3 text-sm leading-[1.5]">
              Classes are 60 minutes. Cancellation rules are the same for everyone: 24 hours to cancel, 1 hour to reschedule.
            </p>
          </section>

          {/* Days off -------------------------------------------------------------------- */}
          <DaysOffSection
            daysOff={daysOff}
            today={today}
            onChange={(list) => edit(() => setDaysOff(list))}
          />
        </div>

        {/* What learners see ------------------------------------------------------------- */}
        <aside
          aria-labelledby="preview-heading"
          className="sticky top-6 flex min-w-0 flex-[1_1_280px] flex-col gap-4 rounded-3xl bg-ink p-6 text-white max-[960px]:static"
        >
          <p id="preview-heading" className="m-0 text-[13px] font-semibold tracking-[0.06em] text-sky-light uppercase">
            What learners see
          </p>
          <p className="m-0 flex items-baseline gap-2">
            <span className="text-[36px] leading-none font-bold tabular-nums">{totalSlots}</span>
            <span className="text-base">{totalSlots === 1 ? "slot a week" : "slots a week"}</span>
          </p>
          <div aria-hidden="true" className="flex h-[80px] items-end gap-1.5">
            {perDay.map((d) => (
              <div key={d.day} className="flex flex-1 flex-col justify-end">
                <div
                  className={`rounded-[4px] ${d.slots ? "bg-[#1FA5C9]" : "bg-navy-raised"}`}
                  style={{ height: d.slots ? `${Math.max(12, (d.slots / maxSlots) * 80)}px` : "4px" }}
                />
              </div>
            ))}
          </div>
          <div aria-hidden="true" className="-mt-2 flex gap-1.5">
            {perDay.map((d) => (
              <span key={d.day} className="flex-1 text-center text-xs text-on-dark">
                {d.short}
              </span>
            ))}
          </div>
          <p className="sr-only">
            {perDay
              .filter((d) => d.slots)
              .map((d) => `${DAYS[d.day - 1].name}: ${d.slots}`)
              .join(", ") || "No days switched on yet."}
          </p>
          <p className="m-0 text-sm leading-[1.5] text-on-dark">
            {totalSlots
              ? "Learners in other time zones see these times converted to their own."
              : "Switch on the days you teach so learners can book you."}
          </p>
        </aside>
      </div>

      {error && !dirty && <FormAlert error={error} />}
      <SaveBar
        dirty={dirty}
        pending={pending}
        savedAt={savedAt}
        text={error ? error : dirty ? BAR_TEXT : undefined}
        error={Boolean(error)}
        onDiscard={discard}
        onUndo={previous ? onUndo : undefined}
        onSave={onSave}
        saveLabel="Save availability"
      />
    </main>
  );
}

function Switch({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onToggle}
      className={`relative h-7 w-12 flex-none cursor-pointer rounded-full border-0 p-0 transition-colors motion-reduce:transition-none ${
        on ? "bg-brand" : "bg-line-strong"
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${
          on ? "translate-x-5" : ""
        }`}
      />
    </button>
  );
}

function TimezoneChip({ timezone, label, onChange }: { timezone: string; label: string; onChange: (zone: string) => void }) {
  const [open, setOpen] = useState(false);
  const zones = useMemo(() => {
    if (!open) return [];
    const list = Intl.supportedValuesOf("timeZone");
    return list.includes(timezone) ? list : [timezone, ...list];
  }, [open, timezone]);

  if (open) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="timezone" className="sr-only">
          Your time zone
        </label>
        <select
          id="timezone"
          autoFocus
          value={timezone}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(false);
          }}
          className={`${selectClass} max-w-full`}
        >
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-11 cursor-pointer border-0 bg-transparent px-2 text-[15px] font-semibold text-muted hover:text-ink"
        >
          Cancel
        </button>
      </div>
    );
  }
  return (
    <p className="m-0 inline-flex flex-wrap items-center gap-1.5 self-start rounded-full bg-sky-tint px-3.5 py-1.5 text-sm font-semibold text-brand-dark">
      {label} ·
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="cursor-pointer border-0 bg-transparent p-0 text-sm font-semibold text-brand-dark underline underline-offset-2"
      >
        Change<span className="sr-only"> time zone</span>
      </button>
    </p>
  );
}

function DaysOffSection({ daysOff, today, onChange }: { daysOff: DayOff[]; today: string; onChange: (list: DayOff[]) => void }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [problem, setProblem] = useState("");

  function add() {
    setProblem("");
    if (!from) {
      setProblem("Choose the first day off.");
      return;
    }
    const end = to || from;
    if (end < from) {
      setProblem("The last day can't be before the first.");
      return;
    }
    if (end < today) {
      setProblem("Those days have already passed.");
      return;
    }
    if (daysOff.length >= MAX_DAYS_OFF) {
      setProblem(`You can add up to ${MAX_DAYS_OFF} days off. Remove some first.`);
      return;
    }
    // Merge with any overlapping or touching days off, so the list stays tidy.
    let merged: DayOff = { from: from < today ? today : from, to: end };
    const rest: DayOff[] = [];
    const nextDay = (s: string) => new Date(Date.parse(`${s}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    for (const d of daysOff) {
      if (d.from <= nextDay(merged.to) && merged.from <= nextDay(d.to)) {
        merged = { from: d.from < merged.from ? d.from : merged.from, to: d.to > merged.to ? d.to : merged.to };
      } else rest.push(d);
    }
    onChange([...rest, merged].sort((a, b) => a.from.localeCompare(b.from)));
    setFrom("");
    setTo("");
  }

  return (
    <section aria-labelledby="off-heading" className={sectionClass}>
      <div>
        <h2 id="off-heading" className="m-0 text-xl font-semibold">
          Days off
        </h2>
        <p className="mt-1 mb-0 text-sm text-muted">Holidays and days you can&apos;t teach. Learners can&apos;t book these dates.</p>
      </div>

      {daysOff.length > 0 && (
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {daysOff.map((d) => (
            <li
              key={`${d.from}-${d.to}`}
              className="inline-flex min-h-11 items-center gap-1 rounded-full bg-surface pr-1.5 pl-4 text-[15px] font-semibold"
            >
              {dayOffLabel(d)}
              <button
                type="button"
                onClick={() => onChange(daysOff.filter((x) => x !== d))}
                aria-label={`Remove ${dayOffLabel(d)}`}
                className="flex size-9 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-base text-ink hover:bg-white"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-end gap-2.5">
        <div className="flex-[1_1_160px]">
          <label htmlFor="off-from" className={labelClass}>
            From
          </label>
          <input
            id="off-from"
            type="date"
            min={today}
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setProblem("");
              if (to && e.target.value > to) setTo("");
            }}
            className={inputClass}
          />
        </div>
        <div className="flex-[1_1_160px]">
          <label htmlFor="off-to" className={labelClass}>
            To <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="off-to"
            type="date"
            min={from || today}
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setProblem("");
            }}
            className={inputClass}
          />
        </div>
        <button
          type="button"
          onClick={add}
          className="min-h-12 flex-none cursor-pointer rounded-[12px] border border-line-strong bg-white px-5 text-[15px] font-semibold text-ink hover:border-ink"
        >
          Add days off
        </button>
      </div>
      {problem && (
        <p role="alert" className="-mt-2 mb-0 text-sm font-semibold text-[#B42318]">
          {problem}
        </p>
      )}
      <p className="m-0 text-[13px] text-muted">
        Classes already booked on these days stay booked. Reschedule them from your calendar.
      </p>
    </section>
  );
}

