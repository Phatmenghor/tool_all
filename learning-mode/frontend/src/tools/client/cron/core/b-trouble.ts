import { cronKh } from "./b-kit";
/* Rule engine shared by the troubleshooting tools of agent B (systemd timers, Docker cron, Kubernetes CronJobs).
 * It matches known patterns in pasted text and reports the evidence line. It never claims certainty. */

export interface Rule {
  id: string;
  re: RegExp;
  cause: string;
  fix: string;
}

export interface Match {
  id: string;
  cause: string;
  fix: string;
  evidence: string;
  line: number;
}

/** Returns every rule that matched with the first matching line as evidence (long lines are cut). */
export function analyzeText(text: string, rules: readonly Rule[]): Match[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: Match[] = [];
  for (const r of rules) {
    for (let i = 0; i < lines.length && i < 100_000; i++) {
      const l = lines[i];
      if (l.length > 4000) continue;
      if (r.re.test(l)) {
        out.push({ id: r.id, cause: r.cause, fix: r.fix, evidence: l.trim().slice(0, 200), line: i + 1 });
        break;
      }
    }
  }
  return out;
}

export function troubleReport(text: string, rules: readonly Rule[], subject: string) {
  const matches = analyzeText(text, rules);
  return {
    subject,
    matched: matches.length,
    note:
      matches.length === 0
        ? cronKh()
          ? "រកមិនឃើញលំនាំដែលស្គាល់ទេ។ បញ្ហាអាចនៅតែមាន។ សូមអានកំណត់ហេតុទាំងមូល ហើយពិនិត្យកាលវិភាគ តំបន់ពេលវេលា និងសិទ្ធិ។"
          : "No known pattern matched. This does not mean there is no problem: read the full log, and check the schedule, the time zone and the permissions."
        : cronKh()
          ? "នេះជាមូលហេតុដែលអាចកើតមាន ដោយផ្អែកលើលំនាំក្នុងអត្ថបទដែលអ្នកបានបិទភ្ជាប់។ សូមប្រើជាតម្រុយសម្រាប់ពិនិត្យ មិនមែនជាការសន្និដ្ឋានទេ។"
          : "These are possible causes found by pattern matching on the text you pasted. Treat them as leads to check, not as a diagnosis.",
    possibleCauses: matches,
  };
}
