import { describe, expect, it } from "vitest";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { getToolScreen } from "../../registry";
import "../../screens";
import { MEDIA_CONFIG } from "../media-config";
import { effectsFor, fadeOf, rotateStep } from "../media-effects";
import en from "@/i18n/messages/en.json";
import kh from "@/i18n/messages/kh.json";
import { rangeFromValues, ratioOf, readRanges, sizeDelta, switchRangeFile, valuesFromRange, withRanges } from "../media-utils";

describe("media studio screens", () => {
  it("resolves a studio screen for every audio and video tool", () => {
    for (const category of ["audio-tools", "video-tools"] as const) {
      for (const slug of CLIENT_CATEGORY_SLUGS[category]) {
        const screen = getToolScreen(slug, category);
        expect(screen?.Layout, slug).toBeTypeOf("function");
        expect(MEDIA_CONFIG[slug], slug).toBeDefined();
        expect(screen?.legacy).not.toBe(true);
      }
    }
  });
  it("has a Khmer string for every English one", () => {
    expect(Object.keys(kh.screens.media).sort()).toEqual(Object.keys(en.screens.media).sort());
  });
});

describe("trim range helpers", () => {
  const cfg = MEDIA_CONFIG["audio-trimmer-cutter"].trim!;
  it("round trips start and end", () => {
    const v = valuesFromRange(cfg, {}, 1.5, 4, 10);
    expect(v).toMatchObject({ start: "0:01.5", end: "0:04" });
    expect(rangeFromValues(cfg, v, 10)).toEqual({ start: 1.5, end: 4 });
  });
  it("leaves the end empty when it is the end of the file", () => {
    expect(valuesFromRange(cfg, {}, 0, 10, 10).end).toBe("");
  });
  it("stores a length for the ringtone maker", () => {
    const ring = MEDIA_CONFIG["audio-ringtone-maker"].trim!;
    const v = valuesFromRange(ring, {}, 2, 12, 60);
    expect(v.length).toBe(10);
    expect(rangeFromValues(ring, v, 60)).toEqual({ start: 2, end: 12 });
  });
  it("keeps each file's own part", () => {
    const a = { name: "a.mp3", size: 1 },
      b = { name: "b.mp3", size: 2 };
    let v = withRanges({ start: "0:01", end: "0:02" }, a, true);
    v = switchRangeFile(v, a, b);
    expect(v.start).toBe("");
    v = withRanges({ ...v, start: "0:05" }, b, true);
    v = switchRangeFile(v, b, a);
    expect(v.start).toBe("0:01");
    expect(Object.keys(readRanges(v))).toHaveLength(2);
  });
});

describe("live preview helpers", () => {
  it("maps options to player effects", () => {
    expect(effectsFor("video-speed-changer", { speed: 2, audio: "mute" })).toMatchObject({ speed: 2, muted: true });
    expect(effectsFor("video-rotate-flip-editor", { rotate: "90ccw", flip: "both" })).toMatchObject({
      rotate: 270,
      flipH: true,
      flipV: true,
    });
    expect(effectsFor("video-resizer-aspect-ratio-cropper", { ratio: "9:16", fit: "pad" }).crop).toEqual({ ratio: 9 / 16, fit: "pad" });
    expect(effectsFor("audio-volume-normalizer-booster", { mode: "loudnorm", gain_db: 6 }).gainDb).toBe(0);
  });
  it("steps rotation and reads fades", () => {
    expect(rotateStep("0", 1)).toBe("90cw");
    expect(rotateStep("0", -1)).toBe("90ccw");
    expect(fadeOf({ fade: "2", fade_out: 0.5 })).toEqual({ inSec: 2, outSec: 0.5 });
  });
  it("parses ratios and size changes", () => {
    expect(ratioOf("2.39:1")).toBeCloseTo(2.39);
    expect(ratioOf("x")).toBeNull();
    expect(sizeDelta(100, 40)).toEqual({ kind: "smaller", pct: 60 });
  });
});
