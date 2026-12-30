/* API, network and protocol encoding tools: spec vectors, round trips and hostile inputs. */
import { describe, expect, it } from "vitest";
import { FileOut, TextOut } from "../../shared/report";
import { PROTOCOL_TOOLS as T } from "../tools/protocol";

const RSA_PEM = `-----BEGIN CERTIFICATE-----
MIID0zCCArugAwIBAgIUWzO8ngvy+dRzgURvbi2dOmRtMCswDQYJKoZIhvcNAQEL
BQAwRDELMAkGA1UEBhMCS0gxGTAXBgNVBAoMEFNoYWRvd1Rvb2xzIERlbW8xGjAY
BgNVBAMMEWRlbW8uZXhhbXBsZS50ZXN0MB4XDTI2MTIyMzE2MjgyMloXDTI3MTIy
MzE2MjgyMlowRDELMAkGA1UEBhMCS0gxGTAXBgNVBAoMEFNoYWRvd1Rvb2xzIERl
bW8xGjAYBgNVBAMMEWRlbW8uZXhhbXBsZS50ZXN0MIIBIjANBgkqhkiG9w0BAQEF
AAOCAQ8AMIIBCgKCAQEA5fajECgW5mmrA1sFrcbl2oGauO60Do2wo0CeCjwjreV+
7BEDA1Q/l3dLGw5cSjkdYPvXL5wM0Xe5m3O96F9dRWnfcunVDCTVjX9XwBQqX3tc
8h7cvUvHxeqch0lROz63yknQS6W+TtMVRqSTQZiJC/GU1a0VNe58a0uHB3caQqE+
4tAceMX7bpmv5AmCBHiixpMbtAsok4WyJFUMNYUQxSEj+0ETsQoOTgu2E39HsxT1
rjScINeoLl9slRSC67nZliXs2MLqe5Cqe25nTLpY0vqszFOoWAeaoXAFrE1CBixP
NEbg8dRPKoOl8BHX9DqAwM7hFMWczMdPl8fEz/k+9wIDAQABo4G8MIG5MAwGA1Ud
EwEB/wQCMAAwDgYDVR0PAQH/BAQDAgWgMB0GA1UdJQQWMBQGCCsGAQUFBwMBBggr
BgEFBQcDAjBbBgNVHREEVDBSghFkZW1vLmV4YW1wbGUudGVzdIIOKi5leGFtcGxl
LnRlc3SHBMAAAgeBEG9wc0BleGFtcGxlLnRlc3SGFWh0dHBzOi8vZXhhbXBsZS50
ZXN0LzAdBgNVHQ4EFgQUGfp4FCJMf+9Qv1Sql4mQvFLKtXUwDQYJKoZIhvcNAQEL
BQADggEBAF1iF+hpeK7UM/c0e5q3ZuaK2wEl4i3rkYzg+BWIygOU6lnCGlrtfZGE
agJNYlty9JqZtjv8e7CEOMHRzCdjU4hMjodqlpTbdRcyxQb6VoxG43mWnlVRtpyC
vM2Y0f7jYgyCcOmso7noeNRxZgnyTK6XC2U/OCTxsWyq6msmigM31u2yfGtaWGyx
IVYjjzhG0TXCwmoNzXobn/GJfNgAPJfB1vwhvJNpiPruMi3r8GhdZq+zz3ZbIR4r
l+Sv1fzgyVbGAAUWMTJ24HOwP5knSzc82HWJNElS/5BEW+QaZ7JgY0AbPVgbszWQ
lCprv9L/mAQQUAsrLaIyMdvvOjUmCbo=
-----END CERTIFICATE-----`;

async function run(
  slug: string,
  text: string,
  options: Record<string, unknown> = {},
): Promise<TextOut | FileOut | Record<string, unknown>> {
  return T[slug].run({ text, options: { input: text, ...options }, files: [] } as never);
}
const out = async (slug: string, text: string, options: Record<string, unknown> = {}): Promise<TextOut> =>
  (await run(slug, text, options)) as TextOut;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rep = Record<string, any>;
const rep = async (slug: string, text: string, options: Record<string, unknown> = {}): Promise<Rep> =>
  (await run(slug, text, options)) as Rep;
const err = async (slug: string, text: string, options: Record<string, unknown> = {}): Promise<string> => {
  try {
    await run(slug, text, options);
  } catch (e) {
    return (e as Error).message;
  }
  return "NO ERROR";
};

describe("registry and samples", () => {
  it("exports the 22 protocol slugs with bilingual metadata", () => {
    expect(Object.keys(T)).toHaveLength(22);
    for (const [slug, t] of Object.entries(T)) {
      expect(t.desc[0] && t.desc[1] && t.use[0] && t.use[1] && t.nameKh, slug).toBeTruthy();
      for (const o of t.options) if (o.name !== "input" && o.name !== "mode") expect(o.desc, `${slug}.${o.name}`).toBeTruthy();
    }
  });
  it("runs both samples of every tool without error", async () => {
    for (const [slug, t] of Object.entries(T)) {
      for (const s of t.samples) {
        const r = await run(slug, s.input ?? "", s.options);
        expect(r, slug).toBeTruthy();
      }
    }
  });
});

describe("HTTP", () => {
  it("Basic: RFC 7617 vector, round trip, rejects colon-less", async () => {
    expect((await out("http-basic-authentication-encoder-decoder", "Aladdin:open sesame", { output: "value" })).text).toBe(
      "QWxhZGRpbjpvcGVuIHNlc2FtZQ==",
    );
    const d = await out("http-basic-authentication-encoder-decoder", "Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==", {
      mode: "decode",
    });
    expect(d.text).toBe("Aladdin:open sesame");
    expect(d.meta.passwordLength).toBe(11);
    expect(JSON.stringify(d.meta)).not.toContain("sesame");
    expect(await err("http-basic-authentication-encoder-decoder", "bm9jb2xvbg==", { mode: "decode" })).toMatch(/colon/);
    const u = await out("http-basic-authentication-encoder-decoder", "test:123£", { charset: "utf-8", output: "value" });
    expect(u.text).toBe("dGVzdDoxMjPCow==");
  });
  it("Authorization parser unescapes quoted strings and reads schemes", async () => {
    const r = await rep("http-authorization-header-parser", 'Digest username="a\\"b", realm="x", qop=auth, nc=1');
    expect(r.params[0]).toEqual({ name: "username", value: 'a"b' });
    expect(r.warnings.join()).toMatch(/nc must be 8 hex/);
    const b = await rep("http-authorization-header-parser", "Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==");
    expect(b.username).toBe("Aladdin");
    const a = await rep(
      "http-authorization-header-parser",
      "AWS4-HMAC-SHA256 Credential=AKID/20150830/us-east-1/iam/aws4_request, SignedHeaders=content-type;host, Signature=" + "a".repeat(64),
    );
    expect(a.accessKeyId).toBe("AKID");
    expect(await err("http-authorization-header-parser", 'Digest a="unterminated')).toMatch(/unterminated/);
  });
  it("Content-Encoding and Accept-Encoding", async () => {
    const r = await rep("http-content-encoding-inspector", "Content-Encoding: gzip, br");
    expect(r.decodeOrder).toBe("br then gzip");
    const a = await rep("http-content-encoding-inspector", "gzip;q=0.5, br, identity;q=0", { header: "accept-encoding" });
    expect(a.preference).toBe("br > gzip (q=0.5)");
    expect(a.identityAcceptable).toBe(false);
    expect(await err("http-content-encoding-inspector", "gzip;q=2", { header: "accept-encoding" })).toMatch(/q-value/);
    expect((await rep("http-content-encoding-inspector", "gzip, wobble")).warnings.join()).toMatch(/Unknown/);
  });
  it("Transfer-Encoding flags smuggling patterns", async () => {
    const both = await rep("http-transfer-encoding-inspector", "Transfer-Encoding: chunked\nContent-Length: 4");
    expect(both.smugglingRisk).toBe(true);
    const sp = await rep("http-transfer-encoding-inspector", "Transfer-Encoding : chunked");
    expect(sp.risks.join()).toMatch(/Whitespace before the colon/);
    const notFinal = await rep("http-transfer-encoding-inspector", "Transfer-Encoding: chunked, gzip");
    expect(notFinal.framing).toBe("invalid (400)");
    expect((await rep("http-transfer-encoding-inspector", "Transfer-Encoding: xchunked")).smugglingRisk).toBe(true);
    expect((await rep("http-transfer-encoding-inspector", "Content-Length: 3\nContent-Length: 4")).risks.join()).toMatch(/Conflicting/);
  });
  it("chunked encode/decode with RFC 9112 example and strictness", async () => {
    const dec = await out("http-chunked-transfer-encoder-decoder", "4\r\nWiki\r\n6\r\npedia \r\nE\r\nin \r\n\r\nchunks.\r\n0\r\n\r\n", {
      mode: "decode",
    });
    expect(dec.text).toBe("Wikipedia in \r\n\r\nchunks.");
    const enc = await out("http-chunked-transfer-encoder-decoder", "Wikipedia", { chunkSize: 4, trailers: "X-A: b" });
    expect(enc.text).toBe("4\r\nWiki\r\n4\r\npedi\r\n1\r\na\r\n0\r\nX-A: b\r\n\r\n");
    const back = await out("http-chunked-transfer-encoder-decoder", enc.text, { mode: "decode", inputFormat: "utf8" });
    expect(back.text).toBe("Wikipedia");
    expect(back.meta.trailers).toBe("X-A: b");
    expect(
      await err("http-chunked-transfer-encoder-decoder", "34 6f 0a 61 62 63 0a 30 0a 0a", { mode: "decode", inputFormat: "hex" }),
    ).toMatch(/bare LF|CRLF|invalid chunk-size/);
    expect(await err("http-chunked-transfer-encoder-decoder", "ffffffffffff\r\nx", { mode: "decode" })).toMatch(/exceeds|larger|longer/);
    expect(await err("http-chunked-transfer-encoder-decoder", "zz\r\n", { mode: "decode" })).toMatch(/invalid chunk-size/);
    expect(await err("http-chunked-transfer-encoder-decoder", "a", { trailers: "Content-Length: 3" })).toMatch(/trailer/);
    const ext = await out("http-chunked-transfer-encoder-decoder", "3;name=val\r\nabc\r\n0\r\n\r\n", { mode: "decode" });
    expect(ext.meta.extensions).toBe(1);
  });
});

describe("MIME family", () => {
  it("Quoted-Printable vectors", async () => {
    const q = async (s: string, o: Record<string, unknown> = {}) =>
      (await out("quoted-printable-encoder-decoder", s, { lineEnding: "lf", ...o })).text;
    expect(await q("caf\u00e9 =")).toBe("caf=C3=A9 =3D");
    expect(await q("trailing \nspace\t")).toBe("trailing=20\nspace=09");
    const long = await q("a".repeat(100));
    expect(long.split("\n").every((l) => l.length <= 76)).toBe(true);
    expect(long.replace(/=\n/g, "")).toBe("a".repeat(100));
    expect(await q("x\r\ny", { binary: true })).toBe("x=0D=0Ay");
    expect(await q("Caf=C3=A9 soft=\nbreak", { mode: "decode" })).toBe("Caf\u00e9 softbreak");
    expect(await err("quoted-printable-encoder-decoder", "=c3=a9", { mode: "decode", strict: true })).toMatch(/uppercase/);
    for (const s of ["\u00e9\u20ac".repeat(40), "tab\tend\t", "=\n=", "a ".repeat(60)]) {
      const e = await q(s);
      expect(e.split("\n").every((l) => l.length <= 76)).toBe(true);
      expect(await q(e, { mode: "decode" })).toBe(s);
    }
  });
  it("RFC 2047 words (RFC examples) and the 75-character limit", async () => {
    const d = async (s: string) => (await out("rfc-2047-encoder-decoder", s, { mode: "decode" })).text;
    expect(await d("=?US-ASCII?Q?Keith_Moore?=")).toBe("Keith_Moore".replace("_", " "));
    expect(await d("=?ISO-8859-1?Q?Andr=E9?= Pirard")).toBe("Andr\u00e9 Pirard");
    expect(await d("(=?ISO-8859-1?Q?a?= =?ISO-8859-1?Q?b?=)")).toBe("(ab)");
    expect(await d("=?ISO-8859-1?B?SWYgeW91IGNhbiByZWFkIHRoaXMgeW8=?= =?ISO-8859-2?B?dSB1bmRlcnN0YW5kIHRoZSBleGFtcGxlLg==?=")).toBe(
      "If you can read this you understand the example.",
    );
    const e = (await out("rfc-2047-encoder-decoder", "\u0e2a\u0e27\u0e31\u0e2a\u0e14\u0e35 ".repeat(12), { encoding: "B" })).text;
    expect(e.split(" ").every((w) => w.length <= 75)).toBe(true);
    expect(await d(e)).toBe("\u0e2a\u0e27\u0e31\u0e2a\u0e14\u0e35 ".repeat(12));
    const q = (await out("rfc-2047-encoder-decoder", "Caf\u00e9 \u20ac", { encoding: "Q" })).text;
    expect(q).toBe("=?utf-8?Q?Caf=C3=A9_=E2=82=AC?=");
    expect(await err("rfc-2047-encoder-decoder", "=?utf-8?B?!!!?=", { mode: "decode", strict: true })).toMatch(/cannot decode/);
  });
  it("MIME headers encode only display names of addresses", async () => {
    const e = (
      await out("mime-header-encoder-decoder", 'From: "Sokha \u17b1" <sokha@example.com>\nSubject: plain ascii', {
        mode: "encode",
        encoding: "B",
      })
    ).text;
    expect(e).toMatch(/^From: =\?utf-8\?B\?[A-Za-z0-9+/=]+\?= <sokha@example.com>\nSubject: plain ascii$/);
    expect((await out("mime-header-encoder-decoder", e, {})).text).toBe("From: Sokha \u17b1 <sokha@example.com>\nSubject: plain ascii");
  });
  it("MIME bodies: Base64 76 columns and header-aware decode", async () => {
    const e = (await out("mime-encoder-decoder", "x".repeat(100), { lineEnding: "lf" })).text;
    expect(e.split("\n").map((l) => l.length)).toEqual([76, 60]);
    expect((await out("mime-encoder-decoder", e, { mode: "decode", encoding: "base64" })).text).toBe("x".repeat(100));
    expect(
      (await out("mime-encoder-decoder", "Content-Transfer-Encoding: quoted-printable\n\n=E2=82=AC", { mode: "decode", encoding: "auto" }))
        .text,
    ).toBe("\u20ac");
  });
  it("RFC 5987 / 8187 ext-values", async () => {
    const e = await out("rfc-5987-encoder-decoder", "\u20ac rates", {});
    expect(e.text).toBe("UTF-8''%E2%82%AC%20rates");
    expect((await out("rfc-5987-encoder-decoder", "UTF-8''%e2%82%ac%20rates", { mode: "decode" })).text).toBe("\u20ac rates");
    expect((await out("rfc-5987-encoder-decoder", "a'b*c%d!#$&+-.^_`|~", { format: "ext-value" })).text).toBe(
      "UTF-8''a%27b%2Ac%25d!#$&+-.^_`|~",
    );
    expect(
      (await out("rfc-5987-encoder-decoder", "r\u00e9sum\u00e9", { charset: "iso-8859-1", language: "fr", format: "parameter" })).text,
    ).toBe("filename*=ISO-8859-1'fr'r%E9sum%E9");
    expect(await err("rfc-5987-encoder-decoder", "UTF-8''a b", { mode: "decode" })).toMatch(/percent-encoded/);
    expect(await err("rfc-5987-encoder-decoder", "UTF-8''%E2%82", { mode: "decode" })).toBeTruthy();
    const cd = (await out("rfc-5987-encoder-decoder", "na\u00efve.txt", { format: "content-disposition" })).text;
    expect((await out("rfc-5987-encoder-decoder", cd, { mode: "decode" })).text).toBe("na\u00efve.txt");
  });
  it("multipart encode/parse round trip with WHATWG escaping and binary", async () => {
    const spec = JSON.stringify([
      { name: 'a"b\nc', value: "v1" },
      { name: "f", filename: 'x"y.bin', contentType: "application/x-bin", base64: "AAEC/w==" },
    ]);
    const enc = await out("multipart-form-data-encoder", spec, { boundary: "BND-1", outputFormat: "hex", includeHeader: false });
    const raw = Buffer.from(enc.text, "hex").toString("latin1");
    expect(raw).toContain('name="a%22b%0Ac"');
    expect(raw).toContain('filename="x%22y.bin"');
    expect(raw.endsWith("--BND-1--\r\n")).toBe(true);
    expect(enc.meta.contentType).toBe("multipart/form-data; boundary=BND-1");
    const p = await rep("multipart-form-data-parser", enc.text, { boundary: "BND-1", inputFormat: "hex" });
    expect(p.partCount).toBe(2);
    expect(p.parts[1]).toMatchObject({ name: "f", bytes: 4, contentType: "application/x-bin" });
    expect(p.parts[1].preview).toMatch(/^hex 00 01 02 ff/);
    expect(await err("multipart-form-data-encoder", '{"a":"--BND-1 inside"}', { boundary: "BND-1" })).toMatch(/occurs inside/);
    expect(await err("multipart-form-data-encoder", '{"a":"b"}', { boundary: "bad boundary " })).toMatch(/boundary/);
    expect(await err("multipart-form-data-parser", "--X\r\nContent-Disposition: form-data; name=a\r\n\r\nno end", {})).toMatch(
      /terminated|truncated/,
    );
    const auto = await rep("multipart-form-data-parser", '--Z\nContent-Disposition: form-data; name="n"\n\nv\n--Z--\n');
    expect(auto.boundary).toBe("Z");
  });
});

describe("binary formats", () => {
  const hex = async (slug: string, json: string, o: Record<string, unknown> = {}) => (await out(slug, json, o)).text;
  it("Protocol Buffers: docs vector 08 96 01 and schema encoding", async () => {
    const d = await out("protocol-buffers-encoder-decoder", "08 96 01", { mode: "decode" });
    const j = JSON.parse(d.text);
    expect(j[0]).toMatchObject({ field: 1, wireName: "varint", value: 150 });
    expect(await hex("protocol-buffers-encoder-decoder", '{"a":150}', { mode: "encode", schema: "message Test1 { int32 a = 1; }" })).toBe(
      "089601",
    );
    expect(
      await hex("protocol-buffers-encoder-decoder", '{"b":"testing"}', { mode: "encode", schema: "message Test2 { string b = 2; }" }),
    ).toBe("120774657374696e67");
    const nested = "message T1 { int32 a = 1; } message T3 { T1 c = 3; }";
    expect(await hex("protocol-buffers-encoder-decoder", '{"c":{"a":150}}', { mode: "encode", schema: nested, messageName: "T3" })).toBe(
      "1a03089601",
    );
    const S =
      "message M { sint32 s = 1; int32 n = 2; sint64 big = 3; fixed32 f = 4; double d = 5; bool b = 6; bytes y = 7; repeated uint32 r = 8; }";
    expect(await hex("protocol-buffers-encoder-decoder", '{"s":-1,"n":-1}', { mode: "encode", schema: S })).toBe(
      "0801" + "10ffffffffffffffffff01",
    );
    expect(await hex("protocol-buffers-encoder-decoder", '{"big":9223372036854775807}', { mode: "encode", schema: S })).toBe(
      "18" + "feffffffffffffffff01",
    );
    expect(
      await hex("protocol-buffers-encoder-decoder", '{"f":1,"d":1.5,"b":true,"y":"AQI=","r":[3,270]}', { mode: "encode", schema: S }),
    ).toBe("2501000000" + "29000000000000f83f" + "3001" + "3a020102" + "4203038e02");
  });
  it("Protocol Buffers: round trip through the wire decoder", async () => {
    const schema = "message P { string name = 1; int32 id = 2; repeated int32 s = 3; }";
    const enc = await hex("protocol-buffers-encoder-decoder", '{"name":"Sokha","id":150,"s":[3,270]}', { mode: "encode", schema });
    const dec = JSON.parse((await out("protocol-buffers-encoder-decoder", enc, { mode: "decode" })).text);
    expect(dec.map((f: { field: number }) => f.field)).toEqual([1, 2, 3]);
    expect(dec[0].value).toBe("Sokha");
    expect(dec[2].interpretations.join()).toContain("packed varints [3, 270]");
    expect(await err("protocol-buffers-encoder-decoder", "0a ff", { mode: "decode" })).toMatch(/exceeds|truncated/);
    expect(await err("protocol-buffers-encoder-decoder", "0b", { mode: "decode" })).toMatch(/groups|wire type/);
    expect(await err("protocol-buffers-encoder-decoder", "80 80 80 80 80 80 80 80 80 80 80 01", { mode: "decode" })).toMatch(/varint/);
    expect(
      await err("protocol-buffers-encoder-decoder", '{"a":2147483648}', { mode: "encode", schema: "message T { int32 a = 1; }" }),
    ).toMatch(/out of range/);
    expect(await err("protocol-buffers-encoder-decoder", '{"zz":1}', { mode: "encode", schema: "message T { int32 a = 1; }" })).toMatch(
      /not a field/,
    );
    expect(
      await err("protocol-buffers-encoder-decoder", "{}", { mode: "encode", schema: "message T { map<string,int32> a = 1; }" }),
    ).toMatch(/not supported/);
  });
  it("MessagePack: spec encodings and round trips", async () => {
    expect(await hex("messagepack-encoder-decoder", '{"compact":true,"schema":0}')).toBe("82a7636f6d70616374c3a6736368656d6100");
    const cases: [string, string][] = [
      ["0", "00"],
      ["127", "7f"],
      ["128", "cc80"],
      ["255", "ccff"],
      ["256", "cd0100"],
      ["65536", "ce00010000"],
      ["4294967296", "cf0000000100000000"],
      ["-1", "ff"],
      ["-32", "e0"],
      ["-33", "d0df"],
      ["-129", "d1ff7f"],
      ["-32769", "d2ffff7fff"],
      ["-2147483649", "d3ffffffff7fffffff"],
      ["18446744073709551615", "cfffffffffffffffff"],
      ["-9223372036854775808", "d38000000000000000"],
      ["1.5", "cb3ff8000000000000"],
      ["null", "c0"],
      ["false", "c2"],
      ['""', "a0"],
      ['"a"', "a161"],
      ["[]", "90"],
      ["{}", "80"],
      ['{"$binary":"AQI="}', "c4020102"],
      ['{"$ext":5,"$data":"01"}', "d40501"],
      ['{"$date":"2024-01-01T00:00:00Z"}', "d6ff65920080"],
      ['{"$date":"2024-01-01T00:00:00.5Z"}', "d7ff7735940065920080"],
    ];
    for (const [json, h] of cases) {
      expect(await hex("messagepack-encoder-decoder", json), json).toBe(h);
      const back = await hex("messagepack-encoder-decoder", h, { mode: "decode", indent: 0 });
      expect(await hex("messagepack-encoder-decoder", back), `${json} re-encoded`).toBe(h);
    }
    expect(await hex("messagepack-encoder-decoder", "a".repeat(0) + JSON.stringify("x".repeat(40)))).toMatch(/^d928/);
    expect(await hex("messagepack-encoder-decoder", JSON.stringify("x".repeat(300)))).toMatch(/^da012c/);
    expect(await hex("messagepack-encoder-decoder", '{"$date":"1970-01-01T00:00:00Z"}', {})).toBe("d6ff00000000");
    expect(await hex("messagepack-encoder-decoder", '{"$map":[[1,2]]}')).toBe("810102");
    expect(await hex("messagepack-encoder-decoder", "c1", { mode: "decode" }).catch((e: Error) => e.message)).toMatch(/reserved|Invalid/);
    expect(await err("messagepack-encoder-decoder", "dd ff ff ff ff", { mode: "decode" })).toMatch(/cannot fit/);
    expect(await err("messagepack-encoder-decoder", "a3 ff fe fd", { mode: "decode" })).toMatch(/UTF-8/);
    expect(await err("messagepack-encoder-decoder", "c0 00", { mode: "decode" })).toMatch(/extra bytes/);
    expect(await err("messagepack-encoder-decoder", "99999999999999999999999")).toMatch(/64 bits/);
    expect(await err("messagepack-encoder-decoder", "[".repeat(80) + "]".repeat(80))).toMatch(/nesting/);
    expect(await err("messagepack-encoder-decoder", "91".repeat(70) + "c0", { mode: "decode" })).toMatch(/nesting/);
  });
  it("CBOR: RFC 8949 appendix A vectors in all three directions", async () => {
    const V: [string, string, string][] = [
      ["0", "00", "0"],
      ["1", "01", "1"],
      ["10", "0a", "10"],
      ["23", "17", "23"],
      ["24", "1818", "24"],
      ["25", "1819", "25"],
      ["100", "1864", "100"],
      ["1000", "1903e8", "1000"],
      ["1000000", "1a000f4240", "1000000"],
      ["1000000000000", "1b000000e8d4a51000", "1000000000000"],
      ["18446744073709551615", "1bffffffffffffffff", "18446744073709551615"],
      ["18446744073709551616", "c249010000000000000000", "2(h'010000000000000000')"],
      ["-18446744073709551616", "3bffffffffffffffff", "-18446744073709551616"],
      ["-18446744073709551617", "c349010000000000000000", "3(h'010000000000000000')"],
      ["-1", "20", "-1"],
      ["-10", "29", "-10"],
      ["-100", "3863", "-100"],
      ["-1000", "3903e7", "-1000"],
      ["0.0", "f90000", "0.0"],
      ["1.0", "f93c00", "1.0"],
      ["1.1", "fb3ff199999999999a", "1.1"],
      ["1.5", "f93e00", "1.5"],
      ["65504.0", "f97bff", "65504.0"],
      ["100000.0", "fa47c35000", "100000.0"],
      ["3.4028234663852886e+38", "fa7f7fffff", "3.4028234663852886e+38"],
      ["1.0e+300", "fb7e37e43c8800759c", "1.0e+300"],
      ["5.960464477539063e-8", "f90001", "5.960464477539063e-8"],
      ["0.00006103515625", "f90400", "6.103515625e-5"],
      ["-4.0", "f9c400", "-4.0"],
      ["-4.1", "fbc010666666666666", "-4.1"],
      ["false", "f4", "false"],
      ["true", "f5", "true"],
      ["null", "f6", "null"],
      ['{"$undefined":true}', "f7", "undefined"],
      ['{"$simple":16}', "f0", "simple(16)"],
      ['{"$simple":255}', "f8ff", "simple(255)"],
      ['{"$float":"Infinity"}', "f97c00", "Infinity"],
      ['{"$float":"NaN"}', "f97e00", "NaN"],
      ['{"$float":"-Infinity"}', "f9fc00", "-Infinity"],
      ['{"$tag":0,"$value":"2013-03-21T20:04:00Z"}', "c074323031332d30332d32315432303a30343a30305a", '0("2013-03-21T20:04:00Z")'],
      ['{"$tag":1,"$value":1363896240}', "c11a514b67b0", "1(1363896240)"],
      ['{"$tag":1,"$value":1363896240.5}', "c1fb41d452d9ec200000", "1(1363896240.5)"],
      ['{"$tag":23,"$value":{"$binary":"AQIDBA=="}}', "d74401020304", "23(h'01020304')"],
      ['{"$binary":""}', "40", "h''"],
      ['{"$binary":"AQIDBA=="}', "4401020304", "h'01020304'"],
      ['""', "60", '""'],
      ['"a"', "6161", '"a"'],
      ['"IETF"', "6449455446", '"IETF"'],
      ['"\\"\\\\"', "62225c", '"\\"\\\\"'],
      ['"\\u00fc"', "62c3bc", '"\u00fc"'],
      ['"\\u6c34"', "63e6b0b4", '"\u6c34"'],
      ['"\\ud800\\udd51"', "64f0908591", '"\ud800\udd51"'],
      ["[]", "80", "[]"],
      ["[1,2,3]", "83010203", "[1, 2, 3]"],
      ["[1,[2,3],[4,5]]", "8301820203820405", "[1, [2, 3], [4, 5]]"],
      ["{}", "a0", "{}"],
      ['{"$map":[[1,2],[3,4]]}', "a201020304", "{1: 2, 3: 4}"],
      ['{"a":1,"b":[2,3]}', "a26161016162820203", '{"a": 1, "b": [2, 3]}'],
      ['["a",{"b":"c"}]', "826161a161626163", '["a", {"b": "c"}]'],
    ];
    for (const [json, h, diag] of V) {
      expect((await out("cbor-encoder-decoder", json, {})).text, `enc ${json}`).toBe(h);
      const got = (await out("cbor-encoder-decoder", h, { mode: "diagnostic" })).text;
      if (/e-\d/.test(diag)) expect(Number(got), `diag ${h}`).toBe(Number(diag));
      else expect(got, `diag ${h}`).toBe(diag);
    }
    const IND: [string, string][] = [
      ["5f42010243030405ff", "(_ h'0102', h'030405')"],
      ["7f657374726561646d696e67ff", '(_ "strea", "ming")'],
      ["9fff", "[_ ]"],
      ["9f018202039f0405ffff", "[_ 1, [2, 3], [_ 4, 5]]"],
      ["83018202039f0405ff", "[1, [2, 3], [_ 4, 5]]"],
      ["bf61610161629f0203ffff", '{_ "a": 1, "b": [_ 2, 3]}'],
      ["bf6346756ef563416d7421ff", '{_ "Fun": true, "Amt": -2}'],
      ["826161bf61626163ff", '["a", {_ "b": "c"}]'],
    ];
    for (const [h, diag] of IND) expect((await out("cbor-encoder-decoder", h, { mode: "diagnostic" })).text).toBe(diag);
    expect(JSON.parse((await out("cbor-encoder-decoder", "5f42010243030405ff", { mode: "decode" })).text)).toEqual({ $binary: "AQIDBAU=" });
    expect(JSON.parse((await out("cbor-encoder-decoder", "d9d9f783010203", { mode: "decode" })).text)).toEqual([1, 2, 3]);
    expect(await err("cbor-encoder-decoder", "1c", { mode: "decode" })).toMatch(/reserved/);
    expect(await err("cbor-encoder-decoder", "5affffffff00", { mode: "decode" })).toMatch(/exceeds/);
    expect(await err("cbor-encoder-decoder", "62c328", { mode: "decode" })).toMatch(/UTF-8/);
    expect(await err("cbor-encoder-decoder", "9f", { mode: "decode" })).toMatch(/needs/);
    expect(await err("cbor-encoder-decoder", "81".repeat(70) + "00", { mode: "decode" })).toMatch(/nesting/);
    expect(await err("cbor-encoder-decoder", "01 02", { mode: "decode" })).toMatch(/extra bytes/);
  });
  it("BSON: spec document, extended JSON and hostile input", async () => {
    expect(await hex("bson-encoder-decoder", '{"hello":"world"}')).toBe("160000000268656c6c6f0006000000776f726c640000");
    const doc =
      '{"_id":{"$oid":"507f1f77bcf86cd799439011"},"n":5,"big":{"$numberLong":"9007199254740993"},"d":1.5,"ok":true,"z":null,"t":{"$date":"2024-01-15T10:30:00Z"},"b":{"$binary":{"base64":"AQI=","subType":"00"}},"re":{"$regularExpression":{"pattern":"a.c","options":"i"}},"ts":{"$timestamp":{"t":1,"i":2}},"arr":[1,"x"],"sub":{"k":{"$minKey":1}},"dec":{"$decimal128":"00000000000000000000000000003040"}}';
    const e = await hex("bson-encoder-decoder", doc);
    const back = JSON.parse(
      (await out("bson-encoder-decoder", e, { mode: "decode" })).text.replace(/"big": (\d+)/, '"big": {"$numberLong":"$1"}'),
    );
    expect(back._id).toEqual({ $oid: "507f1f77bcf86cd799439011" });
    expect(back.t).toEqual({ $date: "2024-01-15T10:30:00.000Z" });
    expect(back.ts).toEqual({ $timestamp: { t: 1, i: 2 } });
    expect(back.dec).toEqual({ $decimal128: "00000000000000000000000000003040" });
    expect(back.arr).toEqual([1, "x"]);
    expect(await hex("bson-encoder-decoder", '{"a":1}', {})).toBe("0c0000001061000100000000");
    expect(await err("bson-encoder-decoder", "05000000ff", { mode: "decode" })).toMatch(/end with|size/);
    expect(await err("bson-encoder-decoder", "0c00000010610001000000ff", { mode: "decode" })).toMatch(/0x00/);
    expect(await err("bson-encoder-decoder", "ffffff7f00", { mode: "decode" })).toMatch(/size/);
    expect(await err("bson-encoder-decoder", "[1]")).toMatch(/JSON object/);
    expect(await err("bson-encoder-decoder", '{"a":{"$oid":"zz"}}')).toMatch(/24 hex/);
    expect(await err("bson-encoder-decoder", '{"a\\u0000b":1}')).toMatch(/NUL/);
    expect(await err("bson-encoder-decoder", '{"a":9223372036854775808}')).toMatch(/64 bits/);
    expect(await err("bson-encoder-decoder", "0e000000" + "02" + "6100" + "ffffffff" + "00", { mode: "decode" })).toMatch(
      /needs|length|does not fit/,
    );
  });
});

describe("ASN.1, PEM and X.509", () => {
  const SEQ = "301702010106092a864886f70d01010105000c05536f6b6861";
  it("ASN.1 decoding with OID names, lengths and offsets", async () => {
    const r = await rep("asn-1-decoder", SEQ);
    expect(r.rows[0]).toMatchObject({ tag: "SEQUENCE", offset: 0, length: 23 });
    expect(r.oids).toEqual(["1.2.840.113549.1.1.1 (rsaEncryption)"]);
    expect(r.rows.find((x: { tag: string }) => x.tag === "UTF8String").value).toBe('"Sokha"');
    const v = await out("asn-1-structure-viewer", SEQ);
    expect(v.text).toContain("OBJECT IDENTIFIER  1.2.840.113549.1.1.1 (rsaEncryption)");
    const ind = await rep("asn-1-decoder", "30800201010000");
    expect(ind.indefiniteLength).toBe(1);
    const big = await rep("asn-1-decoder", "0203" + "ff0001");
    expect(big.rows[0].value).toMatch(/^-65535/);
    expect((await rep("asn-1-decoder", "06032b0101")).rows[0].value).toBe("1.3.1.1");
    expect(await err("asn-1-decoder", "3005020101")).toMatch(/runs past/);
    expect(await err("asn-1-decoder", "30ff")).toMatch(/reserved/);
    expect(await err("asn-1-decoder", "3085" + "00".repeat(5))).toMatch(/more than 4/);
    expect(await err("asn-1-decoder", "30".repeat(1) + "80" + "30".repeat(0) + "0201")).toMatch(/end-of-contents|truncated|runs past/);
    expect(await err("asn-1-decoder", "30".repeat(1) + "80".repeat(50))).toBeTruthy();
    const deep = "3080".repeat(50) + "0000".repeat(50);
    expect(await err("asn-1-decoder", deep)).toMatch(/nesting/);
  });
  it("PEM: RFC 7468 armor, multi-block, strictness and private-key warning", async () => {
    const enc = await out("pem-encoder-decoder", "00".repeat(100), { label: "test data" });
    const lines = enc.text.trim().split("\n");
    expect(lines[0]).toBe("-----BEGIN TEST DATA-----");
    expect(lines[1]).toHaveLength(64);
    expect(lines[lines.length - 1]).toBe("-----END TEST DATA-----");
    expect((await out("pem-encoder-decoder", enc.text, { mode: "decode" })).text).toBe("00".repeat(100));
    const two = enc.text + "garbage\n" + (await out("pem-encoder-decoder", "ff", { label: "X" })).text;
    const d = await out("pem-encoder-decoder", two, { mode: "decode" });
    expect(d.meta.blocks).toBe(2);
    expect(await err("pem-encoder-decoder", two, { mode: "decode", strict: true })).toMatch(/Strict/);
    expect(await err("pem-encoder-decoder", "-----BEGIN A-----\nAAAA\n-----END B-----", { mode: "decode" })).toMatch(/does not match/);
    const priv = await out("pem-encoder-decoder", "-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----", { mode: "decode" });
    expect(priv.meta.privateKey).toBe(true);
    expect(String(priv.meta.warning)).toMatch(/PRIVATE KEY/);
    const encd = await out(
      "pem-encoder-decoder",
      "-----BEGIN RSA PRIVATE KEY-----\nProc-Type: 4,ENCRYPTED\nDEK-Info: AES-128-CBC,00\n\nAAAA\n-----END RSA PRIVATE KEY-----",
      { mode: "decode" },
    );
    expect(encd.meta.encrypted).toBe(true);
    expect(await err("pem-encoder-decoder", "00", { label: "bad\nlabel" })).toMatch(/label/);
    expect(await err("pem-encoder-decoder", "-----BEGIN A-----\n!!!!\n-----END A-----", { mode: "decode" })).toBeTruthy();
  });
  it("DER <-> PEM with label detection", async () => {
    const cert = (await out("pem-to-der", RSA_PEM, {})).text;
    const back = await out("der-to-pem", cert, { format: "hex" });
    expect(back.meta.label).toBe("CERTIFICATE");
    expect(back.text.replace(/\s/g, "")).toBe(RSA_PEM.replace(/\s/g, ""));
    const f = (await run("pem-to-der", RSA_PEM, { output: "file" })) as FileOut;
    expect(f.blob.size).toBe(cert.length / 2);
    expect((await out("pem-to-der", RSA_PEM, { output: "base64" })).text.replace(/\n/g, "")).toBe(
      RSA_PEM.replace(/-----[A-Z ]+-----|\s/g, ""),
    );
    expect(await err("der-to-pem", "0102", { format: "hex" })).toMatch(/label/);
    expect(await err("pem-to-der", "not pem")).toMatch(/BEGIN/);
    expect(await err("pem-to-der", RSA_PEM, { block: 2 })).toMatch(/not 2/);
  });
  it("certificate decoder matches openssl output", async () => {
    const r = await rep("certificate-base64-decoder", RSA_PEM, { now: "2027-01-01T00:00:00Z" });
    expect(r.subject).toBe("C=KH, O=Learning Mode Demo, CN=demo.example.test");
    expect(r.sha256Fingerprint).toBe("B7:38:F1:A3:91:6C:96:25:40:8E:B0:01:F8:79:A1:13:EA:30:85:2B:71:ED:F9:3A:C0:4A:03:E6:70:A7:3C:85");
    expect(r.serialNumber).toBe("5B:33:BC:9E:0B:F2:F9:D4:73:81:44:6F:6E:2D:9D:3A:64:6D:30:2B");
    expect(r.publicKey).toBe("RSA 2048 bits, e=65537");
    expect(r.notBefore).toBe("2026-12-23T16:28:22Z");
    expect(r.notAfter).toBe("2027-12-23T16:28:22Z");
    expect(r.signatureAlgorithm).toBe("sha256WithRSAEncryption");
    expect(r.subjectAltNames).toEqual([
      "DNS:demo.example.test",
      "DNS:*.example.test",
      "IP:192.0.2.7",
      "email:ops@example.test",
      "URI:https://example.test/",
    ]);
    expect(r.keyUsage).toEqual(["digitalSignature", "keyEncipherment"]);
    expect(r.extendedKeyUsage).toEqual(["serverAuth", "clientAuth"]);
    expect(r.status).toBe("valid");
    expect(r.daysRemaining).toBe(356);
    expect(r.isCa).toBe(false);
    const bare = await rep("certificate-base64-decoder", RSA_PEM.replace(/-----[A-Z ]+-----|\s/g, ""), {
      format: "base64",
      now: "2029-01-01T00:00:00Z",
    });
    expect(bare.status).toBe("expired");
    expect(bare.sha256Fingerprint).toBe(r.sha256Fingerprint);
    const ec = await rep("certificate-base64-decoder", (await out("pem-to-der", RSA_PEM, {})).text, { now: "2027-01-01T00:00:00Z" });
    expect(ec.subject).toBe(r.subject);
    expect(await err("certificate-base64-decoder", "MAMCAQE=", {})).toMatch(/X\.509/);
    expect(await err("certificate-base64-decoder", "-----BEGIN PUBLIC KEY-----\nAAAA\n-----END PUBLIC KEY-----", {})).toMatch(
      /no CERTIFICATE|CERTIFICATE/,
    );
  });
});
