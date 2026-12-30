// @vitest-environment node
/* Audio tools: refused input, option boundaries and every output format, read back with ffprobe.
 * AAC and Opus coders are the native ffmpeg stand-ins of the video suite; MP3 and FLAC are the app's own. */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FileOut } from "../../shared/report";

const hasMedia = ["ffmpeg", "ffprobe"].every((bin) => spawnSync(bin, ["-version"]).status === 0);
const canvas = await import("@napi-rs/canvas").then(
  () => true,
  () => false,
);
const dir = mkdtempSync(join(tmpdir(), "m02-audio-"));
let engines: typeof import("../index").AUDIO_ENGINES;

/** `seconds` of a 440 Hz tone (or silence) as a 16-bit WAV. */
function wav(seconds: number, name = "a.wav", source = "sine=frequency=440:sample_rate=44100") {
  const bytes = execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-t", String(seconds), "-i", source, "-f", "wav", "pipe:1"], {
    maxBuffer: 1 << 28,
  });
  return new File([new Uint8Array(bytes)], name);
}
const run = async (slug: string, files: File[], options: Record<string, unknown> = {}) =>
  (await engines[slug]({ files, text: "", options })) as FileOut;
const code = (slug: string, files: File[], options: Record<string, unknown> = {}) =>
  run(slug, files, options).then(
    () => "no error",
    (e: { code?: string }) => e.code ?? String(e),
  );
async function probe(blob: Blob) {
  const path = join(dir, "out.bin");
  writeFileSync(path, Buffer.from(await blob.arrayBuffer()));
  const info = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", path]).toString());
  const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", path, "-ac", "1", "-ar", "8000", "-f", "s16le", "pipe:1"]);
  const stream = info.streams[0];
  return {
    codec: stream.codec_name as string,
    rate: Number(stream.sample_rate),
    channels: stream.channels as number,
    seconds: pcm.length / 16000,
  };
}

const SLUGS = [
  "audio-format-converter",
  "audio-trimmer-cutter",
  "audio-merger-joiner",
  "audio-compressor-size-reducer",
  "audio-volume-normalizer-booster",
  "audio-speed-pitch-changer",
  "audio-ringtone-maker",
  "audio-noise-reduction-highpass-filter",
];

describe.skipIf(!hasMedia || !canvas)("audio tools: refusals, options and formats", () => {
  let one: File;
  beforeAll(async () => {
    (await import("../../video/__tests__/n01-native-codecs")).install((n, v) => vi.stubGlobal(n, v));
    engines = (await import("../index")).AUDIO_ENGINES;
    one = wav(2);
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    rmSync(dir, { recursive: true, force: true });
  });

  it.each(SLUGS)("%s refuses no file, an empty file and a file that is not audio", async (slug) => {
    const merger = slug === "audio-merger-joiner";
    const bad = (bytes: string, name: string) => (merger ? [new File([bytes], name), one] : [new File([bytes], name)]);
    expect(await code(slug, [])).toBe("WRONG_FILE_COUNT");
    // settings that change something, so no tool takes its "nothing to do" shortcut
    const options = { gain_db: 3, speed: 1.5 };
    expect(await code(slug, bad("", "empty.wav"), options)).toBe("INVALID_FILE");
    expect(await code(slug, bad("this is only text", "notes.mp3"), options)).toBe("INVALID_FILE");
  });

  it.each(["audio-volume-normalizer-booster", "audio-speed-pitch-changer"])(
    "%s does not hand a broken file back as 'nothing to change'",
    async (slug) => {
      expect(await code(slug, [new File([""], "empty.wav")])).toBe("INVALID_FILE");
      const same = await run(slug, [one]);
      expect(await same.blob.arrayBuffer()).toEqual(await one.arrayBuffer());
    },
  );

  it.each([
    ["wav", "pcm_s16le"],
    ["mp3", "mp3"],
    ["flac", "flac"],
    ["ogg", "opus"],
    ["opus", "opus"],
    ["m4a", "aac"],
    ["aac", "aac"],
  ])("converter writes real %s", async (to, codec) => {
    const out = await run("audio-format-converter", [one], { to });
    expect(out.filename).toBe(`a-converted.${to}`);
    const p = await probe(out.blob);
    expect(p.codec).toBe(codec);
    expect(p.seconds).toBeCloseTo(2, 0);
  });

  it("converter applies channels and sample rate, and refuses an unknown format", async () => {
    const p = await probe((await run("audio-format-converter", [one], { to: "wav", channels: 2, samplerate: 22050 })).blob);
    expect([p.channels, p.rate, p.seconds]).toEqual([2, 22050, 2]);
    expect(await code("audio-format-converter", [one], { to: "exe" })).toBe("INVALID_OPTION");
  });

  it("trimmer checks times and fades", async () => {
    const trim = (o: Record<string, unknown>) => code("audio-trimmer-cutter", [one], o);
    expect(await trim({ start: "abc" })).toBe("INVALID_TIME");
    expect(await trim({ start: "1:2:3:4" })).toBe("INVALID_TIME");
    expect(await trim({ start: "2" })).toBe("INVALID_RANGE");
    expect(await trim({ start: "1", end: "1" })).toBe("INVALID_RANGE");
    expect(await trim({ start: "1", fade_in: 0.6, fade_out: 0.6 })).toBe("FADE_TOO_LONG");
    const p = await probe((await run("audio-trimmer-cutter", [one], { start: "0:01", end: "99", to: "wav" })).blob);
    expect(p.seconds).toBeCloseTo(1, 2);
  });

  it("merger takes 2 to 20 tracks and checks the crossfade", async () => {
    const short = wav(0.5, "s.wav");
    expect(await code("audio-merger-joiner", [one])).toBe("WRONG_FILE_COUNT");
    expect(await code("audio-merger-joiner", Array(21).fill(short))).toBe("WRONG_FILE_COUNT");
    expect(await code("audio-merger-joiner", [one, short], { crossfade: 1 })).toBe("CROSSFADE_TOO_LONG");
    const all = await run("audio-merger-joiner", Array(20).fill(short), { to: "wav" });
    expect((await probe(all.blob)).seconds).toBeCloseTo(10, 2);
    const faded = await run("audio-merger-joiner", [one, one], { to: "wav", crossfade: 0.5 });
    expect((await probe(faded.blob)).seconds).toBeCloseTo(3.5, 2);
  });

  it("refuses more than 30 minutes", async () => {
    const long = wav(1801, "long.wav", "anullsrc=r=8000:cl=mono");
    expect(await code("audio-format-converter", [long])).toBe("MEDIA_TOO_LONG");
  }, 60_000);

  it("compressor: target size is kept, an impossible target is refused", async () => {
    const long = wav(20);
    for (const target_mb of [0, -1, 0.001])
      expect(await code("audio-compressor-size-reducer", [long], { mode: "target", target_mb })).toBe("TARGET_TOO_SMALL");
    const out = await run("audio-compressor-size-reducer", [long], { mode: "target", target_mb: 0.1 });
    expect(out.blob.size).toBeLessThanOrEqual(0.1 * 1024 * 1024);
    expect((await probe(out.blob)).seconds).toBeCloseTo(20, 0);
  });

  it("volume, speed and noise options are bounded", async () => {
    const silent = wav(1, "q.wav", "anullsrc=r=44100:cl=mono");
    expect(await code("audio-volume-normalizer-booster", [silent], { mode: "loudnorm" })).toBe("SILENT_AUDIO");
    expect(await code("audio-volume-normalizer-booster", [silent], { mode: "peak" })).toBe("SILENT_AUDIO");
    expect(await code("audio-volume-normalizer-booster", [one], { mode: "magic" })).toBe("INVALID_OPTION");
    for (const speed of [0.49, 2.01]) expect(await code("audio-speed-pitch-changer", [one], { speed })).toBe("INVALID_NUMBER");
    for (const [speed, seconds] of [
      [0.5, 4],
      [2, 1],
    ])
      expect((await probe((await run("audio-speed-pitch-changer", [one], { speed, to: "wav" })).blob)).seconds).toBeCloseTo(seconds, 1);
    const noise = (o: Record<string, unknown>) => code("audio-noise-reduction-highpass-filter", [one], o);
    expect(await noise({ highpass: 500, lowpass: 500 })).toBe("INVALID_RANGE");
    expect(await noise({ highpass: 0, lowpass: 0, denoise: "off" })).toBe("NO_FILTER");
  });

  it("ringtone length stays between 1 and 40 seconds and inside the file", async () => {
    const long = wav(45);
    const seconds = async (file: File, o: Record<string, unknown>) =>
      (await probe((await run("audio-ringtone-maker", [file], { to: "mp3", ...o })).blob)).seconds;
    expect(await seconds(long, { length: 99 })).toBeCloseTo(40, 0);
    for (const length of [0, -5]) expect(await seconds(long, { length })).toBeCloseTo(1, 0);
    expect(await seconds(one, { start: "1" })).toBeCloseTo(1, 0);
    expect(await code("audio-ringtone-maker", [one], { start: "1.9" })).toBe("INVALID_RANGE");
    const m4r = await run("audio-ringtone-maker", [one]);
    expect(m4r.filename).toBe("a-ringtone.m4r");
    expect((await probe(m4r.blob)).codec).toBe("aac");
  });

  it("several files: good ones are zipped, a broken one is reported", async () => {
    const out = await run("audio-format-converter", [one, new File(["x"], "bad.mp3"), wav(1, "b.wav")], { to: "wav" });
    expect(Object.keys(unzipSync(new Uint8Array(await out.blob.arrayBuffer())))).toEqual(["a-converted.wav", "b-converted.wav"]);
    expect(out.batchItems?.map((i) => i.status)).toEqual(["ok", "error", "ok"]);
  });
});
