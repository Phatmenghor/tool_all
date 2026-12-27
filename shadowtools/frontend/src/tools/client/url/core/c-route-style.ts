/* Converts a compiled route pattern to the syntax of other frameworks and gateways, and says what could not be expressed. */
import type { Compiled, Seg } from "./c-pattern";

export const ROUTE_STYLES = [
  "express",
  "express5",
  "nextjs",
  "spring",
  "openapi",
  "laravel",
  "flask",
  "django",
  "fastapi",
  "rails",
  "urlpattern",
] as const;
export type RouteStyle = (typeof ROUTE_STYLES)[number];

export interface Styled {
  route: string;
  notes: string[];
}

const staticOf = (s: Seg) => s.toks.map((t) => (t.t === "s" ? t.v : "")).join("");
const single = (s: Seg) => s.toks.length === 1 && s.toks[0].t === "p";
const nameOf = (s: Seg) => (s.toks[0] as { name: string }).name;

function segTo(s: Seg, style: RouteStyle, notes: string[]): string | null {
  const mixed = s.toks.some((t) => t.t === "s") && s.toks.some((t) => t.t === "p");
  const multi = s.mod === "*" || s.mod === "+";
  const re = s.toks.find((t) => t.t === "p" && t.re) as { re?: string } | undefined;
  if (s.toks.every((t) => t.t === "s")) return staticOf(s);
  if (style === "nextjs") {
    if (mixed || !single(s)) {
      notes.push(`"${s.raw}": Next.js folders are whole segments, a mixed segment cannot be expressed`);
      return null;
    }
    if (re) notes.push(`"${s.raw}": Next.js has no per-parameter regex, validate in code`);
    if (s.mod === "?") {
      notes.push(`"${s.raw}": optional single segment is not available, create two routes`);
      return `[${nameOf(s)}]`;
    }
    return s.mod === "*" ? `[[...${nameOf(s)}]]` : s.mod === "+" ? `[...${nameOf(s)}]` : `[${nameOf(s)}]`;
  }
  const body = s.toks
    .map((t) => {
      if (t.t === "s") return t.v;
      const r = t.re && !(multi && t.re === "[^/]+(?:/[^/]+)*") ? t.re : undefined;
      switch (style) {
        case "express":
          return `:${t.name}${r ? `(${r})` : ""}`;
        case "express5":
          return `:${t.name}`;
        case "urlpattern":
          return `:${t.name}${r ? `(${r})` : ""}`;
        case "spring":
          return r ? `{${t.name}:${r}}` : `{${t.name}}`;
        case "openapi":
          return `{${t.name}}`;
        case "laravel":
          return `{${t.name}}`;
        case "fastapi":
          return `{${t.name}}`;
        case "flask":
          return `<${t.name}>`;
        case "django":
          return `<${t.name}>`;
        case "rails":
          return `:${t.name}`;
        default:
          return `{${t.name}}`;
      }
    })
    .join("");
  const first = s.toks.find((t) => t.t === "p") as { name: string; re?: string };
  switch (style) {
    case "express":
    case "urlpattern":
      return s.mod && single(s) ? `${body}${s.mod}` : body;
    case "express5":
      if (s.mod === "*") return `{/*${first.name}}`;
      if (s.mod === "+") return `*${first.name}`;
      if (s.mod === "?") return `{/${body}}`;
      return body;
    case "spring":
      if (s.mod === "*" || s.mod === "+") {
        notes.push(s.mod === "+" ? `"${s.raw}": Spring {*name} also matches zero segments` : "");
        return `{*${first.name}}`;
      }
      if (s.mod === "?") notes.push(`"${s.raw}": Spring has no optional segment, map the path with and without it`);
      return body;
    case "openapi":
      if (s.mod === "+" || s.mod === "*") return `{${first.name}+}`;
      if (s.mod === "?") notes.push(`"${s.raw}": OpenAPI path templates cannot be optional`);
      if (re) notes.push(`"${s.raw}": OpenAPI path templates carry no regex, use the parameter schema`);
      return body;
    case "laravel":
      if (s.mod === "?") return `{${first.name}?}`;
      if (multi) notes.push(`"${s.raw}": Laravel needs ->where('${first.name}', '.*') for a multi-segment value`);
      if (re) notes.push(`"${s.raw}": add ->where('${first.name}', '${re.re}')`);
      return body;
    case "fastapi":
      if (multi) return `{${first.name}:path}`;
      if (s.mod === "?") notes.push(`"${s.raw}": FastAPI has no optional path segment, declare two routes`);
      return body;
    case "flask":
      if (multi) return `<path:${first.name}>`;
      if (s.mod === "?") notes.push(`"${s.raw}": Flask optional segment needs two route decorators`);
      return body;
    case "django":
      if (multi) return `<path:${first.name}>`;
      if (s.mod === "?") notes.push(`"${s.raw}": Django path() has no optional segment, add a second path()`);
      return body.replace(/<(\w+)>/g, "<str:$1>");
    case "rails":
      if (multi) return `*${first.name}`;
      if (s.mod === "?") return `(/${body})`;
      return body;
    default:
      return body;
  }
}

export function toStyle(c: Compiled, style: RouteStyle): Styled {
  const notes: string[] = [];
  const parts: string[] = [];
  for (const s of c.segs) {
    const out = segTo(s, style, notes);
    const text = out ?? s.raw;
    if (text.startsWith("{/") || text.startsWith("(/")) {
      parts.push(text);
    } else {
      parts.push(`/${text}`);
    }
  }
  return { route: parts.join("") || "/", notes: [...new Set(notes.filter(Boolean))] };
}

export type GroupSyntax = "plain" | "pcre" | "re2";
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Regular expression source of a route for servers and gateways (leading slash kept, anchored). */
export function regexSource(c: Compiled, group: GroupSyntax = "plain", anchor = true): string {
  let re = anchor ? "^" : "";
  for (const s of c.segs) {
    const multi = s.mod === "*" || s.mod === "+";
    let body = "";
    for (const t of s.toks) {
      if (t.t === "s") {
        body += esc(t.v);
        continue;
      }
      const inner = t.re ?? (multi ? ".+" : "[^/]+");
      body +=
        group === "pcre" && !t.anon ? `(?<${t.name}>${inner})` : group === "re2" && !t.anon ? `(?P<${t.name}>${inner})` : `(${inner})`;
    }
    re += s.mod === "?" || s.mod === "*" ? `(?:/${body})?` : `/${body}`;
  }
  if (c.segs.length === 0) re += "/";
  return `${re}${anchor ? "/?$" : ""}`;
}

/** True when the route has no variables or wildcards. */
export const isStatic = (c: Compiled): boolean => c.segs.every((s) => s.toks.every((t) => t.t === "s"));
export const staticPath = (c: Compiled): string => `/${c.segs.map((s) => s.toks.map((t) => (t.t === "s" ? t.v : "")).join("")).join("/")}`;
