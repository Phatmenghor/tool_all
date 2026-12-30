/* A03: .gitignore / .gitattributes tools checked against real git (check-ignore, check-attr) in a throwaway repository. */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { output } from "./a03-util";

const PATTERNS = [
  "# c",
  "build/",
  "*.log",
  "!important.log",
  ".env*",
  "!.env.example",
  "/root.txt",
  "docs/*.md",
  "**/node_modules",
  "file?.[ch]",
  "logs/",
  "!logs/keep.log",
  "a/**/z",
].join("\n");
const PATHS = [
  "build/x.o",
  "src/build/y.o",
  "app.log",
  "important.log",
  "src/app.log",
  ".env",
  ".env.example",
  "root.txt",
  "sub/root.txt",
  "docs/a.md",
  "docs/sub/b.md",
  "web/node_modules/p/i.js",
  "file1.c",
  "file12.c",
  "logs/keep.log",
  "logs/other.txt",
  "a/z",
  "a/b/c/z",
  "keep.txt",
];

function gitIgnored(patterns: string, paths: string[]): Set<string> {
  const dir = mkdtempSync(join(tmpdir(), "a03-ig-"));
  try {
    execFileSync("git", ["init", "-q", dir]);
    writeFileSync(join(dir, ".gitignore"), patterns + "\n");
    for (const p of paths) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), "x");
    }
    const listed = execFileSync(
      "git",
      ["-C", dir, "-c", "core.excludesFile=/dev/null", "ls-files", "--others", "--ignored", "--exclude-standard"],
      { encoding: "utf8" },
    );
    return new Set(listed.split("\n").filter(Boolean));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const block = `=== PATTERNS ===\n${PATTERNS}\n=== PATHS ===\n${PATHS.join("\n")}`;
/** Per-path verdicts: the tester prints them on each line; the simulator prints two headed sections. */
function verdicts(out: string): Map<string, boolean> {
  const m = new Map<string, boolean>();
  let section: boolean | undefined;
  for (const line of out.split("\n")) {
    if (/^Visible to git/.test(line)) section = false;
    else if (/^Ignored \(/.test(line)) section = true;
    const path = line.trim().split(/[\s:]+/)[0];
    if (!PATHS.includes(path) || m.has(path)) continue;
    if (section !== undefined) m.set(path, section);
    else if (/visible|not ignored/i.test(line)) m.set(path, false);
    else if (/\bignored\b/i.test(line)) m.set(path, true);
  }
  return m;
}

describe("A03 ignore tools against git", () => {
  const truth = gitIgnored(PATTERNS, PATHS);
  it("the oracle itself is sane", () => {
    expect([...truth]).toContain("app.log");
    expect([...truth]).not.toContain("important.log");
  });
  for (const slug of ["gitignore-pattern-tester", "gitignore-negation-pattern-tester", "gitignore-file-matching-simulator"]) {
    it(slug, async () => {
      const out = await output(slug, {}, block);
      const got = verdicts(out);
      const wrong = PATHS.filter((p) => got.get(p) !== truth.has(p)).map((p) => `${p}: git=${truth.has(p)} tool=${got.get(p)}`);
      expect(wrong, out).toEqual([]);
    });
  }

  it("gitignore-wildcard-pattern-tester", async () => {
    const out = await output("gitignore-wildcard-pattern-tester", {}, block);
    // each pattern on its own (negations without the "!"), as git sees it
    for (const pattern of PATTERNS.split("\n").filter((l) => l && !l.startsWith("#"))) {
      const row = out.split("\n").find((l) => l.startsWith(`${pattern} `));
      expect(row, pattern).toBeDefined();
      const want = [...gitIgnored(pattern.replace(/^!/, ""), PATHS)];
      const [, count, list = ""] = /^\S+\s+(\d+)\s+(.*)$/.exec(row!)!;
      expect(Number(count), `${pattern}: ${want.join(", ")}`).toBe(want.length);
      expect(list.split(", ").filter(Boolean).sort(), pattern).toEqual(want.sort());
    }
  });

  it("git-attributes-pattern-tester", async () => {
    const attrs = "* text=auto\n*.sh text eol=lf\n*.png binary\n/docs/** linguist-documentation";
    const paths = ["a.sh", "img/b.png", "docs/c.md", "d.txt"];
    const dir = mkdtempSync(join(tmpdir(), "a03-at-"));
    let truthLines: string[];
    try {
      execFileSync("git", ["init", "-q", dir]);
      writeFileSync(join(dir, ".gitattributes"), attrs + "\n");
      truthLines = execFileSync("git", ["-C", dir, "-c", "core.attributesFile=/dev/null", "check-attr", "--all", "--", ...paths], {
        encoding: "utf8",
      })
        .split("\n")
        .filter(Boolean);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(truthLines).toContain("img/b.png: text: unset");
    const out = await output("git-attributes-pattern-tester", {}, `=== ATTRIBUTES ===\n${attrs}\n=== PATHS ===\n${paths.join("\n")}`);
    const got: string[] = [];
    let path = "";
    for (const line of out.split("\n")) {
      if (paths.includes(line)) path = line;
      const m = /^\s+([\w-]+): (\S+)/.exec(line);
      if (m && path) got.push(`${path}: ${m[1]}: ${m[2]}`);
    }
    expect(got.sort()).toEqual(truthLines.sort());
  });
});
