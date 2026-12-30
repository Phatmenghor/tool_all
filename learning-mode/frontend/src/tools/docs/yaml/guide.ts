/* Authors provide each YAML guide's copy directly; this type keeps languages and sections paired. */
export type Pair = readonly [english: string, khmer: string];

export type YamlGuide = readonly [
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
