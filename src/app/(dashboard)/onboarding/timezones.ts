// Time zone helpers for onboarding step 3. Browser-only (uses the device's Intl data).

/** "Africa/Lagos" → "Lagos", "America/New_York" → "New York". */
export function cityName(zone: string) {
  return (zone.split("/").pop() ?? zone).replaceAll("_", " ");
}

function zonePart(zone: string, style: "long" | "shortOffset", date = new Date()) {
  try {
    return (
      new Intl.DateTimeFormat("en-GB", { timeZone: zone, timeZoneName: style })
        .formatToParts(date)
        .find((p) => p.type === "timeZoneName")?.value ?? ""
    );
  } catch {
    return "";
  }
}

/** "Africa/Lagos — West Africa Standard Time (UTC+1)" */
export function timezoneLabel(zone: string) {
  const name = zonePart(zone, "long");
  const offset = zonePart(zone, "shortOffset").replace(/^GMT$/, "GMT+0").replace("GMT", "UTC").replace("-", "−");
  return [zone.replaceAll("_", " "), name && `— ${name}`, offset && `(${offset})`].filter(Boolean).join(" ");
}

/** Minutes the zone is ahead of UTC at `date`. */
function offsetMinutes(zone: string, date: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    })
      .formatToParts(date)
      .map((x) => [x.type, Number(x.value)]),
  );
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return Math.round((asUtc - date.getTime()) / 60000);
}

function formatTime(zone: string, date: Date) {
  return new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(date);
}

/**
 * 4:00 PM today in the teacher's zone, and the same moment for students in two other cities
 * (London and New York, swapping in Lagos if the teacher is already in one of those).
 */
export function compareTimes(zone: string) {
  const now = new Date();
  const today = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" })
      .formatToParts(now)
      .map((x) => [x.type, Number(x.value)]),
  );
  const naive = Date.UTC(today.year, today.month - 1, today.day, 16, 0);
  const instant = new Date(naive - offsetMinutes(zone, new Date(naive)) * 60000);

  const others = ["Europe/London", "America/New_York", "Africa/Lagos"].filter((z) => z !== zone).slice(0, 2);
  return [zone, ...others].map((z) => ({ zone: z, time: formatTime(z, instant) }));
}
