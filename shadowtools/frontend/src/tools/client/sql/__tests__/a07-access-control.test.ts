import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "sql-tools";
const sql = (slug: string, source = "", options: Record<string, unknown> = {}) =>
  run(category, slug, { source, dialect: "postgresql", ...options });

let pg: PGlite;
beforeAll(async () => {
  pg = new PGlite();
  await pg.waitReady;
});
afterAll(async () => pg?.close());

async function generated(slug: string, options: Record<string, unknown>) {
  await pg.exec(await sql(slug, "", options));
}

kat(category, "sql-injection-risk-analyzer", "Hand-classified dynamic string construction and bound parameter", async () => {
  const dynamic = 'const query = "SELECT label FROM stock WHERE id = " + selectedId;';
  expect(await sql("sql-injection-risk-analyzer", dynamic)).toMatchObject({
    riskLevel: "high",
    findingCount: 1,
    findings: [{ severity: "high", code: "STRING_INTERPOLATION" }],
  });
  expect(await sql("sql-injection-risk-analyzer", "SELECT label FROM stock WHERE id = $1;")).toMatchObject({
    riskLevel: "low",
    findingCount: 0,
    findings: [],
  });
});

kat(category, "sql-parameterized-query-generator", "PostgreSQL binding and hand-extracted literal values", async () => {
  const output = await sql("sql-parameterized-query-generator", "SELECT 'fixture' AS name WHERE 'x' = 'x' AND 7 > 2;");
  expect(output).toMatchObject({
    parameterizedSql: "SELECT 'fixture' AS name WHERE 'x' = $1 AND 7 > $2;",
    parameterCount: 2,
    extractedValues: ["x", 2],
  });
  expect((await pg.query(output.parameterizedSql, output.extractedValues)).rows).toEqual([{ name: "fixture" }]);
});

const pii = "INSERT INTO contacts VALUES ('alice@example.invalid', 'fixture');";
kat(category, "sql-sensitive-data-detector", "Hand-labeled synthetic address and source offset", async () => {
  expect(await sql("sql-sensitive-data-detector", pii)).toEqual({
    localOnly: true,
    containsSensitiveData: true,
    findingCount: 1,
    findings: [{ kind: "email", offset: pii.indexOf("alice@"), preview: "al***id" }],
  });
});

kat(category, "sql-sensitive-data-masking", "Hand-redacted INSERT written to an in-memory PostgreSQL table", async () => {
  const output = await sql("sql-sensitive-data-masking", pii);
  await pg.exec("CREATE TABLE contacts(email text, label text);\n" + output);
  expect((await pg.query("SELECT * FROM contacts")).rows).toEqual([{ email: "[REDACTED]", label: "fixture" }]);
});

kat(category, "sql-query-security-analyzer", "Hand-labeled privilege scope and write without WHERE", async () => {
  expect(
    await sql("sql-query-security-analyzer", "GRANT ALL ON stock TO PUBLIC;\nUPDATE stock SET qty=0;\nUPDATE stock SET qty=1 WHERE id=7;"),
  ).toMatchObject({
    statementCount: 3,
    passed: false,
    findings: [
      { code: "GRANT_ALL", statementIndex: 1, severity: "high" },
      { code: "GRANT_PUBLIC", statementIndex: 1, severity: "high" },
      { code: "UNBOUNDED_WRITE", statementIndex: 2, severity: "high" },
    ],
  });
});

kat(category, "sql-destructive-statement-detector", "Hand-labeled statement indexes, line numbers and write scope", async () => {
  expect(
    await sql(
      "sql-destructive-statement-detector",
      ["DELETE FROM stock WHERE id=7;", "UPDATE stock SET qty=0;", "ALTER TABLE stock DROP COLUMN label;"].join("\n"),
    ),
  ).toMatchObject({
    statementCount: 3,
    destructiveCount: 2,
    hasDestructiveStatements: true,
    destructiveStatements: [
      { statementIndex: 2, line: 2, kind: "UPDATE (NO WHERE)" },
      { statementIndex: 3, line: 3, kind: "ALTER DROP" },
    ],
  });
});

kat(category, "sql-create-user-generator", "PostgreSQL role catalog and expected minimal privileges", async () => {
  await generated("sql-create-user-generator", { username: "fixture login", password: "Synthetic!Fixture7" });
  expect(
    (
      await pg.query("SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolinherit FROM pg_roles WHERE rolname=$1", [
        "fixture login",
      ])
    ).rows,
  ).toEqual([{ rolcanlogin: true, rolsuper: false, rolcreatedb: false, rolcreaterole: false, rolinherit: false }]);
});

kat(category, "sql-alter-user-generator", "PostgreSQL role catalog after locking and unlocking login", async () => {
  await pg.exec('CREATE ROLE "toggle login" LOGIN');
  for (const [action, expected] of [
    ["LOCK_ACCOUNT", false],
    ["UNLOCK_ACCOUNT", true],
  ] as const) {
    await generated("sql-alter-user-generator", { username: "toggle login", action });
    expect((await pg.query("SELECT rolcanlogin FROM pg_roles WHERE rolname=$1", ["toggle login"])).rows).toEqual([
      { rolcanlogin: expected },
    ]);
  }
});

kat(category, "sql-drop-user-generator", "PostgreSQL catalog after dropping a disposable login twice", async () => {
  await pg.exec('CREATE ROLE "obsolete login" LOGIN; CREATE ROLE "retained login" LOGIN;');
  for (let i = 0; i < 2; i++) await generated("sql-drop-user-generator", { username: "obsolete login" });
  expect((await pg.query("SELECT rolname FROM pg_roles WHERE rolname IN ('obsolete login','retained login')")).rows).toEqual([
    { rolname: "retained login" },
  ]);
});

kat(category, "sql-create-role-generator", "PostgreSQL catalog for a non-login role", async () => {
  await generated("sql-create-role-generator", { roleName: "report reader" });
  expect(
    (await pg.query("SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname=$1", ["report reader"])).rows,
  ).toEqual([{ rolcanlogin: false, rolsuper: false, rolcreatedb: false, rolcreaterole: false }]);
});

kat(category, "sql-drop-role-generator", "PostgreSQL role catalog after removing a disposable role", async () => {
  await pg.exec("CREATE ROLE drop_fixture; CREATE ROLE keep_fixture;");
  await generated("sql-drop-role-generator", { roleName: "drop_fixture" });
  expect((await pg.query("SELECT rolname FROM pg_roles WHERE rolname IN ('drop_fixture','keep_fixture')")).rows).toEqual([
    { rolname: "keep_fixture" },
  ]);
});

kat(category, "sql-grant-generator", "PostgreSQL ACL after granting SELECT and UPDATE only", async () => {
  await pg.exec("CREATE ROLE grant_fixture; CREATE TABLE privilege_fixture(id integer);");
  await generated("sql-grant-generator", { principal: "grant_fixture", targetObject: "privilege_fixture", privileges: "select, update" });
  expect(
    (
      await pg.query(`SELECT privilege_type FROM information_schema.role_table_grants
    WHERE grantee='grant_fixture' AND table_name='privilege_fixture' ORDER BY privilege_type`)
    ).rows,
  ).toEqual([{ privilege_type: "SELECT" }, { privilege_type: "UPDATE" }]);
});

kat(category, "sql-revoke-generator", "PostgreSQL ACL preserves SELECT after revoking UPDATE", async () => {
  await pg.exec(
    "CREATE ROLE revoke_fixture; CREATE TABLE revoke_table(id integer); GRANT SELECT, UPDATE ON revoke_table TO revoke_fixture;",
  );
  await generated("sql-revoke-generator", { principal: "revoke_fixture", targetObject: "revoke_table", privileges: "update" });
  expect(
    (
      await pg.query(`SELECT privilege_type FROM information_schema.role_table_grants
    WHERE grantee='revoke_fixture' AND table_name='revoke_table' ORDER BY privilege_type`)
    ).rows,
  ).toEqual([{ privilege_type: "SELECT" }]);
});

kat(category, "sql-read-only-access-generator", "PostgreSQL ACL for existing and future tables", async () => {
  await pg.exec("CREATE SCHEMA readonly_fixture; CREATE TABLE readonly_fixture.old_table(id integer);");
  await generated("sql-read-only-access-generator", { roleName: "readonly_role", schemaName: "readonly_fixture" });
  await pg.exec("CREATE TABLE readonly_fixture.new_table(id integer);");
  expect(
    (
      await pg.query(`SELECT table_name, privilege_type FROM information_schema.role_table_grants
    WHERE grantee='readonly_role' AND table_schema='readonly_fixture' ORDER BY table_name, privilege_type`)
    ).rows,
  ).toEqual([
    { table_name: "new_table", privilege_type: "SELECT" },
    { table_name: "old_table", privilege_type: "SELECT" },
  ]);
});

kat(category, "sql-row-level-security-generator", "PostgreSQL tenant policy filters rows and rejects a mismatched write", async () => {
  await pg.exec(`CREATE ROLE tenant_reader;
    CREATE TABLE tenant_orders(id integer, tenant_id uuid);
    INSERT INTO tenant_orders VALUES(1,'00000000-0000-4000-8000-000000000001'),(2,'00000000-0000-4000-8000-000000000002');
    GRANT SELECT, INSERT ON tenant_orders TO tenant_reader;`);
  await generated("sql-row-level-security-generator", { roleName: "tenant_reader", tableName: "tenant_orders" });
  await pg.exec("SET ROLE tenant_reader; SET app.current_tenant_id = '00000000-0000-4000-8000-000000000001';");
  try {
    expect((await pg.query("SELECT id FROM tenant_orders ORDER BY id")).rows).toEqual([{ id: 1 }]);
    await expect(pg.exec("INSERT INTO tenant_orders VALUES(3,'00000000-0000-4000-8000-000000000002')")).rejects.toMatchObject({
      code: "42501",
    });
  } finally {
    await pg.exec("RESET ROLE");
  }
});

kat(category, "sql-audit-configuration-generator", "pgAudit parameter names and configured audit classes", async () => {
  // https://github.com/pgaudit/pgaudit#settings
  const output: string = await sql("sql-audit-configuration-generator", "", { auditScope: "all_writes" });
  expect(output.split("\n").filter((line) => /^ALTER SYSTEM SET (shared_preload_libraries|pgaudit\.)/.test(line))).toEqual([
    "ALTER SYSTEM SET shared_preload_libraries = 'pgaudit';",
    "ALTER SYSTEM SET pgaudit.log = 'ddl, role, write';",
    "ALTER SYSTEM SET pgaudit.log_parameter = 'off'; -- avoid logging PII/secrets",
  ]);
});

kat(category, "sql-password-policy-generator", "MySQL 8.4 password component and documented system variables", async () => {
  // https://dev.mysql.com/doc/refman/8.4/en/validate-password-options-variables.html
  const output = await sql("sql-password-policy-generator", "", { dialect: "mysql", minLength: 20, expireDays: 60 });
  expect(output.trim().split("\n")).toEqual([
    "INSTALL COMPONENT 'file://component_validate_password';",
    "SET PERSIST validate_password.policy = 'STRONG';",
    "SET PERSIST validate_password.length = 20;",
    "SET PERSIST validate_password.mixed_case_count = 1;",
    "SET PERSIST validate_password.number_count = 1;",
    "SET PERSIST validate_password.special_char_count = 1;",
    "SET PERSIST default_password_lifetime = 60;",
  ]);
});

kat(category, "sql-database-permission-analyzer", "Hand-labeled grants and original source line numbers", async () => {
  const broad = "GRANT ALL ON stock TO PUBLIC;";
  expect(
    await sql("sql-database-permission-analyzer", ["-- Review fixture", "GRANT SELECT ON stock TO reader;", "", broad].join("\n")),
  ).toMatchObject({
    grantStatementsAnalyzed: 2,
    riskCount: 2,
    passed: false,
    risks: [
      { line: 4, grant: broad, severity: "high" },
      { line: 4, grant: broad, severity: "high" },
    ],
  });
});

kat(category, "sql-database-security-checklist", "PostgreSQL current password-authentication recommendation", async () => {
  // https://www.postgresql.org/docs/current/auth-password.html
  const output = await sql("sql-database-security-checklist");
  expect(output).toMatchObject({
    dialect: "PostgreSQL",
    categories: expect.arrayContaining([
      expect.objectContaining({
        area: "Authentication & Transport",
        items: expect.arrayContaining([expect.stringMatching(/scram-sha-256 in pg_hba\.conf/)]),
      }),
    ]),
  });
});
