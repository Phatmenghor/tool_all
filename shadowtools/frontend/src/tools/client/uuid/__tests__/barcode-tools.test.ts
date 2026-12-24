/* Barcode tools: published vectors through the real engines, round trips, generated numbers re-validated, hostile input. */
import { describe, expect, it } from "vitest";
import { gs1Valid, isbn10Valid, issnValid, luhnValid } from "../core/check";
import { withDeterministicEnv } from "../core/env";
import { toEngine } from "../core/spec";
import { TextOut } from "../../shared/report";
import { barcodeTools } from "../tools/barcode";

type Row = Record<string, unknown>;
const call = async (slug: string, options: Record<string, unknown>, text = "") =>
  withDeterministicEnv(() => toEngine(barcodeTools[slug])({ text, options: { ...options, ...(text ? { input: text } : {}) } }));
const rows = async (slug: string, options: Record<string, unknown>, text: string) =>
  ((await call(slug, options, text)) as { results: Row[] }).results;
const lines = async (slug: string, options: Record<string, unknown>) => {
  const r = (await call(slug, options)) as TextOut;
  expect(r).toBeInstanceOf(TextOut);
  return r.text.trim().split("\n");
};

describe("catalogue", () => {
  it("implements the 20 manifest tools", () => {
    expect(Object.keys(barcodeTools).sort()).toEqual(
      [
        "ean-8-generator-validator",
        "ean-13-generator-validator",
        "upc-a-generator-validator",
        "upc-e-generator-validator",
        "isbn-10-generator-validator",
        "isbn-13-generator-validator",
        "isbn-10-to-isbn-13-converter",
        "issn-generator-validator",
        "gtin-generator-validator",
        "gs1-check-digit-calculator",
        "sscc-generator-validator",
        "luhn-check-digit-calculator",
        "luhn-validator",
        "verhoeff-check-digit-calculator",
        "verhoeff-validator",
        "damm-check-digit-calculator",
        "damm-validator",
        "modulo-10-check-digit-calculator",
        "modulo-11-check-digit-calculator",
        "custom-check-digit-generator",
      ].sort(),
    );
  });
});

describe("EAN, UPC, GTIN", () => {
  it("validates published numbers and explains the failures", async () => {
    const r = await rows(
      "ean-13-generator-validator",
      { mode: "validate" },
      "4006381333931\n4006381333932\n40063813339\n40063a1333931\n978-0-306-40615-7",
    );
    expect(r.map((x) => x.status)).toEqual(["ok", "bad-check-digit", "wrong-length", "not-digits", "ok"]);
    expect(r[1].expectedCheckDigit).toBe(1);
    expect(r[1].expectedNumber).toBe("4006381333931");
    expect(r[4].use).toBe("ISBN (Bookland)");
    expect(r[0].gtin14).toBe("04006381333931");
    expect((await rows("ean-8-generator-validator", { mode: "validate" }, "73513537"))[0].status).toBe("ok");
    const upc = await rows("upc-a-generator-validator", { mode: "validate" }, "036000291452");
    expect(upc[0]).toMatchObject({ status: "ok", type: "GTIN-12", use: "regular items" });
  });
  it("completes numbers that lack the check digit", async () => {
    const r = await rows("gtin-generator-validator", { mode: "complete" }, "400638133393\n03600029145\n1061414100041\n7351353");
    expect(r.map((x) => x.number)).toEqual(["4006381333931", "036000291452", "10614141000415", "73513537"]);
    expect(r.map((x) => x.type)).toEqual(["GTIN-13", "GTIN-12", "GTIN-14", "GTIN-8"]);
  });
  it("generates only valid numbers that start in the restricted range, never repeating a claim of registration", async () => {
    const list = await lines("ean-13-generator-validator", { mode: "generate", count: 200 });
    expect(list).toHaveLength(200);
    for (const n of list) {
      expect(n).toMatch(/^200[0-9]{10}$/);
      expect(gs1Valid(n)).toBe(true);
    }
    const meta = ((await call("ean-13-generator-validator", { mode: "generate", count: 1 })) as TextOut).meta;
    expect(meta.assigned).toBe(false);
    expect(String(meta.notice)).toMatch(/not registered/);
    for (const [len, start] of [
      [8, "2"],
      [12, "4"],
      [14, "1200"],
    ] as const) {
      for (const n of await lines("gtin-generator-validator", { mode: "generate", length: String(len), count: 20 })) {
        expect(n).toHaveLength(len);
        expect(n.startsWith(start)).toBe(true);
        expect(gs1Valid(n)).toBe(true);
      }
    }
    for (const n of await lines("upc-a-generator-validator", { mode: "generate", count: 20, prefix: "0123" }))
      expect(n.startsWith("0123") && gs1Valid(n) && n.length === 12).toBe(true);
  });
  it("rejects a prefix that is too long or not numeric", async () => {
    await expect(call("ean-8-generator-validator", { mode: "generate", prefix: "12345678" })).rejects.toThrow();
    await expect(call("ean-13-generator-validator", { mode: "generate", prefix: "20x" })).rejects.toThrow();
    await expect(call("ean-13-generator-validator", { mode: "generate", prefix: "\u0661\u0662" })).rejects.toThrow();
  });
  it("UPC-E expands, compresses and generates valid pairs", async () => {
    const v = await rows("upc-e-generator-validator", { mode: "validate" }, "01234565\n04252614\n01234566\n21234565\n012345000065");
    expect(v.map((x) => x.status)).toEqual(["ok", "ok", "bad-check-digit", "bad-number-system", "wrong-length"]);
    expect(v[0].upcA).toBe("012345000065");
    const c = await rows("upc-e-generator-validator", { mode: "convert" }, "012345000065\n042100005264\n036000291452\n01234565");
    expect(c.map((x) => x.status)).toEqual(["ok", "ok", "not-compressible", "ok"]);
    expect(c[0].upcE).toBe("01234565");
    for (const e of await lines("upc-e-generator-validator", { mode: "generate", count: 100, numberSystem: "1" })) {
      expect(e).toMatch(/^1[0-9]{7}$/);
      const back = (await rows("upc-e-generator-validator", { mode: "validate" }, e))[0];
      expect(back.status).toBe("ok");
      expect(gs1Valid(String(back.upcA))).toBe(true);
    }
  });
});

describe("ISBN and ISSN", () => {
  it("validates, completes and generates ISBN-10", async () => {
    const r = await rows(
      "isbn-10-generator-validator",
      { mode: "validate" },
      "0-306-40615-2\n080442957X\n0306406153\n030640615\n0306406x52",
    );
    expect(r.map((x) => x.status)).toEqual(["ok", "ok", "bad-check-digit", "wrong-length", "not-digits"]);
    expect(r[0].isbn13).toBe("9780306406157");
    expect((await rows("isbn-10-generator-validator", { mode: "complete" }, "030640615"))[0].number).toBe("0306406152");
    expect((await rows("isbn-10-generator-validator", { mode: "complete" }, "08044295X"))[0].status).toBe("not-digits");
    for (const n of await lines("isbn-10-generator-validator", { mode: "generate", count: 100, prefix: "0" })) {
      expect(isbn10Valid(n)).toBe(true);
      expect(n[0]).toBe("0");
    }
  });
  it("validates and generates ISBN-13 and refuses the ISMN prefix", async () => {
    const r = await rows(
      "isbn-13-generator-validator",
      { mode: "validate" },
      "978-0-306-40615-7\n9780306406158\n9790306406156\n9770306406157",
    );
    expect(r.map((x) => x.status)).toEqual(["ok", "bad-check-digit", "bad-prefix", "bad-prefix"]);
    expect(r[0].isbn10).toBe("0306406152");
    for (const n of await lines("isbn-13-generator-validator", { mode: "generate", count: 50, prefix: "979" }))
      expect(n.startsWith("979") && gs1Valid(n)).toBe(true);
    await expect(call("isbn-13-generator-validator", { mode: "generate", prefix: "977" })).rejects.toThrow();
  });
  it("converts ISBN-10 and 978 ISBN-13 in both directions", async () => {
    const r = await rows("isbn-10-to-isbn-13-converter", {}, "0306406152\n9780306406157\n9791234567896\n0306406153\n080442957X");
    expect(r.map((x) => x.status)).toEqual(["ok", "ok", "not-convertible", "bad-check-digit", "ok"]);
    expect(r[0].isbn13).toBe("9780306406157");
    expect(r[1].isbn10).toBe("0306406152");
    expect(gs1Valid(String(r[4].isbn13))).toBe(true);
    const to13 = await rows("isbn-10-to-isbn-13-converter", { direction: "to13" }, "9780306406157");
    expect(to13[0].status).toBe("wrong-direction");
  });
  it("validates ISSN, derives the EAN-13 and generates valid ISSN", async () => {
    const r = await rows("issn-generator-validator", { mode: "validate" }, "0317-8471\n2049-3630\n2049-3631\n0000-006X");
    expect(r.map((x) => x.status)).toEqual(["ok", "ok", "bad-check-digit", "ok"]);
    expect(r[0].issn).toBe("0317-8471");
    expect(String(r[0].ean13)).toMatch(/^977031784700[0-9]$/);
    expect(gs1Valid(String(r[0].ean13))).toBe(true);
    for (const n of await lines("issn-generator-validator", { mode: "generate", count: 100 }))
      expect(issnValid(n.replace("-", ""))).toBe(true);
  });
});

describe("SSCC", () => {
  it("validates the published SSCC and splits its parts", async () => {
    const r = await rows("sscc-generator-validator", { mode: "validate" }, "106141412345678908\n106141412345678909\n1061414123456789");
    expect(r.map((x) => x.status)).toEqual(["ok", "bad-check-digit", "wrong-length"]);
    expect(r[0]).toMatchObject({ extensionDigit: "1", companyPrefixAndSerial: "0614141234567890", type: "SSCC" });
  });
  it("generates sequential serials from a start value and random ones otherwise, all valid", async () => {
    const seq = await lines("sscc-generator-validator", {
      mode: "generate",
      count: 3,
      extension: 3,
      companyPrefix: "2012345",
      startSerial: "7",
    });
    expect(seq.map((n) => n.slice(0, 17))).toEqual(["32012345000000007", "32012345000000008", "32012345000000009"]);
    for (const n of [...seq, ...(await lines("sscc-generator-validator", { mode: "generate", count: 50 }))]) {
      expect(n).toHaveLength(18);
      expect(gs1Valid(n)).toBe(true);
    }
  });
  it("rejects bad prefixes and overflowing serials", async () => {
    for (const o of [
      { companyPrefix: "12" },
      { companyPrefix: "1234567890123" },
      { companyPrefix: "abcdef" },
      { companyPrefix: "2000000", startSerial: "9".repeat(10) },
      { companyPrefix: "2000000", startSerial: "999999999", count: 5 },
      { startSerial: "-1" },
    ])
      await expect(call("sscc-generator-validator", { mode: "generate", ...o }), JSON.stringify(o)).rejects.toThrow();
  });
});

describe("GS1 calculator and check digit tools", () => {
  it("completes any GS1 length and validates", async () => {
    const r = await rows("gs1-check-digit-calculator", { mode: "complete" }, "400638133393\n10614141234567890\n1");
    expect(r.map((x) => x.number)).toEqual(["4006381333931", "106141412345678908", "17"]);
    expect((await rows("gs1-check-digit-calculator", { mode: "validate" }, "4006381333932"))[0].status).toBe("bad-check-digit");
  });
  it("Luhn, Verhoeff and Damm calculators and validators", async () => {
    const lu = (await call("luhn-check-digit-calculator", {}, "7992739871\n12x")) as { output: string; results: Row[]; failed: number };
    expect(lu.output).toBe("79927398713");
    expect(lu.failed).toBe(1);
    expect(((await call("luhn-check-digit-calculator", { output: "check" }, "7992739871")) as { output: string }).output).toBe("3");
    expect(((await call("verhoeff-check-digit-calculator", {}, "236\n12345")) as { output: string }).output).toBe("2363\n123451");
    expect(((await call("damm-check-digit-calculator", {}, "572")) as { output: string }).output).toBe("5724");
    expect((await rows("luhn-validator", {}, "79927398713\n79927398710\n7"))[0].valid).toBe(true);
    expect((await rows("luhn-validator", {}, "79927398713\n79927398710\n7")).map((x) => x.status)).toEqual([
      "ok",
      "bad-check-digit",
      "wrong-length",
    ]);
    expect((await rows("verhoeff-validator", {}, "2363\n2364")).map((x) => x.status)).toEqual(["ok", "bad-check-digit"]);
    expect((await rows("damm-validator", {}, "5724\n5725")).map((x) => x.status)).toEqual(["ok", "bad-check-digit"]);
    expect(luhnValid("79927398713")).toBe(true);
  });
  it("rejects hostile lines row by row and never throws on them", async () => {
    const hostile = ["\u0661\u0662\u0663", "\uff11\uff12", "12\u000034", "+123", "1e5", "x".repeat(5000), "9".repeat(5000)];
    for (const slug of [
      "luhn-validator",
      "verhoeff-validator",
      "damm-validator",
      "luhn-check-digit-calculator",
      "ean-13-generator-validator",
      "isbn-10-generator-validator",
    ]) {
      const r = await rows(slug, { mode: "validate" }, hostile.join("\n"));
      expect(
        r.slice(0, 5).every((x) => x.status !== "ok"),
        slug,
      ).toBe(true);
      expect(r[5].status === "too-long" || r[5].status === "not-digits").toBe(true);
    }
  });
  it("refuses empty input and more than 100,000 lines", async () => {
    await expect(call("luhn-validator", {}, "   \n \n")).rejects.toThrow();
    await expect(call("luhn-validator", {}, "1\n".repeat(100_001))).rejects.toThrow();
    expect(((await call("luhn-validator", {}, "18\n".repeat(100_000))) as { total: number }).total).toBe(100_000);
  });
});

describe("weighted modulus tools", () => {
  it("Modulo 10 reproduces GS1 and ICAO 9303", async () => {
    expect(((await call("modulo-10-check-digit-calculator", {}, "400638133393")) as { output: string }).output).toBe("4006381333931");
    expect(
      (
        (await call("modulo-10-check-digit-calculator", { weights: "7,3,1", direction: "left", method: "remainder" }, "740812")) as {
          output: string;
        }
      ).output,
    ).toBe("7408122");
    expect(
      ((await call("modulo-10-check-digit-calculator", { weights: "2,1", digitSum: true }, "7992739871")) as { output: string }).output,
    ).toBe("79927398713");
  });
  it("Modulo 11 reproduces ISBN-10 and ISSN with X, 0 or rejection for ten", async () => {
    expect(
      (
        (await call("modulo-11-check-digit-calculator", { weights: "2,3,4,5,6,7,8,9,10" }, "030640615\n08044295")) as { output: string }
      ).output.split("\n")[0],
    ).toBe("0306406152");
    const w = "2,3,4,5,6,7,8";
    expect(((await call("modulo-11-check-digit-calculator", { weights: w }, "0000006")) as { output: string }).output).toBe("0000006X");
    expect(((await call("modulo-11-check-digit-calculator", { weights: w, tenAs: "0" }, "0000006")) as { output: string }).output).toBe(
      "00000060",
    );
    const rejected = await rows("modulo-11-check-digit-calculator", { weights: w, tenAs: "error" }, "0000006");
    expect(rejected[0].status).toBe("no-check-digit");
    expect(
      (await rows("modulo-11-check-digit-calculator", { weights: w, mode: "validate" }, "0000006X\n0000006x\n00000060"))[0].status,
    ).toBe("ok");
    expect((await rows("modulo-11-check-digit-calculator", { weights: w, mode: "validate" }, "0000006x"))[0].status).toBe("ok");
    expect((await rows("modulo-11-check-digit-calculator", { weights: w, mode: "validate" }, "00000060"))[0].status).toBe(
      "bad-check-digit",
    );
  });
  it("custom generator supports other moduli, symbols and validates its own output", async () => {
    const opts = { weights: "5,3,1", modulus: 13, symbols: "0123456789ABC", digitSum: true };
    const out = ((await call("custom-check-digit-generator", opts, "20260101\n55")) as { output: string }).output.split("\n");
    const back = await rows("custom-check-digit-generator", { ...opts, mode: "validate" }, out.join("\n"));
    expect(back.every((x) => x.status === "ok")).toBe(true);
    const wrong = await rows(
      "custom-check-digit-generator",
      { ...opts, mode: "validate" },
      `${out[0].slice(0, -1)}${out[0].endsWith("A") ? "B" : "A"}`,
    );
    expect(wrong[0].status).toBe("bad-check-digit");
  });
  it("custom generator rejects an inconsistent modulus, symbols and weights", async () => {
    for (const o of [
      { modulus: 13 },
      { modulus: 1 },
      { modulus: 98 },
      { symbols: "0012345678" },
      { weights: "x" },
      { modulus: 10, symbols: "012345678" },
    ])
      await expect(call("custom-check-digit-generator", o, "123"), JSON.stringify(o)).rejects.toThrow();
  });
});
