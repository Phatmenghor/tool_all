/* A24: heic-to-jpg decoded pixels against an independent decoder (macOS sips + sharp). Skipped where sips is absent. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { decodeImageEx } from "../common";

const sample = path.resolve(__dirname, "../../../../../../testing/images/image-tools/heic-to-jpg.heic");
const hasSips = (() => {
  try {
    execFileSync("sips", ["--version"]);
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasSips || !fs.existsSync(sample))("heic-to-jpg pixel oracle", () => {
  it("decoded mean colour matches sips within 6 levels and size is identical", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "a24-heic-"));
    const ref = path.join(dir, "ref.png");
    execFileSync("sips", ["-s", "format", "png", sample, "--out", ref], { stdio: "ignore" });
    const refImg = sharp(ref).removeAlpha();
    const meta = await refImg.metadata();
    const refStats = await refImg.stats();
    const dec = await decodeImageEx(new Uint8Array(fs.readFileSync(sample)), "photo.heic");
    const f = dec.frames[0];
    // sips applies the EXIF/irot rotation; compare dimensions in either orientation, then channel means
    expect([f.width, f.height].sort()).toEqual([meta.width!, meta.height!].sort());
    const sum = [0, 0, 0];
    for (let i = 0; i < f.rgba.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += f.rgba[i + c];
    const px = f.width * f.height;
    refStats.channels.forEach((ch, c) => expect(Math.abs(sum[c] / px - ch.mean)).toBeLessThan(6));
    fs.rmSync(dir, { recursive: true, force: true });
  }, 60000);
});
