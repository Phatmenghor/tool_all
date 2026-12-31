import { execFileSync, spawnSync } from "node:child_process";
import * as nodeBuffer from "node:buffer";
import { afterAll, expect, it, vi } from "vitest";
import { InputVideoTrack } from "mediabunny";
import { VIDEO_ENGINES } from "../index";
import type { FileOut } from "../../shared/report";

// Packet copies need no decoder. Bypass the browser capability gates only.
vi.stubGlobal("File", nodeBuffer.File);
vi.stubGlobal("Blob", nodeBuffer.Blob);
vi.stubGlobal("VideoEncoder", class {});
vi.stubGlobal("AudioEncoder", class {});
vi.spyOn(InputVideoTrack.prototype, "canDecode").mockResolvedValue(true);
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const hasMedia = ["ffmpeg", "ffprobe"].every((bin) => spawnSync(bin, ["-version"]).status === 0);
const cases = [
  ["video-mute-remove-audio", "mp4", "video"],
  ["video-format-converter", "mkv", "audio video"],
  ["video-to-audio-extractor", "m4a", "audio"],
];
for (const [slug, to, streams] of cases)
  it.skipIf(slug !== "video-mute-remove-audio" || !hasMedia)(slug, async () => {
    const input = execFileSync("ffmpeg", [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=red:s=64x48:r=10",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440",
      "-t",
      "1",
      "-c:v",
      "libx264",
      "-c:a",
      "aac",
      "-movflags",
      "frag_keyframe+empty_moov",
      "-f",
      "mp4",
      "pipe:1",
    ]);
    const files = [new File([new Uint8Array(input)], "red.mp4")];
    const out = (await VIDEO_ENGINES[slug]({ files, text: "", options: { to } })) as FileOut;
    const bytes = Buffer.from(await out.blob.arrayBuffer());
    const probe = JSON.parse(
      execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-count_frames", "-of", "json", "pipe:0"], {
        input: bytes,
      }).toString(),
    );
    expect(probe.format.format_name).toContain(to === "mkv" ? "matroska" : "mp4");
    expect(
      probe.streams
        .map((s: { codec_type: string }) => s.codec_type)
        .sort()
        .join(" "),
    ).toBe(streams);
    for (const s of probe.streams) {
      if (s.codec_type === "video") expect(s).toMatchObject({ width: 64, height: 48, nb_read_frames: "10" });
      else expect(Number(s.nb_read_frames)).toBeGreaterThan(40);
    }
  });
