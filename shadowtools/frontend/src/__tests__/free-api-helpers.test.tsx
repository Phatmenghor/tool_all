import { expect, it } from "vitest";
import { buildRequestSnippet } from "@/features/free-api/components/docs-snippets";
import { remaining, toPythonLiteral } from "@/features/free-api/components/ui";
import { buildPostmanCollection } from "@/features/free-api/services/free-api.service";

const op = {
  id: "x",
  method: "POST",
  path: "/api/v1/ecommerce/products",
  description: "",
  security: [],
  query: [],
  example: { name: "O'Neil", active: true, note: null },
  upload: false,
};

it("writes Python literals, not JSON", () => {
  expect(toPythonLiteral({ a: [true, false, null], b: {} })).toBe('{\n  "a": [\n    True,\n    False,\n    None\n  ],\n  "b": {}\n}');
});

it("escapes a single quote in the cURL body for the shell", () => {
  expect(buildRequestSnippet("cURL", op, "http://h/p", true)).toContain("O'\\''Neil");
});

it("formats remaining hours", () => {
  expect([remaining(-3), remaining(23.9), remaining(24), remaining(49)]).toEqual(["0 h", "23 h", "1 d", "2 d 1 h"]);
});

it("puts auth, content type and the body into the Postman request", () => {
  const request = buildPostmanCollection([op]).item[0].request;
  expect(request.header.map((h) => h.key)).toEqual(["X-API-Key", "Content-Type"]);
  expect(JSON.parse(request.body!.raw)).toEqual(op.example);
});
