import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { verifyPdfSignatures } from "../signature-engine";

const dir = join(__dirname, "fixtures");
const load = (n: string) => new File([readFileSync(join(dir, n))], n, { type: "application/pdf" });
const pem = readFileSync(join(dir, "test-signer.pem"), "utf8");

describe("verify-pdf-signature (pkijs)", () => {
  it("valid signature: digest, signature, signer details", async () => {
    const { report } = await verifyPdfSignatures(load("signed.pdf"));
    expect(report.embedded_signatures_count).toBe(1);
    const s = report.signatures[0];
    expect(s.digest_matches).toBe(true); expect(s.cryptographic_signature_valid).toBe(true);
    expect(s.integrity_valid).toBe(true); expect(report.covers_whole_document).toBe(true);
    expect(s.common_name).toBe("ShadowTools Test Signer"); expect(s.issuer_common_name).toBe("ShadowTools Test Signer");
    expect(s.serial_number).toBe("123456789"); expect(s.field_name).toBe("Signature1");
    expect(s.certificate_expired).toBe(false);
    expect(report.certificate_trusted).toBe(false);
    expect(report.trust_store_configured).toBe(false);
    expect(report.note).toMatch(/no trust store/i);
  });
  it("trusts the signer only with an uploaded PEM", async () => {
    const { report } = await verifyPdfSignatures(load("signed.pdf"), { trustPem: pem });
    expect(report.certificate_trusted).toBe(true); expect(report.trust_store_source).toBe("uploaded_pem");
  });
  it("detects tampering", async () => {
    const { report } = await verifyPdfSignatures(load("tampered.pdf"));
    expect(report.signatures[0].digest_matches).toBe(false);
    expect(report.integrity_valid).toBe(false);
  });
  it("detects content appended after signing", async () => {
    const { report } = await verifyPdfSignatures(load("signed-then-appended.pdf"));
    expect(report.signatures[0].integrity_valid).toBe(true);
    expect(report.covers_whole_document).toBe(false);
  });
  it("unsigned PDF", async () => {
    const f = new File([readFileSync(join(__dirname, "../../../../../test-pdfs/verify-pdf-signature.pdf"))], "u.pdf");
    const { report } = await verifyPdfSignatures(f);
    expect(report.embedded_signatures_count).toBe(0); expect(report.integrity_valid).toBe(false);
  });
  it("rejects garbage trust PEM and non-PDF", async () => {
    await expect(verifyPdfSignatures(load("signed.pdf"), { trustPem: "nope -----BEGIN CERTIFICATE-----AAAA-----END CERTIFICATE-----" })).rejects.toThrow();
    await expect(verifyPdfSignatures(new File(["hello"], "x.pdf"))).rejects.toThrow(/not a PDF/);
  });
});
