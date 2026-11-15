// Choices offered during onboarding. Teachers can also type their own subjects.

export const SUBJECTS = [
  "Mathematics",
  "English",
  "Physics",
  "Chemistry",
  "Biology",
  "Phonics",
  "French",
  "Coding",
  "IELTS prep",
  "WAEC and JAMB",
  "Checkpoint and IGCSE",
  "Music",
] as const;

export const LEVELS = [
  "Early years",
  "Primary",
  "Junior secondary",
  "Senior secondary",
  "University",
  "Adult learners",
] as const;

export const CURRICULA = ["Nigerian", "British (Cambridge)", "American", "International Baccalaureate", "Other"] as const;

export const DEFAULT_TIMEZONE = "Africa/Lagos";
