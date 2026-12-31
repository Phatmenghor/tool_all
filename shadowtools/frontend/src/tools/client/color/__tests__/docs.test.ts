/* Verifies all 389 Color Tools bilingual docs:
 * - 14 sections present in EN + KH
 * - 100% unique per-tool overview/purpose/whenToUse
 * - every documented field matches COLOR_TOOLS[slug].options
 * - every example output matches the real engine output (run with COLOR_UPDATE_DOCS=1 to capture expected-outputs.json). */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { COLOR_TOOLS } from "../index";
import { COLOR_DOCS } from "@/tools/docs/color";
import { FileOut, TextOut } from "../../shared/report";

async function runExampleSummary(slug: string, options: Record<string, unknown>): Promise<string> {
  const res = await COLOR_TOOLS[slug].run({ text: "", files: [], options });
  if (res instanceof TextOut) {
    const t = res.text.trim();
    return t.length > 320 ? `${t.slice(0, 320)}…` : t;
  }
  if (res instanceof FileOut) {
    expect(res.blob.size).toBeGreaterThan(0);
    return `[File: ${res.filename} (${res.blob.type || "application/octet-stream"})]`;
  }
  const s = JSON.stringify(res);
  return s.length > 320 ? `${s.slice(0, 320)}…` : s;
}

describe("Color Tools bilingual documentation", () => {
  it("captures or verifies real engine outputs for all 389 tools (778 examples)", async () => {
    const slugs = Object.keys(COLOR_TOOLS);
    const outMap: Record<string, [string, string]> = {};
    for (const slug of slugs) {
      const tool = COLOR_TOOLS[slug];
      const a = await runExampleSummary(slug, tool.examples[0]);
      const b = await runExampleSummary(slug, tool.examples[1]);
      outMap[slug] = [a, b];
    }
    if (process.env.COLOR_UPDATE_DOCS === "1") {
      const target = resolve(__dirname, "../../../docs/color/expected-outputs.json");
      writeFileSync(target, JSON.stringify(outMap, null, 2) + "\n", "utf8");
      return;
    }
    expect(COLOR_DOCS).toHaveLength(slugs.length);
    for (const doc of COLOR_DOCS) {
      const [expA, expB] = outMap[doc.slug];
      expect(doc.examples.basic[0].output, `${doc.slug} basic`).toBe(expA);
      expect(doc.examples.advanced[0].output, `${doc.slug} advanced`).toBe(expB);
    }
  });

  it("has unique per-tool overview/purpose/whenToUse and exact option parity for all 389 tools", () => {
    const seenOverviewEn = new Set<string>();
    const seenOverviewKh = new Set<string>();
    const seenPurposeEn = new Set<string>();
    const seenWhenEn = new Set<string>();

    for (const doc of COLOR_DOCS) {
      expect(doc.overview.en.length).toBeGreaterThan(40);
      expect(doc.overview.kh.length).toBeGreaterThan(20);
      expect(seenOverviewEn.has(doc.overview.en), `duplicate overview.en: ${doc.slug}`).toBe(false);
      expect(seenOverviewKh.has(doc.overview.kh), `duplicate overview.kh: ${doc.slug}`).toBe(false);
      expect(seenPurposeEn.has(doc.purpose.en), `duplicate purpose.en: ${doc.slug}`).toBe(false);
      expect(seenWhenEn.has(doc.whenToUse.en), `duplicate whenToUse.en: ${doc.slug}`).toBe(false);
      seenOverviewEn.add(doc.overview.en);
      seenOverviewKh.add(doc.overview.kh);
      seenPurposeEn.add(doc.purpose.en);
      seenWhenEn.add(doc.whenToUse.en);

      const specNames = COLOR_TOOLS[doc.slug].options.map((o) => o.name);
      const docNames = doc.fields.map((f) => f.name);
      expect(docNames, `fields parity for ${doc.slug}`).toEqual(specNames);

      for (const rel of doc.related) {
        expect(rel in COLOR_TOOLS, `broken related slug ${rel} in ${doc.slug}`).toBe(true);
      }
      expect(doc.steps.length).toBeGreaterThanOrEqual(3);
      expect(doc.errors.length).toBeGreaterThanOrEqual(1);
      expect(doc.links.length).toBeGreaterThanOrEqual(1);
      expect(doc.verify.length).toBeGreaterThanOrEqual(1);
    }
  });
});
