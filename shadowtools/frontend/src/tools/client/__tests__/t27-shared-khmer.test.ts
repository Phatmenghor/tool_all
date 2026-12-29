import { afterEach, describe, expect, it } from "vitest";
import { runtimeT } from "@/i18n/runtime";
import { labelOfKey } from "@/workspace/media/media-utils";
import { Opts } from "../shared/opts";
import { xkitEngine } from "../shared/xkit";

const setLang = (l: string) => (document.documentElement.lang = l);
const KHMER = /[\u1780-\u17FF]/;
afterEach(() => setLang("en"));

const num = (min?: number, max?: number) => ({ name: "n", label: "amount", type: "number", default: 5, min, max });
const run = async (spec: object, value: unknown) => {
  const engines = xkitEngine([{ slug: "t", definition: { options: [spec] } }], { t: async () => ({}) } as never);
  try {
    await (engines.t as never as (i: unknown) => Promise<unknown>)({ options: { n: value }, files: [] });
    return "";
  } catch (e) {
    return (e as Error).message;
  }
};

describe("T27 shared Khmer", () => {
  it("range messages: English unchanged, Khmer translated", async () => {
    expect(await run(num(1, 10), "20")).toBe("Amount must be between 1 and 10.");
    expect(await run(num(1), "0")).toBe("Amount must be at least 1.");
    expect(await run(num(undefined, 3), "9")).toBe("Amount must be at most 3.");
    setLang("km");
    for (const m of [await run(num(1, 10), "20"), await run(num(1), "0"), await run(num(undefined, 3), "9")]) {
      expect(m).toMatch(KHMER);
      expect(m).not.toMatch(/must be/);
    }
  });
  it("labelOfKey passes Khmer keys through", () => {
    expect(labelOfKey("loudnessBefore")).toBe("Loudness before");
    expect(labelOfKey("ទំហំ")).toBe("ទំហំ");
  });
  it("option name Max replacements", () => {
    const fail = () => {
      try {
        new Opts({}).str("max_replacements", null, true);
      } catch (e) {
        return (e as Error).message;
      }
      return "";
    };
    expect(fail()).toBe("'Max replacements' is required.");
    setLang("km");
    expect(fail()).toMatch(/ចំនួនជំនួសអតិបរមា/);
  });
  it("new keys exist in both languages", () => {
    for (const k of ["zipFiles", "zipFailed", "zipSize", "unknownType"]) {
      setLang("en");
      const en = runtimeT(`engineErrors.shared.${k}`);
      setLang("km");
      expect(runtimeT(`engineErrors.shared.${k}`)).toMatch(KHMER);
      expect(en).not.toMatch(KHMER);
    }
    setLang("en");
    expect(runtimeT("engineErrors.shared.audioEncoderUnavailable", { kind: "MP3" })).toBe(
      "The MP3 encoder could not be loaded. Check your connection and try again.",
    );
    setLang("km");
    expect(runtimeT("engineErrors.shared.audioEncoderUnavailable", { kind: "MP3" })).toMatch(KHMER);
  });
});
