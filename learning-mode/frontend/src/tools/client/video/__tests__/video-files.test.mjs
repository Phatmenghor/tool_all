/* Real-browser video checks: ffmpeg makes the fixtures and reads the results back (skipped unless TOOLS_MEDIA_BROWSER_TESTS=1). */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mediaBrowserEnabled, openMediaBrowser } from "./a07-browser-harness.mjs";

const COLORS = { red: [255, 0, 0], green: [0, 255, 0], blue: [0, 0, 255], white: [255, 255, 255], black: [0, 0, 0] };

describe.skipIf(!mediaBrowserEnabled)("video file outputs", () => {
  let browser, dir, quad, timeline, red, blue, noisy;
  let n = 0;
  const ff = (args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { maxBuffer: 1 << 28 });
  const tmp = (ext) => path.join(dir, `f${n++}.${ext}`);
  const save = (bytes, ext) => { const p = tmp(ext); writeFileSync(p, bytes); return p; };
  const probe = (file) => JSON.parse(execFileSync("ffprobe", ["-v", "error", "-count_frames",
    "-show_entries", "format=duration,format_name:stream=codec_type,codec_name,width,height,nb_read_frames", "-of", "json", file], { encoding: "utf8" }));
  const stream = (info, type) => info.streams.find((s) => s.codec_type === type);
  /** Colour name of one pixel (given as a fraction of the picture) at time t. */
  const colorAt = (file, t, fx = 0.5, fy = 0.5) => {
    const v = stream(probe(file), "video");
    const raw = ff(["-i", file, "-ss", String(t), "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"]);
    const at = (Math.floor(fy * v.height) * v.width + Math.floor(fx * v.width)) * 3;
    const px = [raw[at], raw[at + 1], raw[at + 2]];
    const dist = (c) => c.reduce((s, x, i) => s + (x - px[i]) ** 2, 0);
    return Object.keys(COLORS).sort((a, b) => dist(COLORS[a]) - dist(COLORS[b]))[0];
  };
  const corners = (file) => [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map(([x, y]) => colorAt(file, 0.5, x, y)).join(",");
  const pcm = (file) => {
    const raw = ff(["-i", file, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "pipe:1"]);
    return Float32Array.from({ length: raw.length / 4 }, (_, i) => raw.readFloatLE(i * 4));
  };
  const toneHz = (signal) => { // zero crossings over the middle second
    let c = 0;
    for (let i = 8000; i < 24000; i++) if (signal[i - 1] < 0 && signal[i] >= 0) c++;
    return c;
  };
  const clip = (name, inputs, filter) => {
    const out = tmp("mp4");
    ff([...inputs, ...(filter ? ["-filter_complex", filter, "-map", "[v]", "-map", `${inputs.filter((x) => x === "-i").length - 1}:a`] : []),
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-shortest", out]);
    return { name, type: "video/mp4", bytes: readFileSync(out) };
  };
  const solid = (c, d) => ["-f", "lavfi", "-i", `color=c=${c}:s=320x240:r=30:d=${d}`];
  const sine = (d) => ["-f", "lavfi", "-i", `sine=frequency=440:sample_rate=48000:duration=${d}`];
  const run = async (slug, options, files, ext) => save(await browser.run(slug, options, files), ext);

  beforeAll(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), "video-tools-"));
    const cell = (c) => ["-f", "lavfi", "-i", `color=c=${c}:s=160x120:r=30:d=2`];
    quad = clip("quad.mp4", [...cell("red"), ...cell("0x00ff00"), ...cell("blue"), ...cell("white"), ...sine(2)],
      "[0][1]hstack[t];[2][3]hstack[b];[t][b]vstack[v]");
    timeline = clip("time.mp4", [...solid("red", 1), ...solid("0x00ff00", 1), ...solid("blue", 1), ...solid("white", 1), ...sine(4)],
      "[0][1][2][3]concat=n=4:v=1:a=0[v]");
    red = clip("red.mp4", [...solid("red", 1), ...sine(1)]);
    blue = clip("blue.mp4", [...solid("blue", 1), ...sine(1)]);
    noisy = clip("noisy.mp4", ["-f", "lavfi", "-i", "testsrc2=s=640x480:r=30:d=4,noise=alls=40:allf=t", ...sine(4)]);
    browser = await openMediaBrowser("video");
  }, 120000);
  afterAll(async () => { await browser?.close(); if (dir) rmSync(dir, { recursive: true, force: true }); });

  it("video-format-converter writes a WebM with the same picture and sound", async () => {
    const out = await run("video-format-converter", { to: "webm" }, [quad], "webm");
    const info = probe(out);
    expect(info.format.format_name).toContain("webm");
    expect([stream(info, "video").width, stream(info, "video").height]).toEqual([320, 240]);
    expect(Number(info.format.duration)).toBeCloseTo(2, 0);
    expect(stream(info, "audio")).toBeTruthy();
    expect(corners(out)).toBe("red,green,blue,white");
  }, 120000);

  it("video-compressor-target-size stays under the asked size", async () => {
    expect(noisy.bytes.length).toBeGreaterThan(1.5 * 1024 * 1024);
    const bytes = await browser.run("video-compressor-target-size", { mode: "target", preset: "custom", target_mb: 0.5 }, [noisy]);
    expect(bytes.length).toBeLessThanOrEqual(0.5 * 1024 * 1024);
    const info = probe(save(bytes, "mp4"));
    expect(Number(info.format.duration)).toBeCloseTo(4, 0);
    expect(stream(info, "video")).toBeTruthy();
  }, 120000);

  it("video-trimmer-cutter keeps exactly seconds 1 to 3", async () => {
    const out = await run("video-trimmer-cutter", { start: 1, end: 3, mode: "accurate" }, [timeline], "mp4");
    expect(Number(probe(out).format.duration)).toBeCloseTo(2, 0);
    expect([colorAt(out, 0.4), colorAt(out, 1.5)]).toEqual(["green", "blue"]);
  }, 120000);

  it("video-merger-concatenator joins the clips in order", async () => {
    const out = await run("video-merger-concatenator", { transition: "none", to: "mp4" }, [red, blue], "mp4");
    expect(Number(probe(out).format.duration)).toBeCloseTo(2, 0);
    expect([colorAt(out, 0.5), colorAt(out, 1.5)]).toEqual(["red", "blue"]);
  }, 120000);

  it("video-resizer-aspect-ratio-cropper crops to a centred square", async () => {
    const out = await run("video-resizer-aspect-ratio-cropper", { ratio: "1:1", fit: "crop" }, [quad], "mp4");
    const v = stream(probe(out), "video");
    expect([v.width, v.height]).toEqual([240, 240]);
    expect(corners(out)).toBe("red,green,blue,white");
  }, 120000);

  it("video-resizer-aspect-ratio-cropper pads with black bars", async () => {
    const out = await run("video-resizer-aspect-ratio-cropper", { ratio: "1:1", fit: "pad", height: 240 }, [quad], "mp4");
    const v = stream(probe(out), "video");
    expect([v.width, v.height]).toEqual([240, 240]);
    expect(colorAt(out, 0.5, 0.5, 0.03)).toBe("black");
    expect(colorAt(out, 0.5, 0.25, 0.35)).toBe("red");
  }, 120000);

  it("video-to-audio-extractor keeps the 440 Hz tone and drops the picture", async () => {
    const out = await run("video-to-audio-extractor", { to: "wav" }, [timeline], "wav");
    const info = probe(out);
    expect(stream(info, "video")).toBeUndefined();
    expect(Number(info.format.duration)).toBeCloseTo(4, 0);
    expect(Math.abs(toneHz(pcm(out)) - 440)).toBeLessThanOrEqual(3);
  }, 120000);

  it("video-mute-remove-audio removes only the sound", async () => {
    const out = await run("video-mute-remove-audio", {}, [quad], "mp4");
    const info = probe(out);
    expect(stream(info, "audio")).toBeUndefined();
    expect(Number(info.format.duration)).toBeCloseTo(2, 0);
    expect(corners(out)).toBe("red,green,blue,white");
  }, 120000);

  it("video-to-gif-converter samples the asked seconds at the asked rate and width", async () => {
    const out = await run("video-to-gif-converter", { start: 1, duration: 2, fps: 5, width: 160 }, [timeline], "gif");
    const v = stream(probe(out), "video");
    expect([v.width, v.height, Number(v.nb_read_frames)]).toEqual([160, 120, 10]);
    expect([colorAt(out, 0.4), colorAt(out, 1.4)]).toEqual(["green", "blue"]);
  }, 120000);

  it("video-speed-changer halves the length at 2x", async () => {
    const out = await run("video-speed-changer", { speed: 2 }, [timeline], "mp4");
    expect(Number(probe(out).format.duration)).toBeCloseTo(2, 0);
    expect([0.25, 0.75, 1.25, 1.75].map((t) => colorAt(out, t))).toEqual(["red", "green", "blue", "white"]);
    expect(stream(probe(out), "audio")).toBeTruthy();
  }, 120000);

  // turning a 2x2 picture: each expected string is the quadrant order TL,TR,BL,BR worked out by hand
  for (const [options, size, order] of [
    [{ rotate: "90cw" }, [240, 320], "blue,red,white,green"],
    [{ rotate: "90ccw" }, [240, 320], "green,white,red,blue"],
    [{ rotate: "180" }, [320, 240], "white,blue,green,red"],
    [{ rotate: "0", flip: "h" }, [320, 240], "green,red,white,blue"],
    [{ rotate: "0", flip: "v" }, [320, 240], "blue,white,red,green"],
    [{ rotate: "90cw", flip: "h" }, [240, 320], "red,blue,green,white"],
    [{ rotate: "90cw", flip: "v" }, [240, 320], "white,green,blue,red"],
  ]) {
    it(`video-rotate-flip-editor ${JSON.stringify(options)}`, async () => {
      const out = await run("video-rotate-flip-editor", options, [quad], "mp4");
      const v = stream(probe(out), "video");
      expect([v.width, v.height]).toEqual(size);
      expect(corners(out)).toBe(order);
    }, 120000);
  }
});
