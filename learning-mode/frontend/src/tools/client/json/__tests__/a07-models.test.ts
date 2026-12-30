import { expect } from "vitest";
import { kat, run, sh } from "../../dev/__tests__/w4-harness";

const category = "json-tools";
const data = { id: 7, label: "café", active: false };
const generated = (slug: string, input: unknown = data, options: Record<string, unknown> = {}) =>
  run(category, slug, { input: JSON.stringify(input), rootName: "Fixture", ...options });

const models = [
  ["go", ['Id int64 `json:"id"`', 'Label string `json:"label"`', 'Active bool `json:"active"`']],
  ["kotlin", ["val id: Long", "val label: String", "val active: Boolean"]],
  [
    "csharp",
    [
      '[JsonPropertyName("id")] public long Id { get; set; }',
      '[JsonPropertyName("label")] public string Label { get; set; }',
      '[JsonPropertyName("active")] public bool Active { get; set; }',
    ],
  ],
  ["cpp", ["long long id;", "std::string label;", "bool active;"]],
  ["php", ["public int $id;", "public string $label;", "public bool $active;"]],
  ["rust", ["pub id: i64,", "pub label: String,", "pub active: bool,"]],
  ["scala", ["id: Long", "label: String", "active: Boolean"]],
  ["groovy", ["Long id", "String label", "Boolean active"]],
  ["elixir", ["defmodule App.Fixture do", "defstruct [:id, :label, :active]"]],
  ["haskell", ["fixtureId :: Int", "fixtureLabel :: Text", "fixtureActive :: Bool"]],
  ["visual-basic", ["Public Property Id As Long", "Public Property Label As String", "Public Property Active As Boolean"]],
  ["spring-boot-dto", ["public record FixtureDto(", "Long id,", "String label,", "Boolean active"]],
  ["java-lombok", ["@Data", "private Long id;", "private String label;", "private Boolean active;"]],
  ["python-pydantic", ["class Fixture(BaseModel):", "id: int", "label: str", "active: bool"]],
] as const;

for (const [language, declarations] of models) {
  const slug = "json-to-" + language;
  kat(category, slug, "Hand-written fields for a three-property JSON fixture", async () => {
    const output = await generated(slug, data, { library: "none", jackson: false });
    for (const line of declarations) expect(output).toContain(line);
  });
}

kat(category, "json-to-objective-c", "Clang type checks with hand-written Foundation property types", async () => {
  const output = await generated("json-to-objective-c");
  const program = `
@interface NSObject @end
@interface NSNumber : NSObject @end
@interface NSString : NSObject @end
${output}
void check(Fixture *fixture) {
  NSNumber *identifier = fixture.id_;
  NSString *label = fixture.label;
  NSNumber *flag = fixture.active;
  (void)identifier;
  (void)label;
  (void)flag;
}
`;
  expect(sh({ "fixture.m": program }, "clang", ["-Wall", "-Werror", "-fsyntax-only", "fixture.m"])).toBe("");
});

kat(category, "json-to-jpa-entity", "Hand-written JPA column annotations and primary key", async () => {
  const output = await generated("json-to-jpa-entity", data, { primaryKey: "id", table: "stock" });
  expect(output).toMatch(/@Table\(name = "stock"\)/);
  expect(output).toMatch(/@Id\s+@Column\(name = "id"\)\s+private Long id;/);
  expect(output).toMatch(/@Column\(name = "label"\)\s+private String label;/);
  expect(output).toMatch(/@Column\(name = "active"\)\s+private Boolean active;/);
});

kat(category, "json-to-lua", "Hand-written Lua literal with booleans and lists", async () => {
  const output = await generated("json-to-lua", { id: 7, label: "café", active: false, nums: [2, 4] });
  expect(output.replace(/\s+/g, " ").trim()).toMatch(
    /^local fixture = \{ (?:\["id"\]|id) = 7, (?:\["label"\]|label) = "café", (?:\["active"\]|active) = false, (?:\["nums"\]|nums) = \{ 2, 4 \} \}$/,
  );
});

kat(category, "json-to-r", "Hand-written R named list with booleans and null", async () => {
  const output = await generated("json-to-r", { ...data, missing: null });
  expect(output.trim()).toBe('fixture <- list(\n  `id` = 7,\n  `label` = "café",\n  `active` = FALSE,\n  `missing` = NULL\n)');
});

const schemaCases = [
  ["yup", ["id: yup.number().integer().required()", "label: yup.string().required()", "active: yup.boolean().required()"]],
  ["joi", ["id: Joi.number().integer().required()", "label: Joi.string().required()", "active: Joi.boolean().required()"]],
  [
    "mongoose-schema",
    ["id: { type: Number, required: true }", "label: { type: String, required: true }", "active: { type: Boolean, required: true }"],
  ],
  ["prisma-schema", ["id Int @id", "label String", "active Boolean"]],
] as const;

for (const [schema, declarations] of schemaCases) {
  const slug = "json-to-" + schema;
  kat(category, slug, "Hand-written schema fields and required types", async () => {
    const output = await generated(slug);
    for (const field of declarations) expect(output).toContain(field);
  });
}
