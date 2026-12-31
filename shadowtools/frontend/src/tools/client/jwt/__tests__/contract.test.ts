/* Contract every registered JWT tool must meet: bilingual text, valid options, deterministic runnable samples, no secret echo. */
import { describe, expect, it } from "vitest";
import { exampleOutput, shapeOfText } from "../core/example";
import { FX_HS_SECRET, FX_KEYS, FX_OTHER_SECRET } from "../core/fixtures";
import { helpOf, labelOf } from "../core/labels";
import type { Pair } from "../core/errors";
import { JWT_TOOLS } from "../index";

const KHMER = /[\u1780-\u17ff]/;
const LATIN_OK = new Set(
  "token jwt jws jwe jwk jwks pem alg kid iss aud sub exp nbf iat jti pkce oauth openid curl postman json jwt-id id url uri http https cors api rsa ec hmac secret tls ssl csrf xss nginx spring".split(
    " ",
  ),
);
const khOk = (s: string) =>
  KHMER.test(s) ||
  s
    .toLowerCase()
    .split(/[\s/()-]+/)
    .filter(Boolean)
    .every((w) => LATIN_OK.has(w) || /^[A-Z0-9]+$/.test(w));
const pairOk = (p: Pair | undefined | null): boolean => !!p && p[0].trim().length > 3 && KHMER.test(p[1]) && !KHMER.test(p[0]);

const privateD = Object.values(FX_KEYS).map((k) => (k.privateJwk as { d: string }).d);

describe("every registered JWT tool meets the contract", () => {
  const entries = Object.entries(JWT_TOOLS);
  it("has tools registered", () => expect(entries.length).toBeGreaterThan(0));
  for (const [slug, tool] of entries) {
    describe(slug, () => {
      it("has complete bilingual text", () => {
        expect(KHMER.test(tool.nameKh), "nameKh").toBe(true);
        for (const k of ["overview", "purpose", "whenToUse", "useCase"] as const) expect(pairOk(tool[k]), k).toBe(true);
        if (tool.limits) expect(pairOk(tool.limits), "limits").toBe(true);
        if (tool.verifyLabel) expect(pairOk(tool.verifyLabel), "verifyLabel").toBe(true);
      });
      it("declares valid options with EN + KH labels and help", () => {
        const names = new Set<string>();
        for (const o of tool.options) {
          expect(names.has(o.name), `duplicate option ${o.name}`).toBe(false);
          names.add(o.name);
          const label = labelOf(o);
          expect(label[0].length > 0 && khOk(label[1]), `${o.name} KH label`).toBe(true);
          const help = helpOf(o);
          expect(help && help[0].length > 8 && KHMER.test(help[1]), `${o.name} help`).toBeTruthy();
          if (o.type === "select") {
            expect(o.options?.length, `${o.name} choices`).toBeGreaterThan(0);
            expect(
              o.options!.some((c) => c.value === String(o.default)),
              `${o.name} default in choices`,
            ).toBe(true);
          }
          if (
            /secret|private|password|passphrase/i.test(o.name) &&
            (o.type === "text" || o.type === "textarea") &&
            !/Encoding|Placeholder/.test(o.name)
          )
            expect(o.type, `${o.name} must be a password box`).toBe("password");
        }
      });
      it("has two deterministic, runnable samples that fill every required option", async () => {
        const known = new Set(tool.options.map((o) => o.name));
        const required = tool.options.filter((o) => o.required).map((o) => o.name);
        let first: string[] = [];
        for (let i = 0; i < 2; i++) {
          const s = tool.samples[i];
          for (const k of Object.keys(s)) expect(known.has(k), `sample option ${k} is declared`).toBe(true);
          for (const r of required) expect(r in s, `sample ${i} fills required ${r}`).toBe(true);
          const out = await exampleOutput(await tool.run({ text: "", options: s, files: [] }));
          expect(out.length).toBeGreaterThan(0);
          first.push(out);
          if (!tool.emitsKeys) {
            for (const secret of [FX_HS_SECRET, FX_OTHER_SECRET, ...privateD])
              expect(out.includes(secret), "output must not echo secrets").toBe(false);
          }
          const again = await exampleOutput(await tool.run({ text: "", options: s, files: [] }));
          if (tool.random) expect(shapeOfText(again)).toEqual(shapeOfText(out));
          else expect(again).toBe(out);
        }
        first = [];
      });
    });
  }
});
