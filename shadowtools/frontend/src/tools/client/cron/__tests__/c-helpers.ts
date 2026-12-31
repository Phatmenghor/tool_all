/* Test helpers of the C-owned Cron tools. */
import { spawnSync } from "node:child_process";
import { TextOut } from "@/tools/client/shared/report";
import { withFrozenNow } from "../core/clock";
import { toEngine, type CronTool } from "../core/spec";
import { splitSample } from "@/tools/docs/cron/samples";

/** Runs a tool with the options of a sample (clock frozen) and returns the text of the result. */
export async function runText(
  t: CronTool,
  sample: Record<string, string | number | boolean>,
  extra: Record<string, unknown> = {},
): Promise<string> {
  const { text, options } = splitSample(sample);
  const r = await withFrozenNow(() => toEngine(t)({ text, options: { ...options, ...extra } }));
  if (r instanceof TextOut) return r.text;
  return JSON.stringify(r);
}

/** The bodies of the fenced code blocks of one language. */
export function fences(md: string, lang: string): string[] {
  const out: string[] = [];
  const re = new RegExp("```" + lang + "\\n([\\s\\S]*?)\\n```", "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(md))) out.push(m[1]);
  return out;
}

/** bash -n on a script text; returns stderr (empty when the syntax is fine). */
export function bashSyntax(script: string): string {
  const r = spawnSync("bash", ["-n"], { input: script, encoding: "utf8" });
  return r.status === 0 ? "" : `${r.stderr}${r.error ?? ""}`;
}

export const shellcheckAvailable = (): boolean => spawnSync("shellcheck", ["--version"], { encoding: "utf8" }).status === 0;

export function shellcheck(script: string): string {
  const r = spawnSync("shellcheck", ["-s", "bash", "-"], { input: script, encoding: "utf8" });
  return r.status === 0 ? "" : r.stdout;
}

export const python3Available = (): boolean => spawnSync("python3", ["--version"], { encoding: "utf8" }).status === 0;
export function pythonSyntax(script: string): string {
  const r = spawnSync("python3", ["-I", "-c", "import ast,sys; ast.parse(sys.stdin.read())"], { input: script, encoding: "utf8" });
  return r.status === 0 ? "" : r.stderr;
}

/** Balanced quotes and braces check for PowerShell (no pwsh parser available here). */
export function psBalanced(script: string): boolean {
  let paren = 0;
  let brace = 0;
  let sq = false;
  let dq = false;
  for (let i = 0; i < script.length; i += 1) {
    const ch = script[i];
    if (sq) {
      if (ch === "'") sq = false;
      continue;
    }
    if (dq) {
      if (ch === "`") i += 1;
      else if (ch === '"') dq = false;
      continue;
    }
    if (ch === "#") {
      while (i < script.length && script[i] !== "\n") i += 1;
      continue;
    }
    if (ch === "'") sq = true;
    else if (ch === '"') dq = true;
    else if (ch === "(") paren += 1;
    else if (ch === ")") paren -= 1;
    else if (ch === "{") brace += 1;
    else if (ch === "}") brace -= 1;
    if (paren < 0 || brace < 0) return false;
  }
  return !sq && !dq && paren === 0 && brace === 0;
}
