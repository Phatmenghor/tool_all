/* Table-driven generator for `git <subcommand>` commands: options come from the flag mini syntax of git-cmds.ts, quoting from git-cli.ts,
 * destructive forms are withheld until the confirm option is set. Generators only produce text. */
import { fail } from "./errors";
import { gitLine, quoteArg, type Shell } from "./git-cli";
import { c, clean, destructive, se, bo, ta, tx, nu, type GitOption, type Opts } from "./git-common";
import { FLAGS, POS } from "./git-flags";
import { checkRefName } from "./git-refs";
import { parseGitUrl, stripCredentials } from "./git-url";
import type { Sample } from "./spec";

export interface Vals {
  b: (k: string) => boolean;
  s: (k: string) => string;
  n: (k: string) => number;
}

export interface Danger {
  warn: string;
  preview: string[][];
  backup: string[][];
  recover?: string;
  /** Default true: the destructive command is withheld until `confirm` is ticked. */
  needsConfirm?: boolean;
}

export interface Mode {
  id: string;
  /** Fixed words after the subcommand (the mode keyword, a fixed flag). */
  words?: string[];
  /** Positional names; `name!` is required. */
  pos?: string[];
  /** Positional names emitted before the flags (bundle create FILE ...). */
  lead?: string[];
  /** Flag mini syntax: `--flag`, `--flag=` (text), `--flag=#` (number), `--flag=a|b` (select), `--flag:key` (explicit key). */
  flags?: string[];
  extraOpts?: GitOption[];
  /** Extra tokens computed from option values (placed after the flags). */
  extra?: (v: Vals) => string[];
  defaults?: Record<string, string | number | boolean>;
  /** Flags appended to the read-only preview variant of the command. */
  dry?: string[];
  needs?: string;
  notes?: string[];
  danger?: (v: Vals, pos: Record<string, string>) => Danger | null;
  /** Returns replacement output text when the request must not be turned into a command. */
  guard?: (v: Vals, pos: Record<string, string>) => string | null;
}

export interface CmdDef {
  sub: string;
  en: string;
  kh: string;
  ref: string;
  modes: Mode[];
  samples: readonly [Sample, Sample];
}

interface FlagSpec {
  flag: string;
  key: string;
  kind: "bool" | "text" | "num" | "sel";
  values: string[];
}

const camel = (s: string) => s.replace(/^-+/, "").replace(/-([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
const ATTACHED = new Set(["-S", "-G", "-L"]);

export function parseFlagSpec(spec: string): FlagSpec {
  const m = /^(-{1,2}[A-Za-z0-9][\w-]*)(?:=([^:]*))?(?::(\w+))?$/.exec(spec);
  if (!m) throw new Error(`bad flag spec ${spec}`);
  const [, flag, eq, key] = m;
  const k = key ?? camel(flag);
  if (!/^[A-Za-z]\w*$/.test(k)) throw new Error(`flag ${spec} needs an explicit key`);
  if (eq === undefined) return { flag, key: k, kind: "bool", values: [] };
  if (eq === "") return { flag, key: k, kind: "text", values: [] };
  if (eq === "#") return { flag, key: k, kind: "num", values: [] };
  return { flag, key: k, kind: "sel", values: eq.split("|") };
}

const posName = (p: string) => p.replace(/!$/, "");

const FLAG_FALLBACK: [string, string] = ["Extra flag of this command.", "flag បន្ថែមរបស់ពាក្យបញ្ជានេះ។"];

function flagOption(f: FlagSpec, def: string | number | boolean | undefined): GitOption {
  const d = FLAGS[f.flag] ?? FLAG_FALLBACK;
  const en = `${f.flag}: ${d[0]}`;
  const kh = `${f.flag}៖ ${d[1]}`;
  if (f.kind === "bool") return bo(f.key, Boolean(def ?? false), en, kh);
  if (f.kind === "text") return tx(f.key, String(def ?? ""), en, kh);
  if (f.kind === "num") return nu(f.key, Number(def ?? 0), 0, 100000, `${en} (0 = leave out)`, `${kh} (0 = មិនដាក់)`);
  return se(f.key, ["default", ...f.values], String(def ?? "default"), `${en} (default = leave out)`, `${kh} (default = មិនដាក់)`);
}

/** All options of a command: operation, positionals, flags, extra options, repository path, shell and confirm. */
export function cmdOptions(def: CmdDef): GitOption[] {
  const out: GitOption[] = [];
  const seen = new Set<string>();
  const push = (o: GitOption) => {
    if (!seen.has(o.name)) {
      seen.add(o.name);
      out.push(o);
    }
  };
  if (def.modes.length > 1)
    push(
      se(
        "mode",
        def.modes.map((m) => m.id),
        def.modes[0].id,
        "Which form of the command to generate.",
        "ទម្រង់ណាមួយនៃពាក្យបញ្ជាដែលត្រូវបង្កើត។",
      ),
    );
  const defaults: Record<string, string | number | boolean> = {};
  for (const m of def.modes) Object.assign(defaults, m.defaults);
  for (const m of def.modes) {
    for (const raw of [...(m.lead ?? []), ...(m.pos ?? [])]) {
      const n = posName(raw);
      const p = POS[n];
      if (!p) throw new Error(`unknown positional ${n}`);
      push(
        p.kind === "paths" || p.kind === "revs"
          ? ta(n, p.en, p.kh, String(defaults[n] ?? ""))
          : tx(n, String(defaults[n] ?? ""), p.en, p.kh),
      );
    }
  }
  for (const m of def.modes) for (const spec of m.flags ?? []) push(flagOption(parseFlagSpec(spec), defaults[parseFlagSpec(spec).key]));
  for (const m of def.modes) for (const e of m.extraOpts ?? []) push(e);
  push(
    tx(
      "repoPath",
      "",
      "Run in this directory: adds git -C <path> (leave empty for the current one).",
      "រត់ក្នុងថតនេះ៖ បន្ថែម git -C <path> (ទុកទទេសម្រាប់ថតបច្ចុប្បន្ន)។",
    ),
  );
  push(
    bo(
      "noPager",
      false,
      "Add --no-pager so long output is printed instead of opening a pager.",
      "បន្ថែម --no-pager ដើម្បីបោះពុម្ពលទ្ធផលវែងជំនួសឲ្យការបើក pager។",
    ),
  );
  push(c("shell"));
  if (def.modes.some((m) => m.danger)) push(c("confirm"));
  return out;
}

function valsOf(o: Opts, defs: Record<string, string | number | boolean>): Vals {
  return {
    b: (k) => o.bool(k, Boolean(defs[k] ?? false)),
    s: (k) => clean(o.str(k, String(defs[k] ?? "")) ?? "").trim(),
    n: (k) => o.num(k, Number(defs[k] ?? 0), 0, 1_000_000),
  };
}

const splitList = (s: string): string[] =>
  s
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean);

function checkPos(name: string, kind: string, raw: string, notes: string[]): string {
  if (/[\u0000-\u0008\u000a-\u001f\u007f]/.test(raw)) fail("aUnsafe", { name });
  if (kind !== "text" && /[\r\n]/.test(raw)) fail("aUnsafe", { name });
  if (raw.startsWith("-") && kind !== "paths") fail("aOptionStart", { name });
  if (name === "branch" || name === "newName") {
    const r = checkRefName(raw, { branch: true });
    if (!r.ok) fail("aBadRef", { name, detail: r.problems[0].en });
  } else if (name === "tagName") {
    const r = checkRefName(raw, { allowOneLevel: true });
    if (!r.ok) fail("aBadRef", { name, detail: r.problems[0].en });
  } else if (kind === "rev" || kind === "revs") {
    if (/\s/.test(raw) && kind === "rev") fail("aBadRef", { name, detail: "A revision must not contain spaces." });
  } else if (kind === "url") {
    const u = parseGitUrl(raw);
    if (u.error) fail("aBadUrl", { name });
    if (u.hasCredentials && (u.password !== "" || (u.form !== "ssh" && u.form !== "git"))) {
      notes.push(
        "Credentials were removed from the URL: embedded passwords and tokens end up in shell history and .git/config. Use SSH keys or a credential helper.",
      );
      return stripCredentials(raw);
    }
  }
  return raw;
}

/** Runs the table: validates, builds the argument arrays, and writes the text (command, preview, warnings). */
export function runCmd(def: CmdDef, o: Opts, forceMode?: string): string {
  const shell = o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
  const defaults: Record<string, string | number | boolean> = {};
  for (const m of def.modes) Object.assign(defaults, m.defaults);
  const modeId = forceMode ?? (def.modes.length > 1 ? (o.str("mode", def.modes[0].id) ?? def.modes[0].id) : def.modes[0].id);
  const mode = def.modes.find((m) => m.id === modeId) ?? def.modes[0];
  const v = valsOf(o, defaults);
  const notes: string[] = [];
  const posVals: Record<string, string> = {};
  const toks: Record<string, string[]> = {};
  for (const raw of [...(mode.lead ?? []), ...(mode.pos ?? [])]) {
    const n = posName(raw);
    const kind = POS[n].kind;
    const text = v.s(n);
    if (raw.endsWith("!") && !text) fail("emptyInput", { name: n });
    posVals[n] = text;
    if (!text) {
      toks[n] = [];
    } else if (kind === "paths") toks[n] = splitList(text).map((x) => checkPos(n, kind, x, notes));
    else if (kind === "revs")
      toks[n] = text
        .split(/\s+/)
        .filter(Boolean)
        .map((x) => checkPos(n, kind, x, notes));
    else toks[n] = [checkPos(n, kind, text, notes)];
  }
  const guard = mode.guard?.(v, posVals);
  if (guard) return guard;
  const flagToks: string[] = [];
  for (const spec of mode.flags ?? []) {
    const f = parseFlagSpec(spec);
    if (f.kind === "bool") {
      if (v.b(f.key)) flagToks.push(f.flag);
    } else if (f.kind === "text") {
      const t = v.s(f.key);
      if (!t) continue;
      if (/[\u0000-\u0008\u000a-\u001f\u007f]/.test(t) && f.flag !== "--message") fail("aUnsafe", { name: f.key });
      if (f.flag === "--message") {
        for (const para of t.split(/\n\s*\n/)) if (para.trim()) flagToks.push("-m", para.trim());
      } else
        flagToks.push(
          ATTACHED.has(f.flag) ? `${f.flag}${t}` : f.flag.startsWith("--") ? `${f.flag}=${t}` : f.flag,
          ...(ATTACHED.has(f.flag) || f.flag.startsWith("--") ? [] : [t]),
        );
    } else if (f.kind === "num") {
      const n = v.n(f.key);
      if (n > 0) flagToks.push(`${f.flag}=${n}`);
    } else {
      const t = o.str(f.key, "default") ?? "default";
      if (t !== "default") {
        if (!f.values.includes(t)) fail("aBadValue", { name: f.key });
        flagToks.push(`${f.flag}=${t}`);
      }
    }
  }
  const extra = mode.extra?.(v) ?? [];
  const lead = (mode.lead ?? []).flatMap((n) => toks[posName(n)]);
  const kinds = (mode.pos ?? []).map((n) => ({ n: posName(n), k: POS[posName(n)].kind }));
  const plain = kinds.filter((p) => p.k !== "paths").flatMap((p) => (p.k === "revs" ? toks[p.n] : toks[p.n]));
  const pathToks = kinds.filter((p) => p.k === "paths").flatMap((p) => toks[p.n]);
  const g: string[] = [];
  const rp = v.s("repoPath");
  if (rp) {
    if (rp.startsWith("-")) fail("aOptionStart", { name: "repoPath" });
    g.push("-C", rp);
  }
  if (v.b("noPager")) g.unshift("--no-pager");
  const pre: string[] = [];
  if (def.sub === "grep") {
    // the pattern becomes -e <pattern> so a leading dash cannot become an option
    const i = plain.indexOf(toks.pattern?.[0] ?? "\0");
    if (i >= 0) plain.splice(i, 1, "-e", toks.pattern[0]);
  }
  const body = [
    def.sub,
    ...(mode.words ?? []),
    ...pre,
    ...lead,
    ...flagToks,
    ...extra,
    ...plain,
    ...(pathToks.length ? ["--", ...pathToks] : []),
  ];
  const full = [...g, ...body];
  const lines: string[] = [`# git ${def.sub}${mode.id ? ` (${mode.id})` : ""}: ${def.en}`];
  if (mode.needs) lines.push(`# Needs Git ${mode.needs} or newer.`);
  for (const n of notes) lines.push(`# Note: ${n}`);
  const danger = mode.danger?.(v, posVals) ?? null;
  const cmd = gitLine(full, shell);
  const q = (a: string[]) => gitLine([...g, ...a], shell);
  if (danger) {
    const needs = danger.needsConfirm ?? true;
    lines.push(
      destructive({
        warn: danger.warn,
        recover: danger.recover,
        preview: danger.preview.map(q),
        backup: danger.backup.map(q),
        command: [cmd],
        confirm: needs ? v.b("confirm") : true,
      }),
    );
  } else {
    lines.push(cmd);
    const dryExtra = (mode.dry ?? []).filter((d) => !flagToks.includes(d));
    if (mode.dry && dryExtra.length) {
      const at = 1 + (mode.words?.length ?? 0);
      lines.push("", "# Preview (changes nothing):", gitLine([...g, ...body.slice(0, at), ...dryExtra, ...body.slice(at)], shell));
    }
  }
  for (const n of mode.notes ?? []) lines.push(`# Note: ${n}`);
  return lines.join("\n");
}

export { quoteArg };

/** Options of one mode only (no operation selector): used by the single-purpose generators that wrap one form of a command. */
export function cmdOptionsFor(def: CmdDef, modeId: string): GitOption[] {
  const m = def.modes.find((x) => x.id === modeId);
  if (!m) throw new Error(`no mode ${modeId}`);
  const single: CmdDef = { ...def, modes: [m] };
  return cmdOptions(single);
}
