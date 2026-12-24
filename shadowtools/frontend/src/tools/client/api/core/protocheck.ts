/* Analysis on top of the .proto AST: validation, canonical formatting, a text tree, schema comparison with breaking-change rules, and schema generation from JSON. */
import {
  ProtoSyntaxError,
  indexSymbols,
  isScalar,
  msgEnums,
  msgFields,
  msgNested,
  msgReserved,
  parseProto,
  protoSyntax,
  topEnums,
  topMsgs,
  topServices,
  type Comments,
  type Enum,
  type Field,
  type Msg,
  type MsgItem,
  type ProtoFile,
  type Reserved,
  type Service,
} from "./protoparse";

export const MAX_FIELD_NUMBER = 536870911;

export interface Issue {
  severity: "error" | "warning" | "info";
  line: number;
  col: number;
  rule: string;
  message: string;
}

const KEY_TYPES = new Set([
  "int32",
  "int64",
  "uint32",
  "uint64",
  "sint32",
  "sint64",
  "fixed32",
  "fixed64",
  "sfixed32",
  "sfixed64",
  "bool",
  "string",
]);
const SNAKE = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
const PASCAL = /^[A-Z][A-Za-z0-9]*$/;
const UPPER_SNAKE = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/;

const inRanges = (n: number, rs: [number, number][]): boolean => rs.some(([a, b]) => n >= a && n <= b);

/** Parse + semantic checks. A syntax error is reported as the single error with its line and column. */
export function validateProto(src: string): { issues: Issue[]; file?: ProtoFile } {
  let file: ProtoFile;
  try {
    file = parseProto(src);
  } catch (e) {
    if (e instanceof ProtoSyntaxError)
      return { issues: [{ severity: "error", line: e.line, col: e.col, rule: "syntax", message: e.message }] };
    throw e;
  }
  const issues: Issue[] = [];
  const add = (severity: Issue["severity"], at: { line: number; col: number }, rule: string, message: string) =>
    issues.push({ severity, line: at.line, col: at.col, rule, message });
  const syn = protoSyntax(file);
  const origin = file.syntaxPos ?? { line: 1, col: 1 };
  if (!file.syntax && !file.edition)
    add("warning", origin, "syntax-missing", 'no `syntax = "proto3";` statement: protoc then assumes proto2');
  else if (file.syntax && file.syntax !== "proto2" && file.syntax !== "proto3")
    add("error", origin, "syntax-value", `unknown syntax "${file.syntax}" (use "proto2" or "proto3")`);
  if (file.package !== undefined && !/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/.test(file.package))
    add(
      "warning",
      file.packagePos ?? origin,
      "package-style",
      `package "${file.package}" should be lowercase dot-separated (for example acme.billing.v1)`,
    );
  if (!file.package)
    add("info", origin, "package-missing", "no package statement: all names live in the global namespace and may collide with other files");
  const seenImports = new Set<string>();
  for (const im of file.imports) {
    if (seenImports.has(im.path)) add("warning", im, "import-duplicate", `"${im.path}" is imported twice`);
    seenImports.add(im.path);
  }
  const { msgs, enums } = indexSymbols(file);
  const hasImports = file.imports.length > 0;

  const resolve = (name: string, scope: string): string | null => {
    if (isScalar(name)) return "scalar";
    if (name.startsWith(".")) return msgs.has(name.slice(1)) ? "message" : enums.has(name.slice(1)) ? "enum" : null;
    const parts = scope.split(".").filter(Boolean);
    for (let n = parts.length; n >= 0; n--) {
      const c = [...parts.slice(0, n), name].join(".");
      if (msgs.has(c)) return "message";
      if (enums.has(c)) return "enum";
    }
    return null;
  };
  const checkType = (type: string, scope: string, at: { line: number; col: number }, what: string) => {
    const r = resolve(type, scope);
    if (r) return r;
    if (/^google\.protobuf\./.test(type) || hasImports)
      add("info", at, "type-external", `${what} type "${type}" is not defined in this file: assumed to come from an import`);
    else add("error", at, "type-unknown", `${what} type "${type}" is not defined (no import provides it)`);
    return null;
  };

  const checkEnum = (e: Enum, scope: string) => {
    const names = new Map<string, number>();
    const aliasOk = e.options.some((o) => /^allow_alias\s*=\s*true$/.test(o));
    const byNum = new Map<number, string>();
    const reservedRanges = e.reserved.flatMap((r) => r.ranges);
    const reservedNames = new Set(e.reserved.flatMap((r) => r.names));
    if (!PASCAL.test(e.name)) add("warning", e, "enum-name-style", `enum "${e.name}" should be PascalCase`);
    if (!e.values.length) add("error", e, "enum-empty", `enum "${e.name}" has no values`);
    e.values.forEach((v, i) => {
      if (names.has(v.name)) add("error", v, "enum-duplicate-name", `enum value name "${v.name}" is already used in ${e.name}`);
      names.set(v.name, v.number);
      if (v.number < -2147483648 || v.number > 2147483647)
        add("error", v, "enum-number-range", `enum value ${v.number} does not fit in int32`);
      if (byNum.has(v.number) && !aliasOk)
        add(
          "error",
          v,
          "enum-duplicate-number",
          `value ${v.number} is used by "${byNum.get(v.number)}" and "${v.name}": add option allow_alias = true or change the number`,
        );
      if (!byNum.has(v.number)) byNum.set(v.number, v.name);
      if (inRanges(v.number, reservedRanges)) add("error", v, "enum-reserved-number", `enum value ${v.number} is reserved`);
      if (reservedNames.has(v.name)) add("error", v, "enum-reserved-name", `enum value name "${v.name}" is reserved`);
      if (!UPPER_SNAKE.test(v.name)) add("warning", v, "enum-value-style", `enum value "${v.name}" should be UPPER_SNAKE_CASE`);
      if (i === 0 && syn === "proto3" && v.number !== 0)
        add("error", v, "enum-first-zero", `the first value of an enum in proto3 must be 0 (found ${v.name} = ${v.number})`);
    });
    if (syn === "proto3" && !e.values.some((v) => v.number === 0) && e.values.length)
      add("error", e, "enum-zero-missing", `proto3 enum "${e.name}" needs a value with number 0 as the default`);
    const prefix = e.name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toUpperCase() + "_";
    if (
      e.values.length > 1 &&
      e.values[0].number === 0 &&
      !e.values[0].name.endsWith("UNSPECIFIED") &&
      !e.values[0].name.endsWith("UNKNOWN")
    )
      add("info", e.values[0], "enum-zero-name", `the zero value is best named ${prefix}UNSPECIFIED`);
    void scope;
  };

  const checkMsg = (m: Msg, scope: string, depth: number) => {
    const full = scope + m.name;
    if (!PASCAL.test(m.name)) add("warning", m, "message-name-style", `message "${m.name}" should be PascalCase`);
    const reserved = msgReserved(m);
    const rRanges = reserved.flatMap((r) => r.ranges);
    const rNames = new Set(reserved.flatMap((r) => r.names));
    for (const r of reserved) checkReserved(r, add, `message ${m.name}`);
    const fields = msgFields(m);
    const nums = new Map<number, Field>();
    const names = new Map<string, Field>();
    const jsonNames = new Map<string, Field>();
    for (const f of fields) {
      if (!Number.isInteger(f.number) || f.number < 1 || f.number > MAX_FIELD_NUMBER)
        add("error", f, "field-number-range", `field number ${f.number} of "${f.name}" must be between 1 and ${MAX_FIELD_NUMBER}`);
      else if (f.number >= 19000 && f.number <= 19999)
        add("error", f, "field-number-reserved", `field number ${f.number} is in 19000-19999, reserved for the protobuf implementation`);
      if (nums.has(f.number))
        add("error", f, "field-number-duplicate", `field number ${f.number} is used by both "${nums.get(f.number)!.name}" and "${f.name}"`);
      else nums.set(f.number, f);
      if (names.has(f.name)) add("error", f, "field-name-duplicate", `field name "${f.name}" is declared twice in ${m.name}`);
      else names.set(f.name, f);
      const json = f.name.replace(/_([a-z0-9])/g, (_x, c: string) => c.toUpperCase());
      if (jsonNames.has(json) && jsonNames.get(json)!.name !== f.name)
        add("error", f, "field-json-collision", `"${f.name}" and "${jsonNames.get(json)!.name}" both map to the JSON name "${json}"`);
      jsonNames.set(json, f);
      if (inRanges(f.number, rRanges))
        add("error", f, "field-reserved-number", `field number ${f.number} of "${f.name}" is in a reserved range of ${m.name}`);
      if (rNames.has(f.name)) add("error", f, "field-reserved-name", `field name "${f.name}" is reserved in ${m.name}`);
      if (!SNAKE.test(f.name)) add("warning", f, "field-name-style", `field "${f.name}" should be lower_snake_case`);
      if (f.label === "required")
        add(
          syn === "proto3" ? "error" : "warning",
          f,
          "field-required",
          syn === "proto3"
            ? `"required" does not exist in proto3 (field ${f.name})`
            : `"required" fields can never be removed or made optional safely (field ${f.name}): avoid`,
        );
      if (syn === "proto2" && !f.label && !f.map && !f.oneof)
        add("error", f, "field-label-missing", `proto2 fields need optional, required or repeated (field ${f.name})`);
      if (syn === "proto3" && f.options.some((o) => /^default\s*=/.test(o)))
        add("error", f, "field-default", `proto3 fields cannot have [default = ...] (field ${f.name})`);
      if (f.map) {
        if (!KEY_TYPES.has(f.map.key))
          add(
            "error",
            f,
            "map-key",
            `map key type "${f.map.key}" is invalid: use an integral type, bool or string (not float, bytes, enum or message)`,
          );
        if (f.label === "repeated") add("error", f, "map-repeated", `map fields cannot be repeated (field ${f.name})`);
        if (f.map.value.startsWith("map<")) add("error", f, "map-value", "a map value cannot be another map");
        checkType(f.map.value, full, f, "map value");
      } else {
        const r = checkType(f.type, full, f, "field");
        if (f.label === "repeated" && f.oneof) add("error", f, "oneof-repeated", `a oneof member cannot be repeated (field ${f.name})`);
        if (r === "enum" && syn === "proto3") {
          /* proto3 enum fields must reference an enum whose first value is 0, checked in checkEnum */
        }
      }
    }
    for (const it of m.items)
      if (it.k === "extensions" && syn === "proto3") add("error", m, "extensions-proto3", "extension ranges are not allowed in proto3");
    for (const o of m.items.filter((i): i is Extract<MsgItem, { k: "oneof" }> => i.k === "oneof"))
      if (!o.o.fields.length) add("error", o.o, "oneof-empty", `oneof "${o.o.name}" has no fields`);
    for (const e of msgEnums(m)) checkEnum(e, full + ".");
    for (const n of msgNested(m)) if (depth < 32) checkMsg(n, full + ".", depth + 1);
    const nested = new Set<string>();
    for (const n of [...msgNested(m).map((x) => x.name), ...msgEnums(m).map((x) => x.name)]) {
      if (nested.has(n)) add("error", m, "name-duplicate", `"${n}" is declared twice inside ${m.name}`);
      nested.add(n);
    }
    if (fields.length > 1) {
      const maxN = Math.max(...fields.map((f) => f.number));
      if (maxN > 2047 && fields.some((f) => f.number < 16)) void 0;
      const hot = fields.filter((f) => f.number > 15 && f.number < 2048).length;
      if (hot === fields.length && fields.length > 3)
        add(
          "info",
          m,
          "field-number-size",
          `all fields of ${m.name} use numbers 16 or higher: numbers 1-15 take one byte on the wire, keep them for the most frequent fields`,
        );
    }
  };

  const top = new Map<string, { line: number; col: number }>();
  for (const d of file.defs) {
    const nm = d.k === "msg" ? d.m : d.k === "enum" ? d.e : d.k === "service" ? d.s : null;
    if (nm) {
      if (top.has(nm.name)) add("error", nm, "name-duplicate", `"${nm.name}" is defined twice at the top level`);
      top.set(nm.name, nm);
    }
    if (d.k === "msg") checkMsg(d.m, file.package ? file.package + "." : "", 1);
    else if (d.k === "enum") checkEnum(d.e, "");
    else if (d.k === "service") checkService(d.s);
  }
  function checkService(s: Service) {
    if (!PASCAL.test(s.name)) add("warning", s, "service-name-style", `service "${s.name}" should be PascalCase`);
    if (!s.rpcs.length) add("warning", s, "service-empty", `service "${s.name}" has no rpc`);
    const seen = new Set<string>();
    for (const r of s.rpcs) {
      if (seen.has(r.name)) add("error", r, "rpc-duplicate", `rpc "${r.name}" is declared twice in ${s.name}`);
      seen.add(r.name);
      if (!PASCAL.test(r.name)) add("warning", r, "rpc-name-style", `rpc "${r.name}" should be PascalCase`);
      for (const [t, w] of [
        [r.req, "request"],
        [r.res, "response"],
      ] as const) {
        const k = checkType(t, file.package ?? "", r, `rpc ${r.name} ${w}`);
        if (k === "scalar" || k === "enum") add("error", r, "rpc-type", `rpc ${w} type "${t}" must be a message, not a ${k}`);
      }
      if (r.req === r.res && !r.reqStream && !r.resStream)
        add(
          "info",
          r,
          "rpc-same-type",
          `rpc ${r.name} uses the same message for request and response: separate ${r.name}Request / ${r.name}Response types evolve more safely`,
        );
      if (r.req.startsWith("google.protobuf.") || r.res.startsWith("google.protobuf."))
        add("info", r, "rpc-wkt", `rpc ${r.name} uses a well-known type directly: dedicated messages make later additions non-breaking`);
    }
  }
  for (const e of topEnums(file)) void e;
  for (const e of file.defs.flatMap((d) => (d.k === "extend" ? [d] : []))) void e;
  issues.sort((a, b) => a.line - b.line || a.col - b.col);
  return { issues, file };
}

function checkReserved(
  r: Reserved,
  add: (s: Issue["severity"], at: { line: number; col: number }, rule: string, m: string) => void,
  where: string,
): void {
  for (const [a, b] of r.ranges) {
    if (a > b) add("error", r, "reserved-range", `reserved range ${a} to ${b} in ${where} is reversed`);
    if (a < 1) add("error", r, "reserved-range", `reserved number ${a} in ${where} must be at least 1`);
    if (b > MAX_FIELD_NUMBER) add("error", r, "reserved-range", `reserved number ${b} in ${where} exceeds ${MAX_FIELD_NUMBER}`);
  }
  const sorted = [...r.ranges].sort((x, y) => x[0] - y[0]);
  for (let i = 1; i < sorted.length; i++)
    if (sorted[i][0] <= sorted[i - 1][1]) add("error", r, "reserved-overlap", `reserved ranges overlap in ${where}`);
  const names = new Set<string>();
  for (const n of r.names) {
    if (names.has(n)) add("warning", r, "reserved-name-duplicate", `reserved name "${n}" is listed twice in ${where}`);
    names.add(n);
  }
}

/* ------------------------------------------------------------------ formatter */

const comment = (c: Comments, ind: string): string[] =>
  c.lead.flatMap((l) => l.split("\n").map((x, i) => (i === 0 ? ind + x.trim() : ind + " " + x.trim())));
const trail = (c: Comments): string => (c.trail ? " " + c.trail : "");
const rangeText = (r: Reserved): string => {
  const parts = r.ranges.map(([a, b]) => (a === b ? String(a) : b === MAX_FIELD_NUMBER ? `${a} to max` : `${a} to ${b}`));
  const names = r.names.map((n) => JSON.stringify(n));
  return `reserved ${[...parts, ...names].join(", ")};`;
};
const optText = (o: string[]): string => (o.length ? ` [${o.join(", ")}]` : "");
const fieldText = (f: Field): string =>
  `${f.label ? f.label + " " : ""}${f.type} ${f.name} = ${f.number}${optText(f.options)};${trail(f.comments)}`;

function fmtEnum(e: Enum, ind: string, out: string[]) {
  out.push(...comment(e.comments, ind), `${ind}enum ${e.name} {${trail(e.comments)}`);
  const i2 = ind + "  ";
  for (const o of e.options) out.push(`${i2}option ${o};`);
  for (const r of e.reserved) out.push(...comment(r.comments, i2), i2 + rangeText(r) + trail(r.comments));
  for (const v of e.values) out.push(...comment(v.comments, i2), `${i2}${v.name} = ${v.number}${optText(v.options)};${trail(v.comments)}`);
  out.push(`${ind}}`);
}
function fmtMsg(m: Msg, ind: string, out: string[]) {
  out.push(...comment(m.comments, ind), `${ind}message ${m.name} {${trail(m.comments)}`);
  const i2 = ind + "  ";
  const opts = m.items.filter((i) => i.k === "option");
  const res = m.items.filter((i) => i.k === "reserved");
  const rest = m.items.filter((i) => i.k !== "option" && i.k !== "reserved");
  for (const o of opts) if (o.k === "option") out.push(...comment(o.comments, i2), `${i2}option ${o.text};`);
  for (const r of res) if (r.k === "reserved") out.push(...comment(r.r.comments, i2), i2 + rangeText(r.r) + trail(r.r.comments));
  let prevBlock = opts.length + res.length > 0;
  for (const it of rest) {
    const block = it.k === "msg" || it.k === "enum" || it.k === "oneof" || it.k === "extend";
    if (prevBlock || block) {
      if (out[out.length - 1] !== "" && !out[out.length - 1].endsWith("{")) out.push("");
    }
    if (it.k === "field") out.push(...comment(it.f.comments, i2), i2 + fieldText(it.f));
    else if (it.k === "oneof") {
      out.push(...comment(it.o.comments, i2), `${i2}oneof ${it.o.name} {`);
      for (const o of it.o.options) out.push(`${i2}  option ${o};`);
      for (const f of it.o.fields) out.push(...comment(f.comments, i2 + "  "), i2 + "  " + fieldText(f));
      out.push(`${i2}}`);
    } else if (it.k === "msg") fmtMsg(it.m, i2, out);
    else if (it.k === "enum") fmtEnum(it.e, i2, out);
    else if (it.k === "extensions") out.push(...comment(it.comments, i2), `${i2}extensions ${it.text};`);
    else if (it.k === "extend") {
      out.push(...comment(it.comments, i2), `${i2}extend ${it.type} {`);
      for (const f of it.fields) out.push(...comment(f.comments, i2 + "  "), i2 + "  " + fieldText(f));
      out.push(`${i2}}`);
    }
    prevBlock = block;
  }
  out.push(`${ind}}`);
}

/** Canonical formatting: header (syntax, package, sorted imports, options), then definitions separated by one blank line, 2-space indent. */
export function formatProto(file: ProtoFile, o: { sortImports?: boolean } = {}): string {
  const out: string[] = [];
  if (file.headComments.lead.length) out.push(...comment(file.headComments, ""), "");
  const head: string[] = [];
  if (file.syntax !== null) head.push(`syntax = "${file.syntax}";`);
  if (file.edition) head.push(`edition = "${file.edition}";`);
  if (head.length) out.push(...head, "");
  if (file.package) out.push(`package ${file.package};`, "");
  if (file.imports.length) {
    const ims = [...file.imports];
    if (o.sortImports !== false) ims.sort((a, b) => a.path.localeCompare(b.path));
    for (const im of ims) out.push(`import ${im.mod ? im.mod + " " : ""}"${im.path}";`);
    out.push("");
  }
  if (file.options.length) {
    for (const op of file.options) out.push(...comment(op.comments, ""), `option ${op.text};`);
    out.push("");
  }
  file.defs.forEach((d, i) => {
    if (d.k === "msg") fmtMsg(d.m, "", out);
    else if (d.k === "enum") fmtEnum(d.e, "", out);
    else if (d.k === "service") {
      const s = d.s;
      out.push(...comment(s.comments, ""), `service ${s.name} {${trail(s.comments)}`);
      for (const op of s.options) out.push(`  option ${op};`);
      for (const r of s.rpcs) {
        out.push(...comment(r.comments, "  "));
        const head2 = `  rpc ${r.name}(${r.reqStream ? "stream " : ""}${r.req}) returns (${r.resStream ? "stream " : ""}${r.res})`;
        out.push(r.options.length ? `${head2} {` : `${head2};${trail(r.comments)}`);
        if (r.options.length) {
          for (const op of r.options) out.push(`    option ${op};`);
          out.push("  }");
        }
      }
      out.push("}");
    } else {
      out.push(...comment(d.comments, ""), `extend ${d.type} {`);
      for (const f of d.fields) out.push(...comment(f.comments, "  "), "  " + fieldText(f));
      out.push("}");
    }
    if (i < file.defs.length - 1) out.push("");
  });
  return (
    out
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/^\n+/, "") + "\n"
  );
}

/* ------------------------------------------------------------------ tree view */

export function protoTree(file: ProtoFile): string {
  const out: string[] = [];
  out.push(`syntax: ${file.syntax ?? file.edition ?? "(none, proto2)"}`, `package: ${file.package ?? "(none)"}`);
  if (file.imports.length) out.push(`imports: ${file.imports.map((i) => i.path).join(", ")}`);
  const enumLines = (e: Enum, ind: string) => {
    out.push(`${ind}enum ${e.name}`);
    for (const v of e.values) out.push(`${ind}  ${v.name} = ${v.number}`);
    for (const r of e.reserved) out.push(`${ind}  ${rangeText(r)}`);
  };
  const walk = (m: Msg, ind: string) => {
    out.push(`${ind}message ${m.name}`);
    for (const it of m.items) {
      if (it.k === "field") out.push(`${ind}  ${it.f.number}: ${it.f.name} (${it.f.label ? it.f.label + " " : ""}${it.f.type})`);
      else if (it.k === "oneof") {
        out.push(`${ind}  oneof ${it.o.name}`);
        for (const f of it.o.fields) out.push(`${ind}    ${f.number}: ${f.name} (${f.type})`);
      } else if (it.k === "msg") walk(it.m, ind + "  ");
      else if (it.k === "enum") enumLines(it.e, ind + "  ");
      else if (it.k === "reserved") out.push(`${ind}  ${rangeText(it.r)}`);
    }
  };
  for (const d of file.defs) {
    if (d.k === "msg") walk(d.m, "");
    else if (d.k === "enum") enumLines(d.e, "");
    else if (d.k === "service") {
      out.push(`service ${d.s.name}`);
      for (const r of d.s.rpcs)
        out.push(
          `  rpc ${r.name}: ${r.reqStream ? "stream " : ""}${r.req} -> ${r.resStream ? "stream " : ""}${r.res}${r.reqStream && r.resStream ? "  [bidirectional streaming]" : r.reqStream ? "  [client streaming]" : r.resStream ? "  [server streaming]" : "  [unary]"}`,
        );
    }
  }
  return out.join("\n");
}

/* ------------------------------------------------------------------ comparison and breaking changes */

export interface Change {
  severity: "breaking" | "warning" | "info";
  rule: string;
  path: string;
  message: string;
}

/** Wire-compatibility classes from the protobuf language guide ("Updating a message type"). */
const WIRE_GROUPS: string[][] = [
  ["int32", "uint32", "int64", "uint64", "bool"],
  ["sint32", "sint64"],
  ["string", "bytes"],
  ["fixed32", "sfixed32"],
  ["fixed64", "sfixed64"],
];
const groupOf = (t: string): number => WIRE_GROUPS.findIndex((g) => g.includes(t));

function fieldKey(f: Field): string {
  return f.map ? `map<${f.map.key},${f.map.value}>` : f.type;
}
const shape = (f: Field): string => (f.map ? "map" : f.label === "repeated" ? "repeated" : "singular");

export function diffSchemas(a: ProtoFile, b: ProtoFile): Change[] {
  const ch: Change[] = [];
  const add = (severity: Change["severity"], rule: string, path: string, message: string) => ch.push({ severity, rule, path, message });
  if ((a.package ?? "") !== (b.package ?? ""))
    add(
      "breaking",
      "package-changed",
      "package",
      `package changed from "${a.package ?? ""}" to "${b.package ?? ""}": every fully-qualified type and gRPC method path changes (/pkg.Service/Method)`,
    );
  if ((a.syntax ?? "proto2") !== (b.syntax ?? "proto2"))
    add(
      "warning",
      "syntax-changed",
      "syntax",
      `syntax changed from ${a.syntax ?? "proto2"} to ${b.syntax ?? "proto2"}: presence, defaults and packed encoding rules differ`,
    );
  const opt = (f: ProtoFile, name: string) =>
    f.options
      .find((o) => o.text.startsWith(name + " ="))
      ?.text.split("=")[1]
      ?.trim();
  for (const name of ["java_package", "go_package", "csharp_namespace", "java_outer_classname", "java_multiple_files"]) {
    if (opt(a, name) !== opt(b, name))
      add(
        "warning",
        "file-option-changed",
        `option ${name}`,
        `file option ${name} changed from ${opt(a, name) ?? "(unset)"} to ${opt(b, name) ?? "(unset)"}: generated code changes for consumers`,
      );
  }
  const A = indexSymbols(a);
  const B = indexSymbols(b);
  const pkgA = a.package ? a.package + "." : "";
  const rel = (n: string, pkg: string) => (pkg && n.startsWith(pkg) ? n.slice(pkg.length) : n);

  /* messages */
  const removedMsgs = [...A.msgs.keys()].filter((k) => !B.msgs.has(rel(k, pkgA) ? (b.package ? b.package + "." : "") + rel(k, pkgA) : k));
  const mapName = (k: string) => (b.package ? b.package + "." : "") + rel(k, pkgA);
  for (const [k, m] of A.msgs) {
    const bm = B.msgs.get(mapName(k));
    if (!bm) {
      const fieldsOf = (x: Msg) =>
        msgFields(x)
          .map((f) => `${f.number}:${f.name}`)
          .sort()
          .join(",");
      const twin = [...B.msgs].find(
        ([bk, x]) => !A.msgs.has(bk.replace(b.package ? b.package + "." : "", pkgA)) && fieldsOf(x) === fieldsOf(m),
      );
      add(
        "breaking",
        twin ? "message-renamed" : "message-removed",
        rel(k, pkgA),
        twin
          ? `message ${m.name} appears renamed to ${twin[1].name}: wire format is unchanged but the type name changes JSON Any/type URLs and every generated class and rpc signature`
          : `message ${m.name} was removed: every field or rpc using it breaks`,
      );
      continue;
    }
    const fa = msgFields(m);
    const fb = msgFields(bm);
    const rb = msgReserved(bm);
    const resNums = rb.flatMap((r) => r.ranges);
    const resNames = new Set(rb.flatMap((r) => r.names));
    for (const f of fa) {
      const path = `${rel(k, pkgA)}.${f.name}`;
      const same = fb.find((x) => x.number === f.number);
      if (!same) {
        const moved = fb.find((x) => x.name === f.name);
        if (moved)
          add(
            "breaking",
            "field-number-changed",
            path,
            `field "${f.name}" changed number from ${f.number} to ${moved.number}: old data is read into the wrong field`,
          );
        else if (!inRanges(f.number, resNums) || !resNames.has(f.name))
          add(
            "breaking",
            "field-removed-unreserved",
            path,
            `field "${f.name}" = ${f.number} was removed without reserving ${!inRanges(f.number, resNums) ? `number ${f.number}` : ""}${!inRanges(f.number, resNums) && !resNames.has(f.name) ? " and " : ""}${!resNames.has(f.name) ? `name "${f.name}"` : ""}: a later field could reuse it and corrupt old data`,
          );
        else add("info", "field-removed-reserved", path, `field "${f.name}" was removed and reserved: readers ignore old values safely`);
        continue;
      }
      if (same.name !== f.name)
        add(
          "warning",
          "field-renamed",
          path,
          `field ${f.number} renamed from "${f.name}" to "${same.name}": binary compatible, but JSON/text format and generated accessors break`,
        );
      if (fieldKey(same) !== fieldKey(f)) {
        const ga = groupOf(f.type);
        const wireOk = !f.map && !same.map && ga >= 0 && ga === groupOf(same.type);
        const enumInt =
          (A.enums.has(mapNameRev(f.type)) || B.enums.has(same.type)) && /^(int32|uint32|int64|uint64|bool)$/.test(same.type + f.type);
        if (wireOk || enumInt)
          add(
            "warning",
            "field-type-compatible",
            path,
            `field "${f.name}" type changed from ${fieldKey(f)} to ${fieldKey(same)}: wire compatible, but values can be truncated or reinterpreted`,
          );
        else
          add(
            "breaking",
            "field-type-changed",
            path,
            `field "${f.name}" type changed from ${fieldKey(f)} to ${fieldKey(same)}: not wire compatible`,
          );
      }
      if (shape(same) !== shape(f)) {
        const ok = (shape(f) === "singular" && shape(same) === "repeated") || (shape(f) === "repeated" && shape(same) === "singular");
        add(
          ok && !f.map && !same.map ? "warning" : "breaking",
          "field-cardinality-changed",
          path,
          `field "${f.name}" changed from ${shape(f)} to ${shape(same)}: ${ok ? "only compatible for length-delimited and packed-capable types; generated code and last-value-wins semantics change" : "not compatible"}`,
        );
      }
      if ((f.oneof ?? "") !== (same.oneof ?? ""))
        add(
          "breaking",
          "field-oneof-changed",
          path,
          `field "${f.name}" moved ${f.oneof ? `out of oneof ${f.oneof}` : "into oneof " + same.oneof}${same.oneof ? "" : ""}: moving fields in or out of a oneof is not safe`,
        );
      if (f.label === "required" || same.label === "required")
        if (f.label !== same.label)
          add(
            "breaking",
            "field-required-changed",
            path,
            `field "${f.name}" ${same.label === "required" ? "became required" : "stopped being required"}: required changes break old or new readers`,
          );
      if (
        (f.label === "optional") !== (same.label === "optional") &&
        !f.map &&
        shape(f) === "singular" &&
        shape(same) === "singular" &&
        protoSyntax(b) === "proto3"
      )
        add(
          "info",
          "field-presence-changed",
          path,
          `explicit presence (optional) of "${f.name}" changed: has-bit semantics change but the wire format is the same`,
        );
    }
    for (const f of fb)
      if (!fa.some((x) => x.number === f.number)) {
        const was = fa.find((x) => x.name === f.name);
        if (!was)
          add(
            f.label === "required" ? "breaking" : "info",
            f.label === "required" ? "field-required-added" : "field-added",
            `${rel(k, pkgA)}.${f.name}`,
            f.label === "required"
              ? `required field "${f.name}" added: old messages no longer parse`
              : `field "${f.name}" = ${f.number} added (non-breaking)`,
          );
      }
    for (const r of rb)
      for (const f of fb)
        if (inRanges(f.number, r.ranges) || r.names.includes(f.name))
          add(
            "breaking",
            "reserved-violated",
            `${rel(k, pkgA)}.${f.name}`,
            `field "${f.name}" = ${f.number} uses a reserved number or name`,
          );
  }
  void removedMsgs;
  for (const [k] of B.msgs)
    if (!A.msgs.has(k.replace(b.package ? b.package + "." : "", pkgA)))
      add("info", "message-added", rel(k, b.package ? b.package + "." : ""), `message ${k.split(".").pop()} added (non-breaking)`);

  /* enums */
  for (const [k, e] of A.enums) {
    const be = B.enums.get(mapName(k));
    if (!be) {
      add("breaking", "enum-removed", rel(k, pkgA), `enum ${e.name} was removed`);
      continue;
    }
    const reservedN = be.reserved.flatMap((r) => r.ranges);
    const reservedS = new Set(be.reserved.flatMap((r) => r.names));
    for (const v of e.values) {
      const same = be.values.find((x) => x.name === v.name);
      const bynum = be.values.find((x) => x.number === v.number);
      const path = `${rel(k, pkgA)}.${v.name}`;
      if (!same && !bynum) {
        if (inRanges(v.number, reservedN) && reservedS.has(v.name))
          add("info", "enum-value-removed-reserved", path, `enum value ${v.name} = ${v.number} removed and reserved`);
        else
          add(
            "breaking",
            "enum-value-removed",
            path,
            `enum value ${v.name} = ${v.number} was removed without reserving it: old data decodes to an unknown value and the number can be reused`,
          );
      } else if (same && same.number !== v.number)
        add("breaking", "enum-value-number-changed", path, `enum value ${v.name} changed number from ${v.number} to ${same.number}`);
      else if (!same && bynum)
        add(
          "warning",
          "enum-value-renamed",
          path,
          `enum value ${v.number} renamed from ${v.name} to ${bynum.name}: wire compatible, JSON and text format break`,
        );
    }
    if (e.values[0] && be.values[0] && e.values[0].number === 0 && be.values[0].number !== 0 && protoSyntax(b) === "proto3")
      add("breaking", "enum-zero-changed", rel(k, pkgA), `the default (zero) value of ${e.name} changed`);
    for (const v of be.values)
      if (!e.values.some((x) => x.number === v.number || x.name === v.name))
        add(
          "info",
          "enum-value-added",
          `${rel(k, pkgA)}.${v.name}`,
          `enum value ${v.name} = ${v.number} added: old clients see an unknown value (fine in proto3, check switch defaults)`,
        );
  }
  for (const [k] of B.enums)
    if (!A.enums.has(k.replace(b.package ? b.package + "." : "", pkgA))) add("info", "enum-added", k, `enum ${k.split(".").pop()} added`);

  /* services */
  const svA = topServices(a);
  const svB = topServices(b);
  for (const s of svA) {
    const bs = svB.find((x) => x.name === s.name);
    if (!bs) {
      const sig = (x: Service) =>
        x.rpcs
          .map((r) => `${r.name}:${r.req}:${r.res}:${r.reqStream}:${r.resStream}`)
          .sort()
          .join("|");
      const twin = svB.find((x) => sig(x) === sig(s) && !svA.some((y) => y.name === x.name));
      add(
        "breaking",
        twin ? "service-renamed" : "service-removed",
        s.name,
        twin
          ? `service ${s.name} appears renamed to ${twin.name}: the gRPC path /${a.package ? a.package + "." : ""}${s.name}/Method changes, so every existing client fails with UNIMPLEMENTED`
          : `service ${s.name} was removed`,
      );
      continue;
    }
    for (const r of s.rpcs) {
      const br = bs.rpcs.find((x) => x.name === r.name);
      const path = `${s.name}.${r.name}`;
      if (!br) {
        add("breaking", "rpc-removed", path, `rpc ${r.name} was removed (clients get UNIMPLEMENTED)`);
        continue;
      }
      if (br.req !== r.req) add("breaking", "rpc-request-changed", path, `rpc ${r.name} request type changed from ${r.req} to ${br.req}`);
      if (br.res !== r.res) add("breaking", "rpc-response-changed", path, `rpc ${r.name} response type changed from ${r.res} to ${br.res}`);
      if (br.reqStream !== r.reqStream || br.resStream !== r.resStream)
        add(
          "breaking",
          "rpc-streaming-changed",
          path,
          `rpc ${r.name} streaming mode changed (client stream ${r.reqStream} -> ${br.reqStream}, server stream ${r.resStream} -> ${br.resStream})`,
        );
    }
    for (const r of bs.rpcs)
      if (!s.rpcs.some((x) => x.name === r.name)) add("info", "rpc-added", `${s.name}.${r.name}`, `rpc ${r.name} added (non-breaking)`);
  }
  for (const s of svB) if (!svA.some((x) => x.name === s.name)) add("info", "service-added", s.name, `service ${s.name} added`);
  void topMsgs;
  void topEnums;
  return ch;
}
function mapNameRev(t: string): string {
  return t;
}

/* ------------------------------------------------------------------ schema generation */

export const pascal = (s: string): string => {
  const p = s
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");
  return /^[A-Za-z]/.test(p) ? p : `M${p}`;
};
export const snake = (s: string): string => {
  const p = s
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  return /^[a-z]/.test(p) ? p : `f_${p}`;
};
const RESERVED_WORDS = new Set([
  "message",
  "enum",
  "service",
  "rpc",
  "option",
  "package",
  "import",
  "syntax",
  "reserved",
  "oneof",
  "map",
  "returns",
  "stream",
  "repeated",
  "optional",
  "required",
  "extensions",
  "extend",
  "to",
  "max",
]);
const safeName = (n: string): string => (RESERVED_WORDS.has(n) ? `${n}_value` : n);

export interface GenOptions {
  rootName: string;
  pkg: string;
  syntax: "proto3" | "proto2";
  /** Use `optional` for every singular field (explicit presence). */
  optional: boolean;
  /** Use int64 / double for every JSON integer / number. */
  wide: boolean;
}
interface GenMsg {
  name: string;
  fields: Map<string, { type: string; repeated: boolean }>;
  children: Map<string, GenMsg>;
}
/** Infers a proto message from a JSON sample (objects merge across array items). Field numbers follow key order. */
export function schemaFromJson(sample: unknown, o: GenOptions): { proto: string; warnings: string[] } {
  const warnings: string[] = [];
  const root: GenMsg = { name: pascal(o.rootName) || "Root", fields: new Map(), children: new Map() };
  const typeOf = (v: unknown, key: string, parent: GenMsg, depth: number): { type: string; repeated: boolean } => {
    if (depth > 24) {
      warnings.push(`nesting deeper than 24 levels at "${key}" was replaced by google.protobuf.Value`);
      return { type: "google.protobuf.Value", repeated: false };
    }
    if (Array.isArray(v)) {
      const kinds = new Set(
        v.map((x) =>
          x === null ? "null" : Array.isArray(x) ? "array" : typeof x === "number" ? (Number.isInteger(x) ? "int" : "float") : typeof x,
        ),
      );
      if (kinds.has("array")) {
        warnings.push(
          `"${key}" contains nested arrays: protobuf has no array of arrays, wrap them in a message (used google.protobuf.ListValue)`,
        );
        return { type: "google.protobuf.ListValue", repeated: false };
      }
      if (!v.length) {
        warnings.push(`"${key}" is an empty array: element type unknown, defaulted to string`);
        return { type: "string", repeated: true };
      }
      if (kinds.size > 1 && !(kinds.size === 2 && kinds.has("int") && kinds.has("float"))) {
        warnings.push(`"${key}" mixes ${[...kinds].join(", ")}: used google.protobuf.Value`);
        return { type: "google.protobuf.Value", repeated: true };
      }
      if (kinds.has("object")) {
        const name = pascal(key.replace(/s$/, "")) || "Item";
        const child = parent.children.get(name) ?? { name, fields: new Map(), children: new Map() };
        parent.children.set(name, child);
        for (const it of v) if (it && typeof it === "object") fillMsg(child, it as Record<string, unknown>, depth + 1);
        return { type: name, repeated: true };
      }
      const t = typeOf(v.find((x) => x !== null) ?? "", key, parent, depth + 1);
      return { type: kinds.has("float") ? (o.wide ? "double" : "float") : t.type, repeated: true };
    }
    if (v === null) {
      warnings.push(`"${key}" is null in the sample: type unknown, defaulted to string`);
      return { type: "string", repeated: false };
    }
    if (typeof v === "string") return { type: "string", repeated: false };
    if (typeof v === "boolean") return { type: "bool", repeated: false };
    if (typeof v === "number") {
      if (Number.isInteger(v)) return { type: o.wide || Math.abs(v) > 2147483647 ? "int64" : "int32", repeated: false };
      return { type: o.wide ? "double" : "double", repeated: false };
    }
    if (typeof v === "object") {
      const name = pascal(key) || "Nested";
      const child = parent.children.get(name) ?? { name, fields: new Map(), children: new Map() };
      parent.children.set(name, child);
      fillMsg(child, v as Record<string, unknown>, depth + 1);
      return { type: name, repeated: false };
    }
    return { type: "string", repeated: false };
  };
  const fillMsg = (m: GenMsg, obj: Record<string, unknown>, depth: number) => {
    for (const k of Object.keys(obj)) {
      if (k === "__proto__") continue;
      const f = snake(k);
      const t = typeOf(obj[k], k, m, depth);
      const prev = m.fields.get(f);
      if (prev && prev.type !== t.type) {
        if (prev.type === "int32" && t.type === "int64") m.fields.set(f, t);
        else if ((prev.type === "int32" || prev.type === "int64") && (t.type === "double" || t.type === "float")) m.fields.set(f, t);
        else if (!(prev.type === "double" && (t.type === "int32" || t.type === "int64"))) {
          warnings.push(`field "${k}" has conflicting types (${prev.type} and ${t.type}): kept ${prev.type}`);
        }
      } else if (!prev) m.fields.set(f, t);
    }
  };
  if (Array.isArray(sample)) {
    const t = typeOf(sample, o.rootName, root, 0);
    if (t.type === "string" || !root.children.has(t.type)) {
      root.fields.set("items", t);
      warnings.push("the sample is a top-level array: wrapped in a message with a repeated field named items");
    } else {
      const child = root.children.get(t.type)!;
      root.children.delete(t.type);
      child.name = root.name;
      Object.assign(root, { fields: child.fields, children: child.children });
    }
  } else if (sample && typeof sample === "object") fillMsg(root, sample as Record<string, unknown>, 0);
  else fail0("the sample must be a JSON object or array");
  const uses = (m: GenMsg): boolean =>
    [...m.fields.values()].some((f) => f.type.startsWith("google.protobuf.")) || [...m.children.values()].some(uses);
  const emit = (m: GenMsg, ind: string, out: string[]) => {
    out.push(`${ind}message ${m.name} {`);
    let n = 1;
    for (const [name, f] of m.fields) {
      const label = f.repeated ? "repeated " : o.syntax === "proto2" ? "optional " : o.optional ? "optional " : "";
      out.push(`${ind}  ${label}${f.type} ${safeName(name)} = ${n++};`);
    }
    for (const c of m.children.values()) {
      out.push("");
      emit(c, ind + "  ", out);
    }
    out.push(`${ind}}`);
  };
  const out: string[] = [`syntax = "${o.syntax}";`, ""];
  if (o.pkg) out.push(`package ${o.pkg};`, "");
  if (uses(root)) out.push('import "google/protobuf/struct.proto";', "");
  emit(root, "", out);
  let text = out.join("\n") + "\n";
  text = text.replace(/google\.protobuf\.(Value|ListValue)/g, "google.protobuf.$1");
  return { proto: text, warnings };
}
function fail0(msg: string): never {
  throw new ProtoSyntaxError(msg, 1, 1);
}

export { parseProto };
