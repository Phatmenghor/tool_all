import { describe, expect, it } from "vitest";
import { ecdsaDerToRaw, ecdsaRawToDer } from "../algos/der";

const hex = (u: Uint8Array) => Buffer.from(u).toString("hex");
const raw = (r: string, s: string) => Uint8Array.from(Buffer.from(r + s, "hex"));

describe("ECDSA raw to DER uses minimal INTEGER encoding", () => {
  const body = "11".repeat(31);
  it("drops a leading zero byte that is not needed for the sign bit", () => {
    expect(hex(ecdsaRawToDer(raw("00" + body, "22".repeat(32))))).toBe(`3043021f${body}0220${"22".repeat(32)}`);
  });
  it("keeps the zero byte when the next byte has the high bit set", () => {
    expect(hex(ecdsaRawToDer(raw("0080" + "11".repeat(30), "22".repeat(32))))).toBe(
      `30440220 0080${"11".repeat(30)}0220${"22".repeat(32)}`.replace(" ", ""),
    );
  });
  it("adds a zero byte for a high first byte", () => {
    expect(hex(ecdsaRawToDer(raw("ff" + "11".repeat(31), "22".repeat(32))))).toBe(
      `30450221 00ff${"11".repeat(31)}0220${"22".repeat(32)}`.replace(" ", ""),
    );
  });
  it("round-trips signatures whose r starts with zero bytes", () => {
    for (const lead of ["00", "0000"]) {
      const r = lead + "11".repeat(32 - lead.length / 2);
      const original = raw(r, "22".repeat(32));
      expect(hex(ecdsaDerToRaw(ecdsaRawToDer(original), 32))).toBe(hex(original));
    }
  });
});
