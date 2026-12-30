/* Khmer mode for the video tools: summaries, notes, progress words and file-count/convert errors are Khmer; English is unchanged. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { FileOut } from "../../shared/report";
import { needFiles, outFile, parseTime, videoError } from "../common";
import { localizeSummary, vk } from "../kh";
import { videoMute, videoRotate } from "../convert";

vi.mock("../common", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../common")>()),
  loadMedia: async () => ({ QUALITY_HIGH: 1, QUALITY_MEDIUM: 2, QUALITY_LOW: 3 }),
  openVideo: async () => ({ duration: 10, hasAudio: true, container: "mp4", width: 640, height: 360 }),
  convert: async () => new Blob(["x"], { type: "video/mp4" }),
}));

const KHMER = /[\u1780-\u17ff]/;
const setLang = (l: string) => document.documentElement.setAttribute("lang", l);
const file = new File(["v"], "clip.mp4", { type: "video/mp4" });
afterEach(() => setLang("en"));

describe("video tools in Khmer", () => {
  it("renames summary keys and translates enumerations and notes", () => {
    setLang("km");
    const s: Record<string, unknown> = localizeSummary({
      target: "5 MB",
      fits: "yes",
      fit: "pad",
      note: "Nothing to change, so this is your original file",
      transition: "fade (0.5 s)",
      start: "none",
      rotate: "90cw",
      mirror: "h",
      size: "1.00 MB",
    });
    expect(Object.keys(s).join(" ")).not.toMatch(/[a-z]/);
    expect(JSON.stringify(s)).not.toMatch(/Nothing|yes|fade|pad/);
    expect(s["ទំហំ"]).toBe("1.00 MB");
    expect(String(s["ការផ្លាស់ប្តូរ"])).toContain("(0.5 s)");
  });

  it("keeps English output byte-identical", () => {
    const sum = { fits: "yes", note: "Nothing to change, so this is your original file", rotate: "90cw", transition: "fade (0.5 s)" };
    expect(localizeSummary(sum)).toBe(sum);
    expect(vk("reading frames")).toBe("reading frames");
    expect(() => needFiles([], 1, 1)).toThrow("Upload 1 video file.");
    expect(() => needFiles([], 1, 3)).toThrow("Upload 1 to 3 video files.");
    expect(() => parseTime("x", "Start time", 0)).toThrow(/^Start time must look like/);
    expect(() => {
      throw videoError("X", "This video cannot be converted here: its format is not known.");
    }).toThrow("This video cannot be converted here: its format is not known.");
  });

  it("translates file-count, time-label and conversion errors", () => {
    setLang("km");
    for (const f of [
      () => needFiles([], 1, 1),
      () => needFiles([], 2, 5),
      () => needFiles([], 1, 1, "audio"),
      () => parseTime("x", "Start time", 0),
      () => parseTime("x", "End time", 0),
    ]) {
      let msg = "";
      try {
        f();
      } catch (e) {
        msg = (e as Error).message;
      }
      expect(msg).toMatch(KHMER);
      expect(msg).not.toMatch(/Upload|Start time|End time|must look/);
    }
    expect(vk("This video cannot be converted here: this browser cannot read it, its format is not known.")).not.toMatch(/browser|format/);
    expect(vk("Limited to 4096 pixels on the long side")).toMatch(KHMER);
  });

  it("engine summaries come out in Khmer", async () => {
    setLang("km");
    for (const [eng, o] of [
      [videoMute, {}],
      [videoRotate, { rotate: "90cw", flip: "h" }],
    ] as const) {
      const r = (await eng({ text: "", options: o, files: [file] })) as FileOut;
      expect(r.summary && Object.keys(r.summary).join(" ")).toMatch(KHMER);
      expect(JSON.stringify(r.summary)).not.toMatch(/unchanged|90cw|"mirror"|"rotate"|"size"/);
    }
    expect(outFile(new Blob(), "a", { note: "x" }).summary).toEqual({ កំណត់ចំណាំ: "x" });
  });
});
