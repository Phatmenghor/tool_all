import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });

describe("unzipper / S3 reader stays unreachable from app code", () => {
  const files = walk(join(process.cwd(), "src")).filter((f) => !f.endsWith("unzipper-unreachable.test.ts"));
  const sources = files.map((f) => [f, readFileSync(f, "utf8")] as const);

  it("no app file imports unzipper or the AWS SDK", () => {
    const hits = sources.filter(([, s]) => /from\s+["'](unzipper|@aws-sdk\/[^"']+)["']|require\(\s*["'](unzipper|@aws-sdk)/.test(s));
    expect(hits.map(([f]) => f)).toEqual([]);
  });

  it("the streaming xlsx reader (the only exceljs path that loads unzipper) is not used", () => {
    const hits = sources.filter(([, s]) => /WorkbookReader|\.stream\.xlsx|useSharedStrings/.test(s));
    expect(hits.map(([f]) => f)).toEqual([]);
  });
});
