/* Key, secret and random generators plus SSH / GPG key pairs, fingerprints, recovery codes and a randomness analyzer. Everything uses crypto.getRandomValues; nothing is stored or logged. */
import { md5 } from "@noble/hashes/legacy.js";
import { sha256, sha512 } from "@noble/hashes/sha2.js";
import { WORDS } from "../algos/wordlist";
import { base32Encode } from "../algos/otp";
import { generateRsa } from "../algos/rsa";
import { fromPemAll } from "../algos/der";
import { generate } from "../algos/keys";
import {
  concat,
  formatBytes,
  fromBase64,
  fromHex,
  randomBytes,
  randomInt,
  toBase64,
  toBase64Url,
  toHex,
  utf8,
  type Bytes,
  type OutEnc,
} from "../core/bytes";
import { fail } from "../core/errors";
import { area, bool, inputEnc, num, outputEnc, pass, sel, text, tool, bytesIn, type CTool } from "../core/spec";

const KEYFMT = ["hex", "base64", "base64url", "HEX"] as const;
const keyFmt = sel("format", KEYFMT);
const fmt = (b: Uint8Array, f: string) => formatBytes(b, (f === "HEX" ? "HEX" : f) as OutEnc);
const genBytes = (n: number, count: number, f: string) => Array.from({ length: count }, () => fmt(randomBytes(n), f));
const CHARSETS: Record<string, string> = {
  alphanumeric: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
  letters: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
  digits: "0123456789",
  hex: "0123456789abcdef",
  base32: "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567",
  "url-safe": "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_",
  symbols: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()-_=+[]{};:,.?",
  unambiguous: "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789",
};
const randString = (len: number, set: string) => Array.from({ length: len }, () => set[randomInt(set.length)]).join("");
const entropyBits = (len: number, setSize: number) => Math.round(len * Math.log2(setSize) * 10) / 10;
const NOTE = "Generated with the browser CSPRNG (crypto.getRandomValues); shown once, never stored or logged.";

const simple = (n: number, label: string, min = 16, max = 128): CTool =>
  tool([num("bytes", n, min, max), num("count", 1, 1, 50), keyFmt], (o) => ({
    purpose: label,
    bits: o.int("bytes", n, min, max) * 8,
    values: genBytes(o.int("bytes", n, min, max), o.int("count", 1, 1, 50), o.choice("format", KEYFMT, "hex")),
    note: NOTE,
  }));

const uint32 = (n: number) => n >>> 0;
const sshString = (b: Uint8Array) =>
  concat(new Uint8Array([uint32(b.length) >>> 24, (b.length >>> 16) & 255, (b.length >>> 8) & 255, b.length & 255]), b);
const u32 = (n: number) => new Uint8Array([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const mpint = (b: Uint8Array) => {
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) i++;
  const t = b.slice(i);
  return sshString(t[0] & 0x80 ? concat(Uint8Array.of(0), t) : t);
};
const wrap = (label: string, b: Uint8Array) =>
  `-----BEGIN ${label}-----\n${(toBase64(b).match(/.{1,70}/g) ?? []).join("\n")}\n-----END ${label}-----\n`;

/** OpenSSH public key line + unencrypted openssh-key-v1 private key for Ed25519. */
export function sshEd25519(comment: string): { publicKey: string; privateKey: string; fingerprint: string } {
  const k = generate("ed25519");
  const pubBlob = concat(sshString(utf8("ssh-ed25519")), sshString(k.pub));
  const check = randomBytes(4);
  let priv = concat(
    check,
    check,
    sshString(utf8("ssh-ed25519")),
    sshString(k.pub),
    sshString(concat(k.priv!, k.pub)),
    sshString(utf8(comment)),
  );
  const padN = (8 - (priv.length % 8)) % 8;
  priv = concat(
    priv,
    Uint8Array.from({ length: padN }, (_, i) => i + 1),
  );
  const blob = concat(
    utf8("openssh-key-v1\0"),
    sshString(utf8("none")),
    sshString(utf8("none")),
    sshString(new Uint8Array()),
    u32(1),
    sshString(pubBlob),
    sshString(priv),
  );
  return {
    publicKey: `ssh-ed25519 ${toBase64(pubBlob)} ${comment}`.trim(),
    privateKey: wrap("OPENSSH PRIVATE KEY", blob),
    fingerprint: "SHA256:" + toBase64(sha256(pubBlob)).replace(/=+$/, ""),
  };
}

/** Parses an "ssh-rsa/ed25519 AAAA..." line, a PEM public key or private key and returns the DER bytes plus labels. */
function keyMaterial(input: string): { der: Uint8Array; kind: string } {
  const t = input.trim();
  const ssh = /^(ssh-[a-z0-9]+|ecdsa-sha2-[a-z0-9]+)\s+([A-Za-z0-9+/=]+)/.exec(t);
  if (ssh) return { der: fromBase64(ssh[2], "ssh key"), kind: `OpenSSH ${ssh[1]} blob` };
  const pem = fromPemAll(t)[0];
  if (pem) return { der: pem.der, kind: `PEM ${pem.label} (DER)` };
  const hexish = t.replace(/\s/g, "");
  if (/^[0-9a-fA-F]+$/.test(hexish) && hexish.length % 2 === 0) return { der: fromHex(hexish), kind: "hex bytes" };
  return { der: fromBase64(t, "key"), kind: "Base64 bytes" };
}
const colon = (h: string) => h.match(/../g)!.join(":");

export const KEYGEN_TOOLS: Record<string, CTool> = {
  "encryption-key-generator": tool([sel("keySize", ["256", "128", "192", "512"]), keyFmt], (o) => ({
    bits: Number(o.choice("keySize", ["128", "192", "256", "512"], "256")),
    key: fmt(randomBytes(Number(o.choice("keySize", ["128", "192", "256", "512"], "256")) / 8), o.choice("format", KEYFMT, "hex")),
    note: NOTE,
  })),
  "aes-key-generator": tool([sel("keySize", ["256", "192", "128"]), keyFmt, num("count", 1, 1, 20)], (o) => ({
    algorithm: `AES-${o.choice("keySize", ["128", "192", "256"], "256")}`,
    keys: genBytes(
      Number(o.choice("keySize", ["128", "192", "256"], "256")) / 8,
      o.int("count", 1, 1, 20),
      o.choice("format", KEYFMT, "hex"),
    ),
    note: NOTE,
  })),
  "hmac-secret-generator": tool([sel("hash", ["sha256", "sha384", "sha512", "sha1"]), keyFmt], (o) => {
    const h = o.choice("hash", ["sha256", "sha384", "sha512", "sha1"], "sha256");
    const n = { sha1: 20, sha256: 32, sha384: 48, sha512: 64 }[h];
    return {
      algorithm: `HMAC-${h.toUpperCase()}`,
      bytes: n,
      secret: fmt(randomBytes(n), o.choice("format", KEYFMT, "hex")),
      note: `Key length equals the hash output size (RFC 2104 recommendation). ${NOTE}`,
    };
  }),
  "api-key-generator": tool(
    [
      { name: "prefix", type: "text", default: "sk_live" },
      num("bytes", 24, 16, 64),
      sel("encoding", ["base62", "base64url", "hex"]),
      num("count", 1, 1, 20),
    ],
    (o) => {
      const e = o.choice("encoding", ["base62", "base64url", "hex"], "base62");
      const n = o.int("bytes", 24, 16, 64);
      const mk = () =>
        e === "hex"
          ? toHex(randomBytes(n))
          : e === "base64url"
            ? toBase64Url(randomBytes(n))
            : randString(Math.ceil((n * 8) / 5.954), CHARSETS.alphanumeric);
      const p = o.str("prefix", "") ?? "";
      return {
        keys: Array.from({ length: o.int("count", 1, 1, 20) }, () => (p ? `${p}_${mk()}` : mk())),
        entropyBits: n * 8,
        note: `Store only a hash of the key server-side; show it to the owner once. ${NOTE}`,
      };
    },
  ),
  "secure-token-generator": tool(
    [num("bytes", 32, 16, 128), sel("format", ["base64url", "hex", "base64", "base32"]), num("count", 1, 1, 50)],
    (o) => {
      const f = o.choice("format", ["base64url", "hex", "base64", "base32"], "base64url");
      return {
        tokens: Array.from({ length: o.int("count", 1, 1, 50) }, () => {
          const b = randomBytes(o.int("bytes", 32, 16, 128));
          return f === "base32" ? base32Encode(b) : fmt(b, f);
        }),
        entropyBits: o.int("bytes", 32, 16, 128) * 8,
        note: NOTE,
      };
    },
  ),
  "secure-random-string-generator": tool(
    [num("length", 32, 1, 1024), sel("charset", Object.keys(CHARSETS)), { name: "customCharset", type: "text" }, num("count", 1, 1, 50)],
    (o) => {
      const set =
        (o.str("customCharset", "") ?? "")
          ? [...new Set([...(o.str("customCharset", "") ?? "")])].join("")
          : CHARSETS[o.choice("charset", Object.keys(CHARSETS), "alphanumeric")];
      if (set.length < 2) fail("badLength", { field: "charset", expected: ">= 2 characters", got: set.length });
      return {
        strings: Array.from({ length: o.int("count", 1, 1, 50) }, () => randString(o.int("length", 32, 1, 1024), set)),
        charsetSize: set.length,
        entropyBits: entropyBits(o.int("length", 32, 1, 1024), set.length),
        method: "rejection sampling (no modulo bias)",
        note: NOTE,
      };
    },
  ),
  "secure-random-number-generator": tool(
    [num("min", 0, -2147483648, 2147483647), num("max", 100, -2147483648, 2147483647), num("count", 1, 1, 1000), bool("unique", false)],
    (o) => {
      const lo = o.int("min", 0);
      const hi = o.int("max", 100);
      if (hi < lo) fail("badNumber", { field: "max", min: lo, max: 2147483647 });
      const span = hi - lo + 1;
      const count = o.int("count", 1, 1, 1000);
      if (o.bool("unique") && count > span) fail("badNumber", { field: "count", min: 1, max: span });
      const out: number[] = [];
      const seen = new Set<number>();
      while (out.length < count) {
        const v = lo + randomInt(span);
        if (o.bool("unique") && seen.has(v)) continue;
        seen.add(v);
        out.push(v);
      }
      return { numbers: out, range: [lo, hi], method: "uniform integers by rejection sampling (no modulo bias)" };
    },
  ),
  "secure-random-bytes-generator": tool([num("bytes", 32, 1, 65536), keyFmt], (o) => ({
    bytes: o.int("bytes", 32, 1, 65536),
    value: fmt(randomBytes(o.int("bytes", 32, 1, 65536)), o.choice("format", KEYFMT, "hex")),
    source: "crypto.getRandomValues",
  })),
  "passphrase-generator": tool(
    [
      num("words", 6, 3, 16),
      { name: "separator", type: "text", default: "-" },
      bool("capitalize", false),
      bool("addNumber", false),
      num("count", 1, 1, 20),
    ],
    (o) => {
      const n = o.int("words", 6, 3, 16);
      const make = () => {
        const w = Array.from({ length: n }, () => {
          const x = WORDS[randomInt(WORDS.length)];
          return o.bool("capitalize") ? x[0].toUpperCase() + x.slice(1) : x;
        });
        if (o.bool("addNumber")) w.push(String(randomInt(100)));
        return w.join(o.str("separator", "-") ?? "-");
      };
      return {
        passphrases: Array.from({ length: o.int("count", 1, 1, 20) }, make),
        wordlistSize: WORDS.length,
        entropyBits: Math.round((n * Math.log2(WORDS.length) + (o.bool("addNumber") ? Math.log2(100) : 0)) * 10) / 10,
        note: "Built-in list of 256 words (8 bits per word); use 6+ words. Not a replacement for a password manager.",
      };
    },
  ),
  "initialization-vector-generator": tool([sel("size", ["16", "12", "8", "24", "32"]), keyFmt, num("count", 1, 1, 50)], (o) => ({
    ivBytes: Number(o.choice("size", ["8", "12", "16", "24", "32"], "16")),
    ivs: genBytes(
      Number(o.choice("size", ["8", "12", "16", "24", "32"], "16")),
      o.int("count", 1, 1, 50),
      o.choice("format", KEYFMT, "hex"),
    ),
    rules:
      "CBC: 16 random bytes, never reused predictably. CTR/GCM: use a nonce (see Nonce Generator). 16 bytes for AES-CBC / CTR, 8 for 3DES / Blowfish.",
  })),
  "nonce-generator": tool(
    [
      sel("algorithm", ["aes-gcm-96", "chacha20-poly1305", "xchacha20-poly1305", "aes-ccm-96", "aes-ctr-128", "custom"]),
      num("customBytes", 12, 4, 64),
      keyFmt,
      num("count", 1, 1, 50),
    ],
    (o) => {
      const a = o.choice(
        "algorithm",
        ["aes-gcm-96", "chacha20-poly1305", "xchacha20-poly1305", "aes-ccm-96", "aes-ctr-128", "custom"],
        "aes-gcm-96",
      );
      const n = {
        "aes-gcm-96": 12,
        "chacha20-poly1305": 12,
        "xchacha20-poly1305": 24,
        "aes-ccm-96": 12,
        "aes-ctr-128": 16,
        custom: o.int("customBytes", 12, 4, 64),
      }[a];
      return {
        algorithm: a,
        nonceBytes: n,
        nonces: genBytes(n, o.int("count", 1, 1, 50), o.choice("format", KEYFMT, "hex")),
        warning:
          n <= 12
            ? "A random 96-bit nonce is safe for about 2^32 messages per key; beyond that use a counter or XChaCha20 (192-bit nonce). Never reuse a nonce with the same key."
            : undefined,
      };
    },
  ),
  "session-secret-generator": simple(48, "session / cookie signing secret", 32, 128),
  "csrf-token-generator": tool([num("bytes", 32, 16, 64), sel("format", ["base64url", "hex"]), num("count", 1, 1, 20)], (o) => ({
    tokens: genBytes(o.int("bytes", 32, 16, 64), o.int("count", 1, 1, 20), o.choice("format", ["base64url", "hex"], "base64url")),
    usage: "Bind the token to the session (double-submit cookie or server-side store) and compare in constant time.",
    note: NOTE,
  })),
  "webhook-secret-generator": tool(
    [{ name: "prefix", type: "text", default: "whsec_" }, num("bytes", 32, 24, 64), sel("format", ["base64", "hex"])],
    (o) => ({
      secret: `${o.str("prefix", "") ?? ""}${fmt(randomBytes(o.int("bytes", 32, 24, 64)), o.choice("format", ["base64", "hex"], "base64"))}`,
      usage: "Sign each delivery with HMAC-SHA256 over timestamp + body; verify with constant-time comparison and reject old timestamps.",
      note: NOTE,
    }),
  ),
  "ssh-key-pair-generator": tool(
    [sel("type", ["ed25519", "rsa-3072", "rsa-4096"]), { name: "comment", type: "text", default: "user@host" }],
    async (o) => {
      const t = o.choice("type", ["ed25519", "rsa-3072", "rsa-4096"], "ed25519");
      const comment = o.str("comment", "user@host") ?? "";
      if (t === "ed25519")
        return {
          ...sshEd25519(comment),
          note: "OpenSSH format (openssh-key-v1), unencrypted: protect the file (chmod 600) and add a passphrase with `ssh-keygen -p`. Shown once; never stored.",
        };
      const pair = await generateRsa(t === "rsa-3072" ? 3072 : 4096);
      const forge = (await import("node-forge")).default;
      const key = forge.pki.privateKeyFromPem(pair.privatePkcs1);
      const bin = (bi: { toString(r: number): string }) => fromHex(bi.toString(16).length % 2 ? "0" + bi.toString(16) : bi.toString(16));
      const blob = concat(sshString(utf8("ssh-rsa")), mpint(bin(key.e)), mpint(bin(key.n)));
      return {
        publicKey: `ssh-rsa ${toBase64(blob)} ${comment}`.trim(),
        privateKey: pair.privatePkcs1,
        fingerprint: "SHA256:" + toBase64(sha256(blob)).replace(/=+$/, ""),
        note: "Private key is PEM PKCS#1 (accepted by OpenSSH). Prefer Ed25519 for new keys.",
      };
    },
  ),
  "gpg-key-pair-generator": tool(
    [
      { name: "name", type: "text", required: true, default: "Alice Example" },
      { name: "email", type: "text", required: true, default: "alice@example.com" },
      sel("algorithm", ["curve25519", "p256", "rsa-4096"]),
      pass("passphrase", false),
      num("expiresDays", 730, 0, 3650),
    ],
    async (o) => {
      const pgp = await import("openpgp");
      const a = o.choice("algorithm", ["curve25519", "p256", "rsa-4096"], "curve25519");
      const pw = o.str("passphrase", "") ?? "";
      const common = {
        userIDs: [{ name: o.str("name", "", true) ?? "", email: o.str("email", "", true) ?? "" }],
        ...(pw ? { passphrase: pw } : {}),
        keyExpirationTime: o.int("expiresDays", 730) * 86400,
        format: "armored" as const,
      };
      const { privateKey, publicKey, revocationCertificate } = await (a === "rsa-4096"
        ? pgp.generateKey({ ...common, type: "rsa", rsaBits: 4096 })
        : pgp.generateKey({ ...common, type: "ecc", curve: a === "p256" ? "nistP256" : "curve25519Legacy" }));
      return {
        publicKey,
        privateKey,
        revocationCertificate,
        passphraseProtected: Boolean(pw),
        note: "Generated with OpenPGP.js in the browser; store the revocation certificate offline. Nothing is stored or uploaded.",
      };
    },
  ),
  "key-fingerprint-generator": tool([area("key"), sel("hash", ["sha256", "sha512", "md5"])], (o, ctx) => {
    const m = keyMaterial(ctx.text || (o.str("key", "", true) ?? ""));
    const h = o.choice("hash", ["sha256", "sha512", "md5"], "sha256");
    const d = h === "sha256" ? sha256(m.der) : h === "sha512" ? sha512(m.der) : md5(m.der);
    return {
      input: m.kind,
      bytes: m.der.length,
      algorithm: h.toUpperCase(),
      hex: toHex(d),
      colonSeparated: colon(toHex(d)),
      base64: toBase64(d),
      ...(h === "md5" ? { warning: "MD5 fingerprints are legacy (old OpenSSH / TLS tooling only)." } : {}),
    };
  }),
  "public-key-fingerprint-generator": tool([area("publicKey")], (o, ctx) => {
    const m = keyMaterial(ctx.text || (o.str("publicKey", "", true) ?? ""));
    const s = sha256(m.der);
    return {
      input: m.kind,
      sshStyleSha256: "SHA256:" + toBase64(s).replace(/=+$/, ""),
      sha256Hex: colon(toHex(s)),
      legacyMd5: colon(toHex(md5(m.der))),
      note: "SSH fingerprints hash the OpenSSH public-key blob; SPKI fingerprints hash the DER SubjectPublicKeyInfo.",
    };
  }),
  "recovery-code-generator": tool(
    [num("count", 10, 1, 50), num("groups", 2, 1, 4), num("groupLength", 5, 3, 8), sel("charset", ["unambiguous", "digits", "base32"])],
    (o) => {
      const set =
        o.choice("charset", ["unambiguous", "digits", "base32"], "unambiguous") === "digits"
          ? CHARSETS.digits
          : o.choice("charset", ["unambiguous", "digits", "base32"], "unambiguous") === "base32"
            ? CHARSETS.base32
            : "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      const len = o.int("groups", 2, 1, 4) * o.int("groupLength", 5, 3, 8);
      return {
        codes: Array.from({ length: o.int("count", 10, 1, 50) }, () =>
          Array.from({ length: o.int("groups", 2, 1, 4) }, () => randString(o.int("groupLength", 5, 3, 8), set)).join("-"),
        ),
        entropyBitsPerCode: entropyBits(len, set.length),
        usage: "Store only a hash of each code, mark it used after one login, show them to the user once.",
        note: NOTE,
      };
    },
  ),
  "cryptographic-randomness-analyzer": tool([area(), sel("inputEncoding", ["hex", "base64", "utf8"], "hex")], (o, ctx) => {
    const d = bytesIn(o, ctx);
    if (d.length < 32) fail("badLength", { field: "sample", expected: ">= 32", got: d.length });
    const n = d.length;
    const freq = new Array<number>(256).fill(0);
    let ones = 0;
    for (const b of d) {
      freq[b]++;
      for (let i = 0; i < 8; i++) ones += (b >> i) & 1;
    }
    const entropy = -freq.filter(Boolean).reduce((s, c) => s + (c / n) * Math.log2(c / n), 0);
    const exp = n / 256;
    const chi = freq.reduce((s, c) => s + (c - exp) ** 2 / exp, 0);
    const bits = n * 8;
    const mono = Math.abs(ones - bits / 2) / Math.sqrt(bits / 4);
    let runs = 1;
    let prev = d[0] & 1;
    for (const b of d)
      for (let i = 0; i < 8; i++) {
        const x = (b >> i) & 1;
        if (x !== prev) runs++;
        prev = x;
      }
    const pi = ones / bits;
    const runsZ = Math.abs(runs - (2 * bits * pi * (1 - pi) + 1)) / (2 * Math.sqrt(2 * bits) * pi * (1 - pi) || 1);
    const mean = d.reduce((a, b) => a + b, 0) / n;
    let num0 = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num0 += (d[i] - mean) * (d[(i + 1) % n] - mean);
      den += (d[i] - mean) ** 2;
    }
    const serial = den ? num0 / den : 1;
    const checks = {
      monobitZ: Math.round(mono * 100) / 100,
      runsZ: Math.round(runsZ * 100) / 100,
      chiSquare255dof: Math.round(chi * 10) / 10,
      serialCorrelation: Math.round(serial * 1000) / 1000,
    };
    const verdict =
      n >= 1000
        ? mono < 3.5 && runsZ < 3.5 && chi > 180 && chi < 340 && Math.abs(serial) < 0.1
          ? "no statistical bias detected"
          : "statistical bias detected: not a CSPRNG output"
        : "sample too small for the chi-square test (need >= 1000 bytes)";
    return {
      bytes: n,
      shannonEntropyBitsPerByte: Math.round(entropy * 1000) / 1000,
      ...checks,
      verdict,
      caveat:
        "Heuristic screening, not the NIST SP 800-22 suite. Passing these tests does not prove cryptographic quality; failing them proves weakness.",
    };
  }),
};
void text;
void inputEnc;
void outputEnc;
export type { Bytes };
