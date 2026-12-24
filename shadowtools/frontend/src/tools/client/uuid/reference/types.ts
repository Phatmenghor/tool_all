/* Offline bilingual reference entries: term, English text, Khmer text, example, short language-neutral note (source or section). */
export type Ref = readonly [term: string, en: string, kh: string, example: string, notes: string];
export type RefSet = Record<string, readonly Ref[]>;
