/* Cookie / Set-Cookie parser, generator and validator following RFC 6265bis (draft-ietf-httpbis-rfc6265bis) and CHIPS.
 * Public suffix checks need the Public Suffix List and are NOT done here (the tools say so). */
import { fieldValueProblem, formatHttpDate, isToken, issue, parseFlexibleDate, parseHttpDate, pct, type Issue } from "./http-base";

export const COOKIE_LIMITS = { nameValueBytes: 4096, attributeValueBytes: 1024, maxAgeDays: 400 } as const;

export interface SetCookie {
  name: string;
  value: string;
  domain?: string;
  path?: string;
  /** Raw Expires text and its parsed time. */
  expires?: string;
  expiresMs?: number | null;
  maxAge?: number | null;
  maxAgeRaw?: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite?: string;
  partitioned: boolean;
  priority?: string;
  /** Attributes this parser does not know, kept verbatim. */
  unknown: string[];
  raw: string;
}

export interface CookiePair {
  name: string;
  value: string;
}

const byteLen = (s: string): number => new TextEncoder().encode(s).length;

/** Parses one Set-Cookie header value (without the `Set-Cookie:` name). Never throws. */
export function parseSetCookie(raw: string): SetCookie {
  const parts = raw.split(";");
  const first = parts.shift() ?? "";
  const eq = first.indexOf("=");
  const c: SetCookie = {
    name: (eq < 0 ? "" : first.slice(0, eq)).trim(),
    value: (eq < 0 ? first : first.slice(eq + 1)).trim(),
    secure: false,
    httpOnly: false,
    partitioned: false,
    unknown: [],
    raw,
  };
  for (const p of parts) {
    const t = p.trim();
    if (!t) continue;
    const i = t.indexOf("=");
    const an = (i < 0 ? t : t.slice(0, i)).trim().toLowerCase();
    const av = i < 0 ? "" : t.slice(i + 1).trim();
    switch (an) {
      case "domain":
        c.domain = av.replace(/^\./, "").toLowerCase();
        break;
      case "path":
        c.path = av;
        break;
      case "expires":
        c.expires = av;
        c.expiresMs = parseHttpDate(av)?.ms ?? parseFlexibleDate(av);
        break;
      case "max-age":
        c.maxAgeRaw = av;
        c.maxAge = /^-?\d+$/.test(av) ? Number(av) : null;
        break;
      case "secure":
        c.secure = true;
        break;
      case "httponly":
        c.httpOnly = true;
        break;
      case "samesite":
        c.sameSite = av;
        break;
      case "partitioned":
        c.partitioned = true;
        break;
      case "priority":
        c.priority = av;
        break;
      default:
        c.unknown.push(t);
    }
  }
  return c;
}

const SESSION_LIKE = /(sess|sid|token|auth|jwt|login|csrf|xsrf|remember)/i;

/** Validates a parsed Set-Cookie. `now` is injectable for tests. */
export function validateSetCookie(c: SetCookie, now = Date.now()): Issue[] {
  const out: Issue[] = [];
  const bad = fieldValueProblem(c.raw);
  if (bad) out.push(issue("error", "FIELD_VALUE", `The header value ${bad}.`));
  if (!c.raw.includes("=")) out.push(issue("error", "NO_EQUALS", 'The cookie has no "=": the name=value pair is required.'));
  if (!c.name && c.raw.includes("=")) out.push(issue("error", "EMPTY_NAME", "The cookie name is empty."));
  if (c.name && !isToken(c.name))
    out.push(
      issue("warn", "NAME_TOKEN", "The name contains characters that are not RFC 9110 token characters; some clients drop or mangle it."),
    );
  if (/[\s",;\\]/.test(c.value.replace(/^"(.*)"$/, "$1")))
    out.push(
      issue(
        "warn",
        "VALUE_CHARS",
        "The value contains whitespace, a double quote, comma, semicolon or backslash; percent-encode it (encodeURIComponent).",
      ),
    );
  if (/[^\x20-\x7e]/.test(c.value))
    out.push(
      issue("warn", "VALUE_NON_ASCII", "The value contains non-ASCII bytes; percent-encode or Base64 the value for interoperability."),
    );
  const nv = byteLen(c.name) + byteLen(c.value) + (c.raw.includes("=") ? 1 : 0);
  if (nv > COOKIE_LIMITS.nameValueBytes)
    out.push(
      issue("error", "TOO_LARGE", `name + value is ${nv} bytes; browsers ignore cookies above ${COOKIE_LIMITS.nameValueBytes} bytes.`),
    );
  for (const [k, v] of [
    ["Domain", c.domain],
    ["Path", c.path],
    ["Expires", c.expires],
  ] as const)
    if (v !== undefined && byteLen(v) > COOKIE_LIMITS.attributeValueBytes)
      out.push(
        issue(
          "error",
          "ATTR_TOO_LARGE",
          `The ${k} attribute is longer than ${COOKIE_LIMITS.attributeValueBytes} bytes and is ignored by browsers.`,
        ),
      );

  const lower = c.name.toLowerCase();
  if (lower.startsWith("__host-")) {
    if (!c.secure) out.push(issue("error", "HOST_SECURE", "__Host- prefix requires the Secure attribute."));
    if (c.domain !== undefined)
      out.push(issue("error", "HOST_DOMAIN", "__Host- prefix forbids the Domain attribute (the cookie must be host-only)."));
    if (c.path !== "/") out.push(issue("error", "HOST_PATH", "The __Host- prefix requires Path=/."));
  } else if (lower.startsWith("__secure-")) {
    if (!c.secure) out.push(issue("error", "SECURE_SECURE", "__Secure- prefix requires the Secure attribute."));
  }
  if (c.name.startsWith("__") && /^__(host|secure)-/i.test(c.name) && !/^__(Host|Secure)-/.test(c.name))
    out.push(
      issue(
        "warn",
        "PREFIX_CASE",
        "Prefixes are matched case-insensitively by current browsers, but write them exactly as __Host- / __Secure-.",
      ),
    );

  if (c.sameSite !== undefined) {
    const s = c.sameSite.toLowerCase();
    if (!["strict", "lax", "none"].includes(s))
      out.push(
        issue("warn", "SAMESITE_VALUE", `SameSite=${c.sameSite} is not Strict, Lax or None: browsers treat it as the default (Lax).`),
      );
    if (s === "none" && !c.secure)
      out.push(issue("error", "SAMESITE_NONE_SECURE", "SameSite=None requires Secure; browsers reject the cookie otherwise."));
  } else
    out.push(
      issue(
        "info",
        "SAMESITE_DEFAULT",
        "No SameSite attribute: browsers apply Lax by default (cross-site sub-requests do not send the cookie). State it explicitly.",
      ),
    );

  if (c.partitioned && !c.secure) out.push(issue("error", "PARTITIONED_SECURE", "Partitioned (CHIPS) cookies must be Secure."));
  if (c.partitioned && c.sameSite && c.sameSite.toLowerCase() !== "none")
    out.push(issue("info", "PARTITIONED_SAMESITE", "Partitioned is meant for third-party (cross-site) cookies, which need SameSite=None."));
  if (c.partitioned && lower.startsWith("__host-") === false && c.domain !== undefined)
    out.push(issue("info", "PARTITIONED_HOST", "Partitioned cookies are recommended with the __Host- prefix (no Domain)."));

  if (c.maxAgeRaw !== undefined && c.maxAge === null)
    out.push(issue("warn", "MAXAGE_INVALID", `Max-Age=${c.maxAgeRaw} is not an integer; the attribute is ignored.`));
  if (c.maxAge !== undefined && c.maxAge !== null) {
    if (c.maxAge <= 0) out.push(issue("info", "MAXAGE_EXPIRES", "Max-Age <= 0 deletes the cookie immediately."));
    if (c.maxAge > COOKIE_LIMITS.maxAgeDays * 86400)
      out.push(
        issue(
          "warn",
          "MAXAGE_CAP",
          `Max-Age exceeds ${COOKIE_LIMITS.maxAgeDays} days; browsers cap the lifetime at ${COOKIE_LIMITS.maxAgeDays} days.`,
        ),
      );
  }
  if (c.expires !== undefined) {
    if (c.expiresMs == null)
      out.push(
        issue("warn", "EXPIRES_INVALID", `Expires="${c.expires}" is not a valid date; use IMF-fixdate (Sun, 06 Nov 1994 08:49:37 GMT).`),
      );
    else {
      if (!parseHttpDate(c.expires)) out.push(issue("warn", "EXPIRES_FORM", "Use the IMF-fixdate form for Expires."));
      if (c.expiresMs - now > COOKIE_LIMITS.maxAgeDays * 86400_000)
        out.push(issue("warn", "EXPIRES_CAP", `Expires is more than ${COOKIE_LIMITS.maxAgeDays} days away; browsers cap it.`));
      if (c.expiresMs < now) out.push(issue("info", "EXPIRES_PAST", "Expires is in the past: the cookie is deleted."));
    }
    if (c.maxAge !== undefined && c.maxAge !== null)
      out.push(issue("info", "BOTH_EXPIRY", "Max-Age and Expires are both set: Max-Age wins; Expires only helps very old clients."));
  }
  if (c.domain !== undefined) {
    if (!c.domain) out.push(issue("warn", "DOMAIN_EMPTY", "The Domain attribute is empty and is ignored."));
    else if (/[:/\s]/.test(c.domain))
      out.push(issue("error", "DOMAIN_CHARS", "Domain must be a host name only (no port, path or scheme)."));
    else if (!c.domain.includes(".") && c.domain !== "localhost")
      out.push(
        issue(
          "warn",
          "DOMAIN_PUBLIC_SUFFIX",
          "A Domain without a dot looks like a public suffix (such as com); browsers reject those. The Public Suffix List is not checked here.",
        ),
      );
    out.push(
      issue("info", "DOMAIN_SUBDOMAINS", "Setting Domain makes the cookie available to all subdomains; omit it for a host-only cookie."),
    );
  }
  if (c.path !== undefined && !c.path.startsWith("/"))
    out.push(issue("warn", "PATH_SLASH", "Path must start with /; otherwise the browser uses the default path of the request URL."));
  if (c.path && /[\u0000-\u001f;]/.test(c.path)) out.push(issue("error", "PATH_CHARS", "Path contains control characters or a semicolon."));

  if (!c.secure) out.push(issue("warn", "NOT_SECURE", "No Secure attribute: the cookie also travels over plain HTTP."));
  if (!c.httpOnly && SESSION_LIKE.test(c.name))
    out.push(issue("warn", "NOT_HTTPONLY", "This looks like a session / token cookie without HttpOnly: JavaScript (and XSS) can read it."));
  if (c.priority !== undefined && !["low", "medium", "high"].includes(c.priority.toLowerCase()))
    out.push(issue("warn", "PRIORITY_VALUE", "Priority must be Low, Medium or High (Chromium only)."));
  for (const u of c.unknown)
    out.push(issue("info", "UNKNOWN_ATTR", `Unknown attribute "${u.length > 60 ? u.slice(0, 60) + "..." : u}" is ignored by browsers.`));
  return out;
}

export interface SetCookieSpec {
  name: string;
  value: string;
  domain?: string;
  path?: string;
  maxAge?: number | null;
  expires?: number | null;
  secure?: boolean;
  httpOnly?: boolean;
  sameSite?: "Strict" | "Lax" | "None" | "";
  partitioned?: boolean;
  priority?: "" | "Low" | "Medium" | "High";
  prefix?: "" | "__Host-" | "__Secure-";
  /** Percent-encode the value (recommended). */
  encodeValue?: boolean;
}

/** Builds a Set-Cookie value. Unsafe characters in name, domain and path are rejected; the value is encoded or checked. */
export function buildSetCookie(s: SetCookieSpec): { header: string; spec: SetCookieSpec; issues: Issue[] } {
  const issues: Issue[] = [];
  const spec: SetCookieSpec = { ...s };
  if (spec.prefix === "__Host-") {
    if (!spec.secure) issues.push(issue("info", "AUTO_SECURE", "Secure was added because the __Host- prefix requires it."));
    spec.secure = true;
    if (spec.domain) issues.push(issue("info", "AUTO_NO_DOMAIN", "Domain was dropped because the __Host- prefix forbids it."));
    spec.domain = undefined;
    if (spec.path !== "/") issues.push(issue("info", "AUTO_PATH", "Path was set to / because the __Host- prefix requires it."));
    spec.path = "/";
  } else if (spec.prefix === "__Secure-") {
    if (!spec.secure) issues.push(issue("info", "AUTO_SECURE", "Secure was added because the __Secure- prefix requires it."));
    spec.secure = true;
  }
  if (spec.sameSite === "None" && !spec.secure) {
    spec.secure = true;
    issues.push(issue("info", "AUTO_SECURE_NONE", "Secure was added because SameSite=None requires it."));
  }
  if (spec.partitioned && !spec.secure) {
    spec.secure = true;
    issues.push(issue("info", "AUTO_SECURE_PARTITIONED", "Secure was added because Partitioned requires it."));
  }
  const name = (spec.prefix ?? "") + spec.name.replace(/^__(host|secure)-/i, (m) => (spec.prefix ? "" : m));
  const value = spec.encodeValue === false ? spec.value : pct(spec.value);
  const bits = [`${name}=${value}`];
  if (spec.domain) bits.push(`Domain=${spec.domain.replace(/^\./, "")}`);
  if (spec.path) bits.push(`Path=${spec.path}`);
  if (spec.expires !== undefined && spec.expires !== null) bits.push(`Expires=${formatHttpDate(spec.expires)}`);
  if (spec.maxAge !== undefined && spec.maxAge !== null) bits.push(`Max-Age=${Math.trunc(spec.maxAge)}`);
  if (spec.secure) bits.push("Secure");
  if (spec.httpOnly) bits.push("HttpOnly");
  if (spec.sameSite) bits.push(`SameSite=${spec.sameSite}`);
  if (spec.partitioned) bits.push("Partitioned");
  if (spec.priority) bits.push(`Priority=${spec.priority}`);
  const header = bits.join("; ");
  const problems = [spec.name, spec.domain ?? "", spec.path ?? "", spec.encodeValue === false ? spec.value : ""].map(fieldValueProblem);
  if (
    problems.some(Boolean) ||
    /[;,\s"]/.test(spec.name) ||
    /;/.test((spec.domain ?? "") + (spec.path ?? "")) ||
    (spec.encodeValue === false && /[;\r\n]/.test(spec.value))
  )
    issues.push(
      issue(
        "error",
        "UNSAFE",
        "A name, domain, path or raw value contains a character that would break the header (semicolon, space, control character).",
      ),
    );
  return { header, spec, issues };
}

/** Parses a `Cookie:` request header value (`a=1; b=2`). */
export function parseCookieHeader(raw: string): { pairs: CookiePair[]; issues: Issue[] } {
  const issues: Issue[] = [];
  const pairs: CookiePair[] = [];
  const bad = fieldValueProblem(raw);
  if (bad) issues.push(issue("error", "FIELD_VALUE", `The header value ${bad}.`));
  for (const part of raw.split(/;\s?/)) {
    if (!part.trim()) continue;
    const i = part.indexOf("=");
    if (i < 0) {
      issues.push(issue("warn", "NO_EQUALS", `Segment "${part.trim()}" has no "=".`));
      pairs.push({ name: "", value: part.trim() });
      continue;
    }
    pairs.push({ name: part.slice(0, i).trim(), value: part.slice(i + 1).trim() });
  }
  const seen = new Set<string>();
  for (const p of pairs) {
    if (seen.has(p.name))
      issues.push(
        issue(
          "warn",
          "DUPLICATE",
          `Cookie "${p.name}" appears more than once (the server usually reads the first one; paths and domains decide the order).`,
        ),
      );
    seen.add(p.name);
  }
  const total = byteLen(raw);
  if (total > 4096 * 2)
    issues.push(
      issue("warn", "COOKIE_HEADER_LARGE", `The Cookie header is ${total} bytes; many servers reject request headers above 8 KB (431).`),
    );
  return { pairs, issues };
}

export function buildCookieHeader(pairs: CookiePair[], encode: boolean): string {
  return pairs.map((p) => `${p.name}=${encode ? pct(p.value) : p.value}`).join("; ");
}
