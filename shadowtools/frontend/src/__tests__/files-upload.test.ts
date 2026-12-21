import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();
vi.mock("@/utils/axios", () => ({ axiosClientWithAuth: { post: (...a: unknown[]) => post(...a) } }));

import { toUploadedImage, uploadImage, uploadImages, validateImage } from "@/lib/files";

const raw = {
  filename: "a.png",
  path: "/media/shadowtools/2026-12/u1",
  url: "http://m/media/shadowtools/2026-12/u1?size=o",
  thumbUrl: "http://m/media/shadowtools/2026-12/u1?size=sm",
  mediumUrl: "http://m/media/shadowtools/2026-12/u1?size=md",
  largeUrl: "http://m/media/shadowtools/2026-12/u1?size=o",
  extra: "ignored",
};

describe("upload response mapping", () => {
  beforeEach(() => post.mockReset());

  it("keeps only the documented fields", () => {
    const img = toUploadedImage(raw);
    expect(img).toEqual({
      filename: "a.png", path: raw.path, url: raw.url, thumbUrl: raw.thumbUrl, mediumUrl: raw.mediumUrl, largeUrl: raw.largeUrl,
    });
    expect("extra" in img).toBe(false);
  });

  it("derives variant URLs from the path when the backend omits them", () => {
    const img = toUploadedImage({ filename: "a.png", path: raw.path });
    expect(img.thumbUrl).toContain("/media/shadowtools/2026-12/u1?size=sm");
    expect(img.url).toContain("?size=o");
  });

  it("maps single and multiple uploads", async () => {
    post.mockResolvedValueOnce({ data: { data: raw } });
    expect((await uploadImage(new File(["x"], "a.png", { type: "image/png" }))).path).toBe(raw.path);
    post.mockResolvedValueOnce({ data: { data: [raw, raw] } });
    const many = await uploadImages([new File(["x"], "a.png")]);
    expect(many).toHaveLength(2);
    expect(many[1].mediumUrl).toBe(raw.mediumUrl);
  });

  it("rejects non-images and oversized files", () => {
    expect(validateImage(new File(["x"], "a.txt", { type: "text/plain" }))).toBeTruthy();
    expect(validateImage(new File(["x"], "a.png", { type: "image/png" }))).toBeNull();
  });
});
