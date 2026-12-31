/* Sequential and business ID family: template engine, dates, period resets, W3C trace rules, Message-ID, hostile input. */
import { describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import { withDeterministicEnv, withEnv } from "../core/env";
import { parseDate, parseTemplate } from "../core/templates";
import { toEngine } from "../core/spec";
import { businessTools } from "../tools/business";

const run = async (slug: string, options: Record<string, unknown> = {}): Promise<TextOut> =>
  (await toEngine(businessTools[slug])({ options, text: "" })) as TextOut;
const lines = (r: TextOut) => r.text.trimEnd().split("\n");
const code = (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e: { code?: string }) => e.code ?? "other",
  );
const tpl = (template: string, extra: Record<string, unknown> = {}) => run("custom-sequence-generator", { template, ...extra });

describe("business family", () => {
  it("has 33 tools that all run with their default options", async () => {
    expect(Object.keys(businessTools)).toHaveLength(33);
    for (const slug of Object.keys(businessTools)) {
      const r = await withDeterministicEnv(() => run(slug, {}));
      expect(r.text.length, slug).toBeGreaterThan(0);
      expect(r.text, slug).not.toMatch(/[\x00-\x09\x0b-\x1f]/);
    }
  });
  it("every limit text is honest about what the numbers are", () => {
    for (const [slug, t] of Object.entries(businessTools)) {
      expect(t.limit[0], slug).toMatch(/candidate|not guaranteed unique|issued|must be|not a|tracer/i);
      if (!["trace-id-generator", "span-id-generator", "session-id-generator", "message-id-generator"].includes(slug))
        expect(t.limit[0], slug).toMatch(/not issued numbers|candidates|coordinate/i);
    }
    expect(businessTools["session-id-generator"].limit[0]).toMatch(/issued, stored and expired by the server/);
  });
});

describe("template parsing", () => {
  it("parses tokens, escaped braces and widths", () => {
    expect(parseTemplate("A{{{SEQ:4}}}").map((t) => t.t)).toEqual(["lit", "seq", "lit"]);
    expect(parseTemplate("{RAND:5:hex}")[0]).toMatchObject({ t: "rand", n: 5 });
    expect(parseTemplate("{SEQ}")[0]).toEqual({ t: "seq", width: null });
  });
  it("rejects unknown tokens, bad widths, stray braces and control characters", () => {
    for (const bad of [
      "",
      "{FOO}",
      "{SEQ:0}",
      "{SEQ:21}",
      "{SEQ:x}",
      "{SEQ:1:2}",
      "{RAND}",
      "{RAND:0}",
      "{RAND:65}",
      "{RAND:4:bogus}",
      "{YYYY:2}",
      "}",
      "{",
      "{YYYY",
      "{{}",
      "a}b",
      "{ YYYY }",
      "{yyyy}",
      "x".repeat(301),
      "{SEQ}".repeat(61),
      "a\nb",
      "a\u0000",
      "\ud800",
      `{${"A".repeat(40)}}`,
    ])
      expect(() => parseTemplate(bad), JSON.stringify(bad).slice(0, 40)).toThrow();
  });
  it("never expands tokens that appear in prefix, suffix or lastId", async () => {
    const r = await run("sequential-number-generator", { count: 2, prefix: "{SEQ}-{RAND:9}-", suffix: "{YYYY}" });
    expect(lines(r)).toEqual(["{SEQ}-{RAND:9}-0001{YYYY}", "{SEQ}-{RAND:9}-0002{YYYY}"]);
    expect(lines(await run("incremental-id-generator", { lastId: "{YYYY}-9", count: 1 }))).toEqual(["{YYYY}-10"]);
  });
  it("refuses control characters in prefix and suffix", async () => {
    expect(await code(run("sequential-number-generator", { prefix: "a\nb" }))).toBe("INVALID_CHARACTER");
    expect(await code(run("sequential-number-generator", { suffix: "\u0000" }))).toBe("INVALID_CHARACTER");
  });
});

describe("dates", () => {
  it("renders every date token for a fixed instant", async () => {
    const r = await tpl("{YYYY}-{MM}-{DD} {HH}:{mm}:{ss}.{SSS} Q{Q} W{WW} D{DOY} {MMM} {YY} {TS} {TSMS}", {
      count: 1,
      date: "2026-03-15T09:30:15.250Z",
    });
    expect(lines(r)).toEqual(["2026-03-15 09:30:15.250 Q1 W11 D074 MAR 26 1773567015 1773567015250"]);
  });
  it("uses the injected clock when no date is given", async () => {
    const r = await withEnv({ now: () => Date.UTC(2030, 11, 31, 23, 59, 59, 999) }, () =>
      tpl("{YYYY}{MM}{DD}{HH}{mm}{ss}{SSS}", { count: 1 }),
    );
    expect(lines(r)).toEqual(["20301231235959999"]);
  });
  it("applies the UTC offset to tokens, and to date-only values as local midnight", async () => {
    expect(lines(await tpl("{DD}/{HH}", { date: "2026-03-15T23:30:00Z", utcOffset: 420, count: 1 }))).toEqual(["16/06"]);
    expect(lines(await tpl("{DD} {TS}", { date: "2026-03-15", utcOffset: 420, count: 1 }))).toEqual(["15 1773507600"]);
    expect(lines(await tpl("{DD} {HH}", { date: "2026-03-15T10:00:00+07:00", utcOffset: 0, count: 1 }))).toEqual(["15 03"]);
  });
  it("computes ISO weeks across year ends", async () => {
    const wk = async (d: string) => lines(await tpl("{YYYY}-W{WW}", { date: d, count: 1 }))[0];
    expect(await wk("2026-01-01")).toBe("2026-W01");
    expect(await wk("2021-01-03")).toBe("2021-W53");
    expect(await wk("2024-12-30")).toBe("2024-W01");
  });
  it("rejects impossible or hostile dates", async () => {
    for (const bad of [
      "2026-02-30",
      "2026-13-01",
      "abc",
      "1969-12-31",
      "2026-03-15T25:00:00Z",
      "2026-03-15T10:61:00Z",
      "2026-3-5",
      "2026-03-15; DROP",
      "2026-03-15T10:00:00Z".repeat(3),
      "0000-01-01",
    ])
      expect(await code(tpl("{YYYY}", { date: bad })), bad).toBe("INVALID_DATE");
    expect(parseDate("2024-02-29", 0)).toBe(Date.UTC(2024, 1, 29));
    expect(await code(tpl("{YYYY}", { date: "2025-02-29" }))).toBe("INVALID_DATE");
  });
});

describe("sequences and periods", () => {
  it("counts with start, step and padding", async () => {
    expect(lines(await run("sequential-number-generator", { count: 3, startAt: 7, step: 5, padding: 3 }))).toEqual(["007", "012", "017"]);
    expect(lines(await tpl("{SEQ}", { count: 2, startAt: 9, padding: 3 }))).toEqual(["009", "010"]);
    expect(lines(await tpl("{SEQ:2}/{SEQ:5}", { count: 1, startAt: 123 }))).toEqual(["123/00123"]);
  });
  it("restarts the counter each month and rolls over the year", async () => {
    const r = await run("monthly-sequence-generator", { count: 2, periods: 3, date: "2026-11-15" });
    expect(lines(r)).toEqual(["202611-0001", "202611-0002", "202612-0001", "202612-0002", "202701-0001", "202701-0002"]);
  });
  it("restarts the counter each day across a month end and a leap day", async () => {
    expect(lines(await run("daily-sequence-generator", { count: 1, periods: 3, date: "2028-02-28" }))).toEqual([
      "20280228-0001",
      "20280229-0001",
      "20280301-0001",
    ]);
  });
  it("restarts the counter each year with a custom start", async () => {
    expect(lines(await run("year-based-id-generator", { count: 2, periods: 2, startAt: 10, date: "2026-12-31" }))).toEqual([
      "2026-00010",
      "2026-00011",
      "2027-00010",
      "2027-00011",
    ]);
  });
  it("custom sequences honour the reset option", async () => {
    expect(lines(await tpl("{MM}-{SEQ:2}", { count: 2, reset: "month", periods: 2, date: "2026-01-31" }))).toEqual([
      "01-01",
      "01-02",
      "02-01",
      "02-02",
    ]);
    expect(lines(await tpl("{MM}-{SEQ:2}", { count: 2, reset: "none", periods: 2, date: "2026-01-31" }))).toEqual(["01-01", "01-02"]);
  });
  it("refuses periods that run past year 9999", async () => {
    expect(await code(run("daily-sequence-generator", { periods: 2, date: "9999-12-31" }))).toBe("INVALID_DATE");
  });
  it("enforces caps and numeric bounds", async () => {
    expect(await code(run("sequential-number-generator", { count: 100_001 }))).toBe("INVALID_OPTION");
    expect(await code(run("monthly-sequence-generator", { count: 100_000, periods: 2 }))).toBe("COUNT_OUT_OF_RANGE");
    expect(await code(tpl("{RAND:64:alnum}", { count: 100_000 }))).toBe("OUTPUT_TOO_LARGE");
    expect(await code(run("sequential-number-generator", { startAt: -1 }))).toBe("INVALID_OPTION");
    expect(await code(run("sequential-number-generator", { step: 0 }))).toBe("INVALID_OPTION");
    expect(await code(run("sequential-number-generator", { padding: 21 }))).toBe("INVALID_OPTION");
    expect(lines(await run("sequential-number-generator", { count: 1, startAt: 1e15 }))).toEqual(["1000000000000000"]);
  });
  it("renders 100,000 items quickly", async () => {
    const t = performance.now();
    const r = await run("order-id-generator", { count: 100_000 });
    expect(lines(r)).toHaveLength(100_000);
    expect(performance.now() - t).toBeLessThan(15_000);
  }, 30_000);
  it("random tokens use the requested alphabet and length", async () => {
    for (const [kind, re] of [
      ["digits", /^\d{12}$/],
      ["upper", /^[A-Z]{12}$/],
      ["code", /^[2-9A-HJ-NP-Z]{12}$/],
      ["uhex", /^[0-9A-F]{12}$/],
      ["lalnum", /^[0-9a-z]{12}$/],
    ] as const)
      for (const id of lines(await tpl(`{RAND:12:${kind}}`, { count: 100 }))) expect(id, kind).toMatch(re);
  });
  it("unique redraws and refuses an exhausted space", async () => {
    expect(new Set(lines(await run("booking-reference-generator", { count: 2000 }))).size).toBe(2000);
    expect(await code(run("booking-reference-generator", { template: "{RAND:1:digits}", count: 50 }))).toBe("NOT_ENOUGH_UNIQUE");
  });
  it("continues after the last id keeping prefix, suffix and width", async () => {
    expect(lines(await run("incremental-id-generator", { lastId: "INV-0099-A", count: 2 }))).toEqual(["INV-0100-A", "INV-0101-A"]);
    expect(lines(await run("incremental-id-generator", { lastId: "7", count: 1 }))).toEqual(["8"]);
    expect(lines(await run("incremental-id-generator", { lastId: "X-0009", count: 1, step: 10 }))).toEqual(["X-0019"]);
    expect(await code(run("incremental-id-generator", { lastId: "no digits" }))).toBe("INVALID_PATTERN");
    expect(await code(run("incremental-id-generator", { lastId: "1".repeat(16) }))).toBe("VALUE_TOO_LARGE");
    expect(await code(run("incremental-id-generator", { lastId: "9".repeat(5000) }))).toBe("INVALID_OPTION");
    expect(await code(run("incremental-id-generator", { lastId: "a\nb1" }))).toBe("INVALID_CHARACTER");
  });
});

describe("W3C trace context", () => {
  it("trace ids are 32 lowercase hex digits and never all zero", async () => {
    for (const id of lines(await run("trace-id-generator", { count: 500 }))) {
      expect(id).toMatch(/^[0-9a-f]{32}$/);
      expect(id).not.toBe("0".repeat(32));
    }
    let calls = 0;
    const r = await withEnv({ random: (n) => new Uint8Array(n).fill(calls++ === 0 ? 0 : 1) }, () => run("trace-id-generator", {}));
    expect(r.text.trim()).toBe("01".repeat(16));
  });
  it("span ids are 16 lowercase hex digits and never all zero", async () => {
    for (const id of lines(await run("span-id-generator", { count: 500 }))) expect(id).toMatch(/^[0-9a-f]{16}$/);
    let calls = 0;
    const r = await withEnv({ random: (n) => new Uint8Array(n).fill(calls++ < 3 ? 0 : 2) }, () => run("span-id-generator", { count: 1 }));
    expect(r.text.trim()).toBe("02".repeat(8));
  });
  it("builds traceparent headers with the sampled flag", async () => {
    for (const h of lines(await run("trace-id-generator", { count: 50, format: "traceparent" })))
      expect(h).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    for (const h of lines(await run("trace-id-generator", { count: 5, format: "traceparent", sampled: false }))) expect(h).toMatch(/-00$/);
    const j = JSON.parse(lines(await run("trace-id-generator", { format: "json" }))[0]);
    expect(j.traceparent).toBe(`00-${j.traceId}-${j.spanId}-01`);
    const t = "4bf92f3577b34da6a3ce929d0e0e4736";
    for (const h of lines(await run("span-id-generator", { count: 5, traceId: t })))
      expect(h).toMatch(new RegExp(`^00-${t}-[0-9a-f]{16}-01$`));
  });
  it("refuses invalid parent trace ids", async () => {
    for (const bad of ["0".repeat(32), "4BF92F3577B34DA6A3CE929D0E0E4736", "abc", "g".repeat(32), "a".repeat(33), "a".repeat(31) + "\n"])
      expect(await code(run("span-id-generator", { traceId: bad })), bad).toBe("INVALID_TRACE_ID");
  });
});

describe("session and message ids", () => {
  it("session ids carry at least 128 bits in base64url or hex", async () => {
    expect(lines(await run("session-id-generator", { bits: 128 }))[0]).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(lines(await run("session-id-generator", { bits: 128, encoding: "hex" }))[0]).toMatch(/^[0-9a-f]{32}$/);
    expect(lines(await run("session-id-generator", { bits: 129, encoding: "hex" }))[0]).toHaveLength(34);
    expect((await run("session-id-generator", {})).meta.entropyBits).toBe(192);
    expect(await code(run("session-id-generator", { bits: 127 }))).toBe("INVALID_OPTION");
    expect(await code(run("session-id-generator", { bits: 2000 }))).toBe("INVALID_OPTION");
    expect(new Set(lines(await run("session-id-generator", { count: 1000 }))).size).toBe(1000);
  });
  it("message ids follow RFC 5322 msg-id shape", async () => {
    for (const id of lines(await run("message-id-generator", { count: 50, domain: "mail.example.org" })))
      expect(id).toMatch(/^<\d{14}\.[0-9a-z]{20}@mail\.example\.org>$/);
    expect(lines(await run("message-id-generator", { date: "2026-03-15T09:30:00Z", randomChars: 8, count: 1 }))[0]).toMatch(
      /^<20260315093000\.[0-9a-z]{8}@example\.com>$/,
    );
  });
  it("refuses unsafe or invalid domains (header injection included)", async () => {
    for (const bad of [
      "localhost",
      "a..b.com",
      "-a.com",
      "a-.com",
      "a.com-",
      "exa mple.com",
      "ex@mple.com",
      "x.123",
      "例え.jp",
      "a.com\r\nBcc: x@y.z",
      "a.com>",
      `${"a".repeat(64)}.com`,
      `${"a.".repeat(130)}com`,
      "a.com\u0000",
    ])
      expect(await code(run("message-id-generator", { domain: bad })), JSON.stringify(bad)).toBe("INVALID_DOMAIN");
  });
});
