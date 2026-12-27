/* Agent A: every sample of every tool in the encoding, parsing, builders, query, format and validate modules runs to a non-empty result. */
import { describe, expect, it } from "vitest";
import { runSample } from "@/tools/docs/url/samples";
import { builderTools } from "../tools/builders";
import { encodingTools } from "../tools/encoding";
import { formatTools } from "../tools/format";
import { parsingTools } from "../tools/parsing";
import { queryTools } from "../tools/query";
import { validateTools } from "../tools/validate";

const MODULES = { encodingTools, parsingTools, builderTools, queryTools, formatTools, validateTools };

describe("agent A samples", () => {
  for (const [name, mod] of Object.entries(MODULES)) {
    it(`${name}: both samples of every tool run`, async () => {
      const failures: string[] = [];
      for (const [slug, t] of Object.entries(mod)) {
        for (const [i, s] of t.samples.entries()) {
          try {
            const a = await runSample(t, s);
            if (a.length === 0) failures.push(`${slug}#${i}: empty`);
          } catch (e) {
            failures.push(`${slug}#${i}: ${(e as Error).message}`);
          }
        }
      }
      expect(failures).toEqual([]);
    }, 120_000);
  }
});
