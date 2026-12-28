import { File as NodeFile } from "node:buffer";
import { createCipheriv, createHash, createPublicKey, pbkdf2Sync, webcrypto } from "node:crypto";
import { afterEach, expect, vi } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "security-privacy-tools";
afterEach(() => vi.unstubAllGlobals());

kat(category, "totp-2fa-authenticator-helper", "RFC 6238 Appendix B SHA-1 at 1111111109 seconds", async () => {
  const result = await run(category, "totp-2fa-authenticator-helper", {
    secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
    digits: "8",
    algorithm: "SHA1",
    period: 30,
    at_time: "1111111109",
    account: "fixture",
    issuer: "Example",
  });
  expect(result).toMatchObject({ currentCode: "07081804", secondsRemaining: 1 });
});

kat(category, "ssh-keypair-generator", "RFC 4253 SSH wire format and Node public-key derivation", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const result = await run(category, "ssh-keypair-generator", { type: "rsa", bits: "2048", comment: "fixture" });
  const [algorithm, body, comment] = result.publicKey.split(" ");
  expect([algorithm, comment]).toEqual(["ssh-rsa", "fixture"]);
  const wire = Buffer.from(body, "base64");
  const parts: Buffer[] = [];
  let offset = 0;
  for (let index = 0; index < 3; index++) {
    const length = wire.readUInt32BE(offset);
    offset += 4;
    parts.push(wire.subarray(offset, offset + length));
    offset += length;
  }
  expect(offset).toBe(wire.length);
  const [type, exponent, modulus] = parts;
  const key = createPublicKey(result.privateKey);
  const { e, n } = key.export({ format: "jwk" });
  const unsigned = (integer: Buffer) => (integer[0] === 0 ? integer.subarray(1) : integer).toString("base64url");
  expect(type.toString("ascii")).toBe("ssh-rsa");
  expect([unsigned(exponent), unsigned(modulus)]).toEqual([e, n]);
  expect(key.asymmetricKeyDetails?.modulusLength).toBe(2048);
  expect(result.fingerprintSha256).toBe("SHA256:" + createHash("sha256").update(wire).digest("base64").replace(/=+$/, ""));
});

function nodeEnvelope(magic: string, nonceByte: number, payload: Buffer, password: string) {
  const iterations = Buffer.alloc(4);
  iterations.writeUInt32BE(100_000);
  const salt = Buffer.alloc(16, 43);
  const nonce = Buffer.alloc(12, nonceByte);
  const key = pbkdf2Sync(password, salt, 100_000, 32, "sha256");
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(magic, "ascii"));
  return Buffer.concat([Buffer.from(magic, "ascii"), iterations, salt, nonce, cipher.update(payload), cipher.final(), cipher.getAuthTag()]);
}

kat(category, "aes-gcm-text-encryptor", "Node AES-GCM and PBKDF2 synthetic envelope", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const password = "synthetic fixture";
  const plaintext = "café ខ្មែរ\n\u0000";
  const encrypted = nodeEnvelope("STAE1", 1, Buffer.from(plaintext), password);
  const options = { mode: "decrypt", password, text: encrypted.toString("base64") };
  expect(await run(category, "aes-gcm-text-encryptor", options)).toMatchObject({ decryptedText: plaintext });
});

kat(category, "encrypted-file-vault", "Node AES-GCM envelope with exact filename and binary bytes", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const password = "synthetic file fixture";
  const name = Buffer.from("café.bin");
  const nameLength = Buffer.alloc(2);
  nameLength.writeUInt16BE(name.length);
  const content = Buffer.from([0, 9, 128, 255]);
  const cipher = nodeEnvelope("STVAULT1", 2, Buffer.concat([nameLength, name, content]), password);
  const fixture = new NodeFile([cipher], "input.vault") as unknown as File;
  const output = await run(category, "encrypted-file-vault", { mode: "decrypt", password }, "", [fixture]);
  expect(output.filename).toBe("café.bin");
  const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(output.blob);
  });
  expect(Array.from(new Uint8Array(bytes))).toEqual([0, 9, 128, 255]);
});
