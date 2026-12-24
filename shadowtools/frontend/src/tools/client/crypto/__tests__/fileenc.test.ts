/* eslint-disable @typescript-eslint/no-explicit-any -- test helpers read untyped engine reports */
import { beforeAll, describe, expect, it } from "vitest";
import { FileOut } from "../../shared/report";
import { FILEENC_TOOLS } from "../tools/fileenc";
import { KEYGEN_TOOLS } from "../tools/keygen";

const run = async (slug: string, options: Record<string, unknown>, files: File[] = [], text = "") =>
  FILEENC_TOOLS[slug].run({ text, options, files });
type R = Record<string, any>;

// jsdom's TextEncoder returns a Uint8Array from another realm, which openpgp.js rejects (browsers are unaffected)
const NativeEncoder = globalThis.TextEncoder;
beforeAll(() => {
  globalThis.TextEncoder = class extends NativeEncoder {
    override encode(s?: string): Uint8Array<ArrayBuffer> {
      return Uint8Array.from(super.encode(s)) as Uint8Array<ArrayBuffer>;
    }
  };
});

describe("password envelope", () => {
  it("text round trip, wrong password and tamper", async () => {
    const e = (await run("text-encryption-decryption", { operation: "encrypt", input: "héllo", password: "pw", iterations: 100000 })) as R;
    expect(((await run("text-encryption-decryption", { operation: "decrypt", input: e.output, password: "pw" })) as R).output).toBe(
      "héllo",
    );
    await expect(run("text-encryption-decryption", { operation: "decrypt", input: e.output, password: "no" })).rejects.toThrow();
    const raw = Uint8Array.from(atob(e.output), (c) => c.charCodeAt(0));
    raw[raw.length - 1] ^= 1;
    await expect(
      run("text-encryption-decryption", { operation: "decrypt", input: btoa(String.fromCharCode(...raw)), password: "pw" }),
    ).rejects.toThrow();
  });
  it("file round trip keeps the name", async () => {
    const f = new File([new Uint8Array([1, 2, 3, 250])], "secret.bin");
    const enc = (await run("file-encryption-decryption", { operation: "encrypt", password: "pw", iterations: 100000 }, [f])) as FileOut;
    expect(enc.filename).toBe("secret.bin.enc");
    const dec = (await run("file-encryption-decryption", { operation: "decrypt", password: "pw" }, [
      new File([enc.blob], "x.enc"),
    ])) as FileOut;
    expect(dec.filename).toBe("secret.bin");
    expect(new Uint8Array(await dec.blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 250]));
  });
  it("JSON field mode and validation", async () => {
    const e = (await run("json-encryption-decryption", {
      operation: "encrypt",
      input: '{"a":"x","n":1}',
      password: "pw",
      scope: "string-values-only",
      iterations: 100000,
    })) as R;
    expect(e.output).toContain("enc:v1:");
    expect(
      JSON.parse(
        (
          (await run("json-encryption-decryption", {
            operation: "decrypt",
            input: e.output,
            password: "pw",
            scope: "string-values-only",
            iterations: 100000,
          })) as R
        ).output,
      ),
    ).toEqual({ a: "x", n: 1 });
    await expect(
      run("json-encryption-decryption", { operation: "encrypt", input: "{bad", password: "pw", iterations: 100000 }),
    ).rejects.toThrow();
  });
});

describe("OpenPGP", () => {
  it("generate, inspect, encrypt, decrypt, sign, verify", async () => {
    const k = (await KEYGEN_TOOLS["gpg-key-pair-generator"].run({
      text: "",
      options: { name: "A", email: "a@example.com", algorithm: "curve25519", passphrase: "", expiresDays: 30 },
    })) as R;
    const ins = (await run("pgp-key-inspector", { key: k.publicKey })) as R;
    expect(ins.keys[0].userIDs[0]).toContain("a@example.com");
    const e = (await run("pgp-message-encryption-decryption", { operation: "encrypt", message: "hi pgp", publicKeys: k.publicKey })) as R;
    expect(
      ((await run("pgp-message-encryption-decryption", { operation: "decrypt", message: e.armored, privateKey: k.privateKey })) as R).text,
    ).toBe("hi pgp");
    const s = (await run("pgp-signature-generator", { message: "signed", privateKey: k.privateKey, type: "detached" })) as R;
    expect(((await run("pgp-signature-validator", { message: "signed", publicKey: k.publicKey, signature: s.signature })) as R).valid).toBe(
      true,
    );
    expect(((await run("pgp-signature-validator", { message: "signeD", publicKey: k.publicKey, signature: s.signature })) as R).valid).toBe(
      false,
    );
  }, 60000);
});
