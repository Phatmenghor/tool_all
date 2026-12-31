import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { extOf, lengthLabel } from "../codec";

describe("audio tools registry", () => {
  it("has a browser engine for every audio tool, and nothing else", async () => {
    const engines = await loadCategoryEngines("audio-tools");
    expect(Object.keys(engines).sort()).toEqual([...CLIENT_CATEGORY_SLUGS["audio-tools"]].sort());
    expect(CLIENT_CATEGORY_SLUGS["audio-tools"]).toHaveLength(8);
  });

  it("checks the number of files first", async () => {
    const engines = await loadCategoryEngines("audio-tools");
    await expect(engines["audio-trimmer-cutter"]({ text: "", options: {}, files: [] })).rejects.toThrow(/Upload 1 audio file/);
    const f = new File([new Uint8Array(1)], "a.mp3");
    await expect(engines["audio-merger-joiner"]({ text: "", options: {}, files: [f] })).rejects.toThrow(/2 to 20 audio/);
  });

  it("explains clearly when the browser cannot process audio", async () => {
    const engines = await loadCategoryEngines("audio-tools");
    const f = new File([new Uint8Array(8)], "a.mp3");
    await expect(engines["audio-format-converter"]({ text: "", options: {}, files: [f] })).rejects.toThrow(/cannot process audio/);
  });

  it("carries a rounded audio duration into the next minute", () => {
    expect(lengthLabel({ rate: 100, ch: [new Float32Array(5998)] })).toBe("1:00.0");
  });

  it("recognises formats by file name", () => {
    expect(extOf("Song.MP3")).toBe("mp3");
    expect(extOf("voice.m4a")).toBe("m4a");
    expect(extOf("clip.mp4")).toBe("m4a");
    expect(extOf("notes.wma")).toBeNull();
  });
});
