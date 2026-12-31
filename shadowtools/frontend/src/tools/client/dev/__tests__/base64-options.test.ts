import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { TextOut } from "@/tools/client/shared/report";

describe("Base64 encoder and decoder options", { timeout: 60000 }, () => {
  const run = async (slug: string, options: Record<string, unknown>) => {
    const engines = await loadCategoryEngines("developer-tools");
    return (await engines[slug]({ text: "", options, files: [] })) as TextOut;
  };
  it("encodes in another character set and adds a data: prefix", async () => {
    expect((await run("base64-encoder", { input: "é", charset: "latin-1" })).text.trim()).toBe("6Q==");
    expect((await run("base64-encoder", { input: "é", charset: "utf-8" })).text.trim()).toBe("w6k=");
    expect((await run("base64-encoder", { input: "hi", charset: "utf-16le" })).text.trim()).toBe("aABpAA==");
    expect((await run("base64-encoder", { input: "hi", dataUri: "text/plain" })).text.trim()).toBe("data:text/plain;base64,aGk=");
  });
  it("refuses a character Latin-1 cannot hold", async () => {
    await expect(run("base64-encoder", { input: "សួស្តី", charset: "latin-1" })).rejects.toThrow(/Latin-1/);
  });
  it("decodes to text, hex, binary, pretty JSON or another character set", async () => {
    expect((await run("base64-decoder", { input: "aGk=" })).text.trim()).toBe("hi");
    expect((await run("base64-decoder", { input: "aGk=", output: "binary" })).text.trim()).toBe("01101000 01101001");
    expect((await run("base64-decoder", { input: "aABpAA==", charset: "utf-16le" })).text.trim()).toBe("hi");
    expect((await run("base64-decoder", { input: "6Q==", charset: "latin-1" })).text.trim()).toBe("é");
    expect((await run("base64-decoder", { input: btoa('{"a":1}'), output: "json" })).text).toBe('{\n  "a": 1\n}');
    await expect(run("base64-decoder", { input: "6Q==", charset: "ascii" })).rejects.toThrow(/ascii/);
  });
});
