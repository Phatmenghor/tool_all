/* Short link redirect: /s/<code>. Resolves through the backend on the server, answers with a redirect (no-referrer, no-store, noindex), a password form for protected links and a plain page for unknown or expired ones. */
import { NextResponse, type NextRequest } from "next/server";
import { getBackendApiUrl } from "@/config/env";
import { getT } from "@/i18n/server";

const CODE = /^[A-Za-z0-9_-]{3,32}$/;
const SECURITY = {
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
};

type Resolved =
  | { kind: "ok"; url: string }
  | { kind: "password"; wrong: boolean }
  | { kind: "missing" }
  | { kind: "expired" }
  | { kind: "limited" }
  | { kind: "error" };

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/**
 * The visitor's address, known only when TRUSTED_PROXY_HOPS says how many reverse proxies stand in front of
 * this server: each appends one entry to X-Forwarded-For, so entries further left came from the visitor and are
 * not believed. Unset or 0 forwards nothing. The backend must also list this server in TRUSTED_PROXIES.
 */
function clientAddress(req: NextRequest): string | undefined {
  const hops = Number(process.env.TRUSTED_PROXY_HOPS);
  if (!Number.isInteger(hops) || hops < 1) return undefined;
  return req.headers.get("x-forwarded-for")?.split(",").at(-hops)?.trim() || undefined;
}

async function resolve(req: NextRequest, code: string, password?: string): Promise<Resolved> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const client = clientAddress(req);
  if (client) headers["X-Forwarded-For"] = client;
  const url = `${getBackendApiUrl()}/api/v1/public/short-links/${encodeURIComponent(code)}/resolve`;
  try {
    const res = await fetch(
      url,
      password === undefined
        ? { method: "GET", headers, cache: "no-store" }
        : {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ password }),
            cache: "no-store",
          },
    );
    const body = (await res.json().catch(() => null)) as { data?: { url?: string; errorCode?: string } } | null;
    if (res.status === 200 && body?.data?.url && /^https?:\/\//i.test(body.data.url)) return { kind: "ok", url: body.data.url };
    const ec = body?.data?.errorCode;
    if (res.status === 404 || ec === "LINK_NOT_FOUND") return { kind: "missing" };
    if (res.status === 410 || ec === "LINK_EXPIRED") return { kind: "expired" };
    if (ec === "PASSWORD_REQUIRED") return { kind: "password", wrong: false };
    if (ec === "PASSWORD_INVALID") return { kind: "password", wrong: true };
    if (res.status === 429) return { kind: "limited" };
    return { kind: "error" };
  } catch {
    return { kind: "error" };
  }
}

async function page(
  status: number,
  title: string,
  message: string,
  form?: { action: string; label: string; button: string; wrong?: string },
): Promise<NextResponse> {
  const { locale } = await getT();
  const body = `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>${esc(title)}</title><style>body{font-family:system-ui,sans-serif;margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f2f2f7;color:#1c1c1e}main{max-width:26rem;margin:1rem;padding:1.75rem;background:#fff;border:1px solid #e5e5ea;border-radius:1rem}h1{font-size:1.25rem;margin:0 0 .75rem}p{margin:.5rem 0;line-height:1.5}label{display:block;margin:1rem 0 .25rem;font-weight:500}input{width:100%;box-sizing:border-box;padding:.6rem;border:1px solid #8e8e93;border-radius:.4rem;font-size:1rem}button{margin-top:1rem;padding:.6rem 1.1rem;border:0;border-radius:.4rem;background:#1c1c1e;color:#fff;font-size:1rem;cursor:pointer}.err{color:#c4271f}@media (prefers-color-scheme:dark){body{background:#000;color:#fff}main{background:#1c1c1e;border-color:#38383a}input{background:#2c2c2e;color:#fff;border-color:#636366}button{background:#fff;color:#000}.err{color:#ff453a}}</style></head><body><main><h1>${esc(title)}</h1><p>${esc(message)}</p>${form ? `<form method="post" action="${esc(form.action)}">${form.wrong ? `<p class="err" role="alert">${esc(form.wrong)}</p>` : ""}<label for="p">${esc(form.label)}</label><input id="p" name="password" type="password" autocomplete="off" required minlength="4" maxlength="128" autofocus><button type="submit">${esc(form.button)}</button></form>` : ""}</main></body></html>`;
  return new NextResponse(body, {
    status,
    headers: {
      ...SECURITY,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}

async function respond(req: NextRequest, code: string, password?: string): Promise<NextResponse> {
  const { t } = await getT();
  if (!CODE.test(code)) return page(404, t("shortLink.notFoundTitle"), t("shortLink.notFoundText"));
  const r = await resolve(req, code, password);
  switch (r.kind) {
    case "ok":
      return new NextResponse(null, { status: password === undefined ? 307 : 303, headers: { ...SECURITY, Location: r.url } });
    case "password":
      return page(401, t("shortLink.passwordTitle"), t("shortLink.passwordText"), {
        action: `/s/${code}`,
        label: t("shortLink.passwordLabel"),
        button: t("shortLink.passwordButton"),
        ...(r.wrong ? { wrong: t("shortLink.passwordWrong") } : {}),
      });
    case "expired":
      return page(410, t("shortLink.expiredTitle"), t("shortLink.expiredText"));
    case "missing":
      return page(404, t("shortLink.notFoundTitle"), t("shortLink.notFoundText"));
    case "limited":
      return page(429, t("shortLink.limitedTitle"), t("shortLink.limitedText"));
    default:
      return page(502, t("shortLink.errorTitle"), t("shortLink.errorText"));
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ code: string }> }): Promise<NextResponse> {
  return respond(req, (await ctx.params).code);
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ code: string }> }): Promise<NextResponse> {
  const form = await req.formData().catch(() => null);
  const password = form?.get("password");
  const { code } = await ctx.params;
  if (typeof password !== "string" || password.length < 4 || password.length > 128) return respond(req, code);
  return respond(req, code, password);
}

export const dynamic = "force-dynamic";
