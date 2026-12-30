/* Shared helpers of the Cloud and CI/CD scheduler generators: schedule reading per platform, YAML output, names and limit texts. */
import { stringify } from "yaml";
import { line, lim, tx, type Opts } from "./b-kit";
import { scheduleText } from "./b-dialect";
import { parseCron } from "./cron-parse";
import type { DialectId } from "./cron-dialects";
import { fail } from "./errors";

export const cloudLim = (platform: string, kh: string, extra = ""): import("./b-kit").Pair =>
  lim(
    `${platform} ${extra} Generated text only: nothing is created, deployed or contacted. Platform behaviour (minimum interval, delays, quotas, time zones) is described by the vendor documentation and can change; confirm in the platform before relying on it.`,
    `${kh} ${extra} បង្កើតតែអត្ថបទប៉ុណ្ណោះ គ្មានអ្វីត្រូវបានបង្កើត ដាក់ឲ្យប្រើ ឬទាក់ទងទេ។ ឥរិយាបថវេទិកា (ចន្លោះអប្បបរមា ការពន្យារ កូតា ល្វែងម៉ោង) ត្រូវបានពិពណ៌នាដោយឯកសារអ្នកផ្គត់ផ្គង់ ហើយអាចប្តូរ សូមបញ្ជាក់ក្នុងវេទិកាមុនពឹងផ្អែក។`,
  );

export const YAML = (o: unknown): string => stringify(o, { lineWidth: 0 }).trimEnd();

export const comment = (notes: string[], c = "#"): string => (notes.length ? `${notes.map((n) => `${c} ${n}`).join("\n")}\n` : "");

/** Reads the schedule for a platform: its own dialect, or a Unix cron converted with notes. */
export function platformSchedule(o: Opts, target: DialectId, def: string, key = "schedule") {
  return scheduleText(line(o, key, def, true), target, line(o, "name", "job"));
}

export const schedOpt = (
  def: string,
  en = "Schedule as a Unix 5-field cron (or the platform's own syntax).",
  kh = "កាលវិភាគជា cron Unix 5 វាល (ឬវាក្យសម្ព័ន្ធផ្ទាល់របស់វេទិកា)។",
) => tx("schedule", def, en, kh);

/** Validates an EventBridge rate()/at()/cron() text or converts a Unix cron into cron(). */
export function eventBridgeExpr(text: string): { expr: string; notes: string[]; kind: "cron" | "rate" | "at" } {
  const t = text.trim().replace(/\s+/g, " ");
  if (/^(rate|at)\s*\(/i.test(t)) {
    const pr = parseCron(t, "eventbridge");
    if (!pr.ok) fail("bBadSchedule", { detail: pr.issues.find((i) => i.severity === "error")?.msg[0] ?? "invalid" });
    return { expr: t.replace(/\s*\(\s*/, "(").replace(/\s*\)$/, ")"), notes: [], kind: /^rate/i.test(t) ? "rate" : "at" };
  }
  const bare = /^cron\s*\(/i.test(t) ? t : t;
  const s = scheduleText(bare, "eventbridge");
  return { expr: s.expr.startsWith("cron(") ? s.expr : `cron(${s.expr})`, notes: s.notes, kind: "cron" };
}

/** Resource name safe for CloudFormation logical ids and similar. */
export function logicalId(o: Opts, key: string, def: string): string {
  const v = line(o, key, def, true);
  if (!/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(v)) fail("bBadName", { name: key });
  return v;
}

/** Name used for cloud resources (letters, digits, dash, underscore, dot). */
export function resName(o: Opts, key: string, def: string): string {
  const v = line(o, key, def, true);
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/.test(v)) fail("bBadName", { name: key });
  return v;
}

/** An https URL without credentials, query secrets or shell metacharacters. */
export function safeUrl(o: Opts, key: string, def: string): string {
  const v = line(o, key, def, true);
  if (
    !/^https?:\/\/[A-Za-z0-9.-]+(:\d+)?(\/[A-Za-z0-9._~!$&()*+,;=:@%/-]*)?(\?[A-Za-z0-9._~!$&()*+,;=:@%/?-]*)?$/.test(v) ||
    v.includes("'")
  )
    fail("bBadUrl", { value: v.slice(0, 40) });
  if (/^https?:\/\/[^/]*@/.test(v)) fail("bUrlCredentials");
  if (/[?&](token|key|secret|password|sig|signature|apikey|api_key)=/i.test(v)) fail("bUrlSecret");
  return v;
}
