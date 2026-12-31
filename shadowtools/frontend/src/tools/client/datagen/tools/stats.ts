/* Statistical & Analytics Data Generators: distributions (inverse transform, Marsaglia-Tsang gamma), time series, ML-style datasets, anomalies and BI tables. */
import type { Rng } from "../core/rng";
import { emit, fail, makeRows, startRun, sel, text, type DgOption, type Run } from "../core/spec";
import { emitValues, LIST_FORMATS, records, type Body, type RecCfg } from "./build";
import { isoDate, DAY } from "../core/fields";

const n = (name: string, def: number, min = -1e12, max = 1e12): DgOption => ({ name, type: "number", default: def, min, max });
const rec = (c: RecCfg): Body => records(c);
const r4 = (v: number) => +v.toFixed(4);

function gamma(x: Rng, k: number): number {
  if (k < 1) return gamma(x, k + 1) * x.next() ** (1 / k);
  const d = k - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let z: number, v: number;
    do {
      z = x.normal();
      v = 1 + c * z;
    } while (v <= 0);
    v = v ** 3;
    const u = x.next();
    if (u < 1 - 0.0331 * z ** 4 || Math.log(u) < 0.5 * z * z + d * (1 - v + Math.log(v))) return d * v;
  }
}
function poisson(x: Rng, lambda: number): number {
  if (lambda > 60) return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * x.normal()));
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= x.next();
  } while (p > L);
  return k - 1;
}

interface Dist {
  name: string;
  what: [string, string];
  params: DgOption[];
  draw: (x: Rng, o: Run["o"]) => number;
  check?: (o: Run["o"]) => void;
  related: string[];
}
const positive = (o: Run["o"], k: string, def: number) => {
  if (o.num(k, def) <= 0) fail("rangeOrder", { min: 0, max: o.num(k, def) });
};

function distTool(d: Dist): Body {
  return {
    options: [
      n("count", 100, 1, 50000),
      { name: "seed", type: "text", default: "" },
      ...d.params,
      n("decimals", 4, 0, 10),
      sel("format", LIST_FORMATS, "lines"),
    ],
    samples: [
      { count: 8, seed: "demo", format: "lines" },
      { count: 8, seed: "json", format: "json", decimals: 2 },
    ],
    related: d.related,
    refs: ["distributions"],
    what: d.what,
    run: (o) => {
      const run = startRun(o, { count: 100, format: "lines" });
      d.check?.(o);
      const dec = o.int("decimals", 4, 0, 10);
      const vals = Array.from({ length: run.count }, (_, i) => +d.draw(run.rng.fork(`s${i}`), o).toFixed(dec));
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, vals.length - 1));
      return emitValues(vals, run, d.name, { mean: r4(mean), sd: r4(sd), min: Math.min(...vals), max: Math.max(...vals) });
    },
  };
}

const DISTS: Record<string, Dist> = {
  "normal-distribution-generator": {
    name: "normal",
    what: ["normally distributed values", "តម្លៃចែកចាយធម្មតា"],
    params: [n("mean", 0), n("stdDev", 1, 0)],
    draw: (x, o) => o.num("mean", 0) + o.num("stdDev", 1) * x.normal(),
    related: ["log-normal-distribution-generator", "uniform-distribution-generator", "statistical-dataset-generator"],
  },
  "uniform-distribution-generator": {
    name: "uniform",
    what: ["uniformly distributed values", "តម្លៃចែកចាយស្មើគ្នា"],
    params: [n("min", 0), n("max", 1)],
    check: (o) => {
      if (o.num("min", 0) > o.num("max", 1)) fail("rangeOrder", { min: o.num("min", 0), max: o.num("max", 1) });
    },
    draw: (x, o) => x.float(o.num("min", 0), o.num("max", 1)),
    related: ["normal-distribution-generator", "random-sample-generator", "random-decimal-generator"],
  },
  "binomial-distribution-generator": {
    name: "binomial",
    what: ["binomial counts", "ចំនួនទ្វេធា"],
    params: [n("trials", 10, 1, 10000), n("p", 0.5, 0, 1)],
    draw: (x, o) => {
      let k = 0;
      for (let i = 0; i < o.int("trials", 10, 1, 10000); i++) if (x.next() < o.num("p", 0.5, 0, 1)) k++;
      return k;
    },
    related: ["bernoulli-distribution-generator", "poisson-distribution-generator", "geometric-distribution-generator"],
  },
  "poisson-distribution-generator": {
    name: "poisson",
    what: ["Poisson counts", "ចំនួនប៉ូអាសុង"],
    params: [n("lambda", 4, 0.0001, 1e6)],
    draw: (x, o) => poisson(x, o.num("lambda", 4)),
    related: ["exponential-distribution-generator", "binomial-distribution-generator", "time-series-data-generator"],
  },
  "exponential-distribution-generator": {
    name: "exponential",
    what: ["exponentially distributed values", "តម្លៃចែកចាយអិចស្ប៉ូណង់ស្យែល"],
    params: [n("rate", 1, 0.000001, 1e6)],
    check: (o) => positive(o, "rate", 1),
    draw: (x, o) => -Math.log(1 - x.next()) / o.num("rate", 1),
    related: ["poisson-distribution-generator", "weibull-distribution-generator", "gamma-distribution-generator"],
  },
  "bernoulli-distribution-generator": {
    name: "bernoulli",
    what: ["Bernoulli outcomes (0 or 1)", "លទ្ធផលប៊ែរនូលី (0 ឬ 1)"],
    params: [n("p", 0.5, 0, 1)],
    draw: (x, o) => (x.next() < o.num("p", 0.5, 0, 1) ? 1 : 0),
    related: ["binomial-distribution-generator", "random-boolean-generator", "classification-dataset-generator"],
  },
  "geometric-distribution-generator": {
    name: "geometric",
    what: ["geometric counts (trials to first success)", "ចំនួនធរណីមាត្រ (ការសាកល្បងដល់ជោគជ័យដំបូង)"],
    params: [n("p", 0.3, 0.000001, 1)],
    draw: (x, o) => {
      const p = o.num("p", 0.3, 0.000001, 1);
      // A draw of exactly 0 would give 0 trials; the support starts at 1.
      return p >= 1 ? 1 : Math.max(1, Math.ceil(Math.log(1 - x.next()) / Math.log(1 - p)));
    },
    related: ["binomial-distribution-generator", "exponential-distribution-generator", "poisson-distribution-generator"],
  },
  "gamma-distribution-generator": {
    name: "gamma",
    what: ["gamma distributed values", "តម្លៃចែកចាយហ្គាម៉ា"],
    params: [n("shape", 2, 0.0001, 1000), n("scale", 1, 0.0001, 1e6)],
    draw: (x, o) => gamma(x, o.num("shape", 2)) * o.num("scale", 1),
    related: ["beta-distribution-generator", "exponential-distribution-generator", "weibull-distribution-generator"],
  },
  "beta-distribution-generator": {
    name: "beta",
    what: ["beta distributed values (0 to 1)", "តម្លៃចែកចាយបេតា (0 ដល់ 1)"],
    params: [n("alpha", 2, 0.0001, 1000), n("beta", 5, 0.0001, 1000)],
    draw: (x, o) => {
      const a = gamma(x, o.num("alpha", 2));
      const b = gamma(x, o.num("beta", 5));
      return a / (a + b);
    },
    related: ["gamma-distribution-generator", "uniform-distribution-generator", "random-percentage-generator"],
  },
  "log-normal-distribution-generator": {
    name: "log-normal",
    what: ["log-normal values", "តម្លៃឡូក-ណមល់"],
    params: [n("mu", 0), n("sigma", 1, 0)],
    draw: (x, o) => Math.exp(o.num("mu", 0) + o.num("sigma", 1) * x.normal()),
    related: ["normal-distribution-generator", "gamma-distribution-generator", "statistical-dataset-generator"],
  },
  "weibull-distribution-generator": {
    name: "weibull",
    what: ["Weibull values", "តម្លៃវ៉េប៊ុល"],
    params: [n("shape", 1.5, 0.0001, 1000), n("scale", 1, 0.0001, 1e6)],
    draw: (x, o) => o.num("scale", 1) * (-Math.log(1 - x.next())) ** (1 / o.num("shape", 1.5)),
    related: ["exponential-distribution-generator", "gamma-distribution-generator", "time-series-data-generator"],
  },
};

const ML: DgOption[] = [
  n("rows", 100, 1, 50000),
  { name: "seed", type: "text", default: "" },
  sel("format", ["csv", "json", "jsonl", "tsv", "markdown", "xlsx"], "csv"),
];
const tab = (rows: Record<string, unknown>[], run: Run, name: string, extra: Record<string, unknown> = {}) => emit(rows, run, name, extra);

function mlTool(c: {
  what: [string, string];
  related: string[];
  name: string;
  extra?: DgOption[];
  build: (run: Run) => Record<string, unknown>[];
  meta?: (run: Run) => Record<string, unknown>;
  sample?: Record<string, string | number | boolean>;
}): Body {
  return {
    options: [...ML, ...(c.extra ?? [])],
    samples: [
      { rows: 8, seed: "demo", format: "csv", ...c.sample },
      { rows: 8, seed: "other", format: "json", ...c.sample },
    ],
    related: c.related,
    refs: ["distributions", "csv"],
    what: c.what,
    run: (o) => {
      const run = startRun(o, { count: 100, format: "csv" });
      run.count = o.int("rows", 100, 1, 50000);
      return tab(c.build(run), run, c.name, c.meta?.(run));
    },
  };
}
const feat = (x: Rng, k: number, center: number[], spread: number) =>
  Array.from({ length: k }, (_, j) => r4((center[j] ?? 0) + x.normal() * spread));

export const statTools: Record<string, Body> = {
  ...Object.fromEntries(Object.entries(DISTS).map(([slug, d]) => [slug, distTool(d)])),
  "random-sample-generator": {
    options: [
      n("sampleSize", 5, 1, 50000),
      { name: "seed", type: "text", default: "" },
      { name: "input", type: "textarea" },
      { name: "replace", type: "boolean", default: false },
      sel("format", LIST_FORMATS, "lines"),
    ],
    input: true,
    samples: [
      { input: "red\ngreen\nblue\nyellow\npurple\norange", sampleSize: 3, seed: "demo" },
      { input: "A\nB\nC\nD\nE\nF\nG\nH", sampleSize: 4, seed: "with", replace: true, format: "json" },
    ],
    related: ["weighted-sample-generator", "dataset-shuffler", "random-list-generator"],
    refs: ["random"],
    what: ["a random sample from your own list", "គំរូចៃដន្យពីបញ្ជីរបស់អ្នក"],
    run: (o, input) => {
      const items = input
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (!items.length) fail("inputRequired");
      const run = startRun(o, { count: 1, format: "lines" });
      const k = o.int("sampleSize", 5, 1, 50000);
      const rep = o.bool("replace", false);
      if (!rep && k > items.length) fail("notEnoughUnique", { what: `${k} items (only ${items.length} in the list)` });
      const picked = rep ? Array.from({ length: k }, (_, i) => run.rng.fork(`p${i}`).pick(items)) : run.rng.shuffle(items).slice(0, k);
      return emitValues(picked, run, "sample", { population: items.length });
    },
  },
  "weighted-sample-generator": {
    options: [
      n("sampleSize", 10, 1, 50000),
      { name: "seed", type: "text", default: "" },
      { name: "input", type: "textarea" },
      sel("format", ["json", "lines", "csv"], "json"),
    ],
    input: true,
    samples: [
      { input: "common:70\nuncommon:25\nrare:5", sampleSize: 20, seed: "demo" },
      { input: "yes:1\nno:1", sampleSize: 10, seed: "coin", format: "lines" },
    ],
    related: ["random-sample-generator", "random-weighted-value-generator", "statistical-dataset-generator"],
    refs: ["distributions"],
    what: ["a weighted sample with observed counts", "គំរូមានទម្ងន់ជាមួយចំនួនដែលបានសង្កេត"],
    run: (o, input) => {
      const items = input
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const k = l.lastIndexOf(":");
          return k < 0 ? ([l, 1] as [string, number]) : ([l.slice(0, k), Number(l.slice(k + 1))] as [string, number]);
        });
      if (!items.length || items.some(([, w]) => !Number.isFinite(w) || w < 0) || items.every(([, w]) => w === 0)) fail("inputRequired");
      const run = startRun(o, { count: 1, format: "json" });
      const counts: Record<string, number> = {};
      const vals = Array.from({ length: o.int("sampleSize", 10, 1, 50000) }, (_, i) => {
        const v = items[run.rng.fork(`w${i}`).weighted(items.map((x) => x[1]))][0];
        counts[v] = (counts[v] ?? 0) + 1;
        return v;
      });
      if (run.format === "json")
        return text(JSON.stringify({ sample: vals, counts }, null, 2), "weighted-sample.json", { seed: run.seed }, "application/json");
      return emitValues(vals, run, "weighted-sample", counts);
    },
  },
  "statistical-dataset-generator": rec({
    fields:
      "id:seq(1),age:int(18;80),height:int(150;190),weight:int(45;100),income:int(300;5000),score:int(0;100),group:pick(A;B;C),satisfied:boolean",
    what: ["statistical datasets", "សំណុំទិន្នន័យស្ថិតិ"],
    related: ["correlated-data-generator", "normal-distribution-generator", "regression-dataset-generator"],
    refs: ["distributions", "csv"],
    name: "statistics",
    format: "csv",
  }),
  "time-series-data-generator": {
    options: [
      n("points", 100, 2, 50000),
      { name: "seed", type: "text", default: "" },
      n("start", 100),
      n("trendPerStep", 0.1),
      n("noise", 1, 0),
      n("intervalMinutes", 60, 1, 525600),
      sel("format", ["csv", "json", "jsonl"], "csv"),
    ],
    samples: [
      { points: 8, seed: "demo", start: 100, trendPerStep: 0.5, noise: 1, intervalMinutes: 60, format: "csv" },
      { points: 6, seed: "daily", start: 50, trendPerStep: -0.2, noise: 0.5, intervalMinutes: 1440, format: "json" },
    ],
    related: ["seasonal-data-generator", "trend-data-generator", "anomaly-detection-dataset-generator"],
    refs: ["distributions"],
    what: ["time series with trend and noise", "ស៊េរីពេលវេលាមានទំនោរ និងសំឡេងរំខាន"],
    run: async (o) => {
      const run = startRun(o, { count: 1, format: "csv" });
      const pts = o.int("points", 100, 2, 50000);
      const step = o.int("intervalMinutes", 60, 1, 525600) * 60000;
      const rows = Array.from({ length: pts }, (_, i) => ({
        timestamp: new Date(run.anchor - (pts - i) * step).toISOString(),
        value: r4(o.num("start", 100) + o.num("trendPerStep", 0.1) * i + run.rng.fork(`n${i}`).normal() * o.num("noise", 1, 0)),
      }));
      return emit(rows, run, "time-series");
    },
  },
  "seasonal-data-generator": {
    options: [
      n("points", 96, 2, 50000),
      { name: "seed", type: "text", default: "" },
      n("base", 100),
      n("amplitude", 20, 0),
      n("period", 24, 2, 100000),
      n("noise", 2, 0),
      sel("format", ["csv", "json", "jsonl"], "csv"),
    ],
    samples: [
      { points: 8, seed: "demo", base: 100, amplitude: 20, period: 4, noise: 1, format: "csv" },
      { points: 12, seed: "week", base: 50, amplitude: 10, period: 7, noise: 0, format: "json" },
    ],
    related: ["time-series-data-generator", "trend-data-generator", "anomaly-detection-dataset-generator"],
    refs: ["distributions"],
    what: ["seasonal series (sine pattern plus noise)", "ស៊េរីតាមរដូវ (ទម្រង់ស៊ីនុស បូកសំឡេងរំខាន)"],
    run: async (o) => {
      const run = startRun(o, { count: 1, format: "csv" });
      const pts = o.int("points", 96, 2, 50000);
      const rows = Array.from({ length: pts }, (_, i) => ({
        step: i + 1,
        timestamp: new Date(run.anchor - (pts - i) * 3600000).toISOString(),
        value: r4(
          o.num("base", 100) +
            o.num("amplitude", 20) * Math.sin((2 * Math.PI * i) / o.num("period", 24)) +
            run.rng.fork(`n${i}`).normal() * o.num("noise", 2, 0),
        ),
      }));
      return emit(rows, run, "seasonal");
    },
  },
  "trend-data-generator": {
    options: [
      n("points", 60, 2, 50000),
      { name: "seed", type: "text", default: "" },
      n("start", 10),
      n("slope", 1),
      sel("shape", ["linear", "exponential", "logistic"], "linear"),
      n("noise", 1, 0),
      sel("format", ["csv", "json", "jsonl"], "csv"),
    ],
    samples: [
      { points: 8, seed: "demo", start: 10, slope: 2, shape: "linear", noise: 0.5, format: "csv" },
      { points: 8, seed: "growth", start: 5, slope: 0.2, shape: "exponential", noise: 0, format: "json" },
    ],
    related: ["time-series-data-generator", "seasonal-data-generator", "regression-dataset-generator"],
    refs: ["distributions"],
    what: ["trend series (linear, exponential, logistic)", "ស៊េរីទំនោរ (លីនេអ៊ែរ អិចស្ប៉ូណង់ស្យែល ឡូជីស្ទីក)"],
    run: async (o) => {
      const run = startRun(o, { count: 1, format: "csv" });
      const pts = o.int("points", 60, 2, 50000);
      const [s, k, shape] = [o.num("start", 10), o.num("slope", 1), o.str("shape", "linear")];
      const rows = Array.from({ length: pts }, (_, i) => {
        const base =
          shape === "exponential" ? s * Math.exp(k * i) : shape === "logistic" ? (s * 10) / (1 + Math.exp(-k * (i - pts / 2))) : s + k * i;
        return { step: i + 1, value: r4(base + run.rng.fork(`n${i}`).normal() * o.num("noise", 1, 0)) };
      });
      return emit(rows, run, "trend");
    },
  },
  "correlated-data-generator": {
    options: [
      n("rows", 100, 2, 50000),
      { name: "seed", type: "text", default: "" },
      n("correlation", 0.8, -1, 1),
      sel("format", ["csv", "json", "jsonl", "tsv"], "csv"),
    ],
    samples: [
      { rows: 8, seed: "demo", correlation: 0.9, format: "csv" },
      { rows: 8, seed: "neg", correlation: -0.7, format: "json" },
    ],
    related: ["regression-dataset-generator", "statistical-dataset-generator", "normal-distribution-generator"],
    refs: ["distributions"],
    what: ["two variables with a target correlation", "អថេរពីរដែលមានទំនាក់ទំនងគោលដៅ"],
    run: async (o) => {
      const run = startRun(o, { count: 1, format: "csv" });
      const rho = o.num("correlation", 0.8, -1, 1);
      const m = o.int("rows", 100, 2, 50000);
      const rows = Array.from({ length: m }, (_, i) => {
        const x = run.rng.fork(`c${i}`);
        const a = x.normal();
        const b = rho * a + Math.sqrt(1 - rho * rho) * x.normal();
        return { x: r4(a), y: r4(b) };
      });
      const mx = rows.reduce((s, r) => s + r.x, 0) / m;
      const my = rows.reduce((s, r) => s + r.y, 0) / m;
      const sxy = rows.reduce((s, r) => s + (r.x - mx) * (r.y - my), 0);
      const sxx = rows.reduce((s, r) => s + (r.x - mx) ** 2, 0);
      const syy = rows.reduce((s, r) => s + (r.y - my) ** 2, 0);
      return emit(rows, run, "correlated", { sampleCorrelation: r4(sxy / Math.sqrt(sxx * syy)) });
    },
  },
  "regression-dataset-generator": mlTool({
    what: ["regression datasets (y = a*x + b + noise)", "សំណុំទិន្នន័យតំរែតំរង់ (y = a*x + b + សំឡេងរំខាន)"],
    related: ["correlated-data-generator", "classification-dataset-generator", "trend-data-generator"],
    name: "regression",
    extra: [n("slope", 2.5), n("intercept", 10), n("noise", 1, 0), n("features", 1, 1, 20)],
    sample: { slope: 2, intercept: 5, noise: 0.5, features: 2 },
    build: (run) => {
      const k = run.o.int("features", 1, 1, 20);
      const coef = Array.from({ length: k }, (_, j) => (j === 0 ? run.o.num("slope", 2.5) : r4(run.rng.fork(`co${j}`).float(-3, 3))));
      return Array.from({ length: run.count }, (_, i) => {
        const x = run.rng.fork(`r${i}`);
        const f = feat(x, k, [], 5);
        const y = f.reduce((s, v, j) => s + v * coef[j], run.o.num("intercept", 10)) + x.normal() * run.o.num("noise", 1, 0);
        return { ...Object.fromEntries(f.map((v, j) => [`x${j + 1}`, v])), y: r4(y) };
      });
    },
  }),
  "classification-dataset-generator": mlTool({
    what: ["classification datasets with labelled classes", "សំណុំទិន្នន័យចាត់ថ្នាក់មានស្លាកថ្នាក់"],
    related: ["clustering-dataset-generator", "regression-dataset-generator", "missing-value-dataset-generator"],
    name: "classification",
    extra: [n("classes", 2, 2, 10), n("features", 3, 1, 20), n("separation", 2, 0)],
    sample: { classes: 3, features: 2, separation: 3 },
    build: (run) => {
      const k = run.o.int("classes", 2, 2, 10);
      const f = run.o.int("features", 3, 1, 20);
      const sep = run.o.num("separation", 2, 0);
      const centers = Array.from({ length: k }, (_, c) =>
        Array.from({ length: f }, (_, j) => r4(run.rng.fork(`ce${c}_${j}`).float(-sep, sep))),
      );
      return Array.from({ length: run.count }, (_, i) => {
        const x = run.rng.fork(`r${i}`);
        const c = x.int(0, k - 1);
        return { ...Object.fromEntries(feat(x, f, centers[c], 1).map((v, j) => [`x${j + 1}`, v])), label: `class_${c}` };
      });
    },
  }),
  "clustering-dataset-generator": mlTool({
    what: ["clustering datasets (Gaussian blobs)", "សំណុំទិន្នន័យចង្កោម (ប្លុប Gaussian)"],
    related: ["classification-dataset-generator", "outlier-dataset-generator", "geographic-dataset-generator"],
    name: "clusters",
    extra: [n("clusters", 3, 1, 12), n("dimensions", 2, 2, 10), n("spread", 1, 0.01)],
    sample: { clusters: 3, dimensions: 2, spread: 0.8 },
    build: (run) => {
      const k = run.o.int("clusters", 3, 1, 12);
      const d = run.o.int("dimensions", 2, 2, 10);
      const centers = Array.from({ length: k }, (_, c) =>
        Array.from({ length: d }, (_, j) => r4(run.rng.fork(`ce${c}_${j}`).float(-10, 10))),
      );
      return Array.from({ length: run.count }, (_, i) => {
        const x = run.rng.fork(`r${i}`);
        const c = x.int(0, k - 1);
        return { ...Object.fromEntries(feat(x, d, centers[c], run.o.num("spread", 1)).map((v, j) => [`x${j + 1}`, v])), cluster: c };
      });
    },
  }),
  "anomaly-detection-dataset-generator": mlTool({
    what: ["anomaly datasets with ground-truth labels", "សំណុំទិន្នន័យភាពមិនប្រក្រតីមានស្លាកការពិត"],
    related: ["outlier-dataset-generator", "time-series-data-generator", "synthetic-aml-test-dataset-generator"],
    name: "anomalies",
    extra: [n("anomalyPercent", 5, 0, 100)],
    sample: { anomalyPercent: 25 },
    build: (run) =>
      Array.from({ length: run.count }, (_, i) => {
        const x = run.rng.fork(`r${i}`);
        const bad = x.bool(run.o.num("anomalyPercent", 5, 0, 100) / 100);
        return {
          timestamp: new Date(run.anchor - (run.count - i) * 60000).toISOString(),
          value: r4(bad ? (x.bool() ? 1 : -1) * x.float(5, 9) : x.normal()),
          is_anomaly: bad,
        };
      }),
  }),
  "missing-value-dataset-generator": mlTool({
    what: ["datasets with missing values", "សំណុំទិន្នន័យមានតម្លៃបាត់"],
    related: ["outlier-dataset-generator", "statistical-dataset-generator", "empty-value-generator"],
    name: "missing",
    extra: [n("missingPercent", 15, 0, 100)],
    sample: { missingPercent: 30 },
    build: (run) => {
      const rows = makeRows(
        { ...run, count: run.count },
        "id:seq(1),name:fullNameLatin,age:int(18;80),income:int(300;5000),city,score:int(0;100)",
      );
      const p = run.o.num("missingPercent", 15, 0, 100) / 100;
      return rows.map((r, i) => {
        const x = run.rng.fork(`m${i}`);
        return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k !== "id" && x.bool(p) ? null : v]));
      });
    },
  }),
  "outlier-dataset-generator": mlTool({
    what: ["datasets with injected outliers", "សំណុំទិន្នន័យមានតម្លៃខុសប្រក្រតីបញ្ចូល"],
    related: ["anomaly-detection-dataset-generator", "missing-value-dataset-generator", "normal-distribution-generator"],
    name: "outliers",
    extra: [n("outlierPercent", 5, 0, 100), n("magnitude", 6, 1)],
    sample: { outlierPercent: 25, magnitude: 8 },
    build: (run) =>
      Array.from({ length: run.count }, (_, i) => {
        const x = run.rng.fork(`r${i}`);
        const out = x.bool(run.o.num("outlierPercent", 5, 0, 100) / 100);
        const z = out ? (x.bool() ? 1 : -1) * run.o.num("magnitude", 6, 1) * x.float(1, 1.5) : x.normal();
        return { id: i + 1, value: r4(50 + 10 * z), outlier: out };
      }),
  }),
  "chart-data-generator": {
    options: [
      n("points", 6, 1, 1000),
      { name: "seed", type: "text", default: "" },
      sel("chart", ["bar", "line", "pie", "scatter"], "bar"),
      sel("locale", ["en", "kh"], "en"),
      sel("format", ["json", "csv", "chartjs"], "json"),
    ],
    samples: [
      { points: 5, seed: "demo", chart: "bar", format: "json" },
      { points: 5, seed: "pie", chart: "pie", locale: "kh", format: "chartjs" },
    ],
    related: ["dashboard-data-generator", "time-series-data-generator", "business-intelligence-dataset-generator"],
    refs: ["csv"],
    what: ["chart-ready data (bar, line, pie, scatter)", "ទិន្នន័យសម្រាប់ក្រាហ្វ (របារ បន្ទាត់ ចំណិត ចំណុច)"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const kh = (run.loc as string) === "kh";
      const pts = o.int("points", 6, 1, 1000);
      const kind = o.str("chart", "bar");
      const labels = Array.from({ length: pts }, (_, i) =>
        kind === "scatter" || kind === "line"
          ? String(i + 1)
          : kh
            ? ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"][i % 12]
            : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][i % 12],
      );
      const values = Array.from({ length: pts }, (_, i) => run.rng.fork(`v${i}`).int(10, 500));
      const ys = kind === "scatter" ? Array.from({ length: pts }, (_, i) => run.rng.fork(`y${i}`).int(10, 500)) : null;
      if (run.format === "csv")
        return text(
          "label,value" + (ys ? ",y" : "") + "\n" + labels.map((l, i) => `${l},${values[i]}${ys ? `,${ys[i]}` : ""}`).join("\n"),
          "chart.csv",
          { seed: run.seed },
          "text/csv",
        );
      if (run.format === "chartjs")
        return text(
          JSON.stringify(
            {
              type: kind,
              data: {
                labels,
                datasets: [{ label: kh ? "តម្លៃ" : "Value", data: ys ? values.map((v, i) => ({ x: v, y: ys[i] })) : values }],
              },
            },
            null,
            2,
          ),
          "chart.json",
          { seed: run.seed },
          "application/json",
        );
      return text(
        JSON.stringify(
          labels.map((l, i) => ({ label: l, value: values[i], ...(ys ? { y: ys[i] } : {}) })),
          null,
          2,
        ),
        "chart.json",
        { seed: run.seed },
        "application/json",
      );
    },
  },
  "dashboard-data-generator": {
    options: [n("days", 14, 1, 730), { name: "seed", type: "text", default: "" }, sel("locale", ["en", "kh"], "en")],
    samples: [
      { days: 7, seed: "demo", locale: "en" },
      { days: 5, seed: "khmer", locale: "kh" },
    ],
    related: ["chart-data-generator", "business-intelligence-dataset-generator", "monitoring-dashboard-dataset-generator"],
    refs: ["csv"],
    what: ["dashboard KPI and series data", "ទិន្នន័យ KPI និងស៊េរីសម្រាប់ផ្ទាំងគ្រប់គ្រង"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const days = o.int("days", 14, 1, 730);
      const daily = Array.from({ length: days }, (_, i) => {
        const x = run.rng.fork(`d${i}`);
        return {
          date: isoDate(run.anchor - (days - i) * DAY),
          visitors: x.int(200, 3000),
          orders: x.int(10, 300),
          revenue: x.int(500, 20000),
        };
      });
      const sum = (k: "visitors" | "orders" | "revenue") => daily.reduce((s, d) => s + d[k], 0);
      const kh = (run.loc as string) === "kh";
      return text(
        JSON.stringify(
          {
            kpis: [
              { name: kh ? "អ្នកទស្សនា" : "Visitors", value: sum("visitors") },
              { name: kh ? "ការបញ្ជាទិញ" : "Orders", value: sum("orders") },
              { name: kh ? "ចំណូល (USD)" : "Revenue (USD)", value: sum("revenue") },
              { name: kh ? "អត្រាបម្លែង %" : "Conversion %", value: +((sum("orders") / sum("visitors")) * 100).toFixed(2) },
            ],
            daily,
            topProducts: makeRows({ ...run, count: 5, rng: run.rng.fork("tp") }, "product,units:int(10;900)"),
          },
          null,
          2,
        ),
        "dashboard.json",
        { seed: run.seed },
        "application/json",
      );
    },
  },
  "business-intelligence-dataset-generator": rec({
    fields: "orderId:seq(1),date:pastDate(365),region,category,product,quantity:int(1;20),unitPrice:price,customer:fullNameLatin",
    what: ["business intelligence fact tables", "តារាងទិន្នន័យ BI"],
    related: ["data-warehouse-test-data-generator", "dashboard-data-generator", "financial-reporting-dataset-generator"],
    refs: ["csv"],
    name: "bi-sales",
    format: "csv",
    count: 50,
    post: (rows) => rows.map((r) => ({ ...r, revenue: +(Number(r.quantity) * Number(r.unitPrice)).toFixed(2) })),
  }),
  "data-warehouse-test-data-generator": {
    options: [
      n("facts", 100, 1, 50000),
      n("customers", 20, 1, 5000),
      n("products", 10, 1, 5000),
      { name: "seed", type: "text", default: "" },
      sel("format", ["json", "sql"], "json"),
    ],
    samples: [
      { facts: 6, customers: 3, products: 3, seed: "demo", format: "json" },
      { facts: 4, customers: 2, products: 2, seed: "sql", format: "sql" },
    ],
    related: ["business-intelligence-dataset-generator", "multi-table-dataset-generator", "sql-test-data-generator"],
    refs: ["sqlInsert"],
    what: ["a star schema (dimensions and a fact table)", "ស្កីម៉ាផ្កាយ (ទំហំ និងតារាងការពិត)"],
    run: async (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const dc = makeRows(
        { ...run, count: o.int("customers", 20, 1, 5000), rng: run.rng.fork("c") },
        "customer_key:seq(1),name:fullNameLatin,city,segment:pick(retail;wholesale;online)",
      );
      const dp = makeRows(
        { ...run, count: o.int("products", 10, 1, 5000), rng: run.rng.fork("p") },
        "product_key:seq(1),product,category,unit_price:price",
      );
      const facts = Array.from({ length: o.int("facts", 100, 1, 50000) }, (_, i) => {
        const x = run.rng.fork(`f${i}`);
        const p = dp[x.int(0, dp.length - 1)];
        const q = x.int(1, 10);
        return {
          sale_key: i + 1,
          date_key: Number(isoDate(run.anchor - x.int(0, 365) * DAY).replaceAll("-", "")),
          customer_key: x.int(1, dc.length),
          product_key: p.product_key,
          quantity: q,
          amount: +(q * Number(p.unit_price)).toFixed(2),
        };
      });
      if (run.format === "sql") {
        const { insertSql } = await import("../core/sqlgen");
        return text(
          [
            ["dim_customer", dc],
            ["dim_product", dp],
            ["fact_sales", facts],
          ]
            .map(([t, r]) => insertSql("postgresql", t as string, r as Record<string, unknown>[], 50))
            .join("\n"),
          "warehouse.sql",
          { seed: run.seed },
          "application/sql",
        );
      }
      return text(
        JSON.stringify({ dim_customer: dc, dim_product: dp, fact_sales: facts }, null, 2),
        "warehouse.json",
        { seed: run.seed, facts: facts.length },
        "application/json",
      );
    },
  },
};
