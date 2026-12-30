/* MIME family: transfer encodings (RFC 2045), encoded-words (RFC 2047), extended parameters (RFC 8187) and multipart/form-data. */
import { decodeBase, encodeBase } from "../core/base-codecs";
import { LIMITS, checkBytes, concat, concatAll, latin1ToBytes, toHex, utf8, utf8Strict, wrapLines, bytesToLatin1 } from "../core/bytes";
import { fail, type Pair } from "../core/errors";
import { formatBytes, parseBytes, type ByteFormat } from "../core/io";
import { area, bool, sel, str, textOut, textTool, type EncTool } from "../core/spec";

const E_MIME: Pair = ["Invalid MIME data: {detail}.", "ទិន្នន័យ MIME មិនត្រឹមត្រូវ៖ {detail}។"];
const FORMATS = ["utf8", "hex", "base64"] as const;
const UI = { inputLanguage: "text", outputLanguage: "text" } as const;

function charsetBytes(text: string, charset: string): Uint8Array {
  if (charset === "iso-8859-1") {
    const bad = text.search(/[^\u0000-\u00ff]/);
    if (bad >= 0)
      fail("NOT_LATIN1", E_MIME, {
        detail: `U+${text.codePointAt(bad)!.toString(16).toUpperCase()} cannot be written in ISO-8859-1; use utf-8`,
      });
    return latin1ToBytes(text);
  }
  return utf8(text);
}
function charsetText(b: Uint8Array, charset: string): string {
  const cs = charset.toLowerCase();
  if (cs === "utf-8" || cs === "utf8") return utf8Strict(b);
  if (cs === "iso-8859-1" || cs === "latin1" || cs === "us-ascii") return bytesToLatin1(b);
  try {
    return new TextDecoder(cs, { fatal: true }).decode(b);
  } catch (e) {
    if (e instanceof RangeError) return fail("BAD_CHARSET", E_MIME, { detail: `unsupported character set "${charset}"` });
    return fail("BAD_CHARSET", E_MIME, { detail: `the bytes are not valid ${charset}` });
  }
}

// ---- Quoted-Printable ---------------------------------------------------------------------------------------------------
export function qpEncode(data: Uint8Array, binary: boolean, eol = "\r\n"): string {
  const hex = (b: number) => `=${b.toString(16).toUpperCase().padStart(2, "0")}`;
  const lines: number[][] = [[]];
  for (let i = 0; i < data.length; i++) {
    const b = data[i];
    if (!binary && b === 13 && data[i + 1] === 10) {
      i++;
      lines.push([]);
    } else if (!binary && b === 10) lines.push([]);
    else lines[lines.length - 1].push(b);
  }
  const out: string[] = [];
  for (const line of lines) {
    const toks = line.map((b, k) => {
      const ws = b === 32 || b === 9;
      if ((b >= 33 && b <= 126 && b !== 61) || (ws && k < line.length - 1)) return String.fromCharCode(b);
      return hex(b);
    });
    let cur = "";
    toks.forEach((t, k) => {
      const last = k === toks.length - 1;
      if (cur.length + t.length > (last ? 76 : 75)) {
        out.push(`${cur}=`);
        cur = "";
      }
      cur += t;
    });
    out.push(cur);
  }
  return out.join(eol);
}

export function qpDecode(text: string, strict: boolean): Uint8Array {
  const out: number[] = [];
  const lines = text.split(/\r\n|\n/);
  lines.forEach((raw, li) => {
    const line = raw.replace(/[ \t]+$/, "");
    const soft = line.endsWith("=");
    const body = soft ? line.slice(0, -1) : line;
    for (let i = 0; i < body.length; i++) {
      const c = body[i];
      if (c === "=") {
        const h = body.slice(i + 1, i + 3);
        if (/^[0-9A-F]{2}$/.test(h) || (!strict && /^[0-9a-fA-F]{2}$/.test(h))) {
          out.push(parseInt(h, 16));
          i += 2;
        } else if (strict) fail("BAD_QP", E_MIME, { detail: `invalid escape "=${h}" on line ${li + 1} (uppercase hex required)` });
        else out.push(61);
      } else {
        const code = c.charCodeAt(0);
        if (strict && (code > 126 || (code < 32 && c !== "\t")))
          fail("BAD_QP", E_MIME, { detail: `unescaped character U+${code.toString(16).toUpperCase().padStart(4, "0")} on line ${li + 1}` });
        out.push(...utf8(c));
      }
    }
    if (!soft && li < lines.length - 1) out.push(13, 10);
    if (out.length > LIMITS.outputBytes) fail("OUTPUT_TOO_LARGE", E_MIME, { detail: "result is larger than 32 MiB" });
  });
  return Uint8Array.from(out);
}

// ---- RFC 2047 ------------------------------------------------------------------------------------------------------------
type Ctx = "text" | "phrase";
const Q_SAFE_TEXT = /[A-Za-z0-9!*+\-/]/;

function qWord(bytes: Uint8Array, ctx: Ctx): string {
  void ctx;
  return Array.from(bytes, (b) =>
    b === 32
      ? "_"
      : Q_SAFE_TEXT.test(String.fromCharCode(b))
        ? String.fromCharCode(b)
        : `=${b.toString(16).toUpperCase().padStart(2, "0")}`,
  ).join("");
}

/** Encodes text into one or more encoded-words of at most 75 characters, never splitting a character. */
export function encodeWords(text: string, charset: "utf-8" | "iso-8859-1", enc: "B" | "Q" | "auto", sep: string): string {
  if (!text) return "";
  const prefix = (e: string) => `=?${charset}?${e}?`;
  const chars = Array.from(text).map((c) => charsetBytes(c, charset));
  let e = enc;
  if (e === "auto") {
    const flat = concatAll(chars);
    const q = qWord(flat, "text").length;
    e = q <= Math.ceil(flat.length / 3) * 4 ? "Q" : "B";
  }
  const maxPayload = 75 - prefix(e).length - 2;
  const words: string[] = [];
  let cur: Uint8Array[] = [];
  const flush = () => {
    if (!cur.length) return;
    const b = concat(...cur);
    words.push(`${prefix(e)}${e === "B" ? encodeBase("base64", b) : qWord(b, "text")}?=`);
    cur = [];
  };
  const size = (parts: Uint8Array[]) => {
    const b = concat(...parts);
    return e === "B" ? Math.ceil(b.length / 3) * 4 : qWord(b, "text").length;
  };
  for (const c of chars) {
    if (size([...cur, c]) > maxPayload) flush();
    cur.push(c);
  }
  flush();
  return words.join(sep);
}

const WORD = /=\?([^?\s*]+)(?:\*[^?\s]*)?\?([BbQq])\?([^?\s]*)\?=/g;

export function decodeWords(text: string, strict: boolean): { text: string; words: number; warnings: string[] } {
  const warnings: string[] = [];
  let words = 0;
  let out = "";
  let last = 0;
  let prevEnd = -1;
  for (const m of text.matchAll(WORD)) {
    const idx = m.index ?? 0;
    const between = text.slice(last, idx);
    out += prevEnd === last && /^[ \t\r\n]*$/.test(between) ? "" : between;
    if (m[0].length > 75) warnings.push(`An encoded-word is ${m[0].length} characters long (limit 75)`);
    try {
      const payload = m[3];
      let bytes: Uint8Array;
      if (m[2].toUpperCase() === "B") bytes = decodeBase("base64", payload, { strict: false });
      else {
        const raw = payload.replace(/_/g, " ");
        if (/=(?![0-9A-Fa-f]{2})/.test(raw)) throw new Error("bad Q");
        bytes = qpDecode(raw, false);
      }
      out += charsetText(bytes, m[1]);
      words++;
    } catch (err) {
      if (strict)
        fail("BAD_WORD", E_MIME, { detail: `cannot decode ${m[0]}${(err as { code?: string }).code ? "" : " (invalid encoding)"}` });
      warnings.push(`Left ${m[0]} undecoded`);
      out += m[0];
    }
    last = idx + m[0].length;
    prevEnd = last;
  }
  out += text.slice(last);
  return { text: out, words, warnings };
}

const unfold = (s: string): string => s.replace(/\r?\n[ \t]+/g, " ");

const ADDRESS_HEADERS = /^(from|to|cc|bcc|reply-to|sender|resent-(from|to|cc|bcc|sender))$/i;

function splitAddresses(v: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  let angle = false;
  for (let i = 0; i < v.length; i++) {
    const c = v[i];
    if (c === "\\" && q) {
      cur += c + (v[++i] ?? "");
      continue;
    }
    if (c === '"') q = !q;
    if (!q && c === "<") angle = true;
    if (!q && c === ">") angle = false;
    if (c === "," && !q && !angle) {
      out.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function encodeHeaderValue(name: string, value: string, charset: "utf-8" | "iso-8859-1", enc: "B" | "Q" | "auto"): string {
  if (!/[^\u0000-\u007f]/.test(value)) return value;
  if (ADDRESS_HEADERS.test(name)) {
    return splitAddresses(value)
      .map((a) => {
        const m = /^(.*?)\s*<([^<>]*)>\s*$/.exec(a);
        if (!m) return /[^\u0000-\u007f]/.test(a) ? encodeWords(a, charset, enc, "\n ") : a;
        const display = m[1].replace(/^"(.*)"$/, "$1").replace(/\\(.)/g, "$1");
        return `${/[^\u0000-\u007f]/.test(display) ? encodeWords(display, charset, enc, "\n ") : m[1]} <${m[2]}>`;
      })
      .join(", ");
  }
  return encodeWords(value, charset, enc, "\n ");
}

// ---- RFC 8187 -------------------------------------------------------------------------------------------------------------
const ATTR_CHAR = /[A-Za-z0-9!#$&+\-.^_`|~]/;
export function ext8187(value: string, charset: "utf-8" | "iso-8859-1", lang: string): string {
  if (lang && !/^[A-Za-z]{1,8}(-[A-Za-z0-9]{1,8})*$/.test(lang))
    fail("BAD_LANG", E_MIME, { detail: `"${lang}" is not a valid language tag` });
  const bytes = charsetBytes(value, charset);
  return `${charset === "utf-8" ? "UTF-8" : "ISO-8859-1"}'${lang}'${Array.from(bytes, (b) => (ATTR_CHAR.test(String.fromCharCode(b)) ? String.fromCharCode(b) : `%${b.toString(16).toUpperCase().padStart(2, "0")}`)).join("")}`;
}
export function decode8187(ext: string): { value: string; charset: string; lang: string } {
  const m = /^([A-Za-z0-9!#$%&+\-^_`{}~]+)'([A-Za-z0-9-]*)'(.*)$/.exec(ext);
  if (!m) return fail("BAD_EXT", E_MIME, { detail: "an ext-value looks like UTF-8'en'caf%C3%A9 (charset'language'percent-encoded)" });
  const bad = m[3].search(/[^A-Za-z0-9!#$&+\-.^_`|~%]/);
  if (bad >= 0) fail("BAD_EXT", E_MIME, { detail: `character ${JSON.stringify(m[3][bad])} must be percent-encoded` });
  if (/%(?![0-9A-Fa-f]{2})/.test(m[3])) fail("BAD_EXT", E_MIME, { detail: "invalid percent escape" });
  const bytes = Uint8Array.from(
    m[3].replace(/%([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))),
    (c) => c.charCodeAt(0),
  );
  return { value: charsetText(bytes, m[1]), charset: m[1], lang: m[2] };
}

// ---- multipart -------------------------------------------------------------------------------------------------------------
const q22 = (s: string): string => s.replace(/\r/g, "%0D").replace(/\n/g, "%0A").replace(/"/g, "%22");
const BOUNDARY = /^[0-9A-Za-z'()+_,\-./:=?]{0,69}[0-9A-Za-z'()+_,\-./:=?]$/;

function multipartBuild(spec: string, boundary: string): Uint8Array {
  if (!BOUNDARY.test(boundary))
    fail("BAD_BOUNDARY", E_MIME, {
      detail: "the boundary must be 1 to 70 characters from the RFC 2046 set (letters, digits and '()+_,-./:=?)",
    });
  let data: unknown;
  try {
    data = JSON.parse(spec);
  } catch {
    return fail("BAD_JSON", E_MIME, { detail: "the fields must be JSON" });
  }
  const list: Record<string, unknown>[] = Array.isArray(data)
    ? (data as Record<string, unknown>[])
    : data && typeof data === "object"
      ? Object.entries(data as Record<string, unknown>).map(([name, value]) => ({ name, value }))
      : [];
  if (!list.length) fail("BAD_JSON", E_MIME, { detail: "give a JSON object (name to value) or an array of field objects" });
  if (list.length > 1000) fail("BAD_JSON", E_MIME, { detail: "more than 1000 fields" });
  const parts: Uint8Array[] = [];
  const delim = utf8(`--${boundary}`);
  for (const f of list) {
    if (typeof f !== "object" || f === null || typeof f.name !== "string")
      fail("BAD_JSON", E_MIME, { detail: 'every field needs a "name" string' });
    let content: Uint8Array;
    if (typeof f.base64 === "string") content = decodeBase("base64", f.base64, { strict: false });
    else if (typeof f.hex === "string") content = parseBytes(f.hex, "hex");
    else content = utf8(typeof f.value === "string" ? f.value : f.value === undefined || f.value === null ? "" : String(f.value));
    const isFile = typeof f.filename === "string";
    let head = `Content-Disposition: form-data; name="${q22(f.name as string)}"${isFile ? `; filename="${q22(f.filename as string)}"` : ""}\r\n`;
    const ct = typeof f.contentType === "string" ? f.contentType : isFile ? "application/octet-stream" : "";
    if (/[\r\n]/.test(ct)) fail("BAD_JSON", E_MIME, { detail: "contentType must not contain line breaks" });
    if (ct) head += `Content-Type: ${ct}\r\n`;
    if (indexOf(content, delim) >= 0)
      fail("BOUNDARY_IN_BODY", E_MIME, {
        detail: `the boundary "${boundary}" occurs inside the content of "${f.name}"; choose another boundary`,
      });
    parts.push(concat(delim, utf8("\r\n"), utf8(head), utf8("\r\n"), content, utf8("\r\n")));
  }
  parts.push(utf8(`--${boundary}--\r\n`));
  const out = concat(...parts);
  checkBytes(out.length, LIMITS.outputBytes);
  return out;
}

function indexOf(hay: Uint8Array, needle: Uint8Array, from = 0): number {
  outer: for (let i = from; i <= hay.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

function paramsOf(v: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of v.matchAll(/;\s*([A-Za-z0-9*!#$%&'+.^_`|~-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;\s]*))/g)) {
    const key = m[1].toLowerCase();
    const val = m[2] !== undefined ? m[2].replace(/\\(.)/g, "$1") : m[3];
    out[key] = val;
  }
  return out;
}

function multipartParse(data: Uint8Array, boundaryOpt: string) {
  let boundary = boundaryOpt.trim();
  const hdr = /^\s*(?:content-type\s*:\s*)?multipart\/form-data\s*;.*boundary\s*=\s*("([^"]+)"|[^;\s]+)/i.exec(boundary);
  if (hdr) boundary = hdr[2] ?? hdr[1];
  if (!boundary) {
    const first = /^--([^\r\n]+)\r?\n/.exec(bytesToLatin1(data.subarray(0, 300)));
    if (!first) fail("NO_BOUNDARY", E_MIME, { detail: "no boundary given and the body does not start with --boundary" });
    boundary = first![1].replace(/\s+$/, "");
  }
  if (!BOUNDARY.test(boundary)) fail("BAD_BOUNDARY", E_MIME, { detail: "invalid boundary" });
  const delim = utf8(`\r\n--${boundary}`);
  const buf = concat(utf8("\r\n"), data);
  const rows: Record<string, unknown>[] = [];
  const warnings: string[] = [];
  let p = indexOf(buf, delim);
  if (p < 0) fail("NO_BOUNDARY", E_MIME, { detail: `the boundary "${boundary}" does not occur in the body` });
  let closed = false;
  while (p >= 0) {
    p += delim.length;
    if (buf[p] === 45 && buf[p + 1] === 45) {
      closed = true;
      break;
    }
    while (buf[p] === 32 || buf[p] === 9) p++;
    if (buf[p] === 13 && buf[p + 1] === 10) p += 2;
    else if (p >= buf.length) break;
    else fail("BAD_MULTIPART", E_MIME, { detail: `the boundary line is not followed by CRLF (byte ${p - 2})` });
    const hEnd = indexOf(buf, utf8("\r\n\r\n"), p - 2);
    const empty = buf[p] === 13 && buf[p + 1] === 10;
    const headerBytes = empty ? new Uint8Array() : buf.subarray(p, hEnd < 0 ? buf.length : hEnd);
    if (!empty && hEnd < 0) fail("BAD_MULTIPART", E_MIME, { detail: "a part has no blank line after its headers" });
    const bodyStart = empty ? p + 2 : hEnd + 4;
    const next = indexOf(buf, delim, bodyStart - 2);
    if (next < 0) fail("BAD_MULTIPART", E_MIME, { detail: "a part is not terminated by a boundary (truncated body)" });
    const content = buf.subarray(bodyStart, next);
    const headers: Record<string, string> = {};
    for (const l of unfold(bytesToLatin1(headerBytes)).split(/\r\n/)) {
      const i = l.indexOf(":");
      if (i > 0) headers[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim();
    }
    const cd = paramsOf(`;${headers["content-disposition"] ?? ""}`.replace(/^;[^;]*/, ""));
    const dispType = (headers["content-disposition"] ?? "").split(";")[0].trim();
    if (dispType.toLowerCase() !== "form-data")
      warnings.push(`Part ${rows.length + 1}: Content-Disposition is "${dispType || "missing"}", not form-data`);
    let filename = cd.filename;
    if (cd["filename*"]) {
      try {
        filename = decode8187(cd["filename*"]).value;
      } catch {
        warnings.push(`Part ${rows.length + 1}: invalid filename* parameter`);
      }
    } else if (filename !== undefined) {
      try {
        const t = utf8Strict(latin1ToBytes(filename));
        if (t !== filename) filename = t;
      } catch {
        /* keep as is */
      }
    }
    let name = cd.name;
    if (name !== undefined)
      try {
        name = utf8Strict(latin1ToBytes(name));
      } catch {
        /* keep */
      }
    let preview: string;
    try {
      const t = utf8Strict(content.subarray(0, 400));
      preview = /[\u0000-\u0008\u000e-\u001f]/.test(t) ? `hex ${toHex(content.subarray(0, 48), " ")}` : t;
    } catch {
      preview = `hex ${toHex(content.subarray(0, 48), " ")}`;
    }
    rows.push({
      index: rows.length + 1,
      name: name ?? "",
      filename: filename ?? "",
      contentType: headers["content-type"] ?? (filename !== undefined ? "(none: application/octet-stream)" : "text/plain (default)"),
      bytes: content.length,
      preview: preview.length > 200 ? `${preview.slice(0, 200)}…` : preview,
    });
    if (name === undefined) warnings.push(`Part ${rows.length}: no name parameter`);
    if (rows.length > 1000) fail("BAD_MULTIPART", E_MIME, { detail: "more than 1000 parts" });
    p = next;
  }
  if (!closed) warnings.push("The closing delimiter --boundary-- is missing");
  return { boundary, partCount: rows.length, closed, warnings, parts: rows };
}

// ---- tools ---------------------------------------------------------------------------------------------------------------
const CHARSET = (def = "utf-8") =>
  sel("charset", ["utf-8", "iso-8859-1"], def, [
    "Character set used to turn text into bytes and back.",
    "សំណុំតួអក្សរដែលប្រើបំប្លែងអត្ថបទទៅជាបៃ និងត្រឡប់វិញ។",
  ]);
const EOL = sel("lineEnding", ["crlf", "lf"], "crlf", [
  "Line break written in the output: CRLF is what MIME requires.",
  "ការបំបែកបន្ទាត់ក្នុងលទ្ធផល៖ MIME តម្រូវ CRLF។",
]);
const nl = (s: string, e: string) => (e === "lf" ? s.replace(/\r\n/g, "\n") : s);

export const MIME_TOOLS: Record<string, EncTool> = {
  "mime-encoder-decoder": textTool(
    {
      nameKh: "MIME អ៊ិនកូដ / ឌីកូដ",
      desc: [
        "Encodes a body as Base64 (76-column lines) or Quoted-Printable per RFC 2045 and decodes either one, reading the Content-Transfer-Encoding header when the pasted text includes it.",
        "អ៊ិនកូដតួសារជា Base64 (បន្ទាត់ 76 ជួរឈរ) ឬ Quoted-Printable តាម RFC 2045 ហើយឌីកូដទាំងពីរ ដោយអាន Content-Transfer-Encoding ពីបឋមកថា។",
      ],
      use: [
        "Use this for a whole message body; use the MIME Header tool for encoded-words in headers and the Quoted-Printable tool for its fine options.",
        "ប្រើសម្រាប់តួសារទាំងមូល។ ប្រើ MIME Header សម្រាប់ encoded-words ក្នុងបឋមកថា។",
      ],
      options: [
        sel("mode", ["encode", "decode"], "encode"),
        sel("encoding", ["base64", "quoted-printable", "auto"], "base64", [
          "Content-Transfer-Encoding to apply. Auto (decode) reads it from a header block in the input.",
          "Content-Transfer-Encoding ដែលត្រូវប្រើ។ Auto (ឌីកូដ) អានពីបឋមកថា។",
        ]),
        CHARSET(),
        EOL,
        bool("includeHeaders", false, [
          "Prepend Content-Type and Content-Transfer-Encoding headers when encoding.",
          "បន្ថែមបឋមកថា Content-Type និង Content-Transfer-Encoding ពេលអ៊ិនកូដ។",
        ]),
      ],
      samples: [
        { input: "Café au lait: 100% Khmer ស្រូវ" },
        {
          input: "Content-Transfer-Encoding: quoted-printable\n\nCaf=C3=A9 =E2=82=AC5 soft=\nbreak",
          options: { mode: "decode", encoding: "auto" },
        },
      ],
      limits: [
        "Single-part bodies only: multipart messages are not split. Input up to 8 MiB.",
        "តួសារតែមួយផ្នែកប៉ុណ្ណោះ មិនបំបែកសារ multipart ទេ។",
      ],
      ui: UI,
    },
    (text, o) => {
      const cs = o.choice("charset", ["utf-8", "iso-8859-1"] as const, "utf-8");
      const eol = o.choice("lineEnding", ["crlf", "lf"] as const, "crlf") === "lf" ? "\n" : "\r\n";
      let enc = o.choice("encoding", ["base64", "quoted-printable", "auto"] as const, "base64");
      if (o.choice("mode", ["encode", "decode"] as const, "encode") === "encode") {
        if (enc === "auto") enc = "base64";
        const bytes = charsetBytes(text, cs);
        const body = enc === "base64" ? wrapLines(encodeBase("base64", bytes), 76, eol) : qpEncode(bytes, false, eol);
        const head = o.bool("includeHeaders")
          ? `Content-Type: text/plain; charset=${cs}${eol}Content-Transfer-Encoding: ${enc}${eol}${eol}`
          : "";
        return textOut(head + body, "mime-body.txt", {
          encoding: enc,
          inputBytes: bytes.length,
          outputChars: body.length,
          lines: body.split(eol).length,
        });
      }
      let body = text;
      const m = /^((?:[A-Za-z][\w-]*:[^\n]*\n(?:[ \t][^\n]*\n)*)+)\r?\n/.exec(text.replace(/\r\n/g, "\n"));
      let charset = cs;
      if (m) {
        const cte = /content-transfer-encoding:\s*([\w-]+)/i.exec(m[1]);
        const ct = /charset\s*=\s*"?([\w.:-]+)/i.exec(m[1]);
        if (enc === "auto") enc = cte ? (cte[1].toLowerCase() as typeof enc) : "base64";
        if (ct && o.str("charset") === null) charset = ct[1] as typeof cs;
        body = text.replace(/\r\n/g, "\n").slice(m[0].length);
      }
      if (enc === "auto") enc = "base64";
      const e2 = enc as string;
      let bytes: Uint8Array;
      if (e2 === "base64") bytes = decodeBase("base64", body.replace(/\s+/g, ""), { strict: false });
      else if (e2 === "quoted-printable") bytes = qpDecode(body, false);
      else if (e2 === "7bit" || e2 === "8bit" || e2 === "binary") bytes = utf8(body);
      else return fail("BAD_CTE", E_MIME, { detail: `unsupported Content-Transfer-Encoding "${e2}"` });
      const s = nl(charsetText(bytes, charset), "lf");
      return textOut(s, "mime-decoded.txt", { encoding: e2, bytes: bytes.length, charset });
    },
  ),

  "quoted-printable-encoder-decoder": textTool(
    {
      nameKh: "Quoted-Printable អ៊ិនកូដ / ឌីកូដ",
      desc: [
        "Encodes text or bytes as Quoted-Printable with uppercase hex, soft line breaks under 76 characters and protected trailing whitespace, or decodes it leniently or strictly.",
        "អ៊ិនកូដអត្ថបទជា Quoted-Printable ជាមួយ hex អក្សរធំ soft line break ក្រោម 76 តួអក្សរ និងការពារចន្លោះចុងបន្ទាត់ ឬឌីកូដ។",
      ],
      use: [
        "Use this when you need exact Quoted-Printable control (binary mode, strictness); the MIME tool also offers Base64 and header-aware decoding.",
        "ប្រើនៅពេលត្រូវការគ្រប់គ្រង Quoted-Printable ជាក់លាក់។",
      ],
      options: [
        sel("mode", ["encode", "decode"], "encode"),
        CHARSET(),
        bool("binary", false, [
          "Binary mode: also encode CR and LF instead of treating them as line breaks.",
          "របៀបគោលពីរ៖ អ៊ិនកូដ CR និង LF ជំនួសឱ្យការចាត់ទុកជាការបំបែកបន្ទាត់។",
        ]),
        bool("strict", false, [
          "When decoding, reject lowercase hex, bad escapes and raw non-ASCII characters.",
          "ពេលឌីកូដ បដិសេធ hex អក្សរតូច និង escape មិនត្រឹមត្រូវ។",
        ]),
        EOL,
      ],
      samples: [
        { input: "Price: 5 € — café \nTrailing space \nok=sure" },
        { input: "Caf=C3=A9 =E2=82=AC5 =\nsoft break", options: { mode: "decode", strict: true } },
      ],
      limits: [
        "Encodes the text you type as UTF-8 (or ISO-8859-1); raw byte input is not offered here.",
        "អ៊ិនកូដអត្ថបទជា UTF-8 (ឬ ISO-8859-1)។",
      ],
      ui: UI,
    },
    (text, o) => {
      const cs = o.choice("charset", ["utf-8", "iso-8859-1"] as const, "utf-8");
      const eolName = o.choice("lineEnding", ["crlf", "lf"] as const, "crlf");
      if (o.choice("mode", ["encode", "decode"] as const, "encode") === "encode") {
        const b = charsetBytes(text, cs);
        const out = qpEncode(b, o.bool("binary"), eolName === "lf" ? "\n" : "\r\n");
        return textOut(out, "quoted-printable.txt", {
          inputBytes: b.length,
          outputChars: out.length,
          softBreaks: (out.match(/=\r?\n/g) ?? []).length,
        });
      }
      const b = qpDecode(text, o.bool("strict"));
      return textOut(nl(charsetText(b, cs), "lf"), "decoded.txt", { bytes: b.length });
    },
  ),

  "rfc-2047-encoder-decoder": textTool(
    {
      nameKh: "RFC 2047 អ៊ិនកូដ / ឌីកូដ",
      desc: [
        "Turns text into RFC 2047 encoded-words (=?UTF-8?B?...?=) with B or Q encoding and the 75-character limit, or decodes encoded-words found in a string.",
        "បំប្លែងអត្ថបទជា encoded-words RFC 2047 ជាមួយ B ឬ Q និងកំណត់ 75 តួអក្សរ ឬឌីកូដ encoded-words។",
      ],
      use: [
        "Use this for a single value such as a Subject or display name; use the MIME Header tool to process a whole header block.",
        "ប្រើសម្រាប់តម្លៃតែមួយដូចជា Subject។ ប្រើ MIME Header សម្រាប់បឋមកថាទាំងមូល។",
      ],
      options: [
        sel("mode", ["encode", "decode"], "encode"),
        CHARSET(),
        sel("encoding", ["auto", "B", "Q"], "auto", [
          "B is Base64, Q is a readable quoted-printable variant. Auto picks the shorter one.",
          "B គឺ Base64, Q គឺ quoted-printable ដែលអាចអានបាន។ Auto ជ្រើសខ្លីជាង។",
        ]),
        sel("separator", ["space", "fold"], "space", [
          "Between several encoded-words: a plain space, or a header fold (line break plus space).",
          "រវាង encoded-words ច្រើន៖ ចន្លោះ ឬ fold បឋមកថា។",
        ]),
        bool("strict", false, [
          "When decoding, fail on a malformed encoded-word instead of leaving it untouched.",
          "ពេលឌីកូដ បរាជ័យលើ encoded-word មិនត្រឹមត្រូវ។",
        ]),
      ],
      samples: [
        { input: "Привет, мир! សួស្តី" },
        { input: "=?UTF-8?Q?Caf=C3=A9_=E2=82=AC5?= =?ISO-8859-1?B?Z3L83w==?=", options: { mode: "decode", strict: true } },
      ],
      limits: [
        "ASCII-only text is encoded too (you asked for it); RFC 2231 continuation parameters are handled by the RFC 5987 tool.",
        "ឧបករណ៍នេះអ៊ិនកូដអត្ថបទ ASCII ផងដែរ។",
      ],
      ui: UI,
    },
    (text, o) => {
      if (o.choice("mode", ["encode", "decode"] as const, "encode") === "encode") {
        const t = text.replace(/\r?\n/g, " ");
        const out = encodeWords(
          t,
          o.choice("charset", ["utf-8", "iso-8859-1"] as const, "utf-8"),
          o.choice("encoding", ["auto", "B", "Q"] as const, "auto"),
          o.choice("separator", ["space", "fold"] as const, "space") === "fold" ? "\r\n " : " ",
        );
        return textOut(out, "encoded-word.txt", {
          words: out.split(/\r?\n? /).length,
          longestWord: out.split(/\r?\n? /).reduce((n, w) => Math.max(n, w.length), 0),
        });
      }
      const r = decodeWords(unfold(text), o.bool("strict"));
      return textOut(r.text, "decoded.txt", { words: r.words, warnings: r.warnings.join("; ") });
    },
  ),

  "mime-header-encoder-decoder": textTool(
    {
      nameKh: "MIME Header អ៊ិនកូដ / ឌីកូដ",
      desc: [
        "Processes a whole header block: decodes every RFC 2047 encoded-word in all values, or encodes non-ASCII values (address headers keep addr-spec untouched and encode only the display name).",
        "ដំណើរការប្លុកបឋមកថាទាំងមូល៖ ឌីកូដ encoded-word RFC 2047 ទាំងអស់ ឬអ៊ិនកូដតម្លៃមិនមែន ASCII។",
      ],
      use: [
        "Use this for pasted email headers; use the RFC 2047 tool for a single value and its separator or encoding choices.",
        "ប្រើសម្រាប់បឋមកថាអ៊ីមែលដែលបិទភ្ជាប់។ ប្រើ RFC 2047 សម្រាប់តម្លៃតែមួយ។",
      ],
      options: [
        sel("mode", ["decode", "encode"], "decode"),
        CHARSET(),
        sel("encoding", ["auto", "B", "Q"], "auto", [
          "Encoded-word encoding used when encoding values.",
          "ការអ៊ិនកូដ encoded-word ពេលអ៊ិនកូដតម្លៃ។",
        ]),
      ],
      samples: [
        {
          input:
            "From: =?UTF-8?B?U29raGEgQ2hhbg==?= <sokha@example.com>\nSubject: =?UTF-8?Q?Caf=C3=A9_menu?=\n =?UTF-8?Q?_=E2=82=AC5?=\nTo: a@example.com",
        },
        { input: 'From: "Sokha Chan សុខា" <sokha@example.com>\nSubject: Café menu', options: { mode: "encode", encoding: "Q" } },
      ],
      limits: [
        "Structured headers other than address lists (Content-Type parameters, comments) are decoded but not re-encoded in context.",
        "បឋមកថារចនាសម្ព័ន្ធផ្សេងពីបញ្ជីអាសយដ្ឋានមិនត្រូវអ៊ិនកូដតាមបរិបទទេ។",
      ],
      ui: UI,
    },
    (text, o) => {
      const decodeMode = o.choice("mode", ["decode", "encode"] as const, "decode") === "decode";
      const blocks = unfoldBlock(text);
      if (blocks.length > 2000) fail("TOO_MANY", E_MIME, { detail: "more than 2000 header lines" });
      let words = 0;
      const warnings: string[] = [];
      const out = blocks.map((l) => {
        const i = l.indexOf(":");
        if (i < 1) return l;
        const name = l.slice(0, i);
        const val = l.slice(i + 1).trim();
        if (decodeMode) {
          const r = decodeWords(val, false);
          words += r.words;
          warnings.push(...r.warnings);
          return `${name}: ${r.text}`;
        }
        const enc = encodeHeaderValue(
          name,
          val,
          o.choice("charset", ["utf-8", "iso-8859-1"] as const, "utf-8"),
          o.choice("encoding", ["auto", "B", "Q"] as const, "auto"),
        );
        if (enc !== val) words++;
        return `${name}: ${enc}`;
      });
      return textOut(out.join("\n"), "headers.txt", {
        headers: blocks.length,
        [decodeMode ? "wordsDecoded" : "valuesEncoded"]: words,
        warnings: warnings.join("; "),
      });
    },
  ),

  "rfc-5987-encoder-decoder": textTool(
    {
      nameKh: "RFC 5987 អ៊ិនកូដ / ឌីកូដ",
      desc: [
        "Encodes a value as an RFC 8187 / 5987 ext-value (charset'lang'percent-encoded) for parameters like filename*=, or decodes an ext-value or a whole name*=... parameter.",
        "អ៊ិនកូដតម្លៃជា ext-value RFC 8187 / 5987 សម្រាប់ប៉ារ៉ាម៉ែត្រដូចជា filename*= ឬឌីកូដវា។",
      ],
      use: [
        "Use this for Content-Disposition filenames and other HTTP parameters with non-ASCII text; for e-mail header words use RFC 2047 instead.",
        "ប្រើសម្រាប់ឈ្មោះឯកសារ Content-Disposition។ សម្រាប់បឋមកថាអ៊ីមែលប្រើ RFC 2047។",
      ],
      options: [
        sel("mode", ["encode", "decode"], "encode"),
        CHARSET(),
        str("language", "", ["Optional language tag such as km or en-US.", "ស្លាកភាសាស្រេចចិត្ត ដូចជា km ឬ en-US។"]),
        sel("format", ["ext-value", "parameter", "content-disposition"], "ext-value", [
          "Output shape: just the ext-value, a name*=... parameter, or a full Content-Disposition with an ASCII fallback.",
          "ទម្រង់លទ្ធផល៖ ext-value ប៉ារ៉ាម៉ែត្រ ឬ Content-Disposition ពេញ។",
        ]),
        str("parameter", "filename", ["Parameter name used by the parameter and content-disposition formats.", "ឈ្មោះប៉ារ៉ាម៉ែត្រ។"]),
      ],
      samples: [
        { input: "សៀវភៅ €rates.pdf", options: { format: "content-disposition", language: "km" } },
        { input: "filename*=UTF-8''%E2%82%AC%20rates.txt", options: { mode: "decode" } },
      ],
      limits: [
        "Only UTF-8 and ISO-8859-1 are encoded (the two RFC 8187 character sets); decoding also accepts any set the browser knows.",
        "អ៊ិនកូដតែ UTF-8 និង ISO-8859-1។",
      ],
      ui: UI,
    },
    (text, o) => {
      const cs = o.choice("charset", ["utf-8", "iso-8859-1"] as const, "utf-8");
      if (o.choice("mode", ["encode", "decode"] as const, "encode") === "encode") {
        const lang = o.str("language") ?? "";
        const ext = ext8187(text.replace(/\r?\n/g, " "), cs, lang);
        const name = o.str("parameter") ?? "filename";
        if (!/^[A-Za-z0-9!#$&+\-.^_`|~]+$/.test(name)) fail("BAD_PARAM", E_MIME, { detail: "invalid parameter name" });
        const fmt = o.choice("format", ["ext-value", "parameter", "content-disposition"] as const, "ext-value");
        const fallback = text.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
        const out =
          fmt === "ext-value"
            ? ext
            : fmt === "parameter"
              ? `${name}*=${ext}`
              : `Content-Disposition: attachment; ${name}="${fallback}"; ${name}*=${ext}`;
        return textOut(out, "ext-value.txt", { charset: cs, language: lang, encodedLength: ext.length });
      }
      const t = text.trim().replace(/^content-disposition\s*:\s*/i, "");
      const m = /(?:^|[;\s])[A-Za-z0-9!#$&+\-.^_`|~]+\*\s*=\s*("?)([^";]+)\1/.exec(t);
      const r = decode8187(m ? m[2].trim() : t);
      return textOut(r.value, "decoded.txt", { charset: r.charset, language: r.lang, chars: [...r.value].length });
    },
  ),

  "multipart-form-data-encoder": textTool(
    {
      nameKh: "Multipart Form Data អ៊ិនកូដ",
      desc: [
        "Builds a multipart/form-data body from JSON fields and files, with CRLF framing, WHATWG escaping of names and a Content-Type header that carries the boundary.",
        "បង្កើតតួ multipart/form-data ពីវាល JSON និងឯកសារ ជាមួយ CRLF, escape ឈ្មោះតាម WHATWG និងបឋមកថា Content-Type ដែលមាន boundary។",
      ],
      use: [
        "Use this to craft test requests; use the Parser to take an existing multipart body apart.",
        "ប្រើដើម្បីបង្កើតសំណើសាកល្បង។ ប្រើ Parser ដើម្បីបំបែកតួ multipart ដែលមានស្រាប់។",
      ],
      options: [
        str("boundary", "----LearningModeBoundary7MA4YWxkTrZu0gW", [
          "Boundary string (1-70 characters). It must not occur in any content.",
          "ខ្សែ boundary (1-70 តួអក្សរ)។ ត្រូវមិនលេចក្នុងមាតិកា។",
        ]),
        sel("outputFormat", [...FORMATS], "utf8", [
          "Write the body as text, hex or Base64 (use hex or Base64 when files are binary).",
          "សរសេរតួជាអត្ថបទ hex ឬ Base64។",
        ]),
        bool("includeHeader", true, [
          "Put the Content-Type header with the boundary on the first line.",
          "ដាក់បឋមកថា Content-Type ដែលមាន boundary នៅបន្ទាត់ដំបូង។",
        ]),
      ],
      samples: [
        { input: '{"title":"Hello","note":"line1\\nline2"}' },
        {
          input:
            '[{"name":"file","filename":"a \\"b\\".txt","contentType":"text/plain","value":"data"},{"name":"bin","filename":"x.bin","base64":"AAECAw=="}]',
          options: { boundary: "XyZ-123", outputFormat: "base64", includeHeader: false },
        },
      ],
      limits: [
        "Fields are given as JSON (object, or array of {name, value | base64 | hex, filename, contentType}). Output up to 32 MiB.",
        "វាលត្រូវផ្តល់ជា JSON។ លទ្ធផលដល់ 32 MiB។",
      ],
      ui: { inputLanguage: "json", outputLanguage: "text" },
    },
    (text, o) => {
      const boundary = o.str("boundary", "----LearningModeBoundary7MA4YWxkTrZu0gW") ?? "";
      const body = multipartBuild(text, boundary);
      const fmt = o.choice("outputFormat", FORMATS, "utf8") as ByteFormat;
      const ct = `multipart/form-data; boundary=${boundary}`;
      let s = fmt === "utf8" ? new TextDecoder().decode(body) : formatBytes(body, fmt, { sep: "none" });
      if (o.bool("includeHeader", true)) s = `Content-Type: ${ct}\r\n\r\n${s}`;
      return textOut(s, "multipart.txt", { contentType: ct, bodyBytes: body.length, boundary });
    },
  ),

  "multipart-form-data-parser": textTool(
    {
      nameKh: "Multipart Form Data Parser",
      desc: [
        "Parses a raw multipart/form-data body into parts with name, filename, content type, size and a safe preview, auto-detecting the boundary when you do not supply one.",
        "ញែកតួ multipart/form-data ជាផ្នែកៗ ជាមួយឈ្មោះ ឈ្មោះឯកសារ ប្រភេទមាតិកា ទំហំ និងការមើលជាមុន។",
      ],
      use: [
        "Use this to inspect a captured upload; use the Encoder to build one. Binary bodies come in as hex or Base64.",
        "ប្រើដើម្បីពិនិត្យការអាប់ឡូតដែលចាប់បាន។ ប្រើ Encoder ដើម្បីបង្កើត។",
      ],
      options: [
        str("boundary", "", [
          "Boundary, or a pasted Content-Type header. Empty reads --boundary from the first line.",
          "Boundary ឬបឋមកថា Content-Type។ ទទេ អានពីបន្ទាត់ដំបូង។",
        ]),
        sel("inputFormat", [...FORMATS], "utf8", [
          "How the body is written: text (line breaks become CRLF), hex bytes, or Base64.",
          "របៀបសរសេរតួ៖ អត្ថបទ (បន្ទាត់ក្លាយជា CRLF) hex ឬ Base64។",
        ]),
      ],
      samples: [
        {
          input:
            '--AaB03x\nContent-Disposition: form-data; name="field1"\n\nHello\n--AaB03x\nContent-Disposition: form-data; name="up"; filename="a.txt"\nContent-Type: text/plain\n\nfile body\n--AaB03x--\n',
        },
        {
          input: "LS1YDQpDb250ZW50LURpc3Bvc2l0aW9uOiBmb3JtLWRhdGE7IG5hbWU9ImEiDQoNCnYNCi0tWC0tDQo=",
          options: { boundary: "Content-Type: multipart/form-data; boundary=X", inputFormat: "base64" },
        },
      ],
      limits: [
        "Nested multipart/mixed parts are reported as one part. At most 1000 parts and 8 MiB.",
        "multipart/mixed ដែលនៅក្នុងត្រូវបានរាយការណ៍ជាផ្នែកតែមួយ។",
      ],
      ui: { inputLanguage: "text", outputLanguage: "json" },
    },
    (text, o) => {
      const fmt = o.choice("inputFormat", FORMATS, "utf8");
      const raw = parseBytes(fmt === "utf8" ? text.replace(/\r?\n/g, "\r\n") : text, fmt);
      checkBytes(raw.length);
      return multipartParse(raw, o.str("boundary") ?? "");
    },
  ),
};

function unfoldBlock(text: string): string[] {
  const lines: string[] = [];
  for (const l of text.split(/\r?\n/)) {
    if (/^[ \t]/.test(l) && lines.length) lines[lines.length - 1] += ` ${l.trim()}`;
    else if (l.trim()) lines.push(l.trimEnd());
  }
  return lines;
}

export { area };
