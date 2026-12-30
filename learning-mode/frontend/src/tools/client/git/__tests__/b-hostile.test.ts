/* Hostile input against every agent B tool: NUL bytes, lone surrogates, megabyte input and option-injection strings must never crash, hang or run anything. */
import { describe, expect, it } from "vitest";
import { toEngine, type GitTool } from "../core/spec";
import { TextOut, FileOut } from "@/tools/client/shared/report";
import { tokenize } from "../core/git-cli";
import { GIT_GROUPS } from "../groups";
import { authTools } from "../tools/auth";
import { configTools } from "../tools/config";
import { diffTools } from "../tools/diff";
import { gitignoreTools } from "../tools/gitignore";
import { mergeTools } from "../tools/merge";
import { rebaseTools } from "../tools/rebase";
import { recoveryTools } from "../tools/recovery";
import { simulationTools } from "../tools/simulation";

const ALL: Record<string, GitTool> = {
  ...diffTools,
  ...mergeTools,
  ...rebaseTools,
  ...recoveryTools,
  ...gitignoreTools,
  ...configTools,
  ...authTools,
  ...simulationTools,
};
const B_GROUPS = [
  "git-diff-and-patch-tools",
  "git-merge-and-conflict-tools",
  "git-rebase-and-history-tools",
  "git-reset-revert-and-recovery",
  "gitignore-and-file-tracking-tools",
  "git-configuration-tools",
  "git-authentication-and-ssh-tools",
  "git-visualization-and-simulation",
];
const only = (process.env.B_ONLY ?? "").split(",").filter(Boolean);
const registered = GIT_GROUPS.filter(
  (g) => B_GROUPS.includes(g.slug) && (only.length === 0 || only.some((p) => g.slug.includes(p))),
).flatMap((g) => g.tools.map(([s]) => s));
const allRegistered = GIT_GROUPS.filter((g) => B_GROUPS.includes(g.slug)).flatMap((g) => g.tools.map(([s]) => s));
const slugs = registered.filter((s) => ALL[s]);

const INJECT = "--upload-pack=touch /tmp/pwned; $(id) `id` | rm -rf / && ../../etc/passwd";
const HOSTILE: [string, string][] = [
  ["NUL", "a\0b\0c"],
  ["lone surrogate", "x\uD800y\uDC00z"],
  ["option injection", INJECT],
  ["huge", "line of text that repeats\n".repeat(60_000)],
  ["huge single line", "x".repeat(1_500_000)],
];

async function exec(t: GitTool, text: string, options: Record<string, unknown>): Promise<string | Error> {
  try {
    const r = await toEngine(t)({ text, options: { ...options, input: text } });
    if (r instanceof TextOut) return r.text;
    if (r instanceof FileOut) return String(r.filename);
    return JSON.stringify(r);
  } catch (e) {
    return e instanceof Error ? e : new Error(String(e));
  }
}

describe("registry", () => {
  it("every agent B slug of the manifest has an implementation, and none is invented", () => {
    const missing = allRegistered.filter((s) => !ALL[s]);
    // ssh-public-key-viewer is a reused link of the manifest, not an agent B tool.
    expect(missing.filter((s) => s !== "ssh-public-key-viewer")).toEqual([]);
    expect(Object.keys(ALL).filter((s) => !allRegistered.includes(s))).toEqual([]);
  });
});

describe("hostile input", () => {
  for (const slug of slugs) {
    it(`${slug} survives hostile text, options and sizes`, async () => {
      const t = ALL[slug];
      const textOptions = t.options.filter((o) => o.type === "text" || o.type === "textarea").map((o) => o.name);
      for (const [label, text] of HOSTILE) {
        const withOpts: Record<string, unknown> = {};
        if (label === "option injection" || label === "NUL" || label === "lone surrogate") for (const n of textOptions) withOpts[n] = text;
        const r = await exec(t, text, withOpts);
        if (r instanceof Error) {
          expect(r.name, `${label}: ${r.message.slice(0, 120)}`).not.toMatch(/^(TypeError|RangeError|ReferenceError|SyntaxError)$/);
        } else if (label === "option injection" && !t.options.some((o) => o.name === "input") && !/^(gitignore-|git-exclude-)/.test(slug)) {
          // Tools that echo a file the user pasted (editors, formatters, ignore templates) legitimately repeat their input; command generators must not.
          // Never emitted as an unquoted line of its own (a command line must not start with the injected option).
          expect(r.split("\n").some((l) => l.trim().startsWith("--upload-pack"))).toBe(false);
        }
      }
    }, 60_000);
  }
});

const simulationSlugs = new Set(Object.keys(simulationTools));
describe("shell injection through options", () => {
  const PAYLOADS = [
    "x;touch /tmp/pwn;y",
    "x' ; touch /tmp/pwn ; '",
    'x" ; touch /tmp/pwn ; "',
    "x\nsshCommand = evil",
    "x`touch /tmp/pwn`",
    "x && touch /tmp/pwn",
    "x > /tmp/pwn",
  ];
  const generators = slugs.filter(
    (s) => !ALL[s].options.some((o) => o.name === "input") && !/^(gitignore-|git-exclude-)/.test(s) && !simulationSlugs.has(s),
  );
  it("a command line never gains an operator from an option value", async () => {
    const bad: string[] = [];
    for (const slug of generators) {
      const t = ALL[slug];
      const names = t.options.filter((o) => o.type === "text" || o.type === "textarea").map((o) => o.name);
      for (const p of PAYLOADS) {
        const opts: Record<string, unknown> = {};
        for (const n of names) opts[n] = p;
        const r = await exec(t, "", opts);
        if (r instanceof Error) continue;
        for (const raw of r.split("\n")) {
          const line = raw.trim();
          if (
            !line ||
            /^(#|REM |\[|\$ |==|=>|-|\+|~)/.test(line) ||
            (/^[A-Za-z .,:;()'"\/-]+$/.test(line) && !/^(git|ssh|chmod|cat|printf|echo)\b/.test(line))
          )
            continue;
          if (/sshCommand\s*=\s*evil/.test(line) && !line.startsWith("git ") && !line.startsWith("sshCommand = evil"))
            bad.push(`${slug}: config injection: ${line.slice(0, 100)}`);
          if (/^(git |ssh-add|chmod|cat |printf)/.test(line)) {
            const tk = tokenize(line, "bash");
            const ops = tk.operators.filter((x) => x !== "&&" && x !== "|");
            if (ops.length || tk.unterminated) bad.push(`${slug}: ${line.slice(0, 140)}`);
          }
        }
        if (/^\s*sshCommand\s*=\s*evil/m.test(r)) bad.push(`${slug}: a second config line was injected`);
      }
    }
    expect(bad).toEqual([]);
  }, 120_000);
});
