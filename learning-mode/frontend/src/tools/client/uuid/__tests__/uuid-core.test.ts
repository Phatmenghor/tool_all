/* RFC 9562 test vectors (appendix A) and python uuid library vectors for the UUID core. */
import { describe, expect, it } from "vitest";
import { fromHex } from "../core/bytes";
import { withDeterministicEnv, withEnv } from "../core/env";
import {
  V7State,
  buildV1,
  buildV6,
  buildV7,
  buildV8,
  formatUuid,
  gregorianToUnix,
  gregorianTimestamp,
  inspectUuid,
  nameBased,
  namespaceBytes,
  parseUuid,
  variantOf,
  versionOf,
  maxUuid,
  nilUuid,
} from "../core/uuid";
import { utf8 } from "../core/bytes";

const ts = 0x1ec9414c232ab00n;
const node = fromHex("9f6bdeced846");

describe("RFC 9562 vectors", () => {
  it("v1 (appendix A.1)", () => {
    const u = buildV1({ timestamp: ts, clockSeq: 0x33c8, node });
    expect(formatUuid(u, { upper: true })).toBe("C232AB00-9414-11EC-B3C8-9F6BDECED846");
  });
  it("v6 (appendix A.2)", () => {
    const u = buildV6({ timestamp: ts, clockSeq: 0x33c8, node });
    expect(formatUuid(u, { upper: true })).toBe("1EC9414C-232A-6B00-B3C8-9F6BDECED846");
    expect(gregorianTimestamp(u)).toBe(ts);
  });
  it("v7 (appendix A.6)", () => {
    const u = buildV7(0x017f22e279b0, 0xcc3, 0x18c4dc0c0c07398fn);
    expect(formatUuid(u, { upper: true })).toBe("017F22E2-79B0-7CC3-98C4-DC0C0C07398F");
  });
  it("v8 time-based example (appendix B.1)", () => {
    const u = buildV8(fromHex("2489e9ad2ee20e008ec932d5f69181c0"));
    expect(formatUuid(u, { upper: true })).toBe("2489E9AD-2EE2-8E00-8EC9-32D5F69181C0");
  });
  it("v3 and v5 name based (appendix A.3/A.4 and python uuid)", () => {
    const dns = namespaceBytes("dns");
    expect(formatUuid(nameBased(3, dns, utf8("www.example.com")))).toBe("5df41881-3aed-3515-88a7-2f4a814cf09e");
    expect(formatUuid(nameBased(5, dns, utf8("www.example.com")))).toBe("2ed6657d-e927-568b-95e1-2665a8aea6a2");
    expect(formatUuid(nameBased(3, dns, utf8("python.org")))).toBe("6fa459ea-ee8a-3ca4-894e-db77e160355e");
    expect(formatUuid(nameBased(5, dns, utf8("python.org")))).toBe("886313e1-3b8a-5372-9b90-0c9aee199e5d");
  });
  it("nil and max", () => {
    expect(formatUuid(nilUuid())).toBe("00000000-0000-0000-0000-000000000000");
    expect(formatUuid(maxUuid(), { upper: true })).toBe("FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF");
  });
});

describe("parsing and inspection", () => {
  it("accepts standard, compact, braced and urn forms", () => {
    for (const s of [
      "5df41881-3aed-3515-88a7-2f4a814cf09e",
      "5df418813aed351588a72f4a814cf09e",
      "{5DF41881-3AED-3515-88A7-2F4A814CF09E}",
      "urn:uuid:5df41881-3aed-3515-88a7-2f4a814cf09e",
    ]) {
      expect(formatUuid(parseUuid(s).bytes)).toBe("5df41881-3aed-3515-88a7-2f4a814cf09e");
    }
  });
  it("rejects hostile or malformed input", () => {
    for (const s of [
      "",
      "xyz",
      "5df41881-3aed-3515-88a7-2f4a814cf09",
      "5df41881-3aed-3515-88a7-2f4a814cf09e0",
      "5df41881_3aed_3515_88a7_2f4a814cf09e",
      "\u0000".repeat(36),
      "{5df41881-3aed-3515-88a7-2f4a814cf09e",
      "g".repeat(32),
    ])
      expect(() => parseUuid(s), JSON.stringify(s)).toThrow();
  });
  it("extracts time from v1, v6, v7", () => {
    const v1 = buildV1({ timestamp: ts, clockSeq: 0x33c8, node });
    const i = inspectUuid(v1);
    expect(i.version).toBe(1);
    expect(i.variant).toBe("rfc9562");
    expect(i.timestampIso).toBe("2022-02-22T19:22:22.000Z");
    expect(i.clockSeq).toBe(0x33c8);
    expect(inspectUuid(buildV7(0x017f22e279b0, 0xcc3, 1n)).timestampIso).toBe("2022-02-22T19:22:22.000Z");
    expect(gregorianToUnix(ts).ms).toBe(1645557742000);
  });
  it("detects variants", () => {
    expect(variantOf(fromHex("00000000000000007000000000000000"))).toBe("ncs");
    expect(variantOf(fromHex("000000000000000080000000000000ff"))).toBe("rfc9562");
    expect(variantOf(fromHex("0000000000000000c0000000000000ff"))).toBe("microsoft");
    expect(variantOf(fromHex("0000000000000000e0000000000000ff"))).toBe("future");
    expect(versionOf(buildV7(1, 0, 0n))).toBe(7);
  });
});

describe("monotonic v7", () => {
  it("is strictly increasing across 20,000 values in one millisecond and stays valid", async () => {
    await withDeterministicEnv(() => {
      const st = new V7State();
      let prev = "";
      for (let i = 0; i < 20000; i += 1) {
        const u = formatUuid(st.next(1_700_000_000_000));
        expect(u > prev).toBe(true);
        prev = u;
      }
    });
  });
  it("uses the injected clock", async () => {
    await withEnv({ now: () => 0x017f22e279b0 }, () => {
      expect(formatUuid(new V7State().next()).startsWith("017f22e2-79b0-7")).toBe(true);
    });
  });
});
