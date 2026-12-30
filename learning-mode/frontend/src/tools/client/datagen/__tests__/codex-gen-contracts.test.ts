import { expect, it } from "vitest";
import { DG_ENGINES } from "..";

const run = (slug: string, options: Record<string, unknown>) => DG_ENGINES[slug]({ text: "", options });

it("[sample-video-generator] RIFF length and AVI main header for twelve frames at four fps", async () => {
  const out = (await run("sample-video-generator", { width: 80, height: 48, seconds: 3, fps: 4, format: "avi" })) as { blob: Blob };
  const b = await new Promise<Buffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(Buffer.from(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(out.blob);
  });
  expect(b.toString("ascii", 0, 4)).toBe("RIFF");
  expect(b.readUInt32LE(4)).toBe(b.length - 8);
  const chunk = b.indexOf("avih");
  expect(chunk).toBeGreaterThan(11);
  expect([0, 16, 32, 36].map((offset) => b.readUInt32LE(chunk + 8 + offset))).toEqual([250000, 12, 80, 48]);
});

it("[test-video-file-generator] RIFF length and AVI main header for twelve frames at four fps", async () => {
  const out = (await run("test-video-file-generator", { width: 80, height: 48, seconds: 3, fps: 4, format: "avi" })) as { blob: Blob };
  const b = await new Promise<Buffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(Buffer.from(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(out.blob);
  });
  expect(b.toString("ascii", 0, 4)).toBe("RIFF");
  expect(b.readUInt32LE(4)).toBe(b.length - 8);
  const chunk = b.indexOf("avih");
  expect(chunk).toBeGreaterThan(11);
  expect([0, 16, 32, 36].map((offset) => b.readUInt32LE(chunk + 8 + offset))).toEqual([250000, 12, 80, 48]);
});

it("[c-bogus-code-generator] Three iterations with sequence starting at 17", async () => {
  const out = (await run("c-bogus-code-generator", { count: 3, fields: "serial:seq(17)" })) as { text: string };
  expect(out.text).toContain("faker.Generate(3)");
  expect(out.text).toContain("++index + 16");
});

it("[php-faker-code-generator] Three iterations with sequence starting at 17", async () => {
  const out = (await run("php-faker-code-generator", { count: 3, fields: "serial:seq(17)" })) as { text: string };
  expect(out.text).toContain("$i < 3");
  expect(out.text).toContain("$i + 17");
});

it("[go-fake-data-code-generator] Three iterations with sequence starting at 17", async () => {
  const out = (await run("go-fake-data-code-generator", { count: 3, fields: "serial:seq(17)" })) as { text: string };
  expect(out.text).toContain("i < 3");
  expect(out.text).toContain("i + 17");
});

it("[kotlin-fake-data-code-generator] Three iterations with sequence starting at 17", async () => {
  const out = (await run("kotlin-fake-data-code-generator", { count: 3, fields: "serial:seq(17)" })) as { text: string };
  expect(out.text).toContain("0 until 3");
  expect(out.text).toContain("i + 17");
});

it("[rust-fake-data-code-generator] Three iterations with sequence starting at 17", async () => {
  const out = (await run("rust-fake-data-code-generator", { count: 3, fields: "serial:seq(17)" })) as { text: string };
  expect(out.text).toContain("0..3");
  expect(out.text).toContain("i + 17");
});

it("[laravel-seeder-generator] Three fixed weights in Parcel seeding operation", async () => {
  const out = (await run("laravel-seeder-generator", { count: 3, entity: "Parcel", fields: "weight:int(17;17)" })) as { text: string };
  expect(out.text).toContain("DB::table('parcels')->insert");
  expect(out.text.split("'weight' => 17").length - 1).toBe(3);
});

it("[entity-framework-seed-generator] Three fixed weights in Parcel seeding operation", async () => {
  const out = (await run("entity-framework-seed-generator", { count: 3, entity: "Parcel", fields: "weight:int(17;17)" })) as {
    text: string;
  };
  expect(out.text).toContain("Entity<Parcel>().HasData");
  expect(out.text.split("Weight = 17").length - 1).toBe(3);
});

async function checkReference(slug: string, fact: RegExp) {
  for (const language of ["en", "kh"]) {
    const render = async (format: string) => ((await run(slug, { language, format })) as { text: string }).text;
    const page: { title: string; items: { heading: string; text: string }[] } = JSON.parse(await render("json"));
    expect(page.items.map((item) => item.text).join("\n")).toMatch(language === "en" ? fact : /[\u1780-\u17ff]/);
    const sections = page.items.map((item) => "## " + item.heading + "\n\n" + item.text);
    expect(await render("markdown")).toBe(["# " + page.title, ...sections].join("\n\n") + "\n"); // files end with a newline (core/spec text())
  }
}

it("[synthetic-data-reference] Topic fact invented.*real person and bilingual Markdown serialization", async () => {
  await checkReference("synthetic-data-reference", /invented.*real person/i);
});

it("[random-data-generation-reference] Topic fact same seed.*same sequence and bilingual Markdown serialization", async () => {
  await checkReference("random-data-generation-reference", /same seed.*same sequence/i);
});

it("[seed-based-random-generation-reference] Topic fact seed.*repeat and bilingual Markdown serialization", async () => {
  await checkReference("seed-based-random-generation-reference", /seed.*repeat/i);
});

it("[faker-library-reference] Topic fact names.*addresses and bilingual Markdown serialization", async () => {
  await checkReference("faker-library-reference", /names.*addresses/i);
});

it("[datafaker-library-reference] Topic fact JavaFaker.*JVM and bilingual Markdown serialization", async () => {
  await checkReference("datafaker-library-reference", /JavaFaker.*JVM/i);
});

it("[test-data-generation-reference] Topic fact invalid.*error and bilingual Markdown serialization", async () => {
  await checkReference("test-data-generation-reference", /invalid.*error/i);
});

it("[mock-data-reference] Topic fact mock.*how it was called and bilingual Markdown serialization", async () => {
  await checkReference("mock-data-reference", /mock.*how it was called/i);
});

it("[database-seeding-reference] Topic fact starting data.*database and bilingual Markdown serialization", async () => {
  await checkReference("database-seeding-reference", /starting data.*database/i);
});

it("[database-fixture-reference] Topic fact known.*rows.*before and bilingual Markdown serialization", async () => {
  await checkReference("database-fixture-reference", /known.*rows.*before/i);
});

it("[json-schema-data-generation-reference] Topic fact schema.*valid data and bilingual Markdown serialization", async () => {
  await checkReference("json-schema-data-generation-reference", /schema.*valid data/i);
});

it("[regular-expression-data-generation-reference] Topic fact pattern.*matching character and bilingual Markdown serialization", async () => {
  await checkReference("regular-expression-data-generation-reference", /pattern.*matching character/i);
});

it("[statistical-distribution-reference] Topic fact mean.*standard deviation and bilingual Markdown serialization", async () => {
  await checkReference("statistical-distribution-reference", /mean.*standard deviation/i);
});

it("[time-series-data-generation-reference] Topic fact trend.*seasonality.*noise and bilingual Markdown serialization", async () => {
  await checkReference("time-series-data-generation-reference", /trend.*seasonality.*noise/i);
});

it("[relational-data-generation-reference] Topic fact parent.*foreign keys and bilingual Markdown serialization", async () => {
  await checkReference("relational-data-generation-reference", /parent.*foreign keys/i);
});

it("[data-anonymization-reference] Topic fact link.*person.*reversed and bilingual Markdown serialization", async () => {
  await checkReference("data-anonymization-reference", /link.*person.*reversed/i);
});

it("[data-masking-reference] Topic fact hides part.*shape and bilingual Markdown serialization", async () => {
  await checkReference("data-masking-reference", /hides part.*shape/i);
});

it("[data-pseudonymization-reference] Topic fact stable tokens.*linked and bilingual Markdown serialization", async () => {
  await checkReference("data-pseudonymization-reference", /stable tokens.*linked/i);
});

it("[boundary-value-testing-reference] Topic fact below.*above.*limit and bilingual Markdown serialization", async () => {
  await checkReference("boundary-value-testing-reference", /below.*above.*limit/i);
});

it("[synthetic-data-privacy-reference] Topic fact model.*real records.*leak and bilingual Markdown serialization", async () => {
  await checkReference("synthetic-data-privacy-reference", /model.*real records.*leak/i);
});

it("[data-generation-best-practices] Topic fact types.*limits.*relationships and bilingual Markdown serialization", async () => {
  await checkReference("data-generation-best-practices", /types.*limits.*relationships/i);
});
