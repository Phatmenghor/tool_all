/* Agent C: every tool of the seven groups has a complete bilingual spec and both samples run to a non-empty, deterministic result. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { runSample } from "@/tools/docs/docker/samples";
import { describeOption } from "../core/fields";
import { LINKS } from "../core/links";
import type { DockerTool } from "../core/spec";
import { appDockerfileTools } from "../tools/appdockerfiles";
import { cicdTools } from "../tools/cicd";
import { deploymentTools } from "../tools/deployment";
import { installTools } from "../tools/install";
import { learnTools } from "../tools/learn";
import { swarmTools } from "../tools/swarm";
import { troubleshootingTools } from "../tools/troubleshooting";

const manifest = JSON.parse(readFileSync("../../docs/docker-tools-manifest.json", "utf8")) as {
  tools: { slug: string; groupSlug: string }[];
};
const GROUPS: Record<string, [string, Record<string, DockerTool>]> = {
  deployment: ["docker-deployment-and-automation", deploymentTools],
  cicd: ["docker-ci-cd-tools", cicdTools],
  swarm: ["docker-swarm-tools", swarmTools],
  apps: ["docker-application-dockerfile-generators", appDockerfileTools],
  install: ["docker-installation-and-platform-tools", installTools],
  troubleshooting: ["docker-troubleshooting-tools", troubleshootingTools],
  learn: ["docker-learning-and-references", learnTools],
};
const khmer = /[\u1780-\u17ff]/;
const everyClientSlug = new Set(Object.values(CLIENT_CATEGORY_SLUGS).flat() as string[]);

describe.each(Object.entries(GROUPS))("%s group", (_name, [groupSlug, tools]) => {
  const expected = manifest.tools.filter((t) => t.groupSlug === groupSlug).map((t) => t.slug);
  it("implements exactly the manifest slugs of the group", () => {
    expect(Object.keys(tools).sort()).toEqual([...expected].sort());
  });
  it("has complete bilingual specs with existing related slugs and reference keys", () => {
    for (const [slug, t] of Object.entries(tools)) {
      expect(t.nameKh, slug).toMatch(khmer);
      for (const [label, pair] of [
        ["overview", t.overview],
        ["use", t.use],
        ["limit", t.limit],
      ] as const) {
        expect(pair[0].length, `${slug} ${label} en`).toBeGreaterThan(20);
        expect(pair[1], `${slug} ${label} kh`).toMatch(khmer);
      }
      expect(t.samples, slug).toHaveLength(2);
      expect(t.refs.length, slug).toBeGreaterThan(0);
      for (const r of t.refs) expect(LINKS[r], `${slug} ref ${r}`).toBeTruthy();
      for (const r of t.related) expect(everyClientSlug.has(r), `${slug} related ${r}`).toBe(true);
      const names = t.options.map((o) => o.name);
      expect(new Set(names).size, `${slug} duplicate option`).toBe(names.length);
      for (const o of t.options) {
        const d = describeOption(o);
        expect(d, `${slug}.${o.name}`).toBeTruthy();
        expect(d![1], `${slug}.${o.name} kh`).toMatch(khmer);
      }
      if (t.input) expect(names, `${slug} input`).toContain("input");
      for (const s of t.samples) for (const k of Object.keys(s)) expect(names, `${slug} sample key ${k}`).toContain(k);
    }
  });
  it("runs both samples twice with identical output", async () => {
    for (const [slug, t] of Object.entries(tools)) {
      for (const sample of t.samples) {
        const a = await runSample(t, sample);
        expect(a.length, `${slug} output`).toBeGreaterThan(0);
        expect(await runSample(t, sample), `${slug} deterministic`).toBe(a);
      }
    }
  }, 120_000);
});
