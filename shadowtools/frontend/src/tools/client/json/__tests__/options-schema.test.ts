import { describe, expect, it } from "vitest";
import { Opts } from "../../shared/opts";
import { SCHEMA_TOOLS } from "../schema";

const run = (slug: string, options: Record<string, unknown>) => SCHEMA_TOOLS[slug](new Opts(options));

const SAMPLE = JSON.stringify({
  id: 1001,
  name: "Sok",
  balance: 12.5,
  active: true,
  email: "sok@example.com",
  website: "https://example.com",
  uuid: "123e4567-e89b-42d3-a456-426614174000",
  createdAt: "2024-01-15T10:30:00Z",
  birthDate: "2000-05-01",
  ip: "192.168.1.1",
  address: { city: "Phnom Penh", zip: "12000" },
  note: null,
});

describe("json-to-json-schema options", () => {
  it("detectFormats emits JSON Schema formats only when enabled", () => {
    const def = JSON.parse(run("json-to-json-schema", { input: SAMPLE }).text);
    expect(def.properties.email.format).toBeUndefined();
    expect(def.properties.createdAt.format).toBeUndefined();

    const withFmt = JSON.parse(run("json-to-json-schema", { input: SAMPLE, detectFormats: true }).text);
    expect(withFmt.properties.email.format).toBe("email");
    expect(withFmt.properties.website.format).toBe("uri");
    expect(withFmt.properties.uuid.format).toBe("uuid");
    expect(withFmt.properties.createdAt.format).toBe("date-time");
    expect(withFmt.properties.birthDate.format).toBe("date");
    expect(withFmt.properties.ip.format).toBe("ipv4");
  });

  it("includeExamples attaches sample values as examples", () => {
    const def = JSON.parse(run("json-to-json-schema", { input: SAMPLE }).text);
    expect(def.properties.id.examples).toBeUndefined();

    const withEx = JSON.parse(run("json-to-json-schema", { input: SAMPLE, includeExamples: true }).text);
    expect(withEx.properties.id.examples).toEqual([1001]);
    expect(withEx.properties.name.examples).toEqual(["Sok"]);
    expect(withEx.properties.address.properties.city.examples).toEqual(["Phnom Penh"]);
  });

  it("useDefs extracts nested objects into $defs or definitions", () => {
    const def = JSON.parse(run("json-to-json-schema", { input: SAMPLE }).text);
    expect(def.$defs).toBeUndefined();
    expect(def.properties.address.type).toBe("object");

    const v2020 = JSON.parse(run("json-to-json-schema", { input: SAMPLE, useDefs: true }).text);
    expect(v2020.properties.address).toEqual({ $ref: "#/$defs/Address" });
    expect(v2020.$defs.Address.properties.city.type).toBe("string");

    const v07 = JSON.parse(run("json-to-json-schema", { input: SAMPLE, draft: "draft-07", useDefs: true }).text);
    expect(v07.properties.address).toEqual({ $ref: "#/definitions/Address" });
    expect(v07.definitions.Address.type).toBe("object");
  });

  it("schemaId adds $id to the root schema", () => {
    const def = JSON.parse(run("json-to-json-schema", { input: SAMPLE }).text);
    expect(def.$id).toBeUndefined();

    const withId = JSON.parse(run("json-to-json-schema", { input: SAMPLE, schemaId: "https://example.com/user.schema.json" }).text);
    expect(withId.$id).toBe("https://example.com/user.schema.json");
  });

  it("sortFields sorts object properties alphabetically", () => {
    const input = JSON.stringify({ z: 1, a: 2, m: 3 });
    const def = JSON.parse(run("json-to-json-schema", { input }).text);
    expect(Object.keys(def.properties)).toEqual(["z", "a", "m"]);

    const sorted = JSON.parse(run("json-to-json-schema", { input, sortFields: true }).text);
    expect(Object.keys(sorted.properties)).toEqual(["a", "m", "z"]);
  });
});

describe("json-schema-to-json and json-schema-faker options", () => {
  const SCHEMA = JSON.stringify({
    type: "object",
    required: ["id"],
    properties: {
      id: { type: "integer", minimum: 1, maximum: 500 },
      name: { type: "string", default: "Preset", examples: ["ExampleName"] },
      email: { type: "string", format: "email" },
      role: { enum: ["admin", "editor", "viewer"] },
      tags: { type: "array", items: { type: "string" } },
    },
  });

  for (const slug of ["json-schema-to-json", "json-schema-faker"] as const) {
    it(`${slug}: requiredOnly omits optional properties`, () => {
      const def = JSON.parse(run(slug, { input: SCHEMA }).text);
      expect(Object.keys(def)).toContain("name");

      const req = JSON.parse(run(slug, { input: SCHEMA, requiredOnly: true }).text);
      expect(Object.keys(req)).toEqual(["id"]);
    });

    it(`${slug}: arrayLength controls generated list length`, () => {
      const def = JSON.parse(run(slug, { input: SCHEMA }).text);
      expect(def.tags).toHaveLength(1);

      const three = JSON.parse(run(slug, { input: SCHEMA, arrayLength: 3 }).text);
      expect(three.tags).toHaveLength(3);

      const empty = JSON.parse(run(slug, { input: SCHEMA, arrayLength: 0 }).text);
      expect(empty.tags).toHaveLength(0);
    });

    it(`${slug}: useDefaults controls whether schema default/examples are used`, () => {
      const def = JSON.parse(run(slug, { input: SCHEMA }).text);
      expect(def.name).toBe("Preset");

      const fresh = JSON.parse(run(slug, { input: SCHEMA, useDefaults: false }).text);
      expect(fresh.name).toBe("string");
    });

    it(`${slug}: count generates an array of samples`, () => {
      const single = JSON.parse(run(slug, { input: SCHEMA }).text);
      expect(Array.isArray(single)).toBe(false);

      const many = JSON.parse(run(slug, { input: SCHEMA, count: 3 }).text);
      expect(Array.isArray(many)).toBe(true);
      expect(many).toHaveLength(3);
    });

    it(`${slug}: seed produces deterministic varied fake values`, () => {
      const staticOut = JSON.parse(run(slug, { input: SCHEMA }).text);
      const s1 = JSON.parse(run(slug, { input: SCHEMA, seed: 42, useDefaults: false }).text);
      const s1Again = JSON.parse(run(slug, { input: SCHEMA, seed: 42, useDefaults: false }).text);
      const s2 = JSON.parse(run(slug, { input: SCHEMA, seed: 99, useDefaults: false }).text);

      expect(s1).toEqual(s1Again);
      expect(s1).not.toEqual(staticOut);
      expect(s1).not.toEqual(s2);
      expect(s1.email).toMatch(/@/);
      expect(["admin", "editor", "viewer"]).toContain(s1.role);
    });
  }
});

describe("json-schema-compare options", () => {
  const OLD = JSON.stringify({
    title: "User v1",
    type: "object",
    required: ["id", "legacy"],
    properties: {
      id: { type: "integer" },
      legacy: { type: "string" },
      removedField: { type: "string" },
    },
    $defs: {
      Addr: { type: "object", properties: { city: { type: "string" } } },
    },
  });
  const NEW = JSON.stringify({
    title: "User v2",
    type: "object",
    required: ["id", "addedReq"],
    properties: {
      id: { type: "integer" },
      legacy: { type: "string" },
      addedReq: { type: "string" },
      addedOpt: { type: "boolean" },
    },
    $defs: {
      Addr: { type: "object", properties: { city: { type: "integer" } } },
    },
  });

  it("breakingOnly filters out non-breaking additions and loosened requirements", () => {
    const all = run("json-schema-compare", { input: OLD, input2: NEW }).text;
    expect(all).toContain("addedOpt");
    expect(all).toContain("no longer required");
    expect(all).toContain("removedField");

    const brk = run("json-schema-compare", { input: OLD, input2: NEW, breakingOnly: true }).text;
    expect(brk).not.toContain("addedOpt");
    expect(brk).not.toContain("no longer required");
    expect(brk).toContain("removedField");
    expect(brk).toContain("addedReq: now required");
  });

  it("includeMetadata compares title and description", () => {
    const def = run("json-schema-compare", { input: OLD, input2: NEW }).text;
    expect(def).not.toContain("title");

    const withMeta = run("json-schema-compare", { input: OLD, input2: NEW, includeMetadata: true }).text;
    expect(withMeta).toContain('title "User v1" -> "User v2"');
  });

  it("compareDefs compares $defs entries", () => {
    const def = run("json-schema-compare", { input: OLD, input2: NEW }).text;
    expect(def).not.toContain("$defs.Addr");

    const withDefs = run("json-schema-compare", { input: OLD, input2: NEW, compareDefs: true }).text;
    expect(withDefs).toContain("$.$defs.Addr.city");
  });

  it("outputFormat json emits structured JSON diff", () => {
    const res = run("json-schema-compare", { input: OLD, input2: NEW, outputFormat: "json" });
    expect(res.filename).toBe("schema-diff.json");
    const parsed = JSON.parse(res.text);
    expect(parsed.differences).toBeGreaterThan(0);
    expect(Array.isArray(parsed.changes)).toBe(true);
    expect(parsed.changes[0]).toHaveProperty("breaking");
  });
});

describe("json-to-zod options", () => {
  const input = JSON.stringify({ id: 1, name: "Sok" });

  it("exportSchema adds export to const", () => {
    expect(run("json-to-zod", { input }).text).toContain("\nconst rootSchema =");
    expect(run("json-to-zod", { input, exportSchema: true }).text).toContain("\nexport const rootSchema =");
  });

  it("exportType controls inferred type output", () => {
    expect(run("json-to-zod", { input }).text).toContain("export type Root = z.infer<typeof rootSchema>;");
    expect(run("json-to-zod", { input, exportType: false }).text).not.toContain("z.infer");
  });

  it("strict appends .strict()", () => {
    expect(run("json-to-zod", { input }).text).not.toContain(".strict()");
    expect(run("json-to-zod", { input, strict: true }).text).toContain("}).strict();");
  });

  it("allOptional marks every field optional", () => {
    expect(run("json-to-zod", { input }).text).not.toContain(".optional()");
    const out = run("json-to-zod", { input, allOptional: true }).text;
    expect(out).toContain("id: z.number().int().optional(),");
    expect(out).toContain("name: z.string().optional(),");
  });

  it("indent changes indentation", () => {
    expect(run("json-to-zod", { input, indent: "4" }).text).toContain("    id:");
    expect(run("json-to-zod", { input, indent: "tab" }).text).toContain("\tid:");
  });
});

describe("json-to-yup options", () => {
  const input = JSON.stringify({ id: 1, name: "Sok" });

  it("exportSchema adds export to const", () => {
    expect(run("json-to-yup", { input }).text).toContain("\nconst rootSchema =");
    expect(run("json-to-yup", { input, exportSchema: true }).text).toContain("\nexport const rootSchema =");
  });

  it("exportType emits yup.InferType", () => {
    expect(run("json-to-yup", { input }).text).not.toContain("InferType");
    expect(run("json-to-yup", { input, exportType: true }).text).toContain("export type Root = yup.InferType<typeof rootSchema>;");
  });

  it("strict appends .noUnknown()", () => {
    expect(run("json-to-yup", { input }).text).not.toContain(".noUnknown()");
    expect(run("json-to-yup", { input, strict: true }).text).toContain("}).noUnknown();");
  });

  it("allOptional emits .notRequired() for every field", () => {
    expect(run("json-to-yup", { input }).text).toContain(".required()");
    const out = run("json-to-yup", { input, allOptional: true }).text;
    expect(out).not.toContain(".required()");
    expect(out).toContain("id: yup.number().integer().notRequired(),");
  });

  it("indent changes indentation", () => {
    expect(run("json-to-yup", { input, indent: "4" }).text).toContain("    id:");
  });
});

describe("json-to-joi options", () => {
  const input = JSON.stringify({ id: 1, name: "Sok" });

  it("moduleFormat switches between CommonJS and ESM", () => {
    const cjs = run("json-to-joi", { input }).text;
    expect(cjs).toContain('const Joi = require("joi");');
    expect(cjs).toContain("module.exports = { rootSchema };");

    const esm = run("json-to-joi", { input, moduleFormat: "esm" }).text;
    expect(esm).toContain('import Joi from "joi";');
    expect(esm).toContain("export const rootSchema =");
    expect(esm).not.toContain("module.exports");
  });

  it("strict appends .unknown(false)", () => {
    expect(run("json-to-joi", { input }).text).not.toContain(".unknown(false)");
    expect(run("json-to-joi", { input, strict: true }).text).toContain("}).unknown(false);");
  });

  it("allOptional marks every field optional", () => {
    expect(run("json-to-joi", { input }).text).toContain(".required()");
    const out = run("json-to-joi", { input, allOptional: true }).text;
    expect(out).not.toContain(".required()");
    expect(out).toContain("id: Joi.number().integer().optional(),");
  });

  it("indent changes indentation", () => {
    expect(run("json-to-joi", { input, indent: "4" }).text).toContain("    id:");
  });
});

describe("json-to-protobuf options", () => {
  const input = JSON.stringify({ id: 1, price: 9.5, createdAt: "2024-01-15T10:30:00Z", note: null });

  it("intType and floatType change scalar types", () => {
    const def = run("json-to-protobuf", { input }).text;
    expect(def).toContain("int64 id = 1;");
    expect(def).toContain("double price = 2;");

    const custom = run("json-to-protobuf", { input, intType: "int32", floatType: "float" }).text;
    expect(custom).toContain("int32 id = 1;");
    expect(custom).toContain("float price = 2;");
  });

  it("timestamps maps ISO dates to google.protobuf.Timestamp", () => {
    const def = run("json-to-protobuf", { input }).text;
    expect(def).not.toContain("timestamp.proto");
    expect(def).toContain("string created_at = 3;");

    const ts = run("json-to-protobuf", { input, timestamps: true }).text;
    expect(ts).toContain('import "google/protobuf/timestamp.proto";');
    expect(ts).toContain("google.protobuf.Timestamp created_at = 3;");
  });

  it("optionalFields controls optional prefix", () => {
    const none = run("json-to-protobuf", { input, optionalFields: "none" }).text;
    expect(none).not.toContain("optional ");

    const all = run("json-to-protobuf", { input, optionalFields: "all" }).text;
    expect(all).toContain("optional int64 id = 1;");
    expect(all).toContain("optional double price = 2;");
  });

  it("indent changes indentation", () => {
    expect(run("json-to-protobuf", { input, indent: "4" }).text).toContain("    int64 id = 1;");
  });
});

describe("json-to-avro-schema options", () => {
  const input = JSON.stringify({ id: 1, price: 9.5, createdAt: "2024-01-15T10:30:00Z", note: null });

  it("allNullable wraps every field as nullable with default null without double-wrapping any", () => {
    const def = JSON.parse(run("json-to-avro-schema", { input }).text);
    expect(def.fields[0].type).toBe("long");

    const nullable = JSON.parse(run("json-to-avro-schema", { input, allNullable: true }).text);
    expect(nullable.fields[0].type).toEqual(["null", "long"]);
    expect(nullable.fields[0].default).toBeNull();
    expect(nullable.fields[3].type).toEqual(["null", "string"]);
  });

  it("intType and floatType change Avro numeric types", () => {
    const custom = JSON.parse(run("json-to-avro-schema", { input, intType: "int", floatType: "float" }).text);
    expect(custom.fields[0].type).toBe("int");
    expect(custom.fields[1].type).toBe("float");
  });

  it("logicalDates emits timestamp-millis logicalType", () => {
    const def = JSON.parse(run("json-to-avro-schema", { input }).text);
    expect(def.fields[2].type).toBe("string");

    const ld = JSON.parse(run("json-to-avro-schema", { input, logicalDates: true }).text);
    expect(ld.fields[2].type).toEqual({ type: "long", logicalType: "timestamp-millis" });
  });

  it("doc adds record doc string", () => {
    const def = JSON.parse(run("json-to-avro-schema", { input }).text);
    expect(def.doc).toBeUndefined();

    const withDoc = JSON.parse(run("json-to-avro-schema", { input, doc: "Order event" }).text);
    expect(withDoc.doc).toBe("Order event");
  });
});

describe("json-to-mongoose-schema options", () => {
  const input = JSON.stringify({ id: 1, createdAt: "2024-01-15T10:30:00Z" });

  it("moduleFormat switches between CJS, ESM and TypeScript", () => {
    const cjs = run("json-to-mongoose-schema", { input });
    expect(cjs.filename).toBe("model.js");
    expect(cjs.text).toContain('require("mongoose")');

    const esm = run("json-to-mongoose-schema", { input, moduleFormat: "esm" });
    expect(esm.filename).toBe("model.js");
    expect(esm.text).toContain('import mongoose, { Schema } from "mongoose";');
    expect(esm.text).toContain("export default mongoose.model");

    const ts = run("json-to-mongoose-schema", { input, moduleFormat: "ts" });
    expect(ts.filename).toBe("model.ts");
    expect(ts.text).toContain("InferSchemaType");
    expect(ts.text).toContain("export type RootDoc = InferSchemaType<typeof RootSchema>;");
  });

  it("dates detects ISO date strings as Date", () => {
    expect(run("json-to-mongoose-schema", { input }).text).toContain("createdAt: { type: String, required: true }");
    expect(run("json-to-mongoose-schema", { input, dates: true }).text).toContain("createdAt: { type: Date, required: true }");
  });

  it("collection and versionKey add Mongoose schema options", () => {
    const out = run("json-to-mongoose-schema", { input, collection: "users", versionKey: false }).text;
    expect(out).toContain('collection: "users"');
    expect(out).toContain("versionKey: false");
  });

  it("indent changes indentation", () => {
    expect(run("json-to-mongoose-schema", { input, indent: "4" }).text).toContain("    id:");
  });
});

describe("json-to-prisma-schema options", () => {
  const input = JSON.stringify({ id: 1, balance: 12.5, createdOn: "2024-01-15T10:30:00Z" });

  it("dates maps ISO date strings to DateTime", () => {
    expect(run("json-to-prisma-schema", { input }).text).toContain("createdOn String");
    expect(run("json-to-prisma-schema", { input, dates: true }).text).toContain("createdOn DateTime");
  });

  it("timestamps appends createdAt and updatedAt", () => {
    expect(run("json-to-prisma-schema", { input }).text).not.toContain("@updatedAt");
    const out = run("json-to-prisma-schema", { input, timestamps: true }).text;
    expect(out).toContain("createdAt DateTime @default(now())");
    expect(out).toContain("updatedAt DateTime @updatedAt");
  });

  it("tableName emits @@map", () => {
    expect(run("json-to-prisma-schema", { input }).text).not.toContain("@@map");
    expect(run("json-to-prisma-schema", { input, tableName: "users" }).text).toContain('@@map("users")');
  });

  it("idDefault configures @default on the primary key", () => {
    expect(run("json-to-prisma-schema", { input, idDefault: "autoincrement" }).text).toContain("id Int @id @default(autoincrement())");
    expect(run("json-to-prisma-schema", { input, idDefault: "uuid" }).text).toContain("id String @id @default(uuid())");
    expect(run("json-to-prisma-schema", { input, idDefault: "cuid" }).text).toContain("id String @id @default(cuid())");
  });

  it("decimalFloat maps floats to Decimal", () => {
    expect(run("json-to-prisma-schema", { input }).text).toContain("balance Float");
    expect(run("json-to-prisma-schema", { input, decimalFloat: true }).text).toContain("balance Decimal");
  });
});

describe("json-schema-to-typescript options", () => {
  const SCHEMA = JSON.stringify({
    title: "Person",
    description: "A person record",
    type: "object",
    required: ["name"],
    properties: {
      name: { type: "string", description: "Full name" },
      extra: { type: "object" },
    },
    $defs: {
      Meta: { description: "Extra metadata", type: "object" },
    },
  });

  it("kind switches between interface and type alias", () => {
    expect(run("json-schema-to-typescript", { input: SCHEMA }).text).toContain("export interface Person {");
    expect(run("json-schema-to-typescript", { input: SCHEMA, kind: "type" }).text).toContain("export type Person = {");
  });

  it("export toggles export keyword", () => {
    const noExp = run("json-schema-to-typescript", { input: SCHEMA, export: false }).text;
    expect(noExp).toContain("interface Person {");
    expect(noExp).not.toContain("export ");
  });

  it("readonly marks properties readonly", () => {
    expect(run("json-schema-to-typescript", { input: SCHEMA }).text).not.toContain("readonly ");
    expect(run("json-schema-to-typescript", { input: SCHEMA, readonly: true }).text).toContain("readonly name: string;");
  });

  it("unknown uses unknown instead of any", () => {
    expect(run("json-schema-to-typescript", { input: SCHEMA }).text).toContain("Record<string, any>");
    const unk = run("json-schema-to-typescript", { input: SCHEMA, unknown: true }).text;
    expect(unk).toContain("Record<string, unknown>");
    expect(unk).not.toContain("any");
  });

  it("jsdoc includes descriptions as JSDoc comments", () => {
    expect(run("json-schema-to-typescript", { input: SCHEMA }).text).not.toContain("/**");
    const doc = run("json-schema-to-typescript", { input: SCHEMA, jsdoc: true }).text;
    expect(doc).toContain("/** A person record */");
    expect(doc).toContain("/** Full name */");
    expect(doc).toContain("/** Extra metadata */");
  });
});
