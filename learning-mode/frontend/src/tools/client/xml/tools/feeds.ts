/* RSS 2.0 and Atom feed generation and core structure checks. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { parseXml } from "../core/parse";
import { escapeAttribute, escapeXml } from "../core/serialize";
import { fromText, xmlText, type XmlTool } from "./spec";

const ATOM = "http://www.w3.org/2005/Atom";
const title = { name: "title", type: "text", required: true } as const;
const link = { name: "link", type: "text", required: true } as const;
const author = { name: "author", type: "text", required: true } as const;
const updated = { name: "updated", type: "text", required: true } as const;

function invalid(): never {
  throw new ClientToolError("INVALID_FEED", runtimeT("xmlTools.errors.structure"));
}

function validUri(value: string): boolean {
  return /^[A-Za-z][A-Za-z0-9+.-]*:[^\s]+$/.test(value);
}

function timestamp(value: string): boolean {
  if (!/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)) return false;
  const date = value.slice(0, 10);
  const midnight = new Date(date);
  return Number.isFinite(Date.parse(value)) && midnight.toISOString().slice(0, 10) === date;
}

function child(parent: Element, name: string, required = true): Element | undefined {
  const nodes = Array.from(parent.children).filter((node) => node.namespaceURI === parent.namespaceURI && node.localName === name);
  if (nodes.length > 1 || (required && !nodes.length)) invalid();
  return nodes[0];
}

function contents(node: Element | undefined): string {
  const text = node?.textContent?.trim();
  if (!text) invalid();
  return text;
}

export const feedTools = {
  "rss-feed-generator": fromText(
    (source, opts) => {
      const name = opts.str("title", null, true)!;
      const url = opts.str("link", null, true)!;
      if (!validUri(url)) invalid();
      const result = `<rss version="2.0"><channel><title>${escapeXml(name)}</title><link>${escapeXml(url)}</link><description>${escapeXml(source)}</description></channel></rss>`;
      parseXml(result);
      return xmlText(result);
    },
    [title, link],
  ),
  "atom-feed-generator": fromText(
    (source, opts) => {
      const name = opts.str("title", null, true)!;
      const url = opts.str("link", null, true)!;
      const by = opts.str("author", null, true)!;
      const date = opts.str("updated", null, true)!;
      if (!validUri(url) || !timestamp(date)) invalid();
      const result = `<feed xmlns="${ATOM}"><id>${escapeXml(url)}</id><title>${escapeXml(name)}</title><updated>${escapeXml(date)}</updated><author><name>${escapeXml(by)}</name></author><link href="${escapeAttribute(url)}"/><subtitle>${escapeXml(source)}</subtitle></feed>`;
      parseXml(result);
      return xmlText(result);
    },
    [title, link, author, updated],
  ),
  "rss-feed-validator": fromText((source) => {
    const root = parseXml(source).documentElement;
    if (root.namespaceURI || root.localName !== "rss" || root.getAttribute("version") !== "2.0") invalid();
    const channel = child(root, "channel")!;
    const name = contents(child(channel, "title"));
    if (!validUri(contents(child(channel, "link")))) invalid();
    contents(child(channel, "description"));
    const items = Array.from(channel.children).filter((node) => !node.namespaceURI && node.localName === "item");
    for (const item of items) {
      if (!child(item, "title", false) && !child(item, "description", false)) invalid();
      const href = child(item, "link", false);
      if (href && !validUri(contents(href))) invalid();
    }
    return { valid: true, version: "2.0", title: name, items: items.length };
  }),
  "atom-feed-validator": fromText((source) => {
    const root = parseXml(source).documentElement;
    if (root.localName !== "feed" || root.namespaceURI !== ATOM) invalid();
    const feedAuthors = Array.from(root.children).filter((node) => node.namespaceURI === ATOM && node.localName === "author");
    for (const person of feedAuthors) contents(child(person, "name"));
    const entries = Array.from(root.children).filter((node) => node.namespaceURI === ATOM && node.localName === "entry");
    if (!feedAuthors.length && !entries.length) invalid();
    for (const node of [root, ...entries]) {
      contents(child(node, "title"));
      if (!validUri(contents(child(node, "id"))) || !timestamp(contents(child(node, "updated")))) invalid();
      const links = Array.from(node.children).filter((element) => element.namespaceURI === ATOM && element.localName === "link");
      if (links.some((link) => !link.getAttribute("href"))) invalid();
      if (node === root) continue;
      const authors = Array.from(node.children).filter((element) => element.namespaceURI === ATOM && element.localName === "author");
      for (const person of authors) contents(child(person, "name"));
      const origin = child(node, "source", false);
      if (!feedAuthors.length && !authors.length && (!origin || !child(origin, "author", false))) invalid();
      if (!child(node, "content", false) && !links.some((link) => !link.hasAttribute("rel") || link.getAttribute("rel") === "alternate"))
        invalid();
    }
    return { valid: true, title: contents(child(root, "title")), entries: entries.length };
  }),
} satisfies Record<string, XmlTool>;
