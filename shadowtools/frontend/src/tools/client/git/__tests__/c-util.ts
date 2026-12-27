/* Helpers shared by the agent C tests (not a test file). */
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

/** Every sample runs, is non-empty and deterministic. */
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

/** Hostile text input: the engine returns or throws a ClientToolError, never another error, and stays fast. */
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

/** Option injection: values that look like flags or shell syntax never come out unquoted or are rejected. */
export async function injection(tool: GitTool, field: string, base: Record<string, unknown> = {}): Promise<void> {
  for (const bad of ["--upload-pack=touch /tmp/x", "-x", "a b;rm -rf /", "$(id)", "`id`", "a\nb", "x\0y", "a'b"]) {
    try {
      const out = await run(tool, "", { ...base, [field]: bad });
      // accepted values must not carry a raw command separator or substitution outside quotes
      expect(out).not.toMatch(/(?:^|\s)--upload-pack=touch/m);
      expect(out).not.toMatch(/;\s*rm -rf \//);
      expect(out).not.toMatch(/[^'"]\$\(id\)/);
    } catch (e) {
      expect(e instanceof ClientToolError, String(e)).toBe(true);
    }
  }
}
