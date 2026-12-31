/* Group 8: Comparison & Database Design engines (15 tools), including SVG ER diagrams and FD normalization. */
import { khActive } from "../core/kh";
import { ClientToolError, TextOut } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { mapSqlType, quoteIdent, quoteQualified } from "../core/dialects";
import { significantTokens, tokenizeSql } from "../core/lexer";
import { astifySql } from "../core/parser";
import { emitCreateTable, parseSchemaDdl } from "../core/schema";
import { dialectOpt, fromSqlText, getDialect, sqlOtherOpt, sqlText, type SqlTool } from "../core/spec";
import type { SqlColumnDef, SqlDialect, SqlSchemaModel, SqlTableDef } from "../core/types";

function computeLineDiff(left: string, right: string): { additions: number; deletions: number; unified: string } {
  const a = left.replace(/\r\n/g, "\n").split("\n");
  const b = right.replace(/\r\n/g, "\n").split("\n");
  const lines: string[] = ["--- source.sql", "+++ target.sql"];
  let additions = 0;
  let deletions = 0;
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i += 1) {
    const la = a[i];
    const lb = b[i];
    if (la === lb) {
      if (la !== undefined) lines.push(` ${la}`);
    } else {
      if (la !== undefined) {
        lines.push(`-${la}`);
        deletions += 1;
      }
      if (lb !== undefined) {
        lines.push(`+${lb}`);
        additions += 1;
      }
    }
  }
  return { additions, deletions, unified: lines.join("\n") };
}

interface SchemaDiffReport {
  addedTables: string[];
  removedTables: string[];
  modifiedTables: {
    table: string;
    addedColumns: SqlColumnDef[];
    removedColumns: SqlColumnDef[];
    changedColumns: { name: string; before: string; after: string; nullableChanged: boolean }[];
    possibleRenames: { from: string; to: string; note: string }[];
  }[];
  addedIndexes: string[];
  removedIndexes: string[];
  constraintDiffs: { table: string; added: string[]; removed: string[] }[];
}

function diffSchemas(before: SqlSchemaModel, after: SqlSchemaModel): SchemaDiffReport {
  const bMap = new Map(before.tables.map((t) => [t.name.toLowerCase(), t]));
  const aMap = new Map(after.tables.map((t) => [t.name.toLowerCase(), t]));
  const addedTables = after.tables.filter((t) => !bMap.has(t.name.toLowerCase())).map((t) => t.name);
  const removedTables = before.tables.filter((t) => !aMap.has(t.name.toLowerCase())).map((t) => t.name);
  const modifiedTables: SchemaDiffReport["modifiedTables"] = [];
  const constraintDiffs: SchemaDiffReport["constraintDiffs"] = [];

  for (const [key, bt] of bMap) {
    const at = aMap.get(key);
    if (!at) continue;
    const bCols = new Map(bt.columns.map((c) => [c.name.toLowerCase(), c]));
    const aCols = new Map(at.columns.map((c) => [c.name.toLowerCase(), c]));
    const addedColumns = at.columns.filter((c) => !bCols.has(c.name.toLowerCase()));
    const removedColumns = bt.columns.filter((c) => !aCols.has(c.name.toLowerCase()));
    const changedColumns: { name: string; before: string; after: string; nullableChanged: boolean }[] = [];
    for (const [ck, bc] of bCols) {
      const ac = aCols.get(ck);
      if (!ac) continue;
      if (bc.rawType.toLowerCase() !== ac.rawType.toLowerCase() || bc.nullable !== ac.nullable || bc.defaultValue !== ac.defaultValue) {
        changedColumns.push({
          name: ac.name,
          before: `${bc.rawType}${bc.nullable ? " NULL" : " NOT NULL"}`,
          after: `${ac.rawType}${ac.nullable ? " NULL" : " NOT NULL"}`,
          nullableChanged: bc.nullable !== ac.nullable,
        });
      }
    }
    // Heuristic rename detection (flagged clearly as heuristic)
    const possibleRenames: { from: string; to: string; note: string }[] = [];
    for (const rem of removedColumns) {
      const match = addedColumns.find((add) => add.canonicalType === rem.canonicalType && add.nullable === rem.nullable);
      if (match) {
        possibleRenames.push({
          from: rem.name,
          to: match.name,
          note: "HEURISTIC: matching canonical type and nullability; confirm manually before using RENAME COLUMN.",
        });
      }
    }
    if (addedColumns.length || removedColumns.length || changedColumns.length) {
      modifiedTables.push({ table: at.name, addedColumns, removedColumns, changedColumns, possibleRenames });
    }

    const sigC = (t: SqlTableDef) =>
      new Set([
        ...(t.primaryKey.length ? [`PK(${t.primaryKey.join(",")})`] : []),
        ...t.foreignKeys.map((f) => `FK(${f.columns.join(",")}->${f.refTable}.${f.refColumns.join(",")})`),
        ...t.constraints
          .filter((c) => c.kind === "UNIQUE" || c.kind === "CHECK")
          .map((c) => `${c.kind}(${c.columns.join(",") || c.expression})`),
      ]);
    const bcSet = sigC(bt);
    const acSet = sigC(at);
    const addedC = [...acSet].filter((x) => !bcSet.has(x));
    const removedC = [...bcSet].filter((x) => !acSet.has(x));
    if (addedC.length || removedC.length) constraintDiffs.push({ table: at.name, added: addedC, removed: removedC });
  }

  const bIdx = new Set(before.indexes.map((i) => `${i.table}.${i.name}(${i.columns.join(",")})`));
  const aIdx = new Set(after.indexes.map((i) => `${i.table}.${i.name}(${i.columns.join(",")})`));
  return {
    addedTables,
    removedTables,
    modifiedTables,
    addedIndexes: [...aIdx].filter((i) => !bIdx.has(i)),
    removedIndexes: [...bIdx].filter((i) => !aIdx.has(i)),
    constraintDiffs,
  };
}

function escapeSvg(raw: string): string {
  return raw.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function buildErSvg(schema: SqlSchemaModel): string {
  const cardW = 240;
  const rowH = 22;
  const headerH = 32;
  const gapX = 64;
  const gapY = 44;
  const colsPerRow = Math.max(1, Math.min(3, Math.ceil(Math.sqrt(schema.tables.length))));
  const boxes = new Map<string, { x: number; y: number; w: number; h: number }>();

  let maxY = 0;
  const rowHeights: number[] = [];
  schema.tables.forEach((tbl, i) => {
    const row = Math.floor(i / colsPerRow);
    const h = headerH + Math.max(1, tbl.columns.length) * rowH + 10;
    rowHeights[row] = Math.max(rowHeights[row] ?? 0, h);
  });
  const rowY: number[] = [];
  let curY = 24;
  for (const rh of rowHeights) {
    rowY.push(curY);
    curY += rh + gapY;
  }
  maxY = curY;

  const totalW = Math.max(320, colsPerRow * (cardW + gapX) + 24);
  const totalH = Math.max(200, maxY + 16);
  const rects: string[] = [];
  const edges: string[] = [];

  schema.tables.forEach((tbl, i) => {
    const colIdx = i % colsPerRow;
    const rowIdx = Math.floor(i / colsPerRow);
    const x = 24 + colIdx * (cardW + gapX);
    const y = rowY[rowIdx];
    const h = headerH + Math.max(1, tbl.columns.length) * rowH + 10;
    boxes.set(tbl.name.toLowerCase(), { x, y, w: cardW, h });

    const rowsSvg = tbl.columns
      .map((c, idx) => {
        const cy = y + headerH + 16 + idx * rowH;
        const badge = c.primaryKey ? "PK " : c.references ? "FK " : "";
        return `<text x="${x + 12}" y="${cy}" font-family="monospace" font-size="11" fill="#1e293b">${escapeSvg(badge + c.name)}</text><text x="${x + cardW - 10}" y="${cy}" text-anchor="end" font-family="monospace" font-size="10" fill="#64748b">${escapeSvg(c.rawType.slice(0, 18))}</text>`;
      })
      .join("");
    rects.push(
      `<g><rect x="${x}" y="${y}" width="${cardW}" height="${h}" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/><rect x="${x}" y="${y}" width="${cardW}" height="${headerH}" rx="8" fill="#0f172a"/><text x="${x + 12}" y="${y + 21}" font-family="sans-serif" font-size="13" font-weight="600" fill="#f8fafc">${escapeSvg(tbl.name)}</text>${rowsSvg}</g>`,
    );
  });

  for (const tbl of schema.tables) {
    const src = boxes.get(tbl.name.toLowerCase());
    if (!src) continue;
    for (const fk of tbl.foreignKeys) {
      const dst = boxes.get(fk.refTable.toLowerCase());
      if (!dst) continue;
      const x1 = src.x + src.w / 2;
      const y1 = src.y + src.h / 2;
      const x2 = dst.x + dst.w / 2;
      const y2 = dst.y + dst.h / 2;
      edges.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#2563eb" stroke-width="1.5" stroke-dasharray="4 3"/>`);
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}" role="img" aria-label="SQL ER Diagram"><rect width="100%" height="100%" fill="#f8fafc"/>${edges.join("")}${rects.join("")}</svg>`;
}

function buildMermaidEr(schema: SqlSchemaModel): string {
  const lines = ["erDiagram"];
  for (const tbl of schema.tables) {
    lines.push(`  ${tbl.name} {`);
    for (const col of tbl.columns) {
      const flags = [col.primaryKey ? "PK" : "", col.references ? "FK" : ""].filter(Boolean).join(",");
      lines.push(`    ${col.canonicalType} ${col.name}${flags ? ` ${flags}` : ""}`);
    }
    lines.push("  }");
  }
  for (const tbl of schema.tables) {
    for (const fk of tbl.foreignKeys) {
      lines.push(`  ${fk.refTable} ||--o{ ${tbl.name} : "${fk.columns.join(",")}"`);
    }
  }
  return lines.join("\n");
}

export const designTools: Record<string, SqlTool> = {
  "sql-diff-checker": fromSqlText(
    (source, opts) => {
      const other = opts.str("other", "") ?? "";
      const ignoreWhitespace = opts.bool("ignoreWhitespace", false);
      const a = ignoreWhitespace ? source.replace(/[ \t]+/g, " ").trim() : source.trim();
      const b = ignoreWhitespace ? other.replace(/[ \t]+/g, " ").trim() : other.trim();
      const diff = computeLineDiff(a, b);
      return {
        equal: a === b,
        additions: diff.additions,
        deletions: diff.deletions,
        diff: diff.unified,
      };
    },
    [sqlOtherOpt, { name: "ignoreWhitespace", type: "boolean", default: false }],
  ),

  "sql-semantic-comparison": fromSqlText(
    async (source, opts) => {
      const dialect = getDialect(opts);
      const other = opts.str("other", "") ?? "";
      let method: "ast" | "normalized_tokens" = "normalized_tokens";
      let equal = false;
      try {
        const aAst = await astifySql(source, dialect);
        const bAst = await astifySql(other, dialect);
        // A trailing semicolon can make the parser wrap a single statement in an array.
        equal = JSON.stringify(Array.isArray(aAst) ? aAst : [aAst]) === JSON.stringify(Array.isArray(bAst) ? bAst : [bAst]);
        method = "ast";
      } catch {
        const norm = (s: string) =>
          significantTokens(tokenizeSql(s, dialect))
            .map((t) => (t.kind === "keyword" ? t.upper : t.value))
            .join(" ");
        equal = norm(source) === norm(other);
      }
      return {
        dialect,
        method,
        semanticallyEqual: equal,
        textDiff: computeLineDiff(source.trim(), other.trim()).unified,
      };
    },
    [sqlOtherOpt, dialectOpt()],
  ),

  "sql-schema-comparison": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const other = opts.str("other", "") ?? "";
      const before = parseSchemaDdl(source, dialect);
      const after = parseSchemaDdl(other, dialect);
      const report = diffSchemas(before, after);
      return {
        dialect,
        identical:
          report.addedTables.length === 0 &&
          report.removedTables.length === 0 &&
          report.modifiedTables.length === 0 &&
          report.addedIndexes.length === 0 &&
          report.removedIndexes.length === 0 &&
          report.constraintDiffs.length === 0,
        ...report,
      };
    },
    [sqlOtherOpt, dialectOpt()],
  ),

  "sql-table-comparison": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const other = opts.str("other", "") ?? "";
      const before = parseSchemaDdl(source, dialect);
      const after = parseSchemaDdl(other, dialect);
      const report = diffSchemas(before, after);
      return {
        dialect,
        sourceTables: before.tables.map((t) => t.name),
        targetTables: after.tables.map((t) => t.name),
        addedTables: report.addedTables,
        removedTables: report.removedTables,
        modifiedTables: report.modifiedTables.map((m) => ({
          table: m.table,
          addedColumnNames: m.addedColumns.map((c) => c.name),
          removedColumnNames: m.removedColumns.map((c) => c.name),
          changedColumnCount: m.changedColumns.length,
        })),
      };
    },
    [sqlOtherOpt, dialectOpt()],
  ),

  "sql-column-comparison": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const other = opts.str("other", "") ?? "";
      const before = parseSchemaDdl(source, dialect);
      const after = parseSchemaDdl(other, dialect);
      const report = diffSchemas(before, after);
      return {
        dialect,
        columnChanges: report.modifiedTables,
      };
    },
    [sqlOtherOpt, dialectOpt()],
  ),

  "sql-index-comparison": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const other = opts.str("other", "") ?? "";
      const before = parseSchemaDdl(source, dialect);
      const after = parseSchemaDdl(other, dialect);
      const report = diffSchemas(before, after);
      return {
        dialect,
        sourceIndexCount: before.indexes.length,
        targetIndexCount: after.indexes.length,
        addedIndexes: report.addedIndexes,
        removedIndexes: report.removedIndexes,
      };
    },
    [sqlOtherOpt, dialectOpt()],
  ),

  "sql-constraint-comparison": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const other = opts.str("other", "") ?? "";
      const before = parseSchemaDdl(source, dialect);
      const after = parseSchemaDdl(other, dialect);
      const report = diffSchemas(before, after);
      return {
        dialect,
        constraintDiffs: report.constraintDiffs,
      };
    },
    [sqlOtherOpt, dialectOpt()],
  ),

  "sql-migration-diff-generator": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const other = opts.str("other", "") ?? "";
      const includeDestructiveDrops = opts.bool("includeDestructiveDrops", false);
      const before = parseSchemaDdl(source, dialect);
      const after = parseSchemaDdl(other, dialect);
      const diff = diffSchemas(before, after);
      const stmts: string[] = [];

      for (const tblName of diff.addedTables) {
        const tbl = after.tables.find((t) => t.name === tblName);
        if (tbl) stmts.push(emitCreateTable(tbl, dialect));
      }
      for (const mod of diff.modifiedTables) {
        const qT = quoteQualified(mod.table, dialect);
        for (const r of mod.possibleRenames) {
          stmts.push(`-- ${r.note} (${r.from} -> ${r.to})`);
        }
        for (const col of mod.addedColumns) {
          const tSql = mapSqlType(col.rawType, dialect).type;
          stmts.push(`ALTER TABLE ${qT} ADD COLUMN ${quoteIdent(col.name, dialect)} ${tSql}${col.nullable ? "" : " NOT NULL"};`);
        }
        for (const ch of mod.changedColumns) {
          const ac = after.tables.find((t) => t.name === mod.table)?.columns.find((c) => c.name === ch.name);
          const tSql = ac ? mapSqlType(ac.rawType, dialect).type : ch.after;
          stmts.push(
            dialect === "mysql" || dialect === "mariadb" || dialect === "oracle"
              ? `ALTER TABLE ${qT} MODIFY ${quoteIdent(ch.name, dialect)} ${tSql};`
              : `ALTER TABLE ${qT} ALTER COLUMN ${quoteIdent(ch.name, dialect)} TYPE ${tSql};`,
          );
        }
        for (const rem of mod.removedColumns) {
          stmts.push(
            includeDestructiveDrops
              ? `ALTER TABLE ${qT} DROP COLUMN ${quoteIdent(rem.name, dialect)};`
              : `-- Review before dropping: ALTER TABLE ${qT} DROP COLUMN ${quoteIdent(rem.name, dialect)};`,
          );
        }
      }
      for (const remTbl of diff.removedTables) {
        stmts.push(
          includeDestructiveDrops
            ? `DROP TABLE ${quoteQualified(remTbl, dialect)};`
            : `-- Review before dropping: DROP TABLE ${quoteQualified(remTbl, dialect)};`,
        );
      }

      const sql = stmts.length ? stmts.join("\n\n") : "-- Schemas are identical; no migration statements needed.";
      return sqlText(sql, "migration-diff.sql", { dialect, statementCount: stmts.length });
    },
    [sqlOtherOpt, dialectOpt(), { name: "includeDestructiveDrops", type: "boolean", default: false }],
  ),

  "sql-schema-merge": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const other = opts.str("other", "") ?? "";
      const left = parseSchemaDdl(source, dialect);
      const right = parseSchemaDdl(other, dialect);
      const merged = new Map<string, SqlTableDef>();
      for (const t of left.tables)
        merged.set(t.name.toLowerCase(), {
          ...t,
          columns: [...t.columns],
          foreignKeys: [...t.foreignKeys],
          constraints: [...t.constraints],
          indexes: [...t.indexes],
          primaryKey: [...t.primaryKey],
        });
      for (const t of right.tables) {
        const key = t.name.toLowerCase();
        const existing = merged.get(key);
        if (!existing) {
          merged.set(key, t);
        } else {
          const seenCols = new Set(existing.columns.map((c) => c.name.toLowerCase()));
          for (const col of t.columns) {
            if (!seenCols.has(col.name.toLowerCase())) existing.columns.push(col);
          }
          for (const fk of t.foreignKeys) {
            if (!existing.foreignKeys.some((e) => e.columns.join(",") === fk.columns.join(",") && e.refTable === fk.refTable)) {
              existing.foreignKeys.push(fk);
            }
          }
        }
      }
      const sql = [...merged.values()].map((t) => emitCreateTable(t, dialect)).join("\n\n");
      return sqlText(sql, "merged-schema.sql", { dialect, tables: merged.size });
    },
    [sqlOtherOpt, dialectOpt()],
  ),

  "sql-er-diagram-generator": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const schema = parseSchemaDdl(source, dialect);
      if (schema.tables.length === 0) throw new ClientToolError("NO_DDL_TABLES", runtimeT("sqlTools.errors.noDdlTables"));
      const svg = buildErSvg(schema);
      const mermaid = buildMermaidEr(schema);
      const relationships = schema.tables.flatMap((t) =>
        t.foreignKeys.map((fk) => ({
          fromTable: t.name,
          fromColumns: fk.columns,
          toTable: fk.refTable,
          toColumns: fk.refColumns,
          cardinality: "N:1",
        })),
      );
      return {
        dialect,
        tableCount: schema.tables.length,
        relationshipCount: relationships.length,
        svg,
        mermaid,
        relationships,
      };
    },
    [dialectOpt()],
  ),

  "sql-database-relationship-viewer": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const schema = parseSchemaDdl(source, dialect);
      if (schema.tables.length === 0) throw new ClientToolError("NO_DDL_TABLES", runtimeT("sqlTools.errors.noDdlTables"));
      const relationships = schema.tables.flatMap((t) =>
        t.foreignKeys.map((fk) => ({
          childTable: t.name,
          childColumns: fk.columns,
          parentTable: fk.refTable,
          parentColumns: fk.refColumns,
          onDelete: fk.onDelete ?? "NO ACTION",
          onUpdate: fk.onUpdate ?? "NO ACTION",
        })),
      );
      const referencedSet = new Set(relationships.map((r) => r.parentTable.toLowerCase()));
      const childSet = new Set(relationships.map((r) => r.childTable.toLowerCase()));
      const isolatedTables = schema.tables
        .map((t) => t.name)
        .filter((n) => !referencedSet.has(n.toLowerCase()) && !childSet.has(n.toLowerCase()));
      return {
        dialect,
        tableCount: schema.tables.length,
        relationshipCount: relationships.length,
        relationships,
        isolatedTables,
      };
    },
    [dialectOpt()],
  ),

  "sql-database-dictionary-generator": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const format = opts.choice("format", ["markdown", "html"] as const, "markdown");
      const schema = parseSchemaDdl(source, dialect);
      if (schema.tables.length === 0) throw new ClientToolError("NO_DDL_TABLES", runtimeT("sqlTools.errors.noDdlTables"));

      if (format === "html") {
        const sections = schema.tables
          .map(
            (t) =>
              `<section><h2>${escapeSvg(t.name)}</h2><table><thead><tr><th>Column</th><th>Type</th><th>Nullable</th><th>Key</th><th>Default</th></tr></thead><tbody>${t.columns
                .map(
                  (c) =>
                    `<tr><td>${escapeSvg(c.name)}</td><td>${escapeSvg(c.rawType)}</td><td>${c.nullable ? "YES" : "NO"}</td><td>${c.primaryKey ? "PK" : c.references ? `FK -> ${escapeSvg(c.references.table)}` : ""}</td><td>${escapeSvg(c.defaultValue ?? "")}</td></tr>`,
                )
                .join("")}</tbody></table></section>`,
          )
          .join("\n");
        return new TextOut(
          `<!DOCTYPE html><html><body><h1>Data Dictionary</h1>\n${sections}\n</body></html>`,
          "data-dictionary.html",
          "text/html",
          {
            dialect,
            tables: schema.tables.length,
          },
        );
      }

      const km = khActive();
      const md = schema.tables
        .map((t) => {
          const rows = t.columns.map(
            (c) =>
              `| \`${c.name}\` | \`${c.rawType}\` | ${c.nullable ? (km ? "បាទ/ចាស" : "YES") : km ? "ទេ" : "NO"} | ${c.primaryKey ? "PK" : c.references ? `FK -> ${c.references.table}.${c.references.column}` : "-"} | ${c.defaultValue ?? "-"} |`,
          );
          return `## ${t.name}\n\n${km ? "| ជួរឈរ | ប្រភេទ | អនុញ្ញាត NULL | សោ | តម្លៃលំនាំដើម |" : "| Column | Type | Nullable | Key | Default |"}\n| --- | --- | --- | --- | --- |\n${rows.join("\n")}`;
        })
        .join("\n\n");
      return new TextOut(
        `# ${km ? "វចនានុក្រមទិន្នន័យនៃមូលដ្ឋានទិន្នន័យ" : "Database Data Dictionary"}\n\n${md}\n`,
        "data-dictionary.md",
        "text/markdown",
        {
          dialect,
          tables: schema.tables.length,
        },
      );
    },
    [dialectOpt(), { name: "format", type: "select", default: "markdown", options: [{ value: "markdown" }, { value: "html" }] }],
  ),

  "sql-schema-documentation-generator": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const km = khActive();
      const title = (opts.str("title", "Database Schema Documentation") ?? "Database Schema Documentation").trim();
      const schema = parseSchemaDdl(source, dialect);
      if (schema.tables.length === 0) throw new ClientToolError("NO_DDL_TABLES", runtimeT("sqlTools.errors.noDdlTables"));
      const lines = [
        `# ${km && title === "Database Schema Documentation" ? "ឯកសារពិពណ៌នាគ្រោងមូលដ្ឋានទិន្នន័យ" : title}`,
        "",
        `- **${km ? "គ្រាមភាសា SQL" : "Dialect"}**: ${dialect}`,
        `- **${km ? "តារាង" : "Tables"}**: ${schema.tables.length}`,
        `- **${km ? "ទិដ្ឋភាព" : "Views"}**: ${schema.views.length}`,
        `- **${km ? "លិបិក្រម" : "Indexes"}**: ${schema.indexes.length}`,
        "",
        km ? "## ដ្យាក្រាម ER (Mermaid)" : "## ER Diagram (Mermaid)",
        "",
        "```mermaid",
        buildMermaidEr(schema),
        "```",
        "",
        km ? "## តារាង" : "## Tables",
        "",
      ];
      for (const t of schema.tables) {
        lines.push(`### \`${t.name}\``, "");
        lines.push(km ? "| ជួរឈរ | ប្រភេទ | អនុញ្ញាត NULL | លក្ខខណ្ឌ |" : "| Column | Type | Nullable | Constraints |");
        lines.push("| --- | --- | --- | --- |");
        for (const c of t.columns) {
          const flags = [
            c.primaryKey ? "PRIMARY KEY" : "",
            c.unique ? "UNIQUE" : "",
            c.autoIncrement ? "IDENTITY" : "",
            c.references ? `REFERENCES ${c.references.table}(${c.references.column})` : "",
          ]
            .filter(Boolean)
            .join(", ");
          lines.push(`| ${c.name} | ${c.rawType} | ${c.nullable ? (km ? "បាទ/ចាស" : "Yes") : km ? "ទេ" : "No"} | ${flags || "-"} |`);
        }
        lines.push("");
      }
      return new TextOut(lines.join("\n"), "schema-docs.md", "text/markdown", { dialect, tables: schema.tables.length });
    },
    [dialectOpt(), { name: "title", type: "text", default: "Database Schema Documentation" }],
  ),

  "database-normalization-analyzer": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const fdsRaw = (opts.str("functionalDependencies", "") ?? "").trim();
      const schema = parseSchemaDdl(source, dialect);
      if (schema.tables.length === 0) throw new ClientToolError("NO_DDL_TABLES", runtimeT("sqlTools.errors.noDdlTables"));

      const userFds = fdsRaw
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const [lhs, rhs] = l.split("->").map((s) => s.trim());
          return {
            lhs: (lhs ?? "")
              .split(",")
              .map((c) => c.trim())
              .filter(Boolean),
            rhs: (rhs ?? "")
              .split(",")
              .map((c) => c.trim())
              .filter(Boolean),
          };
        })
        .filter((f) => f.lhs.length > 0 && f.rhs.length > 0);

      const results = schema.tables.map((tbl) => {
        const findings: string[] = [];
        let estimatedForm = "3NF (subject to undeclared functional dependencies)";
        const pkSet = new Set(tbl.primaryKey.map((k) => k.toLowerCase()));

        // 1NF checks: array columns, repeating numbered columns (e.g. phone1, phone2)
        const arrayCols = tbl.columns.filter((c) => c.isArray);
        if (arrayCols.length > 0) {
          findings.push(`1NF violation candidate: array column(s) ${arrayCols.map((c) => c.name).join(", ")} store non-atomic values.`);
          estimatedForm = "Below 1NF";
        }
        const numbered = tbl.columns.filter((c) => /\d+$/.test(c.name));
        if (numbered.length >= 2) {
          findings.push(`1NF repeating-group indicator: numbered columns (${numbered.map((c) => c.name).join(", ")}).`);
          estimatedForm = "Below 1NF";
        }
        if (tbl.primaryKey.length === 0) {
          findings.push("1NF/Key gap: no declared PRIMARY KEY.");
          estimatedForm = "Unkeyed";
        }

        // 2NF & 3NF checks using user-entered functional dependencies
        for (const fd of userFds) {
          const colNames = new Set(tbl.columns.map((c) => c.name.toLowerCase()));
          if (!fd.lhs.every((c) => colNames.has(c.toLowerCase())) || !fd.rhs.every((c) => colNames.has(c.toLowerCase()))) continue;
          const lhsLower = fd.lhs.map((c) => c.toLowerCase());
          const rhsNonPrime = fd.rhs.filter((c) => !pkSet.has(c.toLowerCase()));
          if (rhsNonPrime.length === 0) continue;
          const isProperSubsetOfPk =
            tbl.primaryKey.length > 1 && lhsLower.length < tbl.primaryKey.length && lhsLower.every((c) => pkSet.has(c));
          const isSuperkey = tbl.primaryKey.length > 0 && [...pkSet].every((k) => lhsLower.includes(k));
          if (isProperSubsetOfPk) {
            findings.push(
              `2NF violation: partial dependency ${fd.lhs.join(", ")} -> ${rhsNonPrime.join(", ")} on composite PK (${tbl.primaryKey.join(", ")}).`,
            );
            estimatedForm = "1NF (violates 2NF)";
          } else if (!isSuperkey) {
            findings.push(
              `3NF violation: transitive dependency ${fd.lhs.join(", ")} -> ${rhsNonPrime.join(", ")} where determinant is not a superkey.`,
            );
            if (!estimatedForm.startsWith("1NF") && !estimatedForm.startsWith("Below")) estimatedForm = "2NF (violates 3NF)";
          }
        }

        return {
          table: tbl.name,
          primaryKey: tbl.primaryKey,
          estimatedNormalForm: estimatedForm,
          findings,
        };
      });

      return {
        dialect,
        declaredFdsAnalyzed: userFds.length,
        cannotInferNote:
          "DDL alone reveals declared keys, types, and repeating-column patterns; full 2NF/3NF/BCNF proofs require business functional dependencies supplied via the Functional Dependencies field.",
        tables: results,
      };
    },
    [dialectOpt(), { name: "functionalDependencies", type: "textarea", default: "" }],
  ),

  "database-naming-convention-checker": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const style = opts.choice("caseStyle", ["snake_case", "camelCase", "PascalCase"] as const, "snake_case");
      const maxLength = opts.int("maxIdentifierLength", 63, 16, 128);
      const requireFkPrefix = opts.bool("requireFkPrefix", true);
      const schema = parseSchemaDdl(source, dialect);
      const pattern = style === "snake_case" ? /^[a-z][a-z0-9_]*$/ : style === "camelCase" ? /^[a-z][A-Za-z0-9]*$/ : /^[A-Z][A-Za-z0-9]*$/;

      const violations: { objectType: string; name: string; rule: string; message: string }[] = [];
      const check = (objectType: string, name: string) => {
        if (!pattern.test(name)) {
          violations.push({ objectType, name, rule: `case:${style}`, message: `${objectType} "${name}" does not match ${style}.` });
        }
        if (name.length > maxLength) {
          violations.push({ objectType, name, rule: "max_length", message: `${objectType} "${name}" exceeds ${maxLength} chars.` });
        }
      };

      for (const tbl of schema.tables) {
        check("table", tbl.name);
        for (const col of tbl.columns) check("column", col.name);
        for (const fk of tbl.foreignKeys) {
          if (fk.name && requireFkPrefix && !fk.name.toLowerCase().startsWith("fk_")) {
            violations.push({
              objectType: "foreign_key",
              name: fk.name,
              rule: "fk_prefix",
              message: `Foreign key "${fk.name}" should start with fk_.`,
            });
          }
        }
      }
      for (const ix of schema.indexes) {
        if (!ix.name.toLowerCase().startsWith("idx_") && !ix.name.toLowerCase().startsWith("uq_")) {
          violations.push({
            objectType: "index",
            name: ix.name,
            rule: "index_prefix",
            message: `Index "${ix.name}" should start with idx_ or uq_.`,
          });
        }
      }

      return {
        dialect,
        caseStyle: style,
        maxIdentifierLength: maxLength,
        passed: violations.length === 0,
        violationCount: violations.length,
        violations,
      };
    },
    [
      dialectOpt(),
      {
        name: "caseStyle",
        type: "select",
        default: "snake_case",
        options: [{ value: "snake_case" }, { value: "camelCase" }, { value: "PascalCase" }],
      },
      { name: "maxIdentifierLength", type: "number", default: 63, min: 16, max: 128 },
      { name: "requireFkPrefix", type: "boolean", default: true },
    ],
  ),
};

void ({} as SqlDialect);
