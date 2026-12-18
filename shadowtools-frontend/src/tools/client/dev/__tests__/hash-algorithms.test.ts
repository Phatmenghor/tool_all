import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { TextOut } from "@/tools/client/shared/report";

const run = async (algorithm: string, input = "abc") => {
  const engines = await loadCategoryEngines("developer-tools");
  const r = await engines["hash-generator"]({ text: "", options: { input, algorithm }, files: [] });
  return (r as TextOut).text.trim();
};

describe("hash-generator algorithms", () => {
  it("matches published test vectors", { timeout: 60000 }, async () => {
    expect(await run("crc32")).toBe("352441c2");
    expect(await run("ripemd160")).toBe("8eb208f7e05d987a9b044a8e98c6b087f15a0bfc");
    expect(await run("sha3-224")).toBe("e642824c3f8cf24ad09234ee7d3c766fc9a3a5168d0c94ad73b46fdf");
    expect(await run("keccak-256")).toBe("4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45");
    expect(await run("sha512-256")).toBe("53048e2681941ef99b2e29b76b4c7dabe4c2d0c634fc6d46e0e2f13107e7af23");
  });
  it("shows every algorithm with 'all'", async () => {
    const text = await run("all");
    for (const n of ["md5", "sha256", "sha3-384", "blake3", "ripemd160", "crc32"]) expect(text).toContain(`${n}: `);
  });
});
