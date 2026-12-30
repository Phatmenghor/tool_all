/* F077: reference pages. Oracles: node's WHATWG URL / domainToASCII for the IDN worked example, label arithmetic for the
   domain example, JSON.parse and Apple's documented AASA keys for the deep-link example, RFC numbers for the limits. */
import { domainToASCII } from "node:url";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const C = "url-tools" as const;
const R = async (slug: string) => String(await run(C, slug, {}, ""));
const example = (md: string) => /## Worked example\n\n```\n([\s\S]*?)\n```/.exec(md)![1];

kat(
  C,
  "internationalized-domain-name-reference",
  "worked example equals node's URL serialisation; punycode of bücher via domainToASCII",
  async () => {
    const md = await R("internationalized-domain-name-reference");
    const [src, out] = example(md)
      .split("\n")
      .map((l) => l.trim());
    const dst = out.replace(/^-> /, "");
    expect(new URL(src).href).toBe(dst);
    expect(domainToASCII("bücher.example")).toBe("xn--bcher-kva.example");
    for (const rfc of ["RFC 5890", "RFC 3987"]) expect(md).toContain(rfc);
    expect(md).toContain("https://www.unicode.org/reports/tr46/");
  },
);

kat(C, "domain-name-reference", "worked example label arithmetic; 63/253 limits and reserved names per RFC 1035/2606/6761", async () => {
  const md = await R("domain-name-reference");
  const ex = example(md);
  const name = ex.split("\n")[0].trim();
  const labels = name.replace(/\.$/, "").split(".");
  expect(labels.length).toBe(3);
  expect(ex).toContain("label count 3");
  expect(ex).toContain("TLD " + labels[2]);
  expect(ex).toContain("registrable domain " + labels.slice(1).join("."));
  expect(md).toContain("1 to 63 octets");
  expect(md).toContain("253 characters");
  expect(md).toContain("255 octets");
  for (const t of [".example", ".test", ".invalid", ".localhost"]) expect(md).toContain(t);
  expect(md).toContain("RFC 2606");
  expect(md).toContain("RFC 6761");
});

kat(
  C,
  "deep-link-reference",
  "worked example AASA JSON parses with the documented applinks.details[].appIDs/components keys; assetlinks and autoVerify named",
  async () => {
    const md = await R("deep-link-reference");
    const json = example(md).split("\n").slice(1).join("\n");
    const aasa = JSON.parse(json);
    expect(aasa.applinks.details[0].appIDs[0]).toMatch(/^[A-Z0-9]+\.[\w.]+$/);
    expect(aasa.applinks.details[0].components[0]["/"]).toBe("/products/*");
    expect(md).toContain("/.well-known/apple-app-site-association");
    expect(md).toContain("/.well-known/assetlinks.json");
    expect(md).toContain('android:autoVerify="true"');
    expect(md).toContain("applinks:example.com");
  },
);
