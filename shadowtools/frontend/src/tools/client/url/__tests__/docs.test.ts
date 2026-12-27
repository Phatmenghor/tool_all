/* Verifies the documentation of all 407 URL tools (EN + KH sections, uniqueness, option parity, engine-verified examples), the workspace wiring
 * (editor and sensitive slug sets, engines) and that the registry serves every doc. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getRegisteredDoc } from "@/tools/docs/registry";
import { URL_DOCS } from "@/tools/docs/url";
import { SERVER_EXAMPLE_NOTE, runSample } from "@/tools/docs/url/samples";
import { isSensitiveTool } from "@/workspace/lib/sensitive";
import { URL_EDITOR_SLUGS, URL_SENSITIVE_SLUGS } from "@/workspace/screens/url/slug-sets";
import { URL_SLUGS } from "../groups";
import { URL_ENGINES, URL_TOOLS } from "..";

const khmer = /[\u1780-\u17ff]/;
const bySlug = new Map(URL_DOCS.map((d) => [d.slug, d]));
const manifest = JSON.parse(readFileSync("../../docs/url-tools-manifest.json", "utf8")) as { tools: { slug: string; mode: string }[] };
const modeOf = new Map(manifest.tools.map((t) => [t.slug, t.mode]));

describe("URL documentation coverage and quality", () => {
  it("registers a complete bilingual doc for every one of the 407 manifest tools", () => {
    expect(URL_DOCS).toHaveLength(407);
    for (const slug of URL_SLUGS) {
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
      for (const key of ["useCases", "bestPractices", "errors", "security", "compatibility", "verify", "links"] as const)
        expect(doc[key].length, `${slug}.${key}`).toBeGreaterThan(0);
      expect(doc.limitations?.length ?? 0, `${slug}.limitations`).toBeGreaterThan(0);
      for (const l of doc.links) expect(l.url, slug).toMatch(/^https:\/\//);
    }
  });

  it("keeps the per-tool overview and when-to-use texts unique", () => {
    const seen = new Map<string, string>();
    for (const doc of URL_DOCS)
      for (const text of [doc.overview.en, doc.overview.kh, doc.whenToUse.en]) {
        expect(seen.get(text), `${doc.slug} repeats a text of ${seen.get(text)}`).toBeUndefined();
        seen.set(text, doc.slug);
      }
  });

  it("keeps documented fields 1-to-1 with each tool's option specs", () => {
    for (const slug of URL_SLUGS) {
      const doc = bySlug.get(slug)!;
      expect(
        doc.fields.map((f) => f.name),
        slug,
      ).toEqual(URL_TOOLS[slug].options.map((o) => o.name));
      for (const f of doc.fields) {
        expect(f.description.en.length, `${slug}.${f.name}.en`).toBeGreaterThan(2);
        expect(f.description.kh, `${slug}.${f.name}.kh`).toMatch(khmer);
      }
    }
  });

  it("matches every captured example output to the real engine (server-mode tools carry the fixed note)", async () => {
    for (const slug of URL_SLUGS) {
      const doc = bySlug.get(slug)!;
      const tool = URL_TOOLS[slug];
      if (modeOf.get(slug) !== "client") {
        expect(doc.examples.basic[0].output, slug).toBe(SERVER_EXAMPLE_NOTE);
        continue;
      }
      const [basic, advanced] = [await runSample(tool, tool.samples[0]), await runSample(tool, tool.samples[1])];
      if (tool.volatile) {
        // clock or random output (for example a calendar DTSTAMP): only the presence of a captured example is checked
        expect((doc.examples.basic[0]?.output ?? "").length, `${slug} basic`).toBeGreaterThan(0);
        expect((doc.examples.advanced[0]?.output ?? "").length, `${slug} advanced`).toBeGreaterThan(0);
        continue;
      }
      expect(doc.examples.basic[0].output, `${slug} basic`).toBe(basic);
      expect(doc.examples.advanced[0].output, `${slug} advanced`).toBe(advanced);
    }
  }, 180_000);
});

describe("URL workspace wiring", () => {
  it("keeps URL_EDITOR_SLUGS 1-to-1 with tools that set input: true", () => {
    expect([...URL_EDITOR_SLUGS].sort()).toEqual(URL_SLUGS.filter((s) => URL_TOOLS[s].input === true).sort());
  });
  it("marks every sensitive URL tool in sensitive.ts and keeps plain tools unmarked", () => {
    expect(URL_SENSITIVE_SLUGS.size).toBeGreaterThan(10);
    for (const slug of URL_SENSITIVE_SLUGS) expect(isSensitiveTool(slug, "url-tools"), slug).toBe(true);
    const plain = URL_SLUGS.find((s) => !URL_SENSITIVE_SLUGS.has(s) && !/password|secret|token|key|sign|private|credential/.test(s));
    expect(isSensitiveTool(plain!, "url-tools")).toBe(false);
  });
  it("exports an engine for every manifest slug", () => {
    expect(Object.keys(URL_ENGINES).sort()).toEqual([...URL_SLUGS].sort());
  });
});
