// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { QR_ENGINES } from "..";
import { FileOut, TextOut } from "../../shared/report";

afterEach(() => document.documentElement.removeAttribute("lang"));
const setLang = (l: string) => void (document.documentElement.lang = l);
const KHMER = /[\u1780-\u17ff]/;
const note = (r: unknown) =>
  String(((r instanceof TextOut ? r.meta : r instanceof FileOut ? r.summary : {}) as Record<string, unknown>).note ?? "");

it("barcode notes are Khmer in km and byte-identical English otherwise", async () => {
  const cases: Array<[Record<string, unknown>, string]> = [
    [{ type: "isbn10", value: "0306406152" }, "An ISBN-10 is printed as the EAN-13 barcode 9780306406157."],
    [{ type: "itf", value: "123" }, "ITF needs an even number of digits, so a leading 0 was added."],
    [{ type: "code39", value: "abc" }, "Letters were turned into capitals."],
  ];
  for (const [o, english] of cases) {
    setLang("en");
    expect(note(await QR_ENGINES["barcode-generator"]({ options: { format: "svg", ...o } } as never))).toBe(english);
    setLang("km");
    const k = note(await QR_ENGINES["barcode-generator"]({ options: { format: "svg", ...o } } as never));
    expect(k).toMatch(KHMER);
    expect(k).not.toMatch(/[a-z]{4,}/);
  }
  setLang("km");
  expect(
    note(await QR_ENGINES["barcode-generator"]({ options: { type: "isbn10", value: "0306406152", format: "svg" } } as never)),
  ).toContain("9780306406157");
});

it("scanner 'no code found' note is Khmer in km and English otherwise", async () => {
  setLang("en");
  const qr = (await QR_ENGINES["wifi-qr-generator"]({
    options: { ssid: "Home", password: "password1", format: "png" },
  } as never)) as FileOut;
  const png = new File([qr.blob], "q.png", { type: "image/png" });
  const scan = async () =>
    JSON.parse(((await QR_ENGINES["barcode-scanner"]({ options: { includeQr: false }, files: [png] } as never)) as TextOut).text);
  const e = await scan();
  expect(e.totalCodes).toBe(0);
  expect(e.note).toBe("No code was found. Try a sharper, larger picture with the whole code in view and a plain border around it.");
  setLang("km");
  const k = await scan();
  expect(k.note).toMatch(KHMER);
  expect(k.note).not.toMatch(/[a-z]{4,}/);
});

it("styled QR and wifi notes are Khmer in km", async () => {
  setLang("km");
  const r = await QR_ENGINES["wifi-qr-generator"]({
    options: { ssid: "Home", password: "password1", dark: "#ffffff", light: "#000000", format: "svg" },
  } as never);
  expect(note(r)).toMatch(KHMER);
  expect(note(r)).not.toMatch(/[a-z]{4,}/);
});
