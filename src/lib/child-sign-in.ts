/** Rules for children's own sign-ins (shared by the server actions, the login form and tests). */

export const USERNAME_RULE = /^[a-z0-9][a-z0-9._-]{2,29}$/;
export const MIN_CHILD_PASSWORD = 8;

/** "Grace.Lin " → "grace.lin". */
export const normaliseUsername = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");

export function usernameError(username: string): string | null {
  if (username.length < 3) return "Use at least 3 characters.";
  if (username.length > 30) return "Use 30 characters or fewer.";
  if (!USERNAME_RULE.test(username)) return "Use letters, numbers, dots, dashes or underscores, starting with a letter or number.";
  return null;
}

/** What someone typed at login is a child's username when it has no "@". */
export const isUsername = (identifier: string) => !identifier.includes("@");

/**
 * The private address behind a child's username. Supabase needs an email for every sign-in; this one is never shown
 * and never receives mail (.invalid is reserved and can't be delivered to).
 */
export const childLoginEmail = (username: string, studentId: string) => `${username}.${studentId.slice(0, 8)}@children.vikidemy.invalid`;
