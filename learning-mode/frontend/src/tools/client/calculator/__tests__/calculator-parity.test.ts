/* Parity of the 28 browser Calculator Tools with the former Python worker (removed; git tag `worker-final`).
 * calculator-golden.json was produced by the REAL Python worker engines
 *   (shadowtools-worker: python scripts/export_client_golden.py <cases.json> <golden.json>)
 * and every case must give exactly the same JSON report - or the same error code and message - in the browser. */
import { describe, expect, it } from "vitest";
import golden from "./calculator-golden.json";
import { CALCULATOR_ENGINES } from "@/tools/client/calculator";
import { ClientToolError } from "@/tools/client/shared/report";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";

type Golden = { slug: string; options: Record<string, unknown>; ok?: Record<string, unknown>; error?: { code: string; message: string } };
const CASES = golden as Golden[];

async function runEngine(slug: string, options: Record<string, unknown>) {
  try {
    return { ok: await CALCULATOR_ENGINES[slug]({ text: "", options, files: [] }) };
  } catch (e) {
    if (e instanceof ClientToolError) return { error: { code: e.code, message: e.message } };
    throw e;
  }
}

describe("calculator engines match the Python worker", () => {
  it("covers every migrated calculator", () => {
    const covered = new Set(CASES.map((c) => c.slug));
    for (const slug of CLIENT_CATEGORY_SLUGS["calculator-tools"]) expect(covered.has(slug), slug).toBe(true);
    expect(Object.keys(CALCULATOR_ENGINES).sort()).toEqual([...CLIENT_CATEGORY_SLUGS["calculator-tools"]].sort());
  });

  it.each(CASES.map((c, i) => [`${i + 1}. ${c.slug} ${JSON.stringify(c.options)}`, c] as const))("%s", async (_name, c) => {
    const got = await runEngine(c.slug, c.options);
    if (c.error) {
      expect(got.error, JSON.stringify(got.ok)).toBeDefined();
      expect(got.error!.message).toBe(c.error.message);
      expect(got.error!.code).toBe(c.error.code);
    } else {
      expect(got.error, got.error?.message).toBeUndefined();
      expect(got.ok).toEqual(c.ok);
    }
  });
});
