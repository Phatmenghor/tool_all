/* Developer Tools - hashing, security, keys and generators (10 tools), ported from dev_security.py.
 * Hashes from @noble/hashes (same digests as hashlib); keys and certificates with Web Crypto + asn1js/pkijs; randomness from crypto.getRandomValues. */
import * as asn1js from "asn1js";
import { Certificate } from "pkijs";
import { blake2b, blake2s } from "@noble/hashes/blake2.js";
import { blake3 } from "@noble/hashes/blake3.js";
import { hmac } from "@noble/hashes/hmac.js";
import { md5, ripemd160, sha1 } from "@noble/hashes/legacy.js";
import { sha224, sha256, sha384, sha512, sha512_224, sha512_256 } from "@noble/hashes/sha2.js";
import { keccak_256, sha3_224, sha3_256, sha3_384, sha3_512 } from "@noble/hashes/sha3.js";
import { ClientToolError, type TextOut } from "../shared/report";
import { Opts, R, dumpJson, textIn } from "../shared/opts";
import { commaNum, pf, pyCapitalize as pyCapitalizeWord, pyFixed, pyRound } from "../shared/py";
import { PyDict, type PyVal } from "../shared/pyjson";
import { makeRng } from "../shared/py-random";
import { cpLen, cps } from "../shared/pytext";
import { b64decodeStrict, b64encode, hexOf } from "./encoding";

const E = (code: string, msg: string) => new ClientToolError(code, msg);
const utf8 = (s: string) => new TextEncoder().encode(s);
type Hash = (msg: Uint8Array) => Uint8Array;
/** CRC-32 (the checksum used by ZIP and PNG) as 4 bytes. */
function crc32(msg: Uint8Array): Uint8Array {
  let c = ~0;
  for (const b of msg) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  const v = ~c >>> 0;
  return new Uint8Array([v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
}
const HASHES: Record<string, Hash> = {
  md5,
  sha1,
  sha224,
  sha256,
  sha384,
  sha512,
  "sha512-224": sha512_224,
  "sha512-256": sha512_256,
  "sha3-224": sha3_224,
  "sha3-256": sha3_256,
  "sha3-384": sha3_384,
  "sha3-512": sha3_512,
  "keccak-256": keccak_256,
  blake2b: (m) => blake2b(m),
  blake2s: (m) => blake2s(m),
  blake3: (m) => blake3(m),
  ripemd160,
  crc32,
};
const WEAK = new Set(["md5", "sha1", "ripemd160", "crc32"]);
const encDigest = (d: Uint8Array, how: string, upper = false) => {
  const s = how === "hex" ? hexOf(d) : b64encode(d);
  return upper && how === "hex" ? s.toUpperCase() : s;
};
const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const randBits = (k: number) => makeRng(null).getrandbits(k);

function hashGenerator(o: Opts): TextOut {
  const data = utf8(textIn(o, "input", false, undefined, "some text to hash"));
  const algo = o.choice("algorithm", ["all", ...Object.keys(HASHES)], "sha256");
  const how = o.choice("encoding", ["hex", "base64"] as const, "hex");
  const up = o.bool("uppercase", false);
  const lines =
    algo === "all"
      ? Object.keys(HASHES).map((n) => `${n}: ${encDigest(HASHES[n](data), how, up)}`)
      : [encDigest(HASHES[algo](data), how, up)];
  const meta: Record<string, string | number> = { bytes: data.length };
  if (WEAK.has(algo)) meta.warning = `${algo.toUpperCase()} is not safe for passwords or signatures; use SHA-256 or better.`;
  return R(lines.join("\n") + "\n", "hash.txt", meta);
}

function hmacGenerator(o: Opts): TextOut {
  const msg = utf8(textIn(o, "input", false, undefined, "a message"));
  const secret = utf8(o.str("secret", null, true, null, 10_000) || "");
  const algo = o.choice("algorithm", ["sha256", "sha1", "sha384", "sha512", "md5"] as const, "sha256");
  const how = o.choice("encoding", ["hex", "base64"] as const, "hex");
  const d = hmac(HASHES[algo] as Parameters<typeof hmac>[0], secret, msg);
  return R(encDigest(d, how, o.bool("uppercase", false)) + "\n", "hmac.txt", { algorithm: `HMAC-${algo.toUpperCase()}` });
}

// ------------------------------------------------------------------------------------------------- UUID / ULID
const uuidText = (n: bigint) => {
  const h = n.toString(16).padStart(32, "0");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
const bytesToBig = (b: Uint8Array) => BigInt("0x" + (hexOf(b) || "0"));
function withVersion(n: bigint, version: number): bigint {
  n &= ~(0xc000n << 48n);
  n |= 0x8000n << 48n;
  n &= ~(0xf000n << 64n);
  return n | (BigInt(version) << 76n);
}
const NAMESPACES: Record<string, string> = {
  dns: "6ba7b8109dad11d180b400c04fd430c8",
  url: "6ba7b8119dad11d180b400c04fd430c8",
  oid: "6ba7b8129dad11d180b400c04fd430c8",
  x500: "6ba7b8149dad11d180b400c04fd430c8",
};
let lastV1 = 0n;

function uuidGenerator(o: Opts): TextOut {
  const ver = o.choice("version", ["v4", "v7", "v1", "v3", "v5", "nil"] as const, "v4");
  const count = o.int("count", 1, 1, 1000) || 1;
  let out: bigint[] = [];
  if (ver === "v3" || ver === "v5") {
    // the name is optional: without one, "example.com" is used so v3 / v5 always give an answer
    const name = o.str("name", "example.com", false, null, 5000) || "example.com";
    const ns = Uint8Array.from(NAMESPACES[o.choice("namespace", Object.keys(NAMESPACES), "dns")].match(/../g)!.map((h) => parseInt(h, 16)));
    const data = new Uint8Array([...ns, ...utf8(name)]);
    const digest = (ver === "v3" ? md5 : sha1)(data).slice(0, 16);
    out = Array(count).fill(withVersion(bytesToBig(digest), ver === "v3" ? 3 : 5));
  } else {
    for (let i = 0; i < count; i++) {
      if (ver === "v4") out.push(withVersion(bytesToBig(randomBytes(16)), 4));
      else if (ver === "v7") {
        const ms = BigInt(Date.now()) & ((1n << 48n) - 1n);
        out.push((ms << 80n) | (0x7n << 76n) | (randBits(12) << 64n) | (0b10n << 62n) | randBits(62));
      } else if (ver === "v1") {
        let ts = BigInt(Date.now()) * 10000n + 0x01b21dd213814000n;
        if (ts <= lastV1) ts = lastV1 + 1n;
        lastV1 = ts;
        const clockSeq = randBits(14);
        const node = randBits(48) | (1n << 40n);
        const timeLow = ts & 0xffffffffn;
        const timeMid = (ts >> 32n) & 0xffffn;
        const timeHi = (ts >> 48n) & 0x0fffn;
        const n = (timeLow << 96n) | (timeMid << 80n) | (timeHi << 64n) | ((clockSeq & 0x3fffn) << 48n) | node;
        out.push(withVersion(n, 1));
      } else out.push(0n);
    }
  }
  const hy = o.bool("hyphens", true);
  const up = o.bool("uppercase", false);
  let lines = out.map((u) => (hy ? uuidText(u) : u.toString(16).padStart(32, "0")));
  if (up) lines = lines.map((x) => x.toUpperCase());
  const meta: Record<string, string | number> = { count, version: ver };
  if (ver === "v3" || ver === "v5") meta.note = "v3/v5 are deterministic: the same namespace and name always give the same UUID.";
  return R(lines.join("\n") + "\n", "uuids.txt", meta);
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
function ulidEncode(n: bigint, length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out = CROCKFORD[Number(n & 31n)] + out;
    n >>= 5n;
  }
  return out;
}

function ulidGenerator(o: Opts): TextOut {
  const count = o.int("count", 1, 1, 1000) || 1;
  const ts = o.int("timestamp", null, 0, 2 ** 48 - 1);
  const ms = ts !== null ? ts : Date.now();
  let rand = randBits(80);
  let out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(ulidEncode(BigInt(ms), 10) + ulidEncode(rand, 16));
    rand = (rand + 1n) & ((1n << 80n) - 1n);
  }
  if (o.bool("lowercase", false)) out = out.map((u) => u.toLowerCase());
  const d = new Date(ms);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  const utc = `${p(d.getUTCFullYear(), 4)}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}.${p(d.getUTCMilliseconds(), 3)} UTC`;
  return R(out.join("\n") + "\n", "ulids.txt", { count, timestampMs: ms, utc });
}

// ------------------------------------------------------------------------------------------------- passwords
const LOWER = "abcdefghijklmnopqrstuvwxyz";
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "0123456789";
const SYMBOLS = "!@#$%^&*()-_=+[]{};:,.?/";
const AMBIG = new Set("O0oIl1|`'\"");
const PASSPHRASE_WORDS = Array.from(
  new Set(
    "amber anchor apple apricot arrow atlas autumn badge bamboo beacon berry birch blade bloom board boulder breeze brick bridge bright bronze brook bucket budget canyon cedar chalk charm cherry chess chime cider citadel cloud clover cobalt comet coral cosmos cradle creek crest crystal current curve cypress dagger daisy dawn delta denim dewdrop diamond dolphin domino dragon dusk eagle earth echo eclipse ember emerald falcon feather fern festival fiddle fjord flame flint flower forest fossil fountain foxglove frost galaxy garden garnet gecko gentle geyser glacier glass glade globe granite grape gravel grove harbor harvest hazel heather helium hemlock horizon husky iceberg indigo iris island ivory jacket jasmine jester jewel journey juniper kayak kettle kestrel kingdom kiosk kiwi lagoon lantern lark laurel lava lemon lentil leopard lilac lily linden linen lion lotus lunar lynx magnet maple marble meadow melon memory meteor mint mirror mistral mocha moonbeam moss mountain muffin nebula nectar nettle nickel nightfall nimble nomad nutria oasis ocean ochre octave olive opal orbit orchid otter owl oyster paddle pagoda palm panther papaya parcel parrot pathfinder pearl pebble pelican pepper petal phoenix picnic pine pioneer pistachio pixel planet plaster plum plume pocket polar pond poplar poppy prairie prism puddle puffin pulse pumpkin quartz quest quiver rabbit radish raindrop raven reef ripple river robin rocket rose ruby rudder saffron sage sailfish salmon sapphire scarlet sconce scout sequoia shadow shamrock shelter shimmer sierra silk silver skyline slate smile smoke snowdrop solar sonnet sparrow sphinx spice spider spruce squirrel starlight steam stencil stone stork stream studio sugar summit sunbeam sundial sunset surf swallow swan sycamore tablet tangerine tango tapir tartan teapot tempest temple terracotta thistle thorn thrush thunder thyme tidewater tiger timber tinsel titanium topaz torch tornado tortoise tower trail treasure trellis trident tropic tulip tundra turbine turtle twilight typhoon umbrella urchin valley velvet veranda vertex vessel vibrant vine violet viper vista voyage walnut walrus waterfall wave weasel wheat whisker willow windfall window winter wisteria wizard wombat wonder woodlark woodland wren yacht yarrow yellow yew yonder zenith zephyr zinc zinnia zodiac".split(
      /\s+/,
    ),
  ),
);

function passwordGenerator(o: Opts): TextOut {
  const mode = (o.str("mode", "random") ?? "random").trim().toLowerCase() || "random";
  const count = o.int("count", 1, 1, 100) || 1;
  const rng = makeRng(null);

  if (mode === "passphrase") {
    const wordCount = o.int("wordCount", 4, 3, 12) || 4;
    const rawSep = o.str("separator", "-") ?? "-";
    const sep = rawSep === "none" ? "" : rawSep;
    const cap = o.bool("capitalize", true);
    const incNum = o.bool("includeNumber", true);
    const out = Array.from({ length: count }, () => {
      const words = Array.from({ length: wordCount }, () => {
        const w = rng.choice(PASSPHRASE_WORDS);
        return cap ? w[0].toUpperCase() + w.slice(1) : w;
      });
      if (incNum) {
        const idx = rng.randbelow(words.length);
        const num = 10 + rng.randbelow(90);
        words[idx] = `${words[idx]}${num}`;
      }
      return words.join(sep);
    });
    const entropyBits = pyRound(wordCount * Math.log2(PASSPHRASE_WORDS.length) + (incNum ? Math.log2(90) : 0), 1);
    return R(out.join("\n") + "\n", "passwords.txt", { mode: "passphrase", words: wordCount, count, entropyBits });
  }

  if (mode === "pin") {
    const length = o.int("length", 6, 4, 256) || 6;
    const noDup = o.bool("noDuplicate", false);
    if (noDup && length > 10) {
      throw E("INVALID_OPTION", "A PIN with no repeated digits can be at most 10 digits long.");
    }
    const digitList = [...DIGITS];
    const out = Array.from({ length: count }, () => {
      if (!noDup) return Array.from({ length }, () => rng.choice(digitList)).join("");
      const pool = [...digitList];
      rng.shuffle(pool);
      return pool.slice(0, length).join("");
    });
    return R(out.join("\n") + "\n", "passwords.txt", {
      mode: "pin",
      length,
      entropyBits: pyRound(length * Math.log2(10), 1),
      alphabetSize: 10,
    });
  }

  const length = o.int("length", 16, 4, 256) || 16;
  const excludeAmbiguous = o.bool("excludeAmbiguous", false);
  const excludeChars = o.str("excludeChars", "") ?? "";
  const excludeSet = new Set([...(excludeAmbiguous ? AMBIG : []), ...excludeChars]);
  const customSymbols = o.str("customSymbols", "") ?? "";
  const symPool = customSymbols ? Array.from(new Set(customSymbols)).join("") : SYMBOLS;
  const noDup = o.bool("noDuplicate", false);
  const beginLetter = o.bool("beginWithLetter", false);

  const pools: string[] = [];
  for (const [flag, chars] of [
    ["lowercase", LOWER],
    ["uppercase", UPPER],
    ["digits", DIGITS],
    ["symbols", symPool],
  ]) {
    if (o.bool(flag, true)) {
      pools.push([...chars].filter((c) => !excludeSet.has(c)).join(""));
    }
  }
  const used = pools.filter(Boolean);
  if (!used.length) throw E("INVALID_OPTION", "Choose at least one kind of character.");
  if (length < used.length)
    throw E("INVALID_OPTION", `The length must be at least ${used.length} to include every chosen kind of character.`);
  const all = Array.from(new Set(used.join(""))).join("");
  if (noDup && length > all.length) {
    throw E("INVALID_OPTION", `Cannot avoid repeated characters when length (${length}) exceeds available characters (${all.length}).`);
  }
  const letterPool = [...all].filter((c) => /[A-Za-z]/.test(c));
  if (beginLetter && letterPool.length === 0) {
    throw E("INVALID_OPTION", "Enable lowercase or uppercase letters to start with a letter.");
  }

  const out = Array.from({ length: count }, () => {
    const chars: string[] = [];
    const seen = new Set<string>();
    const pickFrom = (candidates: string[]) => {
      const avail = noDup ? candidates.filter((c) => !seen.has(c)) : candidates;
      const chosen = rng.choice(avail.length ? avail : candidates);
      chars.push(chosen);
      seen.add(chosen);
      return chosen;
    };

    if (beginLetter) {
      pickFrom(letterPool);
    }
    for (const p of used) {
      if (chars.some((c) => p.includes(c))) continue;
      pickFrom([...p]);
    }
    const allList = [...all];
    while (chars.length < length) {
      pickFrom(allList);
    }
    if (beginLetter) {
      const rest = chars.slice(1);
      rng.shuffle(rest);
      return [chars[0], ...rest].join("");
    }
    rng.shuffle(chars);
    return chars.join("");
  });
  return R(out.join("\n") + "\n", "passwords.txt", {
    length,
    entropyBits: pyRound(length * Math.log2(all.length), 1),
    alphabetSize: all.length,
  });
}

const COMMON = new Set(
  `123456 password 123456789 12345678 12345 1234567 qwerty abc123 111111 password1 123123 iloveyou admin welcome login letmein monkey dragon
master sunshine princess football baseball shadow michael superman 1234 000000 qwerty123 passw0rd trustno1 654321 123321 666666 1q2w3e4r
qazwsx zaq12wsx 1qaz2wsx password123 abc12345 asdfgh asdfghjkl zxcvbnm hello freedom whatever starwars computer 696969 batman soccer jordan
hunter2 changeme secret test1234 qwertyuiop 1234567890 987654321 121212 flower hottie lovely ninja cheese cookie pokemon google master123`.split(
    /\s+/,
  ),
);

function humanTime(seconds: number): string {
  if (seconds < 1) return "instantly";
  for (const [unit, size] of [
    ["year", 31_557_600],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
    ["second", 1],
  ] as [string, number][]) {
    if (seconds >= size) {
      const n = seconds / size;
      if (unit === "year" && n >= 1e9) return "billions of years";
      if (unit === "year" && n >= 1e6) return `${pyFixed(n / 1e6, 0)} million years`;
      if (unit === "year" && n >= 1000) return `${commaNum(n, 0)} years`;
      return `${pyFixed(n, 0)} ${unit}${pyRound(n) !== 1 ? "s" : ""}`;
    }
  }
  return "instantly";
}

function sequenceRuns(s: string): string {
  for (const seq of ["abcdefghijklmnopqrstuvwxyz", "0123456789", "zyxwvutsrqponmlkjihgfedcba", "9876543210"]) {
    for (let i = 0; i < seq.length - 3; i++) if (s.includes(seq.slice(i, i + 4))) return seq.slice(i, i + 4);
  }
  return "";
}

function passwordStrengthAnalyzer(o: Opts): TextOut {
  const pw = o.str("input", null, true, null, 1000) || "";
  const kinds: [string, boolean, number][] = [
    ["lowercase", /[a-z]/.test(pw), 26],
    ["uppercase", /[A-Z]/.test(pw), 26],
    ["digits", /\d/u.test(pw), 10],
    ["symbols", /[ -/:-@[-`{-~]/.test(pw), 33],
    ["other", /[^\x00-\x7f]/.test(pw), 100],
  ];
  const pool = kinds.filter(([, v]) => v).reduce((s, [, , n]) => s + n, 0) || 1;
  const len = cpLen(pw);
  const rawBits = len * Math.log2(pool);
  const issues: string[] = [];
  let penalty = 0;
  const low = pw.toLowerCase();
  const stripped = low.replace(/[^a-z0-9]/g, "");
  if (COMMON.has(low) || COMMON.has(stripped)) {
    issues.push("This is one of the most commonly used passwords.");
    penalty = rawBits;
  } else if ([...COMMON].some((c) => c.length >= 6 && low.includes(c))) {
    issues.push("It contains a very common password.");
    penalty += rawBits * 0.3;
  }
  if (new Set(cps(pw)).size <= Math.max(2, Math.floor(len / 4)) && len >= 4) {
    issues.push("It repeats the same few characters.");
    penalty += rawBits * 0.4;
  }
  const runs = sequenceRuns(low);
  if (runs) {
    issues.push(`It contains simple sequences such as '${runs}'.`);
    penalty += Math.min(rawBits * 0.25, 4 * runs.length);
  }
  if (/(.)\1{2,}/su.test(pw)) {
    issues.push("It has the same character three or more times in a row.");
    penalty += 6;
  }
  if (/(?:19|20)\d{2}\s*$/u.test(pw)) {
    issues.push("It ends with a year, which is easy to guess.");
    penalty += 8;
  }
  if (/qwert|asdf|zxcv|1qaz|qazwsx/.test(low)) {
    issues.push("It follows a keyboard pattern.");
    penalty += 10;
  }
  if (len < 12) issues.push("Use at least 12 characters (14+ is better).");
  const entropy = Math.max(0, rawBits - penalty);
  let score = entropy < 28 ? 0 : entropy < 36 ? 1 : entropy < 60 ? 2 : entropy < 80 ? 3 : 4;
  if (COMMON.has(low) || COMMON.has(stripped)) score = 0;
  const guesses = 2 ** Math.max(entropy - 1, 0);
  const report = new PyDict([
    ["score", score],
    ["rating", ["Very weak", "Weak", "Fair", "Strong", "Very strong"][score]],
    ["length", len],
    ["characterTypes", kinds.filter(([, v]) => v).map(([k]) => k)],
    ["entropyBits", pf(pyRound(entropy, 1))],
    [
      "estimatedCrackTime",
      new PyDict([
        ["onlineThrottled (100 guesses/s)", humanTime(guesses / 100)],
        ["offlineFastHash (10 billion guesses/s)", humanTime(guesses / 1e10)],
      ]),
    ],
    ["issues", issues.length ? issues : ["No obvious weaknesses found."]],
    ["note", "Analysed locally; the password is not stored or sent anywhere. This is an estimate, not a guarantee."],
  ] as [string, PyVal][]);
  return R(dumpJson(report) + "\n", "password-analysis.json", { score });
}

function basicAuthHeaderGenerator(o: Opts): TextOut {
  const user = o.str("username", null, true, null, 1000) || "";
  const pw = o.str("password", "", false, null, 1000) || "";
  if (user.includes(":"))
    throw E("INVALID_OPTION", "A Basic Auth username cannot contain a colon (:) - the colon separates it from the password (RFC 7617).");
  const token = b64encode(utf8(`${user}:${pw}`));
  const fmt = o.choice("format", ["header", "base64", "curl", "fetch"] as const, "header");
  const out =
    fmt === "base64"
      ? token
      : fmt === "curl"
        ? `curl -H "Authorization: Basic ${token}" https://example.com/api`
        : fmt === "fetch"
          ? `fetch("https://example.com/api", {\n  headers: { Authorization: "Basic ${token}" }\n});`
          : `Authorization: Basic ${token}`;
  return R(out + "\n", "basic-auth.txt", { warning: "Basic Auth is only Base64 - always send it over HTTPS." });
}

// ------------------------------------------------------------------------------------------------- RSA
const pem = (label: string, der: Uint8Array, headers = "") =>
  `-----BEGIN ${label}-----\n${headers}${(b64encode(der).match(/.{1,64}/g) ?? []).join("\n")}\n-----END ${label}-----\n`;

const toDer = (n: asn1js.BaseBlock) => new Uint8Array(n.toBER(false));

/** RSAPrivateKey (PKCS#1) inside a PKCS#8 PrivateKeyInfo. */
function pkcs8ToPkcs1(pkcs8: Uint8Array): Uint8Array {
  const info = asn1js.fromBER(pkcs8.buffer.slice(pkcs8.byteOffset, pkcs8.byteOffset + pkcs8.byteLength) as ArrayBuffer)
    .result as asn1js.Sequence;
  return new Uint8Array((info.valueBlock.value[2] as asn1js.OctetString).valueBlock.valueHexView);
}

async function encryptPkcs8(der: Uint8Array, pass: string): Promise<Uint8Array> {
  const salt = randomBytes(16);
  const iv = randomBytes(16);
  const iterations = 600_000;
  const base = await crypto.subtle.importKey("raw", utf8(pass), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    base,
    { name: "AES-CBC", length: 256 },
    false,
    ["encrypt"],
  );
  const enc = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv }, key, der as Uint8Array<ArrayBuffer>));
  const oid = (id: string) => new asn1js.ObjectIdentifier({ value: id });
  const algo = new asn1js.Sequence({
    value: [
      oid("1.2.840.113549.1.5.13"),
      new asn1js.Sequence({
        value: [
          new asn1js.Sequence({
            value: [
              oid("1.2.840.113549.1.5.12"),
              new asn1js.Sequence({
                value: [
                  new asn1js.OctetString({ valueHex: salt }),
                  new asn1js.Integer({ value: iterations }),
                  new asn1js.Sequence({ value: [oid("1.2.840.113549.2.9"), new asn1js.Null()] }),
                ],
              }),
            ],
          }),
          new asn1js.Sequence({ value: [oid("2.16.840.1.101.3.4.1.42"), new asn1js.OctetString({ valueHex: iv })] }),
        ],
      }),
    ],
  });
  return toDer(new asn1js.Sequence({ value: [algo, new asn1js.OctetString({ valueHex: enc })] }));
}

/** OpenSSL "traditional" PEM encryption (Proc-Type / DEK-Info, AES-256-CBC, EVP_BytesToKey with MD5). */
async function encryptTraditional(der: Uint8Array, pass: string): Promise<[Uint8Array, string]> {
  const iv = randomBytes(16);
  const salt = iv.slice(0, 8);
  let key = new Uint8Array(0);
  let prev = new Uint8Array(0);
  while (key.length < 32) {
    prev = md5(new Uint8Array([...prev, ...utf8(pass), ...salt]));
    key = new Uint8Array([...key, ...prev]);
  }
  const k = await crypto.subtle.importKey("raw", key.slice(0, 32) as Uint8Array<ArrayBuffer>, "AES-CBC", false, ["encrypt"]);
  const enc = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv }, k, der as Uint8Array<ArrayBuffer>));
  return [enc, `Proc-Type: 4,ENCRYPTED\nDEK-Info: AES-256-CBC,${hexOf(iv).toUpperCase()}\n\n`];
}

async function rsaKeypairGenerator(o: Opts): Promise<TextOut> {
  const bits = Number(o.choice("keySize", ["2048", "3072", "4096"] as const, "2048"));
  const fmt = o.choice("privateFormat", ["pkcs8", "pkcs1"] as const, "pkcs8");
  const pass = o.str("passphrase", null, false, null, 1000);
  const pair = (await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey));
  let priv: string;
  if (fmt === "pkcs8") priv = pass ? pem("ENCRYPTED PRIVATE KEY", await encryptPkcs8(pkcs8, pass)) : pem("PRIVATE KEY", pkcs8);
  else if (pass) {
    const [enc, headers] = await encryptTraditional(pkcs8ToPkcs1(pkcs8), pass);
    priv = pem("RSA PRIVATE KEY", enc, headers);
  } else priv = pem("RSA PRIVATE KEY", pkcs8ToPkcs1(pkcs8));
  const pub = pem("PUBLIC KEY", spki);
  const fp = b64encode(sha256(spki)).replace(/=+$/, "");
  const text = `# Public key (share this)\n${pub}\n# Private key (keep this secret${pass ? ", encrypted with your passphrase" : ""})\n${priv}`;
  return R(text, "rsa-keypair.pem", { bits, publicKeyFingerprint: "SHA256:" + fp, privateKeyEncrypted: !!pass });
}

// ------------------------------------------------------------------------------------------------- X.509
const NAME_ATTR: Record<string, string> = {
  "2.5.4.3": "CN",
  "2.5.4.7": "L",
  "2.5.4.8": "ST",
  "2.5.4.10": "O",
  "2.5.4.11": "OU",
  "2.5.4.6": "C",
  "2.5.4.9": "STREET",
  "0.9.2342.19200300.100.1.25": "DC",
  "0.9.2342.19200300.100.1.1": "UID",
};
const SIG_ALGS: Record<string, string> = {
  "1.2.840.113549.1.1.5": "sha1WithRSAEncryption",
  "1.2.840.113549.1.1.11": "sha256WithRSAEncryption",
  "1.2.840.113549.1.1.12": "sha384WithRSAEncryption",
  "1.2.840.113549.1.1.13": "sha512WithRSAEncryption",
  "1.2.840.113549.1.1.14": "sha224WithRSAEncryption",
  "1.2.840.113549.1.1.4": "md5WithRSAEncryption",
  "1.2.840.113549.1.1.10": "RSASSA-PSS",
  "1.2.840.10045.4.3.2": "ecdsa-with-SHA256",
  "1.2.840.10045.4.3.3": "ecdsa-with-SHA384",
  "1.2.840.10045.4.3.4": "ecdsa-with-SHA512",
  "1.2.840.10045.4.3.1": "ecdsa-with-SHA224",
  "1.2.840.10045.4.1": "ecdsa-with-SHA1",
  "1.3.101.112": "ed25519",
  "1.3.101.113": "ed448",
  "2.16.840.1.101.3.4.3.2": "dsa_with_sha256",
  "1.2.840.10040.4.3": "dsa-with-sha1",
};
const EXT_NAMES: Record<string, string> = {
  "2.5.29.17": "subjectAltName",
  "2.5.29.19": "basicConstraints",
  "2.5.29.15": "keyUsage",
  "2.5.29.37": "extendedKeyUsage",
  "2.5.29.14": "subjectKeyIdentifier",
  "2.5.29.35": "authorityKeyIdentifier",
  "1.3.6.1.5.5.7.1.1": "authorityInfoAccess",
  "2.5.29.31": "cRLDistributionPoints",
  "2.5.29.32": "certificatePolicies",
  "1.3.6.1.4.1.11129.2.4.2": "signedCertificateTimestampList",
  "2.5.29.30": "nameConstraints",
  "2.5.29.18": "issuerAltName",
  "2.5.29.36": "policyConstraints",
  "2.5.29.54": "inhibitAnyPolicy",
  "1.3.6.1.5.5.7.1.24": "TLSFeature",
  "2.5.29.46": "freshestCRL",
  "1.3.6.1.5.5.7.1.11": "subjectInfoAccess",
  "1.3.6.1.4.1.11129.2.4.3": "CT Precertificate Poison",
  "2.5.29.20": "cRLNumber",
  "2.5.29.27": "deltaCRLIndicator",
  "1.3.6.1.5.5.7.48.1.5": "OCSPNoCheck",
};
const EKU: Record<string, string> = {
  "1.3.6.1.5.5.7.3.1": "serverAuth",
  "1.3.6.1.5.5.7.3.2": "clientAuth",
  "1.3.6.1.5.5.7.3.3": "codeSigning",
  "1.3.6.1.5.5.7.3.4": "emailProtection",
  "1.3.6.1.5.5.7.3.8": "timeStamping",
  "1.3.6.1.5.5.7.3.9": "OCSPSigning",
  "2.5.29.37.0": "anyExtendedKeyUsage",
  "1.3.6.1.4.1.311.20.2.2": "smartcardLogon",
  "1.3.6.1.5.2.3.5": "kerberosPKINITKDC",
  "1.3.6.1.5.5.7.3.17": "ipsecIKE",
  "1.3.6.1.5.5.7.3.21": "sshClient",
  "1.3.6.1.5.5.7.3.22": "sshServer",
};
const CURVES: Record<string, [string, number]> = {
  "1.2.840.10045.3.1.7": ["secp256r1", 256],
  "1.3.132.0.34": ["secp384r1", 384],
  "1.3.132.0.35": ["secp521r1", 521],
  "1.3.132.0.10": ["secp256k1", 256],
};
const KEY_USAGE = [
  "digital_signature",
  "content_commitment",
  "key_encipherment",
  "data_encipherment",
  "key_agreement",
  "key_cert_sign",
  "crl_sign",
];

function escapeDn(val: string): string {
  if (!val) return "";
  val = val
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\+/g, "\\+")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;")
    .replace(/</g, "\\<")
    .replace(/>/g, "\\>")
    .replace(/\0/g, "\\00");
  if (val[0] === "#" || val[0] === " ") val = "\\" + val;
  if (val.endsWith(" ")) val = val.slice(0, -1) + "\\ ";
  return val;
}

type Rdn = [string, string][];
function rdns(name: { typesAndValues: { type: string; value: { valueBlock: { value: unknown } } }[] }, raw: asn1js.Sequence): Rdn[] {
  const out: Rdn[] = [];
  for (const set of raw.valueBlock.value as asn1js.Set[]) {
    const rdn: Rdn = [];
    for (const atv of set.valueBlock.value as asn1js.Sequence[]) {
      const [t, v] = atv.valueBlock.value as [asn1js.ObjectIdentifier, asn1js.BaseStringBlock];
      rdn.push([
        t.valueBlock.toString(),
        "getValue" in v ? (v as asn1js.BaseStringBlock).getValue() : String((v as { valueBlock: { value: unknown } }).valueBlock.value),
      ]);
    }
    out.push(rdn);
  }
  void name;
  return out;
}
const rfc4514 = (r: Rdn[]) =>
  [...r]
    .reverse()
    .map((rdn) => rdn.map(([t, v]) => `${NAME_ATTR[t] ?? t}=${escapeDn(v)}`).join("+"))
    .join(",");
function nameDict(r: Rdn[]): PyDict {
  const groups = new Map<string, string[]>();
  for (const rdn of r) for (const [t, v] of rdn) groups.set(NAME_ATTR[t] ?? t, [...(groups.get(NAME_ATTR[t] ?? t) ?? []), v]);
  return new PyDict([...groups].map(([k, v]) => [k, v.length === 1 ? v[0] : v]));
}
const fmtUtc = (d: Date) =>
  d
    .toISOString()
    .replace("T", " ")
    .replace(/\.\d+Z$/, " UTC");
const colonHex = (b: Uint8Array) => hexOf(b, ":");

function x509CertificateDecoder(o: Opts): TextOut {
  const text = textIn(o, "input", true, 200_000, "a PEM certificate").trim();
  if (text.includes("PRIVATE KEY"))
    throw E(
      "PRIVATE_KEY",
      "This looks like a private key. Never paste a private key into a website - paste the certificate (BEGIN CERTIFICATE) instead.",
    );
  const blocks = [...text.matchAll(/-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/g)].map((m) => m[1]);
  const ders: Uint8Array[] = [];
  if (blocks.length) {
    for (const b of blocks.slice(0, 10)) {
      const d = b64decodeStrict(b.replace(/\s+/g, ""));
      if (!d) throw E("INVALID_PEM", "The certificate body is not valid Base64.");
      ders.push(d);
    }
  } else if (text.includes("-----BEGIN"))
    throw E("INVALID_PEM", "Expected a '-----BEGIN CERTIFICATE-----' block (and a matching END line).");
  else {
    const d = b64decodeStrict(text.replace(/\s+/g, ""));
    if (!d) throw E("INVALID_PEM", "Paste a PEM certificate that starts with -----BEGIN CERTIFICATE-----.");
    ders.push(d);
  }
  const now = new Date();
  const certs = ders.map((der) => {
    let c: Certificate;
    try {
      const asn = asn1js.fromBER(der.buffer.slice(der.byteOffset, der.byteOffset + der.byteLength) as ArrayBuffer);
      if (asn.offset === -1) throw new Error();
      c = new Certificate({ schema: asn.result });
    } catch {
      throw E("INVALID_PEM", "Could not read the certificate - the data is not a valid X.509 certificate.");
    }
    const subj = rdns(c.subject as never, c.subject.toSchema() as asn1js.Sequence);
    const iss = rdns(c.issuer as never, c.issuer.toSchema() as asn1js.Sequence);
    const spki = c.subjectPublicKeyInfo;
    const algo = spki.algorithm.algorithmId;
    let pki: PyDict;
    if (algo === "1.2.840.113549.1.1.1") {
      const rsa = asn1js.fromBER(spki.subjectPublicKey.valueBlock.valueHexView.slice().buffer).result as asn1js.Sequence;
      const [mod, exp] = rsa.valueBlock.value as [asn1js.Integer, asn1js.Integer];
      const m = mod.valueBlock.valueHexView;
      const bits = (m.length - (m[0] === 0 ? 1 : 0)) * 8 - Math.clz32(m[m[0] === 0 ? 1 : 0]) + 24;
      pki = new PyDict([
        ["type", "RSA"],
        ["bits", bits],
        ["exponent", Number(BigInt("0x" + hexOf(exp.valueBlock.valueHexView)))],
      ]);
    } else if (algo === "1.2.840.10045.2.1") {
      const curveOid = (spki.algorithm.algorithmParams as asn1js.ObjectIdentifier)?.valueBlock?.toString?.() ?? "";
      const [curve, bits] = CURVES[curveOid] ?? [curveOid, 0];
      pki = new PyDict([
        ["type", "EC"],
        ["curve", curve],
        ["bits", bits],
      ] as [string, PyVal][]);
    } else if (algo === "1.3.101.112") pki = new PyDict([["type", "Ed25519"]]);
    else if (algo === "1.3.101.113") pki = new PyDict([["type", "Ed448"]]);
    else pki = new PyDict([["type", algo]]);
    const nb = c.notBefore.value;
    const na = c.notAfter.value;
    const ext = new PyDict();
    for (const e of c.extensions ?? []) {
      const n = EXT_NAMES[e.extnID] ?? e.extnID;
      const v = e.parsedValue as Record<string, unknown> | undefined;
      try {
        if (e.extnID === "2.5.29.17" && v) {
          const names = (v as { altNames: { type: number; value: unknown }[] }).altNames;
          const ip = (val: unknown) => {
            const b = (val as asn1js.OctetString).valueBlock.valueHexView;
            return b.length === 4
              ? Array.from(b).join(".")
              : b.length === 16
                ? b.reduce((a, x, i) => a + (i % 2 ? x.toString(16).padStart(2, "0") : (i ? ":" : "") + x.toString(16)), "")
                : hexOf(b);
          };
          ext.set(
            n,
            new PyDict([
              ["dns", names.filter((x) => x.type === 2).map((x) => String(x.value))],
              ["ip", names.filter((x) => x.type === 7).map((x) => ip(x.value))],
              ["email", names.filter((x) => x.type === 1).map((x) => String(x.value))],
            ] as [string, PyVal][]),
          );
        } else if (e.extnID === "2.5.29.19") {
          const bc = v as { cA?: boolean; pathLenConstraint?: number | asn1js.Integer };
          const pl = bc?.pathLenConstraint;
          ext.set(
            n,
            new PyDict([
              ["ca", !!bc?.cA],
              ["pathLength", pl === undefined ? null : typeof pl === "number" ? pl : pl.valueBlock.valueDec],
            ] as [string, PyVal][]),
          );
        } else if (e.extnID === "2.5.29.15") {
          const bs = v as unknown as asn1js.BitString;
          const bytes = bs.valueBlock.valueHexView;
          const bit = (i: number) => !!(bytes[i >> 3] & (0x80 >> (i % 8)));
          ext.set(
            n,
            KEY_USAGE.filter((_, i) => bit(i)),
          );
        } else if (e.extnID === "2.5.29.37")
          ext.set(
            n,
            ((v as { keyPurposes: string[] }).keyPurposes ?? []).map((p) => EKU[p] ?? p),
          );
        else if (e.extnID === "2.5.29.14") ext.set(n, colonHex((v as unknown as asn1js.OctetString).valueBlock.valueHexView));
        else if (e.extnID === "2.5.29.35") {
          const kid = (v as { keyIdentifier?: asn1js.OctetString }).keyIdentifier;
          ext.set(n, kid ? colonHex(kid.valueBlock.valueHexView) : "");
        } else ext.set(n, "present" + (e.critical ? " (critical)" : ""));
      } catch {
        ext.set(n, "present");
      }
    }
    const derSubj = hexOf(new Uint8Array(c.subject.toSchema().toBER(false)));
    const derIss = hexOf(new Uint8Array(c.issuer.toSchema().toBER(false)));
    const days = Math.floor((na.getTime() - now.getTime()) / 86_400_000);
    const serial = BigInt("0x" + (hexOf(c.serialNumber.valueBlock.valueHexView) || "0"));
    return new PyDict([
      ["subject", rfc4514(subj)],
      ["subjectFields", nameDict(subj)],
      ["issuer", rfc4514(iss)],
      ["issuerFields", nameDict(iss)],
      ["selfSigned", derSubj === derIss],
      ["version", `v${c.version + 1}`],
      ["serialNumber", serial.toString(16)],
      ["notBefore", fmtUtc(nb)],
      ["notAfter", fmtUtc(na)],
      ["expired", now > na],
      ["notYetValid", now < nb],
      ["daysRemaining", days],
      ["signatureAlgorithm", SIG_ALGS[c.signatureAlgorithm.algorithmId] ?? c.signatureAlgorithm.algorithmId],
      ["publicKey", pki],
      ["extensions", ext],
      [
        "fingerprints",
        new PyDict([
          ["sha256", colonHex(sha256(der))],
          ["sha1", colonHex(sha1(der))],
        ]),
      ],
    ] as [string, PyVal][]);
  });
  const out =
    certs.length === 1
      ? certs[0]
      : new PyDict([
          ["certificateCount", certs.length],
          ["certificates", certs],
        ] as [string, PyVal][]);
  return R(dumpJson(out) + "\n", "certificate.json", { certificates: certs.length });
}

// ------------------------------------------------------------------------------------------------- chmod
const PERM = ["read", "write", "execute"];

function fromSymbolic(s: string): number {
  if (s.length === 10) s = s.slice(1);
  if (!/^[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(s)) throw new RangeError();
  let mode = 0;
  [...s].forEach((ch, i) => {
    if ("rwxst".includes(ch)) mode |= 1 << (8 - i);
  });
  if ("sS".includes(s[2])) mode |= 0o4000;
  if ("sS".includes(s[5])) mode |= 0o2000;
  if ("tT".includes(s[8])) mode |= 0o1000;
  return mode;
}

function applyClause(mode: number, clause: string): number {
  const m = /^([ugoa]*)([=+-])([rwxXst]*)$/.exec(clause);
  if (!m) throw new RangeError();
  const [, who0, op, perms] = m;
  const who = who0 || "a";
  const whos = who.includes("a") ? "ugo" : who;
  const shifts: Record<string, number> = { u: 6, g: 3, o: 0 };
  let bits = 0;
  for (const w of whos)
    bits |=
      ((perms.includes("r") ? 4 : 0) | (perms.includes("w") ? 2 : 0) | (perms.includes("x") || perms.includes("X") ? 1 : 0)) << shifts[w];
  if (perms.includes("s")) bits |= (whos.includes("u") ? 0o4000 : 0) | (whos.includes("g") ? 0o2000 : 0);
  if (perms.includes("t")) bits |= 0o1000;
  let clear = 0;
  for (const w of whos) clear |= 7 << shifts[w];
  if (op === "=") return (mode & ~clear) | bits;
  return op === "+" ? mode | bits : mode & ~bits;
}

function sym(mode: number): string {
  return [6, 3, 0]
    .map((shift, i) => {
      const v = (mode >> shift) & 7;
      let x = v & 1 ? "x" : "-";
      const special = [mode & 0o4000, mode & 0o2000, mode & 0o1000][i];
      if (special) x = i < 2 ? (v & 1 ? "s" : "S") : v & 1 ? "t" : "T";
      return (v & 4 ? "r" : "-") + (v & 2 ? "w" : "-") + x;
    })
    .join("");
}

function chmodCalculator(o: Opts): TextOut {
  const text = textIn(o, "input", true, 500, "a permission such as 755 or rwxr-xr-x").trim();
  let mode = 0;
  try {
    if (/^[0-7]{3,4}$/.test(text)) mode = parseInt(text, 8);
    else if (/^[-dlbcps]?[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(text)) mode = fromSymbolic(text);
    else for (const clause of text.replace(/ /g, "").split(",")) mode = applyClause(mode, clause);
  } catch {
    throw E("INVALID_MODE", "Enter an octal mode like 755 or 4755, a symbolic mode like rwxr-xr-x, or clauses like u=rwx,g=rx,o=rx.");
  }
  const parts = new PyDict();
  const sentences: string[] = [];
  for (const [label, shift] of [
    ["owner", 6],
    ["group", 3],
    ["others", 0],
  ] as [string, number][]) {
    const v = (mode >> shift) & 7;
    parts.set(label, new PyDict(PERM.map((n, i) => [n, !!(v & [4, 2, 1][i])])));
    const can = PERM.filter((_, i) => v & [4, 2, 1][i]);
    sentences.push(`${pyCapitalizeWord(label)} can ${can.length ? can.join(", ") : "do nothing"}`);
  }
  const octal = (mode & 0o7777).toString(8).padStart(4, "0");
  const short = octal[0] === "0" ? octal.slice(1) : octal;
  const s = sym(mode);
  const report = new PyDict([
    ["octal", octal],
    ["octalShort", short],
    ["symbolic", s],
    ["lsStyle", "-" + s],
    ["permissions", parts],
    [
      "special",
      new PyDict([
        ["setuid", !!(mode & 0o4000)],
        ["setgid", !!(mode & 0o2000)],
        ["sticky", !!(mode & 0o1000)],
      ]),
    ],
    ["summary", sentences],
    [
      "commands",
      new PyDict([
        ["numeric", `chmod ${short} file`],
        [
          "symbolic",
          `chmod u=${s.slice(0, 3).replace(/-/g, "")},g=${s.slice(3, 6).replace(/-/g, "")},o=${s.slice(6, 9).replace(/-/g, "")} file`,
        ],
      ]),
    ],
  ] as [string, PyVal][]);
  const warns: string[] = [];
  if (mode & 0o002) warns.push("Everyone can write to this - rarely a good idea.");
  if (mode & 0o4000) warns.push("Set-UID runs the file as its owner; use with great care.");
  if (warns.length) report.set("warnings", warns);
  return R(dumpJson(report) + "\n", "chmod.json", { octal, symbolic: s });
}

export const SECURITY_TOOLS: Record<string, (o: Opts) => TextOut | Promise<TextOut>> = {
  "hash-generator": hashGenerator,
  "hmac-generator": hmacGenerator,
  "uuid-generator": uuidGenerator,
  "ulid-generator": ulidGenerator,
  "password-generator": passwordGenerator,
  "password-strength-analyzer": passwordStrengthAnalyzer,
  "basic-auth-header-generator": basicAuthHeaderGenerator,
  "rsa-keypair-generator": rsaKeypairGenerator,
  "x509-certificate-decoder": x509CertificateDecoder,
  "chmod-calculator": chmodCalculator,
};
