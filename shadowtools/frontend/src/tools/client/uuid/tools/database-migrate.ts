/* Database ID tools, part 4: staged migration generators (widen an integer key, add a public UUID or ULID, replace an integer key by a UUID). */
import type { Opts } from "../../shared/opts";
import { quoteIdent, quoteLiteral, quoteQualified } from "../../sql/core/dialects";
import { destructiveHeader } from "../../sql/core/spec";
import type { SqlDialect } from "../../sql/core/types";
import { fail } from "../core/errors";
import type { IdTool } from "../core/spec";
import {
  UUID_EXPR,
  UUID_TYPE,
  boolOpt,
  choiceOpt,
  col,
  columnOpt,
  comment,
  dialectOf,
  dialectOpt,
  join,
  rawLast,
  rawOf,
  sqlOut,
  sqlTool,
  tableOpt,
  tbl,
} from "./database-sql";

const ULID_TYPE = (d: SqlDialect): string =>
  d === "sqlite" ? "TEXT" : d === "mysql" || d === "mariadb" ? "CHAR(26) CHARACTER SET ascii COLLATE ascii_bin" : "CHAR(26)";

const addColumn = (d: SqlDialect, t: string, c: string, type: string): string =>
  d === "oracle"
    ? `ALTER TABLE ${t} ADD (${c} ${type});`
    : d === "sqlserver"
      ? `ALTER TABLE ${t} ADD ${c} ${type} NULL;`
      : `ALTER TABLE ${t} ADD COLUMN ${c} ${type};`;

function renameColumn(d: SqlDialect, t: string, from: string, to: string): string {
  if (d === "sqlserver") return `EXEC sp_rename ${quoteLiteral(`${t}.${quoteIdent(from, d)}`, d)}, ${quoteLiteral(to, d)}, 'COLUMN';`;
  return `ALTER TABLE ${t} RENAME COLUMN ${quoteIdent(from, d)} TO ${quoteIdent(to, d)};`;
}

/** NOT NULL (and the generator default for new rows when there is one) on the new column. */
function enforce(d: SqlDialect, t: string, c: string, type: string, expr: string | null): string[] {
  const def = expr === null ? "" : d === "mysql" || d === "sqlite" ? ` DEFAULT (${expr})` : ` DEFAULT ${expr}`;
  switch (d) {
    case "postgresql":
      return [
        `ALTER TABLE ${t} ALTER COLUMN ${c} SET NOT NULL;`,
        ...(expr ? [`ALTER TABLE ${t} ALTER COLUMN ${c} SET DEFAULT ${expr};`] : []),
      ];
    case "mysql":
    case "mariadb":
      return [`ALTER TABLE ${t} MODIFY ${c} ${type} NOT NULL${def};`];
    case "oracle":
      return [`ALTER TABLE ${t} MODIFY (${c}${expr ? ` DEFAULT ${expr}` : ""} NOT NULL);`];
    case "sqlserver":
      return [`ALTER TABLE ${t} ALTER COLUMN ${c} ${type} NOT NULL;`, ...(expr ? [`ALTER TABLE ${t} ADD DEFAULT ${expr} FOR ${c};`] : [])];
    case "sqlite":
      return [
        comment([
          "SQLite cannot add NOT NULL to an existing column: keep it nullable or rebuild the table (CREATE new, INSERT SELECT, DROP, RENAME).",
        ]),
      ];
    default:
      return [`ALTER TABLE ${t} ALTER COLUMN ${c} SET NOT NULL;`];
  }
}

const uniqueIndex = (d: SqlDialect, rawTable: string, rawCol: string, t: string, c: string): string =>
  `CREATE UNIQUE INDEX ${quoteIdent(`uq_${rawTable}_${rawCol}`, d)} ON ${t} (${c});`;

const backfill = (d: SqlDialect, t: string, c: string, expr: string | null, kind: "uuid" | "ulid"): string[] =>
  expr && kind === "uuid"
    ? [
        comment(["Fill existing rows (on a big table run it in batches, for example by id ranges):"]),
        `UPDATE ${t} SET ${c} = ${expr} WHERE ${c} IS NULL;`,
      ]
    : [
        comment([
          kind === "ulid"
            ? "ULIDs have no SQL function: fill the column from your application in batches."
            : "ANSI SQL has no UUID function: fill the column from your application in batches.",
        ]),
      ];

// ------------------------------------------------------------------------------------------------- database-id-migration-generator
function widenInt(d: SqlDialect, t: string, c: string, o: Opts): string {
  const rawT = rawLast(o);
  const lit = quoteLiteral(t, d);
  const header = destructiveHeader("ALTER COLUMN TYPE", t).trimEnd();
  const fk: Record<SqlDialect, string> = {
    postgresql: `SELECT conrelid::regclass AS child, conname FROM pg_constraint WHERE confrelid = ${lit}::regclass AND contype = 'f';`,
    mysql: `SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = ${quoteLiteral(rawT, d)};`,
    mariadb: `SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = ${quoteLiteral(rawT, d)};`,
    oracle: `SELECT c.table_name, c.constraint_name FROM user_constraints c JOIN user_constraints p ON c.r_constraint_name = p.constraint_name WHERE c.constraint_type = 'R' AND p.table_name = ${quoteLiteral(rawT, d)};`,
    sqlserver: `SELECT name, OBJECT_NAME(parent_object_id) AS child FROM sys.foreign_keys WHERE referenced_object_id = OBJECT_ID(${quoteLiteral(t, d)});`,
    sqlite: "",
    standard: "",
  };
  const find = fk[d] ? join(comment(["Child columns that reference this key must be widened too:"]), fk[d], "") : false;
  if (d === "sqlite") return comment(["SQLite stores INTEGER PRIMARY KEY values as 64 bit signed integers: there is nothing to widen."]);
  const body: Record<string, string[]> = {
    postgresql: [
      comment([
        "Rewrites the table and takes an ACCESS EXCLUSIVE lock for the whole rewrite. Identity columns keep their sequence in step.",
      ]),
      `ALTER TABLE ${t} ALTER COLUMN ${c} TYPE BIGINT;`,
      comment(["A serial column also needs its sequence widened:"]),
      `SELECT pg_get_serial_sequence(${lit}, ${quoteLiteral(rawOf(o, "columnName", "id"), d)});`,
      comment(["then: ALTER SEQUENCE <sequence from the query above> AS bigint;"]),
    ],
    mysql: [
      comment([
        "Restate every attribute of the column: check SHOW CREATE TABLE and keep UNSIGNED, NOT NULL and AUTO_INCREMENT as they are.",
      ]),
      `ALTER TABLE ${t} MODIFY ${c} BIGINT NOT NULL AUTO_INCREMENT;`,
    ],
    mariadb: [
      comment([
        "Restate every attribute of the column: check SHOW CREATE TABLE and keep UNSIGNED, NOT NULL and AUTO_INCREMENT as they are.",
      ]),
      `ALTER TABLE ${t} MODIFY ${c} BIGINT NOT NULL AUTO_INCREMENT;`,
    ],
    oracle: [
      comment(["NUMBER(10) to NUMBER(19) widens in place; referencing columns and indexes follow their own definitions."]),
      `ALTER TABLE ${t} MODIFY (${c} NUMBER(19));`,
    ],
    sqlserver: [
      comment(["SQL Server refuses to change a column that is part of a PRIMARY KEY or referenced by a FOREIGN KEY:"]),
      comment(["1. drop the foreign keys that reference it, 2. drop the primary key, 3. change the type, 4. recreate both."]),
      comment([`SELECT name FROM sys.key_constraints WHERE parent_object_id = OBJECT_ID(${quoteLiteral(t, d)}) AND type = 'PK';`]),
      `-- ALTER TABLE ${t} DROP CONSTRAINT <primary key name from the query>;`,
      `ALTER TABLE ${t} ALTER COLUMN ${c} BIGINT NOT NULL;`,
      `-- ALTER TABLE ${t} ADD PRIMARY KEY (${c});`,
    ],
    standard: [`ALTER TABLE ${t} ALTER COLUMN ${c} SET DATA TYPE BIGINT;`],
  };
  return join(header, "", find, ...(body[d] ?? body.standard));
}

function addPublic(d: SqlDialect, t: string, p: string, o: Opts, kind: "uuid" | "ulid"): string {
  const type = kind === "uuid" ? UUID_TYPE[d] : ULID_TYPE(d);
  const expr = kind === "uuid" ? UUID_EXPR[d] : null;
  const pubRaw = rawOf(o, "publicColumn", "public_id");
  return join(
    comment(["Stage 1: add the column (nullable, no default, so it is fast and non-destructive)."]),
    addColumn(d, t, p, type),
    "",
    comment(["Stage 2: backfill."]),
    ...backfill(d, t, p, expr, kind),
    "",
    comment(["Stage 3: enforce the rules once every row has a value."]),
    ...enforce(d, t, p, type, expr),
    uniqueIndex(d, rawLast(o), pubRaw, t, p),
    "",
    comment(["Rollback (before anything depends on the column): ALTER TABLE ... DROP COLUMN ... and drop the unique index."]),
    "",
    comment(["Keep the integer primary key for joins; expose only the public id in URLs and APIs."]),
  );
}

export const migrateTools: Record<string, IdTool> = {
  "database-id-migration-generator": sqlTool({
    nameKh: "ឧបករណ៍បង្កើតការផ្លាស់ប្តូរលេខសម្គាល់មូលដ្ឋានទិន្នន័យ",
    overview: [
      "Writes migration SQL for common key changes: widening INT to BIGINT, or adding a public UUID or ULID column next to the integer key, in staged steps for your dialect.",
      "សរសេរ SQL ផ្លាស់ប្តូរសម្រាប់ការប្តូរគន្លឹះទូទៅ៖ ពង្រីក INT ទៅ BIGINT ឬបន្ថែមជួរឈរ UUID ឬ ULID សាធារណៈក្បែរគន្លឹះចំនួនគត់ ជាជំហានៗតាម dialect របស់អ្នក។",
    ],
    use: [
      "you need to avoid running out of integer ids, or expose a non-guessable id without changing the primary key.",
      "អ្នកត្រូវជៀសវាងអស់ id ចំនួនគត់ ឬបង្ហាញ id ដែលទាយមិនបានដោយមិនប្តូរ primary key។",
    ],
    limit: [
      "Widening a type rewrites or locks the table on most databases: rehearse it on a copy and plan a window. Constraint and index names are not known to the tool, so those steps are queries and commented statements.",
      "ការពង្រីកប្រភេទសរសេរឡើងវិញ ឬចាក់សោតារាងលើមូលដ្ឋានទិន្នន័យភាគច្រើន៖ សូមសាកល្បងលើច្បាប់ចម្លង ហើយគ្រោងពេលវេលា។ ឈ្មោះ constraint និង index មិនត្រូវបានស្គាល់ដោយឧបករណ៍ទេ ដូច្នេះជំហានទាំងនោះជាសំណួរ និងសេចក្តីថ្លែងដែលដាក់ជាមតិយោបល់។",
    ],
    options: [
      dialectOpt(),
      tableOpt(),
      columnOpt(),
      choiceOpt("change", ["int-to-bigint", "add-public-uuid", "add-public-ulid"], "int-to-bigint", [
        "The migration to write.",
        "ការផ្លាស់ប្តូរដែលត្រូវសរសេរ។",
      ]),
      {
        name: "publicColumn",
        type: "text",
        default: "public_id",
        desc: ["Name of the new public id column.", "ឈ្មោះជួរឈរលេខសម្គាល់សាធារណៈថ្មី។"],
      },
    ],
    samples: [
      { dialect: "postgresql", tableName: "orders", columnName: "id", change: "int-to-bigint" },
      { dialect: "mysql", tableName: "customers", change: "add-public-uuid", publicColumn: "public_id" },
    ],
    related: ["integer-id-to-uuid-migration-generator", "database-primary-key-generator", "database-primary-key-comparison"],
    refs: ["pguuid", "mysql", "sqlserver"],
    run: (o) => {
      const d = dialectOf(o);
      const change = o.choice("change", ["int-to-bigint", "add-public-uuid", "add-public-ulid"] as const, "int-to-bigint");
      const t = tbl(o, d);
      const text =
        change === "int-to-bigint"
          ? widenInt(d, t, col(o, d), o)
          : addPublic(d, t, col(o, d, "publicColumn", "public_id"), o, change === "add-public-uuid" ? "uuid" : "ulid");
      return sqlOut(text, "id-migration", d, { change });
    },
  }),
  "integer-id-to-uuid-migration-generator": sqlTool({
    nameKh: "ឧបករណ៍បង្កើតការផ្លាស់ប្តូរ Integer ID ទៅ UUID",
    overview: [
      "Writes a staged migration from an integer primary key to a UUID: add the column, backfill it, repoint child tables, then the guarded swap, with rollback notes.",
      "សរសេរការផ្លាស់ប្តូរជាជំហានៗពី primary key ចំនួនគត់ទៅ UUID៖ បន្ថែមជួរឈរ បំពេញ ប្តូរទិសតារាងកូន បន្ទាប់មកការប្តូរដែលមានការការពារ ជាមួយកំណត់ចំណាំ rollback។",
    ],
    use: [
      "you move a live table to UUID keys and want every step small, checkable and reversible until the swap.",
      "អ្នកផ្លាស់ប្តូរតារាងកំពុងប្រើទៅគន្លឹះ UUID ហើយចង់បានគ្រប់ជំហានតូច ពិនិត្យបាន និងអាចត្រឡប់វិញបានរហូតដល់ការប្តូរ។",
    ],
    limit: [
      "The swap stage is destructive and not reversible without a backup. Constraint names are unknown, so discovery queries and commented DROP statements are given. SQLite cannot change a primary key in place, so only a rebuild plan is written.",
      "ដំណាក់កាលប្តូរមានគ្រោះថ្នាក់ ហើយមិនអាចត្រឡប់វិញបានដោយគ្មានការបម្រុងទុកទេ។ ឈ្មោះ constraint មិនស្គាល់ ដូច្នេះផ្តល់សំណួរស្វែងរក និងសេចក្តីថ្លែង DROP ដែលដាក់ជាមតិយោបល់។ SQLite មិនអាចប្តូរ primary key នៅនឹងកន្លែងបានទេ ដូច្នេះសរសេរតែផែនការសាងសង់ឡើងវិញ។",
    ],
    options: [
      dialectOpt(),
      tableOpt(),
      columnOpt(),
      {
        name: "newColumn",
        type: "text",
        default: "uuid_id",
        desc: ["Temporary name of the new UUID column.", "ឈ្មោះបណ្តោះអាសន្នរបស់ជួរឈរ UUID ថ្មី។"],
      },
      {
        name: "children",
        type: "textarea",
        default: "",
        desc: [
          "Referencing columns, one per line as child_table.column (at most 50).",
          "ជួរឈរដែលយោង មួយក្នុងមួយបន្ទាត់ជា child_table.column (ច្រើនបំផុត ៥០)។",
        ],
      },
      choiceOpt("stage", ["all", "prepare", "backfill", "swap", "rollback"], "all", [
        "Write every stage or only one.",
        "សរសេរគ្រប់ដំណាក់កាល ឬតែមួយ។",
      ]),
      boolOpt("verify", true, ["Include the verification queries (nulls, duplicates, orphans).", "រួមបញ្ចូលសំណួរផ្ទៀងផ្ទាត់ (null ស្ទួន និងកំព្រា)។"]),
    ],
    samples: [
      { dialect: "postgresql", tableName: "orders", columnName: "id", children: "order_items.order_id", stage: "all" },
      { dialect: "mysql", tableName: "users", stage: "swap" },
    ],
    related: ["database-id-migration-generator", "uuid-storage-size-calculator", "database-primary-key-comparison"],
    refs: ["pguuid", "mysql", "sqlserver"],
    run: (o) => intToUuid(o),
  }),
};

interface Child {
  table: string;
  fkRaw: string;
  fk: string;
  rawTable: string;
}
function parseChildren(raw: string, d: SqlDialect): Child[] {
  const list = raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.length > 50) fail("countOutOfRange", { max: 50 });
  return list.map((line) => {
    if (!/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*){1,2}$/.test(line)) fail("invalidPattern");
    const parts = line.split(".");
    const fkRaw = parts[parts.length - 1];
    const tablePath = parts.slice(0, -1).join(".");
    return { table: quoteQualified(tablePath, d), fkRaw, fk: quoteIdent(fkRaw, d), rawTable: parts[parts.length - 2] };
  });
}

function intToUuid(o: Opts) {
  const d = dialectOf(o);
  const stage = o.choice("stage", ["all", "prepare", "backfill", "swap", "rollback"] as const, "all");
  const t = tbl(o, d);
  const rawT = rawLast(o);
  const keyRaw = rawOf(o, "columnName", "id");
  const key = quoteIdent(keyRaw, d);
  const newRaw = rawOf(o, "newColumn", "uuid_id");
  const nw = quoteIdent(newRaw, d);
  const oldRaw = `${keyRaw}_old`;
  const kids = parseChildren(o.str("children", "", false, null, 20_000) ?? "", d);
  const type = UUID_TYPE[d];
  const expr = UUID_EXPR[d];
  const lit = quoteLiteral(t, d);
  const sqlite = d === "sqlite";
  const sec = (n: number, title: string) => `-- ===== Stage ${n}: ${title} =====`;

  const prepare = join(
    sec(1, "prepare (additive, safe to run while the application is live)"),
    addColumn(d, t, nw, type),
    ...kids.map((k) => addColumn(d, k.table, quoteIdent(`${k.fkRaw}_uuid`, d), type)),
  );
  const fill = join(
    sec(2, "backfill"),
    ...backfill(d, t, nw, expr, "uuid"),
    ...kids.map(
      (k) =>
        `UPDATE ${k.table} SET ${quoteIdent(`${k.fkRaw}_uuid`, d)} = (SELECT p.${nw} FROM ${t} p WHERE p.${key} = ${k.table}.${k.fk}) WHERE ${k.fk} IS NOT NULL AND ${quoteIdent(`${k.fkRaw}_uuid`, d)} IS NULL;`,
    ),
  );
  const verify = join(
    comment(["Verify: every one of these must return 0 rows or a count of 0."]),
    `SELECT COUNT(*) FROM ${t} WHERE ${nw} IS NULL;`,
    `SELECT ${nw}, COUNT(*) FROM ${t} GROUP BY ${nw} HAVING COUNT(*) > 1;`,
    ...kids.map((k) => `SELECT COUNT(*) FROM ${k.table} WHERE ${k.fk} IS NOT NULL AND ${quoteIdent(`${k.fkRaw}_uuid`, d)} IS NULL;`),
  );
  const discoverPk: Record<SqlDialect, string> = {
    postgresql: `SELECT conname FROM pg_constraint WHERE conrelid = ${lit}::regclass AND contype = 'p';`,
    mysql: "-- the MySQL primary key is always named PRIMARY",
    mariadb: "-- the MariaDB primary key is always named PRIMARY",
    oracle: `SELECT constraint_name FROM user_constraints WHERE table_name = ${quoteLiteral(rawT, d)} AND constraint_type = 'P';`,
    sqlserver: `SELECT name FROM sys.key_constraints WHERE parent_object_id = OBJECT_ID(${lit}) AND type = 'PK';`,
    sqlite: "",
    standard: "-- look up the primary key constraint name in INFORMATION_SCHEMA.TABLE_CONSTRAINTS",
  };
  const dropPk: Record<SqlDialect, string> = {
    postgresql: `-- ALTER TABLE ${t} DROP CONSTRAINT <primary key name from the query>;`,
    mysql: `ALTER TABLE ${t} MODIFY ${key} BIGINT NOT NULL;  -- removes AUTO_INCREMENT first (restate the exact old type)\nALTER TABLE ${t} DROP PRIMARY KEY;`,
    mariadb: `ALTER TABLE ${t} MODIFY ${key} BIGINT NOT NULL;  -- removes AUTO_INCREMENT first (restate the exact old type)\nALTER TABLE ${t} DROP PRIMARY KEY;`,
    oracle: `-- ALTER TABLE ${t} MODIFY (${key} DROP IDENTITY);  -- only when the old key is an identity column\nALTER TABLE ${t} DROP PRIMARY KEY;`,
    sqlserver: `-- ALTER TABLE ${t} DROP CONSTRAINT <primary key name from the query>;`,
    sqlite: "",
    standard: `-- ALTER TABLE ${t} DROP CONSTRAINT <primary key name>;`,
  };
  const dropFk: Record<SqlDialect, (k: Child) => string> = {
    postgresql: (k) => `-- ALTER TABLE ${k.table} DROP CONSTRAINT <foreign key name>;`,
    mysql: (k) => `-- ALTER TABLE ${k.table} DROP FOREIGN KEY <foreign key name>;`,
    mariadb: (k) => `-- ALTER TABLE ${k.table} DROP FOREIGN KEY <foreign key name>;`,
    oracle: (k) => `-- ALTER TABLE ${k.table} DROP CONSTRAINT <foreign key name>;`,
    sqlserver: (k) => `-- ALTER TABLE ${k.table} DROP CONSTRAINT <foreign key name>;`,
    sqlite: () => "",
    standard: (k) => `-- ALTER TABLE ${k.table} DROP CONSTRAINT <foreign key name>;`,
  };
  const findFk: Record<SqlDialect, string> = {
    postgresql: `SELECT conrelid::regclass AS child, conname FROM pg_constraint WHERE confrelid = ${lit}::regclass AND contype = 'f';`,
    mysql: `SELECT TABLE_NAME, CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = ${quoteLiteral(rawT, d)};`,
    mariadb: `SELECT TABLE_NAME, CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = ${quoteLiteral(rawT, d)};`,
    oracle: `SELECT c.table_name, c.constraint_name FROM user_constraints c JOIN user_constraints p ON c.r_constraint_name = p.constraint_name WHERE c.constraint_type = 'R' AND p.table_name = ${quoteLiteral(rawT, d)};`,
    sqlserver: `SELECT name, OBJECT_NAME(parent_object_id) AS child FROM sys.foreign_keys WHERE referenced_object_id = OBJECT_ID(${lit});`,
    sqlite: "",
    standard: "-- look up the foreign keys in INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS",
  };
  const swap = sqlite
    ? join(
        sec(3, "swap"),
        comment([
          "SQLite cannot drop or add a primary key in place. Rebuild the table inside a transaction:",
          "1. CREATE TABLE new_table with the UUID primary key and the other columns.",
          "2. INSERT INTO new_table SELECT the uuid column and the other columns FROM the old table.",
          "3. Do the same for each child table with the new foreign key column, then DROP the old tables and ALTER TABLE ... RENAME TO.",
          "Run PRAGMA foreign_keys = OFF while rebuilding and PRAGMA foreign_key_check afterwards.",
        ]),
      )
    : join(
        destructiveHeader("PRIMARY KEY SWAP", t).trimEnd(),
        "",
        sec(3, "swap (destructive: do it in a maintenance window)"),
        comment(["3a. Enforce the rules on the new column."]),
        ...enforce(d, t, nw, type, expr),
        uniqueIndex(d, rawT, newRaw, t, nw),
        comment(["3b. Find and drop the foreign keys that reference the old key."]),
        findFk[d],
        ...kids.map((k) => dropFk[d](k)),
        comment(["3c. Drop the old primary key."]),
        discoverPk[d],
        dropPk[d],
        comment(["3d. Swap the columns."]),
        renameColumn(d, t, keyRaw, oldRaw),
        renameColumn(d, t, newRaw, keyRaw),
        `ALTER TABLE ${t} ADD PRIMARY KEY (${key});`,
        ...kids.flatMap((k) => [
          renameColumn(d, k.table, k.fkRaw, `${k.fkRaw}_old`),
          renameColumn(d, k.table, `${k.fkRaw}_uuid`, k.fkRaw),
          `ALTER TABLE ${k.table} ADD FOREIGN KEY (${k.fk}) REFERENCES ${t} (${key});`,
        ]),
        comment(["3e. Only after the application runs on the UUID keys and the data is verified:"]),
        `-- ALTER TABLE ${t} DROP COLUMN ${quoteIdent(oldRaw, d)};`,
        ...kids.map((k) => `-- ALTER TABLE ${k.table} DROP COLUMN ${quoteIdent(`${k.fkRaw}_old`, d)};`),
      );
  const rollback = join(
    sec(4, "rollback"),
    comment(["Before stage 3: the integer key was never changed. Abandon the migration by dropping the added columns:"]),
    `-- ALTER TABLE ${t} DROP COLUMN ${nw};`,
    ...kids.map((k) => `-- ALTER TABLE ${k.table} DROP COLUMN ${quoteIdent(`${k.fkRaw}_uuid`, d)};`),
    comment([
      "After stage 3: restore from the backup, or rename the old column back and re-add the old primary key. This is why the old columns are dropped last.",
    ]),
  );
  const parts = {
    prepare: [prepare],
    backfill: [fill, verify],
    swap: [swap],
    rollback: [rollback],
    all: [prepare, fill, o.bool("verify", true) && verify, swap, rollback],
  }[stage];
  return sqlOut(join(...parts.flatMap((p) => [p, ""])).trimEnd(), "integer-to-uuid-migration", d, { stage, children: kids.length });
}
