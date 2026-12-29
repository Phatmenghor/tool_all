import { describe, expect, it } from "vitest";
import { khLines } from "../core/kh-lines";

const KH = /[\u1780-\u17ff]/;

describe("T24 git prose tail", () => {
  it("translates the description of '# git <cmd> (<sub>): ...' lines and keeps the command part", () => {
    const k = khLines("# git stash (push): save uncommitted changes aside");
    expect(k.startsWith("# git stash (push): ")).toBe(true);
    expect(k).toMatch(KH);
    expect(k).not.toContain("save uncommitted");
    expect(khLines("# git tag: list, create, verify or delete tags")).toMatch(KH);
  });
  it("translates Note: lines and section comments", () => {
    const k = khLines("# Note: --initial-branch needs Git 2.28+.");
    expect(k).toMatch(KH);
    expect(k).toContain("--initial-branch");
    expect(khLines("# Check the result")).toMatch(KH);
    expect(khLines("Top authors:")).toBe("អ្នកនិពន្ធកំពូល៖");
  });
  it("leaves English, commands and unknown descriptions untouched", () => {
    for (const t of ["git stash push -m x", "# git stash (push): something nobody described", "On branch main"]) expect(khLines(t)).toBe(t);
  });
});
