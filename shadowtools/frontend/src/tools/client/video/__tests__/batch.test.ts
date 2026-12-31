import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { ClientToolError, FileOut } from "../../shared/report";
import type { ReportEngine } from "../../shared/report";
import { withBatch } from "../../shared/batch";

const file = (n: string) => new File([new Uint8Array([1, 2, 3])], n);
const engine: ReportEngine = async ({ files, onProgress }) => {
  onProgress?.(100);
  if (files![0].name.startsWith("bad")) throw new ClientToolError("BAD", "cannot read this one");
  return new FileOut(new Blob([new Uint8Array(4)], { type: "video/mp4" }), "out.mp4", { ok: true });
};

describe("withBatch", () => {
  it("leaves one video exactly as it was", async () => {
    const r = (await withBatch(engine)({ text: "", options: {}, files: [file("a.mp4")] })) as FileOut;
    expect(r.filename).toBe("out.mp4");
    expect(r.batchItems).toBeUndefined();
  });

  it("returns a list and one ZIP, keeping the failures", async () => {
    const seen: number[] = [];
    const r = (await withBatch(engine)({
      text: "",
      options: {},
      files: [file("a.mp4"), file("bad.mp4"), file("c.mp4")],
      onProgress: (p) => seen.push(p),
    })) as FileOut;
    expect(r.batchItems?.map((i) => i.status)).toEqual(["ok", "error", "ok"]);
    expect(r.batchItems?.[1].error).toMatch(/cannot read/);
    expect(Object.keys(unzipSync(new Uint8Array(await r.blob.arrayBuffer()))).sort()).toEqual(["out-2.mp4", "out.mp4"]);
    expect(Math.max(...seen)).toBeGreaterThan(60);
  });

  it("throws the first error when every video fails", async () => {
    await expect(withBatch(engine)({ text: "", options: {}, files: [file("bad1.mp4"), file("bad2.mp4")] })).rejects.toThrow(/cannot read/);
  });
});
