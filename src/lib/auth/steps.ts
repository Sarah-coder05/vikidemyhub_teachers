import { needsTermsAcceptance } from "@/lib/legal";
import type { Teacher } from "@/types/database";

export type StepPath = "/accept-terms" | "/onboarding" | "/dashboard";

type StepFields = Pick<Teacher, "onboarding_completed" | "terms_accepted_at" | "terms_version" | "privacy_version">;

/**
 * Where a signed-in teacher belongs: accept the terms, then onboarding, then the dashboard.
 * Used by the proxy (page loads), Server Actions (redirects after login etc.) and the pages themselves.
 */
export function nextStepPath(teacher: StepFields | null | undefined): StepPath {
  if (!teacher || needsTermsAcceptance(teacher)) return "/accept-terms";
  if (!teacher.onboarding_completed) return "/onboarding";
  return "/dashboard";
}

export const STEP_COLUMNS = "onboarding_completed, terms_accepted_at, terms_version, privacy_version";
