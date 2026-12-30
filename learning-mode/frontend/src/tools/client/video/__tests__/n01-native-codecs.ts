/* Test-only codec layer: mediabunny custom coders backed by the native ffmpeg, and a canvas backed by
 * @napi-rs/canvas (Skia), so the real video engines run end to end in Node. The browser's WebCodecs codecs
 * are not exercised; everything the app itself decides (trim, size, rotation, joins, bitrate) is. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as mb from "mediabunny";
import { createCanvas } from "@napi-rs/canvas";

const ffmpeg = (input: Uint8Array, inArgs: string[], outArgs: string[], file: string) => {
  const dir = mkdtempSync(join(tmpdir(), "n01-"));
  try {
    execFileSync("ffmpeg", ["-v", "error", ...inArgs, "-i", "pipe:0", ...outArgs, join(dir, file)], { input, maxBuffer: 1 << 28 });
    return readFileSync(join(dir, file));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

/** Wraps encoded packets back into a Matroska file that ffmpeg can read. */
async function wrap(kind: "video" | "audio", codec: string, config: unknown, packets: mb.EncodedPacket[]) {
  const output = new mb.Output({ format: new mb.MkvOutputFormat(), target: new mb.BufferTarget() });
  const source = kind === "video" ? new mb.EncodedVideoPacketSource(codec as never) : new mb.EncodedAudioPacketSource(codec as never);
  if (kind === "video") output.addVideoTrack(source as mb.EncodedVideoPacketSource);
  else output.addAudioTrack(source as mb.EncodedAudioPacketSource);
  await output.start();
  for (const [i, p] of packets.entries()) await source.add(p, i === 0 ? ({ decoderConfig: config } as never) : undefined);
  await output.finalize();
  return new Uint8Array((output.target as mb.BufferTarget).buffer!);
}

/** Reads the packets of a freshly encoded file, with the decoder settings that go with them. */
async function unwrap(bytes: Uint8Array, kind: "video" | "audio") {
  const input = new mb.Input({ source: new mb.BufferSource(new Uint8Array(bytes)), formats: mb.ALL_FORMATS });
  const track = kind === "video" ? (await input.getPrimaryVideoTrack())! : (await input.getPrimaryAudioTrack())!;
  const packets: mb.EncodedPacket[] = [];
  for await (const p of new mb.EncodedPacketSink(track).packets()) packets.push(p);
  return { packets, config: await track.getDecoderConfig() };
}

class VideoDec extends mb.CustomVideoDecoder {
  packets: mb.EncodedPacket[] = [];
  static supports() {
    return true;
  }
  init() {}
  decode(p: mb.EncodedPacket) {
    this.packets.push(p);
  }
  async flush() {
    if (!this.packets.length) return;
    const packets = this.packets.splice(0);
    const file = await wrap("video", this.codec, this.config, packets);
    const raw = ffmpeg(file, [], ["-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "rgba"], "o.raw");
    const { codedWidth: w, codedHeight: h } = this.config as Required<VideoDecoderConfig>;
    const order = [...packets].sort((a, b) => a.timestamp - b.timestamp);
    if (raw.length !== order.length * w * h * 4) throw new Error(`decoded ${raw.length / (w * h * 4)} of ${order.length} frames`);
    order.forEach((p, i) =>
      this.onSample(
        new mb.VideoSample(new Uint8Array(raw.subarray(i * w * h * 4, (i + 1) * w * h * 4)), {
          format: "RGBA",
          codedWidth: w,
          codedHeight: h,
          timestamp: p.timestamp,
          duration: p.duration,
        }),
      ),
    );
  }
  close() {}
}

class VideoEnc extends mb.CustomVideoEncoder {
  frames: { data: Uint8Array; t: number; d: number }[] = [];
  w = 0;
  h = 0;
  static supports(codec: string) {
    return codec === "vp8" || codec === "avc";
  }
  init() {}
  async encode(s: mb.VideoSample) {
    const data = new Uint8Array(s.allocationSize({ format: "RGBA" }));
    await s.copyTo(data, { format: "RGBA" });
    this.w = s.codedWidth;
    this.h = s.codedHeight;
    this.frames.push({ data, t: s.timestamp, d: s.duration });
  }
  async flush() {
    if (!this.frames.length) return;
    const frames = this.frames.splice(0);
    const rate = String(this.config.bitrate ?? 1_000_000);
    const fps = String(Math.max(1, Math.round(1 / (frames[0].d || 0.1))));
    const vp8 = this.codec === "vp8";
    const out = ffmpeg(
      Buffer.concat(frames.map((f) => f.data)),
      ["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${this.w}x${this.h}`, "-r", fps],
      vp8
        ? ["-c:v", "libvpx", "-auto-alt-ref", "0", "-lag-in-frames", "0", "-b:v", rate, "-maxrate", rate, "-bufsize", rate]
        : ["-c:v", "libx264", "-bf", "0", "-pix_fmt", "yuv420p", "-b:v", rate],
      vp8 ? "o.webm" : "o.mp4",
    );
    const { packets, config } = await unwrap(out, "video");
    if (packets.length !== frames.length) throw new Error(`encoded ${packets.length} of ${frames.length} frames`);
    packets.forEach((p, i) =>
      this.onPacket(
        p.clone({ timestamp: frames[i].t, duration: frames[i].d }),
        i === 0 ? { decoderConfig: config! as VideoDecoderConfig } : undefined,
      ),
    );
  }
  close() {}
}

class AudioDec extends mb.CustomAudioDecoder {
  packets: mb.EncodedPacket[] = [];
  static supports(codec: string) {
    return codec === "aac" || codec === "opus";
  }
  init() {}
  decode(p: mb.EncodedPacket) {
    this.packets.push(p);
  }
  async flush() {
    if (!this.packets.length) return;
    const packets = this.packets.splice(0);
    const { numberOfChannels, sampleRate } = this.config;
    const file = await wrap("audio", this.codec, this.config, packets);
    const raw = ffmpeg(file, [], ["-f", "f32le", "-ac", String(numberOfChannels), "-ar", String(sampleRate)], "o.raw");
    this.onSample(
      new mb.AudioSample({
        data: new Float32Array(new Uint8Array(raw).buffer),
        format: "f32",
        numberOfChannels,
        sampleRate,
        timestamp: Math.max(0, packets[0].timestamp),
      }),
    );
  }
  close() {}
}

class AudioEnc extends mb.CustomAudioEncoder {
  parts: Uint8Array[] = [];
  first = 0;
  static supports(codec: string) {
    return codec === "aac" || codec === "opus";
  }
  init() {}
  encode(s: mb.AudioSample) {
    const data = new Uint8Array(s.allocationSize({ planeIndex: 0, format: "f32" }));
    s.copyTo(data, { planeIndex: 0, format: "f32" });
    if (!this.parts.length) this.first = s.timestamp;
    this.parts.push(data);
  }
  async flush() {
    if (!this.parts.length) return;
    const { numberOfChannels, sampleRate, bitrate } = this.config;
    const aac = this.codec === "aac";
    const out = ffmpeg(
      Buffer.concat(this.parts.splice(0)),
      ["-f", "f32le", "-ac", String(numberOfChannels), "-ar", String(sampleRate)],
      ["-c:a", aac ? "aac" : "libopus", "-b:a", String(bitrate ?? 96_000)],
      aac ? "o.m4a" : "o.ogg",
    );
    const { packets, config } = await unwrap(out, "audio");
    packets.forEach((p, i) =>
      this.onPacket(
        p.clone({ timestamp: Math.max(0, this.first + p.timestamp) }),
        i === 0 ? { decoderConfig: config! as AudioDecoderConfig } : undefined,
      ),
    );
  }
  close() {}
}

type Canvas = ReturnType<typeof createCanvas>;
const probe = createCanvas(1, 1);
const CanvasClass = probe.constructor;
const ContextClass = probe.getContext("2d").constructor as { prototype: { drawImage: (...a: unknown[]) => void } };

/** Just enough of WebCodecs' VideoFrame for mediabunny to draw and copy RGBA pictures. */
class Frame {
  data: Uint8Array;
  codedWidth: number;
  codedHeight: number;
  timestamp: number;
  duration: number;
  format = "RGBA";
  colorSpace = {};
  constructor(src: Canvas | BufferSource, init: Record<string, number> = {}) {
    if (src instanceof (CanvasClass as never)) {
      const c = src as Canvas;
      this.codedWidth = c.width;
      this.codedHeight = c.height;
      this.data = new Uint8Array(c.getContext("2d").getImageData(0, 0, c.width, c.height).data);
    } else {
      this.codedWidth = init.codedWidth;
      this.codedHeight = init.codedHeight;
      const b = src as ArrayBufferView;
      this.data = new Uint8Array(ArrayBuffer.isView(b) ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : (src as ArrayBuffer));
    }
    this.timestamp = init.timestamp ?? 0;
    this.duration = init.duration ?? 0;
  }
  get displayWidth() {
    return this.codedWidth;
  }
  get displayHeight() {
    return this.codedHeight;
  }
  get visibleRect() {
    return { x: 0, y: 0, left: 0, top: 0, width: this.codedWidth, height: this.codedHeight };
  }
  allocationSize() {
    return this.codedWidth * this.codedHeight * 4;
  }
  async copyTo(dest: Uint8Array) {
    dest.set(this.data);
    return [{ offset: 0, stride: this.codedWidth * 4 }];
  }
  clone() {
    return new Frame(this.data as BufferSource, {
      codedWidth: this.codedWidth,
      codedHeight: this.codedHeight,
      timestamp: this.timestamp,
      duration: this.duration,
    });
  }
  close() {}
  toCanvas() {
    const c = createCanvas(this.codedWidth, this.codedHeight);
    const ctx = c.getContext("2d");
    const image = ctx.createImageData(this.codedWidth, this.codedHeight);
    image.data.set(this.data);
    ctx.putImageData(image, 0, 0);
    return c;
  }
}

// Planar storage only, as in audio/__tests__/f080-media.test.ts.
class Planar {
  length: number;
  numberOfChannels: number;
  sampleRate: number;
  data: Float32Array[];
  constructor(o: AudioBufferOptions) {
    this.length = o.length;
    this.numberOfChannels = o.numberOfChannels ?? 1;
    this.sampleRate = o.sampleRate;
    this.data = Array.from({ length: this.numberOfChannels }, () => new Float32Array(o.length));
  }
  get duration() {
    return this.length / this.sampleRate;
  }
  getChannelData(i: number) {
    return this.data[i];
  }
  copyFromChannel(a: Float32Array, i: number, p = 0) {
    a.set(this.data[i].subarray(p, p + a.length));
  }
  copyToChannel(a: Float32Array, i: number, p = 0) {
    this.data[i].set(a, p);
  }
}

export function install(stub: (name: string, value: unknown) => void) {
  const draw = ContextClass.prototype.drawImage;
  ContextClass.prototype.drawImage = function (this: unknown, image: unknown, ...rest: unknown[]) {
    draw.call(this, image instanceof Frame ? image.toCanvas() : image, ...rest);
  };
  stub(
    "OffscreenCanvas",
    Object.assign(function (w: number, h: number) {
      return createCanvas(w, h);
    }, {}),
  );
  Object.defineProperty((globalThis as Record<string, unknown>).OffscreenCanvas, Symbol.hasInstance, {
    value: (v: unknown) => v instanceof (CanvasClass as never),
  });
  stub("OffscreenCanvasRenderingContext2D", ContextClass);
  stub("VideoFrame", Frame);
  stub("AudioBuffer", Planar);
  stub("createImageBitmap", async (src: Canvas, o: { resizeWidth?: number; resizeHeight?: number } = {}) => {
    const c = createCanvas(o.resizeWidth ?? src.width, o.resizeHeight ?? src.height);
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    return Object.assign(c, { close() {} });
  });
  for (const name of ["VideoEncoder", "AudioEncoder"])
    stub(
      name,
      class {
        static async isConfigSupported() {
          return { supported: false };
        }
      },
    );
  mb.registerDecoder(VideoDec);
  mb.registerDecoder(AudioDec);
  mb.registerEncoder(VideoEnc);
  mb.registerEncoder(AudioEnc);
}
