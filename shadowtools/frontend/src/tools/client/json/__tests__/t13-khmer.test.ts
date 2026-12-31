import { afterEach, describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { Opts } from "@/tools/client/shared/opts";
import { SCHEMA_TOOLS } from "../schema";

const setLang = (l: string) => document.documentElement.setAttribute("lang", l);
const KHMER = /[\u1780-\u17FF]/;
const DOC = JSON.stringify({ id: 1, name: "Sok", tags: ["a", "b"], deep: { x: { y: 1 } } });

async function text(slug: string, options: Record<string, unknown>): Promise<string> {
  // The schema validator, viewer and editor are routed by API Tools; the engines themselves live in this folder.
  const own = (SCHEMA_TOOLS as Record<string, (o: Opts) => unknown>)[slug];
  if (slug.startsWith("json-schema-v")) return String(((await own(new Opts(options))) as { text: string }).text);
  const engines = await loadCategoryEngines("json-tools");
  const r = await engines[slug]({ text: String(options.input ?? ""), options, files: [] });
  return String((r as { text: string }).text);
}
async function error(slug: string, options: Record<string, unknown>): Promise<string> {
  try {
    await text(slug, options);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error("expected an error");
}

afterEach(() => setLang("en"));

describe("JSON tools in Khmer", () => {
  const reports: [string, Record<string, unknown>, string[]][] = [
    ["json-validator", { input: DOC }, ["Valid JSON", "Type:", "Size:", "Lines:", "Keys:", "Depth:"]],
    ["json-validator", { input: "{bad" }, ["Invalid JSON"]],
    ["json-size-calculator", { input: DOC }, ["Input:", "Minified:", "Characters:", "Saved by minifying", " bytes"]],
    ["json-statistics", { input: DOC }, ["Root type", "Total values", "Objects:", "Null values", "Maximum depth", "Minified size"]],
    ["json-key-counter", { input: DOC }, ["Total keys", "Different key names"]],
    ["json-array-counter", { input: DOC }, ["Arrays found", "Items in total", "Items  Path"]],
    ["json-array-counter", { input: "{}" }, ["No arrays were found"]],
    ["json-depth-calculator", { input: DOC }, ["Maximum depth", "Deepest value at"]],
    ["json-structure-analyzer", { input: DOC }, ["Path", "Types"]],
    ["json-diff", { input: DOC, input2: DOC }, ["No differences"]],
    ["json-compare", { input: '{"a":1}', input2: '{"a":2,"b":3}' }, ["Differences:", "added", "changed"]],
    ["json-tree-viewer", { input: DOC, depth: 1 }, ["deeper levels hidden"]],
    ["json-table-viewer", { input: '[{"a":1}]' }, ["Rows ", "page "]],
    [
      "json-schema-compare",
      {
        input: '{"type":"object","properties":{"a":{"type":"string"}}}',
        input2: '{"type":"object","properties":{"b":{"type":"string"}},"required":["b"]}',
      },
      ["difference", "removed", "added", "now required"],
    ],
    ["json-schema-compare", { input: '{"type":"string"}', input2: '{"type":"string"}' }, ["The two schemas"]],
    [
      "json-schema-validator",
      { input: '{"a":"x"}', schema: '{"type":"object","properties":{"a":{"type":"number"}},"required":["b"]}' },
      ["Invalid:", "problem", "must be", "must have required", "expected"],
    ],
    ["json-schema-validator", { input: '{"a":1}', schema: '{"type":"object"}' }, ["Valid: the JSON matches"]],
    ["json-schema-viewer", { input: '{"type":"object","properties":{"a":{"type":"string"}},"required":["a"]}' }, ["= required"]],
  ];
  for (const [slug, options, english] of reports) {
    it(`${slug}: fixed words are Khmer, English unchanged`, async () => {
      setLang("en");
      const en = await text(slug, options);
      for (const w of english) expect(en, `${slug} English has "${w}"`).toContain(w);
      setLang("km");
      const km = await text(slug, options);
      expect(km).toMatch(KHMER);
      for (const w of english) expect(km, `${slug} Khmer still has "${w}"`).not.toContain(w);
    });
  }

  const errors: [string, Record<string, unknown>][] = [
    ["json-beautifier", { input: "" }],
    ["json-diff", { input: "{}", input2: "" }],
    ["json-schema-compare", { input: "{}", input2: "" }],
    ["json-sort-array", { input: '{"a":1}' }],
    ["json-split", { input: '{"a":1}', mode: "count", size: 2 }],
    ["json-array-pagination", { input: '{"a":1}' }],
    ["json-key-extractor", { input: "{" }],
    ["json-patch-apply", { input: '{"a":1}', patch: '{"op":1}' }],
    ["json-patch-apply", { input: '{"a":1}', patch: '[{"op":"test","path":"/a","value":2}]' }],
    ["jsonpath-tester", { input: "{}", query: "store" }],
    ["json-pointer-tester", { input: "{}", pointer: "/missing" }],
    ["xml-to-json", { input: "hello" }],
    ["base64-to-json", { input: "!!!" }],
    ["json-to-toml", { input: '{"a":null}' }],
    ["markdown-table-to-json", { input: "x" }],
  ];
  for (const [slug, options] of errors) {
    it(`${slug}: error is Khmer, English unchanged`, async () => {
      setLang("en");
      const en = await error(slug, options);
      expect(en).not.toMatch(KHMER);
      setLang("km");
      const km = await error(slug, options);
      expect(km).toMatch(KHMER);
      expect(km).not.toMatch(/\b(Enter|This tool|The key|is not|must|Nothing exists|Invalid XML|Cannot)\b/);
    });
  }

  it("data, keys, paths and JSON type names stay as written", async () => {
    setLang("km");
    const t = await text("json-validator", { input: '{"ឈ្មោះ":"Sok"}' });
    expect(t).toContain("object");
    const tree = await text("json-tree-viewer", { input: DOC });
    expect(tree).toContain("name: string");
    expect(await text("json-beautifier", { input: '{"a":1}' })).toBe('{\n  "a": 1\n}\n');
  });
});
