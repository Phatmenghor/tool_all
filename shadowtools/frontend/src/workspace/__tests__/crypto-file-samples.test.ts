import { describe, expect, it } from "vitest";
import fileSamples from "../screens/crypto/file-samples.json";

type FileSample = { file?: { name: string; base64: string }; options?: Record<string, unknown> };

describe("crypto file-tool samples", () => {
  it("gives every file tool a sample file so the Try a sample button always shows", () => {
    const empty = Object.entries(fileSamples as Record<string, FileSample>)
      .filter(([, sample]) => !sample.file?.name || !sample.file.base64)
      .map(([slug]) => slug);
    expect(empty).toEqual([]);
  });

  it("runs the PGP file tool with a message password, not an empty form", () => {
    const sample = (fileSamples as Record<string, FileSample>)["pgp-file-encryption-decryption"];
    expect(sample.options).toMatchObject({ operation: "encrypt" });
    expect(String(sample.options?.messagePassword ?? "")).not.toBe("");
  });
});
