import { afterEach, expect, it, vi } from "vitest";
import { DG_ENGINES } from "..";

afterEach(() => vi.unstubAllGlobals());

it("translates the Flyway warning independently of record locale and preserves SQL", async () => {
  const generate = async (lang: string) => {
    vi.stubGlobal("document", { documentElement: { lang } });
    const result = await DG_ENGINES["flyway-seed-migration-generator"]({
      options: { entity: "User", fields: "id:seq(1),firstName", count: 2, seed: "w53", locale: "en" },
      text: "",
    });
    return (result as { text: string }).text.split("\n");
  };
  const en = await generate("en");
  const km = await generate("km");
  expect(en[1]).toContain("Do not run in production.");
  expect(km[1]).toContain("កុំដំណើរការលើប្រព័ន្ធផលិតកម្ម។");
  expect(km.slice(2).join("\n")).toContain("INSERT INTO");
  expect(km.slice(2)).toEqual(en.slice(2));
});
