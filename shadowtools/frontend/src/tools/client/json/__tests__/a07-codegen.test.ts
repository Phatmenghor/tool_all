import { execFileSync } from "node:child_process";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

kat("json-tools", "json-to-perl", "System Perl evaluates the generated data literal", async () => {
  const input = { price$usd: "it's \\5", data: [false, null, { "@id": "42" }] };
  const code = await run("json-tools", "json-to-perl", { input: JSON.stringify(input), rootName: "fixture" });
  const output = execFileSync("perl", ["-MJSON::PP", "-"], {
    input: code + "\nprint encode_json($fixture);\n",
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
  expect(JSON.parse(output)).toEqual({ price$usd: "it's \\5", data: [0, null, { "@id": "42" }] });
});
