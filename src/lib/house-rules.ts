/**
 * Teacher "house rules": what a teacher expects (do) and doesn't allow (don't) in their classes.
 * Not to be confused with the "class rules", the platform's cancellation rules in the terms.
 * Pure functions, shared by the editor (browser), the save action and checkout (server).
 */

export type HouseRuleKind = "do" | "dont";
export type HouseRules = { do: string[]; dont: string[] };

export const HOUSE_RULES_MAX = 6;
export const HOUSE_RULE_MAX_LENGTH = 100;

export const HOUSE_RULES_BLOCKED_MESSAGE =
  "House rules can't cover payments or cancellations. Those follow the terms for everyone.";

export const HOUSE_RULES_NOTE =
  "Your house rules can't change cancellations, refunds, payments or anything in the Vikidemy Teachers terms. If they clash, the terms win. Rules that are unfair or unlawful may be removed.";

/** Ready-made rules teachers can add with one tap. */
export const POPULAR_HOUSE_RULES: { label: string; kind: HouseRuleKind; text: string }[] = [
  { label: "Camera on", kind: "do", text: "Keep your camera on" },
  { label: "Quiet place to learn", kind: "do", text: "Join from a quiet place" },
  { label: "Parent nearby for under-10s", kind: "do", text: "Have an adult nearby if you're under 10" },
  { label: "No eating during class", kind: "dont", text: "Eat during class" },
  { label: "No messages after 9 PM", kind: "dont", text: "Message me after 9 PM" },
];

/**
 * Words that mean a rule is trying to change money or cancellations, which only the terms can do.
 * A deliberately simple check: whole words and their common endings (refunds, cancelled, fees, paid…).
 */
const BLOCKED = /\b(refund\w*|cancel\w*|fees?|charg\w*|pay\w*|paid|penalt\w*|fine[sd]?)\b/i;

export function hasBlockedWords(text: string): boolean {
  return BLOCKED.test(text);
}

export function normalizeRule(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/** Cleans and checks a teacher's rules before saving. Empty rows are dropped, repeats removed. */
export function validateHouseRules(input: { do?: unknown; dont?: unknown }): { rules: HouseRules } | { error: string } {
  const clean = (list: unknown) => {
    const seen = new Set<string>();
    return (Array.isArray(list) ? list : [])
      .filter((v): v is string => typeof v === "string")
      .map(normalizeRule)
      .filter((r) => r && !seen.has(r.toLowerCase()) && seen.add(r.toLowerCase()));
  };
  const rules = { do: clean(input.do), dont: clean(input.dont) };
  if (rules.do.length > HOUSE_RULES_MAX || rules.dont.length > HOUSE_RULES_MAX) {
    return { error: `You can add up to ${HOUSE_RULES_MAX} rules in each list.` };
  }
  if ([...rules.do, ...rules.dont].some((r) => r.length > HOUSE_RULE_MAX_LENGTH)) {
    return { error: `Keep each house rule to ${HOUSE_RULE_MAX_LENGTH} characters.` };
  }
  if ([...rules.do, ...rules.dont].some(hasBlockedWords)) return { error: HOUSE_RULES_BLOCKED_MESSAGE };
  return { rules };
}

export function hasHouseRules(rules: HouseRules | null | undefined): rules is HouseRules {
  return Boolean(rules && (rules.do.length || rules.dont.length));
}

/**
 * A short fingerprint of the exact rules a learner was shown (FNV-1a over the text).
 * Checkout compares it with the rules on the server, so a learner never agrees to rules they didn't see.
 */
export function houseRulesVersion(rules: HouseRules): string {
  const s = JSON.stringify([rules.do, rules.dont]);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export type HouseRulesSnapshot = { do: string[]; dont: string[]; version: string; agreed_at: string };

/**
 * What's saved with a payment: a copy of the house rules the learner agreed to, so later edits
 * can't change it. `seenVersion` is the fingerprint of the rules shown on the checkout page.
 * No rules → null (nothing to agree to). Rules changed since the page loaded → error.
 */
export function snapshotHouseRules(
  current: HouseRules,
  seenVersion: string | null | undefined,
  agreedAt: Date,
): { snapshot: HouseRulesSnapshot | null } | { error: string } {
  if (!hasHouseRules(current)) return { snapshot: null };
  const version = houseRulesVersion(current);
  if (seenVersion !== version) {
    return { error: "The teacher has just updated their house rules. Please read them and tick the box again." };
  }
  return { snapshot: { do: [...current.do], dont: [...current.dont], version, agreed_at: agreedAt.toISOString() } };
}
