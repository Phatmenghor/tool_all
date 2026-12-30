import { expect, it } from "vitest";
import { run } from "../../dev/__tests__/w4-harness";

const input = JSON.stringify({ id: 42, rate: -0.25, code: "A7", open: true });
const cases = {
  kotlin: ["val id: Long", "val rate: Double", "val code: String", "val open: Boolean"],
  php: ["public int $id;", "public float $rate;", "public string $code;", "public bool $open;"],
  rust: ["pub id: i64,", "pub rate: f64,", "pub code: String,", "pub open: bool,"],
  scala: ["id: Long", "rate: Double", "code: String", "open: Boolean"],
  "visual-basic": ["Id As Long", "Rate As Double", "Code As String", "Open As Boolean"],
  lua: ['local row = { ["id"] = 42, ["rate"] = -0.25, ["code"] = "A7", ["open"] = true }'],
  r: ['row <- list( `id` = 42, `rate` = -0.25, `code` = "A7", `open` = TRUE )'],
  yup: [
    "id: yup.number().integer().required()",
    "rate: yup.number().required()",
    "code: yup.string().required()",
    "open: yup.boolean().required()",
  ],
  "mongoose-schema": [
    "id: { type: Number, required: true }",
    "rate: { type: Number, required: true }",
    "code: { type: String, required: true }",
    "open: { type: Boolean, required: true }",
  ],
  "prisma-schema": ["id Int @id", "rate Float", "code String", "open Boolean"],
};

for (const [target, fields] of Object.entries(cases)) {
  const slug = "json-to-" + target;
  it(slug, async () => {
    const output = await run("json-tools", slug, { input, rootName: "Row" });
    const compact = output.trim().replace(/\s+/g, " ");
    for (const field of fields) expect(compact).toContain(field);
  });
}
