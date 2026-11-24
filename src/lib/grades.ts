/**
 * School grades teachers teach and learners are in, in display order.
 * Shared by the teacher profile, onboarding, the public page, class requests and learner sign-up.
 */
export const GRADES = [
  "Nursery",
  "Primary 1",
  "Primary 2",
  "Primary 3",
  "Primary 4",
  "Primary 5",
  "Primary 6",
  "JSS 1",
  "JSS 2",
  "JSS 3",
  "SS 1",
  "SS 2",
  "SS 3",
  "WAEC / NECO",
  "JAMB",
  "IGCSE",
  "A level",
  "Adults",
] as const;

export type Grade = (typeof GRADES)[number];

export function isGrade(value: unknown): value is Grade {
  return typeof value === "string" && (GRADES as readonly string[]).includes(value);
}

/** Valid grades only, without repeats, in GRADES order. */
export function sortGrades(values: readonly string[]): Grade[] {
  const set = new Set(values);
  return GRADES.filter((g) => set.has(g));
}

/** "Primary 4" → { stage: "Primary", n: 4 }. Exams, Nursery and Adults have no number and never join a range. */
function numbered(grade: string) {
  const m = /^(Primary|JSS|SS) (\d)$/.exec(grade);
  return m ? { stage: m[1], n: Number(m[2]) } : null;
}

/**
 * Compresses runs into ranges for display:
 * ["Primary 4", "Primary 5", "Primary 6", "JSS 1", "SS 2"] → ["Primary 4 – 6", "JSS 1", "SS 2"].
 * Runs only join within one stage (Primary, JSS or SS); two in a row also become a range ("JSS 1 – 2").
 */
export function compressGrades(values: readonly string[]): string[] {
  const out: string[] = [];
  const grades = sortGrades(values);
  let i = 0;
  while (i < grades.length) {
    const start = numbered(grades[i]);
    let j = i;
    if (start) {
      while (j + 1 < grades.length) {
        const next = numbered(grades[j + 1]);
        if (!next || next.stage !== start.stage || next.n !== numbered(grades[j])!.n + 1) break;
        j++;
      }
    }
    out.push(j > i ? `${start!.stage} ${start!.n} – ${numbered(grades[j])!.n}` : grades[i]);
    i = j + 1;
  }
  return out;
}

/** The broad "levels" teachers picked before grades existed, mapped to grades (same as the database migration). */
export const LEGACY_LEVEL_GRADES: Record<string, Grade[]> = {
  "Early years": ["Nursery"],
  Primary: ["Primary 1", "Primary 2", "Primary 3", "Primary 4", "Primary 5", "Primary 6"],
  "Junior secondary": ["JSS 1", "JSS 2", "JSS 3"],
  "Senior secondary": ["SS 1", "SS 2", "SS 3"],
  "Exam prep (WAEC, JAMB, IGCSE)": ["WAEC / NECO", "JAMB", "IGCSE"],
  Adults: ["Adults"],
};

export function gradesFromLegacyLevels(levels: readonly string[]): Grade[] {
  const byLower = new Map(Object.entries(LEGACY_LEVEL_GRADES).map(([k, v]) => [k.toLowerCase(), v]));
  return sortGrades(levels.flatMap((l) => byLower.get(l.toLowerCase()) ?? []));
}
