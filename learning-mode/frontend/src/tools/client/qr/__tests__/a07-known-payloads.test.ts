import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from "@zxing/library";
import { decode } from "fast-png";
import jsQR from "jsqr";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";
import fixtures from "./golden.json";

async function pixels(blob: Blob) {
  const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
  const png = decode(bytes);
  const rgba = new Uint8ClampedArray(png.width * png.height * 4);
  const data = png.data as Uint8Array;
  const rowBytes = Math.ceil((png.width * png.depth) / 8);
  for (let i = 0; i < png.width * png.height; i++) {
    let sample: number[];
    if (png.palette) {
      // Indexed PNG: `depth`-bit palette indices packed from the high bit, each row starting on a new byte.
      const x = i % png.width;
      const byte = data[Math.floor(i / png.width) * rowBytes + Math.floor((x * png.depth) / 8)];
      sample = png.palette[(byte >> (8 - png.depth - ((x * png.depth) % 8))) & ((1 << png.depth) - 1)];
    } else {
      const offset = i * png.channels;
      sample = png.channels < 3 ? [data[offset], data[offset], data[offset]] : [...data.slice(offset, offset + png.channels)];
    }
    rgba.set([sample[0], sample[1], sample[2], sample[3] ?? 255], i * 4);
  }
  return { ...png, rgba };
}

const category = "qr-barcode-tools";
const payloads = [
  ["styled-qr-code-generator", { text: "https://example.test/café?q=茶", shape: "square" }, "https://example.test/café?q=茶"],
  ["wifi-qr-generator", { ssid: "Cafe:Guest", security: "nopass", hidden: false }, "WIFI:T:nopass;S:Cafe\\:Guest;;"],
  [
    "vcard-qr-generator",
    { firstName: "Lea", lastName: "Mey", organization: "A;B" },
    "BEGIN:VCARD\r\nVERSION:3.0\r\nN:Mey;Lea;;;\r\nFN:Lea Mey\r\nORG:A\\;B\r\nEND:VCARD",
  ],
] as const;

for (const [slug, options, expected] of payloads) {
  kat(category, slug, "Independent jsQR decode of the hand-written payload", async () => {
    const output = await run(category, slug, { ...options, format: "png" });
    const { rgba, width, height } = await pixels(output.blob);
    expect(jsQR(rgba, width, height)?.data).toBe(expected);
  });
}

kat(category, "barcode-generator", "Hand-computed EAN-8 check digit and ZXing decode", async () => {
  const output = await run(category, "barcode-generator", { value: "9638507", type: "ean8", showText: false, format: "png" });
  const { rgba, width, height } = await pixels(output.blob);
  const grayscale = Uint8ClampedArray.from({ length: width * height }, (_, index) => rgba[index * 4]);
  const image = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(grayscale, width, height)));
  const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_8]]]);
  // Weighted sum of the seven input digits is 86, so the check digit is 4.
  expect(new MultiFormatReader().decode(image, hints).getText()).toBe("96385074");
});

for (const [slug, expected, type] of [
  ["qr-code-scanner", "https://shadowtools.example", "QRCode"],
  ["barcode-scanner", "SHADOW-123", "Code128"],
] as const) {
  kat(category, slug, "Known payload in the external Python image fixture", async () => {
    const test = fixtures.cases.find((fixture) => fixture.slug === slug)!;
    const image = test.files![0];
    const file = new File([Uint8Array.from(atob(image.base64), (character) => character.charCodeAt(0))], image.name);
    const output = JSON.parse(await run(category, slug, test.options, "", [file]));
    expect(output).toMatchObject({ totalCodes: 1, images: 1, files: [{ count: 1, codes: [{ text: expected, type }] }] });
  });
}
