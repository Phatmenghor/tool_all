import { describe, expect, it } from "vitest";
import { checkConfig } from "../tools/security";
import { securityTools } from "../tools/security";
import { FAKE_GH_TOKEN } from "../core/c-samples";
import { hostile, injection, run, samplesWork } from "./c-util";

const T = securityTools;

describe("security tools", () => {
  it("has 32 tools whose samples run deterministically", async () => {
    expect(Object.keys(T)).toHaveLength(32);
    await samplesWork(T);
  });
  it("every scanner is sensitive and never echoes a secret in full", async () => {
    for (const [slug, t] of Object.entries(T))
      if (/detector|masking|report-analyzer/.test(slug) && slug !== "git-sensitive-file-detector" && slug !== "git-secret-detector")
        expect(t.sensitive, slug).toBe(true);
    const input = `TOKEN=${FAKE_GH_TOKEN}\npassword = "Tr0ub4dor&3xYzQ"\nurl = https://u:s3cretpassw0rd@h.example.com/x\n-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEAabcdefghijklmnop\n-----END RSA PRIVATE KEY-----\n`;
    for (const s of [
      "git-patch-secret-detector",
      "git-access-token-detector",
      "git-password-detector",
      "git-hardcoded-credential-detector",
      "git-private-key-detector",
      "git-secret-masking-tool",
      "git-sensitive-environment-file-detector",
    ]) {
      const o = await run(T[s], input);
      expect(o, s).not.toContain(FAKE_GH_TOKEN);
      expect(o, s).not.toContain("Tr0ub4dor&3xYzQ");
      expect(o, s).not.toContain("s3cretpassw0rd");
      expect(o, s).not.toContain("MIIEowIBAAKCAQEAabcdefghijklmnop");
    }
    const j = JSON.parse(await run(T["git-access-token-detector"], input, { format: "json" }));
    expect(j.count).toBeGreaterThan(0);
    expect(j.note).toMatch(/heuristic/);
  });
  it("diff detector reads added lines only, commit detector also removed lines", async () => {
    const d = `diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -1 +1 @@\n-T=${FAKE_GH_TOKEN}\n+T=\${TOKEN}\n`;
    expect(await run(T["git-diff-secret-detector"], d)).toMatch(/No secret patterns/);
    expect(await run(T["git-commit-secret-detector"], d)).toMatch(/removed line/);
    await expect(run(T["git-diff-secret-detector"], "just text")).rejects.toThrow();
  });
  it("clean text says the scan is heuristic", async () => {
    expect(await run(T["git-api-key-detector"], "const a = 1;\n")).toMatch(/heuristic/);
  });
  it("config checker flags insecure settings and masks URL credentials", async () => {
    const o = await run(
      T["git-configuration-security-checker"],
      '[http]\n\tsslVerify = false\n[credential]\n\thelper = store\n[remote "origin"]\n\turl = https://dev:s3cretpassw0rd@git.example.com/a.git\n[safe]\n\tdirectory = *\n',
    );
    for (const m of [/sslVerify|sslverify/i, /plain text/, /credentials/, /safe\.directory/]) expect(o).toMatch(m);
    expect(o).not.toContain("s3cretpassw0rd");
    expect(checkConfig("user.name=a\nhttp.sslverify=false\n").join("\n")).toMatch(/TLS/);
    expect(checkConfig("[http]\n\tsslVerify = true\n").join("\n")).not.toMatch(/TLS/);
  });
  it("history removal and filter-repo: rotate first, rewrite only with confirm", async () => {
    const plan = await run(T["git-history-secret-removal-planner"], "");
    expect(plan).toMatch(/ROTATE THE SECRET/);
    expect(plan.indexOf("1. Rotate")).toBeLessThan(plan.indexOf("3. Backup"));
    const f = T["git-filter-repo-command-generator"];
    const dry = await run(f, "", {});
    expect(dry).not.toMatch(/^git filter-repo --invert-paths/m);
    expect(dry).toMatch(/--analyze/);
    expect(dry).toMatch(/--mirror/);
    const full = await run(f, "", { confirm: true });
    expect(full).toMatch(/^git filter-repo --invert-paths --path \.env$/m);
    expect(full).toMatch(/force-with-lease/);
    expect(full).not.toMatch(/--force(?!-with)/);
    expect(await run(f, "", { mode: "replace-text", confirm: true })).toMatch(/--replace-text expressions\.txt/);
    await injection(f, "path");
  });
  it("signing generators reject injection and private keys", async () => {
    await injection(T["git-gpg-signing-configuration-generator"], "key");
    await expect(run(T["git-ssh-commit-signing-configuration-generator"], "", { keyFile: "~/.ssh/id_ed25519" })).rejects.toThrow();
    expect(await run(T["git-ssh-commit-signing-configuration-generator"], "", {})).toMatch(/gpg.format ssh/);
    const s = await run(T["git-signed-commit-policy-generator"], "");
    expect(s).not.toMatch(/sslVerify|NO_VERIFY/);
  });
  it("never emits ssl verification off", async () => {
    for (const [slug, t] of Object.entries(T)) {
      const o = await run(t, t.input ? "x" : "", {}).catch(() => "");
      expect(o, slug).not.toMatch(/sslVerify\s*(=|\s)\s*false|GIT_SSL_NO_VERIFY/i);
    }
  });
  it("report analyzers never show secrets", async () => {
    const gl = await run(
      T["gitleaks-report-analyzer"],
      JSON.stringify([{ RuleID: "r", File: "f", StartLine: 1, Commit: "abcdef123456", Secret: "SUPERSECRETVALUE1234567890" }]),
    );
    expect(gl).not.toContain("SUPERSECRETVALUE1234567890");
    expect(gl).toMatch(/--redact/);
    const th = await run(
      T["trufflehog-report-analyzer"],
      JSON.stringify({
        DetectorName: "X",
        Verified: true,
        Raw: "SUPERSECRETVALUE1234567890",
        SourceMetadata: { Data: { Git: { file: "a", line: 1, commit: "abc" } } },
      }),
    );
    expect(th).not.toContain("SUPERSECRETVALUE1234567890");
    expect(th).toMatch(/LIVE/);
    await expect(run(T["gitleaks-report-analyzer"], "{}")).rejects.toThrow();
  });
  it("gitleaks config is valid TOML and trufflehog is offline unless verify is on", async () => {
    const { parse } = await import("smol-toml");
    const toml = parse(await run(T["gitleaks-configuration-generator"], "")) as Record<string, unknown>;
    expect((toml.extend as { useDefault: boolean }).useDefault).toBe(true);
    expect((toml.rules as unknown[]).length).toBe(1);
    expect(await run(T["trufflehog-scan-command-generator"], "", {})).toMatch(/--no-verification/);
    expect(await run(T["trufflehog-scan-command-generator"], "", { verify: true })).not.toMatch(/--no-verification/);
    await expect(run(T["trufflehog-scan-command-generator"], "", { source: "github-org", target: "a;rm" })).rejects.toThrow();
  });
  it("survives hostile input", async () => {
    await hostile(T);
  }, 180_000);
});
