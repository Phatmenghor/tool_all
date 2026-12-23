/* Developer Tools - encoding, decoding and escaping (12 tools), ported from dev_encoding.py. */
import { hmac } from "@noble/hashes/hmac.js";
import { sha256, sha384, sha512 } from "@noble/hashes/sha2.js";
import { ClientToolError, type TextOut } from "../shared/report";
import { MAX_SMALL_CHARS, Opts, R, dumpJson, textIn } from "../shared/opts";
import { PyFloat, pyDumps } from "../shared/py";
import { JsonError, PyDict, isDict, loadJson, loads, type PyVal } from "../shared/pyjson";
import { CODEPOINT2NAME, escapeHtml, unescapeHtml } from "../shared/html";
import { cpLen, cps } from "../shared/pytext";

const E = (code: string, msg: string) => new ClientToolError(code, msg);
const enc = new TextEncoder();
const utf8 = (s: string) => enc.encode(s);
const decodeUtf8 = (b: Uint8Array) => new TextDecoder("utf-8", { fatal: true }).decode(b);
const latin1 = (b: Uint8Array) => Array.from(b, (x) => String.fromCharCode(x)).join("");
export const hexOf = (b: Uint8Array, sep = "") => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(sep);

export function b64encode(b: Uint8Array, urlSafe = false): string {
  let bin = "";
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
  const s = btoa(bin);
  return urlSafe ? s.replace(/\+/g, "-").replace(/\//g, "_") : s;
}

/** strict base64 decode (validate=True), returns null on bad input. */
export function b64decodeStrict(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s) || s.length % 4) return null;
  try {
    const bin = atob(s);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------------------------------------- Base64
/** Text to bytes in the character set the user picked (UTF-8 by default). */
function encodeText(text: string, charset: string): Uint8Array {
  if (charset === "latin-1") {
    const bad = cps(text).find((c) => c.codePointAt(0)! > 255);
    if (bad) throw E("INVALID_OPTION", `The character '${bad}' cannot be written in Latin-1. Choose UTF-8.`);
    return Uint8Array.from(text, (c) => c.charCodeAt(0));
  }
  if (charset === "utf-16le") {
    const out = new Uint8Array(text.length * 2);
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      out[2 * i] = c & 255;
      out[2 * i + 1] = c >> 8;
    }
    return out;
  }
  return utf8(text);
}

function base64Encoder(o: Opts): TextOut {
  const raw = encodeText(
    textIn(o, "input", true, undefined, "some text"),
    o.choice("charset", ["utf-8", "latin-1", "utf-16le"] as const, "utf-8"),
  );
  let s = b64encode(raw, o.bool("urlSafe", false));
  if (!o.bool("padding", true)) s = s.replace(/=+$/, "");
  const wrap = o.choice("lineWrap", ["none", "64", "76"] as const, "none");
  if (wrap !== "none") {
    const n = Number(wrap);
    s = (s.match(new RegExp(`.{1,${n}}`, "g")) ?? [""]).join("\n");
  }
  // optional "data:" prefix so the result can be pasted straight into HTML or CSS
  const mime = o.choice(
    "dataUri",
    ["none", "text/plain", "application/json", "text/html", "image/png", "image/jpeg", "image/svg+xml", "application/pdf"] as const,
    "none",
  );
  if (mime !== "none") s = `data:${mime};base64,${s.replace(/\n/g, "")}`;
  return R(s + "\n", "encoded.txt", { inputBytes: raw.length, outputChars: s.length });
}

export function decodeBase64(text: string): Uint8Array {
  let s = text.trim();
  const m = /^data:[^,;]*(;[^,]*)?,/i.exec(s);
  if (m) s = s.slice(m[0].length);
  s = s.replace(/\s+/g, "");
  if (!s) throw E("MISSING_OPTION", "Paste some Base64 first.");
  if (!/^[A-Za-z0-9+/_\-]*={0,2}$/.test(s)) {
    const bad = cps(s).find((c) => !/[A-Za-z0-9+/_=\-]/.test(c)) ?? "?";
    throw E("INVALID_BASE64", `This is not valid Base64: unexpected character ${bad.includes("'") ? `"${bad}"` : `'${bad}'`}.`);
  }
  let core = s.replace(/=+$/, "");
  if (core.includes("=")) throw E("INVALID_BASE64", "This is not valid Base64: '=' padding can only appear at the end.");
  if (core.length % 4 === 1)
    throw E("INVALID_BASE64", "This is not valid Base64: the length is not possible for Base64 data (some characters are missing).");
  core = core.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (core.length % 4)) % 4);
  const out = b64decodeStrict(core);
  if (!out) throw E("INVALID_BASE64", "This is not valid Base64.");
  return out;
}

function base64Decoder(o: Opts): TextOut {
  const raw = decodeBase64(textIn(o, "input", true, undefined, "some Base64"));
  const out = o.choice("output", ["text", "hex", "binary", "json"] as const, "text");
  if (out === "hex") return R(hexOf(raw, " ") + "\n", "decoded.txt", { bytes: raw.length });
  if (out === "binary")
    return R(Array.from(raw, (x) => x.toString(2).padStart(8, "0")).join(" ") + "\n", "decoded.txt", { bytes: raw.length });
  const charset = o.choice("charset", ["utf-8", "latin-1", "ascii", "utf-16le"] as const, "utf-8");
  let text: string;
  try {
    if (charset === "latin-1") text = latin1(raw);
    else if (charset === "ascii") {
      if (raw.some((x) => x > 127)) throw new Error("not ascii");
      text = latin1(raw);
    } else if (charset === "utf-16le") text = new TextDecoder("utf-16le", { fatal: true }).decode(raw);
    else text = decodeUtf8(raw);
  } catch {
    throw E(
      "NOT_TEXT",
      `The decoded data (${raw.length} bytes) is not valid ${charset} text. Choose 'Hex' output to see the bytes, or another character set.`,
    );
  }
  if (out === "json") {
    try {
      text = JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      throw E("INVALID_JSON", "The decoded text is not valid JSON. Choose 'Text' output to see it as it is.");
    }
  }
  return R(text, "decoded.txt", { bytes: raw.length });
}

// ------------------------------------------------------------------------------------------------- URL
/** Python `urllib.parse.quote(s, safe)` (unreserved letters, digits, `_.-~` are always safe). */
export function quote(s: string, safe = "/"): string {
  const keep = new Set([..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_.-~", ...safe]);
  let out = "";
  for (const b of utf8(s)) {
    const c = String.fromCharCode(b);
    out += b < 128 && keep.has(c) ? c : "%" + b.toString(16).toUpperCase().padStart(2, "0");
  }
  return out;
}
export const quotePlus = (s: string, safe = "") => (s.includes(" ") ? quote(s, safe + " ").replace(/ /g, "+") : quote(s, safe));

/** Python `unquote(s, errors="strict")`. */
export function unquote(s: string): string {
  if (!s.includes("%")) return s;
  const parts = s.split(/((?:%[0-9A-Fa-f]{2})+)/);
  return parts
    .map((p, i) => (i % 2 ? decodeUtf8(Uint8Array.from(p.match(/%([0-9A-Fa-f]{2})/g)!.map((h) => parseInt(h.slice(1), 16)))) : p))
    .join("");
}

function urlEncoder(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some text");
  const mode = o.choice("mode", ["component", "uri", "form"] as const, "component");
  const out = mode === "component" ? quote(text, "!*'()~") : mode === "uri" ? quote(text, "!*'()~;/?:@&=+$,#[]") : quotePlus(text, "~");
  return R(out + "\n", "encoded.txt");
}

function urlDecoder(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some URL-encoded text").replace(/^[\r\n]+|[\r\n]+$/g, "");
  const m = /%(?![0-9A-Fa-f]{2})/.exec(text);
  if (m)
    throw E(
      "INVALID_URL_ENCODING",
      `Malformed percent-encoding at position ${cpLen(text.slice(0, m.index)) + 1}: '%' must be followed by two hex digits.`,
    );
  try {
    unquote(text);
  } catch {
    throw E("INVALID_URL_ENCODING", "The percent-encoded bytes are not valid UTF-8 text.");
  }
  const form = o.choice("mode", ["component", "form"] as const, "component") === "form";
  let out: string;
  try {
    out = unquote(form ? text.replace(/\+/g, " ") : text);
  } catch {
    throw E("INVALID_URL_ENCODING", "The percent-encoded bytes are not valid UTF-8 text.");
  }
  return R(out + "\n", "decoded.txt");
}

// ------------------------------------------------------------------------------------------------- HTML entities
function htmlEntityEncoder(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some text");
  const mode = o.choice("mode", ["special", "non-ascii", "all"] as const, "special");
  const fmt = o.choice("format", ["named", "decimal", "hex"] as const, "named");
  if (mode === "special") return R(escapeHtml(text, true), "encoded.txt");
  const numeric = (cp: number) => (fmt === "hex" ? `&#x${cp.toString(16).toUpperCase()};` : `&#${cp};`);
  const named: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const out = cps(text).map((ch) => {
    const cp = ch.codePointAt(0)!;
    if (ch in named) return fmt === "named" ? named[ch] : numeric(cp);
    if (cp > 127 || (mode === "all" && !"\n\r\t".includes(ch)))
      return fmt === "named" && String(cp) in CODEPOINT2NAME ? `&${CODEPOINT2NAME[String(cp)]};` : numeric(cp);
    return ch;
  });
  return R(out.join(""), "encoded.txt");
}

const htmlEntityDecoder = (o: Opts) => R(unescapeHtml(textIn(o, "input", true, undefined, "some text with HTML entities")), "decoded.txt");

// ------------------------------------------------------------------------------------------------- JWT
function b64uDecode(part: string, what: string): Uint8Array {
  if (!/^[A-Za-z0-9_\-]*$/.test(part)) throw E("INVALID_JWT", `The ${what} is not valid Base64URL.`);
  const pad = part + "=".repeat((4 - (part.length % 4)) % 4);
  const out = b64decodeStrict(pad.replace(/-/g, "+").replace(/_/g, "/"));
  if (!out) throw E("INVALID_JWT", `The ${what} is not valid Base64URL.`);
  return out;
}
export const b64u = (raw: Uint8Array) => b64encode(raw, true).replace(/=+$/, "");
const HS: Record<string, Parameters<typeof hmac>[0]> = { HS256: sha256, HS384: sha384, HS512: sha512 } as Record<
  string,
  Parameters<typeof hmac>[0]
>;

const pad2 = (n: number) => String(n).padStart(2, "0");
function utcStamp(sec: number): string | null {
  const ms = Math.round(sec * 1000);
  const d = new Date(Math.floor(ms / 1000) * 1000);
  if (Number.isNaN(d.getTime()) || d.getUTCFullYear() < 1 || d.getUTCFullYear() > 9999) return null;
  return `${String(d.getUTCFullYear()).padStart(4, "0")}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())} UTC`;
}
const numOf = (v: PyVal): number | null =>
  typeof v === "number" ? v : typeof v === "bigint" ? Number(v) : v instanceof PyFloat ? v.v : null;

function ts(v: PyVal | undefined): PyDict | null {
  if (v === undefined) return null;
  const n = numOf(v);
  if (n === null) return null;
  return new PyDict([
    ["value", v],
    ["utc", Math.abs(n) > 253402300799 ? null : utcStamp(n)],
  ]);
}

function constantTimeEq(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}

function jwtDecoder(o: Opts): TextOut {
  let token = textIn(o, "input", true, MAX_SMALL_CHARS * 5, "a JWT").trim();
  if (token.toLowerCase().startsWith("bearer ")) token = token.slice(7).trim();
  const parts = token.split(".");
  if (![2, 3].includes(parts.length) || !parts[0] || !parts[1])
    throw E("INVALID_JWT", "A JWT has three parts separated by dots (header.payload.signature).");
  let header: PyVal;
  let payloadRaw: string;
  try {
    header = loads(decodeUtf8(b64uDecode(parts[0], "header")));
    payloadRaw = decodeUtf8(b64uDecode(parts[1], "payload"));
  } catch (e) {
    if (e instanceof ClientToolError && e.code === "INVALID_JWT") throw e;
    throw E("INVALID_JWT", "The header is not valid JSON.");
  }
  let payload: PyVal;
  let payloadNote: string | null = null;
  try {
    payload = loads(payloadRaw);
  } catch (e) {
    if (!(e instanceof JsonError)) throw e;
    payload = new PyDict([["_raw", payloadRaw]]);
    payloadNote = "The payload is not JSON; the raw text is shown.";
  }
  if (!isDict(header)) throw E("INVALID_JWT", "The header must be a JSON object.");
  const algV = header.get("alg");
  const alg = algV === undefined ? "" : typeof algV === "string" ? algV : String(algV);
  const secret = o.str("secret", null, false, null, 10_000);
  const sig = new PyDict([
    ["present", parts.length === 3 && !!parts[2]],
    ["algorithm", alg || null],
    ["verified", null],
  ] as [string, PyVal][]);
  const warnings: string[] = [];
  if (payloadNote) warnings.push(payloadNote);
  if (alg.toLowerCase() === "none") warnings.push("The token uses alg 'none': it is unsigned and must never be trusted.");
  if (secret) {
    if (alg in HS && sig.get("present")) {
      const want = hmac(HS[alg], utf8(secret), utf8(`${parts[0]}.${parts[1]}`));
      sig.set("verified", constantTimeEq(want, b64uDecode(parts[2], "signature")));
      sig.set("note", `Checked with the secret you provided using ${alg}.`);
    } else
      sig.set(
        "note",
        "A secret was given but this token cannot be verified here (only HS256, HS384 and HS512 with a signature are supported).",
      );
  } else sig.set("note", "Not verified: no secret was provided. The header and payload were only decoded - anyone can read or forge them.");
  const verified = sig.get("verified");
  const notice =
    verified === true
      ? "Signature VERIFIED with the secret you provided."
      : verified === false
        ? "Signature check FAILED: the signature does not match this secret."
        : "Decoded only: this tool reads the header and payload. The signature has NOT been verified.";
  const claims = new PyDict();
  if (isDict(payload)) {
    for (const k of ["iat", "nbf", "exp"]) {
      const t = ts(payload.get(k));
      if (t) claims.set(k, t);
    }
    if (o.bool("checkTime", true)) {
      const now = Date.now() / 1000;
      if (claims.has("exp")) {
        const expired = now >= numOf(payload.get("exp")!)!;
        (claims.get("exp") as PyDict).set("expired", expired);
        if (expired) warnings.push("The token has expired (exp is in the past).");
      }
      if (claims.has("nbf")) {
        const active = now >= numOf(payload.get("nbf")!)!;
        (claims.get("nbf") as PyDict).set("active", active);
        if (!active) warnings.push("The token is not valid yet (nbf is in the future).");
      }
    }
  }
  const report = new PyDict([
    ["notice", notice],
    ["header", header],
    ["payload", payload],
    ["signature", sig],
    ["claims", claims],
    ["warnings", warnings],
  ]);
  return R(dumpJson(report) + "\n", "jwt-decoded.json", { verified: verified as boolean | null, algorithm: alg });
}

/** Signs a JSON payload with HS256 / HS384 / HS512 and returns the token. */
function signJwt(o: Opts, payloadText: string): TextOut {
  const payload = loadJson(payloadText, "payload");
  if (!isDict(payload)) throw E("INVALID_JSON", 'The payload must be a JSON object, for example {"sub": "123"}.');
  const secret = o.str("secret", null, true, null, 10_000) || "";
  const alg = o.choice("algorithm", Object.keys(HS), "HS256");
  const now = Math.floor(Date.now() / 1000);
  if (o.bool("issuedAt", true) && !payload.has("iat")) payload.set("iat", now);
  const mins = o.num("expiresInMinutes", null, 1, 60 * 24 * 3650);
  if (mins && !payload.has("exp")) payload.set("exp", now + Math.trunc(mins * 60));
  const header = new PyDict([
    ["alg", alg],
    ["typ", "JWT"],
  ] as [string, PyVal][]);
  const signing = b64u(utf8(dumpJson(header, null))) + "." + b64u(utf8(dumpJson(payload, null)));
  const sig = hmac(HS[alg], utf8(secret), utf8(signing));
  const meta: Record<string, string> = { algorithm: alg };
  if (secret.length < 32) meta.warning = "Secret is shorter than 32 characters - use a long random secret in real systems.";
  return R(signing + "." + b64u(sig) + "\n", "jwt.txt", meta);
}

function jwtGenerator(o: Opts): TextOut {
  return signJwt(o, textIn(o, "payload", true, undefined, "a JSON payload"));
}

// ------------------------------------------------------------------------------------------------- Unicode escapes
const hex = (n: number, w: number) => n.toString(16).toUpperCase().padStart(w, "0");
function escapeChar(cp: number, fmt: string): string {
  if (fmt === "es6") return `\\u{${hex(cp, 1)}}`;
  if (fmt === "python") return cp <= 0xffff ? `\\u${hex(cp, 4)}` : `\\U${hex(cp, 8)}`;
  if (fmt === "u+") return `U+${hex(cp, 4)}`;
  if (fmt === "html") return `&#x${hex(cp, 1)};`;
  if (cp > 0xffff) {
    const v = cp - 0x10000;
    return `\\u${hex(0xd800 + (v >> 10), 4)}\\u${hex(0xdc00 + (v & 0x3ff), 4)}`;
  }
  return `\\u${hex(cp, 4)}`;
}
const UNESC =
  /\\u\{([0-9A-Fa-f]{1,6})\}|\\U([0-9A-Fa-f]{8})|\\u([0-9A-Fa-f]{4})|\\x([0-9A-Fa-f]{2})|U\+([0-9A-Fa-f]{4,6})|&#[xX]([0-9A-Fa-f]{1,6});|&#(\d{1,7});/g;

function unicodeEscapeConverter(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some text");
  if (o.choice("direction", ["escape", "unescape"] as const, "escape") === "escape") {
    const fmt = o.choice("format", ["js", "es6", "python", "u+", "html"] as const, "js");
    const only = o.bool("onlyNonAscii", true);
    const res =
      fmt === "u+"
        ? cps(text)
            .filter((c) => !"\r\n".includes(c))
            .map((c) => `U+${hex(c.codePointAt(0)!, 4)}`)
            .join(" ")
        : cps(text)
            .map((ch) => {
              const cp = ch.codePointAt(0)!;
              return (only && cp >= 32 && cp < 127) || "\n\r\t".includes(ch) ? ch : escapeChar(cp, fmt);
            })
            .join("");
    return R(res + (res.endsWith("\n") ? "" : "\n"), "escaped.txt");
  }
  const s = text.replace(UNESC, (...g: (string | undefined)[]) => {
    const cp =
      g[7] !== undefined
        ? Number(g[7])
        : parseInt(
            g.slice(1, 7).find((x) => x)!,
            16,
          );
    if (cp > 0x10ffff) throw E("INVALID_ESCAPE", `Code point ${"0X" + cp.toString(16).toUpperCase()} is beyond U+10FFFF.`);
    return cp <= 0xffff ? String.fromCharCode(cp) : String.fromCodePoint(cp);
  });
  if (/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(s)) {
    throw E("INVALID_ESCAPE", "The text has a lone surrogate (\\uD800-\\uDFFF without its partner).");
  }
  return R(s, "unescaped.txt");
}

// ------------------------------------------------------------------------------------------------- hex / binary
const HEX_SEPS: Record<string, string> = { space: " ", none: "", colon: ":", comma: "," };

function hexTextConverter(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some text or hex");
  if (o.choice("direction", ["text-to-hex", "hex-to-text"] as const, "text-to-hex") === "text-to-hex") {
    const raw = utf8(text);
    const up = o.bool("uppercase", false);
    const digits = Array.from(raw, (b) => (up ? b.toString(16).toUpperCase() : b.toString(16)).padStart(2, "0"));
    const sep = o.choice("separator", ["space", "none", "colon", "comma", "0x"] as const, "space");
    return R((sep === "0x" ? digits.map((d) => "0x" + d).join(" ") : digits.join(HEX_SEPS[sep])) + "\n", "hex.txt", { bytes: raw.length });
  }
  const cleaned = text.replace(/0[xX]|\\x|[\s:,;\-]/g, "");
  if (!cleaned || !/^[0-9A-Fa-f]+$/.test(cleaned))
    throw E("INVALID_HEX", "This is not valid hex: use only 0-9 and A-F (spaces, colons, commas and 0x are fine).");
  if (cleaned.length % 2) throw E("INVALID_HEX", "The hex has an odd number of digits - every byte needs two.");
  const bytes = Uint8Array.from(cleaned.match(/../g)!.map((h) => parseInt(h, 16)));
  try {
    return R(decodeUtf8(bytes), "text.txt", { bytes: bytes.length });
  } catch {
    throw E("NOT_TEXT", "These bytes are not valid UTF-8 text.");
  }
}

function binaryTextConverter(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some text or binary");
  if (o.choice("direction", ["text-to-binary", "binary-to-text"] as const, "text-to-binary") === "text-to-binary") {
    const raw = utf8(text);
    const sep = o.choice("separator", ["space", "none"] as const, "space") === "space" ? " " : "";
    return R(Array.from(raw, (b) => b.toString(2).padStart(8, "0")).join(sep) + "\n", "binary.txt", { bytes: raw.length });
  }
  const cleaned = text.replace(/\s+/g, "");
  if (!cleaned || !/^[01]+$/.test(cleaned))
    throw E("INVALID_BINARY", "This is not valid binary: use only 0 and 1 (spaces between bytes are fine).");
  if (cleaned.length % 8)
    throw E("INVALID_BINARY", `The binary has ${cleaned.length} digits - it must be a multiple of 8 (one byte = 8 bits).`);
  const raw = Uint8Array.from(cleaned.match(/.{8}/g)!.map((x) => parseInt(x, 2)));
  try {
    return R(decodeUtf8(raw), "text.txt", { bytes: raw.length });
  } catch {
    throw E("NOT_TEXT", "These bytes are not valid UTF-8 text.");
  }
}

// ------------------------------------------------------------------------------------------------- JSON string escaping
/** Python `json.dumps(str, ensure_ascii=...)`. */
export function jsonStr(s: string, ascii: boolean): string {
  const base = JSON.stringify(s);
  if (!ascii) return base;
  return base.replace(/[\u007f-￿]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}

function jsonEscapeUnescape(o: Opts): TextOut {
  const text = textIn(o, "input", true, undefined, "some text");
  if (o.choice("direction", ["escape", "unescape"] as const, "escape") === "escape") {
    let s = jsonStr(text, o.bool("asciiOnly", false));
    if (!o.bool("wrapQuotes", false)) s = s.slice(1, -1);
    return R(s + "\n", "escaped.txt");
  }
  let s = text.replace(/^[\r\n]+|[\r\n]+$/g, "");
  s = s.replace(/\r\n/g, "\\n").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t");
  if (!(s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"')) s = '"' + s + '"';
  let v: PyVal;
  try {
    v = loads(s);
  } catch (e) {
    if (e instanceof JsonError)
      throw E(
        "INVALID_ESCAPE",
        `Could not unescape: ${e.msg} (position ${cpLen(s.slice(0, e.pos))}). Quotes inside the text must be written as \\".`,
      );
    throw e;
  }
  return R(typeof v === "string" ? v : pyDumps(v), "unescaped.txt");
}

export const ENCODING_TOOLS: Record<string, (o: Opts) => TextOut> = {
  "base64-encoder": base64Encoder,
  "base64-decoder": base64Decoder,
  "url-encoder": urlEncoder,
  "url-decoder": urlDecoder,
  "html-entity-encoder": htmlEntityEncoder,
  "html-entity-decoder": htmlEntityDecoder,
  "jwt-decoder": jwtDecoder,
  "jwt-generator": jwtGenerator,
  "unicode-escape-converter": unicodeEscapeConverter,
  "hex-text-converter": hexTextConverter,
  "binary-text-converter": binaryTextConverter,
  "json-escape-unescape": jsonEscapeUnescape,
};
