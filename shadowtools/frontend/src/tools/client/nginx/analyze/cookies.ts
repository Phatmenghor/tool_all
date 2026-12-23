/* Set-Cookie parser and security checks. */
import type { ScanFinding } from "./report-model";

export interface Cookie {
  name: string;
  value: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite: string | null;
  domain: string | null;
  path: string | null;
  maxAge: number | null;
  expires: string | null;
  partitioned: boolean;
  raw: string;
}

/** Parse one Set-Cookie header value. */
export function parseSetCookie(raw: string): Cookie | null {
  const parts = raw.split(";").map((p) => p.trim());
  const first = parts.shift() ?? "";
  const eq = first.indexOf("=");
  if (eq < 1) return null;
  const c: Cookie = {
    name: first.slice(0, eq),
    value: first.slice(eq + 1),
    secure: false,
    httpOnly: false,
    sameSite: null,
    domain: null,
    path: null,
    maxAge: null,
    expires: null,
    partitioned: false,
    raw,
  };
  for (const p of parts) {
    const [k, ...v] = p.split("=");
    const key = k!.trim().toLowerCase();
    const val = v.join("=").trim();
    if (key === "secure") c.secure = true;
    else if (key === "httponly") c.httpOnly = true;
    else if (key === "partitioned") c.partitioned = true;
    else if (key === "samesite") c.sameSite = val.toLowerCase();
    else if (key === "domain") c.domain = val.replace(/^\./, "").toLowerCase();
    else if (key === "path") c.path = val;
    else if (key === "max-age") c.maxAge = Number.isFinite(Number(val)) ? Number(val) : null;
    else if (key === "expires") c.expires = val;
  }
  return c;
}

const SESSION_NAME = /(sess|sid|token|auth|jwt|login|csrf|xsrf|remember|user)/i;

/** Lifetime in days of a persistent cookie (null for a session cookie). */
export function lifetimeDays(c: Cookie, now = Date.now()): number | null {
  if (c.maxAge !== null) return c.maxAge / 86400;
  if (c.expires) {
    const t = Date.parse(c.expires);
    if (!Number.isNaN(t)) return (t - now) / 86_400_000;
  }
  return null;
}

/** Findings for one cookie, in the same shape as every other tool. */
export function cookieFindings(c: Cookie, isHttps: boolean, now = Date.now()): ScanFinding[] {
  const out: ScanFinding[] = [];
  const sensitive = SESSION_NAME.test(c.name);
  const ev = c.raw.length > 160 ? `${c.raw.slice(0, 160)}...` : c.raw;
  const name = c.name.replace(/[^\w.-]/g, "?");
  const lower = c.name.toLowerCase();
  if (!c.secure && isHttps)
    out.push({
      id: "COOKIE_NO_SECURE",
      severity: sensitive ? "high" : "medium",
      title: `${name}: Secure flag missing`,
      detail: "The cookie is also sent over plain HTTP and can be read by anyone on the network.",
      fix: "Set the Secure attribute (in the app, or in nginx: proxy_cookie_flags ~ secure; on 1.19.3+).",
      evidence: ev,
    });
  if (!c.httpOnly)
    out.push({
      id: "COOKIE_NO_HTTPONLY",
      severity: sensitive ? "high" : "low",
      title: `${name}: HttpOnly flag missing`,
      detail: "JavaScript can read the cookie, so an XSS bug can steal it.",
      fix: "Set HttpOnly unless a script really needs the value (nginx: proxy_cookie_flags ~ httponly;).",
      evidence: ev,
    });
  if (!c.sameSite)
    out.push({
      id: "COOKIE_NO_SAMESITE",
      severity: "medium",
      title: `${name}: SameSite not set`,
      detail: "Browsers default to Lax, but older ones send the cookie on cross-site requests (CSRF).",
      fix: "Set SameSite=Lax (or Strict) explicitly (nginx: proxy_cookie_flags ~ samesite=lax;).",
      evidence: ev,
    });
  else if (!["lax", "strict", "none"].includes(c.sameSite))
    out.push({
      id: "COOKIE_BAD_SAMESITE",
      severity: "medium",
      title: `${name}: invalid SameSite value "${c.sameSite}"`,
      detail: "Browsers ignore invalid values.",
      fix: "Use Strict, Lax or None.",
      evidence: ev,
    });
  if (c.sameSite === "none" && !c.secure)
    out.push({
      id: "COOKIE_NONE_NO_SECURE",
      severity: "high",
      title: `${name}: SameSite=None without Secure`,
      detail: "Browsers reject the cookie.",
      fix: "Add Secure or use SameSite=Lax.",
      evidence: ev,
    });
  if (lower.startsWith("__host-") && (!c.secure || c.domain || c.path !== "/"))
    out.push({
      id: "COOKIE_HOST_PREFIX",
      severity: "high",
      title: `${name}: __Host- prefix rules broken`,
      detail: "A __Host- cookie must have Secure, Path=/ and no Domain; browsers drop it otherwise.",
      fix: "Add Secure; Path=/ and remove Domain.",
      evidence: ev,
    });
  if (lower.startsWith("__secure-") && !c.secure)
    out.push({
      id: "COOKIE_SECURE_PREFIX",
      severity: "high",
      title: `${name}: __Secure- prefix without Secure`,
      detail: "Browsers drop it.",
      fix: "Add Secure.",
      evidence: ev,
    });
  if (c.domain && sensitive)
    out.push({
      id: "COOKIE_DOMAIN_WIDE",
      severity: "low",
      title: `${name}: Domain=${c.domain} shares the cookie with every subdomain`,
      detail: "A weaker or compromised subdomain can read or overwrite it.",
      fix: "Omit Domain so the cookie is host-only, or use the __Host- prefix.",
      evidence: ev,
    });
  const days = lifetimeDays(c, now);
  if (days !== null && days > 400)
    out.push({
      id: "COOKIE_LONG_LIFE",
      severity: "low",
      title: `${name}: lifetime ${Math.round(days)} days`,
      detail: "Chrome caps cookie lifetimes at 400 days; long-lived session cookies enlarge the theft window.",
      fix: "Use a shorter Max-Age for session tokens.",
      evidence: ev,
    });
  if (days !== null && days <= 0)
    out.push({
      id: "COOKIE_DELETING",
      severity: "info",
      title: `${name}: cookie is being deleted`,
      detail: "Max-Age=0 or a past Expires removes it.",
      evidence: ev,
    });
  if (!out.length)
    out.push({ id: "COOKIE_OK", severity: "pass", title: `${name}: flags look good`, detail: "Secure, HttpOnly and SameSite are set." });
  return out;
}
