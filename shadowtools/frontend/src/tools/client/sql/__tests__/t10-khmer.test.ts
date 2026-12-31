/* Khmer mode for the SQL tools: report prose, severities, reference compatibility notes and the destructive-statement header are Khmer; English is unchanged. */
import { afterEach, describe, expect, it } from "vitest";
import { SQL_TOOLS } from "..";
import { getSqlSamples } from "@/tools/docs/sql/samples";
import { khSqlText } from "../core/kh";
import { destructiveHeader } from "../core/spec";

const KHMER = /[\u1780-\u17ff]/;
const setLang = (l: string) => document.documentElement.setAttribute("lang", l);
const run = async (slug: string, i = 0, extra: Record<string, unknown> = {}) => {
  const s = getSqlSamples(slug)[i];
  return (await SQL_TOOLS[slug].run({ text: s.source ?? "", files: [], options: { ...(s.options ?? {}), ...extra } } as never)) as Record<
    string,
    any
  >;
};
afterEach(() => setLang("en"));

describe("SQL tools in Khmer", () => {
  it("lint findings carry Khmer messages and severities", async () => {
    const en = await run("sql-linter");
    setLang("km");
    const km = await run("sql-linter");
    expect(JSON.stringify(km)).toMatch(KHMER);
    expect(JSON.stringify(km)).not.toMatch(/is not uppercase|Avoid SELECT \*|does not match snake_case/);
    expect(km.findings.length).toBe(en.findings.length);
    expect(km.findings[0].code).toBe(en.findings[0].code);
    setLang("en");
    expect(await run("sql-linter")).toEqual(en);
  });
  it("security and performance advice is Khmer", async () => {
    setLang("km");
    for (const slug of ["sql-injection-risk-analyzer", "sql-database-security-checklist", "sql-query-anti-pattern-detector"]) {
      const out = JSON.stringify(await run(slug));
      expect(out, slug).toMatch(KHMER);
      expect(out, slug).not.toMatch(
        /Use parameterized queries|Use driver bind|Avoid SELECT|Enable DDL|Rotate credentials|Keep transactions short/,
      );
    }
  });
  it("reference compatibility notes are Khmer on a Khmer page and English elsewhere", async () => {
    setLang("km");
    const km = await run("sql-syntax-reference", 0, { locale: "auto" });
    expect(km.matches[0].compatibility).toMatch(KHMER);
    expect(km.matches[0].compatibility).not.toMatch(/All SQL dialects/);
    expect(km.matches[0].description).toMatch(KHMER);
    const en = await run("sql-syntax-reference", 0, { locale: "en" });
    expect(en.matches[0].compatibility).toMatch(/All SQL dialects/);
    setLang("en");
    expect((await run("sql-syntax-reference", 0, { locale: "auto" })).matches[0].compatibility).toMatch(/All SQL dialects/);
  });
  it("dynamic messages keep their identifiers", () => {
    expect(khSqlText('Table "orphan_orders" has no PRIMARY KEY defined.')).toMatch(/orphan_orders.*PRIMARY KEY/);
    expect(khSqlText('Table "orphan_orders" has no PRIMARY KEY defined.')).toMatch(KHMER);
    expect(khSqlText("unrelated user text")).toBe("unrelated user text");
  });
  it("destructive header is Khmer in Khmer and unchanged in English", () => {
    const en = destructiveHeader("DROP TABLE", "t", "SELECT 1");
    expect(en).toContain("-- WARNING: DESTRUCTIVE OPERATION (DROP TABLE on t).");
    setLang("km");
    const km = destructiveHeader("DROP TABLE", "t", "SELECT 1");
    expect(km).toMatch(KHMER);
    expect(km).not.toContain("WARNING");
    expect(km).toContain("SELECT 1");
  });
});

it("localizes comment labels while preserving custom purpose, author and SQL", async () => {
  const options = { style: "header", author: "Data Team", purpose: "Monthly Report" };
  setLang("en");
  const en = await run("sql-comment-generator", 0, options);
  expect(en.text).toContain(" * Purpose: Monthly Report");
  setLang("km");
  const km = await run("sql-comment-generator", 0, options);
  expect(km.text).toContain(" * គោលបំណង: Monthly Report");
  expect(km.text).toContain(" * អ្នកនិពន្ធ:  Data Team");
  expect(km.text.split("*/")[1]).toBe(en.text.split("*/")[1]);
});
