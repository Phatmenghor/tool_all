import { describe, expect, it } from "vitest";
import { isMediaPath, MEDIA_BASE_URL, mediaSrcSet, mediaUrl } from "@/lib/media";

const PATH = "/media/shadowtools/2026-12/abc-123";

describe("mediaUrl", () => {
  it("returns undefined for empty input", () => {
    expect(mediaUrl(undefined)).toBeUndefined();
    expect(mediaUrl(null)).toBeUndefined();
    expect(mediaUrl("")).toBeUndefined();
  });

  it("prefixes /media paths with the media host and adds the size", () => {
    expect(mediaUrl(PATH, "sm")).toBe(`${MEDIA_BASE_URL}${PATH}?size=sm`);
    expect(mediaUrl(PATH)).toBe(`${MEDIA_BASE_URL}${PATH}?size=o`);
  });

  it("replaces an existing size on a full media URL", () => {
    expect(mediaUrl(`${MEDIA_BASE_URL}${PATH}?size=md`, "sm")).toBe(`${MEDIA_BASE_URL}${PATH}?size=sm`);
  });

  it("leaves foreign absolute URLs untouched", () => {
    expect(mediaUrl("https://lh3.googleusercontent.com/a/x", "sm")).toBe("https://lh3.googleusercontent.com/a/x");
    expect(mediaUrl("/images/hero-tools.jpg")).toBe("/images/hero-tools.jpg");
  });
});

describe("isMediaPath / mediaSrcSet", () => {
  it("detects media references", () => {
    expect(isMediaPath(PATH)).toBe(true);
    expect(isMediaPath(`${MEDIA_BASE_URL}${PATH}`)).toBe(true);
    expect(isMediaPath("https://example.com/a.png")).toBe(false);
  });

  it("builds a srcset only for media images", () => {
    const set = mediaSrcSet(PATH)!;
    expect(set).toContain("?size=sm 160w");
    expect(set).toContain("?size=o 1600w");
    expect(mediaSrcSet("https://example.com/a.png")).toBeUndefined();
  });
});
