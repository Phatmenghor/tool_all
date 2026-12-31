import { isIP } from "node:net";
import { expect, it } from "vitest";
import { DG_ENGINES } from "..";
import { TextOut } from "../../shared/report";

const run = async (slug: string, options: Record<string, unknown> = {}, text = "") => {
  const out = await DG_ENGINES[slug]({ options: { count: 3, format: "json", seed: slug, ...options }, text });
  expect(out).toBeInstanceOf(TextOut);
  return (out as TextOut).text;
};
const json = async (slug: string, options: Record<string, unknown> = {}, text = "") => JSON.parse(await run(slug, options, text));

const exact: [string, Record<string, unknown>, unknown, string?][] = [
  ["random-number-generator", { min: 3.25, max: 3.25 }, [3.25, 3.25, 3.25]],
  ["random-integer-generator", { min: -4, max: -2, unique: true, sort: "desc" }, [-2, -3, -4]],
  ["random-decimal-generator", { min: 2.5, max: 2.5, decimals: 3 }, ["2.500", "2.500", "2.500"]],
  ["random-float-generator", { min: 625, max: 625, notation: "scientific", digits: 3 }, ["6.25e+2", "6.25e+2", "6.25e+2"]],
  ["random-boolean-generator", { probability: 1, style: "yes-no" }, ["yes", "yes", "yes"]],
  ["random-string-generator", { length: 2, charset: "custom", custom: "🦉", prefix: "[", suffix: "]" }, ["[🦉🦉]", "[🦉🦉]", "[🦉🦉]"]],
  ["random-character-generator", { charset: "custom", custom: "ក" }, ["ក", "ក", "ក"]],
  [
    "random-array-generator",
    { length: 2, min: 19, max: 19 },
    [
      [19, 19],
      [19, 19],
      [19, 19],
    ],
  ],
  ["random-list-generator", { unique: false }, ["only", "only", "only"], " only \n\n"],
  ["random-range-generator", { min: 3, max: 7, minLength: 4, maxLength: 4 }, Array(3).fill({ start: 3, end: 7, length: 4 })],
  ["random-weighted-value-generator", { summary: true }, { allowed: 3 }, "ignored:0\nallowed:1"],
  ["seed-based-random-generator", { kind: "integer", max: 0 }, [0, 0, 0]],
  ["regex-based-data-generator", { pattern: "k[2]{3}" }, ["k222", "k222", "k222"]],
  ["gender-generator", { maleShare: 0 }, ["female", "female", "female"]],
  ["age-generator", { min: 70, max: 70, distribution: "normal" }, [70, 70, 70]],
  ["random-date-generator", { from: "2024-02-29", to: "2024-02-29", dateFormat: "eu" }, Array(3).fill("29/02/2024")],
  ["business-date-generator", { from: "2024-05-06", to: "2024-05-06" }, Array(3).fill("2024-05-06")],
  ["weekend-date-generator", { from: "2024-05-05", to: "2024-05-05" }, Array(3).fill("2024-05-05")],
  ["random-time-generator", { fromHour: 0, toHour: 0, stepMinutes: 60, clock: "12h" }, Array(3).fill("12:00 AM")],
  [
    "random-date-and-time-generator",
    { from: "2024-01-31T23:43:17Z", to: "2024-01-31T23:43:17Z", offset: "+07:00" },
    Array(3).fill("2024-02-01T06:43:17+07:00"),
  ],
  [
    "random-timestamp-generator",
    { from: "1970-01-01T00:00:01.125Z", to: "1970-01-01T00:00:01.125Z", unit: "milliseconds" },
    [1125, 1125, 1125],
  ],
  ["iso-8601-date-generator", { from: "2021-01-01", to: "2021-01-01", style: "week" }, Array(3).fill("2020-W53-5")],
  ["date-sequence-generator", { start: "2024-02-28", unit: "day" }, ["2024-02-28", "2024-02-29", "2024-03-01"]],
  ["time-sequence-generator", { start: "23:45", stepMinutes: 15 }, ["23:45", "00:00", "00:15"]],
  ["future-date-generator", { anchor: "2024-02-28", maxDays: 1 }, Array(3).fill("2024-02-29")],
  ["past-date-generator", { anchor: "2024-03-01", maxDays: 1 }, Array(3).fill("2024-02-29")],
  ["random-year-generator", { min: 1999, max: 1999 }, [1999, 1999, 1999]],
  ["sequential-text-generator", { start: 9, step: 5, padding: 3, prefix: "X", suffix: "Z" }, ["X009Z", "X014Z", "X019Z"]],
  ["text-pattern-generator", { template: "{n}: {int(8;8)}" }, ["1: 8", "2: 8", "3: 8"]],
  [
    "matrix-data-generator",
    { rows: 2, cols: 3, min: 7, max: 7 },
    [
      [7, 7, 7],
      [7, 7, 7],
    ],
  ],
];
for (const [slug, options, answer, input] of exact) {
  it(`[${slug}] matches an exact boundary or fixed-input result`, async () => {
    expect(await json(slug, options, input)).toEqual(answer);
  });
}

const patterns: [string, RegExp, Record<string, unknown>?][] = [
  ["random-alphanumeric-generator", /^[A-HJ-NP-Z2-9]{17}$/u, { length: 17, letterCase: "upper", excludeAmbiguous: true }],
  ["random-hexadecimal-generator", /^#[0-9A-F]{6}$/, { prefix: "#", uppercase: true, length: 6 }],
  ["random-binary-generator", /^0b[01]{3} [01]{3} [01]$/, { bits: 7, group: 3, prefix: true }],
  ["random-byte-generator", /^(?:[a-f0-9]{2}){19}$/, { bytes: 19 }],
  ["pattern-based-data-generator", /^[A-Z]{2}-\d{3}$/, { pattern: "AA-999" }],
  ["random-email-generator", /^[a-z0-9]{7}@example\.org$/, { domain: "example.org", length: 7 }],
  ["email-address-list-generator", /^[a-z0-9]{10}@example\.net$/, { domain: "example.net", style: "random" }],
  ["phone-number-generator", /^\+\d{1,3}(?: \d{3}){2} \d{4}$/],
  ["mobile-number-generator", /^0\d{2} \d{3} \d{3}$/, { locale: "kh" }],
  ["telephone-number-generator", /^\(\d{3}\) \d{3}-\d{4}$/],
  ["fax-number-generator", /^\+855 23 \d{3} \d{3}$/, { locale: "kh" }],
  ["international-phone-number-generator", /^\+\d{1,3} \d{3} \d{3} \d{4}$/],
  ["street-address-generator", /^\d{1,4} .+$/],
  ["street-name-generator", /\p{Script=Khmer}/u, { locale: "kh" }],
  ["house-number-generator", /^[1-9]\d{0,2}$/],
  ["apartment-number-generator", /^Apt (?:[1-9]|[12]\d|30)[A-D]$/],
  ["city-generator", /\p{Script=Khmer}/u, { locale: "kh" }],
  ["province-generator", /\p{Script=Khmer}/u, { locale: "kh" }],
  ["district-generator", /\p{Script=Khmer}/u, { locale: "kh" }],
  ["commune-generator", /\p{Script=Khmer}/u, { locale: "kh" }],
  ["village-generator", /\p{Script=Khmer}/u, { locale: "kh" }],
  ["postal-code-generator", /^[០-៩]{5}$/, { locale: "kh" }],
  ["zip-code-generator", /^\d{5}(?:-\d{4})?$/],
  ["username-generator", /^[a-z]+[._]?[a-z]+[1-9]\d?$/],
  ["nickname-generator", /^[A-Z][a-z]+[A-Z][a-z]+$/],
  ["biography-generator", /^[A-Z].+ is a .+ based in .+\. .+\.$/],
  ["random-word-generator", /^[a-z]+$/],
  ["random-paragraph-generator", /^[^.]+\. [^.]+\. [^.]+\.$/, { sentences: 3 }],
  ["random-title-generator", /^[A-Z].+ (guide|story|notes|report|plan)$/],
  ["random-description-generator", /^[^.]+\. [^.]+\.$/],
  ["random-comment-generator", /^[A-Z].+\.$/],
  ["random-review-generator", /^★{1,5} [A-Z].+\.$/u],
  ["random-quote-generator", /\p{Script=Khmer}/u, { locale: "kh" }],
  ["random-hashtag-generator", /^#[a-z]+\d{0,2}$/],
  ["random-keyword-generator", /^[a-z]+$/],
  ["random-slug-generator", /^[a-z]+(?:-[a-z]+)+$/],
  ["random-file-name-generator", /^[a-z]+_\d{1,3}\.[a-z0-9]+$/],
  ["random-file-path-generator", /^\/(?:[a-z]+\/){1,3}[a-z]+_\d{1,3}\.[a-z0-9]+$/],
  ["domain-name-generator", /^[a-z0-9-]+\.(example|test|invalid)$/],
  ["random-domain-name-generator", /^[a-z0-9-]+\.(example|test|invalid)$/],
  ["subdomain-generator", /^[a-z]+\.[a-z0-9-]+\.(example|test|invalid)$/],
  ["hostname-generator", /^[a-z]+-\d{2}\.(example\.(com|net)|internal\.test)$/],
  ["random-image-url-generator", /^https:\/\/images\.example\.test\/[a-z-]+\.jpg$/],
  ["random-unicode-text-generator", /^\p{Script=Khmer}{5}$/u, { length: 5, script: "khmer" }],
  ["random-markdown-generator", /^# .+[\s\S]*^## .+[\s\S]*^\| alpha \| 1 \|/m, { sections: 1 }],
  ["khmer-placeholder-text-generator", /^(?:[^។]+។){3}$/u, { paragraphs: 3, sentences: 3 }],
];
for (const [slug, pattern, options] of patterns) {
  it(`[${slug}] matches the requested alphabet, layout or locale`, async () => {
    const values = await json(slug, options);
    expect(values).toHaveLength(3);
    for (const value of values) expect(value).toMatch(pattern);
  });
}
for (const [slug, version] of [
  ["ipv4-address-generator", 4],
  ["ipv6-address-generator", 6],
  ["private-ip-address-generator", 4],
] as const) {
  it(`[${slug}] Node net parses the requested IP version and scope`, async () => {
    const values: string[] = await json(slug, { count: 7 });
    expect(values).toHaveLength(7);
    for (const value of values) {
      expect(isIP(value)).toBe(version);
      if (slug.startsWith("private")) expect(value).toMatch(/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/);
    }
  });
}
for (const slug of ["url-generator", "random-url-generator"]) {
  it(`[${slug}] URL parser resolves only the requested synthetic HTTPS URL format`, async () => {
    const values: string[] = await json(slug, { count: 4 });
    expect(values).toHaveLength(4);
    for (const value of values) {
      const url = new URL(value);
      expect(url.protocol).toBe("https:");
      expect(url.hostname).toMatch(/\.(example|test|invalid)$/);
      expect(url.pathname).toMatch(/^\/[a-z]+(?:-[a-z]+)+$/);
    }
  });
}
it("[random-alphabet-generator] produces a permutation of the uppercase Latin alphabet", async () => {
  const values: string[] = await json("random-alphabet-generator", { letterCase: "upper", length: 26 });
  expect(values).toHaveLength(3);
  for (const value of values) expect([...value].sort().join("")).toBe("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
});
it("[random-sequence-generator] shuffles all values of an arithmetic progression", async () => {
  const result: number[] = await json("random-sequence-generator", { count: 1, start: -4, end: 7, step: 3 });
  expect(result.sort((a, b) => a - b)).toEqual([-4, -1, 2, 5]);
});
it("[unique-random-value-generator] exhausts a three-value space exactly", async () => {
  const result: number[] = await json("unique-random-value-generator", { kind: "integer", min: 10, max: 12 });
  expect(result.sort((a, b) => a - b)).toEqual([10, 11, 12]);
});
it("[random-percentage-generator] four shares sum to exactly one hundred", async () => {
  const result: string[] = await json("random-percentage-generator", { mode: "sum-to-100", decimals: 2, parts: 4 });
  expect(result).toHaveLength(3);
  for (const expression of result) {
    expect(expression).toMatch(/^(\d+\.\d{2} \+ ){3}\d+\.\d{2} = 100$/);
    expect(
      expression
        .split(" =")[0]
        .split(" + ")
        .reduce((sum, share) => sum + Number(share.replace(".", "")), 0),
    ).toBe(10_000);
  }
});
it("[repeated-text-generator] joins three Unicode strings with actual tab characters", async () => {
  expect(await run("repeated-text-generator", { repeat: 3, separator: "\\t" }, "ខ្មែរ")).toBe("ខ្មែរ\tខ្មែរ\tខ្មែរ\n");
});
it("[random-text-generator] uses the requested number of words", async () => {
  const values: string[] = await json("random-text-generator", { unit: "words", amount: 7 });
  expect(values).toHaveLength(3);
  for (const value of values) expect(value.trim().split(/\s+/)).toHaveLength(7);
});
it("[random-html-generator] builds three parsed articles with two sections each", async () => {
  const values: string[] = await json("random-html-generator", { sections: 2 });
  expect(values).toHaveLength(3);
  for (const value of values) {
    const document = new DOMParser().parseFromString(value, "text/html");
    expect(document.querySelectorAll("article > section > h2")).toHaveLength(2);
    expect(document.querySelectorAll("article > section > ul > li")).toHaveLength(4);
  }
});
it("[random-list-generator] rejects empty lists and impossible unique counts", async () => {
  await expect(json("random-list-generator", {}, " \n ")).rejects.toMatchObject({ code: "INPUT_REQUIRED" });
  await expect(json("random-list-generator", { unique: true }, "one\ntwo")).rejects.toMatchObject({ code: "NOT_ENOUGH_UNIQUE" });
});
it("[time-sequence-generator] rejects invalid clock values", async () => {
  await expect(json("time-sequence-generator", { start: "08:60" })).rejects.toMatchObject({ code: "INVALID_DATE" });
});
