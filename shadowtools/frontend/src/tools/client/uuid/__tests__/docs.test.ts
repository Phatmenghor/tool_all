/* Verifies all 280 UUID & ID tool docs (EN + KH, 14 sections, uniqueness, option parity, engine-verified examples),
 * screen layout parity, sensitive tool flags, and i18n error key coverage. */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/i18n";
import { getRegisteredDoc } from "@/tools/docs/registry";
import { UUID_DOCS } from "@/tools/docs/uuid";
import { runSample, splitSample } from "@/tools/docs/uuid/samples";
import { isSensitiveTool } from "@/workspace/lib/sensitive";
import { UUID_EDITOR_SLUGS } from "@/workspace/screens/uuid";
import { UUID_SLUGS } from "../groups";
import { UUID_ENGINES, UUID_TOOLS } from "..";
import { toEngine } from "../core/spec";
import { parseUuid, variantOf, versionOf } from "../core/uuid";
import { TextOut } from "../../shared/report";

const khmer = /[\u1780-\u17ff]/;
const bySlug = new Map(UUID_DOCS.map((d) => [d.slug, d]));

describe("UUID documentation coverage and quality", () => {
  it("registers a complete 14-section bilingual doc for every one of the 280 manifest tools", () => {
    expect(UUID_DOCS).toHaveLength(280);
    for (const slug of UUID_SLUGS) {
      const doc = bySlug.get(slug);
      expect(doc, slug).toBeTruthy();
      expect(getRegisteredDoc(slug), `${slug} in registry`).toBeTruthy();
      if (!doc) continue;
      for (const [label, t] of [
        ["overview", doc.overview],
        ["purpose", doc.purpose],
        ["whenToUse", doc.whenToUse],
      ] as const) {
        expect(t.en.length, `${slug}.${label}.en`).toBeGreaterThan(20);
        expect(t.kh, `${slug}.${label}.kh`).toMatch(khmer);
      }
      expect(doc.steps.length, `${slug}.steps`).toBeGreaterThanOrEqual(3);
      for (const s of doc.steps) {
        expect(s.en.length, `${slug}.step.en`).toBeGreaterThan(15);
        expect(s.kh, `${slug}.step.kh`).toMatch(khmer);
      }
      expect(doc.useCases.length, `${slug}.useCases`).toBeGreaterThan(0);
      expect(doc.bestPractices.length, `${slug}.bestPractices`).toBeGreaterThan(0);
      expect(doc.errors.length, `${slug}.errors`).toBeGreaterThan(0);
      expect(doc.security.length, `${slug}.security`).toBeGreaterThan(0);
      expect(doc.compatibility.length, `${slug}.compatibility`).toBeGreaterThan(0);
      expect(doc.verify.length, `${slug}.verify`).toBeGreaterThan(0);
      expect(doc.links.length, `${slug}.links`).toBeGreaterThan(0);
      expect(doc.related.length, `${slug}.related`).toBeGreaterThan(0);
      expect(doc.limitations?.length ?? 0, `${slug}.limitations`).toBeGreaterThan(0);
    }
  });

  it("keeps core per-tool sections unique across all 280 tools", () => {
    const overviewsEn = new Set<string>();
    const overviewsKh = new Set<string>();
    const whenEn = new Set<string>();
    const step0En = new Set<string>();
    for (const doc of UUID_DOCS) {
      expect(overviewsEn.has(doc.overview.en), `duplicate overview.en on ${doc.slug}`).toBe(false);
      expect(overviewsKh.has(doc.overview.kh), `duplicate overview.kh on ${doc.slug}`).toBe(false);
      expect(whenEn.has(doc.whenToUse.en), `duplicate whenToUse.en on ${doc.slug}`).toBe(false);
      expect(step0En.has(doc.steps[0].en), `duplicate steps[0].en on ${doc.slug}`).toBe(false);
      overviewsEn.add(doc.overview.en);
      overviewsKh.add(doc.overview.kh);
      whenEn.add(doc.whenToUse.en);
      step0En.add(doc.steps[0].en);
    }
  });

  it("keeps documented fields 1-to-1 with each tool's option specs", () => {
    for (const slug of UUID_SLUGS) {
      const tool = UUID_TOOLS[slug];
      const doc = bySlug.get(slug)!;
      expect(
        doc.fields.map((f) => f.name),
        slug,
      ).toEqual(tool.options.map((o) => o.name));
      for (const f of doc.fields) {
        expect(f.description.en.length, `${slug}.${f.name}.en`).toBeGreaterThan(5);
        expect(f.description.kh, `${slug}.${f.name}.kh`).toMatch(khmer);
      }
    }
  });

  it("matches every basic and advanced example output to the real engine", async () => {
    const updated: Record<string, [string, string]> = {};
    for (const slug of UUID_SLUGS) {
      const tool = UUID_TOOLS[slug];
      const doc = bySlug.get(slug)!;
      const basicActual = await runSample(tool, tool.samples[0]);
      const advActual = await runSample(tool, tool.samples[1]);
      updated[slug] = [basicActual, advActual];
      if (process.env.UUID_UPDATE_DOCS !== "1") {
        expect(doc.examples.basic[0].output, `${slug} basic example`).toBe(basicActual);
        expect(doc.examples.advanced[0].output, `${slug} advanced example`).toBe(advActual);
      }
    }
    if (process.env.UUID_UPDATE_DOCS === "1") {
      writeFileSync(resolve(process.cwd(), "src/tools/docs/uuid/expected-outputs.json"), JSON.stringify(updated, null, 2) + "\n", "utf8");
    }
  }, 120_000);

  it("verifies volatile UUID generators under real crypto.getRandomValues by structure, version and variant", async () => {
    for (const [slug, expectedVersion] of [
      ["uuid-v1-generator", 1],
      ["uuid-v4-generator", 4],
      ["uuid-v6-generator", 6],
      ["uuid-v7-generator", 7],
      ["uuid-v8-generator", 8],
    ] as const) {
      const tool = UUID_TOOLS[slug];
      const { text, options } = splitSample(tool.samples[0]);
      const res = await toEngine(tool)({ text, options });
      expect(res, slug).toBeInstanceOf(TextOut);
      const values = (res as TextOut).text.trim().split("\n");
      expect(values.length, slug).toBeGreaterThan(0);
      for (const v of values) {
        const bytes = parseUuid(v).bytes;
        expect(versionOf(bytes), `${slug} version`).toBe(expectedVersion);
        expect(variantOf(bytes), `${slug} variant`).toBe("rfc9562");
      }
    }
  });
});

describe("UUID workspace wiring, screens, sensitivity and i18n", () => {
  it("keeps UUID_EDITOR_SLUGS 1-to-1 with tools that set input: true", () => {
    const fromSpecs = UUID_SLUGS.filter((s) => UUID_TOOLS[s].input === true).sort();
    expect([...UUID_EDITOR_SLUGS].sort()).toEqual(fromSpecs);
  });

  it("marks every sensitive UUID tool in sensitive.ts", () => {
    const sensitiveSpecs = UUID_SLUGS.filter((s) => UUID_TOOLS[s].sensitive === true);
    expect(sensitiveSpecs.length).toBeGreaterThanOrEqual(3);
    for (const slug of sensitiveSpecs) {
      expect(isSensitiveTool(slug, "uuid-id-generators"), slug).toBe(true);
    }
    expect(isSensitiveTool("uuid-v4-generator", "uuid-id-generators")).toBe(false);
  });

  it("exports an engine for every manifest slug", () => {
    expect(Object.keys(UUID_ENGINES).sort()).toEqual([...UUID_SLUGS].sort());
  });

  it("provides EN and KH translations for every uuidTools i18n key", () => {
    const enUuid = (MESSAGES.en as unknown as Record<string, { errors: Record<string, string>; notices: Record<string, string> }>)
      .uuidTools;
    const khUuid = (MESSAGES.kh as unknown as Record<string, { errors: Record<string, string>; notices: Record<string, string> }>)
      .uuidTools;
    expect(enUuid).toBeTruthy();
    expect(khUuid).toBeTruthy();
    expect(Object.keys(khUuid.errors).sort()).toEqual(Object.keys(enUuid.errors).sort());
    expect(Object.keys(khUuid.notices).sort()).toEqual(Object.keys(enUuid.notices).sort());
    for (const [k, v] of Object.entries(khUuid.errors)) expect(v, `kh.errors.${k}`).toMatch(khmer);
    for (const [k, v] of Object.entries(khUuid.notices)) expect(v, `kh.notices.${k}`).toMatch(khmer);
  });
});
