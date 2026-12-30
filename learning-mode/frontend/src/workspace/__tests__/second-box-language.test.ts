import { describe, expect, it } from "vitest";
import { secondBoxLanguage } from "../layouts/editor-output";

describe("secondBoxLanguage", () => {
  it("keeps JSON checks for empty and JSON-looking text", () => {
    for (const text of ["", "  \n", '{"a":1}', " [1]", '"x"', "{broken"]) expect(secondBoxLanguage("json", text)).toBe("json");
  });

  it("does not report a schema, XML or a raw request as broken JSON", () => {
    for (const text of ['syntax = "proto3";', "<?xml version='1.0'?>", "POST /users HTTP/1.1", "rename X"])
      expect(secondBoxLanguage("json", text)).toBe("text");
  });

  it("leaves other languages alone", () => {
    expect(secondBoxLanguage("yaml", "a: 1")).toBe("yaml");
  });
});
