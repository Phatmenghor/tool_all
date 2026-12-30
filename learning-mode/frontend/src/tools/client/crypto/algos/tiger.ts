/* Tiger (192-bit, Anderson and Biham, 1995). No maintained JS library hashes raw bytes, so this follows the reference algorithm; the four S-boxes are generated at first use with the published generator (verified in tests against the reference vectors). */
const M = (1n << 64n) - 1n;
const KEY_TEXT = "Tiger - A Fast New Hash Function, by Ross Anderson and Eli Biham";
const INIT: [bigint, bigint, bigint] = [0x0123456789abcdefn, 0xfedcba9876543210n, 0xf096a5b4c3b2e187n];

let T: bigint[][] | null = null; // 4 boxes x 256 entries

function compress(t: bigint[][], blockWords: bigint[], st: bigint[]): void {
  const x = blockWords.slice();
  let [a, b, c] = st;
  const [aa, bb, cc] = [a, b, c];
  const byte = (v: bigint, i: number) => Number((v >> BigInt(8 * i)) & 0xffn);
  const round = (ra: bigint, rb: bigint, rc: bigint, xi: bigint, mul: bigint): [bigint, bigint, bigint] => {
    rc ^= xi;
    ra = (ra - (t[0][byte(rc, 0)] ^ t[1][byte(rc, 2)] ^ t[2][byte(rc, 4)] ^ t[3][byte(rc, 6)])) & M;
    rb = (rb + (t[3][byte(rc, 1)] ^ t[2][byte(rc, 3)] ^ t[1][byte(rc, 5)] ^ t[0][byte(rc, 7)])) & M;
    rb = (rb * mul) & M;
    return [ra, rb, rc];
  };
  const pass = (mul: bigint, order: 0 | 1 | 2) => {
    let v: [bigint, bigint, bigint] = order === 0 ? [a, b, c] : order === 1 ? [c, a, b] : [b, c, a];
    for (let i = 0; i < 8; i++) {
      v = round(v[0], v[1], v[2], x[i], mul);
      v = [v[1], v[2], v[0]]; // rotate roles: (a,b,c) -> (b,c,a)
    }
    // after 8 rounds the roles have rotated 8 times (8 mod 3 = 2); restore to named registers
    const [r0, r1, r2] = v;
    // rotation by 8 steps leaves values in order shifted by 2: undo it
    const res = [r1, r2, r0];
    if (order === 0) [a, b, c] = [res[0], res[1], res[2]];
    else if (order === 1) [c, a, b] = [res[0], res[1], res[2]];
    else [b, c, a] = [res[0], res[1], res[2]];
  };
  const schedule = () => {
    x[0] = (x[0] - (x[7] ^ 0xa5a5a5a5a5a5a5a5n)) & M;
    x[1] ^= x[0];
    x[2] = (x[2] + x[1]) & M;
    x[3] = (x[3] - (x[2] ^ (((~x[1] & M) << 19n) & M))) & M;
    x[4] ^= x[3];
    x[5] = (x[5] + x[4]) & M;
    x[6] = (x[6] - (x[5] ^ ((~x[4] & M) >> 23n))) & M;
    x[7] ^= x[6];
    x[0] = (x[0] + x[7]) & M;
    x[1] = (x[1] - (x[0] ^ (((~x[7] & M) << 19n) & M))) & M;
    x[2] ^= x[1];
    x[3] = (x[3] + x[2]) & M;
    x[4] = (x[4] - (x[3] ^ ((~x[2] & M) >> 23n))) & M;
    x[5] ^= x[4];
    x[6] = (x[6] + x[5]) & M;
    x[7] = (x[7] - (x[6] ^ 0x0123456789abcdefn)) & M;
  };
  pass(5n, 0);
  schedule();
  pass(7n, 1);
  schedule();
  pass(9n, 2);
  st[0] = a ^ aa;
  st[1] = (b - bb) & M;
  st[2] = (c + cc) & M;
}

const words = (b: Uint8Array, off: number): bigint[] => {
  const w: bigint[] = [];
  for (let i = 0; i < 8; i++) {
    let v = 0n;
    for (let j = 7; j >= 0; j--) v = (v << 8n) | BigInt(b[off + i * 8 + j]);
    w.push(v);
  }
  return w;
};

function sboxes(): bigint[][] {
  if (T) return T;
  // table[i] has every byte = i & 255; stored as 8 byte columns
  const cols: number[][] = Array.from({ length: 1024 }, (_, i) => new Array<number>(8).fill(i & 255));
  const asBig = (r: number[]) => r.reduce((v, byte, k) => v | (BigInt(byte) << BigInt(8 * k)), 0n);
  const mk = () => [0, 1, 2, 3].map((s) => cols.slice(s * 256, s * 256 + 256).map(asBig));
  const key = new TextEncoder().encode(KEY_TEXT);
  const kw = words(key, 0);
  const st = INIT.slice();
  let abc = 2;
  for (let cnt = 0; cnt < 5; cnt++) {
    for (let i = 0; i < 256; i++) {
      for (let sb = 0; sb < 1024; sb += 256) {
        abc++;
        if (abc === 3) {
          abc = 0;
          compress(mk(), kw, st);
        }
        for (let col = 0; col < 8; col++) {
          const idx = Number((st[abc] >> BigInt(8 * col)) & 0xffn);
          const tmp = cols[sb + i][col];
          cols[sb + i][col] = cols[sb + idx][col];
          cols[sb + idx][col] = tmp;
        }
      }
    }
  }
  T = mk();
  return T;
}

/** Tiger/192 digest; `v2` selects the 0x80 padding of Tiger2. */
export function tiger(data: Uint8Array, v2 = false): Uint8Array {
  const t = sboxes();
  const st = INIT.slice();
  const padLen = (56 - ((data.length + 1) % 64) + 64) % 64;
  const msg = new Uint8Array(data.length + 1 + padLen + 8);
  msg.set(data);
  msg[data.length] = v2 ? 0x80 : 0x01;
  let bits = BigInt(data.length) * 8n;
  for (let i = 0; i < 8; i++) {
    msg[msg.length - 8 + i] = Number(bits & 0xffn);
    bits >>= 8n;
  }
  for (let off = 0; off < msg.length; off += 64) compress(t, words(msg, off), st);
  const out = new Uint8Array(24);
  st.forEach((w, i) => {
    for (let j = 0; j < 8; j++) out[i * 8 + j] = Number((w >> BigInt(8 * j)) & 0xffn);
  });
  return out;
}
