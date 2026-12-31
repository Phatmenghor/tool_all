/* F057: JWT code/config generators. Generated JS is executed with node + jose; Python is parsed/executed with python3; YAML parsed with the yaml package. */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parse as yamlParse } from "yaml";
import { SignJWT, jwtVerify } from "jose";
import { describe, expect, it } from "vitest";
import { JWT_TOOLS } from "../index";

const gen = async (slug: string, options: Record<string, unknown>): Promise<string> => {
  const r: any = await JWT_TOOLS[slug].run({ options, text: "", files: [] } as never);
  return r.text ?? JSON.stringify(r);
};
const u8 = (s: string) => new Uint8Array(Buffer.from(s));
const SECRET = "0123456789abcdef0123456789abcdef-secret";
const ISS = "https://idp.f057.test";
const AUD = "api://f057";
const py = (code: string, env: Record<string, string> = {}) =>
  execFileSync("python3", ["-I", "-c", code], {
    encoding: "utf8",
    env: { ...env, PATH: process.env.PATH! } as unknown as NodeJS.ProcessEnv,
  });

describe("F057 JWT code generators", () => {
  it("javascript-jwt-code-generator: generated module signs/verifies, rejects wrong secret, issuer, audience, expiry", async () => {
    const code = await gen("javascript-jwt-code-generator", {
      algorithm: "HS256",
      mode: "both",
      lifetime: "10m",
      issuer: ISS,
      audience: AUD,
      envVariable: "JWT_SECRET",
      clockSkew: 5,
    });
    const dir = path.resolve(".tmp-f057");
    mkdirSync(dir, { recursive: true });
    try {
      writeFileSync(path.join(dir, "gen.mjs"), code);
      writeFileSync(
        path.join(dir, "run.mjs"),
        `
import { verifyToken, signToken } from "./gen.mjs";
import { SignJWT, jwtVerify } from "jose";
const now = Math.floor(Date.now()/1000);
const key = new TextEncoder().encode(process.env.JWT_SECRET);
const mk = (o, k=key) => new SignJWT({}).setProtectedHeader({alg:"HS256"}).setIssuer(o.iss).setAudience(o.aud).setSubject("s").setIssuedAt(now-100).setExpirationTime(o.exp).sign(k);
const out = {};
const t = await signToken("alice", { role: "admin" });
const v = await jwtVerify(t, key, { issuer: ${JSON.stringify(ISS)}, audience: ${JSON.stringify(AUD)}, algorithms: ["HS256"] });
out.signedOk = v.payload.sub === "alice" && v.payload.role === "admin" && v.payload.exp - v.payload.iat === 600 && !!v.payload.jti;
out.verifyOwn = (await verifyToken(t)).sub;
out.verifyJose = (await verifyToken(await mk({iss:${JSON.stringify(ISS)},aud:${JSON.stringify(AUD)},exp:now+60}))).sub;
const bad = async (p) => { try { await p; return false; } catch { return true; } };
out.wrongKey = await bad(verifyToken(await mk({iss:${JSON.stringify(ISS)},aud:${JSON.stringify(AUD)},exp:now+60}, new TextEncoder().encode("x".repeat(40)))));
out.wrongIss = await bad(verifyToken(await mk({iss:"https://evil",aud:${JSON.stringify(AUD)},exp:now+60})));
out.wrongAud = await bad(verifyToken(await mk({iss:${JSON.stringify(ISS)},aud:"other",exp:now+60})));
out.expired = await bad(verifyToken(await mk({iss:${JSON.stringify(ISS)},aud:${JSON.stringify(AUD)},exp:now-50})));
out.none = await bad(verifyToken("eyJhbGciOiJub25lIn0.eyJzdWIiOiJhIn0."));
console.log(JSON.stringify(out));`,
      );
      const res = JSON.parse(
        execFileSync("node", ["run.mjs"], { cwd: dir, encoding: "utf8", env: { ...process.env, JWT_SECRET: SECRET } }),
      );
      expect(res).toEqual({
        signedOk: true,
        verifyOwn: "alice",
        verifyJose: "s",
        wrongKey: true,
        wrongIss: true,
        wrongAud: true,
        expired: true,
        none: true,
      });
      // short secret rejected at import
      let threw = false;
      try {
        execFileSync("node", ["gen.mjs"], { cwd: dir, env: { ...process.env, JWT_SECRET: "short" }, stdio: "pipe" });
      } catch {
        threw = true;
      }
      expect(threw).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);

  it("javascript-jwt-code-generator: RS256 variant parses as an ES module and names the JWKS URL", async () => {
    const code = await gen("javascript-jwt-code-generator", {
      algorithm: "RS256",
      issuer: ISS,
      audience: AUD,
      jwksUri: "https://idp.f057.test/keys",
    });
    expect(code).toContain('"https://idp.f057.test/keys"');
    expect(code).toContain('algorithms: ["RS256"]');
    expect(code).not.toMatch(/algorithms:.*none/i);
    const dir = path.resolve(".tmp-f057b");
    mkdirSync(dir, { recursive: true });
    try {
      writeFileSync(path.join(dir, "g.mjs"), code);
      execFileSync("node", ["--check", "g.mjs"], { cwd: dir });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    await expect(gen("javascript-jwt-code-generator", { algorithm: "none" })).rejects.toBeTruthy();
  });

  it("django-jwt-configuration-generator: the settings execute and carry the requested values", async () => {
    const code = await gen("django-jwt-configuration-generator", {
      algorithm: "HS256",
      issuer: ISS,
      audience: AUD,
      clockSkew: 45,
      envVariable: "MY_JWT",
    });
    const out = py(
      `import json,sys\nns={}\nexec(sys.stdin.read() if False else open('/dev/stdin').read(), ns)\n`.replace(
        "open('/dev/stdin').read()",
        JSON.stringify(code),
      ) + `s=ns['SIMPLE_JWT']\nprint(json.dumps({k:(v if isinstance(v,(str,int,bool)) else str(v)) for k,v in s.items()}))`,
      { MY_JWT: SECRET },
    );
    const s = JSON.parse(out);
    expect(s).toMatchObject({ ALGORITHM: "HS256", SIGNING_KEY: SECRET, ISSUER: ISS, AUDIENCE: AUD, LEEWAY: 45 });
    // missing env -> KeyError, never a hard-coded key
    expect(code).not.toContain(SECRET);
    expect(() => py(`exec(${JSON.stringify(code)})`)).toThrow();
    const rs = await gen("django-jwt-configuration-generator", { algorithm: "RS256", jwksUri: "https://idp.f057.test/jwks.json" });
    py(`import ast;ast.parse(${JSON.stringify(rs)})`);
    expect(rs).toContain("https://idp.f057.test/jwks.json");
  });

  it("fastapi-jwt-configuration-generator: valid Python (ast) with an explicit algorithm allow-list", async () => {
    for (const algorithm of ["ES256", "RS256", "HS256"]) {
      const code = await gen("fastapi-jwt-configuration-generator", {
        algorithm,
        issuer: ISS,
        audience: AUD,
        clockSkew: 7,
        envVariable: "JWT_SECRET",
      });
      expect(py(`import ast;ast.parse(${JSON.stringify(code)});print("ok")`).trim()).toBe("ok");
      expect(code).toContain(`ALGORITHMS = ["${algorithm}"]`);
      expect(code).toContain(JSON.stringify(ISS));
      expect(code).toContain("leeway=7");
    }
    await expect(gen("fastapi-jwt-configuration-generator", { algorithm: "bogus" })).rejects.toBeTruthy();
  });

  it("api-gateway-jwt-configuration-generator: Kong and Envoy YAML parse and carry issuer / audience / JWKS; AWS output is valid JSON/YAML", async () => {
    const o = { issuer: ISS, audience: AUD, jwksUri: "https://idp.f057.test/jwks.json", algorithm: "RS256" };
    const kong = yamlParse(await gen("api-gateway-jwt-configuration-generator", { ...o, gateway: "kong" }));
    expect(kong._format_version).toBe("3.0");
    expect(kong.consumers[0].jwt_secrets[0]).toMatchObject({ key: ISS, algorithm: "RS256" });
    const envoy = yamlParse(await gen("api-gateway-jwt-configuration-generator", { ...o, gateway: "envoy" }));
    const prov = envoy.http_filters[0].typed_config.providers.main;
    expect(prov.issuer).toBe(ISS);
    expect(prov.audiences).toEqual([AUD]);
    expect(prov.remote_jwks.http_uri.uri).toBe(o.jwksUri);
    const aws = await gen("api-gateway-jwt-configuration-generator", { ...o, gateway: "aws-http-api" });
    const parsed = yamlParse(aws.replace(/!(Ref|Sub|GetAtt)\s/g, ""));
    expect(JSON.stringify(parsed)).toContain(ISS);
    expect(JSON.stringify(parsed)).toContain(AUD);
    await expect(gen("api-gateway-jwt-configuration-generator", { gateway: "nginx" })).rejects.toBeTruthy();
  });

  it("asp-net / csharp / go / java generators: carry the requested issuer, audience, algorithm and skew with balanced syntax (no compiler or library available to compile)", async () => {
    const bal = (s: string) => {
      const st: string[] = [];
      let inStr = false;
      for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (c === '"' && s[i - 1] !== "\\") inStr = !inStr;
        if (inStr) continue;
        if ("({[".includes(c)) st.push(c);
        else if (")}]".includes(c)) {
          if ("({[".indexOf(st.pop() ?? "x") !== ")}]".indexOf(c)) return false;
        }
      }
      return st.length === 0;
    };
    for (const slug of [
      "asp-net-core-jwt-configuration-generator",
      "csharp-jwt-code-generator",
      "go-jwt-code-generator",
      "java-jwt-code-generator",
    ]) {
      const code = await gen(slug, {
        algorithm: "RS256",
        issuer: ISS,
        audience: AUD,
        clockSkew: 33,
        jwksUri: "https://idp.f057.test/jwks.json",
      });
      expect(code).toContain(ISS);
      expect(code).toContain(AUD);
      expect(code).toMatch(/RS256|RsaSha256/);
      expect(bal(code)).toBe(true);
      expect(code).not.toMatch(/"none"/i);
      await expect(gen(slug, { algorithm: "none" })).rejects.toBeTruthy();
    }
  });
});
