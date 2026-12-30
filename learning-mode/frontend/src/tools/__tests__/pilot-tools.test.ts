import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { CLIENT_ENGINE_CODES, loadClientTool } from "@/tools/registry";
import { CLIENT_CATEGORY_OF } from "@/tools/client";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";

describe("PDF client-side tools & manifest parity", () => {
  it("registers all 22 curated PDF client-side tools and 104 curated category tools", () => {
    expect(CLIENT_ENGINE_CODES.filter((c) => !(c in CLIENT_CATEGORY_OF))).toHaveLength(22);
    expect(CLIENT_ENGINE_CODES).toHaveLength(22 + Object.values(CLIENT_CATEGORY_SLUGS).reduce((n, list) => n + list.length, 0));
    for (const core of [
      "merge-pdf",
      "split-pdf",
      "pdf-to-word",
      "pdf-to-excel",
      "pdf-to-powerpoint",
      "protect-pdf",
      "unlock-pdf",
      "sign-pdf",
    ]) {
      expect(CLIENT_ENGINE_CODES).toContain(core);
    }
  });

  it("manifest matches CLIENT_ENGINE_CODES", () => {
    const manifestPath = path.resolve(__dirname, "../client-manifest.json");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as string[];
    expect([...manifest].sort()).toEqual([...CLIENT_ENGINE_CODES].sort());
  });

  // The long timeout is for loading: a cold first import of the ~2900 engines can exceed 60 s, mostly Vite transforming their modules.
  it("loads every registered client engine dynamically", async () => {
    for (const code of CLIENT_ENGINE_CODES) {
      const mod = await loadClientTool(code);
      expect(mod?.engineCode).toBe(code);
    }
    expect(await loadClientTool("non-existent-engine")).toBeNull();
  }, 180_000);
});
