import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";
import { SCAN_ENGINES } from "../scan-tools";

/* Pasted-output (local mode) checks and logging generators. Public mode needs the live scanner and is not exercised. */
const cat = "nginx-tools";
const local = async (slug: string, input: string, more: Record<string, unknown> = {}) =>
  (await SCAN_ENGINES[slug]!({ text: "", options: { mode: "local", input, ...more } })) as any;
const ids = (report: any) => report.findings.map((f: { id: string }) => f.id);

const headers = (status: string, ...lines: string[]) => [`HTTP/1.1 ${status}`, ...lines, "", ""].join("\r\n");

kat(cat, "nginx-website-availability-checker", "503 is down and 2.5 s exceeds the 1.5 s limit", async () => {
  const r = await local(
    "nginx-website-availability-checker",
    headers("503 Service Unavailable") + "code=503 dns=0.010 connect=0.020 tls=0.030 ttfb=2.400 total=2.500",
  );
  expect(r.summary).toMatchObject({ up: false, status: 503, responseMs: 2500, ttfbMs: 2400 });
  expect(ids(r)).toEqual(expect.arrayContaining(["DOWN_5XX", "SLOW"]));
});

kat(cat, "nginx-http-header-checker", "Three pasted headers with one duplicate", async () => {
  const r = await local(
    "nginx-http-header-checker",
    headers("200 OK", "X-Frame-Options: DENY", "X-Frame-Options: SAMEORIGIN", "Content-Type: text/html"),
  );
  expect(r.summary.headers).toBe(3);
  expect(ids(r)).toContain("HDR_DUPLICATE");
});

kat(cat, "nginx-http-response-checker", "404 HTML without charset", async () => {
  const r = await local("nginx-http-response-checker", headers("404 Not Found", "Content-Type: text/html"));
  expect(ids(r)).toEqual(expect.arrayContaining(["STATUS_404", "NO_CHARSET"]));
});

kat(cat, "nginx-http-redirect-checker", "Two hops ending in 200", async () => {
  const r = await local(
    "nginx-http-redirect-checker",
    headers("301 Moved Permanently", "Location: https://example.test/a") +
      headers("302 Found", "Location: https://example.test/b") +
      headers("200 OK"),
  );
  expect(r.summary).toMatchObject({ redirects: 2, hops: 3, finalStatus: 200 });
  expect(ids(r)).toContain("REDIRECT_CHAIN");
});

kat(cat, "nginx-http-protocol-checker", "HTTP/2 response advertising h3", async () => {
  const r = await local("nginx-http-protocol-checker", 'HTTP/2 200\r\nalt-svc: h3=":443"; ma=86400\r\n\r\n');
  expect(r.summary).toMatchObject({ http2: true, http3Advertised: true });
  const old = await local(
    "nginx-http-protocol-checker",
    "* SSL connection using TLSv1 / AES128-SHA\n< HTTP/1.1 200 OK\n< Content-Type: text/html\n",
  );
  expect(ids(old)).toContain("OLD_TLS");
});

kat(cat, "nginx-version-checker", "1.18 is an end-of-life line; a bare nginx header hides the version", async () => {
  const old = await local("nginx-version-checker", "Server: nginx/1.18.0");
  expect(old.summary.detected).toBe("1.18.0");
  expect(ids(old)).toContain("EOL");
  expect(ids(await local("nginx-version-checker", "Server: nginx"))).toContain("VERSION_HIDDEN");
});

kat(cat, "nginx-mime-type-checker", "Octet-stream without nosniff, then plain HTML", async () => {
  const bad = await local("nginx-mime-type-checker", headers("200 OK", "Content-Type: application/octet-stream"));
  expect(bad.summary).toMatchObject({ contentType: "application/octet-stream", nosniff: false });
  expect(ids(bad)).toContain("MIME_NO_NOSNIFF");
  const good = await local(
    "nginx-mime-type-checker",
    headers("200 OK", "Content-Type: text/html; charset=utf-8", "X-Content-Type-Options: nosniff"),
  );
  expect(good.summary.nosniff).toBe(true);
  expect(ids(good)).not.toContain("MIME_NO_CHARSET");
});

kat(cat, "nginx-compression-checker", "Same HTML headers with and without Content-Encoding", async () => {
  const plain = await local("nginx-compression-checker", headers("200 OK", "Content-Type: text/html"));
  expect(ids(plain)).toContain("NOT_ENCODED");
  const gz = await local(
    "nginx-compression-checker",
    headers("200 OK", "Content-Type: text/html", "Content-Encoding: gzip", "Vary: Accept-Encoding"),
  );
  expect(ids(gz)).toContain("ENCODED");
  expect(ids(gz)).not.toContain("NO_VARY");
});

kat(cat, "nginx-cache-header-checker", "One-hour max-age with an ETag, and a no-store conflict", async () => {
  const r = await local(
    "nginx-cache-header-checker",
    headers("200 OK", "Content-Type: text/css", "Cache-Control: public, max-age=3600", 'ETag: "a1"'),
  );
  expect(r.summary).toMatchObject({ maxAge: 3600, sMaxAge: null, validators: true });
  const bad = await local("nginx-cache-header-checker", headers("200 OK", "Cache-Control: no-store, max-age=60"));
  expect(ids(bad)).toContain("CACHE_CONFLICT");
});

kat(cat, "nginx-cors-header-tester", "Wildcard origin with credentials is invalid per the Fetch standard", async () => {
  const r = await local(
    "nginx-cors-header-tester",
    headers("200 OK", "Access-Control-Allow-Origin: *", "Access-Control-Allow-Credentials: true"),
  );
  expect(r.summary).toMatchObject({ allowOrigin: "*", credentials: true });
  expect(ids(r)).toContain("CORS_STAR_CREDS");
});

kat(cat, "nginx-localhost-header-analyzer", "X-Powered-By leak is reported", async () => {
  const r = await local("nginx-localhost-header-analyzer", headers("200 OK", "X-Powered-By: PHP/8.1.2", "Content-Type: text/html"));
  expect(ids(r)).toContain("X_POWERED_BY");
  expect(r.tables.at(-1).rows).toContainEqual(["X-Powered-By", "PHP/8.1.2"]);
});

kat(cat, "nginx-tls-protocol-checker", "TLS 1.0 with a CBC cipher against TLS 1.3 with GCM", async () => {
  const chain = "Certificate chain\n 0 s:CN = example.test\n   i:CN = Example CA\n---\n";
  const old = await local(
    "nginx-tls-protocol-checker",
    chain + "    Protocol  : TLSv1\n    Cipher    : AES128-SHA\nVerify return code: 0 (ok)\n",
  );
  expect(ids(old)).toEqual(expect.arrayContaining(["OLD_PROTOCOL", "WEAK_CIPHER"]));
  const modern = await local(
    "nginx-tls-protocol-checker",
    chain + "New, TLSv1.3, Cipher is TLS_AES_256_GCM_SHA384\nVerify return code: 0 (ok)\n",
  );
  expect(modern.summary).toMatchObject({ protocol: "TLSv1.3", cipher: "TLS_AES_256_GCM_SHA384" });
  expect(ids(modern)).toEqual(expect.arrayContaining(["PROTOCOL_OK", "CIPHER_OK"]));
});

kat(cat, "nginx-ssl-chain-checker", "s_client chain listing with only the leaf", async () => {
  const r = await local(
    "nginx-ssl-chain-checker",
    "Certificate chain\n 0 s:CN = example.test\n   i:CN = Example Intermediate\n---\nVerify return code: 21 (unable to verify the first certificate)\n",
  );
  expect(ids(r)).toEqual(expect.arrayContaining(["ONLY_LEAF", "VERIFY"]));
});

kat(cat, "nginx-dns-lookup", "Two dig answer lines", async () => {
  const r = await local("nginx-dns-lookup", "example.test. 300 IN A 192.0.2.7\nexample.test. 3600 IN MX 10 mail.example.test.\n", {
    types: "A MX",
  });
  expect(r.summary).toMatchObject({ records: 2 });
  expect(r.tables[0].rows.map((row: unknown[]) => row.slice(3))).toEqual(
    expect.arrayContaining([
      [300, "192.0.2.7"],
      [3600, "10 mail.example.test"],
    ]),
  );
});

kat(cat, "nginx-error-troubleshooter", "Two refused upstream connections and one unknown directive", async () => {
  const refused = "2026/12/28 10:00:00 [error] 1#1: *1 connect() failed (111: Connection refused) while connecting to upstream";
  const r = await local(
    "nginx-error-troubleshooter",
    [refused, refused, '2026/12/28 10:00:01 [emerg] 1#1: unknown directive "proxy_pas" in /etc/nginx/nginx.conf:4'].join("\n"),
  );
  expect(r.summary).toMatchObject({ lines: 3, recognized: 3, unrecognized: 0, kinds: 2 });
});

kat(cat, "nginx-suspicious-request-analyzer", "One SQL injection and one dotenv probe among three requests", async () => {
  const line = (ip: string, path: string) => `${ip} - - [28/Dec/2026:10:00:00 +0000] "GET ${path} HTTP/1.1" 404 10 "-" "fixture"`;
  const r = await local(
    "nginx-suspicious-request-analyzer",
    [line("192.0.2.1", "/a?id=1%20UNION%20SELECT%20password%20FROM%20users"), line("192.0.2.2", "/.env"), line("192.0.2.3", "/about")].join(
      "\n",
    ),
  );
  const text = JSON.stringify(r);
  expect(text).toContain("192.0.2.1");
  expect(text).toContain("192.0.2.2");
  expect(JSON.stringify(r.tables)).not.toContain("192.0.2.3");
});

const gen = async (slug: string, options: Record<string, unknown> = {}) => {
  const out: any = await run(cat, slug, options);
  return typeof out === "string" ? out : JSON.stringify(out);
};

kat(cat, "nginx-log-format-generator", "log_format name is reused by access_log and carries request time", async () => {
  const out = await gen("nginx-log-format-generator", { formatName: "ledger" });
  expect(out).toMatch(
    /log_format ledger '\$remote_addr - \$remote_user \[\$time_local\] "\$request" \$status [^']*request_time=\$request_time[^']*';/,
  );
  expect(out).toMatch(/access_log \/var\/log\/nginx\/access\.log ledger[ ;]/);
});

kat(cat, "nginx-json-log-format-generator", "The quoted format is JSON once variables are filled in", async () => {
  const out = await gen("nginx-json-log-format-generator");
  expect(out).toContain("escape=json");
  const body = /log_format json_access escape=json '(\{[^']*\})';/.exec(out)![1]!;
  const record = JSON.parse(body.replace(/\$\w+/g, "1"));
  expect(record).toMatchObject({ status: 1, remote_addr: "1", request_uri: "1" });
});

kat(cat, "nginx-leef-log-format-generator", "LEEF 2.0 header has five fields then the delimiter", async () => {
  const out = await gen("nginx-leef-log-format-generator", { vendor: "Acme", delimiter: "~" });
  expect(out).toContain("LEEF:2.0|Acme|nginx|$nginx_version|access|~|devTime=$time_iso8601~");
  expect(out).toContain("~src=$remote_addr~");
});

kat(cat, "nginx-syslog-config-generator", "UDP destination with facility, tag and severity parameters", async () => {
  const out = await gen("nginx-syslog-config-generator", { target: "udp", server: "192.0.2.9:1514", tag: "edge" });
  expect(out).toContain("syslog:server=192.0.2.9:1514,facility=local7,tag=edge,severity=info");
});

kat(cat, "nginx-log-rotation-generator", "Weekly rotation keeping 9 files with USR1 reopen", async () => {
  const out = await gen("nginx-log-rotation-generator", { frequency: "weekly", rotate: 9 });
  expect(out).toMatch(/\/var\/log\/nginx\/\*\.log \{\s+weekly\s+missingok\s+rotate 9\s/);
  expect(out).toContain('kill -USR1 "$(cat /run/nginx.pid)"');
});
