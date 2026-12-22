import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("@/utils/axios", () => ({ axiosClientWithAuth: api }));

import {
  createUserService,
  deleteUserService,
  fetchAllUsersService,
  fetchUserByIdService,
  resetUserPasswordService,
  updateUserService,
} from "./users-thunks";

const dispatch = () => undefined;
const run = <A>(thunk: (arg: A) => (d: typeof dispatch, g: () => object, e: undefined) => Promise<{ payload: unknown }>, arg: A) =>
  thunk(arg)(dispatch, () => ({}), undefined);

describe("users thunks", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls the admin endpoints", async () => {
    api.post.mockResolvedValue({ data: { data: { content: [] } } });
    api.get.mockResolvedValue({ data: { data: { id: "1" } } });
    api.put.mockResolvedValue({ data: { data: { id: "1" } } });
    api.delete.mockResolvedValue({ data: { data: { id: "1" } } });

    await run(fetchAllUsersService as never, { pageNo: 1 });
    expect(api.post).toHaveBeenCalledWith("/api/v1/admin/users/all", { pageNo: 1 }, { signal: undefined });
    await run(fetchUserByIdService as never, "9");
    expect(api.get).toHaveBeenCalledWith("/api/v1/admin/users/9", { signal: undefined });
    await run(createUserService as never, { email: "a@b.co" });
    expect(api.post).toHaveBeenCalledWith("/api/v1/admin/users", { email: "a@b.co" });
    await run(updateUserService as never, { userId: "3", userData: { displayName: "x" } });
    expect(api.put).toHaveBeenCalledWith("/api/v1/admin/users/3", { displayName: "x" });
    await run(deleteUserService as never, "4");
    expect(api.delete).toHaveBeenCalledWith("/api/v1/admin/users/4");
  });

  it("resolves a password reset with the default password", async () => {
    api.post.mockResolvedValue({ data: { data: { defaultPassword: "pw123456" } } });
    const result = await run(resetUserPasswordService as never, "5");
    expect(api.post).toHaveBeenCalledWith("/api/v1/admin/users/5/reset-password");
    expect(result.payload).toBe("pw123456");
  });
});
