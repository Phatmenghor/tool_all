/* Regression tests for toEngine input size limits across both text and options.input submission paths plus RFC 9562 vectors. */
import { describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import { UUID_ENGINES } from "..";
import { LIMITS } from "../core/errors";

describe("UUID toEngine input cap and known-answer vectors", () => {
  it("enforces LIMITS.maxChars when oversized input arrives through text or options.input", () => {
    const oversized = "a".repeat(LIMITS.maxChars + 1);
    const engine = UUID_ENGINES["uuid-validator"];
    expect(() => engine({ text: oversized, options: {} })).toThrow(/5000000|5,000,000|limit/i);
    expect(() => engine({ text: "", options: { input: oversized } })).toThrow(/5000000|5,000,000|limit/i);
  });

  it("matches RFC 9562 Appendix A.1 -> A.2 v1-to-v6 conversion via both text and options.input", async () => {
    const engine = UUID_ENGINES["uuid-v1-to-uuid-v6-converter"];
    const v1 = "c232ab00-9414-11ec-b3c8-9f6bdeced846";
    const expectedV6 = "1ec9414c-232a-6b00-b3c8-9f6bdeced846";

    const viaText = await engine({ text: v1, options: { direction: "v1-to-v6" } });
    expect(viaText).toBeInstanceOf(TextOut);
    expect((viaText as TextOut).text.trim()).toBe(expectedV6);

    const viaOption = await engine({ text: "", options: { input: v1, direction: "v1-to-v6" } });
    expect(viaOption).toBeInstanceOf(TextOut);
    expect((viaOption as TextOut).text.trim()).toBe(expectedV6);
  });

  it("matches RFC 9562 Appendix A.4 UUID v5 for DNS + www.example.com", async () => {
    const res = await UUID_ENGINES["uuid-v5-generator"]({
      text: "",
      options: { namespace: "dns", name: "www.example.com" },
    });
    expect(res).toBeInstanceOf(TextOut);
    expect((res as TextOut).text.trim()).toBe("2ed6657d-e927-568b-95e1-2665a8aea6a2");
  });
});
