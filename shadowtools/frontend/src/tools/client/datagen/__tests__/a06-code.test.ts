/* A06: the code and fixture generators, judged by real language tools (TypeScript, python3, ruby, javac's parser, SQLite,
 * a YAML parser) with stand-in libraries that only offer the methods the real Faker libraries have. Hostile text (quotes,
 * backslash, interpolation syntax, commas) must come back unchanged from the generated code. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import ts from "typescript";
import { parse as yaml } from "yaml";
import { afterAll, describe, expect, it } from "vitest";
import { DG_ENGINES } from "..";
import { isReservedEmail } from "./a06-validators";

const NOTE = `O'Brien "q" \\ #{x} $y, true null z`;
const FIELDS = `id:seq(1),firstName,lastName,email,phone,city,active:boolean,created:pastDate(100),note:constant(${NOTE})`;
const COLS = "id firstName lastName email phone city active created note".split(" ");
const dir = mkdtempSync(join(tmpdir(), "a06-code-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const gen = async (slug: string, seed = "a06") =>
  ((await DG_ENGINES[slug]({ options: { entity: "User", fields: FIELDS, count: 3, seed, locale: "en" }, text: "" })) as { text: string })
    .text;
/** The same seed must repeat and another must not. */
async function code(slug: string) {
  const out = await gen(slug);
  expect(await gen(slug)).toBe(out);
  expect(await gen(slug, "other")).not.toBe(out);
  return out;
}
const file = (name: string, body: string) => {
  const p = join(dir, name);
  writeFileSync(p, body);
  return p;
};
const run = (cmd: string, args: string[]) => execFileSync(cmd, args, { encoding: "utf8", cwd: dir });

type Row = Record<string, unknown>;
function checkRows(rows: Row[], id = true) {
  expect(rows).toHaveLength(3);
  rows.forEach((r, i) => {
    if (id) expect(Number(r.id)).toBe(i + 1);
    expect(r.note).toBe(NOTE);
    expect(isReservedEmail(r.email), String(r.email)).toBe(true);
    expect(String(r.firstName).length).toBeGreaterThan(1);
    expect(String(r.created)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
}

/** Type-strips and runs TypeScript/JavaScript with stand-ins for its imports. */
function evaluate(source: string, modules: Record<string, unknown>, globals: Record<string, unknown> = {}) {
  const out = ts.transpileModule(source, {
    reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  expect(out.diagnostics?.map((d) => d.messageText)).toEqual([]);
  const cjs = { exports: {} as Record<string, unknown> };
  const require = (n: string) => {
    if (!(n in modules)) throw new Error(`unexpected import ${n}`);
    return modules[n];
  };
  const names = Object.keys(globals);
  new Function("require", "module", "exports", "console", ...names, out.outputText)(
    require,
    cjs,
    cjs.exports,
    { log: () => {} },
    ...names.map((n) => globals[n]),
  );
  return cjs.exports;
}

/* The real @faker-js/faker v9 methods for these fields. */
const jsFaker = () => ({
  seed: () => {},
  person: { firstName: () => "Ann", lastName: () => "Lee" },
  internet: { email: () => "ann@example.com" },
  phone: { number: () => "012" },
  location: { city: () => "Kep" },
  datatype: { boolean: () => true },
  date: { past: () => new Date(0) },
});

describe("a06 code generators", () => {
  for (const slug of ["javascript-faker-code-generator", "typescript-faker-code-generator"])
    it(`[${slug}] runs against the @faker-js/faker API and keeps every field`, async () => {
      const m = evaluate(await code(slug), { "@faker-js/faker": { faker: jsFaker() } });
      const rows = m.records as Row[];
      expect(rows).toHaveLength(3);
      rows.forEach((r, i) => {
        expect(Object.keys(r)).toEqual(COLS);
        expect([r.id, r.firstName, r.city, r.active, r.note]).toEqual([i + 1, "Ann", "Kep", true, NOTE]);
      });
    });

  it("[python-faker-code-generator] runs in python3 against the Faker method names", async () => {
    const stub = `import sys, types, json, datetime
class Faker:
    @staticmethod
    def seed(n): pass
    def first_name(self): return "Ann"
    def last_name(self): return "Lee"
    def email(self): return "ann@example.com"
    def phone_number(self): return "012"
    def city(self): return "Kep"
    def pybool(self): return True
    def past_date(self): return datetime.date(2025, 1, 1)
m = types.ModuleType("faker"); m.Faker = Faker; sys.modules["faker"] = m
import builtins, io, contextlib
g = {}
with contextlib.redirect_stdout(io.StringIO()):
    exec(compile(open(sys.argv[1], encoding="utf-8").read(), "gen.py", "exec"), g)
print(json.dumps(g["records"], default=str))`;
    const rows: Row[] = JSON.parse(
      run("python3", ["-I", file("stub.py", stub), file("gen.py", await code("python-faker-code-generator"))]),
    );
    expect(rows.map((r) => [r.id, r.firstName, r.note])).toEqual([1, 2, 3].map((i) => [i, "Ann", NOTE]));
    expect(Object.keys(rows[0])).toEqual(COLS);
  });

  it("[ruby-faker-code-generator] runs in ruby against the Faker method names", async () => {
    const stub = `require "date"
module Faker
  module Config; def self.random=(r); end; end
  module Name; def self.first_name; "Ann"; end; def self.last_name; "Lee"; end; end
  module Internet; def self.email; "ann@example.com"; end; end
  module PhoneNumber; def self.cell_phone; "012"; end; end
  module Address; def self.city; "Kep"; end; end
  module Date; def self.backward(days:); "2025-01-01"; end; end
end
$LOADED_FEATURES << "faker.rb"
module Kernel; alias_method :real_require, :require; def require(n); n == "faker" ? true : real_require(n); end; end
load ARGV[0]`;
    const rows: Row[] = JSON.parse(run("ruby", [file("stub.rb", stub), file("gen.rb", await code("ruby-faker-code-generator"))]));
    expect(rows.map((r) => [r.id, r.first_name, r.note])).toEqual([1, 2, 3].map((i) => [i, "Ann", NOTE]));
    expect(Object.keys(rows[0])).toHaveLength(COLS.length);
  });

  /* javac's own parser: syntax errors and the values of all string literals, without needing the libraries. */
  const PARSER = `import javax.tools.*; import com.sun.source.tree.*; import com.sun.source.util.*; import java.util.*;
public class Parse { public static void main(String[] a) throws Exception {
  var c = ToolProvider.getSystemJavaCompiler(); var errors = new DiagnosticCollector<JavaFileObject>();
  var fm = c.getStandardFileManager(errors, null, java.nio.charset.StandardCharsets.UTF_8);
  var task = (JavacTask) c.getTask(null, fm, errors, null, null, fm.getJavaFileObjects(a[0]));
  var units = task.parse(); var out = new ArrayList<String>();
  for (var u : units) new TreeScanner<Void, Void>() { public Void visitLiteral(LiteralTree t, Void v) {
    if (t.getValue() instanceof String s) out.add(Base64.getEncoder().encodeToString(s.getBytes(java.nio.charset.StandardCharsets.UTF_8))); return null; } }.scan(u, null);
  System.out.println("errors=" + errors.getDiagnostics().stream().filter(d -> d.getKind() == Diagnostic.Kind.ERROR).count());
  out.forEach(System.out::println); } }`;
  async function javaStrings(slug: string, klass: string) {
    const source = await code(slug);
    const lines = run("java", [file("Parse.java", PARSER), file(`${klass}.java`, source)])
      .trimEnd()
      .split("\n");
    expect(lines[0]).toBe("errors=0");
    return { source, strings: lines.slice(1).map((l) => Buffer.from(l, "base64").toString("utf8")) };
  }
  for (const [slug, klass, newApi] of [
    ["java-faker-code-generator", "UserGenerator", "faker.date().past(365, TimeUnit.DAYS)"],
    ["datafaker-code-generator", "UserGenerator", "faker.timeAndDate().past(365, TimeUnit.DAYS)"],
  ])
    it(`[${slug}] is valid Java calling the library's methods`, async () => {
      const { source, strings } = await javaStrings(slug, klass);
      for (const call of [
        "faker.name().firstName()",
        "faker.internet().emailAddress()",
        "faker.phoneNumber().cellPhone()",
        "faker.address().city()",
        "faker.bool().bool()",
        newApi,
      ])
        expect(source).toContain(call);
      expect(strings).toContain(NOTE);
      for (const c of COLS) expect(strings).toContain(c);
    }, 30_000);

  for (const [slug, klass] of [
    ["spring-boot-data-seeder-generator", "UserDataSeeder"],
    ["spring-boot-test-fixture-generator", "UserFixtures"],
    ["spring-data-jpa-test-data-generator", "UserRepositoryTest"],
    ["hibernate-test-data-generator", "UserHibernateSeed"],
  ])
    it(`[${slug}] is valid Java carrying three rows`, async () => {
      const { strings } = await javaStrings(slug, klass);
      expect(strings.filter((s) => s === NOTE)).toHaveLength(3);
      expect(strings.filter((s) => isReservedEmail(s))).toHaveLength(3);
    }, 30_000);

  it("[junit-test-data-generator] is valid Java whose CSV rows split into the right columns", async () => {
    const { strings } = await javaStrings("junit-test-data-generator", "UserDataTest");
    const rows = strings.filter((s) => /^\d+,/.test(s));
    // JUnit's @CsvSource: comma separated, single-quoted fields, '' for a quote inside them.
    const csv = (line: string) =>
      [...`${line},`.matchAll(/('(?:[^']|'')*'|[^,]*),/g)].map((m) =>
        m[1].startsWith("'") ? m[1].slice(1, -1).replaceAll("''", "'") : m[1].trim(),
      );
    checkRows(
      rows.map((l) => {
        const cells = csv(l);
        expect(cells, l).toHaveLength(COLS.length);
        return Object.fromEntries(COLS.map((c, i) => [c, cells[i]]));
      }),
    );
  }, 30_000);

  it("[pytest-fixture-generator] runs in python3 and yields the rows", async () => {
    const stub = `import sys, types, json
m = types.ModuleType("pytest")
m.fixture = lambda *a, **k: (a[0] if a else (lambda f: f))
sys.modules["pytest"] = m
g = {}
exec(compile(open(sys.argv[1], encoding="utf-8").read(), "gen.py", "exec"), g)
print(json.dumps(g["users"]()))`;
    checkRows(JSON.parse(run("python3", ["-I", file("pstub.py", stub), file("fix.py", await code("pytest-fixture-generator"))])));
  });

  it("[jest-mock-data-generator] runs and its own tests pass", async () => {
    let ran = 0;
    const m = evaluate(
      await code("jest-mock-data-generator"),
      {},
      { describe: (_: string, f: () => void) => f(), it: (_: string, f: () => void) => (ran++, f()), expect },
    );
    expect(ran).toBeGreaterThan(0);
    checkRows(m.users as Row[]);
  });

  it("[next-js-mock-data-generator] type-checks syntactically and serves the rows", async () => {
    const [data, route] = (await code("next-js-mock-data-generator")).split("// app/api/users/route.");
    expect(route).toContain('from "@/lib/mock-data"');
    checkRows(evaluate(data, {}).users as Row[]);
    const json = evaluate(`//${route}`, {
      "next/server": { NextResponse: { json: (x: unknown) => x } },
      "@/lib/mock-data": { users: ["sentinel"] },
    });
    expect(await (json.GET as () => unknown)()).toEqual(["sentinel"]);
  });

  it("[node-js-mock-data-generator] registers routes that serve the rows", async () => {
    const routes: Record<string, (req: unknown, res: unknown) => void> = {};
    const app = { get: (p: string, f: never) => (routes[p] = f), listen: () => {}, use: () => {} };
    evaluate(await code("node-js-mock-data-generator"), { express: Object.assign(() => app, { json: () => null }) });
    let body: unknown;
    let status = 200;
    const res = {
      json: (x: unknown) => (body = x),
      status: (s: number) => ((status = s), res),
      sendStatus: (s: number) => (status = s),
      end: () => {},
    };
    routes["/api/users"]({}, res);
    checkRows(body as Row[]);
    routes["/api/users/:id"]({ params: { id: "2" } }, res);
    expect((body as Row).id).toBe(2);
    routes["/api/users/:id"]({ params: { id: "99" } }, res);
    expect(status).toBe(404);
  });

  it("[prisma-seed-generator] passes the rows to createMany", async () => {
    let data: Row[] = [];
    class PrismaClient {
      user = { createMany: async (a: { data: Row[] }) => (data = a.data) };
      $disconnect = async () => {};
    }
    const out = await code("prisma-seed-generator");
    evaluate(out.slice(out.indexOf("// prisma/seed.ts")), { "@prisma/client": { PrismaClient } }, { process: { exit: () => {} } });
    await new Promise((r) => setTimeout(r, 0));
    checkRows(data, false);
    for (const c of COLS.slice(1)) expect(out).toMatch(new RegExp(`\\n {2}${c} (String|Int|Boolean|Float)`));
  });

  it("[playwright-test-data-generator] parses and gives each worker a row", async () => {
    let fixtures: { user: (a: unknown, use: (v: Row) => void, info: unknown) => Promise<void> } | undefined;
    const tests: (() => void)[] = [];
    const test = Object.assign((_: string, f: () => void) => tests.push(f), { extend: (f: never) => ((fixtures = f), test) });
    const out = await code("playwright-test-data-generator");
    evaluate(out, { "@playwright/test": { test, expect } });
    const rows: Row[] = [];
    for (let w = 0; w < 3; w++) await fixtures!.user({}, (v) => rows.push(v), { workerIndex: w });
    checkRows(rows);
  });

  it("[cypress-test-data-generator] ships a JSON fixture and a spec that loads it", async () => {
    const out = await code("cypress-test-data-generator");
    const [fixture, spec] = out.split("// cypress/e2e/users.cy.js");
    const rows: Row[] = JSON.parse(fixture.slice(fixture.indexOf("\n[") + 1));
    checkRows(rows);
    let loaded = "";
    evaluate(
      spec,
      {},
      {
        describe: (_: string, f: () => void) => f(),
        it: (_: string, f: () => void) => f(),
        expect: () => ({ to: { have: { length: () => {} } } }),
        cy: { fixture: (n: string) => ((loaded = n), { then: (f: (r: Row[]) => void) => f(rows) }) },
      },
    );
    expect(loaded).toBe("users.json");
  });

  it("[django-fixture-generator] is a loaddata JSON array", async () => {
    const rows = JSON.parse(await code("django-fixture-generator")) as { model: string; pk: number; fields: Row }[];
    rows.forEach((r, i) => {
      expect(r.model).toMatch(/^[a-z_]+\.[a-z_]+$/);
      expect(r.pk).toBe(i + 1);
      expect("id" in r.fields).toBe(false);
    });
    checkRows(
      rows.map((r) => r.fields),
      false,
    );
  });

  const table = () => {
    const db = new DatabaseSync(":memory:");
    db.exec(`CREATE TABLE users (${COLS.map((c) => `"${c}" ${c === "id" ? "INTEGER PRIMARY KEY" : "NOT NULL"}`).join(",")})`);
    return db;
  };
  for (const slug of ["flyway-seed-migration-generator", "sql-test-fixture-generator"])
    it(`[${slug}] loads into SQLite`, async () => {
      const db = table();
      const [setup, teardown] = (await code(slug)).split("-- fixture: teardown");
      db.exec(setup);
      checkRows(db.prepare("SELECT * FROM users ORDER BY id").all() as Row[]);
      if (teardown) {
        db.exec(teardown);
        expect(db.prepare("SELECT count(*) n FROM users").get()).toEqual({ n: 0 });
      }
    });

  it("[liquibase-seed-data-generator] is YAML with one insert per row", async () => {
    const doc = yaml(await code("liquibase-seed-data-generator")) as {
      databaseChangeLog: {
        changeSet: { changes: { insert: { tableName: string; columns: { column: { name: string; value: string } }[] } }[] };
      }[];
    };
    const changes = doc.databaseChangeLog[0].changeSet.changes;
    const rows = changes.map((c) =>
      Object.fromEntries(c.insert.columns.filter((x) => x.column.value !== undefined).map((x) => [x.column.name, String(x.column.value)])),
    );
    checkRows(rows.filter((r) => Object.keys(r).length > 0));
  });
});
