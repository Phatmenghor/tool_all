import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { TextOut } from "@/tools/client/shared/report";

describe("JWT Generator", { timeout: 60000 }, () => {
  it("creates a token that the decoder reads and verifies with the same secret", async () => {
    const engines = await loadCategoryEngines("developer-tools");
    const run = (slug: string, options: Record<string, unknown>) => engines[slug]({ text: "", options, files: [] }) as Promise<TextOut>;
    const secret = "a-long-secret-for-testing-0123456789";
    const made = await run("jwt-generator", { payload: '{"sub":"42","name":"Sok"}', secret, algorithm: "HS384", expiresInMinutes: 5 });
    const token = made.text.trim();
    expect(token.split(".")).toHaveLength(3);
    const back = await run("jwt-decoder", { input: token, secret });
    expect(back.text).toContain('"sub": "42"');
    expect(back.text).toContain("VERIFIED");
    expect(back.text).toContain("HS384");
    expect(back.text).toContain('"exp"');
  });
  it("needs a secret and a JSON object payload", async () => {
    const engines = await loadCategoryEngines("developer-tools");
    const go = async (options: Record<string, unknown>) => engines["jwt-generator"]({ text: "", options, files: [] });
    await expect(go({ payload: '{"a":1}' })).rejects.toThrow(/secret/);
    await expect(go({ payload: "not json", secret: "x" })).rejects.toThrow();
    await expect(go({ payload: "[1,2]", secret: "x" })).rejects.toThrow(/object/);
  });
});
