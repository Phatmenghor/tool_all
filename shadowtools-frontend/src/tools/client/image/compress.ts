/* Image Compression tool. */
import { resizeBilinear } from "../shared/img-canvas";
import { WEB_IMAGE_EXT, decodeImageEx, encodeImageEx, runImageBatch, stemName, type ImgHandler } from "./common";

function downscaleMaxWidth(img: { width: number; height: number; rgba: Uint8Array }, maxWidth: number) {
  if (maxWidth > 0 && img.width > maxWidth) {
    const nh = Math.max(1, Math.round((img.height * maxWidth) / img.width));
    return resizeBilinear(img, maxWidth, nh);
  }
  return img;
}

export const COMPRESS_HANDLERS: Record<string, ImgHandler> = {
  "compress-image": (p, files) => {
    const maxW = Number(p.max_width ?? 0);
    const q = Number(p.quality ?? 80);
    const reqFmt = String(p.format ?? "keep");
    return runImageBatch(files, 20, WEB_IMAGE_EXT, "image", "compressed-images.zip", async (f) => {
      const dec = await decodeImageEx(f.bytes, f.name);
      const im = downscaleMaxWidth(dec.frames[0], maxW);
      const fmt = reqFmt === "keep" || reqFmt === "same" ? (dec.format.toLowerCase() === "jpeg" ? "jpg" : dec.format.toLowerCase()) : reqFmt;
      const enc = await encodeImageEx(im, fmt, { quality: q });
      return { name: `${stemName(f.name)}-compressed.${enc.ext}`, bytes: enc.bytes, mime: enc.mime };
    });
  },
};
