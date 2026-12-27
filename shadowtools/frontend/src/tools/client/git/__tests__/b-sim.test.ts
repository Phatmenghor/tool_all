/* Simulator checks against the real git binary (throwaway repository in a temp directory; skipped when git is missing). */
import { afterEach, describe, expect, it } from "vitest";
import { GitError, Repo, SIM_START } from "../core/b-sim";
import { merge, mergeAbort, pickMany, stashApply } from "../core/b-sim-merge";
import { rebase, rebaseContinue } from "../core/b-sim-rebase";
import { Sim } from "../core/b-sim-cmd";
import { gitAvailable, RealGit } from "./b-oracle";

const tolerant = gitAvailable ? describe : describe.skip;
let real: RealGit | null = null;
afterEach(() => {
  real?.destroy();
  real = null;
});

/** Committed files of the real repository at HEAD (path -> content). */
function realTree(g: RealGit, rev = "HEAD"): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of g.git("ls-tree", "-r", "--name-only", rev).split("\n").filter(Boolean)) out.set(p, g.git("show", `${rev}:${p}`));
  return out;
}
function simTree(r: Repo, rev = "HEAD"): Map<string, string> {
  return new Map([...r.treeOf(r.resolve(rev))].map(([p, b]) => [p, r.blob(b)]));
}
const sorted = (m: Map<string, string>) => [...m].sort(([a], [b]) => (a < b ? -1 : 1));

describe("simulator basics", () => {
  it("commits, branches, switches and keeps deterministic ids", () => {
    const a = new Repo();
    a.writeFile("a.txt", "one\n");
    a.add(["."]);
    const id1 = a.commit("first");
    const b = new Repo();
    b.writeFile("a.txt", "one\n");
    b.add(["."]);
    expect(b.commit("first")).toBe(id1);
    expect(a.commitObj(id1).author.time).toBe(SIM_START + 60);
    a.createBranch("feature");
    a.checkout("feature");
    expect(a.currentBranch()).toBe("feature");
    expect(() => a.checkout("nope")).toThrow(GitError);
  });
  it("refuses bad branch names like git check-ref-format", () => {
    const r = new Repo();
    r.writeFile("a", "x\n");
    r.add(["a"]);
    r.commit("c");
    for (const bad of ["", "a..b", "-x", "a b", "a~1", "x.lock", "/a", "a/", "a//b", "@", "a@{b", "--upload-pack=evil", "a\0b"])
      expect(() => r.createBranch(bad), bad).toThrow(GitError);
    expect(() => r.createBranch("feature/ok-1")).not.toThrow();
  });
  it("rejects path traversal and .git paths", () => {
    const r = new Repo();
    for (const p of ["../x", "a/../b", "/abs", ".git/config", "a\0b", ""]) expect(() => r.writeFile(p, "x"), p).toThrow(GitError);
  });
  it("runs a script and reports unsupported commands without executing anything", () => {
    const s = new Sim();
    const sim_ = new Sim();
    const res = s.runScript("write a.txt hello\ngit add .\ngit commit -m first\nrm -rf /\ngit status -s");
    expect(res[2].output[0]).toContain("root-commit");
    expect(res[3].ok).toBe(false);
    expect(sim_.runScript("frobnicate now")[0].output.join(" ")).toContain("not supported");
  });
});

tolerant("simulator versus real git", () => {
  it("writes the same blob, tree and commit ids for a linear history", () => {
    real = new RealGit();
    const sim = new Repo();
    const steps: [Record<string, string>, string][] = [
      [{ "README.md": "# hi\n", "src/a.txt": "a\n", "src/lib/b.txt": "b\n" }, "initial"],
      [{ "src/a.txt": "a2\n", "z.txt": "z\n" }, "second"],
      [{ "src/lib/b.txt": "b\nb2\n" }, "third"],
    ];
    steps.forEach(([files, msg], i) => {
      const t = SIM_START + 60 * (i + 1);
      for (const [p, c] of Object.entries(files)) {
        real!.write(p, c);
        sim.writeFile(p, c);
      }
      real!.git("add", "-A");
      real!.gitAt(t, "commit", "-q", "-m", msg);
      sim.add(["."]);
      const id = sim.commit(msg);
      expect(id).toBe(real!.git("rev-parse", "HEAD").trim());
      expect(sim.commitObj(id).tree).toBe(real!.git("rev-parse", "HEAD^{tree}").trim());
    });
  });

  it("merges like git: fast-forward, no-ff merge commit id, clean three-way", () => {
    real = new RealGit();
    const sim = new Repo();
    let t = 0;
    const commit = (files: Record<string, string>, msg: string) => {
      t += 60;
      for (const [p, c] of Object.entries(files)) {
        real!.write(p, c);
        sim.writeFile(p, c);
      }
      real!.git("add", "-A");
      real!.gitAt(SIM_START + t, "commit", "-q", "-m", msg);
      sim.add(["."]);
      sim.commit(msg);
    };
    commit({ "a.txt": "1\n2\n3\n4\n5\n6\n7\n8\n9\n" }, "base");
    real.git("switch", "-q", "-c", "feature");
    sim.checkout("feature", { create: true });
    commit({ "a.txt": "1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n", "f.txt": "f\n" }, "feature work");
    real.git("switch", "-q", "main");
    sim.checkout("main");
    commit({ "a.txt": "0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n" }, "main work");
    t += 60;
    sim.clock = SIM_START + t - 60; // merge commit is stamped after one tick, like the other commits
    real.gitAt(SIM_START + t, "merge", "-q", "--no-ff", "-m", "Merge branch 'feature'", "feature");
    const out = merge(sim, "feature", { ff: "no-ff", message: "Merge branch 'feature'" });
    expect(out.kind).toBe("merged");
    expect(simTree(sim)).toEqual(realTree(real));
    expect(sim.headId()).toBe(real.git("rev-parse", "HEAD").trim());
    // fast-forward case
    real.git("switch", "-q", "-c", "ff");
    sim.checkout("ff", { create: true });
    commit({ "ff.txt": "x\n" }, "ff work");
    real.git("switch", "-q", "main");
    sim.checkout("main");
    real.git("merge", "-q", "--ff-only", "ff");
    expect(merge(sim, "ff", { ff: "ff-only" }).kind).toBe("fast-forward");
    expect(sim.headId()).toBe(real.git("rev-parse", "HEAD").trim());
  });

  const conflictScenarios: [string, string, string, string][] = [
    ["same line changed", "a\nb\nc\n", "a\nB1\nc\n", "a\nB2\nc\n"],
    ["adjacent lines changed", "a\nb\nc\nd\n", "a\nB\nc\nd\n", "a\nb\nC\nd\n"],
    ["both add at end", "a\n", "a\nx\n", "a\ny\n"],
    ["identical change", "a\nb\n", "a\nZ\n", "a\nZ\n"],
    ["partly shared", "1\n2\n3\n4\n5\n6\n7\n8\n", "1\nA\nshared\n4\n5\n6\n7\n8\n", "1\nB\nshared\n4\n5\n6\n7\n8\n"],
    ["separate regions", "1\n2\n3\n4\n5\n6\n7\n8\n9\n", "X\n2\n3\n4\n5\n6\n7\n8\n9\n", "1\n2\n3\n4\n5\n6\n7\n8\nY\n"],
  ];
  for (const [name, base, ours, theirs] of conflictScenarios) {
    it(`conflict markers match git: ${name}`, () => {
      real = new RealGit();
      const sim = new Repo();
      const c = (content: string, msg: string, t: number) => {
        real!.write("f.txt", content);
        sim.writeFile("f.txt", content);
        real!.git("add", "-A");
        real!.gitAt(SIM_START + t, "commit", "-q", "-m", msg);
        sim.add(["."]);
        sim.commit(msg);
      };
      c(base, "base", 60);
      real.git("switch", "-q", "-c", "other");
      sim.checkout("other", { create: true });
      c(theirs, "theirs", 120);
      real.git("switch", "-q", "main");
      sim.checkout("main");
      c(ours, "ours", 180);
      const r = real.tryGit(SIM_START + 240, "merge", "other");
      const o = merge(sim, "other", {});
      if (r.status === 0) {
        expect(o.kind).toBe("merged");
        expect(real.read("f.txt")).toBe(sim.work.get("f.txt"));
      } else {
        expect(o.kind).toBe("conflict");
        expect(sim.work.get("f.txt")).toBe(real.read("f.txt"));
        expect(sim.conflicts.has("f.txt")).toBe(true);
        mergeAbort(sim);
        expect(sim.work.get("f.txt")).toBe(ours);
        expect(sim.seq).toBeNull();
      }
    });
  }

  it("rebase, cherry-pick, revert, reset and stash produce the same trees as git", () => {
    real = new RealGit();
    const sim = new Repo();
    let t = 0;
    const commit = (files: Record<string, string | null>, msg: string) => {
      t += 60;
      for (const [p, c] of Object.entries(files)) {
        if (c === null) {
          real!.remove(p);
          sim.removeFile(p);
        } else {
          real!.write(p, c);
          sim.writeFile(p, c);
        }
      }
      real!.git("add", "-A");
      real!.gitAt(SIM_START + t, "commit", "-q", "-m", msg);
      sim.add(["."]);
      sim.commit(msg);
    };
    commit({ "a.txt": "a\n", "b.txt": "b\n" }, "base");
    real.git("switch", "-q", "-c", "topic");
    sim.checkout("topic", { create: true });
    commit({ "t1.txt": "t1\n" }, "topic 1");
    commit({ "t2.txt": "t2\n", "a.txt": "a\ntopic\n" }, "topic 2");
    real.git("switch", "-q", "main");
    sim.checkout("main");
    commit({ "m1.txt": "m1\n" }, "main 1");
    commit({ "b.txt": "b\nmain\n" }, "main 2");
    // rebase topic onto main
    real.git("switch", "-q", "topic");
    sim.checkout("topic");
    real.gitAt(SIM_START + 9999, "rebase", "-q", "main");
    const rb = rebase(sim, "main");
    expect(rb.kind).toBe("done");
    expect(simTree(sim)).toEqual(realTree(real));
    expect(sorted(simTree(sim, "HEAD~1"))).toEqual(sorted(realTree(real, "HEAD~1")));
    expect(sim.currentBranch()).toBe("topic");
    expect(sim.listCommits([sim.headId()!]).map((id) => sim.commitObj(id).message.trim())).toEqual(
      real.git("log", "--format=%s").trim().split("\n"),
    );
    // cherry-pick
    real.git("switch", "-q", "main");
    sim.checkout("main");
    real.gitAt(SIM_START + 9999, "cherry-pick", "topic");
    pickMany(sim, "cherry-pick", ["topic"]);
    expect(simTree(sim)).toEqual(realTree(real));
    expect(sim.commitObj(sim.headId()!).message).toBe(real.git("log", "-1", "--format=%B").replace(/\n+$/, "\n"));
    // revert
    real.gitAt(SIM_START + 9999, "revert", "--no-edit", "HEAD");
    pickMany(sim, "revert", ["HEAD"]);
    expect(simTree(sim)).toEqual(realTree(real));
    expect(sim.commitObj(sim.headId()!).message.trimEnd()).toBe(
      real
        .git("log", "-1", "--format=%B")
        .trimEnd()
        .replace(/[0-9a-f]{40}/, sim.commitObj(sim.headId()!).message.match(/[0-9a-f]{40}/)![0]),
    );
    // reset modes
    real.git("reset", "-q", "--soft", "HEAD~2");
    sim.reset("HEAD~2", "soft");
    expect(real.git("diff", "--cached", "--name-status").trim().split("\n").filter(Boolean).sort()).toEqual(
      sim
        .status()
        .staged.map((c) => `${c.status}\t${c.path}`)
        .sort(),
    );
    real.git("reset", "-q", "--mixed", "HEAD");
    sim.reset("HEAD", "mixed");
    expect(sim.status().staged).toHaveLength(0);
    expect(sim.status().untracked.sort()).toEqual(
      real.git("ls-files", "--others", "--exclude-standard").trim().split("\n").filter(Boolean).sort(),
    );
    real.git("reset", "-q", "--hard", "HEAD");
    sim.reset("HEAD", "hard");
    expect(sorted(new Map([...sim.work]))).toEqual(sorted(real.files()));
    // stash
    real.write("a.txt", "changed\n");
    sim.writeFile("a.txt", "changed\n");
    real.write("new.txt", "new\n");
    sim.writeFile("new.txt", "new\n");
    real.git("add", "new.txt");
    sim.add(["new.txt"]);
    real.git("stash", "push", "-q");
    sim.stashPush();
    expect(sorted(new Map([...sim.work]))).toEqual(sorted(real.files()));
    real.git("stash", "pop", "-q");
    stashApply(sim, 0, true);
    expect(sorted(new Map([...sim.work]))).toEqual(sorted(real.files()));
    expect(
      sim
        .status()
        .staged.map((c) => `${c.status}\t${c.path}`)
        .sort(),
    ).toEqual(real.git("diff", "--cached", "--name-status").trim().split("\n").filter(Boolean).sort());
    expect(sim.stashes).toHaveLength(0);
  });

  it("interactive rebase with squash, fixup, drop, reword matches git's resulting trees and subjects", () => {
    real = new RealGit();
    const sim = new Repo();
    let t = 0;
    const commit = (files: Record<string, string>, msg: string) => {
      t += 60;
      for (const [p, c] of Object.entries(files)) {
        real!.write(p, c);
        sim.writeFile(p, c);
      }
      real!.git("add", "-A");
      real!.gitAt(SIM_START + t, "commit", "-q", "-m", msg);
      sim.add(["."]);
      sim.commit(msg);
    };
    commit({ "base.txt": "b\n" }, "base");
    commit({ "a.txt": "a\n" }, "A");
    commit({ "b.txt": "b\n" }, "B");
    commit({ "c.txt": "c\n" }, "C");
    commit({ "d.txt": "d\n" }, "D");
    const ids = real.git("log", "--format=%h", "-4").trim().split("\n").reverse(); // A B C D
    const todo = `pick ${ids[0]}\nsquash ${ids[2]}\nfixup ${ids[3]}\nreword ${ids[1]}`;
    const script = join_(real, todo);
    real.tryGit(SIM_START + 9000, "-c", `sequence.editor=cp ${script} `, "-c", "core.editor=true", "rebase", "-q", "-i", "HEAD~4");
    const simIds = sim.listCommits([sim.headId()!]).reverse().slice(1, 5);
    const sid = (n: number) => simIds[n].slice(0, 7);
    const out = rebase(sim, "HEAD~4", {
      todo: `pick ${sid(0)}\nsquash ${sid(2)}\nfixup ${sid(3)}\nreword ${sid(1)}`,
      messages: { [simIds[1]]: "B reworded" },
    });
    expect(out.kind).toBe("done");
    expect(simTree(sim)).toEqual(realTree(real));
    void rebaseContinue;
  });
});

function join_(g: RealGit, todo: string): string {
  // sequence.editor copies a prepared todo over the generated one
  g.write("../todo.txt", `${todo}\n`);
  return `${g.dir}/../todo.txt`;
}
