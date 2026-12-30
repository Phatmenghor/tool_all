/* A03: diff and patch tools. The input is made by real git in a throwaway repository; counts and applied results are checked against git itself. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { output } from "./a03-util";

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Ada",
  GIT_AUTHOR_EMAIL: "ada@x.test",
  GIT_COMMITTER_NAME: "Ada",
  GIT_COMMITTER_EMAIL: "ada@x.test",
};
const git = (dir: string, args: string[], input?: string): string =>
  execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", env, input, stdio: ["pipe", "pipe", "pipe"] });
function repo(files: Record<string, string | Buffer>): string {
  const dir = mkdtempSync(join(tmpdir(), "a03-df-"));
  dirs.push(dir);
  git(dir, ["init", "-q", "-b", "main"]);
  write(dir, files);
  git(dir, ["add", "-A"]);
  git(dir, ["commit", "-qm", "base"]);
  return dir;
}
const write = (dir: string, files: Record<string, string | Buffer>) =>
  Object.entries(files).forEach(([f, c]) => writeFileSync(join(dir, f), c));

const lines = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p} ${i + 1}`).join("\n") + "\n";
const BASE = {
  "app.js": lines("line", 20),
  "old.txt": lines("gone", 3),
  "keep.py": "def f():\n    return 1\n",
  "ren.md": lines("doc", 10),
  "img.bin": Buffer.from([0, 1, 2, 3, 0]),
};

function change(): { dir: string; diff: string; numstat: [number, number, string][] } {
  const dir = repo(BASE);
  write(dir, {
    "app.js": lines("line", 20).replace("line 3\n", "line three\n").replace("line 18\n", "line 18\nextra A\nextra B\n"),
    "keep.py": "def f():\n    return 1   \n",
    "new.txt": "one\ntwo\n\n",
    "img.bin": Buffer.from([0, 9, 9, 3, 0]),
  });
  git(dir, ["rm", "-q", "old.txt"]);
  git(dir, ["mv", "ren.md", "renamed.md"]);
  git(dir, ["add", "-A"]);
  const diff = git(dir, ["diff", "--cached", "-M"]);
  const numstat = git(dir, ["diff", "--cached", "-M", "--numstat"])
    .split("\n")
    .filter(Boolean)
    .map((l) => l.split("\t"))
    .map(([a, d, f]) => [Number(a) || 0, Number(d) || 0, f] as [number, number, string]);
  return { dir, diff, numstat };
}

const { diff, numstat } = change();
const added = numstat.reduce((s, r) => s + r[0], 0);
const deleted = numstat.reduce((s, r) => s + r[1], 0);

const need = (out: string, parts: string[]) =>
  expect(
    parts.filter((p) => !out.includes(p)),
    out,
  ).toEqual([]);

describe("A03 diff tools against git", () => {
  it("oracle sanity: git counted the changes we made", () => {
    expect([added, deleted]).toEqual([3 + 3 + 1, 1 + 3 + 1]);
  });
  it("git-diff-statistics-analyzer", async () => {
    const out = await output("git-diff-statistics-analyzer", { format: "numstat" }, diff);
    for (const [a, d, f] of numstat) {
      const name = f.includes("=>") ? "renamed.md" : f;
      const row = out.split("\n").find((l) => l.includes(name));
      expect(row, `${name}\n${out}`).toBeDefined();
      if (name !== "img.bin") expect(row!.split("\t").slice(0, 2), name).toEqual([String(a), String(d)]);
      else expect(row!.split("\t").slice(0, 2)).toEqual(["-", "-"]);
    }
  });
  it("git-diff-changed-line-counter", async () => {
    const out = await output("git-diff-changed-line-counter", { countBlank: true, perFile: true }, diff);
    need(out, [`Changed lines: ${added + deleted}`, "app.js                4"]);
  });
  it("git-diff-added-line-counter", async () => {
    const all = await output("git-diff-added-line-counter", { countBlank: true, perFile: true }, diff);
    need(all, [String(added), "new.txt"]);
    const noBlank = await output("git-diff-added-line-counter", { countBlank: false, perFile: false }, diff);
    need(noBlank, [String(added - 1)]);
  });
  it("git-diff-deleted-line-counter", async () => {
    const out = await output("git-diff-deleted-line-counter", { countBlank: true, perFile: true }, diff);
    need(out, [String(deleted), "old.txt"]);
  });
  it("git-diff-viewer", async () => {
    const out = await output("git-diff-viewer", { only: "deleted" }, diff);
    need(out, ["old.txt", "gone 2"]);
    expect(out).not.toContain("extra A");
  });
  it("git-diff-parser", async () => {
    const out = await output("git-diff-parser", { lines: true }, diff);
    need(out, ["app.js", "old.txt", "new.txt", "renamed.md", "ren.md", "img.bin", "extra A"]);
  });
  it("git-diff-analyzer", async () => {
    need(await output("git-diff-analyzer", {}, diff), [
      "Files              : 6",
      `Lines added        : ${added}`,
      `Lines deleted      : ${deleted}`,
      "Binary files       : 1",
      "img.bin: binary file",
      "keep.py: whitespace-only change",
      "old.txt: file deleted",
    ]);
  });
  it("git-diff-formatter", async () => {
    const out = await output("git-diff-formatter", { sort: true, dropIndex: true }, diff);
    expect(out).not.toMatch(/^index /m);
    const paths = [...out.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]);
    expect(paths).toEqual([...paths].sort());
    expect(paths).toHaveLength(numstat.length);
  });
  it("git-diff-file-extractor", async () => {
    const out = await output("git-diff-file-extractor", { include: "app.js" }, diff);
    const dir = repo(BASE);
    git(dir, ["apply", "--check", "-"], out);
    git(dir, ["apply", "-"], out);
    expect(git(dir, ["status", "--porcelain"]).trim()).toBe("M app.js");
  });
  it("git-diff-comparison", async () => {
    const other = diff.replace("+extra B", "+extra C");
    need(await output("git-diff-comparison", {}, `${diff}=====\n${other}`), ["app.js"]);
  });
  it("git-diff-whitespace-analyzer", async () => {
    need(await output("git-diff-whitespace-analyzer", {}, diff), ["keep.py", "trailing"]);
  });
  it("git-diff-syntax-highlighter", async () => {
    const out = await output("git-diff-syntax-highlighter", { format: "html" }, diff.replace("extra A", "<b>&"));
    need(out, ["&lt;b&gt;&amp;"]);
    expect(out).not.toContain("<b>&");
  });
  it("git-diff-side-by-side-viewer", async () => {
    const out = await output("git-diff-side-by-side-viewer", { width: 40 }, diff);
    expect(
      out.split("\n").some((l) => l.includes("line 3") && l.includes("line three")),
      out,
    ).toBe(true);
  });
  it("git-diff-unified-viewer", async () => {
    need(await output("git-diff-unified-viewer", { context: 1, lineNumbers: true }, diff), ["line three", "line 4", "extra B"]);
  });
  it("git-diff-word-comparison", async () => {
    const out = await output("git-diff-word-comparison", {}, diff);
    need(out, ["three"]);
  });
  it("git-diff-binary-file-inspector", async () => {
    const out = await output("git-diff-binary-file-inspector", {}, diff);
    need(out, ["img.bin"]);
    expect(out).not.toContain("app.js");
  });
  it("git-diff-rename-detector", async () => {
    need(await output("git-diff-rename-detector", {}, diff), ["ren.md", "renamed.md", "100"]);
  });
  it("git-diff-summary-generator", async () => {
    need(await output("git-diff-summary-generator", { style: "bullets" }, diff), ["app.js", "new.txt", "old.txt", "renamed.md"]);
  });
  it("git-patch-generator", async () => {
    const before = "line one\nline two\nline three\n";
    const after = "line one\nline 2\nline three\nline four\n";
    const out = await output("git-patch-generator", { path: "f.txt", format: "diff" }, `${before}=====\n${after}`);
    const dir = repo({ "f.txt": before });
    git(dir, ["apply", "-"], out);
    expect(readFileSync(join(dir, "f.txt"), "utf8")).toBe(after);
  });

  const mbox = (() => {
    const dir = repo(BASE);
    write(dir, { "app.js": lines("line", 20).replace("line 5\n", "line five\n") });
    git(dir, ["commit", "-qam", "fix: five"]);
    write(dir, { "keep.py": "def f():\n    return 2\n" });
    git(dir, ["commit", "-qam", "feat: two"]);
    return git(dir, ["format-patch", "--stdout", "HEAD~2"]);
  })();

  it("git-patch-viewer", async () => {
    need(await output("git-patch-viewer", { showDiff: true }, mbox), ["fix: five", "feat: two", "Ada", "app.js", "line five", "return 2"]);
  });
  it("git-patch-parser", async () => {
    need(await output("git-patch-parser", {}, mbox), ["fix: five", "feat: two", "ada@x.test", "app.js", "keep.py"]);
  });
  it("git-patch-validator", async () => {
    const good = await output("git-patch-validator", {}, mbox);
    const bad = await output(
      "git-patch-validator",
      {},
      mbox.replace(/^@@ -(\d+),(\d+)/m, (_, a, b) => `@@ -${a},${Number(b) + 3}`),
    );
    expect(good).not.toMatch(/\[error\]|invalid|"valid": *false/i);
    expect(bad, bad).toMatch(/error|invalid|false|mismatch/i);
  });
  it("git-patch-formatter", async () => {
    const out = await output("git-patch-formatter", {}, mbox);
    const dir = repo(BASE);
    git(dir, ["am", "-q"], out);
    expect(git(dir, ["log", "--format=%s", "-2"])).toBe("feat: two\nfix: five\n");
  });
  it("git-patch-comparison", async () => {
    const [first] = mbox.split(/(?=^From [0-9a-f]{40} )/m);
    need(await output("git-patch-comparison", {}, `${mbox}=====\n${first}`), ["keep.py"]);
  });
  it("git-patch-splitter", async () => {
    const out = await output("git-patch-splitter", { by: "hunk" }, diff);
    const chunks = out.split(/(?=^diff --git a\/app\.js)/m).filter((c) => c.startsWith("diff --git a/app.js"));
    expect(chunks, out).toHaveLength(2);
    const dir = repo(BASE);
    git(dir, ["apply", "-"], chunks[0].split(/^(?=# |=====)/m)[0]);
    expect(readFileSync(join(dir, "app.js"), "utf8")).toContain("line three");
    expect(readFileSync(join(dir, "app.js"), "utf8")).not.toContain("extra A");
  });
  it("git-patch-merger", async () => {
    const base = "a\nb\nc\nd\ne\nf\ng\nh\ni\nj\n";
    const p1 = "--- a/f.txt\n+++ b/f.txt\n@@ -1,2 +1,2 @@\n-a\n+A\n b\n";
    const p2 = "--- a/f.txt\n+++ b/f.txt\n@@ -9,2 +9,2 @@\n i\n-j\n+J\n";
    const out = await output("git-patch-merger", {}, `${p1}=====\n${p2}`);
    const dir = repo({ "f.txt": base });
    git(dir, ["apply", "-"], out);
    expect(readFileSync(join(dir, "f.txt"), "utf8")).toBe("A\nb\nc\nd\ne\nf\ng\nh\ni\nJ\n");
  });
  it("git-patch-reverse-generator", async () => {
    const text =
      git(repo({ "f.txt": "a\nb\n" }), ["rev-parse", "HEAD"]) &&
      "diff --git a/f.txt b/f.txt\n--- a/f.txt\n+++ b/f.txt\n@@ -1,2 +1,3 @@\n a\n-b\n+B\n+c\n";
    const out = await output("git-patch-reverse-generator", {}, text);
    const dir = repo({ "f.txt": "a\nB\nc\n" });
    git(dir, ["apply", "-"], out.slice(out.indexOf("diff --git")));
    expect(readFileSync(join(dir, "f.txt"), "utf8")).toBe("a\nb\n");
  });
  it("git-patch-apply-command-generator", async () => {
    const out = await output(
      "git-patch-apply-command-generator",
      { file: "c.patch", tool: "apply", threeWay: true, reverse: true, strip: 1, whitespace: "fix" },
      "",
    );
    need(out, ["git apply --check -R --3way --whitespace=fix c.patch", "git apply -R --3way --whitespace=fix c.patch"]);
  });
  it("git-patch-applicability-checker", async () => {
    const patch = "--- a/f.txt\n+++ b/f.txt\n@@ -2,3 +2,3 @@\n b\n-c\n+C\n d\n";
    const ok = await output("git-patch-applicability-checker", { files: "=== f.txt ===\na\nb\nc\nd\ne\n", showResult: true }, patch);
    const no = await output("git-patch-applicability-checker", { files: "=== f.txt ===\na\nb\nZ\nd\ne\n", showResult: true }, patch);
    git(repo({ "f.txt": "a\nb\nc\nd\ne\n" }), ["apply", "--check", "-"], patch);
    expect(() => git(repo({ "f.txt": "a\nb\nZ\nd\ne\n" }), ["apply", "--check", "-"], patch)).toThrow();
    expect(ok).toMatch(/applies/i);
    expect(ok).not.toMatch(/does not apply|fail|reject/i);
    expect(ok).toContain("C");
    expect(no, no).toMatch(/does not apply|fail|reject|cannot|no match/i);
  });
  it("git-patch-to-unified-diff-converter", async () => {
    const out = await output("git-patch-to-unified-diff-converter", { style: "git" }, mbox);
    expect(out).not.toContain("Subject:");
    const dir = repo(BASE);
    git(dir, ["apply", "-"], out);
    expect(readFileSync(join(dir, "keep.py"), "utf8")).toContain("return 2");
  });
  it("unified-diff-to-git-patch-converter", async () => {
    const plain =
      "diff -u a/f.txt b/f.txt\n--- a/f.txt\t2026-01-01 10:00:00.000000000 +0000\n+++ b/f.txt\t2026-01-02 10:00:00.000000000 +0000\n@@ -1,2 +1,2 @@\n a\n-b\n+B\n";
    const out = await output("unified-diff-to-git-patch-converter", { strip: 1, wrap: "mail", subject: "Sub Q" }, plain);
    const dir = repo({ "f.txt": "a\nb\n" });
    git(dir, ["am", "-q"], out);
    expect(readFileSync(join(dir, "f.txt"), "utf8")).toBe("a\nB\n");
    expect(git(dir, ["log", "--format=%s", "-1"])).toBe("Sub Q\n");
  });
  it("git-patch-sensitive-data-detector", async () => {
    const out = await output(
      "git-patch-sensitive-data-detector",
      {},
      'diff --git a/c.js b/c.js\n--- a/c.js\n+++ b/c.js\n@@ -1 +1,2 @@\n x\n+const k = "AKIAZ7XQ2LMN4PKR8VTB";\n',
    );
    need(out, ["c.js", "AWS"]);
    expect(out).not.toContain("AKIAZ7XQ2LMN4PKR8VTB");
  });
});
