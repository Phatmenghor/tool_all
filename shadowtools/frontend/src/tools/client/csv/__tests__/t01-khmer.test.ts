/* T01: Khmer completion for the Data & CSV engines: every user-facing message is Khmer in km and unchanged in English. */
import { afterEach, describe, expect, it } from "vitest";
import { CSV_ENGINES } from "../index";
import { TextOut } from "../../shared/report";

const KHMER = /[\u1780-\u17FF]/;
const f = (s: string) => new File([s], "a.csv", { type: "text/csv" });
const SRC = "id,name,city\n1,Ann,Paris\n2,Bob,\n";
const msg = async (slug: string, options: Record<string, unknown>, src = SRC): Promise<string> => {
  try {
    await CSV_ENGINES[slug]({ text: "", options: { bom: false, ...options }, files: [f(src)] } as never);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error("expected an error");
};
afterEach(() => {
  document.documentElement.lang = "en";
});

const ERRORS: [string, Record<string, unknown>, string?][] = [
  ["filter-csv-rows", {}],
  ["filter-csv-rows", { column: "nope", op: "equals", value: "a" }],
  ["sort-csv-rows", {}],
  ["clean-csv-data", {}, ""],
  ["clean-csv-data", {}, "\u0000\u0001\u0002"],
];

describe("csv engines in Khmer", () => {
  for (const [slug, opts, src] of ERRORS) {
    it(`${slug} ${JSON.stringify(opts)} error is Khmer in km and English in en`, async () => {
      document.documentElement.lang = "en";
      const en = await msg(slug, opts, src);
      document.documentElement.lang = "km";
      const km = await msg(slug, opts, src);
      expect(en).not.toMatch(KHMER);
      expect(km).toMatch(KHMER);
      expect(km).not.toBe(en);
    });
  }

  it("result reports keep their keys and data byte-identical in km and en", async () => {
    const run = async () =>
      (await CSV_ENGINES["deduplicate-csv-rows"]({ text: "", options: { bom: false }, files: [f(SRC + "2,Bob,\n")] } as never)) as TextOut;
    document.documentElement.lang = "en";
    const en = await run();
    document.documentElement.lang = "km";
    const km = await run();
    expect(km.text).toBe(en.text);
    expect(km.meta).toEqual(en.meta);
    expect(Object.keys(km.meta)).toEqual(["rows", "columns", "rowsRemoved", "rowsBefore"]);
  });
});
