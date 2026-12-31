/* Certificates and key management: X.509 / CSR decode and generate, key conversion, PKCS#12, JKS, SSH public keys, private-key protection.
 * Decoding uses pkijs/asn1js; generation and PKCS#12 use node-forge (RSA keys only: stated honestly in the docs). JWK/JWKS/JWT are owned by the JWT tools. */
import { ClientToolError, FileOut } from "../../shared/report";
import { md5 } from "@noble/hashes/legacy.js";
import { sha1 } from "@noble/hashes/legacy.js";
import { sha256 } from "@noble/hashes/sha2.js";
import {
  buildJks,
  describeCertificate,
  describeCsr,
  dumpAsn1,
  jksProtect,
  jksUnprotect,
  parseCertificate,
  parseJks,
  pemOrDer,
  type JksEntry,
} from "../algos/pki";
import { children, fromPemAll, oidString, parseDer, seq, bitStr, oid, intDer, toPem } from "../algos/der";
import { CURVES, importKey, toSpki } from "../algos/keys";
import { generateRsa, parsePrivate, rsaPublicPems } from "../algos/rsa";
import { concat, fromBase64, fromHex, randomBytes, toBase64, toHex, utf8, type Bytes } from "../core/bytes";
import { fail } from "../core/errors";
import { area, bool, num, pass, sel, text, tool, type COption, type CTool } from "../core/spec";

type Forge = typeof import("node-forge");
const forgeLib = async (): Promise<Forge> => (await import("node-forge")).default as unknown as Forge;
const bin = (b: Uint8Array) => String.fromCharCode(...b);
const unbin = (s: string): Bytes => Uint8Array.from(s, (c) => c.charCodeAt(0)) as Bytes;
const colon = (h: string) => h.match(/../g)!.join(":");
const PEMIN = (name = "input", req = true): COption => area(name, req);
const textOf = (o: { str: (n: string, d?: string | null, r?: boolean) => string | null }, ctx: { text: string }, name = "input") =>
  ctx.text || (o.str(name, "", true) ?? "");
const certsFrom = (t: string) => pemOrDer(t, /CERTIFICATE/);

/** Parses base64 / hex / PEM-less binary text (PKCS#12, JKS) into bytes. */
function binaryIn(t: string): Bytes {
  const s = t.trim().replace(/\s+/g, "");
  if (!s) fail("inputRequired");
  if (/^[0-9a-fA-F]+$/.test(s) && s.length % 2 === 0 && s.length > 16) return fromHex(s);
  return fromBase64(s, "input");
}
const asFile = (name: string, b: Uint8Array, summary: Record<string, unknown>) =>
  new FileOut(new Blob([b as BlobPart]), name, { ...summary, bytes: b.length, base64: toBase64(b) });

const ISSUE_OPTS: COption[] = [
  text("commonName", "example.com", true),
  text("organization", "Example Inc"),
  text("organizationalUnit", ""),
  text("country", "US"),
  text("state", ""),
  text("locality", ""),
  text("emailAddress", ""),
  { name: "subjectAltNames", type: "text", default: "example.com, www.example.com" },
  num("validDays", 365, 1, 3650),
  sel("rsaBits", ["2048", "3072", "4096"]),
  sel("hash", ["sha256", "sha384", "sha512"]),
  bool("isCA", false),
];

function attrs(o: { str: (n: string, d?: string | null, r?: boolean) => string | null }) {
  const m: [string, string, string][] = [
    ["commonName", "CN", "commonName"],
    ["countryName", "C", "country"],
    ["stateOrProvinceName", "ST", "state"],
    ["localityName", "L", "locality"],
    ["organizationName", "O", "organization"],
    ["organizationalUnitName", "OU", "organizationalUnit"],
    ["emailAddress", "E", "emailAddress"],
  ];
  return m
    .map(([name, , opt]) => ({ name, value: o.str(opt, "") ?? "" }))
    .filter((a) => a.value && (a.name !== "countryName" || a.value.length === 2));
}
const sanList = (s: string) =>
  s
    .split(/[,\s]+/)
    .filter(Boolean)
    .map((v) => (/^\d{1,3}(\.\d{1,3}){3}$/.test(v) ? { type: 7, ip: v } : v.includes("@") ? { type: 1, value: v } : { type: 2, value: v }));

async function issue(
  o: Parameters<Parameters<typeof tool>[1]>[0],
  issuerCert?: { cert: import("node-forge").pki.Certificate; key: import("node-forge").pki.rsa.PrivateKey },
) {
  const forge = await forgeLib();
  const pair = await generateRsa(Number(o.choice("rsaBits", ["2048", "3072", "4096"], "2048")));
  const key = forge.pki.privateKeyFromPem(pair.privatePkcs8);
  const cert = forge.pki.createCertificate();
  cert.publicKey = forge.pki.rsa.setPublicKey(key.n, key.e);
  cert.serialNumber = "01" + toHex(randomBytes(15));
  const now = new Date(Date.now() - 60000);
  cert.validity.notBefore = now;
  cert.validity.notAfter = new Date(now.getTime() + o.int("validDays", 365, 1, 3650) * 86400000);
  const subject = attrs(o);
  if (!subject.length) fail("fieldRequired", { field: "commonName" });
  cert.setSubject(subject);
  cert.setIssuer(issuerCert ? issuerCert.cert.subject.attributes : subject);
  const ext: Record<string, unknown>[] = [
    { name: "basicConstraints", cA: o.bool("isCA"), critical: true },
    {
      name: "keyUsage",
      critical: true,
      ...(o.bool("isCA") ? { keyCertSign: true, cRLSign: true } : { digitalSignature: true, keyEncipherment: true }),
    },
    { name: "subjectKeyIdentifier" },
  ];
  if (!o.bool("isCA")) ext.push({ name: "extKeyUsage", serverAuth: true, clientAuth: true });
  const alt = sanList(o.str("subjectAltNames", "") ?? "");
  if (alt.length) ext.push({ name: "subjectAltName", altNames: alt });
  cert.setExtensions(ext);
  const md2 = o.choice("hash", ["sha256", "sha384", "sha512"], "sha256");
  cert.sign(issuerCert ? issuerCert.key : key, forge.md[md2].create());
  return {
    cert,
    pem: forge.pki.certificateToPem(cert),
    privateKeyPem: pair.privatePkcs8,
    pkcs1: pair.privatePkcs1,
    der: unbin(forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes()),
  };
}

function spkiOfCert(der: Uint8Array): string {
  const c = parseCertificate(der);
  return toHex(new Uint8Array(c.subjectPublicKeyInfo.toSchema().toBER(false)));
}
async function spkiHex(t: string, passphrase: string): Promise<string> {
  const blocks = fromPemAll(t);
  const b = blocks[0];
  if (!b) fail("badPem", { what: "key or certificate" });
  if (/CERTIFICATE/.test(b.label)) return spkiOfCert(b.der);
  if (b.label === "PUBLIC KEY") return toHex(b.der);
  if (/RSA|ENCRYPTED/.test(b.label) || b.label === "PRIVATE KEY" || b.label === "RSA PUBLIC KEY") {
    try {
      const pems = await rsaPublicPems(t, passphrase);
      return toHex(fromPemAll(pems.spki)[0].der);
    } catch (e) {
      if (b.label !== "PRIVATE KEY") throw e;
    }
  }
  return toHex(toSpki(importKey(t)));
}

async function keyInfo(t: string, passphrase = "") {
  const blocks = fromPemAll(t);
  if (!blocks.length) fail("badPem", { what: "key" });
  return blocks.map((b) => {
    const priv = /PRIVATE KEY/.test(b.label);
    const enc = /ENCRYPTED/.test(b.label);
    let kind = "unknown";
    const detail: Record<string, unknown> = {};
    if (!enc) {
      try {
        const parts = children(parseDer(b.der));
        if (b.label === "RSA PRIVATE KEY" || b.label === "RSA PUBLIC KEY") kind = "RSA (PKCS#1)";
        else if (b.label === "EC PRIVATE KEY") kind = "EC (SEC1)";
        else {
          const alg = children(b.label === "PRIVATE KEY" ? parts[1] : parts[0]);
          const id = oidString(alg[0].value);
          kind =
            {
              "1.2.840.113549.1.1.1": "RSA",
              "1.2.840.10045.2.1": "EC",
              "1.3.101.112": "Ed25519",
              "1.3.101.113": "Ed448",
              "1.3.101.110": "X25519",
              "1.3.101.111": "X448",
            }[id] ?? id;
        }
        void detail;
      } catch {
        /* leave unknown */
      }
    }
    return {
      label: b.label,
      kind,
      isPrivate: priv,
      encrypted: enc,
      derBytes: b.der.length,
      fingerprintSha256: colon(toHex(sha256(b.der))),
      asn1: enc ? ["(encrypted, decrypt first)"] : dumpAsn1(b.der, 60),
      passphraseGiven: Boolean(passphrase),
    };
  });
}

async function pkcs12Parse(data: Uint8Array, password: string) {
  const forge = await forgeLib();
  try {
    return forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(bin(data)), false, password);
  } catch (e) {
    return fail("badFormat", {
      what: "PKCS#12",
      reason: /mac|password|invalid/i.test((e as Error).message) ? "wrong password or corrupted file" : (e as Error).message.slice(0, 100),
    });
  }
}
async function pkcs12Contents(data: Uint8Array, password: string) {
  const forge = await forgeLib();
  const p12 = await pkcs12Parse(data, password);
  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [];
  const keyBags = [
    ...(p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? []),
    ...(p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ?? []),
  ];
  return {
    certs: certBags.map((b) => ({
      der: unbin(forge.asn1.toDer(forge.pki.certificateToAsn1(b.cert!)).getBytes()),
      pem: forge.pki.certificateToPem(b.cert!),
      name: (b.attributes?.friendlyName?.[0] as string | undefined) ?? "",
    })),
    keys: keyBags.map((b) => ({
      key: b.key as import("node-forge").pki.rsa.PrivateKey,
      name: (b.attributes?.friendlyName?.[0] as string | undefined) ?? "",
    })),
  };
}
async function buildPkcs12(keyPem: string, certsPem: string, password: string, name: string, algorithm: string, passphrase: string) {
  const forge = await forgeLib();
  const certs = fromPemAll(certsPem)
    .filter((b) => /CERTIFICATE/.test(b.label))
    .map((b) => forge.pki.certificateFromPem(toPem("CERTIFICATE", b.der)));
  if (!certs.length) fail("badPem", { what: "certificate" });
  const key = keyPem.trim() ? await parsePrivate(keyPem, passphrase) : null;
  const asn = forge.pkcs12.toPkcs12Asn1(key, certs, password, {
    algorithm: algorithm as "aes256",
    friendlyName: name || "key",
    generateLocalKeyId: true,
  });
  return unbin(forge.asn1.toDer(asn).getBytes());
}
const keyToPkcs8Der = async (key: import("node-forge").pki.rsa.PrivateKey): Promise<Bytes> => {
  const forge = await forgeLib();
  return unbin(forge.asn1.toDer(forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(key))).getBytes());
};

/** SSH public key blob parser (RFC 4253 section 6.6). */
function parseSshPublic(line: string) {
  const m = /^\s*(ssh-rsa|ssh-ed25519|ecdsa-sha2-nistp(?:256|384|521)|sk-[a-z0-9@.-]+|ssh-dss)\s+([A-Za-z0-9+/=]+)\s*(.*)$/.exec(
    line.trim(),
  );
  if (!m) return fail("badFormat", { what: "SSH public key", reason: "expected '<type> <base64> [comment]'" });
  const blob = fromBase64(m[2], "ssh key");
  const dv = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  const fields: Bytes[] = [];
  for (let p = 0; p + 4 <= blob.length;) {
    const n = dv.getUint32(p);
    if (n > blob.length - p - 4) fail("badFormat", { what: "SSH public key", reason: "truncated blob" });
    fields.push(blob.slice(p + 4, p + 4 + n) as Bytes);
    p += 4 + n;
  }
  if (new TextDecoder().decode(fields[0]) !== m[1]) fail("badFormat", { what: "SSH public key", reason: "type does not match blob" });
  return { type: m[1], blob, fields, comment: m[3].trim() };
}
const stripZero = (b: Uint8Array) => (b[0] === 0 ? b.slice(1) : b);

export const CERT_TOOLS: Record<string, CTool> = {};
const decoder = (): CTool =>
  tool([PEMIN()], (o, ctx) => {
    const ders = certsFrom(textOf(o, ctx));
    if (ders.length > 20) fail("tooLarge", { limit: "20 certificates" });
    return { count: ders.length, certificates: ders.map((d) => describeCertificate(d)) };
  });
CERT_TOOLS["ssl-certificate-decoder"] = decoder();
CERT_TOOLS["x509-certificate-decoder"] = decoder();
CERT_TOOLS["x509-certificate-generator"] = tool(ISSUE_OPTS, async (o) => {
  const r = await issue(o);
  return {
    certificate: r.pem,
    privateKey: r.privateKeyPem,
    details: describeCertificate(r.der),
    note: "Self-signed RSA certificate generated in the browser (node-forge); the private key is shown once and never stored. Not trusted by browsers unless you install it.",
  };
});
CERT_TOOLS["self-signed-certificate-generator"] = tool(ISSUE_OPTS, async (o) => {
  const r = await issue(o);
  return {
    certificate: r.pem,
    privateKey: r.privateKeyPem,
    selfSigned: true,
    details: describeCertificate(r.der),
    note: "For development and testing only: browsers will warn. Use a public CA or an internal CA in production.",
  };
});
CERT_TOOLS["certificate-signing-request-generator"] = tool(
  [
    ...ISSUE_OPTS.filter((x) =>
      [
        "commonName",
        "organization",
        "organizationalUnit",
        "country",
        "state",
        "locality",
        "emailAddress",
        "subjectAltNames",
        "rsaBits",
        "hash",
      ].includes(x.name),
    ),
  ],
  async (o) => {
    const forge = await forgeLib();
    const pair = await generateRsa(Number(o.choice("rsaBits", ["2048", "3072", "4096"], "2048")));
    const key = forge.pki.privateKeyFromPem(pair.privatePkcs8);
    const csr = forge.pki.createCertificationRequest();
    csr.publicKey = forge.pki.rsa.setPublicKey(key.n, key.e);
    csr.setSubject(attrs(o));
    const alt = sanList(o.str("subjectAltNames", "") ?? "");
    if (alt.length) csr.setAttributes([{ name: "extensionRequest", extensions: [{ name: "subjectAltName", altNames: alt }] }]);
    csr.sign(key, forge.md[o.choice("hash", ["sha256", "sha384", "sha512"], "sha256")].create());
    return {
      csr: forge.pki.certificationRequestToPem(csr),
      privateKey: pair.privatePkcs8,
      verified: csr.verify(),
      note: "Send only the CSR to the certificate authority; keep the private key secret.",
    };
  },
);
/** Turns an ASN.1 parser exception into the tool's own "malformed input" error. */
const parsing = async <T>(what: string, run: () => T | Promise<T>): Promise<T> => {
  try {
    return await run();
  } catch (e) {
    if (e instanceof ClientToolError) throw e;
    return fail("badFormat", { what, reason: (e instanceof Error ? e.message : String(e)).slice(0, 200) });
  }
};
CERT_TOOLS["certificate-signing-request-decoder"] = tool([PEMIN()], (o, ctx) => {
  const der = pemOrDer(textOf(o, ctx), /CERTIFICATE REQUEST/)[0];
  return parsing("certificate signing request", () => describeCsr(der));
});
CERT_TOOLS["certificate-fingerprint-generator"] = tool([PEMIN(), sel("hash", ["sha256", "sha1", "md5"])], (o, ctx) => {
  const h = o.choice("hash", ["sha256", "sha1", "md5"], "sha256");
  return {
    algorithm: h.toUpperCase(),
    fingerprints: certsFrom(textOf(o, ctx)).map((d) => ({
      subject: describeCertificate(d).subject,
      hex: toHex((h === "sha256" ? sha256 : h === "sha1" ? sha1 : md5)(d)),
      colonSeparated: colon(toHex((h === "sha256" ? sha256 : h === "sha1" ? sha1 : md5)(d))),
    })),
    ...(h !== "sha256" ? { warning: "SHA-1 and MD5 fingerprints are legacy; browsers show SHA-256." } : {}),
  };
});
CERT_TOOLS["certificate-chain-validator"] = tool(
  [PEMIN("chain"), area("trustedRoots", false), bool("checkDates", true)],
  async (o, ctx) => {
    const forge = await forgeLib();
    const mk = (d: Uint8Array) => forge.pki.certificateFromPem(toPem("CERTIFICATE", d));
    const load = (t: string) => {
      const ders = certsFrom(t);
      return parsing("certificate", () => ders.map(mk));
    };
    const chain = await load(ctx.text || (o.str("chain", "", true) ?? ""));
    const roots = (o.str("trustedRoots", "") ?? "").trim() ? await load(o.str("trustedRoots", "") ?? "") : [];
    const now = new Date();
    const links = chain.map((c, i) => {
      const issuer =
        chain[i + 1] ??
        roots.find((r) => {
          try {
            return r.verify(c);
          } catch {
            return false;
          }
        }) ??
        (i === chain.length - 1 ? c : undefined);
      let signatureOk = false;
      try {
        signatureOk = issuer ? issuer.verify(c) : false;
      } catch {
        signatureOk = false;
      }
      return {
        index: i,
        subject: describeCertificate(unbin(forge.asn1.toDer(forge.pki.certificateToAsn1(c)).getBytes())).subject,
        issuedBy: issuer ? (issuer === c ? "itself (self-signed)" : "next certificate / trusted root") : "issuer not found",
        signatureOk,
        dateOk: now >= c.validity.notBefore && now <= c.validity.notAfter,
      };
    });
    const last = chain[chain.length - 1];
    const anchored = roots.length
      ? roots.some((r) => {
          try {
            return (
              r.verify(last) ||
              toHex(unbin(forge.asn1.toDer(forge.pki.certificateToAsn1(r)).getBytes())) ===
                toHex(unbin(forge.asn1.toDer(forge.pki.certificateToAsn1(last)).getBytes()))
            );
          } catch {
            return false;
          }
        })
      : null;
    const valid = links.every((l) => l.signatureOk && (!o.bool("checkDates", true) || l.dateOk)) && anchored !== false;
    return {
      valid,
      anchoredInTrustedRoots: anchored,
      links,
      note: "Checks signatures and validity dates only (no revocation, name or policy constraints). Without trusted roots the last certificate must be self-signed; that does not make it trusted.",
    };
  },
);
CERT_TOOLS["certificate-expiry-checker"] = tool([PEMIN(), num("warnDays", 30, 1, 365)], (o, ctx) => {
  const certs = certsFrom(textOf(o, ctx)).map((d) => describeCertificate(d));
  return {
    certificates: certs.map((c) => ({
      subject: c.subject,
      notAfter: c.notAfter,
      daysRemaining: c.daysRemaining,
      status: c.daysRemaining < 0 ? "expired" : c.daysRemaining <= o.int("warnDays", 30) ? "expires soon" : "ok",
    })),
  };
});
const matcher = (): CTool =>
  tool([PEMIN("first"), PEMIN("second"), pass("passphrase", false)], async (o) => {
    const pp = o.str("passphrase", "") ?? "";
    const [a, b] = [await spkiHex(o.str("first", "", true) ?? "", pp), await spkiHex(o.str("second", "", true) ?? "", pp)];
    return {
      match: a === b,
      publicKeyFingerprintFirst: colon(toHex(sha256(fromHex(a)))),
      publicKeyFingerprintSecond: colon(toHex(sha256(fromHex(b)))),
      note: "Compares the SubjectPublicKeyInfo derived from each input; no private value is shown.",
    };
  });
CERT_TOOLS["certificate-and-private-key-matcher"] = matcher();
CERT_TOOLS["public-and-private-key-matcher"] = matcher();
CERT_TOOLS["pem-key-viewer"] = tool([PEMIN(), pass("passphrase", false)], async (o, ctx) => ({
  blocks: await keyInfo(textOf(o, ctx), o.str("passphrase", "") ?? ""),
  note: "Private key material is never printed; only size, type and a fingerprint of the DER encoding.",
}));
CERT_TOOLS["der-key-viewer"] = tool([area(), sel("inputEncoding", ["base64", "hex"])], (o, ctx) => {
  const d = o.choice("inputEncoding", ["base64", "hex"], "base64") === "hex" ? fromHex(textOf(o, ctx)) : fromBase64(textOf(o, ctx));
  return { derBytes: d.length, fingerprintSha256: colon(toHex(sha256(d))), asn1: dumpAsn1(d) };
});
const converter = (def: string): CTool =>
  tool([PEMIN(), sel("direction", ["pkcs8-to-pkcs1", "pkcs1-to-pkcs8"], def), pass("passphrase", false)], async (o, ctx) => {
    const forge = await forgeLib();
    const t = textOf(o, ctx);
    const key = await parsePrivate(t, o.str("passphrase", "") ?? "");
    const to8 = o.choice("direction", ["pkcs8-to-pkcs1", "pkcs1-to-pkcs8"], def) === "pkcs1-to-pkcs8";
    const isEc = /EC PRIVATE KEY/.test(t);
    void isEc;
    return {
      output: to8
        ? forge.pki.privateKeyInfoToPem(forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(key)))
        : forge.pki.privateKeyToPem(key),
      format: to8 ? "PKCS#8 (BEGIN PRIVATE KEY)" : "PKCS#1 (BEGIN RSA PRIVATE KEY)",
      note: "RSA keys only. The same key in a different wrapper: nothing is re-encrypted.",
    };
  });
CERT_TOOLS["pkcs1-key-converter"] = converter("pkcs8-to-pkcs1");
CERT_TOOLS["pkcs8-key-converter"] = converter("pkcs1-to-pkcs8");
CERT_TOOLS["pkcs12-viewer"] = tool([area("input"), pass("password", false)], async (o, ctx) => {
  const c = await pkcs12Contents(binaryIn(textOf(o, ctx)), o.str("password", "") ?? "");
  return {
    certificates: c.certs.map((x) => ({ friendlyName: x.name, ...describeCertificate(x.der) })),
    privateKeys: c.keys.map((k) => ({ friendlyName: k.name, type: "RSA", bits: k.key.n.bitLength() })),
    note: "Private key values are not shown here; use PKCS#12 to PEM to export them deliberately.",
  };
});
const toPkcs12 = (): CTool =>
  tool(
    [
      area("privateKey", false),
      area("certificates"),
      pass("keyPassphrase", false),
      pass("password", true),
      { name: "friendlyName", type: "text", default: "mykey" },
      sel("encryption", ["aes256", "3des"]),
    ],
    async (o) => {
      const out = await buildPkcs12(
        o.str("privateKey", "") ?? "",
        o.str("certificates", "", true) ?? "",
        o.str("password", "", true) ?? "",
        o.str("friendlyName", "") ?? "",
        o.choice("encryption", ["aes256", "3des"], "aes256"),
        o.str("keyPassphrase", "") ?? "",
      );
      return asFile("bundle.p12", out, {
        format: "PKCS#12",
        encryption: o.choice("encryption", ["aes256", "3des"], "aes256"),
        note: "Use aes256 for modern tools; 3des only for old Java / Windows importers. The password protects the key and file.",
      });
    },
  );
CERT_TOOLS["pkcs12-generator"] = toPkcs12();
CERT_TOOLS["pem-to-pkcs12-converter"] = toPkcs12();
CERT_TOOLS["pkcs12-to-pem-converter"] = tool([area("input"), pass("password", false), bool("includePrivateKey", true)], async (o, ctx) => {
  const forge = await forgeLib();
  const c = await pkcs12Contents(binaryIn(textOf(o, ctx)), o.str("password", "") ?? "");
  return {
    certificates: c.certs.map((x) => x.pem),
    privateKeys: o.bool("includePrivateKey", true)
      ? c.keys.map((k) => forge.pki.privateKeyInfoToPem(forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(k.key))))
      : [],
    warning: "The exported private key is unencrypted PKCS#8: store it with restricted permissions.",
  };
});
CERT_TOOLS["pem-to-der-converter"] = tool([PEMIN(), sel("outputEncoding", ["base64", "hex"])], (o, ctx) => {
  const blocks = fromPemAll(textOf(o, ctx));
  if (!blocks.length) fail("badPem", { what: "PEM" });
  return {
    blocks: blocks.map((b) => ({
      label: b.label,
      derBytes: b.der.length,
      der: o.choice("outputEncoding", ["base64", "hex"], "base64") === "hex" ? toHex(b.der) : toBase64(b.der),
    })),
  };
});
CERT_TOOLS["der-to-pem-converter"] = tool(
  [
    area(),
    sel("inputEncoding", ["base64", "hex"]),
    sel("label", [
      "CERTIFICATE",
      "PUBLIC KEY",
      "PRIVATE KEY",
      "RSA PRIVATE KEY",
      "RSA PUBLIC KEY",
      "EC PRIVATE KEY",
      "CERTIFICATE REQUEST",
    ]),
  ],
  (o, ctx) => {
    const d = o.choice("inputEncoding", ["base64", "hex"], "base64") === "hex" ? fromHex(textOf(o, ctx)) : fromBase64(textOf(o, ctx));
    parseDer(d);
    return { pem: toPem(o.choice("label", ["CERTIFICATE"], "CERTIFICATE"), d), derBytes: d.length };
  },
);
CERT_TOOLS["jks-keystore-viewer"] = tool([area("input"), pass("password", false)], async (o, ctx) => {
  const pw = o.str("password", "") ?? "";
  const r = parseJks(binaryIn(textOf(o, ctx)), pw || undefined);
  return {
    entries: r.entries.map((e) => ({
      alias: e.alias,
      type: e.type,
      created: new Date(e.created).toISOString(),
      chainLength: e.certs.length,
      certificates: e.certs.map((c) => {
        try {
          const d = describeCertificate(c);
          return { subject: d.subject, notAfter: d.notAfter, sha256: d.fingerprints.sha256 };
        } catch {
          return { subject: "(unparseable)" };
        }
      }),
    })),
    integrityVerified: r.integrityOk,
    note: pw ? undefined : "Enter the store password to verify the integrity digest.",
    legacy: "JKS is a legacy Java format; Java 9+ defaults to PKCS#12.",
  };
});
CERT_TOOLS["jks-keystore-generator"] = tool(
  [
    area("certificates"),
    area("privateKey", false),
    pass("keyPassphrase", false),
    pass("password", true),
    { name: "alias", type: "text", default: "mykey" },
  ],
  async (o) => {
    const forge = await forgeLib();
    const certs = fromPemAll(o.str("certificates", "", true) ?? "")
      .filter((b) => /CERTIFICATE/.test(b.label))
      .map((b) => b.der as Bytes);
    if (!certs.length) fail("badPem", { what: "certificate" });
    const pw = o.str("password", "", true) ?? "";
    const entries: JksEntry[] = [];
    const kp = (o.str("privateKey", "") ?? "").trim();
    if (kp) {
      const key = await parsePrivate(kp, o.str("keyPassphrase", "") ?? "");
      entries.push({
        alias: o.str("alias", "mykey") ?? "mykey",
        type: "privateKey",
        created: Date.now(),
        certs,
        protectedKey: jksProtect(await keyToPkcs8Der(key), pw, randomBytes(20)),
      });
    } else
      certs.forEach((c, i) =>
        entries.push({
          alias: `${o.str("alias", "cert") ?? "cert"}${certs.length > 1 ? "-" + (i + 1) : ""}`,
          type: "trustedCert",
          created: Date.now(),
          certs: [c],
        }),
      );
    void forge;
    return asFile("keystore.jks", buildJks(entries, pw), {
      format: "JKS (legacy)",
      entries: entries.length,
      note: "Legacy Sun JKS: weak SHA-1 based protection. Prefer PKCS#12 and keytool -importkeystore for production.",
    });
  },
);
CERT_TOOLS["jks-to-pkcs12-converter"] = tool([area("input"), pass("jksPassword", true), pass("p12Password", true)], async (o, ctx) => {
  const jp = o.str("jksPassword", "", true) ?? "";
  const r = parseJks(binaryIn(textOf(o, ctx)), jp);
  if (r.integrityOk === false) fail("authFailed");
  const forge = await forgeLib();
  const pk = r.entries.find((e) => e.type === "privateKey");
  const certsPem = r.entries
    .flatMap((e) => e.certs)
    .map((c) => toPem("CERTIFICATE", c))
    .join("");
  let keyPem = "";
  if (pk) keyPem = forge.pki.privateKeyInfoToPem(forge.asn1.fromDer(bin(jksUnprotect(pk.protectedKey!, jp))));
  const out = await buildPkcs12(keyPem, certsPem, o.str("p12Password", "", true) ?? "", pk?.alias ?? "", "aes256", "");
  return asFile("keystore.p12", out, { converted: r.entries.length, limit: "RSA keys only; one private key is carried over (the first)." });
});
CERT_TOOLS["pkcs12-to-jks-converter"] = tool([area("input"), pass("p12Password", true), pass("jksPassword", true)], async (o, ctx) => {
  const c = await pkcs12Contents(binaryIn(textOf(o, ctx)), o.str("p12Password", "", true) ?? "");
  const jp = o.str("jksPassword", "", true) ?? "";
  const entries: JksEntry[] = c.keys.length
    ? [
        {
          alias: c.keys[0].name || "mykey",
          type: "privateKey",
          created: Date.now(),
          certs: c.certs.map((x) => x.der),
          protectedKey: jksProtect(await keyToPkcs8Der(c.keys[0].key), jp, randomBytes(20)),
        },
      ]
    : c.certs.map((x, i) => ({ alias: x.name || `cert-${i + 1}`, type: "trustedCert" as const, created: Date.now(), certs: [x.der] }));
  return asFile("keystore.jks", buildJks(entries, jp), { converted: entries.length, legacy: "JKS is a legacy format." });
});
CERT_TOOLS["ssh-public-key-viewer"] = tool([area("key")], (o, ctx) => {
  const k = parseSshPublic(textOf(o, ctx, "key"));
  const base = {
    type: k.type,
    comment: k.comment,
    blobBytes: k.blob.length,
    fingerprintSha256: "SHA256:" + toBase64(sha256(k.blob)).replace(/=+$/, ""),
    fingerprintMd5: colon(toHex(md5(k.blob))),
  };
  if (k.type === "ssh-rsa") {
    const n = stripZero(k.fields[2]);
    return {
      ...base,
      bits: n.length * 8 - Math.clz32(n[0]) + 24,
      exponent: Number(BigInt("0x" + toHex(k.fields[1]))),
      ...(n.length * 8 < 2048 ? { warning: "RSA key shorter than 2048 bits." } : {}),
    };
  }
  if (k.type === "ssh-ed25519") return { ...base, bits: 256, keyHex: toHex(k.fields[1]) };
  if (k.type === "ssh-dss") return { ...base, warning: "DSA keys are disabled in OpenSSH 7.0+." };
  return { ...base, curve: new TextDecoder().decode(k.fields[1]) };
});
CERT_TOOLS["ssh-key-format-converter"] = tool([area("key"), sel("direction", ["ssh-to-pem", "pem-to-ssh"])], async (o, ctx) => {
  const t = textOf(o, ctx, "key");
  if (o.choice("direction", ["ssh-to-pem", "pem-to-ssh"], "ssh-to-pem") === "ssh-to-pem") {
    const k = parseSshPublic(t);
    if (k.type === "ssh-ed25519") return { pem: toPem("PUBLIC KEY", toSpki({ curve: CURVES.ed25519, pub: k.fields[1] })), type: k.type };
    if (k.type === "ssh-rsa")
      return {
        pem: toPem(
          "PUBLIC KEY",
          seq(seq(oid("1.2.840.113549.1.1.1"), Uint8Array.of(5, 0)), bitStr(seq(intDer(k.fields[2]), intDer(k.fields[1])))),
        ),
        type: k.type,
      };
    return fail("unsupported", { what: k.type });
  }
  const sshStr = (b: Uint8Array) =>
    concat(Uint8Array.of(b.length >>> 24, (b.length >>> 16) & 255, (b.length >>> 8) & 255, b.length & 255), b);
  const mp = (b: Uint8Array) => sshStr(b[0] & 0x80 ? concat(Uint8Array.of(0), b) : b);
  try {
    const pems = await rsaPublicPems(t);
    const forge = await forgeLib();
    const pk = forge.pki.publicKeyFromPem(pems.spki) as import("node-forge").pki.rsa.PublicKey;
    const hex = (v: { toString(r: number): string }) => {
      const h = v.toString(16);
      return fromHex(h.length % 2 ? "0" + h : h);
    };
    return { ssh: `ssh-rsa ${toBase64(concat(sshStr(utf8("ssh-rsa")), mp(hex(pk.e)), mp(hex(pk.n))))}`, type: "ssh-rsa" };
  } catch {
    const k = importKey(t);
    if (k.curve.id !== "ed25519") fail("unsupported", { what: k.curve.id });
    return { ssh: `ssh-ed25519 ${toBase64(concat(sshStr(utf8("ssh-ed25519")), sshStr(k.pub)))}`, type: "ssh-ed25519" };
  }
});
const pkcs8Protect = async (pem: string, pw: string, count = 210000): Promise<string> => {
  const forge = await forgeLib();
  const b = fromPemAll(pem)[0];
  if (!b || /ENCRYPTED/.test(b.label)) fail("badPem", { what: "unencrypted private key" });
  let der: Uint8Array = b.der;
  if (b.label === "RSA PRIVATE KEY") der = unbin(forge.asn1.toDer(forge.pki.wrapRsaPrivateKey(forge.asn1.fromDer(bin(b.der)))).getBytes());
  else if (b.label !== "PRIVATE KEY") fail("unsupported", { what: b.label });
  return forge.pki.encryptedPrivateKeyToPem(
    forge.pki.encryptPrivateKeyInfo(forge.asn1.fromDer(bin(der)), pw, { algorithm: "aes256", count, prfAlgorithm: "sha256" }),
  );
};
const pkcs8Unprotect = async (pem: string, pw: string): Promise<string> => {
  const forge = await forgeLib();
  const b = fromPemAll(pem)[0];
  if (!b || b.label !== "ENCRYPTED PRIVATE KEY") fail("badPem", { what: "ENCRYPTED PRIVATE KEY" });
  const info = forge.pki.decryptPrivateKeyInfo(forge.asn1.fromDer(bin(b.der)), pw);
  if (!info) return fail("authFailed");
  return toPem("PRIVATE KEY", unbin(forge.asn1.toDer(info).getBytes()));
};
CERT_TOOLS["private-key-encryption-decryption"] = tool(
  [sel("operation", ["encrypt", "decrypt"]), area("key"), pass("passphrase", true)],
  async (o, ctx) => {
    const pw = o.str("passphrase", "", true) ?? "";
    if (pw.length < 8 && o.choice("operation", ["encrypt", "decrypt"], "encrypt") === "encrypt")
      fail("weakParam", { what: "passphrase", reason: "use at least 8 characters (12+ recommended)" });
    return o.choice("operation", ["encrypt", "decrypt"], "encrypt") === "encrypt"
      ? {
          key: await pkcs8Protect(textOf(o, ctx, "key"), pw),
          format: "PKCS#8 EncryptedPrivateKeyInfo, PBES2 (PBKDF2-HMAC-SHA256 210,000 iterations, AES-256-CBC)",
        }
      : { key: await pkcs8Unprotect(textOf(o, ctx, "key"), pw), warning: "The output key is unencrypted." };
  },
);
CERT_TOOLS["private-key-passphrase-changer"] = tool(
  [area("key"), pass("oldPassphrase", true), pass("newPassphrase", true)],
  async (o, ctx) => {
    const pw = o.str("newPassphrase", "", true) ?? "";
    if (pw.length < 8) fail("weakParam", { what: "passphrase", reason: "use at least 8 characters (12+ recommended)" });
    const t = textOf(o, ctx, "key");
    const plain = /ENCRYPTED/.test(t) ? await pkcs8Unprotect(t, o.str("oldPassphrase", "", true) ?? "") : t;
    return { key: await pkcs8Protect(plain, pw), format: "PKCS#8 EncryptedPrivateKeyInfo, PBES2 (PBKDF2-HMAC-SHA256, AES-256-CBC)" };
  },
);
void concat;
void utf8;
