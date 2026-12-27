import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { lfsStateOf, parseAttributes, parsePointer, parseSizes, POINTER_VERSION } from "../core/c-lfs";
import { lfsTools } from "../tools/lfs";
import { hostile, injection, run, samplesWork } from "./c-util";

const T = lfsTools;
const OID = "4d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393";
let gitOk = true;
try {
  execFileSync("git", ["--version"], { stdio: "ignore" });
} catch {
  gitOk = false;
  console.warn("git not installed: check-attr cross-check skipped");
}
const root = mkdtempSync(join(tmpdir(), "git-c-lfs-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("lfs tools", () => {
  it("has 19 tools whose samples run deterministically", async () => {
    expect(Object.keys(T)).toHaveLength(19);
    await samplesWork(T);
  });
  it("pointer parser follows the v1 spec", () => {
    expect(parsePointer(`version ${POINTER_VERSION}\noid sha256:${OID}\nsize 12345\n`).problems).toEqual([]);
    expect(parsePointer(`version ${POINTER_VERSION}\noid sha256:${OID}\nsize 12345`).problems.join()).toMatch(/line feed/);
    expect(parsePointer(`oid sha256:ABC\nsize x\nversion ${POINTER_VERSION}\n`).problems.length).toBeGreaterThan(2);
    expect(parsePointer(`version ${POINTER_VERSION}\r\noid sha256:${OID}\r\nsize 1\r\n`).problems.join()).toMatch(/CR/);
    expect(parsePointer(`version ${POINTER_VERSION}\nsize 1\noid sha256:${OID}\n`).problems.join()).toMatch(/sorted/);
    expect(parsePointer(`version ${POINTER_VERSION}\next-0-x 0:sha256:${OID}\noid sha256:${OID}\nsize 1\n`).extensions).toHaveLength(1);
  });
  it("size parser reads ls-tree and lfs ls-files", () => {
    expect(
      parseSizes([
        "100644 blob 1111111111111111111111111111111111111111  52428800\tassets/a b.psd",
        "4d7a214614 * big.bin (12 MB)",
        "99 x.txt",
      ]),
    ).toEqual([
      { path: "assets/a b.psd", size: 52428800 },
      { path: "big.bin", size: 12000000 },
      { path: "x.txt", size: 99 },
    ]);
  });
  it.skipIf(!gitOk)("pattern matching agrees with git check-attr", () => {
    const repo = join(root, "r");
    mkdirSync(repo);
    const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
    spawnSync("git", ["init", "-q"], { cwd: repo, env });
    const attrs =
      "*.psd filter=lfs\nassets/** filter=lfs\ndocs/img/*.png filter=lfs\n/root.bin filter=lfs\n*.txt filter=lfs\nkeep.txt -filter\nsub/ filter=lfs\n";
    writeFileSync(join(repo, ".gitattributes"), attrs);
    const rules = parseAttributes(attrs);
    for (const p of [
      "a.psd",
      "x/y/a.psd",
      "assets/deep/f.bin",
      "docs/img/a.png",
      "docs/img/n/a.png",
      "root.bin",
      "x/root.bin",
      "n.txt",
      "keep.txt",
      "src/app.ts",
      "sub/f",
      "other/sub/f",
    ]) {
      const r = spawnSync("git", ["check-attr", "filter", "--", p], { cwd: repo, env, encoding: "utf8" });
      const real = /filter: lfs$/m.test(r.stdout.trim());
      expect(lfsStateOf(rules, p).lfs, p).toBe(real);
    }
  });
  it("destructive commands stay behind confirm", async () => {
    const m = T["git-lfs-migration-command-generator"];
    const safe = await run(m, "", { mode: "import", include: "*.psd" });
    expect(safe).not.toMatch(/^git lfs migrate import/m);
    expect(safe).toContain("WARNING");
    expect(await run(m, "", { mode: "import", include: "*.psd", confirm: true })).toMatch(
      /^git lfs migrate import .*--include='\*\.psd'$/m,
    );
    expect(await run(m, "", { mode: "info" })).toMatch(/migrate info/);
    expect(await run(T["git-lfs-prune-command-generator"], "", {})).not.toMatch(/^git lfs prune( --verify-remote)?$/m);
    await injection(m, "include", { mode: "import" });
    await injection(T["git-lfs-track-command-generator"], "patterns");
    await injection(T["git-lfs-fetch-command-generator"], "refs");
  });
  it("rejects credentials in the LFS URL and masks them in analysis", async () => {
    await expect(run(T["git-lfs-configuration-generator"], "", { url: "https://u:p@lfs.example.com/x" })).rejects.toThrow();
    const o = await run(T["git-lfs-configuration-analyzer"], "*.zip filter=lfs\n[lfs]\n url = https://user:s3cretpass@h.example/x\n");
    expect(o).not.toContain("s3cretpass");
    expect(o).toMatch(/credentials/);
  });
  it("troubleshooting never recommends disabling TLS verification", async () => {
    const o = await run(T["git-lfs-troubleshooting-tool"], "x509: certificate signed by unknown authority");
    expect(o).toMatch(/sslCAInfo/);
    expect(o).not.toMatch(/GIT_SSL_NO_VERIFY|sslVerify\s+false/);
  });
  it("survives hostile input", async () => {
    await hostile(T);
  }, 120_000);
});
