/* Database ID tools, part 2: primary key and sequence generators, PostgreSQL, MySQL and MariaDB. */
import { quoteIdent, quoteLiteral } from "../../sql/core/dialects";
import type { SqlDialect } from "../../sql/core/types";
import { randomBits, toHex } from "../core/bytes";
import { env } from "../core/env";
import { TWITTER_EPOCH } from "../core/ids/flake";
import { encodeUlid } from "../core/ids/ulid";
import { fail } from "../core/errors";
import { type IdTool } from "../core/spec";
import { TimeState, buildV1, formatUuid } from "../core/uuid";
import {
  STRATEGIES,
  boolOpt,
  choiceOpt,
  col,
  comment,
  createTable,
  createdAtColumn,
  dialectOf,
  dialectOpt,
  intOpt,
  join,
  keyColumn,
  mysqlSwap,
  pkClause,
  qual,
  rawOf,
  sampleCountOpt,
  sampleUuids,
  seqOf,
  seqOptions,
  sequenceSql,
  splitColumnPath,
  sqlOut,
  sqlTool,
  tableOpt,
  columnOpt,
  tbl,
  type Strategy,
} from "./database-sql";

const nameOpt = (def: string) => ({
  name: "name",
  type: "text" as const,
  default: def,
  required: true,
  desc: ["Sequence name (quoted for the chosen dialect).", "ឈ្មោះ sequence (ដាក់សញ្ញាសម្រង់តាម dialect)។"] as const,
});
const strategyOpt = choiceOpt("strategy", STRATEGIES, "identity", [
  "Key strategy: identity, uuid (database generated), uuidv7 (application generated), ulid or snowflake.",
  "យុទ្ធសាស្ត្រគន្លឹះ៖ identity, uuid (មូលដ្ឋានទិន្នន័យបង្កើត), uuidv7 (កម្មវិធីបង្កើត), ulid ឬ snowflake។",
]);
const createdAtOpt = boolOpt("createdAt", true, ["Add a created_at timestamp column.", "បន្ថែមជួរឈរពេលវេលា created_at។"]);

/** A sample key literal for application-generated strategies (identity and database defaults need none). */
function sampleKey(s: Strategy, d: SqlDialect): string | null {
  const now = env.now();
  if (s === "snowflake") return String((BigInt(now - TWITTER_EPOCH) << 22n) | (1n << 12n));
  if (s === "ulid") return quoteLiteral(encodeUlid(now, randomBits(80)), d);
  if (s !== "uuidv7") return null;
  const hex = toHex(sampleUuids(1, "v7")[0]);
  if (d === "mysql") return `UNHEX('${hex}')`;
  if (d === "oracle") return `HEXTORAW('${hex}')`;
  if (d === "sqlite" || d === "standard") return `X'${hex}'`;
  return quoteLiteral(`${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`, d);
}

const KEY_NOTES: Record<string, string> = {
  identity: "Sequential keys are index friendly but guessable and not coordinated across databases.",
  uuidv7: "Generate the UUIDv7 in the application; it is stored in 16 bytes where the dialect has a binary or UUID type.",
  ulid: "Generate the ULID in the application; store the 26 character uppercase Crockford base32 text with a binary collation.",
  snowflake: "Generate the 64-bit id in the application and send it as a string to JavaScript clients (numbers are exact only up to 2^53).",
  "uuid:mysql": "UUID() is a version 1 UUID; UUID_TO_BIN(..., 1) moves the time bits first so inserts stay mostly ordered.",
  "uuid:postgresql": "gen_random_uuid() is built in since PostgreSQL 13; random keys scatter B-tree inserts (PostgreSQL 18 adds uuidv7()).",
  "uuid:oracle": "SYS_GUID() is a 16-byte value, not an RFC 9562 UUID, and its byte layout differs between platforms.",
  "uuid:sqlserver": "NEWID() is random; for a clustered key prefer NEWSEQUENTIALID(), a BIGINT or a time-ordered BINARY(16).",
  "uuid:sqlite": "The default builds a version 4 UUID text from randomblob().",
  "uuid:standard": "ANSI SQL has no UUID type or generator: create the value in the application.",
  "uuid:mariadb": "The native UUID type needs MariaDB 10.7 or newer; UUID() returns a version 1 UUID.",
  "uuidv7:sqlserver": "SQL Server sorts uniqueidentifier by its last 6 bytes first, so a UUIDv7 does not sort by time there.",
};
const notesOf = (d: SqlDialect, s: Strategy): string[] => [KEY_NOTES[s], KEY_NOTES[`${s}:${d}`]].filter(Boolean);

const insertDefault = (d: SqlDialect, t: string, c: string): string =>
  d === "sqlserver" || d === "sqlite" ? `INSERT INTO ${t} DEFAULT VALUES;` : `INSERT INTO ${t} (${c}) VALUES (DEFAULT);`;

// ------------------------------------------------------------------------------------------------- PostgreSQL
const PG_RANGE: Record<string, [bigint, bigint]> = {
  smallint: [-32768n, 32767n],
  integer: [-2147483648n, 2147483647n],
  bigint: [-(2n ** 63n), 2n ** 63n - 1n],
};
const pgTypeOpt = choiceOpt("dataType", ["smallint", "integer", "bigint"], "bigint", [
  "Integer type of the sequence or column.",
  "ប្រភេទចំនួនគត់នៃ sequence ឬជួរឈរ។",
]);

function pgBounds(o: Parameters<typeof seqOf>[0], type: string) {
  const s = seqOf(o);
  const [lo, hi] = PG_RANGE[type];
  const asc = s.inc > 0;
  const min = s.min === null ? (asc ? 1n : lo) : BigInt(s.min);
  const max = s.max === null ? (asc ? hi : -1n) : BigInt(s.max);
  if (min < lo || max > hi || min > max || BigInt(s.start) < min || BigInt(s.start) > max) fail("invalidRange");
  return { s, min, max };
}

const MYSQL_MAX: Record<string, bigint> = {
  INT: 2147483647n,
  "INT UNSIGNED": 4294967295n,
  BIGINT: 9223372036854775807n,
  "BIGINT UNSIGNED": 18446744073709551615n,
};

export const genericTools: Record<string, IdTool> = {
  "database-primary-key-generator": sqlTool({
    nameKh: "ឧបករណ៍បង្កើត Primary Key មូលដ្ឋានទិន្នន័យ",
    overview: [
      "Writes a CREATE TABLE with the primary key strategy you choose (identity, database UUID, application UUIDv7, ULID or Snowflake) in the syntax of your dialect.",
      "សរសេរ CREATE TABLE ជាមួយយុទ្ធសាស្ត្រ primary key ដែលអ្នកជ្រើស (identity, UUID មូលដ្ឋានទិន្នន័យ, UUIDv7 កម្មវិធី, ULID ឬ Snowflake) តាមវាក្យសម្ព័ន្ធ dialect របស់អ្នក។",
    ],
    use: [
      "you start a table and want the key column, type and default right for PostgreSQL, MySQL, MariaDB, Oracle, SQL Server or SQLite.",
      "អ្នកចាប់ផ្តើមតារាងមួយ ហើយចង់បានជួរឈរគន្លឹះ ប្រភេទ និងលំនាំដើមត្រឹមត្រូវសម្រាប់ PostgreSQL, MySQL, MariaDB, Oracle, SQL Server ឬ SQLite។",
    ],
    limit: [
      "Application generated strategies leave the value to your code, and the sample value is illustrative. Uniqueness of random or time based keys is probabilistic.",
      "យុទ្ធសាស្ត្រដែលកម្មវិធីបង្កើតទុកតម្លៃឱ្យកូដរបស់អ្នក ហើយតម្លៃគំរូគ្រាន់តែជាឧទាហរណ៍។ ភាពមិនស្ទួនរបស់គន្លឹះចៃដន្យ ឬតាមពេលវេលាគឺជាប្រូបាប៊ីលីតេ។",
    ],
    options: [dialectOpt(), tableOpt(), columnOpt(), strategyOpt, createdAtOpt],
    samples: [
      { dialect: "postgresql", tableName: "orders", strategy: "uuid" },
      { dialect: "mysql", tableName: "events", columnName: "event_id", strategy: "uuidv7", createdAt: false },
    ],
    related: ["database-primary-key-comparison", "uuid-storage-size-calculator", "database-id-migration-generator"],
    refs: ["pguuid", "mysql", "sqlserver"],
    volatile: true,
    run: (o) => {
      const d = dialectOf(o);
      const s = o.choice("strategy", STRATEGIES, "identity");
      const t = tbl(o, d);
      const c = col(o, d);
      const cols = [`${c} ${keyColumn(d, s)} ${pkClause(d, s)}`, ...(o.bool("createdAt", true) ? [createdAtColumn(d)] : [])];
      const key = sampleKey(s, d);
      const text = join(
        comment([`Primary key strategy: ${s}`, ...notesOf(d, s)]),
        createTable(t, cols),
        "",
        key ? `INSERT INTO ${t} (${c}) VALUES (${key});` : insertDefault(d, t, c),
      );
      return sqlOut(text, "primary-key", d, { strategy: s });
    },
  }),
  "database-sequence-generator": sqlTool({
    nameKh: "ឧបករណ៍បង្កើត Sequence មូលដ្ឋានទិន្នន័យ",
    overview: [
      "Writes CREATE SEQUENCE and the next-value query for PostgreSQL, Oracle, SQL Server, MariaDB and ANSI SQL, and a table based counter for MySQL and SQLite, which have no sequences.",
      "សរសេរ CREATE SEQUENCE និងសំណួរតម្លៃបន្ទាប់សម្រាប់ PostgreSQL, Oracle, SQL Server, MariaDB និង ANSI SQL ហើយរចនាសម្ព័ន្ធរាប់ផ្អែកលើតារាងសម្រាប់ MySQL និង SQLite ដែលគ្មាន sequence។",
    ],
    use: [
      "you need a shared counter for invoice, ticket or order numbers across several tables.",
      "អ្នកត្រូវការរាប់ចែករំលែកសម្រាប់លេខវិក្កយបត្រ សំបុត្រ ឬការបញ្ជាទិញលើច្រើនតារាង។",
    ],
    limit: [
      "Sequences do not roll back, so gaps are normal; a gap-free business number needs a different design. The MySQL and SQLite emulations ignore min, max, cache and cycle.",
      "Sequence មិនត្រឡប់ក្រោយទេ ដូច្នេះគម្លាតជារឿងធម្មតា លេខអាជីវកម្មគ្មានគម្លាតត្រូវការការរចនាផ្សេង។ ការត្រាប់តាម MySQL និង SQLite មិនគោរព min, max, cache និង cycle ទេ។",
    ],
    options: [dialectOpt(), nameOpt("order_seq"), ...seqOptions],
    samples: [
      { dialect: "postgresql", name: "invoice_seq", startAt: 1000 },
      { dialect: "oracle", name: "ticket_seq", startAt: 1, step: 5, cache: 20, cycle: true, maxValue: 99999 },
    ],
    related: ["postgresql-sequence-generator", "oracle-sequence-generator", "mysql-auto-increment-generator"],
    refs: ["pgseq", "oracle", "sqlserver"],
    run: (o) => {
      const d = dialectOf(o);
      return sqlOut(sequenceSql(d, qual(o, d, "name", "order_seq"), seqOf(o)), "sequence", d);
    },
  }),
  "postgresql-uuid-generator": sqlTool({
    nameKh: "ឧបករណ៍បង្កើត UUID សម្រាប់ PostgreSQL",
    overview: [
      "Writes PostgreSQL UUID column definitions with gen_random_uuid(), the PostgreSQL 18 uuidv7(), the uuid-ossp extension or a user defined UUIDv7 function, plus sample values.",
      "សរសេរនិយមន័យជួរឈរ UUID របស់ PostgreSQL ជាមួយ gen_random_uuid(), uuidv7() របស់ PostgreSQL 18, extension uuid-ossp ឬអនុគមន៍ UUIDv7 ផ្ទាល់ខ្លួន ព្រមទាំងតម្លៃគំរូ។",
    ],
    use: [
      "you choose a UUID default for a PostgreSQL table and want the exact statements for your version.",
      "អ្នកជ្រើសរើសលំនាំដើម UUID សម្រាប់តារាង PostgreSQL ហើយចង់បានសេចក្តីថ្លែងពិតប្រាកដសម្រាប់កំណែរបស់អ្នក។",
    ],
    limit: [
      "uuidv7() exists only in PostgreSQL 18 or newer. The v7 function is a community snippet for older versions with 48 bit milliseconds and random bits but no counter. The sample values are made in your browser, not by your database.",
      "uuidv7() មានតែក្នុង PostgreSQL 18 ឬថ្មីជាងប៉ុណ្ណោះ។ អនុគមន៍ v7 គឺជាកូដសហគមន៍សម្រាប់កំណែចាស់ ដែលមានមីលីវិនាទី ៤៨ ប៊ីត និងប៊ីតចៃដន្យ ប៉ុន្តែគ្មានកម្មវិធីរាប់។ តម្លៃគំរូត្រូវបានបង្កើតក្នុងកម្មវិធីរុករករបស់អ្នក មិនមែនដោយមូលដ្ឋានទិន្នន័យទេ។",
    ],
    options: [
      tableOpt("users"),
      columnOpt(),
      choiceOpt("kind", ["gen_random_uuid", "uuidv7", "uuid-ossp", "v7-function"], "gen_random_uuid", [
        "Which generator the column default uses.",
        "ម៉ាស៊ីនបង្កើតដែលលំនាំដើមជួរឈរប្រើ។",
      ]),
      sampleCountOpt(),
    ],
    samples: [
      { tableName: "users", kind: "gen_random_uuid" },
      { tableName: "events", kind: "v7-function", count: 2 },
    ],
    related: ["database-primary-key-generator", "uuid-v7-generator", "uuid-v4-generator"],
    refs: ["pguuid", "rfc9562"],
    volatile: true,
    run: (o) => {
      const d: SqlDialect = "postgresql";
      const kind = o.choice("kind", ["gen_random_uuid", "uuidv7", "uuid-ossp", "v7-function"] as const, "gen_random_uuid");
      const t = tbl(o, d, "tableName", "users");
      const c = col(o, d);
      const fn = quoteIdent("uuid_generate_v7", d);
      const v7 = kind === "uuidv7" || kind === "v7-function";
      const expr = {
        gen_random_uuid: "gen_random_uuid()",
        uuidv7: "uuidv7()",
        "uuid-ossp": "uuid_generate_v4()",
        "v7-function": `${fn}()`,
      }[kind];
      const pre = {
        gen_random_uuid: comment(["Built in since PostgreSQL 13 (pgcrypto provides it before)."]),
        uuidv7: comment(["uuidv7() is built in from PostgreSQL 18."]),
        "uuid-ossp": join(
          comment(["uuid-ossp needs CREATE EXTENSION privileges; on PostgreSQL 13+ gen_random_uuid() needs no extension."]),
          'CREATE EXTENSION IF NOT EXISTS "uuid-ossp";',
        ),
        "v7-function": join(
          comment(["Community UUIDv7 for PostgreSQL before 18: 48 bit Unix milliseconds over a random UUID, version bits set to 7."]),
          `CREATE OR REPLACE FUNCTION ${fn}() RETURNS uuid AS $$`,
          "  SELECT encode(",
          "    set_bit(set_bit(",
          "      overlay(uuid_send(gen_random_uuid()) PLACING substring(int8send((extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3) FROM 1 FOR 6),",
          "      52, 1), 53, 1), 'hex')::uuid;",
          "$$ LANGUAGE sql VOLATILE;",
        ),
      }[kind];
      const samples = sampleUuids(o.int("count", 3, 1, 100), v7 ? "v7" : "v4").map((u) => formatUuid(u));
      const text = join(
        pre,
        "",
        createTable(t, [`${c} UUID DEFAULT ${expr} PRIMARY KEY`]),
        "",
        `INSERT INTO ${t} DEFAULT VALUES RETURNING ${c};`,
        `SELECT ${expr};`,
        v7 && kind === "uuidv7" && `SELECT uuid_extract_timestamp(${c}) FROM ${t};`,
        "",
        comment(["Sample values made in your browser (not by your database):", ...samples]),
      );
      return sqlOut(text, "postgresql-uuid", d, { kind });
    },
  }),
  "postgresql-sequence-generator": sqlTool({
    nameKh: "ឧបករណ៍បង្កើត Sequence សម្រាប់ PostgreSQL",
    overview: [
      "Writes a PostgreSQL CREATE SEQUENCE with a typed range, ownership by a column, and the nextval, currval, setval and restart statements.",
      "សរសេរ CREATE SEQUENCE របស់ PostgreSQL ជាមួយជួរតាមប្រភេទ ភាពជាម្ចាស់ដោយជួរឈរ និងសេចក្តីថ្លែង nextval, currval, setval និងចាប់ផ្តើមឡើងវិញ។",
    ],
    use: [
      "you manage a sequence by hand, for example shared numbering or a column that must keep its own sequence.",
      "អ្នកគ្រប់គ្រង sequence ដោយដៃ ឧទាហរណ៍ការដាក់លេខចែករំលែក ឬជួរឈរដែលត្រូវរក្សា sequence ផ្ទាល់ខ្លួន។",
    ],
    limit: [
      "Sequence values are not rolled back and may be used out of order across sessions when cache is above 1, so gaps and out-of-order numbers are normal.",
      "តម្លៃ sequence មិនត្រូវបានត្រឡប់ក្រោយទេ ហើយអាចត្រូវបានប្រើមិនតាមលំដាប់រវាងសម័យនៅពេល cache លើសពី 1 ដូច្នេះគម្លាត និងលេខមិនតាមលំដាប់ជារឿងធម្មតា។",
    ],
    options: [
      nameOpt("order_seq"),
      pgTypeOpt,
      ...seqOptions,
      {
        name: "ownedBy",
        type: "text",
        default: "",
        desc: [
          "Table and column that own the sequence, written table.column or schema.table.column.",
          "តារាង និងជួរឈរដែលជាម្ចាស់ sequence សរសេរជា table.column ឬ schema.table.column។",
        ],
      },
    ],
    samples: [
      { name: "invoice_seq", dataType: "bigint", startAt: 1000 },
      { name: "ticket_seq", dataType: "integer", step: 10, cache: 20, ownedBy: "tickets.number" },
    ],
    related: ["postgresql-identity-column-generator", "database-sequence-generator", "postgresql-uuid-generator"],
    refs: ["pgseq"],
    run: (o) => {
      const d: SqlDialect = "postgresql";
      const type = o.choice("dataType", ["smallint", "integer", "bigint"] as const, "bigint");
      const { s, min, max } = pgBounds(o, type);
      const q = qual(o, d, "name", "order_seq");
      const lit = quoteLiteral(q, d);
      const owned = o.str("ownedBy", "", false, null, 256);
      const target = owned ? splitColumnPath(owned, d) : null;
      const text = join(
        `CREATE SEQUENCE ${q} AS ${type} INCREMENT BY ${s.inc} MINVALUE ${min} MAXVALUE ${max} START WITH ${s.start} CACHE ${s.cache} ${s.cycle ? "CYCLE" : "NO CYCLE"}${
          target ? ` OWNED BY ${target.table}.${target.column}` : ""
        };`,
        "",
        `SELECT nextval(${lit});`,
        `SELECT currval(${lit});  -- last value handed out in this session`,
        `SELECT setval(${lit}, ${s.start}, true);  -- next nextval returns ${BigInt(s.start) + BigInt(s.inc)}`,
        `ALTER SEQUENCE ${q} RESTART WITH ${s.start};`,
        target && `\nALTER TABLE ${target.table} ALTER COLUMN ${target.column} SET DEFAULT nextval(${lit});`,
      );
      return sqlOut(text, "postgresql-sequence", d);
    },
  }),
  "postgresql-identity-column-generator": sqlTool({
    nameKh: "ឧបករណ៍បង្កើត Identity Column សម្រាប់ PostgreSQL",
    overview: [
      "Writes PostgreSQL identity columns (GENERATED ALWAYS or BY DEFAULT AS IDENTITY) for CREATE TABLE and ALTER TABLE, with the sequence reset used after a bulk load.",
      "សរសេរជួរឈរ identity របស់ PostgreSQL (GENERATED ALWAYS ឬ BY DEFAULT AS IDENTITY) សម្រាប់ CREATE TABLE និង ALTER TABLE ជាមួយការកំណត់ sequence ឡើងវិញដែលប្រើបន្ទាប់ពីផ្ទុកច្រើន។",
    ],
    use: [
      "you replace serial columns with the standard identity syntax, or load data with explicit ids.",
      "អ្នកជំនួសជួរឈរ serial ដោយវាក្យសម្ព័ន្ធ identity ស្តង់ដារ ឬផ្ទុកទិន្នន័យជាមួយ id ច្បាស់លាស់។",
    ],
    limit: [
      "ALWAYS rejects explicit ids unless you use OVERRIDING SYSTEM VALUE; identity values are not gap-free and are not rolled back.",
      "ALWAYS បដិសេធ id ច្បាស់លាស់ លុះត្រាតែអ្នកប្រើ OVERRIDING SYSTEM VALUE តម្លៃ identity មិនគ្មានគម្លាត ហើយមិនត្រូវបានត្រឡប់ក្រោយទេ។",
    ],
    options: [
      tableOpt(),
      columnOpt(),
      pgTypeOpt,
      choiceOpt("generation", ["always", "by-default"], "always", [
        "ALWAYS forbids explicit ids; BY DEFAULT allows them.",
        "ALWAYS ហាមឃាត់ id ច្បាស់លាស់ BY DEFAULT អនុញ្ញាតវា។",
      ]),
      intOpt("startAt", 1, ["First number of the sequence.", "លេខដំបូងនៃលំដាប់។"]),
      intOpt("step", 1, ["Increment between two numbers (not 0).", "ចំនួនបន្ថែមរវាងលេខពីរ (មិនមែន 0)។"]),
      intOpt("cache", 1, ["Numbers preloaded per session.", "ចំនួនលេខផ្ទុកជាមុនក្នុងមួយសម័យ។"], 1, 1_000_000),
    ],
    samples: [
      { tableName: "orders", columnName: "id", dataType: "bigint", generation: "always" },
      { tableName: "public.legacy_items", columnName: "item_id", dataType: "integer", generation: "by-default", startAt: 5000, cache: 10 },
    ],
    related: ["postgresql-sequence-generator", "database-primary-key-generator", "database-id-migration-generator"],
    refs: ["pgseq"],
    run: (o) => {
      const d: SqlDialect = "postgresql";
      const type = o.choice("dataType", ["smallint", "integer", "bigint"] as const, "bigint");
      const gen = o.choice("generation", ["always", "by-default"] as const, "always") === "always" ? "ALWAYS" : "BY DEFAULT";
      const s = seqOf(o);
      if (s.inc < 1 || s.start < 1) fail("invalidRange");
      const t = tbl(o, d);
      const c = col(o, d);
      const opts = `(START WITH ${s.start} INCREMENT BY ${s.inc} CACHE ${s.cache})`;
      const text = join(
        createTable(t, [`${c} ${type} GENERATED ${gen} AS IDENTITY ${opts} PRIMARY KEY`]),
        "",
        comment(["Add identity to an existing NOT NULL column that has no default:"]),
        `ALTER TABLE ${t} ALTER COLUMN ${c} ADD GENERATED ${gen} AS IDENTITY ${opts};`,
        comment(["Switch between ALWAYS and BY DEFAULT:"]),
        `ALTER TABLE ${t} ALTER COLUMN ${c} SET GENERATED ${gen === "ALWAYS" ? "BY DEFAULT" : "ALWAYS"};`,
        "",
        comment(["After loading rows with explicit ids, move the sequence past the highest id:"]),
        `SELECT setval(pg_get_serial_sequence(${quoteLiteral(t, d)}, ${quoteLiteral(rawOf(o, "columnName", "id"), d)}), COALESCE(MAX(${c}), 1)) FROM ${t};`,
        gen === "ALWAYS" && comment(["Explicit ids with GENERATED ALWAYS: INSERT ... OVERRIDING SYSTEM VALUE VALUES (...)."]),
      );
      return sqlOut(text, "postgresql-identity", d);
    },
  }),
  "mysql-uuid-generator": sqlTool({
    nameKh: "ឧបករណ៍បង្កើត UUID សម្រាប់ MySQL",
    overview: [
      "Writes MySQL UUID columns stored as BINARY(16) with UUID_TO_BIN(UUID(), 1) and BIN_TO_UUID, or as CHAR(36), and shows how the swap flag reorders bytes.",
      "សរសេរជួរឈរ UUID របស់ MySQL ដែលរក្សាទុកជា BINARY(16) ដោយ UUID_TO_BIN(UUID(), 1) និង BIN_TO_UUID ឬជា CHAR(36) ហើយបង្ហាញពីរបៀបដែល swap flag តម្រៀបបៃឡើងវិញ។",
    ],
    use: [
      "you keep UUID keys in InnoDB and want compact storage and mostly ordered inserts.",
      "អ្នករក្សាទុកគន្លឹះ UUID ក្នុង InnoDB ហើយចង់បានការផ្ទុកខ្លី និងការបញ្ចូលស្ទើរតែតាមលំដាប់។",
    ],
    limit: [
      "MySQL UUID() makes version 1 UUIDs that contain a time and a node, not random version 4 values. The swap flag must be used consistently on write and read. Sample values are made in your browser.",
      "UUID() របស់ MySQL បង្កើត UUID កំណែ 1 ដែលមានពេលវេលា និង node មិនមែនតម្លៃចៃដន្យកំណែ 4 ទេ។ swap flag ត្រូវប្រើឱ្យស្របគ្នាពេលសរសេរ និងអាន។ តម្លៃគំរូត្រូវបានបង្កើតក្នុងកម្មវិធីរុករករបស់អ្នក។",
    ],
    options: [
      tableOpt("users"),
      columnOpt(),
      choiceOpt("storage", ["binary16", "char36"], "binary16", [
        "Store as BINARY(16) (compact) or CHAR(36) (readable).",
        "រក្សាទុកជា BINARY(16) (ខ្លី) ឬ CHAR(36) (អាចអានបាន)។",
      ]),
      boolOpt("swap", true, [
        "Use the swap flag (UUID_TO_BIN(uuid, 1)) so the time bits come first.",
        "ប្រើ swap flag (UUID_TO_BIN(uuid, 1)) ដើម្បីឱ្យប៊ីតពេលវេលាមកមុន។",
      ]),
      sampleCountOpt(),
    ],
    samples: [
      { tableName: "users", storage: "binary16", swap: true },
      { tableName: "sessions", storage: "char36", count: 2 },
    ],
    related: ["mariadb-uuid-generator", "database-primary-key-generator", "uuid-byte-order-converter"],
    refs: ["mysql"],
    volatile: true,
    run: (o) => {
      const d: SqlDialect = "mysql";
      const bin = o.choice("storage", ["binary16", "char36"] as const, "binary16") === "binary16";
      const swap = o.bool("swap", true);
      const flag = swap ? ", 1" : "";
      const t = tbl(o, d, "tableName", "users");
      const c = col(o, d);
      const def = bin
        ? `BINARY(16) NOT NULL DEFAULT (UUID_TO_BIN(UUID()${flag}))`
        : "CHAR(36) CHARACTER SET ascii NOT NULL DEFAULT (UUID())";
      const st = new TimeState();
      const rows = Array.from({ length: o.int("count", 3, 1, 100) }, () => buildV1(st.next(env.now()))).map((u) => {
        const txt = formatUuid(u);
        return bin ? `${txt}  UUID_TO_BIN(.., ${swap ? 1 : 0}) = 0x${toHex(swap ? mysqlSwap(u) : u).toUpperCase()}` : txt;
      });
      const text = join(
        comment(["MySQL 8.0.13 or newer (expression defaults). UUID() returns a version 1 UUID."]),
        createTable(t, [`${c} ${def} PRIMARY KEY`]),
        "",
        bin ? `SELECT BIN_TO_UUID(${c}${flag}) AS ${c} FROM ${t};` : `SELECT ${c} FROM ${t};`,
        bin
          ? `INSERT INTO ${t} (${c}) VALUES (UUID_TO_BIN(${quoteLiteral(formatUuid(sampleUuids(1, "v4")[0]), d)}${flag}));`
          : `INSERT INTO ${t} (${c}) VALUES (UUID());`,
        "",
        comment(["Sample version 1 UUIDs made in your browser:", ...rows]),
      );
      return sqlOut(text, "mysql-uuid", d, { storage: bin ? "binary16" : "char36", swap });
    },
  }),
  "mysql-auto-increment-generator": sqlTool({
    nameKh: "ឧបករណ៍បង្កើត Auto Increment សម្រាប់ MySQL",
    overview: [
      "Writes MySQL or MariaDB AUTO_INCREMENT columns with the start value, the maximum of the chosen type and the server variables for step and offset.",
      "សរសេរជួរឈរ AUTO_INCREMENT របស់ MySQL ឬ MariaDB ជាមួយតម្លៃចាប់ផ្តើម អតិបរមានៃប្រភេទដែលបានជ្រើស និងអថេរម៉ាស៊ីនមេសម្រាប់ជំហាន និង offset។",
    ],
    use: [
      "you size an integer key, set the first number, or configure interleaved ids for several writers.",
      "អ្នកកំណត់ទំហំគន្លឹះចំនួនគត់ កំណត់លេខដំបូង ឬកំណត់ id ឆ្លាស់គ្នាសម្រាប់អ្នកសរសេរច្រើន។",
    ],
    limit: [
      "AUTO_INCREMENT leaves gaps after rollbacks and failed inserts. The step and offset are server or session variables, not column properties. A key that runs out of range stops all inserts.",
      "AUTO_INCREMENT ទុកគម្លាតបន្ទាប់ពី rollback និងការបញ្ចូលបរាជ័យ។ ជំហាន និង offset គឺជាអថេរម៉ាស៊ីនមេ ឬសម័យ មិនមែនលក្ខណៈជួរឈរទេ។ គន្លឹះដែលអស់ជួរបញ្ឈប់ការបញ្ចូលទាំងអស់។",
    ],
    options: [
      dialectOpt("mysql", ["mysql", "mariadb"]),
      tableOpt(),
      columnOpt(),
      choiceOpt("type", ["INT", "BIGINT"], "BIGINT", ["Integer width of the key.", "ទំហំចំនួនគត់នៃគន្លឹះ។"]),
      boolOpt("unsigned", true, ["Use an UNSIGNED column (doubles the positive range).", "ប្រើជួរឈរ UNSIGNED (ទ្វេដងជួរវិជ្ជមាន)។"]),
      intOpt("startAt", 1, ["First number of the sequence.", "លេខដំបូងនៃលំដាប់។"], 1),
      intOpt("step", 1, ["Value for auto_increment_increment (1 to 65535).", "តម្លៃសម្រាប់ auto_increment_increment (១ ដល់ ៦៥៥៣៥)។"], 1, 65535),
      intOpt("offset", 1, ["Value for auto_increment_offset (1 to 65535).", "តម្លៃសម្រាប់ auto_increment_offset (១ ដល់ ៦៥៥៣៥)។"], 1, 65535),
    ],
    samples: [
      { dialect: "mysql", tableName: "orders", type: "BIGINT", unsigned: true, startAt: 1000 },
      { dialect: "mariadb", tableName: "shard_a.events", type: "INT", unsigned: false, step: 2, offset: 1 },
    ],
    related: ["database-sequence-generator", "database-primary-key-generator", "mariadb-uuid-generator"],
    refs: ["mysql", "mariadb"],
    run: (o) => {
      const d = dialectOf(o, "mysql");
      const type = o.choice("type", ["INT", "BIGINT"] as const, "BIGINT") + (o.bool("unsigned", true) ? " UNSIGNED" : "");
      const start = o.int("startAt", 1, 1, Number.MAX_SAFE_INTEGER);
      const max = MYSQL_MAX[type];
      if (BigInt(start) > max) fail("valueTooLarge");
      const t = tbl(o, d);
      const c = col(o, d);
      const step = o.int("step", 1, 1, 65535);
      const offset = o.int("offset", 1, 1, 65535);
      const text = join(
        comment([`Largest value of ${type}: ${max}. A key that reaches it stops all inserts.`]),
        `${createTable(t, [`${c} ${type} NOT NULL AUTO_INCREMENT PRIMARY KEY`]).slice(0, -1)} AUTO_INCREMENT = ${start};`,
        "",
        comment(["Move the counter (it is ignored when it is lower than the highest existing value):"]),
        `ALTER TABLE ${t} AUTO_INCREMENT = ${start};`,
        "",
        comment(["Interleaved ids for several writers (server or session variables, not column properties):"]),
        `SET @@auto_increment_increment = ${step};`,
        `SET @@auto_increment_offset = ${offset};`,
        "",
        "SELECT LAST_INSERT_ID();  -- id of the last row inserted by this connection",
      );
      return sqlOut(text, "mysql-auto-increment", d, { maxValue: String(max) });
    },
  }),
  "mariadb-uuid-generator": sqlTool({
    nameKh: "ឧបករណ៍បង្កើត UUID សម្រាប់ MariaDB",
    overview: [
      "Writes MariaDB UUID columns using the native UUID type (10.7 or newer), BINARY(16) or CHAR(36), with UUID() defaults and conversion queries.",
      "សរសេរជួរឈរ UUID របស់ MariaDB ដោយប្រើប្រភេទ UUID ដើម (10.7 ឬថ្មីជាង) BINARY(16) ឬ CHAR(36) ជាមួយលំនាំដើម UUID() និងសំណួរបម្លែង។",
    ],
    use: [
      "you store UUID keys in MariaDB and want the native type where it exists.",
      "អ្នករក្សាទុកគន្លឹះ UUID ក្នុង MariaDB ហើយចង់បានប្រភេទដើមនៅកន្លែងដែលមាន។",
    ],
    limit: [
      "UUID() returns a version 1 UUID. Newer MariaDB releases add UUID_v4() and UUID_v7(): check the documentation of your version before using them. Sample values are made in your browser.",
      "UUID() ត្រឡប់ UUID កំណែ 1។ កំណែ MariaDB ថ្មីៗបន្ថែម UUID_v4() និង UUID_v7() សូមពិនិត្យឯកសារកំណែរបស់អ្នកមុនប្រើ។ តម្លៃគំរូត្រូវបានបង្កើតក្នុងកម្មវិធីរុករករបស់អ្នក។",
    ],
    options: [
      tableOpt("users"),
      columnOpt(),
      choiceOpt("storage", ["uuid", "binary16", "char36"], "uuid", [
        "Native UUID type, BINARY(16) or CHAR(36).",
        "ប្រភេទ UUID ដើម BINARY(16) ឬ CHAR(36)។",
      ]),
      sampleCountOpt(),
    ],
    samples: [
      { tableName: "users", storage: "uuid" },
      { tableName: "files", storage: "binary16", count: 2 },
    ],
    related: ["mysql-uuid-generator", "database-primary-key-generator", "uuid-storage-size-calculator"],
    refs: ["mariadb"],
    volatile: true,
    run: (o) => {
      const d: SqlDialect = "mariadb";
      const storage = o.choice("storage", ["uuid", "binary16", "char36"] as const, "uuid");
      const t = tbl(o, d, "tableName", "users");
      const c = col(o, d);
      const def = {
        uuid: "UUID NOT NULL DEFAULT UUID()",
        binary16: "BINARY(16) NOT NULL DEFAULT (UNHEX(REPLACE(UUID(), '-', '')))",
        char36: "CHAR(36) CHARACTER SET ascii NOT NULL DEFAULT UUID()",
      }[storage];
      const dashed = `LOWER(INSERT(INSERT(INSERT(INSERT(HEX(${c}), 9, 0, '-'), 14, 0, '-'), 19, 0, '-'), 24, 0, '-'))`;
      const samples = sampleUuids(o.int("count", 3, 1, 100), "v4").map((u) => formatUuid(u));
      const text = join(
        comment([
          storage === "uuid" ? "The UUID data type needs MariaDB 10.7 or newer." : "Works on older MariaDB versions too.",
          "UUID() returns a version 1 UUID.",
        ]),
        createTable(t, [`${c} ${def} PRIMARY KEY`]),
        "",
        storage === "binary16" ? `SELECT ${dashed} AS ${c} FROM ${t};` : `SELECT ${c} FROM ${t};`,
        storage === "binary16"
          ? `INSERT INTO ${t} (${c}) VALUES (UNHEX(REPLACE(${quoteLiteral(samples[0], d)}, '-', '')));`
          : `INSERT INTO ${t} (${c}) VALUES (UUID());`,
        "",
        comment(["Oracle compatibility: SYS_GUID() also exists and returns a 32 digit hex value."]),
        comment(["Sample version 4 UUIDs made in your browser:", ...samples]),
      );
      return sqlOut(text, "mariadb-uuid", d, { storage });
    },
  }),
};
