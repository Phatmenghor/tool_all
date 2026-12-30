import { afterEach, expect, it } from "vitest";
import { imgWords } from "../kh";

const setLang = (l: string) => {
  document.documentElement.lang = l;
};
afterEach(() => setLang("en"));

const all = () => [
  imgWords.keptOriginal(),
  imgWords.saved(12, "3 KB"),
  imgWords.from("3 KB"),
  imgWords.frames(4),
  imgWords.files(3),
  imgWords.couldNotProcess(),
  imgWords.noMetadata(),
  imgWords.removed(["a"]),
  imgWords.exifTags(2),
  imgWords.gps(),
  imgWords.comments(),
  imgWords.autoOriented(),
  imgWords.icc(),
];

it("English summaries stay byte-identical", () => {
  setLang("en");
  expect(imgWords.keptOriginal()).toBe("Already optimal · kept original");
  expect(imgWords.saved(12, "3 KB")).toBe("Saved 12% (from 3 KB)");
  expect(imgWords.frames(4)).toBe("4 frames");
  expect(imgWords.exifTags(1)).toBe("1 EXIF tag");
  expect(imgWords.exifTags(2)).toBe("2 EXIF tags");
  expect(imgWords.removed(["GPS location", "XMP"])).toBe("Removed GPS location, XMP");
  expect(imgWords.noMetadata()).toBe("No metadata found · saved clean");
});

it("Khmer summaries contain Khmer and no English words", () => {
  setLang("km");
  for (const s of all()) {
    expect(s).toMatch(/[\u1780-\u17FF]/);
    expect(s.replace(/EXIF|GPS|ICC|KB/g, "")).not.toMatch(/[A-Za-z]{3,}/);
  }
});
