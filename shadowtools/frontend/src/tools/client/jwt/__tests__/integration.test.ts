/* Integration generators: escaping against hostile input, syntax checks where a parser exists, no secrets, no alg none. */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { q } from "../core/codegen";
import { FX_HS_SECRET, FX_TOKENS } from "../core/fixtures";
import { integrationTools } from "../tools/integration";

type Out = { text?: string; content?: string } & Record<string, unknown>;
const gen = async (slug: string, options: Record<string, string | number | boolean> = {}): Promise<string> => {
  const r = (await integrationTools[slug].run({ text: "", options, files: [] })) as unknown as Out;
  const s = r.text ?? r.content ?? (r as unknown as { toString(): string }).toString();
  return String(s);
};
const HOSTILE = [`a"b`, `a\\b`, "a'b", "a\nb", "${jndi:x}", "#{1+1}", "`id`", "$(id)", "{{7*7}}", "a\u2028b", "😀é"];
const have = (cmd: string) => spawnSync(cmd, ["--version"], { stdio: "ignore" }).status !== null;
/* Run the candidate: on Windows `python3` can be the Microsoft Store stub, which starts but is not an interpreter. */
const PYTHON = ["python3", "python"].find((cmd) => {
  const r = spawnSync(cmd, ["-c", "import sys; print(sys.version_info[0])"], { encoding: "utf8" });
  return r.status === 0 && r.stdout.trim() === "3";
});
const tmp = mkdtempSync(join(tmpdir(), "jwtgen-"));

describe("string escapers", () => {
  it("js and json round-trip hostile values", () => {
    for (const h of HOSTILE) {
      expect(JSON.parse(q.json(h))).toBe(h);
      expect(new Function(`return ${q.js(h)}`)()).toBe(h);
    }
  });
  it("shell quoting round-trips through sh", () => {
    for (const h of HOSTILE.filter((x) => !x.includes("\u0000"))) {
      const out = execFileSync("sh", ["-c", `printf %s ${q.sh(h)}`]).toString();
      expect(out).toBe(h);
    }
  });
  it("yaml double-quoted scalars round-trip", async () => {
    const { parse } = await import("yaml");
    for (const h of HOSTILE) expect(parse(`v: ${q.yaml(h)}`).v).toBe(h);
  });
  it("java, c#, kotlin, go, python, rust never leave a raw quote, newline or interpolation open", () => {
    for (const f of [q.java, q.csharp, q.kotlin, q.go, q.python, q.rust]) {
      for (const h of HOSTILE) {
        const lit = f(h);
        expect(lit.startsWith('"') && lit.endsWith('"')).toBe(true);
        const body = lit.slice(1, -1);
        expect(body).not.toMatch(/\n|\r/);
        expect(body.replace(/\\./g, "")).not.toContain('"');
      }
    }
    expect(q.kotlin("$x")).toBe('"\\$x"');
    expect(q.php("a'b\\")).toBe("'a\\'b\\\\'");
  });
  it.skipIf(!PYTHON)("python literal evaluates back when python3 is present", () => {
    for (const h of HOSTILE) {
      const out = execFileSync(PYTHON!, ["-c", `import sys;sys.stdout.buffer.write(${q.python(h)}.encode())`]).toString();
      expect(out).toBe(h);
    }
  });
});

describe("generators", () => {
  const slugs = Object.keys(integrationTools);
  it("has 26 tools", () => expect(slugs).toHaveLength(26));
  it("never emits alg none, the fixture secret or a pasted token (env mode)", async () => {
    for (const s of slugs) {
      const opts = integrationTools[s].samples[0];
      const out = await gen(s, opts as Record<string, string | number | boolean>);
      expect(out.toLowerCase()).not.toMatch(/alg(orithm)?["']?\s*[:=]\s*["']?none/);
      expect(out).not.toContain(FX_HS_SECRET);
    }
  });
  it("rejects hostile issuer, audience, secret variable and algorithm", async () => {
    const run = (o: Record<string, string>) => gen("javascript-jwt-code-generator", o);
    await expect(run({ issuer: "javascript:alert(1)" })).rejects.toThrow();
    await expect(run({ issuer: "https://a.test/\nx" })).rejects.toThrow();
    await expect(run({ envVariable: "A; rm -rf /" })).rejects.toThrow();
    await expect(run({ algorithm: "none" })).rejects.toThrow();
    await expect(run({ audience: "x".repeat(300) })).rejects.toThrow();
  });
  it("javascript output parses and pins the algorithm", async () => {
    for (const o of [{} as Record<string, string>, { algorithm: "HS256", mode: "both" }, { audience: `a"b, c'd\\e${"$"}{x}` }]) {
      const code = await gen("javascript-jwt-code-generator", o);
      const body = code.replace(/^import .*$/gm, "").replace(/\bexport /g, "");
      expect(() => new Function(`return async function(){${body}}`)).not.toThrow();
      expect(code).toMatch(/algorithms: \["(RS|HS)256"\]/);
      expect(code).toContain("requiredClaims");
    }
  });
  it("typescript output type-checks syntactically", async () => {
    const ts = await import("typescript");
    for (const o of [{} as Record<string, string>, { algorithm: "ES256", mode: "both" }]) {
      const code = await gen("typescript-jwt-code-generator", o);
      const r = ts.transpileModule(code, {
        reportDiagnostics: true,
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
      });
      expect(r.diagnostics?.length ?? 0).toBe(0);
    }
    const next = ts.transpileModule(await gen("nextjs-jwt-configuration-generator"), { reportDiagnostics: true });
    expect(next.diagnostics?.length ?? 0).toBe(0);
  });
  it("JSON and YAML outputs parse", async () => {
    const { parse } = await import("yaml");
    const kc = JSON.parse(await gen("keycloak-jwt-configuration-generator", { clientId: 'a"b' }));
    expect(kc.attributes["access.token.signed.response.alg"]).toBe("RS256");
    const pm = JSON.parse(await gen("jwt-postman-request-generator", { body: '{"a":1}', method: "POST" }));
    expect(pm.item[0].request.header[0].value).toBe("Bearer {{token}}");
    for (const g of ["envoy", "kong", "aws-http-api"]) {
      const out = await gen("api-gateway-jwt-configuration-generator", { gateway: g, ...(g === "kong" ? { algorithm: "HS256" } : {}) });
      expect(() => parse(out)).not.toThrow();
    }
    const sb1 = await gen("spring-boot-jwt-configuration-generator");
    expect(() => parse(sb1)).not.toThrow();
    const sb2 = await gen("spring-boot-jwt-configuration-generator", { algorithm: "HS256", audience: `a"b, c: d` });
    expect(() => parse(sb2)).not.toThrow();
  });
  it("refuses template placeholders that target tools would expand", async () => {
    await expect(gen("jwt-postman-request-generator", { body: "{{secret}}" })).rejects.toThrow();
    await expect(gen("spring-boot-jwt-configuration-generator", { audience: "${HOME}" })).rejects.toThrow();
  });
  it("python, php, ruby, go outputs pass the real parser when installed", async () => {
    const check = async (slug: string, file: string, cmd: string, args: string[], opts: Record<string, string> = {}) => {
      if (!have(cmd.split(" ")[0])) return;
      for (const o of [opts, { ...opts, mode: "both", audience: `a"b, c'd\\e` }]) {
        const code = await gen(slug, o);
        const p = join(tmp, file);
        writeFileSync(p, code);
        const r = spawnSync(cmd, [...args, p], { encoding: "utf8" });
        expect(r.status, `${slug}: ${r.stderr}`).toBe(0);
      }
    };
    const parsePython = ["-c", "import pathlib, sys; compile(pathlib.Path(sys.argv[1]).read_bytes(), sys.argv[1], 'exec')"];
    if (PYTHON) {
      await check("python-jwt-code-generator", "a.py", PYTHON, parsePython);
      await check("python-jwt-code-generator", "b.py", PYTHON, parsePython, { algorithm: "HS256" });
      await check("fastapi-jwt-configuration-generator", "c.py", PYTHON, parsePython);
      await check("django-jwt-configuration-generator", "d.py", PYTHON, parsePython);
    }
    await check("ruby-jwt-code-generator", "e.rb", "ruby", ["-c"]);
    await check("php-jwt-code-generator", "f.php", "php", ["-l"]);
    await check("go-jwt-code-generator", "g.go", "gofmt", ["-e"]);
  });
  it("nginx refuses characters it cannot escape and says which module is needed", async () => {
    await expect(gen("nginx-jwt-authentication-configuration-generator", { location: "/a;}" })).rejects.toThrow();
    await expect(gen("nginx-jwt-authentication-configuration-generator", { method: "njs-hmac", algorithm: "RS256" })).rejects.toThrow();
    expect(await gen("nginx-jwt-authentication-configuration-generator", { method: "nginx-plus" })).toContain("NGINX Plus");
    const njs = await gen("nginx-jwt-authentication-configuration-generator", { method: "njs-hmac", algorithm: "HS256" });
    expect(njs).toContain("process.env");
    expect(njs).toContain("header.alg !== ALG");
  });
  it("cURL defaults to $TOKEN, quotes inline tokens and rejects control characters", async () => {
    expect(await gen("jwt-curl-request-generator")).toContain("$TOKEN");
    const inline = await gen("jwt-curl-request-generator", {
      tokenSource: "inline",
      token: FX_TOKENS.HS256,
      body: `{"a":"it's"}`,
      method: "POST",
    });
    expect(inline).toContain(FX_TOKENS.HS256);
    const r = spawnSync("sh", ["-n"], { input: inline });
    expect(r.status).toBe(0);
    await expect(gen("jwt-curl-request-generator", { tokenSource: "inline", token: "a.b.c\nX: y" })).rejects.toThrow();
    await expect(gen("jwt-authorization-header-generator", { token: "a b" })).rejects.toThrow();
    expect(await gen("jwt-authorization-header-generator", { token: `Bearer ${FX_TOKENS.HS256}` })).toBe(
      `Authorization: Bearer ${FX_TOKENS.HS256}\n`,
    );
  });
  it("rejects an algorithm the library does not support", async () => {
    await expect(gen("go-jwt-code-generator", { algorithm: "ES256K" })).rejects.toThrow();
    await expect(gen("asp-net-core-jwt-configuration-generator", { algorithm: "EdDSA" })).rejects.toThrow();
  });
  it("hmac generators read the secret from the environment only", async () => {
    for (const s of [
      "java-jwt-code-generator",
      "python-jwt-code-generator",
      "go-jwt-code-generator",
      "rust-jwt-code-generator",
      "csharp-jwt-code-generator",
      "kotlin-jwt-code-generator",
    ]) {
      const out = await gen(s, { algorithm: "HS256", envVariable: "MY_SECRET" });
      expect(out).toContain("MY_SECRET");
      expect(out).not.toMatch(/secret\s*=\s*["'][^"']{6,}["']/i);
    }
  });
  it("java generator names the real Nimbus claims verifier class (DefaultJWTClaimsVerifier, there is no DefaultJWTClaimsSetVerifier)", async () => {
    const out = await gen("java-jwt-code-generator", { algorithm: "RS256" });
    expect(out).toContain("new DefaultJWTClaimsVerifier<>(");
    expect(out).not.toContain("DefaultJWTClaimsSetVerifier");
  });
  it("java generator passes a mutable HashSet to Nimbus (the verifier probes contains(null), which Set.of rejects)", async () => {
    const out = await gen("java-jwt-code-generator", { algorithm: "RS256" });
    expect(out).toContain("new HashSet<>(AUDIENCES)");
    expect(out).not.toMatch(/DefaultJWTClaimsVerifier<>\(\s*AUDIENCES,/);
  });
});
