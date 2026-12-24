/* Serpent (Anderson, Biham, Knudsen; AES finalist), 128/192/256-bit keys, bitsliced reference form with little-endian words (the libgcrypt / Linux convention). Verified with the libgcrypt self-test vectors. */
import type { BlockCipher } from "./modes";

const S = [
  [3, 8, 15, 1, 10, 6, 5, 11, 14, 13, 4, 2, 7, 0, 9, 12],
  [15, 12, 2, 7, 9, 0, 5, 10, 1, 11, 14, 8, 6, 13, 3, 4],
  [8, 6, 7, 9, 3, 12, 10, 15, 13, 1, 14, 4, 0, 11, 5, 2],
  [0, 15, 11, 8, 12, 9, 6, 3, 13, 1, 2, 4, 10, 7, 5, 14],
  [1, 15, 8, 3, 12, 0, 11, 6, 2, 5, 4, 10, 9, 14, 7, 13],
  [15, 5, 2, 11, 4, 10, 9, 12, 0, 3, 14, 8, 13, 6, 7, 1],
  [7, 2, 12, 5, 8, 4, 6, 11, 14, 9, 1, 15, 13, 3, 10, 0],
  [1, 13, 15, 0, 14, 8, 2, 11, 7, 4, 12, 10, 9, 3, 5, 6],
];
const SINV = S.map((s) => {
  const inv = new Array<number>(16);
  s.forEach((v, i) => (inv[v] = i));
  return inv;
});
const rotl = (x: number, r: number) => ((x << r) | (x >>> (32 - r))) >>> 0;
const rotr = (x: number, r: number) => ((x >>> r) | (x << (32 - r))) >>> 0;

function sbox(box: number[], x: number[]): number[] {
  const o = [0, 0, 0, 0];
  for (let j = 0; j < 32; j++) {
    const n = ((x[0] >>> j) & 1) | (((x[1] >>> j) & 1) << 1) | (((x[2] >>> j) & 1) << 2) | (((x[3] >>> j) & 1) << 3);
    const v = box[n];
    for (let b = 0; b < 4; b++) o[b] |= ((v >>> b) & 1) << j;
  }
  return o.map((v) => v >>> 0);
}

function lt(x: number[]): number[] {
  let [a, b, c, d] = x;
  a = rotl(a, 13);
  c = rotl(c, 3);
  b = (b ^ a ^ c) >>> 0;
  d = (d ^ c ^ ((a << 3) >>> 0)) >>> 0;
  b = rotl(b, 1);
  d = rotl(d, 7);
  a = (a ^ b ^ d) >>> 0;
  c = (c ^ d ^ ((b << 7) >>> 0)) >>> 0;
  return [rotl(a, 5), b, rotl(c, 22), d];
}
function ltInv(x: number[]): number[] {
  let [a, b, c, d] = x;
  c = rotr(c, 22);
  a = rotr(a, 5);
  c = (c ^ d ^ ((b << 7) >>> 0)) >>> 0;
  a = (a ^ b ^ d) >>> 0;
  d = rotr(d, 7);
  b = rotr(b, 1);
  d = (d ^ c ^ ((a << 3) >>> 0)) >>> 0;
  b = (b ^ a ^ c) >>> 0;
  c = rotr(c, 3);
  a = rotr(a, 13);
  return [a, b, c, d];
}

const words = (b: Uint8Array) =>
  Array.from({ length: b.length / 4 }, (_, i) => (b[4 * i] | (b[4 * i + 1] << 8) | (b[4 * i + 2] << 16) | (b[4 * i + 3] << 24)) >>> 0);
const bytes = (w: number[]) => Uint8Array.from(w.flatMap((v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]));
const xor4 = (a: number[], k: number[]) => a.map((v, i) => (v ^ k[i]) >>> 0);

export function serpent(key: Uint8Array): BlockCipher {
  const padded = new Uint8Array(32);
  padded.set(key);
  if (key.length < 32) padded[key.length] = 1;
  const w = words(padded);
  const pre: number[] = [...w];
  for (let i = 0; i < 132; i++) pre.push(rotl((pre[i] ^ pre[i + 3] ^ pre[i + 5] ^ pre[i + 7] ^ 0x9e3779b9 ^ i) >>> 0, 11));
  const ks: number[][] = [];
  for (let i = 0; i < 33; i++) ks.push(sbox(S[(((3 - i) % 8) + 8) % 8], pre.slice(8 + 4 * i, 12 + 4 * i)));
  return {
    size: 16,
    encrypt(block) {
      let x = words(block);
      for (let r = 0; r < 32; r++) {
        x = sbox(S[r % 8], xor4(x, ks[r]));
        if (r < 31) x = lt(x);
        else x = xor4(x, ks[32]);
      }
      return bytes(x);
    },
    decrypt(block) {
      let x = words(block);
      for (let r = 31; r >= 0; r--) {
        if (r < 31) x = ltInv(x);
        else x = xor4(x, ks[32]);
        x = xor4(sbox(SINV[r % 8], x), ks[r]);
      }
      return bytes(x);
    },
  };
}
