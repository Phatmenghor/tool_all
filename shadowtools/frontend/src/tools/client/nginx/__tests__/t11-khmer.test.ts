/* Khmer mode of the Nginx tools: report prose, tester lines and the directive reference are Khmer in km; English is unchanged. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { NGINX_ENGINES, SCAN_TOOLS, TOOLS } from "../index";
import { khs } from "../kh";
import { ACCESS_LOG, ERROR_LOG, CURL_I_WEAK } from "./fixtures/scan-fixtures";
import { TextOut } from "../../shared/report";

const KH = /[\u1780-\u17ff]/;
const opts = (slug: string, extra: Record<string, unknown> = {}) => {
  const def: any = [...TOOLS, ...SCAN_TOOLS].find((d) => d.slug === slug);
  const base = Object.fromEntries(def.options.filter((o: any) => o.default !== undefined).map((o: any) => [o.name, o.default]));
  return { text: String(extra.text ?? ""), options: { ...base, ...extra } };
};
const run = async (slug: string, extra: Record<string, unknown> = {}): Promise<any> => NGINX_ENGINES[slug](opts(slug, extra) as any);
const asText = (r: any): string => (r instanceof TextOut ? r.text : JSON.stringify(r));

describe("nginx Khmer mode", () => {
  afterEach(() => vi.unstubAllGlobals());
  const km = () => vi.stubGlobal("document", { documentElement: { lang: "km" } });

  it("config analyzer: findings, fixes and headings are Khmer in km, English stays", async () => {
    const slug = "nginx-config-analyzer";
    const en = asText(await run(slug));
    expect(en).toContain("Score ");
    expect(en).toContain("Fix: Add server_tokens off; to the http block.");
    expect(KH.test(en)).toBe(false);
    km();
    const out = asText(await run(slug));
    expect(out).toContain("ពិន្ទុ");
    expect(out).toContain("កំណែ nginx អាចមើលឃើញ");
    expect(out).toContain("ដំណោះស្រាយ៖ បន្ថែម server_tokens off; ទៅក្នុង http block។");
    expect(out).not.toContain("Compression is off");
    expect(out).not.toContain("Score ");
    expect(out).not.toMatch(/\[(MEDIUM|LOW)\]/);
  });

  it("testers and directive reference lines are Khmer in km", async () => {
    km();
    const loc = asText(await run("nginx-location-matching-tester", { uris: "/index.php\n/images/a.png" }));
    expect(loc).toContain("ហេតុផល៖ prefix វែងបំផុត (គ្មាន regex ត្រូវគ្នា)");
    expect(loc).toContain("គ្មាន location ពិតប្រាកដ (=) ស្មើនឹង URI ទេ។");
    expect(loc).not.toContain("No exact (=)");
    const rew = asText(await run("nginx-rewrite-rule-tester"));
    expect(rew).toContain("បន្ទាត់ 1៖ rewrite");
    expect(rew).not.toMatch(/no match on/);
    const ref = asText(await run("nginx-directive-reference", { query: "proxy_cache_lock" }));
    expect(ref).toContain("- បរិបទ៖ http, server, location");
    expect(ref).toContain("សំណើតែមួយគត់បំពេញធាតុឃ្លាំង");
    expect(ref).toContain("- ភាពអាចប្រើបានសម្រាប់ nginx 1.28៖ អាចប្រើបាន");
    expect(ref).not.toContain("Only one request fills");
    expect(ref).not.toContain("- Contexts:");
    const val = asText(await run("nginx-config-validator"));
    expect(val).toContain("រកមិនឃើញបញ្ហាទេ។");
  });

  it("scan tools: report title, verdict, finding prose, table headings and chart labels are Khmer", async () => {
    const en: any = await run("nginx-http-status-code-analyzer", { input: ACCESS_LOG });
    expect(en.title).toBe("HTTP status code analysis");
    km();
    const r: any = await run("nginx-http-status-code-analyzer", { input: ACCESS_LOG });
    expect(r.title).toBe("ការវិភាគកូដស្ថានភាព HTTP");
    expect(KH.test(r.verdict.text)).toBe(true);
    for (const t of r.tables) expect(KH.test(t.title), t.title).toBe(true);
    for (const c of r.charts) expect(KH.test(c.title), c.title).toBe(true);
    const f = r.findings.find((x: any) => x.id === "STATUS_404");
    expect(KH.test(f.title)).toBe(true);
    expect(f.title).not.toContain("Not Found");
    expect(r.findings.filter((x: any) => x.severity !== "info").every((x: any) => KH.test(x.title + x.detail + (x.fix ?? "")))).toBe(true);
    const e: any = await run("nginx-error-troubleshooter", { input: ERROR_LOG });
    expect(KH.test(e.title)).toBe(true);
    expect(e.findings.every((x: any) => KH.test(x.title) && KH.test(x.detail))).toBe(true);
    expect(e.findings.every((x: any) => !/^1\. /.test(x.fix ?? "") || KH.test(x.fix))).toBe(true);
  });

  it("security headers findings are Khmer", async () => {
    km();
    const r: any = await run("nginx-security-headers-scanner", { mode: "local", input: CURL_I_WEAK });
    expect(KH.test(r.title)).toBe(true);
    expect(r.findings.some((f: any) => f.title === "បាត់ Referrer-Policy")).toBe(true);
    expect(r.findings.filter((f: any) => f.title !== "X-Content-Type-Options: nosniff").every((f: any) => KH.test(f.title))).toBe(true);
    expect(r.tables.every((t: any) => KH.test(t.title))).toBe(true);
  });

  it("keeps unknown strings, commands and configuration as written", () => {
    km();
    expect(khs("proxy_pass http://127.0.0.1:3000;")).toBe("proxy_pass http://127.0.0.1:3000;");
    expect(khs("curl -sSI 'https://localhost/'")).toBe("curl -sSI 'https://localhost/'");
    expect(khs("2 × HTTP 404 Not Found (20.0%)").startsWith("2 × HTTP 404 ")).toBe(true);
    expect(KH.test(khs("2 × HTTP 404 Not Found (20.0%)"))).toBe(true);
  });
});
