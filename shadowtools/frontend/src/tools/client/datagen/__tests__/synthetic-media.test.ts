/* Synthetic-only guarantees for banking, health and personal tools plus real file signatures for every binary generator. */
import { describe, expect, it } from "vitest";
import { DG_TOOLS } from "..";
import { toEngine } from "../core/spec";
import { FileOut, TextOut } from "../../shared/report";
import { TEST_CARDS } from "../core/banks";

const call = async (slug: string, options: Record<string, unknown>, text = "") => toEngine(DG_TOOLS[slug])({ text, options });
const textOf = async (slug: string, options: Record<string, unknown>, text = "") => {
  const r = await call(slug, options, text);
  if (!(r instanceof TextOut)) throw new Error(`${slug} did not return text`);
  return r.text;
};
const bytesOf = async (slug: string, options: Record<string, unknown>) => {
  const r = await call(slug, options);
  if (!(r instanceof FileOut)) throw new Error(`${slug} did not return a file`);
  return new Uint8Array(await r.blob.arrayBuffer());
};
const ascii = (b: Uint8Array, from: number, len: number) => String.fromCharCode(...b.slice(from, from + len));

describe("synthetic data only", () => {
  it("cards are published provider test numbers", async () => {
    const rows = JSON.parse(await textOf("credit-card-test-number-generator", { count: 30, seed: "c" })) as {
      number: string;
      testOnly: boolean;
    }[];
    expect(rows).toHaveLength(30);
    const allowed = new Set(TEST_CARDS.map(([, pan]) => pan.replace(/\s/g, "")));
    for (const r of rows) {
      expect(r.testOnly).toBe(true);
      expect(allowed.has(r.number.replace(/\s/g, "")), r.number).toBe(true);
    }
  });
  it("IBAN uses the ZZ test country and a valid checksum, SWIFT starts with TEST", async () => {
    const iban = await textOf("iban-test-data-generator", { count: 10, seed: "i" });
    const found = iban.match(/ZZ\d{2}[A-Z0-9]{8,30}/g) ?? [];
    expect(found.length).toBeGreaterThan(5);
    for (const v of found) {
      const r = (v.slice(4) + v.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
      let rem = 0;
      for (const ch of r) rem = (rem * 10 + Number(ch)) % 97;
      expect(rem, v).toBe(1);
    }
    expect(await textOf("swift-bic-format-test-data-generator", { count: 10, seed: "s" })).toMatch(/TEST[A-Z0-9]{4,}/);
  });
  it("emails use reserved domains and health codes are SYN-prefixed", async () => {
    const mail = JSON.parse(await textOf("fake-email-generator", { count: 40, seed: "e" })) as { email: string; companyEmail: string }[];
    expect(mail).toHaveLength(40);
    for (const m of mail)
      for (const addr of [m.email, m.companyEmail])
        expect(addr).toMatch(/@[a-z0-9.-]*(example\.(com|org|net)|\.test|\.invalid|\.example)$/);
    const health = await textOf("medical-record-test-data-generator", { count: 10, seed: "h", format: "json" });
    expect(health).toMatch(/SYN-/);
  });
  it("Khmer names appear for the Khmer locale", async () => {
    expect(await textOf("khmer-name-generator", { count: 10, seed: "k" })).toMatch(/[\u1780-\u17ff]/);
    expect(await textOf("cambodia-address-generator", { count: 5, seed: "k", format: "json" })).toMatch(
      /[\u1780-\u17ff]|Phnom Penh|Siem Reap|Battambang/,
    );
  });
});

describe("real binary files", () => {
  it("PNG, JPEG, GIF, WebP carry valid signatures", async () => {
    const png = await bytesOf("test-png-generator", { seed: "a", width: 64, height: 48 });
    expect([...png.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const jpg = await bytesOf("test-jpeg-generator", { seed: "a", width: 64, height: 48 });
    expect([...jpg.slice(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect([...jpg.slice(-2)]).toEqual([0xff, 0xd9]);
    const gif = await bytesOf("test-gif-generator", { seed: "a", width: 32, height: 32 });
    expect(ascii(gif, 0, 6)).toMatch(/^GIF8[79]a$/);
    const webp = await bytesOf("test-webp-generator", { seed: "a", width: 32, height: 32 });
    expect(ascii(webp, 0, 4)).toBe("RIFF");
    expect(ascii(webp, 8, 4)).toBe("WEBP");
    expect(ascii(webp, 12, 4)).toBe("VP8L");
  });
  it("PDF, DOCX, XLSX and ZIP are real containers", async () => {
    expect(ascii(await bytesOf("test-pdf-generator", { seed: "a" }), 0, 5)).toBe("%PDF-");
    for (const slug of ["test-word-document-generator", "test-excel-file-generator", "test-zip-file-generator"]) {
      const b = await bytesOf(slug, { seed: "a" });
      expect(ascii(b, 0, 2), slug).toBe("PK");
    }
  });
  it("WAV and AVI have RIFF headers", async () => {
    const wav = await bytesOf("sample-audio-generator", { seed: "a" });
    expect(ascii(wav, 0, 4)).toBe("RIFF");
    expect(ascii(wav, 8, 4)).toBe("WAVE");
    const avi = await bytesOf("sample-video-generator", { seed: "a", format: "avi", seconds: 1, fps: 5, width: 64, height: 48 });
    expect(ascii(avi, 0, 4)).toBe("RIFF");
    expect(ascii(avi, 8, 4)).toBe("AVI ");
  });
  it("SVG placeholder and subtitle files are well formed text", async () => {
    expect(new TextDecoder().decode(await bytesOf("svg-placeholder-generator", { seed: "a" }))).toMatch(/^<svg[\s\S]*<\/svg>\s*$/);
    expect(await textOf("test-subtitle-file-generator", { seed: "a", format: "srt" })).toMatch(/^1\n\d\d:\d\d:\d\d,\d{3} --> /);
  });
});
