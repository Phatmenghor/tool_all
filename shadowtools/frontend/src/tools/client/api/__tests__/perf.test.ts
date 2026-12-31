import { describe, it } from "vitest";
import { PERF_TOOLS } from "../tools/perf";
import { expectToolsComplete } from "./helpers";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "../../docs/api-tools-manifest.json"), "utf8"));

const slugs = (g: string) =>
  (manifest as { tools: { slug: string; groupSlug: string }[] }).tools.filter((t) => t.groupSlug === g).map((t) => t.slug);

describe("perf tools", () => {
  it("complete", async () => {
    await expectToolsComplete(PERF_TOOLS, slugs("api-performance-and-monitoring"));
  });
});
