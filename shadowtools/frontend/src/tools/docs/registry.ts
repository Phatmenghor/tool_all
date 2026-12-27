/* Registry: tool slug -> hand-written ToolDoc. Doc modules export arrays that are listed in DOC_SOURCES below (append one line per module). */
import type { ToolDoc } from "./types";
import { NGINX_DOCS } from "./nginx";
import { XML_DOCS } from "./xml";
import { YAML_DOCS } from "./yaml";
import { CRYPTO_DOCS } from "./crypto";
import { SQL_DOCS } from "./sql";
import { ENCODING_DOCS } from "./encoding";
import { API_DOCS } from "./api";
import { JWT_DOCS } from "./jwt";
import { UUID_DOCS } from "./uuid";
import { COLOR_DOCS } from "./color";
import { DATAGEN_DOCS } from "./datagen";
import { URL_DOCS } from "./url";
import { CRON_DOCS } from "./cron";
import { DOCKER_DOCS } from "./docker";
import { GIT_DOCS } from "./git";

/** Hand-written documentation modules (append only; e.g. `...NGINX_DOCS` from "./nginx"). */
export const DOC_SOURCES: readonly (readonly ToolDoc[])[] = [
  NGINX_DOCS,
  XML_DOCS,
  YAML_DOCS,
  SQL_DOCS,
  ENCODING_DOCS,
  API_DOCS,
  JWT_DOCS,
  UUID_DOCS,
  CRYPTO_DOCS,
  COLOR_DOCS,
  DATAGEN_DOCS,
  URL_DOCS,
  CRON_DOCS,
  DOCKER_DOCS,
  GIT_DOCS,
];

let index: Map<string, ToolDoc> | null = null;

function load(): Map<string, ToolDoc> {
  if (!index) {
    index = new Map();
    for (const source of DOC_SOURCES) for (const doc of source) index.set(doc.slug, doc);
  }
  return index;
}

/** The hand-written doc of a tool, if any. */
export function getRegisteredDoc(slug: string): ToolDoc | undefined {
  return load().get(slug);
}

/** Slugs that have a hand-written doc. */
export function registeredDocSlugs(): string[] {
  return [...load().keys()];
}

/** Registers docs at runtime (tests and lazily loaded modules). */
export function registerDocs(docs: readonly ToolDoc[]): void {
  const map = load();
  for (const doc of docs) map.set(doc.slug, doc);
}

/** Forgets runtime registrations (tests). */
export function resetDocRegistry(): void {
  index = null;
}
