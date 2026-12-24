/* Shared test helper: every ApiTool of a map must be complete, bilingual and runnable on both samples. */
import { expect } from "vitest";
import { Opts } from "../../shared/opts";
import { TextOut } from "../../shared/report";
import { optionDescription } from "../core/fields";
import type { ApiSample, ApiTool, ApiToolMap } from "../core/spec";

export const KHMER = /[\u1780-\u17FF]/;

export async function runSample(tool: ApiTool, sample: ApiSample): Promise<{ text: string; result: unknown }> {
  const result = await tool.run({
    text: sample.input ?? "",
    options: {
      ...Object.fromEntries(tool.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default])),
      ...(sample.options ?? {}),
    },
  });
  const text = result instanceof TextOut ? result.text : JSON.stringify(result, null, 2);
  return { text, result };
}

/** Asserts the structural contract for every tool of `map` (use it as the first test of each family file). */
export async function expectToolsComplete(map: ApiToolMap, slugs: readonly string[]): Promise<void> {
  expect(Object.keys(map).sort()).toEqual([...slugs].sort());
  for (const slug of slugs) {
    const t = map[slug];
    expect(KHMER.test(t.nameKh), `${slug} nameKh`).toBe(true);
    expect(t.desc[0].length, `${slug} desc en`).toBeGreaterThan(20);
    expect(KHMER.test(t.desc[1]), `${slug} desc kh`).toBe(true);
    expect(t.use[0].length, `${slug} use en`).toBeGreaterThan(15);
    expect(KHMER.test(t.use[1]), `${slug} use kh`).toBe(true);
    for (const o of t.options) {
      const d = optionDescription(o);
      expect(d, `${slug}.${o.name} has a description`).toBeTruthy();
      expect(KHMER.test(d![1]), `${slug}.${o.name} kh`).toBe(true);
    }
    expect(JSON.stringify(t.samples[0]) !== JSON.stringify(t.samples[1]), `${slug} samples differ`).toBe(true);
    for (const [i, s] of t.samples.entries()) {
      const { text } = await runSample(t, s);
      expect(text.length, `${slug} sample ${i} output`).toBeGreaterThan(0);
      if (t.kind === "network")
        expect(new Opts({ ...s.options }).bool("dryRun", false), `${slug} network sample must use dryRun`).toBe(true);
    }
  }
}
