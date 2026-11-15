const E164 = /^\+[1-9]\d{7,14}$/;

/**
 * Normalises a phone number to E.164 (+2348012345678).
 * Accepts international formats (+44…, 0044…) and Nigerian local numbers (0801 234 5678).
 * Returns null if it can't be read as a valid number.
 */
export function toE164(input: string): string | null {
  let n = input.replace(/[\s\-().]/g, "");
  if (!n) return null;

  if (n.startsWith("00")) n = `+${n.slice(2)}`;
  else if (/^0\d{10}$/.test(n)) n = `+234${n.slice(1)}`; // Nigerian local format
  else if (/^234\d{10}$/.test(n)) n = `+${n}`;

  return E164.test(n) ? n : null;
}
