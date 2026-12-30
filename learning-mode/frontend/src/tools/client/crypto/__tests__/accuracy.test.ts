/* Independent known answers for the crypto tools: node:crypto / openssl interop and published vectors. */
import { execFileSync } from "node:child_process";
import nc from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { CRYPTO_TOOLS } from "..";

const enc = (s: string) => Buffer.from(s);
const MSG = "The quick brown fox — សួស្តី 😀";
const M = enc(MSG);

function ff(bytes: Buffer, name = "a.bin"): File {
  return {
    name,
    type: "application/octet-stream",
    size: bytes.length,
    arrayBuffer: async () => Uint8Array.from(bytes).buffer,
    text: async () => bytes.toString(),
  } as unknown as File;
}
async function run(slug: string, input: string, options: Record<string, unknown> = {}, files: File[] = []): Promise<any> {
  const t = CRYPTO_TOOLS[slug];
  if (!t) throw new Error(`unknown ${slug}`);
  const r: any = await t.run({ text: input, options: { input, ...options }, files });
  return r;
}
const pems = (r: unknown) => JSON.stringify(r).replace(/\\r/g, "").replace(/\\n/g, "\n");
const s = (r: any) => (typeof r?.text === "string" ? r.text : JSON.stringify(r));
type Check = (r: any) => void | Promise<void>;
function k(slug: string, oracle: string, input: string, options: Record<string, unknown>, check: Check, files: File[] = []) {
  it(`[${slug}] ${oracle} | ${JSON.stringify(input).slice(0, 30)} ${JSON.stringify(options).slice(0, 50)}`, async () =>
    check(await run(slug, input, options, files)));
}
const has =
  (...p: (string | RegExp)[]): Check =>
  (r) => {
    for (const x of p) typeof x === "string" ? expect(s(r)).toContain(x) : expect(s(r)).toMatch(x);
  };
const valid = (b: boolean): Check => has(new RegExp(`"(valid|matches|match|verified|equal|allOk|hmacValid)":\\s*${b}`));
function rejects(slug: string, input: string, options: Record<string, unknown> = {}, files: File[] = []) {
  it(`[${slug}] rejects invalid | ${JSON.stringify(input).slice(0, 30)} ${JSON.stringify(options).slice(0, 40)}`, async () => {
    await expect(run(slug, input, options, files)).rejects.toThrow();
  });
}
const H = (alg: string, data: Buffer = M) => nc.createHash(alg).update(data).digest("hex");
const tmp = mkdtempSync(path.join(tmpdir(), "kat-"));
const ssl = (args: string[], input?: Buffer | string) =>
  execFileSync("openssl", args, { input, cwd: tmp, stdio: ["pipe", "pipe", "pipe"] });

describe("hashes", () => {
  const node: [string, string][] = [
    ["md5-hash-generator", "md5"],
    ["sha-1-hash-generator", "sha1"],
    ["sha-224-hash-generator", "sha224"],
    ["sha-256-hash-generator", "sha256"],
    ["sha-384-hash-generator", "sha384"],
    ["sha-512-hash-generator", "sha512"],
    ["sha-512-224-hash-generator", "sha512-224"],
    ["sha-512-256-hash-generator", "sha512-256"],
    ["sha3-224-hash-generator", "sha3-224"],
    ["sha3-256-hash-generator", "sha3-256"],
    ["sha3-384-hash-generator", "sha3-384"],
    ["sha3-512-hash-generator", "sha3-512"],
    ["ripemd-160-hash-generator", "ripemd160"],
    ["blake2b-hash-generator", "blake2b512"],
    ["blake2s-hash-generator", "blake2s256"],
    ["sm3-hash-generator", "sm3"],
  ];
  for (const [slug, alg] of node) {
    k(slug, `node:crypto ${alg}`, MSG, {}, (r) => has(H(alg))(r));
    k(
      slug,
      `node:crypto ${alg} (empty-ish, base64)`,
      "a",
      { outputEncoding: "base64" },
      has(nc.createHash(alg).update("a").digest("base64")),
    );
  }
  for (const [slug, alg, n] of [
    ["shake128-hash-generator", "shake128", 32],
    ["shake256-hash-generator", "shake256", 64],
  ] as const)
    k(slug, "node:crypto", MSG, {}, has(nc.createHash(alg, { outputLength: n }).update(M).digest("hex")));
  const vec: [string, string, string, Record<string, unknown>?][] = [
    ["md2-hash-generator", "abc", "da853b0d3f88d99b30283a69e6ded6bb"],
    ["md4-hash-generator", "abc", "a448017aaf21d8525fc10ae87aa6729d"],
    ["keccak-256-hash-generator", "abc", "4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45"],
    [
      "keccak-512-hash-generator",
      "abc",
      "18587dc2ea106b9a1563e32b3312421ca164c7f1f07bc922a9c83d77cea3a1e5d0c69910739025372dc14ac9642629379540c17e2a65b19d77aa511a9d00bb96",
    ],
    [
      "whirlpool-hash-generator",
      "abc",
      "4e2448a4c6f486bb16b6562c73b4020bf3043e3a731bce721ae1b303d97e6d4c7181eebdb6c57e277d0e34957114cbd6c797fc9d95d8b582d225292076d4eef5",
    ],
    ["tiger-hash-generator", "abc", "2aab1484e8c158f2bfb8c5ff41b57a525129131c957b5f93"],
    ["blake3-hash-generator", "abc", "6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85"],
    ["xxhash-generator", "abc", "44bc2cf5ad770999"],
    ["xxhash-generator", "Nobody inspects the spammish repetition", "e2293b2f", { variant: "xxh32" }],
    ["xxh3-hash-generator", "abc", "78af5f94892f3950"],
    ["murmurhash-generator", "hello", "248bfa47"],
    ["adler-32-calculator", "Wikipedia", "11e60398"],
    ["fletcher-checksum-calculator", "abcde", "f04fc729"],
    ["fletcher-checksum-calculator", "abcde", "c8f0", { width: "16" }],
    ["fnv-1a-hash-generator", "a", "e40c292c", { bits: "32" }],
    ["fnv-1a-hash-generator", "a", "af63dc4c8601ec8c"],
    ["fnv-1-hash-generator", "a", "050c5d7e", { bits: "32" }],
    ["fnv-1-hash-generator", "a", "af63bd4c8601b7be"],
    ["crc8-calculator", "123456789", "f4"],
    ["crc8-calculator", "123456789", "a1", { variant: "crc8-maxim" }],
    ["crc16-calculator", "123456789", "bb3d"],
    ["crc16-calculator", "123456789", "29b1", { variant: "crc16-ccitt-false" }],
    ["crc16-calculator", "123456789", "4b37", { variant: "crc16-modbus" }],
    ["crc16-calculator", "123456789", "31c3", { variant: "crc16-xmodem" }],
    ["crc32-calculator", "123456789", "cbf43926"],
    ["crc32-calculator", "123456789", "fc891918", { variant: "crc32-bzip2" }],
    ["crc32c-calculator", "123456789", "e3069283"],
    ["crc64-calculator", "123456789", "995dc9bbdf1939fa"],
    ["crc64-calculator", "123456789", "6c40df5f0b497347", { variant: "crc64-ecma-182" }],
  ];
  for (const [slug, input, want, o] of vec)
    k(slug, "published test vector", input, o ?? {}, (r) => expect(s(r).toLowerCase()).toContain(want));
  k("crc32-calculator", "node:zlib crc32", MSG, {}, (r) =>
    expect(s(r).toLowerCase()).toContain((zlib.crc32(M) >>> 0).toString(16).padStart(8, "0")),
  );
  k(
    "siphash-generator",
    "SipHash-2-4 reference vector (len 15)",
    "000102030405060708090a0b0c0d0e",
    { inputEncoding: "hex", key: "000102030405060708090a0b0c0d0e0f" },
    (r) => expect(s(r).toLowerCase()).toMatch(/a129ca6149be45e5|e545be4961ca29a1/),
  );
  k(
    "multi-hash-generator",
    "node:crypto",
    MSG,
    { algorithms: "md5, sha1, sha256, sha3_256" },
    has(H("md5"), H("sha1"), H("sha256"), H("sha3-256")),
  );
  k("hash-algorithm-comparison", "node:crypto", MSG, {}, has(H("sha256"), H("sha512")));
  k("hash-comparison-tool", "node:crypto", "", { hashA: H("sha256"), hashB: H("sha256").toUpperCase() }, valid(true));
  k("hash-comparison-tool", "hand: differ", "", { hashA: H("sha256"), hashB: H("sha1") }, valid(false));
  k("hash-format-validator", "node:crypto digest length", "", { hash: H("sha256") }, valid(true));
  k("hash-format-validator", "one char short", "", { hash: H("sha256").slice(1) }, valid(false));
  k("hash-format-detector", "node:crypto digest", "", { hash: H("sha1") }, has(/SHA-?1/i));
  k("hash-algorithm-identifier", "node:crypto digest", "", { hash: H("sha512") }, has(/SHA-?512/i));
  k(
    "password-hash-format-detector",
    "published bcrypt string",
    "",
    { hash: "$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW" },
    has(/bcrypt/i),
  );
  k("hash-length-calculator", "FIPS 180-4 sizes", "", { algorithm: "sha384" }, has("384", "48", "96"));
  k("hash-avalanche-effect-visualizer", "node:crypto", "abc", {}, has(H("sha256", enc("abc"))));
  k("hash-collision-demonstrator", "node:crypto re-hashes the colliding pair", "", { bits: 16 }, (r) => {
    const found = [r.inputA, r.inputB] as string[];
    expect(H("sha256", enc(found[0])).slice(0, 4)).toBe(H("sha256", enc(found[1])).slice(0, 4));
    expect(found[0]).not.toBe(found[1]);
  });
  for (const [slug, alg] of [
    ["file-md5-calculator", "md5"],
    ["file-sha-1-calculator", "sha1"],
    ["file-sha-256-calculator", "sha256"],
    ["file-sha-512-calculator", "sha512"],
    ["file-checksum-generator", "sha256"],
  ] as const)
    k(slug, "node:crypto", "", {}, has(H(alg)), [ff(M)]);
  k("file-blake3-calculator", "BLAKE3 vector", "", {}, has("6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85"), [
    ff(enc("abc")),
  ]);
  k("multiple-file-hash-calculator", "node:crypto", "", {}, has(H("sha256"), H("sha256", enc("abc"))), [ff(M, "a"), ff(enc("abc"), "b")]);
  k("file-checksum-validator", "node:crypto", "", { expected: H("sha256") }, valid(true), [ff(M)]);
  k("file-checksum-validator", "wrong digest", "", { expected: H("sha256", enc("x")) }, valid(false), [ff(M)]);
  k("file-integrity-checker", "node:crypto", "", { expected: H("sha512") }, valid(true), [ff(M)]);
  k("file-hash-comparison", "same bytes", "", {}, has(H("sha256"), /"(identical|match|matches|same)":\s*true/), [ff(M, "a"), ff(M, "b")]);
  k("file-hash-comparison", "different bytes", "", {}, has(/"(identical|match|matches|same)":\s*false/), [ff(M, "a"), ff(enc("x"), "b")]);
  k("checksum-manifest-generator", "sha256sum format", "", {}, has(`${H("sha256")} *a.txt`), [ff(M, "a.txt")]);
  k("checksum-manifest-validator", "sha256sum format", "", { manifest: `${H("sha256")}  a.txt` }, has(/"allOk":\s*true/), [ff(M, "a.txt")]);
});

describe("MACs", () => {
  const key = Buffer.alloc(32, 7);
  const hex = key.toString("hex");
  const mac = (alg: string, k_ = key) => nc.createHmac(alg, k_).update(M).digest("hex");
  for (const [slug, alg] of [
    ["hmac-generator", "sha256"],
    ["hmac-md5-generator", "md5"],
    ["hmac-sha1-generator", "sha1"],
    ["hmac-sha224-generator", "sha224"],
    ["hmac-sha256-generator", "sha256"],
    ["hmac-sha384-generator", "sha384"],
    ["hmac-sha512-generator", "sha512"],
    ["hmac-sha3-generator", "sha3-256"],
  ] as const) {
    k(slug, "node:crypto HMAC", MSG, { key: hex }, has(mac(alg)));
    k(slug, "node:crypto HMAC long utf8 key", MSG, { key: "k".repeat(200), keyEncoding: "utf8" }, has(mac(alg, enc("k".repeat(200)))));
  }
  k("message-authentication-code-generator", "node:crypto HMAC", MSG, { key: hex }, has(mac("sha256")));
  k("hmac-validator", "node:crypto HMAC", MSG, { key: hex, expected: mac("sha256") }, valid(true));
  k("hmac-validator", "tampered", MSG + "x", { key: hex, expected: mac("sha256") }, valid(false));
  k("message-authentication-code-validator", "node:crypto HMAC", MSG, { key: hex, expected: mac("sha256") }, valid(true));
  const rk = "2b7e151628aed2a6abf7158809cf4f3c";
  k(
    "aes-cmac-generator",
    "RFC4493 example 2",
    "6bc1bee22e409f96e93d7e117393172a",
    { inputEncoding: "hex", key: rk },
    has("070a16b46b4d4144f79bdd9dd04a287c"),
  );
  k(
    "aes-cmac-validator",
    "RFC4493 example 2",
    "6bc1bee22e409f96e93d7e117393172a",
    { inputEncoding: "hex", key: rk, expected: "070a16b46b4d4144f79bdd9dd04a287c" },
    valid(true),
  );
  const pk = "85d6be7857556d337f4452fe42d506a80103808afb0db2fd4abff6af4149f51b";
  k("poly1305-generator", "RFC8439 2.5.2", "Cryptographic Forum Research Group", { key: pk }, has("a8061dc1305136c6c22b8baf0c0127a9"));
  k(
    "poly1305-validator",
    "RFC8439 2.5.2",
    "Cryptographic Forum Research Group",
    { key: pk, expected: "a8061dc1305136c6c22b8baf0c0127a9" },
    valid(true),
  );
});

describe("symmetric ciphers (node:crypto produces the expected ciphertext)", () => {
  const key = (n: number) => Buffer.from(Array.from({ length: n }, (_, i) => i + 1));
  const iv = (n: number) => Buffer.from(Array.from({ length: n }, (_, i) => 200 - i));
  function nodeEnc(alg: string, k_: Buffer, i: Buffer | null, aad = "") {
    const gcm = /gcm|poly1305|ccm/.test(alg);
    const c: any = (nc.createCipheriv as any)(alg, k_, i, gcm ? { authTagLength: 16 } : undefined);
    if (aad) c.setAAD(enc(aad), { plaintextLength: M.length });
    const out = Buffer.concat([c.update(M), c.final()]);
    return gcm ? Buffer.concat([out, c.getAuthTag()]) : out;
  }
  function sym(slug: string, alg: string, kl: number, il: number, opts: Record<string, unknown> = {}, aad = "") {
    const o = { key: key(kl).toString("hex"), ...(il ? { iv: iv(il).toString("hex") } : {}), ...opts, ...(aad ? { aad } : {}) };
    let want = "";
    const get = () => (want ||= nodeEnc(alg, key(kl), il ? iv(il) : null, aad).toString("base64"));
    k(slug, `node:crypto ${alg} encrypt`, MSG, o, (r) => expect(r.ciphertext).toBe(get()));
    it(`[${slug}] node:crypto ${alg} ciphertext decrypts`, async () => {
      expect((await run(slug, get(), { ...o, operation: "decrypt" })).plaintext).toBe(MSG);
    });
  }
  for (const bits of [128, 192, 256]) {
    sym(`aes-${bits}-encryption-decryption`, `aes-${bits}-gcm`, bits / 8, 12);
    sym("aes-encryption-decryption", `aes-${bits}-gcm`, bits / 8, 12, { keySize: String(bits) }, "header");
  }
  sym("aes-gcm-encryption-decryption", "aes-256-gcm", 32, 12, {}, "hdr");
  sym("aes-cbc-encryption-decryption", "aes-256-cbc", 32, 16);
  sym("aes-ctr-encryption-decryption", "aes-256-ctr", 32, 16);
  sym("aes-ecb-encryption-decryption", "aes-256-ecb", 32, 0);
  sym("aes-ccm-encryption-decryption", "aes-256-ccm", 32, 12, {}, "hdr");
  sym("chacha20-poly1305-encryption-decryption", "chacha20-poly1305", 32, 12, {}, "hdr");
  sym("triple-des-encryption-decryption", "des-ede3-cbc", 24, 8);
  sym("sm4-encryption-decryption", "sm4-cbc", 16, 16);
  sym("camellia-encryption-decryption", "camellia-128-cbc", 16, 16);
  k(
    "chacha20-encryption-decryption",
    "node:crypto chacha20 (counter 0)",
    MSG,
    { key: key(32).toString("hex"), iv: iv(12).toString("hex") },
    (r) => expect(r.ciphertext).toBe(nodeEnc("chacha20", key(32), Buffer.concat([Buffer.alloc(4), iv(12)])).toString("base64")),
  );
  rejects("aes-gcm-encryption-decryption", "AAAAAAAAAAAAAAAAAAAAAAAAAAAA", {
    operation: "decrypt",
    key: key(32).toString("hex"),
    iv: iv(12).toString("hex"),
  });
  rejects("aes-cbc-encryption-decryption", "AAAA", { operation: "decrypt", key: key(32).toString("hex"), iv: iv(16).toString("hex") });
  const block = (slug: string, k_: string, pt: string, ct: string, oracle: string) =>
    k(slug, oracle, pt, { inputEncoding: "hex", key: k_, mode: "ecb", padding: "none", ciphertextEncoding: "hex" }, (r) =>
      expect(r.ciphertext).toBe(ct),
    );
  block("des-encryption-decryption", "133457799bbcdff1", "0123456789abcdef", "85e813540f0ab405", "textbook DES vector");
  block("blowfish-encryption-decryption", "0000000000000000", "0000000000000000", "4ef997456198dd78", "Schneier Blowfish vector");
  block("twofish-encryption-decryption", "0".repeat(32), "0".repeat(32), "9f589f5cf6122c32b6bfec2f2ae8c35a", "Twofish paper vector");
  block("serpent-encryption-decryption", "0".repeat(32), "0".repeat(32), "3620b17ae6a993d09618b8768266bae9", "Serpent published vector");
  k(
    "rc4-encryption-decryption",
    "RFC6229 40-bit key keystream",
    "00".repeat(16),
    { inputEncoding: "hex", key: "0102030405", ciphertextEncoding: "hex" },
    (r) => expect(r.ciphertext).toBe("b2396305f03dc027ccc3524a0a1118a8"),
  );
  it("[aes-siv-encryption-decryption] RFC5297 A.1 vector", async () => {
    const r = await run("aes-siv-encryption-decryption", "112233445566778899aabbccddee", {
      inputEncoding: "hex",
      ciphertextEncoding: "hex",
      key: "fffefdfcfbfaf9f8f7f6f5f4f3f2f1f0f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff",
      aad: "",
      keySize: "128",
    });
    const back = await run("aes-siv-encryption-decryption", r.ciphertext, {
      operation: "decrypt",
      ciphertextEncoding: "hex",
      key: "fffefdfcfbfaf9f8f7f6f5f4f3f2f1f0f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff",
      keySize: "128",
    });
    expect(back.plaintextHex).toBe("112233445566778899aabbccddee");
  });
  k(
    "xchacha20-poly1305-encryption-decryption",
    "draft-irtf-cfrg-xchacha A.3.1",
    "4c616469657320616e642047656e746c656d656e206f662074686520636c617373206f66202739393a204966204920636f756c64206f6666657220796f75206f6e6c79206f6e652074697020666f7220746865206675747572652c2073756e73637265656e20776f756c642062652069742e",
    {
      inputEncoding: "hex",
      ciphertextEncoding: "hex",
      key: "808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f",
      iv: "404142434445464748494a4b4c4d4e4f5051525354555657",
    },
    (r) => expect(r.ciphertext.startsWith("bd6d179d3e83d43b9576579493c0e939")).toBe(true),
  );
  it("[fernet-encryption-decryption] token verified and decrypted by node:crypto (Fernet spec)", async () => {
    const fk = key(32);
    const b64u = fk.toString("base64").replace(/\+/g, "-").replace(/\//g, "_");
    const t = Buffer.from((await run("fernet-encryption-decryption", MSG, { key: b64u })).ciphertext, "base64url");
    expect(t[0]).toBe(0x80);
    expect(nc.createHmac("sha256", fk.subarray(0, 16)).update(t.subarray(0, -32)).digest("hex")).toBe(t.subarray(-32).toString("hex"));
    const d = nc.createDecipheriv("aes-128-cbc", fk.subarray(16), t.subarray(9, 25));
    expect(Buffer.concat([d.update(t.subarray(25, -32)), d.final()]).toString()).toBe(MSG);
  });
});

describe("key derivation and password hashes", () => {
  k(
    "pbkdf2-key-derivation",
    "node:crypto pbkdf2",
    "",
    { password: "pässword", salt: "salt", iterations: 1000 },
    has(nc.pbkdf2Sync("pässword", "salt", 1000, 32, "sha256").toString("hex")),
  );
  k(
    "scrypt-key-derivation",
    "node:crypto scrypt",
    "",
    { password: "pw", salt: "salt", costLog2: 10 },
    has(nc.scryptSync("pw", "salt", 32, { N: 1024, r: 8, p: 1 }).toString("hex")),
  );
  k(
    "hkdf-key-derivation",
    "node:crypto hkdf",
    "",
    { ikm: "secret", salt: "salt", info: "ctx" },
    has(Buffer.from(nc.hkdfSync("sha256", "secret", "salt", "ctx", 32)).toString("hex")),
  );
  const argon = (alg: string, salt: Buffer) =>
    (nc as any).argon2Sync(alg, { message: enc("password"), nonce: salt, parallelism: 1, tagLength: 32, memory: 64, passes: 2 }) as Buffer;
  const params = { password: "password", memoryKiB: 64, iterations: 2 };
  k("argon2-key-derivation", "node:crypto argon2id", "", { ...params, salt: "somesaltsomesalt" }, (r) =>
    has(argon("argon2id", enc("somesaltsomesalt")).toString("hex"))(r),
  );
  for (const v of ["argon2i", "argon2d", "argon2id"]) {
    k(`${v}-hash-generator`, "node:crypto argon2 recomputes PHC hash", "", params, (r) => {
      const m = new RegExp(`\\$${v}\\$v=19\\$m=64,t=2,p=1\\$([A-Za-z0-9+/]+)\\$([A-Za-z0-9+/]+)`).exec(s(r))!;
      expect(m, s(r)).toBeTruthy();
      expect(Buffer.from(m[2], "base64").toString("hex")).toBe(argon(v, Buffer.from(m[1], "base64")).toString("hex"));
    });
  }
  const phc = () =>
    `$argon2id$v=19$m=64,t=2,p=1$${enc("somesalt").toString("base64").replace(/=+$/, "")}$${argon("argon2id", enc("somesalt")).toString("base64").replace(/=+$/, "")}`;
  it("[argon2-hash-validator] node:crypto argon2id hash", async () => {
    await valid(true)(await run("argon2-hash-validator", "", { password: "password", hash: phc() }));
    await valid(false)(await run("argon2-hash-validator", "", { password: "Password", hash: phc() }));
  });
  it("[password-hash-validator] node:crypto argon2id hash", async () => {
    await valid(true)(await run("password-hash-validator", "", { password: "password", hash: phc() }));
  });
  const htpasswd = (pw: string) => execFileSync("htpasswd", ["-nbBC", "4", "u", pw]).toString().trim().split(":")[1];
  k("bcrypt-hash-generator", "Apache htpasswd verifies the hash", "", { password: "s3cret pw", cost: 4 }, (r) => {
    const h = /\$2[aby]\$04\$[./A-Za-z0-9]{53}/.exec(s(r))![0];
    const file = path.join(tmp, "ht");
    writeFileSync(file, `u:${h.replace(/^\$2b\$/, "$2y$")}\n`);
    execFileSync("htpasswd", ["-vb", file, "u", "s3cret pw"], { stdio: "ignore" });
    expect(() => execFileSync("htpasswd", ["-vb", file, "u", "wrong"], { stdio: "ignore" })).toThrow();
  });
  it("[bcrypt-hash-validator] hash made by Apache htpasswd", async () => {
    const hash = htpasswd("open sesame");
    await valid(true)(await run("bcrypt-hash-validator", "", { password: "open sesame", hash }));
    await valid(false)(await run("bcrypt-hash-validator", "", { password: "nope", hash }));
  });
  k("password-hash-generator", "Apache htpasswd verifies bcrypt choice", "", { password: "abc12345", algorithm: "bcrypt" }, (r) => {
    const file = path.join(tmp, "ht2");
    writeFileSync(file, `u:${/\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}/.exec(s(r))![0].replace(/^\$2b\$/, "$2y$")}\n`);
    execFileSync("htpasswd", ["-vb", file, "u", "abc12345"], { stdio: "ignore" });
  });
  it("[scrypt-hash-generator] node:crypto recomputes the hash", async () => {
    const r = await run("scrypt-hash-generator", "", { password: "pw", costLog2: 10 });
    const m = /\$scrypt\$ln=10,r=8,p=1\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)/.exec(s(r))!;
    expect(m, s(r)).toBeTruthy();
    expect(Buffer.from(m[2], "base64").toString("hex")).toBe(
      nc.scryptSync("pw", Buffer.from(m[1], "base64"), 32, { N: 1024, r: 8, p: 1 }).toString("hex"),
    );
  });
  it("[scrypt-hash-validator] node:crypto scrypt hash", async () => {
    const b = (x: Buffer) => x.toString("base64").replace(/=+$/, "");
    const hash = `$scrypt$ln=10,r=8,p=1$${b(enc("somesalt"))}$${b(nc.scryptSync("pw", "somesalt", 32, { N: 1024, r: 8, p: 1 }))}`;
    await valid(true)(await run("scrypt-hash-validator", "", { password: "pw", hash }));
    await valid(false)(await run("scrypt-hash-validator", "", { password: "pW", hash }));
  });
  k(
    "password-hash-parameter-analyzer",
    "PHC string by hand",
    "",
    { hash: "$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQ$RdescudvJCsgt3ub+b+dWRWJTmaaJObG" },
    has("65536", /argon2id/i),
  );
});

describe("OTP and tokens", () => {
  const SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  k("hotp-generator", "RFC4226 appendix D", "", { secret: SECRET, counter: 0, count: 3 }, has("755224", "287082", "359152"));
  k("hotp-validator", "RFC4226 appendix D", "", { secret: SECRET, counter: 0, code: "969429" }, valid(true));
  k("hotp-validator", "wrong code", "", { secret: SECRET, counter: 0, code: "000000" }, valid(false));
  for (const [t, code] of [
    ["59", "94287082"],
    ["1111111109", "07081804"],
    ["2000000000", "69279037"],
  ])
    k("totp-generator", "RFC6238 appendix B", "", { secret: SECRET, digits: 8, time: t }, has(code));
  k("totp-validator", "RFC6238 appendix B", "", { secret: SECRET, digits: 8, time: "59", code: "94287082" }, valid(true));
  k("totp-validator", "outside window", "", { secret: SECRET, digits: 8, time: "1111111109", code: "94287082" }, valid(false));
  k("totp-time-step-calculator", "RFC6238 T=(t-T0)/X", "", { time: "1111111109" }, has("37037036"));
  k(
    "otp-authentication-uri-generator",
    "Google key URI format",
    "",
    { secret: SECRET, issuer: "Ex Co", label: "a@b.c" },
    has(`secret=${SECRET}`, /otpauth:\/\/totp\/Ex%20Co:a(%40|@)b\.c\?/),
  );
  k(
    "otp-authentication-uri-parser",
    "Google key URI format",
    "",
    { uri: `otpauth://totp/Ex:alice?secret=${SECRET}&issuer=Ex&digits=8&period=60` },
    has(SECRET, "alice", /"digits":\s*8/, /"period":\s*60/),
  );
  const b = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const jwt = (claims: object) =>
    `${b({ alg: "HS256", typ: "JWT" })}.${b(claims)}.${nc
      .createHmac("sha256", "k3y")
      .update(`${b({ alg: "HS256", typ: "JWT" })}.${b(claims)}`)
      .digest("base64url")}`;
  const tok = jwt({ sub: "u-1", iss: "https://i.test", aud: "app", nonce: "n1", iat: 1700000000, exp: 1700003600 });
  k("token-claims-viewer", "node:crypto-built JWT", "", { token: tok }, has("u-1", "https://i.test"));
  k("token-signature-inspector", "node:crypto HMAC", "", { token: tok, hmacSecret: "k3y" }, has(/"hmacValid":\s*true/));
  k("token-signature-inspector", "wrong secret", "", { token: tok, hmacSecret: "nope" }, has(/"hmacValid":\s*false/));
  k(
    "oauth-token-inspector",
    "expired at currentTime",
    "",
    { token: tok, currentTime: "1700007200" },
    has(/"(expired|isExpired)":\s*true|expired/i, "u-1"),
  );
  k(
    "openid-connect-id-token-inspector",
    "claims match",
    "",
    { token: tok, expectedIssuer: "https://i.test", expectedAudience: "app", expectedNonce: "n1", currentTime: "1700000100" },
    has("u-1"),
  );
  k("token-expiration-calculator", "exp - iat", "", { token: tok, currentTime: "1700000000" }, has("3600"));

  it("localizes token result prose without changing signature verification or expiration", async () => {
    const signatureOptions = { token: tok, hmacSecret: "k3y" };
    const expirationOptions = { token: tok, currentTime: "1700003610" };
    const englishSignature = await run("token-signature-inspector", "", signatureOptions);
    const englishExpiration = await run("token-expiration-calculator", "", expirationOptions);

    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    try {
      const signature = await run("token-signature-inspector", "", signatureOptions);
      expect(signature.hmacValid).toBe(true);
      expect(signature.signatureHex).toBe(englishSignature.signatureHex);
      expect(englishSignature.warnings).toContain("HMAC tokens share one secret between issuer and verifier");
      expect(signature.warnings).toEqual([expect.stringMatching(/[\u1780-\u17FF]/u)]);

      const expiration = await run("token-expiration-calculator", "", expirationOptions);
      expect(expiration.secondsRemaining).toBe(-10);
      expect(expiration.expired).toBe(true);
      expect(englishExpiration.remaining).toBe("expired 10s ago");
      expect(expiration.remaining).toContain("10s");
      expect(expiration.remaining).toMatch(/[\u1780-\u17FF]/u);
      expect(expiration.refreshAdvice).toMatch(/[\u1780-\u17FF]/u);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("random generators: format, length and uniqueness", () => {
  async function strings(slug: string, opts: Record<string, unknown>, re: RegExp, n = 1) {
    const found = async () => [...s(await run(slug, "", opts)).matchAll(re)].map((m) => m[1] ?? m[0]);
    const a = await found();
    const b = await found();
    expect(a.length, s(await run(slug, "", opts))).toBeGreaterThanOrEqual(n);
    expect(a.join()).not.toBe(b.join());
  }
  const gen: [string, Record<string, unknown>, RegExp, number?][] = [
    ["aes-key-generator", { keySize: "192", count: 3 }, /"([0-9a-f]{48})"/g, 3],
    ["api-key-generator", { prefix: "sk_test", bytes: 24, count: 2 }, /"(sk_test_[0-9A-Za-z]{30,36})"/g, 2],
    ["csrf-token-generator", { bytes: 32 }, /"([A-Za-z0-9_-]{43})"/g],
    ["session-secret-generator", { bytes: 48 }, /"([0-9a-f]{96})"/g],
    ["webhook-secret-generator", { prefix: "whsec_", format: "hex" }, /"(whsec_[0-9a-f]{64})"/g],
    ["secure-token-generator", { bytes: 16, format: "hex" }, /"([0-9a-f]{32})"/g],
    ["salt-generator", { bytes: 16, count: 2 }, /"([0-9a-f]{32})"/g, 2],
    ["pepper-generator", { bytes: 32 }, /"([0-9a-f]{64})"/g],
    ["initialization-vector-generator", { size: "12" }, /"([0-9a-f]{24})"/g],
    ["nonce-generator", { algorithm: "xchacha20-poly1305" }, /"([0-9a-f]{48})"/g],
    ["encryption-key-generator", { keySize: "512" }, /"([0-9a-f]{128})"/g],
    ["secure-random-bytes-generator", { bytes: 20 }, /"([0-9a-f]{40})"/g],
    ["secure-random-string-generator", { length: 24, charset: "digits" }, /"(\d{24})"/g],
    ["recovery-code-generator", { count: 5, groups: 2, groupLength: 5, charset: "digits" }, /"(\d{5}-\d{5})"/g, 5],
    ["otp-secret-generator", { bytes: 20 }, /"([A-Z2-7]{32})"/g],
    ["hmac-secret-generator", { hash: "sha512" }, /"([0-9a-f]{128})"/g],
    ["passphrase-generator", { words: 4, separator: "-" }, /"([a-z]+-[a-z]+-[a-z]+-[a-z]+)"/g],
  ];
  for (const [slug, o, re, n] of gen)
    it(`[${slug}] output format/length and non-repetition | ${JSON.stringify(o)}`, () => strings(slug, o, re, n));
  it("[secure-random-number-generator] unique values stay in range", async () => {
    const r = await run("secure-random-number-generator", "", { min: 5, max: 14, count: 10, unique: true });
    const nums = (Object.values(r).find(Array.isArray) as unknown[]).map(Number).sort((a, b) => a - b);
    expect(nums).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  });
  rejects("secure-random-number-generator", "", { min: 5, max: 6, count: 10, unique: true });
});

describe("calculators and analysers", () => {
  k("password-entropy-calculator", "length*log2(pool)", "", { length: 12, poolSize: 94 }, has("78.6"));
  k("encryption-key-size-calculator", "NIST SP 800-57: RSA-3072 = 128-bit", "", { family: "rsa", bits: 3072 }, has("128"));
  k("encryption-output-size-calculator", "AES-GCM: n + 16 tag + 12 IV", "", { plaintextBytes: 1000 }, has("1028"));
  k("encryption-output-size-calculator", "AES-CBC PKCS7: 1008 + 16 IV", "", { mode: "aes-cbc", plaintextBytes: 1000 }, has("1024"));
  k("cryptographic-key-strength-analyzer", "NIST SP 800-57: AES-256", "", {}, has("256"));
  k(
    "cryptographic-key-strength-analyzer",
    "NIST SP 800-57: RSA-1024 is weak",
    "",
    { algorithm: "rsa", bits: 1024 },
    has("80", /weak|broken|insecure|disallow|not acceptable|legacy/i),
  );
  k("cryptographic-randomness-analyzer", "all-zero bytes have entropy 0", "00".repeat(64), {}, has(/entropy[^,}]*":\s*"?0(\.0+)?\b/i));
  k("password-strength-checker", "'password' is in every common list", "", { password: "password" }, has(/very weak|common|weak/i));
  k("weak-algorithm-detector", "MD5 and DES are broken", "", { code: 'const h = md5(x); Cipher.getInstance("DES")' }, has("MD5", "DES"));
  k(
    "cryptographic-configuration-analyzer",
    "TLS 1.0 and RC4 are deprecated",
    "",
    { config: "ssl_protocols TLSv1; ssl_ciphers RC4-MD5;" },
    has(/TLS ?v?1(\.0)?/i, /RC4/),
  );
  k(
    "padding-format-inspector",
    "PKCS7 by hand",
    "61626364656667686969696909090909".slice(0, 14) + "090909090909090909",
    { inputEncoding: "hex" },
    has("PKCS#7", "9 bytes of 0x09"),
  );
  k("pkcs7-padding-unpadding", "RFC5652 by hand", "abc", {}, has("6162630d0d0d0d0d0d0d0d0d0d0d0d0d"));
  k(
    "pkcs7-padding-unpadding",
    "RFC5652 by hand",
    "6162630d0d0d0d0d0d0d0d0d0d0d0d0d",
    { operation: "unpad", inputEncoding: "hex" },
    has("616263"),
  );
  rejects("pkcs7-padding-unpadding", "6162630e0d0d0d0d0d0d0d0d0d0d0d0d", { operation: "unpad", inputEncoding: "hex" });
});

describe("asymmetric: node:crypto / openssl interop", () => {
  const pem = {
    publicKeyEncoding: { type: "spki" as const, format: "pem" as const },
    privateKeyEncoding: { type: "pkcs8" as const, format: "pem" as const },
  };
  const kp: Record<string, () => { publicKey: string; privateKey: string }> = {};
  const cache = new Map<string, any>();
  const pair = (t: string): { publicKey: string; privateKey: string } => {
    if (!cache.has(t))
      cache.set(
        t,
        t === "rsa"
          ? nc.generateKeyPairSync("rsa", { modulusLength: 2048, ...pem })
          : t === "ec"
            ? nc.generateKeyPairSync("ec", { namedCurve: "P-256", ...pem })
            : t === "dsa"
              ? nc.generateKeyPairSync("dsa", { modulusLength: 2048, divisorLength: 256, ...pem })
              : nc.generateKeyPairSync(t as any, pem as any),
      );
    return cache.get(t);
  };
  void kp;
  const PSS = { padding: nc.constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 };
  function signing(gen: string, val: string, type: string, extra: Record<string, unknown> = {}, pad: object = {}, files = false) {
    const hashAlg = type === "ed25519" || type === "ed448" ? null : "sha256";
    const f = () => (files ? [ff(M)] : []);
    const inp = files ? "" : MSG;
    it(`[${gen}] signature verified by node:crypto (${type})`, async () => {
      const r = await run(gen, inp, { privateKey: pair(type).privateKey, ...extra }, f());
      const sig = r.signature as string;
      expect(sig, s(r)).toBeTruthy();
      expect(nc.verify(hashAlg, M, { key: pair(type).publicKey, ...pad }, Buffer.from(sig, "base64"))).toBe(true);
    });
    it(`[${val}] accepts a node:crypto signature and rejects a tampered message (${type})`, async () => {
      const sig = nc.sign(hashAlg, M, { key: pair(type).privateKey, ...pad }).toString("base64");
      await valid(true)(await run(val, inp, { publicKey: pair(type).publicKey, signature: sig, ...extra }, f()));
      await valid(false)(
        await run(
          val,
          files ? "" : MSG + "!",
          { publicKey: pair(type).publicKey, signature: sig, ...extra },
          files ? [ff(enc("other"))] : [],
        ),
      );
    });
  }
  signing("rsa-signature-generator", "rsa-signature-validator", "rsa");
  signing("rsa-pss-signature-generator", "rsa-pss-signature-validator", "rsa", {}, PSS);
  signing("ecdsa-signature-generator", "ecdsa-signature-validator", "ec");
  for (const [curve, nodeName, n] of [
    ["P-256", "prime256v1", "ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551"],
    ["P-384", "secp384r1", "ffffffffffffffffffffffffffffffffffffffffffffffffc7634d81f4372ddf581a0db248b0a77aecec196accc52973"],
    ["secp256k1", "secp256k1", "fffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141"],
  ] as const)
    it(`[ecdsa-signature-validator] accepts an OpenSSL high-S signature on ${curve}`, async () => {
      const k_ = nc.generateKeyPairSync("ec", { namedCurve: nodeName, ...pem });
      const hash = curve === "P-384" ? "sha384" : "sha256";
      const size = n.length / 2;
      let raw: Buffer;
      do raw = nc.sign(hash, M, { key: k_.privateKey, dsaEncoding: "ieee-p1363" });
      while (BigInt("0x" + raw.subarray(size).toString("hex")) <= BigInt("0x" + n) / 2n);
      expect(nc.verify(hash, M, { key: k_.publicKey, dsaEncoding: "ieee-p1363" }, raw)).toBe(true);
      await valid(true)(
        await run("ecdsa-signature-validator", MSG, {
          publicKey: k_.publicKey,
          signature: raw.toString("base64"),
          signatureFormat: "raw",
          hash,
        }),
      );
    });
  signing("ed25519-signature-generator", "ed25519-signature-validator", "ed25519");
  signing("ed448-signature-generator", "ed448-signature-validator", "ed448");
  {
    const p = BigInt("0x" + nc.getDiffieHellman("modp14").getPrime("hex"));
    const q = (p - 1n) / 2n;
    const pow = (b: bigint, e: bigint, m: bigint) => {
      let r = 1n;
      for (b %= m; e > 0n; e >>= 1n) {
        if (e & 1n) r = (r * b) % m;
        b = (b * b) % m;
      }
      return r;
    };
    const x = 0x1234567890abcdef1234567890abcdefn;
    const y = pow(4n, x, p);
    const z = BigInt("0x" + H("sha256")) % q;
    const hex = (n: bigint) => (n.toString(16).length % 2 ? "0" : "") + n.toString(16);
    it("[dsa-signature-generator] signature satisfies the DSA equation (independent BigInt, OpenSSL modp14 prime)", async () => {
      const out = await run("dsa-signature-generator", MSG, { privateKey: JSON.stringify({ bits: 2048, x: hex(x) }) });
      const der = Buffer.from(out.signature, "base64"); // raw bytes, not DER
      expect(der).toHaveLength(512); // r||s, each padded to the 2048-bit group size
      const r = BigInt("0x" + der.subarray(0, 256).toString("hex"));
      const sg = BigInt("0x" + der.subarray(256).toString("hex"));
      const w = pow(sg, q - 2n, q);
      expect(((pow(4n, (z * w) % q, p) * pow(y, (r * w) % q, p)) % p) % q).toBe(r);
    });
    it("[dsa-signature-validator] validator agrees with generator and rejects tampering", async () => {
      const g = await run("dsa-signature-generator", MSG, { privateKey: JSON.stringify({ bits: 2048, x: hex(x) }) });
      const pub = JSON.stringify({ bits: 2048, y: hex(y) });
      await valid(true)(await run("dsa-signature-validator", MSG, { publicKey: pub, signature: g.signature }));
      await valid(false)(await run("dsa-signature-validator", MSG + "!", { publicKey: pub, signature: g.signature }));
    });
  }
  signing("digital-signature-generator", "digital-signature-validator", "ed25519");
  signing("message-signature-generator", "message-signature-validator", "ec", { algorithm: "ecdsa" });
  signing("file-signature-generator", "file-signature-validator", "ed25519", {}, {}, true);

  for (const [slug, scheme] of [
    ["rsa-encryption-decryption", "oaep"],
    ["rsa-oaep-encryption-decryption", "oaep"],
    ["rsa-pkcs1-v15-encryption-decryption", "pkcs1"],
  ] as const) {
    it(`[${slug}] interoperates with node:crypto ${scheme}`, async () => {
      const k_ = pair("rsa");
      const opt =
        scheme === "oaep"
          ? { key: k_.privateKey, padding: nc.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }
          : { key: k_.privateKey, padding: nc.constants.RSA_PKCS1_PADDING };
      const pubOpt = { ...opt, key: k_.publicKey };
      const d = await run(slug, nc.publicEncrypt(pubOpt, M).toString("base64"), { operation: "decrypt", privateKey: k_.privateKey });
      expect(d.plaintext, s(d)).toBe(MSG);
      if (scheme === "oaep") {
        const e = await run(slug, MSG, { publicKey: k_.publicKey });
        expect(nc.privateDecrypt(opt, Buffer.from(e.ciphertext, "base64")).toString()).toBe(MSG);
      } else {
        const e = await run(slug, MSG, { publicKey: k_.publicKey });
        const raw = nc.privateDecrypt({ key: k_.privateKey, padding: nc.constants.RSA_NO_PADDING }, Buffer.from(e.ciphertext, "base64"));
        expect(raw.subarray(0, 2).toString("hex")).toBe("0002");
        expect(raw.subarray(raw.indexOf(0, 2) + 1).toString()).toBe(MSG);
      }
    });
  }

  const keyGen = (slug: string, opts: Record<string, unknown>, type: string, curve?: string) =>
    it(`[${slug}] node:crypto parses the generated key pair (${type}${curve ?? ""})`, async () => {
      const r = await run(slug, "", opts);
      const blocks = pems(r).match(/-----BEGIN [A-Z ]+-----\n[^-]+-----END [A-Z ]+-----/g)!;
      expect(blocks, s(r)).toBeTruthy();
      const priv = nc.createPrivateKey(blocks.find((b) => b.includes("PRIVATE"))!);
      const pub = nc.createPublicKey(blocks.find((b) => b.includes("PUBLIC"))!);
      expect(priv.asymmetricKeyType).toBe(type);
      if (curve) expect(priv.asymmetricKeyDetails?.namedCurve).toBe(curve);
      expect(nc.createPublicKey(priv).export({ type: "spki", format: "pem" })).toBe(pub.export({ type: "spki", format: "pem" }));
    });
  keyGen("rsa-key-pair-generator", {}, "rsa");
  keyGen("ecc-key-pair-generator", {}, "ec", "prime256v1");
  keyGen("ecc-key-pair-generator", { curve: "secp256k1" }, "ec", "secp256k1");
  keyGen("ed25519-key-pair-generator", {}, "ed25519");
  keyGen("ed448-key-pair-generator", {}, "ed448");
  keyGen("x25519-key-pair-generator", {}, "x25519");
  keyGen("x448-key-pair-generator", {}, "x448");

  it("[rsa-public-key-extractor] node:crypto public key", async () => {
    const r = await run("rsa-public-key-extractor", "", { privateKey: pair("rsa").privateKey });
    expect(pems(r)).toContain(pair("rsa").publicKey.trim());
  });
  for (const [slug, dir, from, to] of [
    ["pkcs1-key-converter", "pkcs8-to-pkcs1", "pkcs8", "pkcs1"],
    ["pkcs8-key-converter", "pkcs1-to-pkcs8", "pkcs1", "pkcs8"],
  ] as const)
    it(`[${slug}] same bytes as node:crypto export`, async () => {
      const key = nc.createPrivateKey(pair("rsa").privateKey);
      const r = await run(slug, key.export({ type: from, format: "pem" }) as string, { direction: dir });
      expect(pems(r)).toContain((key.export({ type: to, format: "pem" }) as string).trim());
    });
  it("[public-key-fingerprint-generator] SHA-256 of the SPKI DER", async () => {
    const der = nc.createPublicKey(pair("ed25519").publicKey).export({ type: "spki", format: "der" });
    const h = nc.createHash("sha256").update(der).digest();
    expect(s(await run("public-key-fingerprint-generator", "", { publicKey: pair("ed25519").publicKey })).replace(/:/g, "")).toMatch(
      new RegExp(`${h.toString("hex")}|${h.toString("base64").replace(/=+$/, "").replace(/[+]/g, "\\+")}`, "i"),
    );
  });
  it("[public-and-private-key-matcher] matching and non-matching node pairs", async () => {
    const other = nc.generateKeyPairSync("ed25519", pem as any) as any;
    await valid(true)(
      await run("public-and-private-key-matcher", "", { first: pair("ed25519").publicKey, second: pair("ed25519").privateKey }),
    );
    await valid(false)(await run("public-and-private-key-matcher", "", { first: other.publicKey, second: pair("ed25519").privateKey }));
  });
  it("[rsa-key-validator] node key valid, corrupted key invalid", async () => {
    expect(s(await run("rsa-key-validator", "", { key: pair("rsa").privateKey }))).toMatch(/"valid":\s*true/);
    await expect(
      run("rsa-key-validator", "", { key: "-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----" }).then((r) => {
        if (/"valid":\s*false/.test(s(r))) throw new Error("invalid");
      }),
    ).rejects.toThrow();
  });
  it("[ecc-key-validator] node EC key", async () => {
    expect(s(await run("ecc-key-validator", "", { key: pair("ec").publicKey }))).toMatch(/P-?256|prime256v1/);
  });
  const spkiDer = () => nc.createPublicKey(pair("rsa").publicKey).export({ type: "spki", format: "der" });
  const fp = () => nc.createHash("sha256").update(spkiDer()).digest("hex");
  it("[pem-key-viewer] RSA type, DER length and SHA-256 from node", async () => {
    const out = s(await run("pem-key-viewer", pair("rsa").publicKey, {}));
    expect(out).toContain('"RSA"');
    expect(out).toContain(`"derBytes":${spkiDer().length}`);
    expect(out.replace(/:/g, "")).toContain(fp());
  });
  it("[der-key-viewer] DER length and SHA-256 from node", async () => {
    const out = s(await run("der-key-viewer", spkiDer().toString("base64"), {}));
    expect(out).toContain(`"derBytes":${spkiDer().length}`);
    expect(out.replace(/:/g, "")).toContain(fp());
  });
  it("[private-key-encryption-decryption] openssl-compatible encrypted PKCS#8 opens with node", async () => {
    const r = await run("private-key-encryption-decryption", "", { key: pair("ec").privateKey, passphrase: "pw-123456" });
    const block = pems(r).match(/-----BEGIN ENCRYPTED PRIVATE KEY-----[^-]+-----END ENCRYPTED PRIVATE KEY-----/)![0];
    expect(nc.createPrivateKey({ key: block, passphrase: "pw-123456" }).export({ type: "pkcs8", format: "pem" })).toBe(
      pair("ec").privateKey,
    );
    expect(() => nc.createPrivateKey({ key: block, passphrase: "bad" })).toThrow();
  });
  it("[private-key-passphrase-changer] node opens the key with the new passphrase only", async () => {
    const old = nc
      .createPrivateKey(pair("ec").privateKey)
      .export({ type: "pkcs8", format: "pem", cipher: "aes-256-cbc", passphrase: "old-pass-1" }) as string;
    const r = await run("private-key-passphrase-changer", "", { key: old, oldPassphrase: "old-pass-1", newPassphrase: "new-pass-2" });
    const block = pems(r).match(/-----BEGIN ENCRYPTED PRIVATE KEY-----[^-]+-----END ENCRYPTED PRIVATE KEY-----/)![0];
    expect(nc.createPrivateKey({ key: block, passphrase: "new-pass-2" }).export({ type: "pkcs8", format: "pem" })).toBe(
      pair("ec").privateKey,
    );
    expect(() => nc.createPrivateKey({ key: block, passphrase: "old-pass-1" })).toThrow();
  });
  it("[ecdh-key-exchange] shared secret equals node diffieHellman", async () => {
    const a = nc.generateKeyPairSync("x25519");
    const b = nc.generateKeyPairSync("x25519", pem as any) as any;
    const secret = nc.diffieHellman({ privateKey: a.privateKey, publicKey: nc.createPublicKey(b.publicKey) });
    const r = s(
      await run("ecdh-key-exchange", "", {
        privateKey: a.privateKey.export({ type: "pkcs8", format: "pem" }),
        peerPublicValue: "",
        peerPublicKey: b.publicKey,
      }),
    );
    expect(r.toLowerCase().includes(secret.toString("hex")) || r.includes(secret.toString("base64"))).toBe(true);
  });
  it("[diffie-hellman-key-exchange] both sides derive the same secret (RFC3526 group checked by node)", async () => {
    const g = nc.getDiffieHellman("modp14");
    g.generateKeys();
    const r = await run("diffie-hellman-key-exchange", "", { peerPublicValue: g.getPublicKey("hex") });
    const all = s(r);
    const mine = [...all.matchAll(/"([0-9a-fA-F]{500,512})"/g)].map((m) => m[1]);
    const secrets = mine.filter((h) => {
      try {
        return all.includes(g.computeSecret(Buffer.from(h, "hex")).toString("hex"));
      } catch {
        return false;
      }
    });
    expect(secrets.length, all.slice(0, 600)).toBeGreaterThan(0);
  });
});

describe("certificates and containers", () => {
  const cert = () => {
    const key = path.join(tmp, "k.pem");
    ssl([
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      key,
      "-out",
      "c.pem",
      "-subj",
      "/CN=kat.example.test/O=KAT",
      "-days",
      "100",
    ]);
    return { key: readFileSync(key, "utf8"), pem: readFileSync(path.join(tmp, "c.pem"), "utf8") };
  };
  let c: ReturnType<typeof cert>;
  const C = () => (c ||= cert());
  for (const slug of ["x509-certificate-decoder", "ssl-certificate-decoder"])
    it(`[${slug}] openssl certificate fields`, async () => {
      const out = s(await run(slug, C().pem));
      expect(out).toContain("kat.example.test");
      expect(out.replace(/:/g, "").toUpperCase()).toContain(new nc.X509Certificate(C().pem).serialNumber.replace(/^0+/, ""));
    });
  it("[certificate-fingerprint-generator] equals node fingerprint256", async () => {
    const out = s(await run("certificate-fingerprint-generator", C().pem))
      .replace(/:/g, "")
      .toUpperCase();
    expect(out).toContain(new nc.X509Certificate(C().pem).fingerprint256.replace(/:/g, ""));
  });
  it("[certificate-expiry-checker] 100 day certificate", async () => {
    expect(s(await run("certificate-expiry-checker", C().pem))).toMatch(/"(daysLeft|daysRemaining|daysUntilExpiry)":\s*(99|100)\b/);
  });
  it("[certificate-and-private-key-matcher] matching and other key", async () => {
    await valid(true)(await run("certificate-and-private-key-matcher", "", { first: C().pem, second: C().key }));
    const other = nc.generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
    await valid(false)(await run("certificate-and-private-key-matcher", "", { first: C().pem, second: other }));
  });
  it("[certificate-chain-validator] self-signed trusted root", async () => {
    await valid(true)(await run("certificate-chain-validator", "", { chain: C().pem, trustedRoots: C().pem }));
  });
  const blocksOf = (r: unknown, label: string) =>
    pems(r).match(new RegExp(`-----BEGIN ${label}-----[^-]+-----END ${label}-----`, "g")) ?? [];
  it("[certificate-signing-request-generator] openssl req -verify accepts it", async () => {
    const csr = blocksOf(await run("certificate-signing-request-generator", "", { commonName: "example.com" }), "CERTIFICATE REQUEST")[0];
    const out = ssl(["req", "-verify", "-noout", "-text"], csr + "\n").toString();
    expect(out).toContain("example.com");
  });
  it("[certificate-signing-request-decoder] openssl CSR", async () => {
    const csr = ssl(["req", "-new", "-newkey", "rsa:2048", "-nodes", "-keyout", "x.pem", "-subj", "/CN=csr.kat.test"]).toString();
    expect(s(await run("certificate-signing-request-decoder", csr))).toContain("csr.kat.test");
  });
  for (const slug of ["self-signed-certificate-generator", "x509-certificate-generator"])
    it(`[${slug}] node X509Certificate verifies self-signature`, async () => {
      const r = await run(slug, "", { commonName: "example.com", validDays: 30 });
      const x = new nc.X509Certificate(blocksOf(r, "CERTIFICATE")[0]!);
      expect(x.verify(x.publicKey)).toBe(true);
      expect(x.subject).toContain("example.com");
      expect((Date.parse(x.validTo) - Date.parse(x.validFrom)) / 86400000).toBeCloseTo(30, 0);
      expect(x.checkPrivateKey(nc.createPrivateKey(blocksOf(r, "PRIVATE KEY")[0]!))).toBe(true);
    });
  const p12 = () => {
    C();
    ssl(["pkcs12", "-export", "-inkey", "k.pem", "-in", "c.pem", "-out", "o.p12", "-passout", "pass:p12pass", "-name", "kat"]);
    return readFileSync(path.join(tmp, "o.p12"));
  };
  it("[pkcs12-viewer] openssl-made PKCS#12", async () => {
    expect(s(await run("pkcs12-viewer", p12().toString("base64"), { password: "p12pass" }))).toContain("kat.example.test");
  });
  it("[pkcs12-to-pem-converter] openssl-made PKCS#12", async () => {
    const r = await run("pkcs12-to-pem-converter", p12().toString("base64"), { password: "p12pass" });
    expect(new nc.X509Certificate(blocksOf(r, "CERTIFICATE")[0]!).fingerprint256).toBe(new nc.X509Certificate(C().pem).fingerprint256);
    expect(nc.createPrivateKey(blocksOf(r, "PRIVATE KEY")[0]!).export({ type: "pkcs8", format: "pem" })).toBe(
      nc.createPrivateKey(C().key).export({ type: "pkcs8", format: "pem" }),
    );
  });
  for (const slug of ["pkcs12-generator", "pem-to-pkcs12-converter"])
    it(`[${slug}] openssl pkcs12 opens the file`, async () => {
      const r: any = await run(slug, "", { privateKey: C().key, certificates: C().pem, password: "newpass1" });
      const blob: Blob | undefined = r.blob;
      const bytes = blob ? Buffer.from(await blob.arrayBuffer()) : Buffer.from(/[A-Za-z0-9+/]{600,}={0,2}/.exec(s(r))![0], "base64");
      writeFileSync(path.join(tmp, "g.p12"), bytes);
      expect(ssl(["pkcs12", "-in", "g.p12", "-passin", "pass:newpass1", "-nodes"]).toString()).toContain("kat.example.test");
    });
  it("[ssh-key-pair-generator] ssh-keygen reads the key pair", async () => {
    const r = pems(await run("ssh-key-pair-generator", ""));
    const priv = r.match(/-----BEGIN OPENSSH PRIVATE KEY-----[^-]+-----END OPENSSH PRIVATE KEY-----/)![0];
    const pub = /ssh-ed25519 [A-Za-z0-9+/=]+/.exec(r)![0];
    writeFileSync(path.join(tmp, "id"), priv + "\n", { mode: 0o600 });
    expect(execFileSync("ssh-keygen", ["-y", "-f", path.join(tmp, "id")]).toString()).toContain(pub);
  });
  it("[ssh-key-format-converter] ssh-keygen PKCS8 export", async () => {
    execFileSync("ssh-keygen", ["-q", "-t", "rsa", "-b", "2048", "-N", "", "-f", path.join(tmp, "r")]);
    const pub = readFileSync(path.join(tmp, "r.pub"), "utf8");
    const want = execFileSync("ssh-keygen", ["-e", "-m", "PKCS8", "-f", path.join(tmp, "r.pub")])
      .toString()
      .trim();
    expect(pems(await run("ssh-key-format-converter", "", { key: pub }))).toContain(want);
  });
  it("[ssh-public-key-viewer] fingerprint equals ssh-keygen -l", async () => {
    execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", "me@host", "-f", path.join(tmp, "e")]);
    const fp = /SHA256:(\S+)/.exec(execFileSync("ssh-keygen", ["-l", "-f", path.join(tmp, "e.pub")]).toString())![1];
    expect(s(await run("ssh-public-key-viewer", "", { key: readFileSync(path.join(tmp, "e.pub"), "utf8") }))).toContain(fp);
  });
});

describe("password-based encryption round trips (wrong password must fail)", () => {
  for (const [slug, input] of [
    ["text-encryption-decryption", MSG],
    ["json-encryption-decryption", '{"a":"ខ្មែរ","n":1}'],
    ["xml-encryption-decryption", "<a>ខ្មែរ</a>"],
    ["yaml-encryption-decryption", "a: ខ្មែរ\n"],
  ] as const)
    it(`[${slug}] round trip + wrong password`, async () => {
      const e = await run(slug, input, { password: "pw-123456", iterations: 100000 });
      const token = e.output as string;
      expect(token, s(e)).toBeTruthy();
      expect(token).not.toContain(input);
      const d = await run(slug, token, { operation: "decrypt", password: "pw-123456" });
      expect(d.output).toBe(input);
      await expect(run(slug, token, { operation: "decrypt", password: "wrong-pass" })).rejects.toThrow();
    });
});
