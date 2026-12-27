import { describe, expect, it } from "vitest";
import { YAML_ENGINES } from "..";

describe("yaml-tree-viewer", () => {
  it("shows integers unquoted and keeps number-like strings quoted", async () => {
    const out = await YAML_ENGINES["yaml-tree-viewer"]({ text: 'port: 8080\nid: "8080"\n', options: {} });
    const text = JSON.stringify(out);
    expect(text).toContain('"label":"port: 8080"');
    expect(text).toContain('"label":"id: \\"8080\\""');
  });
});
