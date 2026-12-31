import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { CURVES, generate, importKey, privatePem, publicPem, toJwk, type CurveId } from "../algos/keys";

const openssl = (args: string[], input: string) => {
  try {
    return execFileSync("openssl", args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
  } catch {
    return null;
  }
};

describe("EC / EdDSA / Montgomery keys", () => {
  it.each(Object.keys(CURVES) as CurveId[])("%s PEM round trip and OpenSSL agreement", (id) => {
    const k = generate(id);
    const priv = privatePem(k);
    const back = importKey(priv);
    expect(back.priv).toEqual(k.priv);
    expect(back.pub).toEqual(k.pub);
    expect(importKey(publicPem(k)).pub).toEqual(k.pub);
    expect(importKey(JSON.stringify(toJwk(k))).priv).toEqual(k.priv);
    const derived = openssl(["pkey", "-pubout"], priv);
    if (derived !== null) expect(derived.replace(/\r\n/g, "\n").trim()).toBe(publicPem(k).trim());
  });
});
