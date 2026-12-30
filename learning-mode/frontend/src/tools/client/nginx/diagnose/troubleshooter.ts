/* Nginx error troubleshooter: paste error log lines or a message and get the cause and the fix, from the bundled pattern database. */
import { ClientToolError } from "../../shared/report";
import { add, finish, newReport } from "../analyze/report-model";
import { defineScanTool } from "../scan";
import { area } from "../tools/common";
import { ERROR_PATTERNS, matchError } from "./troubleshoot-db";

const SAMPLE = `2026/12/23 02:10:11 [error] 1234#1234: *5 connect() failed (111: Connection refused) while connecting to upstream, client: 203.0.113.9, server: example.com, request: "GET /api/items HTTP/1.1", upstream: "http://127.0.0.1:3000/api/items", host: "example.com"
2026/12/23 02:10:15 [error] 1234#1234: *9 open() "/var/www/html/missing.png" failed (2: No such file or directory), client: 198.51.100.7, server: example.com, request: "GET /missing.png HTTP/1.1", host: "example.com"
2026/12/23 02:11:02 [crit] 1234#1234: *12 SSL_do_handshake() failed (SSL: error:0A00010B:SSL routines::wrong version number) while SSL handshaking, client: 192.0.2.4, server: 0.0.0.0:443
2026/12/23 02:12:44 [emerg] 1#1: unknown directive "proxy_pas" in /etc/nginx/conf.d/app.conf:12
2026/12/23 02:13:09 [error] 1234#1234: *20 client intended to send too large body: 5242880 bytes, client: 203.0.113.9, server: example.com, request: "POST /upload HTTP/1.1"`;

defineScanTool({
  slug: "nginx-error-troubleshooter",
  name: "Nginx Error Troubleshooter",
  group: "Testing & Diagnostics",
  kind: "analyzer",
  options: [
    area("input", "Error log lines or an error message", SAMPLE, {
      rows: 14,
      help: "Analysed in your browser. Paste lines from /var/log/nginx/error.log or the message from nginx -t.",
    }),
  ],
  sample: { label: "Five common errors", options: { input: SAMPLE } },
  run(input) {
    const text = (String(input.options.input ?? "") || input.text).replace(/\r/g, "");
    if (!text.trim()) throw new ClientToolError("MISSING_OPTION", "Paste an nginx error log line or message first.");
    const r = newReport("Nginx error troubleshooter", "input");
    const lines = text
      .split("\n")
      .filter((l) => l.trim())
      .slice(0, 5000);
    const groups = new Map<string, { n: number; example: string }>();
    let unmatched = 0;
    const unknownSamples: string[] = [];
    for (const line of lines) {
      const m = matchError(line);
      if (!m) {
        unmatched += 1;
        if (unknownSamples.length < 5 && /\[(?:error|crit|alert|emerg|warn)\]|nginx:/i.test(line)) unknownSamples.push(line.slice(0, 240));
        continue;
      }
      const g = groups.get(m.pattern.id);
      if (g) g.n += 1;
      else groups.set(m.pattern.id, { n: 1, example: line.slice(0, 300) });
    }
    for (const [id, g] of groups) {
      const p = ERROR_PATTERNS.find((x) => x.id === id)!;
      add(r, {
        id,
        severity: p.severity,
        title: `${p.title}${g.n > 1 ? ` (x${g.n})` : ""}`,
        detail: `${p.cause}${p.status ? ` Visitors usually see HTTP ${p.status}.` : ""}`,
        fix: p.fixes.map((f, i) => `${i + 1}. ${f}`).join("\n"),
        evidence: g.example,
      });
    }
    for (const s of unknownSamples)
      add(r, {
        id: "UNKNOWN_ERROR",
        severity: "info",
        title: "Message not in the database",
        detail:
          "No pattern matched this error line. Search the exact text after the colon; the part in quotes is usually the file, directive or host involved.",
        evidence: s,
      });
    r.tables.push({
      title: "Matched error kinds",
      columns: ["Kind", "Category", "Count", "HTTP status"],
      rows: [...groups].map(([id, g]) => {
        const p = ERROR_PATTERNS.find((x) => x.id === id)!;
        return [p.title, p.category, g.n, p.status ?? ""];
      }),
    });
    r.charts.push({
      title: "Errors by kind",
      items: [...groups]
        .map(([id, g]) => ({ label: ERROR_PATTERNS.find((x) => x.id === id)!.title, value: g.n }))
        .sort((a, b) => b.value - a.value),
    });
    r.summary = {
      lines: lines.length,
      recognized: lines.length - unmatched,
      unrecognized: unmatched,
      kinds: groups.size,
      patternsInDatabase: ERROR_PATTERNS.length,
    };
    r.notes.push(
      "Matching uses a bundled pattern database (no network, nothing uploaded). Fixes are the common ones; always check the quoted path, host and upstream in your own line.",
    );
    if (!r.findings.length)
      add(r, {
        id: "NOTHING",
        severity: "info",
        title: "No known error pattern found",
        detail: "Check that the text is from error.log (lines contain [error], [crit] ...).",
      });
    return finish(r, "No errors that need action", "Errors found in the pasted text");
  },
});
