/* Troubleshooting engine: matches pasted text against the known error patterns and renders a bilingual report. Output lines are redacted. */
import { docLines, invalid, isKh, pick, redact, type Pair } from "./c-kit";
import { RULES_A, type Cat, type Rule } from "./c-rules";
import { RULES_B } from "./c-rules-b";
import { RULES_S } from "./c-rules-swarm";

export const ALL_RULES: readonly Rule[] = [...RULES_A, ...RULES_B, ...RULES_S];
export type { Cat, Rule };

export interface Finding {
  rule: Rule;
  lines: string[];
  count: number;
}

const MATCH_LEN = 2000;
const SHOW_LEN = 220;

/** Line numbers are kept so the report can say where the pattern appeared. */
export function scan(text: string, cats: readonly Cat[] | null): { findings: Finding[]; lineCount: number } {
  const all = docLines(text);
  const rules = cats ? ALL_RULES.filter((r) => r.cat.some((c) => cats.includes(c))) : ALL_RULES;
  const found = new Map<string, Finding>();
  for (let i = 0; i < all.length; i += 1) {
    const raw = all[i].length > MATCH_LEN ? all[i].slice(0, MATCH_LEN) : all[i];
    if (!raw.trim()) continue;
    for (const rule of rules) {
      if (!rule.re.test(raw)) continue;
      let f = found.get(rule.id);
      if (!f) found.set(rule.id, (f = { rule, lines: [], count: 0 }));
      f.count += 1;
      if (f.lines.length < 3) {
        const shown = redact(raw.replace(/\r/g, "").trim());
        f.lines.push(`${i + 1}: ${shown.length > SHOW_LEN ? `${shown.slice(0, SHOW_LEN)}...` : shown}`);
      }
    }
  }
  const order = new Map(ALL_RULES.map((r, i) => [r.id, i]));
  const findings = [...found.values()].sort(
    (a, b) =>
      (a.rule.sev === b.rule.sev ? 0 : a.rule.sev === "error" ? -1 : 1) || (order.get(a.rule.id) ?? 0) - (order.get(b.rule.id) ?? 0),
  );
  return { findings, lineCount: all.length };
}

const T = {
  scanned: (n: number, k: number): Pair => [
    `Scanned ${n} line${n === 1 ? "" : "s"}; ${k} known pattern${k === 1 ? "" : "s"} matched.`,
    `បានស្កេន ${n} បន្ទាត់៖ ផ្គូផ្គងលំនាំស្គាល់ ${k}។`,
  ],
  matched: ["Matched lines", "បន្ទាត់ដែលផ្គូផ្គង"] as Pair,
  cause: ["Likely cause", "មូលហេតុប្រហែល"] as Pair,
  todo: ["What to do", "អ្វីដែលត្រូវធ្វើ"] as Pair,
  confirm: ["Read-only commands to confirm", "ពាក្យបញ្ជាអានតែប៉ុណ្ណោះដើម្បីបញ្ជាក់"] as Pair,
  none: [
    "No known pattern matched. This does not mean there is no problem: the tool only knows common messages.",
    "គ្មានលំនាំស្គាល់ផ្គូផ្គងទេ។ នេះមិនមែនមានន័យថាគ្មានបញ្ហាទេ៖ ឧបករណ៍ស្គាល់តែសារទូទៅប៉ុណ្ណោះ។",
  ] as Pair,
  collect: ["Collect more facts (all read-only)", "ប្រមូលការពិតបន្ថែម (អានតែប៉ុណ្ណោះទាំងអស់)"] as Pair,
  note: [
    "Static match of pasted text: no daemon, registry or host was contacted. Credentials in matched lines are masked.",
    "ការផ្គូផ្គងឋិតិវន្តនៃអត្ថបទដែលបានបិទភ្ជាប់៖ គ្មាន daemon, registry ឬ host ត្រូវបានទាក់ទងទេ។ ព័ត៌មានសម្ងាត់ក្នុងបន្ទាត់ដែលផ្គូផ្គងត្រូវបានបិទបាំង។",
  ] as Pair,
};

const COLLECT = [
  "docker version",
  "docker info",
  "docker ps -a",
  "docker logs --tail 100 NAME",
  "docker inspect --format '{{.State.ExitCode}} {{.State.OOMKilled}} {{.State.Error}}' NAME",
  "docker events --since 10m --until 0s",
  "docker system df",
];

export function renderFindings(title: string, scanResult: { findings: Finding[]; lineCount: number }, extra: string[] = []): string {
  const { findings, lineCount } = scanResult;
  const L = [`# ${title}`, "", pick(T.scanned(lineCount, findings.length)), ""];
  if (extra.length) L.push(...extra, "");
  if (!findings.length) L.push(pick(T.none), "", `## ${pick(T.collect)}`, "", "```", ...COLLECT, "```", "");
  findings.forEach((f, i) => {
    L.push(
      `## ${i + 1}. ${f.rule.id} (${f.rule.sev}${f.count > 1 ? `, ${f.count}x` : ""})`,
      "",
      `**${pick(T.matched)}**`,
      "",
      "```",
      ...f.lines,
      "```",
      "",
    );
    L.push(`**${pick(T.cause)}** ${pick(f.rule.c)}`, "", `**${pick(T.todo)}**`, "");
    f.rule.f.forEach((s, n) => L.push(`${n + 1}. ${pick(s)}`));
    if (f.rule.cmd?.length) L.push("", `**${pick(T.confirm)}**`, "", "```", ...f.rule.cmd, "```");
    L.push("");
  });
  L.push(`_${pick(T.note)}_`);
  return L.join("\n");
}

/** Parses `docker inspect` output (an array of objects, or one object). Returns null when the text is not JSON. */
export function parseInspect(text: string): Record<string, unknown>[] | null {
  const t = text.trim();
  if (!t.startsWith("[") && !t.startsWith("{")) return null;
  try {
    const v: unknown = JSON.parse(t);
    const arr = Array.isArray(v) ? v : [v];
    if (arr.length > 200) invalid("more than 200 objects");
    return arr.filter((x): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x));
  } catch {
    return null;
  }
}

export const obj = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
export const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
export const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** Nanoseconds to a short duration. */
export function dur(ns: number | null): string {
  if (ns === null) return "?";
  const s = ns / 1e9;
  return s >= 60 ? `${Math.round(s / 6) / 10}min` : `${Math.round(s * 10) / 10}s`;
}

export { isKh };
