/* JSON Tools: the language renderers. Each takes the shared model from infer.ts and writes source code as text (it is never run). */
import { Opts } from "../shared/opts";
import { E, J, isObj } from "./core";
import { ClassDef, FieldDef, Model, Style, TRef, ident, inferModel, q } from "./infer";

export interface Ctx {
  m: Model;
  o: Opts;
  ind: string;
  root: string;
}
type Render = (c: Ctx) => string;
export interface Fld extends FieldDef {
  id: string;
}

/** Fields with unique, safe names for one language. */
export function fields(c: ClassDef, style: Style, lang: string, ascii = false): Fld[] {
  const seen = new Map<string, number>();
  return c.fields.map((f) => {
    let id = ident(f.key, style, lang, ascii);
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    if (n) id = `${id}_${n + 1}`;
    return { ...f, id };
  });
}
export const indentOpt = (o: Opts) => {
  const v = o.str("indent", "2") ?? "2";
  return v === "tab" ? "\t" : " ".repeat(Number(v) || 2);
};
export function makeCtx(value: J, o: Opts, defaultRoot = "Root"): Ctx {
  const root = (o.str("rootName", defaultRoot) ?? defaultRoot).replace(/[^\p{L}\p{N}_]/gu, "") || defaultRoot;
  const m = inferModel(value, { rootName: root, dates: o.bool("dates", false) });
  if (o.bool("sortFields", false)) {
    for (const cl of m.classes) cl.fields.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  }
  const mode = o.str("fieldMode", "infer");
  if (mode === "required" || mode === "nullable") {
    for (const cl of m.classes)
      for (const f of cl.fields) {
        f.optional = false;
        f.nullable = mode === "nullable";
      }
  }
  return { m, o, ind: indentOpt(o), root };
}
const rootCls = (c: Ctx): string => (c.m.root.k === "obj" ? c.m.root.name : c.m.root.k === "arr" ? "" : "");
const need = (c: Ctx, what = "an object or a list of objects") => {
  if (!c.m.classes.length)
    throw E("NEED_OBJECT", `This generator needs ${what}. A single value such as a number has no fields to describe.`);
};

// -------------------------------------------------------------------------------------------- TypeScript / JavaScript
const tsType = (t: TRef, o: Opts): string =>
  t.k === "string"
    ? "string"
    : t.k === "int" || t.k === "float"
      ? "number"
      : t.k === "bool"
        ? "boolean"
        : t.k === "date"
          ? "string"
          : t.k === "any"
            ? o.bool("unknown", false)
              ? "unknown"
              : "any"
            : t.k === "arr"
              ? t.of.k === "obj" || t.of.k === "any" || /\|/.test(tsType(t.of, o))
                ? `${tsType(t.of, o)}[]`
                : `${tsType(t.of, o)}[]`
              : t.name;
const typescript: Render = (c) => {
  need(c);
  const o = c.o,
    asType = o.str("kind", "interface") === "type",
    ex = o.bool("export", true) ? "export " : "",
    ro = o.bool("readonly", false) ? "readonly " : "",
    semi = o.bool("semicolons", true) ? ";" : "";
  const nullStyle = o.str("nulls", "union") ?? "union";
  const blocks = c.m.classes.map((cl) => {
    const body = cl.fields
      .map((f) => {
        const key = /^[A-Za-z_$][\w$]*$/.test(f.key) ? f.key : q(f.key);
        const base = tsType(f.type, o);
        const ty = f.nullable && nullStyle === "union" && base !== "any" && base !== "unknown" ? `${base} | null` : base;
        return `${c.ind}${ro}${key}${o.bool("allOptional", false) || f.optional || (f.nullable && nullStyle === "optional") ? "?" : ""}: ${ty}${semi}`;
      })
      .join("\n");
    return asType ? `${ex}type ${cl.name} = {\n${body}\n}${semi}` : `${ex}interface ${cl.name} {\n${body}\n}`;
  });
  const top = c.m.root.k === "arr" ? `\n\n${ex}type ${c.root}List = ${tsType(c.m.root, o)}${semi}` : "";
  return blocks.join("\n\n") + top;
};
const jsdoc: Render = (c) => {
  const o = c.o;
  if (o.str("kind", "typedef") === "class") {
    need(c);
    return c.m.classes
      .map((cl) => {
        const fs = fields(cl, "camel", "ts");
        return `class ${cl.name} {\n${c.ind}constructor(data = {}) {\n${fs.map((f) => `${c.ind}${c.ind}this.${f.id} = data[${q(f.key)}]${f.type.k === "obj" ? ` ? new ${f.type.name}(data[${q(f.key)}]) : null` : f.type.k === "arr" && f.type.of.k === "obj" ? ` ? data[${q(f.key)}].map((x) => new ${f.type.of.name}(x)) : []` : ""};`).join("\n")}\n${c.ind}}\n}`;
      })
      .join("\n\n");
  }
  need(c);
  const jt = (t: TRef): string =>
    t.k === "string" || t.k === "date"
      ? "string"
      : t.k === "int" || t.k === "float"
        ? "number"
        : t.k === "bool"
          ? "boolean"
          : t.k === "any"
            ? "*"
            : t.k === "arr"
              ? `Array<${jt(t.of)}>`
              : t.name;
  return c.m.classes
    .map(
      (cl) =>
        `/**\n * @typedef {Object} ${cl.name}\n${cl.fields.map((f) => ` * @property {${jt(f.type)}${f.nullable ? "|null" : ""}} ${f.optional ? `[${f.key}]` : f.key}`).join("\n")}\n */`,
    )
    .join("\n\n");
};

// -------------------------------------------------------------------------------------------- Java family
const javaType = (t: TRef): string =>
  t.k === "string"
    ? "String"
    : t.k === "int"
      ? "Long"
      : t.k === "float"
        ? "Double"
        : t.k === "bool"
          ? "Boolean"
          : t.k === "date"
            ? "java.time.OffsetDateTime"
            : t.k === "any"
              ? "Object"
              : t.k === "arr"
                ? `List<${javaType(t.of)}>`
                : t.name;
export function java(c: Ctx, mode: "class" | "record" | "lombok" | "dto" | "entity"): string {
  need(c);
  const o = c.o;
  const pkg = (o.str("package", "") ?? "").trim();
  const jack = o.bool("jackson", true);
  const suffix = mode === "dto" ? (o.str("suffix", "Dto") ?? "Dto") : "";
  const nm = (n: string) => (mode === "dto" && n !== "" ? n + suffix : n);
  const jt = (t: TRef): string => (t.k === "arr" ? `List<${jt(t.of)}>` : t.k === "obj" ? nm(t.name) : javaType(t));
  const asRecord = mode === "record" || (mode === "dto" && o.str("style", "record") === "record");
  const lombok = mode === "lombok" || (mode === "dto" && o.str("style", "record") === "lombok");
  const valid = mode === "dto" && o.bool("validation", false);
  const imports = new Set<string>();
  const needsList = c.m.classes.some((cl) => cl.fields.some((f) => JSON.stringify(f.type).includes('"arr"')));
  if (needsList) imports.add("java.util.List");
  if (jack) imports.add("com.fasterxml.jackson.annotation.JsonProperty");
  if (lombok) {
    imports.add("lombok.Data");
    if (o.bool("builder", false)) imports.add("lombok.Builder");
    imports.add("lombok.NoArgsConstructor");
    imports.add("lombok.AllArgsConstructor");
  }
  if (valid) {
    imports.add("jakarta.validation.Valid");
    imports.add("jakarta.validation.constraints.NotNull");
  }
  if (mode === "entity") {
    [
      "jakarta.persistence.Entity",
      "jakarta.persistence.Table",
      "jakarta.persistence.Column",
      "jakarta.persistence.Id",
      "jakarta.persistence.Embedded",
    ].forEach((x) => imports.add(x));
  }
  const mode2 = o.str("fieldMode", "infer");
  const presence = mode2 === "required" ? "@NotNull " : mode2 === "nullable" ? "@Nullable " : "";
  if (mode2 === "required") imports.add("jakarta.validation.constraints.NotNull");
  if (mode2 === "nullable") imports.add("jakarta.annotation.Nullable");
  const pk = (o.str("primaryKey", "") ?? "").trim();
  const blocks: string[] = [];
  c.m.classes.forEach((cl, idx) => {
    const fs = fields(cl, "camel", "java", true);
    const isRoot = idx === 0;
    // The download is one .java file, so only the root class may be public.
    const visibility = isRoot || !o.bool("singleFile", true) ? "public " : "";
    const ann = (f: Fld) => (jack ? `@JsonProperty(${q(f.key)}) ` : "");
    const name = nm(cl.name);
    if (mode === "entity") {
      const simple = fs.filter((f) => f.type.k !== "obj" && f.type.k !== "arr");
      const table = (o.str("table", "") ?? "").trim() || ident(c.root, "snake", "sql", true);
      if (!isRoot) return;
      if (pk && !simple.some((f) => f.key === pk || f.id === pk))
        throw E("PRIMARY_KEY", `The primary key "${pk}" is not one of the simple fields of this JSON.`);
      const body = simple
        .map(
          (f) =>
            `${c.ind}${pk && (f.key === pk || f.id === pk) ? `@Id\n${c.ind}` : ""}${presence ? `${presence.trim()}\n${c.ind}` : ""}@Column(name = ${q(ident(f.key, "snake", "sql", true))})\n${c.ind}private ${javaType(f.type)} ${f.id};`,
        )
        .join("\n\n");
      const skipped = fs.length - simple.length;
      blocks.push(
        `@Entity\n@Table(name = ${q(table)})\n${o.bool("lombok", false) ? "@Data\n" : ""}public class ${name} {\n${body}\n${skipped ? `\n${c.ind}// ${skipped} nested field(s) were left out: decide yourself whether they are relations or separate tables.\n` : ""}}`,
      );
      if (!pk) blocks.push('// No primary key was chosen. Add the option "Primary key field" so an @Id is generated.');
      if (o.bool("lombok", false)) imports.add("lombok.Data");
      return;
    }
    const v = (f: Fld) => (valid && f.type.k === "obj" ? "@Valid " : "") + presence;
    if (asRecord)
      blocks.push(`${visibility}record ${name}(\n${fs.map((f) => `${c.ind}${ann(f)}${v(f)}${jt(f.type)} ${f.id}`).join(",\n")}\n) {}`);
    else if (lombok)
      blocks.push(
        `@Data\n${o.bool("builder", false) ? "@Builder\n" : ""}@NoArgsConstructor\n@AllArgsConstructor\n${visibility}class ${name} {\n${fs.map((f) => `${c.ind}${ann(f)}${v(f)}private ${jt(f.type)} ${f.id};`).join("\n")}\n}`,
      );
    else {
      const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
      const getset = o.bool("accessors", true)
        ? "\n\n" +
          fs
            .map(
              (f) =>
                `${c.ind}public ${jt(f.type)} get${cap(f.id)}() { return ${f.id}; }\n${c.ind}public void set${cap(f.id)}(${jt(f.type)} ${f.id}) { this.${f.id} = ${f.id}; }`,
            )
            .join("\n\n")
        : "";
      blocks.push(
        `${visibility}class ${name} {\n${fs.map((f) => `${c.ind}${ann(f)}${v(f)}private ${jt(f.type)} ${f.id};`).join("\n")}${getset}\n}`,
      );
    }
  });
  void rootCls;
  const head =
    (pkg ? `package ${pkg};\n\n` : "") +
    [...imports]
      .sort()
      .map((i) => `import ${i};`)
      .join("\n") +
    (imports.size ? "\n\n" : "");
  return head + blocks.join("\n\n");
}

// -------------------------------------------------------------------------------------------- the other languages
const simple = (
  c: Ctx,
  lang: string,
  style: Style,
  ascii: boolean,
  mapT: (t: TRef, nullable: boolean) => string,
  open: (cl: ClassDef) => string,
  line: (f: Fld, ty: string, c: Ctx) => string,
  close: (cl: ClassDef) => string,
  join = "\n",
): string => {
  need(c);
  return c.m.classes
    .map(
      (cl) =>
        `${open(cl)}\n${fields(cl, style, lang, ascii)
          .map((f) => line(f, mapT(f.type, f.nullable || f.optional), c))
          .join(join)}\n${close(cl)}`,
    )
    .join("\n\n");
};

const pyType = (t: TRef): string =>
  t.k === "string"
    ? "str"
    : t.k === "int"
      ? "int"
      : t.k === "float"
        ? "float"
        : t.k === "bool"
          ? "bool"
          : t.k === "date"
            ? "datetime"
            : t.k === "any"
              ? "Any"
              : t.k === "arr"
                ? `List[${pyType(t.of)}]`
                : t.name;
const python: Render = (c) => {
  const kind = c.o.str("kind", "dataclass") ?? "dataclass";
  if (kind === "dict") {
    return pyLiteral(JSON.parse(c.o.str("input", "null") ?? "null") as J, 0, c.ind);
  }
  return pythonModels(c, kind as "dataclass" | "pydantic" | "typeddict");
};
export function pyLiteral(v: J, depth: number, ind: string): string {
  if (v === null) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") return q(v).replace(/\\u([0-9a-f]{4})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  const pad = ind.repeat(depth + 1),
    end = ind.repeat(depth);
  if (Array.isArray(v)) return v.length ? `[\n${v.map((x) => pad + pyLiteral(x, depth + 1, ind)).join(",\n")}\n${end}]` : "[]";
  const ks = Object.keys(v as object);
  return ks.length
    ? `{\n${ks.map((k) => `${pad}${q(k)}: ${pyLiteral((v as { [k: string]: J })[k], depth + 1, ind)}`).join(",\n")}\n${end}}`
    : "{}";
}
export function pythonModels(c: Ctx, kind: "dataclass" | "pydantic" | "typeddict"): string {
  need(c);
  const pyt = (t: TRef, nullable: boolean): string => {
    const b = pyType(t);
    return nullable ? `Optional[${b}]` : b;
  };
  const imports = ["from typing import Any, List, Optional"];
  if (c.m.classes.some((cl) => cl.fields.some((f) => JSON.stringify(f.type).includes('"date"'))))
    imports.push("from datetime import datetime");
  if (kind === "dataclass") imports.unshift("from dataclasses import dataclass");
  if (kind === "pydantic") imports.push("from pydantic import BaseModel, Field");
  if (kind === "typeddict") imports.push("from typing import TypedDict");
  // The JSON tools show the main class first; other converters sharing this renderer keep dependencies first.
  const rootFirst = c.o.bool("rootFirst", false);
  const blocks = (rootFirst ? c.m.classes : [...c.m.classes].reverse()).map((cl) => {
    const fs = fields(cl, "snake", "python", true);
    const sorted =
      kind === "dataclass" ? [...fs.filter((f) => !f.optional && !f.nullable), ...fs.filter((f) => f.optional || f.nullable)] : fs;
    const body = sorted
      .map((f) => {
        const ty = pyt(f.type, f.nullable || f.optional);
        if (kind === "pydantic")
          return `${c.ind}${f.id}: ${ty}${f.optional || f.nullable ? " = None" : ""}${f.id !== f.key ? (f.optional || f.nullable ? "" : ` = Field(alias=${q(f.key)})`) : ""}`.replace(
            / = None = Field/,
            " = Field",
          );
        if (kind === "dataclass") return `${c.ind}${f.id}: ${ty}${f.optional || f.nullable ? " = None" : ""}`;
        return `${c.ind}${f.id}: ${ty}`;
      })
      .join("\n");
    const head =
      kind === "dataclass"
        ? `@dataclass${c.o.bool("frozen", false) ? "(frozen=True)" : ""}\nclass ${cl.name}:`
        : kind === "pydantic"
          ? `class ${cl.name}(BaseModel):`
          : `class ${cl.name}(TypedDict, total=False):`;
    const alias =
      kind === "pydantic" && fs.some((f) => f.id !== f.key) ? `\n\n${c.ind}class Config:\n${c.ind}${c.ind}populate_by_name = True` : "";
    return `${head}\n${body || c.ind + "pass"}${alias}`;
  });
  const note =
    kind === "dataclass" && c.m.classes.some((cl) => cl.fields.some((f) => f.key !== ident(f.key, "snake", "python", true)))
      ? "# Note: some JSON keys were renamed to valid Python names, so build objects field by field instead of passing the raw dict.\n\n"
      : "";
  const head = rootFirst ? ["from __future__ import annotations", "", ...imports] : imports;
  return head.join("\n") + "\n\n\n" + note + blocks.join("\n\n\n");
}

const goType = (t: TRef, ptr: boolean): string => {
  const b =
    t.k === "string"
      ? "string"
      : t.k === "int"
        ? "int64"
        : t.k === "float"
          ? "float64"
          : t.k === "bool"
            ? "bool"
            : t.k === "date"
              ? "time.Time"
              : t.k === "any"
                ? "interface{}"
                : t.k === "arr"
                  ? `[]${goType(t.of, false)}`
                  : t.name;
  return ptr && t.k !== "arr" && t.k !== "any" ? "*" + b : b;
};
const go: Render = (c) => {
  const ptr = c.o.bool("pointers", false) || c.o.str("fieldMode", "infer") === "nullable";
  const timeUsed = c.m.classes.some((cl) => cl.fields.some((f) => JSON.stringify(f.type).includes('"date"')));
  const body = simple(
    c,
    "go",
    "pascal",
    true,
    (t, n) => goType(t, ptr && n),
    (cl) => `type ${cl.name} struct {`,
    (f, ty) => {
      const tag = `json:${q(f.key + (f.optional || c.o.bool("omitEmpty", false) ? ",omitempty" : ""))}`;
      const literal = tag.includes("`") ? q(tag) : "`" + tag + "`";
      return `${c.ind}${f.id} ${ty} ${literal}`;
    },
    () => "}",
  );
  return `package ${(c.o.str("package", "main") ?? "main").trim() || "main"}\n\n${timeUsed ? 'import "time"\n\n' : ""}${body}`;
};

const ktType = (t: TRef, n: boolean): string => {
  const b =
    t.k === "string" || t.k === "date"
      ? "String"
      : t.k === "int"
        ? "Long"
        : t.k === "float"
          ? "Double"
          : t.k === "bool"
            ? "Boolean"
            : t.k === "any"
              ? "Any"
              : t.k === "arr"
                ? `List<${ktType(t.of, false)}>`
                : t.name;
  return n ? b + "?" : b;
};
const kotlin: Render = (c) => {
  const lib = c.o.str("library", "gson") ?? "gson";
  const ann = (k: string) =>
    lib === "kotlinx"
      ? `@SerialName(${q(k)}) `
      : lib === "moshi"
        ? `@Json(name = ${q(k)}) `
        : lib === "jackson"
          ? `@JsonProperty(${q(k)}) `
          : lib === "none"
            ? ""
            : `@SerializedName(${q(k)}) `;
  need(c);
  const imp =
    {
      gson: "import com.google.gson.annotations.SerializedName",
      kotlinx: "import kotlinx.serialization.SerialName\nimport kotlinx.serialization.Serializable",
      moshi: "import com.squareup.moshi.Json",
      jackson: "import com.fasterxml.jackson.annotation.JsonProperty",
    }[lib] ?? "";
  const blocks = c.m.classes.map((cl) =>
    !cl.fields.length
      ? `${lib === "kotlinx" ? "@Serializable\n" : ""}class ${cl.name}`
      : `${lib === "kotlinx" ? "@Serializable\n" : ""}data class ${cl.name}(\n${fields(cl, "camel", "kotlin")
          .map(
            (f) =>
              `${c.ind}${ann(f.key)}${c.o.bool("mutable", false) ? "var" : "val"} ${f.id}: ${ktType(f.type, f.nullable || f.optional)}${f.nullable || f.optional ? " = null" : ""}`,
          )
          .join(",\n")}\n)`,
  );
  return lib === "none" ? blocks.join("\n\n") : `${imp}\n\n${blocks.join("\n\n")}`;
};

const dartType = (t: TRef, n: boolean): string => {
  const b =
    t.k === "string"
      ? "String"
      : t.k === "int"
        ? "int"
        : t.k === "float"
          ? "double"
          : t.k === "bool"
            ? "bool"
            : t.k === "date"
              ? "DateTime"
              : t.k === "any"
                ? "dynamic"
                : t.k === "arr"
                  ? `List<${dartType(t.of, false)}>`
                  : t.name;
  return n && t.k !== "any" ? b + "?" : b;
};
const dart: Render = (c) => {
  need(c);
  const nullSafe = c.o.bool("nullSafety", true);
  const fj = c.o.bool("fromJson", true),
    tj = c.o.bool("toJson", true);
  return c.m.classes
    .map((cl) => {
      const style = c.o.str("fieldStyle", "camel");
      const immutable = c.o.bool("finalFields", true);
      const mode = c.o.str("fieldMode", "infer");
      const fs = fields(cl, style === "snake" || style === "keep" ? style : "camel", "dart").map((f) =>
        mode === "nullable" || mode === "required" ? { ...f, optional: false, nullable: mode === "nullable" } : f,
      );
      const ty = (f: Fld) => dartType(f.type, (nullSafe || mode === "nullable") && (f.nullable || f.optional));
      const from = (f: Fld) => {
        const j = `json[${q(f.key)}]`;
        const nul = f.nullable || f.optional;
        const t = f.type;
        if (t.k === "obj")
          return nul
            ? `${j} == null ? null : ${t.name}.fromJson(${j} as Map<String, dynamic>)`
            : `${t.name}.fromJson(${j} as Map<String, dynamic>)`;
        if (t.k === "arr" && t.of.k === "obj")
          return nul
            ? `(${j} as List?)?.map((e) => ${t.of.name}.fromJson(e as Map<String, dynamic>)).toList()`
            : `(${j} as List).map((e) => ${t.of.name}.fromJson(e as Map<String, dynamic>)).toList()`;
        if (t.k === "arr") return `(${j} as List${nul ? "?" : ""})${nul ? "?" : ""}.cast<${dartType(t.of, false)}>()`;
        if (t.k === "float") return nul ? `(${j} as num?)?.toDouble()` : `(${j} as num).toDouble()`;
        if (t.k === "date") return nul ? `${j} == null ? null : DateTime.parse(${j} as String)` : `DateTime.parse(${j} as String)`;
        return `${j} as ${ty(f)}`;
      };
      const to = (f: Fld) =>
        f.type.k === "obj"
          ? `${f.id}${f.nullable || f.optional ? "?" : ""}.toJson()`
          : f.type.k === "arr" && f.type.of.k === "obj"
            ? `${f.id}${f.nullable || f.optional ? "?" : ""}.map((e) => e.toJson()).toList()`
            : f.type.k === "date"
              ? `${f.id}${f.nullable || f.optional ? "?" : ""}.toIso8601String()`
              : f.id;
      const copy = c.o.bool("copyWith", false) && fs.length && !fs.some((f) => f.id === "copyWith")
        ? `\n${c.ind}${cl.name} copyWith({${fs.map((f) => `${dartType(f.type, true)} ${f.id}`).join(", ")}}) => ${cl.name}(\n${fs.map((f) => `${c.ind.repeat(2)}${f.id}: ${f.id} ?? this.${f.id},`).join("\n")}\n${c.ind});\n`
        : "";
      return `class ${cl.name} {\n${fs.map((f) => `${c.ind}${immutable ? "final " : ""}${ty(f)} ${f.id};`).join("\n")}\n\n${c.ind}${immutable ? "const " : ""}${cl.name}({${fs.map((f) => `${(nullSafe || mode === "required") && !(f.nullable || f.optional) ? "required " : ""}this.${f.id}`).join(", ")}});\n${fj ? `\n${c.ind}factory ${cl.name}.fromJson(Map<String, dynamic> json) => ${cl.name}(\n${fs.map((f) => `${c.ind}${c.ind}${f.id}: ${from(f)},`).join("\n")}\n${c.ind});\n` : ""}${tj ? `\n${c.ind}Map<String, dynamic> toJson() => {\n${fs.map((f) => `${c.ind}${c.ind}${q(f.key)}: ${to(f)},`).join("\n")}\n${c.ind}};\n` : ""}${copy}}`;
    })
    .join("\n\n");
};

const csType = (t: TRef, n: boolean): string => {
  const b =
    t.k === "string"
      ? "string"
      : t.k === "int"
        ? "long"
        : t.k === "float"
          ? "double"
          : t.k === "bool"
            ? "bool"
            : t.k === "date"
              ? "DateTime"
              : t.k === "any"
                ? "object"
                : t.k === "arr"
                  ? `List<${csType(t.of, false)}>`
                  : t.name;
  return n && t.k !== "string" && t.k !== "any" && t.k !== "arr" && t.k !== "obj" ? b + "?" : b;
};
const csharp: Render = (c) => {
  const lib = c.o.str("library", "system") ?? "system";
  const ns = (c.o.str("namespace", "") ?? "").trim();
  const body = simple(
    c,
    "cs",
    "pascal",
    true,
    csType,
    (cl) => `public ${c.o.bool("record", false) ? "record" : "class"} ${cl.name}\n{`,
    (f, ty) =>
      `${c.ind}${lib === "newtonsoft" ? `[JsonProperty(${q(f.key)})] ` : `[JsonPropertyName(${q(f.key)})] `}public ${ty} ${f.id} { get; set; }`,
    () => "}",
  );
  const usings = `${lib === "newtonsoft" ? "using Newtonsoft.Json;" : "using System.Text.Json.Serialization;"}\nusing System.Collections.Generic;\n${c.m.classes.some((cl) => cl.fields.some((f) => JSON.stringify(f.type).includes('"date"'))) ? "using System;\n" : ""}`;
  return ns
    ? `${usings}\nnamespace ${ns}\n{\n${body
        .split("\n")
        .map((l) => (l ? c.ind + l : l))
        .join("\n")}\n}`
    : `${usings}\n${body}`;
};

const cppType = (t: TRef): string =>
  t.k === "string" || t.k === "date"
    ? "std::string"
    : t.k === "int"
      ? "long long"
      : t.k === "float"
        ? "double"
        : t.k === "bool"
          ? "bool"
          : t.k === "any"
            ? "nlohmann::json"
            : t.k === "arr"
              ? `std::vector<${cppType(t.of)}>`
              : t.name;
const cpp: Render = (c) => {
  need(c);
  const body = [...c.m.classes].reverse().map((cl) => {
    const fs = fields(cl, "snake", "cpp", true);
    return `struct ${cl.name} {\n${fs.map((f) => `${c.ind}${f.nullable || f.optional ? `std::optional<${cppType(f.type)}>` : cppType(f.type)} ${f.id};`).join("\n")}\n};\nNLOHMANN_DEFINE_TYPE_NON_INTRUSIVE${c.o.bool("useDefaults", true) ? "_WITH_DEFAULT" : ""}(${cl.name}, ${fs.map((f) => f.id).join(", ")})`;
  });
  return `#include <string>\n#include <vector>\n#include <optional>\n#include <nlohmann/json.hpp>\n\n// JSON keys: ${c.m.classes
    .flatMap((cl) => cl.fields.map((f) => f.key))
    .filter((k, i, a) => a.indexOf(k) === i)
    .join(
      ", ",
    )}\n// The macro below maps fields by their C++ names; rename them to match the JSON keys if they differ.\n\n${body.join("\n\n")}`;
};

const phpType = (t: TRef, n: boolean): string => {
  const b =
    t.k === "string" || t.k === "date"
      ? "string"
      : t.k === "int"
        ? "int"
        : t.k === "float"
          ? "float"
          : t.k === "bool"
            ? "bool"
            : t.k === "any"
              ? "mixed"
              : t.k === "arr"
                ? "array"
                : t.name;
  return n && t.k !== "any" ? "?" + b : b;
};
const php: Render = (c) => {
  need(c);
  const blocks = (c.o.bool("rootFirst", false) ? c.m.classes : [...c.m.classes].reverse()).map((cl) => {
    const fs = fields(cl, "camel", "php", true);
    return `${c.o.bool("finalClass", false) ? "final " : ""}class ${cl.name}\n{\n${fs.map((f) => `${c.ind}${f.type.k === "arr" && f.type.of.k !== "any" ? `/** @var ${f.type.of.k === "obj" ? f.type.of.name : phpType(f.type.of, false)}[] */\n${c.ind}` : ""}public ${phpType(f.type, f.nullable || f.optional)} $${f.id}${f.nullable || f.optional ? " = null" : ""};`).join("\n")}\n}`;
  });
  return `<?php\n\ndeclare(strict_types=1);\n\n${blocks.join("\n\n")}`;
};

const swType = (t: TRef, n: boolean): string => {
  const b =
    t.k === "string"
      ? "String"
      : t.k === "int"
        ? "Int"
        : t.k === "float"
          ? "Double"
          : t.k === "bool"
            ? "Bool"
            : t.k === "date"
              ? "Date"
              : t.k === "any"
                ? "AnyCodable"
                : t.k === "arr"
                  ? `[${swType(t.of, false)}]`
                  : t.name;
  return n ? b + "?" : b;
};
const swift: Render = (c) => {
  need(c);
  const blocks = c.m.classes.map((cl) => {
    const fs = fields(cl, "camel", "swift");
    const keys = fs.some((f) => f.id !== f.key);
    return `struct ${cl.name}: Codable {\n${fs.map((f) => `${c.ind}${c.o.bool("mutable", false) ? "var" : "let"} ${f.id}: ${swType(f.type, f.nullable || f.optional)}`).join("\n")}${keys ? `\n\n${c.ind}enum CodingKeys: String, CodingKey {\n${fs.map((f) => `${c.ind}${c.ind}case ${f.id}${f.id !== f.key ? ` = ${q(f.key)}` : ""}`).join("\n")}\n${c.ind}}` : ""}\n}`;
  });
  return (
    `import Foundation\n\n${blocks.join("\n\n")}` +
    (c.m.classes.some((cl) => cl.fields.some((f) => f.type.k === "any"))
      ? "\n\n// AnyCodable is not part of Swift: use a package such as AnyCodable, or replace it with a concrete type."
      : "")
  );
};

const rsType = (t: TRef, n: boolean): string => {
  const b =
    t.k === "string"
      ? "String"
      : t.k === "int"
        ? "i64"
        : t.k === "float"
          ? "f64"
          : t.k === "bool"
            ? "bool"
            : t.k === "date"
              ? "String"
              : t.k === "any"
                ? "serde_json::Value"
                : t.k === "arr"
                  ? `Vec<${rsType(t.of, false)}>`
                  : t.name;
  return n && t.k !== "any" ? `Option<${b}>` : b;
};
const rust: Render = (c) => {
  need(c);
  const blocks = c.m.classes.map(
    (cl) =>
      `#[derive(Debug,${c.o.bool("clone", false) ? " Clone," : ""} Serialize, Deserialize)]\npub struct ${cl.name} {\n${fields(cl, "snake", "rust", true)
        .map(
          (f) =>
            `${c.ind}${f.id !== f.key || f.nullable || f.optional ? `#[serde(${[f.id !== f.key ? `rename = ${q(f.key)}` : "", f.optional ? 'default, skip_serializing_if = "Option::is_none"' : ""].filter(Boolean).join(", ")})]\n${c.ind}` : ""}pub ${f.id}: ${rsType(f.type, f.nullable || f.optional)},`,
        )
        .join("\n")}\n}`,
  );
  return `use serde::{Deserialize, Serialize};\n\n${blocks.join("\n\n")}`;
};

const ruby: Render = (c) => {
  need(c);
  return c.m.classes
    .map((cl) => {
      const fs = fields(cl, "snake", "ruby", true);
      return `${c.o.bool("keywordInit", true) ? `${cl.name} = Struct.new(${fs.map((f) => ":" + f.id).join(", ")}, keyword_init: true)` : `${cl.name} = Struct.new(${fs.map((f) => ":" + f.id).join(", ")})`}\n${fs.some((f) => f.id !== f.key) ? `# JSON keys: ${fs.map((f) => `${f.id} = ${q(f.key)}`).join(", ")}\n` : ""}`;
    })
    .join("\n");
};
const scalaType = (t: TRef, n: boolean): string => {
  const b =
    t.k === "string" || t.k === "date"
      ? "String"
      : t.k === "int"
        ? "Long"
        : t.k === "float"
          ? "Double"
          : t.k === "bool"
            ? "Boolean"
            : t.k === "any"
              ? "Any"
              : t.k === "arr"
                ? `List[${scalaType(t.of, false)}]`
                : t.name;
  return n ? `Option[${b}]` : b;
};
const scala: Render = (c) => {
  need(c);
  return c.m.classes
    .map(
      (cl) =>
        `case class ${cl.name}(\n${fields(cl, "camel", "scala")
          .map((f) => `${c.ind}${f.id}: ${scalaType(f.type, f.nullable || f.optional)}${f.nullable || f.optional ? " = None" : ""}`)
          .join(",\n")}\n)`,
    )
    .join("\n\n");
};
const objcType = (t: TRef): string =>
  t.k === "string" || t.k === "date"
    ? "NSString *"
    : t.k === "int"
      ? "NSNumber *"
      : t.k === "float"
        ? "NSNumber *"
        : t.k === "bool"
          ? "NSNumber *"
          : t.k === "any"
            ? "id"
            : t.k === "arr"
              ? `NSArray<${t.of.k === "obj" ? t.of.name + " *" : objcType(t.of).includes("*") ? objcType(t.of) : "id"}> *`
              : `${t.name} *`;
const objc: Render = (c) => {
  need(c);
  // The classes refer to each other: forward-declare them so the header compiles whatever the order.
  const names = c.m.classes.map((cl) => cl.name);
  const head = names.length > 1 ? `@class ${names.join(", ")};\n\n` : "";
  return (
    head +
    c.m.classes
      .map(
        (cl) =>
          `@interface ${cl.name} : NSObject\n${fields(cl, "camel", "objc", true)
            .map(
              (f) =>
                `@property (nonatomic, ${f.type.k === "int" || f.type.k === "float" || f.type.k === "bool" ? "strong" : "copy"}, nullable) ${objcType(f.type)}${objcType(f.type).endsWith("*") ? "" : " "}${f.id};`,
            )
            .join("\n")}\n@end`,
      )
      .join("\n\n")
  );
};
const groovyType = (t: TRef): string =>
  t.k === "string" || t.k === "date"
    ? "String"
    : t.k === "int"
      ? "Long"
      : t.k === "float"
        ? "Double"
        : t.k === "bool"
          ? "Boolean"
          : t.k === "any"
            ? "Object"
            : t.k === "arr"
              ? `List<${groovyType(t.of)}>`
              : t.name;
const groovy: Render = (c) =>
  simple(
    c,
    "groovy",
    "camel",
    true,
    (t) => groovyType(t),
    (cl) => `${c.o.bool("canonical", false) ? "@groovy.transform.Canonical\n" : ""}class ${cl.name} {`,
    (f, ty) => `${c.ind}${ty} ${f.id}`,
    () => "}",
  );
const vbType = (t: TRef): string =>
  t.k === "string" || t.k === "date"
    ? "String"
    : t.k === "int"
      ? "Long"
      : t.k === "float"
        ? "Double"
        : t.k === "bool"
          ? "Boolean"
          : t.k === "any"
            ? "Object"
            : t.k === "arr"
              ? `List(Of ${vbType(t.of)})`
              : t.name;
const vb: Render = (c) => {
  need(c);
  return (
    "Imports System.Collections.Generic\n\n" +
    c.m.classes
      .map(
        (cl) =>
          `Public Class ${cl.name}\n${fields(cl, "pascal", "vb", true)
            .map((f) => {
              const optional = c.o.str("fieldMode", "infer") === "nullable" && ["int", "float", "bool"].includes(f.type.k);
              return `${c.ind}Public Property ${f.id} As ${vbType(f.type)}${optional ? "?" : ""}`;
            })
            .join("\n")}\nEnd Class`,
      )
      .join("\n\n")
  );
};
const elixir: Render = (c) => {
  need(c);
  return c.m.classes
    .map(
      (cl) =>
        `defmodule ${(c.o.str("module", "App") ?? "App").trim() || "App"}.${cl.name} do\n${c.ind}defstruct [${fields(
          cl,
          "snake",
          "elixir",
          true,
        )
          .map((f) => ":" + f.id)
          .join(", ")}]\nend`,
    )
    .join("\n\n");
};
const hsType = (t: TRef, n: boolean): string => {
  const b =
    t.k === "string" || t.k === "date"
      ? "Text"
      : t.k === "int"
        ? "Int"
        : t.k === "float"
          ? "Double"
          : t.k === "bool"
            ? "Bool"
            : t.k === "any"
              ? "Value"
              : t.k === "arr"
                ? `[${hsType(t.of, false)}]`
                : t.name;
  return n ? `Maybe ${b.includes(" ") ? `(${b})` : b}` : b;
};
const haskell: Render = (c) => {
  need(c);
  return (
    `{-# LANGUAGE DeriveGeneric, OverloadedStrings #-}\n\nimport Data.Aeson\nimport Data.Text (Text)\nimport GHC.Generics\n\n` +
    c.m.classes
      .map((cl) => {
        const fs = fields(cl, "camel", "haskell", true);
        const pre = cl.name[0].toLowerCase() + cl.name.slice(1);
        return `data ${cl.name} = ${cl.name}\n${fs.map((f, i) => `${c.ind}${i ? "," : "{"} ${pre}${f.id[0].toUpperCase() + f.id.slice(1)} :: ${hsType(f.type, f.nullable || f.optional)}`).join("\n")}\n${c.ind}} deriving (Show,${c.o.bool("deriveEq", false) ? " Eq," : ""} Generic)\n\ninstance FromJSON ${cl.name}\ninstance ToJSON ${cl.name}`;
      })
      .join("\n\n") +
    "\n\n-- Aeson maps field names literally: use fieldLabelModifier options if the JSON keys differ from these names."
  );
};

/** Value literal generators (Lua, Perl, R, JavaScript object). */
function literal(
  v: J,
  d: number,
  ind: string,
  f: {
    open: (a: boolean) => string;
    close: (a: boolean) => string;
    key: (k: string) => string;
    nul: string;
    t: string;
    fl: string;
    sep: string;
    str: (s: string) => string;
  },
): string {
  if (v === null) return f.nul;
  if (typeof v === "boolean") return v ? f.t : f.fl;
  if (typeof v === "number") return String(v);
  if (typeof v === "string") return f.str(v);
  const pad = ind.repeat(d + 1),
    end = ind.repeat(d);
  if (Array.isArray(v))
    return v.length
      ? `${f.open(true)}\n${v.map((x) => pad + literal(x, d + 1, ind, f)).join(",\n")}\n${end}${f.close(true)}`
      : f.open(true) + f.close(true);
  const ks = Object.keys(v);
  return ks.length
    ? `${f.open(false)}\n${ks.map((k) => `${pad}${f.key(k)}${f.sep}${literal((v as { [k: string]: J })[k], d + 1, ind, f)}`).join(",\n")}\n${end}${f.close(false)}`
    : f.open(false) + f.close(false);
}
export const luaLit = (v: J, ind: string) =>
  literal(v, 0, ind, {
    open: () => "{",
    close: () => "}",
    key: (k) => `[${q(k)}]`,
    nul: "nil",
    t: "true",
    fl: "false",
    sep: " = ",
    str: q,
  });
const perlQuote = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
export const perlLit = (v: J, ind: string) =>
  literal(v, 0, ind, {
    open: (a) => (a ? "[" : "{"),
    close: (a) => (a ? "]" : "}"),
    key: perlQuote,
    nul: "undef",
    t: "1",
    fl: "0",
    sep: " => ",
    str: perlQuote,
  });
export const rLit = (v: J, ind: string): string => {
  if (v === null) return "NULL";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") return q(v);
  const pad = ind;
  if (Array.isArray(v)) return `list(${v.map((x) => rLit(x, ind)).join(", ")})`;
  const ks = Object.keys(v);
  return `list(\n${ks
    .map(
      (k) =>
        `${pad}\`${k.replace(/`/g, "\\`")}\` = ${rLit((v as { [k: string]: J })[k], ind)
          .split("\n")
          .join("\n" + pad)}`,
    )
    .join(",\n")}\n)`;
};

export const RENDERERS: Record<string, Render> = {
  typescript,
  jsdoc,
  go,
  kotlin,
  dart,
  csharp,
  cpp,
  php,
  swift,
  rust,
  ruby,
  scala,
  objc,
  groovy,
  vb,
  elixir,
  haskell,
  python,
};
export { isObj };
