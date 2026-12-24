/* Regression tests for the findings in docs/NGINX_LOGS_REBUILD.md. */
import { describe, expect, it } from "vitest";
import { decodeShare, encodeShare } from "@/workspace/lib/share";
import { canShareInputs } from "@/workspace/lib/sensitive";
import { NGINX_ENGINES } from "../index";
import { SCAN_ENGINES } from "../scan-tools";
import type { ScanReport } from "../analyze/report-model";
import type { TextOut } from "../../shared/report";
import { LOG_LIMITS, Reservoir, streamLogLines } from "../logs/engine";
import { customParser, parseCombined, parseErrorLine, parseJsonLine, parseLeef, parseLogTime, parseTimingList } from "../logs/parse";
import { NGINX_LOG_SLUGS } from "../logs/slugs";

const run = async (slug: string, input: string, options: Record<string, unknown> = {}) =>
  (await SCAN_ENGINES[slug]!({ text: "", options: { input, ...options } })) as ScanReport;
const ids = (r: ScanReport) => r.findings.map((f) => f.id);
const line = (uri: string, agent = "curl/8.5.0", time = "23/Dec/2026:02:10:11 +0000", status = 200, tail = "") =>
  `203.0.113.9 - - [${time}] "GET ${uri} HTTP/1.1" ${status} 5 "-" "${agent}"${tail}`;
const gz = async (text: string) => {
  const stream = new Response(text).body!.pipeThrough(new CompressionStream("gzip"));
  return new File([await new Response(stream).arrayBuffer()], "access.log.gz");
};
const collect = async (input: { text?: string; files?: File[] }, limits = LOG_LIMITS) => {
  const lines: string[] = [];
  const meta = await streamLogLines({ text: input.text ?? "", options: {}, files: input.files }, (l) => lines.push(l), limits);
  return { lines, meta };
};

describe("combined user agent", () => {
  it("has no closing quote, treats - as missing and keeps escaped quotes", () => {
    expect(parseCombined(line("/", "curl/8.5.0"))!.userAgent).toBe("curl/8.5.0");
    expect(parseCombined(line("/", "-"))!.userAgent).toBeNull();
    expect(parseCombined(line("/", 'a \\"b\\" c'))!.userAgent).toBe('a \\"b\\" c');
    expect(parseCombined(line("/", "x", undefined, 200, " request_time=0.5"))!.requestTime).toBe(0.5);
  });
});

describe("status analyzer with raw NGINX Plus endpoint output", () => {
  const status = (body: unknown) => run("nginx-status-analyzer", JSON.stringify(body), { mode: "local" });

  it("reads /connections, /http/server_zones and /http/upstreams", async () => {
    expect(ids(await status({ accepted: 10, dropped: 2, active: 1, idle: 3 }))).toEqual(["PLUS_DROPPED"]);
    const zones = await status({ site: { processing: 0, requests: 100, responses: { "5xx": 20 }, discarded: 0 } });
    expect(ids(zones)).toEqual(["PLUS_ZONE_5XX"]);
    const ups = await status({ api: { peers: [{ server: "10.0.0.1:80", state: "unhealthy" }], keepalive: 0 } });
    expect(ids(ups)).toEqual(["PLUS_PEER_DOWN"]);
  });

  it("still rejects unrelated JSON", async () => {
    await expect(status({ hello: { world: 1 } })).rejects.toThrow(/neither/);
    await expect(status({})).rejects.toThrow(/neither/);
  });
});

describe("custom log_format", () => {
  const sample = '1.2.3.4 [23/Dec/2026:02:10:11 +0000] "GET /a HTTP/1.1" 200 rt=0.5';

  it("joins several quoted strings, with or without the directive", () => {
    const parts = `'$remote_addr [$time_local] '\n    '"$request" $status '\n    "rt=$request_time"`;
    for (const fmt of [`log_format main ${parts};`, `log_format main escape=default ${parts};`]) {
      expect(customParser(fmt)!(sample)?.requestTime).toBe(0.5);
    }
    // A single-line text box drops the newlines and leaves only the indentation.
    expect(customParser(`'$remote_addr [$time_local] ''"$request" $status '    'rt=$request_time'`)!(sample)?.path).toBe("/a");
  });

  it("keeps a format whose own text is double-quoted", () => {
    expect(customParser('"$remote_addr" "$status"')!('"1.2.3.4" "200"')?.ip).toBe("1.2.3.4");
  });

  it("parses the multi-part directive written by the log format generator", async () => {
    const out = (await NGINX_ENGINES["nginx-log-format-generator"]!({ text: "", options: { formatName: "timing" } })) as TextOut;
    const directive = /log_format\s+timing\s[\s\S]*?';/.exec(out.text)![0];
    const values: Record<string, string> = {
      remote_addr: "203.0.113.9",
      time_local: "23/Dec/2026:02:10:11 +0000",
      request: "GET /a HTTP/1.1",
      status: "200",
    };
    const format = [...directive.matchAll(/'((?:\\.|[^'\\])*)'/g)].map((m) => m[1]).join("");
    const logLine = format.replace(/\$(\w+)/g, (_, k: string) => values[k] ?? "1");
    expect(customParser(directive)!(logLine)?.status).toBe(200);
  });
});

describe("size limits", () => {
  it("stops a .gz that unpacks past the cap", async () => {
    const file = await gz(`${line("/")}\n`.repeat(200));
    await expect(collect({ files: [file] }, { ...LOG_LIMITS, decompressedBytes: 1000 })).rejects.toThrow(/unpacks to more than/);
    expect((await collect({ files: [file] })).lines).toHaveLength(200);
  });

  it("skips over-long lines, including ones split across chunks or never ended", async () => {
    const limits = { ...LOG_LIMITS, lineChars: 100 };
    const long = "x".repeat(300_000);
    for (const input of [{ text: `a\n${long}\nb` }, { files: [new File([`a\n${long}\nb`], "a.log")] }]) {
      const { lines, meta } = await collect(input, limits);
      expect(lines).toEqual(["a", "b"]);
      expect(meta).toMatchObject({ longLines: 1, totalLines: 3 });
    }
    const open = await collect({ files: [new File([`a\n${long}`], "a.log")] }, limits);
    expect(open.lines).toEqual(["a"]);
    expect(open.meta.longLines).toBe(1);
  });

  it("reports skipped long lines", async () => {
    const r = await run("nginx-access-log-analyzer", `${line("/")}\n${"x".repeat(LOG_LIMITS.lineChars + 1)}`);
    expect(r.notes.join(" ")).toMatch(/longer than 64 KB/);
  });
});

describe("URL decoding", () => {
  it("still sees an attack next to an invalid escape or invalid UTF-8", async () => {
    for (const junk of ["%zz", "%ff", "%"]) {
      const r = await run("nginx-suspicious-request-analyzer", line(`/?q=1%20UNION%20SELECT%20a&z=${junk}`));
      expect(ids(r), junk).toContain("SQLI");
    }
    const xss = await run("nginx-suspicious-request-analyzer", line("/?q=%ff%3Cscript%3E"));
    expect(ids(xss)).toContain("XSS");
  });
});

describe("share links", () => {
  it("never carry pasted log text", () => {
    const fields = [{ name: "input", label: "Log", type: "textarea" as const }];
    for (const slug of [...NGINX_LOG_SLUGS, "nginx-status-analyzer"]) {
      expect(canShareInputs(slug, false, false), slug).toBe(false);
      const text = line("/?session=abc");
      const inputs = { "field:input": text, text };
      const { param } = encodeShare(fields, { input: text }, inputs, { allowInputs: canShareInputs(slug, false, false) });
      expect(decodeShare(param, fields, Object.keys(inputs))).toEqual({ values: {}, inputs: {} });
    }
    expect(canShareInputs("nginx-config-formatter", false, false)).toBe(true);
  });
});

describe("remaining accuracy and format fixes", () => {
  it("keeps upstream times aligned and does not count an internal redirect as a retry", async () => {
    expect(parseTimingList("-, 0.2 : 0.3")).toEqual([null, 0.2, 0.3]);
    expect(parseTimingList("-")).toBeNull();
    const tail = ' upstream_addr="10.0.0.1:80 : 10.0.0.2:80" upstream_status="200 : 200" upstream_response_time="- : 2.000"';
    const r = await run("nginx-upstream-response-analyzer", line("/", "x", undefined, 200, tail));
    expect(ids(r)).not.toContain("RETRIES");
    const rows = r.tables.find((t) => t.title === "Upstream servers")!.rows;
    expect(rows.map((row) => [row[0], row[1], row[3], row[4]])).toEqual([
      ["10.0.0.1:80", 1, 0, "-"],
      ["10.0.0.2:80", 1, 0, "2.000 s"],
    ]);
  });

  it("keeps quiet periods in the traffic timeline and dates multi-day labels", async () => {
    const at = (t: string) => line("/", "x", t);
    const gap = await run(
      "nginx-request-traffic-analyzer",
      [at("23/Dec/2026:02:00:00 +0000"), at("23/Dec/2026:02:03:00 +0000")].join("\n"),
    );
    expect(gap.charts[0]!.items.map((i) => i.value)).toEqual([1, 0, 0, 1]);
    const days = await run(
      "nginx-request-traffic-analyzer",
      [at("23/Dec/2026:02:00:00 +0000"), at("24/Dec/2026:02:00:00 +0000")].join("\n"),
    );
    expect(days.charts[0]!.items[0]!.label).toBe("12-23 02:00");
  });

  it("does not call a long successful download a timeout", async () => {
    const at = (status: number) => line("/big", "x", undefined, status, " request_time=75.0");
    expect(ids(await run("nginx-response-time-analyzer", at(200)))).not.toContain("TIMEOUT_HITS");
    expect(ids(await run("nginx-response-time-analyzer", at(504)))).toContain("TIMEOUT_HITS");
  });

  it("samples percentiles the same way every time", () => {
    const sample = () => {
      const r = new Reservoir(10);
      for (let i = 0; i < 1000; i++) r.add(i);
      return r.sorted();
    };
    expect(sample()).toEqual(sample());
  });

  it("parses lines behind a syslog header", () => {
    for (const head of ["<190>Dec 23 02:10:11 web1 nginx: ", "Dec  3 02:10:11 nginx: ", "2026-12-23T02:10:11.000+00:00 web1 nginx[12]: "]) {
      expect(parseCombined(head + line("/a"))?.ip, head).toBe("203.0.113.9");
      expect(parseJsonLine(`${head}{"remote_addr":"1.2.3.4","status":200}`)?.ip).toBe("1.2.3.4");
      expect(parseLeef(`${head}LEEF:1.0|n|n|1|a|src=1.2.3.4\thttpStatus=200`)?.ip).toBe("1.2.3.4");
      expect(parseErrorLine(`${head}2026/12/23 02:10:11 [error] 1#1: boom`)?.message).toBe("boom");
      expect(customParser("$remote_addr $status")!(`${head}1.2.3.4 200`)?.ip).toBe("1.2.3.4");
    }
  });

  it("accepts LEEF 2.0 without a delimiter field and epoch timestamps", () => {
    expect(parseLeef("LEEF:2.0|n|n|1|a|src=1.2.3.4\thttpStatus=200")?.status).toBe(200);
    expect(parseLogTime("1766455811.250")).toBe(1766455811250);
    expect(parseJsonLine('{"remote_addr":"1.2.3.4","status":200,"msec":1766455811.25}')?.time).toBe(1766455811250);
  });
});

describe("share links of tools that take pasted output", () => {
  it.each(["nginx-error-troubleshooter", "nginx-ssl-chain-checker", "nginx-http-header-checker", "nginx-cookie-security-checker"])(
    "%s never shares its text",
    (slug) => expect(canShareInputs(slug, false, false)).toBe(false),
  );
});
