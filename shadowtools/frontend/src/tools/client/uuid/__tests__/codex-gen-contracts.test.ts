import { expect, it } from "vitest";
import { UUID_ENGINES } from "..";

const run = (slug: string, options: Record<string, unknown>) => UUID_ENGINES[slug]({ text: "", options });

it("[csharp-uuid-code-generator] Language v4 API and inclusion toggle", async () => {
  const options = { style: "snippet", includeV7: false, includeV5: false, includeFormat: false };
  const generate = async (includeV4: boolean) =>
    ((await run("csharp-uuid-code-generator", { ...options, includeV4 })) as { text: string }).text;
  expect(await generate(true)).toContain("Guid.NewGuid()");
  expect(await generate(false)).not.toContain("Guid.NewGuid()");
});

it("[kotlin-uuid-code-generator] Language v4 API and inclusion toggle", async () => {
  const options = { style: "snippet", includeV7: false, includeV5: false, includeFormat: false, source: "jvm-uuid" };
  const generate = async (includeV4: boolean) =>
    ((await run("kotlin-uuid-code-generator", { ...options, includeV4 })) as { text: string }).text;
  expect(await generate(true)).toContain("UUID.randomUUID()");
  expect(await generate(false)).not.toContain("UUID.randomUUID()");
});

it("[go-uuid-code-generator] Language v4 API and inclusion toggle", async () => {
  const options = { style: "snippet", includeV7: false, includeV5: false, includeFormat: false };
  const generate = async (includeV4: boolean) =>
    ((await run("go-uuid-code-generator", { ...options, includeV4 })) as { text: string }).text;
  expect(await generate(true)).toContain("uuid.New()");
  expect(await generate(false)).not.toContain("uuid.New()");
});

it("[rust-uuid-code-generator] Language v4 API and inclusion toggle", async () => {
  const options = { style: "snippet", includeV7: false, includeV5: false, includeFormat: false };
  const generate = async (includeV4: boolean) =>
    ((await run("rust-uuid-code-generator", { ...options, includeV4 })) as { text: string }).text;
  expect(await generate(true)).toContain("Uuid::new_v4()");
  expect(await generate(false)).not.toContain("Uuid::new_v4()");
});

it("[php-uuid-code-generator] Language v4 API and inclusion toggle", async () => {
  const options = { style: "snippet", includeV7: false, includeV5: false, includeFormat: false };
  const generate = async (includeV4: boolean) =>
    ((await run("php-uuid-code-generator", { ...options, includeV4 })) as { text: string }).text;
  expect(await generate(true)).toContain("Uuid::uuid4()");
  expect(await generate(false)).not.toContain("Uuid::uuid4()");
});

it("[spring-data-jpa-uuid-configuration-generator] Framework mapping of Parcel UUID primary key", async () => {
  const out = (await run("spring-data-jpa-uuid-configuration-generator", { entityName: "Parcel", idStrategy: "generated" })) as {
    text: string;
  };
  expect(out.text).toContain("class Parcel");
  expect(out.text).toContain("@GeneratedValue(strategy = GenerationType.UUID)");
  expect(out.text).toContain("private UUID id;");
});

it("[hibernate-uuid-configuration-generator] Framework mapping of Parcel UUID primary key", async () => {
  const out = (await run("hibernate-uuid-configuration-generator", { entityName: "Parcel", style: "time" })) as { text: string };
  expect(out.text).toContain("class Parcel");
  expect(out.text).toContain("@UuidGenerator(style = UuidGenerator.Style.TIME)");
  expect(out.text).toContain("private UUID id;");
});

it("[distributed-id-reference] Case insensitive topic search and empty result for absent term", async () => {
  const search = async (term: string) =>
    ((await run("distributed-id-reference", { search: term, locale: "en" })) as unknown as { matches: { description: string }[] }).matches;
  expect((await search("SINGLE SERVER")).some((row) => /collide/i.test(row.description))).toBe(true);
  expect(await search("absent-84251")).toEqual([]);
});

it("[database-primary-key-reference] Case insensitive topic search and empty result for absent term", async () => {
  const search = async (term: string) =>
    ((await run("database-primary-key-reference", { search: term, locale: "en" })) as unknown as { matches: { description: string }[] })
      .matches;
  expect((await search("SURROGATE")).some((row) => /natural key/i.test(row.description))).toBe(true);
  expect(await search("absent-84251")).toEqual([]);
});

it("[unique-id-generation-best-practices] Case insensitive topic search and empty result for absent term", async () => {
  const search = async (term: string) =>
    (
      (await run("unique-id-generation-best-practices", { search: term, locale: "en" })) as unknown as {
        matches: { description: string }[];
      }
    ).matches;
  expect((await search("TENANT")).some((row) => /scope/i.test(row.description))).toBe(true);
  expect(await search("absent-84251")).toEqual([]);
});
