/* Engine tests for the gitignore matcher: compared with `git check-ignore -v` in a throwaway repository. */
import { afterAll, describe, expect, it } from "vitest";
import { checkIgnore, explainRule, formatIgnore, lintIgnore, parseIgnore } from "../core/b-ignore";
import { RealGit, gitAvailable } from "./b-oracle";

const CASES: { name: string; ignore: string; paths: string[] }[] = [
  {
    name: "basics",
    ignore: "*.log\nbuild/\n/dist\n!keep.log\ntemp?\n",
    paths: [
      "a.log",
      "src/a.log",
      "keep.log",
      "x/keep.log",
      "build/",
      "src/build/",
      "build/out.js",
      "dist",
      "src/dist",
      "sub/dist/",
      "temp1",
      "temp12",
      "tempX/y",
    ],
  },
  {
    name: "anchoring and slash",
    ignore: "doc/frotz\n/top.txt\nsub/deep/*.o\n",
    paths: ["doc/frotz", "a/doc/frotz", "top.txt", "x/top.txt", "sub/deep/a.o", "sub/deep/x/a.o", "x/sub/deep/a.o"],
  },
  {
    name: "double star",
    ignore: "**/foo\nabc/**\na/**/b\n**/tmp/*.x\n",
    paths: ["foo", "d/foo", "d/e/foo/g", "abc/x", "abc/x/y", "abc", "a/b", "a/x/b", "a/x/y/b", "tmp/q.x", "z/tmp/q.x", "z/tmp/w/q.x"],
  },
  {
    name: "negation and parent rule",
    ignore: "/*\n!/src\n!/src/keep.txt\nlogs/\n!logs/important.log\n",
    paths: ["README", "src/", "src/keep.txt", "src/other.txt", "logs/important.log", "logs/x.log"],
  },
  {
    name: "negation under star",
    ignore: "logs/*\n!logs/important.log\n!logs/keep/\nlogs/keep/*.tmp\n",
    paths: ["logs/a.log", "logs/important.log", "logs/keep/", "logs/keep/x.tmp", "logs/keep/x.txt"],
  },
  {
    name: "brackets and classes",
    ignore: "*.[oa]\n[Tt]humbs.db\nfile[0-9]\n[!a-c]x\nz[[:digit:]].txt\n[]]a\n",
    paths: ["a.o", "b.a", "c.c", "Thumbs.db", "thumbs.db", "file5", "fileX", "dx", "ax", "z7.txt", "zz.txt", "]a"],
  },
  { name: "escapes", ignore: "\\#hash\n\\!bang\nspace\\ \nstar\\*\n", paths: ["#hash", "!bang", "space ", "space", "star*", "starx"] },
  {
    name: "trailing spaces and comments",
    ignore: "# comment\n\nfoo   \n  lead\n*.tmp # not a comment\n",
    paths: ["foo", "  lead", "lead", "a.tmp", "a.tmp # not a comment"],
  },
  {
    name: "directory only vs file",
    ignore: "cache/\nbin\n",
    paths: ["cache", "cache/", "cache/a", "x/cache/", "bin", "bin/", "bin/x", "src/bin/y"],
  },
  {
    name: "star semantics",
    ignore: "a*b\n/x*/y\n*.min.*\n",
    paths: ["ab", "axxb", "a/b", "x1/y", "x/1/y", "s/app.min.js", "app.min", "q/x-a/y"],
  },
];

describe.skipIf(!gitAvailable)("gitignore engine vs git check-ignore", () => {
  const repos: RealGit[] = [];
  afterAll(() => repos.forEach((r) => r.destroy()));
  for (const c of CASES) {
    it(c.name, () => {
      const g = new RealGit();
      repos.push(g);
      g.write(".gitignore", c.ignore);
      const stdin = c.paths.join("\n");
      const r = g.runWithInput(["check-ignore", "-v", "-n", "--no-index", "--stdin"], stdin);
      const real = new Map<string, { ignored: boolean; line: number }>();
      for (const row of r.split("\n").filter(Boolean)) {
        const [meta, path] = row.split("\t");
        const m = /^(?:[^:]*):(\d*):(.*)$/.exec(meta);
        const line = m && m[1] ? Number(m[1]) : 0;
        const pat = m ? m[2] : "";
        real.set(path, { ignored: line > 0 && !pat.startsWith("!"), line });
      }
      const rules = parseIgnore(c.ignore).rules;
      for (const p of c.paths) {
        const mine = checkIgnore(rules, p);
        const want = real.get(p);
        expect(want, `git gave no answer for ${p}`).toBeTruthy();
        expect({ path: p, ignored: mine.ignored }, `${c.name}: ${p}`).toEqual({ path: p, ignored: want!.ignored });
        if (!mine.via && mine.ignored)
          expect({ path: p, line: mine.rule?.line ?? 0 }, `${c.name} rule line: ${p}`).toEqual({ path: p, line: want!.line });
      }
    });
  }

  it("nested .gitignore files are scoped to their directory", () => {
    const g = new RealGit();
    repos.push(g);
    g.write(".gitignore", "*.log\n");
    g.write("sub/.gitignore", "!keep.log\n/only-here\n*.tmp\n");
    const stdin = [
      "a.log",
      "sub/keep.log",
      "sub/a.log",
      "only-here",
      "sub/only-here",
      "sub/x/only-here",
      "a.tmp",
      "sub/a.tmp",
      "sub/d/a.tmp",
    ].join("\n");
    const out = g.runWithInput(["check-ignore", "-v", "-n", "--no-index", "--stdin"], stdin);
    const real = new Map(
      out
        .split("\n")
        .filter(Boolean)
        .map((row) => {
          const [meta, path] = row.split("\t");
          const m = /^([^:]*):(\d*):(.*)$/.exec(meta);
          return [path, !!m && m[2] !== "" && !m[3].startsWith("!")] as [string, boolean];
        }),
    );
    const rules = [...parseIgnore("*.log\n").rules, ...parseIgnore("!keep.log\n/only-here\n*.tmp\n", { base: "sub" }).rules];
    for (const p of stdin.split("\n")) expect(checkIgnore(rules, p).ignored, p).toBe(real.get(p));
  });
});

describe("gitignore engine without git", () => {
  it("parses rule properties", () => {
    const { rules, comments } = parseIgnore("# c\n!/a/b/\n*.o\n");
    expect(comments).toBe(1);
    expect(rules.map((r) => [r.negate, r.dirOnly, r.anchored, r.body])).toEqual([
      [true, true, true, "a/b"],
      [false, false, false, "*.o"],
    ]);
  });
  it("explains and lints", () => {
    const { rules } = parseIgnore("build/\n!build/keep\n");
    expect(explainRule(rules[0])).toMatch(/directories/);
    const problems = lintIgnore("build/\n!build/keep\n*.log # x\n/a\n/a\nC:\\x\n");
    const msgs = problems.map((p) => p.message).join("\n");
    expect(msgs).toMatch(/cannot re-include/);
    expect(msgs).toMatch(/inline comments/);
    expect(msgs).toMatch(/duplicate/);
    expect(msgs).toMatch(/absolute/);
  });
  it("formats", () => {
    expect(formatIgnore("a  \r\n\r\n\r\n\r\nb\na\n", { dedupe: true })).toBe("a\n\nb\n");
    expect(formatIgnore("# x\nz\na\n", { sort: true })).toBe("# x\na\nz\n");
  });
  it("hostile input stays bounded", () => {
    const evil = `${"a*".repeat(30)}b\n${"[".repeat(500)}\n${"**/".repeat(200)}x\n`;
    const t = Date.now();
    const { rules } = parseIgnore(evil);
    checkIgnore(rules, `${"a".repeat(60)}/x`);
    expect(Date.now() - t).toBeLessThan(2000);
    expect(() => parseIgnore("a\0b\n")).not.toThrow();
    expect(() => parseIgnore("x".repeat(3_000_000))).toThrow();
  });
});
