/* Text & Content Generators: words, sentences, articles, comments, slugs, URLs, file names, Markdown, HTML, Unicode and templated text. */
import { renderTemplate } from "../core/template";
import { fail, makeRows, startRun, sel, type DgOption } from "../core/spec";
import { emitValues, fieldList, list, LIST_FORMATS, type Body } from "./build";

const n = (name: string, def: number, min = 1, max = 1000): DgOption => ({ name, type: "number", default: def, min, max });
const t = (name: string, def = ""): DgOption => ({ name, type: "text", default: def });

const textList = (type: string, argOpt: string, what: [string, string], related: string[], name: string, extra: DgOption[] = []): Body =>
  fieldList(type, { argOpt: argOpt || undefined, what, related, name, extra });

const block = (run: ReturnType<typeof startRun>, spec: string, joinWith: string) =>
  makeRows(run, spec)
    .map((r) => String(r.v))
    .join(joinWith);

export const textTools: Record<string, Body> = {
  "khmer-placeholder-text-generator": list({
    extra: [n("paragraphs", 3, 1, 50), n("sentences", 4, 1, 20)],
    what: ["Khmer placeholder paragraphs", "កថាខណ្ឌតំណាងជាភាសាខ្មែរ"],
    gen: () => "",
    finish: (_v, run) => {
      const sub = { ...run, loc: "kh" as const, count: run.o.int("paragraphs", 3, 1, 50) };
      return makeRows(sub, `v:paragraph(${run.o.int("sentences", 4, 1, 20)})`, "kh").map((r) => r.v);
    },
    related: ["lorem-ipsum-generator", "random-paragraph-generator", "multilingual-text-generator"],
    samples: [
      { seed: "demo", paragraphs: 2, sentences: 3 },
      { seed: "long", paragraphs: 3, sentences: 5, format: "json" },
    ],
    name: "khmer-text",
  }),
  "random-word-generator": textList(
    "word",
    "",
    ["random words", "ពាក្យចៃដន្យ"],
    ["random-sentence-generator", "random-keyword-generator", "random-text-generator"],
    "words",
  ),
  "random-sentence-generator": textList(
    "sentence",
    "words",
    ["random sentences", "ប្រយោគចៃដន្យ"],
    ["random-word-generator", "random-paragraph-generator", "random-comment-generator"],
    "sentences",
    [n("words", 0, 0, 60)],
  ),
  "random-paragraph-generator": textList(
    "paragraph",
    "sentences",
    ["random paragraphs", "កថាខណ្ឌចៃដន្យ"],
    ["random-sentence-generator", "random-text-generator", "random-article-generator"],
    "paragraphs",
    [n("sentences", 0, 0, 30)],
  ),
  "random-text-generator": list({
    extra: [sel("unit", ["words", "sentences", "paragraphs"], "paragraphs"), n("amount", 3, 1, 5000)],
    locale: true,
    what: ["random text", "អត្ថបទចៃដន្យ"],
    gen: () => "",
    finish: (_v, run) => {
      const unit = run.o.str("unit", "paragraphs");
      const amount = run.o.int("amount", 3, 1, 5000);
      return Array.from({ length: run.count }, (_, k) => {
        const sub = { ...run, count: amount, rng: run.rng.fork(`t${k}`) };
        return unit === "words"
          ? block(sub, "v:word", run.loc === "kh" ? "" : " ")
          : unit === "sentences"
            ? block(sub, "v:sentence", " ")
            : block(sub, "v:paragraph", "\n\n");
      });
    },
    related: ["random-paragraph-generator", "lorem-ipsum-generator", "random-article-generator"],
    samples: [
      { count: 1, seed: "demo", unit: "sentences", amount: 3 },
      { count: 2, seed: "khmer", locale: "kh", unit: "paragraphs", amount: 2, format: "json" },
    ],
    name: "text",
  }),
  "random-title-generator": textList(
    "title",
    "",
    ["random titles", "ចំណងជើងចៃដន្យ"],
    ["random-description-generator", "random-article-generator", "movie-title-generator"],
    "titles",
  ),
  "random-description-generator": textList(
    "description",
    "",
    ["random descriptions", "ការពិពណ៌នាចៃដន្យ"],
    ["random-title-generator", "product-description-generator", "random-comment-generator"],
    "descriptions",
  ),
  "random-article-generator": list({
    extra: [n("paragraphs", 4, 1, 30)],
    locale: true,
    what: ["random articles", "អត្ថបទចៃដន្យ"],
    gen: () => "",
    finish: (_v, run) =>
      Array.from({ length: run.count }, (_, k) => {
        const sub = { ...run, count: 1, rng: run.rng.fork(`a${k}`) };
        const title = block(sub, "v:title", "");
        const body = block({ ...sub, count: run.o.int("paragraphs", 4, 1, 30) }, "v:paragraph", "\n\n");
        return `# ${title}\n\n${body}`;
      }),
    related: ["random-title-generator", "random-markdown-generator", "random-paragraph-generator"],
    samples: [
      { count: 1, seed: "demo", paragraphs: 2 },
      { count: 2, seed: "khmer", locale: "kh", paragraphs: 2, format: "json" },
    ],
    name: "articles",
  }),
  "random-comment-generator": textList(
    "comment",
    "",
    ["random comments", "មតិយោបល់ចៃដន្យ"],
    ["random-review-generator", "random-sentence-generator", "product-review-generator"],
    "comments",
  ),
  "random-review-generator": textList(
    "review",
    "",
    ["random reviews", "ការវាយតម្លៃចៃដន្យ"],
    ["product-review-generator", "movie-review-generator", "random-comment-generator"],
    "reviews",
  ),
  "random-quote-generator": textList(
    "quote",
    "",
    ["random quotes", "សម្រង់ចៃដន្យ"],
    ["random-slogan-generator", "random-sentence-generator", "random-title-generator"],
    "quotes",
  ),
  "random-slogan-generator": textList(
    "slogan",
    "",
    ["random slogans", "ពាក្យស្លោកចៃដន្យ"],
    ["random-quote-generator", "company-name-generator", "random-hashtag-generator"],
    "slogans",
  ),
  "random-hashtag-generator": textList(
    "hashtag",
    "",
    ["random hashtags", "ហាសថេកចៃដន្យ"],
    ["random-keyword-generator", "random-slogan-generator", "random-slug-generator"],
    "hashtags",
  ),
  "random-keyword-generator": textList(
    "keyword",
    "",
    ["random keywords", "ពាក្យគន្លឹះចៃដន្យ"],
    ["random-hashtag-generator", "random-word-generator", "random-slug-generator"],
    "keywords",
  ),
  "random-slug-generator": textList(
    "slug",
    "",
    ["random URL slugs", "slug URL ចៃដន្យ"],
    ["random-url-generator", "random-keyword-generator", "random-file-name-generator"],
    "slugs",
  ),
  "random-url-generator": textList(
    "url",
    "",
    ["random URLs", "URL ចៃដន្យ"],
    ["random-domain-name-generator", "url-generator", "random-slug-generator"],
    "urls",
  ),
  "random-domain-name-generator": textList(
    "domain",
    "",
    ["random domain names", "ឈ្មោះដូមេនចៃដន្យ"],
    ["random-url-generator", "domain-name-generator", "subdomain-generator"],
    "domains",
  ),
  "random-file-name-generator": textList(
    "fileName",
    "",
    ["random file names", "ឈ្មោះឯកសារចៃដន្យ"],
    ["random-file-path-generator", "file-metadata-generator", "random-slug-generator"],
    "file-names",
  ),
  "random-file-path-generator": textList(
    "filePath",
    "",
    ["random file paths", "ផ្លូវឯកសារចៃដន្យ"],
    ["random-file-name-generator", "file-metadata-generator", "random-url-generator"],
    "file-paths",
  ),
  "random-markdown-generator": list({
    extra: [n("sections", 3, 1, 20)],
    locale: true,
    what: ["random Markdown documents", "ឯកសារ Markdown ចៃដន្យ"],
    gen: () => "",
    finish: (_v, run) =>
      Array.from({ length: run.count }, (_, k) => {
        const sub = { ...run, count: 1, rng: run.rng.fork(`m${k}`) };
        const one = (spec: string) => block(sub, spec, "");
        const parts = [`# ${one("v:title")}`, one("v:paragraph")];
        for (let s = 0; s < run.o.int("sections", 3, 1, 20); s++)
          parts.push(
            `## ${one("v:title")}`,
            one("v:paragraph"),
            `- ${one("v:words(3)")}\n- ${one("v:words(3)")}\n- ${one("v:words(3)")}`,
            `[${one("v:words(2)")}](${one("v:url")})`,
          );
        parts.push("| Name | Value |\n| --- | --- |\n| alpha | 1 |\n| beta | 2 |", "```text\nsample code block\n```");
        return parts.join("\n\n");
      }),
    related: ["random-html-generator", "markdown-table-data-generator", "random-article-generator"],
    samples: [
      { count: 1, seed: "demo", sections: 1 },
      { count: 1, seed: "khmer", locale: "kh", sections: 2, format: "json" },
    ],
    name: "markdown",
  }),
  "random-html-generator": list({
    extra: [n("sections", 3, 1, 20)],
    locale: true,
    what: ["random HTML fragments", "បំណែក HTML ចៃដន្យ"],
    gen: () => "",
    finish: (_v, run) =>
      Array.from({ length: run.count }, (_, k) => {
        const sub = { ...run, count: 1, rng: run.rng.fork(`h${k}`) };
        const one = (spec: string) => block(sub, spec, "").replaceAll("&", "&amp;").replaceAll("<", "&lt;");
        const out = [`<article>`, `  <h1>${one("v:title")}</h1>`];
        for (let s = 0; s < run.o.int("sections", 3, 1, 20); s++)
          out.push(
            `  <section>`,
            `    <h2>${one("v:title")}</h2>`,
            `    <p>${one("v:paragraph")}</p>`,
            `    <ul><li>${one("v:words(2)")}</li><li>${one("v:words(2)")}</li></ul>`,
            `  </section>`,
          );
        out.push(`</article>`);
        return out.join("\n");
      }),
    related: ["random-markdown-generator", "html-table-data-generator", "random-article-generator"],
    samples: [
      { count: 1, seed: "demo", sections: 1 },
      { count: 1, seed: "khmer", locale: "kh", sections: 2, format: "json" },
    ],
    name: "html",
  }),
  "random-unicode-text-generator": list({
    extra: [
      n("length", 20, 1, 5000),
      sel("script", ["latin-extended", "greek", "cyrillic", "khmer", "cjk", "arabic", "emoji", "mixed"], "mixed"),
    ],
    what: ["random Unicode text", "អត្ថបទ Unicode ចៃដន្យ"],
    gen: (run) => {
      const ranges: Record<string, [number, number][]> = {
        "latin-extended": [[0xc0, 0x17f]],
        greek: [[0x391, 0x3c9]],
        cyrillic: [[0x410, 0x44f]],
        khmer: [[0x1780, 0x17b3]],
        cjk: [[0x4e00, 0x4f00]],
        arabic: [[0x627, 0x64a]],
        emoji: [[0x1f600, 0x1f64f]],
      };
      const s = run.o.str("script", "mixed") ?? "mixed";
      const pool = s === "mixed" ? Object.values(ranges).flat() : ranges[s];
      let out = "";
      for (let i = 0; i < run.o.int("length", 20, 1, 5000); i++) {
        const [lo, hi] = run.rng.pick(pool);
        out += String.fromCodePoint(run.rng.int(lo, hi));
      }
      return out;
    },
    related: ["unicode-test-data-generator", "multilingual-text-generator", "khmer-character-test-data-generator"],
    refs: ["unicode"],
    samples: [
      { count: 3, seed: "demo", length: 12, script: "greek" },
      { count: 3, seed: "mix", length: 10, script: "mixed", format: "json" },
    ],
    name: "unicode-text",
  }),
  "multilingual-text-generator": list({
    extra: [n("sentences", 1, 1, 20)],
    what: ["multilingual text", "អត្ថបទពហុភាសា"],
    gen: () => "",
    finish: (_v, run) =>
      Array.from({ length: run.count }, (_, k) => {
        const sub = { ...run, count: run.o.int("sentences", 1, 1, 20), rng: run.rng.fork(`ml${k}`) };
        return (["en", "kh", "zh", "ja", "ko"] as const)
          .map(
            (l) =>
              `${l}: ${makeRows(sub, "v:sentence", l)
                .map((r) => r.v)
                .join(l === "en" || l === "ko" ? " " : "")}`,
          )
          .join("\n");
      }),
    related: ["khmer-placeholder-text-generator", "random-unicode-text-generator", "multi-language-dataset-generator"],
    samples: [
      { count: 1, seed: "demo", sentences: 1 },
      { count: 2, seed: "more", sentences: 2, format: "json" },
    ],
    name: "multilingual",
  }),
  "text-pattern-generator": list({
    extra: [t("template", "{word}-{int(1;99)} by {fullName}")],
    locale: true,
    what: ["text from a template", "អត្ថបទតាមពុម្ព"],
    gen: () => "",
    finish: (_v, run) => renderTemplate(run.o.str("template", "{word}-{int(1;99)} by {fullName}") ?? "", run),
    related: ["template-based-data-generator", "sequential-text-generator", "pattern-based-data-generator"],
    samples: [
      { count: 3, seed: "demo", template: "{word}-{int(1;99)} by {fullName}" },
      { count: 3, seed: "khmer", locale: "kh", template: "{n}. {fullName} ({city})", format: "json" },
    ],
    name: "text-patterns",
  }),
  "repeated-text-generator": {
    options: [n("repeat", 5, 1, 100000), t("separator", "\\n"), { name: "input", type: "textarea" }, sel("format", LIST_FORMATS, "lines")],
    input: true,
    samples: [
      { input: "Hello", repeat: 3, separator: " " },
      { input: "សួស្តី", repeat: 4, separator: "\\n" },
    ],
    related: ["sequential-text-generator", "maximum-length-string-generator", "large-dataset-generator"],
    refs: ["random"],
    what: ["repeated text", "អត្ថបទដដែលៗ"],
    run: (o, input) => {
      if (!input) fail("inputRequired");
      const run = startRun(o, { count: 1, format: "lines" });
      const sep = (o.str("separator", "\\n") ?? "\\n").replaceAll("\\n", "\n").replaceAll("\\t", "\t");
      const reps = o.int("repeat", 5, 1, 100000);
      if (input.length * reps > 5_000_000) fail("tooLarge", { limit: 5_000_000 });
      return emitValues([Array.from({ length: reps }, () => input).join(sep)], { ...run, format: "lines" }, "repeated");
    },
  },
  "sequential-text-generator": list({
    extra: [t("prefix", "item-"), t("suffix"), n("start", 1, -1e9, 1e9), n("step", 1, -1e6, 1e6), n("padding", 3, 0, 20)],
    what: ["sequential text", "អត្ថបទតាមលំដាប់"],
    gen: (run, i) =>
      `${run.o.str("prefix", "item-")}${String(run.o.int("start", 1) + i * run.o.int("step", 1)).padStart(run.o.int("padding", 3, 0, 20), "0")}${run.o.str("suffix", "")}`,
    related: ["text-pattern-generator", "sequential-data-generator", "random-sequence-generator"],
    samples: [
      { count: 4, seed: "demo", prefix: "item-", start: 1, step: 1, padding: 3 },
      { count: 4, seed: "inv", prefix: "INV-2026-", start: 100, step: 5, padding: 5, suffix: "-KH", format: "json" },
    ],
    name: "sequential-text",
  }),
};
