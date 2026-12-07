import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { pdfReader } from "@/tools/engines/pdf-local-viewers";
import { CLIENT_ENGINE_CODES, loadClientTool } from "@/tools/registry";
import { CLIENT_CATEGORY_OF } from "@/tools/client";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";

describe("PDF client-side tools & manifest parity", () => {
  it("registers all 54 PDF client-side tools including core dedicated UIs and migrated batch tools", () => {
    expect(CLIENT_ENGINE_CODES.filter((c) => !(c in CLIENT_CATEGORY_OF))).toHaveLength(54);
    // + batch 1 of the browser migration: the 28 Calculator Tools
    expect(CLIENT_ENGINE_CODES).toHaveLength(54 + Object.values(CLIENT_CATEGORY_SLUGS).reduce((n, list) => n + list.length, 0));
    for (const core of ["extract-pdf-tables", "n-up-pdf", "pdf-booklet-maker", "pdf-metadata-editor", "pdf-reader", "merge-pdf", "split-pdf", "protect-pdf", "unlock-pdf", "fill-pdf-forms"]) {
      expect(CLIENT_ENGINE_CODES).toContain(core);
    }
  });

  it("manifest matches CLIENT_ENGINE_CODES", () => {
    const manifestPath = path.resolve(__dirname, "../client-manifest.json");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as string[];
    expect([...manifest].sort()).toEqual([...CLIENT_ENGINE_CODES].sort());
  });

  it("loads every registered client engine dynamically", async () => {
    for (const code of CLIENT_ENGINE_CODES) {
      const mod = await loadClientTool(code);
      expect(mod?.engineCode).toBe(code);
    }
    expect(await loadClientTool("non-existent-engine")).toBeNull();
  }, 60_000);

  it("local PDF viewers handle missing and selected files", async () => {
    for (const viewer of [pdfReader]) {
      const emptyRes = await viewer.run({ text: "", options: {}, files: [] });
      expect(emptyRes.text).toContain("Select a local PDF");

      const fakeFile = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "sample.pdf", { type: "application/pdf" });
      const res = await viewer.run({ text: "", options: {}, files: [fakeFile] });
      expect(res.text).toContain("sample.pdf");
    }
  });
});
