import { describe, expect, it } from "vitest";
import { crypt, type CryptParams } from "../algos/cipher";
import { fromHex, toHex, utf8 } from "../core/bytes";

const h = fromHex;
const enc = async (p: CryptParams, d: Uint8Array) => toHex((await crypt(p, d, true)).data);
const dec = async (p: CryptParams, d: Uint8Array) => toHex((await crypt(p, d, false)).data);
const SUN = utf8("Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.");

describe("AES vectors", () => {
  const k128 = h("2b7e151628aed2a6abf7158809cf4f3c");
  it("ECB FIPS 197", async () => {
    const p: CryptParams = { cipher: "aes", mode: "ecb", key: h("000102030405060708090a0b0c0d0e0f"), pad: false };
    expect(await enc(p, h("00112233445566778899aabbccddeeff"))).toBe("69c4e0d86a7b0430d8cdb78070b4c55a");
    expect(await dec(p, h("69c4e0d86a7b0430d8cdb78070b4c55a"))).toBe("00112233445566778899aabbccddeeff");
  });
  it("CBC SP 800-38A", async () => {
    const p: CryptParams = { cipher: "aes", mode: "cbc", key: k128, iv: h("000102030405060708090a0b0c0d0e0f"), pad: false };
    expect(await enc(p, h("6bc1bee22e409f96e93d7e117393172a"))).toBe("7649abac8119b246cee98e9b12e9197d");
  });
  it("CTR SP 800-38A", async () => {
    const p: CryptParams = { cipher: "aes", mode: "ctr", key: k128, iv: h("f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff") };
    expect(await enc(p, h("6bc1bee22e409f96e93d7e117393172a"))).toBe("874d6191b620e3261bef6864990db6ce");
  });
  it("GCM test case 4", async () => {
    const p: CryptParams = {
      cipher: "aes",
      mode: "gcm",
      key: h("feffe9928665731c6d6a8f9467308308"),
      iv: h("cafebabefacedbaddecaf888"),
      aad: h("feedfacedeadbeeffeedfacedeadbeefabaddad2"),
    };
    const pt = h(
      "d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39",
    );
    const out = await enc(p, pt);
    expect(out).toBe(
      "42831ec2217774244b7221b784d0d49ce3aa212f2c02a4e035c17e2329aca12e21d514b25466931c7d8f6a5aac84aa051ba30b396a0aac973d58e091" +
        "5bc94fbc3221a5db94fae95ae7121a47",
    );
    expect(await dec(p, h(out))).toBe(toHex(pt));
    const bad = h(out);
    bad[3] ^= 1;
    await expect(crypt(p, bad, false)).rejects.toThrow();
  });
  it("CCM RFC 3610 packet vector 1", async () => {
    const p: CryptParams = {
      cipher: "aes",
      mode: "ccm",
      key: h("c0c1c2c3c4c5c6c7c8c9cacbcccdcecf"),
      iv: h("00000003020100a0a1a2a3a4a5"),
      aad: h("0001020304050607"),
      tagLen: 8,
    };
    const pt = h("08090a0b0c0d0e0f101112131415161718191a1b1c1d1e");
    const out = await enc(p, pt);
    expect(out).toBe("588c979a61c663d2f066d0c2c0f989806d5f6b61dac38417e8d12cfdf926e0");
    expect(await dec(p, h(out))).toBe(toHex(pt));
  });
  it("SIV RFC 5297 A.1", async () => {
    const p: CryptParams = {
      cipher: "aes",
      mode: "siv",
      key: h("fffefdfcfbfaf9f8f7f6f5f4f3f2f1f0f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff"),
      aad: h("101112131415161718191a1b1c1d1e1f2021222324252627"),
    };
    expect(await enc(p, h("112233445566778899aabbccddee"))).toBe("85632d07c6e8f37f950acd320a2ecc9340c02b9690c4dc04daef7f6afe5c");
  });
  it("rejects wrong key size and tampering of CBC padding", async () => {
    await expect(crypt({ cipher: "aes", mode: "gcm", key: new Uint8Array(15), iv: new Uint8Array(12) }, utf8("x"), true)).rejects.toThrow();
    await expect(crypt({ cipher: "aes", mode: "cbc", key: k128, iv: new Uint8Array(16) }, new Uint8Array(16), false)).rejects.toThrow();
  });
});

describe("ChaCha family", () => {
  it("ChaCha20 RFC 8439 2.4.2", async () => {
    const p: CryptParams = {
      cipher: "chacha20",
      mode: "stream",
      key: Uint8Array.from({ length: 32 }, (_, i) => i),
      iv: h("000000000000004a00000000"),
      counter: 1,
    };
    expect((await enc(p, SUN)).slice(0, 64)).toBe("6e2e359a2568f98041ba0728dd0d6981e97e7aec1d4360c20a27afccfd9fae0b");
  });
  it("ChaCha20-Poly1305 RFC 8439 2.8.2", async () => {
    const p: CryptParams = {
      cipher: "chacha20poly1305",
      mode: "stream",
      key: Uint8Array.from({ length: 32 }, (_, i) => 0x80 + i),
      iv: h("070000004041424344454647"),
      aad: h("50515253c0c1c2c3c4c5c6c7"),
    };
    const out = await enc(p, SUN);
    expect(out.slice(0, 32)).toBe("d31a8d34648e60db7b86afbc53ef7ec2");
    expect(out.slice(-32)).toBe("1ae10b594f09e26a7e902ecbd0600691".padStart(32, "0"));
    expect(await dec(p, h(out))).toBe(toHex(SUN));
  });
  it("XChaCha20-Poly1305 round trip + tamper", async () => {
    const p: CryptParams = { cipher: "xchacha20poly1305", mode: "stream", key: new Uint8Array(32).fill(7), iv: new Uint8Array(24).fill(9) };
    const out = h(await enc(p, utf8("hello")));
    expect(await dec(p, out)).toBe(toHex(utf8("hello")));
    out[0] ^= 1;
    await expect(crypt(p, out, false)).rejects.toThrow();
  });
});

describe("legacy and regional block ciphers", () => {
  it("Blowfish Eric Young vectors", async () => {
    const p = (k: string): CryptParams => ({ cipher: "blowfish", mode: "ecb", key: h(k), pad: false });
    expect(await enc(p("0000000000000000"), h("0000000000000000"))).toBe("4ef997456198dd78");
    expect(await enc(p("ffffffffffffffff"), h("ffffffffffffffff"))).toBe("51866fd5b85ecb8a");
  });
  it("Twofish zero key", async () => {
    expect(await enc({ cipher: "twofish", mode: "ecb", key: new Uint8Array(16), pad: false }, new Uint8Array(16))).toBe(
      "9f589f5cf6122c32b6bfec2f2ae8c35a",
    );
  });
  it("SM4 GB/T 32907 example", async () => {
    const k = h("0123456789abcdeffedcba9876543210");
    expect(await enc({ cipher: "sm4", mode: "ecb", key: k, pad: false }, k)).toBe("681edf34d206965e86b3e94f536e4246");
  });
  it("RC4 RFC 6229 40-bit key", async () => {
    expect(await enc({ cipher: "rc4", mode: "stream", key: h("0102030405") }, new Uint8Array(16))).toBe("b2396305f03dc027ccc3524a0a1118a8");
  });
  it("DES / 3DES against the Node OpenSSL oracle", async () => {
    const { createCipheriv, getCiphers } = await import("node:crypto");
    const key = h("0123456789abcdef23456789abcdef01456789abcdef0123");
    const iv = h("0001020304050607");
    if (getCiphers().includes("des-ede3-cbc")) {
      const c = createCipheriv("des-ede3-cbc", key, iv);
      const expected = Buffer.concat([c.update(utf8("The quick brown fox")), c.final()]).toString("hex");
      expect(await enc({ cipher: "3des", mode: "cbc", key, iv }, utf8("The quick brown fox"))).toBe(expected);
    }
    // FIPS 81 style single DES known answer: key 133457799BBCDFF1, pt 0123456789ABCDEF -> 85E813540F0AB405
    expect(await enc({ cipher: "des", mode: "ecb", key: h("133457799bbcdff1"), pad: false }, h("0123456789abcdef"))).toBe(
      "85e813540f0ab405",
    );
  });
  it("round trips with every block mode", async () => {
    for (const cipher of ["des", "3des", "blowfish", "twofish", "sm4"]) {
      for (const mode of ["ecb", "cbc", "ctr"] as const) {
        const keyLen = cipher === "des" ? 8 : cipher === "3des" ? 24 : 16;
        const p: CryptParams = {
          cipher,
          mode,
          key: new Uint8Array(keyLen).fill(5),
          iv: mode === "ecb" ? null : new Uint8Array(cipher === "twofish" || cipher === "sm4" ? 16 : 8).fill(3),
        };
        const pt = utf8("round trip text spanning more than one block of data!");
        const ct = (await crypt(p, pt, true)).data;
        expect(toHex((await crypt(p, ct, false)).data)).toBe(toHex(pt));
      }
    }
  });
});

describe("Camellia and Serpent", () => {
  const pt = h("0123456789abcdeffedcba9876543210");
  it("Camellia RFC 3713 appendix A", async () => {
    const k = (hex: string): CryptParams => ({ cipher: "camellia", mode: "ecb", key: h(hex), pad: false });
    expect(await enc(k("0123456789abcdeffedcba9876543210"), pt)).toBe("67673138549669730857065648eabe43");
    expect(await enc(k("0123456789abcdeffedcba98765432100011223344556677"), pt)).toBe("b4993401b3e996f84ee5cee7d79b09b9");
    expect(await enc(k("0123456789abcdeffedcba98765432100011223344556677 8899aabbccddeeff".replace(" ", "")), pt)).toBe(
      "9acc237dff16d76c20ef7c919e3a7509",
    );
    expect(await dec(k("0123456789abcdeffedcba9876543210"), h("67673138549669730857065648eabe43"))).toBe(toHex(pt));
  });
  it("Camellia agrees with OpenSSL", async () => {
    const { createCipheriv, getCiphers } = await import("node:crypto");
    if (!getCiphers().includes("camellia-256-cbc")) return;
    const key = new Uint8Array(32).map((_, i) => i * 7);
    const iv = new Uint8Array(16).fill(9);
    const c = createCipheriv("camellia-256-cbc", key, iv);
    const ref = Buffer.concat([c.update(utf8("camellia cross check, two blocks!")), c.final()]).toString("hex");
    expect(await enc({ cipher: "camellia", mode: "cbc", key, iv }, utf8("camellia cross check, two blocks!"))).toBe(ref);
  });
  it("Serpent libgcrypt self-test vectors", async () => {
    const z = (n: number): CryptParams => ({ cipher: "serpent", mode: "ecb", key: new Uint8Array(n), pad: false });
    expect(await enc(z(16), h("d29d576fcea3a3a7ed9099f29273d78e"))).toBe("b2288b968ae8b08648d1ce9606fd992d");
    expect(await enc(z(24), h("d29d576fceaba3a7ed9899f2927bd78e"))).toBe("130e353e1037c22405e8faefb2c3c3e9");
    expect(await enc(z(32), h("d095576fcea3e3a7ed98d9f29073d78e"))).toBe("b90ee5862de69168f2bdd5125b45472b");
    expect(await dec(z(32), h("b90ee5862de69168f2bdd5125b45472b"))).toBe("d095576fcea3e3a7ed98d9f29073d78e");
  });
});

describe("Fernet", () => {
  it("spec vector", async () => {
    const key = "cw_0x689RpI-jtRR7oE8h_eQsKImvJapLeSbXpwF4e4=";
    const raw = Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const p: CryptParams = { cipher: "fernet", mode: "stream", key: raw, iv: h("000102030405060708090a0b0c0d0e0f"), time: 499162800 };
    const r = await crypt(p, utf8("hello"), true);
    expect(new TextDecoder().decode(r.data)).toBe(
      "gAAAAAAdwJ6wAAECAwQFBgcICQoLDA0ODy021cpGVWKZ_eEwCGM4BLLF_5CV9dOPmrhuVUPgJobwOz7JcbmrR64jVmpU4IwqDA==".replace(/=+$/, ""),
    );
    expect(toHex((await crypt({ ...p, iv: null }, r.data, false)).data)).toBe(toHex(utf8("hello")));
  });
});
