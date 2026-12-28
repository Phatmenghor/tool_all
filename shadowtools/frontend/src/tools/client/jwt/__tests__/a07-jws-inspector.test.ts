import { Buffer } from "node:buffer";
import { createHmac } from "node:crypto";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

kat("jwt-tools", "jws-inspector", "RFC 7515 compact serialization with Node Buffer and HMAC", async () => {
  const header = { alg: "HS256", kid: "fixture" };
  const payload = { message: "café", active: false };
  const text = JSON.stringify(payload);
  const segments = [Buffer.from(JSON.stringify(header)).toString("base64url"), Buffer.from(text).toString("base64url")];
  const input = segments.join(".");
  const signature = createHmac("sha256", Buffer.alloc(32, 1)).update(input).digest("base64url");
  expect(await run("jwt-tools", "jws-inspector", { jws: `${input}.${signature}` })).toMatchObject({
    verification: { performed: false },
    header: { serialization: "compact", headers: [{ algorithm: "HS256", kid: "fixture", protectedHeader: header }] },
    payload: { encoding: "Base64URL", text, json: payload, bytes: Buffer.byteLength(text), base64url: segments[1] },
  });
});
