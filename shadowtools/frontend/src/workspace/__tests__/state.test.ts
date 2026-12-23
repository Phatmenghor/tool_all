import { describe, expect, it } from "vitest";
import reducer, {
  HISTORY_LIMIT,
  HISTORY_PER_TOOL,
  initialWorkspaceState,
  workspaceActions as a,
  clampSplit,
} from "../state/workspace-slice";

const run = (...actions: Parameters<typeof reducer>[1][]) => actions.reduce((s, act) => reducer(s, act), initialWorkspaceState);
const entry = (slug: string, n: number) => ({ id: `${slug}${n}`, slug, name: slug, at: n, preview: `p${n}`, input: `i${n}`, size: 1 });

describe("workspace slice", () => {
  it("remembers options and layout per tool, clamping the split", () => {
    const s = run(
      a.hydrate(null),
      a.saveOptions({ slug: "t", values: { kind: "type" } }),
      a.setLayout({ slug: "t", patch: { split: 5, stacked: true } }),
    );
    expect(s.options.t).toEqual({ kind: "type" });
    expect(s.layouts.t).toMatchObject({ split: 20, stacked: true, focus: false });
    expect(clampSplit(95)).toBe(80);
  });
  it("forgets everything when remembering is switched off", () => {
    const s = run(a.saveOptions({ slug: "t", values: { a: 1 } }), a.setRemember(false), a.saveOptions({ slug: "u", values: { a: 1 } }));
    expect(s.options).toEqual({});
  });
  it("keeps the most recent tools first without duplicates", () => {
    const s = run(
      a.toolOpened({ slug: "a", name: "A", at: 1 }),
      a.toolOpened({ slug: "b", name: "B", at: 2 }),
      a.toolOpened({ slug: "a", name: "A", at: 3 }),
    );
    expect(s.recent.map((r) => r.slug)).toEqual(["a", "b"]);
  });
  it("caps history per tool and overall, skips exact repeats, and can clear", () => {
    let s = run(...Array.from({ length: HISTORY_PER_TOOL + 3 }, (_, i) => a.addHistory(entry("x", i))));
    expect(s.history.filter((h) => h.slug === "x")).toHaveLength(HISTORY_PER_TOOL);
    s = reducer(s, a.addHistory(entry("x", HISTORY_PER_TOOL + 2)));
    expect(s.history.filter((h) => h.slug === "x")).toHaveLength(HISTORY_PER_TOOL);
    s = run(...Array.from({ length: HISTORY_LIMIT + 10 }, (_, i) => a.addHistory(entry(`t${i}`, i))));
    expect(s.history).toHaveLength(HISTORY_LIMIT);
    expect(reducer(s, a.clearHistory(undefined)).history).toHaveLength(0);
    expect(reducer(s, a.clearHistory("t39")).history.some((h) => h.slug === "t39")).toBe(false);
  });
  it("does not keep a big input in history", () => {
    const s = run(a.addHistory({ ...entry("x", 1), input: "z".repeat(30_000) }));
    expect(s.history[0].input).toBeUndefined();
  });
});
