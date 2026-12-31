/* A03: merge, config and key tools, checked against git merge-file, git config -f and ssh-keygen on throwaway files. */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { output } from "./a03-util";

const dir = mkdtempSync(join(tmpdir(), "a03-mg-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
const file = (name: string, content: string) => {
  writeFileSync(join(dir, name), content);
  return join(dir, name);
};
const BASE = "a\nb\nc\nd\ne\nf\ng\nh\n";
const OURS = "a\nB-ours\nc\nd\ne\nf\ng\nh\n";
const THEIRS = "a\nB-theirs\nc\nd\ne\nf\ng\nH-theirs\n";
const mergeFile = (...flags: string[]) =>
  spawnSync(
    "git",
    ["merge-file", "-p", ...flags, "-L", "ours", "-L", "base", "-L", "theirs", file("o", OURS), file("b", BASE), file("t", THEIRS)],
    { encoding: "utf8", env },
  ).stdout;
const three = `=== BASE ===\n${BASE}=== OURS ===\n${OURS}=== THEIRS ===\n${THEIRS}`;
const CONFLICT = mergeFile();
const need = (out: string, parts: string[]) =>
  expect(
    parts.filter((p) => !out.includes(p)),
    out,
  ).toEqual([]);

describe("A03 merge tools against git", () => {
  it("oracle sanity", () => expect(CONFLICT).toContain("<<<<<<< ours"));

  it("git-three-way-merge-tool", async () => {
    for (const [o, flags] of [
      [{ style: "merge" }, []],
      [{ style: "diff3" }, ["--diff3"]],
      [{ favor: "ours" }, ["--ours"]],
      [{ favor: "theirs" }, ["--theirs"]],
      [{ favor: "union" }, ["--union"]],
    ] as [object, string[]][]) {
      const out = await output("git-three-way-merge-tool", { oursLabel: "ours", theirsLabel: "theirs", baseLabel: "base", ...o }, three);
      expect(out, `${JSON.stringify(o)}\n${out}`).toContain(mergeFile(...flags).trimEnd());
    }
  });
  it("git-merge-conflict-resolver", async () => {
    for (const [choice, flag] of [
      ["ours", "--ours"],
      ["theirs", "--theirs"],
      ["union", "--union"],
    ]) {
      const out = await output("git-merge-conflict-resolver", { choice }, CONFLICT);
      expect(out, `${choice}\n${out}`).toContain(mergeFile(flag).trimEnd());
    }
  });
  it("git-merge-conflict-marker-cleaner", async () => {
    const out = await output("git-merge-conflict-marker-cleaner", {}, CONFLICT);
    expect(out).not.toMatch(/^(<<<<<<<|=======|>>>>>>>)/m);
    need(out, ["B-ours", "B-theirs", "H-theirs"]);
  });
  it("git-merge-conflict-viewer", async () => {
    need(await output("git-merge-conflict-viewer", { width: 40 }, CONFLICT), ["B-ours", "B-theirs"]);
  });
  it("git-merge-conflict-parser", async () => {
    need(await output("git-merge-conflict-parser", {}, CONFLICT), ["B-ours", "B-theirs", "ours", "theirs"]);
  });
  it("git-merge-conflict-comparison", async () => {
    need(await output("git-merge-conflict-comparison", {}, CONFLICT), ["real difference", "B-[-ours-]{+theirs+}"]);
  });
  it("git-merge-conflict-statistics", async () => {
    need(await output("git-merge-conflict-statistics", {}, `=== a.js ===\n${CONFLICT}=== b.js ===\nok\n`), ["a.js", "1"]);
  });
  it("git-merge-conflict-detector", async () => {
    const out = await output(
      "git-merge-conflict-detector",
      {},
      "Auto-merging src/app.js\nCONFLICT (content): Merge conflict in src/app.js\nCONFLICT (modify/delete): old.txt deleted in HEAD and modified in feature.\nAutomatic merge failed; fix conflicts and then commit the result.\n",
    );
    need(out, ["src/app.js", "old.txt", "modify/delete"]);
  });
  const graph = "m1m1 a2a2 b2b2 | HEAD -> main | Merge\na2a2 a1a1 | | Main work\nb2b2 a1a1 | feature | Side\na1a1 | | Start";
  it("git-merge-base-calculator", async () => {
    const out = await output("git-merge-base-calculator", { a: "a2a2", b: "feature" }, graph);
    expect(out).toMatch(/a1a1/);
    expect(out, out).not.toMatch(/merge base[^\n]*(a2a2|b2b2)/i);
  });
  it("git-merge-history-analyzer", async () => {
    need(await output("git-merge-history-analyzer", {}, graph), ["m1m1", "Merge"]);
  });
  it("git-merge-preview-tool", async () => {
    const script =
      "write a.txt base\ngit add .\ngit commit -m base\ngit switch -c feature\nwrite b.txt f\ngit add .\ngit commit -m feat\ngit switch main\nwrite c.txt m\ngit add .\ngit commit -m mainwork";
    need(await output("git-merge-preview-tool", { source: "feature", mode: "ff-only" }, script), ["Not possible to fast-forward"]);
    need(await output("git-merge-preview-tool", { source: "feature", mode: "no-ff" }, script), [
      "Merge branch 'feature'",
      "Outcome: merged",
      "(HEAD -> main) Merge branch 'feature'",
    ]);
  });
  it("git-merge-compatibility-checker", async () => {
    const out = await output(
      "git-merge-compatibility-checker",
      {},
      "=== OURS ===\nM\tsrc/app.js\nD\told.txt\nA\tonly-ours\n=== THEIRS ===\nM\tsrc/app.js\nM\told.txt\nA\tonly-theirs\n",
    );
    need(out, ["src/app.js", "old.txt"]);
  });

  const CONFIG =
    '[user]\n\tname = Sok Dara\n[core]\n\tautocrlf = input\n\teditor = code --wait\n[alias]\n\tst = status -sb\n[remote "origin"]\n\turl = https://dara:hunter2secret@h.test/r.git\n';
  const gitList = (content: string) =>
    execFileSync("git", ["config", "-f", file("cfg", content), "--list"], { encoding: "utf8", env })
      .trim()
      .split("\n");

  it("git-config-parser", async () => {
    const out = await output("git-config-parser", { format: "list" }, CONFIG);
    const want = gitList(CONFIG).filter((l) => !l.startsWith("remote.origin.url"));
    expect(
      want.filter((l) => !out.split("\n").includes(l)),
      out,
    ).toEqual([]);
    expect(out).not.toContain("hunter2secret");
  });
  it("git-config-editor", async () => {
    const out = await output(
      "git-config-editor",
      { set: "user.email=d@x.test\ncore.autocrlf=true", unset: "alias.st" },
      "[user]\n\tname = Sok Dara\n[core]\n\tautocrlf = input\n[alias]\n\tst = status\n",
    );
    expect(gitList(out.slice(out.indexOf("[")))).toEqual(["user.name=Sok Dara", "user.email=d@x.test", "core.autocrlf=true"]);
  });
  it("git-config-formatter", async () => {
    const messy = "[user]\n name=Sok Dara\n[core]\n      editor   =   code --wait\n[user]\n email = d@x.test\n";
    const out = await output("git-config-formatter", {}, messy);
    expect(gitList(out).sort()).toEqual(gitList(messy).sort());
    expect(out).toContain("\tname = Sok Dara");
  });
  it("git-config-validator", async () => {
    const bad = "[core]\n\tautocrlf = maybe\n[user\n\tname = x\n";
    expect(() => gitList(bad)).toThrow();
    need(await output("git-config-validator", {}, bad), ["line 3"]);
  });
  it("git-config-comparison", async () => {
    need(
      await output(
        "git-config-comparison",
        {},
        "=== A ===\n[user]\n\tname = A\n[core]\n\teditor = vim\n=== B ===\n[user]\n\tname = B\n[pull]\n\trebase = true\n",
      ),
      ["user.name", "core.editor", "pull.rebase"],
    );
  });
  it("git-config-merger", async () => {
    const out = await output(
      "git-config-merger",
      {},
      "=== global ===\n[user]\n\tname = A\n\temail = a@x.test\n=== local ===\n[user]\n\temail = w@x.test\n",
    );
    const list = gitList(out.slice(out.indexOf("[")));
    expect(list).toContain("user.name=A");
    expect(list.filter((l) => l.startsWith("user.email=")).at(-1)).toBe("user.email=w@x.test");
  });
  it("git-alias-manager", async () => {
    const out = await output(
      "git-alias-manager",
      { add: "co=checkout", remove: "st" },
      "[alias]\n\tst = status -sb\n\tlg = log --oneline\n",
    );
    expect(gitList(out.slice(out.indexOf("[alias]")))).toEqual(["alias.lg=log --oneline", "alias.co=checkout"]);
  });

  it("git-ssh-key-fingerprint-calculator", async () => {
    const key = join(dir, "k");
    execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", "d@laptop", "-f", key]);
    const pub = execFileSync("cat", [`${key}.pub`], { encoding: "utf8" });
    const sha = execFileSync("ssh-keygen", ["-lf", `${key}.pub`], { encoding: "utf8" }).split(" ")[1];
    const md5 = execFileSync("ssh-keygen", ["-E", "md5", "-lf", `${key}.pub`], { encoding: "utf8" })
      .split(" ")[1]
      .replace("MD5:", "");
    const art = execFileSync("ssh-keygen", ["-lvf", `${key}.pub`], { encoding: "utf8" })
      .split("\n")
      .filter((l) => l.startsWith("|"));
    need(await output("git-ssh-key-fingerprint-calculator", { art: true }, pub), [sha, md5, ...art]);
  });
});
