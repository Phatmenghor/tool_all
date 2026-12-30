/* Shared helpers of the network tools: target parsing, calls to the public scan API (http, tls, dns, rdap), the local browser probe and the bulk loop. */
import {
  ScanError,
  reasonText,
  scanDns,
  scanHttp,
  scanTls,
  toScanFailure,
  type DnsScanResult,
  type HttpScanResult,
  type ScanFailure,
  type TlsScanResult,
} from "@/features/scanner";
import { axiosClient } from "@/utils/axios";
import type { Opts } from "../../shared/opts";
import { ClientToolError } from "../../shared/report";
import { invalid, opt, pick, selD } from "./c-kit";
import type { Pair } from "./spec";

/** What every HTTP based result must say it could not see. */
export const NOT_SEEN = [
  "The request is made from the Learning Mode server, not from your browser or your network: answers can differ by location, login or IP address.",
  "Only the first 4096 bytes of the body are read; anything later in the page, and anything added by JavaScript, is not seen.",
  "Only http and https on ports 80, 443, 8000, 8008, 8080, 8443 and 8888, to public addresses, and at most 5 redirects.",
];

export const MAX_BULK = 25;

export interface RunCtx {
  signal?: AbortSignal;
  progress?: (done: number, total: number, detail: string) => void;
}
/** The engine adapter may place `_signal` and `_progress` in the options; without them the run is not cancellable. */
export const ctxOf = (o: Opts): RunCtx => {
  const raw = o.raw as Record<string, unknown>;
  return { signal: raw._signal as AbortSignal | undefined, progress: raw._progress as RunCtx["progress"] };
};

// ------------------------------------------------------------------------------------------------- targets
export function targetUrl(text: string, schemeDefault: "https" | "http" = "https"): URL {
  const raw = text.trim();
  if (!raw) invalid("enter a URL");
  if (raw.length > 2048 || /[\u0000-\u001f\s]/.test(raw)) invalid("the URL is empty, too long or contains spaces or control characters");
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `${schemeDefault}://${raw}`);
  } catch {
    return invalid("not a valid URL");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") invalid("only http and https URLs can be checked");
  if (u.username || u.password) invalid("URLs with a user name or password are refused");
  return u;
}

export function hostOf(text: string): string {
  const raw = text.trim();
  if (!raw) invalid("enter a domain name");
  let host = raw;
  if (/[/:?#@\s]/.test(raw) || /^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    try {
      host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).hostname;
    } catch {
      return invalid("not a valid domain name");
    }
  }
  return host.toLowerCase().replace(/\.$/, "");
}
export const isIp = (h: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(":");
export const domainOf = (text: string): string => {
  const h = hostOf(text);
  if (isIp(h) || h.startsWith("[")) invalid("enter a domain name, not an IP address");
  if (!/^[^\s.]+(\.[^\s.]+)+$/.test(h) || h.length > 253) invalid("not a valid domain name");
  return h;
};

// ------------------------------------------------------------------------------------------------- scan calls
export interface Failed {
  ok: false;
  failure: ScanFailure;
  blocked: boolean;
}
export interface Fetched {
  ok: true;
  res: HttpScanResult;
}

export async function fetchHttp(
  url: string,
  o: { method?: "GET" | "HEAD"; follow?: boolean; body?: boolean; maxRedirects?: number } = {},
): Promise<Fetched | Failed> {
  try {
    const res = await scanHttp({
      url,
      method: o.method ?? "GET",
      followRedirects: o.follow ?? true,
      maxRedirects: o.maxRedirects ?? 5,
      includeBody: o.body ?? false,
      bodyLimit: 4096,
    });
    return { ok: true, res };
  } catch (e) {
    const failure = e instanceof ScanError ? e.failure : toScanFailure(e);
    return { ok: false, failure, blocked: failure.code === "TARGET_NOT_ALLOWED" };
  }
}
export const fetchTls = async (host: string, port: number): Promise<{ ok: true; res: TlsScanResult } | Failed> => {
  try {
    return { ok: true, res: await scanTls({ host, port, checkProtocols: true, checkCiphers: false, checkHsts: true }) };
  } catch (e) {
    const failure = e instanceof ScanError ? e.failure : toScanFailure(e);
    return { ok: false, failure, blocked: failure.code === "TARGET_NOT_ALLOWED" };
  }
};
export const fetchDns = async (
  name: string,
  types: Parameters<typeof scanDns>[0]["types"],
): Promise<{ ok: true; res: DnsScanResult } | Failed> => {
  try {
    return { ok: true, res: await scanDns({ name, types }) };
  } catch (e) {
    const failure = e instanceof ScanError ? e.failure : toScanFailure(e);
    return { ok: false, failure, blocked: failure.code === "TARGET_NOT_ALLOWED" };
  }
};

export interface RdapResult {
  outcome: string;
  status: "REGISTERED" | "NOT_FOUND" | "UNKNOWN";
  domain: string;
  unicodeName: string | null;
  registrar: string | null;
  statuses: string[];
  created: string | null;
  updated: string | null;
  expires: string | null;
  nameServers: string[];
  dnssec: boolean | null;
  note: string | null;
  source: string;
  redirects: number;
  totalMs: number;
}
export async function fetchRdap(domain: string): Promise<{ ok: true; res: RdapResult } | Failed> {
  try {
    const r = await axiosClient.post<{ data: RdapResult }>("/api/v1/public/scan/rdap", { domain });
    return { ok: true, res: r.data.data };
  } catch (e) {
    const failure = toScanFailure(e);
    return { ok: false, failure, blocked: false };
  }
}

/** A readable description of a failed request, with the reason text of the API when it has one. */
const BUSY_TEXT: Record<string, Pair> = {
  RATE_LIMITED: ["Too many requests. Wait a while and try again.", "សំណើច្រើនពេក។ សូមរង់ចាំបន្តិច រួចព្យាយាមម្ដងទៀត។"],
  SCAN_BUSY: ["The server is busy with other checks. Try again shortly.", "ម៉ាស៊ីនបម្រើកំពុងរវល់ជាមួយការពិនិត្យផ្សេង។ សូមព្យាយាមម្ដងទៀតបន្តិចក្រោយ។"],
};
export const failText = (f: Failed): string => {
  const busy = BUSY_TEXT[f.failure.code];
  if (busy) return `${f.failure.code}: ${pick(busy)}`;
  const why = reasonText(f.failure.reason);
  return `${f.failure.code}${f.failure.reason ? ` (${f.failure.reason})` : ""}: ${why ?? f.failure.message}`;
};

/** Ends the run with the failure. A rate limit or a busy server is not the user's input, so it keeps its own code. */
export const failScan = (f: Failed): never => {
  if (BUSY_TEXT[f.failure.code]) throw new ClientToolError(f.failure.code, failText(f));
  return invalid(failText(f));
};

// ------------------------------------------------------------------------------------------------- local probe
export const probeOpt = opt(
  "browserProbe",
  "boolean",
  [
    "If the server refuses the address (localhost, private network), check from this browser instead: only reachable or not reachable can be known.",
    "បើម៉ាស៊ីនបម្រើបដិសេធអាសយដ្ឋាន (localhost បណ្តាញឯកជន) ពិនិត្យពី browser នេះជំនួស៖ អាចដឹងតែ ចូលដល់ ឬ ចូលមិនដល់ ប៉ុណ្ណោះ។",
  ],
  { default: false },
);

export async function browserProbe(url: string, signal?: AbortSignal): Promise<{ reachable: boolean; ms: number; note: string }> {
  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 5000);
  const stop = () => ctl.abort();
  signal?.addEventListener("abort", stop);
  try {
    await fetch(url, { mode: "no-cors", signal: ctl.signal, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
    return {
      reachable: true,
      ms: Date.now() - t0,
      note: "The browser got a response. A no-cors request returns an opaque response: the status code, headers and body cannot be read.",
    };
  } catch {
    return {
      reachable: false,
      ms: Date.now() - t0,
      note: "No response within 5 seconds, or the browser blocked the request (mixed content, certificate error, nothing listening). The reason cannot be told apart.",
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}

/** The report for a target the server refuses: the reason, and the browser probe when the user asked for it. */
export async function refusedReport(url: string, f: Failed, o: Opts): Promise<Record<string, unknown>> {
  const base: Record<string, unknown> = {
    target: url,
    checked: "not checked by the server",
    error: failText(f),
    hint: "This address is not public. The server will not request it.",
  };
  if (o.bool("browserProbe", false)) return { ...base, browserProbe: await browserProbe(url, ctxOf(o).signal) };
  return { ...base, browserProbe: "Turn on 'check from this browser' to test it from your own machine (only reachable / not reachable)." };
}

// ------------------------------------------------------------------------------------------------- options
export const methodOpt = selD("method", ["GET", "HEAD"], "GET", [
  "HTTP method of the request (HEAD sends no body; some servers answer it differently).",
  "HTTP method នៃសំណើ (HEAD មិនផ្ញើ body ហើយម៉ាស៊ីនបម្រើខ្លះឆ្លើយខុស)។",
]);

// ------------------------------------------------------------------------------------------------- bulk
/** Sequential loop with progress and a stop signal: at most 25 URLs, one request at a time. */
export async function bulk<T>(
  items: string[],
  o: Opts,
  one: (item: string, i: number) => Promise<T>,
): Promise<{ rows: T[]; stopped: boolean }> {
  if (items.length > MAX_BULK) invalid(`at most ${MAX_BULK} URLs per run (you gave ${items.length})`);
  const ctx = ctxOf(o);
  const rows: T[] = [];
  for (let i = 0; i < items.length; i++) {
    if (ctx.signal?.aborted) return { rows, stopped: true };
    rows.push(await one(items[i], i));
    ctx.progress?.(i + 1, items.length, items[i]);
  }
  return { rows, stopped: false };
}
