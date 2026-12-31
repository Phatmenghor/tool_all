import { generateKeyPairSync, sign } from "node:crypto";
import { expect, it } from "vitest";
import { ASYM_TOOLS } from "../tools/asymmetric";

it("localizes both Ed448 verification verdicts and preserves their validity", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed448");
  const message = "Signature verification fixture";
  const options = {
    publicKey: publicKey.export({ format: "pem", type: "spki" }).toString(),
    signature: sign(null, Buffer.from(message), privateKey).toString("base64"),
  };
  const validate = (input: string) =>
    ASYM_TOOLS["ed448-signature-validator"].run({ text: input, options: { ...options, input }, files: [] });
  const previousLanguage = document.documentElement.lang;

  try {
    document.documentElement.lang = "en";
    expect(await validate(message)).toMatchObject({
      valid: true,
      result: "Signature is valid for this exact input and key.",
    });
    expect(await validate(message + "!")).toMatchObject({
      valid: false,
      result: expect.stringContaining("Signature does NOT verify"),
    });

    document.documentElement.lang = "km";
    expect(await validate(message)).toMatchObject({
      valid: true,
      result: expect.stringContaining("ហត្ថលេខាមានសុពលភាព"),
    });
    expect(await validate(message + "!")).toMatchObject({
      valid: false,
      result: expect.stringContaining("មិនអាចផ្ទៀងផ្ទាត់ហត្ថលេខាបានទេ"),
    });
  } finally {
    document.documentElement.lang = previousLanguage;
  }
});
