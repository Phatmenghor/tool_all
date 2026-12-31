import { expect, it } from "vitest";
import { DG_ENGINES } from "..";
import { TextOut } from "../../shared/report";

async function generate(slug: string, locale: string, count: number, fields?: string): Promise<Record<string, unknown>[]> {
  const result = await DG_ENGINES[slug]({ text: "", options: { seed: "demo", count, locale, format: "json", fields } });
  expect(result).toBeInstanceOf(TextOut);
  return JSON.parse((result as TextOut).text);
}

it("keeps the name, country, coordinates and time zone of each reference location together", async () => {
  const rows = await generate("random-location-generator", "en", 80);
  expect(rows).toContainEqual({ name: "Sydney", country: "Australia", iso2: "AU", lat: -33.87, lng: 151.21, timezone: "Australia/Sydney" });
  expect(rows).toContainEqual({ name: "Beijing", country: "China", iso2: "CN", lat: 39.9, lng: 116.4, timezone: "Asia/Shanghai" });
  expect(rows).toContainEqual({
    name: "Abu Dhabi",
    country: "United Arab Emirates",
    iso2: "AE",
    lat: 24.47,
    lng: 54.37,
    timezone: "Asia/Dubai",
  });
  for (const row of rows) {
    expect(Number.isFinite(row.lat)).toBe(true);
    expect(Number.isFinite(row.lng)).toBe(true);
    expect(() => new Intl.DateTimeFormat("en", { timeZone: String(row.timezone) })).not.toThrow();
  }
  const khmerRows = await generate("random-location-generator", "kh", 80);
  expect(khmerRows.find((row) => row.iso2 === "AU")).toMatchObject({ name: "Sydney", country: "អូស្ត្រាលី" });
});

it("uses the school's city and region in the same row's address", async () => {
  const records = await generate("school-data-generator", "en", 100);
  const legacyFields = "schoolId:seq(1),school,city,province,address,phone,students:int(80;2500),principal:fullName";
  expect(await generate("school-data-generator", "en", 100, legacyFields)).toEqual(records);
  for (const row of records) {
    expect(row.address).toContain(`, ${row.city}, ${row.province} `);
  }
  for (const row of await generate("school-data-generator", "kh", 100)) {
    expect(row.city).toBe(row.province);
    expect(row.address).toContain(String(row.province));
  }
});

it("keeps sales order cities in their countries", async () => {
  const records = await generate("sales-order-generator", "en", 400);
  for (const [city, country] of [
    ["Paris", "France"],
    ["Bangkok", "Thailand"],
    ["Sydney", "Australia"],
  ]) {
    const matches = records.filter((row) => row.city === city);
    expect(matches.length, city).toBeGreaterThan(0);
    for (const row of matches) expect(row.country, city).toBe(country);
  }
});
