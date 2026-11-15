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

function formatTime(zone: string, date: Date) {
  return new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(date);
}

/**
 * The time right now in the teacher's zone and for students in two other cities
 * (London and New York, swapping in Lagos if the teacher is already in one of those).
 */
export function compareTimes(zone: string, now: Date = new Date()) {
  const others = ["Europe/London", "America/New_York", "Africa/Lagos"].filter((z) => z !== zone).slice(0, 2);
  return [zone, ...others].map((z) => ({ zone: z, time: formatTime(z, now) }));
}
