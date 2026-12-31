/* R01b robustness harness for cron, nginx, sql, xml, yaml, url, uuid, jwt, api engines.
 * Every slug is run with: empty, whitespace, unicode/Khmer, boundary and large text; twice for determinism.
 * A tool may answer or throw a controlled error (ClientToolError / plain Error with a message); a TypeError,
 * RangeError or non-Error throw is an uncontrolled crash and fails. Generators are compared by shape only. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { FileOut, TextOut } from "@/tools/client/shared/report";
import { CLIENT_CATEGORY_SLUGS, type ClientCategory } from "@/tools/client/slugs";

const FAMILIES: ClientCategory[] = [
  "cron-tools",
  "nginx-tools",
  "sql-tools",
  "xml-tools",
  "yaml-tools",
  "url-tools",
  "uuid-id-generators",
  "jwt-tools",
  "api-tools",
];
const RANDOM =
  /uuid|ulid|nanoid|ksuid|guid|random|generator|generate|secret|token-gen|id-gen|snowflake|now|current|today|timestamp|jwt-.*(sign|create|build)|next|upcoming|benchmark/i;

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
});
afterAll(() => {
  vi.useRealTimers();
});

const KH = "សួស្តី ពិភពលោក ភាសាខ្មែរ";
const LARGE = `${"a: 1\n".repeat(60000)}`; // ~360 KB
const INPUTS: Record<string, string> = {
  empty: "",
  whitespace: "  \n\t \n ",
  khmer: KH,
  unicode: "héllo 😀 \u0000 \u202e 日本語",
  boundary: "0",
  brackets: "{[(<\"'",
  large: LARGE,
  longline: "x".repeat(300000),
};

type Res = { kind: string; value: string };
function norm(r: unknown): Res {
  if (r instanceof TextOut) return { kind: "text", value: r.text + "|" + r.filename };
  if (r instanceof FileOut) return { kind: "file", value: r.filename + ":" + r.blob.size };
  return { kind: "json", value: JSON.stringify(r) };
}
function shape(v: unknown): unknown {
  if (Array.isArray(v)) return v.length ? [shape(v[0])] : [];
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, shape((v as Record<string, unknown>)[k])]),
    );
  return v === null ? null : typeof v;
}
async function once(engine: (i: never) => unknown, text: string) {
  try {
    const r = await engine({ text, options: {}, files: [] } as never);
    return { ok: true as const, res: norm(r), raw: r };
  } catch (e) {
    return { ok: false as const, err: e };
  }
}

for (const cat of FAMILIES) {
  describe(`robustness ${cat}`, () => {
    for (const slug of CLIENT_CATEGORY_SLUGS[cat]) {
      it(
        slug,
        async () => {
          const engines = await loadCategoryEngines(cat);
          const engine = engines[slug];
          expect(typeof engine).toBe("function");
          for (const [name, text] of Object.entries(INPUTS)) {
            const t0 = Date.now();
            const a = await once(engine as never, text);
            const ms = Date.now() - t0;
            expect(ms, `${slug}/${name} took ${ms} ms`).toBeLessThan(20000);
            if (!a.ok) {
              const e = a.err;
              const controlled =
                e instanceof Error &&
                e.message.length > 0 &&
                !(e instanceof TypeError) &&
                !(e instanceof RangeError) &&
                !(e instanceof ReferenceError);
              expect(
                controlled,
                `${slug}/${name} uncontrolled: ${String(e instanceof Error ? e.stack?.split("\n").slice(0, 3).join(" | ") : e)}`,
              ).toBe(true);
            }
            if (name === "large" || name === "longline") continue; // repeat run only for small inputs (time)
            const b = await once(engine as never, text);
            expect(b.ok, `${slug}/${name} second run differs in success`).toBe(a.ok);
            if (a.ok && b.ok) {
              if (RANDOM.test(slug))
                expect(shape(a.raw instanceof TextOut || a.raw instanceof FileOut ? a.res.kind : a.raw)).toEqual(
                  shape(b.raw instanceof TextOut || b.raw instanceof FileOut ? b.res.kind : b.raw),
                );
              else expect(b.res, `${slug}/${name} not repeatable`).toEqual(a.res);
            } else if (!a.ok && !b.ok) {
              expect((b.err as Error).message).toBe((a.err as Error).message);
            }
          }
        },
        120000,
      );
    }
  });
}
