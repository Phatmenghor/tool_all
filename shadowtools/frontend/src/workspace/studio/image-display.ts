"use client";

/* Turns any image blob (including HEIC, TIFF, BMP and ICO that a browser cannot show) into something an <img> can draw, once per blob. */
import { useEffect, useState } from "react";

export interface DisplayImage {
  url: string;
  width: number;
  height: number;
  /** For an .ico: every size it holds, so the studio can show them side by side. */
  frames?: { size: number; url: string }[];
}

const cache = new WeakMap<Blob, Promise<DisplayImage | null>>();
const revoker =
  typeof FinalizationRegistry !== "undefined"
    ? new FinalizationRegistry<string[]>((urls) => urls.forEach((u) => URL.revokeObjectURL(u)))
    : null;

const isZip = (b: Blob, name: string) => b.type === "application/zip" || /\.zip$/i.test(name);
const isIco = (b: Blob, name: string) => b.type === "image/x-icon" || b.type === "image/vnd.microsoft.icon" || /\.ico$/i.test(name);

function loadImage(url: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => reject(new Error("decode"));
    img.src = url;
  });
}

async function rgbaToUrl(img: { width: number; height: number; rgba: Uint8Array }): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  const data = new Uint8ClampedArray(img.width * img.height * 4);
  data.set(img.rgba.subarray(0, data.length));
  ctx.putImageData(new ImageData(data, img.width, img.height), 0, 0);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
  if (!blob) throw new Error("encode");
  return URL.createObjectURL(blob);
}

function finish(blob: Blob, d: DisplayImage, urls: string[]): DisplayImage {
  revoker?.register(blob, urls);
  return d;
}

async function build(blob: Blob, name: string): Promise<DisplayImage | null> {
  if (isZip(blob, name)) return null;
  const made: string[] = [];
  try {
    if (isIco(blob, name)) {
      const { decodeIcoAll } = await import("@/tools/client/image/common");
      const all = await decodeIcoAll(new Uint8Array(await blob.arrayBuffer()));
      if (all.length === 0) return null;
      const frames: { size: number; url: string }[] = [];
      for (const f of [...all].sort((a, b) => a.size - b.size)) {
        const u = await rgbaToUrl(f.img);
        made.push(u);
        frames.push({ size: f.size, url: u });
      }
      const big = frames[frames.length - 1];
      return finish(blob, { url: big.url, width: big.size, height: big.size, frames }, made);
    }
    const url = URL.createObjectURL(blob);
    made.push(url);
    try {
      const { w, h } = await loadImage(url);
      return finish(blob, { url, width: w || 512, height: h || 512 }, made);
    } catch {
      /* not drawable by the browser: decode it ourselves */
    }
    const { decodeImageEx } = await import("@/tools/client/image/common");
    const dec = await decodeImageEx(new Uint8Array(await blob.arrayBuffer()), name);
    const fr = dec.frames[0];
    const u = await rgbaToUrl(fr);
    made.push(u);
    return finish(blob, { url: u, width: fr.width, height: fr.height }, made);
  } catch {
    made.forEach((u) => URL.revokeObjectURL(u));
    return null;
  }
}

/** Decodes an image file into a bitmap the stage can draw. */
export function loadDisplay(blob: Blob, name = ""): Promise<DisplayImage | null> {
  let p = cache.get(blob);
  if (!p) {
    p = build(blob, name || (blob instanceof File ? blob.name : ""));
    cache.set(blob, p);
  }
  return p;
}

export interface DisplayState {
  image: DisplayImage | null;
  loading: boolean;
}

/** The drawable form of a blob. `image` stays null for things that are not pictures (a ZIP of frames). */
export function useDisplayImage(blob: Blob | null | undefined, name = ""): DisplayState {
  const [state, setState] = useState<{ blob: Blob | null; image: DisplayImage | null; done: boolean }>({
    blob: null,
    image: null,
    done: false,
  });
  useEffect(() => {
    if (!blob) return;
    let live = true;
    void loadDisplay(blob, name).then((image) => {
      if (live) setState({ blob, image, done: true });
    });
    return () => {
      live = false;
    };
  }, [blob, name]);
  if (!blob) return { image: null, loading: false };
  if (state.blob !== blob) return { image: null, loading: true };
  return { image: state.image, loading: !state.done };
}
