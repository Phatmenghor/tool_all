/* T26: certificate/TLS/DNS/header/CORS/cache/CSP finding prose and validator messages in Khmer; English unchanged. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { NGINX_ENGINES, TOOLS } from "../index";
import { khs } from "../kh";
import { ISSUE_CATALOG } from "../validator";
import { TextOut } from "../../shared/report";

const KH = /[\u1780-\u17ff]/;
const km = () => vi.stubGlobal("document", { documentElement: { lang: "km" } });
afterEach(() => vi.unstubAllGlobals());

describe("nginx Khmer tail", () => {
  it("every validator catalogue title, explanation and fix has Khmer", () => {
    for (const [code, c] of Object.entries(ISSUE_CATALOG)) {
      for (const k of ["title", "explanation", "fix"] as const) {
        expect(KH.test(khs(c[k])), `${code}.${k}`).toBe(true);
        expect(khs(c[k])).not.toBe(c[k]);
      }
    }
  });

  it("finding prose templates keep names, numbers and commands", () => {
    expect(khs("Server certificate expires in 14 days")).toBe("វិញ្ញាបនបត្រម៉ាស៊ីនបម្រើផុតកំណត់ក្នុង 14 ថ្ងៃ");
    expect(khs("Key RSA 2048 bits")).toContain("RSA 2048");
    expect(khs("script-src allows 'unsafe-eval'")).toContain("script-src");
    expect(khs("Vary: Accept-Encoding is missing")).toMatch(KH);
    expect(khs("add_header X-Frame-Options \"SAMEORIGIN\" always;")).toBe("add_header X-Frame-Options \"SAMEORIGIN\" always;");
  });

  it("validator report: issue lines, Why and Fix are Khmer in km, English stays", async () => {
    const def: any = TOOLS.find((d) => d.slug === "nginx-config-validator");
    const base = Object.fromEntries(def.options.filter((o: any) => o.default !== undefined).map((o: any) => [o.name, o.default]));
    const input = { text: "", options: { ...base, config: "http {\n  server {\n    listen 80\n    nope_directive on;\n  }\n}\n" } } as any;
    const en = (await NGINX_ENGINES["nginx-config-validator"](input)) as TextOut;
    expect(en.text).toContain("Why: ");
    expect(KH.test(en.text)).toBe(false);
    km();
    const out = (await NGINX_ENGINES["nginx-config-validator"](input)) as TextOut;
    expect(out.text).toMatch(KH);
    expect(out.text).not.toContain("Why: ");
    expect(out.text).toContain("NGX");
    expect(out.text).not.toMatch(/ERROR|WARNING/);
  });
});
