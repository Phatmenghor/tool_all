/* Shared helpers of the commit tools (agent A): quoting, message splitting, footers. */
import { gitLine, type Shell } from "../core/git-cli";
import { fail, line, need, ta } from "../core/git-common";
import { DEFAULT_TYPES, type Footer } from "../core/conventional";

export const R = ["git-commit", "conventional-commits", "git-cli"];
export const SH = (o: { choice: <T extends string>(n: string, c: readonly T[], d: T) => T }): Shell =>
  o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
export const TYPES = DEFAULT_TYPES as readonly string[];
export const g = (sh: Shell, ...a: string[]): string => gitLine(a, sh);
export const oneLine = (o: Parameters<typeof line>[0], k: string, d = "", req = false): string => {
  const v = line(o, k, d, req);
  if (/[\r\n]/.test(v)) fail("aBadValue", { name: k });
  return v;
};
/** The `git commit -m` command for a message: each paragraph becomes one -m. */
export const commitCmd = (msg: string, sh: Shell, extra: string[] = []): string =>
  g(sh, "commit", ...extra, ...msg.split(/\n{2,}/).flatMap((p) => ["--message", p]));
/** Splits pasted text into several messages on a line holding only ---. */
export const messages = (text: string): string[] =>
  need(text)
    .split(/^---\s*$/m)
    .map((m) => m.replace(/^\n+|\n+$/g, ""))
    .filter(Boolean);

export const FOOT_OPTS = [
  ta(
    "footers",
    "Footers or trailers, one per line, for example Closes #12 or Reviewed-by: Ada <ada@example.com>.",
    "footer ឬ trailer មួយក្នុងមួយបន្ទាត់ ឧទាហរណ៍ Closes #12 ឬ Reviewed-by: Ada <ada@example.com>។",
  ),
];
export function footerList(raw: string): Footer[] {
  return raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = /^([A-Za-z][A-Za-z0-9-]*|BREAKING CHANGE)(?:: | #)(.*)$/.exec(l);
      if (!m) fail("aBadValue", { name: "footers" });
      return { token: m[1], value: m[2], sep: l.startsWith(`${m[1]} #`) ? " #" : ":" } as Footer;
    });
}

/** Wraps paragraphs at a width without splitting words; lists and indented lines are kept. */
export function wrapText(text: string, width: number): string {
  return text
    .split(/\n{2,}/)
    .map((p) =>
      /^\s*([-*]|\d+\.)\s|^\s{2,}/m.test(p)
        ? p
        : p
            .split("\n")
            .join(" ")
            .replace(/\s+/g, " ")
            .trim()
            .replace(new RegExp(`(.{1,${width}})(?:\\s+|$)`, "g"), "$1\n")
            .trimEnd(),
    )
    .filter(Boolean)
    .join("\n\n");
}
