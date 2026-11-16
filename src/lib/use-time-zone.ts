"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** The device's time zone, or null while rendering on the server (so markup can wait for it). */
export function useDeviceTimeZone() {
  return useSyncExternalStore(
    noop,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    () => null,
  );
}

/** "Lagos, WAT" for the device zone. */
export function shortZoneName(zone: string) {
  const city = (zone.split("/").pop() ?? zone).replaceAll("_", " ");
  let abbr = "";
  for (const locale of ["en-US", "en-NG", "en-GB"]) {
    try {
      const name =
        new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: "short" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")
          ?.value ?? "";
      if (name && !/^(GMT|UTC)[+\-−]/.test(name)) {
        abbr = name;
        break;
      }
      if (!abbr) abbr = name.replace("GMT", "UTC");
    } catch {
      break;
    }
  }
  return abbr ? `${city}, ${abbr}` : city;
}

/** A downloadable calendar file (.ics) for a list of 60-minute classes. */
export function downloadIcs(filename: string, title: string, starts: string[]) {
  const stamp = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const now = stamp(new Date().toISOString());
  const events = starts.map((s, i) => {
    const end = new Date(Date.parse(s) + 3_600_000).toISOString();
    return [
      "BEGIN:VEVENT",
      `UID:${stamp(s)}-${i}@teachers.vikidemyhub.com`,
      `DTSTAMP:${now}`,
      `DTSTART:${stamp(s)}`,
      `DTEND:${stamp(end)}`,
      `SUMMARY:${title.replace(/[,;]/g, " ")}`,
      "END:VEVENT",
    ].join("\r\n");
  });
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Vikidemy Teachers//EN", ...events, "END:VCALENDAR"].join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
