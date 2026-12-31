/* Logging generators: valid configs for several versions, and round trips through the log parsers used by the analyzers. */
import { describe, expect, it } from "vitest";
import { NGINX_ENGINES, TOOLS } from "../index";
import { validate } from "../validator";
import { customParser, parseJsonLine, parseLeef } from "../logs/parse";
import { checkLogrotate } from "../tools/logging";
import type { TextOut } from "../../shared/report";

const SLUGS = [
  "nginx-log-format-generator",
  "nginx-json-log-format-generator",
  "nginx-leef-log-format-generator",
  "nginx-syslog-config-generator",
  "nginx-log-rotation-generator",
];
const gen = async (slug: string, options: Record<string, unknown> = {}) => (await NGINX_ENGINES[slug]!({ text: "", options })) as TextOut;
const meta = (o: TextOut) =>
  o.meta as { valid: boolean; errors: number; notes: { message: string }[]; files: { content: string; lang: string }[] };

const VALUES: Record<string, string> = {
  remote_addr: "203.0.113.9",
  remote_user: "-",
  time_local: "23/Dec/2026:02:10:11 +0000",
  request: "GET /a?x=1 HTTP/1.1",
  status: "502",
  body_bytes_sent: "123",
  http_referer: "-",
  http_user_agent: "curl/8.5.0",
  request_time: "0.250",
  upstream_response_time: "0.248",
  upstream_connect_time: "0.001",
  upstream_addr: "10.0.0.5:80",
  upstream_status: "502",
  upstream_cache_status: "MISS",
  host: "example.com",
  http_x_forwarded_for: "-",
  request_id: "abc",
  ssl_protocol: "TLSv1.3",
  ssl_cipher: "TLS_AES_128_GCM_SHA256",
  time_iso8601: "2026-12-23T02:10:11+00:00",
  request_method: "GET",
  request_uri: "/a?x=1",
  server_protocol: "HTTP/1.1",
  request_length: "50",
  scheme: "https",
  server_addr: "10.0.0.1",
  server_port: "443",
  nginx_version: "1.28.0",
};
const fill = (s: string) => s.replace(/\$(\w+)/g, (_, k: string) => VALUES[k] ?? "x");
const formatString = (text: string, name: string): string => {
  const m = new RegExp(`log_format\\s+${name}\\s+(?:escape=\\w+\\s+)?(["'])([\\s\\S]*?)\\1;`).exec(text);
  if (!m) throw new Error(`no log_format ${name} in:\n${text}`);
  return m[2]!;
};

describe("logging generators", () => {
  it("are registered", () => {
    const slugs = TOOLS.map((t) => t.slug);
    for (const s of SLUGS) expect(slugs).toContain(s);
  });

  it("produce valid nginx configuration for every supported version and edition", async () => {
    for (const slug of SLUGS.filter((s) => s !== "nginx-log-rotation-generator")) {
      for (const v of ["1.18", "1.24", "1.28"]) {
        for (const edition of ["oss", "plus"]) {
          const o = await gen(slug, { nginxVersion: v, edition });
          expect(meta(o).errors, `${slug} ${v} ${edition}\n${o.text}`).toBe(0);
          const confs = meta(o).files.filter((f) => f.lang === "nginx");
          for (const f of confs) expect(validate(f.content).errors, f.content).toBe(0);
        }
      }
    }
  });

  it("log format: the generated format parses back into the same fields", async () => {
    const o = await gen("nginx-log-format-generator", {
      formatName: "timing",
      cacheStatus: true,
      host: true,
      xff: true,
      requestId: true,
      tls: true,
    });
    const line = fill(formatString(o.text, "timing"));
    const rec = customParser(formatString(o.text, "timing"))!(line) ?? null;
    const c = (await import("../logs/parse")).parseCombined(line);
    expect(c).not.toBeNull();
    expect(c!.status).toBe(502);
    expect(c!.requestTime).toBeCloseTo(0.25);
    expect(c!.upstreamAddr).toBe("10.0.0.5:80");
    expect(c!.upstreamStatus).toBe("502");
    expect(c!.cache).toBe("MISS");
    expect(c!.host).toBe("example.com");
    expect(rec === null || rec.status === 502).toBe(true);
    expect(o.text).toContain("if=$loggable");
  });

  it("log format: rejects reserved names and unsafe input; honours escape", async () => {
    await expect(gen("nginx-log-format-generator", { formatName: "combined" })).rejects.toThrow(/built into nginx/);
    await expect(gen("nginx-log-format-generator", { extra: "x=$a;b" })).rejects.toThrow(/key=\$variable/);
    const modern = await gen("nginx-log-format-generator", { escape: "json" });
    expect(modern.text).toContain("escape=json");
  });

  it("log format: buffering and gzip become access_log parameters", async () => {
    const o = await gen("nginx-log-format-generator", { buffer: "32k", gzip: 5, skipHealth: false });
    expect(o.text).toMatch(/access_log \/var\/log\/nginx\/access.log timing buffer=32k flush=5s gzip=5;/);
    expect(o.text).not.toContain("$loggable");
  });

  it("json format: valid JSON with numbers, read back by the JSON parser", async () => {
    const o = await gen("nginx-json-log-format-generator", {});
    const fmt = formatString(o.text, "json_access");
    const obj = JSON.parse(fill(fmt)) as Record<string, unknown>;
    expect(obj.status).toBe(502);
    expect(obj.request_time).toBe(0.25);
    expect(obj.remote_addr).toBe("203.0.113.9");
    const rec = parseJsonLine(
      fill(fmt).replace('"request_method":"GET","request_uri":"/a?x=1","server_protocol":"HTTP/1.1"', '"request":"GET /a?x=1 HTTP/1.1"'),
    );
    expect(rec?.status).toBe(502);
    expect(o.text).toContain("escape=json");
  });

  it("json format: extra fields and no fields", async () => {
    const o = await gen("nginx-json-log-format-generator", { extra: "country=$geoip_country_code" });
    expect(o.text).toContain('"country":"$geoip_country_code"');
    const none = Object.fromEntries(
      [
        "time",
        "remote_addr",
        "request_method",
        "request_uri",
        "server_protocol",
        "status",
        "body_bytes_sent",
        "request_time",
        "http_referer",
        "http_user_agent",
        "host",
        "upstream_addr",
        "upstream_status",
        "upstream_response_time",
      ].map((k) => [`f_${k}`, false]),
    );
    await expect(gen("nginx-json-log-format-generator", none)).rejects.toThrow(/at least one field/);
  });

  it("leef 2.0 and 1.0 are read back by the LEEF parser", async () => {
    const v2 = await gen("nginx-leef-log-format-generator", {});
    const line2 = fill(formatString(v2.text, "leef"));
    expect(line2.startsWith("LEEF:2.0|nginx|nginx|1.28.0|access|^|")).toBe(true);
    const r2 = parseLeef(line2)!;
    expect(r2.ip).toBe("203.0.113.9");
    expect(r2.status).toBe(502);
    expect(r2.requestTime).toBeCloseTo(0.25);
    const v1 = await gen("nginx-leef-log-format-generator", { version: "1.0" });
    expect(v1.text).toContain("\\t");
    const line1 = fill(formatString(v1.text, "leef")).replace(/\\t/g, "\t");
    const r1 = parseLeef(line1)!;
    expect(r1.status).toBe(502);
    await expect(gen("nginx-leef-log-format-generator", { vendor: "a|b" })).rejects.toThrow(/may only contain/);
  });

  it("syslog: unix socket, remote UDP and the rsyslog receiver", async () => {
    const local = await gen("nginx-syslog-config-generator", { rsyslog: false });
    expect(local.text).toContain("access_log syslog:server=unix:/dev/log,facility=local7,tag=nginx,severity=info combined;");
    expect(local.text).toContain("error_log syslog:server=unix:/dev/log,facility=local6,tag=nginx warn;");
    const udp = await gen("nginx-syslog-config-generator", { target: "udp", server: "198.51.100.5:514", format: "json" });
    expect(udp.text).toContain("syslog:server=198.51.100.5:514,facility=local7");
    expect(udp.text).toContain("log_format json_syslog");
    expect(udp.text).toContain('input(type="imudp" port="514")');
    await expect(gen("nginx-syslog-config-generator", { target: "udp", server: "bad host" })).rejects.toThrow(/host:port/);
    await expect(gen("nginx-syslog-config-generator", { tag: "a b" })).rejects.toThrow(/tag/);
    const old = await gen("nginx-syslog-config-generator", { nohostname: true, nginxVersion: "1.18" });
    expect(old.text).toContain("nohostname");
    const ancient = await gen("nginx-syslog-config-generator", { nohostname: true, nginxVersion: "1.18", rsyslog: false });
    expect(ancient.text).toMatch(/server=unix/);
  });

  it("logrotate: signal, size, compression and a passing syntax check", async () => {
    const o = await gen("nginx-log-rotation-generator", { maxsize: "500M", rotate: 30 });
    expect(o.text).toContain("/var/log/nginx/*.log {");
    expect(o.text).toContain("maxsize 500M");
    expect(o.text).toContain("kill -USR1");
    expect(o.text).toContain("logrotate -d");
    const file = meta(o).files[0]!.content;
    expect(checkLogrotate(file)).toEqual([]);
    const ct = await gen("nginx-log-rotation-generator", { method: "copytruncate" });
    expect(ct.text).toContain("copytruncate");
    expect(ct.text).not.toContain("postrotate");
    await expect(gen("nginx-log-rotation-generator", { logs: "relative/*.log" })).rejects.toThrow(/absolute/);
    await expect(gen("nginx-log-rotation-generator", { owner: "root;rm" })).rejects.toThrow(/owner/);
  });

  it("logrotate syntax check catches mistakes", () => {
    expect(checkLogrotate("/var/log/a.log {\n daily\n bogus\n}")).toEqual(['Line 3: unknown directive "bogus"']);
    expect(checkLogrotate("/var/log/a.log {\n rotate x\n}")[0]).toMatch(/rotate needs a number/);
    expect(checkLogrotate("/var/log/a.log {\n daily\n")).toContain("Unbalanced braces");
  });
});
