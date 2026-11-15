// Choices offered during onboarding (from the "What do you teach?" design).
// Teachers can also add their own subjects.

export const SUBJECTS = [
  "Mathematics",
  "English",
  "Physics",
  "Chemistry",
  "Biology",
  "Phonics",
  "French",
  "Coding",
  "Music",
  "Further Maths",
] as const;

export const LEVELS = [
  "Early years",
  "Primary",
  "Junior secondary",
  "Senior secondary",
  "Exam prep (WAEC, JAMB, IGCSE)",
  "Adults",
] as const;

export const CURRICULA = ["Nigerian", "British", "American", "Montessori"] as const;

/** Country codes offered next to the phone field. */
export const PHONE_COUNTRIES = [
  { code: "234", label: "NG +234" },
  { code: "233", label: "GH +233" },
  { code: "44", label: "UK +44" },
  { code: "1", label: "US +1" },
] as const;

export const DEFAULT_PHONE_COUNTRY = "234";
export const DEFAULT_TIMEZONE = "Africa/Lagos";
