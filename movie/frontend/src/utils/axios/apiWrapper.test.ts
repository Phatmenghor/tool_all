import { describe, expect, it } from "vitest";
import { createApiThunk } from "@/utils/axios/apiWrapper";

const run = async (thunk: ReturnType<typeof createApiThunk<string, number, number>>) => {
  const dispatch = () => undefined;
  return thunk(1)(dispatch, () => ({}), undefined);
};

describe("createApiThunk", () => {
  it("transforms a successful response", async () => {
    const thunk = createApiThunk<string, number, number>("t/ok", async (n) => n + 1, {
      transformResponse: (n) => `#${n}`,
    });
    const result = await run(thunk);
    expect(result.type).toBe("t/ok/fulfilled");
    expect(result.payload).toBe("#2");
  });

  it("rejects with a friendly message", async () => {
    const thunk = createApiThunk<string, number, number>("t/fail", async () => {
      throw { response: { status: 403, data: {} } };
    });
    const result = await run(thunk);
    expect(result.type).toBe("t/fail/rejected");
    expect(result.payload).toMatch(/permission/);
  });
});
