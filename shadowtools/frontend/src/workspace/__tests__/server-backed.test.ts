import { describe, expect, it } from "vitest";
import { dataPlace, MAY_USE_SERVER_SLUGS, SERVER_BACKED_SLUGS } from "../lib/server-backed";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";

describe("dataPlace", () => {
  it("says where the data of a tool goes", () => {
    expect(dataPlace("url-parser")).toBe("device");
    expect(dataPlace("url-shortener")).toBe("server");
    expect(dataPlace("domain-rdap-lookup")).toBe("server");
    expect(dataPlace("nginx-dns-lookup")).toBe("maybe");
    expect(dataPlace("json-formatter")).toBe("device");
  });

  it("only lists tools that exist and never lists a tool twice", () => {
    const urlSlugs = new Set<string>(CLIENT_CATEGORY_SLUGS["url-tools"] as readonly string[]);
    const nginxSlugs = new Set<string>(CLIENT_CATEGORY_SLUGS["nginx-tools"] as readonly string[]);
    for (const s of SERVER_BACKED_SLUGS) expect(urlSlugs.has(s), s).toBe(true);
    for (const s of MAY_USE_SERVER_SLUGS) expect(nginxSlugs.has(s), s).toBe(true);
    for (const s of SERVER_BACKED_SLUGS) expect(MAY_USE_SERVER_SLUGS.has(s)).toBe(false);
  });
});
