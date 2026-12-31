import { describe, expect, it } from "vitest";
import { DOC_SLUGS, DOC_TOOLS } from "../tools/docs-tools";
import { expectToolsComplete, runSample } from "./helpers";

describe("documentation tools", () => {
  it("is complete", async () => {
    await expectToolsComplete(DOC_TOOLS, DOC_SLUGS);
  });
  it("pdf sample", async () => {
    const r = await DOC_TOOLS["api-documentation-to-pdf"].run({ text: "", options: { input: "GET /a - x" } });
    expect(r).toBeTruthy();
    void runSample;
  });
});
