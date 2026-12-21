import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { decodeImageEx, detectImageFmt } from "../common";
import { CONVERT_HANDLERS } from "../convert";

const sample = path.resolve(__dirname, "../../../../../../testing/images/image-tools/heic-to-jpg.heic");

describe("HEIC in the browser", () => {
  it("recognises a HEIC file by its header", () => {
    const b = new Uint8Array(fs.readFileSync(sample));
    expect(detectImageFmt(b, "x.bin")).toBe("heic");
  });
  it("decodes the sample photo", async () => {
    const dec = await decodeImageEx(new Uint8Array(fs.readFileSync(sample)), "photo.heic");
    expect(dec.frames[0].width).toBeGreaterThan(0);
    expect(dec.frames[0].rgba.length).toBe(dec.frames[0].width * dec.frames[0].height * 4);
  }, 60000);
  it("is registered as a converter", async () => {
    expect(CONVERT_HANDLERS["heic-to-jpg"]).toBeTypeOf("function");
    const file = new File([fs.readFileSync(sample)], "photo.heic");
    const out = await CONVERT_HANDLERS["heic-to-jpg"]({ quality: 90 }, [file]);
    expect(JSON.stringify(out).length).toBeGreaterThan(10);
  }, 60000);
});
