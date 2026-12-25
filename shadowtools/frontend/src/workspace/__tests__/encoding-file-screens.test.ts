import { describe, expect, it } from "vitest";
import { ENCODING_TOOLS } from "@/tools/client/encoding";
import { getToolScreen } from "../registry";
import "../screens/encoding";

describe("encoding file tools", () => {
  it("opens every tool that declares a file input in the file layout, so the file chooser is always shown", () => {
    const wrong = Object.entries(ENCODING_TOOLS)
      .filter(([, tool]) => (tool as { files?: unknown }).files)
      .filter(([slug]) => getToolScreen(slug)?.layout !== "file-batch")
      .map(([slug]) => slug);
    expect(wrong).toEqual([]);
  });
});
