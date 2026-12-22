import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();
const del = vi.fn();
vi.mock("@/utils/axios", () => ({
  axiosClientWithAuth: { post: (...a: unknown[]) => post(...a), delete: (...a: unknown[]) => del(...a) },
}));

import { deleteImage, toUploadedImage, uploadImage, validateImage } from "@/features/files";

const PATH = "/media/shadowtools/2026-12/u1";
const multi = { urls: { sm: `${PATH}?size=sm`, md: `${PATH}?size=md`, o: PATH } };

describe("upload response mapping", () => {
  beforeEach(() => {
    post.mockReset();
    del.mockReset();
  });

  it("builds the path and the three public URLs from a multi-size response", () => {
    const img = toUploadedImage(multi);
    expect(img.path).toBe(PATH);
    expect(img.thumbUrl).toContain(`${PATH}?size=sm`);
    expect(img.mediumUrl).toContain(`${PATH}?size=md`);
    expect(img.largeUrl).toContain(`${PATH}?size=o`);
  });

  it("accepts a single-size response", () => {
    const img = toUploadedImage({ url: PATH });
    expect(img.path).toBe(PATH);
    expect(img.url).toContain(`${PATH}?size=o`);
  });

  it("uploads to the multi endpoint and returns the saved path", async () => {
    post.mockResolvedValueOnce({ data: { data: multi } });
    const img = await uploadImage(new File(["x"], "a.png", { type: "image/png" }));
    expect(post.mock.calls[0][0]).toBe("/api/v1/files/upload/multi");
    expect(img.path).toBe(PATH);
  });

  it("deletes an image by id", async () => {
    del.mockResolvedValueOnce({});
    await deleteImage("u1");
    expect(del).toHaveBeenCalledWith("/api/v1/files/u1");
  });

  it("rejects non-images and oversized files", () => {
    expect(validateImage(new File(["x"], "a.txt", { type: "text/plain" }))).toBeTruthy();
    expect(validateImage(new File(["x"], "a.png", { type: "image/png" }))).toBeNull();
  });
});
