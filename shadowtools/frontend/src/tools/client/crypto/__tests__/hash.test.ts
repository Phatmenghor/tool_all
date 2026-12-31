import { describe, expect, it } from "vitest";
import { HASHES, hmac } from "../algos/hash";
import { toHex, utf8 } from "../core/bytes";

const ABC: Record<string, string> = {
  md2: "da853b0d3f88d99b30283a69e6ded6bb",
  md4: "a448017aaf21d8525fc10ae87aa6729d",
  md5: "900150983cd24fb0d6963f7d28e17f72",
  sha1: "a9993e364706816aba3e25717850c26c9cd0d89d",
  sha224: "23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7",
  sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  sha384: "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7",
  sha512:
    "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f",
  sha512_224: "4634270f707b6a54daae7530460842e20e37ed265ceee9a43e8924aa",
  sha512_256: "53048e2681941ef99b2e29b76b4c7dabe4c2d0c634fc6d46e0e2f13107e7af23",
  sha3_224: "e642824c3f8cf24ad09234ee7d3c766fc9a3a5168d0c94ad73b46fdf",
  sha3_256: "3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532",
  sha3_384: "ec01498288516fc926459f58e2c6ad8df9b473cb0fc08c2596da7cf0e49be4b298d88cea927ac7f539f1edf228376d25",
  sha3_512:
    "b751850b1a57168a5693cd924b6b096e08f621827444f70d884f5d0240d2712e10e116e9192af3c91a7ec57647e3934057340b4cf408d5a56592f8274eec53f0",
  shake128: "5881092dd818bf5cf8a3ddb793fbcba74097d5c526a6d35f97b83351940f2cc8",
  shake256:
    "483366601360a8771c6863080cc4114d8db44530f8f1e1ee4f94ea37e78b5739d5a15bef186a5386c75744c0527e1faa9f8726e462a12a4feb06bd8801e751e4",
  keccak256: "4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45",
  keccak512:
    "18587dc2ea106b9a1563e32b3312421ca164c7f1f07bc922a9c83d77cea3a1e5d0c69910739025372dc14ac9642629379540c17e2a65b19d77aa511a9d00bb96",
  blake2b:
    "ba80a53f981c4d0d6a2797b69f12f6e94c212f14685ac4b74b12bb6fdbffa2d17d87c5392aab792dc252d5de4533cc9518d38aa8dbf1925ab92386edd4009923",
  blake2s: "508c5e8c327c14e2e1a72ba34eeb452f37458b209ed63a294d999b4c86675982",
  blake3: "6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85",
  ripemd160: "8eb208f7e05d987a9b044a8e98c6b087f15a0bfc",
  whirlpool:
    "4e2448a4c6f486bb16b6562c73b4020bf3043e3a731bce721ae1b303d97e6d4c7181eebdb6c57e277d0e34957114cbd6c797fc9d95d8b582d225292076d4eef5",
  sm3: "66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0",
  tiger: "2aab1484e8c158f2bfb8c5ff41b57a525129131c957b5f93",
};

describe("hash vectors (abc)", () => {
  it.each(Object.entries(ABC))("%s", async (id, expected) => {
    expect(toHex(await HASHES[id].run(utf8("abc")))).toBe(expected);
  });
  it("covers every table entry", () => expect(Object.keys(HASHES).sort()).toEqual(Object.keys(ABC).sort()));
  it("empty-input vectors", async () => {
    expect(toHex(await HASHES.keccak256.run(new Uint8Array()))).toBe("c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470");
    expect(toHex(await HASHES.tiger.run(new Uint8Array()))).toBe("3293ac630c13f0245f92bbb1766e16167a4e58492dde73f3");
    expect(toHex(await HASHES.md5.run(new Uint8Array()))).toBe("d41d8cd98f00b204e9800998ecf8427e");
  });
});

describe("HMAC RFC 4231 / RFC 2202", () => {
  const key = new Uint8Array(20).fill(0x0b);
  const data = utf8("Hi There");
  it("case 1 SHA-224/256/384/512", async () => {
    expect(toHex(await hmac("sha224", key, data))).toBe("896fb1128abbdf196832107cd49df33f47b4b1169912ba4f53684b22");
    expect(toHex(await hmac("sha256", key, data))).toBe("b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7");
    expect(toHex(await hmac("sha384", key, data))).toBe(
      "afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6",
    );
    expect(toHex(await hmac("sha512", key, data))).toBe(
      "87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854",
    );
  });
  it("case 2 key 'Jefe' and long key", async () => {
    expect(toHex(await hmac("sha256", utf8("Jefe"), utf8("what do ya want for nothing?")))).toBe(
      "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
    );
    expect(toHex(await hmac("md5", utf8("Jefe"), utf8("what do ya want for nothing?")))).toBe("750c783e6ab0b503eaa86e310a5db738");
    expect(toHex(await hmac("sha1", utf8("Jefe"), utf8("what do ya want for nothing?")))).toBe("effcdf6ae5eb2fa2d27416d5f184df9c259a7c79");
    // RFC 4231 case 6: key longer than the block size
    const long = new Uint8Array(131).fill(0xaa);
    expect(toHex(await hmac("sha256", long, utf8("Test Using Larger Than Block-Size Key - Hash Key First")))).toBe(
      "60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54",
    );
  });
});
