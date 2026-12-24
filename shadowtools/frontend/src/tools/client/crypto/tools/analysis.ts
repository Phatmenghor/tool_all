/* Hash and cryptography analysis tools: detectors, calculators, benchmarks, strength checkers, configuration and weak-algorithm scanners, padding tools. */
import { HASHES, HASH_IDS, digest } from "../algos/hash";
import { detectFormat } from "./password";
import { pkcs7Pad, pkcs7Unpad } from "../algos/modes";
import { crypt } from "../algos/cipher";
import {
  ctEqual,
  fromBase64,
  fromHex,
  parseBytes,
  randomBytes,
  toBase64,
  toBase64Url,
  toHex,
  utf8,
  type Bytes,
  type InEnc,
} from "../core/bytes";
import { fail } from "../core/errors";
import { algosByHexLength } from "./hash";
import { area, bool, bytesIn, inputEnc, num, pass, sel, tool, type CTool } from "../core/spec";

const byLen: Record<number, string> = {
  8: "CRC-32 / Adler-32 / FNV-32 / MurmurHash3-32",
  16: "CRC-64 / FNV-64 / XXH64 / SipHash-2-4 / LM half",
  32: "MD2 / MD4 / MD5 / NTLM / LM (128-bit) / RIPEMD-128",
  40: "SHA-1 / RIPEMD-160 (160-bit)",
  48: "Tiger-192",
  56: "SHA-224 / SHA3-224 / SHA-512/224",
  64: "SHA-256 / SHA3-256 / SHA-512/256 / BLAKE2s / BLAKE3 / Keccak-256 / SM3",
  96: "SHA-384 / SHA3-384",
  128: "SHA-512 / SHA3-512 / BLAKE2b / Whirlpool / Keccak-512",
};

/** Classifies a string's encoding and, for plain digests, the algorithms that produce that length. */
function classify(raw: string) {
  const s = raw.trim();
  const pw = detectFormat(s);
  if (pw.format !== "unknown") return { encoding: "password hash string", family: pw.format, candidates: [pw.detail], bytes: undefined };
  const sshaPrefix = /^\{(SSHA|SHA|SSHA256|SSHA512|MD5|SMD5|CRYPT)\}/i.exec(s);
  if (sshaPrefix)
    return {
      encoding: "LDAP-style prefixed hash",
      family: sshaPrefix[1].toUpperCase(),
      candidates: [`LDAP {${sshaPrefix[1].toUpperCase()}} scheme (Base64 digest[+salt])`],
      bytes: undefined,
    };
  const cleaned = s.replace(/[\s:]/g, "");
  if (/^[0-9a-fA-F]+$/.test(cleaned) && cleaned.length % 2 === 0) {
    const algos = algosByHexLength(cleaned.length).map((id) => HASHES[id].label);
    return {
      encoding: "hexadecimal",
      family: /[A-F]/.test(cleaned) && !/[a-f]/.test(cleaned) ? "uppercase hex" : "lowercase hex",
      candidates: byLen[cleaned.length] ? [byLen[cleaned.length]] : algos.length ? algos : ["unknown length"],
      bytes: cleaned.length / 2,
    };
  }
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(s) && s.length % 4 === 0) {
    const b = fromBase64(s);
    return { encoding: "Base64", family: "standard alphabet", candidates: [byLen[b.length * 2] ?? "unknown length"], bytes: b.length };
  }
  if (/^[A-Za-z0-9_-]+$/.test(s)) {
    const b = fromBase64(s);
    return {
      encoding: "Base64url (no padding)",
      family: "URL-safe alphabet",
      candidates: [byLen[b.length * 2] ?? "unknown length"],
      bytes: b.length,
    };
  }
  return { encoding: "unrecognized", family: "unknown", candidates: [], bytes: undefined };
}

const RULES: { re: RegExp; name: string; level: "broken" | "legacy"; why: string; fix: string }[] = [
  {
    re: /\bMD[245]\b|md5|\bmd4\b|\bmd2\b/i,
    name: "MD2 / MD4 / MD5",
    level: "broken",
    why: "Practical collisions",
    fix: "SHA-256 / SHA-3 / BLAKE3 (integrity), Argon2id (passwords)",
  },
  {
    re: /\bSHA-?1\b(?!\d)|sha1(?!\d)|hmac-sha1/i,
    name: "SHA-1",
    level: "legacy",
    why: "Collisions demonstrated (SHAttered); fine only inside HMAC for old protocols",
    fix: "SHA-256 or stronger",
  },
  {
    re: /\bDES\b(?!-?EDE)|\bdes-cbc\b|\bdes-ecb\b|\bsingle-?des\b/i,
    name: "DES",
    level: "broken",
    why: "56-bit key, brute-forced in hours",
    fix: "AES-256-GCM",
  },
  {
    re: /3des|triple-?des|des-?ede|DES_EDE3/i,
    name: "3DES",
    level: "legacy",
    why: "64-bit blocks (Sweet32), retired by NIST 2023",
    fix: "AES-GCM",
  },
  {
    re: /\bRC4\b|arcfour/i,
    name: "RC4",
    level: "broken",
    why: "Biased keystream, banned in TLS (RFC 7465)",
    fix: "ChaCha20-Poly1305 / AES-GCM",
  },
  { re: /\bECB\b/i, name: "ECB mode", level: "broken", why: "Leaks plaintext patterns", fix: "GCM or ChaCha20-Poly1305" },
  {
    re: /pkcs-?1\.?5|pkcs1v15|rsaes-pkcs1|rsa_pkcs1_padding|rsa\/ecb\/pkcs1padding/i,
    name: "RSA PKCS#1 v1.5 encryption",
    level: "legacy",
    why: "Bleichenbacher padding oracles",
    fix: "RSA-OAEP or ECIES",
  },
  {
    re: /\bRSA[-_ ]?(512|768|1024)\b|rsa.{0,6}1024|1024-?bit/i,
    name: "RSA <= 1024 bits",
    level: "broken",
    why: "Factorable / below 112-bit security",
    fix: "RSA-3072+ or ECDSA P-256 / Ed25519",
  },
  {
    re: /\bSSLv[23]\b|TLSv?1\.0\b|TLSv?1\.1\b/i,
    name: "SSLv2/3, TLS 1.0, TLS 1.1",
    level: "broken",
    why: "Deprecated by RFC 8996",
    fix: "TLS 1.2 / 1.3",
  },
  {
    re: /\bNULL\b.*(cipher|CBC|SHA)|TLS_RSA_WITH_NULL|EXPORT|ANON|aNULL|eNULL/i,
    name: "NULL / EXPORT / anonymous cipher suite",
    level: "broken",
    why: "No encryption or authentication",
    fix: "ECDHE + AESGCM / CHACHA20",
  },
  { re: /\bBlowfish\b|bf-cbc/i, name: "Blowfish", level: "legacy", why: "64-bit blocks", fix: "AES-GCM" },
  {
    re: /\bCBC\b(?!.*HMAC)/i,
    name: "CBC without authentication",
    level: "legacy",
    why: "Padding-oracle / malleability when not authenticated",
    fix: "AEAD (GCM) or encrypt-then-MAC",
  },
  {
    re: /\bDSA\b(?!-)|ssh-dss/i,
    name: "DSA",
    level: "legacy",
    why: "Removed from FIPS 186-5, ssh-dss disabled in OpenSSH",
    fix: "Ed25519 / ECDSA",
  },
  {
    re: /\bMath\.random\b|\brand\(\)|random\.random\(/i,
    name: "Non-cryptographic RNG",
    level: "broken",
    why: "Predictable",
    fix: "crypto.getRandomValues / secrets / SecureRandom",
  },
];

function scan(text: string) {
  const findings: { line: number; algorithm: string; level: string; why: string; fix: string; excerpt: string }[] = [];
  text.split(/\r?\n/).forEach((l, i) => {
    for (const r of RULES)
      if (r.re.test(l))
        findings.push({ line: i + 1, algorithm: r.name, level: r.level, why: r.why, fix: r.fix, excerpt: l.trim().slice(0, 120) });
  });
  return {
    linesScanned: text.split(/\r?\n/).length,
    findings,
    summary: { broken: findings.filter((f) => f.level === "broken").length, legacy: findings.filter((f) => f.level === "legacy").length },
    caveat: "Pattern based: review each hit in context (for example MD5 as a non-security checksum is acceptable).",
  };
}

const secBits: Record<string, (n: number) => number> = {
  rsa: (n) => (n >= 15360 ? 256 : n >= 7680 ? 192 : n >= 3072 ? 128 : n >= 2048 ? 112 : n >= 1024 ? 80 : 56),
  dh: (n) => (n >= 15360 ? 256 : n >= 7680 ? 192 : n >= 3072 ? 128 : n >= 2048 ? 112 : 80),
  ecc: (n) => Math.floor(n / 2),
  symmetric: (n) => n,
  hash: (n) => Math.floor(n / 2),
};

const COMMON = new Set(
  "password 123456 123456789 qwerty abc123 password1 111111 iloveyou admin welcome monkey dragon letmein login football master sunshine princess 000000 passw0rd qwerty123 1q2w3e4r trustno1 baseball".split(
    " ",
  ),
);
function strength(pw: string) {
  const len = [...pw].length;
  const pools = [/[a-z]/.test(pw) ? 26 : 0, /[A-Z]/.test(pw) ? 26 : 0, /\d/.test(pw) ? 10 : 0, /[^A-Za-z0-9]/.test(pw) ? 33 : 0].reduce(
    (a, b) => a + b,
    0,
  );
  let bits = len * Math.log2(Math.max(pools, 1));
  const issues: string[] = [];
  if (COMMON.has(pw.toLowerCase())) {
    bits = Math.min(bits, 8);
    issues.push("appears in the most common passwords");
  }
  if (/(.)\1{2,}/.test(pw)) {
    bits *= 0.85;
    issues.push("repeated characters");
  }
  if (/(?:abc|bcd|cde|123|234|345|456|567|678|789|qwe|wer|ert|asd|sdf)/i.test(pw)) {
    bits *= 0.85;
    issues.push("keyboard / alphabet sequence");
  }
  if (/^[A-Za-z]+\d{1,4}$/.test(pw)) {
    bits *= 0.8;
    issues.push("word followed by digits");
  }
  if (len < 12) issues.push("shorter than 12 characters");
  bits = Math.round(bits * 10) / 10;
  return {
    length: len,
    charsetSize: pools,
    estimatedEntropyBits: bits,
    score: bits < 28 ? 0 : bits < 36 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4,
    rating: ["very weak", "weak", "fair", "strong", "very strong"][bits < 28 ? 0 : bits < 36 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4],
    issues,
    crackTimeOffline1e10PerSecond: humanTime(2 ** bits / 2 / 1e10),
    note: "Estimate only (heuristics, not zxcvbn). Length and randomness matter most; use a password manager.",
  };
}
function humanTime(s: number): string {
  if (s < 1) return "instant";
  const u: [string, number][] = [
    ["seconds", 60],
    ["minutes", 60],
    ["hours", 24],
    ["days", 365],
    ["years", 1000],
    ["thousand years", 1000],
    ["million years", 1000],
  ];
  let v = s;
  for (const [n, d] of u) {
    if (v < d) return `${v.toFixed(v < 10 ? 1 : 0)} ${n}`;
    v /= d;
  }
  return "billions of years or more";
}

async function bench(fn: () => Promise<void> | void, bytes: number): Promise<{ ms: number; mbPerSec: number }> {
  await fn();
  const t0 = performance.now();
  await fn();
  const ms = Math.max(performance.now() - t0, 0.01);
  return { ms: Math.round(ms * 100) / 100, mbPerSec: Math.round((bytes / 1048576 / (ms / 1000)) * 10) / 10 };
}

const ENC_MODES = {
  "aes-gcm": { iv: 12, tag: 16, block: 0, pad: false },
  "chacha20-poly1305": { iv: 12, tag: 16, block: 0, pad: false },
  "xchacha20-poly1305": { iv: 24, tag: 16, block: 0, pad: false },
  "aes-cbc": { iv: 16, tag: 0, block: 16, pad: true },
  "aes-ecb": { iv: 0, tag: 0, block: 16, pad: true },
  "aes-ctr": { iv: 16, tag: 0, block: 0, pad: false },
  "aes-ccm": { iv: 13, tag: 16, block: 0, pad: false },
  "aes-siv": { iv: 0, tag: 16, block: 0, pad: false },
  "3des-cbc": { iv: 8, tag: 0, block: 8, pad: true },
  "des-cbc": { iv: 8, tag: 0, block: 8, pad: true },
  fernet: { iv: 0, tag: 0, block: 16, pad: true },
} as const;

export const ANALYSIS_TOOLS: Record<string, CTool> = {
  "hash-format-detector": tool([area("hash")], (o, ctx) => classify(ctx.text || (o.str("hash", "", true) ?? ""))),
  "hash-algorithm-identifier": tool([area("hash")], (o, ctx) => {
    const c = classify(ctx.text || (o.str("hash", "", true) ?? ""));
    return {
      ...c,
      note: "Length only narrows the field: many algorithms share a digest size. Context (where the hash came from, salts, prefixes) decides. Salted or keyed hashes cannot be identified from the value.",
    };
  }),
  "hash-length-calculator": tool([sel("algorithm", HASH_IDS, "sha256"), num("outputLengthBytes", 0, 0, 1024)], (o) => {
    const a = HASHES[o.choice("algorithm", HASH_IDS, "sha256")];
    const n = o.int("outputLengthBytes", 0) || a.bits / 8;
    return {
      algorithm: a.label,
      bits: n * 8,
      bytes: n,
      hexCharacters: n * 2,
      base64Characters: Math.ceil(n / 3) * 4,
      base64NoPadding: Math.ceil((n * 8) / 6),
      base64urlNoPadding: Math.ceil((n * 8) / 6),
      base32Characters: Math.ceil((n * 8) / 5),
      collisionResistanceBits: n * 4,
      preimageResistanceBits: n * 8,
    };
  }),
  "hash-comparison-tool": tool([area("hashA"), area("hashB")], (o) => {
    const norm = (s: string): Bytes => {
      const t = s.trim();
      return /^[0-9a-fA-F:\s]+$/.test(t) && t.replace(/[\s:]/g, "").length % 2 === 0 ? fromHex(t) : fromBase64(t);
    };
    const a = norm(o.str("hashA", "", true) ?? "");
    const b = norm(o.str("hashB", "", true) ?? "");
    return {
      equal: ctEqual(a, b),
      bytesA: a.length,
      bytesB: b.length,
      normalizedHexA: toHex(a),
      normalizedHexB: toHex(b),
      comparison: "constant time, after normalizing hex / Base64 and case",
    };
  }),
  "hash-format-validator": tool(
    [area("hash"), sel("algorithm", HASH_IDS, "sha256"), sel("encoding", ["hex", "base64", "base64url"])],
    (o) => {
      const a = HASHES[o.choice("algorithm", HASH_IDS, "sha256")];
      const e = o.choice("encoding", ["hex", "base64", "base64url"], "hex");
      const s = (o.str("hash", "", true) ?? "").trim();
      const problems: string[] = [];
      const want = a.bits / 8;
      const re = e === "hex" ? /^[0-9a-fA-F]*$/ : e === "base64" ? /^[A-Za-z0-9+/]*={0,2}$/ : /^[A-Za-z0-9_-]*$/;
      if (!re.test(s)) problems.push(`characters outside the ${e} alphabet`);
      let bytes = 0;
      try {
        bytes = e === "hex" ? fromHex(s).length : fromBase64(s).length;
      } catch {
        problems.push("cannot be decoded");
      }
      if (bytes && bytes !== want && !a.variable) problems.push(`${bytes} bytes decoded, ${a.label} produces ${want}`);
      return { algorithm: a.label, encoding: e, expectedBytes: want, decodedBytes: bytes, valid: problems.length === 0, problems };
    },
  ),
  "hash-collision-demonstrator": tool(
    [sel("algorithm", ["sha256", "sha1", "md5", "sha512", "blake3", "sha3_256"], "sha256"), num("bits", 24, 8, 36)],
    async (o) => {
      const id = o.choice("algorithm", ["sha256", "sha1", "md5", "sha512", "blake3", "sha3_256"], "sha256");
      const bits = o.int("bits", 24, 8, 36);
      const seen = new Map<string, number>();
      const t0 = performance.now();
      const bytes = Math.ceil(bits / 8);
      const mask = bits % 8 ? (0xff << (8 - (bits % 8))) & 0xff : 0xff;
      for (let i = 0; i < 6_000_000; i++) {
        const d = await digest(id, utf8(`msg-${i}`));
        const key = toHex(d.slice(0, bytes - 1)) + (d[bytes - 1] & mask).toString(16);
        const prior = seen.get(key);
        if (prior !== undefined)
          return {
            algorithm: HASHES[id].label,
            truncatedBits: bits,
            inputA: `msg-${prior}`,
            inputB: `msg-${i}`,
            sharedPrefixHex: key,
            attempts: i + 1,
            expectedAttemptsBirthday: Math.round(1.25 * 2 ** (bits / 2)),
            elapsedMs: Math.round(performance.now() - t0),
            lesson: `A ${bits}-bit truncation collides after about 2^${bits / 2} tries. Full ${HASHES[id].bits}-bit digests need about 2^${HASHES[id].bits / 2} (infeasible), except where the algorithm is broken (MD5, SHA-1 have real collision attacks).`,
          };
        seen.set(key, i);
      }
      return fail("badNumber", { field: "bits", min: 8, max: 36 });
    },
  ),
  "hash-avalanche-effect-visualizer": tool(
    [
      area(),
      sel(
        "algorithm",
        HASH_IDS.filter((i) => !HASHES[i].variable),
        "sha256",
      ),
      num("bitToFlip", 0, 0, 100000),
    ],
    async (o, ctx) => {
      const id = o.choice("algorithm", HASH_IDS, "sha256");
      const a = utf8(ctx.text || (o.str("input", "", true) ?? ""));
      const b = Uint8Array.from(a);
      const bit = o.int("bitToFlip", 0) % Math.max(a.length * 8, 1);
      if (!b.length) fail("inputRequired");
      b[bit >> 3] ^= 1 << (bit & 7);
      const [h1, h2] = [await digest(id, a), await digest(id, b)];
      let diff = 0;
      const map = [...h1]
        .map((x, i) => {
          const d = x ^ h2[i];
          diff += d.toString(2).replace(/0/g, "").length;
          return d.toString(2).padStart(8, "0").replace(/0/g, "·").replace(/1/g, "█");
        })
        .join("");
      const total = h1.length * 8;
      return {
        algorithm: HASHES[id].label,
        flippedInputBit: bit,
        hashA: toHex(h1),
        hashB: toHex(h2),
        differingBits: diff,
        totalBits: total,
        percentDifferent: Math.round((diff / total) * 1000) / 10,
        idealPercent: 50,
        bitDifferenceMap: map.match(/.{1,64}/g),
      };
    },
  ),
  "hash-performance-benchmark": tool(
    [num("megabytes", 4, 1, 64), { name: "algorithms", type: "text", default: "md5, sha1, sha256, sha512, sha3_256, blake2b, blake3" }],
    async (o) => {
      const mb = o.int("megabytes", 4, 1, 64);
      const data = randomBytes(mb * 1048576);
      const res: Record<string, unknown> = {};
      for (const id of (o.str("algorithms", "sha256") ?? "").split(/[\s,]+/).filter((x) => HASHES[x]))
        res[HASHES[id].label] = await bench(
          async () => {
            await digest(id, id === "tiger" ? data.subarray(0, 1048576) : data);
          },
          id === "tiger" ? 1048576 : data.length,
        );
      return {
        megabytes: mb,
        results: res,
        note: "Single run in your browser, JavaScript/WASM implementations on this device: relative numbers only. Fast hashes are wrong for passwords.",
      };
    },
  ),
  "encryption-performance-benchmark": tool([num("megabytes", 4, 1, 32)], async (o) => {
    const mb = o.int("megabytes", 4, 1, 32);
    const data = randomBytes(mb * 1048576);
    const cases: [string, Parameters<typeof crypt>[0]][] = [
      ["AES-256-GCM", { cipher: "aes", mode: "gcm", key: randomBytes(32), iv: randomBytes(12) }],
      ["AES-256-CBC", { cipher: "aes", mode: "cbc", key: randomBytes(32), iv: randomBytes(16) }],
      ["AES-256-CTR", { cipher: "aes", mode: "ctr", key: randomBytes(32), iv: randomBytes(16) }],
      ["ChaCha20-Poly1305", { cipher: "chacha20poly1305", mode: "stream", key: randomBytes(32), iv: randomBytes(12) }],
      ["XChaCha20-Poly1305", { cipher: "xchacha20poly1305", mode: "stream", key: randomBytes(32), iv: randomBytes(24) }],
    ];
    const res: Record<string, unknown> = {};
    for (const [n, p] of cases)
      res[n] = await bench(async () => {
        await crypt(p, data, true);
      }, data.length);
    return {
      megabytes: mb,
      results: res,
      note: "Pure JavaScript implementations (@noble/ciphers) on this device; WebCrypto / native AES-NI is typically faster. Relative numbers only.",
    };
  }),
  "encryption-key-size-calculator": tool(
    [sel("family", ["symmetric", "rsa", "dh", "ecc", "hash"]), num("bits", 256, 56, 16384), num("targetSecurityBits", 128, 80, 256)],
    (o) => {
      const fam = o.choice("family", ["symmetric", "rsa", "dh", "ecc", "hash"], "symmetric");
      const target = o.int("targetSecurityBits", 128, 80, 256);
      const need = {
        symmetric: target,
        rsa: target >= 256 ? 15360 : target >= 192 ? 7680 : target >= 128 ? 3072 : target >= 112 ? 2048 : 1024,
        dh: target >= 256 ? 15360 : target >= 192 ? 7680 : target >= 128 ? 3072 : 2048,
        ecc: target * 2,
        hash: target * 2,
      }[fam];
      return {
        family: fam,
        givenBits: o.int("bits", 256),
        securityBitsOfGiven: secBits[fam](o.int("bits", 256)),
        targetSecurityBits: target,
        minimumKeyOrDigestBits: need,
        source: "NIST SP 800-57 Part 1 Rev. 5 comparable strengths",
        meetsTarget: secBits[fam](o.int("bits", 256)) >= target,
      };
    },
  ),
  "encryption-output-size-calculator": tool(
    [sel("mode", Object.keys(ENC_MODES), "aes-gcm"), num("plaintextBytes", 1000, 0, 2147483647), bool("prependIv", true)],
    (o) => {
      const m = ENC_MODES[o.choice("mode", Object.keys(ENC_MODES) as (keyof typeof ENC_MODES)[], "aes-gcm")];
      const n = o.int("plaintextBytes", 1000, 0);
      const body = m.pad ? (Math.floor(n / m.block) + 1) * m.block : n;
      const total =
        body + m.tag + (o.bool("prependIv", true) ? m.iv : 0) + (o.choice("mode", Object.keys(ENC_MODES), "aes-gcm") === "fernet" ? 57 : 0);
      return {
        plaintextBytes: n,
        ivBytes: m.iv,
        tagBytes: m.tag,
        paddingBytes: m.pad ? body - n : 0,
        ciphertextBytes: total,
        overheadBytes: total - n,
        base64Characters: Math.ceil(total / 3) * 4,
        hexCharacters: total * 2,
      };
    },
  ),
  "encryption-mode-comparison": tool([], () => ({
    modes: {
      GCM: { authenticated: true, parallel: true, padding: false, nonce: "96-bit, never reuse", verdict: "recommended" },
      CCM: { authenticated: true, parallel: false, padding: false, nonce: "7-13 bytes", verdict: "good (constrained devices)" },
      "SIV / GCM-SIV": {
        authenticated: true,
        parallel: false,
        padding: false,
        nonce: "optional",
        verdict: "best for nonce-misuse resistance",
      },
      CTR: { authenticated: false, parallel: true, padding: false, nonce: "unique counter block", verdict: "needs a MAC" },
      CBC: {
        authenticated: false,
        parallel: "decrypt only",
        padding: "PKCS#7",
        nonce: "random 16-byte IV",
        verdict: "legacy; padding-oracle risk",
      },
      CFB: { authenticated: false, parallel: "decrypt only", padding: false, nonce: "random IV", verdict: "legacy" },
      ECB: { authenticated: false, parallel: true, padding: "PKCS#7", nonce: "none", verdict: "never use: leaks patterns" },
    },
    rule: "Choose an AEAD (AES-GCM, ChaCha20-Poly1305). If you must use CBC or CTR, add HMAC (encrypt-then-MAC).",
  })),
  "cryptographic-key-strength-analyzer": tool(
    [
      sel("algorithm", ["aes", "rsa", "dh", "ecdsa-ecdh", "ed25519", "x25519", "3des", "des", "hmac-sha256", "chacha20"], "aes"),
      num("bits", 256, 40, 16384),
    ],
    (o) => {
      const a = o.choice(
        "algorithm",
        ["aes", "rsa", "dh", "ecdsa-ecdh", "ed25519", "x25519", "3des", "des", "hmac-sha256", "chacha20"],
        "aes",
      );
      const n = o.int("bits", 256);
      const bits =
        a === "rsa"
          ? secBits.rsa(n)
          : a === "dh"
            ? secBits.dh(n)
            : a === "ecdsa-ecdh"
              ? secBits.ecc(n)
              : a === "ed25519" || a === "x25519"
                ? 128
                : a === "3des"
                  ? 112
                  : a === "des"
                    ? 56
                    : a === "hmac-sha256"
                      ? Math.min(n, 256)
                      : Math.min(n, 256);
      const quantum = ["rsa", "dh", "ecdsa-ecdh", "ed25519", "x25519"].includes(a)
        ? "broken by Shor's algorithm"
        : `about ${Math.floor(bits / 2)} bits after Grover`;
      return {
        algorithm: a,
        keyBits: n,
        classicalSecurityBits: bits,
        rating: bits >= 128 ? "strong" : bits >= 112 ? "acceptable until 2030 (NIST)" : "weak: disallowed",
        quantumResistance: quantum,
        source: "NIST SP 800-57 / SP 800-131A",
      };
    },
  ),
  "password-strength-checker": tool([pass("password", true)], (o, ctx) => strength(ctx.text || (o.str("password", "", true) ?? ""))),
  "password-entropy-calculator": tool(
    [sel("mode", ["characters", "words", "bytes"]), num("length", 12, 1, 1000), num("poolSize", 94, 2, 100000)],
    (o) => {
      const m = o.choice("mode", ["characters", "words", "bytes"], "characters");
      const pool = m === "bytes" ? 256 : o.int("poolSize", 94);
      const bits = o.int("length", 12) * Math.log2(pool);
      return {
        mode: m,
        length: o.int("length", 12),
        poolSize: pool,
        entropyBits: Math.round(bits * 100) / 100,
        formula: "length x log2(poolSize)",
        crackTimeOffline1e10PerSecond: humanTime(2 ** bits / 2 / 1e10),
        assumes: "uniformly random selection; human-chosen passwords have far less entropy.",
      };
    },
  ),
  "cryptographic-configuration-analyzer": tool([area("config")], (o, ctx) => scan(ctx.text || (o.str("config", "", true) ?? ""))),
  "weak-algorithm-detector": tool([area("code")], (o, ctx) => scan(ctx.text || (o.str("code", "", true) ?? ""))),
  "cryptographic-algorithm-compatibility-checker": tool(
    [
      sel(
        "algorithm",
        [
          "AES-GCM",
          "AES-CBC",
          "AES-CTR",
          "ChaCha20-Poly1305",
          "XChaCha20-Poly1305",
          "RSA-OAEP",
          "RSA-PSS",
          "ECDSA P-256",
          "Ed25519",
          "X25519",
          "Ed448",
          "SHA-256",
          "SHA-3",
          "BLAKE3",
          "Argon2id",
          "bcrypt",
          "scrypt",
          "PBKDF2",
          "ML-KEM",
          "ML-DSA",
        ],
        "Ed25519",
      ),
    ],
    (o) => {
      const T: Record<string, Record<string, string>> = {
        "AES-GCM": {
          webCrypto: "yes",
          nodeCrypto: "yes",
          openssl: "yes",
          java: "yes (JCE)",
          python: "cryptography",
          go: "crypto/cipher",
          dotnet: "AesGcm",
        },
        "AES-CBC": { webCrypto: "yes", nodeCrypto: "yes", openssl: "yes", java: "yes", python: "cryptography", go: "yes", dotnet: "yes" },
        "AES-CTR": {
          webCrypto: "yes",
          nodeCrypto: "yes",
          openssl: "yes",
          java: "yes",
          python: "cryptography",
          go: "yes",
          dotnet: "no (manual)",
        },
        "ChaCha20-Poly1305": {
          webCrypto: "no",
          nodeCrypto: "yes",
          openssl: "yes",
          java: "yes (11+)",
          python: "cryptography",
          go: "x/crypto",
          dotnet: "yes (5+)",
        },
        "XChaCha20-Poly1305": {
          webCrypto: "no",
          nodeCrypto: "no",
          openssl: "no",
          java: "Bouncy Castle",
          python: "PyNaCl / cryptography",
          go: "x/crypto",
          dotnet: "libsodium",
        },
        "RSA-OAEP": { webCrypto: "yes", nodeCrypto: "yes", openssl: "yes", java: "yes", python: "yes", go: "yes", dotnet: "yes" },
        "RSA-PSS": { webCrypto: "yes", nodeCrypto: "yes", openssl: "yes", java: "yes", python: "yes", go: "yes", dotnet: "yes" },
        "ECDSA P-256": { webCrypto: "yes", nodeCrypto: "yes", openssl: "yes", java: "yes", python: "yes", go: "yes", dotnet: "yes" },
        Ed25519: {
          webCrypto: "Chrome 137+/Firefox 129+/Safari 17",
          nodeCrypto: "yes",
          openssl: "1.1.1+",
          java: "15+",
          python: "yes",
          go: "yes",
          dotnet: "no (BouncyCastle)",
        },
        X25519: {
          webCrypto: "Chrome 133+/Firefox 130+/Safari 17",
          nodeCrypto: "yes",
          openssl: "1.1.0+",
          java: "11+",
          python: "yes",
          go: "yes",
          dotnet: "no",
        },
        Ed448: { webCrypto: "no", nodeCrypto: "yes", openssl: "1.1.1+", java: "15+", python: "yes", go: "no", dotnet: "no" },
        "SHA-256": { webCrypto: "yes", nodeCrypto: "yes", openssl: "yes", java: "yes", python: "yes", go: "yes", dotnet: "yes" },
        "SHA-3": {
          webCrypto: "no",
          nodeCrypto: "yes",
          openssl: "1.1.1+",
          java: "9+",
          python: "3.6+",
          go: "x/crypto",
          dotnet: "8+ (platform)",
        },
        BLAKE3: {
          webCrypto: "no",
          nodeCrypto: "no",
          openssl: "no",
          java: "third party",
          python: "blake3",
          go: "lukechampine",
          dotnet: "Blake3.NET",
        },
        Argon2id: {
          webCrypto: "no",
          nodeCrypto: "24.7+",
          openssl: "3.2+",
          java: "Bouncy Castle",
          python: "argon2-cffi",
          go: "x/crypto",
          dotnet: "Konscious",
        },
        bcrypt: {
          webCrypto: "no",
          nodeCrypto: "no",
          openssl: "no",
          java: "Spring / jBCrypt",
          python: "bcrypt",
          go: "x/crypto",
          dotnet: "BCrypt.Net",
        },
        scrypt: {
          webCrypto: "no",
          nodeCrypto: "yes",
          openssl: "1.1+",
          java: "Bouncy Castle",
          python: "hashlib",
          go: "x/crypto",
          dotnet: "no",
        },
        PBKDF2: { webCrypto: "yes", nodeCrypto: "yes", openssl: "yes", java: "yes", python: "hashlib", go: "x/crypto", dotnet: "yes" },
        "ML-KEM": {
          webCrypto: "no (proposal)",
          nodeCrypto: "24.7+",
          openssl: "3.5+",
          java: "24+",
          python: "liboqs / cryptography 47+",
          go: "1.24+",
          dotnet: "10+",
        },
        "ML-DSA": {
          webCrypto: "no (proposal)",
          nodeCrypto: "24.7+",
          openssl: "3.5+",
          java: "24+",
          python: "liboqs",
          go: "no",
          dotnet: "10+",
        },
      };
      return {
        algorithm: o.choice("algorithm", Object.keys(T), "Ed25519"),
        support: T[o.choice("algorithm", Object.keys(T), "Ed25519")],
        note: "Static table; versions move quickly: confirm against your runtime's documentation.",
      };
    },
  ),
  "padding-format-inspector": tool([area(), sel("inputEncoding", ["hex", "base64"], "hex"), sel("blockSize", ["16", "8"])], (o, ctx) => {
    const d = bytesIn(o, ctx);
    const bs = Number(o.choice("blockSize", ["16", "8"], "16"));
    const last = d[d.length - 1];
    const detected: string[] = [];
    const tail = (n: number) => d.slice(d.length - n);
    if (last >= 1 && last <= bs && d.length >= last && [...tail(last)].every((x) => x === last))
      detected.push(`PKCS#7 / PKCS#5 (${last} bytes of 0x${last.toString(16).padStart(2, "0")})`);
    if (last >= 1 && last <= bs && d.length >= last && [...tail(last).slice(0, -1)].every((x) => x === 0) && last > 1)
      detected.push(`ANSI X9.23 (${last - 1} zero bytes + length ${last})`);
    let z = 0;
    while (z < d.length && d[d.length - 1 - z] === 0) z++;
    if (z > 0) detected.push(`zero padding (${z} trailing 0x00 bytes; ambiguous if data ends in zeros)`);
    let i = d.length - 1;
    while (i >= 0 && d[i] === 0) i--;
    if (i >= 0 && d[i] === 0x80 && i < d.length - 1)
      detected.push(`ISO/IEC 7816-4 / bit padding (0x80 then ${d.length - 1 - i} zero bytes)`);
    if (last >= 1 && last <= bs) detected.push(`ISO 10126 possible (random bytes then length ${last}) - indistinguishable from random`);
    return {
      bytes: d.length,
      multipleOfBlock: d.length % bs === 0,
      lastByte: `0x${last.toString(16).padStart(2, "0")}`,
      detected: detected.length ? detected : ["no standard padding recognized (data may be unpadded, or still encrypted)"],
      warning: "Reporting detailed padding errors to a remote peer enables padding-oracle attacks.",
    };
  }),
  "pkcs7-padding-unpadding": tool(
    [sel("operation", ["pad", "unpad"]), area(), inputEnc, sel("blockSize", ["16", "8", "32"]), sel("outputEncoding", ["hex", "base64"])],
    (o, ctx) => {
      const bs = Number(o.choice("blockSize", ["8", "16", "32"], "16"));
      const d = bytesIn(o, ctx);
      const r = o.choice("operation", ["pad", "unpad"], "pad") === "pad" ? pkcs7Pad(d, bs) : pkcs7Unpad(d, bs);
      const oe = o.choice("outputEncoding", ["hex", "base64"], "hex");
      return {
        operation: o.choice("operation", ["pad", "unpad"], "pad"),
        blockSize: bs,
        inputBytes: d.length,
        outputBytes: r.length,
        output: oe === "hex" ? toHex(r) : toBase64(r),
        paddingBytes: Math.abs(r.length - d.length),
      };
    },
  ),
};
void parseBytes;
void toBase64Url;
export type { InEnc };
