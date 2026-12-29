/* Behaviour of the 46 distributed ID tools: contract, valid and invalid input, caps and honest wording. */
import { describe, expect, it } from "vitest";
import { withDeterministicEnv } from "../core/env";
import { describeOption } from "../core/fields";
import { LINKS } from "../core/links";
import { toEngine, type IdTool } from "../core/spec";
import { UUID_SLUGS } from "../groups";
import { distAnalysisTools } from "../tools/dist-analysis";
import { distGenTools } from "../tools/dist-gen";
import { ID_KINDS } from "../core/kinds";
import { runSample } from "@/tools/docs/uuid/samples";
import { TextOut } from "../../shared/report";

const all: Record<string, IdTool> = { ...distGenTools, ...distAnalysisTools };
const khmer = /[\u1780-\u17ff]/;

const run = async (slug: string, options: Record<string, unknown> = {}, text = "") =>
  withDeterministicEnv(async () => toEngine(all[slug])({ text, options: { ...options, ...(text ? { input: text } : {}) } }));
const textOf = async (slug: string, options?: Record<string, unknown>, text?: string) => {
  const r = await run(slug, options, text);
  expect(r).toBeInstanceOf(TextOut);
  return (r as TextOut).text.trimEnd().split("\n");
};
type Report = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const report = async (slug: string, options?: Record<string, unknown>, text?: string) =>
  (await run(slug, options, text)) as unknown as Report;

describe("registry", () => {
  it("has the 21 generators and 25 analysis tools of the manifest, no more", () => {
    expect(Object.keys(distGenTools)).toHaveLength(21);
    expect(Object.keys(distAnalysisTools)).toHaveLength(25);
    for (const s of Object.keys(all)) expect(UUID_SLUGS, s).toContain(s);
  });
  it("specs are bilingual and complete", () => {
    for (const [slug, t] of Object.entries(all)) {
      expect(t.nameKh, slug).toMatch(khmer);
      for (const p of [t.overview, t.use, t.limit]) {
        expect(p[0].length, slug).toBeGreaterThan(20);
        expect(p[1], slug).toMatch(khmer);
      }
      for (const r of t.refs) expect(LINKS[r], `${slug} ${r}`).toBeTruthy();
      for (const r of t.related) expect(UUID_SLUGS, `${slug} related ${r}`).toContain(r);
      for (const o of t.options) expect(describeOption(o)?.[1], `${slug}.${o.name}`).toMatch(khmer);
      for (const s of t.samples)
        for (const k of Object.keys(s))
          expect(
            t.options.map((o) => o.name),
            `${slug} ${k}`,
          ).toContain(k);
      if (t.input) expect(t.options.map((o) => o.name)).toContain("input");
    }
  });
  it("every sample runs deterministically", async () => {
    for (const [slug, t] of Object.entries(all)) {
      for (const sample of t.samples) {
        const a = await runSample(t, sample);
        expect(a.length, slug).toBeGreaterThan(0);
        expect(await runSample(t, sample), `${slug} deterministic`).toBe(a);
      }
    }
  });
  it("registry kinds validate their own output", async () => {
    await withDeterministicEnv(() => {
      for (const k of [
        "ulid",
        "nanoid",
        "snowflake",
        "sonyflake",
        "ksuid",
        "cuid",
        "cuid2",
        "xid",
        "objectid",
        "typeid",
        "tsid",
        "firebase-push-id",
      ]) {
        const kind = ID_KINDS[k];
        expect(kind, k).toBeTruthy();
        expect(kind.validate(kind.generate()), k).toBe(true);
        expect(kind.validate(""), k).toBe(false);
        expect(kind.validate("\u0000"), k).toBe(false);
      }
    });
  });
});

describe("generators", () => {
  it("honour counts and the 100,000 cap", async () => {
    expect(await textOf("ulid-generator", { count: 5 })).toHaveLength(5);
    expect(await textOf("nano-id-generator", { count: 1000, length: 8 })).toHaveLength(1000);
    await expect(run("ulid-generator", { count: 100001 })).rejects.toThrow();
    await expect(run("ulid-generator", { count: 0 })).rejects.toThrow();
  });
  it("handle 100,000 values in one run", async () => {
    expect(await textOf("tsid-generator", { count: 100000, timestamp: 1700000000000 })).toHaveLength(100000);
  }, 60_000);
  it("ULID: documented vector and monotonic order", async () => {
    expect((await textOf("ulid-generator", { count: 1, timestamp: 1469918176385 }))[0]).toMatch(/^01ARYZ6S41[0-9A-Z]{16}$/);
    const m = await textOf("monotonic-ulid-generator", { count: 2000, timestamp: 1469918176385 });
    expect([...m].sort()).toEqual(m);
    expect(new Set(m).size).toBe(2000);
    expect((await textOf("ulid-generator", { count: 1, lowercase: true }))[0]).toMatch(/^[0-9a-z]{26}$/);
  });
  it("Nano ID: size, alphabet and rejects", async () => {
    for (const v of await textOf("nano-id-generator", { count: 20 })) expect(v).toMatch(/^[A-Za-z0-9_-]{21}$/);
    for (const v of await textOf("custom-nano-id-generator", { count: 20, length: 6, alphabet: "0123456789" }))
      expect(v).toMatch(/^\d{6}$/);
    const r = (await run("custom-nano-id-generator", { count: 1, length: 10, alphabet: "ab" })) as TextOut;
    expect(r.meta.entropyBits).toBe(10);
    for (const bad of ["a", "aab", "ab\ud800", ""]) await expect(run("custom-nano-id-generator", { alphabet: bad }), bad).rejects.toThrow();
    await expect(run("nano-id-generator", { length: 5000 })).rejects.toThrow();
  });
  it("Snowflake and friends decode back to their inputs", async () => {
    const ts = 1645557742000;
    const ids = await textOf("snowflake-id-generator", { count: 5000, datacenterId: 3, workerId: 9, timestamp: ts });
    expect(new Set(ids).size).toBe(5000);
    const d = await report("snowflake-id-decoder", {}, ids[0]);
    expect(d).toMatchObject({ timestampMs: ts, datacenterId: 3, workerId: 9, sequence: 0 });
    const disc = await report(
      "snowflake-id-decoder",
      { layout: "discord" },
      (await textOf("snowflake-id-generator", { layout: "discord", workerId: 2, timestamp: ts }))[0],
    );
    expect(disc.timestampMs).toBe(ts);
    const sony = await report("sonyflake-id-decoder", {}, (await textOf("sonyflake-id-generator", { machineId: 777, timestamp: ts }))[0]);
    expect(sony.machineId).toBe(777);
    expect(sony.timestampMs).toBe(ts - (ts % 10));
    const ig = await report(
      "snowflake-worker-id-extractor",
      { layout: "instagram" },
      (await textOf("instagram-style-id-generator", { shardId: 1341, timestamp: ts }))[0],
    );
    expect(ig.shardId).toBe(1341);
    expect((await report("snowflake-sequence-extractor", {}, ids[7])).sequence).toBe(7);
    expect((await report("snowflake-timestamp-extractor", {}, ids[0])).timestampMs).toBe(ts);
  });
  it("snowflake rejects out-of-range nodes and clocks before the epoch", async () => {
    await expect(run("snowflake-id-generator", { workerId: 32 })).rejects.toThrow();
    await expect(run("snowflake-id-generator", { datacenterId: 32 })).rejects.toThrow();
    await expect(run("snowflake-id-generator", { timestamp: 1000 })).rejects.toThrow();
    await expect(run("snowflake-id-generator", { layout: "custom" })).rejects.toThrow();
    await expect(run("sonyflake-id-generator", { machineId: 65536 })).rejects.toThrow();
    await expect(run("instagram-style-id-generator", { shardId: 8192 })).rejects.toThrow();
  });
  it("KSUID, XID, ObjectId, TSID, Firebase: generator output decodes to the clock", async () => {
    const ts = 1700000000000;
    expect((await report("ksuid-timestamp-extractor", {}, (await textOf("ksuid-generator", { timestamp: ts }))[0])).timestampMs).toBe(ts);
    expect((await report("xid-decoder", {}, (await textOf("xid-generator", { timestamp: ts }))[0])).timestampMs).toBe(ts);
    expect((await report("objectid-timestamp-extractor", {}, (await textOf("objectid-generator", { timestamp: ts }))[0])).timestampMs).toBe(
      ts,
    );
    expect((await report("tsid-decoder", {}, (await textOf("tsid-generator", { timestamp: ts, node: 5 }))[0])).node).toBe(5);
    expect(
      (await report("firebase-push-id-decoder", {}, (await textOf("firebase-push-id-generator", { timestamp: ts }))[0])).timestampMs,
    ).toBe(ts);
    const num = (await textOf("tsid-generator", { format: "number", timestamp: ts }))[0];
    expect(num).toMatch(/^\d+$/);
    await expect(run("tsid-generator", { node: 1024 })).rejects.toThrow();
  });
  it("CUID and CUID2", async () => {
    expect((await textOf("cuid-generator", { count: 3 }))[0]).toMatch(/^c[0-9a-z]{24}$/);
    expect((await textOf("cuid2-generator", { length: 12 }))[0]).toMatch(/^[a-z][0-9a-z]{11}$/);
    await expect(run("cuid2-generator", { length: 33 })).rejects.toThrow();
  });
  it("TypeID generator output passes the validator and keeps the prefix", async () => {
    const ids = await textOf("typeid-generator", { count: 3, prefix: "order_item", timestamp: 1700000000000 });
    const v = await report("typeid-validator", { prefix: "order_item" }, ids.join("\n"));
    expect(v).toMatchObject({ total: 3, valid: 3 });
    const d = await report("typeid-decoder", {}, ids[0]);
    expect(d).toMatchObject({ prefix: "order_item", uuidVersion: 7, timestampMs: 1700000000000 });
    await expect(run("typeid-generator", { prefix: "Bad" })).rejects.toThrow();
  });
  it("Flake, time-sortable and distributed generators", async () => {
    expect((await textOf("flake-id-generator", { workerId: 1, timestamp: 1 }))[0]).toMatch(/^[0-9a-f]{32}$/);
    expect((await textOf("flake-id-generator", { format: "base62" }))[0]).toHaveLength(22);
    const r = (await run("time-sortable-id-generator", { scheme: "ulid", count: 50, timestamp: 1700000000000 })) as TextOut;
    expect(r.meta).toMatchObject({ sortedInRun: true, resolution: "1 millisecond" });
    const d = (await run("distributed-unique-id-generator", {
      scheme: "snowflake",
      count: 500,
      nodes: 5,
      timestamp: 1700000000000,
    })) as TextOut;
    expect(d.meta).toMatchObject({ duplicatesInRun: 0, needsNodeCoordination: true });
    await expect(run("distributed-unique-id-generator", { scheme: "snowflake", nodes: 1024, firstNode: 1 })).rejects.toThrow();
  });
  it("short IDs report entropy and an honest probability", async () => {
    const r = (await run("short-unique-id-generator", { count: 100, length: 2, alphabet: "hex" })) as TextOut;
    expect(r.meta.entropyBits).toBe(8);
    expect(Number(r.meta.clashProbabilityEstimate)).toBeGreaterThan(0.9);
  });
  it("Hashids and Sqids tools use the published vectors and reject junk", async () => {
    expect(await textOf("hashids-encoder-decoder", { mode: "encode", salt: "this is my salt" }, "12345")).toEqual(["NkK9"]);
    expect(await textOf("hashids-encoder-decoder", { mode: "decode", salt: "this is my salt" }, "NkK9")).toEqual(["12345"]);
    expect(await textOf("sqids-encoder-decoder", { mode: "encode" }, "1,2,3\n0")).toEqual(["86Rf07", "bM"]);
    expect(await textOf("sqids-encoder-decoder", { mode: "decode" }, "86Rf07")).toEqual(["1,2,3"]);
    for (const [slug, bad] of [
      ["hashids-encoder-decoder", "-1"],
      ["hashids-encoder-decoder", "abc"],
      ["sqids-encoder-decoder", "99999999999999999999"],
      ["sqids-encoder-decoder", "1.5"],
    ] as const) {
      await expect(run(slug, { mode: "encode" }, bad), `${slug} ${bad}`).rejects.toThrow();
    }
    await expect(run("hashids-encoder-decoder", { mode: "decode" }, "!!!!")).rejects.toThrow();
    await expect(run("sqids-encoder-decoder", { mode: "decode" }, "86Rf07x")).rejects.toThrow();
    await expect(run("sqids-encoder-decoder", { mode: "encode" }, "")).rejects.toThrow();
  });
});

describe("validators and decoders", () => {
  it("validators report per line and never throw on bad lines", async () => {
    const r = await report("ulid-validator", {}, "01ARYZ6S41TSV4RRFFQ69G5FAV\nnope\n\u0000\n" + "9".repeat(5000));
    expect(r).toMatchObject({ total: 4, valid: 1, invalid: 3 });
    expect(r.items[0]).toMatchObject({ valid: true, timestampMs: 1469918176385, iso: "2016-07-30T22:36:16.385Z" });
    const k = await report("ksuid-validator", {}, "0ujtsYcgvSTl8PAuAdqWYSMnLOv\nzzzzzzzzzzzzzzzzzzzzzzzzzzz");
    expect(k).toMatchObject({ valid: 1, invalid: 1 });
    expect((await report("xid-validator", {}, "9m4e2mr0ui3e8a215n4g\n9m4e2mr0ui3e8a215n4h")).valid).toBe(1);
    expect((await report("objectid-validator", {}, "507f1f77bcf86cd799439011\n507f1f77bcf86cd79943901g")).valid).toBe(1);
    expect((await report("cuid-validator", {}, "cjld2cjxh0000qzrmn831i7rn\ncjld2cjxh0000qzrmn831i7r")).valid).toBe(1);
    expect((await report("cuid2-validator", {}, "tz4a98xxat96iws9zmbrgj3a\n1abc\nTZ4A98XXAT96IWS9ZMBRGJ3A")).valid).toBe(1);
    expect((await report("cuid2-validator", { expectedLength: 10 }, "tz4a98xxat96iws9zmbrgj3a")).invalid).toBe(1);
    expect((await report("nano-id-validator", {}, "V1StGXR8_Z5jdHi6B-myT\nV1StGXR8_Z5jdHi6B-my!\nshort")).valid).toBe(1);
    expect((await report("nano-id-validator", { expectedLength: 5 }, "short")).valid).toBe(1);
    expect(
      (
        await report(
          "typeid-validator",
          { prefix: "user" },
          "user_00000000000000000000000000\nuser_8zzzzzzzzzzzzzzzzzzzzzzzzz\norder_00000000000000000000000000",
        )
      ).valid,
    ).toBe(1);
  });
  it("decoders return facts and error on junk", async () => {
    expect(await report("ksuid-timestamp-extractor", {}, "0ujtsYcgvSTl8PAuAdqWYSMnLOv")).toMatchObject({
      unixSeconds: 1507608047,
      iso: "2017-10-10T04:00:47.000Z",
      payloadHex: "b5a1cd34b5f99d1154fb6853345c9735",
    });
    expect(await report("xid-decoder", {}, "9m4e2mr0ui3e8a215n4g")).toMatchObject({
      unixSeconds: 1300816219,
      machineHex: "60f486",
      processId: 0xe428,
      counter: 4271561,
    });
    expect(await report("objectid-timestamp-extractor", {}, "507f1f77bcf86cd799439011")).toMatchObject({ iso: "2012-10-17T21:13:27.000Z" });
    expect((await report("ulid-timestamp-extractor", {}, "01ARYZ6S41TSV4RRFFQ69G5FAV\n7ZZZZZZZZZZZZZZZZZZZZZZZZZ")).count).toBe(2);
    const bads: [string, string][] = [
      ["ulid-timestamp-extractor", "8ZZZZZZZZZZZZZZZZZZZZZZZZZ"],
      ["ksuid-timestamp-extractor", "short"],
      ["xid-decoder", "9m4e2mr0ui3e8a215n4"],
      ["typeid-decoder", "PREFIX_00000000000000000000000000"],
      ["tsid-decoder", "G000000000000"],
      ["objectid-timestamp-extractor", "xyz"],
      ["firebase-push-id-decoder", "short"],
      ["snowflake-id-decoder", "12a"],
      ["snowflake-id-decoder", "99999999999999999999"],
      ["snowflake-id-decoder", "-5"],
      ["sonyflake-id-decoder", "18446744073709551615"],
    ];
    for (const [slug, bad] of bads) await expect(run(slug, {}, bad), `${slug} ${bad}`).rejects.toThrow();
    for (const slug of ["ulid-validator", "xid-decoder", "snowflake-id-decoder"])
      await expect(run(slug, {}, "  \n "), slug).rejects.toThrow();
  });
  it("snowflake layouts and the Discord documentation example", async () => {
    const d = await report("snowflake-id-decoder", { layout: "discord" }, "175928847299117063");
    expect(d).toMatchObject({ datacenterId: 1, workerId: 0, sequence: 7, timestampMs: 41944705796 + 1420070400000 });
    const c = await report(
      "snowflake-id-decoder",
      { layout: "custom", epoch: 0, datacenterBits: 0, workerBits: 10, sequenceBits: 12 },
      "4194305",
    );
    expect(c).toMatchObject({ timestampMs: 1, workerId: 0, sequence: 1 });
    expect((await report("tsid-decoder", {}, "0000000000000")).iso).toBe("2020-01-01T00:00:00.000Z");
  });
  it("handles many lines and lines that are too long", async () => {
    const many = Array.from({ length: 20000 }, (_, i) => String(1541815603606036480n + BigInt(i))).join("\n");
    expect((await report("snowflake-timestamp-extractor", {}, many)).count).toBe(20000);
    await expect(run("ulid-timestamp-extractor", {}, "A".repeat(5000))).rejects.toThrow();
  });
});

describe("detector, comparison and calculators", () => {
  it("detects several candidates and says so", async () => {
    const r = await report(
      "distributed-id-format-detector",
      {},
      "01ARYZ6S41TSV4RRFFQ69G5FAV\n507f1f77bcf86cd799439011\n1541815603606036480\n9m4e2mr0ui3e8a215n4g\n0ujtsYcgvSTl8PAuAdqWYSMnLOv\n123e4567-e89b-12d3-a456-426614174000\n???",
    );
    const m = (i: number) => r.items[i].matches as string[];
    expect(m(0)).toContain("ulid");
    expect(m(1)).toContain("objectid");
    expect(m(2)).toEqual(expect.arrayContaining(["snowflake", "sonyflake"]));
    expect(r.items[2].ambiguous).toBe(true);
    expect(m(3)).toContain("xid");
    expect(m(4)).toContain("ksuid");
    expect(m(5)).toContain("uuid");
    expect(m(6)).toEqual([]);
    expect(r.recognised).toBe(6);
  });
  it("lists repeated IDs once in order of their second occurrence", async () => {
    const a = "01BX5ZZKBKACTAV9WEVGEMMVRY";
    const b = "01ARYZ6S41TSV4RRFFQ69G5FAV";
    const r = await report("distributed-id-comparison", {}, [a, b, b, a, b].join("\n"));
    expect(r.duplicates).toEqual([b, a]);
  });

  it("compares order by time and as text", async () => {
    const r = await report(
      "distributed-id-comparison",
      {},
      "01BX5ZZKBKACTAV9WEVGEMMVRY\n01ARYZ6S41TSV4RRFFQ69G5FAV\n01ARYZ6S41TSV4RRFFQ69G5FAV",
    );
    expect(r.orderByTime).toEqual([1, 2, 0]);
    expect(r.duplicates).toEqual(["01ARYZ6S41TSV4RRFFQ69G5FAV"]);
    expect(r.firstVsSecond.earlier).toBe("second");
    await expect(run("distributed-id-comparison", {}, "only-one")).rejects.toThrow();
  });
  it("collision calculator matches the birthday formula", async () => {
    const r = await report("distributed-id-collision-calculator", { scheme: "custom", bits: 32, ids: 77163 });
    expect(Number(r.probabilityOfAtLeastOneCollision)).toBeCloseTo(0.5, 1);
    const tiny = await report("distributed-id-collision-calculator", { scheme: "ulid", ids: 1000 });
    expect(Number(tiny.probabilityOfAtLeastOneCollision)).toBeGreaterThan(0);
    expect(Number(tiny.probabilityOfAtLeastOneCollision)).toBeLessThan(1e-15);
    expect(r.note).toMatch(/not a guarantee/);
    await expect(run("distributed-id-collision-calculator", { scheme: "custom", bits: 0 })).rejects.toThrow();
    await expect(run("distributed-id-collision-calculator", { scheme: "custom", ids: 1 })).rejects.toThrow();
  });
  it("capacity calculator for the Twitter layout", async () => {
    const r = await report("distributed-id-capacity-calculator", { layout: "twitter" });
    expect(r).toMatchObject({
      nodes: "1024",
      idsPerNodePerUnit: "4096",
      idsPerUnitAllNodes: "4194304",
      timeUnitsAvailable: "2199023255552",
      timeFieldExhaustedAt: "2080-07-10T17:30:30.209Z",
    });
    expect(r.lifetimeYears).toBeCloseTo(69.7, 1);
    const s = await report("distributed-id-capacity-calculator", { layout: "sonyflake" });
    expect(s.lifetimeYears).toBeCloseTo(174.2, 0);
  });
  it("epoch calculator computes boundaries that decode back", async () => {
    const r = await report("snowflake-epoch-calculator", { layout: "twitter", at: "2022-06-28T00:00:00Z" });
    const back = await report("snowflake-id-decoder", {}, r.firstIdOfThatMillisecond);
    expect(back.timestampMs).toBe(Date.parse("2022-06-28T00:00:00Z"));
    const last = await report("snowflake-id-decoder", {}, r.lastIdOfThatMillisecond);
    expect(last).toMatchObject({ datacenterId: 31, workerId: 31, sequence: 4095 });
    await expect(run("snowflake-epoch-calculator", { layout: "twitter", at: "1999-01-01" })).rejects.toThrow();
    await expect(run("snowflake-epoch-calculator", { layout: "twitter", at: "garbage" })).rejects.toThrow();
  });
});

describe("honest wording", () => {
  it("every generator limit mentions uniqueness, assignment or coordination", () => {
    for (const slug of Object.keys(distGenTools)) {
      expect(distGenTools[slug].limit[0], slug).toMatch(/unique|coordinat|obfuscation|predictable|assigned|ordered|clash/i);
    }
  });
});
