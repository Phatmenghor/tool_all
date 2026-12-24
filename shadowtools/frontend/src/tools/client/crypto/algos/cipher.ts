/* Unified symmetric encrypt/decrypt over @noble/ciphers (AES, ChaCha family), generic block modes for legacy ciphers, CCM, RC4 and Fernet. */
import { cbc, cfb, ctr, ecb, gcm, aessiv } from "@noble/ciphers/aes.js";
import { chacha20, chacha20poly1305, xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { concat, ctEqual, fromBase64, randomBytes, toBase64Url, type Bytes } from "../core/bytes";
import { fail } from "../core/errors";
import type { Strength } from "../core/spec";
import { BLOCKS, makeBlock } from "./blocks";
import { hmac } from "./hash";
import { blockDecrypt, blockEncrypt, type BlockMode } from "./modes";

export type Mode = "gcm" | "cbc" | "ctr" | "cfb" | "ecb" | "ccm" | "siv" | "stream";

export interface CipherInfo {
  id: string;
  label: string;
  modes: readonly Mode[];
  defaultMode: Mode;
  keySizes: readonly number[];
  strength: Strength;
  aead: boolean;
  note: string;
}

const AES_KEYS = [16, 24, 32] as const;
export const CIPHERS: Record<string, CipherInfo> = {
  aes: {
    id: "aes",
    label: "AES",
    modes: ["gcm", "cbc", "ctr", "cfb", "ecb", "ccm", "siv"],
    defaultMode: "gcm",
    keySizes: AES_KEYS,
    strength: "modern",
    aead: false,
    note: "FIPS 197",
  },
  chacha20: {
    id: "chacha20",
    label: "ChaCha20",
    modes: ["stream"],
    defaultMode: "stream",
    keySizes: [32],
    strength: "modern",
    aead: false,
    note: "RFC 8439 (no authentication)",
  },
  chacha20poly1305: {
    id: "chacha20poly1305",
    label: "ChaCha20-Poly1305",
    modes: ["stream"],
    defaultMode: "stream",
    keySizes: [32],
    strength: "modern",
    aead: true,
    note: "RFC 8439",
  },
  xchacha20poly1305: {
    id: "xchacha20poly1305",
    label: "XChaCha20-Poly1305",
    modes: ["stream"],
    defaultMode: "stream",
    keySizes: [32],
    strength: "modern",
    aead: true,
    note: "IRTF draft-irtf-cfrg-xchacha",
  },
  des: {
    id: "des",
    label: "DES",
    modes: ["cbc", "ecb", "ctr"],
    defaultMode: "cbc",
    keySizes: [8],
    strength: "broken",
    aead: false,
    note: "FIPS 46-3 (withdrawn)",
  },
  "3des": {
    id: "3des",
    label: "Triple DES",
    modes: ["cbc", "ecb", "ctr"],
    defaultMode: "cbc",
    keySizes: [16, 24],
    strength: "legacy",
    aead: false,
    note: "SP 800-67",
  },
  blowfish: {
    id: "blowfish",
    label: "Blowfish",
    modes: ["cbc", "ecb", "ctr"],
    defaultMode: "cbc",
    keySizes: Array.from({ length: 14 }, (_, i) => 4 * (i + 1)),
    strength: "legacy",
    aead: false,
    note: "Schneier 1993",
  },
  twofish: {
    id: "twofish",
    label: "Twofish",
    modes: ["cbc", "ecb", "ctr"],
    defaultMode: "cbc",
    keySizes: [16, 24, 32],
    strength: "modern",
    aead: false,
    note: "AES finalist",
  },
  camellia: {
    id: "camellia",
    label: "Camellia",
    modes: ["cbc", "ecb", "ctr"],
    defaultMode: "cbc",
    keySizes: [16, 24, 32],
    strength: "modern",
    aead: false,
    note: "RFC 3713",
  },
  serpent: {
    id: "serpent",
    label: "Serpent",
    modes: ["cbc", "ecb", "ctr"],
    defaultMode: "cbc",
    keySizes: [16, 24, 32],
    strength: "modern",
    aead: false,
    note: "AES finalist",
  },
  sm4: {
    id: "sm4",
    label: "SM4",
    modes: ["cbc", "ecb", "ctr"],
    defaultMode: "cbc",
    keySizes: [16],
    strength: "modern",
    aead: false,
    note: "GB/T 32907-2016",
  },
  rc4: {
    id: "rc4",
    label: "RC4",
    modes: ["stream"],
    defaultMode: "stream",
    keySizes: [5, 8, 16, 24, 32],
    strength: "broken",
    aead: false,
    note: "Prohibited in TLS (RFC 7465)",
  },
  fernet: {
    id: "fernet",
    label: "Fernet",
    modes: ["stream"],
    defaultMode: "stream",
    keySizes: [32],
    strength: "modern",
    aead: true,
    note: "Fernet spec (AES-128-CBC + HMAC-SHA256)",
  },
};

/** Strength of a cipher/mode combination (ECB and unauthenticated modes are downgraded). */
export function comboStrength(cipher: string, mode: Mode): Strength {
  const c = CIPHERS[cipher];
  if (mode === "ecb") return "broken";
  if (c.strength === "modern" && (mode === "cbc" || mode === "ctr" || mode === "cfb") && cipher !== "fernet") return "legacy";
  return c.strength;
}

export interface CryptParams {
  cipher: string;
  mode: Mode;
  key: Uint8Array;
  iv?: Uint8Array | null;
  aad?: Uint8Array;
  tagLen?: number;
  pad?: boolean;
  counter?: number;
  /** RC4-drop[n]. */
  drop?: number;
  /** Fernet timestamp (seconds) and max age (seconds, 0 = none). */
  time?: number;
  ttl?: number;
}

export interface CryptResult {
  data: Bytes;
  iv: Bytes | null;
  /** Authentication tag when the mode appends one (separate view of the tail of `data`). */
  tag: Bytes | null;
}

export function ivLength(cipher: string, mode: Mode): number {
  if (cipher === "aes") return { gcm: 12, cbc: 16, ctr: 16, cfb: 16, ecb: 0, ccm: 13, siv: 0, stream: 0 }[mode];
  if (cipher === "chacha20" || cipher === "chacha20poly1305") return 12;
  if (cipher === "xchacha20poly1305") return 24;
  if (cipher === "rc4" || cipher === "fernet") return 0;
  if (mode === "ecb") return 0;
  return BLOCKS[cipher].block;
}

const wrapAead = (fn: () => Uint8Array): Bytes => {
  try {
    return fn() as Bytes;
  } catch {
    return fail("authFailed");
  }
};

function checkKey(p: CryptParams): void {
  const sizes = p.cipher === "aes" && p.mode === "siv" ? [32, 48, 64] : CIPHERS[p.cipher].keySizes;
  if (!sizes.includes(p.key.length)) fail("badLength", { field: "key", expected: sizes.join(" / "), got: p.key.length });
}

function rc4(key: Uint8Array, data: Uint8Array, drop: number): Bytes {
  const s = Uint8Array.from({ length: 256 }, (_, i) => i);
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 255;
    [s[i], s[j]] = [s[j], s[i]];
  }
  let i = 0;
  let j = 0;
  const next = () => {
    i = (i + 1) & 255;
    j = (j + s[i]) & 255;
    [s[i], s[j]] = [s[j], s[i]];
    return s[(s[i] + s[j]) & 255];
  };
  for (let k = 0; k < drop; k++) next();
  return data.map((b) => b ^ next()) as Bytes;
}

/** AES-CCM (NIST SP 800-38C / RFC 3610) composed from the AES block function. */
function ccm(key: Uint8Array, nonce: Uint8Array, aad: Uint8Array, data: Uint8Array, tagLen: number, encrypt: boolean): Bytes {
  if (nonce.length < 7 || nonce.length > 13) fail("badLength", { field: "nonce", expected: "7-13", got: nonce.length });
  if (tagLen < 4 || tagLen > 16 || tagLen % 2) fail("badNumber", { field: "tagLength", min: 4, max: 16 });
  const L = 15 - nonce.length;
  const E = (b: Uint8Array) => ecb(key, { disablePadding: true }).encrypt(b);
  const ctrBlock = (i: number) => {
    const a = new Uint8Array(16);
    a[0] = L - 1;
    a.set(nonce, 1);
    for (let k = 0, v = i; k < L; k++, v = Math.floor(v / 256)) a[15 - k] = v & 255;
    return a;
  };
  const keystream = (len: number) => {
    const out = new Uint8Array(Math.ceil(len / 16) * 16);
    for (let i = 0; i * 16 < len; i++) out.set(E(ctrBlock(i + 1)), i * 16);
    return out;
  };
  const mac = (msg: Uint8Array) => {
    const b0 = new Uint8Array(16);
    b0[0] = (aad.length ? 64 : 0) | (((tagLen - 2) / 2) << 3) | (L - 1);
    b0.set(nonce, 1);
    for (let k = 0, v = msg.length; k < L; k++, v = Math.floor(v / 256)) b0[15 - k] = v & 255;
    const aadHead =
      aad.length < 0xff00
        ? Uint8Array.of(aad.length >> 8, aad.length & 255)
        : Uint8Array.of(0xff, 0xfe, aad.length >>> 24, (aad.length >> 16) & 255, (aad.length >> 8) & 255, aad.length & 255);
    const pad = (x: Uint8Array) => concat(x, new Uint8Array((16 - (x.length % 16)) % 16));
    const stream = concat(b0, ...(aad.length ? [pad(concat(aadHead, aad))] : []), pad(msg));
    let x = new Uint8Array(16);
    for (let i = 0; i < stream.length; i += 16) x = E(stream.subarray(i, i + 16).map((v, k) => v ^ x[k]));
    return x;
  };
  const s0 = E(ctrBlock(0));
  if (encrypt) {
    const ks = keystream(data.length);
    const ct = data.map((b, i) => b ^ ks[i]);
    const t = mac(data)
      .slice(0, tagLen)
      .map((b, i) => b ^ s0[i]);
    return concat(ct, t);
  }
  if (data.length < tagLen) fail("authFailed");
  const ct = data.subarray(0, data.length - tagLen);
  const tag = data.subarray(data.length - tagLen);
  const ks = keystream(ct.length);
  const pt = ct.map((b, i) => b ^ ks[i]);
  const expect = mac(pt)
    .slice(0, tagLen)
    .map((b, i) => b ^ s0[i]);
  if (!ctEqual(expect, tag)) fail("authFailed");
  return pt as Bytes;
}

async function fernet(p: CryptParams, data: Uint8Array, encrypt: boolean): Promise<CryptResult> {
  const signing = p.key.subarray(0, 16);
  const enc = p.key.subarray(16);
  if (encrypt) {
    const iv = p.iv && p.iv.length ? p.iv : randomBytes(16);
    const ts = new Uint8Array(8);
    new DataView(ts.buffer).setBigUint64(0, BigInt(p.time ?? Math.floor(Date.now() / 1000)));
    const body = concat(Uint8Array.of(0x80), ts, iv, cbc(enc, iv).encrypt(data));
    const token = concat(body, await hmac("sha256", signing, body));
    return { data: new TextEncoder().encode(toBase64Url(token).replace(/$/, "")).slice() as Bytes, iv: iv as Bytes, tag: null };
  }
  const raw = fromBase64(new TextDecoder().decode(data), "token");
  if (raw.length < 73 || raw[0] !== 0x80) fail("badFormat", { what: "Fernet token", reason: "version byte 0x80 expected" });
  const body = raw.subarray(0, raw.length - 32);
  if (!ctEqual(await hmac("sha256", signing, body), raw.subarray(raw.length - 32))) fail("authFailed");
  if (p.ttl) {
    const ts = Number(new DataView(raw.buffer, raw.byteOffset + 1, 8).getBigUint64(0));
    if ((p.time ?? Math.floor(Date.now() / 1000)) - ts > p.ttl) fail("authFailed");
  }
  const pt = wrapAead(() => cbc(enc, raw.subarray(9, 25)).decrypt(raw.subarray(25, raw.length - 32)));
  return { data: pt, iv: raw.slice(9, 25) as Bytes, tag: null };
}

/** Encrypts or decrypts. For decryption `iv` may be omitted: it is then read from the front of the data. */
export async function crypt(p: CryptParams, data: Uint8Array, encrypt: boolean): Promise<CryptResult> {
  const info = CIPHERS[p.cipher];
  if (!info.modes.includes(p.mode)) fail("badChoice", { field: "mode", choices: info.modes.join(", ") });
  checkKey(p);
  if (p.cipher === "fernet") return fernet(p, data, encrypt);
  const need = ivLength(p.cipher, p.mode);
  let iv: Bytes | null = null;
  let body = data;
  if (need > 0) {
    if (p.iv && p.iv.length) iv = p.iv as Bytes;
    else if (encrypt) iv = randomBytes(need);
    else {
      if (data.length < need) fail("badBlock", { size: need });
      iv = data.slice(0, need) as Bytes;
      body = data.subarray(need);
    }
    if (p.cipher === "aes" && p.mode === "ccm") {
      if (iv.length < 7 || iv.length > 13) fail("badLength", { field: "nonce", expected: "7-13", got: iv.length });
    } else if (p.cipher === "aes" && p.mode === "gcm") {
      if (iv.length < 8 || iv.length > 128) fail("badLength", { field: "nonce", expected: "12 (8-128)", got: iv.length });
    } else if (iv.length !== need) fail("badLength", { field: "iv", expected: need, got: iv.length });
  }
  const aad = p.aad ?? new Uint8Array();
  const tagLen = p.tagLen ?? 16;
  let out: Bytes;
  let tag: Bytes | null = null;
  const withTag = (o: Bytes, n: number) => (encrypt ? (tag = o.slice(o.length - n) as Bytes) : null);
  if (p.cipher === "aes") {
    switch (p.mode) {
      case "gcm":
        out = wrapAead(() => (encrypt ? gcm(p.key, iv!, aad).encrypt(body) : gcm(p.key, iv!, aad).decrypt(body)));
        withTag(out, 16);
        break;
      case "cbc":
        out = wrapAead(() =>
          encrypt
            ? cbc(p.key, iv!, { disablePadding: p.pad === false }).encrypt(body)
            : cbc(p.key, iv!, { disablePadding: p.pad === false }).decrypt(body),
        );
        if (!encrypt && p.pad !== false && body.length % 16) fail("badBlock", { size: 16 });
        break;
      case "ecb":
        out = wrapAead(() =>
          encrypt
            ? ecb(p.key, { disablePadding: p.pad === false }).encrypt(body)
            : ecb(p.key, { disablePadding: p.pad === false }).decrypt(body),
        );
        break;
      case "ctr":
        out = (encrypt ? ctr(p.key, iv!).encrypt(body) : ctr(p.key, iv!).decrypt(body)) as Bytes;
        break;
      case "cfb":
        out = (encrypt ? cfb(p.key, iv!).encrypt(body) : cfb(p.key, iv!).decrypt(body)) as Bytes;
        break;
      case "ccm":
        out = ccm(p.key, iv!, aad, body, tagLen, encrypt);
        withTag(out, tagLen);
        break;
      case "siv":
        out = wrapAead(() => (encrypt ? aessiv(p.key, aad).encrypt(body) : aessiv(p.key, aad).decrypt(body)));
        withTag(out.slice(0, 16) as Bytes, 16);
        if (encrypt) tag = out.slice(0, 16) as Bytes;
        break;
      default:
        return fail("badChoice", { field: "mode", choices: info.modes.join(", ") });
    }
    return { data: out, iv, tag };
  }
  if (p.cipher === "chacha20") {
    out = chacha20(p.key, iv!, body, undefined, p.counter ?? 0) as Bytes;
  } else if (p.cipher === "chacha20poly1305" || p.cipher === "xchacha20poly1305") {
    const fn = p.cipher === "chacha20poly1305" ? chacha20poly1305 : xchacha20poly1305;
    out = wrapAead(() => (encrypt ? fn(p.key, iv!, aad).encrypt(body) : fn(p.key, iv!, aad).decrypt(body)));
    withTag(out, 16);
  } else if (p.cipher === "rc4") {
    out = rc4(p.key, body, p.drop ?? 0);
  } else {
    const blk = await makeBlock(p.cipher, p.key);
    const m = p.mode as BlockMode;
    const pad = p.pad !== false;
    out = encrypt ? blockEncrypt(blk, m, body, iv, pad) : blockDecrypt(blk, m, body, iv, pad);
  }
  return { data: out, iv, tag };
}
