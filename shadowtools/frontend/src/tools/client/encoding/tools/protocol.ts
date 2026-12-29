/* API, network and protocol encoding tools: HTTP Basic, Authorization parsing, content/transfer encodings and chunked bodies, plus the JWT, MIME, binary-format and ASN.1 families. */
import { LIMITS, concat, fromHex, toHex, utf8, utf8Strict, checkBytes } from "../core/bytes";
import { decodeBase, encodeBase } from "../core/base-codecs";
import { fail, pick, type Pair } from "../core/errors";
import { parseBytes, formatBytes, type ByteFormat } from "../core/io";
import { area, bool, num, sel, textOut, textTool, type EncTool } from "../core/spec";
import { ASN1_TOOLS } from "./asn1";
import { BINFMT_TOOLS } from "./binfmt";
import { MIME_TOOLS } from "./mime";

const E_HTTP: Pair = ["Invalid HTTP data: {detail}.", "ទិន្នន័យ HTTP មិនត្រឹមត្រូវ៖ {detail}។"];
const TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

// ---- Basic -------------------------------------------------------------------------------------------------------------
function basicTool(): EncTool {
  return textTool(
    {
      nameKh: "HTTP Basic Authentication អ៊ិនកូដ / ឌីកូដ",
      desc: [
        "Builds the Authorization: Basic header from user:password (RFC 7617) or decodes one back, with UTF-8 or ISO-8859-1 charset and warnings about credential exposure.",
        "បង្កើតបឋមកថា Authorization: Basic ពី user:password (RFC 7617) ឬឌីកូដត្រឡប់មកវិញ ជាមួយ UTF-8 ឬ ISO-8859-1 និងការព្រមានអំពីការលេចធ្លាយព័ត៌មានសម្ងាត់។",
      ],
      use: [
        "Use this for a Basic credential string; use the Authorization Header Parser when the scheme is unknown (Bearer, Digest, AWS4 ...).",
        "ប្រើសម្រាប់ព័ត៌មានសម្ងាត់ Basic។ ប្រើឧបករណ៍ញែកបឋមកថា Authorization នៅពេលមិនស្គាល់ scheme។",
      ],
      options: [
        sel("mode", ["encode", "decode"], "encode"),
        sel("charset", ["utf-8", "iso-8859-1"], "utf-8", [
          "Character set of the user:password text before Base64 (RFC 7617 charset parameter).",
          "សំណុំតួអក្សរនៃអត្ថបទ user:password មុន Base64។",
        ]),
        sel("output", ["header", "value", "curl"], "header", [
          "What to produce when encoding: the full header line, only the Base64 value, or a curl command.",
          "អ្វីដែលត្រូវបង្កើតពេលអ៊ិនកូដ៖ បន្ទាត់បឋមកថា តម្លៃ Base64 ឬពាក្យបញ្ជា curl។",
        ]),
      ],
      samples: [{ input: "Aladdin:open sesame" }, { input: "QWxhZGRpbjpvcGVuIHNlc2FtZQ==", options: { mode: "decode" } }],
      limits: [
        "Basic authentication sends the secret in reversible form: use it over HTTPS only. The decoded password is never shown in the stats.",
        "Basic ផ្ញើពាក្យសម្ងាត់ក្នុងទម្រង់បញ្ច្រាសបាន៖ ប្រើតែលើ HTTPS។",
      ],
    },
    (text, o) => {
      const latin = o.choice("charset", ["utf-8", "iso-8859-1"] as const, "utf-8") === "iso-8859-1";
      const warn = pick([
        "Basic credentials are only encoded, not encrypted: send them over HTTPS only.",
        "Basic គ្រាន់តែអ៊ិនកូដ មិនមែនអ៊ិនគ្រីបទេ៖ ផ្ញើតែលើ HTTPS។",
      ]);
      if (o.choice("mode", ["encode", "decode"] as const, "encode") === "encode") {
        const line = text.replace(/\r?\n[\s\S]*$/, "");
        const i = line.indexOf(":");
        if (i < 0) fail("NO_COLON", E_HTTP, { detail: "enter credentials as user:password (the user name must not contain a colon)" });
        let bytes: Uint8Array;
        if (latin) {
          if (/[^\u0000-\u00ff]/.test(line))
            fail("NOT_LATIN1", E_HTTP, { detail: "the credentials contain characters outside ISO-8859-1; use utf-8" });
          bytes = Uint8Array.from(line, (c) => c.charCodeAt(0));
        } else bytes = utf8(line);
        if (/[\u0000-\u001f\u007f]/.test(line)) fail("CTRL_CHAR", E_HTTP, { detail: "control characters are not allowed in credentials" });
        const b64 = encodeBase("base64", bytes);
        const out = {
          header: `Authorization: Basic ${b64}`,
          value: b64,
          curl: `curl -H 'Authorization: Basic ${b64}' https://example.com/`,
        }[o.choice("output", ["header", "value", "curl"] as const, "header")];
        return textOut(out, "basic-auth.txt", {
          usernameLength: [...line.slice(0, i)].length,
          passwordLength: [...line.slice(i + 1)].length,
          charset: latin ? "iso-8859-1" : "utf-8",
          warning: warn,
        });
      }
      const value = text
        .trim()
        .replace(/^authorization\s*:\s*/i, "")
        .replace(/^basic\s+/i, "")
        .replace(/\s+/g, "");
      if (!value) fail("EMPTY_INPUT", E_HTTP, { detail: "no Base64 value found" });
      const bytes = decodeBase("base64", value, { strict: false });
      let cred: string;
      let used = latin ? "iso-8859-1" : "utf-8";
      if (latin) cred = String.fromCharCode(...bytes);
      else {
        try {
          cred = utf8Strict(bytes);
        } catch {
          cred = String.fromCharCode(...bytes);
          used = "iso-8859-1 (the bytes are not valid UTF-8)";
        }
      }
      const i = cred.indexOf(":");
      if (i < 0) fail("NO_COLON", E_HTTP, { detail: "the decoded text has no colon, so it is not user:password" });
      return textOut(cred, "basic-auth-decoded.txt", {
        username: cred.slice(0, i),
        passwordLength: [...cred.slice(i + 1)].length,
        charset: used,
        emptyPassword: i === cred.length - 1,
        warning: warn,
      });
    },
  );
}

// ---- Authorization header parser ---------------------------------------------------------------------------------------
interface Cred {
  scheme: string;
  token68: string | null;
  params: { name: string; value: string }[];
}

export function parseCredentials(line: string): Cred {
  const m = /^\s*([A-Za-z0-9!#$%&'*+.^_`|~-]+)(?:[ \t]+([\s\S]*))?$/.exec(line.trim());
  if (!m) return fail("BAD_AUTH", E_HTTP, { detail: "the header must start with an auth scheme such as Basic or Bearer" });
  const rest = (m[2] ?? "").trim();
  if (!rest) return { scheme: m[1], token68: null, params: [] };
  if (/^[A-Za-z0-9\-._~+/]+=*$/.test(rest)) return { scheme: m[1], token68: rest, params: [] };
  const params: { name: string; value: string }[] = [];
  let i = 0;
  const ws = () => {
    while (i < rest.length && /[ \t,]/.test(rest[i])) i++;
  };
  for (ws(); i < rest.length; ws()) {
    const n = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+/.exec(rest.slice(i));
    if (!n) return fail("BAD_AUTH", E_HTTP, { detail: `unexpected character ${JSON.stringify(rest[i])} at position ${i + 1}` });
    i += n[0].length;
    while (rest[i] === " " || rest[i] === "\t") i++;
    if (rest[i] !== "=") return fail("BAD_AUTH", E_HTTP, { detail: `parameter "${n[0]}" has no "="` });
    i++;
    while (rest[i] === " " || rest[i] === "\t") i++;
    let v = "";
    if (rest[i] === '"') {
      i++;
      for (;;) {
        if (i >= rest.length) return fail("BAD_AUTH", E_HTTP, { detail: `unterminated quoted string for "${n[0]}"` });
        const c = rest[i++];
        if (c === '"') break;
        if (c === "\\") {
          if (i >= rest.length) return fail("BAD_AUTH", E_HTTP, { detail: "dangling backslash in a quoted string" });
          v += rest[i++];
        } else v += c;
      }
    } else {
      const t = /^[^\s,]*/.exec(rest.slice(i))![0];
      i += t.length;
      v = t;
    }
    params.push({ name: n[0], value: v });
    if (params.length > 200) return fail("BAD_AUTH", E_HTTP, { detail: "more than 200 parameters" });
  }
  return { scheme: m[1], token68: null, params };
}

function authReport(raw: string) {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) fail("BAD_AUTH", E_HTTP, { detail: "enter an Authorization header" });
  if (lines.length > 1) fail("BAD_AUTH", E_HTTP, { detail: "enter one Authorization header per run" });
  const header = lines[0].match(/^(proxy-)?authorization\s*:\s*/i);
  const c = parseCredentials(header ? lines[0].slice(header[0].length) : lines[0]);
  const scheme = c.scheme.toLowerCase();
  const warnings: string[] = [];
  const get = (n: string) => c.params.find((p) => p.name.toLowerCase() === n)?.value;
  const info: Record<string, unknown> = {};
  const names = new Set<string>();
  for (const p of c.params) {
    if (names.has(p.name.toLowerCase())) warnings.push(`Duplicate parameter "${p.name}"`);
    names.add(p.name.toLowerCase());
  }
  if (scheme === "basic") {
    if (!c.token68) warnings.push("Basic needs a Base64 token");
    else {
      try {
        const b = decodeBase("base64", c.token68, { strict: false });
        const t = utf8Strict(b);
        info.username = t.includes(":") ? t.slice(0, t.indexOf(":")) : t;
        info.passwordLength = t.includes(":") ? [...t.slice(t.indexOf(":") + 1)].length : 0;
        if (!t.includes(":")) warnings.push("The decoded value has no colon");
      } catch {
        warnings.push("The token is not valid Base64 UTF-8");
      }
      warnings.push("Basic sends reversible credentials: HTTPS only");
    }
  } else if (scheme === "bearer") {
    const tok = c.token68 ?? "";
    info.tokenLength = tok.length;
    info.looksLikeJwt = /^[\w-]+\.[\w-]+\.[\w-]*$/.test(tok);
    if (!tok) warnings.push("Bearer needs a token");
    if (info.looksLikeJwt) warnings.push("The token looks like a JWT: decode it with the JWT tool (decoding does not verify it)");
  } else if (scheme === "digest") {
    for (const need of ["username", "realm", "nonce", "uri", "response"])
      if (get(need) === undefined) warnings.push(`Digest is missing "${need}"`);
    if (get("qop") && (get("nc") === undefined || get("cnonce") === undefined))
      warnings.push('With qop the client must send "nc" and "cnonce"');
    if (get("nc") && !/^[0-9a-fA-F]{8}$/.test(get("nc")!)) warnings.push("nc must be 8 hex digits");
    const alg = (get("algorithm") ?? "MD5").toUpperCase();
    info.algorithm = alg;
    if (alg === "MD5" || alg === "MD5-SESS") warnings.push("MD5 digest authentication is weak (RFC 7616 prefers SHA-256)");
    if (!get("qop")) warnings.push("No qop: legacy RFC 2069 digest without client nonce");
  } else if (scheme === "negotiate" || scheme === "ntlm") {
    if (c.token68) {
      const b = decodeBase("base64", c.token68, { strict: false });
      info.tokenBytes = b.length;
      info.mechanism =
        b.length > 7 && String.fromCharCode(...b.subarray(0, 7)) === "NTLMSSP"
          ? `NTLM message type ${b[8]}`
          : b[0] === 0x60
            ? "SPNEGO/Kerberos (GSS-API ASN.1)"
            : b[0] === 0xa1 || b[0] === 0xa0
              ? "SPNEGO continuation"
              : "unknown";
    }
  } else if (scheme.startsWith("aws4-")) {
    const cred = get("credential");
    const parts = cred?.split("/") ?? [];
    info.accessKeyId = parts[0] ?? "";
    info.scope = parts.slice(1).join("/");
    info.signedHeaders = get("signedheaders")?.split(";") ?? [];
    info.signatureHex = (get("signature") ?? "").length === 64 ? "64 hex digits (SHA-256 HMAC)" : (get("signature") ?? "");
    for (const need of ["credential", "signedheaders", "signature"])
      if (get(need) === undefined) warnings.push(`AWS4 is missing "${need}"`);
    if (parts.length !== 5 || parts[4] !== "aws4_request") warnings.push("Credential should be AccessKey/date/region/service/aws4_request");
    if (!info.signedHeaders || !(info.signedHeaders as string[]).includes("host")) warnings.push("host should be among the signed headers");
  } else if (scheme === "oauth") {
    const dec = (v: string) => {
      try {
        return decodeURIComponent(v);
      } catch {
        return v;
      }
    };
    for (const k of ["oauth_consumer_key", "oauth_signature_method", "oauth_timestamp", "oauth_nonce", "oauth_signature"])
      if (get(k) === undefined) warnings.push(`OAuth 1.0 is missing ${k}`);
    info.signatureMethod = get("oauth_signature_method") ?? "";
    info.timestamp =
      get("oauth_timestamp") && /^\d+$/.test(get("oauth_timestamp")!) ? new Date(Number(get("oauth_timestamp")) * 1000).toISOString() : "";
    info.decodedSignature = dec(get("oauth_signature") ?? "");
    if ((get("oauth_signature_method") ?? "").toUpperCase() === "PLAINTEXT")
      warnings.push("PLAINTEXT signatures offer no protection without TLS");
    if ((get("oauth_signature_method") ?? "").toUpperCase() === "HMAC-SHA1")
      warnings.push("HMAC-SHA1 is legacy; prefer HMAC-SHA256 or RSA-SHA256 where supported");
  } else if (scheme === "hawk") {
    for (const k of ["id", "ts", "nonce", "mac"]) if (get(k) === undefined) warnings.push(`Hawk is missing "${k}"`);
    info.timestamp = get("ts") && /^\d+$/.test(get("ts")!) ? new Date(Number(get("ts")) * 1000).toISOString() : "";
  } else warnings.push(`Unknown scheme "${c.scheme}": parsed generically per RFC 9110`);
  return {
    scheme: c.scheme,
    format: c.token68 ? "token68" : c.params.length ? "auth-params" : "scheme only",
    header: header ? (header[1] ? "Proxy-Authorization" : "Authorization") : "(none given)",
    token68: c.token68 && scheme === "basic" ? `${c.token68.slice(0, 4)}… (${c.token68.length} chars)` : (c.token68 ?? ""),
    ...info,
    warnings,
    params: c.params.map((p) => ({
      name: p.name,
      value:
        /^(response|signature|oauth_signature|mac|cnonce)$/i.test(p.name) || p.value.length < 120 ? p.value : `${p.value.slice(0, 120)}…`,
    })),
  };
}

// ---- Content-Encoding --------------------------------------------------------------------------------------------------
const CODINGS: Record<string, string> = {
  gzip: "GZIP (RFC 1952): DEFLATE with a CRC-32 trailer",
  "x-gzip": "Alias of gzip",
  deflate: "zlib format (RFC 1950) wrapping DEFLATE; some old servers send raw DEFLATE",
  br: "Brotli (RFC 7932)",
  zstd: "Zstandard (RFC 8878)",
  compress: "Unix compress (LZW), obsolete",
  "x-compress": "Alias of compress",
  identity: "No transformation (valid in Accept-Encoding only)",
  dcb: "Dictionary-compressed Brotli (RFC 9842)",
  dcz: "Dictionary-compressed Zstandard (RFC 9842)",
  aes128gcm: "Encrypted content coding (RFC 8188)",
  "*": "Any coding not listed",
};

function contentEncoding(text: string, o: { choice: <T extends string>(n: string, c: readonly T[], d: T) => T }) {
  let kind = o.choice("header", ["auto", "content-encoding", "accept-encoding"] as const, "auto");
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const values: string[] = [];
  for (const l of lines) {
    const m = /^(content-encoding|accept-encoding)\s*:\s*(.*)$/i.exec(l);
    if (m) {
      if (kind === "auto") kind = m[1].toLowerCase() as typeof kind;
      values.push(m[2]);
    } else values.push(l);
  }
  if (kind === "auto") kind = "content-encoding";
  const warnings: string[] = [];
  const items = values
    .join(",")
    .split(",")
    .map((s) => s.trim())
    .filter((s, i, a) => s || (i < a.length - 1 && a.length > 1));
  if (!items.length || items.some((s) => !s)) fail("BAD_CODING", E_HTTP, { detail: "empty list element" });
  if (items.length > 50) fail("BAD_CODING", E_HTTP, { detail: "more than 50 codings" });
  const rows = items.map((raw, i) => {
    const [tok, ...ps] = raw.split(";").map((s) => s.trim());
    const name = tok.toLowerCase();
    if (!TOKEN.test(tok) && tok !== "*") fail("BAD_CODING", E_HTTP, { detail: `"${tok}" is not a valid token` });
    let q: number | null = null;
    for (const p of ps) {
      const m = /^q\s*=\s*(.*)$/i.exec(p);
      if (!m) {
        warnings.push(`Unknown parameter "${p}" on ${name}`);
        continue;
      }
      if (kind === "content-encoding") warnings.push("Content-Encoding must not carry q-values");
      if (!/^(0(\.\d{0,3})?|1(\.0{0,3})?)$/.test(m[1]))
        fail("BAD_CODING", E_HTTP, { detail: `invalid q-value "${m[1]}" (0 to 1 with at most 3 decimals)` });
      q = Number(m[1]);
    }
    if (kind === "accept-encoding" && q === null) q = 1;
    return { position: i + 1, coding: name, known: name in CODINGS, quality: q, meaning: CODINGS[name] ?? "unknown coding", note: "" };
  });
  const seen = new Set<string>();
  for (const r of rows) {
    if (!r.known) {
      r.note = "unknown";
      warnings.push(`Unknown content coding "${r.coding}"`);
    }
    if (seen.has(r.coding)) warnings.push(`"${r.coding}" is listed twice`);
    seen.add(r.coding);
    if (kind === "content-encoding" && r.coding === "identity") warnings.push("identity must not appear in Content-Encoding (RFC 9110)");
    if (kind === "content-encoding" && r.coding === "*") warnings.push("* is only valid in Accept-Encoding");
  }
  if (kind === "content-encoding") {
    if (rows.length > 3)
      warnings.push(`${rows.length} stacked codings: unusual, and every layer is a decompression-bomb risk. Cap the output size`);
    const order = rows.map((r) => r.coding);
    return {
      header: "Content-Encoding",
      codings: rows.length,
      appliedOrder: order.join(" then "),
      decodeOrder: [...order].reverse().join(" then "),
      warnings,
      items: rows.map((r) => ({ ...r, decodeStep: rows.length - r.position + 1 })),
    };
  }
  const ranked = [...rows].sort((a, b) => (b.quality ?? 1) - (a.quality ?? 1) || a.position - b.position);
  const refused = rows.filter((r) => r.quality === 0).map((r) => r.coding);
  const ident = rows.find((r) => r.coding === "identity");
  const star = rows.find((r) => r.coding === "*");
  const identityOk = ident ? ident.quality !== 0 : star ? star.quality !== 0 : !refused.includes("identity");
  if (!identityOk) warnings.push("identity is refused: the server may answer 406 if it cannot compress");
  return {
    header: "Accept-Encoding",
    codings: rows.length,
    preference: ranked
      .filter((r) => r.quality !== 0)
      .map((r) => `${r.coding}${r.quality !== 1 ? ` (q=${r.quality})` : ""}`)
      .join(" > "),
    refused: refused.join(", "),
    identityAcceptable: identityOk,
    warnings,
    items: rows,
  };
}

// ---- Transfer-Encoding -------------------------------------------------------------------------------------------------
function transferEncoding(text: string, o: { choice: <T extends string>(n: string, c: readonly T[], d: T) => T }) {
  const msgKind = o.choice("message", ["request", "response"] as const, "request");
  const version = o.choice("httpVersion", ["1.1", "1.0"] as const, "1.1");
  const warnings: string[] = [];
  const risks: string[] = [];
  const hdrs: { name: string; value: string; raw: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    if (/^[ \t]/.test(raw) && hdrs.length) {
      warnings.push("Obsolete line folding (obs-fold): must be rejected or replaced with spaces (RFC 9112 5.2); a classic desync trick");
      hdrs[hdrs.length - 1].value += ` ${raw.trim()}`;
      continue;
    }
    if (/^(GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH|CONNECT|TRACE)\s|^HTTP\//.test(raw)) continue;
    const i = raw.indexOf(":");
    if (i < 1) {
      warnings.push(`Line without a colon ignored: ${JSON.stringify(raw.slice(0, 40))}`);
      continue;
    }
    const name = raw.slice(0, i);
    if (/[ \t]$/.test(name))
      risks.push(
        `Whitespace before the colon in "${name.trim()} :" must be rejected (RFC 9112 5.1): some servers accept it and others do not, which enables request smuggling`,
      );
    if (/[\u0000-\u0020\u007f]/.test(name.trim())) risks.push(`Control or space character inside the header name ${JSON.stringify(name)}`);
    hdrs.push({ name: name.trim().toLowerCase(), value: raw.slice(i + 1).trim(), raw });
  }
  const te = hdrs.filter((h) => h.name === "transfer-encoding");
  const cl = hdrs.filter((h) => h.name === "content-length");
  const codings = te.flatMap((h) =>
    h.value
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  if (te.length > 1)
    risks.push(
      "Multiple Transfer-Encoding headers: they must be treated as one combined list, but implementations disagree (smuggling vector)",
    );
  for (const h of te)
    if (/[\u000b\u000c\u00a0]|^\s*,|,\s*,/.test(h.value) || /chunked\s*[;"]|[a-z]chunked|chunked[a-z]/.test(h.value.toLowerCase()))
      risks.push(`Obfuscated Transfer-Encoding value ${JSON.stringify(h.value)}: parsers differ on whether it means chunked`);
  const idx = codings.indexOf("chunked");
  const known = ["chunked", "gzip", "deflate", "compress", "x-gzip", "x-compress", "identity", "br", "zstd"];
  for (const c of codings) if (!known.includes(c) && !/[a-z]chunked|chunked[a-z]/.test(c)) warnings.push(`Unknown transfer coding "${c}"`);
  if (codings.includes("identity")) warnings.push('"identity" was removed from Transfer-Encoding (RFC 7230 deprecated it)');
  if (idx >= 0 && codings.filter((c) => c === "chunked").length > 1) risks.push("chunked is applied more than once, which is invalid");
  let framing = "no body (Content-Length 0 or none)";
  if (te.length) {
    if (version === "1.0")
      warnings.push("Transfer-Encoding is not defined for HTTP/1.0: a 1.0 recipient must ignore it, a 1.1 front end may not (desync risk)");
    if (idx >= 0 && idx !== codings.length - 1) {
      if (msgKind === "request")
        risks.push("chunked is not the final coding in a request: the server MUST respond 400 and close (RFC 9112 6.3)");
      else warnings.push("chunked is not final in a response: the body is delimited by closing the connection instead");
      framing = msgKind === "request" ? "invalid (400)" : "until connection close";
    } else if (idx < 0) {
      if (msgKind === "request")
        risks.push("A request with Transfer-Encoding but no final chunked has an undeterminable length: the server MUST respond 400");
      framing = msgKind === "request" ? "invalid (400)" : "until connection close";
    } else framing = "chunked";
  } else if (cl.length) framing = "Content-Length";
  const lens = cl.flatMap((h) => h.value.split(",").map((s) => s.trim()));
  if (lens.some((v) => !/^\d+$/.test(v))) risks.push("Content-Length is not a plain list of digits: reject the message");
  if (new Set(lens).size > 1) risks.push("Conflicting Content-Length values: reject the message (RFC 9110 8.6)");
  if (cl.length > 1) warnings.push("Content-Length appears more than once");
  if (te.length && cl.length) {
    risks.push(
      "Both Transfer-Encoding and Content-Length: the message may be a smuggling attempt (CL.TE / TE.CL). A recipient must let Transfer-Encoding win and should treat it as an error, or close the connection",
    );
    framing = `${framing} (Transfer-Encoding overrides Content-Length)`;
  }
  const trailerH = hdrs.filter((h) => h.name === "trailer");
  const tH = hdrs.filter((h) => h.name === "te");
  const forbidden = [
    "content-length",
    "transfer-encoding",
    "host",
    "content-encoding",
    "content-type",
    "content-range",
    "trailer",
    "authorization",
    "set-cookie",
    "cache-control",
  ];
  for (const h of trailerH)
    for (const f of h.value.split(",").map((s) => s.trim().toLowerCase()))
      if (forbidden.includes(f)) warnings.push(`Trailer lists "${f}": it must not be sent in a trailer section (RFC 9110 6.5.1)`);
  if (trailerH.length && idx < 0 && te.length) warnings.push("Trailer declared but the message is not chunked");
  if (tH.length) {
    const tv = tH.map((h) => h.value.toLowerCase()).join(",");
    if (!/\btrailers\b/.test(tv) && !/\bchunked\b/.test(tv)) warnings.push("TE header does not advertise trailers or a transfer coding");
    if (!hdrs.some((h) => h.name === "connection" && /\bte\b/i.test(h.value)))
      warnings.push('A TE header must be listed in the Connection header ("Connection: TE") or intermediaries may drop it');
  }
  return {
    message: msgKind,
    httpVersion: version,
    framing,
    transferCodings: codings.join(", "),
    chunkedIsFinal: idx >= 0 && idx === codings.length - 1,
    contentLength: lens.join(", "),
    smugglingRisk: risks.length > 0,
    risks,
    warnings,
    headers: hdrs.map((h) => ({ name: h.name, value: h.value })),
  };
}

// ---- Chunked -----------------------------------------------------------------------------------------------------------
const FORBIDDEN_TRAILERS = new Set([
  "content-length",
  "transfer-encoding",
  "host",
  "content-encoding",
  "content-type",
  "content-range",
  "trailer",
]);

function chunkedDecode(data: Uint8Array, strict: boolean) {
  let p = 0;
  const chunks: { size: number; extension: string }[] = [];
  const body: Uint8Array[] = [];
  let total = 0;
  const bad = (d: string): never => fail("BAD_CHUNKED", E_HTTP, { detail: `${d} (byte ${p})` });
  const line = (): string => {
    let q = p;
    while (q < data.length && data[q] !== 10) q++;
    if (q >= data.length) bad("missing line ending (truncated body)");
    const crlf = q > p && data[q - 1] === 13;
    if (!crlf && strict) bad("a bare LF is not allowed: lines must end in CRLF");
    const s = String.fromCharCode(...data.subarray(p, crlf ? q - 1 : q));
    p = q + 1;
    return s;
  };
  for (;;) {
    const l = line();
    const m =
      /^([0-9a-fA-F]+)((?:[ \t]*;[ \t]*[!#$%&'*+.^_`|~0-9A-Za-z-]+(?:=(?:[!#$%&'*+.^_`|~0-9A-Za-z-]+|"(?:[^"\\]|\\.)*"))?)*)[ \t]*$/.exec(
        l,
      );
    if (!m) bad(`invalid chunk-size line ${JSON.stringify(l.slice(0, 40))}`);
    if (m![1].length > 12) bad("chunk size has more than 12 hex digits");
    const size = parseInt(m![1], 16);
    if (m![1].replace(/^0+/, "").length > 8 && size > LIMITS.outputBytes) bad("chunk size is larger than 32 MiB");
    if (size === 0) break;
    if (size > data.length - p) bad(`chunk of ${size} bytes is longer than the remaining ${data.length - p} bytes`);
    total += size;
    if (total > LIMITS.outputBytes) bad("decoded body would exceed 32 MiB");
    body.push(data.subarray(p, p + size));
    p += size;
    if (data[p] === 13 && data[p + 1] === 10) p += 2;
    else if (!strict && data[p] === 10) p += 1;
    else bad("chunk data is not followed by CRLF");
    chunks.push({ size, extension: m![2].trim() });
    if (chunks.length > 100_000) bad("more than 100000 chunks");
  }
  const trailers: { name: string; value: string }[] = [];
  const warnings: string[] = [];
  for (;;) {
    if (p >= data.length) {
      if (strict) bad("missing the final empty line after the last chunk");
      break;
    }
    const l = line();
    if (l === "") break;
    const i = l.indexOf(":");
    if (i < 1 || !TOKEN.test(l.slice(0, i))) bad(`invalid trailer field ${JSON.stringify(l.slice(0, 40))}`);
    const name = l.slice(0, i).toLowerCase();
    if (FORBIDDEN_TRAILERS.has(name)) warnings.push(`Trailer "${name}" is not allowed in a trailer section`);
    trailers.push({ name: l.slice(0, i), value: l.slice(i + 1).trim() });
    if (trailers.length > 1000) bad("more than 1000 trailers");
  }
  if (p < data.length) warnings.push(`${data.length - p} extra bytes after the final chunk (pipelined data or a smuggled message)`);
  return { body: concat(...body), chunks, trailers, warnings };
}

function chunkedEncode(data: Uint8Array, size: number, trailers: string): Uint8Array {
  const parts: Uint8Array[] = [];
  for (let i = 0; i < data.length; i += size) {
    const c = data.subarray(i, i + size);
    parts.push(utf8(`${c.length.toString(16)}\r\n`), c, utf8("\r\n"));
  }
  parts.push(utf8("0\r\n"));
  for (const l of trailers
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)) {
    const i = l.indexOf(":");
    if (i < 1 || !TOKEN.test(l.slice(0, i)) || /[\r\n\0]/.test(l))
      fail("BAD_TRAILER", E_HTTP, { detail: `invalid trailer ${JSON.stringify(l.slice(0, 40))} (use Name: value)` });
    if (FORBIDDEN_TRAILERS.has(l.slice(0, i).toLowerCase()))
      fail("BAD_TRAILER", E_HTTP, { detail: `${l.slice(0, i)} must not be sent as a trailer` });
    parts.push(utf8(`${l.slice(0, i)}: ${l.slice(i + 1).trim()}\r\n`));
  }
  parts.push(utf8("\r\n"));
  return concat(...parts);
}

const IN_FORMATS = ["utf8", "hex", "base64"] as const;

function chunkedTool(): EncTool {
  return textTool(
    {
      nameKh: "HTTP Chunked Transfer អ៊ិនកូដ / ឌីកូដ",
      desc: [
        "Encodes a body into HTTP/1.1 chunked transfer coding (hex sizes, CRLF, optional trailers) or decodes one, reporting chunk sizes, extensions and trailers with strict CRLF checking.",
        "អ៊ិនកូដតួសារជា chunked transfer coding របស់ HTTP/1.1 ឬឌីកូដវាវិញ ដោយរាយការណ៍ទំហំ chunk, extensions និង trailers។",
      ],
      use: [
        "Use this to build or debug a chunked body; use the Transfer-Encoding Inspector for the headers that announce it.",
        "ប្រើដើម្បីបង្កើត ឬកែបញ្ហាតួសារ chunked។ ប្រើឧបករណ៍ត្រួតពិនិត្យ Transfer-Encoding សម្រាប់បឋមកថា។",
      ],
      options: [
        sel("mode", ["encode", "decode"], "encode"),
        sel("inputFormat", [...IN_FORMATS], "utf8", [
          "How the input is written: text, hex bytes or Base64.",
          "របៀបសរសេរទិន្នន័យចូល៖ អត្ថបទ បៃ hex ឬ Base64។",
        ]),
        sel("outputFormat", [...IN_FORMATS], "utf8", [
          "How the result is written. Use hex or base64 for binary bodies.",
          "របៀបសរសេរលទ្ធផល។ ប្រើ hex ឬ base64 សម្រាប់តួសារគោលពីរ។",
        ]),
        num("chunkSize", 16, 1, 1048576, ["Largest chunk in bytes when encoding.", "ទំហំ chunk ធំបំផុតជាបៃពេលអ៊ិនកូដ។"]),
        area("trailers", false, [
          "Trailer fields to append when encoding, one Name: value per line.",
          "វាល trailer ដែលបន្ថែមពេលអ៊ិនកូដ មួយបន្ទាត់ក្នុងមួយ Name: value។",
        ]),
        bool("strict", true, [
          "Require CRLF line endings. Off accepts bare LF. Text input always has line breaks turned into CRLF first.",
          "តម្រូវ CRLF។ បិទ ទទួល LF ទទេ។ អត្ថបទបំប្លែងបន្ទាត់ជា CRLF មុន។",
        ]),
      ],
      samples: [
        { input: "Hello, chunked world!", options: { chunkSize: 8 } },
        { input: "5\nHello\n6\n World\n0\nX-Checksum: abc\n\n", options: { mode: "decode" } },
      ],
      limits: [
        "Bodies up to 32 MiB; chunk sizes up to 12 hex digits are parsed but capped by the output limit. Text input is normalised to CRLF; use hex or Base64 to keep exact bytes.",
        "តួសារដល់ 32 MiB។ អត្ថបទត្រូវបានបំប្លែងជា CRLF ប្រើ hex ឬ Base64 ដើម្បីរក្សាបៃពិតប្រាកដ។",
      ],
    },
    (text, o) => {
      const inF = o.choice("inputFormat", IN_FORMATS, "utf8");
      const outF = o.choice("outputFormat", IN_FORMATS, "utf8") as ByteFormat;
      const mode = o.choice("mode", ["encode", "decode"] as const, "encode");
      if (mode === "encode") {
        const data = parseBytes(text, inF);
        checkBytes(data.length);
        const out = chunkedEncode(data, o.int("chunkSize", 16, 1, 1048576), o.str("trailers") ?? "");
        const s =
          outF === "utf8"
            ? String.fromCharCode(...out.subarray(0, 0)) + new TextDecoder().decode(out)
            : formatBytes(out, outF, { sep: "none" });
        return textOut(s, "chunked.txt", {
          inputBytes: data.length,
          outputBytes: out.length,
          chunks: Math.ceil(data.length / o.int("chunkSize", 16, 1, 1048576)),
        });
      }
      let raw = parseBytes(inF === "utf8" ? text.replace(/\r?\n/g, "\r\n") : text, inF);
      if (inF === "utf8" && !text.includes("\n")) raw = utf8(text);
      const r = chunkedDecode(raw, o.bool("strict", true));
      const s = formatBytes(r.body, outF, { sep: "none" });
      return textOut(s, "unchunked.txt", {
        chunks: r.chunks.length,
        bodyBytes: r.body.length,
        trailers: r.trailers.map((t) => `${t.name}: ${t.value}`).join("; "),
        extensions: r.chunks.filter((c) => c.extension).length,
        warnings: r.warnings.join("; "),
      });
    },
  );
}

const UI_JSON = { inputLanguage: "text", outputLanguage: "json" } as const;

export const PROTOCOL_TOOLS: Record<string, EncTool> = {
  "http-basic-authentication-encoder-decoder": basicTool(),
  "http-authorization-header-parser": textTool(
    {
      nameKh: "ឧបករណ៍ញែកបឋមកថា HTTP Authorization",
      desc: [
        "Splits an Authorization header into scheme, token68 and parameters with RFC 9110 quoted-string unescaping, then explains Basic, Bearer, Digest, Negotiate, AWS4, OAuth 1.0 and Hawk credentials.",
        "ញែកបឋមកថា Authorization ជា scheme, token68 និងប៉ារ៉ាម៉ែត្រ ហើយពន្យល់ព័ត៌មាន Basic, Bearer, Digest, Negotiate, AWS4, OAuth 1.0 និង Hawk។",
      ],
      use: [
        "Use this to understand an unknown Authorization value; use the Basic tool to build or decode Basic credentials only.",
        "ប្រើដើម្បីយល់តម្លៃ Authorization ដែលមិនស្គាល់។ ប្រើឧបករណ៍ Basic សម្រាប់ព័ត៌មាន Basic តែប៉ុណ្ណោះ។",
      ],
      options: [],
      samples: [
        { input: "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.e30.abc" },
        {
          input:
            'Authorization: Digest username="Mufasa", realm="testrealm@host.com", nonce="dcd98b7102dd2f0e8b11d0f600bfb0c093", uri="/dir/index.html", qop=auth, nc=00000001, cnonce="0a4f113b", response="6629fae49393a05397450978507c4ef1", opaque="5ccc069c403ebaf9f0171e9517f40e41"',
        },
      ],
      limits: [
        "One header per run. Only parsing and sanity checks: no signature, digest or token is verified.",
        "មួយបឋមកថាក្នុងមួយដំណើរការ។ មិនមានការផ្ទៀងផ្ទាត់ហត្ថលេខា ឬ token ទេ។",
      ],
      ui: UI_JSON,
    },
    (text) => authReport(text),
  ),
  "http-content-encoding-inspector": textTool(
    {
      nameKh: "ឧបករណ៍ត្រួតពិនិត្យ HTTP Content-Encoding",
      desc: [
        "Parses Content-Encoding or Accept-Encoding lists (gzip, deflate, br, zstd, compress, identity) with the order to decode them, q-value ranking and warnings for unknown or stacked codings.",
        "ញែកបញ្ជី Content-Encoding ឬ Accept-Encoding ជាមួយលំដាប់ឌីកូដ ការតម្រៀប q-value និងការព្រមាន។",
      ],
      use: [
        "Use this for compression headers; use the Transfer-Encoding Inspector for hop-by-hop framing like chunked.",
        "ប្រើសម្រាប់បឋមកថាបង្ហាប់។ ប្រើ Transfer-Encoding Inspector សម្រាប់ chunked។",
      ],
      options: [
        sel("header", ["auto", "content-encoding", "accept-encoding"], "auto", [
          "Which header the list belongs to. Auto reads the name when the line starts with it.",
          "បឋមកថាណាដែលបញ្ជីជារបស់។ Auto អានឈ្មោះពីដើមបន្ទាត់។",
        ]),
      ],
      samples: [
        { input: "Content-Encoding: gzip, br" },
        { input: "gzip;q=0.8, br, identity;q=0, *;q=0.1", options: { header: "accept-encoding" } },
      ],
      limits: ["Inspects header text only; no body is decompressed here.", "ពិនិត្យតែអត្ថបទបឋមកថា មិនបង្ហាប់តួសារទេ។"],
      ui: UI_JSON,
    },
    (text, o) => contentEncoding(text, o),
  ),
  "http-transfer-encoding-inspector": textTool(
    {
      nameKh: "ឧបករណ៍ត្រួតពិនិត្យ HTTP Transfer-Encoding",
      desc: [
        "Checks Transfer-Encoding, Content-Length, TE and Trailer headers against RFC 9112 message framing rules and flags request-smuggling patterns such as CL.TE conflicts and obfuscated chunked.",
        "ពិនិត្យបឋមកថា Transfer-Encoding, Content-Length, TE និង Trailer តាមច្បាប់ RFC 9112 និងរកលំនាំ request smuggling។",
      ],
      use: [
        "Use this to audit raw header blocks for desync risk; use the Chunked tool to build or decode the body itself.",
        "ប្រើដើម្បីសវនកម្មបឋមកថាសម្រាប់ហានិភ័យ desync។ ប្រើ Chunked tool សម្រាប់តួសារ។",
      ],
      options: [
        sel("message", ["request", "response"], "request", [
          "Whether the headers belong to a request or a response (the rules differ).",
          "បឋមកថាជារបស់សំណើ ឬចម្លើយ (ច្បាប់ខុសគ្នា)។",
        ]),
        sel("httpVersion", ["1.1", "1.0"], "1.1", ["HTTP version of the message.", "កំណែ HTTP នៃសារ។"]),
      ],
      samples: [
        { input: "POST /upload HTTP/1.1\nHost: example.com\nTransfer-Encoding: chunked\nContent-Length: 12" },
        { input: "HTTP/1.1 200 OK\nTransfer-Encoding: gzip, chunked\nTrailer: Expires", options: { message: "response" } },
      ],
      limits: [
        "Static analysis of header text: it cannot see how your proxy or server actually parses them.",
        "ការវិភាគអត្ថបទបឋមកថា៖ មិនឃើញរបៀបដែលម៉ាស៊ីនមេញែកពិតប្រាកដទេ។",
      ],
      ui: UI_JSON,
    },
    (text, o) => transferEncoding(text, o),
  ),
  "http-chunked-transfer-encoder-decoder": chunkedTool(),
  ...MIME_TOOLS,
  ...BINFMT_TOOLS,
  ...ASN1_TOOLS,
};

// keep helpers reachable for tests
export { chunkedDecode, chunkedEncode, toHex, fromHex };
