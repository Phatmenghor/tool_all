/* API Tools: performance and monitoring group. This file holds the calculators and analyzers (18 tools); configuration generators
 * are in perf-config.ts and the load-test generators in perf-load.ts. Every result shows the formula it used. */
import pako from "pako";
import { Opts } from "../../shared/opts";
import { LIMITS, defineTool, fail, fromBoth, fromForm, fromText, out, type ApiToolMap } from "../core/spec";
import { ar, box, fmtBytes, isObj, longText, lines, nu, parseDoc, round, se, table, tx } from "../core/an-kit";
import {
  PCTS,
  PERIODS,
  backoffSchedule,
  fmtDuration,
  fmtMs,
  histogram,
  nines,
  outliers,
  parseSamples,
  pct,
  percentile,
  stats,
  wilson,
  type Jitter,
  type PctMethod,
} from "../core/an-perf";
import { sizesOf, utf8Length } from "../core/an-data";
import { PERF_CONFIG_ALL } from "./perf-config";
import { PERF_LOAD_TOOLS } from "./perf-load";

const str = (o: Opts, name: string, def = ""): string => longText(o.str(name, def, false, null, LIMITS.inputChars), name);
const METHOD = se(
  "method",
  ["nearest-rank", "linear"],
  "nearest-rank",
  "Percentile method: nearest-rank (value at rank ceil(p*N), used by most load tools) or linear interpolation (NumPy default).",
  "វិធីសាស្ត្រ percentile៖ nearest-rank (តម្លៃនៅលំដាប់ ceil(p*N) ប្រើដោយឧបករណ៍ load ភាគច្រើន) ឬ linear interpolation (លំនាំដើម NumPy)។",
);
const SAMPLES = (en: string, kh: string) => box(en, kh);
const UNIT = se(
  "unit",
  ["ms", "s"],
  "ms",
  "Unit of numbers without a suffix (a suffix such as 1.5s or 80ms always wins).",
  "ឯកតានៃលេខដែលគ្មានបច្ច័យ (បច្ច័យដូចជា 1.5s ឬ 80ms ឈ្នះជានិច្ច)។",
);
const SAMPLE_A = "120\n95\n110\n480\n101\n99\n132\n87\n140\n1250\n105\n98\n115\n102\n96";
const SAMPLE_B = "130\n101\n118\n420\n108\n104\n139\n95\n150\n980\n112\n105\n121\n110\n99";
const sampleOf = (text: string, o: Opts): number[] => parseSamples(text, o.choice("unit", ["ms", "s"] as const, "ms"));
const formula = (...l: string[]): string => `\nFormulas\n${l.map((x) => `  ${x}`).join("\n")}\n`;
const need = (v: number, name: string): number =>
  v > 0 ? v : fail("INVALID_OPTION", ["{n} must be greater than zero.", "{n} ត្រូវតែធំជាងសូន្យ។"], { n: name });

export const PERF_CALC_TOOLS: ApiToolMap = {
  "api-response-time-calculator": defineTool({
    nameKh: "កម្មវិធីគណនាពេលវេលាឆ្លើយតប API",
    desc: [
      "Adds up the phases of one request (DNS, TCP connect, TLS, server wait/TTFB, download) into the total response time with each phase's share, and optionally reports percentiles of pasted measurements.",
      "បូកដំណាក់កាលនៃសំណើមួយ (DNS TCP connect TLS ពេលរង់ចាំ server/TTFB ទាញយក) ជាពេលវេលាឆ្លើយតបសរុបជាមួយចំណែកនៃដំណាក់កាលនីមួយៗ ហើយអាចរាយការណ៍ percentile នៃការវាស់ដែលបានបិទភ្ជាប់។",
    ],
    use: [
      "Find which phase dominates a slow request, using the timings of your browser dev tools or curl -w.",
      "រកថាដំណាក់កាលណាប្រើពេលច្រើនបំផុតក្នុងសំណើយឺត ដោយប្រើពេលវេលាពី dev tools ឬ curl -w។",
    ],
    kind: "calculator",
    options: [
      box(
        "Optional measurements (one per line, ms or with s/ms suffix) to compute percentiles.",
        "ការវាស់ជាជម្រើស (មួយក្នុងមួយបន្ទាត់ ms ឬមានបច្ច័យ s/ms) សម្រាប់គណនា percentile។",
        false,
      ),
      nu("dnsMs", 12, 0, 600000, "DNS lookup time in ms.", "ពេល DNS lookup គិតជា ms។"),
      nu("connectMs", 25, 0, 600000, "TCP connect time in ms.", "ពេល TCP connect គិតជា ms។"),
      nu("tlsMs", 40, 0, 600000, "TLS handshake time in ms.", "ពេល TLS handshake គិតជា ms។"),
      nu(
        "waitMs",
        180,
        0,
        600000,
        "Server wait (time to first byte after the request is sent) in ms.",
        "ពេលរង់ចាំ server (ពេលដល់បៃដំបូងក្រោយផ្ញើសំណើ) គិតជា ms។",
      ),
      nu("downloadMs", 35, 0, 600000, "Body download time in ms.", "ពេលទាញយក body គិតជា ms។"),
      METHOD,
      UNIT,
    ],
    samples: [
      { input: "", options: {} },
      { input: SAMPLE_A, options: { dnsMs: 0, connectMs: 0, tlsMs: 0, waitMs: 90, downloadMs: 10, method: "linear" } },
    ],
    related: ["api-latency-analyzer", "api-timeout-calculator"],
    ui: { inputLanguage: "text", outputLanguage: "markdown" },
    run: fromBoth((text, o) => {
      const parts: [string, number][] = [
        ["DNS lookup", o.num("dnsMs", 0, 0)],
        ["TCP connect", o.num("connectMs", 0, 0)],
        ["TLS handshake", o.num("tlsMs", 0, 0)],
        ["Server wait (TTFB)", o.num("waitMs", 0, 0)],
        ["Download", o.num("downloadMs", 0, 0)],
      ];
      const total = parts.reduce((a, b) => a + b[1], 0);
      let body = `Total response time: ${fmtMs(total)}\n\n${table(
        ["Phase", "ms", "Share"],
        parts.map(([n, v]) => [n, round(v), total ? pct(v / total, 1) : "0%"]),
      )}\n${formula("total = DNS + connect + TLS + wait + download", "share = phase / total")}`;
      if (text.trim()) {
        const s = stats(sampleOf(text, o), o.choice("method", ["nearest-rank", "linear"] as const, "nearest-rank") as PctMethod);
        body += `\nMeasurements (${s.n})\n${table(["Metric", "Value"], [["min", fmtMs(s.min)], ["mean", fmtMs(s.mean)], ...PCTS.map((q) => [`p${q}`, fmtMs(s.p[`p${q}`])]), ["max", fmtMs(s.max)]])}\n`;
      }
      return out(body, "response-time.md", "text/markdown", { totalMs: round(total) });
    }, false),
  }),

  "api-latency-analyzer": defineTool({
    nameKh: "កម្មវិធីវិភាគ latency API",
    desc: [
      "Analyzes pasted latency samples: count, min, max, mean, median, standard deviation, p50 to p99.9, outliers (Tukey IQR fences and z-score > 3), an ASCII histogram and the share of requests within an SLO threshold.",
      "វិភាគគំរូ latency ដែលបានបិទភ្ជាប់៖ ចំនួន min max mean median គម្លាតស្តង់ដារ p50 ដល់ p99.9 outlier (របង Tukey IQR និង z-score > 3) histogram ASCII និងចំណែកសំណើក្នុងកម្រិត SLO។",
    ],
    use: [
      "Understand tail latency from a load-test export or log extract, beyond the average.",
      "យល់ពី tail latency ពីលទ្ធផល load-test ឬ log លើសពីមធ្យម។",
    ],
    kind: "analyzer",
    options: [
      SAMPLES(
        "Latency samples, one per line or comma separated (ms, or with an s / ms suffix).",
        "គំរូ latency មួយក្នុងមួយបន្ទាត់ ឬបំបែកដោយក្បៀស (ms ឬមានបច្ច័យ s / ms)។",
      ),
      UNIT,
      METHOD,
      nu("sloMs", 300, 0, 3600000, "SLO threshold in ms (0 = skip).", "កម្រិត SLO គិតជា ms (0 = រំលង)។"),
    ],
    samples: [
      { input: SAMPLE_A, options: {} },
      { input: "1.2s\n0.8s\n950ms\n1.1s\n30\n1.05s\n0.9s", options: { sloMs: 1000, method: "linear" } },
    ],
    limits: [
      "Percentiles of a small sample are noisy: p99 of 15 values is just the maximum. Collect at least 100 samples per percentile you want to trust (1000 for p99.9).",
      "percentile នៃគំរូតូចមានភាពរំខាន៖ p99 នៃ 15 តម្លៃគឺគ្រាន់តែជាអតិបរមា។ ប្រមូលយ៉ាងតិច 100 គំរូសម្រាប់ percentile ដែលអ្នកចង់ជឿ (1000 សម្រាប់ p99.9)។",
    ],
    related: ["api-performance-comparison", "api-response-time-calculator", "api-performance-report-generator"],
    ui: { inputLanguage: "text", outputLanguage: "markdown" },
    run: fromText((text, o) => {
      const s = stats(sampleOf(text, o), o.choice("method", ["nearest-rank", "linear"] as const, "nearest-rank") as PctMethod);
      const ot = outliers(s);
      const slo = o.num("sloMs", 0, 0);
      const within = slo ? s.sorted.filter((v) => v <= slo).length / s.n : null;
      const rows: (string | number)[][] = [
        ["count", s.n],
        ["min", fmtMs(s.min)],
        ["mean", fmtMs(s.mean)],
        ["median", fmtMs(s.median)],
        ["std deviation (sample)", fmtMs(s.stddev)],
        ...PCTS.map((q) => [`p${q}`, fmtMs(s.p[`p${q}`])]),
        ["max", fmtMs(s.max)],
      ];
      if (within !== null) rows.push([`within SLO ${fmtMs(slo)}`, `${pct(within, 2)} (${s.sorted.filter((v) => v <= slo).length}/${s.n})`]);
      const body = `${table(["Metric", "Value"], rows)}\n\nOutliers\n  Tukey fences: below ${fmtMs(ot.lo)} or above ${fmtMs(ot.hi)} -> ${ot.iqr.length ? ot.iqr.map(fmtMs).join(", ") : "none"}\n  z-score > 3: ${ot.z.length ? ot.z.map(fmtMs).join(", ") : "none"}\n\nHistogram\n${histogram(s.sorted).join("\n")}\n${formula("percentile (nearest-rank) = value at rank ceil(p/100 * N) of the sorted samples", "std deviation = sqrt(sum((x - mean)^2) / (N - 1))", "Tukey fences = Q1 - 1.5*IQR and Q3 + 1.5*IQR")}`;
      return out(body, "latency-analysis.md", "text/markdown", {
        count: s.n,
        p95: round(s.p.p95),
        p99: round(s.p.p99),
        outliers: ot.iqr.length,
      });
    }),
  }),

  "api-throughput-calculator": defineTool({
    nameKh: "កម្មវិធីគណនា throughput API",
    desc: [
      "Computes throughput from a test run: requests per second, successful requests per second, bytes per second and Mbit/s, from the request count, duration and average body sizes.",
      "គណនា throughput ពីការសាកល្បង៖ សំណើក្នុងមួយវិនាទី សំណើជោគជ័យក្នុងមួយវិនាទី បៃក្នុងមួយវិនាទី និង Mbit/s ពីចំនួនសំណើ រយៈពេល និងទំហំ body មធ្យម។",
    ],
    use: [
      "Turn raw counts from a load test into rates you can compare with a target.",
      "បំប្លែងចំនួនឆៅពី load test ទៅជាអត្រាដែលអាចប្រៀបធៀបជាមួយគោលដៅ។",
    ],
    kind: "calculator",
    options: [
      nu("requests", 120000, 1, 1e12, "Total requests sent.", "សំណើសរុបដែលបានផ្ញើ។"),
      nu("failed", 600, 0, 1e12, "Requests that failed.", "សំណើដែលបរាជ័យ។"),
      nu("durationSec", 60, 0.001, 1e9, "Test duration in seconds.", "រយៈពេលសាកល្បងគិតជាវិនាទី។"),
      nu("avgRequestBytes", 512, 0, 1e9, "Average request size in bytes.", "ទំហំសំណើមធ្យមគិតជាបៃ។"),
      nu("avgResponseBytes", 4096, 0, 1e9, "Average response size in bytes.", "ទំហំការឆ្លើយតបមធ្យមគិតជាបៃ។"),
    ],
    samples: [
      { input: "", options: {} },
      { input: "", options: { requests: 5000, failed: 0, durationSec: 10, avgRequestBytes: 0, avgResponseBytes: 250000 } },
    ],
    related: ["api-requests-per-second-calculator", "api-bandwidth-calculator"],
    run: fromForm((o) => {
      const req = o.num("requests", 1, 1);
      const fail_ = Math.min(req, o.num("failed", 0, 0));
      const d = need(o.num("durationSec", 1, 0.001), "durationSec");
      const rps = req / d;
      const upB = (req * o.num("avgRequestBytes", 0, 0)) / d;
      const downB = (req * o.num("avgResponseBytes", 0, 0)) / d;
      const body =
        table(
          ["Metric", "Value"],
          [
            ["requests / second", round(rps, 2)],
            ["successful requests / second", round((req - fail_) / d, 2)],
            ["upload", `${fmtBytes(Math.round(upB))}/s (${round((upB * 8) / 1e6, 3)} Mbit/s)`],
            ["download", `${fmtBytes(Math.round(downB))}/s (${round((downB * 8) / 1e6, 3)} Mbit/s)`],
            ["average time per request (1 connection)", fmtMs(1000 / rps)],
          ],
        ) + formula("rps = requests / duration", "bit rate = bytes per second * 8 (1 Mbit = 1,000,000 bits)");
      return out(body, "throughput.md", "text/markdown", { rps: round(rps, 2) });
    }),
  }),

  "api-requests-per-second-calculator": defineTool({
    nameKh: "កម្មវិធីគណនាសំណើក្នុងមួយវិនាទី API",
    desc: [
      "Converts between request volumes and rates: from requests per day/month to average and peak RPS (with a peak factor), or from concurrency and latency to the RPS they can sustain (RPS = concurrency / latency).",
      "បំប្លែងរវាងបរិមាណសំណើ និងអត្រា៖ ពីសំណើក្នុងមួយថ្ងៃ/ខែ ទៅ RPS មធ្យម និងកំពូល (ជាមួយកត្តាកំពូល) ឬពី concurrency និង latency ទៅ RPS ដែលអាចទ្រទ្រង់ (RPS = concurrency / latency)។",
    ],
    use: [
      "Size a service from business numbers, or check what a worker pool can deliver.",
      "កំណត់ទំហំសេវាកម្មពីតួលេខអាជីវកម្ម ឬពិនិត្យអ្វីដែល worker pool អាចផ្តល់។",
    ],
    kind: "calculator",
    options: [
      se(
        "mode",
        ["volume", "concurrency"],
        "volume",
        "volume: requests per period -> RPS. concurrency: workers and latency -> RPS.",
        "volume៖ សំណើក្នុងមួយរយៈ -> RPS។ concurrency៖ worker និង latency -> RPS។",
      ),
      nu("requests", 5_000_000, 0, 1e15, "Requests in the period (volume mode).", "សំណើក្នុងរយៈពេល (mode volume)។"),
      se(
        "period",
        ["day", "month", "hour"],
        "day",
        "The period the volume covers (month = 30 days).",
        "រយៈពេលដែលបរិមាណគ្របដណ្តប់ (month = 30 ថ្ងៃ)។",
      ),
      nu("peakFactor", 4, 1, 1000, "Peak-to-average ratio (typical web APIs: 2 to 10).", "សមាមាត្រកំពូលទៅមធ្យម (API web ទូទៅ៖ 2 ដល់ 10)។"),
      nu("concurrency", 50, 1, 1e9, "Concurrent in-flight requests (concurrency mode).", "សំណើដែលកំពុងដំណើរការស្របគ្នា (mode concurrency)។"),
      nu(
        "latencyMs",
        120,
        0.001,
        1e9,
        "Average latency per request in ms (concurrency mode).",
        "latency មធ្យមក្នុងមួយសំណើ គិតជា ms (mode concurrency)។",
      ),
    ],
    samples: [
      { input: "", options: {} },
      { input: "", options: { mode: "concurrency", concurrency: 200, latencyMs: 80 } },
    ],
    related: ["api-concurrent-request-calculator", "api-throughput-calculator"],
    run: fromForm((o) => {
      if (o.choice("mode", ["volume", "concurrency"] as const, "volume") === "concurrency") {
        const c = o.num("concurrency", 1, 1);
        const l = need(o.num("latencyMs", 1, 0.001), "latencyMs");
        const rps = c / (l / 1000);
        return out(
          table(
            ["Metric", "Value"],
            [
              ["sustainable RPS", round(rps, 2)],
              ["per minute", Math.round(rps * 60)],
              ["per day", Math.round(rps * 86400)],
            ],
          ) + formula("RPS = concurrency / latency (seconds)  (Little's Law rearranged)"),
          "rps.md",
          "text/markdown",
          { rps: round(rps, 2) },
        );
      }
      const sec = { hour: 3600, day: 86400, month: 2592000 }[o.choice("period", ["day", "month", "hour"] as const, "day")];
      const avg = o.num("requests", 0, 0) / sec;
      const f = o.num("peakFactor", 1, 1);
      return out(
        table(
          ["Metric", "Value"],
          [
            ["average RPS", round(avg, 3)],
            ["peak RPS", round(avg * f, 3)],
            ["average per minute", Math.round(avg * 60)],
          ],
        ) + formula(`average RPS = requests / ${sec} seconds`, "peak RPS = average RPS * peak factor"),
        "rps.md",
        "text/markdown",
        { avgRps: round(avg, 3), peakRps: round(avg * f, 3) },
      );
    }),
  }),

  "api-concurrent-request-calculator": defineTool({
    nameKh: "កម្មវិធីគណនាសំណើស្របគ្នា API",
    desc: [
      "Uses Little's Law (L = lambda * W) to compute how many requests are in flight for a given arrival rate and latency, adds a headroom factor, and gives the number of instances needed for a per-instance concurrency limit.",
      "ប្រើ Little's Law (L = lambda * W) គណនាចំនួនសំណើដែលកំពុងដំណើរការសម្រាប់អត្រាមកដល់ និង latency ដែលបានផ្តល់ បន្ថែមកត្តា headroom និងផ្តល់ចំនួន instance ដែលត្រូវការសម្រាប់ដែនកំណត់ concurrency ក្នុងមួយ instance។",
    ],
    use: [
      "Size thread pools, connection limits and replica counts from traffic and latency.",
      "កំណត់ទំហំ thread pool ដែនកំណត់ connection និងចំនួន replica ពីចរាចរណ៍ និង latency។",
    ],
    kind: "calculator",
    options: [
      nu("rps", 800, 0, 1e9, "Arrival rate in requests per second.", "អត្រាមកដល់គិតជាសំណើក្នុងមួយវិនាទី។"),
      nu("latencyMs", 150, 0, 1e9, "Average time a request spends in the system (ms).", "ពេលមធ្យមដែលសំណើនៅក្នុងប្រព័ន្ធ (ms)។"),
      nu("headroom", 30, 0, 1000, "Extra capacity in percent for bursts and variance.", "សមត្ថភាពបន្ថែមជាភាគរយសម្រាប់ burst និងភាពប្រែប្រួល។"),
      nu(
        "perInstance",
        100,
        1,
        1e9,
        "Maximum concurrent requests one instance handles well.",
        "សំណើស្របគ្នាអតិបរមាដែល instance មួយគ្រប់គ្រងបានល្អ។",
      ),
    ],
    samples: [
      { input: "", options: {} },
      { input: "", options: { rps: 25, latencyMs: 2500, headroom: 0, perInstance: 10 } },
    ],
    limits: [
      "Little's Law holds for stable systems in steady state; it uses the average, so tail latency and bursts need the headroom factor.",
      "Little's Law ត្រឹមត្រូវសម្រាប់ប្រព័ន្ធស្ថិរភាព វាប្រើមធ្យម ដូច្នេះ tail latency និង burst ត្រូវការកត្តា headroom។",
    ],
    related: ["api-connection-pool-calculator", "api-requests-per-second-calculator"],
    run: fromForm((o) => {
      const L = o.num("rps", 0, 0) * (o.num("latencyMs", 0, 0) / 1000);
      const withH = L * (1 + o.num("headroom", 0, 0) / 100);
      const inst = Math.max(1, Math.ceil(withH / o.num("perInstance", 1, 1)));
      return out(
        table(
          ["Metric", "Value"],
          [
            ["average in-flight requests (L)", round(L, 2)],
            ["with headroom", round(withH, 2)],
            ["instances needed", inst],
            ["utilisation at that size", pct(withH / (inst * o.num("perInstance", 1, 1)), 1)],
          ],
        ) +
          formula(
            "L = lambda * W   (lambda = RPS, W = latency in seconds)",
            "instances = ceil(L * (1 + headroom) / per-instance concurrency)",
          ),
        "concurrency.md",
        "text/markdown",
        { inFlight: round(L, 2), instances: inst },
      );
    }),
  }),

  "api-error-rate-calculator": defineTool({
    nameKh: "កម្មវិធីគណនាអត្រាកំហុស API",
    desc: [
      "Computes the error rate from counts or from a pasted list of status codes (`200 x 950` or one code per line): 4xx, 5xx and timeout shares, and whether an error-rate target is met.",
      "គណនាអត្រាកំហុសពីចំនួន ឬពីបញ្ជី status code ដែលបានបិទភ្ជាប់ (`200 x 950` ឬមួយ code ក្នុងមួយបន្ទាត់)៖ ចំណែក 4xx 5xx និង timeout និងថាតើគោលដៅអត្រាកំហុសសម្រេចបានឬអត់។",
    ],
    use: [
      "Report server-side vs client-side failures separately and check them against an error budget.",
      "រាយការណ៍ការបរាជ័យខាង server និង client ដោយឡែក និងពិនិត្យជាមួយ error budget។",
    ],
    kind: "calculator",
    options: [
      box(
        "Optional status codes: one per line, or `code x count` (for example 200 x 950).",
        "status code ជាជម្រើស៖ មួយក្នុងមួយបន្ទាត់ ឬ `code x count` (ឧ. 200 x 950)។",
        false,
      ),
      nu("total", 10000, 0, 1e12, "Total requests (ignored when codes are pasted).", "សំណើសរុប (មិនអើពើពេលបិទភ្ជាប់ code)។"),
      nu("errors4xx", 120, 0, 1e12, "Count of 4xx responses.", "ចំនួនការឆ្លើយតប 4xx។"),
      nu("errors5xx", 35, 0, 1e12, "Count of 5xx responses.", "ចំនួនការឆ្លើយតប 5xx។"),
      nu("timeouts", 15, 0, 1e12, "Count of timeouts / connection failures.", "ចំនួន timeout / connection failure។"),
      nu(
        "targetPercent",
        1,
        0,
        100,
        "Error-rate target in percent (server errors + timeouts).",
        "គោលដៅអត្រាកំហុសជាភាគរយ (កំហុស server + timeout)។",
      ),
    ],
    samples: [
      { input: "", options: {} },
      { input: "200 x 9500\n201 x 300\n404 x 120\n429 x 40\n500 x 25\n503 x 15", options: { timeouts: 10, targetPercent: 0.5 } },
    ],
    related: ["api-success-rate-calculator", "api-sla-calculator"],
    run: fromBoth((text, o) => {
      let total = o.num("total", 0, 0);
      let e4 = o.num("errors4xx", 0, 0);
      let e5 = o.num("errors5xx", 0, 0);
      const to = o.num("timeouts", 0, 0);
      if (text.trim()) {
        total = e4 = e5 = 0;
        const by: Record<string, number> = {};
        for (const l of lines(text)) {
          const m = /^(\d{3})(?:\s*[x*]\s*(\d+))?$/i.exec(l);
          if (!m)
            fail("INVALID_INPUT", ["Cannot read `{l}`; use `200` or `200 x 950`.", "មិនអាចអាន `{l}` ទេ ប្រើ `200` ឬ `200 x 950`។"], {
              l: l.slice(0, 30),
            });
          const n = Number(m![2] ?? 1);
          total += n;
          if (m![1][0] === "4") e4 += n;
          if (m![1][0] === "5") e5 += n;
          by[m![1]] = (by[m![1]] ?? 0) + n;
        }
        total += to;
      }
      if (total <= 0) fail("INVALID_INPUT", ["Total requests must be greater than zero.", "សំណើសរុបត្រូវតែធំជាងសូន្យ។"]);
      const all = e4 + e5 + to;
      const server = e5 + to;
      const t = o.num("targetPercent", 1, 0, 100) / 100;
      return out(
        table(
          ["Metric", "Count", "Rate"],
          [
            ["4xx client errors", e4, pct(e4 / total)],
            ["5xx server errors", e5, pct(e5 / total)],
            ["timeouts / network failures", to, pct(to / total)],
            ["all errors", all, pct(all / total)],
            ["server-side errors (5xx + timeouts)", server, pct(server / total)],
          ],
        ) +
          `\nTarget ${pct(t)} for server-side errors: ${server / total <= t ? "MET" : "EXCEEDED"} (budget ${Math.floor(total * t)} errors, used ${server})\n` +
          formula("error rate = errors / total requests", "error budget = total * target"),
        "error-rate.md",
        "text/markdown",
        { errorRate: round((all / total) * 100, 4), serverRate: round((server / total) * 100, 4) },
      );
    }, false),
  }),

  "api-success-rate-calculator": defineTool({
    nameKh: "កម្មវិធីគណនាអត្រាជោគជ័យ API",
    desc: [
      "Computes the success rate with a 95% Wilson confidence interval, the number of nines, and how many failures a target allows. Helps you judge whether a measured rate really meets a target with this many requests.",
      "គណនាអត្រាជោគជ័យជាមួយចន្លោះទំនុកចិត្ត Wilson 95% ចំនួនលេខ 9 និងចំនួនការបរាជ័យដែលគោលដៅអនុញ្ញាត។ ជួយវិនិច្ឆ័យថាអត្រាដែលបានវាស់ត្រូវនឹងគោលដៅដោយចំនួនសំណើនេះឬអត់។",
    ],
    use: [
      "Decide whether 9,990 of 10,000 successes is evidence of 99.9% or just luck.",
      "សម្រេចថា 9,990 ក្នុង 10,000 ជោគជ័យជាភស្តុតាងនៃ 99.9% ឬគ្រាន់តែសំណាង។",
    ],
    kind: "calculator",
    options: [
      nu("total", 10000, 1, 1e12, "Total requests.", "សំណើសរុប។"),
      nu("successes", 9990, 0, 1e12, "Successful requests.", "សំណើជោគជ័យ។"),
      nu("targetPercent", 99.9, 0, 100, "Target success rate in percent.", "គោលដៅអត្រាជោគជ័យជាភាគរយ។"),
    ],
    samples: [
      { input: "", options: {} },
      { input: "", options: { total: 200, successes: 200, targetPercent: 99 } },
    ],
    related: ["api-error-rate-calculator", "api-availability-calculator"],
    run: fromForm((o) => {
      const n = o.num("total", 1, 1);
      const s = Math.min(n, o.num("successes", 0, 0));
      const t = o.num("targetPercent", 99, 0, 100) / 100;
      const [lo, hi] = wilson(s, n);
      const verdict =
        lo >= t
          ? "target met with 95% confidence"
          : hi < t
            ? "target missed with 95% confidence"
            : "inconclusive: the interval contains the target; collect more requests";
      const need = t < 1 ? Math.ceil((1.96 ** 2 * t * (1 - t)) / (0.1 * (1 - t)) ** 2) : 0;
      return out(
        table(
          ["Metric", "Value"],
          [
            ["success rate", pct(s / n, 4)],
            ["95% interval (Wilson)", `${pct(lo, 4)} to ${pct(hi, 4)}`],
            ["nines", nines(s / n)],
            ["failures allowed by target", Math.floor(n * (1 - t))],
            ["failures observed", n - s],
            ["verdict", verdict],
            ["requests for a +/-10% relative error margin at the target", need || "n/a"],
          ],
        ) +
          formula(
            "success rate = successes / total",
            "Wilson interval = (p + z^2/2n +/- z*sqrt(p(1-p)/n + z^2/4n^2)) / (1 + z^2/n), z = 1.96",
            "nines = -log10(1 - rate)",
          ),
        "success-rate.md",
        "text/markdown",
        { rate: round((s / n) * 100, 4), verdict },
      );
    }),
  }),

  "api-availability-calculator": defineTool({
    nameKh: "កម្មវិធីគណនា availability API",
    desc: [
      "Computes availability from uptime/downtime, or the combined availability of several components in series (all needed) or in parallel (redundant), with the resulting downtime per year.",
      "គណនា availability ពី uptime/downtime ឬ availability រួមនៃសមាសភាគច្រើនជាស៊េរី (ត្រូវការទាំងអស់) ឬស្របគ្នា (បម្រុង) ជាមួយ downtime ក្នុងមួយឆ្នាំដែលបានមក។",
    ],
    use: [
      "Estimate the availability of an API that depends on several services, or turn an outage log into a percentage.",
      "ប៉ាន់ស្មាន availability របស់ API ដែលពឹងលើសេវាច្រើន ឬបំប្លែងកំណត់ត្រាដាច់ចូលជាភាគរយ។",
    ],
    kind: "calculator",
    options: [
      se(
        "mode",
        ["measured", "series", "parallel"],
        "series",
        "measured: uptime and downtime. series: all components needed. parallel: any one component is enough.",
        "measured៖ uptime និង downtime។ series៖ ត្រូវការសមាសភាគទាំងអស់។ parallel៖ សមាសភាគណាមួយគ្រប់គ្រាន់។",
      ),
      ar(
        "components",
        "99.95\n99.9\n99.99",
        "Component availabilities in percent, one per line (series / parallel modes).",
        "availability សមាសភាគជាភាគរយ មួយក្នុងមួយបន្ទាត់ (mode series / parallel)។",
      ),
      nu("periodHours", 720, 0.001, 1e6, "Observed period in hours (measured mode).", "រយៈពេលដែលបានសង្កេតជាម៉ោង (mode measured)។"),
      nu("downtimeMinutes", 43, 0, 1e9, "Total downtime in minutes (measured mode).", "downtime សរុបជានាទី (mode measured)។"),
    ],
    samples: [
      { input: "", options: {} },
      { input: "", options: { mode: "parallel", components: "99.9\n99.9" } },
    ],
    related: ["api-sla-calculator", "api-success-rate-calculator"],
    run: fromForm((o) => {
      const mode = o.choice("mode", ["measured", "series", "parallel"] as const, "series");
      let a: number;
      let how: string;
      if (mode === "measured") {
        const h = need(o.num("periodHours", 1, 0.001), "periodHours");
        a = Math.max(0, 1 - o.num("downtimeMinutes", 0, 0) / (h * 60));
        how = "availability = (period - downtime) / period";
      } else {
        const comps = lines(str(o, "components")).map((l) => {
          const v = Number(l.replace("%", ""));
          if (!Number.isFinite(v) || v < 0 || v > 100)
            fail("INVALID_INPUT", ["`{l}` is not a percentage between 0 and 100.", "`{l}` មិនមែនជាភាគរយចន្លោះ 0 ដល់ 100 ទេ។"], {
              l: l.slice(0, 20),
            });
          return v / 100;
        });
        if (!comps.length) fail("MISSING_INPUT", ["Add at least one component.", "សូមបន្ថែមសមាសភាគយ៉ាងតិចមួយ។"]);
        a = mode === "series" ? comps.reduce((x, y) => x * y, 1) : 1 - comps.reduce((x, y) => x * (1 - y), 1);
        how = mode === "series" ? "A = A1 * A2 * ... * An" : "A = 1 - (1 - A1) * (1 - A2) * ... * (1 - An)";
      }
      return out(
        table(
          ["Metric", "Value"],
          [
            ["availability", pct(a, 5)],
            ["nines", nines(a)],
            ["downtime per year", fmtDuration((1 - a) * 365 * 86400)],
            ["downtime per month (30 d)", fmtDuration((1 - a) * 30 * 86400)],
          ],
        ) + formula(how, "assumes independent failures; shared dependencies make real availability lower"),
        "availability.md",
        "text/markdown",
        { availability: round(a * 100, 5) },
      );
    }),
  }),

  "api-sla-calculator": defineTool({
    nameKh: "កម្មវិធីគណនា SLA API",
    desc: [
      "Shows the allowed downtime for an SLA target per day, week, month, quarter and year (and the standard 99, 99.9, 99.95, 99.99, 99.999 table), and checks whether a measured outage still fits the budget.",
      "បង្ហាញ downtime ដែលអនុញ្ញាតសម្រាប់គោលដៅ SLA ក្នុងមួយថ្ងៃ សប្តាហ៍ ខែ ត្រីមាស និងឆ្នាំ (និងតារាងស្តង់ដារ 99 99.9 99.95 99.99 99.999) ហើយពិនិត្យថាការដាច់ដែលបានវាស់នៅក្នុងថវិកាឬអត់។",
    ],
    use: [
      "Translate an SLA percentage into minutes everyone understands, or track how much error budget is left.",
      "បកប្រែភាគរយ SLA ទៅជានាទីដែលគ្រប់គ្នាយល់ ឬតាមដានថាសល់ error budget ប៉ុន្មាន។",
    ],
    kind: "calculator",
    options: [
      nu("target", 99.95, 0, 99.9999999, "SLA target in percent.", "គោលដៅ SLA ជាភាគរយ។"),
      nu("outageMinutes", 18, 0, 1e9, "Downtime already used in the period (minutes).", "downtime ដែលបានប្រើរួចក្នុងរយៈពេល (នាទី)។"),
      se(
        "period",
        ["Day", "Week", "Month (30 days)", "Quarter (91.25 days)", "Year (365 days)"],
        "Month (30 days)",
        "Period the used downtime belongs to.",
        "រយៈពេលដែល downtime ដែលបានប្រើជាកម្មសិទ្ធិ។",
      ),
    ],
    samples: [
      { input: "", options: {} },
      { input: "", options: { target: 99.99, outageMinutes: 3, period: "Quarter (91.25 days)" } },
    ],
    related: ["api-availability-calculator", "api-error-rate-calculator"],
    run: fromForm((o) => {
      const t = o.num("target", 99.9, 0, 99.9999999) / 100;
      const std = [99, 99.9, 99.95, 99.99, 99.999];
      const targets = [...new Set([...std, o.num("target", 99.9, 0, 99.9999999)])].sort((a, b) => a - b);
      const grid = table(
        ["SLA", ...PERIODS.map((p) => p[0])],
        targets.map((x) => [
          `${x}%${x === o.num("target", 0) ? " (yours)" : ""}`,
          ...PERIODS.map(([, s]) => fmtDuration(s * (1 - x / 100))),
        ]),
      );
      const period = o.str("period", "Month (30 days)");
      const per = PERIODS.find(([label]) => label === period);
      if (!per) return fail("INVALID_INPUT", ["Choose a supported SLA period.", "ជ្រើសរើសរយៈពេល SLA ដែលគាំទ្រ។"]);
      const budget = per[1] * (1 - t);
      const used = o.num("outageMinutes", 0, 0) * 60;
      return out(
        `${grid}\n\nBudget for ${per[0]} at ${o.num("target", 0)}%: ${fmtDuration(budget)}\nUsed: ${fmtDuration(used)} -> ${used <= budget ? `within budget, ${fmtDuration(budget - used)} left (${pct(1 - used / budget, 1)})` : `BREACHED by ${fmtDuration(used - budget)}`}\n${formula("allowed downtime = period * (1 - SLA / 100)", "SLA contracts define their own measurement window and exclusions: read yours")}`,
        "sla.md",
        "text/markdown",
        { budgetSec: round(budget, 2), breached: used > budget },
      );
    }),
  }),

  "api-timeout-calculator": defineTool({
    nameKh: "កម្មវិធីគណនា timeout API",
    desc: [
      "Derives a timeout from latency: a percentile of pasted samples (or a given p99) plus a safety margin, and a timeout budget across sequential or parallel dependencies with retries, so the caller's deadline is respected.",
      "ទាញ timeout ពី latency៖ percentile នៃគំរូដែលបានបិទភ្ជាប់ (ឬ p99 ដែលបានផ្តល់) បូកគម្លាតសុវត្ថិភាព និងថវិកា timeout លើ dependency តាមលំដាប់ ឬស្របគ្នាជាមួយ retry ដើម្បីគោរពកំណត់ពេលរបស់អ្នកហៅ។",
    ],
    use: [
      "Pick client, gateway and per-hop timeouts that agree with each other.",
      "ជ្រើស timeout របស់ client gateway និងក្នុងមួយ hop ដែលស្របគ្នា។",
    ],
    kind: "calculator",
    options: [
      box("Optional latency samples (ms); empty = use basePercentileMs.", "គំរូ latency ជាជម្រើស (ms)៖ ទទេ = ប្រើ basePercentileMs។", false),
      nu("percentile", 99, 50, 99.99, "Percentile to base the timeout on.", "percentile ដែលជាមូលដ្ឋាននៃ timeout។"),
      nu(
        "basePercentileMs",
        400,
        1,
        3600000,
        "Latency at that percentile when no samples are pasted (ms).",
        "latency នៅ percentile នោះពេលមិនបានបិទភ្ជាប់គំរូ (ms)។",
      ),
      nu("marginPercent", 50, 0, 1000, "Safety margin added on top, in percent.", "គម្លាតសុវត្ថិភាពបន្ថែម ជាភាគរយ។"),
      ar(
        "dependencies",
        "auth: 120\ndb: 250\npayments: 600",
        "Dependencies as `name: p99 ms`, one per line, for the budget.",
        "dependency ជា `name: p99 ms` មួយក្នុងមួយបន្ទាត់ សម្រាប់ថវិកា។",
      ),
      se(
        "calls",
        ["sequential", "parallel"],
        "sequential",
        "sequential: latencies add up. parallel: the slowest dominates.",
        "sequential៖ latency បូកគ្នា។ parallel៖ ដែលយឺតបំផុតគ្របដណ្តប់។",
      ),
      nu("attempts", 2, 1, 20, "Total attempts per call (1 = no retry).", "ចំនួនការព្យាយាមសរុបក្នុងមួយការហៅ (1 = គ្មាន retry)។"),
      nu("backoffMs", 100, 0, 600000, "Delay between attempts (ms).", "ពេលរង់ចាំរវាងការព្យាយាម (ms)។"),
    ],
    samples: [
      { input: "", options: {} },
      { input: SAMPLE_A, options: { percentile: 95, marginPercent: 25, dependencies: "a: 80\nb: 120", calls: "parallel", attempts: 3 } },
    ],
    limits: [
      "Guidance only: a timeout built from past latency cannot protect against new slow paths; set deadlines top-down from what the user will tolerate.",
      "ជាការណែនាំប៉ុណ្ណោះ៖ timeout ដែលបង្កើតពី latency អតីតកាលមិនអាចការពារផ្លូវយឺតថ្មីបានទេ កំណត់ deadline ពីលើចុះក្រោមពីអ្វីដែលអ្នកប្រើអត់ធ្មត់។",
    ],
    related: ["api-retry-configuration-generator", "api-gateway-timeout-generator", "api-latency-analyzer"],
    run: fromBoth((text, o) => {
      const q = o.num("percentile", 99, 50, 99.99);
      const base = text.trim() ? percentile(stats(parseSamples(text)).sorted, q) : o.num("basePercentileMs", 1, 1);
      const margin = o.num("marginPercent", 0, 0) / 100;
      const timeout = Math.ceil(base * (1 + margin));
      const deps = lines(str(o, "dependencies")).map((l) => {
        const m = /^(.+?)\s*:\s*(\d+(?:\.\d+)?)$/.exec(l);
        if (!m)
          fail("INVALID_INPUT", ["Dependency `{l}` must be `name: ms`.", "dependency `{l}` ត្រូវតែជា `name: ms`។"], { l: l.slice(0, 30) });
        return { name: m![1], ms: Number(m![2]) };
      });
      const parallel = o.choice("calls", ["sequential", "parallel"] as const, "sequential") === "parallel";
      const att = o.int("attempts", 1, 1, 20);
      const back = o.num("backoffMs", 0, 0);
      let budget = "";
      if (deps.length) {
        const sum = parallel ? Math.max(...deps.map((d) => d.ms)) : deps.reduce((a, d) => a + d.ms, 0);
        const withMargin = Math.ceil(sum * (1 + margin));
        const worst = att * withMargin + (att - 1) * back;
        budget = `\nDependency budget (${parallel ? "parallel" : "sequential"})\n${table(
          ["Dependency", "p99 ms", "Per-hop timeout (margin applied)"],
          deps.map((d) => [d.name, d.ms, Math.ceil(d.ms * (1 + margin))]),
        )}\n  end-to-end p99 estimate: ${round(sum)} ms -> with margin ${withMargin} ms\n  worst case with ${att} attempt(s): ${att} x ${withMargin} + ${att - 1} x ${back} = ${worst} ms (set the caller's deadline above this)\n`;
      }
      return out(
        `Timeout for p${q}: ${timeout} ms (base ${round(base)} ms + ${round(margin * 100)}% margin)\n${budget}${formula("timeout = percentile * (1 + margin)", "sequential total = sum of hops; parallel total = max of hops", "worst case = attempts * timeout + (attempts - 1) * backoff")}`,
        "timeout.md",
        "text/markdown",
        { timeoutMs: timeout },
      );
    }, false),
  }),

  "api-exponential-backoff-calculator": defineTool({
    nameKh: "កម្មវិធីគណនា exponential backoff API",
    desc: [
      "Computes a retry delay schedule for exponential backoff with none, full, equal or decorrelated jitter (AWS definitions), from a seeded random generator so the same seed always gives the same table, plus the total and worst-case wait.",
      "គណនាតារាងពេលរង់ចាំ retry សម្រាប់ exponential backoff ជាមួយ jitter none full equal ឬ decorrelated (និយមន័យ AWS) ពីអ្នកបង្កើតចៃដន្យដែលមាន seed ដូច្នេះ seed ដូចគ្នាផ្តល់តារាងដូចគ្នា ព្រមទាំងពេលរង់ចាំសរុប និងអាក្រក់បំផុត។",
    ],
    use: [
      "Choose backoff parameters and see how jitter spreads retries before configuring a client.",
      "ជ្រើសប៉ារ៉ាម៉ែត្រ backoff ហើយមើលថា jitter ចែកចាយ retry យ៉ាងណា មុនកំណត់ client។",
    ],
    kind: "calculator",
    options: [
      nu("retries", 6, 1, 50, "Number of retries to list.", "ចំនួន retry ដែលត្រូវរាយ។"),
      nu("baseMs", 100, 1, 3600000, "Base delay in ms.", "ពេលរង់ចាំមូលដ្ឋានគិតជា ms។"),
      nu("factor", 2, 1, 10, "Growth factor per attempt.", "កត្តាកើនឡើងក្នុងមួយការព្យាយាម។"),
      nu("capMs", 10000, 1, 3600000, "Maximum delay in ms.", "ពេលរង់ចាំអតិបរមាគិតជា ms។"),
      se(
        "jitter",
        ["none", "full", "equal", "decorrelated"],
        "full",
        "none: delay = ceiling. full: random(0, ceiling). equal: ceiling/2 + random(0, ceiling/2). decorrelated: min(cap, random(base, previous*3)).",
        "none៖ delay = ceiling។ full៖ random(0, ceiling)។ equal៖ ceiling/2 + random(0, ceiling/2)។ decorrelated៖ min(cap, random(base, previous*3))។",
      ),
      nu(
        "seed",
        42,
        0,
        4294967295,
        "Seed of the random generator (same seed, same table).",
        "seed នៃអ្នកបង្កើតចៃដន្យ (seed ដូចគ្នា តារាងដូចគ្នា)។",
      ),
    ],
    samples: [
      { input: "", options: {} },
      { input: "", options: { retries: 5, baseMs: 500, factor: 3, capMs: 8000, jitter: "decorrelated", seed: 7 } },
    ],
    related: ["api-retry-configuration-generator", "api-timeout-calculator"],
    run: fromForm((o) => {
      const jitter = o.choice("jitter", ["none", "full", "equal", "decorrelated"] as const, "full") as Jitter;
      const rows = backoffSchedule({
        retries: o.int("retries", 6, 1, 50),
        baseMs: o.num("baseMs", 100, 1),
        factor: o.num("factor", 2, 1),
        capMs: o.num("capMs", 10000, 1),
        jitter,
        seed: o.int("seed", 42, 0, 4294967295),
      });
      const total = rows.reduce((a, r) => a + r.delay, 0);
      const worst = rows.reduce((a, r) => a + r.ceiling, 0);
      return out(
        `${table(
          ["Retry", "Ceiling (ms)", "Delay (ms)"],
          rows.map((r) => [r.attempt, round(r.ceiling, 1), round(r.delay, 1)]),
        )}\n\nTotal wait this run: ${fmtMs(total)}\nWorst-case total (no jitter ceiling): ${fmtMs(worst)}\n${formula("ceiling(n) = min(cap, base * factor^(n-1))", "full: delay = random(0, ceiling)   equal: delay = ceiling/2 + random(0, ceiling/2)", "decorrelated: delay = min(cap, random(base, previous_delay * 3))")}`,
        "backoff.md",
        "text/markdown",
        { totalMs: round(total), worstMs: round(worst) },
      );
    }),
  }),

  "api-connection-pool-calculator": defineTool({
    nameKh: "កម្មវិធីគណនា connection pool API",
    desc: [
      "Estimates a connection pool size two ways: Little's Law from request rate and connection hold time, and the HikariCP guideline (cores * 2 + effective spindles), then checks it against the database's connection limit across instances.",
      "ប៉ាន់ស្មានទំហំ connection pool ពីរវិធី៖ Little's Law ពីអត្រាសំណើ និងពេលកាន់ connection និងគោលការណ៍ HikariCP (cores * 2 + effective spindles) បន្ទាប់មកពិនិត្យជាមួយដែនកំណត់ connection របស់មូលដ្ឋានទិន្នន័យលើគ្រប់ instance។",
    ],
    use: [
      "Pick a starting pool size and see whether many instances would exhaust the database.",
      "ជ្រើសទំហំ pool ចាប់ផ្តើម និងមើលថា instance ច្រើនអស់ connection មូលដ្ឋានទិន្នន័យឬអត់។",
    ],
    kind: "calculator",
    options: [
      nu(
        "rps",
        300,
        0,
        1e9,
        "Requests per second per instance that need a connection.",
        "សំណើក្នុងមួយវិនាទីក្នុងមួយ instance ដែលត្រូវការ connection។",
      ),
      nu(
        "holdMs",
        20,
        0.1,
        1e7,
        "Average time a connection is held per request (query time) in ms.",
        "ពេលមធ្យមដែលកាន់ connection ក្នុងមួយសំណើ (ពេល query) គិតជា ms។",
      ),
      nu("cores", 8, 1, 4096, "CPU cores of the database server.", "CPU core របស់ database server។"),
      nu(
        "spindles",
        0,
        0,
        1000,
        "Effective spindles (0 for SSD / fully cached data).",
        "effective spindles (0 សម្រាប់ SSD / ទិន្នន័យ cache ទាំងស្រុង)។",
      ),
      nu("instances", 4, 1, 10000, "Application instances sharing the database.", "instance កម្មវិធីដែលចែករំលែកមូលដ្ឋានទិន្នន័យ។"),
      nu(
        "dbMaxConnections",
        100,
        1,
        1e6,
        "Database max_connections (leave some for admin and migrations).",
        "max_connections របស់មូលដ្ឋានទិន្នន័យ (ទុកខ្លះសម្រាប់ admin និង migration)។",
      ),
    ],
    samples: [
      { input: "", options: {} },
      { input: "", options: { rps: 1200, holdMs: 45, cores: 16, spindles: 1, instances: 10, dbMaxConnections: 200 } },
    ],
    limits: [
      "Guidance, not a guarantee: both formulas are starting points to be validated by load testing; a smaller pool often performs better than a larger one.",
      "ជាការណែនាំ មិនមែនការធានាទេ៖ រូបមន្តទាំងពីរជាចំណុចចាប់ផ្តើមដែលត្រូវផ្ទៀងផ្ទាត់ដោយ load test pool តូចជាងច្រើនតែដំណើរការល្អជាង។",
    ],
    related: ["api-concurrent-request-calculator"],
    run: fromForm((o) => {
      const little = Math.ceil(o.num("rps", 0, 0) * (o.num("holdMs", 1, 0.1) / 1000));
      const hikari = o.int("cores", 1, 1) * 2 + o.int("spindles", 0, 0);
      const pool = Math.max(1, Math.min(Math.max(little, 1), Math.max(hikari * 2, 1)));
      const inst = o.int("instances", 1, 1);
      const total = pool * inst;
      const max = o.int("dbMaxConnections", 1, 1);
      return out(
        table(
          ["Estimate", "Value"],
          [
            ["Little's Law (rps * hold time)", little],
            ["HikariCP guideline (cores * 2 + spindles)", hikari],
            ["suggested pool per instance (Little's value, capped at 2x guideline)", pool],
            ["connections across all instances", total],
            ["database limit", max],
            [
              "check",
              total <= max * 0.9
                ? `OK (${pct(total / max, 0)} of max_connections)`
                : `TOO MANY: lower the pool, add a pooler such as PgBouncer, or raise max_connections`,
            ],
          ],
        ) +
          formula(
            "pool ~= rps * hold time (seconds)   [Little's Law: L = lambda * W]",
            "HikariCP guideline: connections = (core_count * 2) + effective_spindle_count",
            "total = pool * instances, keep below ~90% of max_connections",
          ),
        "connection-pool.md",
        "text/markdown",
        { pool, total },
      );
    }),
  }),

  "api-rate-limit-capacity-calculator": defineTool({
    nameKh: "កម្មវិធីគណនាសមត្ថភាព rate limit API",
    desc: [
      "Works out what a rate limit means in practice: requests per window, per client share, token-bucket refill and burst, how long a burst drains, and the fraction of requests rejected (429) for a given offered load.",
      "គណនាអត្ថន័យជាក់ស្តែងនៃ rate limit៖ សំណើក្នុងមួយ window ចំណែកក្នុងមួយ client refill និង burst របស់ token-bucket រយៈពេលបង្ហូរ burst និងប្រភាគសំណើដែលត្រូវបដិសេធ (429) សម្រាប់បន្ទុកដែលផ្តល់។",
    ],
    use: [
      "Pick a limit that fits your clients, or predict how many requests a limit will reject.",
      "ជ្រើស limit ដែលសមនឹង client ឬទស្សន៍ទាយថា limit នឹងបដិសេធសំណើប៉ុន្មាន។",
    ],
    kind: "calculator",
    options: [
      nu("limit", 100, 1, 1e12, "Requests allowed per window.", "សំណើដែលអនុញ្ញាតក្នុងមួយ window។"),
      nu("windowSec", 60, 1, 86400, "Window length in seconds.", "ប្រវែង window គិតជាវិនាទី។"),
      nu("burst", 20, 0, 1e9, "Extra burst capacity of the token bucket (tokens).", "សមត្ថភាព burst បន្ថែមរបស់ token bucket (token)។"),
      nu(
        "clients",
        25,
        1,
        1e9,
        "Number of clients sharing a global limit (1 = per-client limit).",
        "ចំនួន client ដែលចែករំលែក limit សកល (1 = limit ក្នុងមួយ client)។",
      ),
      nu("offeredRps", 3, 0, 1e9, "Offered load per client in requests per second.", "បន្ទុកផ្តល់ក្នុងមួយ client គិតជាសំណើក្នុងមួយវិនាទី។"),
    ],
    samples: [
      { input: "", options: {} },
      { input: "", options: { limit: 1000, windowSec: 1, burst: 200, clients: 1, offeredRps: 1500 } },
    ],
    related: ["api-gateway-rate-limit-generator", "api-requests-per-second-calculator"],
    run: fromForm((o) => {
      const limit = o.num("limit", 1, 1);
      const w = o.num("windowSec", 1, 1);
      const burst = o.num("burst", 0, 0);
      const clients = o.int("clients", 1, 1);
      const offered = o.num("offeredRps", 0, 0) * clients;
      const refill = limit / w;
      const over = offered - refill;
      const reject = offered > 0 ? Math.max(0, over) / offered : 0;
      const drain = over > 0 ? burst / over : Infinity;
      return out(
        table(
          ["Metric", "Value"],
          [
            ["sustained rate (refill)", `${round(refill, 3)} req/s`],
            ["per client when shared", `${round(refill / clients, 3)} req/s`],
            ["bucket capacity", limit + burst],
            ["total offered", `${round(offered, 3)} req/s`],
            ["rejected (429) at steady state", pct(reject, 2)],
            ["burst lasts", Number.isFinite(drain) ? `${round(drain, 2)} s` : "never exhausted"],
            ["Retry-After hint", `${Math.ceil(1 / refill)} s per token`],
          ],
        ) +
          formula(
            "refill rate = limit / window",
            "rejected fraction = max(0, offered - refill) / offered",
            "burst drain time = burst / (offered - refill)",
          ),
        "rate-limit-capacity.md",
        "text/markdown",
        { refillRps: round(refill, 3), rejectPct: round(reject * 100, 2) },
      );
    }),
  }),

  "api-bandwidth-calculator": defineTool({
    nameKh: "កម្មវិធីគណនា bandwidth API",
    desc: [
      "Estimates bandwidth and monthly transfer from request rate and payload sizes, including protocol overhead you specify, in Mbit/s and GB per month.",
      "ប៉ាន់ស្មាន bandwidth និងការផ្ទេរប្រចាំខែពីអត្រាសំណើ និងទំហំ payload រួមទាំងបន្ទុក protocol ដែលអ្នកបញ្ជាក់ ជា Mbit/s និង GB ក្នុងមួយខែ។",
    ],
    use: ["Size a network link or estimate egress cost drivers for an API.", "កំណត់ទំហំតំណបណ្ដាញ ឬប៉ាន់ស្មានកត្តាតម្លៃ egress របស់ API។"],
    kind: "calculator",
    options: [
      nu("rps", 200, 0, 1e9, "Average requests per second.", "សំណើមធ្យមក្នុងមួយវិនាទី។"),
      nu("requestBytes", 600, 0, 1e9, "Average request size (bytes, body only).", "ទំហំសំណើមធ្យម (បៃ body តែប៉ុណ្ណោះ)។"),
      nu("responseBytes", 8000, 0, 1e9, "Average response size (bytes, body only).", "ទំហំការឆ្លើយតបមធ្យម (បៃ body តែប៉ុណ្ណោះ)។"),
      nu("headerBytes", 700, 0, 1e6, "Average HTTP header bytes per message.", "បៃ header HTTP មធ្យមក្នុងមួយសារ។"),
      nu(
        "overheadPercent",
        5,
        0,
        200,
        "Extra percent for TLS and TCP/IP framing (your estimate).",
        "ភាគរយបន្ថែមសម្រាប់ TLS និង TCP/IP framing (ការប៉ាន់ស្មានរបស់អ្នក)។",
      ),
      nu(
        "compression",
        0,
        0,
        95,
        "Response size reduction by compression in percent (0 = none).",
        "ការកាត់បន្ថយទំហំការឆ្លើយតបដោយការបង្ហាប់ជាភាគរយ (0 = គ្មាន)។",
      ),
    ],
    samples: [
      { input: "", options: {} },
      { input: "", options: { rps: 1500, responseBytes: 40000, compression: 70, overheadPercent: 8 } },
    ],
    related: ["api-throughput-calculator", "api-compression-ratio-calculator"],
    run: fromForm((o) => {
      const oh = 1 + o.num("overheadPercent", 0, 0) / 100;
      const rps = o.num("rps", 0, 0);
      const inB = (o.num("requestBytes", 0, 0) + o.num("headerBytes", 0, 0)) * oh;
      const outB = (o.num("responseBytes", 0, 0) * (1 - o.num("compression", 0, 0, 95) / 100) + o.num("headerBytes", 0, 0)) * oh;
      const mbps = (b: number): number => round((b * rps * 8) / 1e6, 3);
      const gb = (b: number): number => round((b * rps * 2592000) / 1e9, 1);
      return out(
        table(
          ["Direction", "Per request", "Mbit/s", "GB per 30 days"],
          [
            ["inbound (requests)", fmtBytes(Math.round(inB)), mbps(inB), gb(inB)],
            ["outbound (responses)", fmtBytes(Math.round(outB)), mbps(outB), gb(outB)],
          ],
        ) +
          formula(
            "Mbit/s = (message bytes * (1 + overhead)) * rps * 8 / 1,000,000",
            "GB / 30 days = bytes per second * 2,592,000 / 1e9 (decimal GB)",
            "averages hide peaks: size links for the peak rate",
          ),
        "bandwidth.md",
        "text/markdown",
        { outboundMbps: mbps(outB), inboundMbps: mbps(inB) },
      );
    }),
  }),

  "api-response-size-analyzer": defineTool({
    nameKh: "កម្មវិធីវិភាគទំហំការឆ្លើយតប API",
    desc: [
      "Breaks a JSON response down by size: bytes per top-level field and per array element, the biggest values, how much is whitespace and repeated key names, and gzip size, with concrete suggestions to shrink it.",
      "បែងចែក response JSON តាមទំហំ៖ បៃក្នុងមួយវាលកម្រិតកំពូល និងក្នុងមួយធាតុ array តម្លៃធំបំផុត ចំណែកដែលជាចន្លោះ និងឈ្មោះ key ដដែលៗ និងទំហំ gzip ជាមួយការណែនាំជាក់ស្តែងដើម្បីកាត់បន្ថយ។",
    ],
    use: [
      "Find what makes a response heavy before adding pagination, field selection or compression.",
      "រកអ្វីដែលធ្វើឲ្យ response ធ្ងន់ មុនបន្ថែម pagination ការជ្រើសវាល ឬការបង្ហាប់។",
    ],
    kind: "analyzer",
    sensitive: true,
    options: [
      box("The JSON response.", "response JSON។"),
      nu("top", 8, 1, 50, "How many of the biggest fields / values to list.", "ចំនួនវាល / តម្លៃធំបំផុតដែលត្រូវរាយ។"),
    ],
    samples: [
      {
        input: JSON.stringify(
          {
            total: 3,
            items: Array.from({ length: 3 }, (_, i) => ({ id: i, title: `Item ${i}`, description: "x".repeat(400), tags: ["a", "b"] })),
          },
          null,
          2,
        ),
        options: {},
      },
      {
        input: JSON.stringify(
          Array.from({ length: 40 }, (_, i) => ({ userIdentifier: i, emailAddress: `u${i}@example.com`, active: true })),
        ),
        options: { top: 3 },
      },
    ],
    related: ["api-payload-size-calculator", "api-compression-ratio-calculator"],
    ui: { inputLanguage: "json", outputLanguage: "markdown" },
    run: fromText((text, o) => {
      const v = parseDoc(text, "response");
      const sz = sizesOf(text);
      const min = utf8Length(JSON.stringify(v));
      const top = o.int("top", 8, 1, 50);
      let parts = "";
      if (isObj(v))
        parts = table(
          ["Top-level field", "Bytes", "Share"],
          Object.keys(v)
            .map((k) => [k, utf8Length(JSON.stringify(v[k]) ?? "")] as [string, number])
            .sort((a, b) => b[1] - a[1])
            .slice(0, top)
            .map(([k, n]) => [k, n, pct(n / min, 1)]),
        );
      else if (Array.isArray(v)) parts = `Array of ${v.length} element(s), average ${round(min / Math.max(1, v.length), 1)} bytes each`;
      const keyBytes = new Map<string, number>();
      const walk = (x: unknown, d = 0): void => {
        if (d > 100) return;
        if (Array.isArray(x)) x.forEach((y) => walk(y, d + 1));
        else if (isObj(x))
          for (const k of Object.keys(x)) {
            keyBytes.set(k, (keyBytes.get(k) ?? 0) + utf8Length(k) + 3);
            walk(x[k], d + 1);
          }
      };
      walk(v);
      const keyTotal = [...keyBytes.values()].reduce((a, b) => a + b, 0);
      const keys = [...keyBytes.entries()].sort((a, b) => b[1] - a[1]).slice(0, top);
      const tips: string[] = [];
      if (sz.minified !== null && sz.utf8 > sz.minified * 1.05)
        tips.push(`Minify: whitespace is ${fmtBytes(sz.utf8 - min)} (${pct(1 - min / sz.utf8, 1)}).`);
      if (keyTotal / min > 0.3)
        tips.push(`Key names are ${pct(keyTotal / min, 0)} of the payload: shorter names or arrays of arrays help, but weigh readability.`);
      if (sz.gzip < min * 0.5)
        tips.push(`gzip reduces it to ${fmtBytes(sz.gzip)} (${pct(sz.gzip / min, 0)}): enable Content-Encoding: gzip.`);
      if (Array.isArray(v) ? v.length > 100 : isObj(v) && Object.values(v).some((x) => Array.isArray(x) && x.length > 100))
        tips.push("Large arrays: add pagination or field selection (fields=) instead of sending everything.");
      return out(
        `${table(
          ["Measure", "Bytes"],
          [
            ["as pasted (UTF-8)", sz.utf8],
            ["minified", min],
            ["gzip (level 6)", sz.gzip],
            ["Base64 of minified", 4 * Math.ceil(min / 3)],
          ],
        )}\n\n${parts}\n\nKey names repeated most (bytes spent on names)\n${table(["Key", "Bytes"], keys)}\n\nSuggestions\n${tips.length ? tips.map((t) => `- ${t}`).join("\n") : "- Nothing stands out."}\n`,
        "response-size.md",
        "text/markdown",
        { minified: min, gzip: sz.gzip },
      );
    }),
  }),

  "api-compression-ratio-calculator": defineTool({
    nameKh: "កម្មវិធីគណនាអត្រាបង្ហាប់ API",
    desc: [
      "Compresses your text with gzip (levels 1, 6, 9) and raw deflate in the browser and reports sizes, compression ratio and space saved; or computes the ratio from two byte counts you already have.",
      "បង្ហាប់អត្ថបទរបស់អ្នកដោយ gzip (កម្រិត 1 6 9) និង raw deflate ក្នុងកម្មវិធីរុករក ហើយរាយការណ៍ទំហំ អត្រាបង្ហាប់ និងកន្លែងដែលសន្សំ ឬគណនាអត្រាពីចំនួនបៃពីរដែលអ្នកមានរួចហើយ។",
    ],
    use: ["Decide whether compression is worth enabling for a payload type.", "សម្រេចថាតើគួរបើកការបង្ហាប់សម្រាប់ប្រភេទ payload ឬអត់។"],
    kind: "calculator",
    sensitive: true,
    options: [
      box("Text to compress (leave empty to use the byte counts).", "អត្ថបទដែលត្រូវបង្ហាប់ (ទុកទទេដើម្បីប្រើចំនួនបៃ)។", false),
      nu("originalBytes", 120000, 1, 1e12, "Original size in bytes (used when the text is empty).", "ទំហំដើមជាបៃ (ប្រើពេលអត្ថបទទទេ)។"),
      nu("compressedBytes", 18000, 1, 1e12, "Compressed size in bytes (used when the text is empty).", "ទំហំបង្ហាប់ជាបៃ (ប្រើពេលអត្ថបទទទេ)។"),
    ],
    samples: [
      { input: JSON.stringify(Array.from({ length: 100 }, (_, i) => ({ id: i, name: `user ${i}`, active: true }))), options: {} },
      { input: "", options: { originalBytes: 500000, compressedBytes: 61000 } },
    ],
    limits: [
      "Brotli and zstd are not available in the browser engine, so they are not measured; typically Brotli is 15-25% smaller than gzip on text.",
      "Brotli និង zstd មិនមានក្នុងម៉ាស៊ីនកម្មវិធីរុករកទេ ដូច្នេះមិនបានវាស់។ ជាទូទៅ Brotli តូចជាង gzip 15-25% លើអត្ថបទ។",
    ],
    related: ["api-payload-size-calculator", "api-bandwidth-calculator"],
    run: fromBoth((text, o) => {
      const rows: (string | number)[][] = [];
      const add = (name: string, orig: number, comp: number): void =>
        void rows.push([name, orig, comp, `${round(orig / Math.max(1, comp), 2)}:1`, pct(1 - comp / orig, 1)]);
      if (text) {
        const b = new TextEncoder().encode(text);
        for (const level of [1, 6, 9] as const) add(`gzip level ${level}`, b.length, pako.gzip(b, { level }).length);
        add("deflate raw (level 6)", b.length, pako.deflateRaw(b, { level: 6 }).length);
      } else add("given sizes", o.num("originalBytes", 1, 1), o.num("compressedBytes", 1, 1));
      return out(
        table(["Method", "Original", "Compressed", "Ratio", "Saved"], rows) +
          formula(
            "ratio = original / compressed",
            "saved = 1 - compressed / original",
            "gzip adds an 18-byte header/trailer; tiny payloads (< ~150 bytes) may grow",
          ),
        "compression.md",
        "text/markdown",
        { savedPct: rows[0][4] as string },
      );
    }, false),
  }),

  "api-performance-comparison": defineTool({
    nameKh: "ការប្រៀបធៀបដំណើរការ API",
    desc: [
      "Compares two sets of latency samples (baseline vs candidate): mean, p50, p90, p95, p99 and max with absolute and percent change, a Welch t statistic, and a regression verdict against your threshold.",
      "ប្រៀបធៀបសំណុំគំរូ latency ពីរ (មូលដ្ឋាន ទល់នឹងបេក្ខជន)៖ mean p50 p90 p95 p99 និង max ជាមួយការផ្លាស់ប្តូរដាច់ខាត និងភាគរយ ស្ថិតិ Welch t និងសេចក្តីសម្រេច regression តាមកម្រិតរបស់អ្នក។",
    ],
    use: [
      "Check a deployment or config change for a latency regression using two test runs.",
      "ពិនិត្យការ deploy ឬការកែ config សម្រាប់ regression latency ដោយប្រើការសាកល្បងពីរ។",
    ],
    kind: "comparison",
    options: [
      box("Baseline samples (ms), one per line.", "គំរូមូលដ្ឋាន (ms) មួយក្នុងមួយបន្ទាត់។"),
      ar("other", "", "Candidate samples (ms), one per line.", "គំរូបេក្ខជន (ms) មួយក្នុងមួយបន្ទាត់។"),
      UNIT,
      METHOD,
      nu(
        "thresholdPercent",
        10,
        0,
        1000,
        "A p95 increase above this percent counts as a regression.",
        "ការកើនឡើង p95 លើសភាគរយនេះរាប់ជា regression។",
      ),
    ],
    samples: [
      { input: SAMPLE_A, options: { other: SAMPLE_B } },
      {
        input: "50\n52\n49\n51\n50\n53\n48\n50",
        options: { other: "40\n41\n39\n42\n40\n38\n41\n40", thresholdPercent: 5, method: "linear" },
      },
    ],
    limits: [
      "The t statistic assumes roughly independent samples and uses a normal approximation for significance (|t| > 1.96 is about 95%); latency is skewed, so treat it as a hint and rely on percentiles and repeated runs.",
      "ស្ថិតិ t សន្មត់ថាគំរូឯករាជ្យ ហើយប្រើការប៉ាន់ស្មានធម្មតាសម្រាប់នីតិភាព (|t| > 1.96 ប្រហែល 95%)។ latency មានភាពលំអៀង ដូច្នេះចាត់ទុកជាតម្រុយ ហើយពឹងលើ percentile និងការដំណើរការម្តងហើយម្តងទៀត។",
    ],
    related: ["api-latency-analyzer", "api-performance-report-generator"],
    run: fromBoth((text, o) => {
      const m = o.choice("method", ["nearest-rank", "linear"] as const, "nearest-rank") as PctMethod;
      const a = stats(sampleOf(text, o), m);
      const b = stats(
        sampleOf(
          str(o, "other") || fail("MISSING_OPTION", ["Provide candidate samples in the other option.", "សូមផ្តល់គំរូបេក្ខជនក្នុងជម្រើស other។"]),
          o,
        ),
        m,
      );
      const metric = (n: string, x: number, y: number): (string | number)[] => [
        n,
        round(x, 2),
        round(y, 2),
        round(y - x, 2),
        x ? `${round(((y - x) / x) * 100, 1)}%` : "n/a",
      ];
      const rows = [
        metric("mean", a.mean, b.mean),
        metric("p50", a.p.p50, b.p.p50),
        metric("p90", a.p.p90, b.p.p90),
        metric("p95", a.p.p95, b.p.p95),
        metric("p99", a.p.p99, b.p.p99),
        metric("max", a.max, b.max),
      ];
      const t = (b.mean - a.mean) / Math.sqrt(a.stddev ** 2 / a.n + b.stddev ** 2 / b.n || 1e-12);
      const change = a.p.p95 ? ((b.p.p95 - a.p.p95) / a.p.p95) * 100 : 0;
      const thr = o.num("thresholdPercent", 10, 0);
      const verdict =
        change > thr
          ? `REGRESSION: p95 up ${round(change, 1)}% (threshold ${thr}%)`
          : change < -thr
            ? `IMPROVEMENT: p95 down ${round(-change, 1)}%`
            : `no significant change in p95 (${round(change, 1)}%, threshold ${thr}%)`;
      return out(
        `${table(["Metric (ms)", "Baseline", "Candidate", "Delta", "Change"], rows)}\n\nSamples: ${a.n} vs ${b.n}\nWelch t (mean): ${round(t, 2)} (${Math.abs(t) > 1.96 ? "likely a real difference in the mean" : "within noise"})\nVerdict: ${verdict}\n${formula("t = (mean2 - mean1) / sqrt(s1^2/n1 + s2^2/n2)")}`,
        "performance-comparison.md",
        "text/markdown",
        { p95ChangePct: round(change, 1), regression: change > thr },
      );
    }),
  }),

  "api-performance-report-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើតរបាយការណ៍ដំណើរការ API",
    desc: [
      "Turns raw results (`endpoint,ms[,status]` CSV rows or a JSON array) into a Markdown or HTML performance report: per-endpoint count, error rate, mean, p50, p95, p99, max, and a pass/fail column against your p95 and error-rate objectives.",
      "បំប្លែងលទ្ធផលឆៅ (ជួរ CSV `endpoint,ms[,status]` ឬ JSON array) ទៅជារបាយការណ៍ដំណើរការ Markdown ឬ HTML៖ ចំនួន អត្រាកំហុស mean p50 p95 p99 max ក្នុងមួយ endpoint និងជួរ pass/fail តាមគោលដៅ p95 និងអត្រាកំហុសរបស់អ្នក។",
    ],
    use: [
      "Hand a load-test or monitoring export to a team as a readable summary.",
      "ប្រគល់លទ្ធផល load-test ឬ monitoring ទៅក្រុមជាសេចក្តីសង្ខេបដែលអាចអានបាន។",
    ],
    kind: "generator",
    options: [
      box(
        "Rows `endpoint,ms[,status]` (CSV) or a JSON array of {endpoint, ms, status}.",
        "ជួរ `endpoint,ms[,status]` (CSV) ឬ JSON array នៃ {endpoint, ms, status}។",
      ),
      tx("title", "API performance report", "Report title.", "ចំណងជើងរបាយការណ៍។"),
      nu("p95TargetMs", 500, 1, 3600000, "p95 objective in ms.", "គោលដៅ p95 គិតជា ms។"),
      nu(
        "errorTargetPercent",
        1,
        0,
        100,
        "Error-rate objective in percent (status >= 500 or missing).",
        "គោលដៅអត្រាកំហុសជាភាគរយ (status >= 500 ឬខ្វះ)។",
      ),
      se(
        "format",
        ["markdown", "html"],
        "markdown",
        "Report format (HTML is escaped and self-contained).",
        "ទម្រង់របាយការណ៍ (HTML ត្រូវបាន escape និងឯករាជ្យ)។",
      ),
    ],
    samples: [
      {
        input:
          "GET /users,120,200\nGET /users,95,200\nGET /users,480,200\nPOST /orders,300,201\nPOST /orders,1250,500\nPOST /orders,310,201",
        options: {},
      },
      {
        input: '[{"endpoint":"/a","ms":40,"status":200},{"endpoint":"/a","ms":60,"status":200},{"endpoint":"/b","ms":900,"status":503}]',
        options: { format: "html", title: "Nightly <run>", p95TargetMs: 200 },
      },
    ],
    related: ["api-latency-analyzer", "api-performance-comparison"],
    ui: { inputLanguage: "csv", outputLanguage: "markdown" },
    run: fromText((text, o) => {
      type R = { e: string; ms: number; st: number | null };
      const rows: R[] = [];
      const t = text.trim();
      if (t.startsWith("[")) {
        const arr = parseDoc(t, "results");
        if (!Array.isArray(arr)) fail("INVALID_INPUT", ["Expected a JSON array.", "រំពឹងអារេ JSON។"]);
        for (const x of arr as unknown[])
          if (isObj(x) && typeof x.ms === "number")
            rows.push({ e: String(x.endpoint ?? "(all)"), ms: x.ms, st: typeof x.status === "number" ? x.status : null });
      } else
        for (const l of lines(t)) {
          const p = l.split(",").map((s) => s.trim());
          const ms = Number(p[1]);
          if (p.length < 2 || !Number.isFinite(ms)) {
            if (rows.length === 0 && /ms|endpoint/i.test(l)) continue;
            fail("INVALID_INPUT", ["Row `{l}` must be endpoint,ms[,status].", "ជួរ `{l}` ត្រូវតែជា endpoint,ms[,status]។"], {
              l: l.slice(0, 40),
            });
          }
          rows.push({ e: p[0], ms, st: p[2] ? Number(p[2]) : null });
        }
      if (!rows.length) fail("MISSING_INPUT", ["No result rows found.", "រកមិនឃើញជួរលទ្ធផលទេ។"]);
      const groups = new Map<string, R[]>();
      for (const r of rows) (groups.get(r.e) ?? groups.set(r.e, []).get(r.e)!).push(r);
      const p95t = o.num("p95TargetMs", 500, 1);
      const et = o.num("errorTargetPercent", 1, 0, 100) / 100;
      const body = [...groups.entries()].map(([e, g]) => {
        const s = stats(g.map((x) => x.ms));
        const errs = g.filter((x) => x.st !== null && x.st >= 500).length;
        const ok = s.p.p95 <= p95t && errs / g.length <= et;
        return [
          e,
          g.length,
          pct(errs / g.length, 1),
          round(s.mean, 1),
          round(s.p.p50, 1),
          round(s.p.p95, 1),
          round(s.p.p99, 1),
          round(s.max, 1),
          ok ? "PASS" : "FAIL",
        ];
      });
      const head = ["Endpoint", "Requests", "Errors", "Mean ms", "p50", "p95", "p99", "Max", "Objectives"];
      const title = o.str("title", "API performance report", false, null, 200) ?? "API performance report";
      const fails = body.filter((b) => b[8] === "FAIL").length;
      if (o.choice("format", ["markdown", "html"] as const, "markdown") === "html") {
        const e = (s: unknown): string =>
          String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
        const html = `<!doctype html>\n<meta charset="utf-8"><title>${e(title)}</title>\n<h1>${e(title)}</h1>\n<p>${rows.length} requests, ${groups.size} endpoint(s). Objectives: p95 &le; ${p95t} ms, server errors &le; ${e(pct(et, 2))}.</p>\n<table border="1" cellpadding="4">\n<tr>${head.map((h) => `<th>${e(h)}</th>`).join("")}</tr>\n${body.map((r) => `<tr>${r.map((c) => `<td>${e(c)}</td>`).join("")}</tr>`).join("\n")}\n</table>\n`;
        return out(html, "performance-report.html", "text/html", { endpoints: groups.size, failing: fails });
      }
      return out(
        `# ${title}\n\n${rows.length} requests across ${groups.size} endpoint(s). Objectives: p95 <= ${p95t} ms, server errors (status >= 500) <= ${pct(et, 2)}.\n\n${table(head, body)}\n\nResult: ${fails ? `${fails} endpoint(s) miss an objective` : "all endpoints meet the objectives"}.\n`,
        "performance-report.md",
        "text/markdown",
        { endpoints: groups.size, failing: fails },
      );
    }),
  }),
};

export const PERF_TOOLS: ApiToolMap = { ...PERF_CALC_TOOLS, ...PERF_CONFIG_ALL, ...PERF_LOAD_TOOLS };
