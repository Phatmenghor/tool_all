/* String escapers: samples run, escape/unescape round trips per language, and shell quoting proven against a real /bin/sh. */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ClientToolError, TextOut } from "../../shared/report";
import { STRING_TOOLS } from "../tools/strings";

const run = async (slug: string, input: string, options: Record<string, unknown> = {}) => {
  const res = await STRING_TOOLS[slug].run({ text: input, options: { input, ...options } });
  expect(res).toBeInstanceOf(TextOut);
  return (res as TextOut).text;
};

const CORPUS = [
  "plain",
  'say "hi"',
  "it's",
  "back\\slash",
  "tab\there\nnew line",
  "Café ស្រូវ",
  "emoji 😀",
  "$HOME `ls` $(id) ; | & > <",
  "-rf",
  "  spaced  ",
];
const ROUND = [
  "json-string-escape-unescape",
  "javascript-string-escape-unescape",
  "java-string-escape-unescape",
  "python-string-escape-unescape",
  "c-string-escape-unescape",
  "cpp-string-escape-unescape",
  "csharp-string-escape-unescape",
  "kotlin-string-escape-unescape",
  "go-string-escape-unescape",
  "php-string-escape-unescape",
  "ruby-string-escape-unescape",
  "sql-string-escape-unescape",
  "css-escape-unescape",
  "regex-escape-unescape",
];

describe("string escapers", () => {
  it("covers 19 slugs and runs both samples of each", async () => {
    expect(Object.keys(STRING_TOOLS)).toHaveLength(19);
    for (const [slug, tool] of Object.entries(STRING_TOOLS)) {
      for (const s of tool.samples) {
        const res = await tool.run({ text: s.input ?? "", options: { input: s.input, ...(s.options ?? {}) } });
        expect(res, slug).toBeInstanceOf(TextOut);
      }
    }
  });

  it.each(ROUND)("%s round-trips a hostile corpus", async (slug) => {
    for (const text of CORPUS) {
      const escaped = await run(slug, text, { mode: "escape" });
      const back = await run(slug, escaped, { mode: "unescape" });
      expect(back, `${slug} ${JSON.stringify(text)}`).toBe(text);
    }
  });

  it("rejects bad input with ClientToolError only", async () => {
    for (const slug of Object.keys(STRING_TOOLS)) {
      for (const bad of ["\\u12", "\\x", '"unterminated', "\\u{110000}", "\u0000", "\ud800"]) {
        try {
          await run(slug, bad, { mode: "unescape" });
        } catch (e) {
          expect(e, slug).toBeInstanceOf(ClientToolError);
        }
      }
    }
  });
});

describe.skipIf(!existsSync("/bin/sh"))("shell-argument-escaper against /bin/sh", () => {
  it("round-trips arguments byte-exactly through printf", async () => {
    for (const text of [...CORPUS, "a'b'c", "''", "line1\nline2", "~ * ? [a] {x,y} #c !h"]) {
      const quoted = await run("shell-argument-escaper", text, { mode: "escape" });
      const out = execFileSync("/bin/sh", ["-c", `printf %s ${quoted}`], { encoding: "utf8" });
      expect(out, JSON.stringify(text)).toBe(text);
    }
  });
});
