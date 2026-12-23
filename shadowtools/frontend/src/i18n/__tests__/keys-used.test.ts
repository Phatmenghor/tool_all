/* Guards against typos: every literal t("a.b") key written in source must exist in the English file. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MESSAGES } from "../index";

const en = MESSAGES.en;
const kh = MESSAGES.kh;

const lookup = (key: string): unknown =>
  key.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), en);

/** All non-test source files under a folder. */
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : sources(p);
    return /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
  });
}

describe("translation keys used in source", () => {
  it("all exist in en.json", () => {
    const missing: string[] = [];
    for (const file of sources(join(process.cwd(), "src"))) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/\b(?:t|runtimeT|tError)\(\s*"([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)"/g)) {
        if (typeof lookup(m[1]) !== "string") missing.push(`${m[1]} (${file.replace(process.cwd(), "")})`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("keys stored as plain strings (preset labels, title keys) exist too", () => {
    const namespaces = ["toolAssist", "filePreview", "devSummary", "fieldLabels", "toolUi", "adminNav"].join("|");
    const keyLiteral = new RegExp(`"((?:${namespaces})(?:\\.[a-zA-Z0-9_]+)+)"`, "g");
    const missing: string[] = [];
    for (const file of sources(join(process.cwd(), "src"))) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(keyLiteral)) {
        if (typeof lookup(m[1]) !== "string") missing.push(`${m[1]} (${file.replace(process.cwd(), "")})`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("every engineErrors key exists in both languages", () => {
    const flat = (o: unknown, prefix = ""): string[] =>
      o && typeof o === "object"
        ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => flat(v, prefix ? `${prefix}.${k}` : k))
        : [prefix];
    const enKeys = flat((en as Record<string, unknown>).engineErrors, "engineErrors").sort();
    const khKeys = flat((kh as Record<string, unknown>).engineErrors, "engineErrors").sort();
    expect(enKeys.length).toBeGreaterThan(0);
    expect(khKeys).toEqual(enKeys);
  });
});
