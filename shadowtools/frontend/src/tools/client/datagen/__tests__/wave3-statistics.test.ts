import { expect, it } from "vitest";
import { DG_ENGINES } from "..";
import { TextOut } from "../../shared/report";

const run = async (slug: string, options: Record<string, unknown> = {}, input = "") => {
  const output = await DG_ENGINES[slug]({ options: { seed: slug, format: "json", ...options }, text: input });
  expect(output).toBeInstanceOf(TextOut);
  return JSON.parse((output as TextOut).text);
};

const degenerate = [
  ["normal", { mean: -3.5, stdDev: 0 }, -3.5],
  ["uniform", { min: 14, max: 14 }, 14],
  ["binomial", { trials: 29, p: 1 }, 29],
  ["bernoulli", { p: 0 }, 0],
  ["geometric", { p: 1 }, 1],
  ["log-normal", { mu: Math.log(5), sigma: 0 }, 5],
] as const;
for (const [name, options, value] of degenerate) {
  const slug = `${name}-distribution-generator`;
  it(`[${slug}] matches the exact point-mass answer`, async () => {
    expect(await run(slug, { count: 8, ...options })).toEqual(Array(8).fill(value));
  });
}

const moments = [
  { name: "poisson", options: { lambda: 7 }, mean: 7, variance: 7, integer: true },
  { name: "exponential", options: { rate: 2 }, mean: 0.5, variance: 0.25 },
  { name: "gamma", options: { shape: 4, scale: 2 }, mean: 8, variance: 16 },
  { name: "beta", options: { alpha: 2, beta: 3 }, mean: 0.4, variance: 0.04, maximum: 1 },
  { name: "weibull", options: { shape: 1, scale: 2 }, mean: 2, variance: 4 },
];
for (const { name, options, mean, variance, integer, maximum } of moments) {
  const slug = `${name}-distribution-generator`;
  it(`[${slug}] sample support and moments agree with the distribution formula`, async () => {
    const count = 12_000;
    const values: number[] = await run(slug, { count, ...options });
    expect(values).toHaveLength(count);
    expect(values.every((x) => Number.isFinite(x) && x >= 0 && x <= (maximum ?? Infinity) && (!integer || Number.isInteger(x)))).toBe(true);
    const sampleMean = values.reduce((sum, x) => sum + x, 0) / count;
    const sampleVariance = values.reduce((sum, x) => sum + (x - sampleMean) ** 2, 0) / (count - 1);
    expect(Math.abs(sampleMean - mean)).toBeLessThan(6 * Math.sqrt(variance / count));
    expect(Math.abs(sampleVariance - variance)).toBeLessThan(0.13 * variance);
  });
}

it("[random-sample-generator] samples a whole population without replacement", async () => {
  expect((await run("random-sample-generator", { sampleSize: 3 }, "  berry\nkiwi\npear\n")).sort()).toEqual(["berry", "kiwi", "pear"]);
});
it("[weighted-sample-generator] picks only items with positive weight", async () => {
  expect(await run("weighted-sample-generator", { sampleSize: 4 }, "discard:0\nkeep:8")).toEqual({
    sample: ["keep", "keep", "keep", "keep"],
    counts: { keep: 4 },
  });
});
it("[time-series-data-generator] advances time and applies trend with no noise", async () => {
  expect(
    await run("time-series-data-generator", {
      points: 3,
      start: 17,
      trendPerStep: -2,
      noise: 0,
      intervalMinutes: 20,
      anchor: "2026-03-01T00:00:00Z",
    }),
  ).toEqual([
    { timestamp: "2026-02-28T23:00:00.000Z", value: 17 },
    { timestamp: "2026-02-28T23:20:00.000Z", value: 15 },
    { timestamp: "2026-02-28T23:40:00.000Z", value: 13 },
  ]);
});
it("[seasonal-data-generator] hits all four quarter-period values", async () => {
  const rows = await run("seasonal-data-generator", { points: 4, base: 11, amplitude: 5, period: 4, noise: 0 });
  expect(rows.map((r: { value: number }) => r.value)).toEqual([11, 16, 11, 6]);
});
it("[trend-data-generator] produces an exact descending linear trend", async () => {
  expect(await run("trend-data-generator", { points: 3, start: 8, slope: -1.5, noise: 0, shape: "linear" })).toEqual([
    { step: 1, value: 8 },
    { step: 2, value: 6.5 },
    { step: 3, value: 5 },
  ]);
});
it("[correlated-data-generator] perfect negative correlation negates every observation", async () => {
  const rows: { x: number; y: number }[] = await run("correlated-data-generator", { rows: 25, correlation: -1 });
  expect(rows).toHaveLength(25);
  expect(new Set(rows.map(({ x }) => x)).size).toBeGreaterThan(1);
  for (const { x, y } of rows) expect(x + y).toBe(0);
});
it("[regression-dataset-generator] zero-noise labels satisfy the requested equation", async () => {
  const rows: { x1: number; y: number }[] = await run("regression-dataset-generator", {
    rows: 20,
    features: 1,
    slope: -2,
    intercept: 12,
    noise: 0,
  });
  expect(rows).toHaveLength(20);
  for (const { x1, y } of rows) expect(y).toBeCloseTo(12 - 2 * x1, 4);
});
it("[classification-dataset-generator] emits one numeric feature and labels from the selected classes", async () => {
  const rows = await run("classification-dataset-generator", { rows: 30, classes: 2, features: 1 });
  expect(rows).toHaveLength(30);
  expect(new Set(rows.map(({ label }: { label: string }) => label))).toEqual(new Set(["class_0", "class_1"]));
  for (const row of rows) expect(row).toEqual({ x1: expect.any(Number), label: expect.stringMatching(/^class_[01]$/) });
});
it("[clustering-dataset-generator] assigns every point to the only cluster", async () => {
  const rows = await run("clustering-dataset-generator", { rows: 9, clusters: 1, dimensions: 3 });
  expect(rows).toHaveLength(9);
  for (const row of rows) expect(row).toEqual({ x1: expect.any(Number), x2: expect.any(Number), x3: expect.any(Number), cluster: 0 });
});
