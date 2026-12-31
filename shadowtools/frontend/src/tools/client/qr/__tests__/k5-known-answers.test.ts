import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from "@zxing/library";
import { decode } from "fast-png";
import jsQR from "jsqr";
import { expect, it } from "vitest";
import { QR_ENGINES } from "..";
import { FileOut, TextOut } from "../../shared/report";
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

it.each([
  ["styled-qr-code-generator", { text: "https://store.test/item/24", shape: "square" }, "https://store.test/item/24"],
  [
    "wifi-qr-generator",
    { ssid: "Guest; WiFi", security: "nopass", password: "old\npassword", hidden: true },
    "WIFI:T:nopass;S:Guest\\; WiFi;H:true;;",
  ],
  [
    "vcard-qr-generator",
    { firstName: "Ada", lastName: "River", organization: "Books, Inc." },
    "BEGIN:VCARD\r\nVERSION:3.0\r\nN:River;Ada;;;\r\nFN:Ada River\r\nORG:Books\\, Inc.\r\nEND:VCARD",
  ],
])("%s stores the expected payload as read by an independent QR decoder", async (slug, options, payload) => {
  const result = await QR_ENGINES[slug as string]({ text: "", options: { ...(options as object), format: "png" } });
  expect(result).toBeInstanceOf(FileOut);
  const { rgba, width, height } = await pixels((result as FileOut).blob);
  expect(jsQR(rgba, width, height)?.data).toBe(payload);
});

it("barcode-generator computes the EAN-13 check digit and encodes readable bars", async () => {
  const result = await QR_ENGINES["barcode-generator"]({
    text: "",
    options: { type: "ean13", value: "400638133393", format: "png", showText: false },
  });
  expect(result).toBeInstanceOf(FileOut);
  const { rgba, width, height } = await pixels((result as FileOut).blob);
  const luminance = Uint8ClampedArray.from({ length: width * height }, (_, i) => rgba[4 * i]);
  const read = new MultiFormatReader().decode(
    new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(luminance, width, height))),
    new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]]]),
  );
  expect(read.getText()).toBe("4006381333931");
});

it.each(["qr-code-scanner", "barcode-scanner"])("%s recovers the known payload in the existing Python worker fixture", async (slug) => {
  const fixture = fixtures.cases.find((entry) => entry.slug === slug && entry.files);
  const source = fixture?.files?.[0];
  if (!fixture?.text || !source) throw new Error("Missing external scanner fixture");
  const input = new File([Uint8Array.from(atob(source.base64), (c) => c.charCodeAt(0))], source.name);
  const result = (await QR_ENGINES[slug]({ text: "", options: fixture.options, files: [input] })) as TextOut;
  const payloads = (text: string) =>
    (JSON.parse(text) as { files: { codes: { text: string }[] }[] }).files.map((file) => file.codes.map(({ text: value }) => value));
  const expected = payloads(fixture.text);
  expect(expected.flat()).toHaveLength(1);
  expect(expected.flat()[0]).toBeTruthy();
  expect(payloads(result.text)).toEqual(expected);
});
