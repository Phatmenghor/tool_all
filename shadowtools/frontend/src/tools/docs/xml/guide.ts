/* Authors provide each guide's copy directly; this type keeps languages and sections paired. */
export type Pair = readonly [english: string, khmer: string];
export type Guide = readonly [
  overview: Pair,
  purpose: Pair,
  when: Pair,
  step: Pair,
  useCase: Pair,
  practice: Pair,
  security: Pair,
  related: string,
  error: string,
  cause: Pair,
  fix: Pair,
];

/* Compact authoring notation groups each English section beside its Khmer counterpart. */
export function guide(related: string, error: string, ...sections: [Pair, Pair, Pair, Pair, Pair, Pair, Pair, Pair, Pair]): Guide {
  const [overview, purpose, when, step, useCase, practice, security, cause, fix] = sections;
  return [overview, purpose, when, step, useCase, practice, security, related, error, cause, fix];
}
