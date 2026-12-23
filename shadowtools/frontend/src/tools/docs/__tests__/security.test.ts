/* Security of the documentation data: links are https only, and copyable commands never contain destructive or pipe-to-shell patterns. */
import { describe, expect, it } from "vitest";
import { NGINX_DOCS } from "../nginx";
import type { DocExample, ToolDoc } from "../types";

const RISKY: [RegExp, string][] = [
  [/\brm\s+-[a-z]*r[a-z]*f?\s+(\/|~|\$HOME|\*)(\s|$)/i, "recursive delete of / ~ or *"],
  [/\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(ba|z|da)?sh\b/i, "pipe download into a shell"],
  [/\bchmod\s+(-R\s+)?0?777\b/, "chmod 777"],
  [/\bmkfs\b|\bdd\s+if=.*of=\/dev\//, "disk destroying command"],
  [/:\(\)\s*\{\s*:\|:&\s*\};:/, "fork bomb"],
  [/\bcurl\b[^\n]*\s(-k|--insecure)\b/, "curl without certificate verification"],
  [/\bdocker\s+run\b[^\n]*--privileged/, "privileged container"],
  [/\bAKIA[0-9A-Z]{16}\b|-----BEGIN (RSA |EC )?PRIVATE KEY-----/, "real-looking secret"],
];

function commands(doc: ToolDoc): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  for (const v of doc.verify) out.push({ where: `${doc.slug} verify`, text: v.command });
  const ex = (list: DocExample[], kind: string) => {
    for (const e of list) if (typeof e.code === "string") out.push({ where: `${doc.slug} ${kind}`, text: e.code });
  };
  ex(doc.examples.basic, "basic example");
  ex(doc.examples.advanced, "advanced example");
  return out;
}

describe("nginx documentation data is safe to copy", () => {
  it("only links to https pages", () => {
    for (const doc of NGINX_DOCS)
      for (const l of doc.links) expect(l.url, `${doc.slug} ${l.url}`).toMatch(/^https:\/\/[A-Za-z0-9.-]+(\/|$)/);
  });
  it("related tool slugs are plain slugs", () => {
    for (const doc of NGINX_DOCS) for (const s of doc.related) expect(s, doc.slug).toMatch(/^[a-z0-9-]+$/);
  });
  it("copyable commands and examples contain no destructive patterns", () => {
    const hits: string[] = [];
    for (const doc of NGINX_DOCS)
      for (const c of commands(doc))
        for (const [re, why] of RISKY) if (re.test(c.text)) hits.push(`${c.where}: ${why}: ${c.text.slice(0, 80)}`);
    expect(hits).toEqual([]);
  });
});
