/* Docker Tools: log viewers and analyzers, log driver configuration generators (agent B). Pasted text is only read, never sent anywhere. */
import {
  O,
  bo,
  clip,
  cmt,
  doc,
  fail,
  fmtBytes,
  join,
  lim,
  mk,
  nu,
  out,
  pct,
  plain,
  round,
  se,
  shellOf,
  str,
  top,
  ta,
  tx,
  warn,
  listOpt,
  type DockerTool,
} from "../core/b-kit";
import { checkLogOpts, composeLogging, daemonJson, runLine } from "../core/b-logging";
import {
  countBy,
  isContinuation,
  iso,
  levelRank,
  normalizeMsg,
  parseLogs,
  parseTs,
  stripAnsi,
  type Level,
  type LogLine,
} from "../core/b-logs";
import { monitoringMoreTools } from "./monitoring-more";
import { monitoringStackTools } from "./monitoring-stack";

const LOG_REFS = ["logging", "cli-reference"];
const LV = ["trace", "debug", "info", "notice", "warn", "error", "fatal"] as const;
const SAMPLE_LOG =
  "2026-01-02T03:04:05.123456789Z server listening on :8080\n2026-01-02T03:04:07.500000000Z [WARN] slow request /api/items took 1203ms\n2026-01-02T03:04:09.000000000Z ERROR failed to connect to db: connection refused\n  at connect (db.js:12:5)\n  at main (app.js:4:1)\n2026-01-02T03:05:01.000000000Z ERROR failed to connect to db: connection refused\n2026-01-02T03:05:30.000000000Z INFO request completed status=200";
const SAMPLE_JSON =
  '{"level":"info","ts":"2026-01-02T03:04:05Z","msg":"started","port":8080}\n{"level":"error","ts":"2026-01-02T03:04:09Z","msg":"db down","err":"connection refused"}\n{"log":"plain line from json-file\\n","stream":"stderr","time":"2026-01-02T03:04:10.000000000Z"}';
const ANA = (en: string, kh: string) => lim("ana", en, kh);
const LIMIT_LINES = nu("limit", 200, 1, 5000, "Maximum rows to show.", "ចំនួនជួរអតិបរមាដែលត្រូវបង្ហាញ។");
const MIN_LEVEL = se("level", ["any", ...LV], "any", "Show this level and above.", "បង្ហាញកម្រិតនេះ និងខ្ពស់ជាងនេះ។");
const GUESS = " Levels and times are guessed from the text of each line: a line without them is shown as unknown.";
const GUESS_KH = " កម្រិត និងពេលវេលាត្រូវបានទាយពីអត្ថបទនៃបន្ទាត់នីមួយៗ៖ បន្ទាត់ដែលគ្មានវាត្រូវបានបង្ហាញជា unknown។";
const minOk = (l: LogLine, min: string): boolean => min === "any" || levelRank(l.level) >= levelRank(min as Level);
const dur = (ms: number): string =>
  ms < 1000
    ? `${ms}ms`
    : ms < 60000
      ? `${round(ms / 1000, 1)}s`
      : ms < 3600000
        ? `${round(ms / 60000, 1)}min`
        : `${round(ms / 3600000, 1)}h`;
const span = (ls: LogLine[]): { first: number | null; last: number | null } => {
  const t = ls.map((l) => l.ts).filter((x): x is number => x !== null);
  return t.length ? { first: Math.min(...t), last: Math.max(...t) } : { first: null, last: null };
};
const levelCounts = (ls: LogLine[]): Record<string, number> => Object.fromEntries(countBy(ls, (l) => l.level));
const row = (l: LogLine) => ({
  line: l.n,
  time: l.ts !== null ? iso(l.ts) : "",
  level: l.level,
  stream: l.stream || undefined,
  message: clip(l.msg, 300),
});

export const monitoringTools: Record<string, DockerTool> = {
  "docker-logs-viewer": mk({
    kh: "កម្មវិធីមើល log របស់ Docker",
    ov: [
      "Shows pasted docker logs (plain, 'docker logs -t', json-file lines or JSON application logs) as a table with time, level, stream and message, with level counts and the time span.",
      "បង្ហាញ log docker ដែលបានបិទភ្ជាប់ (ធម្មតា 'docker logs -t' បន្ទាត់ json-file ឬ log កម្មវិធី JSON) ជាតារាងមានពេល កម្រិត stream និងសារ ជាមួយចំនួនតាមកម្រិត និងចន្លោះពេល។",
    ],
    use: [
      "Paste the output of 'docker logs -t NAME'. ANSI colours are removed.",
      "បិទភ្ជាប់លទ្ធផលនៃ 'docker logs -t NAME'។ ពណ៌ ANSI ត្រូវបានដកចេញ។",
    ],
    lim: ANA(`Reads only the text you paste.${GUESS}`, `អានតែអត្ថបទដែលអ្នកបិទភ្ជាប់។${GUESS_KH}`),
    opts: [MIN_LEVEL, LIMIT_LINES],
    s: [{ input: SAMPLE_LOG }, { input: SAMPLE_JSON, level: "warn", limit: 50 }],
    rel: ["docker-logs-analyzer", "docker-logs-filter", "docker-json-log-viewer"],
    refs: LOG_REFS,
    run: (o, text) => {
      const ls = parseLogs(text);
      if (ls.length === 0) fail("bNoData", { what: "log line" });
      const shown = ls.filter((l) => minOk(l, o.str("level", "any") ?? "any"));
      const { first, last } = span(ls);
      return {
        lines: ls.length,
        shown: shown.length,
        levels: levelCounts(ls),
        from: first !== null ? iso(first) : "(no timestamps)",
        to: last !== null ? iso(last) : "",
        rows: shown.slice(0, o.int("limit", 200, 1, 5000)).map(row),
      };
    },
  }),

  "docker-logs-parser": mk({
    kh: "កម្មវិធីញែក log របស់ Docker",
    ov: [
      "Turns docker logs into structured JSON records: line number, ISO time, epoch milliseconds, level, stream, message and the original JSON fields when the line is JSON.",
      "បម្លែង log docker ទៅជាកំណត់ត្រា JSON មានរចនាសម្ព័ន្ធ៖ លេខបន្ទាត់ ពេល ISO មិល្លីវិនាទី epoch កម្រិត stream សារ និងវាល JSON ដើមពេលបន្ទាត់ជា JSON។",
    ],
    use: ["Use it to feed logs to jq, a spreadsheet or another tool.", "ប្រើវាដើម្បីបញ្ជូន log ទៅ jq សៀវភៅបញ្ជី ឬឧបករណ៍ផ្សេង។"],
    lim: ANA(`Records are capped at 100,000 lines.${GUESS}`, `កំណត់ត្រាត្រូវបានកំណត់ត្រឹម ១០០,០០០ បន្ទាត់។${GUESS_KH}`),
    opts: [bo("fields", true, "Keep the original JSON fields of JSON lines.", "រក្សាវាល JSON ដើមនៃបន្ទាត់ JSON។")],
    s: [{ input: SAMPLE_LOG }, { input: SAMPLE_JSON, fields: false }],
    rel: ["docker-logs-viewer", "docker-logs-formatter", "docker-json-log-viewer"],
    refs: LOG_REFS,
    run: (o, text) => {
      const ls = parseLogs(text);
      if (ls.length === 0) fail("bNoData", { what: "log line" });
      const keep = o.bool("fields", true);
      return out(
        JSON.stringify(
          ls.map((l) => ({
            line: l.n,
            time: l.ts !== null ? iso(l.ts) : null,
            epochMs: l.ts,
            level: l.level,
            stream: l.stream || null,
            message: l.msg,
            ...(keep && l.json ? { fields: l.json } : {}),
          })),
          null,
          2,
        ),
        "docker-logs.json",
        { records: ls.length },
        "application/json",
      );
    },
  }),

  "docker-logs-formatter": mk({
    kh: "កម្មវិធីរៀបចំទម្រង់ log របស់ Docker",
    ov: [
      "Rewrites logs into one clean layout: 'TIME LEVEL message', with ANSI colours removed, times in UTC (or removed) and optionally stack-trace lines joined to their record.",
      "សរសេរ log ឡើងវិញក្នុងប្លង់ស្អាតមួយ៖ 'TIME LEVEL message' ដកពណ៌ ANSI ពេលជា UTC (ឬដកចេញ) ហើយអាចភ្ជាប់បន្ទាត់ stack-trace ទៅកំណត់ត្រារបស់វា។",
    ],
    use: [
      "Use it to make logs from several services look the same before you compare them.",
      "ប្រើវាដើម្បីធ្វើឲ្យ log ពីសេវាច្រើនមើលទៅដូចគ្នា មុនប្រៀបធៀប។",
    ],
    lim: ANA(
      `Nothing is dropped except colour codes (and the time when you choose to remove it).${GUESS}`,
      `គ្មានអ្វីត្រូវបានលុបលើកលែងកូដពណ៌ (និងពេលពេលអ្នកជ្រើសដកចេញ)។${GUESS_KH}`,
    ),
    opts: [
      se("time", ["utc", "keep", "none"], "utc", "Time column.", "ជួរពេល។"),
      bo("joinTraces", true, "Join stack trace lines to the line above.", "ភ្ជាប់បន្ទាត់ stack trace ទៅបន្ទាត់ខាងលើ។"),
    ],
    s: [{ input: SAMPLE_LOG }, { input: SAMPLE_JSON, time: "none", joinTraces: false }],
    rel: ["docker-logs-parser", "docker-logs-viewer", "docker-log-timestamp-converter"],
    refs: LOG_REFS,
    run: (o, text) => {
      const ls = parseLogs(text);
      if (ls.length === 0) fail("bNoData", { what: "log line" });
      const mode = o.choice("time", ["utc", "keep", "none"] as const, "utc");
      const lines: string[] = [];
      for (const l of ls) {
        if (o.bool("joinTraces", true) && lines.length > 0 && isContinuation(l.msg)) {
          lines[lines.length - 1] += ` | ${l.msg.trim()}`;
          continue;
        }
        const t = mode === "none" ? "" : mode === "keep" ? l.tsRaw : l.ts !== null ? iso(l.ts) : "";
        lines.push([t, l.level === "unknown" ? "-" : l.level.toUpperCase(), l.msg.trim()].filter((x, i) => i > 0 || x).join(" "));
      }
      return out(`${lines.join("\n")}\n`, "docker-logs-formatted.log", { lines: lines.length });
    },
  }),

  "docker-logs-analyzer": mk({
    kh: "កម្មវិធីវិភាគ log របស់ Docker",
    ov: [
      "Summarizes logs: levels, time span, the most frequent messages (numbers and ids replaced by placeholders), the first error, quiet gaps and error bursts per minute.",
      "សង្ខេប log៖ កម្រិត ចន្លោះពេល សារញឹកញាប់បំផុត (លេខ និង id ជំនួសដោយ placeholder) កំហុសដំបូង គម្លាតស្ងាត់ និងការផ្ទុះកំហុសក្នុងមួយនាទី។",
    ],
    use: [
      "Use it to see what dominates a log of thousands of lines before you read it.",
      "ប្រើវាដើម្បីមើលអ្វីដែលគ្របដណ្តប់ log រាប់ពាន់បន្ទាត់ មុនអាននោះ។",
    ],
    lim: ANA(
      `Statistics of the pasted text only, not a diagnosis. A repeated message is a clue, not a cause.${GUESS}`,
      `ស្ថិតិនៃអត្ថបទដែលបិទភ្ជាប់ប៉ុណ្ណោះ មិនមែនការធ្វើរោគវិនិច្ឆ័យទេ។ សារដដែលៗជាតម្រុយ មិនមែនមូលហេតុទេ។${GUESS_KH}`,
    ),
    s: [{ input: SAMPLE_LOG }, { input: SAMPLE_JSON }],
    rel: ["docker-log-frequency-analyzer", "docker-error-log-extractor", "docker-logs-viewer"],
    refs: LOG_REFS,
    run: (_o, text) => {
      const ls = parseLogs(text);
      if (ls.length === 0) fail("bNoData", { what: "log line" });
      const { first, last } = span(ls);
      const err = ls.filter((l) => levelRank(l.level) >= levelRank("error"));
      const perMin = countBy(
        err.filter((l) => l.ts !== null),
        (l) => iso(Math.floor((l.ts as number) / 60000) * 60000).slice(0, 16),
      );
      const times = ls
        .map((l) => l.ts)
        .filter((t): t is number => t !== null)
        .sort((a, b) => a - b);
      let gap = 0;
      for (let i = 1; i < times.length; i++) gap = Math.max(gap, times[i] - times[i - 1]);
      return {
        lines: ls.length,
        levels: levelCounts(ls),
        from: first !== null ? iso(first) : "(no timestamps)",
        to: last !== null ? iso(last) : "",
        duration: first !== null && last !== null ? dur(last - first) : "",
        longestQuietGap: times.length > 1 ? dur(gap) : "",
        firstError: err[0] ? row(err[0]) : "none",
        errorRatio: `${pct(err.length, ls.length)}%`,
        topMessages: countBy(ls, (l) => normalizeMsg(l.msg))
          .slice(0, 10)
          .map(([m, n]) => ({ count: n, message: m })),
        errorBurstsPerMinute: perMin.slice(0, 5).map(([m, n]) => ({ minute: m, errors: n })),
      };
    },
  }),

  "docker-logs-filter": mk({
    kh: "កម្មវិធីចម្រោះ log របស់ Docker",
    ov: [
      "Keeps only the lines that match: minimum level, a word they must contain, a word they must not contain, stream (stdout/stderr) and a time window.",
      "រក្សាតែបន្ទាត់ដែលត្រូវគ្នា៖ កម្រិតអប្បបរមា ពាក្យដែលត្រូវមាន ពាក្យដែលមិនត្រូវមាន stream (stdout/stderr) និងចន្លោះពេល។",
    ],
    use: ["Use it to cut a large log down before you share it or read it.", "ប្រើវាដើម្បីកាត់ log ធំឲ្យតូច មុនចែករំលែក ឬអាន។"],
    lim: ANA(
      `Matching is plain text (case-insensitive), not a regular expression, so a pasted pattern cannot hang the page.${GUESS}`,
      `ការផ្គូផ្គងជាអត្ថបទធម្មតា (មិនប្រកាន់អក្សរ) មិនមែន regex ទេ ដូច្នេះគំរូដែលបិទភ្ជាប់មិនអាចធ្វើឲ្យទំព័រគាំងទេ។${GUESS_KH}`,
    ),
    opts: [
      MIN_LEVEL,
      tx("contains", "", "Keep lines containing this text.", "រក្សាបន្ទាត់ដែលមានអត្ថបទនេះ។"),
      tx("excludes", "", "Drop lines containing this text.", "លុបបន្ទាត់ដែលមានអត្ថបទនេះ។"),
      se("stream", ["any", "stdout", "stderr"], "any", "Stream (json-file lines only).", "stream (បន្ទាត់ json-file ប៉ុណ្ណោះ)។"),
      tx("since", "", "From this time (ISO, for example 2026-01-02T03:05:00Z).", "ចាប់ពីពេលនេះ (ISO ឧទាហរណ៍ 2026-01-02T03:05:00Z)។"),
      tx("until", "", "Until this time (ISO).", "រហូតដល់ពេលនេះ (ISO)។"),
    ],
    s: [
      { input: SAMPLE_LOG, level: "error" },
      { input: SAMPLE_LOG, contains: "db", excludes: "retry", since: "2026-01-02T03:04:08Z" },
    ],
    rel: ["docker-logs-search-tool", "docker-error-log-extractor", "docker-logs-viewer"],
    refs: LOG_REFS,
    run: (o, text) => {
      const ls = parseLogs(text);
      if (ls.length === 0) fail("bNoData", { what: "log line" });
      const inc = (o.str("contains", "") ?? "").toLowerCase();
      const exc = (o.str("excludes", "") ?? "").toLowerCase();
      const st = o.str("stream", "any") ?? "any";
      const since = (o.str("since", "") ?? "").trim() ? parseTs(o.str("since", "") ?? "") : null;
      const until = (o.str("until", "") ?? "").trim() ? parseTs(o.str("until", "") ?? "") : null;
      if ((o.str("since", "") ?? "").trim() && since === null) fail("bBadValue", { name: "since", detail: "ISO time expected" });
      if ((o.str("until", "") ?? "").trim() && until === null) fail("bBadValue", { name: "until", detail: "ISO time expected" });
      const keep = ls.filter(
        (l) =>
          minOk(l, o.str("level", "any") ?? "any") &&
          (!inc || l.raw.toLowerCase().includes(inc)) &&
          (!exc || !l.raw.toLowerCase().includes(exc)) &&
          (st === "any" || l.stream === st) &&
          (since === null || (l.ts !== null && l.ts >= since)) &&
          (until === null || (l.ts !== null && l.ts <= until)),
      );
      return out(`${keep.map((l) => l.raw).join("\n")}${keep.length ? "\n" : ""}`, "docker-logs-filtered.log", {
        kept: keep.length,
        of: ls.length,
      });
    },
  }),

  "docker-logs-search-tool": mk({
    kh: "កម្មវិធីស្វែងរកក្នុង log របស់ Docker",
    ov: [
      "Searches logs for a word or phrase and shows each hit with line numbers and some lines before and after it (like grep -C).",
      "ស្វែងរកពាក្យ ឬឃ្លាក្នុង log ហើយបង្ហាញលទ្ធផលនីមួយៗជាមួយលេខបន្ទាត់ និងបន្ទាត់មួយចំនួនមុន និងក្រោយ (ដូច grep -C)។",
    ],
    use: ["Use it to find an id, an error text or a user in a long log.", "ប្រើវាដើម្បីរក id អត្ថបទកំហុស ឬអ្នកប្រើក្នុង log វែង។"],
    lim: ANA(
      "Plain text search only; no regular expressions, on purpose. At most 200 hits are shown.",
      "ស្វែងរកអត្ថបទធម្មតាប៉ុណ្ណោះ គ្មាន regex ដោយចេតនា។ បង្ហាញអតិបរមា ២០០ លទ្ធផល។",
    ),
    opts: [
      tx("query", "connection refused", "Text to find.", "អត្ថបទដែលត្រូវរក។"),
      nu("context", 1, 0, 20, "Lines before and after.", "បន្ទាត់មុន និងក្រោយ។"),
      bo("caseSensitive", false, "Match case.", "ប្រកាន់អក្សរធំតូច។"),
    ],
    s: [
      { input: SAMPLE_LOG, query: "db" },
      { input: SAMPLE_LOG, query: "WARN", context: 0, caseSensitive: true },
    ],
    rel: ["docker-logs-filter", "docker-error-log-extractor", "docker-logs-viewer"],
    refs: LOG_REFS,
    run: (o, text) => {
      const q0 = o.str("query", "") ?? "";
      if (!q0) fail("emptyInput", { name: "query" });
      const cs = o.bool("caseSensitive", false);
      const q = cs ? q0 : q0.toLowerCase();
      const rows = text.split(/\r?\n/).map(stripAnsi);
      const ctx = o.int("context", 1, 0, 20);
      const hits: number[] = [];
      rows.forEach((l, i) => {
        if ((cs ? l : l.toLowerCase()).includes(q)) hits.push(i);
      });
      const L: string[] = [];
      let lastShown = -1;
      for (const h of hits.slice(0, 200)) {
        const a = Math.max(0, h - ctx);
        const b = Math.min(rows.length - 1, h + ctx);
        if (a > lastShown + 1 && L.length) L.push("--");
        for (let i = Math.max(a, lastShown + 1); i <= b; i++) L.push(`${i + 1}${i === h ? ":" : "-"} ${clip(rows[i], 400)}`);
        lastShown = b;
      }
      return out(L.length ? `${L.join("\n")}\n` : "no match\n", "docker-logs-search.txt", { hits: hits.length });
    },
  }),

  "docker-logs-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀប log របស់ Docker",
    ov: [
      "Compares two logs (for example before and after a deploy): level counts, messages only in the first, only in the second, and messages whose count changed.",
      "ប្រៀបធៀប log ពីរ (ឧទាហរណ៍មុន និងក្រោយការដាក់ពង្រាយ)៖ ចំនួនតាមកម្រិត សារមានតែក្នុងទីមួយ តែក្នុងទីពីរ និងសារដែលចំនួនផ្លាស់ប្តូរ។",
    ],
    use: ["Paste the first log in the main box and the second in the other box.", "បិទភ្ជាប់ log ទីមួយក្នុងប្រអប់ចម្បង និងទីពីរក្នុងប្រអប់ផ្សេង។"],
    lim: ANA(
      `Messages are compared after numbers, ids and uuids are replaced by placeholders. It cannot tell whether a difference matters.${GUESS}`,
      `សារត្រូវបានប្រៀបធៀបក្រោយពេលលេខ id និង uuid ជំនួសដោយ placeholder។ វាមិនអាចប្រាប់ថាភាពខុសគ្នាសំខាន់ឬអត់ទេ។${GUESS_KH}`,
    ),
    opts: [ta("other", "Second log.", "log ទីពីរ។")],
    s: [
      {
        input: SAMPLE_LOG,
        other:
          "2026-01-02T04:00:00Z INFO server listening on :8080\n2026-01-02T04:00:05Z ERROR failed to connect to cache: timeout\n2026-01-02T04:00:06Z ERROR failed to connect to cache: timeout",
      },
      { input: "INFO started\nERROR boom", other: "INFO started\nERROR boom" },
    ],
    rel: ["docker-logs-analyzer", "docker-logs-filter", "docker-log-frequency-analyzer"],
    refs: LOG_REFS,
    run: (o, text) => {
      const a = parseLogs(text);
      const b = parseLogs(o.str("other", "") ?? "");
      if (a.length === 0 || b.length === 0) fail("bNoData", { what: "log line in both boxes" });
      const ca = new Map(countBy(a, (l) => normalizeMsg(l.msg)));
      const cb = new Map(countBy(b, (l) => normalizeMsg(l.msg)));
      const onlyA = [...ca].filter(([m]) => !cb.has(m)).sort((x, y) => y[1] - x[1]);
      const onlyB = [...cb].filter(([m]) => !ca.has(m)).sort((x, y) => y[1] - x[1]);
      const changed = [...ca]
        .filter(([m, n]) => cb.has(m) && cb.get(m) !== n)
        .map(([m, n]) => ({ message: m, first: n, second: cb.get(m) as number }))
        .sort((x, y) => Math.abs(y.second - y.first) - Math.abs(x.second - x.first));
      return {
        firstLines: a.length,
        secondLines: b.length,
        firstLevels: levelCounts(a),
        secondLevels: levelCounts(b),
        onlyInFirst: top(
          onlyA.map(([m, n]) => ({ count: n, message: m })),
          30,
        ).rows,
        onlyInSecond: top(
          onlyB.map(([m, n]) => ({ count: n, message: m })),
          30,
        ).rows,
        countChanged: changed.slice(0, 30),
        identical: onlyA.length === 0 && onlyB.length === 0 && changed.length === 0,
      };
    },
  }),

  "docker-json-log-viewer": mk({
    kh: "កម្មវិធីមើល log JSON របស់ Docker",
    ov: [
      "Shows JSON-lines logs (structured application logs or json-file driver files) as a table of the chosen fields and lists every field name that appears with how often.",
      "បង្ហាញ log JSON-lines (log កម្មវិធីមានរចនាសម្ព័ន្ធ ឬឯកសារ driver json-file) ជាតារាងនៃវាលដែលបានជ្រើស ហើយរាយឈ្មោះវាលទាំងអស់ដែលលេចឡើងជាមួយភាពញឹកញាប់។",
    ],
    use: [
      "Use it for zap, logrus, pino, winston, structlog or Docker json-file output.",
      "ប្រើវាសម្រាប់ទិន្នផល zap, logrus, pino, winston, structlog ឬ Docker json-file។",
    ],
    lim: ANA(
      "Lines that are not valid JSON are counted and skipped. Nested values are shown as compact JSON, shortened to 200 characters.",
      "បន្ទាត់ដែលមិនមែន JSON ត្រឹមត្រូវត្រូវបានរាប់ និងរំលង។ តម្លៃដែលរួមក្នុងគ្នាបង្ហាញជា JSON តូច ខ្លីត្រឹម ២០០ តួអក្សរ។",
    ),
    opts: [
      tx(
        "fields",
        "",
        "Fields to show, comma separated (empty = time, level, message and the first few others).",
        "វាលដែលត្រូវបង្ហាញ ផ្តាច់ដោយក្បៀស (ទទេ = ពេល កម្រិត សារ និងវាលដំបូងផ្សេងទៀត)។",
      ),
      LIMIT_LINES,
    ],
    s: [
      { input: SAMPLE_JSON },
      {
        input: '{"level":"warn","msg":"slow","ms":1203,"user":{"id":7}}\nnot json\n{"level":"error","msg":"boom","ms":5}',
        fields: "level,msg,ms",
      },
    ],
    rel: ["docker-logs-parser", "docker-logs-viewer", "docker-logs-formatter"],
    refs: LOG_REFS,
    run: (o, text) => {
      const ls = parseLogs(text);
      const js = ls.filter((l) => l.json);
      if (js.length === 0) fail("bNoData", { what: "JSON log line" });
      const freq = countBy(
        js.flatMap((l) => Object.keys(l.json as object)),
        (k) => k,
      );
      const wanted = listOpt(o, "fields").flatMap((f) => f.split(","));
      const fields = wanted.length ? wanted.map((f) => f.trim()).filter(Boolean) : freq.slice(0, 6).map(([k]) => k);
      return {
        jsonLines: js.length,
        skippedNonJson: ls.length - js.length,
        fieldsSeen: freq.slice(0, 40).map(([field, n]) => ({ field, lines: n })),
        rows: js.slice(0, o.int("limit", 200, 1, 5000)).map((l) => ({
          line: l.n,
          ...Object.fromEntries(
            fields.map((f) => [
              f,
              clip(
                typeof (l.json as Record<string, unknown>)[f] === "object"
                  ? JSON.stringify((l.json as Record<string, unknown>)[f])
                  : str((l.json as Record<string, unknown>)[f]),
                200,
              ),
            ]),
          ),
        })),
      };
    },
  }),

  "docker-error-log-extractor": mk({
    kh: "កម្មវិធីទាញយកកំហុសពី log របស់ Docker",
    ov: [
      "Pulls out error, fatal and panic lines together with the stack-trace lines that follow them, and groups identical errors with their count and first and last time.",
      "ទាញយកបន្ទាត់ error, fatal និង panic រួមជាមួយបន្ទាត់ stack-trace ដែលតាមក្រោយ ហើយដាក់ជាក្រុមកំហុសដូចគ្នាជាមួយចំនួន និងពេលដំបូង និងចុងក្រោយ។",
    ],
    use: ["Use it to get a short list of distinct problems out of a noisy log.", "ប្រើវាដើម្បីទទួលបញ្ជីខ្លីនៃបញ្ហាផ្សេងគ្នាពី log ដែលមានសំឡេងរំខាន។"],
    lim: ANA(
      `A line without a recognisable level is not treated as an error even if it describes one.${GUESS}`,
      `បន្ទាត់ដែលគ្មានកម្រិតស្គាល់មិនត្រូវបានចាត់ជាកំហុសទេ ទោះបីជាវាពិពណ៌នាក៏ដោយ។${GUESS_KH}`,
    ),
    opts: [se("level", ["warn", "error", "fatal"], "error", "Minimum level to extract.", "កម្រិតអប្បបរមាដែលត្រូវទាញយក។")],
    s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG, level: "warn" }],
    rel: ["docker-logs-analyzer", "docker-logs-filter", "docker-log-frequency-analyzer"],
    refs: LOG_REFS,
    run: (o, text) => {
      const ls = parseLogs(text);
      if (ls.length === 0) fail("bNoData", { what: "log line" });
      const min = levelRank(o.choice("level", ["warn", "error", "fatal"] as const, "error"));
      const groups = new Map<string, { count: number; first: LogLine; last: LogLine; trace: string[] }>();
      ls.forEach((l, i) => {
        if (levelRank(l.level) < min) return;
        const key = normalizeMsg(l.msg);
        const g = groups.get(key);
        if (g) {
          g.count++;
          g.last = l;
          return;
        }
        const trace: string[] = [];
        for (let j = i + 1; j < ls.length && isContinuation(ls[j].msg) && trace.length < 30; j++) trace.push(clip(ls[j].msg.trim(), 200));
        groups.set(key, { count: 1, first: l, last: l, trace });
      });
      const rows = [...groups.values()].sort((a, b) => b.count - a.count);
      return {
        distinctErrors: rows.length,
        totalLines: rows.reduce((s, g) => s + g.count, 0),
        errors: rows.slice(0, 100).map((g) => ({
          count: g.count,
          level: g.first.level,
          message: clip(g.first.msg, 300),
          firstLine: g.first.n,
          firstSeen: g.first.ts !== null ? iso(g.first.ts) : "",
          lastSeen: g.last.ts !== null ? iso(g.last.ts) : "",
          stackTrace: g.trace.length ? g.trace : undefined,
        })),
      };
    },
  }),

  "docker-log-timestamp-converter": mk({
    kh: "កម្មវិធីបម្លែងពេលវេលា log របស់ Docker",
    ov: [
      "Rewrites the time at the start of each log line (docker logs -t is always UTC) to UTC, a fixed UTC offset, epoch seconds or epoch milliseconds.",
      "សរសេរពេលនៅដើមបន្ទាត់ log នីមួយៗឡើងវិញ (docker logs -t ជា UTC ជានិច្ច) ទៅ UTC អុហ្វសិត UTC ថេរ epoch វិនាទី ឬ epoch មិល្លីវិនាទី។",
    ],
    use: [
      "Use it to line up container logs with logs from a server in another time zone.",
      "ប្រើវាដើម្បីតម្រឹម log container ជាមួយ log ពីម៉ាស៊ីនបម្រើក្នុងល្វែងម៉ោងផ្សេង។",
    ],
    lim: ANA(
      "Only a fixed offset is supported (no daylight-saving rules). A time without a zone is treated as UTC. Lines without a leading time are copied unchanged.",
      "គាំទ្រតែអុហ្វសិតថេរ (គ្មានច្បាប់ម៉ោងរដូវក្តៅ)។ ពេលគ្មានល្វែងម៉ោងត្រូវបានចាត់ទុកជា UTC។ បន្ទាត់ដែលគ្មានពេលនៅដើមត្រូវបានចម្លងដដែល។",
    ),
    opts: [
      se("to", ["utc", "offset", "epoch-s", "epoch-ms"], "utc", "Target format.", "ទម្រង់គោលដៅ។"),
      tx("offset", "+07:00", "Offset for 'offset' (for example +07:00).", "អុហ្វសិតសម្រាប់ 'offset' (ឧទាហរណ៍ +07:00)។"),
    ],
    s: [
      { input: SAMPLE_LOG, to: "epoch-ms" },
      { input: SAMPLE_LOG, to: "offset", offset: "+07:00" },
    ],
    rel: ["docker-logs-formatter", "docker-logs-parser", "docker-log-frequency-analyzer"],
    refs: LOG_REFS,
    run: (o, text) => {
      const to = o.choice("to", ["utc", "offset", "epoch-s", "epoch-ms"] as const, "utc");
      const om = /^([+-])(\d{2}):?(\d{2})$/.exec((o.str("offset", "+07:00") ?? "").trim());
      if (to === "offset" && !om) fail("bBadValue", { name: "offset", detail: "+HH:MM" });
      const off = om ? (om[1] === "-" ? -1 : 1) * (Number(om[2]) * 60 + Number(om[3])) : 0;
      const fmt = (t: number): string =>
        to === "epoch-ms"
          ? String(t)
          : to === "epoch-s"
            ? String(Math.floor(t / 1000))
            : to === "utc"
              ? iso(t)
              : `${new Date(t + off * 60000).toISOString().slice(0, -1)}${om?.[1] ?? "+"}${om?.[2] ?? "00"}:${om?.[3] ?? "00"}`;
      let n = 0;
      const lines = text.split(/\r?\n/).map((l) => {
        const m = /^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d{1,9})?(?:Z|[+-]\d{2}:?\d{2})?)(\s?)/.exec(stripAnsi(l));
        const t = m ? parseTs(m[1]) : null;
        if (!m || t === null) return l;
        n++;
        return fmt(t) + (m[2] || " ") + stripAnsi(l).slice(m[0].length);
      });
      if (n === 0) fail("bNoData", { what: "line that starts with a timestamp" });
      return out(`${lines.join("\n")}\n`, "docker-logs-converted.log", { converted: n });
    },
  }),

  "docker-log-frequency-analyzer": mk({
    kh: "កម្មវិធីវិភាគភាពញឹកញាប់នៃ log របស់ Docker",
    ov: [
      "Counts log lines per second, minute or hour (all lines and errors), shows the busiest buckets and the rate per second, and the most frequent messages.",
      "រាប់បន្ទាត់ log ក្នុងមួយវិនាទី នាទី ឬម៉ោង (ទាំងអស់ និងកំហុស) បង្ហាញធុងដែលរវល់បំផុត និងអត្រាក្នុងមួយវិនាទី និងសារញឹកញាប់បំផុត។",
    ],
    use: ["Use it to find the minute when errors started or a loop that floods the log.", "ប្រើវាដើម្បីរកនាទីដែលកំហុសចាប់ផ្តើម ឬរង្វិលជុំដែលជន់លិច log។"],
    lim: ANA(
      `Needs timestamps (docker logs -t). Lines without time are counted but not placed in a bucket.${GUESS}`,
      `ត្រូវការពេលវេលា (docker logs -t)។ បន្ទាត់គ្មានពេលត្រូវបានរាប់ ប៉ុន្តែមិនដាក់ក្នុងធុងទេ។${GUESS_KH}`,
    ),
    opts: [se("bucket", ["second", "minute", "hour"], "minute", "Bucket size.", "ទំហំធុង។")],
    s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG, bucket: "second" }],
    rel: ["docker-logs-analyzer", "docker-log-size-calculator", "docker-error-log-extractor"],
    refs: LOG_REFS,
    run: (o, text) => {
      const ls = parseLogs(text);
      const timed = ls.filter((l) => l.ts !== null);
      if (timed.length === 0) fail("bNoData", { what: "timestamped log line (use docker logs -t)" });
      const b = o.choice("bucket", ["second", "minute", "hour"] as const, "minute");
      const size = b === "second" ? 1000 : b === "minute" ? 60000 : 3600000;
      const key = (l: LogLine) => iso(Math.floor((l.ts as number) / size) * size).slice(0, b === "second" ? 19 : b === "minute" ? 16 : 13);
      const all = new Map(countBy(timed, key));
      const err = new Map(
        countBy(
          timed.filter((l) => levelRank(l.level) >= levelRank("error")),
          key,
        ),
      );
      const buckets = [...all.keys()].sort();
      const peak = [...all].sort((x, y) => y[1] - x[1])[0];
      return {
        timedLines: timed.length,
        untimedLines: ls.length - timed.length,
        bucket: b,
        peak: `${peak[0]} (${peak[1]} lines, ${round(peak[1] / (size / 1000), 2)} per second)`,
        buckets: buckets.slice(0, 500).map((k) => ({ bucket: k, lines: all.get(k) as number, errors: err.get(k) ?? 0 })),
        topMessages: countBy(ls, (l) => normalizeMsg(l.msg))
          .slice(0, 5)
          .map(([m, n]) => ({ count: n, message: m })),
      };
    },
  }),

  "docker-log-size-calculator": mk({
    kh: "កម្មវិធីគណនាទំហំ log របស់ Docker",
    ov: [
      "Measures pasted logs (bytes, lines, average line), estimates the daily and monthly size from the time span, and says how long a max-size x max-file rotation will keep them.",
      "វាស់ log ដែលបានបិទភ្ជាប់ (បៃ បន្ទាត់ បន្ទាត់ជាមធ្យម) ប៉ាន់ស្មានទំហំប្រចាំថ្ងៃ និងប្រចាំខែពីចន្លោះពេល ហើយប្រាប់ថាការបង្វិល max-size x max-file រក្សាវាបានយូរប៉ុណ្ណា។",
    ],
    use: [
      "Paste a representative slice of timestamped logs, then choose the rotation you plan.",
      "បិទភ្ជាប់ចំណែកតំណាងនៃ log មានពេលវេលា បន្ទាប់មកជ្រើសការបង្វិលដែលអ្នកគ្រោង។",
    ],
    lim: ANA(
      "The rate is extrapolated from the pasted time span: a quiet hour or a spike gives a wrong projection. Bytes are measured in UTF-8 of the pasted text; Docker's json-file adds about 60 bytes of JSON per line on disk.",
      "អត្រាត្រូវបានបន្ថែមពីចន្លោះពេលដែលបិទភ្ជាប់៖ ម៉ោងស្ងាត់ ឬកំពូលផ្តល់ការព្យាករខុស។ បៃត្រូវបានវាស់ជា UTF-8 នៃអត្ថបទដែលបិទភ្ជាប់៖ json-file របស់ Docker បន្ថែម JSON ប្រហែល ៦០ បៃក្នុងមួយបន្ទាត់លើថា។",
    ),
    opts: [
      nu("maxSizeMb", 10, 1, 100000, "Rotation max-size (MB).", "max-size របស់ការបង្វិល (MB)។"),
      nu("maxFile", 3, 1, 1000, "Rotation max-file.", "max-file របស់ការបង្វិល។"),
    ],
    s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG, maxSizeMb: 50, maxFile: 5 }],
    rel: ["docker-log-rotation-configuration-generator", "docker-log-retention-configuration-generator", "docker-log-frequency-analyzer"],
    refs: LOG_REFS,
    run: (o, text) => {
      const ls = parseLogs(text);
      if (ls.length === 0) fail("bNoData", { what: "log line" });
      const bytes = new TextEncoder().encode(text).length;
      const { first, last } = span(ls);
      const total = o.int("maxSizeMb", 10, 1, 100000) * o.int("maxFile", 3, 1, 1000) * 1024 * 1024;
      const r: Record<string, unknown> = {
        bytes: fmtBytes(bytes),
        lines: ls.length,
        averageLine: `${round(bytes / ls.length, 1)} bytes`,
        rotationCapacity: fmtBytes(total),
      };
      if (first !== null && last !== null && last > first) {
        const perDay = (bytes / (last - first)) * 86400000 + (ls.length / (last - first)) * 86400000 * 60;
        Object.assign(r, {
          observedSpan: dur(last - first),
          estimatedPerDay: fmtBytes(perDay),
          estimatedPerMonth: fmtBytes(perDay * 30),
          rotationKeeps: dur((total / perDay) * 86400000),
        });
      } else r.note = "No usable time span: paste logs with timestamps (docker logs -t) to get a projection.";
      return r;
    },
  }),

  "docker-log-rotation-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ការបង្វិល log របស់ Docker",
    ov: [
      "Writes log rotation (json-file or local driver: max-size, max-file, compress) for daemon.json, Compose and docker run.",
      "សរសេរការបង្វិល log (driver json-file ឬ local៖ max-size, max-file, compress) សម្រាប់ daemon.json, Compose និង docker run។",
    ],
    use: [
      "Use it on every host: the default json-file driver never rotates, and one chatty container can fill the disk.",
      "ប្រើវាលើគ្រប់ host៖ driver json-file លំនាំដើមមិនដែលបង្វិលទេ ហើយ container ដែលនិយាយច្រើនអាចធ្វើឲ្យថាពេញ។",
    ],
    lim: lim(
      "gen",
      "The daemon.json setting applies to containers created after a Docker restart; existing containers keep their old settings until they are re-created. Needs Docker restart (not a reload).",
      "ការកំណត់ daemon.json អនុវត្តចំពោះ container ដែលបង្កើតក្រោយការចាប់ផ្តើម Docker ឡើងវិញ៖ container ដែលមានស្រាប់រក្សាការកំណត់ចាស់រហូតដល់ត្រូវបានបង្កើតឡើងវិញ។ ត្រូវចាប់ផ្តើម Docker ឡើងវិញ (មិនមែន reload)។",
    ),
    input: false,
    opts: [
      se("driver", ["json-file", "local"], "json-file", "Log driver.", "log driver។"),
      tx("maxSize", "10m", "max-size (for example 10m, 100k, 1g).", "max-size (ឧទាហរណ៍ 10m, 100k, 1g)។"),
      nu("maxFile", 3, 1, 1000, "max-file.", "max-file។"),
      bo(
        "compress",
        true,
        "Compress rotated files (the local driver compresses by default).",
        "បង្ហាប់ឯកសារដែលបានបង្វិល (driver local បង្ហាប់តាមលំនាំដើម)។",
      ),
      O.shell,
    ],
    s: [{}, { driver: "local", maxSize: "50m", maxFile: 5, shell: "powershell" }],
    rel: ["docker-log-retention-configuration-generator", "docker-log-size-calculator", "docker-log-cleanup-script-generator"],
    refs: LOG_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const driver = o.choice("driver", ["json-file", "local"] as const, "json-file");
      const ms = (o.str("maxSize", "10m") ?? "").trim();
      if (!/^\d{1,6}[kmg]$/i.test(ms)) fail("bBadValue", { name: "maxSize", detail: "number plus k, m or g (10m)" });
      const opts = checkLogOpts(driver, [
        `max-size=${ms}`,
        `max-file=${o.int("maxFile", 3, 1, 1000)}`,
        ...(driver === "json-file" && o.bool("compress", true) ? ["compress=true"] : []),
      ]);
      return out(
        join(
          doc(
            shell,
            "Log rotation",
            "Linux (/etc/docker/daemon.json), Windows (C:\\ProgramData\\docker\\config\\daemon.json), Docker Desktop (Settings > Docker Engine)",
          ),
          cmt("daemon.json (restart Docker afterwards; only new containers are affected):"),
          daemonJson(driver, opts),
          cmt("Compose Specification (per service):"),
          `services:\n  app:\n${composeLogging(driver, opts)}`,
          cmt("docker run (one container):"),
          runLine(shell, driver, opts),
        ),
        "log-rotation.txt",
      );
    },
  }),

  "docker-log-retention-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់រក្សា log របស់ Docker",
    ov: [
      "Works out max-size and max-file so the rotated logs cover the days you want at your measured log volume, and says how to keep logs by time with journald or a log collector.",
      "គណនា max-size និង max-file ដើម្បីឲ្យ log ដែលបានបង្វិលគ្របដណ្តប់ចំនួនថ្ងៃដែលអ្នកចង់បាន តាមបរិមាណ log ដែលអ្នកបានវាស់ ហើយប្រាប់របៀបរក្សា log តាមពេលជាមួយ journald ឬឧបករណ៍ប្រមូល log។",
    ],
    use: [
      "Measure your volume with the log size calculator first, then enter the MB per day here.",
      "វាស់បរិមាណរបស់អ្នកជាមួយឧបករណ៍គណនាទំហំ log មុន បន្ទាប់បញ្ចូល MB ក្នុងមួយថ្ងៃនៅទីនេះ។",
    ],
    lim: lim(
      "gen",
      "The json-file driver keeps logs by size, not by time: the retention is only as good as your measured rate. A burst of errors rotates the old lines away faster.",
      "driver json-file រក្សា log តាមទំហំ មិនមែនតាមពេលទេ៖ ការរក្សាល្អតែតាមអត្រាដែលអ្នកបានវាស់។ ការផ្ទុះកំហុសបង្វិលបន្ទាត់ចាស់ចោលលឿនជាង។",
    ),
    input: false,
    opts: [
      nu("days", 7, 1, 3650, "Days to keep.", "ចំនួនថ្ងៃដែលត្រូវរក្សា។"),
      nu(
        "mbPerDay",
        50,
        1,
        1000000,
        "Measured log volume (MB per day, per container).",
        "បរិមាណ log ដែលបានវាស់ (MB ក្នុងមួយថ្ងៃ ក្នុងមួយ container)។",
      ),
      nu("fileMb", 20, 1, 1000, "Size of one log file (MB).", "ទំហំឯកសារ log មួយ (MB)។"),
      O.shell,
    ],
    s: [
      { days: 7, mbPerDay: 50 },
      { days: 30, mbPerDay: 200, fileMb: 100, shell: "powershell" },
    ],
    rel: ["docker-log-rotation-configuration-generator", "docker-log-size-calculator", "docker-journald-configuration-generator"],
    refs: LOG_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const days = o.int("days", 7, 1, 3650);
      const perDay = o.int("mbPerDay", 50, 1, 1_000_000);
      const fileMb = o.int("fileMb", 20, 1, 1000);
      const files = Math.max(1, Math.min(1000, Math.ceil((days * perDay) / fileMb)));
      const opts = checkLogOpts("json-file", [`max-size=${fileMb}m`, `max-file=${files}`, "compress=true"]);
      return out(
        join(
          doc(shell, "Log retention", "Linux, Windows, Docker Desktop"),
          cmt(
            `Goal: ${days} day(s) at ${perDay} MB/day = ${days * perDay} MB per container (${files} files x ${fileMb} MB).`,
            "Check the disk: this is per container, multiply by the number of containers.",
          ),
          daemonJson("json-file", opts),
          cmt(
            "To keep logs by TIME instead of size, send them to journald (MaxRetentionSec in journald.conf) or to a collector such as Loki, Fluentd or a syslog server and set retention there.",
          ),
        ),
        "log-retention.txt",
        { files, totalMb: files * fileMb },
      );
    },
  }),

  "docker-syslog-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ syslog របស់ Docker",
    ov: [
      "Writes the syslog log driver for daemon.json, Compose and docker run with the address (udp, tcp or tcp+tls), facility, format and tag.",
      "សរសេរ log driver syslog សម្រាប់ daemon.json, Compose និង docker run ជាមួយអាសយដ្ឋាន (udp, tcp ឬ tcp+tls) facility ទម្រង់ និង tag។",
    ],
    use: ["Use it to send container logs to rsyslog, syslog-ng or a SIEM.", "ប្រើវាដើម្បីផ្ញើ log container ទៅ rsyslog, syslog-ng ឬ SIEM។"],
    lim: lim(
      "gen",
      "With udp or tcp the logs travel unencrypted: use tcp+tls with the CA of your syslog server. Certificate verification is never switched off by this tool. With the syslog driver 'docker logs' does not work in older Docker versions.",
      "ជាមួយ udp ឬ tcp log ធ្វើដំណើរដោយគ្មានការអ៊ិនគ្រីប៖ ប្រើ tcp+tls ជាមួយ CA របស់ម៉ាស៊ីនបម្រើ syslog។ ឧបករណ៍នេះមិនដែលបិទការផ្ទៀងផ្ទាត់វិញ្ញាបនបត្រទេ។ ជាមួយ driver syslog 'docker logs' មិនដំណើរការក្នុងកំណែ Docker ចាស់ទេ។",
    ),
    input: false,
    opts: [
      tx(
        "address",
        "tcp+tls://syslog.example.com:6514",
        "Address: udp://host:514, tcp://host:514 or tcp+tls://host:6514.",
        "អាសយដ្ឋាន៖ udp://host:514, tcp://host:514 ឬ tcp+tls://host:6514។",
      ),
      tx("facility", "daemon", "Facility.", "facility។"),
      se("format", ["rfc5424micro", "rfc5424", "rfc3164"], "rfc5424micro", "Message format.", "ទម្រង់សារ។"),
      tx("tag", "{{.Name}}", "Tag template.", "ពុម្ព tag។"),
      tx("caCert", "/etc/docker/syslog-ca.pem", "CA certificate for tcp+tls.", "វិញ្ញាបនបត្រ CA សម្រាប់ tcp+tls។"),
      O.shell,
    ],
    s: [{}, { address: "udp://10.0.0.9:514", facility: "local0", format: "rfc3164", shell: "powershell" }],
    rel: [
      "docker-log-rotation-configuration-generator",
      "docker-fluentd-configuration-generator",
      "docker-journald-configuration-generator",
    ],
    refs: LOG_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const a = (o.str("address", "") ?? "").trim();
      if (!/^(udp|tcp|tcp\+tls|unix):\/\/[^\s'"`$;&|<>]+$/.test(a))
        fail("bBadValue", { name: "address", detail: "udp://host:514, tcp://host:514 or tcp+tls://host:6514" });
      const pairs = [
        `syslog-address=${a}`,
        `syslog-facility=${plain("facility", o.str("facility", "daemon") ?? "")}`,
        `syslog-format=${o.choice("format", ["rfc5424micro", "rfc5424", "rfc3164"] as const, "rfc5424micro")}`,
        `tag=${plain("tag", o.str("tag", "{{.Name}}") ?? "")}`,
      ];
      if (a.startsWith("tcp+tls")) pairs.push(`syslog-tls-ca-cert=${plain("caCert", o.str("caCert", "") ?? "")}`);
      const opts = checkLogOpts("syslog", pairs);
      return out(
        join(
          doc(shell, "Syslog logging", "Linux, Windows, Docker Desktop"),
          !a.startsWith("tcp+tls") && warn("udp/tcp syslog is not encrypted. Use tcp+tls inside untrusted networks."),
          daemonJson("syslog", opts),
          `services:\n  app:\n${composeLogging("syslog", opts)}`,
          runLine(shell, "syslog", opts),
        ),
        "syslog-logging.txt",
      );
    },
  }),

  "docker-fluentd-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ Fluentd របស់ Docker",
    ov: [
      "Writes the fluentd log driver (address, tag, async, buffer limit) for daemon.json, Compose and docker run, and a minimal Fluentd/Fluent Bit input to receive it.",
      "សរសេរ log driver fluentd (អាសយដ្ឋាន tag async កម្រិត buffer) សម្រាប់ daemon.json, Compose និង docker run និង input Fluentd/Fluent Bit តូចបំផុតដើម្បីទទួលវា។",
    ],
    use: [
      "Use it to ship logs to Fluentd, Fluent Bit, Elasticsearch or Loki through a collector.",
      "ប្រើវាដើម្បីផ្ញើ log ទៅ Fluentd, Fluent Bit, Elasticsearch ឬ Loki តាមឧបករណ៍ប្រមូល។",
    ],
    lim: lim(
      "gen",
      "With fluentd-async=false a container will not start when the collector is down; with async=true logs can be lost when the buffer is full. The forward input is plain TCP: keep it on a private network.",
      "ជាមួយ fluentd-async=false container នឹងមិនចាប់ផ្តើមពេលឧបករណ៍ប្រមូលបិទ៖ ជាមួយ async=true log អាចបាត់ពេល buffer ពេញ។ input forward ជា TCP ធម្មតា៖ រក្សាវាលើបណ្តាញឯកជន។",
    ),
    input: false,
    opts: [
      tx("address", "127.0.0.1:24224", "Fluentd address host:port.", "អាសយដ្ឋាន Fluentd host:port។"),
      tx("tag", "docker.{{.Name}}", "Tag.", "tag។"),
      bo("async", true, "Do not block the container when the collector is down.", "កុំរារាំង container ពេលឧបករណ៍ប្រមូលបិទ។"),
      tx("bufferLimit", "1048576", "Buffer limit in bytes (async).", "កម្រិត buffer ជាបៃ (async)។"),
      O.shell,
    ],
    s: [{}, { address: "fluentd:24224", tag: "app.{{.Name}}", async: false, shell: "powershell" }],
    rel: ["docker-syslog-configuration-generator", "docker-loki-configuration-generator", "docker-gelf-logging-configuration-generator"],
    refs: LOG_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const a = plain("address", o.str("address", "") ?? "");
      if (!/^[A-Za-z0-9._:-]+:\d{1,5}$/.test(a)) fail("bBadValue", { name: "address", detail: "host:port" });
      const bl = plain("bufferLimit", o.str("bufferLimit", "1048576") ?? "");
      if (!/^\d{1,10}$/.test(bl)) fail("bBadValue", { name: "bufferLimit", detail: "bytes" });
      const opts = checkLogOpts("fluentd", [
        `fluentd-address=${a}`,
        `tag=${plain("tag", o.str("tag", "") ?? "")}`,
        `fluentd-async=${o.bool("async", true)}`,
        ...(o.bool("async", true) ? [`fluentd-buffer-limit=${bl}`] : []),
      ]);
      return out(
        join(
          doc(shell, "Fluentd logging", "Linux, Windows, Docker Desktop"),
          daemonJson("fluentd", opts),
          `services:\n  app:\n${composeLogging("fluentd", opts)}`,
          runLine(shell, "fluentd", opts),
          cmt("Collector side (fluent.conf):"),
          "<source>\n  @type forward\n  port 24224\n  bind 0.0.0.0\n</source>\n<match docker.**>\n  @type stdout\n</match>",
          cmt("Bind to a private interface or firewall port 24224."),
        ),
        "fluentd-logging.txt",
      );
    },
  }),

  "docker-gelf-logging-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ GELF របស់ Docker",
    ov: [
      "Writes the gelf log driver (Graylog, Logstash) for daemon.json, Compose and docker run with address, compression and extra fields.",
      "សរសេរ log driver gelf (Graylog, Logstash) សម្រាប់ daemon.json, Compose និង docker run ជាមួយអាសយដ្ឋាន ការបង្ហាប់ និងវាលបន្ថែម។",
    ],
    use: ["Use it to send container logs to Graylog or Logstash.", "ប្រើវាដើម្បីផ្ញើ log container ទៅ Graylog ឬ Logstash។"],
    lim: lim(
      "gen",
      "GELF over udp is unreliable and unencrypted; tcp is available in recent versions (check yours). The address is resolved by the Docker daemon on the host, not inside the container.",
      "GELF លើ udp មិនគួរទុកចិត្ត ហើយគ្មានការអ៊ិនគ្រីប៖ tcp មានក្នុងកំណែថ្មី (ពិនិត្យរបស់អ្នក)។ អាសយដ្ឋានត្រូវបានដោះស្រាយដោយ Docker daemon លើ host មិនមែនក្នុង container ទេ។",
    ),
    input: false,
    opts: [
      tx(
        "address",
        "udp://graylog.example.com:12201",
        "gelf-address (udp://host:12201 or tcp://host:12201).",
        "gelf-address (udp://host:12201 ឬ tcp://host:12201)។",
      ),
      se("compression", ["gzip", "zlib", "none"], "gzip", "Compression (udp).", "ការបង្ហាប់ (udp)។"),
      tx("tag", "{{.Name}}", "Tag.", "tag។"),
      tx("labels", "", "Labels to add as fields, comma separated.", "label ដែលត្រូវបន្ថែមជាវាល ផ្តាច់ដោយក្បៀស។"),
      O.shell,
    ],
    s: [{}, { address: "tcp://10.0.0.8:12201", compression: "none", labels: "com.docker.compose.service", shell: "powershell" }],
    rel: ["docker-fluentd-configuration-generator", "docker-syslog-configuration-generator", "docker-log-rotation-configuration-generator"],
    refs: LOG_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const a = (o.str("address", "") ?? "").trim();
      if (!/^(udp|tcp):\/\/[A-Za-z0-9._-]+:\d{1,5}$/.test(a))
        fail("bBadValue", { name: "address", detail: "udp://host:12201 or tcp://host:12201" });
      const lab = (o.str("labels", "") ?? "").trim();
      if (lab && !/^[A-Za-z0-9_.,/-]+$/.test(lab)) fail("bBadValue", { name: "labels", detail: clip(lab, 30) });
      const opts = checkLogOpts("gelf", [
        `gelf-address=${a}`,
        `gelf-compression-type=${o.str("compression", "gzip") ?? "gzip"}`,
        `tag=${plain("tag", o.str("tag", "") ?? "")}`,
        ...(lab ? [`labels=${lab}`] : []),
      ]);
      return out(
        join(
          doc(shell, "GELF logging", "Linux, Windows, Docker Desktop"),
          a.startsWith("udp") && warn("GELF over udp is not encrypted and can lose messages."),
          daemonJson("gelf", opts),
          `services:\n  app:\n${composeLogging("gelf", opts)}`,
          runLine(shell, "gelf", opts),
        ),
        "gelf-logging.txt",
      );
    },
  }),

  "docker-journald-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ journald របស់ Docker",
    ov: [
      "Writes the journald log driver for daemon.json, Compose and docker run, the journalctl commands to read it, and journald.conf retention settings.",
      "សរសេរ log driver journald សម្រាប់ daemon.json, Compose និង docker run ពាក្យបញ្ជា journalctl ដើម្បីអានវា និងការកំណត់រក្សា journald.conf។",
    ],
    use: [
      "Use it on systemd hosts to keep container logs next to the system logs with time-based retention.",
      "ប្រើវាលើ host systemd ដើម្បីរក្សា log container នៅជាប់ log ប្រព័ន្ធជាមួយការរក្សាតាមពេល។",
    ],
    lim: lim(
      "gen",
      "Linux with systemd only (not Docker Desktop, not Windows). journald rate-limits chatty containers (RateLimitBurst), so very noisy logs can be dropped.",
      "សម្រាប់តែ Linux ដែលមាន systemd (មិនមែន Docker Desktop មិនមែន Windows)។ journald កំណត់អត្រា container ដែលនិយាយច្រើន (RateLimitBurst) ដូច្នេះ log ដែលលឺខ្លាំងអាចត្រូវបានទម្លាក់។",
    ),
    input: false,
    opts: [
      tx("tag", "{{.Name}}", "Tag.", "tag។"),
      tx("labels", "", "Labels to add, comma separated.", "label ដែលត្រូវបន្ថែម ផ្តាច់ដោយក្បៀស។"),
      tx(
        "maxRetention",
        "14day",
        "journald MaxRetentionSec value (for example 14day).",
        "តម្លៃ MaxRetentionSec របស់ journald (ឧទាហរណ៍ 14day)។",
      ),
      tx("maxUse", "2G", "SystemMaxUse.", "SystemMaxUse។"),
      O.shell,
    ],
    s: [{}, { tag: "docker/{{.Name}}", labels: "com.docker.compose.service", maxRetention: "30day", maxUse: "5G", shell: "powershell" }],
    rel: [
      "docker-log-retention-configuration-generator",
      "docker-syslog-configuration-generator",
      "docker-log-rotation-configuration-generator",
    ],
    refs: LOG_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const lab = (o.str("labels", "") ?? "").trim();
      if (lab && !/^[A-Za-z0-9_.,/-]+$/.test(lab)) fail("bBadValue", { name: "labels", detail: clip(lab, 30) });
      const mr = plain("maxRetention", o.str("maxRetention", "14day") ?? "");
      const mu = plain("maxUse", o.str("maxUse", "2G") ?? "");
      if (!/^\d{1,5}(s|min|h|day|week|month|year)?$/.test(mr) || !/^\d{1,6}[KMGT]?$/.test(mu))
        fail("bBadValue", { name: "journald", detail: "retention like 14day, size like 2G" });
      const opts = checkLogOpts("journald", [`tag=${plain("tag", o.str("tag", "") ?? "")}`, ...(lab ? [`labels=${lab}`] : [])]);
      return out(
        join(
          doc(shell, "journald logging", "Linux with systemd"),
          daemonJson("journald", opts),
          `services:\n  app:\n${composeLogging("journald", opts)}`,
          runLine(shell, "journald", opts),
          cmt("Read the logs:"),
          "journalctl CONTAINER_NAME=web --since '1 hour ago'\njournalctl CONTAINER_TAG=web -f",
          cmt("/etc/systemd/journald.conf (then: sudo systemctl restart systemd-journald):"),
          `[Journal]\nStorage=persistent\nSystemMaxUse=${mu}\nMaxRetentionSec=${mr}`,
        ),
        "journald-logging.txt",
      );
    },
  }),

  ...monitoringMoreTools,
  ...monitoringStackTools,
};
