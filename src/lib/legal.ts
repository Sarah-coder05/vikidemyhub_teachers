// Bump these when the Terms or Privacy Policy change. Teachers who accepted an
// older version are sent to /accept-terms on their next visit.
export const TERMS_VERSION = "2026-11-15";
export const PRIVACY_VERSION = "2026-11-15";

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
