/* Shared helpers of the git configuration tools (agent B): scopes, command + file snippet output, value checks. */
import { fail } from "./errors";
import { quoteValue, splitKey } from "./b-config";
import { G, line, note, se, shellOf, type Opts } from "./b-kit";

export const SCOPES = ["global", "local", "system", "worktree"] as const;
export type Scope = (typeof SCOPES)[number];
export const SCOPE_OPT = se(
  "scope",
  SCOPES,
  "global",
  "Where to store the setting: global (~/.gitconfig), local (this repository), system (all users) or worktree.",
  "កន្លែងរក្សាទុកការកំណត់៖ global (~/.gitconfig) local (repository នេះ) system (អ្នកប្រើទាំងអស់) ឬ worktree។",
);
export const SCOPE_FILE: Record<Scope, string> = {
  global: "~/.gitconfig (or ~/.config/git/config)",
  local: ".git/config",
  system: "/etc/gitconfig (Windows: Git install dir\\etc\\gitconfig)",
  worktree: ".git/config.worktree",
};

export type Pair = readonly [string, string | null];

/** A single-line, control-character-free option value. */
export const val = (o: Opts, name: string, def = ""): string => line(o, name, def);

export function scopeOf(o: Opts): Scope {
  return o.choice("scope", SCOPES, "global");
}

/** Commands + file text for a list of key/value pairs. Values are quoted for the shell and for the file. */
export function configBlock(o: Opts, entries: readonly Pair[], extra: { scope?: Scope; title?: string; check?: string[] } = {}): string {
  const scope = extra.scope ?? scopeOf(o);
  const live = entries.filter(([, v]) => v !== "");
  for (const [k] of live) if (!splitKey(k)) fail("bBadRef", { value: k.slice(0, 60) });
  const flag = `--${scope}`;
  const cmds = live.map(([k, v]) => (v === null ? G(o, "config", flag, k, "true") : G(o, "config", flag, k, v)));
  const sec = new Map<string, string[]>();
  for (const [k, v] of live) {
    const p = splitKey(k)!;
    const keyName = k.slice(k.lastIndexOf(".") + 1);
    const head = p.sub === null ? `[${p.section}]` : `[${p.section} "${p.sub.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"]`;
    sec.set(head, [...(sec.get(head) ?? []), v === null ? `\t${keyName}` : `\t${keyName} = ${quoteValue(v)}`]);
  }
  const file = [...sec].map(([h, l]) => [h, ...l].join("\n")).join("\n");
  const pre = scope === "worktree" ? [G(o, "config", "extensions.worktreeConfig", "true"), ""] : [];
  const sudo = scope === "system" ? [note(o, "system scope needs administrator rights (sudo on Linux/macOS)")] : [];
  return [
    extra.title ? note(o, extra.title) : "",
    note(o, `Scope: ${scope}   file: ${SCOPE_FILE[scope]}`),
    ...sudo,
    "",
    note(o, "Commands"),
    ...pre,
    ...cmds,
    "",
    note(o, "Or write this into the file"),
    file,
    "",
    note(o, "Check"),
    G(o, "config", flag, "--list", "--show-origin"),
    ...(extra.check ?? []),
  ]
    .filter((x, i) => x !== "" || i > 0)
    .join("\n");
}

export { shellOf };
