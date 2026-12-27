/* Query-string surgery for the UTM and tracking tools. It edits the raw text so parameters you do not touch keep their exact original spelling and order. */
import { safeDecode } from "./b-kit";

export interface Seg {
  raw: string;
  name: string;
  value: string;
  /** False for a bare `flag` without `=`. */
  hasEquals: boolean;
}
export interface UrlParts {
  base: string;
  segs: Seg[];
  hash: string;
  hasQuery: boolean;
}

const decode = (s: string): string => safeDecode(s.replace(/\+/g, " "));

export function splitUrl(url: string): UrlParts {
  let rest = url.trim();
  let hash = "";
  const h = rest.indexOf("#");
  if (h >= 0) {
    hash = rest.slice(h);
    rest = rest.slice(0, h);
  }
  const q = rest.indexOf("?");
  const base = q >= 0 ? rest.slice(0, q) : rest;
  const query = q >= 0 ? rest.slice(q + 1) : "";
  const segs: Seg[] = query
    .split("&")
    .filter((s) => s !== "")
    .map((raw) => {
      const eq = raw.indexOf("=");
      return { raw, name: decode(eq >= 0 ? raw.slice(0, eq) : raw), value: eq >= 0 ? decode(raw.slice(eq + 1)) : "", hasEquals: eq >= 0 };
    });
  return { base, segs, hash, hasQuery: q >= 0 };
}

export function joinUrl(p: UrlParts): string {
  return `${p.base}${p.segs.length ? `?${p.segs.map((s) => s.raw).join("&")}` : ""}${p.hash}`;
}

export type SpaceStyle = "percent" | "plus" | "hyphen" | "underscore";

/** Encodes one query value; spaces follow the chosen style. */
export function encodeValue(v: string, space: SpaceStyle = "percent"): string {
  let s = v;
  if (space === "hyphen") s = s.replace(/\s+/g, "-");
  else if (space === "underscore") s = s.replace(/\s+/g, "_");
  const e = encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return space === "plus" ? e.replace(/%20/g, "+") : e;
}

export function makeSeg(name: string, value: string, space: SpaceStyle = "percent"): Seg {
  return { raw: `${encodeURIComponent(name)}=${encodeValue(value, space)}`, name, value, hasEquals: true };
}

/** Sets a parameter: replaces the first occurrence (dropping others) or appends. */
export function setParam(p: UrlParts, name: string, value: string, space: SpaceStyle = "percent"): void {
  const seg = makeSeg(name, value, space);
  const i = p.segs.findIndex((s) => s.name === name);
  if (i < 0) p.segs.push(seg);
  else {
    p.segs[i] = seg;
    p.segs = p.segs.filter((s, j) => j === i || s.name !== name);
  }
}

export function removeWhere(p: UrlParts, drop: (name: string) => boolean): string[] {
  const removed = p.segs.filter((s) => drop(s.name)).map((s) => s.name);
  p.segs = p.segs.filter((s) => !drop(s.name));
  return removed;
}

export const isUrlLike = (s: string): boolean =>
  /^[a-z][a-z0-9+.-]*:\/\/\S+/i.test(s) || /^(\/\/)?[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?$/.test(s) || /^\/\S*/.test(s);
