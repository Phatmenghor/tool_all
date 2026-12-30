import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "jwt-tools";
const secret = "K4 synthetic interoperability test key";
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const sign = (input: string) => createHmac("sha256", secret).update(input).digest("base64url");
const signed = (payload: object, header: object = {}) => {
  const input = `${encode({ alg: "HS256", ...header })}.${encode(payload)}`;
  return `${input}.${sign(input)}`;
};
const engine = async (slug: string, options: Record<string, unknown>) => {
  const result = await run(category, slug, options);
  return typeof result === "string" && result.startsWith("{") ? JSON.parse(result) : result;
};

kat(category, "jwt-token-size-calculator", "Node Buffer UTF-8 and base64url byte counts", async () => {
  const payload = { 'a"ខ្មែរ': "☀", sub: "測試" };
  const token = signed(payload, { kid: "🔑" });
  const result = await engine("jwt-token-size-calculator", { token });
  const encoded = token.split(".").reduce((sum, p) => sum + p.length, 0);
  const decoded = token.split(".").reduce((sum, p) => sum + Buffer.from(p, "base64url").length, 0);
  expect(result.base64urlOverheadPercent).toBeCloseTo(((encoded - decoded) / decoded) * 100, 1);
  expect(result.largestClaims).toContainEqual({
    claim: 'a"ខ្មែរ',
    jsonBytes: Buffer.byteLength(JSON.stringify({ 'a"ខ្មែរ': "☀" }).slice(1, -1)),
  });
  expect(result.authorizationHeaderBytes).toBe(Buffer.byteLength(`Authorization: Bearer ${token}`));
});

kat(category, "jwt-signature-inspector", "Node HMAC-SHA256 and Buffer", async () => {
  const token = signed({ sub: "signature-check" });
  const result = await engine("jwt-signature-inspector", { token });
  expect(result.signature).toMatchObject({ bytes: 32, lengthMatches: true });
});

kat(category, "jwt-token-editor", "JSON Merge Patch and Node HMAC-SHA256", async () => {
  const token = signed({ sub: "before", info: { active: true, name: "old" } });
  const result = await engine("jwt-token-editor", { token, payloadEdit: '{"info":{"active":null,"name":"new"}}', key: secret });
  expect(result.payload).toEqual({ sub: "before", info: { name: "new" } });
  const [header, payload, signature] = result.token.split(".");
  expect(signature).toBe(sign(`${header}.${payload}`));
});

kat(category, "jwt-token-comparison", "hand-calculated claim diff", async () => {
  const token = signed({ sub: "old", obsolete: true, aud: ["api"] });
  const token2 = signed({ sub: "new", fresh: true, aud: ["api"] });
  expect((await engine("jwt-token-comparison", { token, token2 })).payload).toEqual({
    added: ["fresh"],
    removed: ["obsolete"],
    changed: [{ name: "sub", a: "old", b: "new" }],
    unchanged: ["aud"],
  });
});

for (const [slug, options, expected] of [
  [
    "jwt-remaining-lifetime-calculator",
    { token: signed({ exp: 1900000240 }), now: "1900000200" },
    { state: "valid", remaining: { seconds: 40 } },
  ],
  ["jwt-issued-at-calculator", { issuedAt: "1900000031", now: "1900000000", clockSkew: 30 }, { age: { seconds: -31 }, inFuture: true }],
  [
    "jwt-not-before-calculator",
    { issuedAt: "1900000001", now: "1900000091", notBefore: "90s" },
    { active: true, nbf: { epoch: 1900000091 } },
  ],
  [
    "jwt-token-lifetime-calculator",
    { token: signed({ iat: 1900001000, exp: 1900000010 }), now: "1900000050" },
    { lifetime: { seconds: -990 }, rating: "invalid" },
  ],
] as const) {
  kat(category, slug, "RFC 7519 NumericDate arithmetic", async () => {
    expect(await engine(slug, options)).toMatchObject(expected);
  });
}

kat(category, "jwt-token-id-generator", "RFC 9562 UUIDv7 layout", async () => {
  const seconds = 1900000123;
  const result = await engine("jwt-token-id-generator", { idFormat: "uuidv7", count: 50, now: String(seconds) });
  expect(new Set(result.ids).size).toBe(50);
  for (const id of result.ids) {
    expect(id).toMatch(/^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
    expect(parseInt(id.replaceAll("-", "").slice(0, 12), 16)).toBe(seconds * 1000);
  }
});

kat(category, "jwt-timestamp-converter", "JavaScript UTC Date and Unix unit arithmetic", async () => {
  const result = await engine("jwt-timestamp-converter", { now: "1900000000", value: "1900000999000\nnot-a-date" });
  expect(result.results[0]).toMatchObject({
    interpretedAs: "milliseconds",
    seconds: 1900000999,
    utc: new Date(1900000999000).toISOString().replace(".000", ""),
  });
  expect(result.results[1].error).toBe("not a Unix number or an ISO 8601 date");
});

kat(category, "jws-validator", "Node HMAC-SHA256 interoperability", async () => {
  const jws = signed({ sub: "validator" });
  expect((await engine("jws-validator", { jws, secret })).valid).toBe(true);
  expect((await engine("jws-validator", { jws, secret: "Different synthetic key used for this test" })).valid).toBe(false);
});

kat(category, "jws-header-inspector", "RFC 7515 protected-header serialization", async () => {
  const header = { alg: "HS256", kid: "identity-25", cty: "application/json" };
  const result = await engine("jws-header-inspector", { jws: signed({ sub: "inspect-header" }, header) });
  expect(result.headers).toHaveLength(1);
  expect(result.headers[0].protectedHeader).toEqual(header);
});

kat(category, "jws-payload-inspector", "RFC 7515 UTF-8 JSON payload", async () => {
  const payload = { sub: "测试", roles: ["reader", "writer"] };
  const result = await engine("jws-payload-inspector", { jws: signed(payload) });
  expect(result.json).toEqual(payload);
  expect(result.memberNames).toEqual(["sub", "roles"]);
});

for (const [slug, payload] of [
  ["jws-compact-serialization-converter", { sub: "flattened source" }],
  ["jws-json-serialization-converter", { sub: "compact source" }],
] as const) {
  kat(category, slug, "RFC 7515 serialization preserves signing input", async () => {
    const jws = signed(payload);
    const [protectedHeader, data, signature] = jws.split(".");
    const flat = { protected: protectedHeader, payload: data, signature };
    if (slug.includes("compact")) {
      expect((await engine(slug, { jws: JSON.stringify(flat) })).compact).toBe(jws);
    } else {
      expect((await engine(slug, { jws, target: "flattened" })).json).toEqual(flat);
    }
  });
}

const callback = "https://app.example.test/cb";
for (const [slug, clientId, state] of [
  ["oauth-authorization-url-generator", "desktop client", "session=7&lang=km"],
  ["oauth-authorization-request-builder", "mobile+web", "query?ok #1"],
] as const) {
  kat(category, slug, "RFC 6749 request parameters parsed by URLSearchParams", async () => {
    const result = await engine(slug, {
      authEndpoint: "https://issuer.example.test/authorize",
      clientId,
      state,
      redirectUri: callback,
      scope: "read write",
      codeMethod: "none",
    });
    const parsed = new URL(result.url);
    expect(parsed.pathname).toBe("/authorize");
    const expected = { response_type: "code", client_id: clientId, state, redirect_uri: callback, scope: "read write" };
    expect(Object.fromEntries(parsed.searchParams)).toEqual(expected);
    if (slug.endsWith("builder")) {
      expect(Object.fromEntries(new URLSearchParams(result.pushedAuthorizationRequest.body))).toEqual(expected);
    }
  });
}

for (const [slug, options, expected] of [
  [
    "oauth-token-request-builder",
    {
      tokenEndpoint: "https://issuer.example.test/token",
      grantType: "authorization_code",
      code: "unit+1 &2",
      redirectUri: callback,
      clientAuth: "none",
    },
    { grant_type: "authorization_code", code: "unit+1 &2", redirect_uri: callback, client_id: "demo-client" },
  ],
  [
    "oauth-token-introspection-request-generator",
    {
      introspectionEndpoint: "https://issuer.example.test/introspect",
      token: "synthetic+inspection",
      tokenTypeHint: "access_token",
      clientAuth: "client_secret_basic",
    },
    { token: "synthetic+inspection", token_type_hint: "access_token" },
  ],
  [
    "oauth-token-revocation-request-generator",
    {
      revocationEndpoint: "https://issuer.example.test/revoke",
      token: "synthetic+logout",
      tokenTypeHint: "refresh_token",
      clientAuth: "client_secret_basic",
    },
    { token: "synthetic+logout", token_type_hint: "refresh_token" },
  ],
  [
    "oauth-client-credentials-request-generator",
    { tokenEndpoint: "https://issuer.example.test/machine", scope: "read:news read:alerts", clientAuth: "client_secret_basic" },
    { grant_type: "client_credentials", scope: "read:news read:alerts" },
  ],
] as const) {
  kat(category, slug, "RFC 6749, 7009 and 7662 form parsing with URLSearchParams", async () => {
    const { http } = await engine(slug, options);
    expect(Object.fromEntries(new URLSearchParams(http.split("\n\n")[1]))).toEqual(expected);
  });
}

kat(category, "oauth-scope-inspector", "case-sensitive OAuth scope sets", async () => {
  const result = await engine("oauth-scope-inspector", { scope: "read read WRITE admin", granted: "read write" });
  expect(result.unique).toBe(3);
  expect(result.comparison.requestedOnly).toEqual(["WRITE", "admin"]);
});

kat(category, "openid-connect-userinfo-response-viewer", "OIDC Core 5.3.2 exact subject match", async () => {
  const slug = "openid-connect-userinfo-response-viewer";
  const response = '{"sub":"User-29","name":"Example"}';
  for (const [userinfoSub, expected] of [
    ["User-29", "pass"],
    ["user-29", "fail"],
  ]) {
    const result = await engine(slug, { response, userinfoSub });
    expect(result.checks.find((c: { id: string }) => c.id === "sub-match")?.status).toBe(expected);
  }
});

kat(category, "openid-connect-logout-url-generator", "OIDC logout URL parsed by URLSearchParams", async () => {
  const result = await engine("openid-connect-logout-url-generator", {
    endSessionEndpoint: "https://issuer.example.test/logout",
    postLogoutRedirectUri: callback,
    state: "logout #1+2",
  });
  const url = new URL(result.url);
  expect(url.pathname).toBe("/logout");
  expect(url.searchParams.get("post_logout_redirect_uri")).toBe(callback);
  expect(url.searchParams.get("state")).toBe("logout #1+2");
});

// Known plaintext and a test-only key are used solely to check RFC 7516 interoperability.
const fixtureJwe = (text: string, kid: string) => {
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const header = { alg: "dir", enc: "A256GCM", kid };
  const protectedHeader = encode(header);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(protectedHeader));
  const ciphertext = Buffer.concat([cipher.update(text), cipher.final()]).toString("base64url");
  const flat = { protected: protectedHeader, iv: iv.toString("base64url"), ciphertext, tag: cipher.getAuthTag().toString("base64url") };
  return { header, key, flat, compact: [flat.protected, "", flat.iv, flat.ciphertext, flat.tag].join(".") };
};

kat(category, "jwe-encryption-decryption", "Node AES-GCM and RFC 7516 compact serialization", async () => {
  const message = "known text ខ្មែរ";
  const { key, compact } = fixtureJwe(message, "decryption-demo");
  const r = await engine("jwe-encryption-decryption", {
    mode: "decrypt",
    input: compact,
    algorithm: "dir",
    encryption: "A256GCM",
    key: JSON.stringify({ kty: "oct", k: key.toString("base64url") }),
  });
  expect(r.plaintext).toBe(message);
});

kat(category, "jwe-generator", "Node AES-GCM decrypts generated compact JWE", async () => {
  const key = randomBytes(32);
  const input = "message 83 ✓";
  const r = await engine("jwe-generator", {
    input,
    algorithm: "dir",
    encryption: "A256GCM",
    key: JSON.stringify({ kty: "oct", k: key.toString("base64url") }),
  });
  const [header, encryptedKey, iv, ciphertext, tag] = r.jwe.split(".");
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  d.setAAD(Buffer.from(header)).setAuthTag(Buffer.from(tag, "base64url"));
  expect(encryptedKey).toBe("");
  expect(Buffer.concat([d.update(Buffer.from(ciphertext, "base64url")), d.final()]).toString()).toBe(input);
});

for (const [slug, message, kid] of [
  ["jwe-structure-inspector", "내용", "inspection-key"],
  ["jwe-header-decoder", "plain body", "header-key"],
  ["jwe-compact-serialization-converter", "compact form", "compact-key"],
  ["jwe-json-serialization-converter", "JSON form", "json-key"],
] as const) {
  kat(category, slug, "RFC 7516 segment layout and Node Buffer byte counts", async () => {
    const { header, compact, flat } = fixtureJwe(message, kid);
    if (slug === "jwe-compact-serialization-converter") {
      expect((await engine(slug, { token: JSON.stringify(flat) })).jwe).toBe(compact);
    } else if (slug === "jwe-json-serialization-converter") {
      const r = await engine(slug, { token: compact, target: "flattened" });
      expect(typeof r.jwe === "string" ? JSON.parse(r.jwe) : r.jwe).toEqual(flat);
    } else {
      const result = await engine(slug, { token: compact });
      expect(result.protectedHeader).toEqual(header);
      if (slug === "jwe-structure-inspector") {
        expect(result.parts).toEqual({ ivBytes: 12, ciphertextBytes: Buffer.byteLength(message), tagBytes: 16 });
        expect(result.recipients[0].encryptedKeyBytes).toBe(0);
      }
    }
  });
}
