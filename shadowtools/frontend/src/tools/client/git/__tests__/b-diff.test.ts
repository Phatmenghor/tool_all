/* Diff and patch engine against real `git diff`, `git format-patch` and `git apply --check` output. */
import { afterEach, describe, expect, it } from "vitest";
import { checkApply, isMbox, parseDiff, parseMbox, renderDiff, reverseFile, whitespaceErrors } from "../core/b-diff";
import { diffLines, merge3Text, splitLines, toHunks, wordDiff } from "../core/b-diffalg";
import { gitAvailable, RealGit } from "./b-oracle";

const tolerant = gitAvailable ? describe : describe.skip;
let real: RealGit | null = null;
afterEach(() => {
  real?.destroy();
  real = null;
});

describe("line diff and three-way merge", () => {
  it("finds a minimal edit script", () => {
    const e = diffLines(["a", "b", "c"], ["a", "x", "c", "d"]);
    expect(e.map((x) => x.op).join("")).toBe(" -+ +".replace(/ /g, " ").replace("  ", " "));
  });
  it("is correct for random inputs (applying the script rebuilds the new list)", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let t = 0; t < 200; t += 1) {
      const a = Array.from({ length: Math.floor(rnd() * 25) }, () => String(Math.floor(rnd() * 5)));
      const b = Array.from({ length: Math.floor(rnd() * 25) }, () => String(Math.floor(rnd() * 5)));
      const e = diffLines(a, b);
      expect(e.filter((x) => x.op !== "+").map((x) => a[x.a])).toEqual(a);
      expect(e.filter((x) => x.op !== "-").map((x) => b[x.b])).toEqual(b);
    }
  });
  it("shows word level changes", () => {
    expect(wordDiff("the quick fox", "the slow fox")).toBe("the [-quick-]{+slow+} fox");
  });
  it("splitLines keeps the end-of-file newline flag", () => {
    expect(splitLines("a\nb")).toEqual({ lines: ["a", "b"], eol: false });
    expect(splitLines("a\n")).toEqual({ lines: ["a"], eol: true });
  });
  it("hunks use git's header counts", () => {
    const a = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];
    const b = [...a];
    b[4] = "five";
    const h = toHunks(a, b, diffLines(a, b), 3);
    expect(h).toHaveLength(1);
    expect([h[0].oldStart, h[0].oldLines, h[0].newStart, h[0].newLines]).toEqual([2, 7, 2, 7]);
  });
  it("merge3Text resolves clean merges and marks conflicts", () => {
    expect(merge3Text("a\nb\nc\n", "A\nb\nc\n", "a\nb\nC\n").text).toBe("A\nb\nC\n");
    const c = merge3Text("a\n", "x\n", "y\n", { oursLabel: "HEAD", theirsLabel: "feature" });
    expect(c.conflicts).toBe(1);
    expect(c.text).toBe("<<<<<<< HEAD\nx\n=======\ny\n>>>>>>> feature\n");
  });
});

tolerant("diff parser against git", () => {
  function scenario(): RealGit {
    const g = new RealGit();
    g.write("a.txt", "one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\n");
    g.write("old name.txt", "keep\nkeep2\nkeep3\nkeep4\nkeep5\n");
    g.write("bin.dat", "\u0000\u0001\u0002binary");
    g.write("script.sh", "#!/bin/sh\necho hi\n");
    g.write("gone.txt", "bye\n");
    g.git("add", "-A");
    g.gitAt(1700000000, "commit", "-q", "-m", "base");
    g.write("a.txt", "one\nTWO\nthree\nfour\nfive\nsix\nseven\neight\nnine");
    g.git("mv", "old name.txt", "new name.txt");
    g.write("new name.txt", "keep\nkeep2\nkeep3\nkeep4\nkeep5\nextra\n");
    g.write("bin.dat", "\u0000\u0001\u0002binary2");
    g.remove("gone.txt");
    g.write("added.txt", "brand\nnew\n");
    g.git("add", "-A");
    g.git("update-index", "--chmod=+x", "script.sh");
    return g;
  }
  it("round-trips real `git diff --cached` output and reads every file kind", () => {
    real = scenario();
    const text = real.git("diff", "--cached", "-M", "--binary");
    const p = parseDiff(text);
    expect(p.errors).toEqual([]);
    expect(renderDiff(p.files, false, true)).toBe(text.replace(/\n$/, ""));
    const by = Object.fromEntries(p.files.map((f) => [f.newPath ?? f.oldPath, f]));
    expect(by["a.txt"].hunks[0].lines.some((l: { noEol?: boolean }) => l.noEol)).toBe(true);
    expect(by["new name.txt"].status).toBe("renamed");
    expect(by["new name.txt"].renameFrom).toBe("old name.txt");
    expect(by["bin.dat"].binary).toBe(true);
    expect(by["added.txt"].status).toBe("added");
    expect(by["gone.txt"].status).toBe("deleted");
    expect(by["script.sh"].status).toBe("mode");
    expect(by["script.sh"].oldMode).toBe("100644");
    expect(by["script.sh"].newMode).toBe("100755");
  });
  it("recomputes hunk counts to the same numbers git wrote", () => {
    real = scenario();
    const text = real.git("diff", "--cached", "-M");
    expect(renderDiff(parseDiff(text).files, true, true)).toBe(text.replace(/\n$/, ""));
  });
  it("reversing equals `git diff -R` for text changes, adds and deletes", () => {
    real = scenario();
    const text = real.git("diff", "--cached", "-M", "--no-renames");
    const rev = real.git("diff", "--cached", "-R", "-M", "--no-renames");
    const files = parseDiff(text).files.filter((f) => !f.binary && f.status !== "mode");
    const wanted = parseDiff(rev).files.filter((f) => !f.binary && f.status !== "mode");
    const shape = (fs: typeof files) =>
      fs
        .map((f) => ({
          p: f.newPath ?? f.oldPath,
          s: f.status,
          h: f.hunks.map((h) => [
            h.oldStart,
            h.oldLines,
            h.newStart,
            h.newLines,
            h.lines.map((l) => l.op + l.text + (l.noEol ? "\\" : "")),
          ]),
        }))
        .sort((a, b) => ((a.p ?? "") < (b.p ?? "") ? -1 : 1));
    expect(shape(files.map(reverseFile))).toEqual(shape(wanted));
  });
  it("the apply checker agrees with git apply --check", () => {
    real = new RealGit();
    const base = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join("\n") + "\n";
    real.write("f.txt", base);
    real.git("add", "-A");
    real.gitAt(1700000000, "commit", "-q", "-m", "base");
    const changed = base.replace("line 20\n", "line twenty\n").replace("line 3\n", "line three\n");
    real.write("f.txt", changed);
    const patch = real.git("diff");
    real.write("f.txt", base);
    const targets: [string, string][] = [
      ["same file", base],
      ["shifted by 2 lines", `new1\nnew2\n${base}`],
      ["context changed", base.replace("line 19\n", "other 19\n")],
      ["line removed before", base.replace("line 1\n", "")],
    ];
    for (const [name, content] of targets) {
      real.write("f.txt", content);
      const git = real.tryGit(undefined, "apply", "--check", "-");
      void git;
      const r = real.tryGit(undefined, "apply", "--check", "/dev/stdin");
      void r;
      const tmp = `${real.dir}/../p.patch`;
      real.write("../p.patch", patch);
      const okGit = real.tryGit(undefined, "apply", "--check", tmp).status === 0;
      const mine = checkApply(parseDiff(patch).files[0], content);
      expect(
        mine.hunks.every((h) => h.ok),
        name,
      ).toBe(okGit);
      if (okGit) {
        real.git("apply", tmp);
        expect(mine.result, name).toBe(real.read("f.txt"));
      }
    }
  });
  it("finds whitespace errors like git diff --check", () => {
    real = new RealGit();
    real.write("w.txt", "a\n");
    real.git("add", "-A");
    real.gitAt(1700000000, "commit", "-q", "-m", "base");
    real.write("w.txt", "a\ntrailing   \n\tindent ok\n");
    const p = parseDiff(real.git("diff"));
    const mine = whitespaceErrors(p.files);
    const check = real.tryGit(undefined, "diff", "--check");
    expect(check.status).not.toBe(0);
    expect(mine.map((m) => m.line)).toEqual([2]);
  });
  it("reads format-patch output", () => {
    real = new RealGit();
    real.write("a.txt", "a\n");
    real.git("add", "-A");
    real.gitAt(1700000000, "commit", "-q", "-m", "base");
    real.write("a.txt", "a\nb\n");
    real.git("add", "-A");
    real.gitAt(1700000100, "commit", "-q", "-m", "Add b\n\nLonger body line.");
    const mbox = real.git("format-patch", "--stdout", "-1");
    expect(isMbox(mbox)).toBe(true);
    const [m] = parseMbox(mbox);
    expect(m.title).toBe("Add b");
    expect(m.prefix).toBe("PATCH");
    expect(m.message).toContain("Longer body line.");
    expect(m.stat.join("\n")).toContain("a.txt");
    expect(parseDiff(m.diff).files[0].added).toBe(1);
    expect(m.signature.startsWith("-- ")).toBe(true);
    expect(m.commitId).toMatch(/^[0-9a-f]{40}$/);
  });
});

describe("hostile input", () => {
  it("parses garbage without throwing", () => {
    for (const t of [
      "",
      "\u0000\u0000",
      "@@ -1 +1 @@\n+x",
      "diff --git a/x b/x\n@@ nonsense",
      "--- a\n+++ b\n@@ -1,99999999 +1 @@\n x",
      "\uD800 lone",
    ]) {
      expect(() => parseDiff(t)).not.toThrow();
    }
  });
  it("handles a megabyte of lines", () => {
    const big = `--- a/f\n+++ b/f\n@@ -1,50000 +1,50000 @@\n${Array.from({ length: 50000 }, (_, i) => (i % 2 ? `+x${i}` : `-y${i}`)).join("\n")}\n`;
    const t0 = Date.now();
    const p = parseDiff(big);
    expect(p.files[0].added + p.files[0].deleted).toBe(50000);
    expect(Date.now() - t0).toBeLessThan(3000);
  });
});
