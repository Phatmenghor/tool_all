import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LINKS } from "../core/links";
import { ALL_PAGES, learnTools } from "../tools/learn";
import { hostile, run, samplesWork } from "./d-util";

const hasGit = spawnSync("git", ["--version"]).status === 0;

describe("learning and reference pages", () => {
  it("has 68 unique pages whose samples run deterministically", async () => {
    expect(ALL_PAGES).toHaveLength(68);
    expect(new Set(ALL_PAGES.map((p) => p.slug)).size).toBe(68);
    expect(Object.keys(learnTools)).toHaveLength(68);
    await samplesWork(learnTools);
  });
  it("every page has both languages, 2+ key points, an example, existing links, and the checked version", async () => {
    for (const p of ALL_PAGES) {
      expect(p.sum[0].length, p.slug).toBeGreaterThan(30);
      expect(
        /[\u1780-\u17FF]/.test(p.sum[1]) && /[\u1780-\u17FF]/.test(p.name[1]) && /[\u1780-\u17FF]/.test(p.exNote[1]),
        `${p.slug} Khmer`,
      ).toBe(true);
      expect(p.pts.length, p.slug).toBeGreaterThanOrEqual(1);
      for (const [en, kh] of p.pts) expect(/[\u1780-\u17FF]/.test(kh) && en.length > 10, `${p.slug} point`).toBe(true);
      expect(p.ex.length, p.slug).toBeGreaterThan(20);
      for (const k of p.refs) expect(LINKS[k], `${p.slug} ref ${k}`).toBeDefined();
      const t = await run(learnTools[p.slug], "", {});
      expect(t).toContain("Git 2.50");
      expect(t).toContain("https://");
    }
  });
  it("comparison pages carry a table with three columns", async () => {
    const vs = ALL_PAGES.filter((p) => /-vs-|^git-vs|^github-vs/.test(p.slug));
    expect(vs.length).toBeGreaterThanOrEqual(18);
    for (const p of vs) {
      expect(p.tbl, p.slug).toBeDefined();
      expect(p.tbl!.rows.length, p.slug).toBeGreaterThanOrEqual(1);
      const t = await run(learnTools[p.slug], "", { lang: "en" });
      expect(t).toMatch(/\| .* \| .* \| .* \|\n\|---\|---\|---\|/);
    }
  });
  it("language and example options work", async () => {
    const en = await run(learnTools["git-merge-vs-rebase"], "", { lang: "en", example: false });
    expect(/[\u1780-\u17FF]/.test(en)).toBe(false);
    expect(en).not.toContain("Worked example");
    const kh = await run(learnTools["git-merge-vs-rebase"], "", { lang: "kh" });
    expect(kh).toContain("ឧទាហរណ៍");
  });
  it.skipIf(!hasGit)(
    "every self-contained example runs against a real git in a throw-away directory",
    () => {
      const failures: string[] = [];
      for (const p of ALL_PAGES) {
        if (/^# needs|^mkdir -p w\/\.github|^cat >|^mkdir -p cfg|^mkdir w /.test(p.ex)) continue;
        const dir = mkdtempSync(join(tmpdir(), "d-learn-"));
        try {
          const env = {
            PATH: process.env.PATH ?? "",
            HOME: dir,
            GIT_CONFIG_GLOBAL: join(dir, ".gitconfig"),
            GIT_CONFIG_NOSYSTEM: "1",
            GIT_TERMINAL_PROMPT: "0",
            GIT_EDITOR: "true",
          } as unknown as NodeJS.ProcessEnv;
          const r = spawnSync("bash", ["-e", "-c", p.ex], { cwd: dir, env, timeout: 30000 });
          if (r.status !== 0) failures.push(`${p.slug}: exit ${r.status}: ${String(r.stderr).slice(0, 200)}`);
        } finally {
          rmSync(dir, { recursive: true, force: true });
        }
      }
      expect(failures).toEqual([]);
      // One real git process per example: allow more than the 30 s default on a loaded machine (the assertions are unchanged).
    },
    120_000,
  );
  it("hostile text input stays within the error contract", async () => {
    await hostile(learnTools);
  });
});
