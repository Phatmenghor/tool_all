import { expect, it } from "vitest";
import { DG_ENGINES } from "..";
import { TextOut } from "../../shared/report";

it("keeps university cities in the stated country", async () => {
  const result = await DG_ENGINES["university-data-generator"]({
    text: "",
    options: { count: 400, format: "json", locale: "en", seed: "demo" },
  });
  expect(result).toBeInstanceOf(TextOut);
  const rows: { city: string; country: string }[] = JSON.parse((result as TextOut).text);

  for (const [country, cities] of [
    ["South Africa", ["Johannesburg", "Cape Town", "Durban"]],
    ["Cambodia", ["Phnom Penh", "Siem Reap", "Sihanoukville"]],
  ] as const) {
    const records = rows.filter((row) => row.country === country);
    expect(records.length).toBeGreaterThan(0);
    expect(records.some((row) => cities.some((city) => city === row.city))).toBe(true);
    for (const row of rows.filter((row) => cities.some((city) => city === row.city))) {
      expect(row.country, row.city).toBe(country);
    }
  }
});
