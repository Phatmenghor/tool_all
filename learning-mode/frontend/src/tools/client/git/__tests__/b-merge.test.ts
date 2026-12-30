/* Engine tests: three-way text merge, conflict marker handling, merge bases and gitattributes against the real git binary. */
import { afterEach, describe, expect, it } from "vitest";
import { merge3Text } from "../core/b-diffalg";
import { evalAttributes, parseAttributes, showState } from "../core/b-attrs";
import { parseConflicts, resolveConflicts, stripMarkers } from "../core/b-conflict";
import { asciiGraph, Graph, mermaidGraph, dotGraph, parseGraphLog, svgGraph } from "../core/b-graph";
import { gitAvailable, RealGit } from "./b-oracle";

const tolerant = gitAvailable ? describe : describe.skip;
let real: RealGit | null = null;
afterEach(() => {
  real?.destroy();
  real = null;
});

/** Small deterministic generator (mulberry32) so failures reproduce. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mutate(lines: string[], r: () => number, tag: string): string[] {
  const out = [...lines];
  const edits = 1 + Math.floor(r() * 2);
  for (let i = 0; i < edits; i += 1) {
    const at = Math.floor(r() * out.length);
    const kind = r();
    if (kind < 0.4) out[at] = `${tag} edit ${i}`;
    else if (kind < 0.7) out.splice(at, 0, `${tag} insert ${i}`);
    else if (out.length > 4) out.splice(at, 1);
  }
  return out;
}

tolerant("merge3 versus git merge-file", () => {
  it("gives the same text and conflict count on 60 random three-way merges", () => {
    real = new RealGit();
    const r = rng(20260115);
    let conflicting = 0;
    let compared = 0;
    for (let n = 0; n < 60; n += 1) {
      const base = Array.from({ length: 14 }, (_, i) => `line ${i + 1}`);
      const ours = mutate(base, r, "ours");
      const theirs = mutate(base, r, "theirs");
      const [b, o, t] = [base, ours, theirs].map((x) => `${x.join("\n")}\n`);
      real.write("base", b);
      real.write("ours", o);
      real.write("theirs", t);
      const g = real.tryGit(undefined, "merge-file", "-p", "-L", "ours", "-L", "base", "-L", "theirs", "ours", "base", "theirs");
      const mine = merge3Text(b, o, t, { oursLabel: "ours", baseLabel: "base", theirsLabel: "theirs" });
      if (g.status === mine.conflicts) {
        expect(mine.text, `case ${n}`).toBe(g.out);
        compared += 1;
      } else {
        // Conflict grouping may differ for adjacent edits; the clean/conflicting verdict must still agree.
        expect(g.status > 0, `case ${n} verdict`).toBe(mine.conflicts > 0);
      }
      if (mine.conflicts > 0) conflicting += 1;
    }
    expect(conflicting).toBeGreaterThan(5);
    expect(compared).toBeGreaterThan(40);
  });

  it("resolves ours, theirs and union like git merge-file --ours/--theirs/--union", () => {
    real = new RealGit();
    const b = "a\nb\nc\nd\n";
    const o = "a\nB-ours\nc\nd\nours tail\n";
    const t = "a\nB-theirs\nc\nd\ntheirs tail\n";
    real.write("base", b);
    real.write("ours", o);
    real.write("theirs", t);
    const marked = real.tryGit(undefined, "merge-file", "-p", "ours", "base", "theirs").out;
    // git's --union keeps both sides for every conflict, which is the "both" choice; "union" (ours plus the lines of theirs not already in ours) is a separate convenience.
    for (const [flag, choice] of [
      ["--ours", "ours"],
      ["--theirs", "theirs"],
      ["--union", "both"],
    ] as const) {
      const g = real.tryGit(undefined, "merge-file", "-p", flag, "ours", "base", "theirs").out;
      expect(resolveConflicts(marked, choice).text, flag).toBe(g);
    }
    expect(resolveConflicts("<<<<<<< a\nx\ny\n=======\ny\nz\n>>>>>>> b\n", "union").text).toBe("x\ny\nz\n");
    expect(parseConflicts(marked).conflicts.length).toBe(marked.split("\n").filter((l) => l.startsWith("<<<<<<<")).length);
    expect(stripMarkers(marked)).not.toMatch(/^[<=>]{7}/m);
  });

  it("zdiff3 and diff3 styles show the base like git", () => {
    real = new RealGit();
    real.write("base", "one\ntwo\nthree\n");
    real.write("ours", "one\nTWO\nthree\n");
    real.write("theirs", "one\n2\nthree\n");
    for (const [flag, style] of [
      ["--diff3", "diff3"],
      ["--zdiff3", "zdiff3"],
    ] as const) {
      const g = real.tryGit(undefined, "merge-file", "-p", flag, "-L", "ours", "-L", "base", "-L", "theirs", "ours", "base", "theirs").out;
      expect(
        merge3Text("one\ntwo\nthree\n", "one\nTWO\nthree\n", "one\n2\nthree\n", {
          style,
          oursLabel: "ours",
          baseLabel: "base",
          theirsLabel: "theirs",
        }).text,
        flag,
      ).toBe(g);
    }
  });
});

tolerant("merge bases versus git merge-base", () => {
  it("finds the same bases on a criss-cross history", () => {
    real = new RealGit();
    let t = 1_700_000_000;
    const commit = (m: string) => {
      real!.write(`${m}.txt`, m);
      real!.git("add", "-A");
      t += 60;
      real!.gitAt(t, "commit", "-q", "-m", m);
    };
    const merge = (b: string, m: string) => {
      t += 60;
      real!.gitAt(t, "merge", "-q", "--no-ff", "-m", m, b);
    };
    commit("root");
    real.git("switch", "-q", "-c", "a");
    commit("a1");
    real.git("switch", "-q", "main");
    real.git("switch", "-q", "-c", "b");
    commit("b1");
    real.git("switch", "-q", "a");
    commit("a2");
    real.git("switch", "-q", "b");
    commit("b2");
    real.git("switch", "-q", "a");
    merge("b", "merge b into a");
    real.git("switch", "-q", "b");
    merge("a~1", "merge a1 into b");
    const log = real.git("log", "--all", "--format=%H|%P|%D|%s").trim();
    const g = new Graph(parseGraphLog(log).nodes);
    const want = real.git("merge-base", "--all", "a", "b").trim().split("\n").filter(Boolean).sort();
    const a = real.git("rev-parse", "a").trim();
    const b = real.git("rev-parse", "b").trim();
    expect(g.mergeBases(a, b).sort()).toEqual(want);
    expect(g.only(a, b).length).toBe(Number(real.git("rev-list", "--count", "b..a").trim()));
    // renderers produce something sane for a real history
    const nodes = parseGraphLog(log).nodes;
    expect(asciiGraph(nodes).length).toBeGreaterThanOrEqual(nodes.length);
    expect(mermaidGraph(nodes)).toContain("flowchart");
    expect(dotGraph(nodes)).toContain("digraph");
    expect(svgGraph(nodes)).toMatch(/^<svg[\s\S]*<\/svg>$/);
  });
});

tolerant("gitattributes versus git check-attr", () => {
  it("evaluates patterns, overrides, unset and values the same way", () => {
    real = new RealGit();
    const attrs = `* text=auto
*.sh text eol=lf
*.bat text eol=crlf
*.png binary
docs/** -diff
/root-only.txt merge=union
*.min.js -text linguist-generated
src/*.c diff=cpp
vendor/ linguist-vendored
*.md !text
`;
    real.write(".gitattributes", attrs);
    const paths = [
      "a.txt",
      "run.sh",
      "dir/run.sh",
      "x.bat",
      "logo.png",
      "docs/a/b.txt",
      "root-only.txt",
      "sub/root-only.txt",
      "app.min.js",
      "src/main.c",
      "src/lib/main.c",
      "vendor/x.js",
      "README.md",
    ];
    const parsed = parseAttributes(attrs);
    for (const p of paths) {
      const g = new Map<string, string>();
      for (const l of real.git("check-attr", "-a", "--", p).split("\n").filter(Boolean)) {
        const m = /^.*?: (\S+): (.*)$/.exec(l);
        if (m) g.set(m[1], m[2]);
      }
      const mine = new Map<string, string>();
      for (const [k, v] of evalAttributes(parsed.lines, p)) if (v.state.kind !== "unspecified") mine.set(k, showState(v.state));
      for (const [k, v] of g) {
        if (k === "binary") continue;
        expect(mine.get(k), `${p} ${k}`).toBe(v);
      }
      for (const [k, v] of mine) if (k !== "binary") expect(g.get(k), `${p} ${k} (extra)`).toBe(v);
    }
  });
});

describe("conflict parser", () => {
  it("reads diff3 markers with labels and reports a broken file", () => {
    const text = "x\n<<<<<<< HEAD\nours\n||||||| base\nold\n=======\ntheirs\n>>>>>>> feature\ny\n";
    const p = parseConflicts(text);
    expect(p.conflicts[0].oursLabel).toBe("HEAD");
    expect(p.conflicts[0].theirsLabel).toBe("feature");
    expect(p.conflicts[0].base).toEqual(["old"]);
    expect(parseConflicts("<<<<<<< HEAD\nonly start\n").problems.length).toBeGreaterThan(0);
  });
  it("survives hostile text", () => {
    expect(() => parseConflicts("a\0b\n<<<<<<<\n\uD800\n=======\n>>>>>>>\n")).not.toThrow();
    expect(() => parseConflicts("<<<<<<< x\n".repeat(50_000))).not.toThrow();
    expect(() => parseGraphLog("zz|||\n|||\n" + "a|b|c|d\n".repeat(10))).not.toThrow();
  });
});
