import { describe, expect, it } from "vitest";
import { selectedHeaders, withHeaders } from "@/components/tools/header-presets";

describe("header presets", () => {
  it("adds, replaces and removes picked headers, keeping the visitor's own", () => {
    const one = withHeaders("X-Request-Id: 1\n", ["token"]);
    expect(one).toBe("X-Request-Id: 1\nAuthorization: Bearer YOUR_TOKEN");
    const basic = withHeaders(one, ["token", "basic"]);
    expect(selectedHeaders(basic)).toEqual(["basic"]);
    expect(withHeaders(basic, [])).toBe("X-Request-Id: 1");
  });
});
