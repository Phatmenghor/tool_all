/* Validation report shared by the validator tools. Never throws on a bad expression: it reports INVALID with the reasons. */
import type { Opts } from "../../shared/opts";
import { now } from "./clock";
import { acceptedBy, lint } from "./a-analyze";
import { DIALECTS, DIALECT_IDS, DIALECT_NAMES, type DialectId } from "./cron-dialects";
import { canonical } from "./cron-format";
import { nextRuns } from "./cron-next";
import { detectDialect, type Issue, type ParseResult } from "./cron-parse";
import {
  errorsOf,
  exprLines,
  explainText,
  issueText,
  langOf,
  parseLine,
  readWhen,
  readZone,
  runList,
  say,
  seedOpt,
  type Lang,
} from "./cron-common";
import { out } from "./spec";
import { UTC } from "./cron-zone";

export interface Verdict {
  line: string;
  command: string;
  pr: ParseResult;
  ok: boolean;
  errors: Issue[];
  warnings: Issue[];
  infos: Issue[];
}

export function verdictOf(line: string, dialect: DialectId | "auto", seed = "my-job"): Verdict {
  const lp = parseLine(line, dialect, seed);
  const errors = errorsOf(lp.pr);
  return {
    line: lp.expr,
    command: lp.command,
    pr: lp.pr,
    ok: lp.pr.ok,
    errors,
    warnings: lp.pr.issues.filter((i) => i.severity === "warning"),
    infos: lp.pr.issues.filter((i) => i.severity === "info"),
  };
}

export const seedFrom = (o: Opts): string => o.str("seed", "my-job") ?? "my-job";

/** Full validation text for one expression in a dialect. */
export function validateOne(o: Opts, text: string, dialect: DialectId | "auto", file = "validation.txt"): ReturnType<typeof out> {
  const lang = langOf(o);
  const lines = exprLines(text);
  if (!lines.length) return out(say(["Enter a cron expression.", "សូមបញ្ចូលកន្សោម cron។"], lang), file, { valid: false });
  const v = verdictOf(lines[0], dialect, seedFrom(o));
  const d = DIALECTS[v.pr.dialect];
  const res: string[] = [
    `${say(["Expression", "កន្សោម"], lang)}: ${v.line}`,
    `${say(["Checked as", "ត្រួតពិនិត្យជា"], lang)}: ${d.label}${dialect === "auto" ? ` (${say(["auto-detected", "រកឃើញដោយស្វ័យប្រវត្តិ"], lang)})` : ""}`,
  ];
  if (v.command) res.push(`${say(["Command part (ignored)", "ផ្នែកពាក្យបញ្ជា (មិនអើពើ)"], lang)}: ${v.command}`);
  if (!v.ok) {
    res.push("", `${say(["Result", "លទ្ធផល"], lang)}: INVALID`);
    for (const e of v.errors) res.push(`  ${issueText(e, lang)}`);
    const acc = acceptedBy(v.line).filter((a) => a.ok && a.id !== v.pr.dialect);
    if (acc.length)
      res.push(
        "",
        `${say(["This expression is valid in", "កន្សោមនេះត្រឹមត្រូវក្នុង"], lang)}: ${acc.map((a) => DIALECT_NAMES[a.id][0]).join(", ")}`,
      );
    return out(res.join("\n"), file, { valid: false, errors: v.errors.length });
  }
  res.push("", `${say(["Result", "លទ្ធផល"], lang)}: VALID`);
  const cron = v.pr.cron;
  if (cron) {
    const { zone, name } = readZone(o, cron.tz);
    const from = readWhen(o, "from", zone, now());
    res.push(
      `${say(["Normalized", "ទម្រង់ស្តង់ដារ"], lang)}: ${canonical(cron)}`,
      `${say(["Meaning", "អត្ថន័យ"], lang)}: ${explainText(cron, lang)}`,
    );
    const extra = lint(cron, zone, from).filter((i) => !v.pr.issues.includes(i));
    const all = [...v.warnings, ...v.infos, ...extra];
    if (all.length)
      res.push("", `${say(["Warnings and notes", "ការព្រមាន និងកំណត់ចំណាំ"], lang)}:`, ...all.map((i) => `  ${issueText(i, lang)}`));
    res.push("", `${say(["Next runs", "ការដំណើរការបន្ទាប់"], lang)} (${name}):`, runList(nextRuns(cron, from, 3, { zone }), lang));
  } else {
    for (const i of [...v.warnings, ...v.infos]) res.push(`  ${issueText(i, lang)}`);
  }
  return out(res.join("\n"), file, { valid: true, warnings: v.warnings.length });
}

export const dialectGuess = (line: string) => detectDialect(line);
export { UTC, DIALECT_IDS, seedOpt };
export type { Lang };
