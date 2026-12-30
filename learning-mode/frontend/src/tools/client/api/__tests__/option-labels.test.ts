/* Auto-generated option labels read as words, and keep the lookup key that carries their Khmer translation. */
import { describe, expect, it } from "vitest";
import { API_TOOLS } from "..";
import { humanize } from "../core/fields";
import { categoryTextKey } from "@/i18n/category-text";

describe("API option labels", () => {
  it("writes acronyms and units properly", () => {
    expect(humanize("maxBodyKb")).toBe("Max body (KB)");
    expect(humanize("tokenUrl")).toBe("Token URL");
    expect(humanize("ttl")).toBe("TTL");
    expect(humanize("connectTimeoutMs")).toBe("Connect timeout (ms)");
    expect(humanize("p95Ms")).toBe("p95 (ms)");
    expect(humanize("qos")).toBe("QoS");
  });
  it("changes only case and punctuation, so existing translations still match", () => {
    for (const tool of Object.values(API_TOOLS))
      for (const o of tool.options ?? []) {
        const before = o.name.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
        expect(categoryTextKey(humanize(o.name)), o.name).toBe(categoryTextKey(before));
      }
  });
});
