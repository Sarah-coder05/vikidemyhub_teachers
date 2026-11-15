import { DEFAULT_PHONE_COUNTRY, PHONE_COUNTRIES } from "./teacher-options";

const E164 = /^\+[1-9]\d{7,14}$/;

/**
 * Normalises a phone number to E.164 (+2348012345678).
 * `countryCode` (e.g. "234") applies to local numbers like "0801 234 5678" or "801 234 5678";
 * numbers typed with + or 00 keep their own country code.
 * Returns null if it can't be read as a valid number.
 */
export function toE164(input: string, countryCode: string = DEFAULT_PHONE_COUNTRY): string | null {
  let n = input.replace(/[\s\-().]/g, "");
  if (!n) return null;

  if (n.startsWith("00")) n = `+${n.slice(2)}`;
  if (!n.startsWith("+")) {
    if (!/^\d+$/.test(n) || !/^\d{1,3}$/.test(countryCode)) return null;
    // Drop the trunk "0" used in local formats (0801… → 801…).
    n = `+${countryCode}${n.replace(/^0+/, "")}`;
  }
  return E164.test(n) ? n : null;
}

/** Splits a stored E.164 number back into one of our country codes + the local part, for editing. */
export function splitE164(phone: string | null | undefined) {
  if (!phone) return { country: DEFAULT_PHONE_COUNTRY, local: "" };
  // Longest codes first so +233 isn't read as +23…
  const match = [...PHONE_COUNTRIES]
    .sort((a, b) => b.code.length - a.code.length)
    .find((c) => phone.startsWith(`+${c.code}`));
  return match
    ? { country: match.code, local: phone.slice(match.code.length + 1) }
    : { country: DEFAULT_PHONE_COUNTRY, local: phone };
}
