/* Test helpers of agent A. */
import { expect } from "vitest";
import { runSample } from "@/tools/docs/docker/samples";
import { toEngine, type DockerTool } from "../core/spec";
import { TextOut } from "../../shared/report";

/** Runs both samples of every tool: each must produce a non-empty result. */
export async function runAllSamples(tools: Record<string, DockerTool>): Promise<string[]> {
  const failures: string[] = [];
  for (const [slug, t] of Object.entries(tools)) {
    for (const [i, s] of t.samples.entries()) {
      try {
        const a = await runSample(t, s);
        if (a.trim().length === 0) failures.push(`${slug}#${i}: empty`);
      } catch (e) {
        failures.push(`${slug}#${i}: ${(e as Error).message}`);
      }
    }
  }
  return failures;
}

/** Runs one tool with explicit options and returns the text (TextOut) or the JSON report. */
export async function run(
  tool: DockerTool,
  input: string,
  options: Record<string, unknown> = {},
): Promise<{ text: string; json: Record<string, unknown> | null; meta: Record<string, unknown> }> {
  const r = await toEngine(tool)({ text: input, options: { input, ...options } });
  if (r instanceof TextOut) return { text: r.text, json: null, meta: r.meta };
  return { text: JSON.stringify(r), json: r as Record<string, unknown>, meta: {} };
}

export const expectSpecs = (tools: Record<string, DockerTool>): void => {
  for (const [slug, t] of Object.entries(tools)) {
    expect(t.samples, slug).toHaveLength(2);
    expect(t.refs.length, slug).toBeGreaterThan(0);
  }
};

import { documentValue, parseYaml } from "../../yaml/core";
/** Parses YAML text to a plain value. */
export const yv = (text: string): any => documentValue(parseYaml(text)[0]); // eslint-disable-line @typescript-eslint/no-explicit-any
