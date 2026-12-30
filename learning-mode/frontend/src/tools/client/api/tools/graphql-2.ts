/* API Tools: GraphQL (part 2: schema tools, breaking changes, analysis, mock data, converters, documentation). */
import type { DocumentNode, FieldNode, SelectionSetNode } from "graphql";
import {
  GQL_LIMITS,
  assertNesting,
  checkText,
  fragmentsOf,
  gqlFail,
  loadGql,
  operationCost,
  operationDepth,
  parseDoc,
  parseVars,
  pickOperation,
  mockOperation,
  schemaFrom,
  type G,
} from "../core/gql";
import {
  diffSchemas,
  generateSdl,
  lintSchema,
  outline,
  summarizeResponse,
  toMarkdown,
  toTypeScript,
  typeExplorer,
  validScalarTs,
  userTypes,
} from "../core/gql-gen";
import { emptyRequest, parseHttpUrl, toCurl } from "../core/request";
import {
  areaOpt,
  boolOpt,
  defineTool,
  fail,
  fromBoth,
  numOpt,
  out,
  parseJson,
  selectOpt,
  textOpt,
  type ApiToolMap,
  type Pair,
} from "../core/spec";

const SDL_DESC: Pair = ["The GraphQL schema in SDL.", "schema GraphQL ជា SDL។"];
const SCHEMA_OPT = (): ReturnType<typeof areaOpt> =>
  areaOpt("schema", "", [
    "A GraphQL schema in SDL (optional; enables type-aware results).",
    "schema GraphQL ជា SDL (ជាជម្រើស បើកលទ្ធផលតាមប្រភេទ)។",
  ]);
const OPNAME_OPT = textOpt("operationName", "", [
  "Name of the operation to analyse when the document has several.",
  "ឈ្មោះ operation ដែលត្រូវវិភាគពេលឯកសារមានច្រើន។",
]);
const SDL = `"""A registered user."""
type User { id: ID!, name: String!, email: String, role: Role!, posts(first: Int = 10): [Post!]! }
type Post { id: ID!, title: String!, author: User!, comments(first: Int = 10): [Comment!]! }
type Comment { id: ID!, body: String!, author: User! }
enum Role { ADMIN EDITOR READER }
input NewPost { title: String!, authorId: ID! }
union SearchResult = User | Post
type Query { user(id: ID!): User, users(first: Int = 20, role: Role): [User!]!, search(text: String!): [SearchResult!]! }
type Mutation { createPost(input: NewPost!): Post!, deleteUser(id: ID!): Boolean! }
`;
const SDL_V2 = `type User { id: ID!, name: String, email: String!, role: Role!, age: Int, posts(first: Int = 10, after: String): [Post!]! }
type Post { id: ID!, title: String!, author: User!, comments(first: Int = 10): [Comment!]! }
type Comment { id: ID!, body: String!, author: User! }
enum Role { ADMIN READER SUPERUSER }
input NewPost { title: String!, authorId: ID!, draft: Boolean! }
union SearchResult = User | Post | Comment
type Query { user(id: ID!): User, users(first: Int = 20): [User!]! }
`;
const Q = `query Feed($n: Int = 5) {
  users(first: $n) { id name posts(first: 10) { ...P } }
}
fragment P on Post { id title comments(first: 20) { id body author { name } } }
`;

/* ---------------------------------------------------------------- schema tools */

const schemaEditor = defineTool({
  nameKh: "ឧបករណ៍កែសម្រួល GraphQL Schema",
  desc: [
    "Edits an SDL schema safely: sort it, rename types and fields everywhere they are referenced, remove types, fields or directives, extend it with new SDL, or strip descriptions, and re-validates the result with graphql-js.",
    "កែសម្រួល schema SDL ដោយសុវត្ថិភាព៖ តម្រៀប ប្តូរឈ្មោះប្រភេទ និងវាលគ្រប់កន្លែងដែលយោង លុបប្រភេទ វាល ឬ directive ពង្រីកដោយ SDL ថ្មី ឬលុបការពិពណ៌នា ហើយផ្ទៀងផ្ទាត់លទ្ធផលឡើងវិញដោយ graphql-js។",
  ],
  use: [
    "Use it for mechanical schema refactors you would otherwise do with search and replace.",
    "ប្រើវាសម្រាប់ការកែរចនាសម្ព័ន្ធ schema តាមយន្តការដែលអ្នកធម្មតាធ្វើដោយស្វែងរក និងជំនួស។",
  ],
  kind: "converter",
  options: [
    areaOpt("input", SDL, SDL_DESC),
    selectOpt("action", ["sort", "rename", "remove", "extend", "strip-descriptions"], "rename", [
      "What to do with the schema.",
      "អ្វីដែលត្រូវធ្វើជាមួយ schema។",
    ]),
    areaOpt("edits", "User=Account\nPost.title=headline", [
      "rename: `Old=New` or `Type.field=newName` per line. remove: `Type`, `Type.field` or `@directive` per line. extend: SDL such as `extend type User { age: Int }`.",
      "rename៖ `Old=New` ឬ `Type.field=newName` មួយបន្ទាត់ក្នុងមួយ។ remove៖ `Type`, `Type.field` ឬ `@directive`។ extend៖ SDL ដូចជា `extend type User { age: Int }`។",
    ]),
  ],
  samples: [
    { input: SDL, options: { action: "rename", edits: "User=Account\nPost.title=headline" } },
    { input: SDL, options: { action: "extend", edits: "extend type User { age: Int }\nextend type Query { me: User }" } },
  ],
  limits: [
    "Edits a single SDL document; if a removal leaves dangling references the result is printed with the validation error.",
    "កែឯកសារ SDL តែមួយ បើការលុបទុកការយោងគ្មានគោលដៅ លទ្ធផលត្រូវបង្ហាញជាមួយកំហុសផ្ទៀងផ្ទាត់។",
  ],
  related: ["graphql-schema-validator", "graphql-schema-comparison", "graphql-schema-viewer"],
  ui: { inputLanguage: "code", outputLanguage: "code" },
  run: fromBoth(async (text, o) => {
    const { g, doc } = await parseDoc(text);
    const action = o.choice("action", ["sort", "rename", "remove", "extend", "strip-descriptions"], "rename");
    const edits = (o.str("edits", "") ?? "")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (edits.length > 200) fail("TOO_LARGE", ["At most 200 edit lines.", "បន្ទាត់កែអតិបរមា 200។"]);
    let resultSdl: string;
    try {
      if (action === "sort") resultSdl = g.printSchema(g.lexicographicSortSchema(g.buildSchema(text)));
      else if (action === "extend") {
        const ext = o.str("edits", "") ?? "";
        checkText(ext, ["The extension SDL", "SDL ពង្រីក"]);
        assertNesting(ext);
        resultSdl = g.printSchema(g.extendSchema(g.buildSchema(text), g.parse(ext)));
      } else if (action === "strip-descriptions")
        resultSdl = g.print(
          g.visit(doc, {
            enter(node) {
              if ("description" in node && (node as { description?: unknown }).description) return { ...node, description: undefined };
              return undefined;
            },
          }),
        );
      else if (action === "rename") {
        const map = new Map<string, string>();
        for (const e of edits) {
          const m = /^([_A-Za-z]\w*(?:\.[_A-Za-z]\w*)?)\s*=\s*([_A-Za-z]\w*)$/.exec(e);
          if (!m)
            fail(
              "INVALID_INPUT",
              [
                'Rename line "{l}" must look like Old=New or Type.field=newName.',
                'បន្ទាត់ rename "{l}" ត្រូវមើលទៅដូច Old=New ឬ Type.field=newName។',
              ],
              { l: e.slice(0, 50) },
            );
          map.set(m[1], m[2]);
        }
        const typeNames = new Map([...map].filter(([k]) => !k.includes(".")));
        const typeKinds = new Set([
          "ObjectTypeDefinition",
          "InterfaceTypeDefinition",
          "UnionTypeDefinition",
          "EnumTypeDefinition",
          "InputObjectTypeDefinition",
          "ScalarTypeDefinition",
          "ObjectTypeExtension",
          "InterfaceTypeExtension",
          "UnionTypeExtension",
          "EnumTypeExtension",
          "InputObjectTypeExtension",
          "ScalarTypeExtension",
        ]);
        const parentStack: string[] = [];
        resultSdl = g.print(
          g.visit(doc, {
            enter(node) {
              if (typeKinds.has(node.kind)) parentStack.push((node as { name: { value: string } }).name.value);
              if (node.kind === g.Kind.NAMED_TYPE && typeNames.has(node.name.value))
                return { ...node, name: { ...node.name, value: typeNames.get(node.name.value)! } };
              if (typeKinds.has(node.kind)) {
                const nm = (node as { name: { value: string } }).name;
                if (typeNames.has(nm.value)) return { ...node, name: { ...nm, value: typeNames.get(nm.value)! } };
              }
              if (
                (node.kind === g.Kind.FIELD_DEFINITION ||
                  node.kind === g.Kind.INPUT_VALUE_DEFINITION ||
                  node.kind === g.Kind.ENUM_VALUE_DEFINITION) &&
                parentStack.length
              ) {
                const to = map.get(`${parentStack[parentStack.length - 1]}.${node.name.value}`);
                if (to) return { ...node, name: { ...node.name, value: to } };
              }
              return undefined;
            },
            leave(node) {
              if (typeKinds.has(node.kind)) parentStack.pop();
            },
          }),
        );
      } else {
        const rm = new Set(edits);
        const drop = (t: string) => rm.has(t);
        const removed: string[] = [];
        const filtered = g.visit(doc, {
          enter(node) {
            const nm = (node as { name?: { value: string } }).name?.value;
            if (node.kind === g.Kind.DIRECTIVE_DEFINITION && drop("@" + nm)) {
              removed.push("@" + nm);
              return null;
            }
            if (node.kind === g.Kind.DIRECTIVE && drop("@" + nm)) return null;
            if (
              nm &&
              typeof (node as { kind: string }).kind === "string" &&
              /(Definition|Extension)$/.test(node.kind) &&
              /Type|Scalar|Enum|Union|Interface|InputObject/.test(node.kind) &&
              !/FieldDefinition|InputValue|EnumValue|Directive/.test(node.kind) &&
              drop(nm)
            ) {
              removed.push(nm);
              return null;
            }
            return undefined;
          },
        });
        const typed = g.visit(filtered, {
          ObjectTypeDefinition: {
            enter(node) {
              return dropFields(node, drop, removed);
            },
          },
          InterfaceTypeDefinition: {
            enter(node) {
              return dropFields(node, drop, removed);
            },
          },
          ObjectTypeExtension: {
            enter(node) {
              return dropFields(node, drop, removed);
            },
          },
          InputObjectTypeDefinition: {
            enter(node) {
              return dropInputs(node, drop, removed);
            },
          },
        });
        for (const e of edits) if (!removed.includes(e)) removed.push(`${e} (not found)`);
        resultSdl = g.print(typed) + `\n# removed: ${removed.filter((r) => !r.endsWith("(not found)")).join(", ") || "nothing"}`;
        const notFound = removed.filter((r) => r.endsWith("(not found)"));
        if (notFound.length) resultSdl += `\n# not found: ${notFound.join(", ")}`;
      }
    } catch (e) {
      return gqlFail(e);
    }
    let status = "valid";
    try {
      g.assertValidSchema(g.buildSchema(resultSdl.replace(/^# .*$/gm, "")));
    } catch (e) {
      status = `INVALID: ${(e as Error).message.split("\n")[0]}`;
    }
    return out(`${resultSdl.trimEnd()}\n\n# Result check: ${status}\n`, "schema.graphql", "text/plain", {
      action,
      valid: status === "valid",
    });
  }),
});
type FieldsNode = { fields?: readonly { name: { value: string } }[]; name: { value: string } };
function dropFields<T extends FieldsNode>(node: T, drop: (s: string) => boolean, removed: string[]): T | undefined {
  if (!node.fields) return undefined;
  const kept = node.fields.filter((f) => !drop(`${node.name.value}.${f.name.value}`));
  node.fields.forEach((f) => {
    if (drop(`${node.name.value}.${f.name.value}`)) removed.push(`${node.name.value}.${f.name.value}`);
  });
  return kept.length === node.fields.length ? undefined : { ...node, fields: kept };
}
function dropInputs<T extends { fields?: readonly { name: { value: string } }[]; name: { value: string } }>(
  node: T,
  drop: (s: string) => boolean,
  removed: string[],
): T | undefined {
  return dropFields(node, drop, removed);
}

const schemaViewer = defineTool({
  nameKh: "ឧបករណ៍មើល GraphQL Schema",
  desc: [
    "Explores an SDL schema as a type explorer report: counts per kind, root types, every type with its fields and arguments, interface implementers, union members, deprecated fields and types that are unreachable from the roots.",
    "ស្វែងរក schema SDL ជារបាយការណ៍ type explorer៖ ចំនួនតាមប្រភេទ root type ប្រភេទនីមួយៗជាមួយវាល និងអាគុយម៉ង់ អ្នកអនុវត្ត interface សមាជិក union វាលដែលលែងប្រើ និងប្រភេទដែលមិនអាចចូលដល់ពី root។",
  ],
  use: ["Use it to understand an unfamiliar schema quickly.", "ប្រើវាដើម្បីយល់ schema ដែលមិនធ្លាប់ស្គាល់យ៉ាងរហ័ស។"],
  kind: "parser",
  options: [areaOpt("input", SDL, SDL_DESC)],
  samples: [
    { input: SDL },
    {
      input:
        'type Query { a: Orphan2 }\ntype Orphan { x: Int }\ntype Orphan2 { y: Int @deprecated(reason: "no") }\ninterface Node { id: ID! }\ntype A implements Node { id: ID! }\ntype B implements Node { id: ID! }',
    },
  ],
  related: ["graphql-schema-validator", "graphql-documentation-generator", "graphql-schema-comparison"],
  ui: { inputLanguage: "code", outputLanguage: "text" },
  run: fromBoth(async (text) => {
    const { g, schema } = await schemaFrom(text);
    return out(typeExplorer(g, schema), "schema-report.txt", "text/plain", { types: userTypes(g, schema).length });
  }),
});

const schemaGenerator = defineTool({
  nameKh: "ឧបករណ៍បង្កើត GraphQL Schema",
  desc: [
    "Generates an SDL schema from a short type description (`User: id:ID!, name:String!, posts:[Post!]!`, `enum Role: ADMIN|USER`): object types, enums, optional Create/Update inputs, Query and Mutation roots and Relay connections, validated with graphql-js.",
    "បង្កើត schema SDL ពីការពិពណ៌នាប្រភេទខ្លី (`User: id:ID!, name:String!, posts:[Post!]!`, `enum Role: ADMIN|USER`)៖ object type, enum, input Create/Update (ជាជម្រើស) root Query និង Mutation និង Relay connection ផ្ទៀងផ្ទាត់ដោយ graphql-js។",
  ],
  use: [
    "Use it to scaffold a schema from a domain model before writing resolvers.",
    "ប្រើវាដើម្បីបង្កើតគ្រោង schema ពីម៉ូដែលដែន មុនសរសេរ resolver។",
  ],
  kind: "generator",
  options: [
    areaOpt(
      "input",
      "User: id:ID!, name:String!, email:String, role:Role!, posts:[Post!]!\nPost: id:ID!, title:String!, author:User!\nenum Role: ADMIN|EDITOR|READER",
      [
        "One type per line: `Name: field:Type!, ...` or `enum Name: A|B`.",
        "ប្រភេទមួយក្នុងមួយបន្ទាត់៖ `Name: field:Type!, ...` ឬ `enum Name: A|B`។",
      ],
    ),
    boolOpt("operations", true, [
      "Generate Query (and Mutation) roots for types with an id.",
      "បង្កើត root Query (និង Mutation) សម្រាប់ប្រភេទដែលមាន id។",
    ]),
    boolOpt("inputs", true, ["Generate Create/Update input types and mutations.", "បង្កើតប្រភេទ input Create/Update និង mutation។"]),
    boolOpt("connections", false, ["Use Relay-style connections for list queries.", "ប្រើ connection ស្ទីល Relay សម្រាប់ query បញ្ជី។"]),
  ],
  samples: [
    {
      input:
        "User: id:ID!, name:String!, email:String, role:Role!, posts:[Post!]!\nPost: id:ID!, title:String!, author:User!\nenum Role: ADMIN|EDITOR|READER",
    },
    { input: "Book: id:ID!, title:String!, pages:Int\nAuthor: id:ID!, name:String!, books:[Book!]!", options: { connections: true } },
  ],
  related: ["graphql-schema-validator", "graphql-schema-editor", "graphql-to-typescript-converter"],
  ui: { inputLanguage: "text", outputLanguage: "code" },
  run: fromBoth(async (text, o) => {
    const sdl = generateSdl(text, {
      operations: o.bool("operations", true),
      inputs: o.bool("inputs", true),
      connections: o.bool("connections", false),
    });
    const g = await loadGql();
    let status = "valid";
    try {
      const s = g.buildSchema(sdl);
      const errs = g.validateSchema(s);
      if (errs.length) status = errs.map((e) => e.message).join("; ");
    } catch (e) {
      status = (e as Error).message.split("\n")[0];
    }
    return out(`${sdl}\n# Validation: ${status}\n`, "schema.graphql", "text/plain", { valid: status === "valid" });
  }),
});

const schemaValidator = defineTool({
  nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ GraphQL Schema",
  desc: [
    "Validates an SDL schema in three layers: syntax, graphql-js SDL and schema validation (unknown types, interface contracts, root types) and a style lint (naming, unused types, nullable lists, enum case, descriptions), each finding with a fix.",
    "ផ្ទៀងផ្ទាត់ schema SDL បីស្រទាប់៖ វាក្យសម្ព័ន្ធ ការផ្ទៀងផ្ទាត់ SDL និង schema របស់ graphql-js (ប្រភេទមិនស្គាល់ កិច្ចសន្យា interface root type) និង lint ស្ទីល (ដាក់ឈ្មោះ ប្រភេទមិនប្រើ list nullable case enum ការពិពណ៌នា) រាល់ការរកឃើញមានការកែតម្រូវ។",
  ],
  use: ["Use it as a schema review step in CI or before publishing.", "ប្រើវាជាជំហានត្រួតពិនិត្យ schema ក្នុង CI ឬមុនផ្សព្វផ្សាយ។"],
  kind: "validator",
  options: [
    areaOpt("input", SDL, SDL_DESC),
    boolOpt("strict", false, ["Treat lint warnings as failures.", "ចាត់ទុកការព្រមាន lint ជាការបរាជ័យ។"]),
  ],
  samples: [
    { input: SDL },
    {
      input:
        "type query { Get_user(id: ID!): user }\ntype user implements Node { id: ID! }\nenum color { red green }\ntype Unused { a: Int }",
      options: { strict: true },
    },
  ],
  related: ["graphql-schema-viewer", "graphql-query-validator", "graphql-schema-editor"],
  ui: { inputLanguage: "code", outputLanguage: "text" },
  run: fromBoth(async (text, o) => {
    checkText(text);
    assertNesting(text);
    const g = await loadGql();
    let doc: DocumentNode;
    try {
      doc = g.parse(text, { maxTokens: GQL_LIMITS.maxTokens });
    } catch (e) {
      return out(
        `SYNTAX ERROR: ${(e as Error).message}${(e as { locations?: { line: number; column: number }[] }).locations?.[0] ? ` (line ${(e as { locations: { line: number; column: number }[] }).locations[0].line}, column ${(e as { locations: { line: number; column: number }[] }).locations[0].column})` : ""}\nVerdict: FAIL\n`,
        "schema-validation.txt",
        "text/plain",
        { errors: 1 },
      );
    }
    void doc;
    let schema;
    try {
      schema = g.buildSchema(text);
    } catch (e) {
      const errs = (e as { message: string }).message.split("\n\n");
      return out(
        `SDL ERRORS:\n${errs.map((m) => "- " + m.split("\n")[0]).join("\n")}\nVerdict: FAIL\n`,
        "schema-validation.txt",
        "text/plain",
        { errors: errs.length },
      );
    }
    const verr = g.validateSchema(schema);
    const lint = lintSchema(g, schema);
    const warn = lint.filter((l) => l.severity === "warning").length;
    const fails = verr.length + lint.filter((l) => l.severity === "error").length + (o.bool("strict", false) ? warn : 0);
    return out(
      `${verr.length ? "SCHEMA ERRORS:\n" + verr.map((e) => "- " + e.message).join("\n") + "\n\n" : ""}${lint.length ? "LINT:\n" + lint.map((l) => `[${l.severity.toUpperCase()}] ${l.rule}  ${l.where}\n    ${l.message}\n    fix: ${l.fix}`).join("\n") : "No lint findings."}\n\nVerdict: ${fails ? "FAIL" : "PASS"} (${verr.length} schema errors, ${warn} warnings, ${lint.length - warn - lint.filter((l) => l.severity === "error").length} notes)\n`,
      "schema-validation.txt",
      "text/plain",
      { errors: verr.length, warnings: warn },
    );
  }),
});

const schemaComparison = defineTool({
  nameKh: "ឧបករណ៍ប្រៀបធៀប GraphQL Schema",
  desc: [
    "Compares two schemas (old in the first box, new in the second) and lists every difference: types, fields, arguments, enum values, union members, interfaces, directives and field type changes, with the number of breaking changes.",
    "ប្រៀបធៀប schema ពីរ (ចាស់ក្នុងប្រអប់ទីមួយ ថ្មីក្នុងប្រអប់ទីពីរ) ហើយរាយភាពខុសគ្នាទាំងអស់៖ ប្រភេទ វាល អាគុយម៉ង់ តម្លៃ enum សមាជិក union interface directive និងការផ្លាស់ប្តូរប្រភេទវាល ជាមួយចំនួនការផ្លាស់ប្តូរដែលបំបែកភាពឆបគ្នា។",
  ],
  use: [
    "Use it to see what changed between two schema versions; use the Breaking Change Detector for the safety verdict.",
    "ប្រើវាដើម្បីមើលអ្វីដែលផ្លាស់ប្តូររវាង schema ពីរកំណែ ប្រើ Breaking Change Detector សម្រាប់សេចក្តីសម្រេចសុវត្ថិភាព។",
  ],
  kind: "comparison",
  options: [
    areaOpt("input", SDL, ["The OLD schema (SDL).", "schema ចាស់ (SDL)។"]),
    areaOpt("other", SDL_V2, ["The NEW schema (SDL).", "schema ថ្មី (SDL)។"], true),
  ],
  samples: [
    { input: SDL, options: { other: SDL_V2 } },
    { input: "type Query { a: Int }", options: { other: "type Query { a: Int, b: String }\nenum E { X }" } },
  ],
  related: ["graphql-breaking-change-detector", "graphql-schema-editor"],
  ui: { inputLanguage: "code", outputLanguage: "text" },
  run: fromBoth(async (text, o) => {
    const { g, schema: a } = await schemaFrom(text);
    const { schema: b } = await schemaFrom(o.str("other", "") ?? "");
    const d = diffSchemas(g, a, b);
    const br = g.findBreakingChanges(a, b).length;
    return out(
      `${d.length ? d.join("\n") : "The schemas are identical."}\n\nSummary: ${d.length} difference(s), ${br} breaking\n`,
      "schema-diff.txt",
      "text/plain",
      { differences: d.length, breaking: br },
    );
  }),
});

const FIXES: Record<string, string> = {
  TYPE_REMOVED: "Keep the type and mark it @deprecated, or add it back; remove it only in a major version.",
  TYPE_CHANGED_KIND: "Do not change the kind of a type; add a new type and deprecate the old one.",
  TYPE_REMOVED_FROM_UNION: "Keep the member in the union until clients stop selecting it.",
  VALUE_REMOVED_FROM_ENUM: "Deprecate the enum value instead of removing it.",
  REQUIRED_INPUT_FIELD_ADDED: "Make the new input field optional or give it a default.",
  IMPLEMENTED_INTERFACE_REMOVED: "Keep implementing the interface.",
  FIELD_REMOVED: "Deprecate the field with @deprecated(reason:) first and remove it later.",
  FIELD_CHANGED_KIND: "Keep the old type; add a new field with the new type and deprecate the old one.",
  REQUIRED_ARG_ADDED: "Make the new argument optional or give it a default value.",
  ARG_REMOVED: "Keep accepting the argument (ignore it) and deprecate it.",
  ARG_CHANGED_KIND: "Do not change the argument type; add a new argument.",
  DIRECTIVE_REMOVED: "Keep the directive definition.",
  DIRECTIVE_ARG_REMOVED: "Keep the directive argument.",
  REQUIRED_DIRECTIVE_ARG_ADDED: "Make the new directive argument optional.",
  DIRECTIVE_REPEATABLE_REMOVED: "Keep the directive repeatable.",
  DIRECTIVE_LOCATION_REMOVED: "Keep the location in the directive definition.",
  VALUE_ADDED_TO_ENUM: "Clients with exhaustive switches may break; announce it and make clients handle unknown values.",
  TYPE_ADDED_TO_UNION: "Clients must handle unknown union members; announce it.",
  OPTIONAL_INPUT_FIELD_ADDED: "Safe for old clients; document the new field.",
  OPTIONAL_ARG_ADDED: "Safe for old clients; document the new argument.",
  IMPLEMENTED_INTERFACE_ADDED: "Clients may now receive the type through the interface; announce it.",
  ARG_DEFAULT_VALUE_CHANGE: "Clients relying on the old default will see different results; announce it.",
  INPUT_FIELD_DEFAULT_VALUE_CHANGE: "Clients relying on the old default will see different results; announce it.",
};
const breaking = defineTool({
  nameKh: "ឧបករណ៍រកការផ្លាស់ប្តូរដែលបំបែកភាពឆបគ្នា GraphQL",
  desc: [
    "Finds breaking and dangerous changes between an old and a new schema with graphql-js findBreakingChanges and findDangerousChanges, explains each with the safe alternative and suggests the semantic version bump.",
    "រកការផ្លាស់ប្តូរដែលបំបែកភាពឆបគ្នា និងគ្រោះថ្នាក់រវាង schema ចាស់ និងថ្មី ដោយ findBreakingChanges និង findDangerousChanges របស់ graphql-js ពន្យល់នីមួយៗជាមួយជម្រើសសុវត្ថិភាព ហើយណែនាំការកើនកំណែ semantic។",
  ],
  use: [
    "Use it in a release check so clients are not broken by a schema change.",
    "ប្រើវាក្នុងការត្រួតពិនិត្យការចេញផ្សាយ ដើម្បីកុំឱ្យ client ខូចដោយការផ្លាស់ប្តូរ schema។",
  ],
  kind: "analyzer",
  options: [
    areaOpt("input", SDL, ["The OLD (published) schema (SDL).", "schema ចាស់ (បានផ្សព្វផ្សាយ) (SDL)។"]),
    areaOpt("other", SDL_V2, ["The NEW schema (SDL).", "schema ថ្មី (SDL)។"], true),
    selectOpt("failOn", ["breaking", "dangerous"], "breaking", [
      "Verdict fails on breaking changes only, or on dangerous ones too.",
      "សេចក្តីសម្រេចបរាជ័យលើការផ្លាស់ប្តូរដែលបំបែកភាពឆបគ្នាតែប៉ុណ្ណោះ ឬលើគ្រោះថ្នាក់ផងដែរ។",
    ]),
  ],
  samples: [
    { input: SDL, options: { other: SDL_V2 } },
    { input: "type Query { a(x: Int): Int }", options: { other: "type Query { a(x: Int, y: Int): Int }", failOn: "dangerous" } },
  ],
  limits: [
    "Compares schemas only; it cannot know which fields real clients use (check your operation registry or usage metrics).",
    "ប្រៀបធៀបតែ schema វាមិនអាចដឹងថា client ពិតប្រើវាលណាទេ (ពិនិត្យ operation registry ឬ metrics)។",
  ],
  related: ["graphql-schema-comparison", "graphql-schema-validator"],
  ui: { inputLanguage: "code", outputLanguage: "text" },
  run: fromBoth(async (text, o) => {
    const { g, schema: a } = await schemaFrom(text);
    const { schema: b } = await schemaFrom(o.str("other", "") ?? "");
    const br = g.findBreakingChanges(a, b);
    const da = g.findDangerousChanges(a, b);
    const fmt = (list: { type: string; description: string }[]) =>
      list.map((c) => `- [${c.type}] ${c.description}\n    fix: ${FIXES[c.type] ?? "Review manually."}`).join("\n");
    const failOn = o.choice("failOn", ["breaking", "dangerous"], "breaking");
    const fails = br.length > 0 || (failOn === "dangerous" && da.length > 0);
    const bump = br.length ? "major" : da.length ? "minor (announce)" : "patch or none";
    return out(
      `BREAKING (${br.length})\n${fmt(br) || "none"}\n\nDANGEROUS (${da.length})\n${fmt(da) || "none"}\n\nVerdict: ${fails ? "FAIL" : "PASS"}   Suggested version bump: ${bump}\n`,
      "breaking-changes.txt",
      "text/plain",
      { breaking: br.length, dangerous: da.length },
    );
  }),
});

/* ---------------------------------------------------------------- response viewer / mock */

const responseViewer = defineTool({
  nameKh: "ឧបករណ៍មើលចម្លើយ GraphQL",
  desc: [
    "Reads a GraphQL response JSON: checks the data/errors shape against the spec, lists every error with its path, location and code, outlines the data tree and, when you also paste the query, reports requested fields that are missing from data.",
    "អាន JSON ចម្លើយ GraphQL៖ ពិនិត្យរូបរាង data/errors តាមស្តង់ដារ រាយ error នីមួយៗជាមួយផ្លូវ ទីតាំង និងកូដ គូសបញ្ជាក់ដើមឈើ data ហើយពេលអ្នកបិទភ្ជាប់ query ផងដែរ រាយការណ៍វាលដែលបានស្នើតែបាត់ពី data។",
  ],
  use: [
    "Use it to understand a response that has both data and errors, or an HTTP 200 that failed.",
    "ប្រើវាដើម្បីយល់ចម្លើយដែលមានទាំង data និង errors ឬ HTTP 200 ដែលបរាជ័យ។",
  ],
  kind: "parser",
  options: [
    areaOpt(
      "input",
      '{"data":{"user":{"id":"1","name":"Sokha","posts":null}},"errors":[{"message":"Posts service timed out","path":["user","posts"],"locations":[{"line":3,"column":5}],"extensions":{"code":"UPSTREAM_TIMEOUT"}}]}',
      ["The GraphQL response JSON.", "JSON ចម្លើយ GraphQL។"],
    ),
    areaOpt("query", "", [
      "The query that produced it (optional; enables the missing-field check).",
      "query ដែលបង្កើតវា (ជាជម្រើស បើកការពិនិត្យវាលបាត់)។",
    ]),
  ],
  samples: [
    {
      input:
        '{"data":{"user":{"id":"1","name":"Sokha","posts":null}},"errors":[{"message":"Posts service timed out","path":["user","posts"],"locations":[{"line":3,"column":5}],"extensions":{"code":"UPSTREAM_TIMEOUT"}}]}',
      options: { query: "{ user { id name posts { id } email } }" },
    },
    { input: '{"errors":[{"message":"Cannot query field \\"nope\\" on type \\"User\\"."}]}' },
  ],
  related: ["graphql-request-tester", "graphql-mock-response-generator"],
  ui: { inputLanguage: "json", outputLanguage: "text" },
  run: fromBoth(async (text, o) => {
    const j = parseJson(checkText(text));
    const s = summarizeResponse(j);
    const o2: string[] = [];
    if (j && typeof j === "object" && !Array.isArray(j) && (j as Record<string, unknown>).data)
      outline((j as Record<string, unknown>).data, "", o2);
    const q = (o.str("query", "") ?? "").trim();
    const missing: string[] = [];
    if (q && j && typeof j === "object") {
      const { g, doc } = await parseDoc(q);
      const frags = fragmentsOf(g, doc);
      const op = pickOperation(g, doc, null);
      const walk = (set: SelectionSetNode, data: unknown, path: string, depth: number) => {
        if (depth > GQL_LIMITS.maxNest || missing.length > 50) return;
        if (Array.isArray(data)) return void (data[0] !== undefined && walk(set, data[0], path + "[0]", depth + 1));
        if (!data || typeof data !== "object") return;
        for (const sel of set.selections) {
          if (sel.kind === g.Kind.FIELD) {
            const f: FieldNode = sel;
            const key = f.alias?.value ?? f.name.value;
            if (!(key in (data as object))) missing.push(`${path}${key}`);
            else if (f.selectionSet) walk(f.selectionSet, (data as Record<string, unknown>)[key], `${path}${key}.`, depth + 1);
          } else if (sel.kind === g.Kind.INLINE_FRAGMENT) walk(sel.selectionSet, data, path, depth + 1);
          else {
            const d = frags.get(sel.name.value);
            if (d && depth < 20) walk(d.selectionSet, data, path, depth + 1);
          }
        }
      };
      const data = (j as Record<string, unknown>).data;
      if (data) walk(op.selectionSet, data, "", 0);
    }
    return out(
      `# Summary\n${s.lines.join("\n")}\n\n# Data outline\n${o2.join("\n") || "(no data)"}\n${q ? `\n# Requested but missing from data\n${missing.join("\n") || "none"}\n` : ""}`,
      "response-report.txt",
      "text/plain",
      { errors: s.errors },
    );
  }),
});

const mockGenerator = defineTool({
  nameKh: "ឧបករណ៍បង្កើតចម្លើយ Mock GraphQL",
  desc: [
    "Generates a deterministic mock response for a query against a schema: every selected field gets a type-correct value (names, emails, dates by field name), lists have a fixed size, unions and interfaces use their possible types, fragments and aliases are honoured.",
    "បង្កើតចម្លើយ mock ដែលអាចធ្វើឡើងវិញសម្រាប់ query លើ schema៖ វាលដែលបានជ្រើសទាំងអស់ទទួលតម្លៃត្រឹមត្រូវតាមប្រភេទ (ឈ្មោះ អ៊ីមែល កាលបរិច្ឆេទតាមឈ្មោះវាល) list មានទំហំថេរ union និង interface ប្រើប្រភេទដែលអាចមាន fragment និង alias ត្រូវបានគោរព។",
  ],
  use: [
    "Use it to prototype a client or write a test fixture before the server exists.",
    "ប្រើវាដើម្បីធ្វើគំរូ client ឬសរសេរ fixture តេស្ត មុនម៉ាស៊ីនមេមាន។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", SDL, SDL_DESC),
    areaOpt(
      "query",
      'query { users(first: 2) { id name email role posts(first: 2) { title } } search(text: "a") { __typename ... on User { name } ... on Post { title } } }',
      ["The operation to mock.", "operation ដែលត្រូវ mock។"],
      true,
    ),
    OPNAME_OPT,
    numOpt("listSize", 3, 0, 20, [
      "Items per list (a `first`/`limit` literal argument lowers it).",
      "ធាតុក្នុងមួយ list (អាគុយម៉ង់ literal `first`/`limit` បន្ថយវា)។",
    ]),
    numOpt("seed", 1, 0, 1_000_000),
  ],
  samples: [
    {
      input: SDL,
      options: {
        query:
          'query { users(first: 2) { id name email role posts(first: 2) { title } } search(text: "a") { __typename ... on User { name } ... on Post { title } } }',
      },
    },
    {
      input: SDL,
      options: { query: "query Q { me: user(id: 1) { ...F } } fragment F on User { id handle: name role }", listSize: 1, seed: 8 },
    },
  ],
  limits: [
    "Values are placeholders, not realistic data; no resolvers, no argument-dependent results. The response is capped at 20000 values.",
    "តម្លៃជា placeholder មិនមែនទិន្នន័យជាក់ស្តែងទេ គ្មាន resolver គ្មានលទ្ធផលពឹងលើអាគុយម៉ង់។ ចម្លើយកំណត់ត្រឹម 20000 តម្លៃ។",
  ],
  related: ["graphql-response-viewer", "graphql-query-builder"],
  ui: { inputLanguage: "code", outputLanguage: "json" },
  run: fromBoth(async (text, o) => {
    const { g, schema } = await schemaFrom(text);
    const { doc } = await parseDoc(o.str("query", "") ?? "");
    const errs = g.validate(schema, doc).map((e) => e.message);
    if (errs.length)
      fail("INVALID_QUERY", ["The query does not match the schema: {d}", "query មិនត្រូវនឹង schema ទេ៖ {d}"], {
        d: errs.slice(0, 3).join("; "),
      });
    const r = mockOperation(g, schema, doc, {
      seed: o.int("seed", 1),
      listSize: o.int("listSize", 3, 0, 20),
      operationName: (o.str("operationName", "") ?? "").trim() || null,
    });
    return out(JSON.stringify({ data: r.data }, null, 2) + "\n", "mock-response.json", "application/json", { values: r.nodes });
  }),
});

/* ---------------------------------------------------------------- analyzers */

const complexity = defineTool({
  nameKh: "ឧបករណ៍វិភាគភាពស្មុគស្មាញ GraphQL Query",
  desc: [
    "Scores the cost of an operation with a documented model: cost(field) = (scalar or object base cost) + multiplier * cost(children), where the multiplier is the first/last/limit argument (literal or variable) or a default list size. Aliases and fragments are expanded (fragments memoised), cycles are cut and the largest contributors are listed.",
    "ដាក់ពិន្ទុតម្លៃនៃ operation តាមម៉ូដែលចងក្រងឯកសារ៖ cost(field) = (តម្លៃមូលដ្ឋាន scalar ឬ object) + មេគុណ * cost(កូន) ដែលមេគុណជាអាគុយម៉ង់ first/last/limit (literal ឬ variable) ឬទំហំ list លំនាំដើម។ alias និង fragment ត្រូវបានពង្រីក វដ្តត្រូវបានកាត់ ហើយអ្នកចូលរួមធំបំផុតត្រូវបានរាយ។",
  ],
  use: [
    "Use it to pick a cost limit for your gateway and to find queries that would be expensive.",
    "ប្រើវាដើម្បីជ្រើសដែនកំណត់តម្លៃសម្រាប់ gateway និងរកមើល query ដែលនឹងថ្លៃ។",
  ],
  kind: "analyzer",
  options: [
    areaOpt("input", Q, ["The GraphQL operation (with fragments) to score.", "operation GraphQL (ជាមួយ fragment) ដែលត្រូវដាក់ពិន្ទុ។"]),
    SCHEMA_OPT(),
    OPNAME_OPT,
    numOpt("scalarCost", 0, 0, 1000, ["Base cost of a leaf (scalar/enum) field.", "តម្លៃមូលដ្ឋាននៃវាល leaf (scalar/enum)។"]),
    numOpt("objectCost", 1, 0, 1000, ["Base cost of a field that returns an object or list.", "តម្លៃមូលដ្ឋាននៃវាលដែលត្រឡប់ object ឬ list។"]),
    numOpt("defaultListSize", 10, 1, 10000, [
      "Assumed length of a list without a first/limit argument (needs the schema).",
      "ប្រវែង list ដែលសន្មត់ពេលគ្មានអាគុយម៉ង់ first/limit (ត្រូវការ schema)។",
    ]),
    numOpt("maxListSize", 1000, 1, 100000, [
      "Cap for a first/limit value (the server would clamp it too).",
      "កំណត់ជាន់លើសម្រាប់តម្លៃ first/limit (ម៉ាស៊ីនមេក៏កំណត់ដែរ)។",
    ]),
    numOpt("maxCost", 1000, 1, 1_000_000_000, ["The cost limit to compare with.", "ដែនកំណត់តម្លៃសម្រាប់ប្រៀបធៀប។"]),
    areaOpt("variables", "", [
      "Variable values as JSON (used for first/limit variables).",
      "តម្លៃ variable ជា JSON (ប្រើសម្រាប់ variable first/limit)។",
    ]),
    areaOpt("costMap", "", [
      'Per-field cost overrides as JSON, for example {"Query.search": 20}.',
      'តម្លៃជំនួសតាមវាលជា JSON ឧទាហរណ៍ {"Query.search": 20}។',
    ]),
  ],
  samples: [
    { input: Q, options: { schema: SDL } },
    {
      input:
        "query Bomb { " + Array.from({ length: 40 }, (_, i) => `a${i}: users(first: 100) { posts(first: 100) { id } }`).join(" ") + " }",
      options: { schema: SDL, maxCost: 5000 },
    },
  ],
  limits: [
    "An estimate from the document, not from real data; @skip/@include are counted as taken; without a schema list fields are only multiplied when they carry first/limit.",
    "ការប៉ាន់ស្មានពីឯកសារ មិនមែនពីទិន្នន័យពិតទេ @skip/@include ត្រូវបានរាប់ថាត្រូវបានយក ដោយគ្មាន schema list គុណតែពេលមាន first/limit។",
  ],
  related: ["graphql-query-depth-analyzer", "graphql-query-validator"],
  ui: { inputLanguage: "code", outputLanguage: "text" },
  run: fromBoth(async (text, o) => {
    const { g, doc } = await parseDoc(text);
    const op = pickOperation(g, doc, (o.str("operationName", "") ?? "").trim() || null);
    const sdl = (o.str("schema", "") ?? "").trim();
    const schema = sdl ? (await schemaFrom(sdl)).schema : undefined;
    const cm = (o.str("costMap", "") ?? "").trim();
    const overrides = cm ? (parseVars(cm) as Record<string, number>) : {};
    for (const v of Object.values(overrides))
      if (typeof v !== "number" || !Number.isFinite(v) || v < 0)
        fail("INVALID_JSON", ["costMap values must be non-negative numbers.", "តម្លៃ costMap ត្រូវតែជាលេខមិនអវិជ្ជមាន។"]);
    const r = operationCost(g, doc, op, schema, {
      scalarCost: o.num("scalarCost", 0),
      objectCost: o.num("objectCost", 1),
      defaultListSize: o.int("defaultListSize", 10, 1, 10000),
      maxListSize: o.int("maxListSize", 1000, 1, 100000),
      overrides,
      variables: parseVars(o.str("variables", "")),
    });
    const max = o.num("maxCost", 1000);
    const over = r.overflow || r.cost > max;
    return out(
      `Operation: ${op.name?.value ?? "(anonymous)"} (${op.operation})\nCost: ${r.overflow ? "overflow (more than 1e308)" : r.cost}\nLimit: ${max}   Verdict: ${over ? "REJECT (over the limit)" : "OK"}\nFields counted: ${r.fields}   Aliased fields: ${r.aliases}${r.aliases > 50 ? "   (many aliases: possible alias bomb)" : ""}\n${r.cycles.length ? `Fragment cycles (cut): ${r.cycles.join(", ")}\n` : ""}${schema ? "" : "No schema: list sizes only from first/limit arguments.\n"}\nTop contributors:\n${r.top.map((t) => `  ${t.path || "/"}: ${t.cost}`).join("\n") || "  (none)"}\n\nModel: cost(field) = base + multiplier * cost(children); multiplier = first/last/limit/pageSize/take/count argument, else default list size for list fields.\n`,
      "complexity.txt",
      "text/plain",
      { cost: r.overflow ? "overflow" : r.cost, verdict: over ? "reject" : "ok" },
    );
  }),
});

const depthAnalyzer = defineTool({
  nameKh: "ឧបករណ៍វិភាគជម្រៅ GraphQL Query",
  desc: [
    "Measures how deep an operation nests: fields count one level each, inline fragments add none, named fragments are expanded with a cycle guard, and the deepest path is shown next to your depth limit.",
    "វាស់ជម្រៅ nested នៃ operation៖ វាលរាប់មួយកម្រិតម្នាក់ inline fragment មិនបន្ថែម fragment មានឈ្មោះត្រូវបានពង្រីកជាមួយការការពារវដ្ត ហើយបង្ហាញផ្លូវជ្រៅបំផុតជាមួយដែនកំណត់ជម្រៅរបស់អ្នក។",
  ],
  use: ["Use it to choose a depth limit and to check that a query stays under it.", "ប្រើវាដើម្បីជ្រើសដែនកំណត់ជម្រៅ និងពិនិត្យថា query នៅក្រោមវា។"],
  kind: "analyzer",
  options: [
    areaOpt("input", Q, ["The GraphQL document to measure.", "ឯកសារ GraphQL ដែលត្រូវវាស់។"]),
    OPNAME_OPT,
    numOpt("maxDepth", 7, 1, 100, ["The depth limit to compare with.", "ដែនកំណត់ជម្រៅសម្រាប់ប្រៀបធៀប។"]),
    boolOpt("countTypename", true, ["Count __typename as a level.", "រាប់ __typename ជាកម្រិតមួយ។"]),
  ],
  samples: [
    { input: Q },
    {
      input: "{ a { b { c { d { e { f { g { h } } } } } } } }\nfragment X on T { ...Y }\nfragment Y on T { ...X a }",
      options: { maxDepth: 5 },
    },
  ],
  limits: ["Documents nested deeper than 100 brackets are refused before parsing.", "ឯកសារ nested ជ្រៅជាង 100 តង្កៀបត្រូវបានបដិសេធមុនញែក។"],
  related: ["graphql-query-complexity-analyzer", "graphql-query-validator"],
  ui: { inputLanguage: "code", outputLanguage: "text" },
  run: fromBoth(async (text, o) => {
    const { g, doc } = await parseDoc(text);
    const ops = doc.definitions.filter((d) => d.kind === g.Kind.OPERATION_DEFINITION);
    const name = (o.str("operationName", "") ?? "").trim();
    const picked = name ? [pickOperation(g, doc, name)] : ops.length ? ops : [pickOperation(g, doc, null)];
    const max = o.int("maxDepth", 7, 1, 100);
    const lines = picked.map((op) => {
      const r = operationDepth(g, doc, op, o.bool("countTypename", true));
      return `${op.name?.value ?? "(anonymous)"} (${op.operation}): depth ${r.depth} ${r.depth > max ? `> ${max} REJECT` : `<= ${max} OK`}\n  deepest path: ${r.path.join(" > ") || "(none)"}${r.cycles.length ? `\n  fragment cycles cut: ${r.cycles.join(", ")}` : ""}`;
    });
    return out(lines.join("\n") + "\n", "depth.txt", "text/plain", { operations: picked.length });
  }),
});

/* ---------------------------------------------------------------- converters */

const toCurlTool = defineTool({
  nameKh: "ឧបករណ៍បម្លែង GraphQL ទៅ cURL",
  desc: [
    "Turns a GraphQL operation into a copyable, correctly shell-quoted cURL command: POST with a JSON body (query, variables, operationName) or GET with URL-encoded parameters, optionally minified, with secrets redacted.",
    "បម្លែង operation GraphQL ទៅជាពាក្យបញ្ជា cURL ដែលអាចចម្លងបាន ដែលដាក់សញ្ញាសម្រង់ shell ត្រឹមត្រូវ៖ POST ជាមួយ body JSON (query, variables, operationName) ឬ GET ជាមួយ parameter ដែលអ៊ិនកូដ URL អាចបង្រួម ហើយលាក់សម្ងាត់។",
  ],
  use: [
    "Use it to share a reproducible request or run an operation from a terminal.",
    "ប្រើវាដើម្បីចែករំលែកសំណើដែលអាចធ្វើឡើងវិញ ឬដំណើរការ operation ពី terminal។",
  ],
  kind: "converter",
  options: [
    areaOpt("input", Q, ["The GraphQL operation.", "operation GraphQL។"]),
    textOpt("url", "https://api.example.com/graphql", ["The GraphQL endpoint URL.", "URL នៃ GraphQL endpoint។"]),
    areaOpt("variables", '{"n": 3}', ["Variables as a JSON object (optional).", "variables ជា object JSON (ជាជម្រើស)។"]),
    OPNAME_OPT,
    areaOpt("headers", "Authorization: Bearer YOUR_TOKEN", ["Headers, one `Name: value` per line.", "header មួយ `Name: value` ក្នុងមួយបន្ទាត់។"]),
    selectOpt("method", ["POST", "GET"], "POST", [
      "POST with a JSON body (recommended) or GET with query parameters.",
      "POST ជាមួយ body JSON (ណែនាំ) ឬ GET ជាមួយ query parameter។",
    ]),
    boolOpt("compact", true, ["Minify the query first.", "បង្រួម query ជាមុន។"]),
    boolOpt("redact", true),
  ],
  samples: [
    { input: Q, options: { variables: '{"n": 3}' } },
    {
      input: "{ users { id } }",
      options: {
        method: "GET",
        compact: false,
        headers: "X-Api-Key: abc",
        url: "http://localhost:4000/graphql",
        variables: "",
        redact: false,
      },
    },
  ],
  sensitive: true,
  related: ["graphql-request-tester", "graphql-query-minifier"],
  ui: { inputLanguage: "code", outputLanguage: "bash" },
  run: fromBoth(async (text, o) => {
    const { g, doc } = await parseDoc(text);
    const opName = (o.str("operationName", "") ?? "").trim();
    if (opName) pickOperation(g, doc, opName);
    const q = o.bool("compact", true) ? await minify(g, text, doc) : text.trim();
    const vars = parseVars(o.str("variables", ""));
    const u = parseHttpUrl((o.str("url", "") ?? "").trim());
    const spec = emptyRequest();
    const headers = (o.str("headers", "") ?? "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const i = l.indexOf(":");
        if (i < 1 || !/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(l.slice(0, i).trim()))
          fail("INVALID_HEADER", ['Header line "{l}" must look like `Name: value`.', 'បន្ទាត់ header "{l}" ត្រូវមើលទៅដូច `Name: value`។'], {
            l: l.slice(0, 40),
          });
        return { name: l.slice(0, i).trim(), value: l.slice(i + 1).trim() };
      });
    if (o.choice("method", ["POST", "GET"], "POST") === "GET") {
      u.searchParams.set("query", q);
      if (vars) u.searchParams.set("variables", JSON.stringify(vars));
      if (opName) u.searchParams.set("operationName", opName);
      spec.method = "GET";
      spec.headers = [{ name: "Accept", value: "application/graphql-response+json, application/json" }, ...headers];
    } else {
      spec.method = "POST";
      spec.headers = [{ name: "Content-Type", value: "application/json" }, ...headers];
      spec.body = {
        kind: "json",
        text: JSON.stringify({ query: q, ...(vars ? { variables: vars } : {}), ...(opName ? { operationName: opName } : {}) }),
      };
    }
    spec.url = u.toString();
    return out(toCurl(spec, { multiline: true, redact: o.bool("redact", true) }) + "\n", "graphql.curl.sh", "text/plain", {
      method: spec.method,
    });
  }),
});
async function minify(g: G, text: string, doc: DocumentNode): Promise<string> {
  const lexer = new g.Lexer(new g.Source(text));
  let res = "";
  let prev: string | null = null;
  const wordy = (k: string) => k === g.TokenKind.NAME || k === g.TokenKind.INT || k === g.TokenKind.FLOAT;
  for (let t = lexer.advance(); t.kind !== g.TokenKind.EOF; t = lexer.advance()) {
    if (prev && wordy(prev) && wordy(t.kind)) res += " ";
    res += text.slice(t.start, t.end);
    prev = t.kind;
  }
  if (g.print(g.parse(res)) !== g.print(doc)) return text.trim();
  return res;
}

const toTs = defineTool({
  nameKh: "ឧបករណ៍បម្លែង GraphQL ទៅ TypeScript",
  desc: [
    "Generates TypeScript types from an SDL schema: scalars (with your mapping for custom ones), enums as unions or enums, input types, object and interface types with extends, unions, nullability as `| null` or optional, and argument interfaces.",
    "បង្កើតប្រភេទ TypeScript ពី schema SDL៖ scalar (ជាមួយ mapping របស់អ្នកសម្រាប់ប្រភេទផ្ទាល់ខ្លួន) enum ជា union ឬ enum ប្រភេទ input ប្រភេទ object និង interface ជាមួយ extends union nullability ជា `| null` ឬ optional និង interface អាគុយម៉ង់។",
  ],
  use: [
    "Use it to type your client models from the schema without a heavy code generator.",
    "ប្រើវាដើម្បីដាក់ប្រភេទម៉ូដែល client ពី schema ដោយគ្មាន code generator ធ្ងន់។",
  ],
  kind: "converter",
  options: [
    areaOpt("input", SDL, SDL_DESC),
    selectOpt("enums", ["union", "enum"], "union", [
      "Emit enums as string unions or TypeScript enums.",
      "បង្កើត enum ជា string union ឬ enum TypeScript។",
    ]),
    boolOpt("optionalNullable", false, ["Write nullable fields as `field?: T | null`.", "សរសេរវាល nullable ជា `field?: T | null`។"]),
    boolOpt("includeArgs", true, ["Generate an interface for field arguments.", "បង្កើត interface សម្រាប់អាគុយម៉ង់វាល។"]),
    boolOpt("comments", true, ["Keep descriptions as doc comments.", "រក្សាការពិពណ៌នាជាមតិយោបល់ឯកសារ។"]),
    textOpt("scalarDefault", "unknown", [
      "TypeScript type for custom scalars without a mapping.",
      "ប្រភេទ TypeScript សម្រាប់ scalar ផ្ទាល់ខ្លួនដែលគ្មាន mapping។",
    ]),
    areaOpt("scalars", "", [
      'Custom scalar mapping as JSON, for example {"DateTime": "string", "JSON": "Record<string, unknown>"}.',
      'mapping scalar ផ្ទាល់ខ្លួនជា JSON ឧទាហរណ៍ {"DateTime": "string"}។',
    ]),
  ],
  samples: [
    { input: "scalar DateTime\n" + SDL, options: { scalars: '{"DateTime": "string"}' } },
    { input: SDL, options: { enums: "enum", optionalNullable: true, includeArgs: false, comments: false } },
  ],
  limits: [
    "Types the schema, not operations: use a client codegen when you need result types per query.",
    "ដាក់ប្រភេទ schema មិនមែន operation ទេ ប្រើ client codegen ពេលត្រូវការប្រភេទលទ្ធផលក្នុងមួយ query។",
  ],
  related: ["graphql-schema-viewer", "graphql-documentation-generator"],
  ui: { inputLanguage: "code", outputLanguage: "typescript" },
  run: fromBoth(async (text, o) => {
    const { g, schema } = await schemaFrom(text);
    const sc = (o.str("scalars", "") ?? "").trim() ? (parseVars(o.str("scalars", "")) as Record<string, unknown>) : {};
    const scalars: Record<string, string> = {};
    for (const [k, v] of Object.entries(sc)) {
      if (typeof v !== "string" || !validScalarTs(v))
        fail(
          "INVALID_INPUT",
          [
            'The TypeScript type for scalar "{k}" is not accepted (use a simple type name).',
            'ប្រភេទ TypeScript សម្រាប់ scalar "{k}" មិនត្រូវបានទទួលទេ (ប្រើឈ្មោះប្រភេទសាមញ្ញ)។',
          ],
          { k: k.slice(0, 30) },
        );
      scalars[k] = v;
    }
    const def = (o.str("scalarDefault", "unknown") ?? "unknown").trim();
    if (!validScalarTs(def))
      fail("INVALID_INPUT", ["scalarDefault is not a simple TypeScript type name.", "scalarDefault មិនមែនជាឈ្មោះប្រភេទ TypeScript សាមញ្ញទេ។"]);
    const ts = toTypeScript(g, schema, {
      enums: o.choice("enums", ["union", "enum"], "union"),
      optionalNullable: o.bool("optionalNullable", false),
      includeArgs: o.bool("includeArgs", true),
      comments: o.bool("comments", true),
      scalarDefault: def,
      scalars,
    });
    return out(ts, "schema.d.ts", "text/plain", { types: userTypes(g, schema).length });
  }),
});

const docs = defineTool({
  nameKh: "ឧបករណ៍បង្កើតឯកសារ GraphQL",
  desc: [
    "Generates Markdown reference documentation from an SDL schema: operation roots, a table of contents, and a section per type with field tables (arguments, types, descriptions, deprecations), enum values, union members, interface implementers and custom directives.",
    "បង្កើតឯកសារយោង Markdown ពី schema SDL៖ root operation តារាងមាតិកា និងផ្នែកក្នុងមួយប្រភេទជាមួយតារាងវាល (អាគុយម៉ង់ ប្រភេទ ការពិពណ៌នា ការលែងប្រើ) តម្លៃ enum សមាជិក union អ្នកអនុវត្ត interface និង directive ផ្ទាល់ខ្លួន។",
  ],
  use: ["Use it to publish API docs straight from the schema's descriptions.", "ប្រើវាដើម្បីផ្សព្វផ្សាយឯកសារ API ដោយផ្ទាល់ពីការពិពណ៌នារបស់ schema។"],
  kind: "generator",
  options: [areaOpt("input", SDL, SDL_DESC), textOpt("title", "GraphQL API Reference", ["Title of the document.", "ចំណងជើងឯកសារ។"])],
  samples: [
    { input: SDL },
    {
      input:
        '"""Pipes | and <tags> are escaped."""\ntype Query { a(x: Int = 1): [String!]! @deprecated(reason: "use b"), b: String }\ndirective @auth(role: String) on FIELD_DEFINITION',
      options: { title: "Mini API" },
    },
  ],
  related: ["graphql-schema-viewer", "graphql-to-typescript-converter"],
  ui: { inputLanguage: "code", outputLanguage: "markdown" },
  run: fromBoth(async (text, o) => {
    const { g, schema } = await schemaFrom(text);
    return out(
      toMarkdown(g, schema, (o.str("title", "GraphQL API Reference") ?? "GraphQL API Reference").slice(0, 120)),
      "graphql-docs.md",
      "text/markdown",
      { types: userTypes(g, schema).length },
    );
  }),
});

export const GRAPHQL_TOOLS_2: ApiToolMap = {
  "graphql-schema-editor": schemaEditor,
  "graphql-schema-viewer": schemaViewer,
  "graphql-schema-generator": schemaGenerator,
  "graphql-schema-validator": schemaValidator,
  "graphql-schema-comparison": schemaComparison,
  "graphql-breaking-change-detector": breaking,
  "graphql-response-viewer": responseViewer,
  "graphql-mock-response-generator": mockGenerator,
  "graphql-query-complexity-analyzer": complexity,
  "graphql-query-depth-analyzer": depthAnalyzer,
  "graphql-to-curl-converter": toCurlTool,
  "graphql-to-typescript-converter": toTs,
  "graphql-documentation-generator": docs,
};
