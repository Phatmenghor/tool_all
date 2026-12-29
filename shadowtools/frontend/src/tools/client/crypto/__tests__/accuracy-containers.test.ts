/* Independent checks for post-quantum, OpenPGP, keystore and password-envelope tools: OpenSSL (node), gpg and keytool are the oracles. */
import { execFileSync } from "node:child_process";
import nc from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { CRYPTO_TOOLS } from "..";
import samples from "../samples/samples.json";

// jsdom has its own Uint8Array realm; OpenPGP.js checks instanceof against it. Browsers have a single realm.
vi.hoisted(() => {
  globalThis.Uint8Array = Object.getPrototypeOf(new TextEncoder().encode("")).constructor;
});

const MSG = "PQ and PGP ខ្មែរ message";
const M = Buffer.from(MSG);
const tmp = mkdtempSync(path.join(tmpdir(), "kat2-"));
const sh = (cmd: string, args: string[], input?: string | Buffer) =>
  execFileSync(cmd, args, { input, cwd: tmp, stdio: ["pipe", "pipe", "pipe"] });
const ff = (bytes: Buffer, name = "a.bin") =>
  ({ name, size: bytes.length, type: "", arrayBuffer: async () => Uint8Array.from(bytes).buffer }) as unknown as File;
const run = async (slug: string, o: Record<string, unknown> = {}, input = "", files: File[] = []): Promise<any> =>
  CRYPTO_TOOLS[slug].run({ text: input, options: { input, ...o }, files });
const blob = async (r: any) =>
  Buffer.from(
    await new Promise<ArrayBuffer>((res) => {
      const f = new FileReader();
      f.onload = () => res(f.result as ArrayBuffer);
      f.readAsArrayBuffer(r.blob);
    }),
  );
const pems = (r: unknown) => JSON.stringify(r).replace(/\\r/g, "").replace(/\\n/g, "\n");
const block = (r: unknown, label: string) =>
  pems(r).match(new RegExp(`-----BEGIN ${label}-----[^-]*(?:-(?!----)[^-]*)*-----END ${label}-----`))![0];
const crypto_ = nc as any;

describe("post-quantum (OpenSSL implementation via node)", () => {
  const pub = (type: string, hex: string) =>
    crypto_.createPublicKey({ key: Buffer.from(hex, "hex"), format: "raw-public", asymmetricKeyType: type });
  for (const [set] of [["ml-dsa-65"], ["slh-dsa-sha2-128f"]]) {
    const fam = set.startsWith("ml") ? "ml-dsa" : "slh-dsa";
    it(`[${fam}-key-pair-generator] OpenSSL verifies a signature made with the generated secret key`, async () => {
      const kp = await run(`${fam}-key-pair-generator`, { parameterSet: set });
      const sig = await run(`${fam}-signature-generator`, { parameterSet: set, secretKey: kp.secretKey }, MSG);
      expect(nc.verify(null, M, pub(set, kp.publicKey), Buffer.from(sig.signature, "hex"))).toBe(true);
    });
    it(`[${fam}-signature-generator] OpenSSL verifies the signature`, async () => {
      const sig = await run(`${fam}-signature-generator`, { parameterSet: set }, MSG);
      expect(nc.verify(null, M, pub(set, sig.generatedPublicKey), Buffer.from(sig.signature, "hex"))).toBe(true);
    });
    it(`[${fam}-signature-validator] accepts an OpenSSL signature and rejects tampering`, async () => {
      const k = crypto_.generateKeyPairSync(set);
      const publicKey = k.publicKey.export({ format: "raw-public" }).toString("hex");
      const signature = nc.sign(null, M, k.privateKey).toString("hex");
      expect((await run(`${fam}-signature-validator`, { parameterSet: set, publicKey, signature }, MSG)).valid).toBe(true);
      expect((await run(`${fam}-signature-validator`, { parameterSet: set, publicKey, signature }, MSG + "!")).valid).toBe(false);
    });
  }
  it("[ml-kem-encapsulation-decapsulation] OpenSSL decapsulates to the same secret", async () => {
    const k = crypto_.generateKeyPairSync("ml-kem-768");
    const r = await run("ml-kem-encapsulation-decapsulation", { publicKey: k.publicKey.export({ format: "raw-public" }).toString("hex") });
    const secret = crypto_.decapsulate(k.privateKey, Buffer.from(r.cipherText, "hex")).toString("hex");
    expect(JSON.stringify(r)).toContain(secret);
  });
  it("[ml-kem-key-pair-generator] OpenSSL encapsulates to the generated public key", async () => {
    const kp = await run("ml-kem-key-pair-generator", { parameterSet: "ml-kem-768" });
    const { sharedKey, ciphertext } = crypto_.encapsulate(pub("ml-kem-768", kp.publicKey));
    const d = await run("ml-kem-encapsulation-decapsulation", {
      operation: "decapsulate",
      secretKey: kp.secretKey,
      cipherText: ciphertext.toString("hex"),
    });
    expect(JSON.stringify(d)).toContain(sharedKey.toString("hex"));
  });
});

describe("password envelopes: decrypted independently with node:crypto (documented SHT1 layout)", () => {
  function open(env: Buffer, pw: string) {
    expect(env.subarray(0, 4).toString()).toBe("SHT1");
    const key = nc.pbkdf2Sync(pw, env.subarray(9, 25), env.readUInt32BE(5), 32, "sha256");
    const d = nc.createDecipheriv("aes-256-gcm", key, env.subarray(25, 37));
    d.setAAD(env.subarray(0, 37));
    d.setAuthTag(env.subarray(-16));
    return Buffer.concat([d.update(env.subarray(37, -16)), d.final()]);
  }
  const opts = { password: "pw-123456", iterations: 100000 };
  for (const [slug, input] of [
    ["text-encryption-decryption", MSG],
    ["json-encryption-decryption", '{"a":"ខ្មែរ"}'],
    ["xml-encryption-decryption", "<a>ខ្មែរ</a>"],
    ["yaml-encryption-decryption", "a: ខ្មែរ\n"],
  ] as const)
    it(`[${slug}] node:crypto opens the envelope`, async () => {
      expect(open(Buffer.from((await run(slug, opts, input)).output, "base64"), "pw-123456").toString()).toContain("ខ្មែរ");
    });
  for (const slug of [
    "file-encryption-decryption",
    "password-based-file-encryption-decryption",
    "pdf-encryption-decryption",
    "image-encryption-decryption",
  ]) {
    const data = slug.startsWith("pdf")
      ? Buffer.from("%PDF-1.4\n%%EOF")
      : slug.startsWith("image")
        ? Buffer.from("89504e470d0a1a0a0000000d49484452", "hex")
        : M;
    const name = slug.startsWith("pdf") ? "a.pdf" : slug.startsWith("image") ? "a.png" : "a.txt";
    it(`[${slug}] node:crypto opens the file, decrypt restores it, wrong password fails`, async () => {
      const env = await blob(await run(slug, opts, "", [ff(data, name)]));
      const plain = open(env, "pw-123456");
      expect(plain.subarray(2, 2 + name.length).toString()).toBe(name);
      expect(plain.subarray(2 + name.length).equals(data)).toBe(true);
      const back = await blob(await run(slug, { ...opts, operation: "decrypt" }, "", [ff(env, name + ".enc")]));
      expect(back.equals(data)).toBe(true);
      await expect(run(slug, { operation: "decrypt", password: "nope" }, "", [ff(env, "x")])).rejects.toThrow();
    });
  }
});

describe("OpenPGP (gpg is the oracle)", () => {
  const home = mkdtempSync(path.join(tmpdir(), "gpg-"));
  const gpg = (args: string[], input?: string) =>
    execFileSync(
      "gpg",
      ["--homedir", home, "--batch", "--quiet", "--pinentry-mode", "loopback", "--passphrase", "", "--trust-model", "always", ...args],
      { input, cwd: tmp, stdio: ["pipe", "pipe", "pipe"] },
    ).toString();
  let keys: { pub: string; priv: string } | undefined;
  const K = () => {
    if (!keys) {
      gpg(
        ["--generate-key"],
        "%no-protection\nKey-Type: RSA\nKey-Length: 2048\nSubkey-Type: RSA\nSubkey-Length: 2048\nName-Real: Kat\nName-Email: kat@example.test\nExpire-Date: 0\n%commit\n",
      );
      keys = { pub: gpg(["--armor", "--export", "kat@example.test"]), priv: gpg(["--armor", "--export-secret-keys", "kat@example.test"]) };
    }
    return keys;
  };
  it("[gpg-key-pair-generator] gpg imports the generated keys", async () => {
    const r = await run("gpg-key-pair-generator", { name: "Gen Test", email: "gen@example.test" });
    gpg(["--import"], block(r, "PGP PUBLIC KEY BLOCK") + "\n");
    expect(gpg(["--list-keys", "gen@example.test"])).toContain("Gen Test");
  });
  it("[pgp-key-inspector] fingerprint equals gpg", async () => {
    const fpr = /fpr:+([0-9A-F]{40}):/.exec(
      gpg(["--with-colons", "--fingerprint", "--import-options", "show-only", "--import"], K().pub),
    )![1];
    expect(
      JSON.stringify(await run("pgp-key-inspector", { key: K().pub }))
        .replace(/\s/g, "")
        .toUpperCase(),
    ).toContain(fpr);
  });
  it("[pgp-message-encryption-decryption] gpg decrypts tool output; tool decrypts gpg output", async () => {
    const e = await run("pgp-message-encryption-decryption", { message: MSG, publicKeys: K().pub });
    expect(gpg(["--decrypt"], block(e, "PGP MESSAGE") + "\n")).toBe(MSG);
    const c = gpg(["--armor", "--encrypt", "--recipient", "kat@example.test"], MSG);
    const d = await run("pgp-message-encryption-decryption", { operation: "decrypt", message: c, privateKey: K().priv });
    expect(JSON.stringify(d)).toContain(MSG);
  });
  it("[pgp-signature-generator] gpg verifies the cleartext signature", async () => {
    K();
    const r = await run("pgp-signature-generator", { message: MSG, privateKey: K().priv });
    writeFileSync(path.join(tmp, "s.asc"), r.signature);
    expect(() => gpg(["--verify", "s.asc"])).not.toThrow();
  });
  it("[pgp-signature-validator] accepts a gpg signature and rejects tampering", async () => {
    K();
    const signed = gpg(["--armor", "--clearsign"], MSG + "\n");
    const ok = await run("pgp-signature-validator", { message: signed, publicKey: K().pub });
    expect(ok.valid).toBe(true);
    await run("pgp-signature-validator", { message: signed.replace("message", "massage"), publicKey: K().pub }).then(
      (r) => expect(r.valid).toBe(false),
      () => {},
    );
  });
  it("[pgp-signature-validator] verifies the published detached-signature examples", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-12-29T00:00:00Z"));
      for (const sample of samples["pgp-signature-validator"]) {
        const result = await run("pgp-signature-validator", sample.options);
        expect(result.valid).toBe(true);
      }
    } finally {
      vi.useRealTimers();
    }
  });
  it("[pgp-file-encryption-decryption] gpg decrypts the encrypted file", async () => {
    const r = await run("pgp-file-encryption-decryption", { publicKeys: K().pub }, "", [ff(M, "a.txt")]);
    writeFileSync(path.join(tmp, "f.pgp"), r.blob ? await blob(r) : block(r, "PGP MESSAGE") + "\n");
    expect(gpg(["--decrypt", "f.pgp"])).toBe(MSG);
  });
});

describe("Java keystores (keytool is the oracle)", () => {
  const material = () => {
    sh("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "k.pem", "-out", "c.pem", "-subj", "/CN=jks.kat.test"]);
    return { key: readFileSync(path.join(tmp, "k.pem"), "utf8"), cert: readFileSync(path.join(tmp, "c.pem"), "utf8") };
  };
  const keytoolJks = () => {
    material();
    sh("openssl", ["pkcs12", "-export", "-inkey", "k.pem", "-in", "c.pem", "-out", "s.p12", "-passout", "pass:p12pass", "-name", "kat"]);
    sh("keytool", [
      "-importkeystore",
      "-noprompt",
      "-srckeystore",
      "s.p12",
      "-srcstoretype",
      "PKCS12",
      "-srcstorepass",
      "p12pass",
      "-destkeystore",
      `s${Date.now()}.jks`.replace(/\d+/, "x"),
      "-deststoretype",
      "JKS",
      "-deststorepass",
      "jkspass1",
      "-destkeypass",
      "jkspass1",
    ]);
    return readFileSync(path.join(tmp, "sx.jks"));
  };
  let jks: Buffer | undefined;
  const J = () => (jks ||= keytoolJks());
  it("[jks-keystore-viewer] keytool-made JKS", async () => {
    expect(JSON.stringify(await run("jks-keystore-viewer", { password: "jkspass1" }, J().toString("base64")))).toContain("jks.kat.test");
  });
  it("[jks-to-pkcs12-converter] openssl opens the converted file", async () => {
    const r = await run("jks-to-pkcs12-converter", { jksPassword: "jkspass1", p12Password: "newpass1" }, J().toString("base64"));
    writeFileSync(path.join(tmp, "o.p12"), r.blob ? await blob(r) : Buffer.from(r.base64, "base64"));
    expect(sh("openssl", ["pkcs12", "-in", "o.p12", "-passin", "pass:newpass1", "-nodes"]).toString()).toContain("jks.kat.test");
  });
  it("[jks-keystore-generator] keytool lists the generated keystore", async () => {
    const m = material();
    const r = await run("jks-keystore-generator", { privateKey: m.key, certificates: m.cert, password: "jkspass1", alias: "kat" });
    writeFileSync(path.join(tmp, "g.jks"), r.blob ? await blob(r) : Buffer.from(r.base64, "base64"));
    const l = sh("keytool", ["-list", "-v", "-keystore", "g.jks", "-storepass", "jkspass1"]).toString();
    expect(l).toContain("jks.kat.test");
    expect(l).toContain("PrivateKeyEntry");
  });
  it("[pkcs12-to-jks-converter] keytool lists the converted keystore", async () => {
    material();
    sh("openssl", ["pkcs12", "-export", "-inkey", "k.pem", "-in", "c.pem", "-out", "t.p12", "-passout", "pass:p12pass", "-name", "kat"]);
    const r = await run(
      "pkcs12-to-jks-converter",
      { p12Password: "p12pass", jksPassword: "jkspass1" },
      readFileSync(path.join(tmp, "t.p12")).toString("base64"),
    );
    writeFileSync(path.join(tmp, "c.jks"), r.blob ? await blob(r) : Buffer.from(r.base64, "base64"));
    expect(sh("keytool", ["-list", "-v", "-keystore", "c.jks", "-storepass", "jkspass1"]).toString()).toContain("jks.kat.test");
  });
});
