/* Hostile-input and injection-safety tests across SQL query, DDL, DCL, data, and CLI admin generators. */
import { describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import { splitSqlStatements } from "../core/lexer";
import { SQL_TOOLS } from "..";

const HOSTILE_IDENT = `evil"; DROP TABLE users; -- /* x */ \n ខ្មែរ`;
const HOSTILE_VALUE = `x'; DROP TABLE users; -- \\ \n /* comment */ ខ្មែរ`;

function textOf(res: unknown): string {
  expect(res).toBeInstanceOf(TextOut);
  return (res as TextOut).text;
}

describe("SQL generator injection safety", () => {
  const dialects = ["postgresql", "mysql", "mariadb", "oracle", "sqlserver", "sqlite", "standard"] as const;

  it.each(dialects)("keeps hostile table/column/value inside a single SELECT statement for %s", async (dialect) => {
    const out = textOf(
      await SQL_TOOLS["select-query-generator"].run({
        text: "",
        options: {
          dialect,
          table: HOSTILE_IDENT,
          columns: HOSTILE_IDENT,
          whereColumn: HOSTILE_IDENT,
          whereValue: HOSTILE_VALUE,
          orderBy: HOSTILE_IDENT,
          limit: 10,
        },
      }),
    );
    const stmts = splitSqlStatements(out, dialect);
    expect(stmts).toHaveLength(1);
    expect(stmts[0].kind).toBe("SELECT");
  });

  it.each(dialects)("keeps hostile input inside one INSERT statement for %s", async (dialect) => {
    const out = textOf(
      await SQL_TOOLS["insert-query-generator"].run({
        text: "",
        options: {
          dialect,
          table: HOSTILE_IDENT,
          columns: "col_a",
          values: HOSTILE_VALUE,
        },
      }),
    );
    const stmts = splitSqlStatements(out, dialect);
    expect(stmts).toHaveLength(1);
    expect(stmts[0].kind).toBe("INSERT");
  });

  it("keeps hostile names inside a single CREATE TABLE statement across dialects", async () => {
    for (const dialect of ["postgresql", "mysql", "sqlserver", "sqlite"] as const) {
      const out = textOf(
        await SQL_TOOLS["create-table-generator"].run({
          text: "",
          options: {
            dialect,
            tableName: `t"x; DROP TABLE y;--`,
            columns: `id:bigint:pk\ncol"1:varchar(100):not_null`,
          },
        }),
      );
      const stmts = splitSqlStatements(out, dialect);
      expect(stmts).toHaveLength(1);
      expect(stmts[0].kind).toBe("CREATE");
    }
  });

  it("keeps hostile identifiers and passwords quoted inside DCL user/grant statements", async () => {
    const userSql = textOf(
      await SQL_TOOLS["sql-create-user-generator"].run({
        text: "",
        options: { dialect: "postgresql", username: `svc"; DROP DATABASE prod;--`, password: `p' OR '1'='1; --` },
      }),
    );
    const stmts = splitSqlStatements(userSql, "postgresql");
    expect(stmts).toHaveLength(1);
    expect(stmts[0].kind).toBe("CREATE");

    const grantSql = textOf(
      await SQL_TOOLS["sql-grant-generator"].run({
        text: "",
        options: { dialect: "postgresql", principal: `u"; DROP ROLE pg;--`, targetObject: `orders`, privileges: "SELECT" },
      }),
    );
    expect(splitSqlStatements(grantSql, "postgresql")).toHaveLength(1);
  });

  it("shell-quotes hostile host/database/file arguments in CLI backup/restore/export commands", async () => {
    const out = textOf(
      await SQL_TOOLS["database-backup-command-generator"].run({
        text: "",
        options: {
          dialect: "postgresql",
          host: "db.internal; rm -rf /",
          username: "$(whoami)",
          database: "app`id`",
          outputFile: "out'file.dump",
        },
      }),
    );
    expect(out).toContain("'db.internal; rm -rf /'");
    expect(out).toContain("'$(whoami)'");
    expect(out).toContain("'app`id`'");
    expect(out).toContain("'out'\\''file.dump'");
  });

  it("emits visible destructive warnings and verify-first checklists on all destructive generators", async () => {
    const cases: [string, Record<string, unknown>][] = [
      ["drop-database-generator", { dialect: "postgresql", databaseName: "staging" }],
      ["drop-schema-generator", { dialect: "postgresql", schemaName: "legacy" }],
      ["drop-table-generator", { dialect: "postgresql", tableName: "old_orders" }],
      ["truncate-table-generator", { dialect: "postgresql", tableName: "events" }],
      ["drop-index-generator", { dialect: "postgresql", indexName: "idx_old", tableName: "orders" }],
      ["delete-query-generator", { dialect: "postgresql", table: "sessions", whereColumn: "", whereValue: "" }],
      ["update-query-generator", { dialect: "postgresql", table: "users", setColumn: "status", setValue: "x", whereColumn: "" }],
      ["sql-drop-user-generator", { dialect: "postgresql", username: "temp_user" }],
      ["sql-drop-role-generator", { dialect: "postgresql", roleName: "temp_role" }],
      ["sql-grant-generator", { dialect: "postgresql", principal: "app", targetObject: "orders", privileges: "ALL" }],
    ];
    for (const [slug, options] of cases) {
      const out = textOf(await SQL_TOOLS[slug].run({ text: "", options }));
      expect(out, slug).toContain("WARNING: DESTRUCTIVE OPERATION");
      expect(out, slug).toContain("Verify-first checklist");
    }
  });
});
