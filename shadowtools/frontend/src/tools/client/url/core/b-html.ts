/* Inert HTML and XML parsing for the extraction and SEO tools. DOMParser builds a detached document: scripts do not run, images and frames do not load
 * and nothing is rendered. Input is capped before parsing. */
import { LIMITS, fail } from "./errors";

export function parseHtml(text: string): Document {
  if (text.length > LIMITS.maxChars) fail("inputTooLarge", { limit: LIMITS.maxChars });
  return new DOMParser().parseFromString(text, "text/html");
}

/** Parses XML; returns null when the document is not well-formed. */
export function parseXml(text: string): Document | null {
  if (text.length > LIMITS.maxChars) fail("inputTooLarge", { limit: LIMITS.maxChars });
  const doc = new DOMParser().parseFromString(text, "application/xml");
  return doc.getElementsByTagName("parsererror").length > 0 ? null : doc;
}

export interface Link {
  url: string;
  /** Resolved against the base, when one is known and the value is not absolute. */
  absolute: string | null;
  tag: string;
  attribute: string;
  text: string;
  rel: string;
  target: string;
}

const URL_ATTRS: [string, string][] = [
  ["a", "href"],
  ["area", "href"],
  ["link", "href"],
  ["img", "src"],
  ["script", "src"],
  ["iframe", "src"],
  ["frame", "src"],
  ["source", "src"],
  ["video", "src"],
  ["audio", "src"],
  ["embed", "src"],
  ["object", "data"],
  ["form", "action"],
  ["video", "poster"],
  ["track", "src"],
  ["base", "href"],
  ["blockquote", "cite"],
  ["q", "cite"],
  ["input", "src"],
  ["button", "formaction"],
  ["meta", "content"],
];

export function resolve(value: string, base: string | null): string | null {
  const v = value.trim();
  if (!v) return null;
  try {
    return base ? new URL(v, base).href : new URL(v).href;
  } catch {
    return null;
  }
}

/** All URL-bearing attributes of the document (plus srcset candidates and meta refresh). Stops at `max` links. */
export function collectLinks(
  doc: Document,
  base: string | null,
  tags: readonly string[] | null = null,
  max: number = LIMITS.maxItems,
): Link[] {
  const links: Link[] = [];
  let b = base;
  const baseEl = doc.querySelector("base[href]");
  if (baseEl) b = resolve(baseEl.getAttribute("href") ?? "", base) ?? base;
  const push = (el: Element, attribute: string, value: string) => {
    if (links.length >= max) return;
    links.push({
      url: value.trim(),
      absolute: resolve(value, b),
      tag: el.tagName.toLowerCase(),
      attribute,
      text: (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 120),
      rel: el.getAttribute("rel") ?? "",
      target: el.getAttribute("target") ?? "",
    });
  };
  for (const [tag, attr] of URL_ATTRS) {
    if (tags && !tags.includes(tag)) continue;
    for (const el of doc.getElementsByTagName(tag)) {
      const v = el.getAttribute(attr);
      if (!v) continue;
      if (tag === "meta") {
        const m = /url\s*=\s*['"]?([^'";]+)/i.exec(v);
        if (m && /refresh/i.test(el.getAttribute("http-equiv") ?? "")) push(el, "content(refresh)", m[1]);
      } else push(el, attr, v);
    }
  }
  if (!tags || tags.includes("img") || tags.includes("source")) {
    for (const el of doc.querySelectorAll("[srcset]")) {
      for (const part of (el.getAttribute("srcset") ?? "").split(",")) {
        const u = part.trim().split(/\s+/)[0];
        if (u) push(el, "srcset", u);
      }
    }
  }
  return links;
}
