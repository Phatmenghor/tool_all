import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "yaml-tools";
const source = "sample_id: 7\nlabel: café\nactive: false\n";
const models = [
  ["typescript", ["sample_id: number;", "label: string;", "active: boolean;"]],
  ["c-sharp", ['[JsonPropertyName("sample_id")] public long SampleId', "public string Label", "public bool Active"]],
  ["kotlin", ["val sampleId: Long", "val label: String", "val active: Boolean"]],
  ["go", ['SampleId int64 `json:"sample_id"`', 'Label string `json:"label"`', 'Active bool `json:"active"`']],
  ["php", ["public int $sampleId;", "public string $label;", "public bool $active;"]],
] as const;

for (const [language, declarations] of models) {
  const slug = "yaml-to-" + language;
  kat(category, slug, "Hand-written fields for YAML integer, string and boolean", async () => {
    const output = await run(category, slug, { source, rootName: "Fixture" });
    for (const line of declarations) expect(output).toContain(line);
  });
}
