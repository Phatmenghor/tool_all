/* Runs every agent B tool on both samples (deterministic, non-empty) and checks the spec fields. Real-git oracles live in the engine tests. */
import { describe, expect, it } from "vitest";
import { runSample } from "@/tools/docs/git/samples";
import { LINKS } from "../core/links";
import { GIT_GROUPS } from "../groups";
import type { GitTool } from "../core/spec";
import { authTools } from "../tools/auth";
import { configTools } from "../tools/config";
import { diffTools } from "../tools/diff";
import { gitignoreTools } from "../tools/gitignore";
import { mergeTools } from "../tools/merge";
import { rebaseTools } from "../tools/rebase";
import { recoveryTools } from "../tools/recovery";
import { simulationTools } from "../tools/simulation";

const GIT_TOOLS: Record<string, GitTool> = {
  ...diffTools,
  ...mergeTools,
  ...rebaseTools,
  ...recoveryTools,
  ...gitignoreTools,
  ...configTools,
  ...authTools,
  ...simulationTools,
};

const B_GROUPS = [
  "git-diff-and-patch-tools",
  "git-merge-and-conflict-tools",
  "git-rebase-and-history-tools",
  "git-reset-revert-and-recovery",
  "gitignore-and-file-tracking-tools",
  "git-configuration-tools",
  "git-authentication-and-ssh-tools",
  "git-visualization-and-simulation",
];
const only = (process.env.B_ONLY ?? "").split(",").filter(Boolean);
const mine = GIT_GROUPS.filter((g) => B_GROUPS.includes(g.slug) && (only.length === 0 || only.some((p) => g.slug.includes(p))))
  .flatMap((g) => g.tools.map(([s]) => s))
  .filter((s) => GIT_TOOLS[s]);

describe("agent B tools", () => {
  it("registers tools", () => {
    expect(mine.length).toBeGreaterThan(0);
  });
  for (const slug of mine) {
    it(`${slug}: both samples run, are deterministic and mention no raw secrets`, async () => {
      const t = GIT_TOOLS[slug];
      for (const s of t.samples) {
        const a = await runSample(t, s);
        expect(a.length).toBeGreaterThan(0);
        expect(await runSample(t, s)).toBe(a);
        expect(a).not.toMatch(/ghp_abcdefghijklmnopqrstuvwxyz0123456789/);
        if (/generator|builder/.test(slug) && /sslVerify\s*=?\s*false/i.test(a)) expect(a).toMatch(/LAST RESORT/);
      }
      for (const r of t.refs) expect(LINKS[r], r).toBeTruthy();
    });
  }
});
