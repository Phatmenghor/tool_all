declare module "upng-js" {
  export interface DecodedPng {
    width: number;
    height: number;
    depth: number;
    ctype: number;
    data: Uint8Array;
    frames?: Array<{ delay?: number }>;
  }
  export function decode(buff: ArrayBuffer | Uint8Array): DecodedPng;
  export function toRGBA8(img: DecodedPng): ArrayBuffer[];
  export function encode(imgs: ArrayBuffer[], w: number, h: number, cnum: number, dels?: number[]): ArrayBuffer;
}

declare module "jpeg-js" {
  export interface JpegData {
    width: number;
    height: number;
    data: Uint8Array;
  }
  export function decode(jpegData: ArrayBuffer | Uint8Array, opts?: { useTArray?: boolean; formatAsRGBA?: boolean }): JpegData;
  export function encode(
    imgData: { data: Uint8Array; width: number; height: number },
    quality?: number,
  ): { data: Uint8Array; width: number; height: number };
}
