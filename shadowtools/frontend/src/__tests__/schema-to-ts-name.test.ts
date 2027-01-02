import { describe, expect, it } from "vitest";
import { loadClientTool } from "@/tools/registry";

describe("JSON Schema to TypeScript type name", () => {
  it.each([
    ["Root", "user profile", "UserProfile"],
    ["Root", "", "Root"],
    ["Customer", "Person", "Customer"],
  ])("root name %s, title %s", async (rootName, title, expected) => {
    const tool = await loadClientTool("json-schema-to-typescript");
    const input = JSON.stringify({ title, type: "object", properties: { a: { type: "string" } } });
    const out = await tool!.run({ text: "", files: [], options: { input, rootName } });
    expect(out.text).toContain(`export interface ${expected} {`);
  });
});
