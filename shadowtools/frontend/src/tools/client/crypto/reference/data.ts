/* Reference data model: topics made of sections of entries (term, English, Khmer, optional example). Pipe-separated rows keep the data compact. */
export interface Entry {
  term: string;
  en: string;
  kh: string;
  example: string;
}
export interface Section {
  id: string;
  title: [string, string];
  entries: Entry[];
}
export interface Topic {
  summary: [string, string];
  sections: Section[];
}

export const rows = (lines: string): Entry[] =>
  lines
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [term, en, kh = "", example = ""] = l.split("|").map((x) => x.trim());
      return { term, en, kh, example };
    });
export const sec = (id: string, en: string, kh: string, lines: string): Section => ({ id, title: [en, kh], entries: rows(lines) });
export const topic = (en: string, kh: string, ...sections: Section[]): Topic => ({ summary: [en, kh], sections });
