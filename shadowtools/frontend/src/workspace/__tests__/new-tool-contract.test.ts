/* The contract for adding tools: every slug in the client catalog lists has an engine, no engine is missing from the lists, nothing is left on the legacy page, and the manifest matches. A new tool that breaks this fails here. */
import { describe, expect, it } from "vitest";
import { loadCatalogEngines } from "@/tools/client";
import { CLIENT_CATALOG_SLUGS, type ClientCatalog } from "@/tools/client/slugs";
import manifest from "@/tools/client-manifest.json";
import { getToolScreen } from "@/workspace/registry";
import "@/workspace/screens";

const CATALOGS = Object.keys(CLIENT_CATALOG_SLUGS) as ClientCatalog[];

describe("adding a tool", () => {
  it("every listed slug has an engine and every engine is listed", async () => {
    for (const c of CATALOGS) {
      const engines = await loadCatalogEngines(c);
      expect(Object.keys(engines).sort(), c).toEqual([...CLIENT_CATALOG_SLUGS[c]].sort());
    }
  });

  it("no slug is listed twice, and none uses the legacy page", () => {
    const all = CATALOGS.flatMap((c) => CLIENT_CATALOG_SLUGS[c].map((s) => [c, s] as const));
    expect(new Set(all.map(([, s]) => s)).size).toBe(all.length);
    for (const [c, s] of all) expect(getToolScreen(s, c)?.legacy, s).not.toBe(true);
  });

  it("the generated manifest contains every listed slug once", () => {
    const listed = CATALOGS.flatMap((c) => CLIENT_CATALOG_SLUGS[c]);
    const inManifest = manifest as string[];
    expect(new Set(inManifest).size).toBe(inManifest.length);
    for (const s of listed) expect(inManifest, s).toContain(s);
  });
});
