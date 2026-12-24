/* Database ID tools, part 3: Oracle, SQL Server and SQLite generators. */
import { quoteLiteral } from "../../sql/core/dialects";
import type { SqlDialect } from "../../sql/core/types";
import { toHex } from "../core/bytes";
import { formatUuid, parseUuid } from "../core/uuid";
import type { IdTool } from "../core/spec";
import {
  SQLITE_UUID4,
  boolOpt,
  choiceOpt,
  col,
  columnOpt,
  comment,
  createSequence,
  createTable,
  createdAtColumn,
  join,
  qual,
  sampleCountOpt,
  sampleUuids,
  seqClauses,
  seqOf,
  seqOptions,
  sqlOut,
  sqlTool,
  tableOpt,
  tbl,
} from "./database-sql";

const ORACLE_CASE = comment(["Names are quoted, so Oracle keeps their exact case: quote them the same way in later statements."]);
const HEX_DASH = "'(.{8})(.{4})(.{4})(.{4})(.{12})', '\\1-\\2-\\3-\\4-\\5'";

export const vendorTools: Record<string, IdTool> = {
  "oracle-sys-guid-generator": sqlTool({
    nameKh: "ឧបករណ៍បង្កើត SYS_GUID សម្រាប់ Oracle",
    overview: [
      "Writes an Oracle RAW(16) column with DEFAULT SYS_GUID() and the conversions between the raw value and the dashed UUID text.",
      "សរសេរជួរឈរ RAW(16) របស់ Oracle ជាមួយ DEFAULT SYS_GUID() និងការបម្លែងរវាងតម្លៃ raw និងអត្ថបទ UUID ដែលមានសញ្ញាដក។",
    ],
    use: [
      "you need globally unique keys in Oracle without a sequence, or you exchange Oracle RAW keys with systems that use UUID text.",
      "អ្នកត្រូវការគន្លឹះមិនស្ទួនជាសកលក្នុង Oracle ដោយគ្មាន sequence ឬផ្លាស់ប្តូរគន្លឹះ RAW របស់ Oracle ជាមួយប្រព័ន្ធដែលប្រើអត្ថបទ UUID។",
    ],
    limit: [
      "SYS_GUID() is not an RFC 9562 UUID: it has no version or variant bits and its byte layout depends on the platform, so the dashed form is only a display convention.",
      "SYS_GUID() មិនមែនជា UUID តាម RFC 9562 ទេ៖ វាគ្មានប៊ីតកំណែ ឬ variant ហើយប្លង់បៃអាស្រ័យលើវេទិកា ដូច្នេះទម្រង់មានសញ្ញាដកគ្រាន់តែជាទម្លាប់បង្ហាញ។",
    ],
    options: [
      tableOpt("users"),
      columnOpt(),
      {
        name: "uuid",
        type: "text",
        default: "",
        desc: ["UUID text to convert to RAW; empty makes a sample.", "អត្ថបទ UUID ដែលត្រូវបម្លែងទៅ RAW ទទេបង្កើតគំរូ។"],
      },
    ],
    samples: [{ tableName: "users" }, { tableName: "hr.employees", columnName: "guid", uuid: "123e4567-e89b-42d3-a456-426614174000" }],
    related: ["oracle-sequence-generator", "database-primary-key-generator", "uuid-to-sql-binary"],
    refs: ["oracle"],
    volatile: true,
    run: (o) => {
      const d: SqlDialect = "oracle";
      const t = tbl(o, d, "tableName", "users");
      const c = col(o, d);
      const bytes = o.str("uuid", "") ? parseUuid(o.str("uuid", "") as string).bytes : sampleUuids(1, "v4")[0];
      const hex = toHex(bytes).toUpperCase();
      const text = join(
        ORACLE_CASE,
        createTable(t, [`${c} RAW(16) DEFAULT SYS_GUID() NOT NULL PRIMARY KEY`, createdAtColumn(d)]),
        "",
        "SELECT SYS_GUID() FROM dual;",
        `INSERT INTO ${t} (${c}) VALUES (HEXTORAW('${hex}'));`,
        "",
        comment(["RAW to dashed lower case text (display only):"]),
        `SELECT LOWER(REGEXP_REPLACE(RAWTOHEX(${c}), ${HEX_DASH})) AS ${c} FROM ${t};`,
        comment(["Dashed text to RAW:"]),
        `SELECT HEXTORAW(REPLACE(${quoteLiteral(formatUuid(bytes), d)}, '-', '')) FROM dual;`,
      );
      return sqlOut(text, "oracle-sys-guid", d);
    },
  }),
  "oracle-sequence-generator": sqlTool({
    nameKh: "ឧបករណ៍បង្កើត Sequence សម្រាប់ Oracle",
    overview: [
      "Writes an Oracle sequence with NEXTVAL, as a DEFAULT seq.NEXTVAL column (12c or newer) or as an identity column, with cache and cycle options.",
      "សរសេរ sequence របស់ Oracle ជាមួយ NEXTVAL ជាជួរឈរ DEFAULT seq.NEXTVAL (12c ឬថ្មីជាង) ឬជាជួរឈរ identity ជាមួយជម្រើស cache និង cycle។",
    ],
    use: [
      "you number rows in Oracle and choose between a shared sequence and an identity column.",
      "អ្នកដាក់លេខជួរដេកក្នុង Oracle ហើយជ្រើសរើសរវាង sequence ចែករំលែក និងជួរឈរ identity។",
    ],
    limit: [
      "Sequence numbers are not gap-free and not rolled back. Oracle accepts CACHE only from 2, so a cache of 1 is written as NOCACHE.",
      "លេខ sequence មិនគ្មានគម្លាត ហើយមិនត្រូវបានត្រឡប់ក្រោយទេ។ Oracle ទទួល CACHE តែចាប់ពី 2 ដូច្នេះ cache 1 ត្រូវបានសរសេរជា NOCACHE។",
    ],
    options: [
      {
        name: "name",
        type: "text",
        default: "order_seq",
        required: true,
        desc: ["Sequence name (quoted for the chosen dialect).", "ឈ្មោះ sequence (ដាក់សញ្ញាសម្រង់តាម dialect)។"],
      },
      tableOpt(),
      columnOpt(),
      choiceOpt("style", ["sequence-only", "default-nextval", "identity"], "default-nextval", [
        "Plain sequence, a DEFAULT seq.NEXTVAL column or an identity column.",
        "sequence ធម្មតា ជួរឈរ DEFAULT seq.NEXTVAL ឬជួរឈរ identity។",
      ]),
      ...seqOptions,
    ],
    samples: [
      { name: "order_seq", tableName: "orders", style: "default-nextval", cache: 20 },
      { name: "ticket_seq", tableName: "tickets", style: "identity", startAt: 1000, step: 1 },
    ],
    related: ["database-sequence-generator", "oracle-sys-guid-generator", "database-primary-key-generator"],
    refs: ["oracle"],
    run: (o) => {
      const d: SqlDialect = "oracle";
      const style = o.choice("style", ["sequence-only", "default-nextval", "identity"] as const, "default-nextval");
      const s = seqOf(o);
      const q = qual(o, d, "name", "order_seq");
      const t = tbl(o, d);
      const c = col(o, d);
      const nextval = `SELECT ${q}.NEXTVAL FROM dual;`;
      const text =
        style === "identity"
          ? join(
              ORACLE_CASE,
              createTable(t, [`${c} NUMBER(19) GENERATED ALWAYS AS IDENTITY (${seqClauses(d, s)}) PRIMARY KEY`]),
              `INSERT INTO ${t} (${c}) VALUES (DEFAULT);`,
            )
          : join(
              ORACLE_CASE,
              createSequence(d, q, s),
              style === "sequence-only"
                ? nextval
                : join(
                    createTable(t, [`${c} NUMBER(19) DEFAULT ${q}.NEXTVAL NOT NULL PRIMARY KEY`]),
                    `INSERT INTO ${t} (${c}) VALUES (DEFAULT);`,
                    "",
                    nextval,
                  ),
            );
      return sqlOut(text, "oracle-sequence", d, { style });
    },
  }),
  "sql-server-newid-generator": sqlTool({
    nameKh: "ឧបករណ៍បង្កើត NEWID សម្រាប់ SQL Server",
    overview: [
      "Writes a SQL Server uniqueidentifier column with DEFAULT NEWID(), the choice between a clustered and a nonclustered primary key, and text conversions.",
      "សរសេរជួរឈរ uniqueidentifier របស់ SQL Server ជាមួយ DEFAULT NEWID() ជម្រើសរវាង primary key clustered និង nonclustered និងការបម្លែងអត្ថបទ។",
    ],
    use: [
      "you need random GUID keys in SQL Server, for example for replication or keys created on clients.",
      "អ្នកត្រូវការគន្លឹះ GUID ចៃដន្យក្នុង SQL Server ឧទាហរណ៍សម្រាប់ replication ឬគន្លឹះដែលបង្កើតលើអតិថិជន។",
    ],
    limit: [
      "NEWID() is random, so a clustered GUID key fragments the table and its indexes; the default here is a nonclustered key. Sample values are made in your browser.",
      "NEWID() ចៃដន្យ ដូច្នេះគន្លឹះ GUID clustered បំបែកតារាង និង index របស់វា លំនាំដើមនៅទីនេះគឺគន្លឹះ nonclustered។ តម្លៃគំរូត្រូវបានបង្កើតក្នុងកម្មវិធីរុករករបស់អ្នក។",
    ],
    options: [
      tableOpt("users"),
      columnOpt(),
      boolOpt("clustered", false, [
        "Make the primary key clustered (random GUIDs then fragment the table).",
        "ធ្វើឱ្យ primary key ជា clustered (GUID ចៃដន្យនឹងបំបែកតារាង)។",
      ]),
      sampleCountOpt(),
    ],
    samples: [
      { tableName: "users", clustered: false },
      { tableName: "dbo.devices", columnName: "device_guid", clustered: true, count: 2 },
    ],
    related: ["sql-server-newsequentialid-reference", "database-primary-key-generator", "guid-generator"],
    refs: ["sqlserver"],
    volatile: true,
    run: (o) => {
      const d: SqlDialect = "sqlserver";
      const t = tbl(o, d, "tableName", "users");
      const c = col(o, d);
      const clustered = o.bool("clustered", false);
      const samples = sampleUuids(o.int("count", 3, 1, 100), "v4").map((u) => formatUuid(u, { upper: true }));
      const text = join(
        clustered &&
          comment(["A clustered key on NEWID() splits pages on almost every insert: consider NEWSEQUENTIALID() or a BIGINT key."]),
        createTable(t, [
          `${c} UNIQUEIDENTIFIER NOT NULL DEFAULT NEWID() PRIMARY KEY ${clustered ? "CLUSTERED" : "NONCLUSTERED"}`,
          createdAtColumn(d),
        ]),
        "",
        "SELECT NEWID();",
        `INSERT INTO ${t} (${c}) OUTPUT inserted.${c} DEFAULT VALUES;`,
        `SELECT LOWER(CONVERT(CHAR(36), ${c})) AS ${c} FROM ${t};  -- SQL Server prints GUIDs in upper case`,
        "",
        comment(["Sample values made in your browser:", ...samples]),
      );
      return sqlOut(text, "sql-server-newid", d, { clustered });
    },
  }),
  "sql-server-newsequentialid-reference": sqlTool({
    nameKh: "ឯកសារយោង NEWSEQUENTIALID សម្រាប់ SQL Server",
    overview: [
      "Explains NEWSEQUENTIALID() and gives the table definition and the statements that work around its one big rule: it may only be used as a column DEFAULT.",
      "ពន្យល់ NEWSEQUENTIALID() ហើយផ្តល់និយមន័យតារាង និងសេចក្តីថ្លែងដែលជៀសវាងច្បាប់ធំរបស់វា៖ វាអាចប្រើបានតែជា DEFAULT របស់ជួរឈរប៉ុណ្ណោះ។",
    ],
    use: [
      "you want GUID keys that grow, to keep clustered index inserts at the end of the index.",
      "អ្នកចង់បានគន្លឹះ GUID ដែលកើនឡើង ដើម្បីរក្សាការបញ្ចូល clustered index នៅចុង index។",
    ],
    limit: [
      "Values are sequential only for one machine and can start again from a lower range after Windows restarts, though they stay unique. The next value is predictable, so do not use it as a secret.",
      "តម្លៃតាមលំដាប់តែសម្រាប់ម៉ាស៊ីនមួយ ហើយអាចចាប់ផ្តើមម្តងទៀតពីជួរទាបជាងបន្ទាប់ពី Windows ចាប់ផ្តើមឡើងវិញ ទោះបីជានៅតែមិនស្ទួន។ តម្លៃបន្ទាប់អាចទាយបាន ដូច្នេះកុំប្រើជាសម្ងាត់។",
    ],
    options: [tableOpt("users"), columnOpt()],
    samples: [{ tableName: "users" }, { tableName: "dbo.audit_log", columnName: "entry_guid" }],
    related: ["sql-server-newid-generator", "database-primary-key-generator", "uuid-v4-vs-uuid-v7"],
    refs: ["sqlserver"],
    run: (o) => {
      const d: SqlDialect = "sqlserver";
      const t = tbl(o, d, "tableName", "users");
      const c = col(o, d);
      const text = join(
        comment([
          "NEWSEQUENTIALID() can only be used in a DEFAULT constraint of a uniqueidentifier column.",
          "SELECT NEWSEQUENTIALID() fails: read the value back with OUTPUT or from a table variable.",
          "SQL Server compares uniqueidentifier by bytes 10-15 first, then 8-9, 6-7, 4-5 and 0-3: the generated values grow in that order.",
          "After a Windows restart the sequence can start again from a lower range; values stay unique but not globally ordered.",
        ]),
        createTable(t, [`${c} UNIQUEIDENTIFIER NOT NULL DEFAULT NEWSEQUENTIALID() PRIMARY KEY CLUSTERED`]),
        "",
        comment(["Get the generated value:"]),
        `INSERT INTO ${t} OUTPUT inserted.${c} DEFAULT VALUES;`,
        "",
        comment(["Generate values without a table:"]),
        `DECLARE @ids TABLE (${c} UNIQUEIDENTIFIER NOT NULL DEFAULT NEWSEQUENTIALID());`,
        "INSERT INTO @ids OUTPUT inserted.* DEFAULT VALUES;",
      );
      return sqlOut(text, "sql-server-newsequentialid", d);
    },
  }),
  "sqlite-id-generator": sqlTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ SQLite",
    overview: [
      "Writes SQLite key columns: the rowid alias INTEGER PRIMARY KEY, AUTOINCREMENT, a version 4 UUID text default built from randomblob, or a random 128 bit hex default.",
      "សរសេរជួរឈរគន្លឹះ SQLite៖ rowid alias INTEGER PRIMARY KEY, AUTOINCREMENT, លំនាំដើមអត្ថបទ UUID កំណែ 4 ដែលបង្កើតពី randomblob ឬលំនាំដើម hex ចៃដន្យ ១២៨ ប៊ីត។",
    ],
    use: [
      "you design a local or embedded SQLite schema and need the right key type and default.",
      "អ្នករចនាគ្រោងការណ៍ SQLite ក្នុងម៉ាស៊ីន ឬ embedded ហើយត្រូវការប្រភេទគន្លឹះ និងលំនាំដើមត្រឹមត្រូវ។",
    ],
    limit: [
      "rowid values can be reused after the last row is deleted unless you use AUTOINCREMENT. The random 128 bit hex is not an RFC 9562 UUID.",
      "តម្លៃ rowid អាចត្រូវបានប្រើឡើងវិញបន្ទាប់ពីលុបជួរដេកចុងក្រោយ លុះត្រាតែប្រើ AUTOINCREMENT។ hex ចៃដន្យ ១២៨ ប៊ីត មិនមែនជា UUID តាម RFC 9562 ទេ។",
    ],
    options: [
      tableOpt("notes"),
      columnOpt(),
      choiceOpt("style", ["rowid", "autoincrement", "uuid-text", "hex-random-128"], "rowid", [
        "Key style: rowid alias, AUTOINCREMENT, UUID v4 text or random hex.",
        "ប្រភេទគន្លឹះ៖ rowid alias, AUTOINCREMENT, អត្ថបទ UUID v4 ឬ hex ចៃដន្យ។",
      ]),
    ],
    samples: [
      { tableName: "notes", style: "rowid" },
      { tableName: "files", columnName: "file_id", style: "uuid-text" },
    ],
    related: ["database-primary-key-generator", "database-id-migration-generator", "uuid-v4-generator"],
    refs: ["sqlite"],
    run: (o) => {
      const d: SqlDialect = "sqlite";
      const style = o.choice("style", ["rowid", "autoincrement", "uuid-text", "hex-random-128"] as const, "rowid");
      const t = tbl(o, d, "tableName", "notes");
      const c = col(o, d);
      const def = {
        rowid: "INTEGER PRIMARY KEY",
        autoincrement: "INTEGER PRIMARY KEY AUTOINCREMENT",
        "uuid-text": `TEXT NOT NULL DEFAULT (${SQLITE_UUID4}) PRIMARY KEY`,
        "hex-random-128": "TEXT NOT NULL DEFAULT (lower(hex(randomblob(16)))) PRIMARY KEY",
      }[style];
      const notes = {
        rowid: ["INTEGER PRIMARY KEY is an alias of the rowid: values are 64 bit, and may be reused after the highest row is deleted."],
        autoincrement: ["AUTOINCREMENT never reuses a value (it keeps the highest number in sqlite_sequence) at a small cost per insert."],
        "uuid-text": [
          "Version 4 UUID text from randomblob(); consider WITHOUT ROWID for text keys.",
          "Needs SQLite 3.8.3+ for expression defaults.",
        ],
        "hex-random-128": ["32 random hex digits (128 bits) from randomblob(16); it carries no UUID version or variant bits."],
      }[style];
      const text = join(
        comment(notes),
        createTable(t, [`${c} ${def}`, createdAtColumn(d)]),
        "",
        `INSERT INTO ${t} DEFAULT VALUES;`,
        style === "rowid" || style === "autoincrement" ? "SELECT last_insert_rowid();" : `SELECT ${c} FROM ${t};`,
      );
      return sqlOut(text, "sqlite-id", d, { style });
    },
  }),
};
