/** One shared redaction helper: nothing credential-like may reach a log, in any environment. */

export const REDACTED = "[REDACTED]";

const SECRET_KEY =
  /pass(word|wd|phrase)?|secret|token|credential|authorization|auth(?!or)|cookie|api[-_]?key|private[-_]?key|session|bearer|otp|pin$|^code$|^csrf|xsrf|signature/i;

const MAX_DEPTH = 6;
const MAX_ITEMS = 20;
const BEARER = /(bearer\s+)[A-Za-z0-9._~+/=-]+/gi;
const JWT = /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g;
const QUERY_SECRET = /([?&](?:[^=&#\s]*(?:token|key|secret|password|code|signature|auth)[^=&#\s]*)=)[^&#\s]*/gi;

export function isSecretKey(key: string): boolean {
  return SECRET_KEY.test(key);
}

/** Masks bearer tokens, JWTs and secret query parameters inside free text or URLs. */
export function redactText(text: string): string {
  return text.replace(BEARER, `$1${REDACTED}`).replace(JWT, REDACTED).replace(QUERY_SECRET, `$1${REDACTED}`);
}

/** Deep copy with secret values replaced; strings are scrubbed; depth and size are bounded. */
export function redact(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return redactText(value);
  if (typeof value !== "object") return typeof value === "function" ? "[Function]" : value;
  if (typeof Blob !== "undefined" && value instanceof Blob) return `[Blob ${value.size} bytes]`;
  if (typeof FormData !== "undefined" && value instanceof FormData) {
    return { formData: [...new Set([...value.keys()])].map((k) => (isSecretKey(k) ? `${k}=${REDACTED}` : k)) };
  }
  if (depth >= MAX_DEPTH) return "[Truncated]";
  if (Array.isArray(value)) {
    const items = value.slice(0, MAX_ITEMS).map((v) => redact(v, depth + 1));
    return value.length > MAX_ITEMS ? [...items, `[${value.length - MAX_ITEMS} more]`] : items;
  }
  if (value instanceof Error) return { name: value.name, message: redactText(value.message) };
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = isSecretKey(k) && v !== null && v !== undefined && v !== "" ? REDACTED : redact(v, depth + 1);
  }
  return out;
}

/** Axios headers (plain object or AxiosHeaders) with secret headers masked. */
export function redactHeaders(headers: unknown): Record<string, unknown> {
  const raw =
    headers && typeof (headers as { toJSON?: () => unknown }).toJSON === "function"
      ? ((headers as { toJSON: () => unknown }).toJSON() as Record<string, unknown>)
      : ((headers ?? {}) as Record<string, unknown>);
  return redact(raw) as Record<string, unknown>;
}

/** Field names and sizes of a request/response body, without values. */
export function describeBody(data: unknown): unknown {
  if (data === null || data === undefined) return undefined;
  let value = data;
  if (typeof data === "string") {
    try {
      value = JSON.parse(data);
    } catch {
      return `[text ${data.length} chars]`;
    }
  }
  if (Array.isArray(value)) return `[array ${value.length} items]`;
  if (typeof value === "object") return { fields: Object.keys(value as object).slice(0, 50) };
  return `[${typeof value}]`;
}
