import { createCipheriv, getCiphers, webcrypto } from "node:crypto";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

kat(
  "crypto-tools",
  "cryptographic-algorithm-compatibility-checker",
  "Node Crypto and Web Crypto supported AES-GCM known answer",
  async () => {
    const result = await run("crypto-tools", "cryptographic-algorithm-compatibility-checker", { algorithm: "AES-GCM" });
    expect(result).toMatchObject({ algorithm: "AES-GCM", support: { nodeCrypto: "yes", webCrypto: "yes", openssl: "yes" } });
    const key = Buffer.alloc(16);
    const iv = Buffer.alloc(12);
    const nistTag = "58e2fccefa7e3061367f1d57a4e7455a";
    expect(getCiphers()).toContain("aes-128-gcm");
    const cipher = createCipheriv("aes-128-gcm", key, iv);
    cipher.final();
    expect(cipher.getAuthTag().toString("hex")).toBe(nistTag);
    const imported = await webcrypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]);
    const tag = await webcrypto.subtle.encrypt({ name: "AES-GCM", iv }, imported, Buffer.alloc(0));
    expect(Buffer.from(tag).toString("hex")).toBe(nistTag);
  },
);
