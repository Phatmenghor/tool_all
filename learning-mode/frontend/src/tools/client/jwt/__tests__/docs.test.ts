import { JWT_DOCS } from "@/tools/docs/jwt";
import { describe, expect, it } from "vitest";
import { runSample, shapeOfText } from "@/tools/docs/jwt/example-output";
import { JWT_TOOLS } from "../index";

describe("JWT docs", () => {
  it("covers every engine with one guide", () => {
    expect(JWT_DOCS.map((d) => d.slug).sort()).toEqual(Object.keys(JWT_TOOLS).sort());
  });

  for (const doc of JWT_DOCS) {
    it(doc.slug, async () => {
      const tool = JWT_TOOLS[doc.slug];
      expect(doc.fields.map((f) => f.name)).toEqual(tool.options.map((f) => f.name));
      const articles = [doc.overview, doc.purpose, doc.whenToUse, ...doc.steps, ...doc.useCases, ...doc.security];
      for (const text of articles) {
        expect(text.en.length).toBeGreaterThan(8);
        expect(text.kh).toMatch(/[\u1780-\u17ff]/);
      }
      for (const [i, example] of [doc.examples.basic[0], doc.examples.advanced[0]].entries()) {
        const options = JSON.parse(example.code);
        expect(options).toEqual(tool.samples[i]);
        const actual = await runSample(tool, options);
        expect(example.output).toBeTruthy();
        if (tool.random) expect(shapeOfText(actual)).toEqual(shapeOfText(example.output ?? ""));
        else expect(actual).toBe(example.output);
      }
    });
  }
});
