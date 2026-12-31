/* Khmer pages translate the fixed notes, advice, comparison words and labels of the UUID & ID tools; English stays byte-identical. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { UUID_TOOLS } from "..";
import { runSample } from "@/tools/docs/uuid/samples";
import { localizeIdResult } from "../core/kh-words";

const KHMER = /[ក-៿]/;
const setLang = (lang: string) => vi.stubGlobal("document", { documentElement: { lang } });
const sample = (slug: string, i = 0) => runSample(UUID_TOOLS[slug], UUID_TOOLS[slug].samples[i]);
afterEach(() => vi.unstubAllGlobals());

describe("UUID & ID tools in Khmer", () => {
  it("database-primary-key-comparison: every descriptive cell is Khmer", async () => {
    setLang("en");
    const en = await sample("database-primary-key-comparison");
    expect(en).toContain("excellent (append only)");
    expect(en).toContain("General comparison, not a benchmark.");
    setLang("km");
    const km = await sample("database-primary-key-comparison");
    for (const w of ["excellent (append only)", "central counter", "creation time in clear text", "General comparison", "quintillion"])
      expect(km).not.toContain(w);
    expect(km).toMatch(KHMER);
    expect(km).toContain("UUIDv7");
  });

  it("validators: the well-formed note is Khmer, the identifier kind stays", async () => {
    setLang("km");
    for (const slug of ["ulid-validator", "ksuid-validator", "xid-validator"]) {
      const km = await sample(slug);
      expect(km, slug).not.toContain("Well-formed only");
      expect(km, slug).toMatch(KHMER);
    }
    expect(await sample("ulid-validator")).toContain('"ULID"');
  });

  it("indexing analyzer, storage estimator and collision tools have no English advice", async () => {
    setLang("km");
    for (const slug of [
      "database-id-indexing-analyzer",
      "uuid-storage-size-calculator",
      "uuid-collision-probability-calculator",
      "uuid-version-detector",
      "id-collision-analyzer",
      "distributed-id-collision-calculator",
    ]) {
      for (const i of [0, 1]) {
        const km = await sample(slug, i);
        expect(km, `${slug}#${i}`).not.toMatch(
          /static (analysis|pattern)|Key bytes only|Birthday approximation|Unix time-ordered|name-based/,
        );
      }
    }
  });

  it("user data is never translated, and English is returned untouched", () => {
    setLang("km");
    const r = { note: "random", input: "random", values: ["none", "yes"] };
    const out = localizeIdResult(r) as typeof r;
    expect(out.note).toMatch(KHMER);
    expect(out.input).toBe("random");
    expect(out.values).toEqual(["none", "yes"]);
    setLang("en");
    expect(localizeIdResult(r)).toBe(r);
  });
});
