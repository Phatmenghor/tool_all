import { execFileSync } from "node:child_process";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "data-generators";
const test = (slug: string, oracle: string, check: () => Promise<void>) => kat(category, slug, oracle, check);
const tool = (slug: string, options: Record<string, unknown>) => run(category, slug, options);

const references: [string, string, RegExp][] = [
  [
    "boundary-value-testing-reference",
    "Three-point boundary analysis exercises the edge and both neighbors",
    /min-1, min, min\+1.*max-1, max and max\+1/i,
  ],
  ["data-anonymization-reference", "NIST SP 800-188 quasi-identifiers can re-identify in combination", /quasi-identifiers.*re-identify/i],
  ["data-generation-best-practices", "Reproducibility needs seed, version and options", /seed, tool version and options/i],
  [
    "data-masking-reference",
    "Static masking changes a copy; dynamic masking applies on read",
    /static masking changes a copy.*dynamic masking hides values at read time/i,
  ],
  ["data-pseudonymization-reference", "Stable pseudonyms preserve linkage across records", /stable tokens.*records can still be linked/i],
  ["database-fixture-reference", "Test fixtures may be isolated with transaction rollback", /transaction that rolls back/i],
  ["database-seeding-reference", "Idempotent seeds avoid duplicate rows on repeat", /twice should not duplicate rows.*upserts/i],
  [
    "datafaker-library-reference",
    "Datafaker JVM constructor and name provider",
    /new Faker\(new Random\(seed\)\).*faker\.name\(\)\.fullName\(\)/,
  ],
  ["faker-library-reference", "Faker JavaScript and Python seed APIs", /faker\.seed in JS, Faker\.seed in Python/],
  [
    "json-schema-data-generation-reference",
    "JSON Schema properties are optional unless listed in required",
    /required properties are guaranteed.*optional ones may be skipped/i,
  ],
  [
    "mock-data-reference",
    "A stub supplies answers; a mock checks interactions",
    /stub returns fixed answers.*mock also checks how it was called/i,
  ],
  ["random-data-generation-reference", "A uniform distribution gives outcomes equal probability", /uniform values are equally likely/i],
  [
    "regular-expression-data-generation-reference",
    "3 to 8 is bounded; star and plus have no upper bound",
    /bounded quantifiers such as \{3,8\}.*\* and \+ need a sensible cap/i,
  ],
  ["relational-data-generation-reference", "Foreign keys refer to existing parent rows", /foreign keys only from rows that exist/i],
  [
    "seed-based-random-generation-reference",
    "Reproduction requires a compatible algorithm and options",
    /tool version or the options change, even with the same seed/i,
  ],
  [
    "statistical-distribution-reference",
    "Bernoulli is a single trial; binomial counts successes",
    /Bernoulli is one yes\/no trial\. Binomial counts yeses in n trials/i,
  ],
  [
    "synthetic-data-privacy-reference",
    "NIST SP 800-188 model-derived synthetic data can leak source records",
    /trained on real records can leak.*assess disclosure risk before release/i,
  ],
  [
    "synthetic-data-reference",
    "Synthetic data quality includes both distribution and relational integrity",
    /assess disclosure risk before sharing data derived from real records[\s\S]*relationships between tables and the distribution of values/i,
  ],
  [
    "test-data-generation-reference",
    "Boundary and equivalence fixtures include Unicode and duplicate inputs",
    /empty, minimum, maximum, Unicode and duplicate values/i,
  ],
  [
    "time-series-data-generation-reference",
    "Additive model sums trend, seasonal component and noise",
    /trend plus seasonality plus noise/i,
  ],
];

for (const [slug, oracle, claim] of references) {
  test(slug, oracle, async () => {
    const english = JSON.parse(await tool(slug, { format: "json", language: "en" }));
    expect(english.items.map((item: { text: string }) => item.text).join("\n")).toMatch(claim);
    const khmer = JSON.parse(await tool(slug, { format: "json", language: "kh" }));
    expect(khmer.title).toMatch(/[\u1780-\u17ff]/);
    expect(khmer.items).toHaveLength(english.items.length);
  });
}

const generators: [string, string, RegExp, RegExp][] = [
  [
    "c-bogus-code-generator",
    "Bogus rules produce two records starting at ID 7",
    /\.RuleFor\(x => x\.Id, f => \+\+index \+ 6\)/,
    /faker\.Generate\(2\)/,
  ],
  ["go-fake-data-code-generator", "Go initializer produces two records starting at ID 7", /ID:\s+i \+ 7,/, /for i := 0; i < 2; i\+\+/],
  ["kotlin-fake-data-code-generator", "Kotlin map produces two records starting at ID 7", /"id" to i \+ 7/, /\(0 until 2\)\.map/],
  ["php-faker-code-generator", "PHP array produces two records starting at ID 7", /'id' => \$i \+ 7,/, /\$i < 2; \$i\+\+/],
  ["rust-fake-data-code-generator", "Rust struct initializer produces two records starting at ID 7", /id: i \+ 7,/, /\(0\.\.2\)\.map/],
];
for (const [slug, oracle, assignment, count] of generators) {
  test(slug, oracle, async () => {
    const output = await tool(slug, { fields: "id:seq(7)", count: 2, seed: "fixture", entity: "Widget" });
    expect(output).toMatch(assignment);
    expect(output).toMatch(count);
  });
}

test("entity-framework-seed-generator", "EF Core HasData specifies distinct primary keys and two known field values", async () => {
  const output = await tool("entity-framework-seed-generator", {
    entity: "Widget",
    fields: "label:constant(demo)",
    count: 2,
    seed: "fixture",
  });
  expect(output).toContain("modelBuilder.Entity<Widget>().HasData(");
  expect(output.match(/new Widget \{[^}]+\}/g)).toEqual(['new Widget { Id = 1, Label = "demo" }', 'new Widget { Id = 2, Label = "demo" }']);
});

test("entity-framework-seed-generator", "EF Core seed dates use a type that resolves without implicit System imports", async () => {
  const output = await tool("entity-framework-seed-generator", {
    entity: "Widget",
    fields: "created:constant(2024-02-29)",
    count: 1,
  });
  expect(output).toContain("Created = new System.DateTime(2024, 2, 29)");
});
test("laravel-seeder-generator", "Laravel DB facade inserts two known associative arrays into widgets", async () => {
  const output = await tool("laravel-seeder-generator", { entity: "Widget", fields: "label:constant(demo)", count: 2, seed: "fixture" });
  expect(output).toContain("DB::table('widgets')->insert([");
  expect(output.match(/\['label' => 'demo'\]/g)).toEqual(["['label' => 'demo']", "['label' => 'demo']"]);
});

for (const slug of ["sample-video-generator", "test-video-file-generator"]) {
  test(slug, "ffprobe AVI MJPEG decoder: 32x24, 4 fps, 8 decoded frames", async () => {
    const result = await tool(slug, { format: "avi", width: 32, height: 24, fps: 4, seconds: 2, seed: "fixture" });
    const input = Buffer.from(await result.blob.arrayBuffer());
    const output = execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-count_frames",
        "-show_entries",
        "stream=codec_name,width,height,r_frame_rate,nb_read_frames:format=format_name",
        "-of",
        "json",
        "-i",
        "pipe:0",
      ],
      { input, encoding: "utf8" },
    );
    expect(JSON.parse(output)).toMatchObject({
      format: { format_name: "avi" },
      streams: [{ codec_name: "mjpeg", width: 32, height: 24, r_frame_rate: "4/1", nb_read_frames: "8" }],
    });
  });
}
