/* The one request sender of the API Tools. It runs in the BROWSER with fetch (never through a Learning Mode server) and enforces the
 * safety rules: http(s) only, no ambient cookies, no referrer, hard timeout, streamed response size cap, run-level request budget. */
import { LIMITS, fail, type Pair } from "./spec";
import { effectiveHeaders, parseHttpUrl, toCurl, type HeaderPair, type RequestSpec } from "./request";

export type TargetClass = "public" | "loopback" | "private" | "link-local" | "metadata" | "unspecified";

/** Classifies the host of a URL for the in-UI notice (the browser itself talks to the target, so this is informational, not a relay filter). */
export function classifyTarget(url: string): { kind: TargetClass; host: string } {
  const u = parseHttpUrl(url);
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const kind = classifyHost(host);
  return { kind, host };
}

export function classifyHost(host: string): TargetClass {
  if (host === "localhost" || host.endsWith(".localhost") || host === "::1") return "loopback";
  if (host === "::" || host === "0.0.0.0") return "unspecified";
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (host === "169.254.169.254" || host === "100.100.100.200") return "metadata";
    if (a === 127) return "loopback";
    if (a === 169 && b === 254) return "link-local";
    if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return "private";
    if (a === 0) return "unspecified";
  }
  if (/^f[cd][0-9a-f]{2}:/.test(host)) return "private";
  if (/^fe[89ab][0-9a-f]:/.test(host)) return "link-local";
  if (host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".lan") || !host.includes(".")) return "private";
  return "public";
}

/** Headers the browser forbids scripts to set (fetch silently drops them). */
export const FORBIDDEN_HEADERS = new Set([
  "accept-charset",
  "accept-encoding",
  "access-control-request-headers",
  "access-control-request-method",
  "connection",
  "content-length",
  "cookie",
  "cookie2",
  "date",
  "dnt",
  "expect",
  "host",
  "keep-alive",
  "origin",
  "referer",
  "set-cookie",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "via",
  "user-agent",
]);

export interface SendOptions {
  timeoutMs?: number;
  maxBodyBytes?: number;
  followRedirects?: boolean;
  /** Injected for tests. */
  fetchImpl?: typeof fetch;
}

export interface SendResult {
  status: number;
  statusText: string;
  ok: boolean;
  url: string;
  redirected: boolean;
  type: string;
  headers: HeaderPair[];
  bodyText: string;
  bodyBytes: number;
  truncated: boolean;
  timeMs: number;
  notes: string[];
}

export interface SendFailure {
  failed: true;
  kind: "timeout" | "network-or-cors" | "mixed-content" | "blocked" | "aborted";
  message: string;
  timeMs: number;
  notes: string[];
}

/** Browser-honest note about why a request can fail even though the server is up. */
export const CORS_NOTE: Pair = [
  "The browser blocked or could not read the answer. Typical reasons: the server does not send Access-Control-Allow-Origin for this site (CORS), the page is https but the target is plain http (mixed content), or the host is unreachable. Use the cURL command shown below from a terminal instead.",
  "កម្មវិធីរុករកបានរារាំង ឬមិនអាចអានចម្លើយទេ។ មូលហេតុទូទៅ៖ ម៉ាស៊ីនមេមិនផ្ញើ Access-Control-Allow-Origin (CORS) ទំព័រជា https តែគោលដៅជា http ឬមិនអាចទាក់ទងម៉ាស៊ីនបាន។ សូមប្រើពាក្យបញ្ជា cURL ខាងក្រោមពី terminal ជំនួស។",
];

function bodyInit(spec: RequestSpec): BodyInit | undefined {
  if (["GET", "HEAD"].includes(spec.method)) return undefined;
  const b = spec.body;
  if (b.kind === "none") return undefined;
  if (b.kind === "multipart") {
    const fd = new FormData();
    for (const f of b.fields ?? []) {
      if (f.file) fd.append(f.name, new Blob([""], { type: f.contentType ?? "application/octet-stream" }), f.file);
      else fd.append(f.name, f.value);
    }
    return fd;
  }
  return b.text ?? "";
}

/** Sends one request from the browser. Returns a failure object instead of throwing for network-level problems. */
export async function sendRequest(spec: RequestSpec, o: SendOptions = {}): Promise<SendResult | SendFailure> {
  const u = parseHttpUrl(spec.url);
  const notes: string[] = [];
  const timeoutMs = Math.min(Math.max(o.timeoutMs ?? 15_000, 100), LIMITS.timeoutMs);
  const maxBytes = Math.min(o.maxBodyBytes ?? 1_000_000, LIMITS.responseBytes);
  if (u.username || u.password) notes.push("Credentials in the URL are not sent by fetch; use the Authorization header.");
  const headers = new Headers();
  for (const h of effectiveHeaders(spec)) {
    if (FORBIDDEN_HEADERS.has(h.name.toLowerCase()) || /^(sec-|proxy-)/i.test(h.name)) {
      notes.push(`Header "${h.name}" is controlled by the browser and was not sent.`);
      continue;
    }
    try {
      headers.append(h.name, h.value);
    } catch {
      notes.push(`Header "${h.name}" is not valid and was not sent.`);
    }
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  const t0 = Date.now();
  const f = o.fetchImpl ?? globalThis.fetch;
  try {
    const init: RequestInit = {
      method: spec.method,
      headers,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      redirect: o.followRedirects === false ? "manual" : "follow",
      signal: ctl.signal,
    };
    const body = bodyInit(spec);
    if (body !== undefined) init.body = body;
    const res = await f(u.toString(), init);
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    let truncated = false;
    let counted = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        counted += value.length;
        if (total < maxBytes) {
          const take = Math.min(value.length, maxBytes - total);
          chunks.push(value.subarray(0, take));
          total += take;
          if (take < value.length) truncated = true;
        } else truncated = true;
        if (counted > LIMITS.responseBytes) {
          await reader.cancel();
          truncated = true;
          break;
        }
      }
    }
    const merged = new Uint8Array(total);
    let at = 0;
    for (const c of chunks) {
      merged.set(c, at);
      at += c.length;
    }
    const outHeaders: HeaderPair[] = [];
    res.headers.forEach((value, name) => outHeaders.push({ name, value }));
    if (res.type === "opaqueredirect")
      notes.push("The browser hides redirect responses in manual mode; follow redirects to see the final answer.");
    if (res.type === "opaque") notes.push("Opaque response: the server did not allow this site to read it (CORS).");
    return {
      status: res.status,
      statusText: res.statusText,
      ok: res.ok,
      url: res.url || u.toString(),
      redirected: res.redirected,
      type: res.type,
      headers: outHeaders,
      bodyText: new TextDecoder("utf-8", { fatal: false }).decode(merged),
      bodyBytes: counted || total,
      truncated,
      timeMs: Date.now() - t0,
      notes,
    };
  } catch (e) {
    const timeMs = Date.now() - t0;
    if (ctl.signal.aborted) return { failed: true, kind: "timeout", message: `No answer within ${timeoutMs} ms.`, timeMs, notes };
    const mixed =
      typeof location !== "undefined" &&
      location.protocol === "https:" &&
      u.protocol === "http:" &&
      classifyHost(u.hostname) !== "loopback";
    return {
      failed: true,
      kind: mixed ? "mixed-content" : "network-or-cors",
      message: e instanceof Error ? e.message : String(e),
      timeMs,
      notes,
    };
  } finally {
    clearTimeout(timer);
  }
}

export const isFailure = (r: SendResult | SendFailure): r is SendFailure => "failed" in r;

/** The dry-run / preview block every network tool shows: the request as cURL and the target classification. */
export function previewOf(spec: RequestSpec): { curl: string; target: { kind: TargetClass; host: string }; notes: string[] } {
  const target = classifyTarget(spec.url);
  const notes: string[] = [];
  if (target.kind !== "public")
    notes.push(
      `Target host ${target.host} is ${target.kind}: the request leaves YOUR browser and goes straight to it; Learning Mode servers never see it.`,
    );
  return { curl: toCurl(spec, { multiline: true, redact: true }), target, notes };
}

/** Run-level budget: a tool that sends several requests must call this to stay within LIMITS. */
export function assertBudget(count: number): void {
  if (count > LIMITS.maxRequestsPerRun)
    fail(
      "TOO_MANY_REQUESTS",
      ["A single run may send at most {max} requests (asked for {count}).", "ការដំណើរការមួយអាចផ្ញើសំណើបានអតិបរមា {max} (បានស្នើ {count})។"],
      { max: LIMITS.maxRequestsPerRun, count },
    );
}

/** Runs async jobs with the concurrency cap. */
export async function runLimited<T>(jobs: (() => Promise<T>)[], concurrency: number = LIMITS.maxConcurrency): Promise<T[]> {
  assertBudget(jobs.length);
  const out: T[] = new Array(jobs.length);
  let next = 0;
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= jobs.length) return;
      out[i] = await jobs[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));
  return out;
}
