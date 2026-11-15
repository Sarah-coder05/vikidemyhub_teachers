// Bump these when the Terms or Privacy Policy change. Teachers who accepted an
// older version are sent to /accept-terms on their next visit.
export const TERMS_VERSION = "2026-11-15";
export const PRIVACY_VERSION = "2026-11-15";

/** Holds sign-up consent choices across the Google OAuth round trip. */
export const CONSENT_COOKIE = "vt_signup_consent";
export const CONSENT_COOKIE_MAX_AGE = 60 * 10; // 10 minutes

type ConsentFields = {
  terms_accepted_at: string | null;
  terms_version: string | null;
  privacy_version: string | null;
};

/** True if the teacher never accepted, or accepted an older Terms/Privacy version. */
export function needsTermsAcceptance(t: ConsentFields) {
  return (
    !t.terms_accepted_at ||
    !t.terms_version ||
    t.terms_version < TERMS_VERSION ||
    !t.privacy_version ||
    t.privacy_version < PRIVACY_VERSION
  );
}
