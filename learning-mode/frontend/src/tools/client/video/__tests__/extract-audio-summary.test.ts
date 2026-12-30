import { expect, it, vi } from "vitest";
import { FileOut } from "../../shared/report";
import { convert } from "../common";
import { videoToAudio } from "../convert";

vi.mock("../common", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../common")>()),
  loadMedia: vi.fn(),
  openVideo: vi.fn().mockResolvedValue({ duration: 10, hasAudio: true }),
  convert: vi.fn().mockResolvedValue(new Blob(["audio"], { type: "audio/wav" })),
}));

it.each([
  ["2", "5", 5, "0:03.0"],
  ["2", "30", 10, "0:08.0"],
  ["2", "", undefined, "0:08.0"],
])("reports the requested audio clip from %s to %s", async (start, end, expectedEnd, length) => {
  const file = new File(["video"], "clip.mp4", { type: "video/mp4" });
  const result = await videoToAudio({ text: "", options: { to: "wav", start, end }, files: [file] });

  expect(result).toBeInstanceOf(FileOut);
  expect((result as FileOut).summary?.length).toBe(length);
  const options = vi.mocked(convert).mock.lastCall?.[3];
  expect(options?.trim?.start).toBe(2);
  expect(options?.trim?.end).toBe(expectedEnd);
});
