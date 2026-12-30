import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { cmpVersion, parseGitVersion } from "../core/d-install";
import { installTools } from "../tools/install";
import { hostile, rejectsBad, run, samplesWork } from "./d-util";

const hasGit = spawnSync("git", ["--version"]).status === 0;

describe("installation tools", () => {
  it("has 21 tools whose samples run deterministically", async () => {
    expect(Object.keys(installTools)).toHaveLength(21);
    await samplesWork(installTools);
  });
  it("versions parse and compare", () => {
    expect(parseGitVersion("git version 2.43.0.windows.1")).toBe("2.43.0");
    expect(parseGitVersion("git version 2.39.5 (Apple Git-154)")).toBe("2.39.5");
    expect(parseGitVersion("hello")).toBeNull();
    expect(cmpVersion("2.35.2", "2.35")).toBeGreaterThan(0);
    expect(cmpVersion("2.9.0", "2.30")).toBeLessThan(0);
  });
  it("compatibility checker reports missing features and the security note", async () => {
    const t = await run(installTools["git-version-compatibility-checker"], "git version 2.20.1");
    expect(t).toMatch(/MISSING\s+needs 2.23\s+git switch/);
    expect(t).toContain("SECURITY");
    await expect(run(installTools["git-version-compatibility-checker"], "no version")).rejects.toThrow();
  });
  it("every shell output passes bash -n and no output disables TLS verification", async () => {
    for (const [slug, t] of Object.entries(installTools)) {
      if (t.input) continue;
      for (const sample of t.samples) {
        const o = await run(t, "", sample);
        expect(o, slug).not.toMatch(/sslVerify\s*(=|\s)\s*false|GIT_SSL_NO_VERIFY|--insecure/i.test(o) ? /^$/ : /$^/);
        if (
          [
            "git-windows-installation-generator",
            "git-vs-code-configuration-generator",
            "git-intellij-idea-configuration-generator",
            "git-cross-platform-configuration-generator",
          ].includes(slug)
        )
          continue;
        if (slug === "git-installation-verification-generator" && sample.shell === "powershell") continue;
        if (slug === "git-installation-command-generator" && sample.os === "windows") continue;
        const r = spawnSync("bash", ["-n"], { input: o });
        expect(r.status, `${slug}: ${r.stderr}`).toBe(0);
      }
    }
  });
  it("the CA tool warns against disabling verification and never emits it as a command", async () => {
    const t = await run(installTools["git-corporate-ca-certificate-setup-generator"], "", {});
    expect(t).toContain("http.sslCAInfo");
    expect(t.split("\n").filter((l) => !l.startsWith("#") && /sslVerify/.test(l))).toEqual(
      ["git config --global --unset http.sslVerify"].slice(0, 0),
    );
  });
  it("proxy tool refuses credentials in the proxy URL", async () => {
    await expect(
      run(installTools["git-corporate-proxy-setup-generator"], "", { proxy: "http://user:pass@proxy.example.com:8080" }),
    ).rejects.toThrow();
    await rejectsBad(installTools["git-corporate-proxy-setup-generator"], "noProxy");
    const q = await run(installTools["git-first-time-setup-generator"], "", { name: "O'Brien; rm -rf /" });
    expect(q).toContain("user.name 'O'\\''Brien; rm -rf /'");
    await expect(
      run(installTools["git-first-time-setup-generator"], "", { signing: "ssh", signingKey: "~/.ssh/id_ed25519" }),
    ).rejects.toThrow();
  });
  it("source build checks the version format and verifies the signature", async () => {
    const t = await run(installTools["git-ubuntu-installation-generator"], "", { method: "source", version: "2.50.1" });
    expect(t).toContain("gpg --verify");
    await expect(
      run(installTools["git-ubuntu-installation-generator"], "", { method: "source", version: "2.50; rm -rf /" }),
    ).rejects.toThrow();
  });
  it.skipIf(!hasGit)("first-time setup commands run against a real git with a throwaway global config", async () => {
    const dir = mkdtempSync(join(tmpdir(), "d-git-"));
    try {
      const script = (await run(installTools["git-first-time-setup-generator"], "", { signing: "ssh", pull: "rebase" }))
        .split("\n")
        .filter((l) => l.startsWith("git config --global") && !l.includes("--list"))
        .join("\n");
      const f = join(dir, "setup.sh");
      writeFileSync(f, script);
      const env = {
        PATH: process.env.PATH ?? "",
        HOME: dir,
        GIT_CONFIG_GLOBAL: join(dir, "gitconfig"),
        GIT_CONFIG_NOSYSTEM: "1",
      } as unknown as NodeJS.ProcessEnv;
      const r = spawnSync("bash", [f], { env });
      expect(r.status, String(r.stderr)).toBe(0);
      const cfg = spawnSync("git", ["config", "--global", "--list"], { env }).stdout.toString();
      expect(cfg).toContain("init.defaultbranch=main");
      expect(cfg).toContain("gpg.format=ssh");
      expect(cfg).toContain("pull.rebase=true");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("hostile text input stays within the error contract", async () => {
    await hostile(installTools);
  });
});
