/* Helpers shared by the agent D tests (not a test file). */
import { expect } from "vitest";
import { TextOut, FileOut, ClientToolError } from "../../shared/report";
import { toEngine, type GitTool } from "../core/spec";
import { withFrozenNow } from "../core/clock";

export async function run(tool: GitTool, text: string, options: Record<string, unknown> = {}): Promise<string> {
  const r = await withFrozenNow(async () => toEngine(tool)({ text, options: { ...options, ...(text ? { input: text } : {}) } }));
  if (r instanceof TextOut) return r.text;
  if (r instanceof FileOut) return JSON.stringify(r.summary ?? {});
  return JSON.stringify(r);
}
export async function runSample(tool: GitTool, i: 0 | 1): Promise<string> {
  const { input, ...rest } = tool.samples[i] as Record<string, string | number | boolean>;
  return run(tool, input === undefined ? "" : String(input), rest);
}
export async function samplesWork(tools: Record<string, GitTool>, only?: string[]): Promise<void> {
  for (const [slug, t] of Object.entries(tools)) {
    if (only && !only.includes(slug)) continue;
    for (const i of [0, 1] as const) {
      const a = await runSample(t, i);
      expect(a.length, `${slug} sample ${i}`).toBeGreaterThan(10);
      expect(await runSample(t, i), `${slug} deterministic ${i}`).toBe(a);
    }
  }
}
export async function hostile(tools: Record<string, GitTool>): Promise<void> {
  const inputs = [
    "a\0b",
    "\ud800 x \udc00",
    "x".repeat(1_500_000),
    "-".repeat(30_000),
    "line --upload-pack=evil\n".repeat(20_000),
    "\u202e\u0000\u001b[31m",
  ];
  for (const [slug, t] of Object.entries(tools)) {
    if (!t.input) continue;
    for (const h of inputs) {
      const started = Date.now();
      try {
        await run(t, h);
      } catch (e) {
        expect(e instanceof ClientToolError, `${slug}: ${String(e).slice(0, 120)}`).toBe(true);
      }
      expect(Date.now() - started, `${slug} too slow`).toBeLessThan(8000);
    }
  }
}
/** Option values that look like flags or shell syntax must be rejected or quoted, never pass through raw. */
export async function rejectsBad(tool: GitTool, field: string, base: Record<string, unknown> = {}): Promise<void> {
  for (const bad of ["--upload-pack=touch /tmp/x", "a b;rm -rf /", "$(id)", "`id`", "a\nb", "x\0y", "a'b", 'x"y']) {
    try {
      const r = await run(tool, "", { ...base, [field]: bad });
      expect(r.includes(bad), `${field}=${JSON.stringify(bad)} leaked into the output`).toBe(false);
    } catch (e) {
      expect(e instanceof ClientToolError, `${field}=${JSON.stringify(bad)}: ${String(e).slice(0, 150)}`).toBe(true);
    }
  }
}
