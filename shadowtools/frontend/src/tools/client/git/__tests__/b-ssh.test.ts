/* Engine tests for SSH key parsing: fingerprints and randomart compared with ssh-keygen. */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { md5Bytes, toHex } from "../core/b-sha";
import { parseKnownHosts, parsePubKey, randomart } from "../core/b-ssh";

const hasKeygen = spawnSync("ssh-keygen", ["-?"], { encoding: "utf8" }).error === undefined;

describe("md5", () => {
  it("matches the RFC 1321 vectors", () => {
    expect(toHex(md5Bytes(new TextEncoder().encode("")))).toBe("d41d8cd98f00b204e9800998ecf8427e");
    expect(toHex(md5Bytes(new TextEncoder().encode("abc")))).toBe("900150983cd24fb0d6963f7d28e17f72");
    expect(
      toHex(md5Bytes(new TextEncoder().encode("12345678901234567890123456789012345678901234567890123456789012345678901234567890"))),
    ).toBe("57edf4a22be3c955ac49da2e2107b67a");
  });
});

describe.skipIf(!hasKeygen)("public keys vs ssh-keygen", () => {
  for (const [type, extra] of [
    ["ed25519", []],
    ["rsa", ["-b", "2048"]],
    ["ecdsa", ["-b", "256"]],
    ["ecdsa", ["-b", "384"]],
  ] as const) {
    it(`${type} ${extra.join(" ")}`, () => {
      const dir = mkdtempSync(join(tmpdir(), "bssh-"));
      try {
        // the throw-away private key never leaves this temp directory and is never printed
        execFileSync("ssh-keygen", ["-q", "-t", type, ...extra, "-N", "", "-C", "test comment", "-f", join(dir, "k")]);
        const pub = readFileSync(join(dir, "k.pub"), "utf8").trim();
        const real = execFileSync("ssh-keygen", ["-l", "-f", join(dir, "k.pub")], { encoding: "utf8" }).trim();
        const k = parsePubKey(pub);
        expect(real.startsWith(`${k.bits} ${k.sha256} `)).toBe(true);
        expect(real).toContain("test comment");
        const md5 = execFileSync("ssh-keygen", ["-l", "-E", "md5", "-f", join(dir, "k.pub")], { encoding: "utf8" }).trim();
        expect(md5).toContain(k.md5);
        const art = execFileSync("ssh-keygen", ["-l", "-v", "-f", join(dir, "k.pub")], { encoding: "utf8" })
          .trim()
          .split("\n")
          .slice(1)
          .join("\n");
        expect(randomart(k)).toBe(art);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  }
});

describe("ssh parsing", () => {
  it("rejects private keys without echoing them", () => {
    expect(() => parsePubKey("-----BEGIN OPENSSH PRIVATE KEY-----\nSECRETSECRET\n-----END OPENSSH PRIVATE KEY-----")).toThrow();
    try {
      parsePubKey("-----BEGIN RSA PRIVATE KEY-----\nTOPSECRET");
    } catch (e) {
      expect(String(e)).not.toContain("TOPSECRET");
    }
  });
  it("rejects damaged keys and mismatching types", () => {
    expect(() => parsePubKey("ssh-ed25519 AAAA")).toThrow();
    expect(() => parsePubKey("ssh-rsa AAAAC3NzaC1lZDI1NTE5AAAAIA== x")).toThrow();
    expect(() => parsePubKey("hello world")).toThrow();
  });
  it("reads options and hashed known_hosts", () => {
    const key = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl";
    const k = parsePubKey(`command="x" ${key} me`);
    expect(k.options).toBe('command="x"');
    expect(k.bits).toBe(256);
    const kh = parseKnownHosts(`github.com,140.82.1.1 ${key}\n|1|abc=|def= ${key}\n# c\nbad line\n@revoked old.example ${key}\n`);
    expect(kh.hosts.map((h) => [h.hashed, h.marker])).toEqual([
      [false, ""],
      [true, ""],
      [false, "@revoked"],
    ]);
    expect(kh.problems.length).toBe(1);
  });
  it("survives hostile input", () => {
    expect(() => parsePubKey(`ssh-rsa ${"A".repeat(2_000_000)}`)).toThrow();
    expect(() => parseKnownHosts("a\0b")).not.toThrow();
  });
});
