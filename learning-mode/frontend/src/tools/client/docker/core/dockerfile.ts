/* Dockerfile parser and formatter (Dockerfile reference): line continuations, comments inside continuations, parser directives (# syntax=, # escape=, # check=), heredocs, flags (--from, --mount, --platform ...), JSON and shell forms, multi-stage FROM ... AS, ARG before FROM and ONBUILD. Never executes anything. */
import { checkText, parseImageRef, splitKv, type ImageRef } from "./docker-common";

export const INSTRUCTIONS = [
  "ADD",
  "ARG",
  "CMD",
  "COPY",
  "ENTRYPOINT",
  "ENV",
  "EXPOSE",
  "FROM",
  "HEALTHCHECK",
  "LABEL",
  "MAINTAINER",
  "ONBUILD",
  "RUN",
  "SHELL",
  "STOPSIGNAL",
  "USER",
  "VOLUME",
  "WORKDIR",
] as const;
const KNOWN = new Set<string>(INSTRUCTIONS);
const FLAG_CMDS = new Set(["FROM", "COPY", "ADD", "RUN", "HEALTHCHECK"]);
const HEREDOC_CMDS = new Set(["RUN", "COPY", "ADD"]);

export interface Flag {
  name: string;
  value: string | undefined;
}
export interface Heredoc {
  name: string;
  chomp: boolean;
  body: string;
  terminated: boolean;
}
export interface Instruction {
  /** Upper-case instruction name as written in the file. */
  cmd: string;
  /** Text after the instruction name and its flags, continuation lines joined with one space. */
  args: string;
  flags: Flag[];
  /** Exec-form (JSON array) arguments, or null for shell form. */
  json: string[] | null;
  /** True when the argument started with [ but is not a valid JSON array of strings (Docker then reads it as shell form). */
  badJson: boolean;
  heredocs: Heredoc[];
  /** First and last physical line (1-based). */
  line: number;
  endLine: number;
  /** Comments on the lines directly above the instruction. */
  comments: string[];
  /** Zero-based stage index; -1 before the first FROM. */
  stage: number;
  /** For ONBUILD: the wrapped instruction. */
  onbuild?: Instruction;
}
export interface Stage {
  index: number;
  name: string;
  base: string;
  platform: string;
  from: Instruction;
  instructions: Instruction[];
}
export interface Problem {
  line: number;
  code: string;
  message: string;
}
export interface Dockerfile {
  syntax: string;
  escape: string;
  check: string;
  /** All instructions in order, including FROM and the ARGs before the first FROM. */
  instructions: Instruction[];
  /** ARG instructions before the first FROM. */
  globalArgs: Instruction[];
  stages: Stage[];
  problems: Problem[];
  lines: number;
}

const flagList = (rest: string): { flags: Flag[]; rest: string } => {
  const flags: Flag[] = [];
  let r = rest.trimStart();
  for (;;) {
    const m = /^--([A-Za-z][\w-]*)(?:=("[^"]*"|'[^']*'|\S*))?(?=\s|$)/.exec(r);
    if (!m) break;
    flags.push({ name: m[1].toLowerCase(), value: m[2] === undefined ? undefined : m[2].replace(/^(["'])(.*)\1$/, "$2") });
    r = r.slice(m[0].length).trimStart();
  }
  return { flags, rest: r };
};

/** Parses the JSON array form; returns null when it is not an array of strings. */
export function parseJsonForm(args: string): string[] | null {
  const t = args.trim();
  if (!t.startsWith("[") || !t.endsWith("]")) return null;
  try {
    const v: unknown = JSON.parse(t);
    return Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : null;
  } catch {
    return null;
  }
}

/** Reads the raw logical lines: joins continuation lines, skips comments and blank lines inside a continuation. */
export function parseDockerfile(source: string): Dockerfile {
  const text = checkText(source);
  const rows = text.split("\n");
  const df: Dockerfile = {
    syntax: "",
    escape: "\\",
    check: "",
    instructions: [],
    globalArgs: [],
    stages: [],
    problems: [],
    lines: rows.length,
  };
  let i = 0;
  // parser directives: only comment-form lines at the very top, before any comment, blank line or instruction
  while (i < rows.length) {
    const m = /^#\s*([A-Za-z][\w-]*)\s*=\s*(.*?)\s*$/.exec(rows[i]);
    if (!m) break;
    const key = m[1].toLowerCase();
    if (key === "syntax") df.syntax = m[2];
    else if (key === "escape" && (m[2] === "\\" || m[2] === "`")) df.escape = m[2];
    else if (key === "check") df.check = m[2];
    else break;
    i += 1;
  }
  const esc = df.escape;
  let stage = -1;
  let comments: string[] = [];
  while (i < rows.length) {
    const row = rows[i];
    const trimmed = row.trim();
    if (trimmed === "") {
      comments = [];
      i += 1;
      continue;
    }
    if (trimmed.startsWith("#")) {
      comments.push(trimmed.replace(/^#\s?/, ""));
      i += 1;
      continue;
    }
    const first = i + 1;
    let joined = "";
    let last = i;
    let cur = row;
    for (;;) {
      const t = cur.replace(/\s+$/, "");
      if (t.endsWith(esc)) {
        joined += `${t.slice(0, -1)} `;
        let j = last + 1;
        // comments and blank lines inside a continuation are removed
        while (j < rows.length && (rows[j].trim() === "" || rows[j].trim().startsWith("#"))) j += 1;
        if (j >= rows.length) {
          df.problems.push({ line: first, code: "danglingContinuation", message: "line continuation at the end of the file" });
          last = rows.length - 1;
          break;
        }
        cur = rows[j];
        last = j;
        continue;
      }
      joined += t;
      break;
    }
    const logical = joined.replace(/\s+/g, " ").trim();
    const m = /^(\S+)(?:\s+([\s\S]*))?$/.exec(logical);
    i = last + 1;
    if (!m) continue;
    const cmd = m[1].toUpperCase();
    let rest = m[2] ?? "";
    const ins: Instruction = {
      cmd,
      args: "",
      flags: [],
      json: null,
      badJson: false,
      heredocs: [],
      line: first,
      endLine: last + 1,
      comments,
      stage,
    };
    comments = [];
    if (!KNOWN.has(cmd)) df.problems.push({ line: first, code: "unknownInstruction", message: `unknown instruction ${m[1].slice(0, 40)}` });
    let target = ins;
    if (cmd === "ONBUILD") {
      const im = /^(\S+)(?:\s+([\s\S]*))?$/.exec(rest);
      if (!im) df.problems.push({ line: first, code: "emptyOnbuild", message: "ONBUILD needs an instruction" });
      else {
        const inner: Instruction = {
          cmd: im[1].toUpperCase(),
          args: "",
          flags: [],
          json: null,
          badJson: false,
          heredocs: [],
          line: first,
          endLine: last + 1,
          comments: [],
          stage,
        };
        if (inner.cmd === "ONBUILD" || inner.cmd === "FROM" || inner.cmd === "MAINTAINER")
          df.problems.push({ line: first, code: "badOnbuild", message: `ONBUILD ${inner.cmd} is not allowed` });
        ins.onbuild = inner;
        target = inner;
        rest = im[2] ?? "";
      }
    }
    if (FLAG_CMDS.has(target.cmd)) {
      const f = flagList(rest);
      target.flags = f.flags;
      rest = f.rest;
    }
    if (HEREDOC_CMDS.has(target.cmd)) {
      // heredoc bodies follow the instruction line(s); read them from the physical rows
      const names = [...rest.matchAll(/<<(-?)(?:"([^"]+)"|'([^']+)'|([A-Za-z_][\w-]*))/g)];
      for (const hm of names) {
        const name = hm[2] ?? hm[3] ?? hm[4];
        const body: string[] = [];
        let terminated = false;
        while (i < rows.length) {
          const line = hm[1] === "-" ? rows[i].replace(/^\t+/, "") : rows[i];
          i += 1;
          if (line === name) {
            terminated = true;
            break;
          }
          body.push(rows[i - 1]);
        }
        target.heredocs.push({ name, chomp: hm[1] === "-", body: body.join("\n"), terminated });
        ins.endLine = i;
        if (!terminated)
          df.problems.push({ line: first, code: "heredocUnterminated", message: `heredoc ${name.slice(0, 30)} has no terminator line` });
      }
    }
    target.args = rest.trim();
    const j = parseJsonForm(target.args);
    if (j) target.json = j;
    else if (target.args.startsWith("[") && ["CMD", "ENTRYPOINT", "RUN", "SHELL", "VOLUME", "COPY", "ADD"].includes(target.cmd))
      target.badJson = true;
    if (target !== ins) {
      ins.args = `${target.cmd}${target.args ? ` ${target.args}` : ""}`;
      target.line = first;
    }
    if (cmd === "FROM") {
      stage += 1;
      ins.stage = stage;
      const fm = /^(\S+)(?:\s+[Aa][Ss]\s+(\S+))?\s*$/.exec(ins.args);
      if (!fm) df.problems.push({ line: first, code: "badFrom", message: "FROM must be: FROM [--platform=p] image [AS name]" });
      df.stages.push({
        index: stage,
        name: fm?.[2] ?? "",
        base: fm?.[1] ?? "",
        platform: ins.flags.find((f) => f.name === "platform")?.value ?? "",
        from: ins,
        instructions: [],
      });
    } else if (stage >= 0) df.stages[stage].instructions.push(ins);
    else if (cmd === "ARG") df.globalArgs.push(ins);
    else if (KNOWN.has(cmd))
      df.problems.push({ line: first, code: "beforeFrom", message: `${cmd} before the first FROM (only ARG is allowed)` });
    df.instructions.push(ins);
  }
  if (df.stages.length === 0 && df.instructions.length > 0) df.problems.push({ line: 1, code: "noFrom", message: "no FROM instruction" });
  return df;
}

// ------------------------------------------------------------------------------------------------- arguments
export interface Pair {
  key: string;
  value: string;
  /** False for `ARG NAME` without a default. */
  hasValue: boolean;
}

/** Splits a shell-ish word list honouring quotes (no expansion): used for ENV, LABEL, ARG, EXPOSE and VOLUME values. */
export function splitWords(s: string): string[] {
  const out: string[] = [];
  let cur = "";
  let has = false;
  let q = "";
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (q) {
      if (c === q) q = "";
      else if (c === "\\" && q === '"' && i + 1 < s.length) {
        cur += s[i + 1];
        i += 1;
      } else cur += c;
      continue;
    }
    if (c === '"' || c === "'") {
      q = c;
      has = true;
    } else if (c === "\\" && i + 1 < s.length) {
      cur += s[i + 1];
      has = true;
      i += 1;
    } else if (c === " " || c === "\t") {
      if (has) out.push(cur);
      cur = "";
      has = false;
    } else {
      cur += c;
      has = true;
    }
  }
  if (has) out.push(cur);
  return out;
}

/** KEY=value pairs of ENV, LABEL and ARG (also the legacy `ENV KEY value` form). */
export function pairsOf(ins: Instruction): Pair[] {
  const a = ins.args.trim();
  if (a === "") return [];
  if (ins.cmd !== "ARG" && !/^[^\s=]+=/.test(a)) {
    const m = /^(\S+)\s+([\s\S]*)$/.exec(a);
    return m ? [{ key: m[1], value: splitWords(m[2]).join(" "), hasValue: true }] : [{ key: a, value: "", hasValue: false }];
  }
  return splitWords(a).map((w) => {
    const [key, value] = splitKv(w);
    return { key, value: value ?? "", hasValue: value !== undefined };
  });
}

export interface PortSpec {
  raw: string;
  start: number;
  end: number;
  protocol: string;
  /** False when the port comes from a variable or is out of range. */
  valid: boolean;
}
export function portsOf(ins: Instruction): PortSpec[] {
  return splitWords(ins.args).map((raw) => {
    const m = /^(\d+)(?:-(\d+))?(?:\/(tcp|udp|sctp))?$/i.exec(raw);
    if (!m) return { raw, start: 0, end: 0, protocol: "tcp", valid: false };
    const start = Number(m[1]);
    const end = m[2] === undefined ? start : Number(m[2]);
    return { raw, start, end, protocol: (m[3] ?? "tcp").toLowerCase(), valid: start >= 1 && end <= 65535 && start <= end };
  });
}

/** Expands $VAR, ${VAR}, ${VAR:-d}, ${VAR-d}, ${VAR:+x}, ${VAR+x}; unknown variables expand to an empty string and are reported. */
export function expandVars(s: string, vars: Record<string, string | undefined>): { text: string; unresolved: string[] } {
  const unresolved: string[] = [];
  const text = s.replace(
    /\$(?:\{([A-Za-z_]\w*)(?:(:?[-+])([^}]*))?\}|([A-Za-z_]\w*))/g,
    (_m, braced: string | undefined, op: string | undefined, word: string | undefined, simple: string | undefined) => {
      const key = braced ?? simple ?? "";
      const v = vars[key];
      const set = v !== undefined && (!op?.startsWith(":") || v !== "");
      if (op === "-" || op === ":-") return set ? (v as string) : (word ?? "");
      if (op === "+" || op === ":+") return set ? (word ?? "") : "";
      if (v === undefined) unresolved.push(key);
      return v ?? "";
    },
  );
  return { text, unresolved };
}

/** Default values of the global ARGs (before the first FROM), usable in FROM lines. */
export function globalArgDefaults(df: Dockerfile): Record<string, string | undefined> {
  const vars: Record<string, string | undefined> = {};
  for (const a of df.globalArgs) for (const p of pairsOf(a)) vars[p.key] = p.hasValue ? expandVars(p.value, vars).text : undefined;
  return vars;
}

export interface ResolvedBase {
  stage: Stage;
  /** Base image after ARG expansion. */
  image: string;
  ref: ImageRef | null;
  /** The base is an earlier stage of this file. */
  isStage: boolean;
  isScratch: boolean;
  unresolved: string[];
}
export function resolveBases(df: Dockerfile): ResolvedBase[] {
  const vars = globalArgDefaults(df);
  const names = new Set<string>();
  return df.stages.map((stage) => {
    const e = expandVars(stage.base, vars);
    const isStage = names.has(e.text.toLowerCase());
    const isScratch = e.text === "scratch";
    if (stage.name) names.add(stage.name.toLowerCase());
    return {
      stage,
      image: e.text,
      ref: isStage || isScratch || e.text === "" ? null : parseImageRef(e.text),
      isStage,
      isScratch,
      unresolved: e.unresolved,
    };
  });
}

/** The command text of a RUN, CMD or ENTRYPOINT: shell form text, JSON words joined, or the heredoc body. */
export function commandText(ins: Instruction): string {
  if (ins.json) return ins.json.join(" ");
  const body = ins.heredocs.map((h) => h.body).join("\n");
  return body !== "" && /^<</.test(ins.args.trim()) ? body : ins.args;
}

/** Splits a shell command line on unquoted && , ; and | (not inside quotes or $( )) into segments. */
export function shellSegments(cmd: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = "";
  let depth = 0;
  for (let i = 0; i < cmd.length; i += 1) {
    const c = cmd[i];
    if (q) {
      cur += c;
      if (c === "\\" && q === '"') {
        cur += cmd[i + 1] ?? "";
        i += 1;
      } else if (c === q) q = "";
      continue;
    }
    if (c === '"' || c === "'") q = c;
    if (c === "$" && cmd[i + 1] === "(") depth += 1;
    if (c === "(" && depth > 0 && cmd[i - 1] !== "$") depth += 1;
    if (c === ")" && depth > 0) depth -= 1;
    if (depth === 0 && ((c === "&" && cmd[i + 1] === "&") || (c === "|" && cmd[i + 1] === "|"))) {
      out.push(cur.trim());
      cur = "";
      i += 1;
      continue;
    }
    if (depth === 0 && (c === ";" || (c === "|" && cmd[i + 1] !== "|"))) {
      out.push(cur.trim());
      cur = "";
      continue;
    }
    cur += c;
  }
  if (cur.trim() !== "") out.push(cur.trim());
  return out.filter((s) => s !== "");
}

// ------------------------------------------------------------------------------------------------- formatting
export interface FormatOptions {
  /** Break `RUN a && b && c` into one command per line. */
  wrapRun?: boolean;
  /** Upper-case instruction names (default true). */
  upper?: boolean;
  /** Blank line between stages and keep at most this many blank lines elsewhere. */
  stageBlank?: boolean;
  indent?: number;
}

/** Splits only on top-level && (so && inside quotes or $( ) is kept). */
function andParts(cmd: string): string[] {
  const parts: string[] = [];
  let cur = "";
  let q = "";
  let depth = 0;
  for (let i = 0; i < cmd.length; i += 1) {
    const c = cmd[i];
    if (q) {
      cur += c;
      if (c === "\\" && q === '"') {
        cur += cmd[i + 1] ?? "";
        i += 1;
      } else if (c === q) q = "";
      continue;
    }
    if (c === "\\") {
      cur += c + (cmd[i + 1] ?? "");
      i += 1;
      continue;
    }
    if (c === '"' || c === "'") q = c;
    if (c === "$" && cmd[i + 1] === "(") depth += 1;
    else if (c === "(") depth += 1;
    else if (c === ")" && depth > 0) depth -= 1;
    if (depth === 0 && c === "&" && cmd[i + 1] === "&") {
      parts.push(cur.trim());
      cur = "";
      i += 1;
      continue;
    }
    cur += c;
  }
  parts.push(cur.trim());
  return parts;
}

const flagText = (f: Flag): string =>
  f.value === undefined ? `--${f.name}` : `--${f.name}=${/\s/.test(f.value) ? `"${f.value}"` : f.value}`;

/** Writes one instruction with its flags and heredocs. */
export function printInstruction(ins: Instruction, o: FormatOptions = {}): string {
  const upper = o.upper !== false;
  const pad = " ".repeat(o.indent ?? 4);
  const name = upper ? ins.cmd : ins.cmd.toLowerCase();
  if (ins.onbuild && ins.cmd === "ONBUILD") return `${name} ${printInstruction(ins.onbuild, o)}`;
  const head = [name, ...ins.flags.map(flagText)];
  if (ins.cmd === "RUN" && o.wrapRun && !ins.json && ins.heredocs.length === 0 && ins.args !== "") {
    const parts = andParts(ins.args);
    if (parts.length > 1 && !ins.args.includes("\\"))
      return `${head.join(" ")} ${parts[0]} && \\\n${parts
        .slice(1)
        .map((p) => `${pad}${p}`)
        .join(` && \\\n`)}`;
  }
  const body = ins.json ? JSON.stringify(ins.json).replace(/","/g, '", "') : ins.args;
  let out = [...head, body].filter((s) => s !== "").join(" ");
  if (ins.heredocs.length > 0) for (const h of ins.heredocs) out += `\n${h.body}${h.body === "" ? "" : "\n"}${h.name}`;
  return out;
}

/** Formats a Dockerfile: normalised instruction case and spacing, JSON form spacing, optional RUN wrapping, one blank line before each stage. Comments are kept. */
export const formatDockerfile = (source: string, o: FormatOptions = {}): string => printDockerfile(parseDockerfile(source), o);

/** Writes a (possibly edited) parsed Dockerfile back as text. */
export function printDockerfile(df: Dockerfile, o: FormatOptions = {}): string {
  const out: string[] = [];
  if (df.syntax) out.push(`# syntax=${df.syntax}`);
  if (df.escape !== "\\") out.push(`# escape=${df.escape}`);
  if (df.check) out.push(`# check=${df.check}`);
  let first = true;
  for (const ins of df.instructions) {
    if (!first && (ins.cmd === "FROM" || ins.comments.length > 0) && o.stageBlank !== false) out.push("");
    else if (!first && ins.cmd !== "FROM" && ins.comments.length > 0) out.push("");
    for (const c of ins.comments) out.push(c === "" ? "#" : `# ${c}`);
    out.push(printInstruction(ins, o));
    first = false;
  }
  return `${out.join("\n")}\n`;
}

/** All instructions of a stage (or the whole file) flattened with ONBUILD unwrapped for analysis. */
export const allInstructions = (df: Dockerfile): Instruction[] => df.instructions.filter((i) => i.cmd !== "ONBUILD");
export const isUrl = (s: string): boolean => /^(?:https?|ftp|git@|git:\/\/)/i.test(s) || /^[a-z][a-z0-9+.-]*:\/\//i.test(s);

/** Source and destination words of COPY or ADD (flags removed, JSON form supported, heredocs ignored). */
export function copyWords(ins: Instruction): { sources: string[]; dest: string } {
  const w = ins.json ?? splitWords(ins.args);
  return { sources: w.slice(0, -1), dest: w.length > 0 ? w[w.length - 1] : "" };
}
export const flagOf = (ins: Instruction, name: string): string | undefined => ins.flags.find((f) => f.name === name)?.value;
