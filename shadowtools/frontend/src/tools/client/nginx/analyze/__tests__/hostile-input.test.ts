/* Security: hostile certificate, s_client and header text must fail fast and cleanly (no hang, no crash of the tab). */
import { describe, expect, it } from "vitest";
import { parseCertificate, pemCertificates } from "../x509";
import { parseSclient, viewsFromPem } from "../cert";

const pem = (bytes: number[] | Uint8Array) =>
  `-----BEGIN CERTIFICATE-----\n${btoa(String.fromCharCode(...bytes))}\n-----END CERTIFICATE-----`;
const rnd = (n: number, seed = 1) => {
  let s = seed;
  return Uint8Array.from({ length: n }, () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) >> 16) & 255);
};

describe("hostile certificate input", () => {
  const der: Uint8Array[] = [
    new Uint8Array(),
    Uint8Array.from([0x30]),
    Uint8Array.from([0x30, 0x84, 0xff, 0xff, 0xff, 0xff]), // 4 GB length
    Uint8Array.from([0x30, 0x80, 0x00, 0x00]), // indefinite length
    Uint8Array.from([0x30, 0x82, 0x01, 0x00, ...new Array(10).fill(0x30)]),
    Uint8Array.from({ length: 5000 }, (_, i) => (i % 2 ? 0x00 : 0x30)), // deeply nested lookalike
    rnd(4096, 7),
    rnd(1, 3),
  ];
  it.each(der.map((d, i) => [i, d] as const))("parseCertificate #%i rejects or parses quickly", async (_i, d) => {
    const t = Date.now();
    await parseCertificate(d).then(
      () => undefined,
      () => undefined,
    );
    expect(Date.now() - t).toBeLessThan(1500);
  });
  it("viewsFromPem survives many garbage blocks without hanging", async () => {
    const text = Array.from({ length: 200 }, (_, i) => pem(rnd(64 + i, i + 1))).join("\n");
    const t = Date.now();
    const r = await viewsFromPem(text);
    expect(r.views.length).toBe(0);
    expect(r.failed).toBeGreaterThan(0);
    expect(Date.now() - t).toBeLessThan(5000);
  });
  it("pemCertificates never throws on text that only looks like PEM", () => {
    expect(() => pemCertificates("-----BEGIN CERTIFICATE-----\n%%%%\n-----END CERTIFICATE-----")).not.toThrow();
    expect(() => pemCertificates("-----BEGIN CERTIFICATE-----".repeat(1000))).not.toThrow();
  });
  it("parseSclient handles giant lines and control characters", () => {
    const t = Date.now();
    const out = parseSclient(`Protocol  : ${"A".repeat(300_000)}\nCipher    : \u001b[31m${"B".repeat(100_000)}\n`.repeat(3));
    expect(typeof out).toBe("object");
    expect(Date.now() - t).toBeLessThan(2000);
  });
});
