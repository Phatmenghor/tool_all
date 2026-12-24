/* Group 5 (part 2): Schema-aware SQL-to-Code model generators (8 languages) producing compilable source code. */
import { ClientToolError, TextOut } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { parseSchemaDdl } from "../core/schema";
import { dialectOpt, fromSqlText, getDialect, type SqlTool } from "../core/spec";
import type { SqlColumnDef, SqlTableDef } from "../core/types";

function toPascal(raw: string): string {
  const words = raw
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const joined = words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join("");
  return /^[0-9]/.test(joined) ? `T${joined}` : joined || "TableModel";
}

function toCamel(raw: string): string {
  const p = toPascal(raw);
  return p[0].toLowerCase() + p.slice(1);
}

function toSnake(raw: string): string {
  const clean = raw
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  return /^[0-9]/.test(clean) ? `f_${clean}` : clean || "field";
}

function requireTables(source: string, dialect: ReturnType<typeof getDialect>): SqlTableDef[] {
  const schema = parseSchemaDdl(source, dialect);
  if (schema.tables.length === 0) {
    throw new ClientToolError("NO_DDL_TABLES", runtimeT("sqlTools.errors.noDdlTables"));
  }
  return schema.tables;
}

function javaTypeOf(col: SqlColumnDef): { type: string; imp?: string } {
  switch (col.canonicalType) {
    case "smallint":
    case "integer":
    case "serial":
      return { type: col.nullable ? "Integer" : "int" };
    case "bigint":
    case "bigserial":
      return { type: col.nullable ? "Long" : "long" };
    case "decimal":
      return { type: "BigDecimal", imp: "java.math.BigDecimal" };
    case "float":
      return { type: col.nullable ? "Float" : "float" };
    case "double":
      return { type: col.nullable ? "Double" : "double" };
    case "boolean":
      return { type: col.nullable ? "Boolean" : "boolean" };
    case "date":
      return { type: "LocalDate", imp: "java.time.LocalDate" };
    case "time":
      return { type: "LocalTime", imp: "java.time.LocalTime" };
    case "timestamp":
      return { type: "LocalDateTime", imp: "java.time.LocalDateTime" };
    case "timestamptz":
      return { type: "OffsetDateTime", imp: "java.time.OffsetDateTime" };
    case "uuid":
      return { type: "UUID", imp: "java.util.UUID" };
    case "blob":
      return { type: "byte[]" };
    default:
      return { type: "String" };
  }
}

function tsTypeOf(col: SqlColumnDef): string {
  let base: string;
  switch (col.canonicalType) {
    case "smallint":
    case "integer":
    case "serial":
    case "bigint":
    case "bigserial":
    case "float":
    case "double":
      base = "number";
      break;
    case "boolean":
      base = "boolean";
      break;
    case "json":
      base = "Record<string, unknown>";
      break;
    case "blob":
      base = "Uint8Array";
      break;
    default:
      base = col.enumValues?.length ? col.enumValues.map((v) => JSON.stringify(v)).join(" | ") : "string";
  }
  if (col.isArray) base = `(${base})[]`;
  return col.nullable ? `${base} | null` : base;
}

function pyTypeOf(col: SqlColumnDef): { type: string; imp?: string } {
  let base = "str";
  let imp: string | undefined;
  switch (col.canonicalType) {
    case "smallint":
    case "integer":
    case "serial":
    case "bigint":
    case "bigserial":
      base = "int";
      break;
    case "decimal":
      base = "Decimal";
      imp = "from decimal import Decimal";
      break;
    case "float":
    case "double":
      base = "float";
      break;
    case "boolean":
      base = "bool";
      break;
    case "date":
      base = "date";
      imp = "from datetime import date";
      break;
    case "timestamp":
    case "timestamptz":
      base = "datetime";
      imp = "from datetime import datetime";
      break;
    case "uuid":
      base = "UUID";
      imp = "from uuid import UUID";
      break;
    case "json":
      base = "dict[str, Any]";
      imp = "from typing import Any";
      break;
    case "blob":
      base = "bytes";
      break;
  }
  if (col.isArray) base = `list[${base}]`;
  return { type: col.nullable ? `Optional[${base}]` : base, imp };
}

function csTypeOf(col: SqlColumnDef): string {
  let base = "string";
  let valueType = false;
  switch (col.canonicalType) {
    case "smallint":
      base = "short";
      valueType = true;
      break;
    case "integer":
    case "serial":
      base = "int";
      valueType = true;
      break;
    case "bigint":
    case "bigserial":
      base = "long";
      valueType = true;
      break;
    case "decimal":
      base = "decimal";
      valueType = true;
      break;
    case "float":
      base = "float";
      valueType = true;
      break;
    case "double":
      base = "double";
      valueType = true;
      break;
    case "boolean":
      base = "bool";
      valueType = true;
      break;
    case "date":
    case "timestamp":
      base = "DateTime";
      valueType = true;
      break;
    case "timestamptz":
      base = "DateTimeOffset";
      valueType = true;
      break;
    case "uuid":
      base = "Guid";
      valueType = true;
      break;
    case "blob":
      base = "byte[]";
      break;
  }
  return col.nullable ? (valueType ? `${base}?` : `${base}?`) : base;
}

function ktTypeOf(col: SqlColumnDef): string {
  let base = "String";
  switch (col.canonicalType) {
    case "smallint":
      base = "Short";
      break;
    case "integer":
    case "serial":
      base = "Int";
      break;
    case "bigint":
    case "bigserial":
      base = "Long";
      break;
    case "decimal":
      base = "Double";
      break;
    case "float":
      base = "Float";
      break;
    case "double":
      base = "Double";
      break;
    case "boolean":
      base = "Boolean";
      break;
    case "blob":
      base = "ByteArray";
      break;
  }
  if (col.isArray) base = `List<${base}>`;
  return col.nullable ? `${base}?` : base;
}

function goTypeOf(col: SqlColumnDef): { type: string; needsTime: boolean } {
  let base = "string";
  let needsTime = false;
  switch (col.canonicalType) {
    case "smallint":
      base = "int16";
      break;
    case "integer":
    case "serial":
      base = "int32";
      break;
    case "bigint":
    case "bigserial":
      base = "int64";
      break;
    case "float":
      base = "float32";
      break;
    case "double":
    case "decimal":
      base = "float64";
      break;
    case "boolean":
      base = "bool";
      break;
    case "date":
    case "timestamp":
    case "timestamptz":
      base = "time.Time";
      needsTime = true;
      break;
    case "blob":
      base = "[]byte";
      break;
  }
  if (col.isArray) return { type: `[]${base}`, needsTime };
  return { type: col.nullable && base !== "[]byte" ? `*${base}` : base, needsTime };
}

function phpTypeOf(col: SqlColumnDef): string {
  let base = "string";
  switch (col.canonicalType) {
    case "smallint":
    case "integer":
    case "serial":
    case "bigint":
    case "bigserial":
      base = "int";
      break;
    case "float":
    case "double":
      base = "float";
      break;
    case "boolean":
      base = "bool";
      break;
    case "json":
      base = "array";
      break;
  }
  if (col.isArray) base = "array";
  return col.nullable ? `?${base}` : base;
}

export const modelGenTools: Record<string, SqlTool> = {
  "sql-to-java-entity": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const pkg = (opts.str("packageName", "com.example.entity") ?? "").replace(/[^A-Za-z0-9_.]/g, "");
      const includeJpa = opts.bool("includeJpaAnnotations", false);
      const tables = requireTables(source, dialect);
      const imports = new Set<string>();
      const blocks: string[] = [];

      if (includeJpa) {
        ["jakarta.persistence.Column", "jakarta.persistence.Entity", "jakarta.persistence.Id", "jakarta.persistence.Table"].forEach((i) =>
          imports.add(i),
        );
      }

      tables.forEach((tbl, idx) => {
        const cls = toPascal(tbl.name);
        const vis = idx === 0 ? "public " : "";
        const fields = tbl.columns.map((col) => {
          const jt = javaTypeOf(col);
          if (jt.imp) imports.add(jt.imp);
          const fName = toCamel(col.name);
          const anns: string[] = [];
          if (includeJpa) {
            if (col.primaryKey) anns.push("    @Id");
            anns.push(`    @Column(name = ${JSON.stringify(col.name)}, nullable = ${col.nullable})`);
          }
          const getter = `get${toPascal(col.name)}`;
          const setter = `set${toPascal(col.name)}`;
          return {
            decl: `${anns.length ? anns.join("\n") + "\n" : ""}    private ${jt.type} ${fName};`,
            acc: `    public ${jt.type} ${getter}() { return this.${fName}; }\n    public void ${setter}(${jt.type} ${fName}) { this.${fName} = ${fName}; }`,
          };
        });
        const head = includeJpa ? `@Entity\n@Table(name = ${JSON.stringify(tbl.name)})\n` : `// Table: ${tbl.name}\n`;
        blocks.push(
          `${head}${vis}class ${cls} {\n${fields.map((f) => f.decl).join("\n\n")}\n\n${fields.map((f) => f.acc).join("\n\n")}\n}`,
        );
      });

      const code = [
        ...(pkg ? [`package ${pkg};`, ""] : []),
        ...[...imports].sort().map((i) => `import ${i};`),
        ...(imports.size ? [""] : []),
        blocks.join("\n\n"),
      ].join("\n");
      return new TextOut(code + "\n", `${toPascal(tables[0].name)}.java`, "text/plain", { dialect, tables: tables.length, includeJpa });
    },
    [
      dialectOpt(),
      { name: "packageName", type: "text", default: "com.example.entity" },
      { name: "includeJpaAnnotations", type: "boolean", default: false },
    ],
  ),

  "sql-to-java-dto": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const pkg = (opts.str("packageName", "com.example.dto") ?? "").replace(/[^A-Za-z0-9_.]/g, "");
      const suffix = (opts.str("suffix", "Dto") ?? "Dto").replace(/[^A-Za-z0-9_]/g, "");
      const tables = requireTables(source, dialect);
      const imports = new Set<string>();
      const blocks = tables.map((tbl, idx) => {
        const cls = `${toPascal(tbl.name)}${suffix}`;
        const vis = idx === 0 ? "public " : "";
        const params = tbl.columns.map((col) => {
          const jt = javaTypeOf(col);
          if (jt.imp) imports.add(jt.imp);
          return `    ${jt.type} ${toCamel(col.name)}`;
        });
        return `${vis}record ${cls}(\n${params.join(",\n")}\n) {}`;
      });
      const code = [
        ...(pkg ? [`package ${pkg};`, ""] : []),
        ...[...imports].sort().map((i) => `import ${i};`),
        ...(imports.size ? [""] : []),
        blocks.join("\n\n"),
      ].join("\n");
      return new TextOut(code + "\n", `${toPascal(tables[0].name)}${suffix}.java`, "text/plain", { dialect, tables: tables.length });
    },
    [dialectOpt(), { name: "packageName", type: "text", default: "com.example.dto" }, { name: "suffix", type: "text", default: "Dto" }],
  ),

  "sql-to-typescript": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const kind = opts.choice("kind", ["interface", "type"] as const, "interface");
      const readonlyFields = opts.bool("readonly", false);
      const camelCase = opts.bool("camelCase", false);
      const tables = requireTables(source, dialect);

      const blocks = tables.map((tbl) => {
        const name = toPascal(tbl.name);
        const ro = readonlyFields ? "readonly " : "";
        const body = tbl.columns
          .map((col) => {
            const key = camelCase ? toCamel(col.name) : col.name;
            const safeKey = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
            return `  ${ro}${safeKey}: ${tsTypeOf(col)};`;
          })
          .join("\n");
        return kind === "type" ? `export type ${name} = {\n${body}\n};` : `export interface ${name} {\n${body}\n}`;
      });
      return new TextOut(blocks.join("\n\n") + "\n", "models.ts", "text/typescript", { dialect, tables: tables.length });
    },
    [
      dialectOpt(),
      { name: "kind", type: "select", default: "interface", options: [{ value: "interface" }, { value: "type" }] },
      { name: "readonly", type: "boolean", default: false },
      { name: "camelCase", type: "boolean", default: false },
    ],
  ),

  "sql-to-python-model": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const style = opts.choice("style", ["dataclass", "typeddict"] as const, "dataclass");
      const tables = requireTables(source, dialect);
      const imports = new Set<string>(["from typing import Optional"]);
      if (style === "dataclass") imports.add("from dataclasses import dataclass");
      else imports.add("from typing import TypedDict");

      const blocks = tables.map((tbl) => {
        const cls = toPascal(tbl.name);
        const cols =
          style === "dataclass" ? [...tbl.columns.filter((c) => !c.nullable), ...tbl.columns.filter((c) => c.nullable)] : tbl.columns;
        const lines = cols.map((col) => {
          const pt = pyTypeOf(col);
          if (pt.imp) imports.add(pt.imp);
          const def = style === "dataclass" && col.nullable ? " = None" : "";
          return `    ${toSnake(col.name)}: ${pt.type}${def}`;
        });
        const head = style === "dataclass" ? `@dataclass\nclass ${cls}:` : `class ${cls}(TypedDict):`;
        return `${head}\n${lines.length ? lines.join("\n") : "    pass"}`;
      });
      const code = [...imports].sort().join("\n") + "\n\n\n" + blocks.join("\n\n\n") + "\n";
      return new TextOut(code, "models.py", "text/x-python", { dialect, tables: tables.length, style });
    },
    [dialectOpt(), { name: "style", type: "select", default: "dataclass", options: [{ value: "dataclass" }, { value: "typeddict" }] }],
  ),

  "sql-to-c-sharp-model": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const namespace = (opts.str("namespace", "App.Models") ?? "App.Models").replace(/[^A-Za-z0-9_.]/g, "") || "App.Models";
      const asRecord = opts.bool("useRecord", false);
      const tables = requireTables(source, dialect);
      const blocks = tables.map((tbl) => {
        const cls = toPascal(tbl.name);
        const props = tbl.columns.map((col) => {
          const csT = csTypeOf(col);
          const init =
            !col.nullable && csT === "string" ? " = string.Empty;" : !col.nullable && csT === "byte[]" ? " = Array.Empty<byte>();" : "";
          return `    public ${csT} ${toPascal(col.name)} { get; set; }${init}`;
        });
        return `public ${asRecord ? "record" : "class"} ${cls}\n{\n${props.join("\n")}\n}`;
      });
      const code = `using System;\n\nnamespace ${namespace};\n\n${blocks.join("\n\n")}\n`;
      return new TextOut(code, `${toPascal(tables[0].name)}.cs`, "text/plain", { dialect, tables: tables.length });
    },
    [dialectOpt(), { name: "namespace", type: "text", default: "App.Models" }, { name: "useRecord", type: "boolean", default: false }],
  ),

  "sql-to-kotlin-model": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const pkg = (opts.str("packageName", "com.example.model") ?? "").replace(/[^A-Za-z0-9_.]/g, "");
      const tables = requireTables(source, dialect);
      const blocks = tables.map((tbl) => {
        const cls = toPascal(tbl.name);
        const props = tbl.columns.map((col) => {
          const ktT = ktTypeOf(col);
          return `    val ${toCamel(col.name)}: ${ktT}${col.nullable ? " = null" : ""}`;
        });
        return `data class ${cls}(\n${props.join(",\n")}\n)`;
      });
      const code = `${pkg ? `package ${pkg}\n\n` : ""}${blocks.join("\n\n")}\n`;
      return new TextOut(code, `${toPascal(tables[0].name)}.kt`, "text/plain", { dialect, tables: tables.length });
    },
    [dialectOpt(), { name: "packageName", type: "text", default: "com.example.model" }],
  ),

  "sql-to-go-struct": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const pkg = (opts.str("packageName", "models") ?? "models").replace(/[^A-Za-z0-9_]/g, "") || "models";
      const tables = requireTables(source, dialect);
      let needsTime = false;
      const blocks = tables.map((tbl) => {
        const cls = toPascal(tbl.name);
        const fields = tbl.columns.map((col) => {
          const gt = goTypeOf(col);
          if (gt.needsTime) needsTime = true;
          const tag = `\`db:${JSON.stringify(col.name)} json:${JSON.stringify(col.name + (col.nullable ? ",omitempty" : ""))}\``;
          return `\t${toPascal(col.name)} ${gt.type} ${tag}`;
        });
        return `type ${cls} struct {\n${fields.join("\n")}\n}`;
      });
      const code = `package ${pkg}\n\n${needsTime ? 'import "time"\n\n' : ""}${blocks.join("\n\n")}\n`;
      return new TextOut(code, "models.go", "text/plain", { dialect, tables: tables.length });
    },
    [dialectOpt(), { name: "packageName", type: "text", default: "models" }],
  ),

  "sql-to-php-model": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const namespace = (opts.str("namespace", "App\\Models") ?? "App\\Models").replace(/[^A-Za-z0-9_\\]/g, "");
      const tables = requireTables(source, dialect);
      const blocks = tables.map((tbl) => {
        const cls = toPascal(tbl.name);
        const props = tbl.columns.map((col) => {
          const pt = phpTypeOf(col);
          const def = col.nullable ? " = null" : "";
          return `    public ${pt} $${toCamel(col.name)}${def};`;
        });
        return `class ${cls}\n{\n${props.join("\n")}\n}`;
      });
      const code = `<?php\n\ndeclare(strict_types=1);\n\n${namespace ? `namespace ${namespace};\n\n` : ""}${blocks.join("\n\n")}\n`;
      return new TextOut(code, `${toPascal(tables[0].name)}.php`, "text/plain", { dialect, tables: tables.length });
    },
    [dialectOpt(), { name: "namespace", type: "text", default: "App\\Models" }],
  ),
};
