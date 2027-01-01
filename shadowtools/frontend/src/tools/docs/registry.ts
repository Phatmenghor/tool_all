// Synchronous entry point for coverage checks and tests. Workspace panels use family-loader.
import { clearDocs, registerDocs } from "./doc-cache";
export { getRegisteredDoc, registerDocs, registeredDocSlugs } from "./doc-cache";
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

export function resetDocRegistry(): void {
  clearDocs();
  for (const docs of DOC_SOURCES) registerDocs(docs);
}

resetDocRegistry();
