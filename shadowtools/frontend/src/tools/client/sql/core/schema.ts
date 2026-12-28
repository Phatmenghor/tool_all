/* Structured DDL parser and multi-dialect schema emitter for CREATE TABLE, ALTER TABLE, INDEX, VIEW, and constraints. */
import { canonicalizeSqlType, mapSqlType, quoteIdent, quoteQualified, unquoteIdent } from "./dialects";
import { significantTokens, splitSqlStatements } from "./lexer";
import type {
  SqlColumnDef,
  SqlConstraintDef,
  SqlDialect,
  SqlForeignKeyDef,
  SqlIndexDef,
  SqlSchemaModel,
  SqlTableDef,
  SqlToken,
  SqlViewDef,
} from "./types";

/** Splits a token slice at top-level commas (outside nested parentheses). */
export function splitTopLevelCommas(tokens: readonly SqlToken[]): SqlToken[][] {
  const parts: SqlToken[][] = [];
  let current: SqlToken[] = [];
  let depth = 0;
  for (const tok of tokens) {
    if (tok.value === "(") depth += 1;
    else if (tok.value === ")") depth = Math.max(0, depth - 1);
    if (tok.value === "," && depth === 0) {
      if (current.length) parts.push(current);
      current = [];
    } else {
      current.push(tok);
    }
  }
  if (current.length) parts.push(current);
  return parts;
}

function findMatchingParen(tokens: readonly SqlToken[], openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < tokens.length; i += 1) {
    if (tokens[i].value === "(") depth += 1;
    else if (tokens[i].value === ")") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function extractParenNames(tokens: readonly SqlToken[], openIndex: number): { names: string[]; closeIndex: number } {
  const close = findMatchingParen(tokens, openIndex);
  if (close === -1) return { names: [], closeIndex: openIndex };
  const inner = tokens.slice(openIndex + 1, close);
  const parts = splitTopLevelCommas(inner);
  const names = parts
    .map((p) => {
      const first = p[0];
      return first ? unquoteIdent(first.value) : "";
    })
    .filter(Boolean);
  return { names, closeIndex: close };
}

function parseQualifiedAt(tokens: readonly SqlToken[], idx: number): { schema?: string; name: string; nextIdx: number } {
  const first = tokens[idx];
  if (!first) return { name: "", nextIdx: idx };
  if (tokens[idx + 1]?.value === "." && tokens[idx + 2]) {
    return { schema: unquoteIdent(first.value), name: unquoteIdent(tokens[idx + 2].value), nextIdx: idx + 3 };
  }
  return { name: unquoteIdent(first.value), nextIdx: idx + 1 };
}

function joinTokens(tokens: readonly SqlToken[]): string {
  return tokens
    .map((t) => t.value)
    .join(" ")
    .replace(/\s+\(/g, "(")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/\s+,/g, ",")
    .trim();
}

function parseTableConstraint(tokens: readonly SqlToken[]): SqlConstraintDef | null {
  let i = 0;
  let name: string | undefined;
  if (tokens[i]?.upper === "CONSTRAINT" && tokens[i + 1]) {
    name = unquoteIdent(tokens[i + 1].value);
    i += 2;
  }
  const head = tokens[i]?.upper;
  if (!head) return null;

  if (head === "PRIMARY" && tokens[i + 1]?.upper === "KEY") {
    const open = tokens.findIndex((t, idx) => idx > i && t.value === "(");
    const { names } = open !== -1 ? extractParenNames(tokens, open) : { names: [] };
    return { name, kind: "PRIMARY KEY", columns: names };
  }
  if (head === "UNIQUE") {
    const open = tokens.findIndex((t, idx) => idx > i && t.value === "(");
    const { names } = open !== -1 ? extractParenNames(tokens, open) : { names: [] };
    return { name, kind: "UNIQUE", columns: names };
  }
  if (head === "FOREIGN" && tokens[i + 1]?.upper === "KEY") {
    const open = tokens.findIndex((t, idx) => idx > i && t.value === "(");
    const { names: columns, closeIndex } = open !== -1 ? extractParenNames(tokens, open) : { names: [], closeIndex: i + 1 };
    const refIdx = tokens.findIndex((t, idx) => idx > closeIndex && t.upper === "REFERENCES");
    if (refIdx === -1) return null;
    const { name: refTable, nextIdx } = parseQualifiedAt(tokens, refIdx + 1);
    const refOpen = tokens[nextIdx]?.value === "(" ? nextIdx : -1;
    const { names: refColumns } = refOpen !== -1 ? extractParenNames(tokens, refOpen) : { names: ["id"] };
    const upperTail = tokens.slice(nextIdx).map((t) => t.upper);
    const onDelete = extractAction(upperTail, "DELETE");
    const onUpdate = extractAction(upperTail, "UPDATE");
    return { name, kind: "FOREIGN KEY", columns, refTable, refColumns, onDelete, onUpdate };
  }
  if (head === "CHECK") {
    const open = tokens.findIndex((t, idx) => idx > i && t.value === "(");
    const close = open !== -1 ? findMatchingParen(tokens, open) : -1;
    const expression = open !== -1 && close !== -1 ? joinTokens(tokens.slice(open + 1, close)) : "";
    return { name, kind: "CHECK", columns: [], expression };
  }
  return null;
}

function extractAction(upperTokens: string[], kind: "DELETE" | "UPDATE"): string | undefined {
  for (let i = 0; i < upperTokens.length - 2; i += 1) {
    if (upperTokens[i] === "ON" && upperTokens[i + 1] === kind) {
      if (upperTokens[i + 2] === "SET" && (upperTokens[i + 3] === "NULL" || upperTokens[i + 3] === "DEFAULT")) {
        return `SET ${upperTokens[i + 3]}`;
      }
      if (upperTokens[i + 2] === "NO" && upperTokens[i + 3] === "ACTION") return "NO ACTION";
      return upperTokens[i + 2];
    }
  }
  return undefined;
}

function parseColumnDefinition(tokens: readonly SqlToken[]): SqlColumnDef | null {
  if (tokens.length < 2) return null;
  const name = unquoteIdent(tokens[0].value);
  let i = 1;

  // Read data type (handles multi-word types like DOUBLE PRECISION, CHARACTER VARYING(n), TIMESTAMP WITH TIME ZONE, ENUM(...), type[])
  const typeTokens: SqlToken[] = [tokens[i]];
  i += 1;
  while (i < tokens.length) {
    const u = tokens[i].upper;
    if (["PRECISION", "VARYING", "UNSIGNED", "SIGNED", "WITH", "WITHOUT", "TIME", "ZONE", "INT"].includes(u) && typeTokens.length < 4) {
      typeTokens.push(tokens[i]);
      i += 1;
      continue;
    }
    if (tokens[i].value === "(" && typeTokens.length <= 3 && !typeTokens.some((t) => t.value === "(")) {
      const close = findMatchingParen(tokens, i);
      if (close !== -1) {
        typeTokens.push(...tokens.slice(i, close + 1));
        i = close + 1;
        continue;
      }
    }
    if (tokens[i].value === "[" && tokens[i + 1]?.value === "]") {
      typeTokens.push(tokens[i], tokens[i + 1]);
      i += 2;
      continue;
    }
    break;
  }

  let rawType = joinTokens(typeTokens);
  const isArray = rawType.endsWith("[]");
  if (isArray) rawType = rawType.slice(0, -2).trim();

  let enumValues: string[] | undefined;
  if (/^ENUM\s*\(/i.test(rawType)) {
    const inner = rawType.slice(rawType.indexOf("(") + 1, rawType.lastIndexOf(")"));
    enumValues = inner
      .split(",")
      .map((v) => v.trim().replace(/^'|'$/g, ""))
      .filter(Boolean);
  }

  const { canonical, length, precision, scale } = canonicalizeSqlType(rawType);
  let nullable = true;
  let explicitNotNull = false;
  let primaryKey = false;
  let unique = false;
  let autoIncrement = canonical === "serial" || canonical === "bigserial";
  let defaultValue: string | undefined;
  let check: string | undefined;
  let comment: string | undefined;
  let references: SqlColumnDef["references"];

  while (i < tokens.length) {
    const u = tokens[i].upper;
    if (u === "NOT" && tokens[i + 1]?.upper === "NULL") {
      nullable = false;
      explicitNotNull = true;
      i += 2;
      continue;
    }
    if (u === "NULL") {
      nullable = true;
      i += 1;
      continue;
    }
    if (u === "PRIMARY" && tokens[i + 1]?.upper === "KEY") {
      primaryKey = true;
      nullable = false;
      i += 2;
      continue;
    }
    if (u === "UNIQUE") {
      unique = true;
      i += 1;
      continue;
    }
    if (u === "AUTO_INCREMENT" || u === "AUTOINCREMENT" || u === "IDENTITY") {
      autoIncrement = true;
      if (tokens[i + 1]?.value === "(") {
        const close = findMatchingParen(tokens, i + 1);
        i = close !== -1 ? close + 1 : i + 1;
      } else {
        i += 1;
      }
      continue;
    }
    if (u === "GENERATED" && tokens.slice(i, i + 6).some((t) => t.upper === "IDENTITY")) {
      autoIncrement = true;
      const idIdx = tokens.findIndex((t, idx) => idx >= i && t.upper === "IDENTITY");
      i = idIdx + 1;
      continue;
    }
    if (u === "DEFAULT" && tokens[i + 1]) {
      const defTokens: SqlToken[] = [];
      i += 1;
      let depth = 0;
      while (i < tokens.length) {
        const cu = tokens[i].upper;
        if (
          depth === 0 &&
          ["NOT", "NULL", "PRIMARY", "UNIQUE", "CHECK", "REFERENCES", "COMMENT", "CONSTRAINT", "AUTO_INCREMENT", "AUTOINCREMENT"].includes(
            cu,
          )
        ) {
          break;
        }
        if (tokens[i].value === "(") depth += 1;
        else if (tokens[i].value === ")") depth = Math.max(0, depth - 1);
        defTokens.push(tokens[i]);
        i += 1;
      }
      defaultValue = joinTokens(defTokens);
      continue;
    }
    if (u === "CHECK" && tokens[i + 1]?.value === "(") {
      const close = findMatchingParen(tokens, i + 1);
      if (close !== -1) {
        check = joinTokens(tokens.slice(i + 2, close));
        i = close + 1;
        continue;
      }
    }
    if (u === "COMMENT" && tokens[i + 1]?.kind === "string") {
      comment = tokens[i + 1].value.slice(1, -1).replace(/''/g, "'");
      i += 2;
      continue;
    }
    if (u === "REFERENCES" && tokens[i + 1]) {
      const { name: refTable, nextIdx } = parseQualifiedAt(tokens, i + 1);
      let refCol = "id";
      let after = nextIdx;
      if (tokens[nextIdx]?.value === "(") {
        const { names, closeIndex } = extractParenNames(tokens, nextIdx);
        refCol = names[0] ?? "id";
        after = closeIndex + 1;
      }
      const tail = tokens.slice(after).map((t) => t.upper);
      references = {
        table: refTable,
        column: refCol,
        onDelete: extractAction(tail, "DELETE"),
        onUpdate: extractAction(tail, "UPDATE"),
      };
      i = after;
      continue;
    }
    i += 1;
  }

  return {
    name,
    rawType,
    canonicalType: canonical,
    length,
    precision,
    scale,
    nullable,
    ...(explicitNotNull ? { explicitNotNull } : {}),
    defaultValue,
    primaryKey,
    unique,
    autoIncrement,
    check,
    comment,
    references,
    enumValues,
    isArray,
  };
}

/** Parses CREATE TABLE, ALTER TABLE, CREATE INDEX, CREATE VIEW, CREATE SEQUENCE, and CREATE TRIGGER statements into a canonical schema model. */
export function parseSchemaDdl(source: string, dialect: SqlDialect = "postgresql"): SqlSchemaModel {
  const tables: SqlTableDef[] = [];
  const tableMap = new Map<string, SqlTableDef>();
  const views: SqlViewDef[] = [];
  const indexes: SqlIndexDef[] = [];
  const sequences: string[] = [];
  const triggers: { name: string; table: string; timing: string; event: string }[] = [];
  const diagnostics: SqlSchemaModel["diagnostics"] = [];

  const slices = splitSqlStatements(source, dialect);
  for (const slice of slices) {
    const sig = significantTokens(slice.tokens);
    if (sig.length < 3) continue;
    const head = sig[0].upper;

    // CREATE [TEMP|TEMPORARY] TABLE [IF NOT EXISTS] name (...)
    if (head === "CREATE") {
      let i = 1;
      let temporary = false;
      let materialized = false;
      let unique = false;
      if (sig[i]?.upper === "OR" && sig[i + 1]?.upper === "REPLACE") i += 2;
      if (sig[i]?.upper === "GLOBAL" || sig[i]?.upper === "LOCAL") i += 1;
      if (sig[i]?.upper === "TEMP" || sig[i]?.upper === "TEMPORARY") {
        temporary = true;
        i += 1;
      }
      if (sig[i]?.upper === "UNIQUE") {
        unique = true;
        i += 1;
      }
      if (sig[i]?.upper === "MATERIALIZED") {
        materialized = true;
        i += 1;
      }
      const obj = sig[i]?.upper;
      i += 1;

      if (obj === "TABLE") {
        if (sig[i]?.upper === "IF" && sig[i + 1]?.upper === "NOT" && sig[i + 2]?.upper === "EXISTS") i += 3;
        const { schema, name, nextIdx } = parseQualifiedAt(sig, i);
        const open = sig.findIndex((t, idx) => idx >= nextIdx && t.value === "(");
        if (!name || open === -1) {
          diagnostics.push({
            severity: "warning",
            code: "DDL_PARTIAL",
            message: `Could not locate column list for table ${name || "(unnamed)"}`,
            line: slice.startLine,
          });
          continue;
        }
        const close = findMatchingParen(sig, open);
        if (close === -1) {
          diagnostics.push({
            severity: "error",
            code: "UNCLOSED_DDL",
            message: `Unclosed CREATE TABLE column list for ${name}`,
            line: slice.startLine,
          });
          continue;
        }
        const entries = splitTopLevelCommas(sig.slice(open + 1, close));
        const columns: SqlColumnDef[] = [];
        const primaryKey: string[] = [];
        const foreignKeys: SqlForeignKeyDef[] = [];
        const constraints: SqlConstraintDef[] = [];
        const tableIndexes: SqlIndexDef[] = [];

        for (const entry of entries) {
          if (entry.length === 0) continue;
          const firstUpper = entry[0].upper;
          if (["CONSTRAINT", "PRIMARY", "FOREIGN", "UNIQUE", "CHECK"].includes(firstUpper)) {
            const c = parseTableConstraint(entry);
            if (c) {
              constraints.push(c);
              if (c.kind === "PRIMARY KEY") primaryKey.push(...c.columns);
              if (c.kind === "FOREIGN KEY" && c.refTable) {
                foreignKeys.push({
                  name: c.name,
                  columns: c.columns,
                  refTable: c.refTable,
                  refColumns: c.refColumns ?? ["id"],
                  onDelete: c.onDelete,
                  onUpdate: c.onUpdate,
                });
              }
            }
          } else if (firstUpper === "INDEX" || firstUpper === "KEY") {
            const idxName = entry[1] && entry[1].value !== "(" ? unquoteIdent(entry[1].value) : `idx_${name}_${tableIndexes.length + 1}`;
            const idxOpen = entry.findIndex((t) => t.value === "(");
            const { names: cols } = idxOpen !== -1 ? extractParenNames(entry, idxOpen) : { names: [] };
            if (cols.length) {
              const ix: SqlIndexDef = { name: idxName, table: name, columns: cols, unique: false };
              tableIndexes.push(ix);
              indexes.push(ix);
            }
          } else {
            const col = parseColumnDefinition(entry);
            if (col) {
              columns.push(col);
              if (col.primaryKey && !primaryKey.includes(col.name)) primaryKey.push(col.name);
              if (col.references) {
                foreignKeys.push({
                  columns: [col.name],
                  refTable: col.references.table,
                  refColumns: [col.references.column],
                  onDelete: col.references.onDelete,
                  onUpdate: col.references.onUpdate,
                });
              }
            }
          }
        }

        // Propagate table-level PK onto column metadata
        for (const pkCol of primaryKey) {
          const found = columns.find((c) => c.name.toLowerCase() === pkCol.toLowerCase());
          if (found) {
            found.primaryKey = true;
            found.nullable = false;
          }
        }

        const tableDef: SqlTableDef = { schema, name, columns, primaryKey, foreignKeys, constraints, indexes: tableIndexes, temporary };
        tables.push(tableDef);
        tableMap.set(name.toLowerCase(), tableDef);
      } else if (obj === "INDEX") {
        if (sig[i]?.upper === "CONCURRENTLY") i += 1;
        if (sig[i]?.upper === "IF" && sig[i + 1]?.upper === "NOT" && sig[i + 2]?.upper === "EXISTS") i += 3;
        const idxName = sig[i] ? unquoteIdent(sig[i].value) : `idx_${indexes.length + 1}`;
        const onIdx = sig.findIndex((t, idx) => idx > i && t.upper === "ON");
        if (onIdx !== -1 && sig[onIdx + 1]) {
          const { name: tbl, nextIdx } = parseQualifiedAt(sig, onIdx + 1);
          let method: string | undefined;
          let cursor = nextIdx;
          if (sig[cursor]?.upper === "USING" && sig[cursor + 1]) {
            method = sig[cursor + 1].value.toLowerCase();
            cursor += 2;
          }
          const open = sig.findIndex((t, idx) => idx >= cursor && t.value === "(");
          const { names: cols, closeIndex } = open !== -1 ? extractParenNames(sig, open) : { names: [], closeIndex: cursor };
          const whereIdx = sig.findIndex((t, idx) => idx > closeIndex && t.upper === "WHERE");
          const where = whereIdx !== -1 ? joinTokens(sig.slice(whereIdx + 1)) : undefined;
          const ix: SqlIndexDef = { name: idxName, table: tbl, columns: cols, unique, method, where };
          indexes.push(ix);
          tableMap.get(tbl.toLowerCase())?.indexes.push(ix);
        }
      } else if (obj === "VIEW") {
        if (sig[i]?.upper === "IF" && sig[i + 1]?.upper === "NOT" && sig[i + 2]?.upper === "EXISTS") i += 3;
        const { schema, name, nextIdx } = parseQualifiedAt(sig, i);
        const asIdx = sig.findIndex((t, idx) => idx >= nextIdx && t.upper === "AS");
        const query = asIdx !== -1 ? joinTokens(sig.slice(asIdx + 1)) : "";
        views.push({ schema, name, materialized, query });
      } else if (obj === "SEQUENCE") {
        if (sig[i]?.upper === "IF" && sig[i + 1]?.upper === "NOT" && sig[i + 2]?.upper === "EXISTS") i += 3;
        const { name } = parseQualifiedAt(sig, i);
        if (name) sequences.push(name);
      } else if (obj === "TRIGGER") {
        const name = sig[i] ? unquoteIdent(sig[i].value) : "unnamed_trigger";
        const onIdx = sig.findIndex((t, idx) => idx > i && t.upper === "ON");
        const table = onIdx !== -1 && sig[onIdx + 1] ? unquoteIdent(sig[onIdx + 1].value) : "";
        const timing = sig.find((t) => ["BEFORE", "AFTER", "INSTEAD"].includes(t.upper))?.upper ?? "BEFORE";
        const event = sig.find((t) => ["INSERT", "UPDATE", "DELETE"].includes(t.upper))?.upper ?? "INSERT";
        triggers.push({ name, table, timing, event });
      }
    } else if (head === "ALTER" && sig[1]?.upper === "TABLE") {
      const { name, nextIdx } = parseQualifiedAt(sig, 2);
      const target = tableMap.get(name.toLowerCase());
      if (target && sig[nextIdx]?.upper === "ADD") {
        const rest = sig.slice(nextIdx + 1);
        if (["CONSTRAINT", "PRIMARY", "FOREIGN", "UNIQUE", "CHECK"].includes(rest[0]?.upper ?? "")) {
          const c = parseTableConstraint(rest);
          if (c) {
            target.constraints.push(c);
            if (c.kind === "PRIMARY KEY") target.primaryKey.push(...c.columns);
            if (c.kind === "FOREIGN KEY" && c.refTable) {
              target.foreignKeys.push({
                name: c.name,
                columns: c.columns,
                refTable: c.refTable,
                refColumns: c.refColumns ?? ["id"],
                onDelete: c.onDelete,
                onUpdate: c.onUpdate,
              });
            }
          }
        } else {
          const colTokens = rest[0]?.upper === "COLUMN" ? rest.slice(1) : rest;
          const col = parseColumnDefinition(colTokens);
          if (col) target.columns.push(col);
        }
      }
    }
  }

  return { tables, views, indexes, sequences, triggers, diagnostics };
}

/** Emits a canonical SqlTableDef as a CREATE TABLE statement in the target dialect. */
export function emitCreateTable(table: SqlTableDef, dialect: SqlDialect, version?: string): string {
  const qTable = table.schema
    ? `${quoteIdent(table.schema, dialect)}.${quoteIdent(table.name, dialect)}`
    : quoteQualified(table.name, dialect);
  const lines: string[] = [];
  const compositePk = table.primaryKey.length > 1;

  for (const col of table.columns) {
    let typeSql = mapSqlType(col.rawType, dialect, version).type;
    if (col.autoIncrement && dialect === "sqlite" && col.primaryKey && !compositePk) {
      lines.push(`  ${quoteIdent(col.name, dialect)} INTEGER PRIMARY KEY AUTOINCREMENT`);
      continue;
    }
    if (col.autoIncrement) {
      if (dialect === "postgresql")
        typeSql =
          col.canonicalType === "bigint" || col.canonicalType === "bigserial"
            ? "BIGINT GENERATED ALWAYS AS IDENTITY"
            : "INTEGER GENERATED ALWAYS AS IDENTITY";
      else if ((dialect === "mysql" || dialect === "mariadb") && !/\bAUTO_INCREMENT\b/i.test(typeSql))
        typeSql = `${typeSql} AUTO_INCREMENT`;
      else if (dialect === "sqlserver" && !/\bIDENTITY\b/i.test(typeSql)) typeSql = `${typeSql} IDENTITY(1,1)`;
      else if (dialect === "oracle") typeSql = `${typeSql} GENERATED BY DEFAULT AS IDENTITY`;
    }
    const parts = [quoteIdent(col.name, dialect), typeSql];
    if (!col.nullable) parts.push("NOT NULL");
    if (col.defaultValue !== undefined) parts.push(`DEFAULT ${col.defaultValue}`);
    if (col.primaryKey && !compositePk) parts.push("PRIMARY KEY");
    if (col.unique && !col.primaryKey) parts.push("UNIQUE");
    if (col.check) parts.push(`CHECK (${col.check})`);
    lines.push(`  ${parts.join(" ")}`);
  }

  if (compositePk) {
    lines.push(`  PRIMARY KEY (${table.primaryKey.map((c) => quoteIdent(c, dialect)).join(", ")})`);
  }

  for (const fk of table.foreignKeys) {
    const cname = fk.name ? `CONSTRAINT ${quoteIdent(fk.name, dialect)} ` : "";
    const del = fk.onDelete ? ` ON DELETE ${fk.onDelete}` : "";
    const upd = fk.onUpdate ? ` ON UPDATE ${fk.onUpdate}` : "";
    lines.push(
      `  ${cname}FOREIGN KEY (${fk.columns.map((c) => quoteIdent(c, dialect)).join(", ")}) REFERENCES ${quoteQualified(fk.refTable, dialect)} (${fk.refColumns.map((c) => quoteIdent(c, dialect)).join(", ")})${del}${upd}`,
    );
  }

  for (const con of table.constraints) {
    if (con.kind === "UNIQUE" && con.columns.length > 0) {
      const cname = con.name ? `CONSTRAINT ${quoteIdent(con.name, dialect)} ` : "";
      lines.push(`  ${cname}UNIQUE (${con.columns.map((c) => quoteIdent(c, dialect)).join(", ")})`);
    } else if (con.kind === "CHECK" && con.expression) {
      const cname = con.name ? `CONSTRAINT ${quoteIdent(con.name, dialect)} ` : "";
      lines.push(`  ${cname}CHECK (${con.expression})`);
    }
  }

  const tempKw = table.temporary ? "TEMPORARY " : "";
  return `CREATE ${tempKw}TABLE ${qTable} (\n${lines.join(",\n")}\n);`;
}
