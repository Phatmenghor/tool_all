/* Field-spec mini language shared by the mock data, JSON:API, XML, CRUD, paginated and dataset tools:
 *   name:name, email:email, age:int(18,60), status:enum(active|blocked), id:seq, score:float(0,100), code:pattern(^[A-Z]{3}-\d{4}$)
 * separated by new lines, `;` or commas outside parentheses. Also the shared schema validation helper. */
import { detectDraft, validateData } from "./an-schema";
import { fail } from "./spec";
import { Faker, FAKER_KINDS, expandPattern, safeKey, type Locale, type Obj } from "./mockdata";
import { bundleSchema } from "./testmodel";

export interface FieldDef {
  name: string;
  kind: string;
  args: string[];
}

export const DEFAULT_FIELDS = "id:seq\nname:name\nemail:email\nage:int(18,65)\nactive:bool\ncreatedAt:datetime";
export const MAX_FIELDS = 60;
export const MAX_ROWS = 5000;

function splitTop(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of text) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if ((ch === "\n" || ch === ";" || (ch === "," && depth === 0)) && depth === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const KINDS = new Set<string>([...FAKER_KINDS, "seq", "enum", "const", "pattern", "null"]);

export function parseFields(text: string): FieldDef[] {
  const out: FieldDef[] = [];
  for (const item of splitTop(text.trim() ? text : DEFAULT_FIELDS)) {
    const m = /^([A-Za-z_][A-Za-z0-9_.-]*)\s*(?::\s*([A-Za-z]+)\s*(?:\(([\s\S]*)\))?)?$/.exec(item);
    if (!m || !safeKey(m[1]))
      return fail(
        "BAD_FIELD",
        [
          'Cannot read the field "{f}". Use name:kind or name:kind(args), for example age:int(18,60).',
          'មិនអាចអានវាល "{f}" បានទេ។ ប្រើ name:kind ឬ name:kind(args) ឧទាហរណ៍ age:int(18,60)។',
        ],
        { f: item.slice(0, 60) },
      );
    const kind = m[2] ?? "word";
    if (!KINDS.has(kind))
      return fail("BAD_FIELD_KIND", ['Unknown field kind "{k}". Available: {list}.', 'មិនស្គាល់ប្រភេទវាល "{k}"។ មាន៖ {list}។'], {
        k: kind,
        list: [...KINDS].join(", "),
      });
    const args =
      m[3] === undefined
        ? []
        : kind === "enum"
          ? m[3].split("|")
          : kind === "pattern" || kind === "const"
            ? [m[3]]
            : m[3].split(",").map((s) => s.trim());
    out.push({ name: m[1], kind, args });
    if (out.length > MAX_FIELDS) return fail("TOO_MANY", ["More than {n} fields.", "វាលច្រើនជាង {n}។"], { n: MAX_FIELDS });
  }
  if (!out.length) return fail("MISSING_INPUT", ["Enter at least one field.", "សូមបញ្ចូលវាលយ៉ាងហោចណាស់មួយ។"]);
  return out;
}

export function fieldValue(f: FieldDef, faker: Faker, index: number): unknown {
  const a = f.args.map(Number);
  switch (f.kind) {
    case "seq":
      return index + 1 + (Number.isFinite(a[0]) ? a[0] - 1 : 0);
    case "enum":
      return f.args.length ? faker.r.pick(f.args) : "";
    case "const":
      return f.args[0] ?? "";
    case "null":
      return null;
    case "pattern":
      return (
        expandPattern(f.args[0] ?? "", faker.r) ??
        fail(
          "BAD_PATTERN",
          [
            'The pattern "{p}" is too complex for the generator (supported: literals, classes, \\d \\w, groups, |, quantifiers).',
            'លំនាំ "{p}" ស្មុគស្មាញពេកសម្រាប់កម្មវិធីបង្កើត។',
          ],
          { p: (f.args[0] ?? "").slice(0, 60) },
        )
      );
    case "int":
    case "id":
    case "float":
      return faker.value(f.kind, Number.isFinite(a[0]) ? a[0] : undefined, Number.isFinite(a[1]) ? a[1] : undefined);
    case "lorem":
      return faker.value("lorem", Number.isFinite(a[0]) ? a[0] : undefined);
    default:
      return faker.value(f.kind);
  }
}

export function makeRows(fields: FieldDef[], count: number, seed: string | number, locale: Locale): Obj[] {
  const faker = new Faker(seed, locale);
  const rows: Obj[] = [];
  for (let i = 0; i < Math.min(count, MAX_ROWS); i++) {
    const row: Obj = {};
    for (const f of fields) row[f.name] = fieldValue(f, faker, i);
    rows.push(row);
  }
  return rows;
}

/** Validates `data` against `schema` (local $refs of `root` are inlined first). Returns readable problems; empty = valid. */
export function validateAgainst(schema: unknown, root: unknown, data: unknown): string[] {
  const bundled = bundleSchema(schema, root);
  const wrapped = bundled === true || bundled === false ? bundled : { ...(bundled as Obj) };
  const { draft } = detectDraft(wrapped, "auto");
  return validateData(wrapped, data, draft).map((p) => `${p.pointer} ${p.message}`);
}

export const parseDelimited = splitTop;
