/* Round-trip, RFC vector and hostile-input tests for all 28 UUID Conversion tools. */
import { describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import { UUID_GROUPS } from "../groups";
import { toEngine } from "../core/spec";
import { uuidConvertTools } from "../tools/uuid-convert";

const run = async (slug: string, text: string, options: Record<string, unknown> = {}) => {
  const res = await toEngine(uuidConvertTools[slug])({ text, options: { input: text, ...options } });
  expect(res).toBeInstanceOf(TextOut);
  return (res as TextOut).text.trim();
};

const VECTORS = [
  "5df41881-3aed-3515-88a7-2f4a814cf09e",
  "017f22e2-79b0-7cc3-98c4-dc0c0c07398f",
  "c232ab00-9414-11ec-b3c8-9f6bdeced846",
  "00000000-0000-0000-0000-000000000000",
  "ffffffff-ffff-ffff-ffff-ffffffffffff",
];

describe("uuid-conversion registry", () => {
  it("implements all 28 slugs of the uuid-conversion group", () => {
    const expected = UUID_GROUPS.find((g) => g.slug === "uuid-conversion")!.tools.map(([s]) => s);
    expect(expected).toHaveLength(28);
    expect(Object.keys(uuidConvertTools).sort()).toEqual([...expected].sort());
  });
});

describe("round-trips for every conversion pair", () => {
  it("case, compact, URN and GUID (D/N/B/P/X) round-trip cleanly", async () => {
    for (const u of VECTORS) {
      const up = await run("uuid-to-uppercase", u);
      expect(up).toBe(u.toUpperCase());
      expect(await run("uuid-to-lowercase", up)).toBe(u);

      const compact = await run("uuid-to-compact-format", u);
      expect(compact).toBe(u.replace(/-/g, ""));
      expect(await run("compact-uuid-to-standard-format", compact)).toBe(u);

      const urn = await run("uuid-to-urn", u);
      expect(urn).toBe(`urn:uuid:${u}`);
      expect(await run("urn-to-uuid", urn)).toBe(u);

      for (const fmt of ["B", "D", "N", "P", "X"]) {
        const g = await run("uuid-to-guid", u, { format: fmt });
        expect(await run("guid-to-uuid", g), `${u} ${fmt}`).toBe(u);
      }
    }
  });

  it("binary and hexadecimal round-trip across styles", async () => {
    for (const u of VECTORS) {
      for (const grouping of ["byte", "field", "none"]) {
        const bits = await run("uuid-to-binary", u, { grouping });
        expect(await run("binary-to-uuid", bits), `${u} ${grouping}`).toBe(u);
      }
      for (const style of ["plain", "0x", "escaped", "spaced"]) {
        const hex = await run("uuid-to-hexadecimal", u, { style });
        expect(await run("hexadecimal-to-uuid", hex), `${u} ${style}`).toBe(u);
      }
    }
  });

  it("Base64, Base64URL, Base58 and Base62 round-trip via shared Encoding codecs", async () => {
    for (const u of VECTORS) {
      for (const byteOrder of ["standard", "microsoft"]) {
        const b64 = await run("uuid-to-base64", u, { byteOrder });
        expect(await run("base64-to-uuid", b64, { byteOrder })).toBe(u);
        const b64u = await run("uuid-to-base64url", u, { byteOrder });
        expect(await run("base64url-to-uuid", b64u, { byteOrder })).toBe(u);
      }
      for (const alphabet of ["bitcoin", "flickr", "ripple"]) {
        const b58 = await run("uuid-to-base58", u, { alphabet });
        expect(await run("base58-to-uuid", b58, { alphabet })).toBe(u);
      }
      for (const alphabet of ["digitsFirst", "lettersFirst"]) {
        const b62 = await run("uuid-to-base62", u, { alphabet });
        expect(await run("base62-to-uuid", b62, { alphabet })).toBe(u);
      }
    }
  });

  it("integer, byte array and SQL binary round-trip cleanly", async () => {
    expect(await run("uuid-to-integer", "00000000-0000-0000-0000-000000000000")).toBe("0");
    expect(await run("uuid-to-integer", "ffffffff-ffff-ffff-ffff-ffffffffffff", { signed: true })).toBe("-1");
    for (const u of VECTORS) {
      for (const endian of ["big", "little"]) {
        for (const signed of [false, true]) {
          const n = await run("uuid-to-integer", u, { endian, signed });
          expect(await run("integer-to-uuid", n, { endian, signed }), `${u} ${endian} ${signed}`).toBe(u);
        }
      }
      for (const style of ["json", "hex", "signed", "c", "python"]) {
        const arr = await run("uuid-to-byte-array", u, { style });
        expect(await run("byte-array-to-uuid", arr), `${u} ${style}`).toBe(u);
      }
      const mysql = await run("uuid-to-sql-binary", u, { dialect: "mysql", swapTime: true });
      expect(await run("sql-binary-to-uuid", mysql, { byteOrder: "mysql-swap" })).toBe(u);
      const pg = await run("uuid-to-sql-binary", u, { dialect: "postgresql" });
      expect(await run("sql-binary-to-uuid", pg, { byteOrder: "standard" })).toBe(u);
      const mssql = await run("uuid-to-sql-binary", u, { dialect: "sqlserver" });
      expect(await run("sql-binary-to-uuid", mssql, { byteOrder: "microsoft" })).toBe(u);
      const ora = await run("uuid-to-sql-binary", u, { dialect: "oracle" });
      expect(await run("sql-binary-to-uuid", ora, { byteOrder: "standard" })).toBe(u);
      const sq = await run("uuid-to-sql-binary", u, { dialect: "sqlite" });
      expect(await run("sql-binary-to-uuid", sq, { byteOrder: "standard" })).toBe(u);
    }
  });

  it("RFC 9562 Appendix A.1 <-> A.2 v1-to-v6 and byte-order conversions are exact", async () => {
    const v1 = "c232ab00-9414-11ec-b3c8-9f6bdeced846";
    const v6 = "1ec9414c-232a-6b00-b3c8-9f6bdeced846";
    expect(await run("uuid-v1-to-uuid-v6-converter", v1)).toBe(v6);
    expect(await run("uuid-v1-to-uuid-v6-converter", v6, { direction: "v6-to-v1" })).toBe(v1);

    // Microsoft mixed-endian swaps bytes 0..3, 4..5, 6..7 and leaves 8..15 untouched
    const ms = await run("uuid-byte-order-converter", "5df41881-3aed-3515-88a7-2f4a814cf09e", {
      fromOrder: "standard",
      toOrder: "microsoft",
    });
    expect(ms).toBe("8118f45d-ed3a-1535-88a7-2f4a814cf09e");
    expect(await run("uuid-byte-order-converter", ms, { fromOrder: "microsoft", toOrder: "standard" })).toBe(
      "5df41881-3aed-3515-88a7-2f4a814cf09e",
    );
  });
});

describe("hostile and invalid inputs", () => {
  it("rejects malformed values, wrong lengths, overflows and wrong versions", async () => {
    await expect(run("urn-to-uuid", VECTORS[0])).rejects.toThrow();
    await expect(run("binary-to-uuid", "0101")).rejects.toThrow();
    await expect(run("binary-to-uuid", "2".repeat(128))).rejects.toThrow();
    await expect(run("hexadecimal-to-uuid", "0x1234")).rejects.toThrow();
    await expect(run("base64-to-uuid", "AAAA")).rejects.toThrow();
    await expect(run("base64url-to-uuid", "XfQYgTrtNRWIpy9KgUzwng+/")).rejects.toThrow();
    await expect(run("base58-to-uuid", "0OIl")).rejects.toThrow();
    await expect(run("base58-to-uuid", "z".repeat(40))).rejects.toThrow();
    await expect(run("base62-to-uuid", "z".repeat(40))).rejects.toThrow();
    await expect(run("integer-to-uuid", (1n << 128n).toString())).rejects.toThrow();
    await expect(run("integer-to-uuid", "-1")).rejects.toThrow();
    await expect(run("byte-array-to-uuid", "[1, 2, 3]")).rejects.toThrow();
    await expect(run("byte-array-to-uuid", `[${Array(16).fill(300).join(",")}]`)).rejects.toThrow();
    await expect(run("sql-binary-to-uuid", "SELECT 1")).rejects.toThrow();
    await expect(run("uuid-v1-to-uuid-v6-converter", VECTORS[0])).rejects.toThrow();
    await expect(run("uuid-to-uppercase", "\u0000\uD800")).rejects.toThrow();
  });
});
