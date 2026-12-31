import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

kat("encoding-tools", "ascii-character-table", "RFC 20 with Unicode Control Pictures and native radix conversion", async () => {
  const output = await run("encoding-tools", "ascii-character-table", { view: "printable" }, "");
  expect(output.rows).toBe(95);
  expect(output.characters.map(({ dec, char, hex, oct, bin }: Record<string, unknown>) => ({ dec, char, hex, oct, bin }))).toEqual(
    Array.from({ length: 95 }, (_, index) => {
      const dec = index + 32;
      // The table renders the ASCII space with Unicode SYMBOL FOR SPACE (U+2420).
      return {
        dec,
        char: dec === 32 ? "\u2420" : String.fromCharCode(dec),
        hex: dec.toString(16).toUpperCase().padStart(2, "0"),
        oct: dec.toString(8).padStart(3, "0"),
        bin: dec.toString(2).padStart(8, "0"),
      };
    }),
  );
});
