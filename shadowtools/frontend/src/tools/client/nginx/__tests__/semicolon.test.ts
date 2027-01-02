import { describe, expect, it } from "vitest";
import { validate } from "../validator";

const codes = (config: string) => validate(config).issues.map((i) => `${i.code}:${i.severity}:${i.line}`);

describe("missing semicolon in the middle of a block", () => {
  it("is an error on the line that lacks it", () => {
    const result = validate("server {\n    listen 80\n    server_name example.com;\n}\n");
    expect(result.ok).toBe(false);
    expect(codes("server {\n    listen 80\n    server_name example.com;\n}\n")).toContain("NGX001:error:2");
  });

  it("is found when the next line opens a block", () => {
    expect(codes("http {\n    gzip on\n    server {\n        listen 80;\n    }\n}\n")).toContain("NGX001:error:2");
  });

  it("leaves a value list that continues on the next line alone", () => {
    const config =
      "server {\n    listen 80;\n    server_name example.com\n        www.example.com;\n    proxy_next_upstream error\n        timeout;\n}\n";
    expect(codes(config).filter((c) => c.startsWith("NGX001"))).toEqual([]);
  });
});
