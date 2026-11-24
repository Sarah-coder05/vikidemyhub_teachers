import { GRADES } from "./grades";

/** Grades a learner can be in: the same list teachers pick from (src/lib/grades.ts). */
export const LEARNER_LEVELS = GRADES;

export const STUDENT_NAME_MAX = 40;

/** What a learner can say a bundle is for. The teacher's own subjects are suggested first. */
export const SUBJECT_GROUPS: { label: string; options: readonly string[] }[] = [
  {
    label: "School subjects",
    options: [
      "Mathematics",
      "Further Mathematics",
      "English Language",
      "Literature in English",
      "Physics",
      "Chemistry",
      "Biology",
      "Basic Science",
      "Agricultural Science",
      "Economics",
      "Government",
      "Commerce",
      "Financial Accounting",
      "Geography",
      "History",
      "Civic Education",
      "Christian Religious Studies",
      "Islamic Studies",
      "Computer Studies / ICT",
      "Coding",
      "Verbal Reasoning",
      "Quantitative Reasoning",
      "Phonics",
      "Reading and writing",
      "Music",
      "Art",
      "Homework help",
    ],
  },
  {
    label: "Languages",
    options: [
      "English as a Second Language (ESL)",
      "Spoken English",
      "French",
      "Spanish",
      "German",
      "Arabic",
      "Chinese (Mandarin)",
      "Yoruba",
      "Igbo",
      "Hausa",
    ],
  },
  {
    label: "Exams",
    options: [
      "WAEC (WASSCE)",
      "NECO",
      "JAMB (UTME)",
      "Post-UTME",
      "BECE (Junior WAEC)",
      "Common Entrance",
      "11+",
      "Cambridge Checkpoint",
      "IGCSE",
      "GCSE",
      "A-Level",
      "SAT",
      "ACT",
      "IELTS",
      "TOEFL",
      "PTE",
      "Duolingo English Test",
      "GRE",
      "GMAT",
    ],
  },
];

export const MAX_BUNDLE_SUBJECTS = 5;
export const SUBJECT_MAX_LENGTH = 60;
