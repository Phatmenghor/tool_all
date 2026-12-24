/* Test result readers (JUnit XML, Newman JSON, simple PASS/FAIL lines) and the Markdown / HTML summary. The XML reader is a small tolerant
 * scanner: it never resolves entities beyond the five predefined ones and numeric references, never loads DTDs, and caps the work. */
import { htmlEsc, mdCell } from "./codeesc";
import { isObj } from "./mockdata";
import { fail } from "./spec";

export interface TestResult {
  suite: string;
  name: string;
  status: "passed" | "failed" | "skipped";
  timeMs: number;
  message?: string;
}

const decode = (s: string): string =>
  s
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, h: string) => (parseInt(h, 16) <= 0x10ffff ? String.fromCodePoint(parseInt(h, 16)) : ""))
    .replace(/&#(\d+);/g, (_m, d: string) => (Number(d) <= 0x10ffff ? String.fromCodePoint(Number(d)) : ""))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

function attrs(src: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of src.matchAll(/([A-Za-z_:][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/g)) out[m[1]] = decode(m[3] ?? m[4] ?? "");
  return out;
}

const MAX_RESULTS = 20000;

export function parseJunit(xml: string): TestResult[] {
  const results: TestResult[] = [];
  const suites: string[] = [];
  const re = /<(\/?)([A-Za-z_][\w:.-]*)([^>]*?)(\/?)>|<!\[CDATA\[([\s\S]*?)\]\]>|([^<]+)/g;
  let cur: { suite: string; name: string; timeMs: number; status: TestResult["status"]; message?: string } | null = null;
  let capture: "message" | null = null;
  let m: RegExpExecArray | null;
  let guard = 0;
  while ((m = re.exec(xml)) && guard++ < 400000) {
    if (m[2]) {
      const closing = m[1] === "/";
      const tag = m[2].toLowerCase();
      const self = m[4] === "/";
      if (!closing) {
        const a = attrs(m[3]);
        if (tag === "testsuite") suites.push(a.name ?? "suite");
        else if (tag === "testcase") {
          cur = {
            suite: a.classname || suites[suites.length - 1] || "suite",
            name: a.name ?? "(unnamed)",
            timeMs: Math.round(Number(a.time ?? 0) * 1000) || 0,
            status: "passed",
          };
          if (self) {
            results.push({ ...cur });
            cur = null;
          }
        } else if (cur && (tag === "failure" || tag === "error")) {
          cur.status = "failed";
          cur.message = a.message ?? a.type ?? tag;
          capture = self ? null : "message";
        } else if (cur && tag === "skipped") cur.status = "skipped";
      } else if (tag === "testsuite") suites.pop();
      else if (tag === "testcase" && cur) {
        results.push({ ...cur });
        cur = null;
        capture = null;
      } else if (tag === "failure" || tag === "error") capture = null;
    } else if (cur && capture === "message" && (m[5] ?? m[6])) {
      const text = decode((m[5] ?? m[6]).trim());
      if (text && !(cur.message ?? "").includes(text))
        cur.message = `${cur.message ?? ""}${cur.message ? ": " : ""}${text.split("\n")[0]}`.slice(0, 400);
    }
    if (results.length > MAX_RESULTS) return fail("TOO_MANY", ["More than {n} test results.", "លទ្ធផលតេស្តច្រើនជាង {n}។"], { n: MAX_RESULTS });
  }
  return results;
}

export function parseNewman(text: string): TestResult[] {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    return [];
  }
  const run = isObj(j) ? (isObj(j.run) ? j.run : j) : null;
  const execs = run && Array.isArray(run.executions) ? run.executions : [];
  const out: TestResult[] = [];
  for (const e of execs.slice(0, MAX_RESULTS)) {
    if (!isObj(e)) continue;
    const item = isObj(e.item) && typeof e.item.name === "string" ? e.item.name : "request";
    const time = isObj(e.response) && typeof e.response.responseTime === "number" ? e.response.responseTime : 0;
    const asserts = Array.isArray(e.assertions) ? e.assertions : [];
    if (!asserts.length) out.push({ suite: item, name: "(request)", status: "passed", timeMs: time });
    for (const a of asserts) {
      if (!isObj(a)) continue;
      const err = isObj(a.error) ? a.error : null;
      out.push({
        suite: item,
        name: String(a.assertion ?? "assertion"),
        status: err ? "failed" : a.skipped === true ? "skipped" : "passed",
        timeMs: time,
        ...(err ? { message: String(err.message ?? err.test ?? "failed").slice(0, 400) } : {}),
      });
    }
  }
  return out;
}

export function parseSimple(text: string): TestResult[] {
  const out: TestResult[] = [];
  for (const raw of text.split(/\n/).slice(0, MAX_RESULTS)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(PASS|PASSED|OK|FAIL|FAILED|ERROR|SKIP|SKIPPED)\b[:\s]+(.*?)(?:\s+(\d+(?:\.\d+)?)\s*(ms|s))?(?:\s+[-:]\s+(.*))?$/i.exec(
      line,
    );
    if (!m)
      return fail(
        "BAD_RESULT_LINE",
        [
          '"{l}" is not a result line: PASS|FAIL|SKIP name [120ms] [- message].',
          '"{l}" មិនមែនជាបន្ទាត់លទ្ធផលទេ៖ PASS|FAIL|SKIP name [120ms] [- message]។',
        ],
        { l: line.slice(0, 60) },
      );
    const k = m[1].toUpperCase();
    const t = m[3] ? Number(m[3]) * (m[4].toLowerCase() === "s" ? 1000 : 1) : 0;
    out.push({
      suite: "results",
      name: m[2].trim(),
      status: /^(PASS|OK)/.test(k) ? "passed" : /^SKIP/.test(k) ? "skipped" : "failed",
      timeMs: Math.round(t),
      ...(m[5] ? { message: m[5] } : {}),
    });
  }
  return out;
}

export function parseResults(text: string): { results: TestResult[]; format: "junit" | "newman" | "simple" } {
  const t = text.trim();
  if (t.startsWith("<")) return { results: parseJunit(t), format: "junit" };
  if (t.startsWith("{")) return { results: parseNewman(t), format: "newman" };
  return { results: parseSimple(t), format: "simple" };
}

export interface Summary {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  passRate: number;
  totalMs: number;
  slowest: TestResult[];
  failures: TestResult[];
  bySuite: { suite: string; total: number; failed: number; ms: number }[];
}

export function summarize(results: TestResult[], top = 5): Summary {
  const passed = results.filter((r) => r.status === "passed").length;
  const failed = results.filter((r) => r.status === "failed").length;
  const skipped = results.length - passed - failed;
  const ran = passed + failed;
  const suites = new Map<string, { suite: string; total: number; failed: number; ms: number }>();
  for (const r of results) {
    const s = suites.get(r.suite) ?? { suite: r.suite, total: 0, failed: 0, ms: 0 };
    s.total++;
    s.ms += r.timeMs;
    if (r.status === "failed") s.failed++;
    suites.set(r.suite, s);
  }
  return {
    total: results.length,
    passed,
    failed,
    skipped,
    passRate: ran ? Math.round((passed / ran) * 1000) / 10 : 0,
    totalMs: results.reduce((a, r) => a + r.timeMs, 0),
    slowest: [...results].sort((a, b) => b.timeMs - a.timeMs).slice(0, top),
    failures: results.filter((r) => r.status === "failed"),
    bySuite: [...suites.values()].sort((a, b) => b.failed - a.failed || b.ms - a.ms).slice(0, 50),
  };
}

export function toMarkdown(title: string, s: Summary): string {
  const L = [
    `# ${mdCell(title)}`,
    "",
    `**Pass rate: ${s.passRate}%** (${s.passed} passed, ${s.failed} failed, ${s.skipped} skipped, ${s.total} total) in ${s.totalMs} ms`,
    "",
  ];
  L.push(
    "## By suite",
    "",
    "| Suite | Tests | Failed | Time (ms) |",
    "| --- | ---: | ---: | ---: |",
    ...s.bySuite.map((x) => `| ${mdCell(x.suite)} | ${x.total} | ${x.failed} | ${x.ms} |`),
    "",
  );
  L.push(
    "## Slowest",
    "",
    "| Test | Time (ms) |",
    "| --- | ---: |",
    ...s.slowest.map((x) => `| ${mdCell(x.suite + " > " + x.name)} | ${x.timeMs} |`),
    "",
  );
  L.push(
    "## Failures",
    "",
    ...(s.failures.length
      ? s.failures.map((x) => `- **${mdCell(x.suite + " > " + x.name)}**: ${mdCell(x.message ?? "failed")}`)
      : ["None."]),
    "",
  );
  return L.join("\n");
}

export function toHtml(title: string, s: Summary): string {
  const e = htmlEsc;
  const rows = (xs: string[][]) => xs.map((r) => `<tr>${r.map((c) => `<td>${e(c)}</td>`).join("")}</tr>`).join("\n");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${e(title)}</title>
<style>body{font:14px system-ui,sans-serif;margin:2rem;color:#1b1f24}table{border-collapse:collapse;margin:1rem 0}td,th{border:1px solid #d0d7de;padding:.3rem .6rem;text-align:left}.bad{color:#b42318}.ok{color:#067647}</style></head><body>
<h1>${e(title)}</h1>
<p class="${s.failed ? "bad" : "ok"}"><strong>Pass rate: ${s.passRate}%</strong> (${s.passed} passed, ${s.failed} failed, ${s.skipped} skipped, ${s.total} total) in ${s.totalMs} ms</p>
<h2>By suite</h2><table><tr><th>Suite</th><th>Tests</th><th>Failed</th><th>Time (ms)</th></tr>
${rows(s.bySuite.map((x) => [x.suite, String(x.total), String(x.failed), String(x.ms)]))}</table>
<h2>Slowest</h2><table><tr><th>Test</th><th>Time (ms)</th></tr>
${rows(s.slowest.map((x) => [`${x.suite} > ${x.name}`, String(x.timeMs)]))}</table>
<h2>Failures</h2>${s.failures.length ? `<table><tr><th>Test</th><th>Message</th></tr>\n${rows(s.failures.map((x) => [`${x.suite} > ${x.name}`, x.message ?? "failed"]))}</table>` : "<p>None.</p>"}
</body></html>
`;
}
