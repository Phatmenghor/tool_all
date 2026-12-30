import { expect, it } from "vitest";
import { UUID_ENGINES } from "..";
import { TextOut } from "../../shared/report";

const refs: [string, string, RegExp, string?][] = [
  ["uuid-reference", "UUID definition", /128-bit.*8-4-4-4-12/, "123e4567-e89b-12d3-a456-426614174000"],
  ["uuid-rfc-9562-reference", "RFC 9562 status", /2024.*obsoletes RFC 4122/],
  ["uuid-versions-comparison", "Input data", /v7: Unix ms time/],
  ["uuid-namespace-reference", "DNS namespace", /domain names/, "6ba7b810-9dad-11d1-80b4-00c04fd430c8"],
  ["guid-reference", "Record layout", /Data1 \(32-bit\), Data2 \(16-bit\), Data3 \(16-bit\) and Data4 \(8 bytes\)/],
  ["ulid-reference", "Structure", /48-bit millisecond Unix timestamp followed by 80 random bits/],
  ["nano-id-reference", "Default length", /21 characters.*126 bits/],
  ["snowflake-id-reference", "Twitter epoch", /2010-11-04T01:42:54\.657Z/, String(Date.parse("2010-11-04T01:42:54.657Z"))],
  ["sonyflake-id-reference", "Time unit", /units of 10 milliseconds/],
  ["ksuid-reference", "Timestamp epoch", /2014-05-13T16:53:20Z/, String(Date.parse("2014-05-13T16:53:20Z") / 1000)],
  ["cuid-and-cuid2-reference", "CUID v1 layout", /base36 timestamp.*25 characters/],
  ["xid-reference", "Text form", /20 characters in base32hex lowercase/, "9m4e2mr0ui3e8a215n4g"],
  ["typeid-reference", "Prefix rules", /at most 63 characters.*lowercase/i],
  ["tsid-reference", "Default epoch", /2020-01-01T00:00:00Z/],
  ["mongodb-objectid-reference", "Timestamp", /first 4 bytes.*big-endian/, "507f1f77 = 2012-10-17T21:13:27Z"],
  ["distributed-id-reference", "Unique by construction", /distinct/],
  ["sequential-id-reference", "Gaps are normal", /rolled-back transactions/i],
  ["random-id-reference", "Entropy and length", /64-symbol alphabet give 126 bits/, "21 x 6 = 126"],
  ["time-sortable-id-reference", "UUID versions 6 and 7", /version 7 uses a Unix millisecond timestamp/i],
  ["database-primary-key-reference", "Unique constraint", /PRIMARY KEY or UNIQUE/],
  ["uuid-vs-auto-increment", "Size", /4 bytes \(INT\).*8 bytes \(BIGINT\).*16 bytes binary/],
  ["uuid-vs-ulid", "Size", /128 bits.*36 characters for a UUID and 26 for a ULID/],
  ["uuid-vs-nano-id", "Length", /UUID text is 36 characters.*Nano ID is 21/],
  ["uuid-vs-snowflake", "Size", /Snowflake IDs are 64 bits.*UUIDs are 128 bits/],
  ["uuid-v4-vs-uuid-v7", "Content", /122 random bits.*48-bit Unix millisecond timestamp.*74/],
  ["unique-id-generation-best-practices", "Always keep a unique constraint", /declare a unique key in the database/i],
];
for (const [slug, term, description, example] of refs) {
  it(`[${slug}] returns the expected fact when searching by term`, async () => {
    const result = await UUID_ENGINES[slug]({ text: "", options: { search: term.toUpperCase(), locale: "en" } });
    expect(result).toMatchObject({
      locale: "en",
      matches: expect.arrayContaining([
        expect.objectContaining({ term, description: expect.stringMatching(description), ...(example ? { example } : {}) }),
      ]),
    });
    const missing = await UUID_ENGINES[slug]({ text: "", options: { search: `unmatched-unit-sample:${slug}`, locale: "kh" } });
    expect(missing).toMatchObject({ locale: "kh", matchCount: 0, matches: [] });
  });
}
it("[id-collision-probability-reference] outputs the one-million-draw birthday estimate", async () => {
  const n = 1_000_000;
  const p = -Math.expm1((-n * (n - 1)) / 2 ** 65);
  const result = await UUID_ENGINES["id-collision-probability-reference"]({ text: "", options: { search: "1e6 values, 64 bits" } });
  expect(result).toMatchObject({
    matchCount: 1,
    matches: [expect.objectContaining({ term: "1e6 values, 64 bits", description: expect.stringContaining(p.toExponential(2)) })],
  });
});
it("[id-entropy-reference] gives the exact bits per hexadecimal character", async () => {
  const result = await UUID_ENGINES["id-entropy-reference"]({ text: "", options: { search: "hex" } });
  expect(result).toMatchObject({
    matches: expect.arrayContaining([
      expect.objectContaining({
        term: "Hexadecimal",
        description: expect.stringContaining("16 symbols (0-9 a-f), 4.000 bits per character"),
      }),
    ]),
  });
});
it("[check-digit-algorithms-reference] includes the standard Luhn worked example", async () => {
  const result = await UUID_ENGINES["check-digit-algorithms-reference"]({ text: "", options: { search: "79927398713" } });
  expect(result).toMatchObject({
    matches: [expect.objectContaining({ term: expect.stringMatching(/Luhn/), example: expect.stringContaining("79927398713") })],
  });
});

const ddl: [string, Record<string, unknown>, string[]][] = [
  [
    "postgresql-uuid-generator",
    { tableName: "records", columnName: "trace_id", kind: "uuidv7" },
    ['"trace_id" UUID DEFAULT uuidv7() PRIMARY KEY', 'INSERT INTO "records" DEFAULT VALUES RETURNING "trace_id";'],
  ],
  [
    "mysql-uuid-generator",
    { tableName: "study", columnName: "ref", storage: "binary16", swap: false },
    ["`ref` BINARY(16) NOT NULL DEFAULT (UUID_TO_BIN(UUID())) PRIMARY KEY", "SELECT BIN_TO_UUID(`ref`) AS `ref` FROM `study`;"],
  ],
  [
    "mariadb-uuid-generator",
    { tableName: "stage", columnName: "id", storage: "binary16" },
    ["`id` BINARY(16) NOT NULL DEFAULT (UNHEX(REPLACE(UUID(), '-', ''))) PRIMARY KEY"],
  ],
  [
    "oracle-sys-guid-generator",
    { tableName: "samples", columnName: "public_id", uuid: "00112233-4455-4677-8899-aabbccddeeff" },
    ['"public_id" RAW(16) DEFAULT SYS_GUID() NOT NULL PRIMARY KEY', "00112233445546778899AABBCCDDEEFF"],
  ],
  [
    "oracle-sequence-generator",
    { name: "track", style: "sequence-only", startAt: 24, step: 2, cache: 4 },
    ['CREATE SEQUENCE "track" START WITH 24 INCREMENT BY 2 CACHE 4 NOCYCLE;', 'SELECT "track".NEXTVAL FROM dual;'],
  ],
  [
    "sql-server-newid-generator",
    { tableName: "dbo.audit", columnName: "row_id", clustered: false },
    [
      "[row_id] UNIQUEIDENTIFIER NOT NULL DEFAULT NEWID() PRIMARY KEY NONCLUSTERED",
      "INSERT INTO [dbo].[audit] OUTPUT inserted.[row_id] DEFAULT VALUES;",
    ],
  ],
  [
    "sql-server-newsequentialid-reference",
    { tableName: "dbo.trace", columnName: "event_id" },
    [
      "[event_id] UNIQUEIDENTIFIER NOT NULL DEFAULT NEWSEQUENTIALID() PRIMARY KEY CLUSTERED",
      "INSERT INTO [dbo].[trace] OUTPUT inserted.[event_id] DEFAULT VALUES;",
    ],
  ],
];
for (const [slug, options, expected] of ddl) {
  it(`[${slug}] generates the expected dialect clauses and identifiers`, async () => {
    const result = await UUID_ENGINES[slug]({ text: "", options });
    expect(result).toBeInstanceOf(TextOut);
    for (const sql of expected) expect((result as TextOut).text).toContain(sql);
  });
}
