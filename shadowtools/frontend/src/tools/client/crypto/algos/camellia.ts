/* Camellia (RFC 3713), 128/192/256-bit keys, single-block encrypt/decrypt. Reference implementation following the RFC; verified with the RFC 3713 Appendix A vectors and against the OpenSSL camellia ciphers in tests. */
import type { BlockCipher } from "./modes";

const SBOX1 = Uint8Array.from([
  112, 130, 44, 236, 179, 39, 192, 229, 228, 133, 87, 53, 234, 12, 174, 65, 35, 239, 107, 147, 69, 25, 165, 33, 237, 14, 79, 78, 29, 101,
  146, 189, 134, 184, 175, 143, 124, 235, 31, 206, 62, 48, 220, 95, 94, 197, 11, 26, 166, 225, 57, 202, 213, 71, 93, 61, 217, 1, 90, 214,
  81, 86, 108, 77, 139, 13, 154, 102, 251, 204, 176, 45, 116, 18, 43, 32, 240, 177, 132, 153, 223, 76, 203, 194, 52, 126, 118, 5, 109, 183,
  169, 49, 209, 23, 4, 215, 20, 88, 58, 97, 222, 27, 17, 28, 50, 15, 156, 22, 83, 24, 242, 34, 254, 68, 207, 178, 195, 181, 122, 145, 36, 8,
  232, 168, 96, 252, 105, 80, 170, 208, 160, 125, 161, 137, 98, 151, 84, 91, 30, 149, 224, 255, 100, 210, 16, 196, 0, 72, 163, 247, 117,
  219, 138, 3, 230, 218, 9, 63, 221, 148, 135, 92, 131, 2, 205, 74, 144, 51, 115, 103, 246, 243, 157, 127, 191, 226, 82, 155, 216, 38, 200,
  55, 198, 59, 129, 150, 111, 75, 19, 190, 99, 46, 233, 121, 167, 140, 159, 110, 188, 142, 41, 245, 249, 182, 47, 253, 180, 89, 120, 152, 6,
  106, 231, 70, 113, 186, 212, 37, 171, 66, 136, 162, 141, 250, 114, 7, 185, 85, 248, 238, 172, 10, 54, 73, 42, 104, 60, 56, 241, 164, 64,
  40, 211, 123, 187, 201, 67, 193, 21, 227, 173, 244, 119, 199, 128, 158,
]);
const M64 = (1n << 64n) - 1n;
const M128 = (1n << 128n) - 1n;
const rotl8 = (x: number, r: number) => ((x << r) | (x >>> (8 - r))) & 255;
const S1 = (x: number) => SBOX1[x];
const S2 = (x: number) => rotl8(SBOX1[x], 1);
const S3 = (x: number) => rotl8(SBOX1[x], 7);
const S4 = (x: number) => SBOX1[rotl8(x, 1)];
const SIGMA = [
  0xa09e667f3bcc908bn,
  0xb67ae8584caa73b2n,
  0xc6ef372fe94f82ben,
  0x54ff53a5f1d36f1cn,
  0x10e527fade682d1dn,
  0xb05688c2b3e6c1fdn,
];

function F(input: bigint, ke: bigint): bigint {
  const x = input ^ ke;
  const b = (i: number) => Number((x >> BigInt(56 - 8 * i)) & 255n);
  const t1 = S1(b(0)),
    t2 = S2(b(1)),
    t3 = S3(b(2)),
    t4 = S4(b(3)),
    t5 = S2(b(4)),
    t6 = S3(b(5)),
    t7 = S4(b(6)),
    t8 = S1(b(7));
  const y = [
    t1 ^ t3 ^ t4 ^ t6 ^ t7 ^ t8,
    t1 ^ t2 ^ t4 ^ t5 ^ t7 ^ t8,
    t1 ^ t2 ^ t3 ^ t5 ^ t6 ^ t8,
    t2 ^ t3 ^ t4 ^ t5 ^ t6 ^ t7,
    t1 ^ t2 ^ t6 ^ t7 ^ t8,
    t2 ^ t3 ^ t5 ^ t7 ^ t8,
    t3 ^ t4 ^ t5 ^ t6 ^ t8,
    t1 ^ t4 ^ t5 ^ t6 ^ t7,
  ];
  return y.reduce((a, v) => (a << 8n) | BigInt(v), 0n);
}
const rot32 = (x: bigint) => ((x << 1n) | (x >> 31n)) & 0xffffffffn;
function FL(x: bigint, k: bigint): bigint {
  let x1 = x >> 32n,
    x2 = x & 0xffffffffn;
  const k1 = k >> 32n,
    k2 = k & 0xffffffffn;
  x2 ^= rot32(x1 & k1);
  x1 ^= x2 | k2;
  return (x1 << 32n) | x2;
}
function FLINV(y: bigint, k: bigint): bigint {
  let y1 = y >> 32n,
    y2 = y & 0xffffffffn;
  const k1 = k >> 32n,
    k2 = k & 0xffffffffn;
  y1 ^= y2 | k2;
  y2 ^= rot32(y1 & k1);
  return (y1 << 32n) | y2;
}
const rol = (v: bigint, n: number) => ((v << BigInt(n)) | (v >> BigInt(128 - n))) & M128;
const hi = (v: bigint) => v >> 64n;
const lo = (v: bigint) => v & M64;
const toBig = (b: Uint8Array) => b.reduce((a, v) => (a << 8n) | BigInt(v), 0n);
const toBytes = (v: bigint, n: number) => Uint8Array.from({ length: n }, (_, i) => Number((v >> BigInt(8 * (n - 1 - i))) & 255n));

export function camellia(key: Uint8Array): BlockCipher {
  const klen = key.length;
  let KL: bigint, KR: bigint;
  if (klen === 16) {
    KL = toBig(key);
    KR = 0n;
  } else if (klen === 24) {
    const k = toBig(key);
    KL = k >> 64n;
    KR = ((k & M64) << 64n) | (~(k & M64) & M64);
  } else {
    const k = toBig(key);
    KL = k >> 128n;
    KR = k & M128;
  }
  let d1 = hi(KL ^ KR),
    d2 = lo(KL ^ KR);
  d2 ^= F(d1, SIGMA[0]);
  d1 ^= F(d2, SIGMA[1]);
  d1 ^= hi(KL);
  d2 ^= lo(KL);
  d2 ^= F(d1, SIGMA[2]);
  d1 ^= F(d2, SIGMA[3]);
  const KA = (d1 << 64n) | d2;
  d1 = hi(KA ^ KR);
  d2 = lo(KA ^ KR);
  d2 ^= F(d1, SIGMA[4]);
  d1 ^= F(d2, SIGMA[5]);
  const KB = (d1 << 64n) | d2;
  let kw: bigint[], k: bigint[], ke: bigint[];
  if (klen === 16) {
    kw = [hi(KL), lo(KL), hi(rol(KA, 111)), lo(rol(KA, 111))];
    k = [
      hi(KA),
      lo(KA),
      hi(rol(KL, 15)),
      lo(rol(KL, 15)),
      hi(rol(KA, 15)),
      lo(rol(KA, 15)),
      hi(rol(KL, 45)),
      lo(rol(KL, 45)),
      hi(rol(KA, 45)),
      lo(rol(KL, 60)),
      hi(rol(KA, 60)),
      lo(rol(KA, 60)),
      hi(rol(KL, 94)),
      lo(rol(KL, 94)),
      hi(rol(KA, 94)),
      lo(rol(KA, 94)),
      hi(rol(KL, 111)),
      lo(rol(KL, 111)),
    ];
    ke = [hi(rol(KA, 30)), lo(rol(KA, 30)), hi(rol(KL, 77)), lo(rol(KL, 77))];
  } else {
    kw = [hi(KL), lo(KL), hi(rol(KB, 111)), lo(rol(KB, 111))];
    k = [
      hi(KB),
      lo(KB),
      hi(rol(KR, 15)),
      lo(rol(KR, 15)),
      hi(rol(KA, 15)),
      lo(rol(KA, 15)),
      hi(rol(KB, 30)),
      lo(rol(KB, 30)),
      hi(rol(KL, 45)),
      lo(rol(KL, 45)),
      hi(rol(KA, 45)),
      lo(rol(KA, 45)),
      hi(rol(KR, 60)),
      lo(rol(KR, 60)),
      hi(rol(KB, 60)),
      lo(rol(KB, 60)),
      hi(rol(KL, 77)),
      lo(rol(KL, 77)),
      hi(rol(KR, 94)),
      lo(rol(KR, 94)),
      hi(rol(KA, 94)),
      lo(rol(KA, 94)),
      hi(rol(KL, 111)),
      lo(rol(KL, 111)),
    ];
    ke = [hi(rol(KR, 30)), lo(rol(KR, 30)), hi(rol(KL, 60)), lo(rol(KL, 60)), hi(rol(KA, 77)), lo(rol(KA, 77))];
  }
  const run = (block: Uint8Array, kws: bigint[], ks: bigint[], kes: bigint[]): Uint8Array => {
    const m = toBig(block);
    let a = (m >> 64n) ^ kws[0];
    let b = (m & M64) ^ kws[1];
    for (let i = 0; i < ks.length; i++) {
      if (i > 0 && i % 6 === 0) {
        const j = (i / 6 - 1) * 2;
        a = FL(a, kes[j]);
        b = FLINV(b, kes[j + 1]);
      }
      if (i % 2 === 0) b ^= F(a, ks[i]);
      else a ^= F(b, ks[i]);
    }
    b ^= kws[2];
    a ^= kws[3];
    return toBytes((b << 64n) | a, 16);
  };
  const dkw = [kw[2], kw[3], kw[0], kw[1]];
  const dk = k.slice().reverse();
  const dke = ke.slice().reverse();
  return { size: 16, encrypt: (b) => run(b, kw, k, ke), decrypt: (b) => run(b, dkw, dk, dke) };
}
