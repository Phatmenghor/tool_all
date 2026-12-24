/* eslint-disable @typescript-eslint/no-explicit-any -- test helpers read untyped engine reports */
import { describe, expect, it } from "vitest";
import { CERT_TOOLS } from "../tools/certs";
import { buildJks, jksProtect, jksUnprotect, parseJks } from "../algos/pki";
import { randomBytes, utf8 } from "../core/bytes";

const run = async (slug: string, options: Record<string, unknown>) =>
  (await CERT_TOOLS[slug].run({ text: "", options })) as Record<string, any>;

describe("certificates", () => {
  it("generates, decodes, fingerprints, matches and converts", async () => {
    const g = await run("self-signed-certificate-generator", {
      commonName: "test.example",
      subjectAltNames: "test.example, 10.0.0.1",
      validDays: 30,
      rsaBits: "2048",
    });
    expect(g.details.subject).toContain("CN=test.example");
    expect(g.details.subjectAltNames).toContain("DNS:test.example");
    const d = await run("x509-certificate-decoder", { input: g.certificate });
    expect(d.count).toBe(1);
    expect(d.certificates[0].daysRemaining).toBeGreaterThanOrEqual(29);
    expect((await run("certificate-and-private-key-matcher", { first: g.certificate, second: g.privateKey })).match).toBe(true);
    const other = await run("self-signed-certificate-generator", { commonName: "other", rsaBits: "2048" });
    expect((await run("certificate-and-private-key-matcher", { first: g.certificate, second: other.privateKey })).match).toBe(false);
    expect((await run("certificate-chain-validator", { chain: g.certificate })).valid).toBe(true);
    const p1 = await run("pkcs8-key-converter", { input: g.privateKey, direction: "pkcs8-to-pkcs1" });
    expect(p1.output).toContain("BEGIN RSA PRIVATE KEY");
    const enc = await run("private-key-encryption-decryption", {
      operation: "encrypt",
      key: g.privateKey,
      passphrase: "correct horse battery",
    });
    expect(enc.key).toContain("ENCRYPTED PRIVATE KEY");
    await expect(
      run("private-key-encryption-decryption", { operation: "decrypt", key: enc.key, passphrase: "wrong passphrase" }),
    ).rejects.toThrow();
    expect(
      (await run("private-key-encryption-decryption", { operation: "decrypt", key: enc.key, passphrase: "correct horse battery" })).key,
    ).toContain("BEGIN PRIVATE KEY");
  }, 120000);
  it("CSR round trip", async () => {
    const c = await run("certificate-signing-request-generator", {
      commonName: "csr.example",
      subjectAltNames: "csr.example",
      rsaBits: "2048",
    });
    const d = await run("certificate-signing-request-decoder", { input: c.csr });
    expect(d.subject).toContain("CN=csr.example");
    expect(c.verified).toBe(true);
  }, 60000);
  it("PKCS#12 and JKS round trips", async () => {
    const g = await run("self-signed-certificate-generator", { commonName: "p12.example", rsaBits: "2048" });
    const p12 = (await CERT_TOOLS["pkcs12-generator"].run({
      text: "",
      options: { privateKey: g.privateKey, certificates: g.certificate, password: "changeit", encryption: "aes256" },
    })) as { summary?: { base64: string } };
    expect(p12.summary?.base64.length).toBeGreaterThan(100);
    const v = await run("pkcs12-viewer", { input: p12.summary!.base64, password: "changeit" });
    expect(v.certificates).toHaveLength(1);
    expect(v.privateKeys).toHaveLength(1);
    await expect(run("pkcs12-viewer", { input: p12.summary!.base64, password: "nope" })).rejects.toThrow();
    const jks = (await CERT_TOOLS["pkcs12-to-jks-converter"].run({
      text: "",
      options: { input: p12.summary!.base64, p12Password: "changeit", jksPassword: "storepass" },
    })) as { summary?: { base64: string } };
    const jv = await run("jks-keystore-viewer", { input: jks.summary!.base64, password: "storepass" });
    expect(jv.integrityVerified).toBe(true);
    expect(jv.entries[0].type).toBe("privateKey");
    const back = (await CERT_TOOLS["jks-to-pkcs12-converter"].run({
      text: "",
      options: { input: jks.summary!.base64, jksPassword: "storepass", p12Password: "x12345" },
    })) as { summary?: { base64: string } };
    expect((await run("pkcs12-viewer", { input: back.summary!.base64, password: "x12345" })).privateKeys).toHaveLength(1);
  }, 120000);
  it("JKS key protector", () => {
    const pk = randomBytes(64);
    const p = jksProtect(pk, "pw", randomBytes(20));
    expect(jksUnprotect(p, "pw")).toEqual(pk);
    expect(() => jksUnprotect(p, "bad")).toThrow();
    const j = buildJks([{ alias: "a", type: "trustedCert", created: 1700000000000, certs: [utf8("not-a-cert")] }], "pw");
    expect(parseJks(j, "pw").integrityOk).toBe(true);
    expect(parseJks(j, "px").integrityOk).toBe(false);
    expect(() => parseJks(j.slice(0, 20))).toThrow();
  });
  it("SSH public key viewer / converter", async () => {
    const k = await run("ssh-public-key-viewer", {
      key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl test@host",
    });
    expect(k.fingerprintSha256).toMatch(/^SHA256:[A-Za-z0-9+/]{43}$/);
    expect(k.bits).toBe(256);
    const pem = await run("ssh-key-format-converter", {
      key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl",
      direction: "ssh-to-pem",
    });
    expect(pem.pem).toContain("BEGIN PUBLIC KEY");
    const back = await run("ssh-key-format-converter", { key: pem.pem, direction: "pem-to-ssh" });
    expect(back.ssh).toBe("ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl");
  });
});
