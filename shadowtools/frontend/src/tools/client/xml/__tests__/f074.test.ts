import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

kat("xml-tools", "xquery-tester", "Hand-filtered duplicate values", async () => {
  const source = '<r><v n="1"/><v n="0"/><v n="1"/></r>';
  const query = 'for $v in /r/v where $v/@n = "1" return $v/@n';
  expect(await run("xml-tools", "xquery-tester", { source, query })).toEqual({ results: ["1", "1"], count: 2 });
});
