import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config.mjs";

type Redirect = { source: string; destination: string; permanent: boolean };

describe("next.config redirects of the old catalog URLs", () => {
  it("are all permanent (308) and point to the category routes", async () => {
    const redirects = (await nextConfig.redirects!()) as Redirect[];
    expect(redirects.every((r) => r.permanent)).toBe(true);
    const bySource = Object.fromEntries(redirects.map((r) => [r.source, r.destination]));
    expect(bySource["/catalogs"]).toBe("/categories");
    expect(bySource["/catalogs/:slug"]).toBe("/categories/:slug");
    expect(bySource["/admin/catalogs"]).toBe("/admin/categories");
    expect(bySource["/tools/:oldCategory/:tool"]).toBe("/:tool");
  });

  it("redirects /tools/<old category slug> but never a tool slug", async () => {
    const redirects = (await nextConfig.redirects!()) as Redirect[];
    const old = redirects.find((r) => r.source.startsWith("/tools/:oldCategory("));
    expect(old).toBeTruthy();
    const slugs = old!.source.slice(old!.source.indexOf("(") + 1, -1).split("|");
    expect(slugs).toEqual(expect.arrayContaining(["pdf-tools", "json-tools", "developer-tools", "image-tools"]));
    expect(slugs).not.toContain("merge-pdf");
  });
});
