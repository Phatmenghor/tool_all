/* Docs batch 1: Configuration, Reverse Proxy & Routing and Security (50 tools) are complete in English and Khmer,
 * have real examples, document only options that the tool has (and all of them), and only point to tools of the manifest. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { lookupDirective } from "../../client/nginx/directives";
import { TOOLS } from "../../client/nginx/tools/common";
import { SCAN_TOOLS } from "../../client/nginx/scan";
import { docCoverage, docIssues } from "../coverage";
import type { DocText, ToolDoc } from "../types";
import { OPTION_TEXT } from "../nginx/shared/options-docs";
import { CONFIGURATION_DOCS } from "../nginx/configuration";
import { REVERSE_PROXY_DOCS } from "../nginx/reverse-proxy";
import { SECURITY_DOCS } from "../nginx/security";
import { getRegisteredDoc } from "../registry";

const NGINX_DOCS_B1: ToolDoc[] = [...CONFIGURATION_DOCS, ...REVERSE_PROXY_DOCS, ...SECURITY_DOCS];

// Registers every tool spec (generators, analyzers, log and diagnostic tools) so the options can be compared.
import "../../client/nginx";
import.meta.glob("../../client/nginx/{analyze,diagnose,logs,deploy}/*.ts", { eager: true });

interface ManifestTool {
  slug: string;
  group: string;
}
const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "../../docs/nginx-tools-manifest.json"), "utf8")) as {
  tools: ManifestTool[];
};
const GROUPS = ["Configuration", "Reverse Proxy & Routing", "Security"];
const mine = manifest.tools.filter((t) => GROUPS.includes(t.group));
const slugs = mine.map((t) => t.slug);
const known = new Set(manifest.tools.map((t) => t.slug));
const byLookup = new Map(NGINX_DOCS_B1.map((d) => [d.slug, d]));

const KHMER = /[\u1780-\u17FF]/;
const texts = (d: ToolDoc): [string, DocText][] => [
  ["overview", d.overview],
  ["purpose", d.purpose],
  ["whenToUse", d.whenToUse],
  ...d.steps.map((s, i): [string, DocText] => [`steps[${i}]`, s]),
  ...d.fields.map((f, i): [string, DocText] => [`fields[${i}]`, f.description]),
  ...d.useCases.map((s, i): [string, DocText] => [`useCases[${i}]`, s]),
  ...d.bestPractices.map((s, i): [string, DocText] => [`bestPractices[${i}]`, s]),
  ...d.errors.flatMap((e, i): [string, DocText][] => [
    [`errors[${i}].problem`, e.problem],
    [`errors[${i}].cause`, e.cause],
    [`errors[${i}].fix`, e.fix],
  ]),
  ...d.security.map((s, i): [string, DocText] => [`security[${i}]`, s]),
  ...d.compatibility.map((c, i): [string, DocText] => [`compatibility[${i}]`, c.support]),
  ...d.verify.map((c, i): [string, DocText] => [`verify[${i}]`, c.label]),
];

const specOptions = (slug: string): string[] | null => {
  const t = TOOLS.find((x) => x.slug === slug) ?? SCAN_TOOLS.find((x) => x.slug === slug);
  return t ? t.options.map((o) => o.name) : null;
};
const SHARED = new Set(Object.keys(OPTION_TEXT));
/** Options that every generator has and the docs describe through the shared option texts. */
const SHARED_OPTIONS = new Set(["nginxVersion", "edition", "output"]);

describe("nginx docs batch 1", () => {
  it("covers exactly the 50 tools of the three groups", () => {
    expect(slugs).toHaveLength(50);
    expect(NGINX_DOCS_B1.map((d) => d.slug).sort()).toEqual([...slugs].sort());
  });

  it("is registered in the docs registry (DOC_SOURCES)", () => {
    const c = docCoverage(slugs, getRegisteredDoc);
    expect(c.missing).toEqual([]);
    expect(c.incomplete).toEqual({});
  });

  it("every doc is complete in English and Khmer", () => {
    const c = docCoverage(slugs, (s) => byLookup.get(s));
    expect(c.missing).toEqual([]);
    expect(c.incomplete).toEqual({});
    for (const d of NGINX_DOCS_B1) expect(docIssues(d), d.slug).toEqual([]);
  });

  it("Khmer texts contain Khmer script and differ from the English", () => {
    const bad: string[] = [];
    for (const d of NGINX_DOCS_B1)
      for (const [label, t] of texts(d)) {
        if (!KHMER.test(t.kh)) bad.push(`${d.slug} ${label}: no Khmer script`);
        else if (t.kh === t.en) bad.push(`${d.slug} ${label}: Khmer equals English`);
      }
    expect(bad).toEqual([]);
  });

  it("has basic and advanced examples with code and every section filled", () => {
    for (const d of NGINX_DOCS_B1) {
      expect(d.examples.basic.length, d.slug).toBeGreaterThan(0);
      expect(d.examples.advanced.length, d.slug).toBeGreaterThan(0);
      for (const e of [...d.examples.basic, ...d.examples.advanced]) expect(e.code.trim().length, `${d.slug} example`).toBeGreaterThan(5);
      expect(d.useCases.length, d.slug).toBeGreaterThanOrEqual(2);
      expect(d.bestPractices.length, d.slug).toBeGreaterThanOrEqual(2);
      expect(d.errors.length, d.slug).toBeGreaterThanOrEqual(2);
      expect(d.security.length, d.slug).toBeGreaterThanOrEqual(1);
      expect(d.steps.length, d.slug).toBeGreaterThanOrEqual(3);
      expect(d.verify.length, d.slug).toBeGreaterThanOrEqual(1);
    }
  });

  it("no two tools share the same overview, purpose or whenToUse text", () => {
    for (const key of ["overview", "purpose", "whenToUse"] as const) {
      const seen = new Map<string, string>();
      for (const d of NGINX_DOCS_B1) {
        const v = d[key].en;
        expect(seen.get(v), `${d.slug} ${key} equals ${seen.get(v)}`).toBeUndefined();
        seen.set(v, d.slug);
      }
    }
  });

  it("documents only fields the tool really has (options or nginx directives) and every option of the tool", () => {
    const problems: string[] = [];
    for (const d of NGINX_DOCS_B1) {
      const options = specOptions(d.slug);
      if (!options) continue;
      const names = new Set(d.fields.map((f) => f.name));
      for (const f of d.fields) {
        const isDirective = lookupDirective(f.name).length > 0;
        if (!options.includes(f.name) && !isDirective && !SHARED.has(f.name))
          problems.push(`${d.slug}: field "${f.name}" is not an option of the tool`);
        if (SHARED.has(f.name) && !options.includes(f.name) && !isDirective)
          problems.push(`${d.slug}: shared option "${f.name}" is not an option of the tool`);
      }
      for (const o of options) {
        if (SHARED_OPTIONS.has(o) || o.startsWith("mod_") || names.has(o)) continue;
        problems.push(`${d.slug}: option "${o}" of the tool is not documented`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("related tools exist in the manifest and never point to the tool itself", () => {
    const bad = NGINX_DOCS_B1.flatMap((d) => d.related.filter((r) => !known.has(r) || r === d.slug).map((r) => `${d.slug} -> ${r}`));
    expect(bad).toEqual([]);
  });

  it("links are https and only point to official sources", () => {
    const allowed =
      /^https:\/\/(nginx\.org|www\.rfc-editor\.org|blog\.nginx\.org|docs\.nginx\.com|developer\.mozilla\.org|ssl-config\.mozilla\.org|wiki\.mozilla\.org|github\.com\/(google\/ngx_brotli|openresty|nginx|kubernetes|nginxinc|FRiCKLE|vozlt)|docs\.docker\.com|kubernetes\.io|hub\.docker\.com\/_\/nginx|letsencrypt\.org|certbot\.eff\.org|owasp\.org|cheatsheetseries\.owasp\.org|wordpress\.org|developer\.wordpress\.org|nextjs\.org|react\.dev|angular\.dev|vuejs\.org|router\.vuejs\.org|docs\.spring\.io|spring\.io|nodejs\.org|expressjs\.com|www\.php\.net|docs\.python\.org|gunicorn\.org|www\.postgresql\.org|man7\.org|www\.freedesktop\.org|logrotate\.readthedocs\.io|www\.rsyslog\.com|curl\.se|www\.openssl\.org|www\.iana\.org|datatracker\.ietf\.org|web\.dev|developers\.google\.com|dnsdumpster\.com|www\.rfc-editor\.org|fetch\.spec\.whatwg\.org|www\.gnu\.org|cron\.help|crontab\.guru|docs\.leef|www\.ibm\.com)(\/|$)/;
    const bad = NGINX_DOCS_B1.flatMap((d) => d.links.filter((l) => !allowed.test(l.url)).map((l) => `${d.slug}: ${l.url}`));
    expect(bad).toEqual([]);
  });

  it("verified nginx examples are marked and use the nginx language", () => {
    for (const d of NGINX_DOCS_B1)
      for (const e of [...d.examples.basic, ...d.examples.advanced]) {
        if (e.verify) expect(e.language, d.slug).toBe("nginx");
      }
  });
});
