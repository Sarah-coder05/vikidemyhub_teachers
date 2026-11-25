/**
 * Public reviews on a teacher's profile, from learners after a class.
 * The star rating and optional written review are public (first name only); the "What stood out?" choices stay private.
 */

export const REVIEW_MAX_LENGTH = 500;

/** Choices that are fair, useful feedback for the teacher but shouldn't be shown publicly. */
export const PRIVATE_ONLY_TAGS = ["Too fast", "Too slow", "Connection problems"] as const;

export function cleanReview(text: unknown): { review: string | null } | { error: string } {
  if (text === undefined || text === null) return { review: null };
  if (typeof text !== "string") return { error: "Please write your review as text." };
  const review = text.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!review) return { review: null };
  if (review.length > REVIEW_MAX_LENGTH) return { error: `Please keep your review to ${REVIEW_MAX_LENGTH} characters.` };
  return { review };
}

/** "Funmi · Parent", "Ada · Learner". First name only, never a surname or the child's name. */
export function reviewerName(fullName: string | null | undefined, isSelf: boolean): string {
  const first = (fullName ?? "").trim().split(/\s+/)[0]?.slice(0, 40) || "A";
  return `${first} · ${isSelf ? "Learner" : "Parent"}`;
}

/** "4.9" and the count, from public ratings. Null when there are none yet. */
export function ratingSummary(ratings: number[]): { average: string; count: number } | null {
  const valid = ratings.filter((r) => Number.isInteger(r) && r >= 1 && r <= 5);
  if (!valid.length) return null;
  const avg = valid.reduce((a, b) => a + b, 0) / valid.length;
  return { average: (Math.round(avg * 10) / 10).toFixed(1), count: valid.length };
}
