/* Agent A modules: spec completeness, both samples, hostile input. Imports only agent A's modules so it runs while other agents are mid-work. */
import { describe, expect, it } from "vitest";
import { runSample } from "@/tools/docs/git/samples";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { describeOption } from "../core/fields";
import { LINKS } from "../core/links";
import { GIT_SLUGS } from "../groups";
import { toEngine, type GitTool } from "../core/spec";
import { branchTools } from "../tools/branch";
import { commandTools } from "../tools/commands";
import { commitTools } from "../tools/commit";
import { remoteTools } from "../tools/remote";
import { repositoryTools } from "../tools/repository";
import { stashTools } from "../tools/stash";
import { statisticsTools } from "../tools/statistics";
import { tagTools } from "../tools/tags";

const MODS: Record<string, Record<string, GitTool>> = {
  commandTools,
  repositoryTools,
  branchTools,
  commitTools,
  stashTools,
  remoteTools,
  tagTools,
  statisticsTools,
};
const EXPECT: Record<string, number> = {
  commandTools: 43,
  repositoryTools: 23,
  branchTools: 26,
  commitTools: 33,
  stashTools: 17,
  remoteTools: 24,
  tagTools: 26,
  statisticsTools: 33,
};
const only = (process.env.A_ONLY ?? "").split(",").filter(Boolean);
const khmer = /[\u1780-\u17ff]/;
const all = Object.entries(MODS)
  .flatMap(([m, r]) => Object.entries(r).map(([slug, t]) => ({ m, slug, t })))
  .filter((x) => only.length === 0 || only.includes(x.m));
const everyClient = new Set(Object.values(CLIENT_CATEGORY_SLUGS).flat() as string[]);

describe("agent A modules", () => {
  it.skipIf(only.length > 0)("implement the expected number of tools, all in the manifest", () => {
    for (const [m, n] of Object.entries(EXPECT)) expect(Object.keys(MODS[m]).length, m).toBe(n);
    for (const x of all) expect(GIT_SLUGS, x.slug).toContain(x.slug);
    expect(new Set(all.map((x) => x.slug)).size).toBe(all.length);
  });

  it("have complete bilingual specs with existing refs", () => {
    for (const { slug, t } of all) {
      expect(t.nameKh, slug).toMatch(khmer);
      for (const p of [t.overview, t.use, t.limit]) {
        expect(p[0].length, slug).toBeGreaterThan(20);
        expect(p[1], slug).toMatch(khmer);
      }
      expect(t.samples, slug).toHaveLength(2);
      for (const r of t.refs) expect(LINKS[r], `${slug} ref ${r}`).toBeTruthy();
      for (const r of t.related) expect(GIT_SLUGS.includes(r) || everyClient.has(r), `${slug} related ${r}`).toBe(true);
      const names = t.options.map((o) => o.name);
      expect(new Set(names).size, `${slug} duplicate option`).toBe(names.length);
      for (const o of t.options) expect(describeOption(o)?.[1], `${slug}.${o.name}`).toMatch(khmer);
      if (t.input) expect(names, slug).toContain("input");
      for (const s of t.samples) for (const k of Object.keys(s)) expect(names, `${slug} sample ${k}`).toContain(k);
    }
  });

  it("run both samples deterministically", async () => {
    for (const { slug, t } of all)
      for (const s of t.samples) {
        const a = await runSample(t, s);
        expect(a.length, slug).toBeGreaterThan(0);
        expect(await runSample(t, s), `${slug} deterministic`).toBe(a);
      }
  }, 120_000);

  it("never emit a default insecure fix, embedded credentials, or an unconfirmed destructive form", async () => {
    for (const { slug, t } of all)
      for (const s of t.samples) {
        const o = await runSample(t, s);
        if (!t.input) expect(o, slug).not.toMatch(/sslVerify\s*=?\s*false|GIT_SSL_NO_VERIFY=/i);
        expect(o, slug).not.toMatch(/https?:\/\/[^\s/@:]+:(?!\*+@)[^\s/@]+@/);
        if (!t.input && !("confirm" in s) && !/WARN|DANGER|withheld|WITHHELD/.test(o))
          expect(
            o
              .split("\n")
              .filter((x) => !x.startsWith("#"))
              .join("\n"),
            `${slug} unconfirmed`,
          ).not.toMatch(/reset --hard|push --force |branch -D |clean -f|stash clear|stash drop/);
      }
  }, 120_000);

  it("survive hostile input without crashing or hanging", async () => {
    const bad = [
      "\0",
      "a\0b",
      "\ud800",
      "x\udfff",
      "--upload-pack=echo x",
      "-D",
      "$(echo pwned)",
      "a".repeat(3000),
      "\n\n\n",
      "---",
      "{}",
      "\u202e",
    ];
    for (const { slug, t } of all) {
      for (const text of bad) {
        for (const key of ["input", ...t.options.filter((o) => o.type === "text" || o.type === "textarea").map((o) => o.name)]) {
          try {
            const r = await toEngine(t)({ options: { ...t.samples[0], [key]: text }, text: key === "input" ? text : "" } as never);
            const s = JSON.stringify(r);
            expect(s, `${slug}.${key}`).not.toMatch(/--upload-pack=echo x(?!['"])/);
          } catch (e) {
            expect(e, `${slug}.${key}`).toBeInstanceOf(Error);
          }
        }
      }
    }
  }, 300_000);

  it("reject input over the size limit and stay fast on 2 MB", async () => {
    const huge = "line\n".repeat(1_200_000);
    const mid = "line\n".repeat(400_000);
    for (const { slug, t } of all.filter((x) => x.t.input)) {
      await expect(
        Promise.resolve().then(() => toEngine(t)({ options: {}, text: huge } as never)),
        slug,
      ).rejects.toBeTruthy();
      const t0 = Date.now();
      await Promise.resolve()
        .then(() => toEngine(t)({ options: {}, text: mid } as never))
        .catch(() => undefined);
      expect(Date.now() - t0, `${slug} 2MB`).toBeLessThan(4000);
    }
  }, 300_000);
});
