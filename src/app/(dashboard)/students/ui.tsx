// Small pieces shared by the Students list and the one-student page (no hooks, so both server and client can use them).

import { colourFor } from "@/lib/slots";
import { STATUS_LABEL, type PastTone, type StudentStatus } from "@/lib/students";

const STATUS_STYLE: Record<StudentStatus, string> = {
  active: "bg-[#ECFDF3] text-[#067647]",
  running_low: "bg-warn-tint text-[#B54708]",
  nothing_booked: "bg-sky-tint text-brand-dark",
  out: "bg-surface text-muted",
};

export function StatusChip({ status }: { status: StudentStatus }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[13px] font-semibold whitespace-nowrap ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

const TONE_STYLE: Record<PastTone, string> = {
  done: "bg-[#ECFDF3] text-[#067647]",
  missed: "bg-warn-tint text-[#B54708]",
  cancelled: "bg-surface text-muted",
};

export function OutcomeChip({ label, tone }: { label: string; tone: PastTone }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[13px] font-semibold whitespace-nowrap ${TONE_STYLE[tone]}`}>{label}</span>;
}

/** A soft round initial in the student's own colour (the same colour as on the calendar). */
export function StudentAvatar({ id, name, size = 40 }: { id: string; name: string; size?: number }) {
  const { bg } = colourFor(id);
  return (
    <span
      aria-hidden="true"
      className="flex flex-none items-center justify-center rounded-full font-semibold text-ink"
      style={{ width: size, height: size, fontSize: size * 0.4, background: `${bg}2e`, boxShadow: `inset 0 0 0 1px ${bg}40` }}
    >
      {name.trim()[0]?.toUpperCase() ?? "?"}
    </span>
  );
}

export function StatCard({ label, value, tone, suffix }: { label: string; value: number | string; tone?: "warn"; suffix?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-[1_1_150px] flex-col gap-1 rounded-[20px] bg-white p-5 max-sm:p-4">
      <p className="m-0 text-sm text-muted">{label}</p>
      <p className={`m-0 text-[28px] leading-tight font-semibold tabular-nums ${tone === "warn" ? "text-[#B54708]" : ""}`}>
        {value}
        {suffix && <span className="ml-1.5 text-sm font-medium text-muted">{suffix}</span>}
      </p>
    </div>
  );
}

const shortDay = (iso: string, zone: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: zone }).format(new Date(iso));
const clockIn = (iso: string, zone: string) =>
  new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone }).format(new Date(iso));

/** "Today, 5:00 PM", "Tomorrow, 4:00 PM", "Wed 13 Jan, 5:00 PM". `days` = calendar days from today. */
export function nextClassLabel(iso: string, zone: string, days: number) {
  const day = days === 0 ? "Today" : days === 1 ? "Tomorrow" : shortDay(iso, zone);
  return `${day}, ${clockIn(iso, zone)}`;
}

/** "Thu 7 Jan" */
export function dayLabel(iso: string, zone: string) {
  return shortDay(iso, zone);
}

/** "4:00 – 5:00 PM", or "11:00 AM – 12:00 PM" across noon. */
export function timeRange(startIso: string, endIso: string, zone: string) {
  const a = clockIn(startIso, zone);
  const b = clockIn(endIso, zone);
  const [aTime, aMer] = a.split(" ");
  const [, bMer] = b.split(" ");
  return aMer === bMer ? `${aTime} – ${b}` : `${a} – ${b}`;
}
