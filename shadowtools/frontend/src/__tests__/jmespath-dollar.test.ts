import { describe, expect, it } from "vitest";
import { loadClientTool } from "@/tools/registry";

describe("JMESPath with a JSONPath start", () => {
  it.each([
    ["$.skills[*]", '["a","b"]'],
    ["$", '{"skills":["a","b"]}'],
    ["skills[0]", '"a"'],
  ])("accepts %s", async (query, expected) => {
    const tool = await loadClientTool("json-query-editor");
    const out = await tool!.run({ text: "", files: [], options: { input: '{"skills":["a","b"]}', language: "jmespath", query, indent: "2" } });
    expect(JSON.parse(out.text ?? "")).toEqual(JSON.parse(expected));
  });
});
