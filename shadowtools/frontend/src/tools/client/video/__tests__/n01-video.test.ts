// @vitest-environment node
/* The real video engines, end to end, on clips made by ffmpeg; every output is read back with ffprobe and
 * checked frame by frame. Codecs and canvas are substituted, see n01-native-codecs.ts. */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FileOut } from "../../shared/report";

const hasMedia = ["ffmpeg", "ffprobe"].every((bin) => spawnSync(bin, ["-version"]).status === 0);
const canvas = await import("@napi-rs/canvas").then(
  () => true,
  () => false,
);
const dir = mkdtempSync(join(tmpdir(), "n01-clips-"));
let engines: typeof import("../index").VIDEO_ENGINES;

/** A clip of the given picture(s), each one second long, with a 440 Hz tone. */
function clip(name: string, pictures: string[]) {
  const path = join(dir, name);
  const inputs = pictures.flatMap((p) => ["-f", "lavfi", "-t", "1", "-i", p]);
  const n = pictures.length;
  execFileSync("ffmpeg", [
    "-v",
    "error",
    ...inputs,
    "-f",
    "lavfi",
    "-t",
    String(n),
    "-i",
    "sine=frequency=440:sample_rate=48000",
    "-filter_complex",
    `${pictures.map((_, i) => `[${i}:v]`).join("")}concat=n=${n}[v]`,
    "-map",
    "[v]",
    "-map",
    `${n}:a`,
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    path,
  ]);
  return new File([new Uint8Array(readFileSync(path))], name, { type: "video/mp4" });
}
const colour = (c: string) => `color=${c}:s=64x48:r=10`;
const split = "color=red:s=32x48:r=10[l];color=blue:s=32x48:r=10[r];[l][r]hstack";

async function run(slug: string, files: File[], options: Record<string, unknown>) {
  const out = (await engines[slug]({ files, text: "", options })) as FileOut;
  const path = join(dir, `out-${slug}-${out.filename}`);
  writeFileSync(path, Buffer.from(await out.blob.arrayBuffer()));
  const info = JSON.parse(
    execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-count_frames", "-of", "json", path]).toString(),
  );
  const video = info.streams.find((s: { codec_type: string }) => s.codec_type === "video");
  const audio = info.streams.find((s: { codec_type: string }) => s.codec_type === "audio");
  const decode = (args: string[]) => execFileSync("ffmpeg", ["-v", "error", "-i", path, ...args, "pipe:1"], { maxBuffer: 1 << 28 });
  const frames = () => {
    const raw = decode(["-map", "0:v", "-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "rgb24"]);
    const size = video.width * video.height * 3;
    return Array.from({ length: raw.length / size }, (_, i) => {
      const f = raw.subarray(i * size, (i + 1) * size);
      return (x: number, y: number) => {
        const [r, g, b] = f.subarray((y * video.width + x) * 3);
        return r > 180 && b < 80 ? "red" : b > 180 && r < 80 ? "blue" : `${r},${g},${b}`;
      };
    });
  };
  return { out, path, info, video, audio, decode, frames, seconds: Number(info.format.duration) };
}

describe.skipIf(!hasMedia || !canvas)("video engines with native codecs", () => {
  beforeAll(async () => {
    (await import("./n01-native-codecs")).install((n, v) => vi.stubGlobal(n, v));
    engines = (await import("../index")).VIDEO_ENGINES;
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    rmSync(dir, { recursive: true, force: true });
  });

  it("video-format-converter: MP4 to WebM keeps picture, size, frames and sound", async () => {
    const r = await run("video-format-converter", [clip("red.mp4", [colour("red")])], { to: "webm" });
    expect(r.info.format.format_name).toContain("webm");
    expect([r.video.codec_name, r.audio.codec_name]).toEqual(["vp8", "opus"]);
    expect([r.video.width, r.video.height]).toEqual([64, 48]);
    expect(r.frames().map((f) => f(32, 24))).toEqual(Array(10).fill("red"));
    expect(r.seconds).toBeCloseTo(1, 0);
  });

  it("video-compressor-target-size: fits the asked size", async () => {
    const big = clip("noise.mp4", ["testsrc2=s=320x240:r=10,noise=alls=40:allf=t", "testsrc2=s=320x240:r=10,noise=alls=40:allf=t"]);
    const limit = 0.1 * 1024 * 1024;
    expect(big.size).toBeGreaterThan(limit * 2);
    const r = await run("video-compressor-target-size", [big], { mode: "target", preset: "custom", target_mb: 0.1 });
    expect(r.out.blob.size).toBeLessThanOrEqual(limit);
    expect(r.video.nb_read_frames).toBe("20");
    expect(r.seconds).toBeCloseTo(2, 0);
  });

  it("video-trimmer-cutter: keeps only the second second", async () => {
    const r = await run("video-trimmer-cutter", [clip("rb.mp4", [colour("red"), colour("blue")])], { start: "1", end: "2" });
    expect(r.frames().map((f) => f(32, 24))).toEqual(Array(10).fill("blue"));
    expect(r.seconds).toBeCloseTo(1, 0);
    expect(r.audio).toBeDefined();
  });

  it("video-merger-concatenator: joins the clips in order", async () => {
    const files = [clip("r.mp4", [colour("red")]), clip("b.mp4", [colour("blue")])];
    const r = await run("video-merger-concatenator", files, { transition: "none", fps: 10 });
    expect([r.video.width, r.video.height]).toEqual([64, 48]);
    expect(r.frames().map((f) => f(32, 24))).toEqual([...Array(10).fill("red"), ...Array(10).fill("blue")]);
    expect(r.seconds).toBeCloseTo(2, 0);
    expect(r.audio).toBeDefined();
  });

  it("video-resizer-aspect-ratio-cropper: centre crop to a square", async () => {
    const r = await run("video-resizer-aspect-ratio-cropper", [clip("split.mp4", [split])], { ratio: "1:1", fit: "crop" });
    expect([r.video.width, r.video.height]).toEqual([48, 48]);
    for (const f of r.frames()) expect([f(4, 24), f(43, 24)]).toEqual(["red", "blue"]);
  });

  it("video-rotate-flip-editor: a quarter turn clockwise puts the left side on top", async () => {
    const r = await run("video-rotate-flip-editor", [clip("split2.mp4", [split])], { rotate: "90cw" });
    expect([r.video.width, r.video.height]).toEqual([48, 64]);
    for (const f of r.frames()) expect([f(24, 8), f(24, 55)]).toEqual(["red", "blue"]);
  });

  it("video-to-audio-extractor: WAV with the 440 Hz tone and no picture", async () => {
    const r = await run("video-to-audio-extractor", [clip("tone.mp4", [colour("red")])], { to: "wav" });
    expect(r.video).toBeUndefined();
    const pcm = r.decode(["-f", "s16le", "-ac", "1", "-ar", "48000"]);
    expect(pcm.length / 2 / 48000).toBeCloseTo(1, 1);
    let crossings = 0;
    for (let i = 2; i < pcm.length; i += 2) if (pcm.readInt16LE(i - 2) < 0 && pcm.readInt16LE(i) >= 0) crossings++;
    expect(Math.abs(crossings - 440)).toBeLessThan(10);
  });

  it("video-to-gif-converter: five frames a second, scaled, in the right colours", async () => {
    const r = await run("video-to-gif-converter", [clip("gif.mp4", [colour("red"), colour("blue")])], { width: 32, fps: 5, duration: 2 });
    expect(r.video.codec_name).toBe("gif");
    expect([r.video.width, r.video.height]).toEqual([32, 24]);
    expect(r.frames().map((f) => f(16, 12))).toEqual([...Array(5).fill("red"), ...Array(5).fill("blue")]);
  });

  it("video-speed-changer: double speed halves the length and keeps the order", async () => {
    const r = await run("video-speed-changer", [clip("speed.mp4", [colour("red"), colour("blue")])], { speed: 2 });
    expect(r.seconds).toBeCloseTo(1, 0);
    const seen = r.frames().map((f) => f(32, 24));
    expect(seen).toEqual([...Array(seen.length / 2).fill("red"), ...Array(seen.length / 2).fill("blue")]);
    expect(r.audio).toBeDefined();
  });
});
