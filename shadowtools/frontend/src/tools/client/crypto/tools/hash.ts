/* Hash generators (25 algorithms + multi-hash + comparison), HMAC / MAC tools and checksum / file-integrity tools. */
import { cmac } from "@noble/ciphers/aes.js";
import { poly1305 } from "@noble/ciphers/_poly1305.js";
import { blake2b } from "@noble/hashes/blake2.js";
import { blake3 } from "@noble/hashes/blake3.js";
import { kmac128, kmac256 } from "@noble/hashes/sha3-addons.js";
import { Opts } from "../../shared/opts";
import { adler32, crc, fletcher, fnv, murmur3_32, murmur3_x64_128, siphash, xxhash } from "../algos/checksum";
import { HASHES, HASH_IDS, digest, hmac } from "../algos/hash";
import { ctEqual, fromBase64, fromHex, formatBytes, parseBytes, toBase64, toHex, utf8, type Bytes, type InEnc } from "../core/bytes";
import { fail } from "../core/errors";
import { withStatus } from "../core/meta";
import {
  area,
  bool,
  bytesIn,
  expectLen,
  inputEnc,
  keyBytes,
  keyEnc,
  num,
  outEnc,
  outputEnc,
  sel,
  text,
  tool,
  type CTool,
} from "../core/spec";

const FILE_RULES = { label: "Files", accept: ["*/*"], min: 1, max: 20 };
const MAX_FILE = 256 * 1024 * 1024;

async function algoDigest(id: string, data: Uint8Array, outLen?: number): Promise<Uint8Array> {
  const a = HASHES[id];
  if (a.maxInput && data.length > a.maxInput) fail("tooLarge", { limit: `${a.label}: ${a.maxInput / 1024 / 1024} MiB` });
  return digest(id, data, outLen);
}

const hashReport = async (id: string, data: Uint8Array, o: Opts, outLen?: number) => {
  const a = HASHES[id];
  const d = await algoDigest(id, data, outLen);
  return withStatus(
    {
      algorithm: a.label,
      standard: a.standard,
      inputBytes: data.length,
      digestBits: d.length * 8,
      digest: formatBytes(d, outEnc(o)),
      hex: toHex(d),
      base64: toBase64(d),
    },
    a.strength,
  );
};

/** Slug -> hash id for the 24 single-algorithm generators. */
export const HASH_SLUGS: Record<string, string> = {
  "md2-hash-generator": "md2",
  "md4-hash-generator": "md4",
  "md5-hash-generator": "md5",
  "sha-1-hash-generator": "sha1",
  "sha-224-hash-generator": "sha224",
  "sha-256-hash-generator": "sha256",
  "sha-384-hash-generator": "sha384",
  "sha-512-hash-generator": "sha512",
  "sha-512-224-hash-generator": "sha512_224",
  "sha-512-256-hash-generator": "sha512_256",
  "sha3-224-hash-generator": "sha3_224",
  "sha3-256-hash-generator": "sha3_256",
  "sha3-384-hash-generator": "sha3_384",
  "sha3-512-hash-generator": "sha3_512",
  "shake128-hash-generator": "shake128",
  "shake256-hash-generator": "shake256",
  "keccak-256-hash-generator": "keccak256",
  "keccak-512-hash-generator": "keccak512",
  "blake2b-hash-generator": "blake2b",
  "blake2s-hash-generator": "blake2s",
  "blake3-hash-generator": "blake3",
  "ripemd-160-hash-generator": "ripemd160",
  "whirlpool-hash-generator": "whirlpool",
  "sm3-hash-generator": "sm3",
  "tiger-hash-generator": "tiger",
};

const hashTool = (id: string): CTool => {
  const a = HASHES[id];
  const opts = [area(), inputEnc, outputEnc, ...(a.variable ? [num("outputLength", a.bits / 8, a.variable.min, a.variable.max)] : [])];
  return tool(
    opts,
    async (o, ctx) =>
      hashReport(id, bytesIn(o, ctx), o, a.variable ? o.int("outputLength", a.bits / 8, a.variable.min, a.variable.max) : undefined),
    {
      strength: a.strength,
    },
  );
};

const listIds = (raw: string): string[] => {
  const ids = raw
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((s) => s.toLowerCase().replace(/[-/]/g, "_").replace("sha_", "sha").replace("sha3_", "sha3_"));
  const norm = ids.map((s) => (HASHES[s] ? s : (HASH_IDS.find((h) => h.replace(/_/g, "") === s.replace(/_/g, "")) ?? "")));
  if (norm.some((s) => !s)) fail("badChoice", { field: "algorithms", choices: HASH_IDS.join(", ") });
  return norm;
};

const HMAC_SLUGS: Record<string, string> = {
  "hmac-md5-generator": "md5",
  "hmac-sha1-generator": "sha1",
  "hmac-sha224-generator": "sha224",
  "hmac-sha256-generator": "sha256",
  "hmac-sha384-generator": "sha384",
  "hmac-sha512-generator": "sha512",
};
const MAC_KINDS = [
  "hmac-sha256",
  "hmac-sha512",
  "hmac-sha3-256",
  "hmac-blake2b",
  "aes-cmac",
  "poly1305",
  "kmac128",
  "kmac256",
  "blake2b-keyed",
  "blake3-keyed",
] as const;

/** Computes a MAC of any supported kind. */
export async function computeMac(kind: string, key: Uint8Array, data: Uint8Array, outLen = 0): Promise<Bytes> {
  if (kind.startsWith("hmac-")) {
    const id = kind.slice(5).replace(/-/g, "_");
    if (!HASHES[id]) fail("badChoice", { field: "algorithm", choices: HASH_IDS.join(", ") });
    const m = await hmac(id, key, data);
    return (outLen ? m.slice(0, outLen) : m) as Bytes;
  }
  if (kind === "aes-cmac") {
    expectLen(key, [16, 24, 32], "key");
    return new Uint8Array(cmac(data, key)) as Bytes;
  }
  if (kind === "poly1305") {
    expectLen(key, [32], "key");
    return new Uint8Array(poly1305(data, key)) as Bytes;
  }
  if (kind === "kmac128") return new Uint8Array(kmac128(key, data, { dkLen: outLen || 32 })) as Bytes;
  if (kind === "kmac256") return new Uint8Array(kmac256(key, data, { dkLen: outLen || 64 })) as Bytes;
  if (kind === "blake2b-keyed") return new Uint8Array(blake2b(data, { key, dkLen: outLen || 64 })) as Bytes;
  if (kind === "blake3-keyed") {
    expectLen(key, [32], "key");
    return new Uint8Array(blake3(data, { key, dkLen: outLen || 32 })) as Bytes;
  }
  return fail("badChoice", { field: "mac", choices: MAC_KINDS.join(", ") });
}

const macOpts = [area(), inputEnc, { name: "key", type: "text" as const, required: true }, keyEnc, outputEnc];
const macReport = (label: string, mac: Uint8Array, o: Opts, extra: Record<string, unknown> = {}) => ({
  mac: label,
  tagBits: mac.length * 8,
  tag: formatBytes(mac, outEnc(o)),
  hex: toHex(mac),
  base64: toBase64(mac),
  ...extra,
});

/** Accepts the expected tag in hex or Base64 and compares in constant time. */
function expectedTag(raw: string): Uint8Array {
  const t = raw.trim();
  if (/^[0-9a-fA-F\s:]+$/.test(t) && t.replace(/[\s:]/g, "").length % 2 === 0) return fromHex(t, "expected");
  return fromBase64(t, "expected");
}

const validateOpts = [...macOpts.filter((x) => x.name !== "outputEncoding"), { name: "expected", type: "text" as const, required: true }];

const SHA3_VARIANTS = ["sha3_224", "sha3_256", "sha3_384", "sha3_512"];

const crcSlugModels: Record<string, readonly string[]> = {
  "crc8-calculator": ["crc8", "crc8-maxim"],
  "crc16-calculator": ["crc16-arc", "crc16-ccitt-false", "crc16-xmodem", "crc16-modbus", "crc16-kermit", "crc16-x25"],
  "crc32-calculator": ["crc32", "crc32-bzip2"],
  "crc32c-calculator": ["crc32c"],
  "crc64-calculator": ["crc64-xz", "crc64-ecma-182"],
};

const checksumTool = (
  opts: ReturnType<typeof sel>[] | never[],
  fn: (d: Uint8Array, o: Opts) => string | Promise<string>,
  name: string,
  extra: ReturnType<typeof num>[] = [],
): CTool =>
  tool([area(), inputEnc, ...opts, ...extra], async (o, ctx) => {
    const d = bytesIn(o, ctx);
    const isKhmer = typeof document !== "undefined" && document.documentElement.lang === "km";
    return {
      checksum: name,
      inputBytes: d.length,
      value: await fn(d, o),
      note: isKhmer
        ? "មិនមែនជាមុខងារគ្រីបតូទេ។ វារកឃើញកំហុសដោយចៃដន្យ ប៉ុន្តែមិនអាចរកឃើញការកែប្រែដោយចេតនាបានទេ។"
        : "Non-cryptographic: detects accidents, not tampering.",
    };
  });

async function readFiles(files: File[], min = 1): Promise<{ name: string; data: Bytes }[]> {
  if (files.length < min) fail(min === 1 ? "needFile" : "needFiles", { min });
  if (files.length > FILE_RULES.max || files.reduce((size, f) => size + f.size, 0) > MAX_FILE)
    fail("tooLarge", { limit: "20 files / 256 MiB total" });
  const out: { name: string; data: Bytes }[] = [];
  for (const f of files) {
    if (f.size > MAX_FILE) fail("tooLarge", { limit: "256 MiB" });
    out.push({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) as Bytes });
  }
  return out;
}

const FILE_HASH_SLUGS: Record<string, string> = {
  "file-md5-calculator": "md5",
  "file-sha-1-calculator": "sha1",
  "file-sha-256-calculator": "sha256",
  "file-sha-512-calculator": "sha512",
  "file-blake3-calculator": "blake3",
};

const fileAlgoOpt = (def = "sha256") => sel("algorithm", HASH_IDS, def);
const filesTool = (
  opts: ReturnType<typeof sel>[],
  run: (o: Opts, files: { name: string; data: Bytes }[]) => Promise<Record<string, unknown>>,
  min = 1,
): CTool => tool(opts, async (o, ctx) => run(o, await readFiles(ctx.files, min)), { files: { ...FILE_RULES, min } });

/** Detects likely algorithms of a hex digest by length. */
export const algosByHexLength = (len: number): string[] => HASH_IDS.filter((id) => HASHES[id].bits / 4 === len && !HASHES[id].variable);

export const HASH_TOOLS: Record<string, CTool> = {
  ...Object.fromEntries(Object.entries(HASH_SLUGS).map(([slug, id]) => [slug, hashTool(id)])),

  "multi-hash-generator": tool(
    [area(), inputEnc, { name: "algorithms", type: "text", default: "md5, sha1, sha256, sha512, sha3_256, blake3" }],
    async (o, ctx) => {
      const d = bytesIn(o, ctx);
      const ids = listIds(o.str("algorithms", "md5,sha1,sha256,sha512") ?? "");
      const hashes: Record<string, unknown> = {};
      for (const id of ids) hashes[HASHES[id].label] = { hex: toHex(await algoDigest(id, d)), status: HASHES[id].strength };
      return { inputBytes: d.length, hashes };
    },
  ),

  "hash-algorithm-comparison": tool([area("input", false), inputEnc], async (o, ctx) => {
    const d = bytesIn(o, ctx, "input", "inputEncoding", false);
    const rows: Record<string, unknown> = {};
    for (const id of HASH_IDS) {
      const a = HASHES[id];
      rows[a.label] = {
        digestBits: a.bits,
        blockBytes: a.block,
        year: a.year,
        standard: a.standard,
        status: a.strength,
        ...(d.length && !(a.maxInput && d.length > a.maxInput) ? { digest: toHex(await digest(id, d)) } : {}),
      };
    }
    return { inputBytes: d.length, algorithms: rows };
  }),

  // HMAC
  ...Object.fromEntries(
    Object.entries(HMAC_SLUGS).map(([slug, id]) => [
      slug,
      tool(
        macOpts,
        async (o, ctx) =>
          withStatus(macReport(`HMAC-${HASHES[id].label}`, await hmac(id, keyBytes(o), bytesIn(o, ctx)), o), HASHES[id].strength),
        { strength: HASHES[id].strength },
      ),
    ]),
  ),
  "hmac-sha3-generator": tool([...macOpts, sel("variant", SHA3_VARIANTS, "sha3_256")], async (o, ctx) => {
    const id = o.choice("variant", SHA3_VARIANTS, "sha3_256");
    return macReport(`HMAC-${HASHES[id].label}`, await hmac(id, keyBytes(o), bytesIn(o, ctx)), o);
  }),
  "hmac-generator": tool(
    [
      ...macOpts,
      sel(
        "algorithm",
        HASH_IDS.filter((i) => !HASHES[i].variable),
        "sha256",
      ),
    ],
    async (o, ctx) => {
      const id = o.choice("algorithm", HASH_IDS, "sha256");
      if (HASHES[id].variable) fail("badChoice", { field: "algorithm", choices: HASH_IDS.filter((i) => !HASHES[i].variable).join(", ") });
      return withStatus(macReport(`HMAC-${HASHES[id].label}`, await hmac(id, keyBytes(o), bytesIn(o, ctx)), o), HASHES[id].strength);
    },
  ),
  "hmac-validator": tool(
    [
      ...validateOpts,
      sel(
        "algorithm",
        HASH_IDS.filter((i) => !HASHES[i].variable),
        "sha256",
      ),
    ],
    async (o, ctx) => {
      const id = o.choice("algorithm", HASH_IDS, "sha256");
      const mac = await hmac(id, keyBytes(o), bytesIn(o, ctx));
      const ok = ctEqual(mac, expectedTag(o.str("expected", "", true) ?? ""));
      return { mac: `HMAC-${HASHES[id].label}`, valid: ok, computedHex: ok ? toHex(mac) : undefined, comparison: "constant time" };
    },
  ),
  "aes-cmac-generator": tool(macOpts, async (o, ctx) =>
    macReport("AES-CMAC (RFC 4493)", await computeMac("aes-cmac", keyBytes(o), bytesIn(o, ctx)), o),
  ),
  "aes-cmac-validator": tool(validateOpts, async (o, ctx) => {
    const mac = await computeMac("aes-cmac", keyBytes(o), bytesIn(o, ctx));
    return { mac: "AES-CMAC", valid: ctEqual(mac, expectedTag(o.str("expected", "", true) ?? "")), comparison: "constant time" };
  }),
  "poly1305-generator": tool(macOpts, async (o, ctx) =>
    macReport("Poly1305 (RFC 8439)", await computeMac("poly1305", keyBytes(o), bytesIn(o, ctx)), o, {
      warning: "A Poly1305 key must be used for ONE message only.",
    }),
  ),
  "poly1305-validator": tool(validateOpts, async (o, ctx) => {
    const mac = await computeMac("poly1305", keyBytes(o), bytesIn(o, ctx));
    return { mac: "Poly1305", valid: ctEqual(mac, expectedTag(o.str("expected", "", true) ?? "")), comparison: "constant time" };
  }),
  "message-authentication-code-generator": tool(
    [...macOpts, sel("mac", MAC_KINDS, "hmac-sha256"), num("outputLength", 0, 0, 128)],
    async (o, ctx) => {
      const kind = o.choice("mac", MAC_KINDS, "hmac-sha256");
      return macReport(kind, await computeMac(kind, keyBytes(o), bytesIn(o, ctx), o.int("outputLength", 0, 0, 128)), o);
    },
  ),
  "message-authentication-code-validator": tool(
    [...validateOpts, sel("mac", MAC_KINDS, "hmac-sha256"), num("outputLength", 0, 0, 128)],
    async (o, ctx) => {
      const kind = o.choice("mac", MAC_KINDS, "hmac-sha256");
      const mac = await computeMac(kind, keyBytes(o), bytesIn(o, ctx), o.int("outputLength", 0, 0, 128));
      return { mac: kind, valid: ctEqual(mac, expectedTag(o.str("expected", "", true) ?? "")), comparison: "constant time" };
    },
  ),

  // checksums
  ...Object.fromEntries(
    Object.entries(crcSlugModels).map(([slug, models]) => [
      slug,
      checksumTool(
        [sel("variant", models)],
        (d, o) => {
          const v = o.choice("variant", models, models[0]);
          return crc(v, d);
        },
        "CRC",
      ),
    ]),
  ),
  "adler-32-calculator": checksumTool([], (d) => adler32(d), "Adler-32"),
  "fletcher-checksum-calculator": checksumTool(
    [sel("width", ["16", "32", "64"], "32")],
    (d, o) => fletcher(Number(o.choice("width", ["16", "32", "64"], "32")) as 16 | 32 | 64, d),
    "Fletcher",
  ),
  "fnv-1-hash-generator": checksumTool(
    [sel("bits", ["32", "64", "128"], "64")],
    (d, o) => fnv(Number(o.choice("bits", ["32", "64", "128"], "64")) as 32, "1", d),
    "FNV-1",
  ),
  "fnv-1a-hash-generator": checksumTool(
    [sel("bits", ["32", "64", "128"], "64")],
    (d, o) => fnv(Number(o.choice("bits", ["32", "64", "128"], "64")) as 32, "1a", d),
    "FNV-1a",
  ),
  "murmurhash-generator": checksumTool(
    [sel("variant", ["murmur3-32", "murmur3-x64-128"], "murmur3-32")],
    (d, o) => {
      const seed = o.int("seed", 0, 0, 0xffffffff);
      return o.choice("variant", ["murmur3-32", "murmur3-x64-128"], "murmur3-32") === "murmur3-32"
        ? murmur3_32(d, seed)
        : murmur3_x64_128(d, seed);
    },
    "MurmurHash3",
    [num("seed", 0, 0, 0xffffffff)],
  ),
  "xxhash-generator": checksumTool(
    [sel("variant", ["xxh32", "xxh64"], "xxh64")],
    (d, o) => xxhash(o.choice("variant", ["xxh32", "xxh64"], "xxh64"), d),
    "xxHash",
  ),
  "xxh3-hash-generator": checksumTool(
    [sel("variant", ["xxh3", "xxh128"], "xxh3")],
    (d, o) => xxhash(o.choice("variant", ["xxh3", "xxh128"], "xxh3"), d),
    "XXH3",
  ),
  "siphash-generator": tool(
    [
      area(),
      inputEnc,
      { name: "key", type: "text", required: true },
      keyEnc,
      num("compressionRounds", 2, 1, 8),
      num("finalizationRounds", 4, 1, 16),
    ],
    (o, ctx) => {
      const key = keyBytes(o);
      expectLen(key, [16], "key");
      return {
        checksum: "SipHash",
        value: siphash(key, bytesIn(o, ctx), o.int("compressionRounds", 2, 1, 8), o.int("finalizationRounds", 4, 1, 16)),
        note: "A keyed PRF for hash tables; not a general-purpose MAC.",
      };
    },
  ),

  // file tools
  ...Object.fromEntries(
    Object.entries(FILE_HASH_SLUGS).map(([slug, id]) => [
      slug,
      filesTool([outputEnc], async (o, files) => ({
        algorithm: HASHES[id].label,
        files: await Promise.all(
          files.map(async (f) => ({ name: f.name, bytes: f.data.length, digest: formatBytes(await digest(id, f.data), outEnc(o)) })),
        ),
      })),
    ]),
  ),
  "file-checksum-generator": filesTool([fileAlgoOpt(), outputEnc], async (o, files) => {
    const id = o.choice("algorithm", HASH_IDS, "sha256");
    return {
      algorithm: HASHES[id].label,
      files: await Promise.all(
        files.map(async (f) => ({ name: f.name, bytes: f.data.length, digest: formatBytes(await algoDigest(id, f.data), outEnc(o)) })),
      ),
    };
  }),
  "file-checksum-validator": filesTool([fileAlgoOpt(), { name: "expected", type: "text", required: true }], async (o, files) => {
    const id = o.choice("algorithm", HASH_IDS, "sha256");
    const d = await algoDigest(id, files[0].data);
    return {
      file: files[0].name,
      algorithm: HASHES[id].label,
      valid: ctEqual(d, expectedTag(o.str("expected", "", true) ?? "")),
      computed: toHex(d),
    };
  }),
  "file-integrity-checker": filesTool([{ name: "expected", type: "text", required: true }], async (o, files) => {
    const raw = (o.str("expected", "", true) ?? "").trim();
    const hex = raw.replace(/[\s:]/g, "").toLowerCase();
    const candidates = /^[0-9a-f]+$/.test(hex) ? algosByHexLength(hex.length) : [];
    if (!candidates.length) fail("badFormat", { what: "hash", reason: "length matches no supported algorithm" });
    const results = await Promise.all(
      candidates.map(async (id) => ({ algorithm: HASHES[id].label, match: toHex(await algoDigest(id, files[0].data)) === hex })),
    );
    return { file: files[0].name, bytes: files[0].data.length, intact: results.some((r) => r.match), tried: results };
  }),
  "file-hash-comparison": filesTool(
    [fileAlgoOpt()],
    async (o, files) => {
      const id = o.choice("algorithm", HASH_IDS, "sha256");
      const [a, b] = await Promise.all(files.slice(0, 2).map((f) => algoDigest(id, f.data)));
      return {
        algorithm: HASHES[id].label,
        fileA: files[0].name,
        fileB: files[1].name,
        digestA: toHex(a),
        digestB: toHex(b),
        identical: ctEqual(a, b),
      };
    },
    2,
  ),
  "multiple-file-hash-calculator": filesTool(
    [{ name: "algorithms", type: "text", default: "md5, sha1, sha256, sha512" }],
    async (o, files) => {
      const ids = listIds(o.str("algorithms", "sha256") ?? "");
      return {
        files: await Promise.all(
          files.map(async (f) => ({
            name: f.name,
            bytes: f.data.length,
            hashes: Object.fromEntries(await Promise.all(ids.map(async (id) => [HASHES[id].label, toHex(await algoDigest(id, f.data))]))),
          })),
        ),
      };
    },
  ),
  "checksum-manifest-generator": filesTool([fileAlgoOpt(), bool("binaryMode", true)], async (o, files) => {
    const id = o.choice("algorithm", HASH_IDS, "sha256");
    const star = o.bool("binaryMode", true) ? "*" : " ";
    const lines = await Promise.all(files.map(async (f) => `${toHex(await algoDigest(id, f.data))} ${star}${f.name}`));
    return { algorithm: HASHES[id].label, format: "GNU coreutils checksum list", manifest: lines.join("\n") };
  }),
  "checksum-manifest-validator": tool(
    [fileAlgoOpt(), area("manifest")],
    async (o, ctx) => {
      const id = o.choice("algorithm", HASH_IDS, "sha256");
      const manifest = ctx.text || o.str("manifest", "", true) || "";
      const files = await readFiles(ctx.files);
      const byName = new Map(files.map((f) => [f.name, f.data]));
      const results: Record<string, string> = Object.create(null);
      for (const line of manifest
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("#"))) {
        const m = /^([0-9a-fA-F]+)\s+[* ]?(.+)$/.exec(line);
        if (!m) fail("badFormat", { what: "manifest line", reason: line.slice(0, 60) });
        if (Object.hasOwn(results, m[2])) fail("badFormat", { what: "manifest", reason: "duplicate entry" });
        const data = byName.get(m[2]);
        results[m[2]] = !data ? "MISSING" : toHex(await algoDigest(id, data)) === m[1].toLowerCase() ? "OK" : "FAILED";
      }
      return {
        algorithm: HASHES[id].label,
        allOk: Object.keys(results).length > 0 && Object.values(results).every((v) => v === "OK"),
        results,
      };
    },
    { files: { ...FILE_RULES } },
  ),
};

void text;
void parseBytes;
void utf8;
export type { InEnc };
