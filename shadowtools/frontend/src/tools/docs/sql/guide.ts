/* Shared types for authored per-tool bilingual SQL guides (EN + natural KH). */

export type Pair = readonly [en: string, kh: string];

export interface SqlGuide {
  /** Khmer display title for the tool (used in V61 seed translations). */
  nameKh: string;
  overview: Pair;
  purpose: Pair;
  whenToUse: Pair;
  step: Pair;
  useCase: Pair;
  bestPractice: Pair;
  security: Pair;
  related: string;
  errorProblem: Pair;
  errorCause: Pair;
  errorFix: Pair;
  verifyLabel: Pair;
  verifyCommand: string;
}
