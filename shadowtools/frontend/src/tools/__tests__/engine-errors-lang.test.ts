/* Engine errors follow the page language: English by default, Khmer when <html lang="km">. */
import { afterEach, describe, expect, it } from "vitest";
import { dateIn } from "../client/shared/dates";

describe("engine error language", () => {
  afterEach(() => {
    document.documentElement.lang = "";
  });

  it("is English by default and Khmer on a Khmer page", () => {
    const run = () => {
      try {
        dateIn({ d: "nope" }, "d", "Start");
      } catch (e) {
        return (e as Error).message;
      }
      return "";
    };
    const en = run();
    expect(en).toMatch(/^Please enter Start as YYYY-MM-DD/);
    document.documentElement.lang = "km";
    const km = run();
    expect(km).not.toBe(en);
    expect(km).toMatch(/[\u1780-\u17FF]/);
  });
});
