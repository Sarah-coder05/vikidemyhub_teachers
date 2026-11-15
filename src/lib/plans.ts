import type { Plan } from "@/types/database";

/** Student limits per plan. null = not decided yet (see siteConfig pricing placeholders). */
export const PLAN_STUDENT_LIMIT: Record<Plan, number | null> = {
  free: 1,
  basic: null,
  pro: null,
};

export const PLAN_LABEL: Record<Plan, string> = {
  free: "Free plan",
  basic: "Basic plan",
  pro: "Pro plan",
};
