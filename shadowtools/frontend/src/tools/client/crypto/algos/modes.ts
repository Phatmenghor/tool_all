/* Generic ECB / CBC / CTR modes with PKCS#7 padding over any single-block cipher (used for the legacy and non-WebCrypto ciphers). */
import { concat, ctEqual, type Bytes } from "../core/bytes";
import { fail } from "../core/errors";

export interface BlockCipher {
  size: number;
  encrypt(block: Uint8Array): Uint8Array;
  decrypt(block: Uint8Array): Uint8Array;
}

export const pkcs7Pad = (data: Uint8Array, size: number): Bytes => {
  const n = size - (data.length % size);
  return concat(data, new Uint8Array(n).fill(n));
};

/** Removes PKCS#7 padding in constant-ish time; any malformed padding raises one generic error. */
export function pkcs7Unpad(data: Uint8Array, size: number): Bytes {
  if (data.length === 0 || data.length % size !== 0) fail("badPadding");
  const n = data[data.length - 1];
  let bad = n === 0 || n > size ? 1 : 0;
  for (let i = 0; i < size; i++) if (i < n && data[data.length - 1 - i] !== n) bad |= 1;
  if (bad) fail("badPadding");
  return data.slice(0, data.length - n) as Bytes;
}

const xor = (a: Uint8Array, b: Uint8Array) => a.map((x, i) => x ^ b[i]);

export type BlockMode = "ecb" | "cbc" | "ctr";

export function blockEncrypt(c: BlockCipher, mode: BlockMode, data: Uint8Array, iv: Uint8Array | null, pad: boolean): Bytes {
  const s = c.size;
  if (mode === "ctr") return ctr(c, data, iv!);
  const msg = pad ? pkcs7Pad(data, s) : data;
  if (msg.length % s) fail("badBlock", { size: s });
  const out = new Uint8Array(msg.length);
  let prev = iv;
  for (let i = 0; i < msg.length; i += s) {
    let blk = msg.subarray(i, i + s);
    if (mode === "cbc") blk = xor(blk, prev!);
    const e = c.encrypt(blk);
    out.set(e, i);
    prev = e;
  }
  return out as Bytes;
}

export function blockDecrypt(c: BlockCipher, mode: BlockMode, data: Uint8Array, iv: Uint8Array | null, pad: boolean): Bytes {
  const s = c.size;
  if (mode === "ctr") return ctr(c, data, iv!);
  if (data.length === 0 || data.length % s) fail("badBlock", { size: s });
  const out = new Uint8Array(data.length);
  let prev = iv;
  for (let i = 0; i < data.length; i += s) {
    const blk = data.subarray(i, i + s);
    let d = c.decrypt(blk);
    if (mode === "cbc") d = xor(d, prev!);
    out.set(d, i);
    prev = blk;
  }
  return pad ? pkcs7Unpad(out, s) : (out as Bytes);
}

function ctr(c: BlockCipher, data: Uint8Array, nonceBlock: Uint8Array): Bytes {
  const s = c.size;
  const counter = Uint8Array.from(nonceBlock);
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += s) {
    const ks = c.encrypt(counter);
    for (let j = 0; j < s && i + j < data.length; j++) out[i + j] = data[i + j] ^ ks[j];
    for (let k = s - 1; k >= 0; k--) if (++counter[k] !== 0) break;
  }
  return out as Bytes;
}

export { ctEqual };
