import { expect, it } from "vitest";
import { UUID_ENGINES } from "..";

it("kotlin-uuid-code-generator emits the JVM v4 snippet consistently", async () => {
  const options = { style: "snippet", source: "jvm-uuid", includeV4: true, includeV7: false, includeV5: false };
  const emit = async () => ((await UUID_ENGINES["kotlin-uuid-code-generator"]({ text: "", options })) as { text: string }).text;
  const code = await emit();
  expect(code.split("\n").map((line) => line.trim())).toContain("val idV4 = UUID.randomUUID()");
  expect(code).not.toContain("Uuid.random()");
  expect(await emit()).toBe(code);
});
