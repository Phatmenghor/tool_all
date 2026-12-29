/* Khmer mode for the Audio Tools: file-count messages, report values and progress notes are Khmer; English is unchanged. */
import { afterEach, describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { needAudioFiles, readingNote, tx } from "../kh";

const KHMER = /[\u1780-\u17ff]/;
const setLang = (l: string) => document.documentElement.setAttribute("lang", l);
afterEach(() => setLang("en"));

const msg = async (slug: string, files: File[]) => {
  const eng = await loadCategoryEngines("audio-tools");
  try {
    await eng[slug]({ text: "", options: {}, files });
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error("expected an error");
};

describe("audio tools in Khmer", () => {
  it("file-count messages are Khmer, English unchanged", async () => {
    setLang("km");
    const one = await msg("audio-trimmer-cutter", []);
    expect(one).toMatch(KHMER);
    expect(one).not.toMatch(/Upload|audio file/);
    const many = await msg("audio-merger-joiner", [new File([new Uint8Array(1)], "a.mp3")]);
    expect(many).toMatch(KHMER);
    expect(many).not.toMatch(/Upload|audio/);
    setLang("en");
    expect(await msg("audio-trimmer-cutter", [])).toBe("Upload 1 audio file.");
    expect(await msg("audio-merger-joiner", [new File([new Uint8Array(1)], "a.mp3")])).toBe("Upload 2 to 20 audio files.");
  });
  it("report values and progress notes are Khmer, English unchanged", () => {
    setLang("km");
    for (const w of ["kept", "changes with speed", "off", "silent", "light", "strong", "saving", "filtering", "reducing hiss"]) {
      expect(tx(w)).toMatch(KHMER);
    }
    expect(tx("Nothing to change, so this is your original file")).toMatch(KHMER);
    expect(tx("Start time")).toMatch(KHMER);
    expect(readingNote(2, 5)).toMatch(KHMER);
    expect(needAudioFiles([new File([], "a.mp3")], 1, 1)).toHaveLength(1);
    setLang("en");
    expect(tx("kept")).toBe("kept");
    expect(tx("off")).toBe("off");
    expect(readingNote(2, 5)).toBe("reading 2 / 5");
  });
});
