/* Password hashing and key derivation: bcrypt (bcryptjs), scrypt (noble), Argon2 (hash-wasm), PBKDF2, HKDF, plus format detection and parameter analysis. */
import { hkdf } from "@noble/hashes/hkdf.js";
import { pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { scryptAsync } from "@noble/hashes/scrypt.js";
import { sha1 } from "@noble/hashes/legacy.js";
import { sha256, sha384, sha512 } from "@noble/hashes/sha2.js";
import { Opts } from "../../shared/opts";
import { ctEqual, fromBase64, parseBytes, randomBytes, toBase64, toHex, utf8, type Bytes, type InEnc } from "../core/bytes";
import { fail } from "../core/errors";
import { bool, inputEnc, num, outputEnc, pass, sel, text, tool, formatOut, type CTool } from "./password-helpers";

const b64nopad = (b: Uint8Array) => toBase64(b).replace(/=+$/, "");
const unb64 = (s: string): Bytes => fromBase64(s, "hash");

const PBKDF2_HASHES = { sha1, sha256, sha384, sha512 } as const;
type Pb = keyof typeof PBKDF2_HASHES;

const argon2 = async (type: "argon2i" | "argon2d" | "argon2id", password: string, o: Opts, saltBytes?: Uint8Array) => {
  const hw = await import("hash-wasm");
  const mem = o.int("memoryKiB", 19456, 8, 262144);
  const t = o.int("iterations", 2, 1, 20);
  const p = o.int("parallelism", 1, 1, 16);
  const salt = saltBytes ?? randomBytes(16);
  const fn = type === "argon2i" ? hw.argon2i : type === "argon2d" ? hw.argon2d : hw.argon2id;
  return fn({
    password,
    salt,
    parallelism: p,
    iterations: t,
    memorySize: mem,
    hashLength: o.int("hashLength", 32, 4, 128),
    outputType: "encoded",
  });
};

async function scryptPhc(password: string, o: Opts): Promise<string> {
  const ln = o.int("costLog2", 15, 4, 18);
  const r = o.int("blockSize", 8, 1, 32);
  const p = o.int("parallelism", 1, 1, 16);
  const salt = randomBytes(16);
  const dk = await scryptAsync(utf8(password), salt, {
    N: 2 ** ln,
    r,
    p,
    dkLen: o.int("hashLength", 32, 16, 128),
    maxmem: 1024 * 1024 * 1024,
  });
  return `$scrypt$ln=${ln},r=${r},p=${p}$${b64nopad(salt)}$${b64nopad(dk)}`;
}

async function pbkdf2Phc(password: string, hash: Pb, iterations: number): Promise<string> {
  const salt = randomBytes(16);
  const dk = await pbkdf2Async(PBKDF2_HASHES[hash], utf8(password), salt, { c: iterations, dkLen: PBKDF2_HASHES[hash].outputLen });
  return `$pbkdf2-${hash}$i=${iterations}$${b64nopad(salt)}$${b64nopad(dk)}`;
}

export type HashFormat = "bcrypt" | "argon2" | "scrypt" | "pbkdf2" | "md5-crypt" | "sha256-crypt" | "sha512-crypt" | "unknown";
export function detectFormat(h: string): { format: HashFormat; detail: string } {
  const s = h.trim();
  if (/^\$2[abxy]?\$\d{2}\$[./A-Za-z0-9]{53}$/.test(s)) return { format: "bcrypt", detail: `bcrypt cost ${s.slice(4, 6)}` };
  const a = /^\$(argon2(?:id|i|d))\$v=(\d+)\$m=(\d+),t=(\d+),p=(\d+)\$/.exec(s);
  if (a) return { format: "argon2", detail: `${a[1]} v${a[2]} m=${a[3]} KiB t=${a[4]} p=${a[5]}` };
  const sc = /^\$scrypt\$ln=(\d+),r=(\d+),p=(\d+)\$/.exec(s);
  if (sc) return { format: "scrypt", detail: `scrypt N=2^${sc[1]} r=${sc[2]} p=${sc[3]}` };
  const pb = /^\$pbkdf2-(sha1|sha256|sha384|sha512)\$i=(\d+)\$/.exec(s);
  if (pb) return { format: "pbkdf2", detail: `PBKDF2-${pb[1]} ${pb[2]} iterations` };
  if (/^\$1\$/.test(s)) return { format: "md5-crypt", detail: "MD5-crypt (obsolete)" };
  if (/^\$5\$/.test(s)) return { format: "sha256-crypt", detail: "SHA-256-crypt" };
  if (/^\$6\$/.test(s)) return { format: "sha512-crypt", detail: "SHA-512-crypt" };
  return { format: "unknown", detail: "not a recognized password hash" };
}

/** Verifies a password against bcrypt, Argon2, scrypt or PBKDF2 (PHC) hashes. */
export async function verifyPassword(password: string, h: string, expected?: HashFormat): Promise<boolean> {
  const s = h.trim();
  const { format } = detectFormat(s);
  if (s.length > 2048) fail("tooLarge", { limit: "2048 characters" });
  if (expected && expected !== format) fail("badFormat", { what: expected, reason: "algorithm mismatch" });
  if (format === "bcrypt") {
    if (Number(s.split("$")[2]) > 15) fail("tooManyIterations", { limit: "bcrypt cost 15" });
    return (await import("bcryptjs")).compare(password, s);
  }
  if (format === "argon2") {
    const params = /^m=(\d+),t=(\d+),p=(\d+)$/.exec(s.split("$")[3]);
    if (!params || Number(params[1]) > 262144 || Number(params[2]) > 20 || Number(params[3]) > 16)
      fail("tooManyIterations", { limit: "262144 KiB, 20 iterations, 16 lanes" });
    return (await import("hash-wasm")).argon2Verify({ password, hash: s });
  }
  if (format === "scrypt") {
    const m = /^\$scrypt\$ln=(\d+),r=(\d+),p=(\d+)\$([^$]+)\$([^$]+)$/.exec(s);
    if (!m) fail("badFormat", { what: "scrypt hash", reason: "malformed" });
    const want = unb64(m[5]);
    if (Number(m[1]) > 18 || Number(m[2]) > 32 || Number(m[3]) > 16 || want.length > 128)
      fail("tooManyIterations", { limit: "N ≤ 2^18, r ≤ 32, p ≤ 16, 128 output bytes" });
    const dk = await scryptAsync(utf8(password), unb64(m[4]), {
      N: 2 ** Number(m[1]),
      r: Number(m[2]),
      p: Number(m[3]),
      dkLen: want.length,
      maxmem: 1024 * 1024 * 1024,
    });
    return ctEqual(dk, want);
  }
  if (format === "pbkdf2") {
    const m = /^\$pbkdf2-(sha1|sha256|sha384|sha512)\$i=(\d+)\$([^$]+)\$([^$]+)$/.exec(s);
    if (!m) fail("badFormat", { what: "PBKDF2 hash", reason: "malformed" });
    if (Number(m[2]) > 10_000_000) fail("tooManyIterations", { limit: "10,000,000" });
    const want = unb64(m[4]);
    if (want.length > 128) fail("tooLarge", { limit: "128 derived bytes" });
    return ctEqual(
      await pbkdf2Async(PBKDF2_HASHES[m[1] as Pb], utf8(password), unb64(m[3]), { c: Number(m[2]), dkLen: want.length }),
      want,
    );
  }
  return fail("unsupported", { what: `${detectFormat(s).detail}` });
}

const pw = pass("password", true);
const ARGON_OPTS = [
  pw,
  num("memoryKiB", 19456, 8, 262144),
  num("iterations", 2, 1, 20),
  num("parallelism", 1, 1, 16),
  num("hashLength", 32, 4, 128),
];
const pwOf = (o: Opts, ctx: { text: string }) => ctx.text || (o.str("password", "", true) ?? "");
const hashIn = { name: "hash", type: "textarea" as const, required: true };

const analyzeParams = (h: string) => {
  const d = detectFormat(h);
  const notes: string[] = [];
  const m = (re: RegExp) => re.exec(h.trim());
  if (d.format === "bcrypt") {
    const c = Number(h.slice(4, 6));
    if (c < 10) notes.push("bcrypt cost below 10 is too fast today (OWASP: 10 or more).");
    notes.push("bcrypt only uses the first 72 bytes of the password.");
  } else if (d.format === "argon2") {
    const a = m(/m=(\d+),t=(\d+),p=(\d+)/)!;
    if (!/argon2id/.test(h)) notes.push("Prefer argon2id over argon2i / argon2d for passwords.");
    if (Number(a[1]) < 19456 || Number(a[2]) < 2)
      notes.push("Below OWASP minimum (19 MiB, t=2, p=1); use at least m=19456, t=2 or m=47104, t=1.");
  } else if (d.format === "scrypt") {
    const a = m(/ln=(\d+),r=(\d+),p=(\d+)/)!;
    if (Number(a[1]) < 17) notes.push("OWASP minimum: N=2^17, r=8, p=1.");
  } else if (d.format === "pbkdf2") {
    const a = m(/pbkdf2-(\w+)\$i=(\d+)/)!;
    const min = a[1] === "sha1" ? 1_300_000 : a[1] === "sha256" ? 600_000 : 210_000;
    if (Number(a[2]) < min) notes.push(`OWASP minimum for PBKDF2-${a[1]} is ${min.toLocaleString("en-US")} iterations.`);
  } else notes.push(d.format === "unknown" ? "Unrecognized format." : "Legacy crypt(3) scheme: migrate to Argon2id or bcrypt.");
  return { format: d.format, parameters: d.detail, adequate: notes.filter((n) => !n.includes("only uses the first")).length === 0, notes };
};

export const PASSWORD_TOOLS: Record<string, CTool> = {
  "bcrypt-hash-generator": tool([pw, num("cost", 12, 4, 15)], async (o, ctx) => {
    const password = pwOf(o, ctx);
    const bytes = utf8(password).length;
    const bc = await import("bcryptjs");
    const hash = await bc.hash(password, o.int("cost", 12, 4, 15));
    return {
      algorithm: "bcrypt",
      hash,
      cost: o.int("cost", 12, 4, 15),
      ...(bytes > 72 ? { warning: `bcrypt ignores everything after 72 bytes (your password is ${bytes}).` } : {}),
    };
  }),
  "bcrypt-hash-validator": tool([pw, hashIn], async (o, ctx) => ({
    algorithm: "bcrypt",
    valid: await verifyPassword(pwOf(o, ctx), o.str("hash", "", true) ?? "", "bcrypt"),
  })),
  "scrypt-hash-generator": tool(
    [pw, num("costLog2", 15, 4, 18), num("blockSize", 8, 1, 32), num("parallelism", 1, 1, 16), num("hashLength", 32, 16, 128)],
    async (o, ctx) => ({
      algorithm: "scrypt",
      format: "$scrypt$ln,r,p$salt$hash (Base64, PHC-style)",
      hash: await scryptPhc(pwOf(o, ctx), o),
    }),
  ),
  "scrypt-hash-validator": tool([pw, hashIn], async (o, ctx) => ({
    algorithm: "scrypt",
    valid: await verifyPassword(pwOf(o, ctx), o.str("hash", "", true) ?? "", "scrypt"),
  })),
  "argon2i-hash-generator": tool(ARGON_OPTS, async (o, ctx) => ({
    algorithm: "Argon2i",
    hash: await argon2("argon2i", pwOf(o, ctx), o),
    note: "Argon2id is the recommended variant for passwords.",
  })),
  "argon2d-hash-generator": tool(ARGON_OPTS, async (o, ctx) => ({
    algorithm: "Argon2d",
    hash: await argon2("argon2d", pwOf(o, ctx), o),
    note: "Argon2d is data-dependent (side-channel exposed): not for password hashing on shared hosts.",
  })),
  "argon2id-hash-generator": tool(ARGON_OPTS, async (o, ctx) => ({
    algorithm: "Argon2id",
    hash: await argon2("argon2id", pwOf(o, ctx), o),
  })),
  "argon2-hash-validator": tool([pw, hashIn], async (o, ctx) => ({
    algorithm: "Argon2",
    valid: await verifyPassword(pwOf(o, ctx), o.str("hash", "", true) ?? "", "argon2"),
  })),
  "pbkdf2-key-derivation": tool(
    [
      pw,
      { name: "salt", type: "text" },
      sel("saltEncoding", ["utf8", "hex", "base64"]),
      sel("hash", ["sha256", "sha512", "sha384", "sha1"]),
      num("iterations", 600000, 1, 10000000),
      num("keyLength", 32, 1, 1024),
      outputEnc,
    ],
    async (o, ctx) => {
      const h = o.choice<Pb>("hash", ["sha256", "sha512", "sha384", "sha1"], "sha256");
      const saltRaw = o.str("salt", "") ?? "";
      const salt = saltRaw
        ? parseBytes(saltRaw, o.choice<InEnc>("saltEncoding", ["utf8", "hex", "base64"], "utf8"), "salt")
        : randomBytes(16);
      const dk = await pbkdf2Async(PBKDF2_HASHES[h], utf8(pwOf(o, ctx)), salt, {
        c: o.int("iterations", 600000, 1, 10000000),
        dkLen: o.int("keyLength", 32, 1, 1024),
      });
      return {
        algorithm: `PBKDF2-HMAC-${h.toUpperCase()}`,
        iterations: o.int("iterations", 600000, 1, 10000000),
        salt: toHex(salt),
        saltGenerated: !saltRaw,
        derivedKey: formatOut(dk, o),
        ...(o.int("iterations", 600000) < 100000 ? { warning: "Fewer than 100,000 iterations is weak (OWASP: 600,000 for SHA-256)." } : {}),
      };
    },
  ),
  "hkdf-key-derivation": tool(
    [
      { name: "ikm", type: "password", required: true },
      sel("ikmEncoding", ["utf8", "hex", "base64"]),
      { name: "salt", type: "text" },
      { name: "info", type: "text" },
      sel("hash", ["sha256", "sha512", "sha384", "sha1"]),
      num("keyLength", 32, 1, 1024),
      outputEnc,
    ],
    (o, ctx) => {
      const h = o.choice<Pb>("hash", ["sha256", "sha512", "sha384", "sha1"], "sha256");
      const ikm = parseBytes(
        ctx.text || (o.str("ikm", "", true) ?? ""),
        o.choice<InEnc>("ikmEncoding", ["utf8", "hex", "base64"], "utf8"),
        "ikm",
      );
      const L = o.int("keyLength", 32, 1, 1024);
      if (L > 255 * PBKDF2_HASHES[h].outputLen) fail("badNumber", { field: "keyLength", min: 1, max: 255 * PBKDF2_HASHES[h].outputLen });
      const okm = hkdf(
        PBKDF2_HASHES[h],
        ikm,
        o.str("salt", "") ? utf8(o.str("salt", "") ?? "") : undefined,
        utf8(o.str("info", "") ?? ""),
        L,
      );
      return {
        algorithm: `HKDF-${h.toUpperCase()} (RFC 5869)`,
        okm: formatOut(okm, o),
        note: "HKDF stretches already-strong key material; it is not a password hash.",
      };
    },
  ),
  "scrypt-key-derivation": tool(
    [
      pw,
      { name: "salt", type: "text" },
      num("costLog2", 15, 4, 18),
      num("blockSize", 8, 1, 32),
      num("parallelism", 1, 1, 16),
      num("keyLength", 32, 1, 128),
      outputEnc,
    ],
    async (o, ctx) => {
      const salt = o.str("salt", "") ? utf8(o.str("salt", "") ?? "") : randomBytes(16);
      const dk = await scryptAsync(utf8(pwOf(o, ctx)), salt, {
        N: 2 ** o.int("costLog2", 15, 4, 18),
        r: o.int("blockSize", 8, 1, 32),
        p: o.int("parallelism", 1, 1, 16),
        dkLen: o.int("keyLength", 32, 1, 128),
        maxmem: 1024 * 1024 * 1024,
      });
      return { algorithm: "scrypt (RFC 7914)", salt: toHex(salt), derivedKey: formatOut(dk, o) };
    },
  ),
  "argon2-key-derivation": tool(
    [...ARGON_OPTS, sel("variant", ["argon2id", "argon2i", "argon2d"]), { name: "salt", type: "text" }, outputEnc],
    async (o, ctx) => {
      const hw = await import("hash-wasm");
      const type = o.choice("variant", ["argon2id", "argon2i", "argon2d"], "argon2id");
      const salt = o.str("salt", "") ? utf8(o.str("salt", "") ?? "") : randomBytes(16);
      if (salt.length < 8) fail("badLength", { field: "salt", expected: ">= 8", got: salt.length });
      const fn = type === "argon2i" ? hw.argon2i : type === "argon2d" ? hw.argon2d : hw.argon2id;
      const raw = (await fn({
        password: pwOf(o, ctx),
        salt,
        parallelism: o.int("parallelism", 1, 1, 16),
        iterations: o.int("iterations", 2, 1, 20),
        memorySize: o.int("memoryKiB", 19456, 8, 262144),
        hashLength: o.int("hashLength", 32, 4, 128),
        outputType: "binary",
      })) as Uint8Array;
      return { algorithm: `${type} (RFC 9106)`, salt: toHex(salt), derivedKey: formatOut(raw, o) };
    },
  ),
  "password-hash-generator": tool(
    [pw, sel("algorithm", ["argon2id", "bcrypt", "scrypt", "pbkdf2-sha256", "pbkdf2-sha512"])],
    async (o, ctx) => {
      const password = pwOf(o, ctx);
      const alg = o.choice("algorithm", ["argon2id", "bcrypt", "scrypt", "pbkdf2-sha256", "pbkdf2-sha512"], "argon2id");
      const hash =
        alg === "argon2id"
          ? await argon2("argon2id", password, new Opts({}))
          : alg === "bcrypt"
            ? await (await import("bcryptjs")).hash(password, 12)
            : alg === "scrypt"
              ? await scryptPhc(password, new Opts({}))
              : await pbkdf2Phc(password, alg === "pbkdf2-sha256" ? "sha256" : "sha512", alg === "pbkdf2-sha256" ? 600000 : 210000);
      return { algorithm: alg, hash, defaults: "OWASP-recommended", ...analyzeParams(hash) };
    },
  ),
  "password-hash-validator": tool([pw, hashIn], async (o, ctx) => {
    const h = o.str("hash", "", true) ?? "";
    return { ...detectFormat(h), valid: await verifyPassword(pwOf(o, ctx), h) };
  }),
  "password-hash-format-detector": tool([hashIn], (o, ctx) => detectFormat(ctx.text || (o.str("hash", "", true) ?? ""))),
  "password-hash-parameter-analyzer": tool([hashIn], (o, ctx) => analyzeParams(ctx.text || (o.str("hash", "", true) ?? ""))),
  "password-hashing-algorithm-comparison": tool([], () => ({
    algorithms: {
      Argon2id: { memoryHard: true, status: "modern", defaults: "m=19 MiB, t=2, p=1 (OWASP)", note: "First choice; RFC 9106." },
      scrypt: { memoryHard: true, status: "modern", defaults: "N=2^17, r=8, p=1", note: "Good when Argon2 is unavailable." },
      bcrypt: { memoryHard: false, status: "modern", defaults: "cost >= 10", note: "72-byte password limit; widely supported." },
      "PBKDF2-HMAC-SHA256": {
        memoryHard: false,
        status: "legacy",
        defaults: "600,000 iterations",
        note: "FIPS-approved; cheap for GPUs to attack.",
      },
      "MD5 / SHA-1 / SHA-256 (plain)": { memoryHard: false, status: "broken", note: "Never store passwords as plain fast hashes." },
    },
    rule: "Per-user random salt (>= 16 bytes) is stored in the hash string; an optional secret pepper lives outside the database.",
  })),
  "salt-generator": tool([num("bytes", 16, 8, 1024), num("count", 1, 1, 50), outputEnc], (o) => ({
    salts: Array.from({ length: o.int("count", 1, 1, 50) }, () => formatOut(randomBytes(o.int("bytes", 16, 8, 1024)), o)),
    note: "Unique per password; stored next to the hash; not secret.",
  })),
  "pepper-generator": tool([num("bytes", 32, 16, 1024), outputEnc], (o) => ({
    pepper: formatOut(randomBytes(o.int("bytes", 32, 16, 1024)), o),
    note: "Keep the pepper out of the database (secret manager / HSM); apply it as HMAC(pepper, password) before the password hash. Never logged or stored by this tool.",
  })),
};
void text;
void bool;
void inputEnc;
