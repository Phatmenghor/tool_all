import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));
vi.mock("@/utils/axios/api", () => api);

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
    api.apiPost.mockResolvedValue({ content: [] });
    api.apiGet.mockResolvedValue({ id: "1" });
    api.apiPut.mockResolvedValue({ id: "1" });
    api.apiDelete.mockResolvedValue({ id: "1" });

    await run(fetchAllUsersService as never, { pageNo: 1 });
    expect(api.apiPost).toHaveBeenCalledWith("/api/v1/admin/users/all", { pageNo: 1 });
    await run(fetchUserByIdService as never, "9");
    expect(api.apiGet).toHaveBeenCalledWith("/api/v1/admin/users/9");
    await run(createUserService as never, { email: "a@b.co" });
    expect(api.apiPost).toHaveBeenCalledWith("/api/v1/admin/users", { email: "a@b.co" });
    await run(updateUserService as never, { userId: "3", userData: { displayName: "x" } });
    expect(api.apiPut).toHaveBeenCalledWith("/api/v1/admin/users/3", { displayName: "x" });
    await run(deleteUserService as never, "4");
    expect(api.apiDelete).toHaveBeenCalledWith("/api/v1/admin/users/4");
  });

  it("resolves a password reset with the default password", async () => {
    api.apiPost.mockResolvedValue({ defaultPassword: "pw123456" });
    const result = await run(resetUserPasswordService as never, "5");
    expect(api.apiPost).toHaveBeenCalledWith("/api/v1/admin/users/5/reset-password");
    expect(result.payload).toBe("pw123456");
  });
});
