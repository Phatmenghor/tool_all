import { describe, expect, it } from "vitest";
import { toHex, fromHex } from "../core/bytes";
import { computeMac } from "../tools/hash";

describe("AES-CMAC", () => {
  it("matches the RFC 4493 one-block vector", async () => {
    const key = fromHex("2b7e151628aed2a6abf7158809cf4f3c");
    const mac = await computeMac("aes-cmac", key, fromHex("6bc1bee22e409f96e93d7e117393172a"));
    expect(toHex(mac)).toBe("070a16b46b4d4144f79bdd9dd04a287c");
  });
});
