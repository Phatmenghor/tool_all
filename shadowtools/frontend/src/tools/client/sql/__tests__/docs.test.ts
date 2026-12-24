import type { ClientToolInput } from "../../../types";
/* Verifies complete bilingual guides, anti-templating uniqueness, option parity, and live engine output matching for all 253 SQL tools. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import en from "@/i18n/messages/parts/sql-tools.en.json";
import kh from "@/i18n/messages/parts/sql-tools.kh.json";
import { docCoverage } from "@/tools/docs/coverage";
import { getRegisteredDoc } from "@/tools/docs/registry";
import { SQL_DOCS, SQL_GUIDES } from "@/tools/docs/sql";
import { buildSampleExcelFile, sqlExampleOutput } from "@/tools/docs/sql/example-output";
import { getSqlSamples } from "@/tools/docs/sql/samples";
import { CSV_ENGINES } from "../../csv";
import { DEV_ENGINES } from "../../dev";
import { JSON_ENGINES } from "../../json";
import { SQL_ENGINES, SQL_TOOLS } from "..";

const manifest = JSON.parse(readFileSync("../../docs/sql-tools-manifest.json", "utf8")) as {
  tools: { slug: string; existingSlug?: string; reuse?: string; name: string; groupSlug: string }[];
};

const allEffectiveSlugs = manifest.tools.map((t) => t.existingSlug ?? t.slug);
const newSlugs = manifest.tools.filter((t) => !t.reuse).map((t) => t.slug);

describe("SQL Tools documentation completeness and parity", () => {
  it("covers all 253 manifest tools (including reused existing, XML, and YAML converters) with complete EN and KH docs", () => {
    expect(allEffectiveSlugs).toHaveLength(253);
    expect(Object.keys(SQL_TOOLS).sort()).toEqual([...newSlugs].sort());
    expect(docCoverage(allEffectiveSlugs)).toEqual({ missing: [], incomplete: {}, ok: true });
    for (const [slug, spec] of Object.entries(SQL_TOOLS)) {
      const doc = getRegisteredDoc(slug);
      expect(
        doc?.fields.map((f) => f.name),
        slug,
      ).toEqual([...spec.options.map((o) => o.name), ...(spec.files ? ["workbook"] : [])]);
    }
  });

  it("matches reused existing SQL tools fields to their V51 database definitions", () => {
    const migration = readFileSync("../backend/src/main/resources/db/migration/V51__catalog_data.sql", "utf8");
    for (const slug of ["sql-formatter", "json-to-sql", "csv-to-sql-inserts"]) {
      const line = migration.split("\n").find((l) => l.includes(`'${slug}'`) && l.includes('"options"'));
      const raw = line!.match(/'(\{.*"options".*\})'/)![1];
      const data = JSON.parse(raw) as { options: { name: string }[] };
      expect(
        getRegisteredDoc(slug)?.fields.map((f) => f.name),
        slug,
      ).toEqual(data.options.map((o) => o.name));
    }
  });

  it("enforces distinct, non-templated EN and KH content across all 251 SQL guides", () => {
    expect(SQL_DOCS).toHaveLength(251);
    expect(Object.keys(SQL_GUIDES)).toHaveLength(251);
    for (const [slug, guide] of Object.entries(SQL_GUIDES)) {
      expect(guide.nameKh, slug).toMatch(/[\u1780-\u17ff]/);
    }
    for (const locale of ["en", "kh"] as const) {
      for (const section of ["overview", "purpose", "whenToUse", "steps", "useCases", "bestPractices", "security"] as const) {
        const values = SQL_DOCS.map((doc) => {
          const entry = doc[section];
          return (Array.isArray(entry) ? entry.map((e) => e[locale]).join(" ") : entry[locale]).trim();
        });
        expect(new Set(values).size, `${section} (${locale}) uniqueness`).toBe(SQL_DOCS.length);
        for (const v of values) {
          expect(v.length, `${section} (${locale}) length`).toBeGreaterThanOrEqual(24);
          if (locale === "kh") expect(v, `${section} kh script`).toMatch(/[\u1780-\u17ff]/);
        }
        if (locale === "en" && ["overview", "whenToUse", "steps"].includes(section)) {
          const sets = values.map((v) => new Set(v.toLowerCase().match(/[a-z]{3,}/g)));
          for (let i = 0; i < sets.length; i += 1) {
            for (let j = 0; j < i; j += 1) {
              const a = sets[i];
              const b = sets[j];
              const common = [...a].filter((w) => b.has(w)).length;
              const jaccard = common / new Set([...a, ...b]).size;
              expect(jaccard, `${section}: ${SQL_DOCS[i].slug} vs ${SQL_DOCS[j].slug}`).toBeLessThan(0.9);
            }
          }
        }
      }
    }
  });

  it("has complete EN/KH i18n parity with matching placeholders for every SQL diagnostic and UI string", () => {
    for (const group of ["views", "notices", "errors"] as const) {
      const base = en.sqlTools[group];
      const localized = kh.sqlTools[group];
      expect(Object.keys(localized)).toEqual(Object.keys(base));
      for (const [key, rawVal] of Object.entries(base)) {
        const val = String(rawVal);
        const khVal = String(localized[key as keyof typeof localized]);
        expect(khVal, `${group}.${key}`).toMatch(/[\u1780-\u17ff]/);
        expect(khVal.match(/\{\{\w+\}\}/g)?.sort()).toEqual(val.match(/\{\{\w+\}\}/g)?.sort());
      }
    }
  });

  it("reproduces both documented basic and advanced outputs for all 251 SQL tools against real engines", async () => {
    const reusedRunners = {
      "sql-formatter": DEV_ENGINES["sql-formatter"],
      "json-to-sql": JSON_ENGINES["json-to-sql"],
      "csv-to-sql-inserts": CSV_ENGINES["csv-to-sql-inserts"],
    };
    for (const doc of SQL_DOCS) {
      const slug = doc.slug;
      const run = SQL_ENGINES[slug] ?? reusedRunners[slug as keyof typeof reusedRunners];
      expect(typeof run, slug).toBe("function");
      const [basic, advanced] = getSqlSamples(slug);
      for (const [idx, fixture, documented] of [
        [0, basic, doc.examples.basic[0].output],
        [1, advanced, doc.examples.advanced[0].output],
      ] as const) {
        let input: ClientToolInput;
        if (slug === "excel-to-sql") {
          const file = await buildSampleExcelFile(idx === 1);
          input = { text: "", files: [file], options: fixture.options ?? {} };
        } else if (slug === "csv-to-sql-inserts") {
          const file = new File([fixture.source ?? ""], idx === 1 ? "products.csv" : "users.csv", { type: "text/csv" });
          input = { text: "", files: [file], options: fixture.options ?? {} };
        } else if (slug === "sql-formatter" || slug === "json-to-sql") {
          input = { text: fixture.source ?? "", options: { input: fixture.source ?? "", ...(fixture.options ?? {}) } };
        } else {
          input = {
            text: fixture.source ?? "",
            options: { ...(fixture.source !== undefined ? { source: fixture.source } : {}), ...(fixture.options ?? {}) },
          };
        }
        const actual = await sqlExampleOutput(await run(input));
        expect(actual, `${slug} example ${idx + 1}`).toBe(documented);
      }
    }
  }, 60_000);
});
