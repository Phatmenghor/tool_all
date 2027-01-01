import { describe, it, expect, vi } from "vitest";

const post = vi.fn();
vi.mock("@/utils/axios", () => ({ axiosClientWithAuth: { post: (...a: unknown[]) => post(...a) } }));

import { fetchAdminCategory } from "../admin/services/categories-admin.service";

describe("fetchAdminCategory", () => {
  it("flattens the server's { category, translations } into one record", async () => {
    const translations = { en: { name: "Text" }, kh: { name: "អត្ថបទ" } };
    post.mockResolvedValue({ data: { data: { category: { id: "c1", name: "Text" }, translations } } });
    await expect(fetchAdminCategory("c1")).resolves.toEqual({ id: "c1", name: "Text", translations });
  });
});
