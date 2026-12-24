/* Shape of one offline JWT reference topic: tool texts plus searchable bilingual entries. */
import type { Pair } from "../core/spec";

/** term, English text, Khmer text, example, standard reference (RFC section) */
export type RefEntry = readonly [term: string, en: string, kh: string, example: string, ref: string];

export interface RefTopic {
  nameKh: string;
  overview: Pair;
  purpose: Pair;
  whenToUse: Pair;
  useCase: Pair;
  related: string;
  entries: readonly RefEntry[];
}
