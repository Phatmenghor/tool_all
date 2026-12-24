/* Assembles complete bilingual (EN + KH) ToolDoc entries for all 251 SQL-owned tools with verified outputs. */
import { SQL_TOOLS } from "@/tools/client/sql";
import type { DocCompatibility, DocField, DocLink, DocText, ToolDoc } from "../types";
import expectedOutputs from "./expected-outputs.json";
import { sqlDocFields, sqlFieldDescription } from "./fields";
import type { SqlGuide } from "./guide";
import { guidesPart1 } from "./guides/part1";
import { guidesPart2 } from "./guides/part2";
import { guidesPart3 } from "./guides/part3";
import { guidesPart4 } from "./guides/part4";
import { guidesPart5 } from "./guides/part5";
import { guidesPart6 } from "./guides/part6";
import { getSqlSamples } from "./samples";

const p = (en: string, kh: string): DocText => ({ en, kh });

/** Complete map of authored per-tool guides (248 new SQL tools + 3 existing SQL-owned tools). */
export const SQL_GUIDES: Record<string, SqlGuide> = {
  ...guidesPart1,
  ...guidesPart2,
  ...guidesPart3,
  ...guidesPart4,
  ...guidesPart5,
  ...guidesPart6,
};

const OFFICIAL_LINKS: Record<string, DocLink> = {
  postgresql: { label: p("PostgreSQL Documentation", "ឯកសារផ្លូវការ PostgreSQL"), url: "https://www.postgresql.org/docs/current/" },
  mysql: { label: p("MySQL 8.4 Reference Manual", "សៀវភៅយោង MySQL 8.4"), url: "https://dev.mysql.com/doc/refman/8.4/en/" },
  mariadb: { label: p("MariaDB Knowledge Base", "ឯកសារ MariaDB"), url: "https://mariadb.com/kb/en/" },
  oracle: {
    label: p("Oracle Database SQL Reference", "ឯកសារ SQL របស់ Oracle"),
    url: "https://docs.oracle.com/en/database/oracle/oracle-database/23/sqlrf/",
  },
  sqlserver: {
    label: p("SQL Server T-SQL Reference", "ឯកសារ T-SQL របស់ SQL Server"),
    url: "https://learn.microsoft.com/en-us/sql/t-sql/language-reference",
  },
  sqlite: { label: p("SQLite SQL Syntax", "វាក្យសម្ពន្ធ SQLite"), url: "https://www.sqlite.org/lang.html" },
};

const REUSED_EXISTING_FIELDS: Record<string, DocField[]> = {
  "sql-formatter": [
    { name: "input", description: sqlFieldDescription("input") },
    {
      name: "dialect",
      description: sqlFieldDescription("dialect"),
      default: "auto",
      allowed: [
        "auto",
        "sql",
        "postgresql",
        "mysql",
        "mariadb",
        "tsql",
        "sqlite",
        "plsql",
        "bigquery",
        "snowflake",
        "redshift",
        "spark",
        "db2",
      ],
    },
    {
      name: "keywordCase",
      description: sqlFieldDescription("keywordCase"),
      default: "upper",
      allowed: ["upper", "lower", "capitalize", "preserve"],
    },
    { name: "indent", description: sqlFieldDescription("indent"), default: "2", allowed: ["2", "4", "8"] },
    { name: "stripComments", description: sqlFieldDescription("stripComments"), default: "false", allowed: ["true", "false"] },
    { name: "commaFirst", description: sqlFieldDescription("commaFirst"), default: "false", allowed: ["true", "false"] },
    {
      name: "indentStyle",
      description: sqlFieldDescription("indentStyle"),
      default: "standard",
      allowed: ["standard", "tabularLeft", "tabularRight"],
    },
    {
      name: "logicalOperatorNewline",
      description: sqlFieldDescription("logicalOperatorNewline"),
      default: "before",
      allowed: ["before", "after"],
    },
    { name: "expressionWidth", description: sqlFieldDescription("expressionWidth"), default: "50" },
    { name: "denseOperators", description: sqlFieldDescription("denseOperators"), default: "false", allowed: ["true", "false"] },
    {
      name: "newlineBeforeSemicolon",
      description: sqlFieldDescription("newlineBeforeSemicolon"),
      default: "false",
      allowed: ["true", "false"],
    },
  ],
  "json-to-sql": [
    { name: "input", description: sqlFieldDescription("input") },
    { name: "statement", description: sqlFieldDescription("statement"), default: "insert", allowed: ["create", "insert", "update"] },
    {
      name: "dialect",
      description: sqlFieldDescription("dialect"),
      default: "postgresql",
      allowed: ["postgresql", "mysql", "sqlserver", "sqlite"],
    },
    { name: "table", description: sqlFieldDescription("table"), default: "my_table" },
    { name: "keys", description: sqlFieldDescription("keys"), default: "id" },
    { name: "primaryKey", description: sqlFieldDescription("primaryKey"), default: "" },
  ],
  "csv-to-sql-inserts": [
    { name: "header", description: sqlFieldDescription("header"), default: "true", allowed: ["true", "false"] },
    {
      name: "delimiter",
      description: sqlFieldDescription("delimiter"),
      default: "auto",
      allowed: ["auto", "comma", "semicolon", "tab", "pipe"],
    },
    {
      name: "encoding",
      description: sqlFieldDescription("encoding"),
      default: "auto",
      allowed: ["auto", "utf-8", "windows-1252", "iso-8859-1", "utf-16"],
    },
    { name: "tableName", description: sqlFieldDescription("tableName") },
    {
      name: "dialect",
      description: sqlFieldDescription("dialect"),
      default: "standard",
      allowed: ["standard", "postgres", "mysql", "sqlite", "sqlserver"],
    },
    { name: "createTable", description: sqlFieldDescription("createTable"), default: "true", allowed: ["true", "false"] },
    { name: "nullEmpty", description: sqlFieldDescription("nullEmpty"), default: "true", allowed: ["true", "false"] },
    { name: "batchSize", description: sqlFieldDescription("batchSize"), default: "100" },
  ],
};

function compatibilityFor(slug: string): DocCompatibility[] {
  if (slug.includes("postgresql") || slug.includes("pgbouncer")) {
    return [
      { name: "PostgreSQL 14–17", support: p("Full native support", "គាំទ្រពេញលេញ") },
      {
        name: "PGlite WASM (in-browser)",
        support: p("Used for PostgreSQL Playground and EXPLAIN checks", "ប្រើសម្រាប់ PostgreSQL Playground និង EXPLAIN"),
      },
    ];
  }
  if (slug === "mysql-playground") {
    return [
      { name: "MySQL 8.0 / 8.4 syntax", support: p("Validated with real MySQL PEG grammar", "ផ្ទៀងផ្ទាត់តាមវាក្យសម្ពន្ធ MySQL ពិត") },
      {
        name: "Execution runtime",
        support: p(
          "Compatible SQL subset via SQLite (sql.js) WASM; MySQL-only features rejected loudly",
          "ដំណើរការផ្នែកឆបគ្នាលើ SQLite WASM ហើយបដិសេធលក្ខណៈសម្រាប់តែ MySQL",
        ),
      },
    ];
  }
  if (slug.includes("mysql") || slug.includes("mariadb")) {
    return [
      { name: "MySQL 5.7 / 8.0 / 8.4", support: p("Supported with version-aware notes", "គាំទ្រជាមួយកំណត់សម្គាល់តាមកំណែ") },
      { name: "MariaDB 10.6 / 10.11 / 11.4", support: p("Supported", "គាំទ្រ") },
    ];
  }
  if (slug.includes("oracle")) {
    return [
      {
        name: "Oracle 12c / 19c / 23ai",
        support: p("Supported with 19c vs 23ai differences noted", "គាំទ្រដោយបញ្ជាក់ភាពខុសគ្នារវាង 19c និង 23ai"),
      },
    ];
  }
  if (slug.includes("sql-server")) {
    return [{ name: "SQL Server 2016 / 2019 / 2022", support: p("T-SQL syntax and Showplan supported", "គាំទ្រ T-SQL និង Showplan") }];
  }
  if (slug.includes("sqlite")) {
    return [{ name: "SQLite 3.35–3.46 (sql.js WASM)", support: p("Full native SQLite support", "គាំទ្រ SQLite ពេញលេញ") }];
  }
  return [
    { name: "PostgreSQL 14–17", support: p("Supported", "គាំទ្រ") },
    { name: "MySQL 5.7/8.0/8.4 & MariaDB 10.11/11.4", support: p("Supported", "គាំទ្រ") },
    { name: "Oracle 12c–23ai & SQL Server 2016–2022", support: p("Supported", "គាំទ្រ") },
    { name: "SQLite 3.45+ & ISO/IEC 9075", support: p("Supported", "គាំទ្រ") },
  ];
}

function linksFor(slug: string): DocLink[] {
  const picked: DocLink[] = [];
  if (slug.includes("mysql")) picked.push(OFFICIAL_LINKS.mysql);
  if (slug.includes("mariadb")) picked.push(OFFICIAL_LINKS.mariadb);
  if (slug.includes("oracle")) picked.push(OFFICIAL_LINKS.oracle);
  if (slug.includes("sql-server")) picked.push(OFFICIAL_LINKS.sqlserver);
  if (slug.includes("sqlite")) picked.push(OFFICIAL_LINKS.sqlite);
  if (slug.includes("postgresql") || slug.includes("pgbouncer") || picked.length === 0) picked.push(OFFICIAL_LINKS.postgresql);
  if (picked.length === 1) picked.push(OFFICIAL_LINKS.mysql, OFFICIAL_LINKS.sqlite);
  return picked;
}

function formatExampleCode(slug: string, fixture: { source?: string; options?: Record<string, unknown> }, index: number): string {
  if (slug === "excel-to-sql") {
    return JSON.stringify({ file: index === 0 ? "customers.xlsx" : "products.xlsx", options: fixture.options ?? {} }, null, 2);
  }
  if (fixture.source !== undefined && fixture.source.trim().length > 0) return fixture.source;
  return JSON.stringify(fixture.options ?? {}, null, 2);
}

const captured = expectedOutputs as unknown as Record<string, [string, string]>;

/** Hand-written, engine-verified ToolDoc array for all 251 SQL-owned tools. */
export const SQL_DOCS: ToolDoc[] = Object.entries(SQL_GUIDES).map(([slug, g]) => {
  const spec = SQL_TOOLS[slug];
  const fields = spec ? sqlDocFields(spec.options, Boolean(spec.files)) : (REUSED_EXISTING_FIELDS[slug] ?? []);
  const [basicFix, advFix] = getSqlSamples(slug);
  const outputs = captured[slug] ?? ["", ""];
  return {
    slug,
    overview: p(g.overview[0], g.overview[1]),
    purpose: p(g.purpose[0], g.purpose[1]),
    whenToUse: p(g.whenToUse[0], g.whenToUse[1]),
    steps: [p(g.step[0], g.step[1])],
    fields,
    examples: {
      basic: [
        {
          title: p("Basic example", "ឧទាហរណ៍មូលដ្ឋាន"),
          code: formatExampleCode(slug, basicFix, 0),
          language: basicFix.source ? "sql" : "json",
          output: outputs[0],
        },
      ],
      advanced: [
        {
          title: p("Advanced example", "ឧទាហរណ៍កម្រិតខ្ពស់"),
          code: formatExampleCode(slug, advFix, 1),
          language: advFix.source ? "sql" : "json",
          output: outputs[1],
        },
      ],
    },
    useCases: [p(g.useCase[0], g.useCase[1])],
    bestPractices: [p(g.bestPractice[0], g.bestPractice[1])],
    errors: [
      {
        problem: p(g.errorProblem[0], g.errorProblem[1]),
        cause: p(g.errorCause[0], g.errorCause[1]),
        fix: p(g.errorFix[0], g.errorFix[1]),
      },
    ],
    security: [p(g.security[0], g.security[1])],
    compatibility: compatibilityFor(slug),
    verify: [{ label: p(g.verifyLabel[0], g.verifyLabel[1]), command: g.verifyCommand, language: "bash" }],
    links: linksFor(slug),
    related: [g.related],
  };
});
