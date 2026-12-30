/* The common conversion run: parse each line, convert, list what was lost or changed, and verify the result by comparing run times. */
import type { Opts } from "../../shared/opts";
import { now } from "./clock";
import { verifyExprs } from "./a-conv";
import { DIALECTS, DIALECT_IDS, DIALECT_NAMES, type DialectId } from "./cron-dialects";
import { convertCron, type Conversion } from "./cron-format";
import { errorsOf, exprLines, langOf, parseLine, say, type Lang } from "./cron-common";
import type { Cron } from "./cron-parse";
import { out, type Pair } from "./spec";
import { T } from "./a-kit";

export const CONV_LIMIT = T(
  "Converts the text of a schedule between dialects. Everything that is lost or changed (seconds, years, L/W/#, time zone, the day-of-month/day-of-week rule) is listed under the result, and when the target cannot say the same thing the answer is 'cannot convert' instead of a different schedule. After converting, the tool re-reads the result and compares the next 60 run times with the source (in UTC, or in the zone of the expression) - a check of the text, not of how your platform behaves. Nothing is executed.",
  "បម្លែងអត្ថបទនៃកាលវិភាគរវាងគ្រាមភាសា។ អ្វីៗដែលបាត់បង់ ឬប្តូរ (វិនាទី ឆ្នាំ L/W/# តំបន់ម៉ោង ច្បាប់ថ្ងៃក្នុងខែ/ថ្ងៃក្នុងសប្តាហ៍) ត្រូវបានរាយក្រោមលទ្ធផល ហើយពេលគោលដៅមិនអាចនិយាយដូចគ្នា ចម្លើយគឺ 'មិនអាចបម្លែង' ជំនួសកាលវិភាគខុសគ្នា។ បន្ទាប់ពីបម្លែង ឧបករណ៍អានលទ្ធផលឡើងវិញ ហើយប្រៀបធៀបម៉ោងដំណើរការ 60 បន្ទាប់ជាមួយប្រភព (ជា UTC ឬក្នុងតំបន់នៃកន្សោម) ជាការពិនិត្យអត្ថបទ មិនមែនអាកប្បកិរិយារបស់វេទិកាអ្នកទេ។ គ្មានអ្វីដំណើរការទេ។",
);

export interface PostResult {
  expressions: string[];
  notes?: { kind: "lost" | "changed" | "info"; msg: Pair }[];
  cannot?: Pair;
}
export interface RunConv {
  src: DialectId | "auto";
  target?: DialectId;
  file: string;
  post?: (o: Opts, c: Cron, conv: Conversion) => PostResult;
  compact?: boolean;
}

export function runConversion(o: Opts, text: string, spec: RunConv) {
  const lang: Lang = langOf(o);
  const src = o.choice("dialect", ["auto", ...DIALECT_IDS] as const, spec.src);
  const target = spec.target ?? o.choice("target", DIALECT_IDS, "quartz");
  const lines = exprLines(text).slice(0, 2000);
  if (!lines.length) return out(say(["Enter at least one expression.", "សូមបញ្ចូលកន្សោមយ៉ាងហោចណាស់មួយ។"], lang), spec.file, { converted: 0 });
  const res: string[] = [];
  let ok = 0;
  let bad = 0;
  const seed = o.str("seed", "my-job") ?? "my-job";
  for (const line of lines) {
    const lp = parseLine(line, src, seed);
    if (!lp.pr.ok || !lp.pr.cron) {
      bad += 1;
      const e = errorsOf(lp.pr)[0];
      res.push(
        `${lp.expr}\n  ${say(["INVALID", "មិនត្រឹមត្រូវ"], lang)}: ${e ? say(e.msg, lang) : say(["not a calendar cron expression (rate(), at() and @reboot cannot be converted)", "មិនមែនជាកន្សោម cron ប្រតិទិនទេ (rate() at() និង @reboot មិនអាចបម្លែង)"], lang)}`,
      );
      continue;
    }
    const c = lp.pr.cron;
    const conv = convertCron(c, target);
    let exprs = conv.expressions;
    let notes = conv.notes;
    let cannot: Pair | undefined = conv.ok ? undefined : conv.error;
    if (conv.ok && spec.post) {
      const p = spec.post(o, c, conv);
      exprs = p.expressions;
      notes = [...conv.notes, ...(p.notes ?? [])];
      cannot = p.cannot;
    }
    if (cannot) {
      bad += 1;
      res.push(
        `${lp.expr}  (${DIALECT_NAMES[c.dialect][0]} -> ${DIALECT_NAMES[target][0]})\n  ${say(["CANNOT CONVERT", "មិនអាចបម្លែង"], lang)}: ${say(cannot, lang)}`,
      );
      continue;
    }
    ok += 1;
    const v = verifyExprs(c, exprs, target, undefined, now());
    const block = [`${lp.expr}  (${DIALECT_NAMES[c.dialect][0]} -> ${DIALECT_NAMES[target][0]})`, ...exprs.map((e) => `  ${e}`)];
    if (exprs.length > 1)
      block.push(
        `  ${say(["Use all of these lines together (they add up to the same schedule).", "ប្រើបន្ទាត់ទាំងអស់ជាមួយគ្នា (ពួកវាបូករួមជាកាលវិភាគដូចគ្នា)។"], lang)}`,
      );
    if (!spec.compact) {
      for (const n of notes.filter((x) => x.kind !== "info"))
        block.push(`  - [${n.kind === "lost" ? say(["lost", "បាត់បង់"], lang) : say(["changed", "ប្តូរ"], lang)}] ${say(n.msg, lang)}`);
      for (const n of notes.filter((x) => x.kind === "info")) block.push(`  - ${say(n.msg, lang)}`);
      block.push(`  ${v.status === "same" ? "OK" : v.status === "differs" ? "!!" : "??"} ${say(v.detail, lang)}`);
    } else {
      const lc = notes.filter((x) => x.kind !== "info");
      if (lc.length) block.push(`  - ${lc.map((n) => `[${n.kind}] ${say(n.msg, lang)}`).join(" | ")}`);
      if (v.status !== "same") block.push(`  ${v.status === "differs" ? "!! " : "?? "}${say(v.detail, lang)}`);
    }
    res.push(block.join("\n"));
  }
  const head = `${lines.length} ${say(["expression(s)", "កន្សោម"], lang)}: ${ok} ${say(["converted", "បានបម្លែង"], lang)}, ${bad} ${say(["not converted", "មិនបានបម្លែង"], lang)}`;
  return out([head, "", res.join("\n\n")].join("\n"), spec.file, { converted: ok, failed: bad });
}
export { DIALECTS };
