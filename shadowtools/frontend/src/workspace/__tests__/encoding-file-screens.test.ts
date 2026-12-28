import { describe, expect, it } from "vitest";
import { ENCODING_TOOLS } from "@/tools/client/encoding";
import { getToolScreen } from "../registry";
import "../screens/encoding";

describe("encoding file tools", () => {
  it("assigns every encoding tool a layout that matches its input", () => {
    for (const [slug, tool] of Object.entries(ENCODING_TOOLS)) {
      const hasMainEditor = tool.options.some(({ name, type }) => name === "input" && type === "textarea");
      const expected = tool.files ? "file-batch" : hasMainEditor && slug !== "ascii-character-table" ? "editor-output" : "form-result";
      expect(getToolScreen(slug)?.layout, slug).toBe(expected);
    }
  });
});
