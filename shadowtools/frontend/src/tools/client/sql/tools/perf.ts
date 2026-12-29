/* Group 9: Performance & Optimization engines (20 tools) — honest static analysis, real plan parsers, documented formulas. */
import { ClientToolError } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { formatPagination, quoteIdent, quoteQualified } from "../core/dialects";
import { significantTokens, splitSqlStatements, tokenizeSql } from "../core/lexer";
import { extractReferences, parseSqlScript } from "../core/parser";
import { parseSchemaDdl } from "../core/schema";
import { dialectOpt, fromSqlForm, fromSqlText, getDialect, sqlText, type SqlTool } from "../core/spec";

interface PlanNodeSummary {
  nodeType: string;
  relation?: string;
  startupCost?: number;
  totalCost?: number;
  planRows?: number;
  actualRows?: number;
  actualTimeMs?: number;
  loops?: number;
  warnings: string[];
}

function walkPgPlanNode(node: Record<string, unknown>, out: PlanNodeSummary[]): void {
  const nodeType = String(node["Node Type"] ?? "Unknown");
  const relation = node["Relation Name"] ? String(node["Relation Name"]) : undefined;
  const planRows = typeof node["Plan Rows"] === "number" ? node["Plan Rows"] : undefined;
  const actualRows = typeof node["Actual Rows"] === "number" ? node["Actual Rows"] : undefined;
  const totalCost = typeof node["Total Cost"] === "number" ? node["Total Cost"] : undefined;
  const startupCost = typeof node["Startup Cost"] === "number" ? node["Startup Cost"] : undefined;
  const actualTimeMs = typeof node["Actual Total Time"] === "number" ? node["Actual Total Time"] : undefined;
  const loops = typeof node["Actual Loops"] === "number" ? node["Actual Loops"] : undefined;
  const warnings: string[] = [];

  if (nodeType === "Seq Scan" && (actualRows ?? planRows ?? 0) >= 1000) {
    warnings.push(`Sequential scan on ${relation ?? "table"} (${actualRows ?? planRows} rows) — verify index selectivity.`);
  }
  if (planRows !== undefined && actualRows !== undefined && planRows > 0) {
    const ratio = Math.max(actualRows / planRows, planRows / Math.max(1, actualRows));
    if (ratio >= 10)
      warnings.push(`Row estimate mismatch: planned ${planRows}, actual ${actualRows} (${ratio.toFixed(1)}x off) — consider ANALYZE.`);
  }
  if (node["Sort Space Type"] === "Disk") {
    warnings.push(`Sort spilled to disk (${String(node["Sort Space Used"] ?? "?")} kB) — review work_mem or add matching index.`);
  }
  if (node["Temp Written Blocks"] && Number(node["Temp Written Blocks"]) > 0) {
    warnings.push(`Temp disk spill detected (${String(node["Temp Written Blocks"])} blocks).`);
  }

  out.push({ nodeType, relation, startupCost, totalCost, planRows, actualRows, actualTimeMs, loops, warnings });
  if (Array.isArray(node.Plans)) {
    for (const child of node.Plans) {
      if (child && typeof child === "object") walkPgPlanNode(child as Record<string, unknown>, out);
    }
  }
}

function parsePgExplain(raw: string) {
  const trimmed = raw.trim();
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const rootObj = Array.isArray(parsed) ? (parsed[0] as Record<string, unknown>) : (parsed as Record<string, unknown>);
      const plan = (rootObj?.Plan ?? rootObj) as Record<string, unknown>;
      if (!plan || !plan["Node Type"]) throw new Error("missing Plan");
      const nodes: PlanNodeSummary[] = [];
      walkPgPlanNode(plan, nodes);
      return {
        engine: "PostgreSQL",
        format: "JSON",
        planningTimeMs: typeof rootObj["Planning Time"] === "number" ? rootObj["Planning Time"] : undefined,
        executionTimeMs: typeof rootObj["Execution Time"] === "number" ? rootObj["Execution Time"] : undefined,
        nodeCount: nodes.length,
        nodes,
        warnings: nodes.flatMap((n) => n.warnings),
      };
    } catch {
      throw new ClientToolError("INVALID_PLAN", runtimeT("sqlTools.errors.invalidExplainPlan", { engine: "PostgreSQL" }));
    }
  }

  // PostgreSQL TEXT EXPLAIN parser
  const lines = trimmed.split(/\r?\n/);
  const nodes: PlanNodeSummary[] = [];
  let planningTimeMs: number | undefined;
  let executionTimeMs: number | undefined;
  for (const line of lines) {
    const pt = /Planning Time:\s*([\d.]+)\s*ms/i.exec(line);
    if (pt) planningTimeMs = Number(pt[1]);
    const et = /Execution Time:\s*([\d.]+)\s*ms/i.exec(line);
    if (et) executionTimeMs = Number(et[1]);
    const nm =
      /(?:->\s*)?([A-Za-z ]{1,200}?)(?:\s+on\s+([A-Za-z0-9_."]+))?\s+\(cost=([\d.]+)\.\.([\d.]+)\s+rows=(\d+)\s+width=\d+\)(?:\s+\(actual time=[\d.]+\.\.([\d.]+)\s+rows=(\d+)\s+loops=(\d+)\))?/i.exec(
        line,
      );
    if (nm) {
      const nodeType = nm[1].trim();
      const relation = nm[2];
      const startupCost = Number(nm[3]);
      const totalCost = Number(nm[4]);
      const planRows = Number(nm[5]);
      const actualTimeMs = nm[6] ? Number(nm[6]) : undefined;
      const actualRows = nm[7] ? Number(nm[7]) : undefined;
      const loops = nm[8] ? Number(nm[8]) : undefined;
      const warnings: string[] = [];
      if (/Seq Scan/i.test(nodeType) && (actualRows ?? planRows) >= 1000) warnings.push(`Sequential scan on ${relation ?? "table"}.`);
      if (actualRows !== undefined && planRows > 0 && Math.max(actualRows / planRows, planRows / Math.max(1, actualRows)) >= 10) {
        warnings.push(`Estimate mismatch: planned ${planRows} vs actual ${actualRows}.`);
      }
      nodes.push({ nodeType, relation, startupCost, totalCost, planRows, actualRows, actualTimeMs, loops, warnings });
    }
  }
  if (nodes.length === 0)
    throw new ClientToolError("INVALID_PLAN", runtimeT("sqlTools.errors.invalidExplainPlan", { engine: "PostgreSQL" }));
  return {
    engine: "PostgreSQL",
    format: "TEXT",
    planningTimeMs,
    executionTimeMs,
    nodeCount: nodes.length,
    nodes,
    warnings: nodes.flatMap((n) => n.warnings),
  };
}

function parseMysqlExplain(raw: string) {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const tables: {
        table: string;
        accessType: string;
        key: string | null;
        rowsExamined: number;
        filtered?: number;
        warnings: string[];
      }[] = [];
      const visit = (x: unknown) => {
        if (!x || typeof x !== "object") return;
        if (Array.isArray(x)) {
          x.forEach(visit);
          return;
        }
        const rec = x as Record<string, unknown>;
        if (rec.table && typeof rec.table === "object") {
          const t = rec.table as Record<string, unknown>;
          const accessType = String(t.access_type ?? "unknown");
          const rowsExamined = Number(t.rows_examined_per_scan ?? t.rows ?? 0);
          const warnings: string[] = [];
          if (accessType === "ALL") warnings.push(`Full table scan (access_type=ALL) on ${String(t.table_name ?? "table")}.`);
          if (rec.using_filesort) warnings.push("Using filesort detected.");
          if (rec.using_temporary_table) warnings.push("Using temporary table detected.");
          tables.push({
            table: String(t.table_name ?? "unknown"),
            accessType,
            key: t.key ? String(t.key) : null,
            rowsExamined,
            filtered: typeof t.filtered === "string" || typeof t.filtered === "number" ? Number(t.filtered) : undefined,
            warnings,
          });
        }
        for (const v of Object.values(rec)) visit(v);
      };
      visit(obj);
      if (tables.length === 0) throw new Error("no tables");
      return { engine: "MySQL", format: "JSON", stepCount: tables.length, steps: tables, warnings: tables.flatMap((t) => t.warnings) };
    } catch {
      throw new ClientToolError("INVALID_PLAN", runtimeT("sqlTools.errors.invalidExplainPlan", { engine: "MySQL" }));
    }
  }
  // MySQL TREE or tabular EXPLAIN
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const steps = lines
    .filter((l) => /->|Table scan|Index lookup|Filter:|Sort:|Nested loop/i.test(l))
    .map((l) => {
      const costMatch = /cost=([\d.]+)/.exec(l);
      const rowsMatch = /rows=([\d.]+)/.exec(l);
      const warnings: string[] = [];
      if (/Table scan/i.test(l)) warnings.push("Full table scan step.");
      if (/Sort:/i.test(l)) warnings.push("In-memory/filesort operation.");
      return {
        step: l.trim(),
        cost: costMatch ? Number(costMatch[1]) : undefined,
        rows: rowsMatch ? Number(rowsMatch[1]) : undefined,
        warnings,
      };
    });
  if (steps.length === 0) throw new ClientToolError("INVALID_PLAN", runtimeT("sqlTools.errors.invalidExplainPlan", { engine: "MySQL" }));
  return { engine: "MySQL", format: "TREE", stepCount: steps.length, steps, warnings: steps.flatMap((s) => s.warnings) };
}

function parseOracleExplain(raw: string) {
  const lines = raw.split(/\r?\n/);
  const rows: { id: number; operation: string; objectName: string; rows?: number; cost?: number; warnings: string[] }[] = [];
  for (const line of lines) {
    const m = /^\|\s*\*?(\d+)\s*\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|\s*(\d*)\s*\|\s*\d*\s*\|\s*(\d*)/.exec(line.trim());
    if (m) {
      const op = m[2].trim();
      const obj = m[3].trim();
      const warnings: string[] = [];
      if (/TABLE ACCESS FULL/i.test(op)) warnings.push(`Full table scan on ${obj || "table"}.`);
      if (/CARTESIAN/i.test(op)) warnings.push("MERGE JOIN CARTESIAN detected — verify join predicates.");
      rows.push({
        id: Number(m[1]),
        operation: op,
        objectName: obj,
        rows: m[4] ? Number(m[4]) : undefined,
        cost: m[5] ? Number(m[5]) : undefined,
        warnings,
      });
    }
  }
  if (rows.length === 0)
    throw new ClientToolError("INVALID_PLAN", runtimeT("sqlTools.errors.invalidExplainPlan", { engine: "Oracle DBMS_XPLAN" }));
  return {
    engine: "Oracle",
    format: "DBMS_XPLAN",
    operationCount: rows.length,
    operations: rows,
    warnings: rows.flatMap((r) => r.warnings),
  };
}

function parseSqlServerExplain(raw: string) {
  const ops: { physicalOp: string; logicalOp: string; estimateRows?: number; estimateSubtreeCost?: number; warnings: string[] }[] = [];
  const relOpRegex = /<RelOp\b([^>]+)>/gi;
  let match: RegExpExecArray | null;
  while ((match = relOpRegex.exec(raw)) !== null) {
    const attrs = match[1];
    const get = (k: string) => new RegExp(`${k}="([^"]+)"`).exec(attrs)?.[1];
    const physicalOp = get("PhysicalOp") ?? "Unknown";
    const logicalOp = get("LogicalOp") ?? physicalOp;
    const estimateRows = get("EstimateRows") ? Number(get("EstimateRows")) : undefined;
    const estimateSubtreeCost = get("EstimatedTotalSubtreeCost") ? Number(get("EstimatedTotalSubtreeCost")) : undefined;
    const warnings: string[] = [];
    if (/Table Scan|Clustered Index Scan/i.test(physicalOp) && (estimateRows ?? 0) >= 1000) {
      warnings.push(`${physicalOp} scanning ~${estimateRows} rows.`);
    }
    if (/Key Lookup/i.test(physicalOp)) warnings.push("Key Lookup detected — consider a covering index (INCLUDE columns).");
    ops.push({ physicalOp, logicalOp, estimateRows, estimateSubtreeCost, warnings });
  }
  if (ops.length === 0) {
    // Fallback to SHOWPLAN_TEXT lines
    const textOps = raw
      .split(/\r?\n/)
      .filter((l) => /\|--/.test(l))
      .map((l) => {
        const op = l.replace(/^[^A-Za-z]+/, "").trim();
        return {
          physicalOp: op.split("(")[0].trim(),
          logicalOp: op,
          warnings: /Table Scan|Index Scan/i.test(op) ? [`Full scan detected: ${op.split("(")[0].trim()}`] : [],
        };
      });
    if (textOps.length === 0) {
      throw new ClientToolError("INVALID_PLAN", runtimeT("sqlTools.errors.invalidExplainPlan", { engine: "SQL Server Showplan" }));
    }
    return {
      engine: "SQL Server",
      format: "SHOWPLAN_TEXT",
      operatorCount: textOps.length,
      operators: textOps,
      warnings: textOps.flatMap((o) => o.warnings),
    };
  }
  return {
    engine: "SQL Server",
    format: "SHOWPLAN_XML",
    operatorCount: ops.length,
    operators: ops,
    warnings: ops.flatMap((o) => o.warnings),
  };
}

function detectStaticAntiPatterns(source: string, dialect: ReturnType<typeof getDialect>) {
  const sig = significantTokens(tokenizeSql(source, dialect));
  const findings: { code: string; severity: "warning" | "error" | "info"; message: string; recommendation: string }[] = [];
  const upper = source.toUpperCase();

  if (/\bSELECT\s+\*/.test(upper)) {
    findings.push({
      code: "SELECT_STAR",
      severity: "warning",
      message: "SELECT * fetches unnecessary columns and prevents index-only scans.",
      recommendation: "List only the required columns explicitly.",
    });
  }
  if (/\bLIKE\s+'%[^']*/.test(upper)) {
    findings.push({
      code: "LEADING_WILDCARD_LIKE",
      severity: "warning",
      message: "Leading wildcard LIKE '%...' cannot use a standard B-tree index.",
      recommendation: "Use full-text search, trigram/GIN index (PostgreSQL pg_trgm), or prefix LIKE 'term%'.",
    });
  }
  if (/\bWHERE\b[\s\S]*?\b(LOWER|UPPER|DATE|YEAR|MONTH|SUBSTR|SUBSTRING|COALESCE)\s*\(/.test(upper)) {
    findings.push({
      code: "NON_SARGABLE_PREDICATE",
      severity: "warning",
      message: "Function call wrapping a column in WHERE prevents standard B-tree index usage (non-sargable).",
      recommendation: "Rewrite as a range predicate or create a matching functional/expression index.",
    });
  }
  if (/\bOFFSET\s+\d{4,}\b/.test(upper)) {
    findings.push({
      code: "DEEP_OFFSET",
      severity: "warning",
      message: "Large OFFSET scans and discards thousands of rows before returning results.",
      recommendation: "Switch to keyset/cursor pagination (WHERE id > :last_id ORDER BY id LIMIT n).",
    });
  }
  if (/\bOR\b/.test(upper) && /\bWHERE\b/.test(upper)) {
    findings.push({
      code: "OR_PREDICATE",
      severity: "info",
      message: "OR conditions across different columns can prevent single-index seeks.",
      recommendation: "Check EXPLAIN; consider UNION ALL or IN (...) when predicates target the same column.",
    });
  }
  if (/\bORDER\s+BY\s+(RANDOM|RAND|NEWID)\s*\(/.test(upper)) {
    findings.push({
      code: "RANDOM_SORT",
      severity: "error",
      message: "ORDER BY RANDOM()/RAND() forces a full table scan and sort on every execution.",
      recommendation: "Sample by primary key range or TABLESAMPLE.",
    });
  }
  if (/\bNOT\s+IN\s*\(\s*SELECT\b/.test(upper)) {
    findings.push({
      code: "NOT_IN_SUBQUERY",
      severity: "warning",
      message: "NOT IN (SELECT ...) can return empty results on NULLs and optimize poorly.",
      recommendation: "Rewrite as NOT EXISTS or LEFT JOIN ... WHERE right.id IS NULL.",
    });
  }
  void sig;
  return findings;
}

export const perfTools: Record<string, SqlTool> = {
  "sql-query-optimization-analyzer": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const parsed = await parseSqlScript(source, dialect);
      const findings = detectStaticAntiPatterns(source, dialect);
      return {
        analysisMode: "STATIC ANALYSIS",
        disclaimer: "Static analysis inspects SQL text only; verify actual costs using EXPLAIN (ANALYZE) on your live engine.",
        dialect,
        valid: parsed.valid,
        findingCount: findings.length,
        findings,
      };
    },
    [dialectOpt()],
  ),

  "sql-index-recommendation-tool": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const refs = await extractReferences(source, dialect);
      const sig = significantTokens(tokenizeSql(source, dialect));
      const whereCols: string[] = [];
      const orderCols: string[] = [];
      const joinCols: string[] = [];

      let clause = "";
      for (let i = 0; i < sig.length; i += 1) {
        const u = sig[i].upper;
        if (["SELECT", "FROM", "WHERE", "GROUP", "ORDER", "HAVING", "ON"].includes(u)) {
          clause = u;
          continue;
        }
        if (
          (sig[i].kind === "identifier" || sig[i].kind === "quoted_identifier") &&
          sig[i + 1]?.kind === "operator" &&
          ["=", ">", ">=", "<", "<=", "IN"].includes(sig[i + 1].upper)
        ) {
          const col = sig[i - 1]?.value === "." && sig[i - 2] ? `${sig[i - 2].value}.${sig[i].value}` : sig[i].value;
          if (clause === "WHERE" && !whereCols.includes(col)) whereCols.push(col);
          if (clause === "ON" && !joinCols.includes(col)) joinCols.push(col);
        }
        if (
          clause === "ORDER" &&
          (sig[i].kind === "identifier" || sig[i].kind === "quoted_identifier") &&
          sig[i].upper !== "BY" &&
          sig[i].upper !== "ASC" &&
          sig[i].upper !== "DESC"
        ) {
          if (!orderCols.includes(sig[i].value)) orderCols.push(sig[i].value);
        }
      }

      const primaryTable = refs.tables[0]?.table ?? "target_table";
      const candidates = [...new Set([...whereCols, ...joinCols, ...orderCols].map((c) => c.split(".").pop()!))];
      const suggestedDdl =
        candidates.length > 0
          ? `CREATE INDEX ${quoteIdent(`idx_${primaryTable}_${candidates.slice(0, 3).join("_")}`, dialect)} ON ${quoteQualified(primaryTable, dialect)} (${candidates
              .slice(0, 3)
              .map((c) => quoteIdent(c, dialect))
              .join(", ")});`
          : "-- No equality/range/sort columns detected in predicates.";

      return {
        analysisMode: "STATIC ANALYSIS",
        disclaimer:
          "Static index hints based on predicate/join/order columns (equality columns before range/sort). Validate selectivity and write overhead with EXPLAIN ANALYZE.",
        dialect,
        primaryTable,
        whereColumns: whereCols,
        joinColumns: joinCols,
        orderColumns: orderCols,
        suggestedIndexSql: suggestedDdl,
      };
    },
    [dialectOpt()],
  ),

  "sql-execution-plan-analyzer": fromSqlText(
    (source, opts) => {
      const engine = opts.choice("engine", ["auto", "postgresql", "mysql", "oracle", "sqlserver"] as const, "auto");
      const trimmed = source.trim();
      if (engine === "postgresql" || (engine === "auto" && /"Node Type"|\(cost=[\d.]+\.\.[\d.]+/i.test(trimmed))) {
        return parsePgExplain(trimmed);
      }
      if (engine === "mysql" || (engine === "auto" && /"query_block"|Table scan on|Index lookup on/i.test(trimmed))) {
        return parseMysqlExplain(trimmed);
      }
      if (engine === "oracle" || (engine === "auto" && /Plan hash value|\|\s*Id\s*\|\s*Operation/i.test(trimmed))) {
        return parseOracleExplain(trimmed);
      }
      if (engine === "sqlserver" || (engine === "auto" && /<ShowPlanXML|<RelOp\b|\|--/.test(trimmed))) {
        return parseSqlServerExplain(trimmed);
      }
      throw new ClientToolError("UNRECOGNIZED_PLAN", runtimeT("sqlTools.errors.unrecognizedPlan"));
    },
    [
      {
        name: "engine",
        type: "select",
        default: "auto",
        options: [{ value: "auto" }, { value: "postgresql" }, { value: "mysql" }, { value: "oracle" }, { value: "sqlserver" }],
      },
    ],
  ),

  "postgresql-explain-analyzer": fromSqlText((source) => parsePgExplain(source)),
  "mysql-explain-analyzer": fromSqlText((source) => parseMysqlExplain(source)),
  "oracle-execution-plan-analyzer": fromSqlText((source) => parseOracleExplain(source)),
  "sql-server-execution-plan-analyzer": fromSqlText((source) => parseSqlServerExplain(source)),

  "sql-slow-query-analyzer": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const durationMs = opts.num("observedDurationMs", 0);
      const findings = detectStaticAntiPatterns(source, dialect);
      const slices = splitSqlStatements(source, dialect);
      return {
        analysisMode: "STATIC ANALYSIS",
        dialect,
        observedDurationMs: durationMs > 0 ? durationMs : null,
        statementCount: slices.length,
        findings,
        nextStep: "Capture a real EXPLAIN (ANALYZE, BUFFERS) output and inspect it with the Execution Plan Analyzer.",
      };
    },
    [dialectOpt(), { name: "observedDurationMs", type: "number", default: 0, min: 0 }],
  ),

  "sql-join-analyzer": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const sig = significantTokens(tokenizeSql(source, dialect));
      const joins: { type: string; table: string; hasOnOrUsing: boolean; line: number }[] = [];
      for (let i = 0; i < sig.length; i += 1) {
        if (sig[i].upper === "JOIN") {
          const prev = sig[i - 1]?.upper ?? "";
          const prev2 = sig[i - 2]?.upper ?? "";
          const type =
            prev === "OUTER" ? `${prev2} OUTER` : ["INNER", "LEFT", "RIGHT", "FULL", "CROSS", "NATURAL"].includes(prev) ? prev : "INNER";
          const tbl = sig[i + 1]?.value ?? "(subquery)";
          const lookahead = sig.slice(i + 2, i + 8).map((t) => t.upper);
          const hasOnOrUsing = type === "CROSS" || type === "NATURAL" || lookahead.includes("ON") || lookahead.includes("USING");
          joins.push({ type, table: tbl, hasOnOrUsing, line: sig[i].line });
        }
      }
      const warnings = joins
        .filter((j) => j.type === "CROSS" || !j.hasOnOrUsing)
        .map((j) => `Join with "${j.table}" (line ${j.line}) is ${j.type} or missing ON/USING — check for unintended Cartesian product.`);
      return { analysisMode: "STATIC ANALYSIS", dialect, joinCount: joins.length, joins, warnings };
    },
    [dialectOpt()],
  ),

  "sql-subquery-analyzer": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const sig = significantTokens(tokenizeSql(source, dialect));
      const subqueries: { index: number; line: number; context: string; advice: string }[] = [];
      for (let i = 1; i < sig.length; i += 1) {
        if (sig[i - 1].value === "(" && sig[i].upper === "SELECT") {
          const before = sig[i - 2]?.upper ?? "";
          const context =
            before === "IN"
              ? "IN subquery"
              : before === "EXISTS"
                ? "EXISTS subquery"
                : before === "FROM" || before === "JOIN"
                  ? "Derived table"
                  : "Scalar / expression subquery";
          const advice =
            before === "IN"
              ? "Consider EXISTS or INNER JOIN if inner table is large or nullable."
              : context.startsWith("Scalar")
                ? "Correlated scalar subqueries in SELECT execute per outer row unless decorrelated; consider LEFT JOIN or CTE."
                : "Verify filter pushdown and index usage via EXPLAIN.";
          subqueries.push({ index: subqueries.length + 1, line: sig[i].line, context, advice });
        }
      }
      return { analysisMode: "STATIC ANALYSIS", dialect, subqueryCount: subqueries.length, subqueries };
    },
    [dialectOpt()],
  ),

  "sql-query-anti-pattern-detector": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const findings = detectStaticAntiPatterns(source, dialect);
      return {
        analysisMode: "STATIC ANALYSIS",
        dialect,
        antiPatternCount: findings.length,
        passed: findings.length === 0,
        findings,
      };
    },
    [dialectOpt()],
  ),

  "sql-n-plus-1-query-pattern-analyzer": fromSqlText(
    (source, opts) => {
      const threshold = opts.int("repeatThreshold", 3, 2, 1000);
      const lines = source
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => /\b(SELECT|INSERT|UPDATE|DELETE)\b/i.test(l));
      const groups = new Map<string, { fingerprint: string; count: number; sample: string }>();
      for (const line of lines) {
        const sqlStart = line.search(/\b(SELECT|INSERT|UPDATE|DELETE)\b/i);
        const query = sqlStart >= 0 ? line.slice(sqlStart) : line;
        const fp = query
          .replace(/'(?:''|[^'])*'/g, "?")
          .replace(/\b\d+(?:\.\d+)?\b/g, "?")
          .replace(/\s+/g, " ")
          .trim();
        const cur = groups.get(fp);
        if (cur) cur.count += 1;
        else groups.set(fp, { fingerprint: fp, count: 1, sample: query });
      }
      const suspects = [...groups.values()].filter((g) => g.count >= threshold).sort((a, b) => b.count - a.count);
      return {
        analysisMode: "STATIC LOG PATTERN ANALYSIS",
        totalQueriesParsed: lines.length,
        uniqueFingerprints: groups.size,
        repeatThreshold: threshold,
        nPlusOneSuspects: suspects,
        recommendation: suspects.length
          ? "Batch repeated single-key lookups with WHERE id IN (...) or eager JOIN fetching."
          : "No repeated query fingerprints exceeded the threshold.",
      };
    },
    [{ name: "repeatThreshold", type: "number", default: 3, min: 2, max: 1000 }],
  ),

  "sql-pagination-optimization-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "events") ?? "events";
      const sortCol = opts.str("sortColumn", "created_at") ?? "created_at";
      const tieBreaker = opts.str("tieBreakerColumn", "id") ?? "id";
      const pageSize = opts.int("pageSize", 25, 1, 1000);
      const qT = quoteQualified(table, dialect);
      const qS = quoteIdent(sortCol, dialect);
      const qK = quoteIdent(tieBreaker, dialect);
      const sql = [
        `-- Keyset (seek) pagination avoids O(offset) scans on deep pages`,
        `-- Supporting index:`,
        `CREATE INDEX ${quoteIdent(`idx_${table}_${sortCol}_${tieBreaker}`, dialect)} ON ${qT} (${qS} DESC, ${qK} DESC);`,
        ``,
        `-- Next page query (bind :last_sort_val and :last_id from the final row of the previous page):`,
        `SELECT *`,
        `FROM ${qT}`,
        `WHERE (${qS} < :last_sort_val) OR (${qS} = :last_sort_val AND ${qK} < :last_id)`,
        `ORDER BY ${qS} DESC, ${qK} DESC`,
        `${formatPagination(pageSize, 0, dialect)};`,
      ].join("\n");
      return sqlText(sql, "keyset-pagination.sql", { dialect, table, pageSize });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "events", required: true },
      { name: "sortColumn", type: "text", default: "created_at", required: true },
      { name: "tieBreakerColumn", type: "text", default: "id", required: true },
      { name: "pageSize", type: "number", default: 25, min: 1, max: 1000 },
    ],
  ),

  "sql-index-usage-analyzer": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const schema = parseSchemaDdl(source, dialect);
      const findings: { table: string; index: string; issue: string }[] = [];
      for (const tbl of schema.tables) {
        const list = tbl.indexes;
        for (let i = 0; i < list.length; i += 1) {
          for (let j = 0; j < list.length; j += 1) {
            if (i === j) continue;
            const a = list[i].columns.map((c) => c.toLowerCase());
            const b = list[j].columns.map((c) => c.toLowerCase());
            if (a.length <= b.length && a.every((c, idx) => b[idx] === c) && !list[i].unique) {
              findings.push({
                table: tbl.name,
                index: list[i].name,
                issue: `Redundant prefix of "${list[j].name}" (${list[j].columns.join(", ")}).`,
              });
            }
          }
        }
        if (tbl.primaryKey.length > 0) {
          for (const ix of list) {
            if (ix.columns.join(",").toLowerCase() === tbl.primaryKey.join(",").toLowerCase()) {
              findings.push({ table: tbl.name, index: ix.name, issue: "Duplicates PRIMARY KEY index." });
            }
          }
        }
      }
      return {
        analysisMode: "STATIC ANALYSIS",
        dialect,
        tablesAnalyzed: schema.tables.length,
        indexesAnalyzed: schema.indexes.length,
        redundantFindings: findings,
      };
    },
    [dialectOpt()],
  ),

  "sql-table-size-calculator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const rowCount = opts.int("rowCount", 1_000_000, 1, 1_000_000_000);
      const avgRowBytes = opts.int("avgRowPayloadBytes", 180, 1, 1_000_000);
      const indexCount = opts.int("indexCount", 3, 0, 50);
      const fillFactorPct = opts.int("fillFactorPercent", 90, 50, 100);

      const headerBytes = dialect === "postgresql" ? 28 : dialect === "mysql" || dialect === "mariadb" ? 20 : 16;
      const effectiveRowBytes = Math.ceil((avgRowBytes + headerBytes) / 8) * 8;
      const rawHeapBytes = rowCount * effectiveRowBytes;
      const heapBytes = Math.ceil(rawHeapBytes / (fillFactorPct / 100));
      const estIndexBytes = Math.ceil(indexCount * rowCount * 36);
      const totalBytes = heapBytes + estIndexBytes;

      return {
        dialect,
        formula:
          "heapBytes = ceil(rowCount * align8(avgRowPayloadBytes + tupleHeaderBytes) / (fillFactor/100)); indexBytes = indexCount * rowCount * 36",
        assumptions: {
          tupleHeaderAndItemPointerBytes: headerBytes,
          alignmentBytes: 8,
          avgBtreeEntryBytes: 36,
          fillFactorPct,
          note: "Does not include TOAST/BLOB compression or MVCC dead tuples; measure real size with pg_total_relation_size() or INFORMATION_SCHEMA.TABLES.",
        },
        rowCount,
        effectiveRowBytes,
        estimatedHeapMB: Number((heapBytes / (1024 * 1024)).toFixed(2)),
        estimatedIndexesMB: Number((estIndexBytes / (1024 * 1024)).toFixed(2)),
        estimatedTotalMB: Number((totalBytes / (1024 * 1024)).toFixed(2)),
        estimatedTotalGB: Number((totalBytes / (1024 * 1024 * 1024)).toFixed(3)),
      };
    },
    [
      dialectOpt(),
      { name: "rowCount", type: "number", default: 1000000, min: 1, max: 1000000000 },
      { name: "avgRowPayloadBytes", type: "number", default: 180, min: 1, max: 1000000 },
      { name: "indexCount", type: "number", default: 3, min: 0, max: 50 },
      { name: "fillFactorPercent", type: "number", default: 90, min: 50, max: 100 },
    ],
  ),

  "sql-storage-estimator": fromSqlForm(
    (opts) => {
      const currentGb = opts.num("currentSizeGb", 50);
      const monthlyGrowthPct = opts.num("monthlyGrowthPercent", 8);
      const months = opts.int("horizonMonths", 12, 1, 120);
      const walAndBackupMultiplier = opts.num("walAndBackupFactor", 1.5);
      const projectedDataGb = currentGb * Math.pow(1 + monthlyGrowthPct / 100, months);
      const provisionedGb = projectedDataGb * walAndBackupMultiplier;
      return {
        formula:
          "projectedDataGb = currentSizeGb * (1 + monthlyGrowthPercent/100)^horizonMonths; provisionedGb = projectedDataGb * walAndBackupFactor",
        assumptions: { currentGb, monthlyGrowthPct, months, walAndBackupMultiplier },
        projectedDataGb: Number(projectedDataGb.toFixed(2)),
        recommendedProvisionedGb: Number(provisionedGb.toFixed(2)),
      };
    },
    [
      { name: "currentSizeGb", type: "number", default: 50, min: 0.1 },
      { name: "monthlyGrowthPercent", type: "number", default: 8, min: 0, max: 500 },
      { name: "horizonMonths", type: "number", default: 12, min: 1, max: 120 },
      { name: "walAndBackupFactor", type: "number", default: 1.5, min: 1, max: 10 },
    ],
  ),

  "sql-partition-recommendation-tool": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const rowCount = opts.int("rowCount", 120_000_000, 1, 10_000_000_000);
      const tableSizeGb = opts.num("tableSizeGb", 85);
      const accessPattern = opts.choice("accessPattern", ["time_series", "tenant_id", "even_distribution"] as const, "time_series");
      const retentionDays = opts.int("retentionDays", 365, 0, 36500);
      const shouldPartition = tableSizeGb >= 50 || rowCount >= 100_000_000 || retentionDays > 0;
      const strategy =
        accessPattern === "time_series"
          ? "RANGE (monthly or daily)"
          : accessPattern === "tenant_id"
            ? "LIST or HASH on tenant_id"
            : "HASH (power-of-two modulus)";
      return {
        dialect,
        recommended: shouldPartition,
        strategy: shouldPartition ? strategy : "No partitioning needed yet — use well-chosen B-tree/BRIN indexes first.",
        rationale: [
          `Threshold rule: partitioning is typically justified above ~50 GB / 100M rows or when bulk DROP PARTITION replaces slow DELETE retention jobs.`,
          `Input: ${rowCount.toLocaleString()} rows, ${tableSizeGb} GB, access=${accessPattern}, retention=${retentionDays} days.`,
        ],
      };
    },
    [
      dialectOpt(),
      { name: "rowCount", type: "number", default: 120000000, min: 1 },
      { name: "tableSizeGb", type: "number", default: 85, min: 0.1 },
      {
        name: "accessPattern",
        type: "select",
        default: "time_series",
        options: [{ value: "time_series" }, { value: "tenant_id" }, { value: "even_distribution" }],
      },
      { name: "retentionDays", type: "number", default: 365, min: 0 },
    ],
  ),

  "sql-connection-pool-calculator": fromSqlForm(
    (opts) => {
      const dbCpuCores = opts.int("dbCpuCores", 8, 1, 512);
      const effectiveSpindles = opts.int("effectiveDiskSpindles", 1, 0, 64);
      const appInstances = opts.int("appInstances", 4, 1, 1000);
      const reservedAdminConns = opts.int("reservedAdminConnections", 10, 1, 200);

      const recommendedTotalActive = dbCpuCores * 2 + effectiveSpindles;
      const perInstancePoolSize = Math.max(2, Math.floor(recommendedTotalActive / appInstances));
      const suggestedMaxConnections = perInstancePoolSize * appInstances + reservedAdminConns;
      return {
        formula:
          "totalPoolConnections = (dbCpuCores * 2) + effectiveDiskSpindles (HikariCP / PostgreSQL sizing heuristic); perInstance = max(2, floor(total / appInstances))",
        assumptions: {
          dbCpuCores,
          effectiveSpindles,
          appInstances,
          reservedAdminConns,
          note: "For high connection fan-out across many microservices, place PgBouncer in transaction pooling mode in front of PostgreSQL.",
        },
        recommendedTotalActiveConnections: recommendedTotalActive,
        perAppInstancePoolSize: perInstancePoolSize,
        suggestedDbMaxConnections: suggestedMaxConnections,
      };
    },
    [
      { name: "dbCpuCores", type: "number", default: 8, min: 1, max: 512 },
      { name: "effectiveDiskSpindles", type: "number", default: 1, min: 0, max: 64 },
      { name: "appInstances", type: "number", default: 4, min: 1, max: 1000 },
      { name: "reservedAdminConnections", type: "number", default: 10, min: 1, max: 200 },
    ],
  ),

  "sql-lock-analyzer": fromSqlText((source) => {
    const lines = source.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const waitingLocks: { line: number; text: string; lockMode?: string; granted?: boolean }[] = [];
    for (let i = 0; i < lines.length; i += 1) {
      const l = lines[i];
      const modeMatch =
        /\b(AccessExclusiveLock|ExclusiveLock|ShareUpdateExclusiveLock|RowExclusiveLock|ShareLock|X|S|IX|IS|LCK_M_[A-Z]+)\b/.exec(l);
      const isWaiting = /\bfalse\b|\bWAITING\b|\bblocked\b|\bwait\b/i.test(l);
      if (modeMatch || isWaiting) {
        waitingLocks.push({ line: i + 1, text: l.trim(), lockMode: modeMatch?.[1], granted: !isWaiting });
      }
    }
    return {
      linesAnalyzed: lines.length,
      lockEntriesFound: waitingLocks.length,
      blockingOrWaitingCount: waitingLocks.filter((w) => !w.granted).length,
      entries: waitingLocks,
      guidance:
        "Keep transactions short, avoid DDL (AccessExclusiveLock) during peak traffic without lock_timeout, and index foreign keys to minimize parent-table lock contention.",
    };
  }),

  "sql-deadlock-analyzer": fromSqlText((source) => {
    const trimmed = source.trim();
    const engine = /LATEST DETECTED DEADLOCK|INNODB/i.test(trimmed)
      ? "MySQL InnoDB"
      : /<deadlock-list|<deadlock>/i.test(trimmed)
        ? "SQL Server"
        : /ORA-00060/i.test(trimmed)
          ? "Oracle"
          : /Process \d+ waits for|deadlock detected/i.test(trimmed)
            ? "PostgreSQL"
            : "Generic SQL Deadlock Trace";

    const participants = [
      ...new Set([
        ...[...trimmed.matchAll(/Process\s+(\d+)/gi)].map((m) => `PID ${m[1]}`),
        ...[...trimmed.matchAll(/\*\*\*\s*\((\d+)\)\s*TRANSACTION/gi)].map((m) => `InnoDB TX ${m[1]}`),
        ...[...trimmed.matchAll(/process id="([^"]+)"/gi)].map((m) => `SPID ${m[1]}`),
      ]),
    ];
    const lockModes = [
      ...new Set([...trimmed.matchAll(/(ShareLock|ExclusiveLock|RowExclusiveLock|lock_mode\s+[A-Z]+|mode="[A-Z]+")/gi)].map((m) => m[1])),
    ];
    const statements = trimmed
      .split(/\r?\n/)
      .filter((l) => /\b(UPDATE|DELETE|INSERT|SELECT)\b/i.test(l))
      .map((l) => l.trim());

    return {
      detectedEngine: engine,
      participantCount: participants.length,
      participants,
      lockModesObserved: lockModes,
      statementsInvolved: statements.slice(0, 20),
      mitigationChecklist: [
        "Enforce a consistent lock acquisition order across all transactions (e.g. always lock parent rows before children, ordered by primary key).",
        "Keep transactions short and free of network/UI calls.",
        "Add targeted indexes so UPDATE/DELETE locks only the intended rows instead of wide index ranges.",
        "Implement bounded retry with jitter on SQLSTATE 40P01 (PostgreSQL) / error 1213 (MySQL) / 1205 (SQL Server).",
      ],
    };
  }),
};
