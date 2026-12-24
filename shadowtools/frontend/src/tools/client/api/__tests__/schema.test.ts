import { describe, it } from "vitest";
import { SCHEMA_TOOLS } from "../tools/schema";
import { expectToolsComplete } from "./helpers";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "../../docs/api-tools-manifest.json"), "utf8"));

const slugs = (g: string) =>
  (manifest as { tools: { slug: string; groupSlug: string }[] }).tools.filter((t) => t.groupSlug === g).map((t) => t.slug);

describe("schema tools", () => {
  it("complete", async () => {
    await expectToolsComplete(SCHEMA_TOOLS, slugs("api-schema-and-data-validation"));
  });
});
