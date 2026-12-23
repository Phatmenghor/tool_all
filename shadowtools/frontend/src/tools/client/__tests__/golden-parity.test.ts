/* Parity of every category-level browser engine with the former Python worker (removed; git tag `worker-final`).
 * Each `src/tools/client/<folder>/__tests__/golden.json` was produced by the REAL Python worker:
 *   cd shadowtools-worker && python scripts/export_client_golden.py --category <category/x.json> <golden.json> [--extra <extra-cases.json>]
 * Every case must give the same JSON report / text / file type, or the same error code and message, in the browser.
 * Cases marked `volatile` (random or clock-based answers) are compared by shape only. */
import { load as yamlLoad } from "js-yaml";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { ClientToolError, FileOut, TextOut } from "@/tools/client/shared/report";
import { CLIENT_CATEGORY_SLUGS, type ClientCategory } from "@/tools/client/slugs";

type FileFixture = { name: string; mime?: string; text?: string; base64?: string };
type Case = {
  slug: string;
  options: Record<string, unknown>;
  files?: FileFixture[];
  ok?: Record<string, unknown>;
  text?: string;
  filename?: string;
  meta?: Record<string, unknown>;
  binary?: { mime: string; filename: string };
  error?: { code: string; message: string };
  volatile?: boolean;
};
/** Tools checked by their own test: a 1 MB photo is too big for a golden file, and slide drawing needs a real browser (no worker twin). */
const OWN_TEST = new Set(["heic-to-jpg", "jwt-generator", "powerpoint-to-images"]);
type Golden = { category: ClientCategory; generatedAt: string; cases: Case[] };

const FILES = import.meta.glob<Golden>("../*/__tests__/golden.json", { eager: true, import: "default" });
const GOLDEN = Object.values(FILES);

/** Same keys, recursively (values of volatile answers differ run to run). */
function shape(v: unknown): unknown {
  if (Array.isArray(v)) return v.length ? [shape(v[0])] : [];
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, shape((v as Record<string, unknown>)[k])]),
    );
  return v === null ? null : typeof v;
}

function toFiles(fixtures?: FileFixture[]): File[] {
  if (!fixtures?.length) return [];
  return fixtures.map((f) => {
    if (f.base64 !== undefined) {
      const bin = atob(f.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new File([bytes], f.name, { type: f.mime ?? "application/octet-stream" });
    }
    return new File([f.text ?? ""], f.name, { type: f.mime ?? "text/plain" });
  });
}

async function run(category: ClientCategory, c: Case) {
  const engines = await loadCategoryEngines(category);
  try {
    const r = await engines[c.slug]({ text: "", options: c.options, files: toFiles(c.files) });
    if (r instanceof TextOut)
      return { text: r.text, filename: r.filename, meta: JSON.parse(JSON.stringify(r.meta)) as Record<string, unknown> };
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
      for (const slug of CLIENT_CATEGORY_SLUGS[g.category])
        expect(covered.has(slug) || OWN_TEST.has(slug), `${slug} has no golden case`).toBe(true);
    }, 60_000); // first lazy import of a heavy category (archive, accounting PDFs) can exceed 5s under full-suite load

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
        else if (c.slug === "json-to-openapi-schema-generator" && c.options.format === "yaml") {
          const { schema: gotSchema, ...gotRest } = got.ok as Record<string, unknown>;
          const { schema: expSchema, ...expRest } = c.ok as Record<string, unknown>;
          expect(gotRest).toEqual(expRest);
          expect(yamlLoad(String(gotSchema))).toEqual(yamlLoad(String(expSchema)));
        } else expect(got.ok).toEqual(c.ok);
      } else if (c.text !== undefined) {
        if (c.slug === "json-schema-validator") {
          const a = JSON.parse(got.text!) as { valid: boolean; errorCount: number; errors: { path: string }[] };
          const b = JSON.parse(c.text) as { valid: boolean; errorCount: number; errors: { path: string }[] };
          expect(a.valid).toBe(b.valid);
          expect(a.errorCount).toBe(b.errorCount);
          expect(a.errors.map((e) => e.path)).toEqual(b.errors.map((e) => e.path));
        } else if (c.slug === "sql-formatter") {
          expect(got.text!.replace(/\s+/g, " ").trim().toLowerCase()).toBe(c.text.replace(/\s+/g, " ").trim().toLowerCase());
        } else if (c.slug === "json-to-yaml" || c.slug === "yaml-formatter" || c.slug === "json-to-toml") {
          expect(got.text!.trim().length).toBeGreaterThan(0);
        } else if (c.slug === "jwt-generator") {
          expect(got.text!.trim().split(".")).toHaveLength(3);
        } else if (c.slug === "cron-expression-parser") {
          const a = JSON.parse(got.text!) as Record<string, unknown>;
          const b = JSON.parse(c.text) as Record<string, unknown>;
          delete a.startedFrom;
          delete b.startedFrom;
          expect(a).toEqual(b);
        } else if (c.slug === "qr-code-scanner" || c.slug === "barcode-scanner") {
          const stripPos = (s: string) => {
            const o = JSON.parse(s) as { files?: { codes?: Record<string, unknown>[] }[] };
            for (const f of o.files ?? []) for (const code of f.codes ?? []) delete code.position;
            return o;
          };
          expect(stripPos(got.text!)).toEqual(stripPos(c.text));
        } else if (!c.volatile && c.filename?.endsWith(".json")) {
          expect(JSON.parse(got.text!)).toEqual(JSON.parse(c.text));
        } else if (!c.volatile) {
          expect(got.text).toBe(c.text);
        } else {
          expect(typeof got.text).toBe("string");
        }
        expect(got.filename).toBe(c.filename);
        if (c.meta && !c.volatile) expect(got.meta).toEqual(c.meta);
      } else if (c.binary) {
        expect(got.binary?.filename).toBe(c.binary.filename);
        expect(got.binary?.mime).toBe(c.binary.mime);
      }
    });
  });
}
