/* One normalized view of an HTTP response, built either from the public scanner API or from pasted curl / header text. Every header checker starts here. */
import { ScanError, scanHttp, reasonText } from "@/features/scanner";
import type { HttpScanResult, ScanTiming } from "@/features/scanner";
import { ClientToolError } from "../../shared/report";
import { HeaderSet, parseHttpText, type HeaderPair } from "../analyze/headers";
import { add, finish, newReport, type CommandHint, type ScanReport } from "../analyze/report-model";
import { LOCAL_AGENT_NOTE, TARGET_NOT_ALLOWED_NOTE } from "./commands";

export interface HopInfo {
  url: string | null;
  status: number | null;
  location: string | null;
  protocol: string | null;
  remoteAddress: string | null;
  timing: ScanTiming | null;
  blocked: boolean;
  error: string | null;
}

export interface HttpEvidence {
  mode: "public" | "local";
  url: string | null;
  finalUrl: string | null;
  status: number | null;
  statusText: string | null;
  protocol: string | null;
  headers: HeaderSet;
  hops: HopInfo[];
  timing: ScanTiming | null;
  totalMs: number | null;
  remoteAddress: string | null;
  tlsProtocol: string | null;
  http2: boolean | null;
  http3Advertised: boolean;
  altSvc: string | null;
  bodySample: string | null;
  bodyBytes: number | null;
  /** Request headers seen in the pasted curl -v output. */
  requestHeaders: HeaderPair[];
  requestMethod: string | null;
  outcome: string;
  notes: string[];
}

export type Mode = "public" | "local";

/** Add a scheme to a bare host and check the result is an http(s) URL. */
export function normalizeTarget(target: string): string {
  const t = target.trim();
  if (!t) throw new ClientToolError("MISSING_OPTION", "Enter the website address, for example https://example.com/.");
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    throw new ClientToolError("INVALID_TARGET", `"${t.slice(0, 80)}" is not a valid web address.`);
  }
  if (u.protocol !== "http:" && u.protocol !== "https:")
    throw new ClientToolError("INVALID_TARGET", "Only http:// and https:// addresses can be checked.");
  return u.toString();
}

const OUTCOME_TEXT: Record<string, string> = {
  REDIRECT_BLOCKED:
    "A redirect pointed at a private or otherwise blocked address, so the scanner stopped there (this protects against SSRF).",
  TOO_MANY_REDIRECTS: "More than the allowed number of redirects (5). Check for a redirect loop.",
  REDIRECT_INVALID: "A redirect response had a missing or unparseable Location header.",
  DNS_FAILED: "The host name does not resolve (no such host, or the resolver timed out).",
  CONNECT_FAILED: "The server did not accept a TCP connection (closed port, firewall or server down).",
  TLS_FAILED: "The TLS handshake failed (protocol or cipher mismatch, bad certificate setup).",
  TIMEOUT: "The server did not answer within the scanner's time limit.",
  RESPONSE_INVALID: "The response was malformed or had more than 100 headers or 16 KB of headers.",
};

export const outcomeText = (o: string): string => OUTCOME_TEXT[o] ?? o;

const hopOf = (h: HttpScanResult["hops"][number]): HopInfo => ({
  url: h.url,
  status: h.status,
  location: h.location,
  protocol: null,
  remoteAddress: h.remoteAddress,
  timing: h.timing,
  blocked: h.blocked,
  error: h.error ?? h.blockReason ?? null,
});

/** Evidence from an API result. */
export function fromScan(url: string, r: HttpScanResult): HttpEvidence {
  return {
    mode: "public",
    url,
    finalUrl: r.finalUrl,
    status: r.status,
    statusText: r.statusText,
    protocol: r.protocol,
    headers: new HeaderSet(r.headers),
    hops: r.hops.map(hopOf),
    timing: r.timing,
    totalMs: r.totalMs,
    remoteAddress: r.remoteAddress,
    tlsProtocol: r.tlsProtocol,
    http2: r.http2Supported,
    http3Advertised: r.http3Advertised,
    altSvc: r.altSvc,
    bodySample: r.bodySample,
    bodyBytes: r.bodyBytes,
    requestHeaders: [],
    requestMethod: null,
    outcome: r.outcome,
    notes: [],
  };
}

/** Evidence from pasted text; null when no response is found. */
export function fromText(text: string): HttpEvidence | null {
  const p = parseHttpText(text);
  const last = [...p.responses].reverse().find((r) => r.headers.length > 0 || r.status !== null);
  if (!last) return null;
  const alt = new HeaderSet(last.headers).get("alt-svc");
  return {
    mode: "local",
    url: null,
    finalUrl: null,
    status: last.status,
    statusText: last.reason,
    protocol: last.protocol,
    headers: new HeaderSet(last.headers),
    hops: p.responses.map((r) => ({
      url: null,
      status: r.status,
      location: new HeaderSet(r.headers).get("location"),
      protocol: r.protocol,
      remoteAddress: null,
      timing: null,
      blocked: false,
      error: null,
    })),
    timing: null,
    totalMs: null,
    remoteAddress: p.info.remoteAddress,
    tlsProtocol: p.info.tlsProtocol,
    http2: p.info.alpn ? p.info.alpn === "h2" : last.protocol === "HTTP/2" ? true : null,
    http3Advertised: !!alt && /\bh3(-\d+)?=/.test(alt),
    altSvc: alt,
    bodySample: null,
    bodyBytes: null,
    requestHeaders: p.requestHeaders,
    requestMethod: last.request?.split(" ")[0] ?? null,
    outcome: "OK",
    notes: [],
  };
}

export interface CollectOptions {
  mode: Mode;
  target: string;
  pasted: string;
  method?: "GET" | "HEAD";
  headers?: Record<string, string>;
  includeBody?: boolean;
  follow?: boolean;
  /** Title of the report when the scan stops early. */
  title: string;
  commands: CommandHint[];
}

export type Collected = { ev: HttpEvidence; stop?: undefined } | { ev?: undefined; stop: ScanReport };

/** A report for a scan that could not give a result (blocked target, scan outcome): real information, no fake data. */
export function stopReport(
  title: string,
  mode: ScanReport["mode"],
  id: string,
  headline: string,
  detail: string,
  commands: CommandHint[],
  notes: string[] = [],
): ScanReport {
  const r = newReport(title, mode);
  add(r, { id, severity: "high", title: headline, detail, fix: "Fix the cause shown above, or use Local project mode with the commands." });
  r.commands = commands;
  r.notes = notes;
  r.summary = { outcome: id };
  finish(r, "", headline);
  r.verdict = { level: "bad", text: headline };
  r.score = null;
  r.grade = null;
  return r;
}

/** Run the public scan or parse the pasted text. Returns evidence, or a finished report when the scan could not run (blocked target, outcome). */
export async function collectHttp(o: CollectOptions): Promise<Collected> {
  if (o.mode === "local") {
    const ev = fromText(o.pasted);
    if (!ev) throw new ClientToolError("MISSING_OPTION", "Paste the output of curl -I (or curl -v, or raw response headers) first.");
    ev.notes.push("Parsed on this device from the pasted text. Nothing was sent anywhere.", LOCAL_AGENT_NOTE);
    return { ev };
  }
  const url = normalizeTarget(o.target);
  try {
    const r = await scanHttp({
      url,
      method: o.method ?? "GET",
      followRedirects: o.follow ?? true,
      maxRedirects: 5,
      includeBody: o.includeBody ?? false,
      ...(o.headers ? { headers: o.headers } : {}),
    });
    if (r.outcome !== "OK") {
      const rep = stopReport(o.title, "public", `SCAN_${r.outcome}`, `Scan outcome: ${r.outcome}`, outcomeText(r.outcome), o.commands);
      rep.tables.push({
        title: "Hops reached",
        columns: ["#", "URL", "Status", "Location", "Note"],
        rows: r.hops.map((h) => [h.index, h.url, h.status, h.location, h.error ?? (h.blocked ? "blocked" : "")]),
      });
      return { stop: rep };
    }
    return { ev: fromScan(url, r) };
  } catch (e) {
    if (e instanceof ScanError) {
      const f = e.failure;
      if (f.code === "TARGET_NOT_ALLOWED")
        return {
          stop: stopReport(
            o.title,
            "public",
            "TARGET_NOT_ALLOWED",
            "Target not allowed",
            `${TARGET_NOT_ALLOWED_NOTE} ${reasonText(f.reason) ?? ""}`.trim(),
            o.commands,
            [LOCAL_AGENT_NOTE],
          ),
        };
      if (f.code === "INVALID_TARGET")
        throw new ClientToolError("INVALID_TARGET", "The address could not be understood. Check the spelling.");
      throw new ClientToolError(
        f.code,
        f.code === "RATE_LIMITED"
          ? "Too many scans from your network. Wait a minute and try again."
          : f.code === "SCAN_BUSY"
            ? "The scanner is busy. Try again in a few seconds."
            : f.message,
      );
    }
    throw e;
  }
}
