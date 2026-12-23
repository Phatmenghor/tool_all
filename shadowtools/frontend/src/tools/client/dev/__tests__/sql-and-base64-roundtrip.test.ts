import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { TextOut } from "@/tools/client/shared/report";

const run = async (slug: string, options: Record<string, unknown>) => {
  const engines = await loadCategoryEngines("developer-tools");
  return (await engines[slug]({ text: "", options, files: [] })) as TextOut;
};

describe("SQL Formatter reads every common dialect", { timeout: 60000 }, () => {
  const cases: Record<string, string> = {
    mysql: "select `id`, name from `users` where name = 'a' limit 5",
    postgres: "select id::int, data->>'x' from t where id = $1",
    sqlserver: "select top 5 [id], @var from [dbo].[users] where x = N'a'",
    named: "select * from t where a = :name and b = @p",
    ddl: "CREATE TABLE users (id INT PRIMARY KEY, name VARCHAR(50) NOT NULL);",
    several: "insert into a values (1,'x'); update a set b=2 where id=1;",
  };
  for (const [name, sql] of Object.entries(cases)) {
    it(`formats ${name} SQL with the default (automatic) dialect`, async () => {
      const r = await run("sql-formatter", { input: sql });
      expect(r.text.length).toBeGreaterThan(sql.length / 2);
      expect(r.text).toMatch(/SELECT|INSERT|CREATE/);
    });
  }
  it("respects a chosen dialect and the new layout options", async () => {
    const r = await run("sql-formatter", {
      input: "select a,b from t where x=1 and y=2",
      dialect: "postgresql",
      indentStyle: "tabularLeft",
      logicalOperatorNewline: "after",
      denseOperators: true,
    });
    expect(r.meta.dialect).toBe("postgresql");
    expect((await run("sql-formatter", { input: "select 1" })).meta.dialect).toBeUndefined();
    expect(r.text).toContain("x=1");
  });
  it("tells the user where an unreadable query stops", async () => {
    await expect(run("sql-formatter", { input: "select * from t where (a = 1" })).rejects.toThrow(/could not be formatted.*stopped at/);
  });
});

describe("Base64 encode then decode gives the text back", { timeout: 60000 }, () => {
  const samples = ["hello", "Hello, World! 😀", "សួស្តី ពិភពលោក", "line1\nline2\ttab", "a", "ab", "abc", '{"k": [1, 2, 3]}', "x".repeat(500)];
  const variants: Record<string, Record<string, unknown>> = {
    plain: {},
    urlSafe: { urlSafe: true },
    noPadding: { padding: false },
    wrapped64: { lineWrap: "64" },
    wrapped76: { lineWrap: "76", urlSafe: true, padding: false },
  };
  for (const [vname, opts] of Object.entries(variants)) {
    it(`round trip: ${vname}`, async () => {
      for (const s of samples) {
        const enc = await run("base64-encoder", { input: s, ...opts });
        const dec = await run("base64-decoder", { input: enc.text });
        expect(dec.text).toBe(s);
      }
    });
  }
  it("round trip with a data: prefix and every character set", async () => {
    const enc = await run("base64-encoder", { input: "hi there", dataUri: "text/plain" });
    expect((await run("base64-decoder", { input: enc.text })).text).toBe("hi there");
    for (const charset of ["utf-8", "latin-1", "utf-16le"]) {
      const e = await run("base64-encoder", { input: "café", charset });
      expect((await run("base64-decoder", { input: e.text, charset })).text).toBe("café");
    }
  });
});
