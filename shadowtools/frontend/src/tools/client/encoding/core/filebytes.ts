/* Chunked Base64 / hex / binary text for large files, RFC 2397 data URIs and safe file names. */
import { LIMITS, formatSize } from "./bytes";
import { ERR, fail, pick, type Pair } from "./errors";

/** Largest Base64 / hex text these file tools read or write (characters). */
export const MAX_TEXT_CHARS = 24_000_000;
const CHUNK = 3 * 8192;

/** Throws a friendly error when the expected text output would exceed the output cap. */
export function capOutput(estimatedChars: number, what: Pair): void {
  if (estimatedChars > LIMITS.outputBytes)
    fail(
      "OUTPUT_TOO_LARGE",
      [
        "{what} would be {size}: larger than the safe output limit of {limit}. Use a smaller file.",
        "{what} នឹងមានទំហំ {size} ធំជាងដែនកំណត់លទ្ធផល {limit}។ សូមប្រើឯកសារតូចជាងនេះ។",
      ],
      { what: pick(what), size: formatSize(estimatedChars), limit: formatSize(LIMITS.outputBytes) },
    );
}

/** Base64 of any size without argument-count overflows (processed in slices of 24 KiB). */
export function b64Encode(bytes: Uint8Array, opts: { urlSafe?: boolean; padding?: boolean } = {}): string {
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK)
    parts.push(btoa(String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK) as unknown as number[])));
  let s = parts.join("");
  if (opts.urlSafe) s = s.replace(/\+/g, "-").replace(/\//g, "_");
  if (opts.padding === false) s = s.replace(/=+$/, "");
  return s;
}

const B64_BAD = /[^A-Za-z0-9+/]/;

/** Lenient Base64 decode (whitespace, URL-safe alphabet and missing padding accepted) with position-aware errors. */
export function b64Decode(text: string, maxBytes: number = LIMITS.fileBytes): Uint8Array {
  let s = text.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = s.match(/=*$/)![0].length;
  if (pad > 2) fail("BAD_BASE64", ERR.badPadding);
  s = s.slice(0, s.length - pad);
  const bad = s.search(B64_BAD);
  if (bad >= 0) fail("BAD_BASE64", ERR.badChar, { char: JSON.stringify(s[bad]), pos: bad + 1 });
  if (s.length % 4 === 1) fail("BAD_BASE64", ERR.badLength, { detail: `${s.length} Base64 characters cannot encode whole bytes` });
  if (pad && (s.length + pad) % 4 !== 0) fail("BAD_BASE64", ERR.badPadding);
  const total = Math.floor((s.length * 3) / 4);
  if (total > maxBytes) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: formatSize(maxBytes) });
  const out = new Uint8Array(total);
  let o = 0;
  for (let i = 0; i < s.length; i += 65536) {
    let part = s.slice(i, i + 65536);
    while (part.length % 4) part += "=";
    const bin = atob(part);
    for (let k = 0; k < bin.length && o < total; k++) out[o++] = bin.charCodeAt(k);
  }
  return out;
}

export function hexEncode(bytes: Uint8Array, sep: string, upper: boolean, perLine: number): string {
  const table = Array.from({ length: 256 }, (_, i) => (upper ? i.toString(16).toUpperCase() : i.toString(16)).padStart(2, "0"));
  const lines: string[] = [];
  let line: string[] = [];
  for (let i = 0; i < bytes.length; i++) {
    line.push(table[bytes[i]]);
    if (perLine > 0 && line.length === perLine) {
      lines.push(line.join(sep));
      line = [];
    }
  }
  if (line.length || lines.length === 0) lines.push(line.join(sep));
  return lines.join("\n");
}

export function binaryEncode(bytes: Uint8Array, sep: string, perLine: number): string {
  const lines: string[] = [];
  let line: string[] = [];
  for (let i = 0; i < bytes.length; i++) {
    line.push(bytes[i].toString(2).padStart(8, "0"));
    if (perLine > 0 && line.length === perLine) {
      lines.push(line.join(sep));
      line = [];
    }
  }
  if (line.length || lines.length === 0) lines.push(line.join(sep));
  return lines.join("\n");
}

/** Parses hex with optional 0x / \x prefixes and separators; errors point at the offending character. */
export function hexDecode(text: string, maxBytes: number = LIMITS.fileBytes): Uint8Array {
  const s = text.replace(/0x|\\x|[\s,:;_-]/gi, "");
  const bad = s.search(/[^0-9a-fA-F]/);
  if (bad >= 0) fail("BAD_HEX", ERR.badChar, { char: JSON.stringify(s[bad]), pos: bad + 1 });
  if (s.length % 2) fail("BAD_HEX", ERR.badLength, { detail: "hex needs an even number of digits" });
  if (s.length / 2 > maxBytes) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: formatSize(maxBytes) });
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(2 * i, 2 * i + 2), 16);
  return out;
}

/** Parses 8-bit groups of 0/1 (spaces, commas and newlines allowed; or one unbroken run). */
export function binaryDecode(text: string, maxBytes: number = LIMITS.fileBytes): Uint8Array {
  const s = text.replace(/0b|[\s,;_]/gi, "");
  const bad = s.search(/[^01]/);
  if (bad >= 0) fail("BAD_BINARY", ERR.badChar, { char: JSON.stringify(s[bad]), pos: bad + 1 });
  if (s.length % 8) fail("BAD_BINARY", ERR.badLength, { detail: `${s.length} bits is not a whole number of bytes` });
  if (s.length / 8 > maxBytes) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: formatSize(maxBytes) });
  const out = new Uint8Array(s.length / 8);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(8 * i, 8 * i + 8), 2);
  return out;
}

/** A safe download file name: no path parts, control characters or reserved characters, bounded length. */
export function safeFileName(name: string, fallback: string): string {
  const base = name
    .split(/[\\/]/)
    .pop()!
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 100);
  return base || fallback;
}

export const baseName = (name: string): string => name.replace(/\.[^.]*$/, "");

/* ---------- RFC 2397 data URIs ---------- */

export interface UriIssue {
  level: "error" | "warning";
  code: string;
  message: string;
}

export interface DataUri {
  mediaType: string;
  type: string;
  subtype: string;
  params: [string, string][];
  base64: boolean;
  data: string;
  hasMediaType: boolean;
  issues: UriIssue[];
}

const TOKEN = /^[A-Za-z0-9!#$&^_.+-]{1,127}$/;
const ATTR = /^[A-Za-z0-9!#$&^_.+-]+$/;
const KNOWN_CHARSETS =
  /^(us-ascii|ascii|utf-8|utf8|utf-16|utf-16le|utf-16be|iso-8859-\d+|windows-125\d|shift_jis|euc-jp|euc-kr|gbk|gb2312|gb18030|big5|koi8-r|tis-620|macintosh)$/i;

/** Parses a `data:` URI per RFC 2397 and reports every malformed piece; never throws for bad content. */
export function parseDataUri(text: string): DataUri {
  const issues: UriIssue[] = [];
  const add = (level: UriIssue["level"], code: string, en: string, kh: string) => issues.push({ level, code, message: pick([en, kh]) });
  const raw = text.trim().replace(/^["']|["']$/g, "");
  const out: DataUri = {
    mediaType: "text/plain",
    type: "text",
    subtype: "plain",
    params: [],
    base64: false,
    data: "",
    hasMediaType: false,
    issues,
  };
  if (!/^data:/i.test(raw)) {
    add("error", "NO_SCHEME", 'The text does not start with "data:".', 'អត្ថបទមិនចាប់ផ្តើមដោយ "data:" ទេ។');
    return out;
  }
  if (!/^data:/.test(raw)) add("warning", "SCHEME_CASE", 'The scheme "data" should be lower-case.', 'scheme "data" គួរតែជាអក្សរតូច។');
  const comma = raw.indexOf(",");
  if (comma < 0) {
    add("error", "NO_COMMA", 'Missing the "," that separates the header from the data.', 'ខ្វះសញ្ញា "," ដែលញែកបឋមកថាពីទិន្នន័យ។');
    return out;
  }
  out.data = raw.slice(comma + 1);
  const header = raw.slice(5, comma);
  const parts = header.split(";");
  let first = parts.shift() ?? "";
  if (first.includes("=")) {
    parts.unshift(first);
    first = "";
  }
  if (parts.length && parts[parts.length - 1].toLowerCase() === "base64") {
    out.base64 = true;
    parts.pop();
  } else if (parts.some((p) => p.toLowerCase() === "base64"))
    add(
      "error",
      "BASE64_NOT_LAST",
      'The ";base64" marker must come last, right before the comma.',
      'សញ្ញា ";base64" ត្រូវនៅចុងក្រោយ មុនសញ្ញាក្បៀស។',
    );
  if (first) {
    out.hasMediaType = true;
    const [t, s, ...extra] = first.split("/");
    if (!t || !s || extra.length || !TOKEN.test(t) || !TOKEN.test(s))
      add(
        "error",
        "BAD_MEDIA_TYPE",
        `Invalid media type "${first}": expected type/subtype.`,
        `ប្រភេទមេឌៀ "${first}" មិនត្រឹមត្រូវ៖ ត្រូវការ type/subtype។`,
      );
    else {
      out.type = t.toLowerCase();
      out.subtype = s.toLowerCase();
      out.mediaType = `${out.type}/${out.subtype}`;
      if (t !== t.toLowerCase() || s !== s.toLowerCase())
        add(
          "warning",
          "MEDIA_CASE",
          "Media types are case-insensitive but are normally written in lower case.",
          "ប្រភេទមេឌៀមិនប្រកាន់អក្សរធំតូច ប៉ុន្តែជាទូទៅសរសេរអក្សរតូច។",
        );
    }
  }
  for (const p of parts) {
    const eq = p.indexOf("=");
    const k = eq < 0 ? p : p.slice(0, eq);
    let v = eq < 0 ? "" : p.slice(eq + 1);
    if (eq < 0 || !ATTR.test(k) || v === "") {
      add("error", "BAD_PARAM", `Invalid parameter "${p}": expected attribute=value.`, `ប៉ារ៉ាម៉ែត្រ "${p}" មិនត្រឹមត្រូវ៖ ត្រូវការ attribute=value។`);
      continue;
    }
    if (/^%[0-9a-f]{2}/i.test(v) || v.includes("%")) {
      try {
        v = decodeURIComponent(v);
      } catch {
        add(
          "warning",
          "BAD_PARAM_ESCAPE",
          `Parameter "${k}" has a malformed percent escape.`,
          `ប៉ារ៉ាម៉ែត្រ "${k}" មាន percent escape មិនត្រឹមត្រូវ។`,
        );
      }
    }
    if (v.startsWith('"') && v.endsWith('"') && v.length >= 2) v = v.slice(1, -1);
    out.params.push([k.toLowerCase(), v]);
    if (k.toLowerCase() === "charset" && !KNOWN_CHARSETS.test(v))
      add("warning", "UNKNOWN_CHARSET", `Unrecognised charset "${v}".`, `មិនស្គាល់ charset "${v}"។`);
  }
  if (!out.hasMediaType && out.params.length === 0)
    add(
      "warning",
      "DEFAULT_TYPE",
      "No media type given: text/plain;charset=US-ASCII is assumed.",
      "មិនបានផ្តល់ប្រភេទមេឌៀ៖ សន្មតថា text/plain;charset=US-ASCII។",
    );
  if (out.base64) {
    const d = out.data;
    if (/\s/.test(d))
      add(
        "warning",
        "WHITESPACE",
        "The Base64 data contains whitespace (browsers ignore it, strict parsers may not).",
        "ទិន្នន័យ Base64 មានចន្លោះ (កម្មវិធីរុករកមិនអើពើ ប៉ុន្តែ parser តឹងរ៉ឹងអាចមិនទទួល)។",
      );
    const clean = d.replace(/\s+/g, "");
    const pad = clean.match(/=*$/)![0].length;
    const body = clean.slice(0, clean.length - pad);
    const bad = body.search(/[^A-Za-z0-9+/_-]/);
    if (bad >= 0)
      add(
        "error",
        "BASE64_CHAR",
        `Invalid Base64 character ${JSON.stringify(body[bad])} at position ${bad + 1}.`,
        `តួអក្សរ Base64 មិនត្រឹមត្រូវ ${JSON.stringify(body[bad])} នៅទីតាំង ${bad + 1}។`,
      );
    else if (body.length % 4 === 1)
      add(
        "error",
        "BASE64_LENGTH",
        "The Base64 length is impossible (one dangling character).",
        "ប្រវែង Base64 មិនអាចទៅរួចទេ (មានតួអក្សរលើសមួយ)។",
      );
    else if (pad > 2 || (pad && clean.length % 4 !== 0))
      add("error", "BASE64_PADDING", "Invalid Base64 padding.", "ការបំពេញ Base64 មិនត្រឹមត្រូវ។");
    else if (pad === 0 && body.length % 4 !== 0)
      add("warning", "BASE64_NO_PADDING", 'The Base64 data is not padded with "=".', 'ទិន្នន័យ Base64 មិនបានបំពេញដោយ "=" ទេ។');
    if (/[-_]/.test(body))
      add(
        "warning",
        "BASE64_URLSAFE",
        "URL-safe Base64 characters (- and _) are not valid in a data URI; they were accepted here.",
        "តួអក្សរ Base64 សុវត្ថិភាព URL (- និង _) មិនត្រឹមត្រូវក្នុង data URI ទេ ប៉ុន្តែត្រូវបានទទួលនៅទីនេះ។",
      );
  } else {
    const d = out.data;
    const badEsc = d.search(/%(?![0-9A-Fa-f]{2})/);
    if (badEsc >= 0)
      add("error", "BAD_PERCENT", `Malformed percent escape at position ${badEsc + 1}.`, `percent escape មិនត្រឹមត្រូវនៅទីតាំង ${badEsc + 1}។`);

    if (/[\u0000-\u0020"<>\\^`{|}\u007f]/.test(d))
      add(
        "warning",
        "UNESCAPED",
        'The data contains characters that should be percent-encoded (space, quotes, "<", ">", "{", "}", control characters ...).',
        "ទិន្នន័យមានតួអក្សរដែលគួរ percent-encode (ចន្លោះ សញ្ញាសម្រង់ < > { } ...)។",
      );
    if (/[^\u0000-\u007f]/.test(d))
      add(
        "warning",
        "NON_ASCII",
        "The data contains raw non-ASCII characters; they must be percent-encoded as UTF-8 bytes.",
        "ទិន្នន័យមានតួអក្សរមិនមែន ASCII ដោយផ្ទាល់ ត្រូវ percent-encode ជាបៃ UTF-8។",
      );
    if (d.includes("#"))
      add(
        "warning",
        "FRAGMENT",
        'An unescaped "#" starts a URL fragment and cuts the data in browsers.',
        'សញ្ញា "#" ដែលមិនបាន escape ចាប់ផ្តើម fragment ហើយកាត់ទិន្នន័យក្នុងកម្មវិធីរុករក។',
      );
  }
  return out;
}

/** Decodes the payload of a parsed data URI to bytes, or null when it has a hard error. */
export function dataUriBytes(u: DataUri, maxBytes: number = LIMITS.fileBytes): Uint8Array | null {
  if (u.issues.some((i) => i.level === "error")) return null;
  if (u.base64) return b64Decode(u.data, maxBytes);
  const out: number[] = [];
  const enc = new TextEncoder();
  for (let i = 0; i < u.data.length; i++) {
    const c = u.data[i];
    if (c === "%") {
      out.push(parseInt(u.data.slice(i + 1, i + 3), 16));
      i += 2;
    } else if (c.charCodeAt(0) < 128) out.push(c.charCodeAt(0));
    else {
      const cp = u.data.codePointAt(i)!;
      for (const b of enc.encode(String.fromCodePoint(cp))) out.push(b);
      if (cp > 0xffff) i++;
    }
    if (out.length > maxBytes) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: formatSize(maxBytes) });
  }
  return Uint8Array.from(out);
}

const SAFE_PCT = /[A-Za-z0-9\-_.~!*'(),/:@]/;

/** Percent-encodes bytes for a data URI (unreserved characters and a few readable ones stay). */
export function percentEncodeBytes(bytes: Uint8Array): string {
  const parts: string[] = [];
  let buf = "";
  for (let i = 0; i < bytes.length; i++) {
    const c = String.fromCharCode(bytes[i]);
    buf += bytes[i] < 128 && SAFE_PCT.test(c) ? c : "%" + bytes[i].toString(16).toUpperCase().padStart(2, "0");
    if (buf.length > 65536) {
      parts.push(buf);
      buf = "";
    }
  }
  parts.push(buf);
  return parts.join("");
}

/** Builds `data:<mediatype>[;charset=..][;base64],<data>`. */
export function buildDataUri(bytes: Uint8Array, mime: string, opts: { charset?: string; base64: boolean; params?: string[] }): string {
  const head = ["data:" + mime];
  if (opts.charset) head.push(`charset=${opts.charset}`);
  for (const p of opts.params ?? []) head.push(p);
  if (opts.base64) head.push("base64");
  return head.join(";") + "," + (opts.base64 ? b64Encode(bytes) : percentEncodeBytes(bytes));
}

export const MIME_RE = /^[A-Za-z0-9!#$&^_.+-]{1,127}\/[A-Za-z0-9!#$&^_.+-]{1,127}$/;
