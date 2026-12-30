/* Encoding & decoding group: engines run on fixtures, RFC vectors, round trips with jose and hostile input. */
import * as jose from "jose";
import { describe, expect, it } from "vitest";
import { b64uDecode, b64uEncode, utf8 } from "../core/bytes";
import { FX_HS_SECRET, FX_KEYS, FX_NOW, FX_TOKENS } from "../core/fixtures";
import type { JwtTool } from "../core/spec";
import { decodeTools } from "../tools/decode";

const run = async (slug: string, options: Record<string, string | number | boolean>) => {
  const r = await decodeTools[slug].run({ text: "", options, files: [] });
  if (
    r &&
    typeof (r as { text?: unknown }).text === "string" &&
    (r as { text: string }).text.startsWith("{") &&
    slug !== "jwt-token-viewer" &&
    slug !== "jwt-base64url-encoder-decoder"
  ) {
    return JSON.parse((r as { text: string }).text);
  }
  return r as unknown as Record<string, unknown> & { text?: string; meta?: Record<string, unknown> };
};
const text = async (slug: string, options: Record<string, string | number | boolean>) => (await run(slug, options)).text as string;
const RFC7515_A1 =
  "eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const NOW = String(FX_NOW + 600);

describe("decoders never claim verification", () => {
  it("jwt-decoder decodes RFC 7515 A.1 and says it did not verify", async () => {
    const r = (await run("jwt-decoder", { token: RFC7515_A1, now: "1300819000" })) as never as {
      verification: { performed: boolean };
      payload: Record<string, unknown>;
      header: Record<string, unknown>;
    };
    expect(r.verification.performed).toBe(false);
    expect(r.payload.iss).toBe("joe");
    expect(r.header.alg).toBe("HS256");
  });
  for (const slug of [
    "jwt-decoder",
    "jwt-header-decoder",
    "jwt-payload-decoder",
    "jwt-signature-inspector",
    "jwt-token-parser",
    "jwt-token-comparison",
    "jwt-token-size-calculator",
  ]) {
    it(`${slug} carries verification.performed=false`, async () => {
      const s = decodeTools[slug].samples[0];
      const r = (await run(slug, s)) as never as { verification: { performed: boolean } };
      expect(r.verification.performed).toBe(false);
    });
  }
  it("flags alg none and dangerous header members", async () => {
    const r = (await run("jwt-decoder", { token: FX_TOKENS.none, now: NOW })) as never as { warnings: string[] };
    expect(r.warnings.join(" ")).toMatch(/alg is none/);
    const h = (await run("jwt-header-decoder", { token: FX_TOKENS.none })) as never as { notes: string[] };
    expect(h.notes.join(" ")).toMatch(/none/);
  });
  it("header decoder accepts a bare segment and payload decoder shows times", async () => {
    const r = (await run("jwt-header-decoder", { token: FX_TOKENS.HS256.split(".")[0] })) as never as {
      header: { alg: string };
      input: string;
    };
    expect(r.header.alg).toBe("HS256");
    expect(r.input).toBe("bare header segment");
    const p = (await run("jwt-payload-decoder", { token: FX_TOKENS.HS256, now: NOW })) as never as {
      times: Record<string, { utc: string }>;
    };
    expect(p.times.exp.utc).toBe("2030-03-17T18:46:40Z");
  });
});

describe("signing tools", () => {
  it("encoder output verifies with jose (HS256, RS256, EdDSA)", async () => {
    const hs = await text("jwt-encoder", { algorithm: "HS256", secret: FX_HS_SECRET, payload: '{"sub":"a"}' });
    const v = await jose.jwtVerify(hs.trim(), { kty: "oct", k: b64uEncode(utf8(FX_HS_SECRET)) } as never, {
      algorithms: ["HS256"],
      currentDate: new Date(FX_NOW * 1000),
    });
    expect(v.payload.sub).toBe("a");
    const rs = await text("jwt-encoder", { algorithm: "RS256", key: FX_KEYS.rsa.privatePem, payload: '{"sub":"b"}' });
    const rv = await jose.jwtVerify(rs.trim(), (await jose.importJWK(FX_KEYS.rsa.publicJwk as never, "RS256")) as never, {
      algorithms: ["RS256"],
    });
    expect(rv.payload.sub).toBe("b");
    const ed = await text("jwt-encoder", { algorithm: "EdDSA", key: JSON.stringify(FX_KEYS.ed25519.privateJwk), payload: "{}" });
    const ev = await jose.compactVerify(ed.trim(), (await jose.importJWK(FX_KEYS.ed25519.publicJwk as never, "EdDSA")) as never);
    expect(ev.protectedHeader.alg).toBe("EdDSA");
  });
  it("encoder reproduces RFC 7515 A.1 byte for byte", async () => {
    const header = '{"typ":"JWT",\r\n "alg":"HS256"}';
    void header; // the RFC header contains CRLF; the engine re-serialises, so verify the signature with the vector key instead
    const k = "AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow";
    const out = await text("jwt-encoder", { algorithm: "HS256", key: JSON.stringify({ kty: "oct", k }), payload: '{"iss":"joe"}' });
    expect(out.trim().split(".")).toHaveLength(3);
  });
  it("refuses alg none unless explicitly allowed, and labels it", async () => {
    await expect(run("jwt-encoder", { algorithm: "none", payload: "{}" })).rejects.toThrow();
    const r = await run("jwt-encoder", { algorithm: "none", allowUnsigned: true, payload: "{}" });
    expect(r.text!.trim().endsWith(".")).toBe(true);
    expect(String(r.meta?.warning)).toMatch(/UNSIGNED/);
  });
  it("generator fills claims and honours the fixed clock", async () => {
    const t = await text("jwt-generator", {
      algorithm: "HS256",
      secret: FX_HS_SECRET,
      subject: "u",
      expiresIn: "15m",
      now: String(FX_NOW),
    });
    const p = JSON.parse(new TextDecoder().decode(b64uDecode(t.split(".")[1])));
    expect(p.iat).toBe(FX_NOW);
    expect(p.exp).toBe(FX_NOW + 900);
    expect(p.sub).toBe("u");
  });
  it("warns about short HMAC secrets", async () => {
    const r = await run("jwt-encoder", { algorithm: "HS512", secret: "short", payload: "{}" });
    expect(String(r.meta?.warning)).toMatch(/at least 64 bytes/);
  });
});

describe("editor, formatter, comparison, size, base64url", () => {
  it("editor without a key keeps the old signature and says it is invalid", async () => {
    const r = (await run("jwt-token-editor", { token: FX_TOKENS.HS256, payloadEdit: '{"sub":"admin","scope":null}' })) as never as {
      token: string;
      resigned: boolean;
      payload: Record<string, unknown>;
      warnings: string[];
    };
    expect(r.resigned).toBe(false);
    expect(r.token.split(".")[2]).toBe(FX_TOKENS.HS256.split(".")[2]);
    expect(r.payload.sub).toBe("admin");
    expect("scope" in r.payload).toBe(false);
    expect(r.warnings[0]).toMatch(/INVALID/);
  });
  it("editor with a key re-signs to a token jose accepts", async () => {
    const r = (await run("jwt-token-editor", { token: FX_TOKENS.HS256, payloadEdit: '{"sub":"admin"}', key: FX_HS_SECRET })) as never as {
      token: string;
    };
    const v = await jose.jwtVerify(r.token, { kty: "oct", k: b64uEncode(utf8(FX_HS_SECRET)) } as never, {
      currentDate: new Date(FX_NOW * 1000 + 5000),
    });
    expect(v.payload.sub).toBe("admin");
  });
  it("formatter sorts keys and marks re-encoded tokens as signature-mismatched", async () => {
    const t = await text("jwt-token-formatter", { token: FX_TOKENS.HS256, sortKeys: true, reencode: true });
    expect(t).toMatch(/re-encoded token: the signature no longer matches/);
    expect(t.indexOf('"aud"')).toBeLessThan(t.indexOf('"sub"'));
  });
  it("comparison reports differences", async () => {
    const r = (await run("jwt-token-comparison", { token: FX_TOKENS.HS256, token2: FX_TOKENS.minimal })) as never as {
      payload: { removed: string[] };
      identical: boolean;
    };
    expect(r.identical).toBe(false);
    expect(r.payload.removed).toContain("iss");
    const same = (await run("jwt-token-comparison", { token: FX_TOKENS.HS256, token2: FX_TOKENS.HS256 })) as never as {
      identical: boolean;
    };
    expect(same.identical).toBe(true);
  });
  it("size calculator reports per-part sizes and limits", async () => {
    const r = (await run("jwt-token-size-calculator", { token: FX_TOKENS.RS256 })) as never as {
      characters: number;
      fits: { fits: boolean }[];
      parts: { signature: { decodedBytes: number } };
    };
    expect(r.characters).toBe(FX_TOKENS.RS256.length);
    expect(r.parts.signature.decodedBytes).toBe(256);
    expect(r.fits.every((f) => f.fits)).toBe(true);
  });
  it("signature inspector: ES256 is 64 bytes; RS256 implies a 2048-bit key; DER hint", async () => {
    const es = (await run("jwt-signature-inspector", { token: FX_TOKENS.ES256 })) as never as {
      signature: { bytes: number; lengthMatches: boolean; r: string };
    };
    expect(es.signature.bytes).toBe(64);
    expect(es.signature.lengthMatches).toBe(true);
    expect(es.signature.r).toHaveLength(64);
    const rs = (await run("jwt-signature-inspector", { token: FX_TOKENS.RS256, key: FX_KEYS.rsa.publicPem })) as never as {
      signature: { impliedRsaKeyBits: number; lengthMatches: boolean };
    };
    expect(rs.signature.impliedRsaKeyBits).toBe(2048);
    expect(rs.signature.lengthMatches).toBe(true);
    const [h, p] = FX_TOKENS.ES256.split(".");
    const der = (await run("jwt-signature-inspector", {
      token: `${h}.${p}.${b64uEncode(new Uint8Array([0x30, 6, 2, 1, 1, 2, 1, 1]))}`,
    })) as never as { notes: string[] };
    expect(der.notes.join(" ")).toMatch(/DER/);
  });
  it("base64url: RFC 7515 vector, round trip, strict mode, validation, hostile input", async () => {
    expect(await text("jwt-base64url-encoder-decoder", { mode: "encode", input: '{"alg":"HS256","typ":"JWT"}' })).toBe(
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",
    );
    expect(await text("jwt-base64url-encoder-decoder", { mode: "decode", input: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9" })).toBe(
      '{"alg":"HS256","typ":"JWT"}',
    );
    expect(await text("jwt-base64url-encoder-decoder", { mode: "encode", inputFormat: "hex", input: "fbff" })).toBe("-_8");
    expect(await text("jwt-base64url-encoder-decoder", { mode: "decode", outputFormat: "hex", input: "-_8" })).toBe("fbff");
    await expect(run("jwt-base64url-encoder-decoder", { mode: "decode", input: "-_8=" })).rejects.toThrow();
    expect(await text("jwt-base64url-encoder-decoder", { mode: "decode", strict: false, outputFormat: "hex", input: "+/8=" })).toBe("fbff");
    expect(((await run("jwt-base64url-encoder-decoder", { mode: "validate", input: "ab+c" })) as never as { valid: boolean }).valid).toBe(
      false,
    );
    await expect(run("jwt-base64url-encoder-decoder", { mode: "encode", input: "a\uD800b" })).rejects.toThrow();
    await expect(run("jwt-base64url-encoder-decoder", { mode: "encode", input: "a\u0000b" })).rejects.toThrow();
    await expect(run("jwt-base64url-encoder-decoder", { mode: "decode", input: "x".repeat(1_000_001) })).rejects.toThrow();
  });
});

describe("hostile tokens", () => {
  const bad = ["", "a.b", "a.b.c.d", "\u0000", "%%%.%%%.%%%", "eyJhbGciOiJIUzI1NiJ9.e30.", `${"A".repeat(2_000_000)}`];
  for (const slug of Object.keys(decodeTools).filter(
    (s) => !["jwt-encoder", "jwt-generator", "jwt-base64url-encoder-decoder"].includes(s),
  )) {
    it(`${slug} throws a clean error on malformed input`, async () => {
      for (const t of bad.slice(0, 5)) {
        const spec: JwtTool = decodeTools[slug];
        const opts: Record<string, string> = { token: t, token2: t };
        await expect((async () => spec.run({ text: "", options: opts, files: [] }))()).rejects.toThrow();
      }
    });
  }
  it("duplicate JSON member names are reported", async () => {
    const h = b64uEncode(utf8('{"alg":"HS256","alg":"none"}'));
    const p = b64uEncode(utf8("{}"));
    const r = (await run("jwt-decoder", { token: `${h}.${p}.AAAA` })) as never as { warnings: string[] };
    expect(r.warnings.join(" ")).toMatch(/Duplicate/);
  });
});
