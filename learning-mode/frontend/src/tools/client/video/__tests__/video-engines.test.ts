import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { fmtTime, needFiles, num, parseTime } from "../common";

describe("video tools registry", () => {
  it("has a browser engine for every video tool, and nothing else", async () => {
    const engines = await loadCategoryEngines("video-tools");
    expect(Object.keys(engines).sort()).toEqual([...CLIENT_CATEGORY_SLUGS["video-tools"]].sort());
    expect(CLIENT_CATEGORY_SLUGS["video-tools"]).toHaveLength(10);
  });

  it("explains clearly when the browser cannot encode video", async () => {
    const engines = await loadCategoryEngines("video-tools");
    const file = new File([new Uint8Array(10)], "a.mp4", { type: "video/mp4" });
    for (const slug of CLIENT_CATEGORY_SLUGS["video-tools"]) {
      const files = slug === "video-merger-concatenator" ? [file, file] : [file];
      await expect(engines[slug]({ text: "", options: {}, files }), slug).rejects.toThrow(/cannot process video/);
    }
  });

  it("checks the number of files before doing anything", async () => {
    const engines = await loadCategoryEngines("video-tools");
    await expect(engines["video-trimmer-cutter"]({ text: "", options: {}, files: [] })).rejects.toThrow(/Upload 1 video file/);
    const f = new File([new Uint8Array(1)], "a.mp4");
    await expect(engines["video-merger-concatenator"]({ text: "", options: {}, files: [f] })).rejects.toThrow(/2 to 10 video clip/);
  });
});

describe("video helpers", () => {
  it("reads times as seconds, m:s or h:m:s", () => {
    expect(parseTime("90", "Start", 0)).toBe(90);
    expect(parseTime("1:30", "Start", 0)).toBe(90);
    expect(parseTime("1:02:03.5", "Start", 0)).toBe(3723.5);
    expect(parseTime("", "End", null)).toBeNull();
    expect(() => parseTime("1:xx", "Start", 0)).toThrow(/Start must look like/);
    expect(() => parseTime("-5", "End", null)).toThrow();
  });
  it("formats time and numbers", () => {
    expect(fmtTime(75.25)).toBe("1:15.3");
    expect(num("4", 1)).toBe(4);
    expect(num("", 7)).toBe(7);
    expect(num("abc", 7)).toBe(7);
  });
  it("needFiles enforces the range", () => {
    const f = new File([], "x.mp4");
    expect(needFiles([f], 1, 1)).toHaveLength(1);
    expect(() => needFiles([f, f], 1, 1)).toThrow();
    expect(needFiles([f, f, f], 2, 10)).toHaveLength(3);
  });
});
