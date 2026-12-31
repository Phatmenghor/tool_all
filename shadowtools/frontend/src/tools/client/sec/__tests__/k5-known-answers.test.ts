import { File as NodeFile } from "node:buffer";
import { createDecipheriv, createHash, createPublicKey, pbkdf2Sync, webcrypto } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { SEC_ENGINES } from "..";
import { FileOut } from "../../shared/report";

const run = async (slug: string, options: Record<string, unknown>, files: File[] = []) => SEC_ENGINES[slug]({ text: "", options, files });
const password = "synthetic fixture passphrase";
const iterations = 100_000;

afterEach(() => vi.unstubAllGlobals());

function openEnvelope(data: Buffer, magic: string) {
  expect(data.subarray(0, magic.length).toString("ascii")).toBe(magic);
  expect(data.readUInt32BE(magic.length)).toBe(iterations);
  const saltStart = magic.length + 4;
  const nonceStart = saltStart + 16;
  const contentStart = nonceStart + 12;
  const key = pbkdf2Sync(password, data.subarray(saltStart, nonceStart), iterations, 32, "sha256");
  const cipher = createDecipheriv("aes-256-gcm", key, data.subarray(nonceStart, contentStart));
  cipher.setAAD(Buffer.from(magic));
  cipher.setAuthTag(data.subarray(-16));
  return Buffer.concat([cipher.update(data.subarray(contentStart, -16)), cipher.final()]);
}

it("aes-gcm-text-encryptor produces a Node/OpenSSL readable envelope", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const text = "Khmer ខ្មែរ and café\n";
  const out = await run("aes-gcm-text-encryptor", { mode: "encrypt", password, iterations, text });
  const data = Buffer.from(String((out as Record<string, unknown>).encryptedText), "base64");
  expect(openEnvelope(data, "STAE1").toString("utf8")).toBe(text);
  await expect(run("aes-gcm-text-encryptor", { mode: "decrypt", password, text: "YWJj" })).rejects.toMatchObject({
    code: "INVALID_ENCRYPTED_TEXT",
  });
});

it("encrypted-file-vault authenticates a UTF-8 filename and exact binary payload", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const input = new NodeFile([Uint8Array.of(0, 9, 255)], "café.bin") as unknown as File;
  const output = await run("encrypted-file-vault", { mode: "encrypt", password, iterations }, [input]);
  expect(output).toBeInstanceOf(FileOut);
  const data = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = reject;
    reader.readAsArrayBuffer((output as FileOut).blob);
  });
  const filename = Buffer.from("café.bin");
  const payload = openEnvelope(Buffer.from(data), "STVAULT1");
  expect(payload.readUInt16BE(0)).toBe(filename.length);
  expect(payload.subarray(2, 2 + filename.length)).toEqual(filename);
  expect(Array.from(payload.subarray(2 + filename.length))).toEqual([0, 9, 255]);
});

it("totp-2fa-authenticator-helper matches RFC 6238 Appendix B SHA-1 at 59 seconds", async () => {
  const result = await run("totp-2fa-authenticator-helper", {
    secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
    digits: "8",
    algorithm: "SHA1",
    period: 30,
    at_time: "59",
    issuer: "K5 Test",
    account: "fixture",
  });
  expect(result).toMatchObject({ currentCode: "94287082", secondsRemaining: 1 });
  expect(new URL(String((result as Record<string, unknown>).otpauthUri)).searchParams.get("issuer")).toBe("K5 Test");
});

it("ssh-keypair-generator uses the matching RSA modulus and SHA-256 fingerprint", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const out = (await run("ssh-keypair-generator", { type: "rsa", bits: "2048", comment: "fixture" })) as Record<string, unknown>;
  const [type, base64, label] = String(out.publicKey).split(" ");
  expect([type, label]).toEqual(["ssh-rsa", "fixture"]);
  const wire = Buffer.from(base64, "base64");
  const fields: Buffer[] = [];
  for (let at = 0; at < wire.length;) {
    const count = wire.readUInt32BE(at);
    fields.push(wire.subarray(at + 4, at + 4 + count));
    at += 4 + count;
  }
  const jwk = createPublicKey(String(out.privateKey)).export({ format: "jwk" });
  expect(fields[0].toString()).toBe("ssh-rsa");
  expect(fields[1].toString("base64url")).toBe(jwk.e);
  expect(fields[2].subarray(fields[2][0] === 0 ? 1 : 0).toString("base64url")).toBe(jwk.n);
  expect(out.fingerprintSha256).toBe(`SHA256:${createHash("sha256").update(wire).digest("base64").replace(/=+$/, "")}`);
});

it("password-entropy-crack-time-calculator reports the uniform model's length and entropy", async () => {
  expect(
    await run("password-entropy-crack-time-calculator", { length: 10, lower: false, upper: false, digits: true, symbols: false }),
  ).toMatchObject({ length: 10, characterPool: 10, entropyBits: 33.22 });
});
