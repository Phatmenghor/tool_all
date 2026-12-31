// @vitest-environment node
/* Video tools: refused input, limits, options and output formats (read back with ffprobe). Same codec and
 * canvas stand-ins as n01-video.test.ts, so the browser's own codecs are not exercised. */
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
const dir = mkdtempSync(join(tmpdir(), "m02-video-"));
let engines: typeof import("../index").VIDEO_ENGINES;

function clip(name: string, { seconds = 1, size = "64x48", rate = 10, sound = true } = {}) {
  const path = join(dir, name);
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-t",
    String(seconds),
    "-i",
    `color=red:s=${size}:r=${rate}`,
    ...(sound ? ["-f", "lavfi", "-t", String(seconds), "-i", "sine=frequency=440:sample_rate=48000", "-c:a", "aac"] : []),
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-pix_fmt",
    "yuv420p",
    path,
  ]);
  return new File([new Uint8Array(readFileSync(path))], name, { type: "video/mp4" });
}
const run = async (slug: string, files: File[], options: Record<string, unknown> = {}) =>
  (await engines[slug]({ files, text: "", options })) as FileOut;
const code = (slug: string, files: File[], options: Record<string, unknown> = {}) =>
  run(slug, files, options).then(
    () => "no error",
    (e: { code?: string }) => e.code ?? String(e),
  );
async function probe(out: FileOut) {
  const path = join(dir, `out-${out.filename}`);
  writeFileSync(path, Buffer.from(await out.blob.arrayBuffer()));
  const info = JSON.parse(
    execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-count_frames", "-of", "json", path]).toString(),
  );
  return {
    format: info.format.format_name as string,
    seconds: Number(info.format.duration),
    video: info.streams.find((s: { codec_type: string }) => s.codec_type === "video"),
    audio: info.streams.find((s: { codec_type: string }) => s.codec_type === "audio"),
  };
}

const SLUGS = [
  "video-format-converter",
  "video-compressor-target-size",
  "video-trimmer-cutter",
  "video-merger-concatenator",
  "video-resizer-aspect-ratio-cropper",
  "video-to-audio-extractor",
  "video-mute-remove-audio",
  "video-to-gif-converter",
  "video-speed-changer",
  "video-rotate-flip-editor",
];

describe.skipIf(!hasMedia || !canvas)("video tools: refusals, limits and options", () => {
  let one: File;
  beforeAll(async () => {
    (await import("./n01-native-codecs")).install((n, v) => vi.stubGlobal(n, v));
    engines = (await import("../index")).VIDEO_ENGINES;
    one = clip("one.mp4");
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    rmSync(dir, { recursive: true, force: true });
  });

  it.each(SLUGS)("%s refuses no file, an empty file and a file that is not video", async (slug) => {
    const merger = slug === "video-merger-concatenator";
    const bad = (bytes: string) => (merger ? [new File([bytes], "bad.mp4"), one] : [new File([bytes], "bad.mp4")]);
    expect(await code(slug, [])).toBe("WRONG_FILE_COUNT");
    expect(await code(slug, bad(""))).toBe("INVALID_FILE");
    expect(await code(slug, bad("this is only text"))).toBe("INVALID_FILE");
  });

  it("refuses more than 20 minutes and more than 4096 pixels", async () => {
    const long = clip("long.mp4", { seconds: 1201, size: "16x16", rate: 1, sound: false });
    expect(await code("video-format-converter", [long])).toBe("MEDIA_TOO_LONG");
    const wide = clip("wide.mp4", { seconds: 0.2, size: "4098x16", sound: false });
    expect(await code("video-format-converter", [wide])).toBe("MEDIA_TOO_BIG");
    const half = clip("half.mp4", { seconds: 601, size: "16x16", rate: 1, sound: false });
    expect(await code("video-merger-concatenator", [half, half])).toBe("MEDIA_TOO_LONG");
    expect(await code("video-merger-concatenator", Array(11).fill(one))).toBe("WRONG_FILE_COUNT");
  }, 60_000);

  it.each([
    ["mp4", "mp4"],
    ["mov", "mov"],
    ["m4v", "mp4"],
    ["mkv", "matroska"],
    ["webm", "webm"],
    ["ts", "mpegts"],
  ])("converter writes a real %s", async (to, format) => {
    const out = await run("video-format-converter", [one], { to });
    expect(out.filename).toBe(`one.${to}`);
    const p = await probe(out);
    expect(p.format).toContain(format);
    expect([p.video.width, p.video.height, p.video.nb_read_frames]).toEqual([64, 48, "10"]);
    expect(p.audio).toBeDefined();
  });

  it("converter can drop the sound and lower the frame rate", async () => {
    const p = await probe(await run("video-format-converter", [one], { audio: "remove", fps: 5 }));
    expect(p.audio).toBeUndefined();
    expect(p.video.nb_read_frames).toBe("5");
    expect(await code("video-format-converter", [one], { to: "avi" })).toBe("INVALID_OPTION");
  });

  it.each([
    ["mp3", "mp3"],
    ["wav", "pcm_s16le"],
    ["flac", "flac"],
    ["ogg", "opus"],
    ["opus", "opus"],
    ["m4a", "aac"],
  ])("extractor writes a real %s", async (to, codec) => {
    const p = await probe(await run("video-to-audio-extractor", [one], { to }));
    expect(p.video).toBeUndefined();
    expect(p.audio.codec_name).toBe(codec);
    expect(p.seconds).toBeCloseTo(1, 0);
  });

  it("checks times, ratios, target sizes and speeds", async () => {
    for (const slug of ["video-trimmer-cutter", "video-to-audio-extractor", "video-to-gif-converter"]) {
      expect(await code(slug, [one], { start: "soon" })).toBe("INVALID_TIME");
      expect(await code(slug, [one], { start: "5" })).toBe("INVALID_RANGE");
    }
    expect(await code("video-trimmer-cutter", [one], { start: "0.5", end: "0.5" })).toBe("INVALID_RANGE");
    for (const custom_ratio of ["", "wide", "0:1", "11:1"])
      expect(await code("video-resizer-aspect-ratio-cropper", [one], { ratio: "custom", custom_ratio })).toBe("INVALID_RATIO");
    for (const target_mb of [0, -3, 0.001])
      expect(await code("video-compressor-target-size", [one], { preset: "custom", target_mb })).toBe("TARGET_TOO_SMALL");
    for (const speed of [0.24, 4.01]) expect(await code("video-speed-changer", [one], { speed })).toBe("INVALID_NUMBER");
  });

  it("silent videos: nothing to mute or extract", async () => {
    const silent = clip("silent.mp4", { sound: false });
    expect(await code("video-mute-remove-audio", [silent])).toBe("NO_AUDIO");
    expect(await code("video-to-audio-extractor", [silent])).toBe("NO_AUDIO");
    const muted = await probe(await run("video-mute-remove-audio", [one]));
    expect(muted.audio).toBeUndefined();
    expect(muted.video.nb_read_frames).toBe("10");
  });

  it("returns the original bytes when nothing is asked", async () => {
    for (const slug of ["video-rotate-flip-editor", "video-speed-changer"]) {
      const out = await run(slug, [one]);
      expect(await out.blob.arrayBuffer()).toEqual(await one.arrayBuffer());
    }
  });

  it.each([
    [{ ratio: "9:16", fit: "stretch" }, [48, 86]],
    [{ ratio: "custom", custom_ratio: "2:1", fit: "pad" }, [96, 48]],
    [{ ratio: "1:1", fit: "pad", bar_color: "#00ff00" }, [48, 48]],
  ])("resizer %o", async (options, size) => {
    const p = await probe(await run("video-resizer-aspect-ratio-cropper", [one], options));
    expect([p.video.width, p.video.height]).toEqual(size);
  });

  it("GIF: frame limit, reverse/boomerang counts and merged still frames", async () => {
    const long = clip("gif-long.mp4", { seconds: 16, sound: false });
    expect(await code("video-to-gif-converter", [long], { duration: 30, fps: 30 })).toBe("TOO_MANY_FRAMES");
    const boom = await probe(await run("video-to-gif-converter", [one], { fps: 5, boomerang: true }));
    expect(boom.video.nb_read_frames).toBe("8"); // 5 forward and the 3 inner ones back
    const still = await probe(await run("video-to-gif-converter", [one], { fps: 5, skip_similar: true, reverse: true }));
    expect(still.video.nb_read_frames).toBe("1");
    expect(still.seconds).toBeCloseTo(1, 1);
  });

  it("animated trim ends and a mixed-transition merge keep the expected length", async () => {
    const trimmed = await probe(
      await run("video-trimmer-cutter", [clip("two.mp4", { seconds: 2 })], { intro: "fade", outro: "wipe", to: "mp4" }),
    );
    expect(trimmed.seconds).toBeCloseTo(2, 0);
    // three 1 s clips overlapping by 1/2.2 s at most: 3 - 2 x 0.45
    const merged = await run("video-merger-concatenator", [one, one, one], { transition: "mixed", transition_s: 3, fps: 10 });
    const p = await probe(merged);
    expect(p.seconds).toBeCloseTo(3 - 2 / 2.2, 0);
    expect(p.audio).toBeDefined();
  });
});
