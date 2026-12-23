/* The 20 Education, Career & Forms Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/education-career-forms-tools.json); this file only classifies slugs. */

export type EduGroup = "study" | "career" | "forms";

export const EDU_GROUPS: Record<EduGroup, readonly string[]> = {
  study: [
    "citation-reference-generator",
    "bibtex-formatter-converter",
    "quiz-exam-randomizer-pdf",
    "anki-flashcard-csv-tsv-builder",
    "study-schedule-exam-planner",
    "weighted-final-grade-needed-calculator",
    "reading-time-comprehension-planner",
    "word-bank-matching-worksheet-pdf",
  ],
  career: [
    "ats-resume-cv-pdf-builder",
    "cover-letter-generator",
    "work-experience-tenure-calculator",
    "job-application-tracker-csv-builder",
    "star-interview-answer-builder",
    "salary-negotiation-counter-offer-calculator",
  ],
  forms: [
    "printable-survey-questionnaire-pdf",
    "html-feedback-form-generator",
    "certificate-of-completion-pdf-maker",
    "rubric-grading-sheet-generator",
    "lesson-plan-template-pdf-generator",
    "attendance-sheet-printable-pdf",
  ],
};

const GROUP_BY_SLUG = new Map<string, EduGroup>(
  (Object.entries(EDU_GROUPS) as [EduGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const EDU_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function eduGroupOf(slug: string): EduGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "citation-reference-generator" -> "citationReferenceGenerator": the key stem used for per-tool extra guide copy (guide.edu.x.<stem>). */
export function eduExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
