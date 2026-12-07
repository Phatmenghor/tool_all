/**
 * Verify PDF digital signatures fully in the browser with pkijs + asn1js.
 * Per signature: /ByteRange + /Contents are located, the CMS (PKCS#7) SignedData is parsed, the messageDigest attribute is
 * compared with a fresh digest of the signed bytes, the RSA/ECDSA signature is verified, and signer details are reported.
 * Certificate TRUST is only evaluated against a trust store the user uploads (PEM) - a browser page cannot read the OS trust store.
 */
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRef, PDFString } from "@cantoo/pdf-lib";
import { stemOf } from "./pdf-shared";

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export interface SignatureEntry {
  index: number; field_name: string | null; integrity_valid: boolean; intact: boolean; cryptographic_signature_valid: boolean;
  digest_matches: boolean; digest_algorithm: string | null; byte_range: number[]; covers_whole_document: boolean;
  certificate_trusted: boolean; certificate_expired: boolean | null; certificate_not_yet_valid: boolean | null;
  subject: string | null; common_name: string | null; issuer: string | null; issuer_common_name: string | null; serial_number: string | null;
  valid_from: string | null; valid_to: string | null; signing_time: string | null; summary: string; error?: string;
}
export interface SignatureReport {
  engine: "client-pkijs"; signature_fields_count: number; signature_fields: { name: string | null; signed: boolean }[];
  pkcs7_byterange_present: boolean; embedded_signatures_count: number; signatures: SignatureEntry[];
  integrity_valid: boolean; any_integrity_valid: boolean; certificate_trusted: boolean; trust_store_configured: boolean; trust_store_source: "uploaded_pem" | "none";
  revocation_checked: false; cryptographically_verified: boolean; covers_whole_document: boolean; note: string;
}

const HASH_OIDS: Record<string, string> = { "1.3.14.3.2.26": "SHA-1", "2.16.840.1.101.3.4.2.1": "SHA-256", "2.16.840.1.101.3.4.2.2": "SHA-384", "2.16.840.1.101.3.4.2.3": "SHA-512" };
const OID_CN = "2.5.4.3";
const NAME_LABEL: Record<string, string> = { "2.5.4.3": "CN", "2.5.4.10": "O", "2.5.4.11": "OU", "2.5.4.6": "C", "2.5.4.7": "L", "2.5.4.8": "ST" };

const nameString = (n: Any): string => n.typesAndValues.map((tv: Any) => `${NAME_LABEL[tv.type] ?? tv.type}=${tv.value.valueBlock.value}`).join(", ");
const nameCn = (n: Any): string | null => { const tv = n.typesAndValues.find((x: Any) => x.type === OID_CN); return tv ? String(tv.value.valueBlock.value) : null; };
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");

export async function parsePemCertificates(pem: string): Promise<Any[]> {
  const pkijs = await import("pkijs"); const asn1js = await import("asn1js");
  const out: Any[] = [];
  for (const m of pem.matchAll(/-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/g)) {
    const der = Uint8Array.from(atob(m[1].replace(/\s+/g, "")), (c) => c.charCodeAt(0));
    const asn = asn1js.fromBER(der.buffer);
    if (asn.offset === -1) throw new Error("The trust store contains a certificate that could not be parsed.");
    out.push(new pkijs.Certificate({ schema: asn.result }));
  }
  if (!out.length) throw new Error("No certificates were found in the trust store PEM.");
  return out;
}

interface RawSig { fieldName: string | null; byteRange: number[]; contents: Uint8Array }

async function locateSignatures(bytes: Uint8Array): Promise<{ sigs: RawSig[]; fields: { name: string | null; signed: boolean }[] }> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false });
  const nameOf = new Map<PDFRef, string>();
  const fields: { name: string | null; signed: boolean }[] = [];
  const sigs: RawSig[] = [];
  const txt = (o: Any) => (o instanceof PDFString || o instanceof PDFHexString ? o.decodeText() : null);
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict)) continue;
    if (obj.lookup(PDFName.of("FT")) === PDFName.of("Sig")) {
      const name = txt(obj.lookup(PDFName.of("T")));
      const v = obj.get(PDFName.of("V"));
      fields.push({ name, signed: !!v });
      if (v instanceof PDFRef && name) nameOf.set(v, name);
    }
  }
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict)) continue;
    const br = obj.lookup(PDFName.of("ByteRange")), c = obj.lookup(PDFName.of("Contents"));
    if (!(br instanceof PDFArray) || !(c instanceof PDFHexString) || br.size() !== 4) continue;
    const byteRange = [0, 1, 2, 3].map((i) => (br.lookup(i) as PDFNumber).asNumber());
    sigs.push({ fieldName: nameOf.get(ref) ?? txt(obj.lookup(PDFName.of("Name"))), byteRange, contents: c.asBytes() });
  }
  return { sigs, fields };
}

export async function verifyPdfSignatures(file: Blob & { name?: string }, options: { trustPem?: string } = {}): Promise<{ filename: string; report: SignatureReport; blob: Blob }> {
  const [pkijs, asn1js] = await Promise.all([import("pkijs"), import("asn1js")]);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF-")) throw new Error("This file is not a PDF.");
  let located;
  try { located = await locateSignatures(bytes); } catch { throw new Error("This PDF could not be parsed."); }
  const trust = options.trustPem?.trim() ? await parsePemCertificates(options.trustPem) : [];
  const now = new Date();
  const entries: SignatureEntry[] = [];
  let lastEnd = bytes.length; while (lastEnd > 0 && [10, 13, 32, 0].includes(bytes[lastEnd - 1])) lastEnd--;

  let idx = 0;
  for (const s of located.sigs) {
    idx++;
    const [a, b, c, d] = s.byteRange;
    const base: SignatureEntry = { index: idx, field_name: s.fieldName, integrity_valid: false, intact: false, cryptographic_signature_valid: false, digest_matches: false, digest_algorithm: null, byte_range: s.byteRange,
      covers_whole_document: false, certificate_trusted: false, certificate_expired: null, certificate_not_yet_valid: null, subject: null, common_name: null, issuer: null, issuer_common_name: null, serial_number: null, valid_from: null, valid_to: null, signing_time: null, summary: "" };
    try {
      if (a !== 0 || b < 0 || c < b || d < 0 || c + d > bytes.length) throw new Error("The /ByteRange is invalid.");
      base.covers_whole_document = c + d >= lastEnd;
      const signed = new Uint8Array(b + d); signed.set(bytes.subarray(a, a + b), 0); signed.set(bytes.subarray(c, c + d), b);
      const asn = asn1js.fromBER(s.contents.buffer.slice(s.contents.byteOffset, s.contents.byteOffset + s.contents.byteLength) as ArrayBuffer);
      if (asn.offset === -1) throw new Error("The embedded CMS signature could not be decoded.");
      const ci = new pkijs.ContentInfo({ schema: asn.result });
      const sd = new pkijs.SignedData({ schema: ci.content });
      const si: Any = sd.signerInfos[0];
      if (!si) throw new Error("The CMS structure has no signer.");
      const hashName = HASH_OIDS[si.digestAlgorithm.algorithmId] ?? null;
      base.digest_algorithm = hashName;
      // digest check
      const attrs: Any[] = si.signedAttrs?.attributes ?? [];
      const md = attrs.find((x) => x.type === "1.2.840.113549.1.9.4");
      if (md && hashName) {
        const expect = new Uint8Array(md.values[0].valueBlock.valueHexView);
        const got = new Uint8Array(await crypto.subtle.digest(hashName, signed));
        base.digest_matches = expect.length === got.length && expect.every((v, i) => v === got[i]);
      } else base.digest_matches = false;
      const st = attrs.find((x) => x.type === "1.2.840.113549.1.9.5");
      if (st) { const t = st.values[0]; try { base.signing_time = (t.toDate ? t.toDate() : new Date(t.valueBlock.value)).toISOString(); } catch { /* ignore */ } }
      const v: Any = await sd.verify({ signer: 0, data: signed.buffer.slice(0) as ArrayBuffer, checkChain: false, extendedMode: true });
      base.cryptographic_signature_valid = !!v.signatureVerified;
      base.intact = base.digest_matches;
      base.integrity_valid = base.intact && base.cryptographic_signature_valid;
      const cert: Any = v.signerCertificate;
      if (cert) {
        base.subject = nameString(cert.subject); base.common_name = nameCn(cert.subject);
        base.issuer = nameString(cert.issuer); base.issuer_common_name = nameCn(cert.issuer);
        base.serial_number = hex(cert.serialNumber.valueBlock.valueHexView.buffer.slice(cert.serialNumber.valueBlock.valueHexView.byteOffset, cert.serialNumber.valueBlock.valueHexView.byteOffset + cert.serialNumber.valueBlock.valueHexView.byteLength));
        try { base.serial_number = BigInt("0x" + base.serial_number).toString(); } catch { /* keep hex */ }
        base.valid_from = cert.notBefore.value.toISOString(); base.valid_to = cert.notAfter.value.toISOString();
        base.certificate_expired = now > cert.notAfter.value; base.certificate_not_yet_valid = now < cert.notBefore.value;
        if (trust.length) {
          const engine = new pkijs.CertificateChainValidationEngine({ certs: [...(sd.certificates ?? [])] as Any, trustedCerts: trust, checkDate: now });
          const res: Any = await engine.verify({ passedWhenNotRevValues: false } as Any);
          base.certificate_trusted = !!res.result && !base.certificate_expired && !base.certificate_not_yet_valid;
        }
      } else if (!v.signatureVerified) base.error = v.message || "The signer certificate is not embedded.";
      base.summary = base.integrity_valid ? (base.covers_whole_document ? "Signature is intact and covers the whole document." : "Signature is intact but the file was changed after signing (does not cover the whole document).") : base.digest_matches ? "The signature value does not verify." : "The document was modified after signing: the digest does not match.";
    } catch (e) { base.error = (e as Error).message; base.summary = "Signature could not be verified."; }
    entries.push(base);
  }
  const embedded = entries.length;
  const allIntegrity = embedded > 0 && entries.every((e) => e.integrity_valid);
  const allTrusted = embedded > 0 && trust.length > 0 && entries.every((e) => e.certificate_trusted);
  const note = !embedded ? "No embedded cryptographic PKCS#7/CMS signatures found."
    : !trust.length ? "Signature integrity was verified in your browser, but no trust store was uploaded, so certificate trust cannot be established. Browsers cannot read the operating-system trust store - upload a PEM of the CA certificates you trust to check the signer."
    : allIntegrity && allTrusted ? "PKCS#7/CMS signature integrity and the X.509 certificate chain against your uploaded trust store were verified (revocation was not checked)."
    : "One or more signatures failed integrity, expiration, or trust-chain validation.";
  const report: SignatureReport = {
    engine: "client-pkijs", signature_fields_count: located.fields.length, signature_fields: located.fields,
    pkcs7_byterange_present: located.sigs.length > 0, embedded_signatures_count: embedded, signatures: entries,
    integrity_valid: allIntegrity, any_integrity_valid: entries.some((e) => e.integrity_valid), certificate_trusted: allTrusted,
    trust_store_configured: trust.length > 0, trust_store_source: trust.length ? "uploaded_pem" : "none", revocation_checked: false,
    cryptographically_verified: allIntegrity, covers_whole_document: embedded > 0 && entries.every((e) => e.covers_whole_document), note,
  };
  return { filename: `${stemOf(file.name ?? "document")}_signature_check.json`, report, blob: new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }) };
}
