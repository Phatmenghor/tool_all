import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { getRegisteredDoc, registerDocs } from "./doc-cache";
import type { ToolDoc } from "./types";

type Loader = () => Promise<readonly ToolDoc[]>;

const families = {
  "nginx-tools": async () => (await import("./nginx")).NGINX_DOCS,
  "xml-tools": async () => (await import("./xml")).XML_DOCS,
  "yaml-tools": async () => (await import("./yaml")).YAML_DOCS,
  "sql-tools": async () => (await import("./sql")).SQL_DOCS,
  "encoding-tools": async () => (await import("./encoding")).ENCODING_DOCS,
  "api-tools": async () => (await import("./api")).API_DOCS,
  "jwt-tools": async () => (await import("./jwt")).JWT_DOCS,
  "uuid-id-generators": async () => (await import("./uuid")).UUID_DOCS,
  "crypto-tools": async () => (await import("./crypto")).CRYPTO_DOCS,
  "color-tools": async () => (await import("./color")).COLOR_DOCS,
  "data-generators": async () => (await import("./datagen")).DATAGEN_DOCS,
  "url-tools": async () => (await import("./url")).URL_DOCS,
  "cron-tools": async () => (await import("./cron")).CRON_DOCS,
  "docker-tools": async () => (await import("./docker")).DOCKER_DOCS,
  "git-tools": async () => (await import("./git")).GIT_DOCS,
} satisfies Partial<Record<keyof typeof CLIENT_CATEGORY_SLUGS, Loader>>;

const loaders = new Map<string, Loader>();
for (const category of Object.keys(families) as (keyof typeof families)[]) {
  for (const slug of CLIENT_CATEGORY_SLUGS[category]) loaders.set(slug, families[category]);
}

// These docs belong to tools listed under other catalog categories.
for (const slug of ["xml-to-json", "json-to-xml"]) loaders.set(slug, families["xml-tools"]);
for (const slug of ["yaml-to-json", "json-to-yaml", "yaml-to-xml", "xml-to-yaml"]) loaders.set(slug, families["yaml-tools"]);
for (const slug of ["sql-formatter", "json-to-sql", "csv-to-sql-inserts"]) loaders.set(slug, families["sql-tools"]);
for (const slug of [
  "rsa-key-pair-generator",
  "ecc-key-pair-generator",
  "ed25519-key-pair-generator",
  "ed448-key-pair-generator",
  "hmac-secret-generator",
])
  loaders.set(slug, families["crypto-tools"]);

export async function loadToolDoc(slug: string): Promise<ToolDoc | undefined> {
  const load = loaders.get(slug);
  if (load && !getRegisteredDoc(slug)) {
    const docs = await load();
    registerDocs(docs.filter((doc) => loaders.get(doc.slug) === load && !getRegisteredDoc(doc.slug)));
  }
  return getRegisteredDoc(slug);
}
