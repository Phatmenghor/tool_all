import { describe, expect, it } from "vitest";
import {
  IMAGE_WIDTHS,
  imageSrcSet,
  isStoredImage,
  resolveImageUrl,
} from "@/lib/files";

describe("resolveImageUrl", () => {
  it("returns undefined for empty input", () => {
    expect(resolveImageUrl(undefined)).toBeUndefined();
    expect(resolveImageUrl(null)).toBeUndefined();
    expect(resolveImageUrl("")).toBeUndefined();
  });

  it("adds the requested size to stored images and defaults to the original", () => {
    expect(resolveImageUrl("/media/p/2026-01/abc", "sm")).toBe("/media/p/2026-01/abc?size=sm");
    expect(resolveImageUrl("/media/p/2026-01/abc", "md")).toBe("/media/p/2026-01/abc?size=md");
    expect(resolveImageUrl("/media/p/2026-01/abc")).toBe("/media/p/2026-01/abc?size=o");
  });

  it("replaces an existing size query instead of appending", () => {
    expect(resolveImageUrl("/media/p/2026-01/abc?size=sm", "o")).toBe("/media/p/2026-01/abc?size=o");
  });

  it("leaves external and local urls unchanged", () => {
    expect(resolveImageUrl("https://cdn.example.com/a.jpg", "sm")).toBe("https://cdn.example.com/a.jpg");
    expect(resolveImageUrl("/images/no-image.svg")).toBe("/images/no-image.svg");
  });
});

describe("imageSrcSet", () => {
  it("lists every stored variant with its width", () => {
    const set = imageSrcSet("/media/p/m/id");
    expect(set).toBe(
      [
        `/media/p/m/id?size=sm ${IMAGE_WIDTHS.sm}w`,
        `/media/p/m/id?size=md ${IMAGE_WIDTHS.md}w`,
        `/media/p/m/id?size=o ${IMAGE_WIDTHS.o}w`,
      ].join(", "),
    );
  });

  it("is undefined for non-stored images", () => {
    expect(imageSrcSet("https://x.test/a.png")).toBeUndefined();
    expect(imageSrcSet(null)).toBeUndefined();
  });
});

describe("isStoredImage", () => {
  it("detects the media prefix only", () => {
    expect(isStoredImage("/media/a/b/c")).toBe(true);
    expect(isStoredImage("/api/v1/x")).toBe(false);
    expect(isStoredImage(null)).toBe(false);
  });
});
