/* Known-answer harness (W4). Test titles are `category|slug|oracle`; the coverage CSV is generated from the results. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import type { ClientCategory } from "@/tools/client/slugs";
import { FileOut, TextOut } from "@/tools/client/shared/report";

/** Runs one engine the way the workspace does; returns the text result, the report object or the file blob. */
export async function run(
  cat: ClientCategory,
  slug: string,
  options: Record<string, unknown>,
  text?: string,
  files?: File[],
): Promise<any> {
  const engines = await loadCategoryEngines(cat);
  const engine = engines[slug];
  if (!engine) throw new Error(`no engine ${slug}`);
  const t = text ?? (options.input as string | undefined) ?? (options.source as string | undefined);
  const r = await engine({ options, text: t, files } as never);
  if (r instanceof TextOut) return r.text;
  if (r instanceof FileOut) return r;
  return r;
}

export const kat = (cat: ClientCategory, slug: string, oracle: string, fn: () => unknown, timeout = 60000) =>
  it(`${cat}|${slug}|${oracle}`, async () => void (await fn()), timeout);

/** Compiles / runs `source` with an installed toolchain (a second implementation of the target language). */
export function sh(files: Record<string, string>, cmd: string, args: string[]): string {
  const dir = mkdtempSync(path.join(tmpdir(), "w4-"));
  try {
    for (const [n, c] of Object.entries(files)) writeFileSync(path.join(dir, n), c);
    return execFileSync(cmd, args, { cwd: dir, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], timeout: 150000 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
