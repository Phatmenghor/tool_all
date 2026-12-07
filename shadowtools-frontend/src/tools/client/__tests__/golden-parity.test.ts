/* Server parity for every category-level browser migration.
 * Each `src/tools/client/<folder>/__tests__/golden.json` is produced by the REAL Python worker:
 *   cd shadowtools-worker && python scripts/export_client_golden.py --category <catalog/x.json> <golden.json> [--extra <extra-cases.json>]
 * Every case must give the same JSON report / text / file type, or the same error code and message, in the browser.
 * Cases marked `volatile` (random or clock-based answers) are compared by shape only. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { ClientToolError, FileOut, TextOut } from "@/tools/client/shared/report";
import { CLIENT_CATEGORY_SLUGS, type ClientCategory } from "@/tools/client/slugs";

type Case = {
  slug: string;
  options: Record<string, unknown>;
  ok?: Record<string, unknown>;
  text?: string;
  filename?: string;
  binary?: { mime: string; filename: string };
  error?: { code: string; message: string };
  volatile?: boolean;
};
type Golden = { category: ClientCategory; generatedAt: string; cases: Case[] };

const FILES = import.meta.glob<Golden>("../*/__tests__/golden.json", { eager: true, import: "default" });
const GOLDEN = Object.values(FILES);

/** Same keys, recursively (values of volatile answers differ run to run). */
function shape(v: unknown): unknown {
  if (Array.isArray(v)) return v.length ? [shape(v[0])] : [];
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, shape((v as Record<string, unknown>)[k])]));
  return v === null ? null : typeof v;
}

async function run(category: ClientCategory, c: Case) {
  const engines = await loadCategoryEngines(category);
  try {
    const r = await engines[c.slug]({ text: "", options: c.options, files: [] });
    if (r instanceof TextOut) return { text: r.text, filename: r.filename };
    if (r instanceof FileOut) return { binary: { mime: r.blob.type, filename: r.filename } };
    return { ok: JSON.parse(JSON.stringify(r)) as Record<string, unknown> };
  } catch (e) {
    if (e instanceof ClientToolError) return { error: { code: e.code, message: e.message } };
    throw e;
  }
}

for (const g of GOLDEN) {
  describe(`${g.category} engines match the Python worker`, () => {
    beforeAll(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(g.generatedAt));
    });
    afterAll(() => vi.useRealTimers());

    it("covers every migrated tool of the category", async () => {
      const engines = await loadCategoryEngines(g.category);
      expect(Object.keys(engines).sort()).toEqual([...CLIENT_CATEGORY_SLUGS[g.category]].sort());
      const covered = new Set(g.cases.map((c) => c.slug));
      for (const slug of CLIENT_CATEGORY_SLUGS[g.category]) expect(covered.has(slug), `${slug} has no golden case`).toBe(true);
    });

    it.each(g.cases.map((c, i) => [`${i + 1}. ${c.slug} ${JSON.stringify(c.options).slice(0, 140)}`, c] as const))("%s", async (_n, c) => {
      const got = await run(g.category, c);
      if (c.error) {
        expect(got.error, JSON.stringify(got).slice(0, 300)).toBeDefined();
        expect(got.error!.message).toBe(c.error.message);
        expect(got.error!.code).toBe(c.error.code);
        return;
      }
      expect(got.error, got.error?.message).toBeUndefined();
      if (c.ok !== undefined) {
        if (c.volatile) expect(shape(got.ok)).toEqual(shape(c.ok));
        else expect(got.ok).toEqual(c.ok);
      } else if (c.text !== undefined) {
        if (!c.volatile) expect(got.text).toBe(c.text);
        else expect(typeof got.text).toBe("string");
        expect(got.filename).toBe(c.filename);
      } else if (c.binary) {
        expect(got.binary?.filename).toBe(c.binary.filename);
        expect(got.binary?.mime).toBe(c.binary.mime);
      }
    });
  });
}
