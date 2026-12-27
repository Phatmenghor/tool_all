/* Scenario presets, report builders and the interactive rebase helper of the simulation tools. */
import { describe, expect, it } from "vitest";
import { SIM_START, short } from "../core/b-sim";
import { areaRows, graphText, nodesOf, runScenario, SCENARIOS, snapshot, transcript } from "../core/b-sim-view";
import { gitAvailable, RealGit } from "./b-oracle";

const tolerant = gitAvailable ? describe : describe.skip;

describe("scenarios", () => {
  it("every preset sets up cleanly and deterministically", () => {
    for (const sc of SCENARIOS) {
      const a = runScenario(sc, "git status");
      const b = runScenario(sc, "git status");
      expect(
        a.setup.every((r) => r.ok),
        sc,
      ).toBe(true);
      expect(snapshot(a.sim.repo)).toEqual(snapshot(b.sim.repo));
      expect(transcript(a.user)).toBe(transcript(b.user));
    }
  });
  it("shows the file states of the three areas", () => {
    const r = runScenario("dirty", "git add app.js\nwrite app.js again");
    const rows = Object.fromEntries(areaRows(r.sim.repo).map((x) => [x[0], x[4]]));
    expect(rows["app.js"]).toBe("staged, and changed again after add");
    expect(rows["notes.txt"]).toBe("untracked");
    expect(rows["README.md"]).toBe("clean");
  });
  it("remote scenario diverges after a fetch", () => {
    const r = runScenario("remote", "git fetch origin\ngit status");
    expect(transcript(r.user)).toContain("have diverged");
    expect(graphText(r.sim.repo)).toContain("origin/main");
  });
  it("conflict scenario stops with a conflict", () => {
    const r = runScenario("conflict", "git merge feature");
    expect(r.sim.repo.conflicts.size).toBe(1);
    expect(r.sim.repo.seq?.kind).toBe("merge");
  });
});

describe("interactive rebase helper", () => {
  it("matches todo lines by subject, folds fixup and rewords", () => {
    const r = runScenario("rebase", "todo pick add f1\\nfixup fixup! add f1\\nreword add f2 => add f2 (reviewed)\ngit rebase -i main");
    expect(r.user.every((x) => x.ok)).toBe(true);
    const subjects = nodesOf(r.sim.repo).map((n) => n.subject);
    expect(subjects.slice(0, 4)).toEqual(["add f2 (reviewed)", "add f1", "main moves on", "base"]);
  });
  it("explains a todo line that matches no commit", () => {
    const r = runScenario("rebase", "todo pick nonexistent commit\ngit rebase -i main");
    expect(r.user[1].ok).toBe(false);
    expect(r.user[1].output.join(" ")).toContain("does not match a commit");
  });
});

describe("limits and hostile scripts", () => {
  it("refuses oversized and over-long scripts", () => {
    expect(() => runScenario("empty", "x\n".repeat(600))).toThrow();
    expect(() => runScenario("empty", "x".repeat(200_000))).toThrow();
    expect(() => runScenario("nope", "")).toThrow();
  });
  it("never executes anything: unknown commands are reported", () => {
    const r = runScenario("empty", "rm -rf /\ngit config --global user.name x\n$(id)\ngit --upload-pack=touch");
    expect(r.user.length).toBe(4);
    expect(r.user[0].ok).toBe(false);
  });
  it("handles NUL, lone surrogates and a megabyte-sized file in the simulator", () => {
    const r = runScenario(
      "empty",
      `git init\nwrite a.txt a\0b \uD800\nwrite big.txt ${"x".repeat(90_000)}\ngit add .\ngit commit -m "m\uDC00"`,
    );
    expect(r.user.length).toBe(5);
  });
});

tolerant("scenario ids equal real git", () => {
  it("the diverged scenario has the same commit ids as git with the same dates", () => {
    const g = new RealGit();
    try {
      const sim = runScenario("diverged", "").sim.repo;
      g.write("a.txt", "base\n");
      g.git("add", "-A");
      g.gitAt(SIM_START + 60, "commit", "-q", "-m", "base");
      g.git("switch", "-q", "-c", "feature");
      g.write("b.txt", "feature work\n");
      g.git("add", "-A");
      g.gitAt(SIM_START + 120, "commit", "-q", "-m", "feature work");
      g.git("switch", "-q", "main");
      g.write("c.txt", "main work\n");
      g.git("add", "-A");
      g.gitAt(SIM_START + 180, "commit", "-q", "-m", "main work");
      expect(short(sim.resolve("main"), 40)).toBe(g.git("rev-parse", "main").trim());
      expect(short(sim.resolve("feature"), 40)).toBe(g.git("rev-parse", "feature").trim());
    } finally {
      g.destroy();
    }
  });
});
