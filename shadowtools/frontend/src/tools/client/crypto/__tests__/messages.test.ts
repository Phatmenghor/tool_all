/* Every translation key an engine can raise must resolve in English and Khmer (a miss shows the raw key to users). */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/i18n";
import { ClientToolError } from "../../shared/report";
import { ERR, fail, type ErrKey } from "../core/errors";

const has = (bundle: unknown, key: string) => typeof key.split(".").reduce<any>((o, k) => o?.[k], bundle) === "string";
const root = path.resolve(__dirname, "../..");
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "__tests__" ? [] : files(path.join(dir, e.name))) : /\.ts$/.test(e.name) ? [path.join(dir, e.name)] : [],
  );
}

describe("engine error messages", () => {
  it("static runtimeT keys exist in both languages", () => {
    const missing: string[] = [];
    for (const d of ["calculator", "units", "datetime", "encoding", "crypto", "uuid", "text"])
      for (const f of files(path.join(root, d)))
        for (const m of readFileSync(f, "utf8").matchAll(/runtimeT\(\s*"([\w.]+)"/g))
          for (const lang of ["en", "kh"] as const) if (!has(MESSAGES[lang], m[1])) missing.push(`${lang}:${m[1]}`);
    expect(missing).toEqual([]);
  });

  it("every crypto error key produces a sentence, not the key", () => {
    for (const key of Object.keys(ERR) as ErrKey[])
      for (const lang of ["en", "km"]) {
        document.documentElement.lang = lang;
        try {
          fail(key);
        } catch (e) {
          expect((e as ClientToolError).message).not.toContain("cryptoTools.");
          if (lang === "km") expect((e as ClientToolError).message).toMatch(/[ក-៿]/);
        }
      }
    document.documentElement.lang = "en";
  });
});
