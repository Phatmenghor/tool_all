/* Single-block cipher factories: DES / 3DES (node-forge), Blowfish (egoroof-blowfish), Twofish (twofish-ts), SM4 (sm-crypto), Camellia and Serpent (reference implementations). */
import { fail } from "../core/errors";
import { camellia } from "./camellia";
import type { BlockCipher } from "./modes";
import { serpent } from "./serpent";

export interface BlockSpec {
  id: string;
  label: string;
  block: number;
  keySizes: readonly number[];
  strength: "modern" | "legacy" | "broken";
  year: number;
  standard: string;
  make: (key: Uint8Array) => Promise<BlockCipher>;
}

async function forgeBlock(name: "DES-ECB" | "3DES-ECB", key: Uint8Array): Promise<BlockCipher> {
  const forge = (await import("node-forge")).default;
  const keyStr = forge.util.binary.raw.encode(key);
  const run = (data: Uint8Array, enc: boolean): Uint8Array => {
    const c = enc ? forge.cipher.createCipher(name, keyStr) : forge.cipher.createDecipher(name, keyStr);
    c.start();
    c.update(forge.util.createBuffer(forge.util.binary.raw.encode(data)));
    (c.finish as (pad: () => boolean) => boolean)(() => true);
    return forge.util.binary.raw.decode(c.output.getBytes()).slice(0, 8);
  };
  return { size: 8, encrypt: (b) => run(b, true), decrypt: (b) => run(b, false) };
}

export const BLOCKS: Record<string, BlockSpec> = {
  des: {
    id: "des",
    label: "DES",
    block: 8,
    keySizes: [8],
    strength: "broken",
    year: 1977,
    standard: "FIPS 46-3 (withdrawn)",
    make: (k) => forgeBlock("DES-ECB", k),
  },
  "3des": {
    id: "3des",
    label: "Triple DES (3DES)",
    block: 8,
    keySizes: [16, 24],
    strength: "legacy",
    year: 1998,
    standard: "NIST SP 800-67 (retired 2023)",
    make: (k) => forgeBlock("3DES-ECB", k),
  },
  blowfish: {
    id: "blowfish",
    label: "Blowfish",
    block: 8,
    keySizes: Array.from({ length: 14 }, (_, i) => 4 * (i + 1)),
    strength: "legacy",
    year: 1993,
    standard: "Schneier, 1993",
    async make(key) {
      const { Blowfish } = await import("egoroof-blowfish");
      const bf = new Blowfish(key, Blowfish.MODE.ECB, Blowfish.PADDING.NULL);
      return { size: 8, encrypt: (b) => bf.encode(b).slice(0, 8), decrypt: (b) => bf.decode(b, Blowfish.TYPE.UINT8_ARRAY).slice(0, 8) };
    },
  },
  twofish: {
    id: "twofish",
    label: "Twofish",
    block: 16,
    keySizes: [16, 24, 32],
    strength: "modern",
    year: 1998,
    standard: "Schneier et al., AES finalist",
    async make(key) {
      const t = await import("twofish-ts");
      const sess = t.makeSession(key);
      const run = (fn: typeof t.encrypt, b: Uint8Array) => {
        const out = new Uint8Array(16);
        fn(b, 0, out, 0, sess);
        return out;
      };
      return { size: 16, encrypt: (b) => run(t.encrypt, b), decrypt: (b) => run(t.decrypt, b) };
    },
  },
  camellia: {
    id: "camellia",
    label: "Camellia",
    block: 16,
    keySizes: [16, 24, 32],
    strength: "modern",
    year: 2000,
    standard: "RFC 3713 / ISO/IEC 18033-3",
    make: async (k) => camellia(k),
  },
  serpent: {
    id: "serpent",
    label: "Serpent",
    block: 16,
    keySizes: [16, 24, 32],
    strength: "modern",
    year: 1998,
    standard: "Anderson, Biham, Knudsen (AES finalist)",
    make: async (k) => serpent(k),
  },
  sm4: {
    id: "sm4",
    label: "SM4",
    block: 16,
    keySizes: [16],
    strength: "modern",
    year: 2012,
    standard: "GB/T 32907-2016",
    async make(key) {
      const mod = (await import("sm-crypto/src/sm4/index.js")) as unknown as { default: Sm4 } & Sm4;
      const sm4 = mod.default ?? mod;
      const run = (b: Uint8Array, enc: boolean) =>
        Uint8Array.from(
          (enc ? sm4.encrypt : sm4.decrypt)(Array.from(b), Array.from(key), { padding: "none", mode: "ecb", output: "array" }) as number[],
        );
      return { size: 16, encrypt: (b) => run(b, true), decrypt: (b) => run(b, false) };
    },
  },
};

interface Sm4 {
  encrypt: (d: number[], k: number[], o: Record<string, unknown>) => number[];
  decrypt: (d: number[], k: number[], o: Record<string, unknown>) => number[];
}

export async function makeBlock(id: string, key: Uint8Array): Promise<BlockCipher> {
  const spec = BLOCKS[id];
  if (!spec.keySizes.includes(key.length)) fail("badLength", { field: "key", expected: spec.keySizes.join(" / "), got: key.length });
  return spec.make(key);
}
