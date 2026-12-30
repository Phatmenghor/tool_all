import { execFileSync } from "node:child_process";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "sql-tools";
const sql = (slug: string, source = "", options: Record<string, unknown> = {}) =>
  run(category, slug, { source, dialect: "sqlite", ...options });
const sqlite = (input: string) =>
  execFileSync("sqlite3", ["-batch", "-bail", "-json", ":memory:"], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });

const slowQuery = "SELECT * FROM stock WHERE label LIKE '%bolt';";
const findings = [
  { code: "SELECT_STAR", severity: "warning" },
  { code: "LEADING_WILDCARD_LIKE", severity: "warning" },
];
for (const [slug, expected] of [
  ["sql-query-optimization-analyzer", { valid: true, findingCount: 2 }],
  ["sql-query-anti-pattern-detector", { passed: false, antiPatternCount: 2 }],
  ["sql-slow-query-analyzer", { statementCount: 1, observedDurationMs: 320 }],
] as const) {
  kat(category, slug, "Hand-identified wildcard projection and leading-wildcard predicate", async () => {
    expect(await sql(slug, slowQuery, { observedDurationMs: 320 })).toMatchObject({ ...expected, findings });
  });
}

kat(category, "sql-index-recommendation-tool", "SQLite query planner uses the generated covering index", async () => {
  const query = "SELECT label FROM stock WHERE sku = 7 ORDER BY label";
  const result = await sql("sql-index-recommendation-tool", query);
  expect(result).toMatchObject({ primaryTable: "stock", whereColumns: ["sku"], joinColumns: [], orderColumns: ["label"] });
  const plan = sqlite(`CREATE TABLE stock(sku INTEGER,label TEXT); ${result.suggestedIndexSql}\nEXPLAIN QUERY PLAN ${query};`);
  expect(plan).toMatch(/USING COVERING INDEX idx_stock_sku_label \(sku=\?\)/);
  expect(plan).not.toContain("TEMP B-TREE");
});

kat(category, "sql-execution-plan-analyzer", "Hand-decoded PostgreSQL plan tree and 20x estimate error", async () => {
  const plan = JSON.stringify([
    {
      Plan: {
        "Node Type": "Limit",
        "Plan Rows": 3,
        "Actual Rows": 3,
        Plans: [
          {
            "Node Type": "Seq Scan",
            "Relation Name": "stock",
            "Startup Cost": 0,
            "Total Cost": 22.5,
            "Plan Rows": 40,
            "Actual Rows": 2,
            "Actual Loops": 1,
          },
        ],
      },
      "Execution Time": 4.2,
    },
  ]);
  expect(await sql("sql-execution-plan-analyzer", plan)).toMatchObject({
    engine: "PostgreSQL",
    format: "JSON",
    nodeCount: 2,
    executionTimeMs: 4.2,
    nodes: [
      { nodeType: "Limit", planRows: 3, actualRows: 3, warnings: [] },
      {
        nodeType: "Seq Scan",
        relation: "stock",
        planRows: 40,
        actualRows: 2,
        loops: 1,
        totalCost: 22.5,
        warnings: [expect.stringContaining("(20.0x off)")],
      },
    ],
  });
});

kat(category, "sql-server-execution-plan-analyzer", "Hand-decoded Showplan XML operator and estimates", async () => {
  const plan =
    '<ShowPlanXML><RelOp LogicalOp="Index Seek" PhysicalOp="Index Seek" EstimateRows="7" EstimatedTotalSubtreeCost="0.125"></RelOp></ShowPlanXML>';
  expect(await sql("sql-server-execution-plan-analyzer", plan)).toMatchObject({
    engine: "SQL Server",
    format: "SHOWPLAN_XML",
    operatorCount: 1,
    warnings: [],
    operators: [{ logicalOp: "Index Seek", physicalOp: "Index Seek", estimateRows: 7, estimateSubtreeCost: 0.125 }],
  });
});

kat(category, "sql-join-analyzer", "Hand-labeled joins and line positions", async () => {
  expect(await sql("sql-join-analyzer", "SELECT a.id FROM a\nLEFT OUTER JOIN b USING (id)\nCROSS JOIN c;")).toMatchObject({
    joinCount: 2,
    joins: [
      { type: "LEFT OUTER", table: "b", hasOnOrUsing: true, line: 2 },
      { type: "CROSS", table: "c", line: 3 },
    ],
    warnings: [expect.stringContaining('Join with "c" (line 3)')],
  });
});

kat(category, "sql-subquery-analyzer", "Hand-labeled derived table and EXISTS subqueries", async () => {
  expect(await sql("sql-subquery-analyzer", "SELECT x.id\nFROM (SELECT id FROM a) AS x\nWHERE EXISTS (SELECT 1 FROM b);")).toMatchObject({
    subqueryCount: 2,
    subqueries: [
      { index: 1, line: 2, context: "Derived table" },
      { index: 2, line: 3, context: "EXISTS subquery" },
    ],
  });
});

kat(category, "sql-n-plus-1-query-pattern-analyzer", "Hand-grouped query log with varying values", async () => {
  const source = [
    "SELECT id FROM stock;",
    "SELECT label FROM stock WHERE id=2;",
    "SELECT label FROM stock WHERE id=7;",
    "SELECT label FROM stock WHERE id=9;",
  ].join("\n");
  expect(await sql("sql-n-plus-1-query-pattern-analyzer", source)).toMatchObject({
    totalQueriesParsed: 4,
    uniqueFingerprints: 2,
    nPlusOneSuspects: [{ fingerprint: "SELECT label FROM stock WHERE id=?;", count: 3, sample: "SELECT label FROM stock WHERE id=2;" }],
  });
});

kat(category, "sql-pagination-optimization-generator", "SQLite execution and hand-picked rows after a tied cursor", async () => {
  const output = await sql("sql-pagination-optimization-generator", "", { sortColumn: "stamp", pageSize: 2 });
  const result = sqlite(`.parameter init
.parameter set :last_sort_val 9
.parameter set :last_id 5
CREATE TABLE events(id INTEGER, stamp INTEGER);
INSERT INTO events VALUES (8,10),(6,9),(5,9),(4,9),(3,8),(2,7);
${output}`);
  expect(JSON.parse(result)).toEqual([
    { id: 4, stamp: 9 },
    { id: 3, stamp: 8 },
  ]);
});

kat(category, "sql-index-usage-analyzer", "Hand-compared index prefixes and primary key", async () => {
  const source = `CREATE TABLE stock(id INTEGER PRIMARY KEY, sku TEXT, label TEXT);
    CREATE INDEX a ON stock(sku); CREATE INDEX b ON stock(sku,label); CREATE INDEX c ON stock(id);`;
  expect(await sql("sql-index-usage-analyzer", source)).toMatchObject({
    tablesAnalyzed: 1,
    indexesAnalyzed: 3,
    redundantFindings: [
      { table: "stock", index: "a" },
      { table: "stock", index: "c" },
    ],
  });
});

kat(category, "sql-table-size-calculator", "Hand-computed alignment and binary unit conversion", async () => {
  // 17 + 16 overhead rounds to 40 bytes; at 50% fill the heap takes 80 MiB.
  expect(
    await sql("sql-table-size-calculator", "", {
      rowCount: 1_048_576,
      avgRowPayloadBytes: 17,
      indexCount: 2,
      fillFactorPercent: 50,
    }),
  ).toMatchObject({ effectiveRowBytes: 40, estimatedHeapMB: 80, estimatedIndexesMB: 72, estimatedTotalMB: 152, estimatedTotalGB: 0.148 });
});

kat(category, "sql-storage-estimator", "Hand-computed compound growth and backup capacity", async () => {
  expect(
    await sql("sql-storage-estimator", "", {
      currentSizeGb: 100,
      monthlyGrowthPercent: 10,
      horizonMonths: 2,
      walAndBackupFactor: 1.5,
    }),
  ).toMatchObject({ projectedDataGb: 121, recommendedProvisionedGb: 181.5 });
});

kat(category, "sql-partition-recommendation-tool", "Hand-applied size and row threshold with no retention", async () => {
  const options = { tableSizeGb: 49.9, rowCount: 99_999_999, accessPattern: "tenant_id", retentionDays: 0 };
  expect(await sql("sql-partition-recommendation-tool", "", options)).toMatchObject({ recommended: false });
  expect(await sql("sql-partition-recommendation-tool", "", { ...options, tableSizeGb: 50 })).toMatchObject({
    recommended: true,
    strategy: "LIST or HASH on tenant_id",
  });
});

kat(category, "sql-connection-pool-calculator", "Hand-computed allocation with an uneven division", async () => {
  expect(
    await sql("sql-connection-pool-calculator", "", {
      dbCpuCores: 8,
      effectiveDiskSpindles: 1,
      appInstances: 3,
      reservedAdminConnections: 5,
    }),
  ).toMatchObject({ recommendedTotalActiveConnections: 17, perAppInstancePoolSize: 5, suggestedDbMaxConnections: 20 });
});

kat(category, "sql-lock-analyzer", "Hand-labeled granted and waiting PostgreSQL locks", async () => {
  expect(
    await sql("sql-lock-analyzer", "pid | mode | granted\n42 | RowExclusiveLock | true\n43 | AccessExclusiveLock | false"),
  ).toMatchObject({
    linesAnalyzed: 3,
    lockEntriesFound: 2,
    blockingOrWaitingCount: 1,
    entries: [
      { line: 2, lockMode: "RowExclusiveLock", granted: true },
      { line: 3, lockMode: "AccessExclusiveLock", granted: false },
    ],
  });
});

kat(category, "sql-deadlock-analyzer", "Hand-traced two-process wait cycle", async () => {
  expect(
    await sql(
      "sql-deadlock-analyzer",
      [
        "ERROR: deadlock detected",
        "Process 21 waits for ShareLock on transaction 6; blocked by process 34.",
        "Process 34 waits for ShareLock on transaction 5; blocked by process 21.",
        "Process 21: UPDATE stock SET qty=7 WHERE id=2;",
        "Process 34: UPDATE stock SET qty=4 WHERE id=1;",
      ].join("\n"),
    ),
  ).toMatchObject({
    detectedEngine: "PostgreSQL",
    participantCount: 2,
    participants: ["PID 21", "PID 34"],
    lockModesObserved: ["ShareLock"],
    statementsInvolved: ["Process 21: UPDATE stock SET qty=7 WHERE id=2;", "Process 34: UPDATE stock SET qty=4 WHERE id=1;"],
  });
});
