/* Hash algorithm table: one async interface over @noble/hashes (sync) and hash-wasm (WASM), plus MD2 (js-md2) and Tiger. HMAC is composed generically from it. */
import { blake2b, blake2s } from "@noble/hashes/blake2.js";
import { blake3 } from "@noble/hashes/blake3.js";
import { md5, ripemd160, sha1 } from "@noble/hashes/legacy.js";
import { sha224, sha256, sha384, sha512, sha512_224, sha512_256 } from "@noble/hashes/sha2.js";
import { keccak_256, keccak_512, sha3_224, sha3_256, sha3_384, sha3_512, shake128, shake256 } from "@noble/hashes/sha3.js";
import { concat, fromHex, type Bytes } from "../core/bytes";
import type { Strength } from "../core/spec";
import { tiger } from "./tiger";

export interface HashAlgo {
  id: string;
  label: string;
  /** Default digest size in bits. */
  bits: number;
  /** Internal block size in bytes (HMAC). */
  block: number;
  strength: Strength;
  year: number;
  standard: string;
  /** Digest; `outLen` (bytes) applies to XOF-style functions. */
  run: (data: Uint8Array, outLen?: number) => Promise<Uint8Array> | Uint8Array;
  variable?: { min: number; max: number };
  maxInput?: number;
}

const wasm = async <K extends "md4" | "whirlpool" | "sm3">(name: K, data: Uint8Array): Promise<Uint8Array> => {
  const hw = await import("hash-wasm");
  return fromHex(await hw[name](data));
};

const MD2 = async (data: Uint8Array): Promise<Uint8Array> => {
  const mod = await import("js-md2");
  return new Uint8Array((mod as unknown as { default: { digest(m: Uint8Array): number[] } }).default.digest(data));
};

export const HASHES: Record<string, HashAlgo> = {
  md2: { id: "md2", label: "MD2", bits: 128, block: 16, strength: "broken", year: 1989, standard: "RFC 1319", run: MD2 },
  md4: { id: "md4", label: "MD4", bits: 128, block: 64, strength: "broken", year: 1990, standard: "RFC 1320", run: (d) => wasm("md4", d) },
  md5: { id: "md5", label: "MD5", bits: 128, block: 64, strength: "broken", year: 1991, standard: "RFC 1321", run: (d) => md5(d) },
  sha1: { id: "sha1", label: "SHA-1", bits: 160, block: 64, strength: "legacy", year: 1995, standard: "FIPS 180-4", run: (d) => sha1(d) },
  sha224: {
    id: "sha224",
    label: "SHA-224",
    bits: 224,
    block: 64,
    strength: "modern",
    year: 2004,
    standard: "FIPS 180-4",
    run: (d) => sha224(d),
  },
  sha256: {
    id: "sha256",
    label: "SHA-256",
    bits: 256,
    block: 64,
    strength: "modern",
    year: 2001,
    standard: "FIPS 180-4",
    run: (d) => sha256(d),
  },
  sha384: {
    id: "sha384",
    label: "SHA-384",
    bits: 384,
    block: 128,
    strength: "modern",
    year: 2001,
    standard: "FIPS 180-4",
    run: (d) => sha384(d),
  },
  sha512: {
    id: "sha512",
    label: "SHA-512",
    bits: 512,
    block: 128,
    strength: "modern",
    year: 2001,
    standard: "FIPS 180-4",
    run: (d) => sha512(d),
  },
  sha512_224: {
    id: "sha512_224",
    label: "SHA-512/224",
    bits: 224,
    block: 128,
    strength: "modern",
    year: 2012,
    standard: "FIPS 180-4",
    run: (d) => sha512_224(d),
  },
  sha512_256: {
    id: "sha512_256",
    label: "SHA-512/256",
    bits: 256,
    block: 128,
    strength: "modern",
    year: 2012,
    standard: "FIPS 180-4",
    run: (d) => sha512_256(d),
  },
  sha3_224: {
    id: "sha3_224",
    label: "SHA3-224",
    bits: 224,
    block: 144,
    strength: "modern",
    year: 2015,
    standard: "FIPS 202",
    run: (d) => sha3_224(d),
  },
  sha3_256: {
    id: "sha3_256",
    label: "SHA3-256",
    bits: 256,
    block: 136,
    strength: "modern",
    year: 2015,
    standard: "FIPS 202",
    run: (d) => sha3_256(d),
  },
  sha3_384: {
    id: "sha3_384",
    label: "SHA3-384",
    bits: 384,
    block: 104,
    strength: "modern",
    year: 2015,
    standard: "FIPS 202",
    run: (d) => sha3_384(d),
  },
  sha3_512: {
    id: "sha3_512",
    label: "SHA3-512",
    bits: 512,
    block: 72,
    strength: "modern",
    year: 2015,
    standard: "FIPS 202",
    run: (d) => sha3_512(d),
  },
  shake128: {
    id: "shake128",
    label: "SHAKE128",
    bits: 256,
    block: 168,
    strength: "modern",
    year: 2015,
    standard: "FIPS 202",
    run: (d, n) => shake128(d, { dkLen: n ?? 32 }),
    variable: { min: 1, max: 1024 },
  },
  shake256: {
    id: "shake256",
    label: "SHAKE256",
    bits: 512,
    block: 136,
    strength: "modern",
    year: 2015,
    standard: "FIPS 202",
    run: (d, n) => shake256(d, { dkLen: n ?? 64 }),
    variable: { min: 1, max: 1024 },
  },
  keccak256: {
    id: "keccak256",
    label: "Keccak-256",
    bits: 256,
    block: 136,
    strength: "modern",
    year: 2011,
    standard: "Keccak submission (pre-FIPS 202 padding)",
    run: (d) => keccak_256(d),
  },
  keccak512: {
    id: "keccak512",
    label: "Keccak-512",
    bits: 512,
    block: 72,
    strength: "modern",
    year: 2011,
    standard: "Keccak submission (pre-FIPS 202 padding)",
    run: (d) => keccak_512(d),
  },
  blake2b: {
    id: "blake2b",
    label: "BLAKE2b",
    bits: 512,
    block: 128,
    strength: "modern",
    year: 2012,
    standard: "RFC 7693",
    run: (d, n) => blake2b(d, { dkLen: n ?? 64 }),
    variable: { min: 1, max: 64 },
  },
  blake2s: {
    id: "blake2s",
    label: "BLAKE2s",
    bits: 256,
    block: 64,
    strength: "modern",
    year: 2012,
    standard: "RFC 7693",
    run: (d, n) => blake2s(d, { dkLen: n ?? 32 }),
    variable: { min: 1, max: 32 },
  },
  blake3: {
    id: "blake3",
    label: "BLAKE3",
    bits: 256,
    block: 64,
    strength: "modern",
    year: 2020,
    standard: "BLAKE3 specification",
    run: (d, n) => blake3(d, { dkLen: n ?? 32 }),
    variable: { min: 1, max: 1024 },
  },
  ripemd160: {
    id: "ripemd160",
    label: "RIPEMD-160",
    bits: 160,
    block: 64,
    strength: "legacy",
    year: 1996,
    standard: "ISO/IEC 10118-3",
    run: (d) => ripemd160(d),
  },
  whirlpool: {
    id: "whirlpool",
    label: "Whirlpool",
    bits: 512,
    block: 64,
    strength: "legacy",
    year: 2000,
    standard: "ISO/IEC 10118-3",
    run: (d) => wasm("whirlpool", d),
  },
  sm3: {
    id: "sm3",
    label: "SM3",
    bits: 256,
    block: 64,
    strength: "modern",
    year: 2010,
    standard: "GB/T 32905-2016 (RFC draft)",
    run: (d) => wasm("sm3", d),
  },
  tiger: {
    id: "tiger",
    label: "Tiger",
    bits: 192,
    block: 64,
    strength: "legacy",
    year: 1995,
    standard: "Anderson and Biham, FSE 1996",
    run: (d) => tiger(d),
    maxInput: 2 * 1024 * 1024,
  },
};

export const HASH_IDS = Object.keys(HASHES);

/** Hex-encoded digest of the data, with the algorithm's own limits enforced by the caller. */
export async function digest(id: string, data: Uint8Array, outLen?: number): Promise<Uint8Array> {
  return new Uint8Array(await HASHES[id].run(data, outLen));
}

/** HMAC (RFC 2104) over any table hash. Keys longer than the block are hashed first. */
export async function hmac(id: string, key: Uint8Array, data: Uint8Array): Promise<Bytes> {
  const a = HASHES[id];
  let k: Uint8Array = key;
  if (k.length > a.block) k = await digest(id, k);
  const pad = new Uint8Array(a.block);
  pad.set(k);
  const ipad = pad.map((x) => x ^ 0x36);
  const opad = pad.map((x) => x ^ 0x5c);
  const inner = await digest(id, concat(ipad, data));
  return (await digest(id, concat(opad, inner))) as Bytes;
}
