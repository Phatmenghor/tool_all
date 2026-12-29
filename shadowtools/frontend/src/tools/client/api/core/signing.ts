/* Request-signing algorithms shared by the authentication and security tools: canonical-string HMAC signing, AWS Signature Version 4,
 * HTTP Message Signatures (RFC 9421) and HTTP Digest (RFC 7616). Pure functions, verified against published test vectors in the tests. */
import {
  b64,
  b64url,
  ctEqual,
  fromHex,
  hashBytes,
  hmacBytes,
  rfc3986,
  sha256Hex,
  toHex,
  utf8,
  b64decode,
  type Bytes,
  type HashName,
} from "./authlib";
import { fail } from "./spec";

// ------------------------------------------------------------------ canonical-string HMAC
export const CANON_PRESETS: Record<string, string> = {
  "method-path-timestamp-bodyhash": "{method}\n{path}\n{timestamp}\n{bodyhash}",
  "method-path-query-timestamp-nonce-bodyhash": "{method}\n{path}\n{query}\n{timestamp}\n{nonce}\n{bodyhash}",
  "timestamp-dot-body": "{timestamp}.{body}",
  "body-only": "{body}",
};
const PLACEHOLDERS = ["method", "path", "query", "timestamp", "nonce", "body", "bodyhash", "host", "keyid"];
export interface CanonVars {
  method: string;
  path: string;
  query: string;
  timestamp: string;
  nonce: string;
  body: string;
  host: string;
  keyid: string;
}
/** Query string with sorted, percent-encoded pairs (a stable canonical form). */
export function canonicalQuery(q: string): string {
  const s = q.replace(/^\?/, "");
  if (!s) return "";
  return s
    .split("&")
    .filter(Boolean)
    .map((kv) => {
      const i = kv.indexOf("=");
      const dec = (x: string) => {
        try {
          return decodeURIComponent(x.replace(/\+/g, " "));
        } catch {
          return x;
        }
      };
      return [rfc3986(dec(i < 0 ? kv : kv.slice(0, i))), rfc3986(dec(i < 0 ? "" : kv.slice(i + 1)))] as [string, string];
    })
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
}
export function renderCanonical(template: string, v: CanonVars): string {
  const vars: Record<string, string> = {
    ...v,
    query: canonicalQuery(v.query),
    bodyhash: sha256Hex(v.body),
    method: v.method.toUpperCase(),
  };
  return template.replace(/\\n/g, "\n").replace(/\{(\w+)\}/g, (_m, k: string) => {
    if (!PLACEHOLDERS.includes(k))
      return fail("BAD_TEMPLATE", ["Unknown placeholder {{name}}. Use: {list}.", "placeholder {{name}} មិនស្គាល់។ ប្រើ៖ {list}។"], {
        name: k,
        list: PLACEHOLDERS.map((p) => `{${p}}`).join(" "),
      });
    return vars[k];
  });
}
export type HmacAlg = "sha1" | "sha256" | "sha384" | "sha512";
export const HMAC_ALGS: readonly HmacAlg[] = ["sha256", "sha512", "sha384", "sha1"];
export const ENCODINGS = ["hex", "base64", "base64url"] as const;
export type SigEnc = (typeof ENCODINGS)[number];
export const encodeSig = (b: Bytes, e: SigEnc): string => (e === "hex" ? toHex(b) : e === "base64" ? b64(b) : b64url(b));
export function decodeSig(s: string, e: SigEnc): Bytes | null {
  const t = s.trim();
  if (e === "hex") return /^([0-9a-fA-F]{2})+$/.test(t) ? fromHex(t) : null;
  return b64decode(t);
}
export const hmacSign = (alg: HmacAlg, secret: string, message: string, enc: SigEnc): string =>
  encodeSig(hmacBytes(alg, utf8(secret), utf8(message)), enc);

// ------------------------------------------------------------------ AWS Signature Version 4
export interface SigV4In {
  method: string;
  url: string;
  region: string;
  service: string;
  accessKey: string;
  secretKey: string;
  sessionToken?: string;
  /** ISO 8601 basic format, e.g. 20150830T123600Z */
  amzDate: string;
  headers: [string, string][];
  body: string;
  /** Use the literal UNSIGNED-PAYLOAD instead of hashing the body. */
  unsignedPayload?: boolean;
}
const hmacRaw = (key: Bytes, msg: string): Bytes => hmacBytes("sha256", key, utf8(msg));
export function sigv4(i: SigV4In): {
  canonicalRequest: string;
  stringToSign: string;
  signature: string;
  authorization: string;
  signedHeaders: string;
  scope: string;
  headers: [string, string][];
} {
  if (!/^\d{8}T\d{6}Z$/.test(i.amzDate))
    fail("BAD_DATE", ["The date must look like 20150830T123600Z.", "កាលបរិច្ឆេទត្រូវមានទម្រង់ដូច 20150830T123600Z។"]);
  const u = new URL(i.url);
  const date = i.amzDate.slice(0, 8);
  const s3 = i.service === "s3";
  const payloadHash = i.unsignedPayload ? "UNSIGNED-PAYLOAD" : sha256Hex(i.body);
  const hdrs = new Map<string, string>();
  const put = (n: string, v: string) => hdrs.set(n.toLowerCase(), v.trim().replace(/\s+/g, " "));
  for (const [n, v] of i.headers) put(n, v);
  put("host", u.host);
  put("x-amz-date", i.amzDate);
  if (i.sessionToken) put("x-amz-security-token", i.sessionToken);
  if (s3) put("x-amz-content-sha256", payloadHash);
  const names = [...hdrs.keys()].sort();
  const canonicalHeaders = names.map((n) => `${n}:${hdrs.get(n)}\n`).join("");
  const signedHeaders = names.join(";");
  const path = u.pathname || "/";
  const canonicalUri = s3
    ? path
    : path
        .split("/")
        .map((seg) => rfc3986(seg))
        .join("/");
  const canonicalQ = canonicalQuery(u.search.replace(/^\?/, ""));
  const canonicalRequest = [i.method.toUpperCase(), canonicalUri, canonicalQ, canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const scope = `${date}/${i.region}/${i.service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", i.amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
  const kDate = hmacRaw(utf8("AWS4" + i.secretKey), date);
  const kRegion = hmacRaw(kDate, i.region);
  const kService = hmacRaw(kRegion, i.service);
  const kSigning = hmacRaw(kService, "aws4_request");
  const signature = toHex(hmacRaw(kSigning, stringToSign));
  const authorization = `AWS4-HMAC-SHA256 Credential=${i.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const sendHeaders: [string, string][] = [...hdrs.entries()].filter(([n]) => n !== "host");
  return { canonicalRequest, stringToSign, signature, authorization, signedHeaders, scope, headers: sendHeaders };
}

// ------------------------------------------------------------------ HTTP Message Signatures (RFC 9421)
export interface MsgSigIn {
  components: string[];
  method: string;
  url: string;
  headers: [string, string][];
  body: string;
  keyId: string;
  created: number;
  expires?: number;
  nonce?: string;
  alg?: string;
  label: string;
  /** Add a Content-Digest header (sha-256) when the covered components ask for it and the request has none. */
  digest?: boolean;
}
export const contentDigest = (body: string): string => `sha-256=:${b64(hashBytes("sha256", utf8(body)))}:`;
const sfString = (s: string): string => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
export function msgSigBase(i: MsgSigIn): { base: string; params: string; input: string; headers: [string, string][] } {
  const u = new URL(i.url);
  const headers = [...i.headers];
  const hv = (n: string): string | undefined => {
    const vals = headers.filter(([k]) => k.toLowerCase() === n).map(([, v]) => v.trim().replace(/\s+/g, " "));
    return vals.length ? vals.join(", ") : undefined;
  };
  if (i.components.includes("content-digest") && hv("content-digest") === undefined)
    headers.push(["Content-Digest", contentDigest(i.body)]);
  const lines: string[] = [];
  const ids: string[] = [];
  for (const raw of i.components) {
    const c = raw.trim();
    if (!c) continue;
    const qp = /^@query-param;name="([^"]+)"$/.exec(c);
    let id: string;
    let value: string | undefined;
    if (qp) {
      id = `"@query-param";name=${sfString(qp[1])}`;
      const v = u.searchParams.get(qp[1]);
      value = v === null ? undefined : encodeURIComponent(v);
    } else {
      const name = c.replace(/^"|"$/g, "").toLowerCase();
      id = sfString(name);
      switch (name) {
        case "@method":
          value = i.method.toUpperCase();
          break;
        case "@authority":
          value = u.host.toLowerCase();
          break;
        case "@scheme":
          value = u.protocol.replace(":", "");
          break;
        case "@path":
          value = u.pathname || "/";
          break;
        case "@query":
          value = u.search || "?";
          break;
        case "@target-uri":
          value = u.toString();
          break;
        case "@request-target":
          value = `${u.pathname || "/"}${u.search}`;
          break;
        default:
          if (name.startsWith("@"))
            fail("BAD_COMPONENT", ["Unsupported derived component {c}.", "មិនគាំទ្រ derived component {c}។"], { c: name });
          value = hv(name);
      }
    }
    if (value === undefined)
      fail("MISSING_COMPONENT", ["The covered component {c} is missing from the request.", "component {c} ដែលត្រូវគ្របដណ្តប់បាត់ពីសំណើ។"], {
        c: c,
      });
    lines.push(`${id}: ${value}`);
    ids.push(id);
  }
  if (!ids.length) fail("NO_COMPONENTS", ["List at least one covered component.", "សូមបញ្ជាក់ component យ៉ាងតិចមួយ។"]);
  const params = `(${ids.join(" ")});created=${i.created}${i.expires ? `;expires=${i.expires}` : ""}${i.nonce ? `;nonce=${sfString(i.nonce)}` : ""}${i.alg ? `;alg=${sfString(i.alg)}` : ""};keyid=${sfString(i.keyId)}`;
  lines.push(`"@signature-params": ${params}`);
  return { base: lines.join("\n"), params, input: `${i.label}=${params}`, headers };
}

// ------------------------------------------------------------------ HTTP Digest (RFC 7616 / 2617)
export interface DigestChallenge {
  realm: string;
  nonce: string;
  opaque?: string;
  qop?: string;
  algorithm: string;
  stale?: string;
  charset?: string;
}
export function parseChallenge(text: string): DigestChallenge {
  const t = text
    .trim()
    .replace(/^www-authenticate\s*:\s*/i, "")
    .replace(/^digest\s+/i, "");
  const kv: Record<string, string> = Object.create(null) as Record<string, string>;
  const re = /([A-Za-z][\w-]{0,127})\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^\s,]+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) kv[m[1].toLowerCase()] = (m[2] ?? m[3]).replace(/\\(.)/g, "$1");
  if (!kv.realm || !kv.nonce)
    fail("BAD_CHALLENGE", ["A Digest challenge needs at least realm and nonce.", "Digest challenge ត្រូវមានយ៉ាងតិច realm និង nonce។"]);
  return {
    realm: kv.realm,
    nonce: kv.nonce,
    opaque: kv.opaque,
    qop: kv.qop,
    algorithm: kv.algorithm ?? "MD5",
    stale: kv.stale,
    charset: kv.charset,
  };
}
export function digestResponse(
  c: DigestChallenge,
  a: { user: string; pass: string; method: string; uri: string; cnonce: string; nc: string; qop: string; body?: string },
): { response: string; ha1: string; ha2: string; algorithm: string } {
  const algU = c.algorithm.toUpperCase();
  const base = algU
    .replace(/-SESS$/, "")
    .replace("SHA-256", "SHA256")
    .replace("SHA-512-256", "SHA512");
  const alg: HashName = base === "SHA256" ? "sha256" : base === "SHA512" ? "sha512" : "md5";
  const H = (s: string): string => toHex(hashBytes(alg, utf8(s)));
  let ha1 = H(`${a.user}:${c.realm}:${a.pass}`);
  if (algU.endsWith("-SESS")) ha1 = H(`${ha1}:${c.nonce}:${a.cnonce}`);
  const ha2 = a.qop === "auth-int" ? H(`${a.method}:${a.uri}:${H(a.body ?? "")}`) : H(`${a.method}:${a.uri}`);
  const response = a.qop ? H(`${ha1}:${c.nonce}:${a.nc}:${a.cnonce}:${a.qop}:${ha2}`) : H(`${ha1}:${c.nonce}:${ha2}`);
  return { response, ha1, ha2, algorithm: c.algorithm };
}
export { ctEqual };
