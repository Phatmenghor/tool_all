/* R01 robustness over whole families, no browser. Parameters (env): R01_FAMILIES=text,csv,... (default: R01a list),
 * R01_LARGE=chars (default 1000000), R01_ONLY=slug1,slug2, R01_OUT=path to write per-slug JSON rows.
 * R01b/R01c: run with another R01_FAMILIES list (see FAMILY_CATEGORY in robustness-harness.ts). */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NONDETERMINISTIC, buildCases, loadFamily, makeFiles, runEngine, shapeSig, type Outcome } from "./robustness-harness";

const FAMILIES = (process.env.R01_FAMILIES ?? "text,csv,calculator,units,datetime,dev,json,encoding,docker").split(",").filter(Boolean);
const LARGE = Number(process.env.R01_LARGE ?? 1_000_000);
const ONLY = new Set((process.env.R01_ONLY ?? "").split(",").filter(Boolean));
const LARGE_LIMIT_MS = 30_000;
const CASE_LIMIT_MS = 15_000;

/** Documented exceptions: slug -> reason. A tool listed here is still run; only the named violation kinds are tolerated. */
const KNOWN: Record<string, { kinds: string[]; reason: string }> = {};

type Row = { slug: string; family: string; verdict: "PASS" | "FAIL"; oracle: string; note: string };
const rows: Row[] = [];

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
});
afterAll(() => {
  vi.useRealTimers();
  if (process.env.R01_OUT) {
    mkdirSync(dirname(process.env.R01_OUT), { recursive: true });
    writeFileSync(process.env.R01_OUT, JSON.stringify(rows, null, 1));
  }
});

for (const family of FAMILIES) {
  describe(`robustness ${family}`, async () => {
    const { engines, specs } = await loadFamily(family);
    const slugs = Object.keys(engines)
      .filter((s) => !ONLY.size || ONLY.has(s))
      .sort();

    it(`${family}: every engine has a spec`, () => {
      expect(slugs.length).toBeGreaterThan(0);
    });

    it.each(slugs)(
      `${family} %s`,
      async (slug) => {
        const spec = specs[slug] ?? { options: [], sampleText: "", sampleOptions: {}, needsFile: false };
        const cases = buildCases(spec, LARGE, family);
        const violations: { kind: string; msg: string }[] = [];
        const stats = { ok: 0, controlled: 0, large: "", maxMs: 0, cases: cases.length };
        const outcomes = new Map<string, Outcome>();
        for (const c of cases) {
          const files = c.file ? makeFiles(c.text, family) : undefined;
          const o = await runEngine(engines[slug], c.text, c.options, files);
          outcomes.set(c.name, o);
          stats.maxMs = Math.max(stats.maxMs, o.ms);
          if (o.kind === "ok") stats.ok++;
          if (o.kind === "controlled") stats.controlled++;
          if (o.kind === "uncontrolled") violations.push({ kind: "uncontrolled", msg: `${c.name}: ${o.message}` });
          if (c.kindOfCase === "large") {
            stats.large = `${o.kind} ${Math.round(o.ms)}ms`;
            if (o.ms > LARGE_LIMIT_MS) violations.push({ kind: "slow-large", msg: `large took ${Math.round(o.ms)}ms` });
          } else if (o.ms > CASE_LIMIT_MS) violations.push({ kind: "slow", msg: `${c.name} took ${Math.round(o.ms)}ms` });
        }
        // repeat execution: base, empty, khmer, unicode, and the first boundary case with a changed option
        const volatileTool = NONDETERMINISTIC.test(slug);
        for (const name of ["base-sample", "empty", "khmer", "unicode-mix", cases.find((c) => c.name.includes("="))?.name ?? ""]) {
          const c = cases.find((x) => x.name === name);
          const first = outcomes.get(name);
          if (!c || !first) continue;
          const second = await runEngine(engines[slug], c.text, c.options, c.file ? makeFiles(c.text, family) : undefined);
          if (first.kind !== second.kind) violations.push({ kind: "repeat", msg: `${name}: ${first.kind} then ${second.kind}` });
          else if (first.kind === "ok" && second.kind === "ok") {
            if (first.sig !== second.sig) {
              if (!volatileTool) violations.push({ kind: "repeat", msg: `${name}: output differs between two runs` });
              else if (first.shape !== second.shape) violations.push({ kind: "repeat", msg: `${name}: shape differs between two runs` });
            }
          } else if (first.kind === "controlled" && second.kind === "controlled" && first.message !== second.message)
            violations.push({ kind: "repeat", msg: `${name}: error message differs between runs` });
        }
        void shapeSig;
        const known = KNOWN[slug];
        const real = violations.filter((v) => !known?.kinds.includes(v.kind));
        const oracle = `large ${LARGE} chars: ${stats.large}; ${stats.cases} boundary/invalid cases (${stats.ok} ok, ${stats.controlled} controlled errors); repeat identical${volatileTool ? " (shape only, random/clock by design)" : ""}; max ${Math.round(stats.maxMs)}ms`;
        rows.push({
          slug,
          family,
          verdict: real.length ? "FAIL" : "PASS",
          oracle,
          note: real.length
            ? real
                .slice(0, 5)
                .map((v) => `${v.kind}: ${v.msg}`)
                .join(" | ")
            : known
              ? `known: ${known.reason}`
              : "",
        });
        expect(real, JSON.stringify(real.slice(0, 8))).toEqual([]);
      },
      400_000,
    );
  });
}
