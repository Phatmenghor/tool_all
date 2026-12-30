/* Copyable commands for checking localhost and internal hosts, per operating system. The browser cannot reach those; the user runs them and pastes the output. */
import type { CommandHint } from "../analyze/report-model";

// Every user-controlled value is single-quoted (POSIX shell and PowerShell), with control characters and line breaks removed first,
// so a host or URL taken from a shared link can never add a second command when pasted into a terminal.
const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, "");
/** POSIX single-quoted form of any text (control characters removed). */
export const shellQuote = (s: string) => q(s);
const q = (s: string) => `'${clean(s).replace(/'/g, "'\\''")}'`;
const pq = (s: string) => `'${clean(s).replace(/['\u2018\u2019\u201a\u201b]/g, "''")}'`;

/** Host part of a URL or host string (no scheme, path or port). */
export function hostOf(target: string): string {
  const t = clean(target)
    .trim()
    .replace(/^[a-z]+:\/\//i, "");
  return t.split(/[/?#]/)[0]!.replace(/^.*@/, "").replace(/:\d+$/, "") || "example.com";
}

const withScheme = (t: string) =>
  /^[a-z]+:\/\//i.test(clean(t).trim()) ? clean(t).trim() : `https://${clean(t).trim() || "example.com"}/`;

export function httpCommands(target: string): CommandHint[] {
  const u = withScheme(target);
  return [
    { os: "Linux / macOS", label: "Headers only", command: `curl -sSI ${q(u)}` },
    {
      os: "Linux / macOS",
      label: "Verbose with redirects, TLS and timing",
      command: `curl -sSLv -o /dev/null -w '\\ncode=%{http_code} dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} total=%{time_total}\\n' ${q(u)} 2>&1`,
    },
    { os: "Windows", label: "Headers only (PowerShell 7)", command: `curl.exe -sSI ${pq(u)}` },
    {
      os: "Windows",
      label: "Headers only (Windows PowerShell)",
      command: `(Invoke-WebRequest -Uri ${pq(u)} -Method Head -UseBasicParsing).Headers | Format-List`,
    },
  ];
}

export function tlsCommands(target: string): CommandHint[] {
  const h = hostOf(target);
  return [
    {
      os: "Linux / macOS",
      label: "Certificate chain and handshake",
      command: `openssl s_client -connect ${q(`${h}:443`)} -servername ${q(h)} -showcerts </dev/null`,
    },
    {
      os: "Linux / macOS",
      label: "Leaf certificate dates and names",
      command: `openssl s_client -connect ${q(`${h}:443`)} -servername ${q(h)} </dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates -ext subjectAltName`,
    },
    {
      os: "Linux / macOS",
      label: "Test one protocol (tls1_2, tls1_3)",
      command: `openssl s_client -connect ${q(`${h}:443`)} -servername ${q(h)} -tls1_2 </dev/null`,
    },
    { os: "Windows", label: "TCP reachability", command: `Test-NetConnection ${pq(h)} -Port 443` },
  ];
}

export function dnsCommands(target: string): CommandHint[] {
  const h = hostOf(target);
  return [
    { os: "Linux / macOS", label: "All common records", command: `dig ${q(h)} ANY +noall +answer` },
    {
      os: "Linux / macOS",
      label: "One record type",
      command: `dig ${q(h)} A +noall +answer && dig ${q(h)} AAAA +noall +answer && dig ${q(h)} MX +noall +answer`,
    },
    { os: "Windows", label: "Any record type", command: `nslookup -type=any ${pq(h)}` },
    { os: "Windows", label: "PowerShell", command: `Resolve-DnsName ${pq(h)} -Type A` },
  ];
}

export function cacheCompressCommands(target: string): CommandHint[] {
  const u = withScheme(target);
  return [
    { os: "Linux / macOS", label: "Ask for gzip and brotli", command: `curl -sSI -H 'Accept-Encoding: gzip, br' ${q(u)}` },
    { os: "Windows", label: "Ask for gzip and brotli", command: `curl.exe -sSI -H 'Accept-Encoding: gzip, br' ${pq(u)}` },
  ];
}

export function corsCommands(target: string, origin: string): CommandHint[] {
  const u = withScheme(target);
  return [
    { os: "Linux / macOS", label: "Simple request with an Origin", command: `curl -sSI -H ${q(`Origin: ${origin}`)} ${q(u)}` },
    {
      os: "Linux / macOS",
      label: "Preflight",
      command: `curl -sSI -X OPTIONS -H ${q(`Origin: ${origin}`)} -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: content-type,authorization' ${q(u)}`,
    },
    {
      os: "Windows",
      label: "Preflight",
      command: `curl.exe -sSI -X OPTIONS -H ${pq(`Origin: ${origin}`)} -H 'Access-Control-Request-Method: POST' ${pq(u)}`,
    },
  ];
}

/** The standing note for localhost and internal checks. */
export const LOCAL_AGENT_NOTE =
  "Automatic scanning of localhost and private networks is not provided: it would need a local agent or browser extension. Run the commands on your machine and paste the output.";

/** Why the public scanner refuses private targets. */
export const TARGET_NOT_ALLOWED_NOTE =
  "The public scanner only reaches public internet hosts. Localhost, private, link-local and internal addresses are refused by design (SSRF protection). Use Local project mode with the commands below.";
