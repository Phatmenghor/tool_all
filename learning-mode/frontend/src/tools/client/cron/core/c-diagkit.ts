/* Cron troubleshooting analyzers. Each tool matches known patterns in pasted text (syslog, journal, cron mail, crontab -l, kubectl describe,
 * systemctl status ...) and lists the evidence lines that matched. A match is a lead to check, never a diagnosis, and nothing is executed. */
import type { CronTool } from "./spec";
import { h2, inputD, isKh, out, pick, tool, type Pair } from "./c-kit";
import { bilingual, table } from "./c-log";
import { diagnose, type Found, type Topic } from "./c-diag";
import { lintCrontab, parseCrontab } from "./b-crontab";

export const DIAG_LIMIT: Pair = [
  "Pattern matching on the text you paste: it lists known causes whose typical message appears, with the matching line, so you know where to look. It cannot see your system, so it never confirms a cause, and a log without the typical message gives no result (which is not proof that nothing is wrong). Nothing is run or fetched. Up to 100,000 lines; secret-looking values in evidence lines are masked.",
  "ផ្គូផ្គងលំនាំលើអត្ថបទដែលអ្នកបិទភ្ជាប់៖ វារាយមូលហេតុដែលស្គាល់ដែលសារធម្មតារបស់វាលេចឡើង ជាមួយបន្ទាត់ដែលត្រូវគ្នា ដើម្បីឲ្យអ្នកដឹងកន្លែងមើល។ វាមើលមិនឃើញប្រព័ន្ធរបស់អ្នក ដូច្នេះវាមិនដែលបញ្ជាក់មូលហេតុទេ ហើយកំណត់ហេតុដែលគ្មានសារធម្មតាមិនផ្តល់លទ្ធផល (ដែលមិនមែនជាភស្តុតាងថាគ្មានអ្វីខុសទេ)។ គ្មានអ្វីត្រូវបានដំណើរការ ឬទាញយកទេ។ រហូតដល់ 100,000 បន្ទាត់៖ តម្លៃដែលមើលទៅជាអាថ៌កំបាំងក្នុងបន្ទាត់ភស្តុតាងត្រូវបានបិទបាំង។",
];
export const REFS = ["man-crontab-5", "man-cron-8"];

export const DIAG_IN = (what: Pair) => inputD(what);

export function causesSection(found: Found[]): string {
  if (found.length === 0)
    return bilingual(
      "No known pattern matched. That does not mean nothing is wrong: read the whole log, then check the schedule, the user, the time zone and the permissions.",
      "គ្មានលំនាំដែលស្គាល់ត្រូវគ្នាទេ។ នោះមិនមានន័យថាគ្មានអ្វីខុសទេ៖ អានកំណត់ហេតុទាំងមូល បន្ទាប់មកពិនិត្យកាលវិភាគ អ្នកប្រើ ល្វែងម៉ោង និងសិទ្ធិ។",
    );
  const rows = found
    .slice(0, 40)
    .map((f, i) => [
      i + 1,
      pick(f.rule.cause),
      `${f.count}`,
      `${isKh() ? "បន្ទាត់" : "line"} ${f.firstLine}: \`${f.evidence.replace(/`/g, "'").replace(/\|/g, "\\|")}\``,
      pick(f.rule.check),
    ]);
  const headings = isKh()
    ? ["#", "មូលហេតុដែលអាចមាន", "ចំនួនបន្ទាត់", "ភស្តុតាងដំបូង", "អ្វីដែលត្រូវពិនិត្យ"]
    : ["#", "possible cause", "lines", "first evidence", "what to check"];
  return table(headings, rows, 40);
}

const foot = (): string =>
  bilingual(
    "These are possible causes found by matching text, ordered by how many lines matched. They are leads, not a diagnosis: confirm each on the host before changing anything.",
    "ទាំងនេះជាមូលហេតុដែលអាចមានរកឃើញដោយផ្គូផ្គងអត្ថបទ តម្រៀបតាមចំនួនបន្ទាត់ដែលត្រូវគ្នា។ ពួកវាជាចំណុចនាំមុខ មិនមែនការធ្វើរោគវិនិច្ឆ័យទេ៖ បញ្ជាក់នីមួយៗលើម៉ាស៊ីនមុនផ្លាស់ប្តូរអ្វី។",
  );

/** The structural findings of a pasted crontab (only when the text contains at least one job line). */
function crontabFindings(text: string, ids: readonly string[] | "all"): string[] {
  if (text.length > 5_000_000) return [];
  const f = parseCrontab(text, false);
  if (!f.entries.some((e) => e.kind === "job")) return [];
  const sys = f.entries.some((e) => e.kind === "job" && e.user !== undefined);
  void sys;
  return lintCrontab(f, false)
    .filter((x) => ids === "all" || ids.includes(x.rule))
    .slice(0, 40)
    .map((x) => `- [${x.severity}] ${isKh() ? "បន្ទាត់" : "line"} ${x.line}: ${x.message} (${x.rule})`);
}

export interface Row {
  kh: string;
  ovEn: string;
  ovKh: string;
  useEn: string;
  useKh: string;
  topics: Topic[];
  /** crontab lint rule ids to show ("all" for every one) */
  lint?: readonly string[] | "all";
  related: string[];
  s1: string;
  s2: string;
  refs?: string[];
  inEn?: string;
  inKh?: string;
}

export const titleOf = (slug: string): string =>
  slug
    .replace(/-/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase())
    .replace(/\bcron\b/i, "Cron");

export function diagTool(slug: string, r: Row): CronTool {
  return tool({
    kh: r.kh,
    ov: [r.ovEn, r.ovKh],
    use: [r.useEn, r.useKh],
    limit: DIAG_LIMIT,
    input: true,
    options: [
      DIAG_IN([
        r.inEn ?? "Paste log lines, cron mail, a crontab or command output.",
        r.inKh ?? "បិទភ្ជាប់បន្ទាត់កំណត់ហេតុ សំបុត្រ cron crontab ឬលទ្ធផលពាក្យបញ្ជា។",
      ]),
    ],
    samples: [{ input: r.s1 }, { input: r.s2 }],
    related: r.related,
    refs: r.refs ?? REFS,
    run: (_o, text) => {
      const found = diagnose(text, r.topics);
      const lint = r.lint ? crontabFindings(text, r.lint) : [];
      return out(
        [
          `# ${isKh() ? r.kh : titleOf(slug)}`,
          "",
          h2("Possible causes", "មូលហេតុដែលអាចមាន"),
          "",
          causesSection(found),
          ...(lint.length ? ["", h2("Crontab checks", "ការត្រួតពិនិត្យ crontab"), "", ...lint] : []),
          "",
          foot(),
        ].join("\n"),
        "cron-troubleshooting.md",
        { matched: found.length },
        "text/markdown",
      );
    },
  });
}
