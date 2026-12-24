/* Streaming log reader (text or local file up to 200 MB, .gz up to 1 GB unpacked) and bounded-memory helpers. */
import type { ClientToolInput } from "@/tools/types";
import { ClientToolError } from "../../shared/report";
import { customParser, detectAccessFormat, parseCombined, parseJsonLine, parseLeef, type AccessRecord, type LogFormat } from "./parse";

export const MAX_LOG_MB = 200;
export const MAX_LOG_BYTES = MAX_LOG_MB * 1024 * 1024;

/** Guards against a .gz that expands without end and against a "line" that never ends. */
export const LOG_LIMITS = { decompressedBytes: 1024 * 1024 * 1024, lineChars: 64 * 1024 };

const YIELD_EVERY = 20_000;
const MAX_MAP_KEYS = 50_000;

/** Bounded reservoir sampler for accurate latency percentiles without unbounded memory. */
export class Reservoir {
  readonly items: number[] = [];
  seen = 0;
  sum = 0;
  min = Infinity;
  max = -Infinity;
  private state = 0x9e3779b9;

  constructor(private readonly cap = 10_000) {}

  add(v: number): void {
    if (!Number.isFinite(v)) return;
    this.seen += 1;
    this.sum += v;
    if (v < this.min) this.min = v;
    if (v > this.max) this.max = v;
    if (this.items.length < this.cap) {
      this.items.push(v);
    } else {
      // Seeded, so the same log always gives the same percentiles.
      const j = Math.floor(this.random() * this.seen);
      if (j < this.cap) this.items[j] = v;
    }
  }

  /** mulberry32 pseudo-random number in [0, 1). */
  private random(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), this.state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  sorted(): number[] {
    return [...this.items].sort((a, b) => a - b);
  }

  avg(): number {
    return this.seen ? this.sum / this.seen : 0;
  }
}

/** Percentile p in [0, 100] of a pre-sorted numeric array. */
export function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx]!;
}

/** Increment a counter in a bounded Map (caps unique keys to keep browser memory safe). */
export function bump(map: Map<string, number>, key: string, delta = 1, cap = MAX_MAP_KEYS): void {
  const cur = map.get(key);
  if (cur !== undefined) {
    map.set(key, cur + delta);
  } else if (map.size < cap) {
    map.set(key, delta);
  }
}

/** Top N entries from a Map sorted by value descending. */
export function topN<K>(map: Map<K, number>, n: number): [K, number][] {
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}

/** Format byte counts cleanly for summaries and tables. */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return i === 0 ? `${Math.round(v)} B` : `${v.toFixed(v >= 100 ? 0 : 1)} ${units[i]}`;
}

/** Format seconds into ms or s for readability. */
export function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec)) return "-";
  if (sec < 1) return `${Math.round(sec * 1000)} ms`;
  return `${sec.toFixed(sec >= 10 ? 2 : 3)} s`;
}

/** True when an IPv4 or IPv6 address is loopback, private RFC1918, link-local, or ULA. */
export function isPrivateIp(ip: string): boolean {
  const s = ip.trim().toLowerCase();
  if (!s) return false;
  if (
    s === "::1" ||
    s.startsWith("fc") ||
    s.startsWith("fd") ||
    s.startsWith("fe80:") ||
    s.startsWith("::ffff:127.") ||
    s.startsWith("::ffff:10.") ||
    s.startsWith("::ffff:192.168.")
  ) {
    return true;
  }
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (a === 10 || a === 127) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 169 && b === 254) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

const yieldMain = () => new Promise<void>((r) => setTimeout(r, 0));

export interface StreamMeta {
  source: string;
  totalLines: number;
  bytesRead: number;
  /** Lines over the length limit; they are counted in totalLines but never parsed. */
  longLines: number;
}

/** Stream lines from either input.files[0] (supports .gz via DecompressionStream) or pasted text, yielding periodically. */
export async function streamLogLines(
  input: ClientToolInput,
  onLine: (line: string) => void,
  limits: typeof LOG_LIMITS = LOG_LIMITS,
): Promise<StreamMeta> {
  const file = input.files?.[0];
  if (file) {
    if (file.size > MAX_LOG_BYTES) {
      throw new ClientToolError("FILE_TOO_LARGE", `File is larger than ${MAX_LOG_MB} MB (${(file.size / (1024 * 1024)).toFixed(1)} MB).`);
    }
    const isGz = file.name.toLowerCase().endsWith(".gz") || file.type === "application/gzip" || file.type === "application/x-gzip";
    let stream: ReadableStream<Uint8Array>;
    if (typeof file.stream === "function") {
      stream = file.stream();
    } else {
      const buf = new Uint8Array(await file.arrayBuffer());
      stream = new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(buf);
          c.close();
        },
      });
    }

    let compressedBytesRead = 0;
    const totalSize = Math.max(1, file.size);

    if (isGz) {
      if (typeof DecompressionStream === "undefined") {
        throw new ClientToolError("UNSUPPORTED", "This browser does not support DecompressionStream for .gz files. Gunzip the file first.");
      }
      // Track raw bytes read before decompression for accurate progress.
      const meter = new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          compressedBytesRead += chunk.byteLength;
          controller.enqueue(chunk);
        },
      });
      stream = stream.pipeThrough(meter).pipeThrough(new DecompressionStream("gzip") as unknown as TransformStream<Uint8Array, Uint8Array>);
    }

    const reader = stream.getReader();
    const decoder = new TextDecoder("utf-8");
    let carry = "";
    let totalLines = 0;
    let bytesRead = 0;
    let longLines = 0;
    // True while the rest of an over-long line is being thrown away.
    let skipping = false;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          bytesRead += value.byteLength;
          if (isGz && bytesRead > limits.decompressedBytes) {
            await reader.cancel().catch(() => undefined);
            throw new ClientToolError(
              "FILE_TOO_LARGE",
              `The .gz file unpacks to more than ${Math.round(limits.decompressedBytes / (1024 * 1024))} MB. Split the log and analyze it in parts.`,
            );
          }
          let text = decoder.decode(value, { stream: true });
          if (skipping) {
            const nl = text.indexOf("\n");
            if (nl < 0) continue;
            text = text.slice(nl + 1);
            skipping = false;
          }
          const combined = carry + text;
          const parts = combined.split(/\r?\n/);
          carry = parts.pop() ?? "";
          for (let i = 0; i < parts.length; i++) {
            const l = parts[i]!;
            if (!l.trim()) continue;
            if (l.length > limits.lineChars) longLines += 1;
            else onLine(l);
            totalLines += 1;
            if (totalLines % YIELD_EVERY === 0) {
              const pct = Math.min(95, Math.round(((isGz ? compressedBytesRead : bytesRead) / totalSize) * 90) + 5);
              input.onProgress?.(pct, `${totalLines.toLocaleString()} lines`);
              await yieldMain();
            }
          }
          if (carry.length > limits.lineChars) {
            longLines += 1;
            totalLines += 1;
            carry = "";
            skipping = true;
          }
        }
      }
      const tail = skipping ? "" : carry + decoder.decode();
      if (tail.trim()) {
        if (tail.length > limits.lineChars) longLines += 1;
        else onLine(tail);
        totalLines += 1;
      }
    } finally {
      reader.releaseLock();
    }
    input.onProgress?.(98, `${totalLines.toLocaleString()} lines`);
    return { source: file.name, totalLines, bytesRead: isGz ? file.size : bytesRead, longLines };
  }

  const raw = (String(input.options.input ?? "") || input.text || "").replace(/\r/g, "");
  if (!raw.trim()) {
    throw new ClientToolError("MISSING_OPTION", "Paste log lines or open a log file first.");
  }

  const lines = raw.split("\n");
  let totalLines = 0;
  let longLines = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (!l.trim()) continue;
    if (l.length > limits.lineChars) longLines += 1;
    else onLine(l);
    totalLines += 1;
    if (totalLines % YIELD_EVERY === 0) {
      const pct = Math.min(95, Math.round(((i + 1) / lines.length) * 90) + 5);
      input.onProgress?.(pct, `${totalLines.toLocaleString()} lines`);
      await yieldMain();
    }
  }
  input.onProgress?.(98, `${totalLines.toLocaleString()} lines`);
  return { source: "pasted text", totalLines, bytesRead: raw.length, longLines };
}

export interface AccessParseResult {
  source: string;
  format: Exclude<LogFormat, "auto">;
  parsed: number;
  unparsed: number;
  totalLines: number;
  bytesRead: number;
  longLines: number;
}

/** Stream and parse access log lines in one pass, invoking onRecord for every parsed AccessRecord. */
export async function streamAccessLog(input: ClientToolInput, onRecord: (rec: AccessRecord) => void): Promise<AccessParseResult> {
  const requested = String(input.options.format ?? "auto") as LogFormat;
  const customFmt = String(input.options.logFormat ?? "").trim();

  let parser: ((line: string) => AccessRecord | null) | null = null;
  let resolvedFormat: Exclude<LogFormat, "auto"> = requested === "auto" ? "combined" : requested;

  if (requested === "custom") {
    parser = customParser(customFmt);
    if (!parser) {
      throw new ClientToolError("INVALID_OPTION", "Custom format requires a valid nginx log_format string with at least one $variable.");
    }
  } else if (requested === "combined") {
    parser = parseCombined;
  } else if (requested === "json") {
    parser = parseJsonLine;
  } else if (requested === "leef") {
    parser = parseLeef;
  }

  let parsed = 0;
  let unparsed = 0;
  const buffer: string[] = [];

  const flushAuto = () => {
    if (parser || !buffer.length) return;
    const detected = detectAccessFormat(buffer);
    resolvedFormat = detected;
    parser = detected === "json" ? parseJsonLine : detected === "leef" ? parseLeef : parseCombined;
    for (const l of buffer) {
      const rec = parser(l);
      if (rec) {
        parsed += 1;
        onRecord(rec);
      } else {
        unparsed += 1;
      }
    }
    buffer.length = 0;
  };

  const meta = await streamLogLines(input, (line) => {
    if (!parser) {
      buffer.push(line);
      if (buffer.length >= 20) flushAuto();
      return;
    }
    const rec = parser(line);
    if (rec) {
      parsed += 1;
      onRecord(rec);
    } else {
      unparsed += 1;
    }
  });

  flushAuto();

  if (parsed === 0) {
    throw new ClientToolError(
      "PARSE_ERROR",
      "No line could be parsed. Check the Log format setting (combined, JSON, LEEF or custom log_format) and paste standard nginx access log lines.",
    );
  }

  return {
    source: meta.source,
    format: resolvedFormat,
    parsed,
    unparsed,
    totalLines: meta.totalLines,
    bytesRead: meta.bytesRead,
    longLines: meta.longLines,
  };
}
