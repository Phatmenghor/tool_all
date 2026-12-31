/* Rule engine of the troubleshooting tools (agent D): pasted error text is matched against documented error patterns. The result lists the
 * evidence lines that matched, the likely causes (never a certainty) and the safe fix first. Nothing is executed and secrets are masked. */
import { maskSecrets, textLines } from "./d-kit";

export interface Rule {
  id: string;
  /** Tool tags this rule belongs to (a tool shows the rules whose tags intersect its own). */
  tags: readonly string[];
  /** The rule fires when any pattern matches a line. */
  test: readonly RegExp[];
  title: string;
  /** Likely causes, most common first. */
  why: readonly string[];
  /** Safe fixes, in the order to try them. Placeholders: {remote} {branch} {host} {path} {os}. */
  fix: readonly string[];
  /** Commands (read-only first). Placeholders as above. */
  cmds?: readonly string[];
  /** Per OS extra commands. */
  os?: Partial<Record<"linux" | "macos" | "windows", readonly string[]>>;
  /** A clearly labelled unsafe last resort, shown only after the safe fixes. */
  unsafe?: string;
  /** Docs key for the references list. */
  ref?: string;
}

export interface Match {
  rule: Rule;
  evidence: string[];
}

export interface Vars {
  remote: string;
  branch: string;
  host: string;
  path: string;
  os: "linux" | "macos" | "windows";
}

export function diagnose(text: string, rules: readonly Rule[]): Match[] {
  const lines = textLines(text);
  const res: Match[] = [];
  for (const rule of rules) {
    const ev: string[] = [];
    for (const l of lines) {
      if (!l.trim()) continue;
      if (rule.test.some((re) => re.test(l))) {
        const m = maskSecrets(l.trim()).slice(0, 200);
        if (!ev.includes(m)) ev.push(m);
        if (ev.length >= 3) break;
      }
    }
    if (ev.length) res.push({ rule, evidence: ev });
  }
  return res;
}

const fill = (s: string, v: Vars): string => s.replace(/\{(remote|branch|host|path|os)\}/g, (_m, k: keyof Vars) => v[k]);

export function renderDiagnosis(name: string, matches: readonly Match[], others: readonly Match[], v: Vars): string {
  const L: string[] = [`${name}`, "=".repeat(Math.min(name.length, 72)), ""];
  if (!matches.length) {
    L.push("No known pattern of this tool matched the text.");
    if (others.length) {
      L.push("", "The text does match other known errors, shown below. Use the analyzer named for them for more detail:");
      matches = others;
    } else
      L.push(
        "",
        "Nothing recognised. Next steps that are safe:",
        "- Re-run the failing command with tracing and paste the new output (secrets are masked here, but check before sharing):",
        "    GIT_TRACE=1 GIT_CURL_VERBOSE=1 git <your command>     # bash",
        "    $env:GIT_TRACE=1; $env:GIT_CURL_VERBOSE=1; git <your command>   # PowerShell",
        "- Check the version and configuration: git --version; git config --list --show-origin",
        "- Read the first error line, not the last: later lines are often consequences.",
      );
  }
  matches.forEach((m, i) => {
    const r = m.rule;
    L.push(
      "",
      `${i + 1}. ${r.title}`,
      "   Evidence that matched:",
      ...m.evidence.map((e) => `   > ${e}`),
      "   Likely causes (not certain; check each):",
      ...r.why.map((w) => `   - ${fill(w, v)}`),
    );
    L.push("   Safe fix, in this order:", ...r.fix.map((f, j) => `   ${j + 1}) ${fill(f, v)}`));
    const cmds = [...(r.cmds ?? []), ...(r.os?.[v.os] ?? [])];
    if (cmds.length) L.push("   Commands:", ...cmds.map((c) => `     ${fill(c, v)}`));
    if (r.unsafe) L.push("   UNSAFE last resort (diagnostic only, never commit it):", `     ${fill(r.unsafe, v)}`);
  });
  L.push(
    "",
    "These are likely explanations from the text you pasted, not a diagnosis of your machine. Run read-only commands first and keep a backup before anything that changes history or files.",
  );
  return L.join("\n");
}
