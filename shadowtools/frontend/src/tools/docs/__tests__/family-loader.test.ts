import { expect, it } from "vitest";
import { clearDocs, registeredDocSlugs } from "../doc-cache";
import { loadToolDoc } from "../family-loader";
import { DOC_SOURCES, resetDocRegistry } from "../registry";

it("loads only the requested family and routes every registered slug", async () => {
  try {
    clearDocs();
    expect(await loadToolDoc("unknown-tool")).toBeUndefined();
    expect(registeredDocSlugs()).toEqual([]);
    // The synchronous registry gives the last family precedence for shared slugs.
    const expected = new Map(DOC_SOURCES.flat().map((doc) => [doc.slug, doc]));
    for (const family of DOC_SOURCES) {
      const owned = family.filter((doc) => expected.get(doc.slug) === doc);
      clearDocs();
      await loadToolDoc(owned[0].slug);
      expect(registeredDocSlugs()).toEqual(owned.map((doc) => doc.slug));
      for (const doc of owned) {
        clearDocs();
        expect(await loadToolDoc(doc.slug), doc.slug).toBe(doc);
      }
    }
  } finally {
    resetDocRegistry();
  }
});
