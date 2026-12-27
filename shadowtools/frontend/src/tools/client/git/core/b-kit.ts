/* Shared helpers of agent B: re-exports the common kit and adds shell-safe value readers and report blocks. */
import { fail, mk, type GitTool, type Opts, type Pair } from "./git-common";
import { Opts as OptsCtor } from "../../shared/opts";
import { gitLine, SHELLS, type Shell } from "./git-cli";
import { checkRefName, safeRev } from "./git-refs";

export * from "./git-common";
export { gitLine, quoteArg, joinArgs, SHELLS, continuation, tokenize, parseCommand, assess } from "./git-cli";
export type { Shell } from "./git-cli";
export { mk };
export type { Pair };

export const shellOf = (o: Opts): Shell => o.choice("shell", SHELLS, "bash");

/** `git <args>` line for the chosen shell. */
export const G = (o: Opts, ...args: string[]): string => gitLine(args, shellOf(o));

/** A revision option that is safe to put on a command line. */
export function revOpt(o: Opts, name: string, def: string): string {
  const v = (o.str(name, def) ?? def).trim() || def;
  if (!safeRev(v)) fail("bBadRev", { value: v.slice(0, 60) });
  return v;
}

/** A branch or tag name option validated by the check-ref-format rules. */
export function refOpt(o: Opts, name: string, def: string): string {
  const v = (o.str(name, def) ?? def).trim() || def;
  const r = checkRefName(v, { branch: true });
  if (!r.ok) fail("bBadRef", { value: v.slice(0, 60) });
  return v;
}

/** A path option: no control characters, no leading dash (it would be read as an option). */
export function pathOpt(o: Opts, name: string, def = ""): string {
  const v = (o.str(name, def) ?? def).trim();
  if (/[\u0000-\u001f\u007f]/.test(v) || v.startsWith("-")) fail("bBadPath", { value: v.slice(0, 60) });
  return v;
}

/** A path that is printed WITHOUT quotes (chmod, ssh-add, cat ...): letters, digits and . _ - / ~ \\ : @ % + = , only, optionally starting with $HOME, $env:USERPROFILE or %USERPROFILE%. */
export function rawPath(o: Opts, name: string, def = ""): string {
  const v = pathOpt(o, name, def);
  if (!/^(?:\$HOME|\$env:[A-Za-z]+|%[A-Za-z]+%)?[\p{L}\p{N}_@%+=:,./~\\-]*$/u.test(v)) fail("bBadPath", { value: v.slice(0, 60) });
  return v;
}

/** Whole lines of an option, validated as paths. */
export function pathList(o: Opts, name: string): string[] {
  return (o.str(name, "") ?? "")
    .split(/\r?\n|,/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      if (/[\u0000-\u001f\u007f]/.test(s) || s.startsWith("-")) fail("bBadPath", { value: s.slice(0, 60) });
      return s;
    });
}

/** Comment line in the chosen shell (cmd uses REM). */
export const note = (o: Opts, text: string): string => (shellOf(o) === "cmd" ? `REM ${text}` : `# ${text}`);

/** Titled section of a script: blank line, comment title, then the lines. */
export const section = (o: Opts, title: string, lines: readonly string[]): string => ["", note(o, title), ...lines].join("\n");

export const sh = {
  /** Checks the number of items in a pasted list and fails with a bilingual message. */
  cap(n: number, max: number, what: string): void {
    if (n > max) fail("bTooBig", { max, what });
  },
};

/** Splits input into sections introduced by marker lines such as `=== BASE ===`; returns the text of each marker. */
export function splitSections(text: string, markers: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  let cur: string | null = null;
  const buf: string[] = [];
  const flush = () => {
    if (cur !== null) out[cur] = buf.join("\n");
    buf.length = 0;
  };
  for (const raw of text.split(/\r?\n/)) {
    const m = /^={3,}\s*(.+?)\s*={3,}\s*$/.exec(raw);
    const name = m ? markers.find((k) => k.toLowerCase() === m[1].toLowerCase()) : undefined;
    if (name) {
      flush();
      cur = name;
    } else if (cur !== null) buf.push(raw);
  }
  flush();
  for (const k of markers) if (!(k in out)) fail("bSections", { markers: markers.map((x) => `=== ${x} ===`).join(", ") });
  return out;
}

export const nl = (s: string): string => (s.endsWith("\n") ? s : `${s}\n`);
export const eolOf = (text: string): string => (text.includes("\r\n") ? "\r\n" : "\n");

/** String option with a default (never null). */
export const S = (o: Opts, name: string, def: string): string => o.str(name, def) ?? def;

/** Fills the declared option defaults into the options of a run, as the form does, so samples and API calls behave like the UI. */
export function withDefaults(tools: Record<string, GitTool>): Record<string, GitTool> {
  for (const [slug, t] of Object.entries(tools)) {
    const defs: Record<string, unknown> = {};
    for (const op of t.options) if (op.default !== undefined && op.default !== "") defs[op.name] = op.default;
    const run = t.run;
    tools[slug] = {
      ...t,
      run: (o, text) =>
        run(new OptsCtor({ ...defs, ...(o.raw as Record<string, unknown>) } as ConstructorParameters<typeof OptsCtor>[0]), text),
    };
  }
  return tools;
}
