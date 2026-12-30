import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Opts } from "../../shared/opts";
import { describe, expect, it } from "vitest";
import { codeTools } from "../tools/code";
import { routingTools } from "../tools/routing";
import { refNormalize, refQuery, refValid } from "../core/c-codegen-generic";
import { GENERIC_LANGS } from "../core/c-codegen";

const run = async (slug: string, options: Record<string, unknown>, input: string) => {
  const res = await codeTools[slug].run(new Opts(options), input);
  return res as unknown as { text: string; filename?: string; meta?: Record<string, unknown> };
};
const DUMP = process.env.C_CODE_DUMP;

describe("code generators", () => {
  it("has 24 tools", () => {
    expect(Object.keys(codeTools)).toHaveLength(24);
  });
  it("reference helpers", () => {
    expect(refValid("https://example.com/a?b=1")).toBe(true);
    expect(refValid("ftp://example.com")).toBe(false);
    expect(refValid("https://user:pw@example.com/")).toBe(false);
    expect(refValid("https://example.com:99999/")).toBe(false);
    expect(refNormalize("HTTP://Example.COM:80")).toBe("http://example.com/");
    expect(refQuery("https://e.com/l?page=1&debug=1#t", ["page", "2"], "debug")).toBe("https://e.com/l?page=2#t");
  });
  it("rejects credentials and bad input", async () => {
    await expect(run("python-url-builder-code-generator", {}, "https://u:p@example.com/")).rejects.toThrow();
    await expect(run("python-url-builder-code-generator", {}, "not a url")).rejects.toThrow();
  });
  it("builder output carries the expected URL and quotes hostile text", async () => {
    const r = await run("java-uri-builder-code-generator", {}, 'https://example.com/a"b?q=%24%7B');
    expect(r.text).toContain("Expected output:");
    expect(r.text).toContain('"a\\"b"');
  });
  it("redirect generator refuses open-redirect style targets", async () => {
    await expect(run("url-redirect-configuration-generator", { target: "nginx" }, "/a -> //evil.com")).rejects.toThrow();
    const r = await run("url-redirect-configuration-generator", { target: "vercel" }, "/a -> /b");
    expect(JSON.parse(r.text).redirects[0].statusCode).toBe(301);
  });
  it.skipIf(!DUMP)("dumps route and redirect generators", async () => {
    mkdirSync(join(DUMP!, "routes"), { recursive: true });
    for (const slug of ["express-route-generator", "spring-boot-route-generator", "nextjs-route-generator"]) {
      for (const [i, sample] of routingTools[slug].samples.entries()) {
        const r = (await routingTools[slug].run(new Opts(sample as never), (sample.input as string) ?? "")) as unknown as {
          text: string;
          filename: string;
        };
        writeFileSync(join(DUMP!, "routes", `${slug}.${i}.${r.filename.split(".").pop()}`), r.text);
      }
    }
    for (const t of ["express", "vercel", "spring", "netlify", "nginx", "caddy", "apache", "iis"]) {
      const r = (await codeTools["url-redirect-configuration-generator"].run(
        new Opts({ target: t }),
        "/a -> /b\n/docs/* -> /d/ 302",
      )) as unknown as { text: string; filename: string };
      writeFileSync(join(DUMP!, "routes", `redirect-${t}.${r.filename.split(".").pop()}`.replace(/\.$/, "")), r.text);
    }
  });
  it.skipIf(!DUMP)("dumps every generated program for the compile check", async () => {
    mkdirSync(DUMP!, { recursive: true });
    for (const [slug, tool] of Object.entries(codeTools)) {
      if (slug === "url-redirect-configuration-generator") continue;
      const generic = [
        "url-validation-code-generator",
        "url-encoding-code-generator",
        "url-normalization-code-generator",
        "url-query-parameter-code-generator",
      ].includes(slug);
      for (const [i, sample] of tool.samples.entries()) {
        const targets = generic ? [...GENERIC_LANGS] : [null];
        for (const lang of targets) {
          const r = await run(slug, { ...sample, ...(lang ? { language: lang } : {}) }, (sample.input as string) ?? "");
          const dir = join(DUMP!, `${slug}.${i}${lang ? `.${lang}` : ""}`);
          mkdirSync(dir, { recursive: true });
          writeFileSync(join(dir, r.filename ?? "out.txt"), r.text);
        }
      }
    }
  });
});
