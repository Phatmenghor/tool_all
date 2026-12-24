/* Algorithm vectors, round trips and hostile inputs for the distributed ID schemes. */
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fromHex, toHex } from "../core/bytes";
import { env, seededBytes, withDeterministicEnv, withEnv } from "../core/env";
import { Cuid2State, CuidState, cuid2Hash, decodeCuid, isCuid2 } from "../core/ids/cuid";
import { LAYOUTS, FlakeState, composeFlake, splitFlake, TWITTER_EPOCH, DISCORD_EPOCH } from "../core/ids/flake";
import { PushIdState, decodePushId } from "../core/ids/firebase";
import { Hashids } from "../core/ids/hashids";
import { decodeKsuid, encodeKsuid, newKsuid } from "../core/ids/ksuid";
import { NANO_ALPHABET, nanoid } from "../core/ids/nanoid";
import { ObjectIdState, decodeObjectId } from "../core/ids/objectid";
import { Sqids } from "../core/ids/sqids";
import { TsidState, tsidParts, tsidText } from "../core/ids/tsid";
import { decodeSuffix, encodeSuffix, parseTypeId, typeidText } from "../core/ids/typeid";
import { UlidState, decodeUlid, encodeUlid } from "../core/ids/ulid";
import { XidState, decodeXid, decodeXidBytes, encodeXid } from "../core/ids/xid";
import { parseUuid } from "../core/uuid";

const det = <T>(fn: () => T) => withDeterministicEnv(fn);

describe("ULID", () => {
  it("encodes the timestamp from the specification (1469918176385 -> 01ARYZ6S41)", () => {
    expect(encodeUlid(1469918176385, 0n).slice(0, 10)).toBe("01ARYZ6S41");
    expect(decodeUlid("01ARYZ6S41" + "0".repeat(16)).timestampMs).toBe(1469918176385);
  });
  it("round trips and handles the maximum", () => {
    const max = "7ZZZZZZZZZZZZZZZZZZZZZZZZZ";
    expect(decodeUlid(max).timestampMs).toBe(2 ** 48 - 1);
    expect(decodeUlid(max).randomHex).toBe("f".repeat(20));
    expect(decodeUlid(max.toLowerCase()).canonical).toBe(max);
  });
  it("rejects hostile input", () => {
    for (const bad of [
      "",
      "8ZZZZZZZZZZZZZZZZZZZZZZZZZ",
      "01ARYZ6S41TSV4RRFFQ69G5FA",
      "01ARYZ6S41TSV4RRFFQ69G5FAI",
      "01ARYZ6S41TSV4RRFFQ69G5FAV\u0000",
      "\ud800".repeat(26),
    ]) {
      expect(() => decodeUlid(bad), bad).toThrow();
    }
  });
  it("monotonic mode increments inside one millisecond and errors on overflow", async () => {
    await det(() => {
      const st = new UlidState();
      const a = st.next(1000);
      const b = st.next(1000);
      const c = st.next(999);
      expect(a < b && b < c).toBe(true);
      expect(decodeUlid(c).timestampMs).toBe(1000);
      expect(BigInt("0x" + decodeUlid(b).randomHex) - BigInt("0x" + decodeUlid(a).randomHex)).toBe(1n);
    });
    await withEnv({ random: () => new Uint8Array(10).fill(255) }, () => {
      const st = new UlidState();
      st.next(5);
      expect(() => st.next(5)).toThrow();
    });
  });
  it("non-monotonic mode draws fresh randomness", async () => {
    await det(() => {
      const st = new UlidState();
      expect(st.next(7, false)).not.toBe(st.next(7, false));
    });
  });
});

describe("Nano ID", () => {
  it("has the default size and alphabet and honours custom alphabets", async () => {
    await det(() => {
      expect(nanoid()).toMatch(/^[A-Za-z0-9_-]{21}$/);
      expect(NANO_ALPHABET).toHaveLength(64);
      expect(nanoid(40, "ab")).toMatch(/^[ab]{40}$/);
    });
  });
  it("is unbiased enough for a 3 character alphabet", async () => {
    const counts = { a: 0, b: 0, c: 0 };
    await withEnv({ random: seededBytes(7) }, () => {
      for (let i = 0; i < 30; i += 1) for (const c of nanoid(1000, "abc")) counts[c as "a"] += 1;
    });
    for (const v of Object.values(counts)) expect(Math.abs(v - 10000)).toBeLessThan(500);
  });
  it("rejects bad sizes and alphabets", () => {
    expect(() => nanoid(0)).toThrow();
    expect(() => nanoid(5000)).toThrow();
    expect(() => nanoid(5, "a")).toThrow();
    expect(() => nanoid(5, "aab")).toThrow();
    expect(() => nanoid(5, "a\ud800")).toThrow();
  });
});

describe("Snowflake family", () => {
  it("decodes the Twitter layout with BigInt math", () => {
    const id = 1541815603606036480n;
    const p = splitFlake(LAYOUTS.twitter, id);
    expect(p.timestampMs).toBe(Number(id >> 22n) + TWITTER_EPOCH);
    expect(composeFlake(LAYOUTS.twitter, p.timeUnits, p.node, p.sequence)).toBe(id);
  });
  it("decodes the Discord layout (documented example id 175928847299117063)", () => {
    // Discord developer docs: 175928847299117063 -> timestamp 41944705796, worker 1, process 0, increment 7
    const p = splitFlake(LAYOUTS.discord, 175928847299117063n);
    expect(p.timestampMs).toBe(41944705796 + DISCORD_EPOCH);
    expect(p.node >> 5).toBe(1);
    expect(p.node & 31).toBe(0);
    expect(p.sequence).toBe(7);
  });
  it("generates strictly increasing ids and borrows the next millisecond when the sequence is full", () => {
    const st = new FlakeState(LAYOUTS.twitter, 37);
    let prev = 0n;
    for (let i = 0; i < 9000; i += 1) {
      const id = st.next(1_700_000_000_000);
      expect(id > prev).toBe(true);
      expect(splitFlake(LAYOUTS.twitter, id).node).toBe(37);
      prev = id;
    }
    expect(splitFlake(LAYOUTS.twitter, prev).timestampMs).toBe(1_700_000_000_002);
  });
  it("Sonyflake layout: 39 bit time in 10 ms units, 8 bit sequence, 16 bit machine id", () => {
    const l = LAYOUTS.sonyflake;
    const id = composeFlake(l, 123456789n, 0xabcd, 0x42);
    expect(id).toBe((123456789n << 24n) | (0x42n << 16n) | 0xabcdn);
    const p = splitFlake(l, id);
    expect(p).toMatchObject({ node: 0xabcd, sequence: 0x42, timestampMs: 123456789 * 10 + 1409529600000 });
  });
  it("rejects values outside the layout", () => {
    expect(() => composeFlake(LAYOUTS.twitter, 1n << 41n, 0, 0)).toThrow();
    expect(() => composeFlake(LAYOUTS.twitter, 1n, 1024, 0)).toThrow();
    expect(() => new FlakeState(LAYOUTS.twitter, 5000)).toThrow();
    expect(() => new FlakeState(LAYOUTS.twitter, 1).next(1000)).toThrow(); // before the epoch
  });
});

describe("KSUID", () => {
  it("matches the segmentio README example", () => {
    // README: Timestamp 107608047, Payload B5A1CD34B5F99D1154FB6853345C9735, Base62 0ujtsYcgvSTl8PAuAdqWYSMnLOv
    expect(encodeKsuid(1_400_000_000 + 107608047, fromHex("B5A1CD34B5F99D1154FB6853345C9735"))).toBe("0ujtsYcgvSTl8PAuAdqWYSMnLOv");
    const d = decodeKsuid("0ujtsYcgvSTl8PAuAdqWYSMnLOv");
    expect(d.unixSeconds).toBe(1507608047);
    expect(d.payloadHex).toBe("b5a1cd34b5f99d1154fb6853345c9735");
  });
  it("min and max values", () => {
    expect(decodeKsuid("0".repeat(27)).unixSeconds).toBe(1_400_000_000);
    expect(decodeKsuid("aWgEPTl1tmebfsQzFP4bxwgy80V").unixSeconds).toBe(1_400_000_000 + 0xffffffff);
    expect(() => decodeKsuid("zzzzzzzzzzzzzzzzzzzzzzzzzzz")).toThrow();
  });
  it("rejects hostile input and out-of-range times", () => {
    for (const bad of ["", "0".repeat(26), "0".repeat(28), "0".repeat(26) + "-", "0".repeat(26) + "\u0000"])
      expect(() => decodeKsuid(bad)).toThrow();
    expect(() => encodeKsuid(1_399_999_999, new Uint8Array(16))).toThrow();
  });
  it("generates a 27 character value for the clock", async () => {
    await det(() => expect(decodeKsuid(newKsuid()).timestampMs).toBe(env.now() - (env.now() % 1000)));
  });
});

describe("CUID and CUID2", () => {
  it("CUID v1 layout", async () => {
    await det(() => {
      const st = new CuidState();
      const a = st.next(1_700_000_000_000);
      const b = st.next(1_700_000_000_000);
      expect(a).toMatch(/^c[0-9a-z]{24}$/);
      expect(decodeCuid(a)).toMatchObject({ timestampMs: 1_700_000_000_000, counter: 0 });
      expect(decodeCuid(b)!.counter).toBe(1);
      expect(decodeCuid("C" + a.slice(1))).toBeNull();
    });
  });
  it("CUID2 hash equals SHA3-512 read as base36 without its first digit", () => {
    const expected = BigInt("0x" + createHash("sha3-512").update("abc").digest("hex"))
      .toString(36)
      .slice(1);
    expect(cuid2Hash("abc")).toBe(expected);
  });
  it("CUID2 shape and bounds", async () => {
    await det(() => {
      const st = new Cuid2State();
      for (const len of [2, 10, 24, 32]) {
        const id = st.next(len);
        expect(id).toHaveLength(len);
        expect(id).toMatch(/^[a-z][0-9a-z]*$/);
      }
      expect(() => st.next(1)).toThrow();
      expect(() => st.next(33)).toThrow();
      expect(st.next()).not.toBe(st.next());
    });
    expect(isCuid2("a")).toBe(false);
    expect(isCuid2("1abc")).toBe(false);
    expect(isCuid2("tz4a98xxat96iws9zmbrgj3a")).toBe(true);
    expect(isCuid2("a".repeat(99))).toBe(false);
  });
});

describe("XID", () => {
  it("matches the rs/xid test vector", () => {
    // xid_test.go: ID{0x4d,0x88,0xe1,0x5b,0x60,0xf4,0x86,0xe4,0x28,0x41,0x2d,0xc9} <-> 9m4e2mr0ui3e8a215n4g
    const bytes = fromHex("4d88e15b60f486e428412dc9");
    expect(encodeXid(bytes)).toBe("9m4e2mr0ui3e8a215n4g");
    expect(toHex(decodeXidBytes("9m4e2mr0ui3e8a215n4g"))).toBe("4d88e15b60f486e428412dc9");
    expect(decodeXid("9m4e2mr0ui3e8a215n4g")).toEqual({
      unixSeconds: 1300816219,
      timestampMs: 1300816219000,
      machineHex: "60f486",
      processId: 0xe428,
      counter: 4271561,
    });
  });
  it("rejects wrong length, alphabet and padding bits", () => {
    for (const bad of [
      "",
      "9m4e2mr0ui3e8a215n4",
      "9m4e2mr0ui3e8a215n4gg",
      "9M4E2MR0UI3E8A215N4G",
      "9m4e2mr0ui3e8a215n4w",
      "9m4e2mr0ui3e8a215n4h",
      "9m4e2mr0ui3e8a215n4\u0000",
    ])
      expect(() => decodeXidBytes(bad), bad).toThrow();
  });
  it("counter increments and wraps in three bytes", async () => {
    await withEnv({ random: () => new Uint8Array(3).fill(255) }, () => {
      const st = new XidState();
      const a = decodeXid(st.next(1_700_000_000_000));
      const b = decodeXid(st.next(1_700_000_000_000));
      expect([a.counter, b.counter]).toEqual([0xffffff, 0]);
    });
  });
});

describe("TypeID", () => {
  it("encodes the specification examples", () => {
    // valid.json of the specification: nil, one, ten, sixteen, thirty-two, max
    const u = (hex: string) => fromHex(hex);
    expect(encodeSuffix(u("00000000000000000000000000000000"))).toBe("0".repeat(26));
    expect(encodeSuffix(u("00000000000000000000000000000001"))).toBe("0".repeat(25) + "1");
    expect(encodeSuffix(u("0000000000000000000000000000000a"))).toBe("0".repeat(25) + "a");
    expect(encodeSuffix(u("00000000000000000000000000000010"))).toBe("0".repeat(25) + "g");
    expect(encodeSuffix(u("00000000000000000000000000000020"))).toBe("0".repeat(24) + "10");
    expect(encodeSuffix(u("ffffffffffffffffffffffffffffffff"))).toBe("7" + "z".repeat(25));
  });
  it("round trips the documented UUID", () => {
    const uuid = parseUuid("01889c89-df6b-7f1c-a388-91396ec314bc").bytes;
    const suffix = encodeSuffix(uuid);
    expect(suffix).toMatch(/^01h2e8kqvbfwea/); // the 48-bit time part of the UUIDv7
    expect(toHex(decodeSuffix(suffix))).toBe("01889c89df6b7f1ca38891396ec314bc");
    expect(parseTypeId(`user_${suffix}`).prefix).toBe("user");
  });
  it("rejects what the specification marks invalid", () => {
    const s = "01h2e8kqvbfwea724h75qc655w";
    const bad = [
      "PREFIX_" + s,
      "12345_" + s,
      "pre.fix_" + s,
      "pre fix_" + s,
      "_" + s,
      "prefix_",
      "prefix_" + s.toUpperCase(),
      "prefix_" + s.slice(1),
      "prefix_" + s + "0",
      "prefix_8zzzzzzzzzzzzzzzzzzzzzzzzz",
      "prefix_" + "i" + s.slice(1),
      "prefix_" + "l" + s.slice(1),
      "prefix_" + "o" + s.slice(1),
      "prefix_" + "u" + s.slice(1),
      "prefix__" + s,
      "prefix_" + s.slice(0, 25) + "\u0000",
      "a".repeat(64) + "_" + s,
      "ab_" + "_" + s,
      "ab_cd_" + s.slice(1),
      "_ab_" + s,
      "ab__" + s,
    ];
    for (const b of bad) expect(() => parseTypeId(b), b).toThrow();
    expect(() => typeidText("Bad", new Uint8Array(16))).toThrow();
    expect(typeidText("a_b", new Uint8Array(16))).toBe("a_b_" + "0".repeat(26));
    expect(parseTypeId("a_b_" + "0".repeat(26)).prefix).toBe("a_b");
    expect(typeidText("a".repeat(63), new Uint8Array(16))).toHaveLength(63 + 1 + 26);
    expect(() => typeidText("a".repeat(64), new Uint8Array(16))).toThrow();
  });
});

describe("TSID", () => {
  it("uses the 2020 epoch and 13 Crockford characters", async () => {
    await det(() => {
      const st = new TsidState(5);
      const t = tsidText(st.next(1_700_000_000_000));
      expect(t).toMatch(/^[0-9A-F][0-9A-HJKMNP-TV-Z]{12}$/);
      const p = tsidParts(t);
      expect(p.timestampMs).toBe(1_700_000_000_000);
      expect(p.node).toBe(5);
    });
    expect(tsidText(0n)).toBe("0000000000000");
    expect(tsidText((1n << 64n) - 1n)).toBe("FZZZZZZZZZZZZ");
  });
  it("counter wrap borrows the next millisecond and ids stay increasing", async () => {
    await det(() => {
      const st = new TsidState(1, 20); // 2 counter bits
      let prev = -1n;
      for (let i = 0; i < 20; i += 1) {
        const v = st.next(1_700_000_000_000);
        expect(v > prev).toBe(true);
        prev = v;
      }
    });
  });
  it("rejects hostile input", () => {
    for (const bad of ["", "G000000000000", "0000000000000A", "000000000000", "0000000000IL0", "\u0000000000000"])
      expect(() => tsidParts(bad), bad).toThrow();
    expect(() => new TsidState(1024)).toThrow();
    expect(() => new TsidState(0, 21)).toThrow();
  });
});

describe("ObjectId and Firebase push ID", () => {
  it("ObjectId layout (4 + 5 + 3 bytes)", async () => {
    await det(() => {
      const st = new ObjectIdState();
      const a = st.next(1_700_000_000_000);
      const b = st.next(1_700_000_000_000);
      expect(a).toMatch(/^[0-9a-f]{24}$/);
      expect(decodeObjectId(a).unixSeconds).toBe(1_700_000_000);
      expect(a.slice(8, 18)).toBe(b.slice(8, 18));
      expect((decodeObjectId(b).counter - decodeObjectId(a).counter) & 0xffffff).toBe(1);
    });
    // MongoDB manual example: 507f1f77bcf86cd799439011 has the creation time 2012-10-17T21:13:27Z
    expect(decodeObjectId("507f1f77bcf86cd799439011").unixSeconds).toBe(Date.UTC(2012, 9, 17, 21, 13, 27) / 1000);
  });
  it("push id increments inside one millisecond and sorts by time", async () => {
    await det(() => {
      const st = new PushIdState();
      const ids = [st.next(1_700_000_000_000), st.next(1_700_000_000_000), st.next(1_700_000_000_001), st.next(1_699_999_999_999)];
      expect(ids.every((x) => /^[-0-9A-Z_a-z]{20}$/.test(x))).toBe(true);
      expect(ids.slice().sort()).toEqual(ids);
      expect(decodePushId(ids[0]).timestampMs).toBe(1_700_000_000_000);
      expect(decodePushId(ids[3]).timestampMs).toBe(1_700_000_000_001);
    });
    expect(decodePushId("-" + "-".repeat(19)).timestampMs).toBe(0);
    expect(() => decodePushId("short")).toThrow();
    expect(() => decodePushId("a".repeat(19) + "!")).toThrow();
  });
  it("push id carry across the last random character", async () => {
    await withEnv({ random: () => new Uint8Array(12).fill(63) }, () => {
      const st = new PushIdState();
      st.next(10);
      expect(() => st.next(10)).toThrow(); // all 12 characters full: no room left
    });
  });
});

describe("Hashids", () => {
  it("matches the published examples", () => {
    expect(new Hashids("this is my salt").encode([12345n])).toBe("NkK9");
    expect(new Hashids().encode([1n, 2n, 3n])).toBe("o2fXhV");
    expect(new Hashids("this is my salt", 8).encode([1n])).toBe("gB0NV05e");
  });
  it("round trips with salt, min length and custom alphabet", () => {
    const h = new Hashids("pepper", 12, "0123456789abcdefghijklmnopqrstuvwxyz");
    for (const nums of [[0n], [1n, 2n, 3n], [9007199254740991n], [5n, 0n, 5n]]) {
      const id = h.encode(nums);
      expect(id.length).toBeGreaterThanOrEqual(12);
      expect(h.decode(id)).toEqual(nums);
    }
  });
  it("rejects bad input and decodes junk to nothing", () => {
    const h = new Hashids("salt");
    expect(() => h.encode([-1n])).toThrow();
    expect(() => h.encode([9007199254740992n])).toThrow();
    expect(() => new Hashids("", 0, "abc")).toThrow();
    expect(() => new Hashids("", 0, "abcdefghijklmnopqrstuvwxyzaa")).toThrow();
    expect(() => new Hashids("", 0, "abcdefghijklmn pqrstuvwxyz")).toThrow();
    expect(() => new Hashids("", 300)).toThrow();
    expect(h.decode("")).toEqual([]);
    expect(h.decode("!!!!")).toEqual([]);
    expect(h.decode("NkK9\u0000")).toEqual([]);
    expect(h.encode([])).toBe("");
  });
});

describe("Sqids", () => {
  it("matches the published examples", () => {
    const s = new Sqids();
    expect(s.encode([1n, 2n, 3n])).toBe("86Rf07");
    expect(s.decode("86Rf07")).toEqual([1n, 2n, 3n]);
    expect(s.encode([0n])).toBe("bM");
    expect(s.encode([1n])).toBe("Uk");
  });
  it("honours the minimum length and round trips", () => {
    const s = new Sqids(10);
    for (const nums of [[0n], [1n, 2n, 3n], [9007199254740991n, 0n]]) {
      const id = s.encode(nums);
      expect(id.length).toBeGreaterThanOrEqual(10);
      expect(s.decode(id)).toEqual(nums);
    }
  });
  it("skips IDs that contain a blocked word", () => {
    const s = new Sqids(0, "abcdefghijklmnopqrstuvwxyz", ["abc"]);
    for (let i = 0n; i < 300n; i += 1n) expect(s.encode([i, i + 1n]).includes("abc")).toBe(false);
  });
  it("rejects bad input and decodes junk to nothing", () => {
    const s = new Sqids();
    expect(() => s.encode([-1n])).toThrow();
    expect(() => s.encode([9007199254740992n])).toThrow();
    expect(() => new Sqids(0, "ab")).toThrow();
    expect(() => new Sqids(0, "abcc")).toThrow();
    expect(() => new Sqids(0, "abc\u00e9")).toThrow();
    expect(() => new Sqids(256)).toThrow();
    expect(s.decode("")).toEqual([]);
    expect(s.decode("!!")).toEqual([]);
    expect(s.decode("86Rf07x")).toEqual([]);
    expect(s.encode([])).toBe("");
  });
});
