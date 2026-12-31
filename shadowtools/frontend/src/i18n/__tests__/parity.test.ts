import { describe, expect, it } from "vitest";
import { MESSAGES } from "../index";

const en = MESSAGES.en;
const kh = MESSAGES.kh;

type Tree = { [k: string]: string | Tree };

function flatten(tree: Tree, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v] of Object.entries(tree)) {
    if (typeof v === "string") out[prefix + k] = v;
    else flatten(v, `${prefix}${k}.`, out);
  }
  return out;
}

const vars = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

describe("message files", () => {
  const e = flatten(en as Tree);
  const k = flatten(kh as Tree);

  it("have the same keys in English and Khmer", () => {
    expect(Object.keys(e).filter((key) => !(key in k))).toEqual([]);
    expect(Object.keys(k).filter((key) => !(key in e))).toEqual([]);
  });

  it("keep the same {{placeholders}} in both languages", () => {
    const bad = Object.keys(e).filter((key) => key in k && vars(e[key]).join() !== vars(k[key]).join());
    expect(bad).toEqual([]);
  });

  it("have no empty Khmer text", () => {
    expect(Object.keys(k).filter((key) => k[key].trim() === "")).toEqual([]);
  });
});
