/* UUID Generators (17 tools): RFC 9562 versions 1 to 8, GUID, nil, max, namespace, custom, sequential, time-based, name-based, bulk and list. */
import type { Opts } from "../../shared/opts";
import { fromHex, toHex, utf8 } from "../core/bytes";
import { generateChunked } from "../core/chunk";
import { env } from "../core/env";
import { LIMITS, fail } from "../core/errors";
import { fmtAll, formatOpts } from "../core/format";
import { defineTool, countOpt, out, sel, type IdOption, type IdTool } from "../core/spec";
import {
  NAMESPACES,
  TimeState,
  V7State,
  buildV1,
  buildV4,
  buildV6,
  buildV8,
  maxUuid,
  nameBased,
  namespaceBytes,
  nilUuid,
  formatUuid,
  stamp,
  inspectUuid,
  type Uuid,
} from "../core/uuid";

const nsOpt: IdOption = {
  name: "namespace",
  type: "text",
  default: "dns",
  desc: ["Namespace: dns, url, oid, x500 or any UUID.", "Namespace៖ dns, url, oid, x500 ឬ UUID ណាមួយ។"],
};
const namesOpt: IdOption = {
  name: "name",
  type: "textarea",
  required: true,
  default: "www.example.com",
  desc: ["Names to hash, one per line; each gives one UUID.", "ឈ្មោះដែលត្រូវហាស មួយក្នុងមួយបន្ទាត់ ឈ្មោះនីមួយៗផ្តល់ UUID មួយ។"],
};
const nodeOpt: IdOption = { name: "node", type: "text", default: "" };
const countO = countOpt(1);
const tsOpt: IdOption = { name: "timestamp", type: "number", min: 0, max: 2 ** 48 - 1 };

const nodeOf = (o: Opts): Uint8Array | undefined => {
  const raw = (o.str("node", "") ?? "").replace(/[:\-\s]/g, "");
  if (!raw) return undefined;
  if (!/^[0-9a-fA-F]{12}$/.test(raw)) fail("invalidNode");
  return fromHex(raw);
};
const nowOf = (o: Opts): number => o.int("timestamp", null, 0, 2 ** 48 - 1) ?? env.now();
const result = (list: Uuid[], o: Opts, version: string, extra: Record<string, unknown> = {}) =>
  out(fmtAll(o, list).join("\n"), "uuids.txt", { count: list.length, version, ...extra });

async function timeBased(o: Opts, v6: boolean) {
  const n = o.int("count", 1, 1, LIMITS.maxItems);
  const st = new TimeState(nodeOf(o));
  const now = nowOf(o);
  const list = await generateChunked(n, () => (v6 ? buildV6 : buildV1)(st.next(now)));
  return result(list, o, v6 ? "6" : "1", { node: toHex(st.node), clockSeq: st.clockSeq });
}

async function v7(o: Opts, monotonic = true) {
  const n = o.int("count", 1, 1, LIMITS.maxItems);
  const st = new V7State();
  const now = nowOf(o);
  const list = await generateChunked(n, () => (monotonic ? st.next(now) : st.next(env.now())));
  return result(list, o, "7", { timestampMs: now });
}

const names = (o: Opts): Uint8Array[] => {
  const list = (o.str("name", "", false, null, 1_000_000) ?? "").split(/\r?\n/).filter((s) => s !== "");
  if (list.length === 0) fail("nameRequired");
  if (list.length > LIMITS.maxItems) fail("countOutOfRange", { max: LIMITS.maxItems });
  return list.map(utf8);
};
const nameBasedRun = (o: Opts, version: 3 | 5) => {
  const ns = namespaceBytes(o.str("namespace", "dns") ?? "dns");
  const list = names(o).map((n) => nameBased(version, ns, n));
  return result(list, o, String(version), { namespace: formatUuid(ns), deterministic: true });
};

const MS_TS_PATTERN_RE = /^[0-9a-fA-Fxy-]+$/;

/** Template pattern: x = random hex digit, y = random 8/9/a/b, any hex digit or hyphen stays literal. */
function fromPattern(pattern: string): Uuid {
  const compact = pattern.replace(/-/g, "");
  if (compact.length !== 32 || !MS_TS_PATTERN_RE.test(pattern)) fail("invalidPattern");
  const rnd = env.random(32);
  let hex = "";
  [...compact.toLowerCase()].forEach((c, i) => {
    if (c === "x") hex += (rnd[i] & 15).toString(16);
    else if (c === "y") hex += (8 + (rnd[i] & 3)).toString(16);
    else hex += c;
  });
  return fromHex(hex);
}

const COMB_STYLES = ["v7", "v6", "comb-suffix", "comb-prefix"] as const;
function sequential(o: Opts, style: (typeof COMB_STYLES)[number], count: number): Uuid[] {
  const now = nowOf(o);
  if (style === "v7") {
    const st = new V7State();
    return Array.from({ length: count }, () => st.next(now));
  }
  if (style === "v6") {
    const st = new TimeState();
    return Array.from({ length: count }, () => buildV6(st.next(now)));
  }
  // COMB: 10 random bytes plus a 6-byte counter-extended millisecond timestamp (suffix sorts like SQL Server, prefix like a plain byte sort)
  let last = BigInt(now) << 8n;
  return Array.from({ length: count }, () => {
    last += 1n;
    const ts = new Uint8Array(6);
    for (let i = 5, v = last; i >= 0; i -= 1, v >>= 8n) ts[i] = Number(v & 0xffn);
    const r = env.random(10);
    const b = new Uint8Array(16);
    if (style === "comb-suffix") {
      b.set(r, 0);
      b.set(ts, 10);
    } else {
      b.set(ts, 0);
      b.set(r, 6);
    }
    return stamp(b, 4);
  });
}

const sampleNames = "www.example.com\npython.org";

export const uuidGenTools: Record<string, IdTool> = {
  "uuid-v1-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត UUID v1",
    overview: [
      "Creates RFC 9562 version 1 UUIDs from a 60-bit Gregorian timestamp, a 14-bit clock sequence and a node.",
      "បង្កើត UUID កំណែ 1 តាម RFC 9562 ពីពេលវេលា Gregorian ៦០ ប៊ីត លំដាប់នាឡិកា ១៤ ប៊ីត និង node។",
    ],
    use: [
      "you need time-based UUIDs whose creation time can be read back, for example for audit trails or legacy systems.",
      "អ្នកត្រូវការ UUID តាមពេលវេលាដែលអាចអានពេលបង្កើតត្រឡប់វិញ ឧទាហរណ៍សម្រាប់ audit trail ឬប្រព័ន្ធចាស់។",
    ],
    limit: [
      "No real MAC address is read: the node is random with the multicast bit set (RFC 9562 section 6.10), and v1 leaks its creation time. Prefer v7 for new designs.",
      "មិនអាន MAC ពិតទេ៖ node ចៃដន្យដោយបើកប៊ីត multicast (RFC 9562 ផ្នែក 6.10) ហើយ v1 បង្ហាញពេលបង្កើត។ សម្រាប់ការរចនាថ្មីសូមប្រើ v7។",
    ],
    options: [countO, nodeOpt, tsOpt, ...formatOpts],
    samples: [{ count: 3 }, { count: 2, node: "9f6bdeced846", timestamp: 1645557742000, uppercase: true }],
    related: ["uuid-v6-generator", "uuid-v7-generator", "uuid-timestamp-extractor"],
    refs: ["rfc9562"],
    volatile: true,
    verify: 'python3 -c "import uuid,sys; u=uuid.UUID(sys.argv[1]); print(u.version, u.time, u.node)" <uuid>',
    run: (o) => timeBased(o, false),
  }),
  "uuid-v3-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត UUID v3",
    overview: [
      "Creates version 3 UUIDs: the MD5 hash of a namespace UUID followed by a name, with version and variant bits set.",
      "បង្កើត UUID កំណែ 3៖ MD5 នៃ namespace UUID តាមដោយឈ្មោះ ដោយកំណត់ប៊ីតកំណែ និង variant។",
    ],
    use: [
      "you need the same UUID every time for the same name, and an existing system already uses MD5-based v3.",
      "អ្នកត្រូវការ UUID ដដែលរាល់ពេលសម្រាប់ឈ្មោះដូចគ្នា ហើយប្រព័ន្ធមានស្រាប់ប្រើ v3 ផ្អែកលើ MD5 រួចហើយ។",
    ],
    limit: [
      "Deterministic: the same namespace and name always give the same UUID, so it is not random and not secret. MD5 is weak, use v5 for new work.",
      "កំណត់ជាក់លាក់៖ namespace និងឈ្មោះដូចគ្នាផ្តល់ UUID ដូចគ្នាជានិច្ច ដូច្នេះមិនចៃដន្យ និងមិនសម្ងាត់ទេ។ MD5 ខ្សោយ សម្រាប់ការងារថ្មីសូមប្រើ v5។",
    ],
    options: [nsOpt, namesOpt, ...formatOpts],
    samples: [
      { namespace: "dns", name: "www.example.com" },
      { namespace: "url", name: sampleNames, uppercase: true },
    ],
    related: ["uuid-v5-generator", "name-based-uuid-generator", "uuid-namespace-reference"],
    refs: ["rfc9562"],
    verify: "python3 -c \"import uuid; print(uuid.uuid3(uuid.NAMESPACE_DNS, 'www.example.com'))\"",
    run: (o) => nameBasedRun(o, 3),
  }),
  "uuid-v4-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត UUID v4",
    overview: [
      "Creates version 4 UUIDs: 122 random bits from crypto.getRandomValues with the version and variant bits set.",
      "បង្កើត UUID កំណែ 4៖ ប៊ីតចៃដន្យ ១២២ ពី crypto.getRandomValues ដោយកំណត់ប៊ីតកំណែ និង variant។",
    ],
    use: [
      "you need unpredictable identifiers for records, requests or files and no ordering is required.",
      "អ្នកត្រូវការលេខសម្គាល់មិនអាចទាយបានសម្រាប់កំណត់ត្រា សំណើ ឬឯកសារ ហើយមិនត្រូវការលំដាប់។",
    ],
    limit: [
      "Random, not guaranteed unique: two v4 UUIDs clash with probability about 2^-122 per pair, which is negligible but not zero. Random v4 keys fragment B-tree indexes; v7 is friendlier.",
      "ចៃដន្យ មិនធានាភាពមិនស្ទួនទេ៖ UUID v4 ពីរបុកគ្នាប្រហែល 2^-122 ក្នុងមួយគូ តិចតួចណាស់ប៉ុន្តែមិនមែនសូន្យ។ គន្លឹះ v4 ចៃដន្យបំបែក B-tree index; v7 ស័ក្តិសមជាង។",
    ],
    options: [countO, ...formatOpts],
    samples: [{ count: 3 }, { count: 2, uppercase: true, braces: true }],
    related: ["uuid-v7-generator", "bulk-uuid-generator", "uuid-collision-probability-calculator"],
    refs: ["rfc9562", "webcrypto"],
    volatile: true,
    verify:
      "python3 -c \"import uuid,sys; u=uuid.UUID(sys.argv[1]); assert u.version==4 and u.variant==uuid.RFC_4122; print('ok')\" <uuid>",
    run: async (o) => result(await generateChunked(o.int("count", 1, 1, LIMITS.maxItems), () => buildV4()), o, "4"),
  }),
  "uuid-v5-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត UUID v5",
    overview: [
      "Creates version 5 UUIDs: the SHA-1 hash of a namespace UUID followed by a name, truncated to 128 bits with version and variant bits set.",
      "បង្កើត UUID កំណែ 5៖ SHA-1 នៃ namespace UUID តាមដោយឈ្មោះ កាត់ត្រឹម ១២៨ ប៊ីត ដោយកំណត់ប៊ីតកំណែ និង variant។",
    ],
    use: [
      "you need a stable identifier derived from a name such as a domain, URL or natural key.",
      "អ្នកត្រូវការលេខសម្គាល់ថេរដែលបានមកពីឈ្មោះដូចជាដែន URL ឬគន្លឹះធម្មជាតិ។",
    ],
    limit: [
      "Deterministic and not secret: anyone who knows the namespace and name can recompute it, and names can be guessed. SHA-1 is used only for derivation, not for security.",
      "កំណត់ជាក់លាក់ និងមិនសម្ងាត់៖ អ្នកដឹង namespace និងឈ្មោះអាចគណនាឡើងវិញ ហើយឈ្មោះអាចទាយបាន។ SHA-1 ប្រើសម្រាប់បង្កើតតែប៉ុណ្ណោះ មិនមែនសុវត្ថិភាពទេ។",
    ],
    options: [nsOpt, namesOpt, ...formatOpts],
    samples: [
      { namespace: "dns", name: "www.example.com" },
      { namespace: "url", name: sampleNames, uppercase: true },
    ],
    related: ["uuid-v3-generator", "name-based-uuid-generator", "namespace-uuid-generator"],
    refs: ["rfc9562"],
    verify: "python3 -c \"import uuid; print(uuid.uuid5(uuid.NAMESPACE_DNS, 'www.example.com'))\"",
    run: (o) => nameBasedRun(o, 5),
  }),
  "uuid-v6-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត UUID v6",
    overview: [
      "Creates version 6 UUIDs: the v1 timestamp reordered most significant first so values sort by creation time.",
      "បង្កើត UUID កំណែ 6៖ ពេលវេលា v1 តម្រៀបឡើងវិញចាប់ពីខ្ពស់បំផុត ដូច្នេះតម្លៃតម្រៀបតាមពេលបង្កើត។",
    ],
    use: [
      "you must stay compatible with v1 timestamps and node ids but want database-friendly sorting.",
      "អ្នកត្រូវតែឆបគ្នាជាមួយពេលវេលា v1 និង node id ប៉ុន្តែចង់បានការតម្រៀបស័ក្តិសមមូលដ្ឋានទិន្នន័យ។",
    ],
    limit: [
      "Random node (multicast bit set), no MAC address is read. RFC 9562 recommends v7 for new systems; v6 exists for v1 compatibility.",
      "node ចៃដន្យ (បើកប៊ីត multicast) មិនអាន MAC ទេ។ RFC 9562 ណែនាំ v7 សម្រាប់ប្រព័ន្ធថ្មី; v6 មានសម្រាប់ភាពឆបគ្នា v1។",
    ],
    options: [countO, nodeOpt, tsOpt, ...formatOpts],
    samples: [{ count: 3 }, { count: 2, node: "9f6bdeced846", timestamp: 1645557742000 }],
    related: ["uuid-v1-generator", "uuid-v1-to-uuid-v6-converter", "uuid-v7-generator"],
    refs: ["rfc9562"],
    volatile: true,
    run: (o) => timeBased(o, true),
  }),
  "uuid-v7-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត UUID v7",
    overview: [
      "Creates version 7 UUIDs: a 48-bit Unix millisecond timestamp followed by random bits, so values sort by creation time.",
      "បង្កើត UUID កំណែ 7៖ ពេលវេលា Unix មីលីវិនាទី ៤៨ ប៊ីត តាមដោយប៊ីតចៃដន្យ ដូច្នេះតម្លៃតម្រៀបតាមពេលបង្កើត។",
    ],
    use: [
      "you want database primary keys that are unique enough across services and still insert in index order.",
      "អ្នកចង់បាន primary key មូលដ្ឋានទិន្នន័យដែលមិនស្ទួនគ្រប់គ្រាន់រវាងសេវាកម្ម ហើយនៅតែបញ្ចូលតាមលំដាប់ index។",
    ],
    limit: [
      "Embeds the creation time in the clear, so do not use it where that leaks information. Monotonic mode keeps order inside one run only; separate runs and machines are not coordinated and uniqueness is probabilistic.",
      "បង្កប់ពេលបង្កើតជាអត្ថបទច្បាស់ ដូច្នេះកុំប្រើកន្លែងដែលបង្ហាញព័ត៌មាន។ របៀប monotonic រក្សាលំដាប់ក្នុងការដំណើរការមួយប៉ុណ្ណោះ; ការដំណើរការផ្សេង និងម៉ាស៊ីនផ្សេងមិនត្រូវបានសម្របសម្រួលទេ ហើយភាពមិនស្ទួនជាប្រូបាប៊ីលីតេ។",
    ],
    options: [countO, tsOpt, ...formatOpts],
    samples: [{ count: 3 }, { count: 3, timestamp: 1645557742000 }],
    related: ["uuid-v4-vs-uuid-v7", "sequential-uuid-generator", "uuid-timestamp-extractor"],
    refs: ["rfc9562"],
    volatile: true,
    run: (o) => v7(o),
  }),
  "uuid-v8-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត UUID v8",
    overview: [
      "Creates version 8 UUIDs: 122 vendor-specific bits you supply (or random fill) with the version and variant bits set.",
      "បង្កើត UUID កំណែ 8៖ ប៊ីតជាក់លាក់អ្នកលក់ ១២២ ដែលអ្នកផ្តល់ (ឬបំពេញចៃដន្យ) ដោយកំណត់ប៊ីតកំណែ និង variant។",
    ],
    use: [
      "you need a custom layout, such as an embedded shard id or timestamp, that stays a valid UUID.",
      "អ្នកត្រូវការរចនាសម្ព័ន្ធផ្ទាល់ខ្លួន ដូចជា shard id ឬពេលវេលាបង្កប់ ដែលនៅតែជា UUID ត្រឹមត្រូវ។",
    ],
    limit: [
      "The meaning of the custom bits is yours alone: RFC 9562 defines no uniqueness or ordering for v8. Version and variant bits overwrite the corresponding bits of your data.",
      "អត្ថន័យនៃប៊ីតផ្ទាល់ខ្លួនជារបស់អ្នកតែម្នាក់៖ RFC 9562 មិនកំណត់ភាពមិនស្ទួន ឬលំដាប់សម្រាប់ v8 ទេ។ ប៊ីតកំណែ និង variant សរសេរជាន់ប៊ីតត្រូវគ្នានៃទិន្នន័យរបស់អ្នក។",
    ],
    options: [
      sel("mode", ["custom", "time-ordered"], "custom"),
      {
        name: "data",
        type: "text",
        default: "",
        desc: [
          "Up to 32 hex digits of custom data (padded with random bits when shorter).",
          "ខ្ទង់ hex រហូតដល់ ៣២ នៃទិន្នន័យផ្ទាល់ខ្លួន (បំពេញដោយប៊ីតចៃដន្យប្រសិនខ្លី)។",
        ],
      },
      countO,
      tsOpt,
      ...formatOpts,
    ],
    samples: [
      { mode: "custom", data: "2489E9AD2EE20E008EC932D5F69181C0" },
      { mode: "time-ordered", count: 2, timestamp: 1645557742000 },
    ],
    related: ["uuid-v7-generator", "custom-uuid-generator", "uuid-inspector"],
    refs: ["rfc9562"],
    volatile: true,
    run: async (o) => {
      const mode = o.choice("mode", ["custom", "time-ordered"] as const, "custom");
      const n = o.int("count", 1, 1, LIMITS.maxItems);
      const data = (o.str("data", "") ?? "").replace(/[-\s]/g, "");
      if (data.length > 32 || !/^[0-9a-fA-F]*$/.test(data) || data.length % 2) fail("invalidHex");
      const now = nowOf(o);
      const list = await generateChunked(n, () => {
        const b = env.random(16);
        if (mode === "time-ordered") b.set(fromHex(BigInt(now).toString(16).padStart(12, "0")), 0);
        else b.set(fromHex(data), 0);
        return buildV8(b);
      });
      return result(list, o, "8", { mode });
    },
  }),
  "guid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត GUID",
    overview: [
      "Creates random GUIDs (version 4 UUIDs) in the Microsoft text formats D, N, B, P and X.",
      "បង្កើត GUID ចៃដន្យ (UUID កំណែ 4) ក្នុងទម្រង់អត្ថបទ Microsoft គឺ D, N, B, P និង X។",
    ],
    use: [
      "you work with .NET, COM, Windows registry or SQL Server and need the exact GUID text style they expect.",
      "អ្នកធ្វើការជាមួយ .NET, COM, Windows registry ឬ SQL Server ហើយត្រូវការរចនាបថអត្ថបទ GUID ដែលពួកគេរំពឹង។",
    ],
    limit: [
      "A GUID is a UUID with Microsoft byte order in its binary form; this tool only writes text. Random GUIDs are not guaranteed unique and are not secrets.",
      "GUID គឺជា UUID ដែលមានលំដាប់បៃ Microsoft ក្នុងទម្រង់ binary; ឧបករណ៍នេះសរសេរតែអត្ថបទ។ GUID ចៃដន្យមិនធានាភាពមិនស្ទួន ហើយមិនមែនសម្ងាត់ទេ។",
    ],
    options: [sel("format", ["D", "N", "B", "P", "X"], "D"), countO, { name: "uppercase", type: "boolean", default: false }],
    samples: [
      { format: "D", count: 2 },
      { format: "X", count: 1, uppercase: true },
    ],
    related: ["uuid-to-guid", "guid-reference", "uuid-v4-generator"],
    refs: ["guid", "rfc9562"],
    volatile: true,
    verify: "pwsh -c \"[guid]::NewGuid().ToString('D')\"",
    run: async (o) => {
      const f = o.choice("format", ["D", "N", "B", "P", "X"] as const, "D");
      const up = o.bool("uppercase", false);
      const list = await generateChunked(o.int("count", 1, 1, LIMITS.maxItems), () => {
        const b = buildV4();
        const h = toHex(b);
        const d = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
        let s = d;
        if (f === "N") s = h;
        else if (f === "B") s = `{${d}}`;
        else if (f === "P") s = `(${d})`;
        else if (f === "X") {
          const pair = (i: number) => `0x${h.slice(i, i + 2)}`;
          s = `{0x${h.slice(0, 8)},0x${h.slice(8, 12)},0x${h.slice(12, 16)},{${[16, 18, 20, 22, 24, 26, 28, 30].map(pair).join(",")}}}`;
        }
        return up ? s.toUpperCase().replace(/0X/g, "0x") : s;
      });
      return out(list.join("\n"), "guids.txt", { count: list.length, format: f });
    },
  }),
  "nil-uuid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត Nil UUID",
    overview: [
      "Writes the Nil UUID, all 128 bits zero, as defined in RFC 9562 section 5.9.",
      "សរសេរ Nil UUID ដែលប៊ីតទាំង ១២៨ ជាសូន្យ តាមនិយមន័យ RFC 9562 ផ្នែក 5.9។",
    ],
    use: [
      "you need a well-known placeholder meaning no UUID, for example an unset foreign key in a test fixture.",
      "អ្នកត្រូវការតម្លៃជំនួសដែលគេស្គាល់ មានន័យថាគ្មាន UUID ឧទាហរណ៍ foreign key មិនកំណត់ក្នុង fixture តេស្ត។",
    ],
    limit: [
      "Constant value, not an identifier of anything. Do not store it as a real record key.",
      "តម្លៃថេរ មិនមែនជាលេខសម្គាល់របស់អ្វីទេ។ កុំរក្សាទុកជាគន្លឹះកំណត់ត្រាពិត។",
    ],
    options: [...formatOpts],
    samples: [{}, { uppercase: true, braces: true }],
    related: ["max-uuid-generator", "uuid-validator", "uuid-reference"],
    refs: ["rfc9562"],
    run: (o) => result([nilUuid()], o, "nil"),
  }),
  "max-uuid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត Max UUID",
    overview: [
      "Writes the Max UUID, all 128 bits one, as defined in RFC 9562 section 5.10.",
      "សរសេរ Max UUID ដែលប៊ីតទាំង ១២៨ ជាមួយ តាមនិយមន័យ RFC 9562 ផ្នែក 5.10។",
    ],
    use: [
      "you need an upper bound sentinel, for example the end of a range scan over UUID keys.",
      "អ្នកត្រូវការតម្លៃកំណត់ព្រំដែនខាងលើ ឧទាហរណ៍ចុងបញ្ចប់នៃការស្កេនជួរលើគន្លឹះ UUID។",
    ],
    limit: [
      "Constant value, not an identifier of anything. Do not store it as a real record key.",
      "តម្លៃថេរ មិនមែនជាលេខសម្គាល់របស់អ្វីទេ។ កុំរក្សាទុកជាគន្លឹះកំណត់ត្រាពិត។",
    ],
    options: [...formatOpts],
    samples: [{}, { uppercase: true, hyphens: false }],
    related: ["nil-uuid-generator", "uuid-sorter", "uuid-reference"],
    refs: ["rfc9562"],
    run: (o) => result([maxUuid()], o, "max"),
  }),
  "namespace-uuid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត Namespace UUID",
    overview: [
      "Mints a namespace UUID for your own v3 or v5 identifiers: derived from a name under a parent namespace, or random.",
      "បង្កើត namespace UUID សម្រាប់ v3 ឬ v5 របស់អ្នក៖ បានមកពីឈ្មោះក្រោម namespace មេ ឬចៃដន្យ។",
    ],
    use: [
      "you want one fixed UUID per application or tenant to use as the namespace for all name-based UUIDs.",
      "អ្នកចង់បាន UUID ថេរមួយក្នុងមួយកម្មវិធី ឬ tenant ដើម្បីប្រើជា namespace សម្រាប់ UUID តាមឈ្មោះទាំងអស់។",
    ],
    limit: [
      "The predefined DNS, URL, OID and X.500 namespaces are listed for reference only. A namespace you mint here is not registered anywhere; keep it in your code.",
      "namespace DNS URL OID និង X.500 ដែលកំណត់ជាមុនរាយសម្រាប់យោងតែប៉ុណ្ណោះ។ namespace ដែលអ្នកបង្កើតទីនេះមិនបានចុះបញ្ជីនៅកន្លែងណាទេ; រក្សាទុកក្នុងកូដរបស់អ្នក។",
    ],
    options: [
      sel("mode", ["derive", "random"], "derive"),
      { name: "name", type: "text", default: "my-app" },
      nsOpt,
      sel("version", ["5", "3"], "5"),
      ...formatOpts,
    ],
    samples: [{ mode: "derive", name: "my-app", namespace: "dns" }, { mode: "random" }],
    related: ["uuid-namespace-reference", "uuid-v5-generator", "uuid-namespace-inspector"],
    refs: ["rfc9562"],
    volatile: true,
    run: (o) => {
      const mode = o.choice("mode", ["derive", "random"] as const, "derive");
      let u: Uuid;
      if (mode === "random") u = buildV4();
      else {
        const name = o.str("name", "", true) ?? "";
        u = nameBased(
          o.choice("version", ["5", "3"] as const, "5") === "5" ? 5 : 3,
          namespaceBytes(o.str("namespace", "dns") ?? "dns"),
          utf8(name),
        );
      }
      return out(`${fmtAll(o, [u])[0]}\n`, "namespace.txt", {
        mode,
        predefined: Object.entries(NAMESPACES)
          .map(([k, v]) => `${k}=${v}`)
          .join(" "),
      });
    },
  }),
  "custom-uuid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត UUID ផ្ទាល់ខ្លួន",
    overview: [
      "Fills a UUID template: x becomes a random hex digit, y a random 8, 9, a or b, and fixed hex digits stay as written.",
      "បំពេញគំរូ UUID៖ x ក្លាយជាខ្ទង់ hex ចៃដន្យ y ជា 8 9 a ឬ b ចៃដន្យ ហើយខ្ទង់ hex ថេរនៅដដែល។",
    ],
    use: [
      "you need UUID-shaped identifiers with a fixed prefix or a pinned version, for fixtures and migrations.",
      "អ្នកត្រូវការលេខសម្គាល់រាងដូច UUID ដែលមានបុព្វបទថេរ ឬកំណែជាប់ សម្រាប់ fixture និងការផ្លាស់ប្តូរទិន្នន័យ។",
    ],
    limit: [
      "Values only count as RFC 9562 UUIDs when your pattern sets a valid version and variant; the result reports the version and variant it found.",
      "តម្លៃចាត់ជា UUID តាម RFC 9562 លុះត្រាតែគំរូកំណត់កំណែ និង variant ត្រឹមត្រូវ; លទ្ធផលរាយការណ៍កំណែ និង variant ដែលរកឃើញ។",
    ],
    options: [
      {
        name: "pattern",
        type: "text",
        default: "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx",
        required: true,
        desc: [
          "32 characters (hyphens optional): hex digits stay, x is random hex, y is random 8-b.",
          "តួអក្សរ ៣២ (សញ្ញាដកជាជម្រើស)៖ ខ្ទង់ hex នៅដដែល x ជា hex ចៃដន្យ y ជា 8-b ចៃដន្យ។",
        ],
      },
      countO,
      ...formatOpts,
    ],
    samples: [
      { pattern: "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx", count: 2 },
      { pattern: "00000000-0000-7xxx-yxxx-xxxxxxxxxxxx", count: 2, uppercase: true },
    ],
    related: ["uuid-v8-generator", "uuid-format-checker", "uuid-inspector"],
    refs: ["rfc9562"],
    volatile: true,
    run: async (o) => {
      const pattern = o.str("pattern", "", true) ?? "";
      const list = await generateChunked(o.int("count", 1, 1, LIMITS.maxItems), () => fromPattern(pattern));
      const sample = inspectUuid(list[0]);
      return result(list, o, String(sample.version), { variant: sample.variant });
    },
  }),
  "sequential-uuid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត UUID តាមលំដាប់",
    overview: [
      "Creates UUIDs that sort in creation order: v7, v6 or a COMB style with the timestamp at the start or the end.",
      "បង្កើត UUID ដែលតម្រៀបតាមលំដាប់បង្កើត៖ v7 v6 ឬរចនាបថ COMB ដែលពេលវេលានៅដើម ឬចុង។",
    ],
    use: ["you want to reduce index fragmentation in a table keyed by UUID.", "អ្នកចង់កាត់បន្ថយការបែក index ក្នុងតារាងដែលមានគន្លឹះ UUID។"],
    limit: [
      "Order is guaranteed only inside one run; other browsers, servers and later runs are not coordinated. Sorting rules differ by database (SQL Server compares the last bytes of a uniqueidentifier first).",
      "លំដាប់ត្រូវបានធានាក្នុងការដំណើរការមួយប៉ុណ្ណោះ; កម្មវិធីរុករក ម៉ាស៊ីនមេ និងការដំណើរការក្រោយមិនត្រូវបានសម្របសម្រួលទេ។ ច្បាប់តម្រៀបខុសគ្នាតាមមូលដ្ឋានទិន្នន័យ (SQL Server ប្រៀបធៀបបៃចុងនៃ uniqueidentifier មុន)។",
    ],
    options: [sel("style", [...COMB_STYLES], "v7"), countO, tsOpt, ...formatOpts],
    samples: [
      { style: "v7", count: 3 },
      { style: "comb-suffix", count: 3, timestamp: 1645557742000 },
    ],
    related: ["uuid-v7-generator", "sql-server-newsequentialid-reference", "database-primary-key-comparison"],
    refs: ["rfc9562", "sqlserver"],
    volatile: true,
    run: async (o) => {
      const style = o.choice("style", COMB_STYLES, "v7");
      const n = o.int("count", 1, 1, LIMITS.maxItems);
      return result(sequential(o, style, n), o, style);
    },
  }),
  "time-based-uuid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត UUID តាមពេលវេលា",
    overview: [
      "One entry point for the three time-based versions: v1, v6 and v7, with an optional fixed timestamp.",
      "ចំណុចចូលតែមួយសម្រាប់កំណែតាមពេលវេលាទាំងបី៖ v1 v6 និង v7 ដោយអាចកំណត់ពេលវេលាថេរ។",
    ],
    use: [
      "you compare the three layouts side by side or need a time-based UUID for a chosen instant.",
      "អ្នកប្រៀបធៀបរចនាសម្ព័ន្ធទាំងបីជាមួយគ្នា ឬត្រូវការ UUID តាមពេលវេលាសម្រាប់ពេលដែលបានជ្រើស។",
    ],
    limit: [
      "All three reveal the creation time. A timestamp you set is only a value in the bytes and does not prove when a record was created.",
      "ទាំងបីបង្ហាញពេលបង្កើត។ ពេលវេលាដែលអ្នកកំណត់គ្រាន់តែជាតម្លៃក្នុងបៃ មិនបញ្ជាក់ពេលបង្កើតកំណត់ត្រាពិតទេ។",
    ],
    options: [sel("version", ["7", "6", "1"], "7"), countO, nodeOpt, tsOpt, ...formatOpts],
    samples: [
      { version: "7", count: 2 },
      { version: "1", count: 2, timestamp: 1645557742000, node: "9f6bdeced846" },
    ],
    related: ["uuid-v1-generator", "uuid-v6-generator", "uuid-v7-generator"],
    refs: ["rfc9562"],
    volatile: true,
    run: (o) => {
      const v = o.choice("version", ["7", "6", "1"] as const, "7");
      return v === "7" ? v7(o) : timeBased(o, v === "6");
    },
  }),
  "name-based-uuid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត UUID តាមឈ្មោះ",
    overview: [
      "Creates v3 (MD5) or v5 (SHA-1) UUIDs for many names at once under one namespace.",
      "បង្កើត UUID v3 (MD5) ឬ v5 (SHA-1) សម្រាប់ឈ្មោះច្រើនក្នុងពេលតែមួយក្រោម namespace មួយ។",
    ],
    use: [
      "you map a list of stable keys, such as emails or URLs, to deterministic UUIDs.",
      "អ្នកផ្គូផ្គងបញ្ជីគន្លឹះថេរ ដូចជាអ៊ីមែល ឬ URL ទៅ UUID កំណត់ជាក់លាក់។",
    ],
    limit: [
      "Deterministic and reversible by guessing: do not derive a UUID from a secret or personal data you want to hide.",
      "កំណត់ជាក់លាក់ ហើយអាចបញ្ច្រាសដោយការទាយ៖ កុំបង្កើត UUID ពីសម្ងាត់ ឬទិន្នន័យផ្ទាល់ខ្លួនដែលចង់លាក់។",
    ],
    options: [sel("version", ["5", "3"], "5"), nsOpt, namesOpt, ...formatOpts],
    samples: [
      { version: "5", namespace: "dns", name: sampleNames },
      { version: "3", namespace: "url", name: "https://example.com/a\nhttps://example.com/b" },
    ],
    related: ["uuid-v5-generator", "uuid-v3-generator", "uuid-namespace-inspector"],
    refs: ["rfc9562"],
    run: (o) => nameBasedRun(o, o.choice("version", ["5", "3"] as const, "5") === "5" ? 5 : 3),
  }),
  "bulk-uuid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត UUID ជាបណ្តុំ",
    overview: [
      "Generates up to 100,000 UUIDs of version 1, 4, 6 or 7 in one run, in slices so the tab stays responsive.",
      "បង្កើត UUID រហូតដល់ ១០០,០០០ នៃកំណែ 1 4 6 ឬ 7 ក្នុងការដំណើរការមួយ ជាដុំៗដើម្បីឱ្យទំព័ររលូន។",
    ],
    use: [
      "you need large amounts of test data, seed files or load-test identifiers.",
      "អ្នកត្រូវការទិន្នន័យតេស្តច្រើន ឯកសារ seed ឬលេខសម្គាល់សម្រាប់តេស្តបន្ទុក។",
    ],
    limit: [
      "Hard cap of 100,000 per run. The report counts duplicates inside the run (expected 0) but cannot see any value outside it.",
      "កម្រិតអតិបរមា ១០០,០០០ ក្នុងមួយដង។ របាយការណ៍រាប់តម្លៃស្ទួនក្នុងការដំណើរការ (រំពឹង ០) ប៉ុន្តែមើលមិនឃើញតម្លៃខាងក្រៅ។",
    ],
    options: [sel("version", ["4", "7", "6", "1"], "4"), countOpt(1000), ...formatOpts],
    samples: [
      { version: "4", count: 3 },
      { version: "7", count: 5, hyphens: false },
    ],
    related: ["uuid-list-generator", "bulk-id-generator", "uuid-duplicate-finder"],
    refs: ["rfc9562", "webcrypto"],
    volatile: true,
    run: async (o) => {
      const v = o.choice("version", ["4", "7", "6", "1"] as const, "4");
      const n = o.int("count", 1000, 1, LIMITS.maxItems);
      const t7 = new V7State();
      const tt = new TimeState();
      const now = env.now();
      const list = await generateChunked(n, () =>
        v === "4" ? buildV4() : v === "7" ? t7.next(now) : v === "6" ? buildV6(tt.next(now)) : buildV1(tt.next(now)),
      );
      const text = fmtAll(o, list);
      return out(text.join("\n"), "uuids.txt", { count: n, version: v, duplicatesInRun: n - new Set(text).size });
    },
  }),
  "uuid-list-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតបញ្ជី UUID",
    overview: [
      "Generates a UUID list already shaped for use: plain lines, JSON array, CSV column, SQL IN list or quoted comma list.",
      "បង្កើតបញ្ជី UUID ដែលរៀបរួចសម្រាប់ប្រើ៖ បន្ទាត់ធម្មតា JSON array ជួរ CSV បញ្ជី SQL IN ឬបញ្ជីក្បៀសមានសញ្ញាសម្រង់។",
    ],
    use: [
      "you paste the list straight into a query, a config file or a spreadsheet.",
      "អ្នកបិទភ្ជាប់បញ្ជីដោយផ្ទាល់ក្នុងសំណួរ ឯកសារកំណត់រចនាសម្ព័ន្ធ ឬតារាងគណនា។",
    ],
    limit: [
      "Values are random or time-based and not guaranteed unique across runs; SQL output uses plain single quotes, so keep it to UUID values only.",
      "តម្លៃចៃដន្យ ឬតាមពេលវេលា ហើយមិនធានាភាពមិនស្ទួនរវាងការដំណើរការទេ; លទ្ធផល SQL ប្រើសញ្ញាសម្រង់តែមួយធម្មតា ដូច្នេះរក្សាតែតម្លៃ UUID។",
    ],
    options: [
      sel("version", ["4", "7"], "4"),
      countOpt(5),
      sel("style", ["lines", "json", "csv", "sql-in", "quoted"], "lines"),
      ...formatOpts,
    ],
    samples: [
      { version: "4", count: 3, style: "json" },
      { version: "7", count: 3, style: "sql-in" },
    ],
    related: ["bulk-uuid-generator", "id-list-to-json", "id-list-to-sql-insert"],
    refs: ["rfc9562"],
    volatile: true,
    run: async (o) => {
      const v = o.choice("version", ["4", "7"] as const, "4");
      const style = o.choice("style", ["lines", "json", "csv", "sql-in", "quoted"] as const, "lines");
      const n = o.int("count", 5, 1, LIMITS.maxItems);
      const st = new V7State();
      const now = env.now();
      const list = fmtAll(o, await generateChunked(n, () => (v === "7" ? st.next(now) : buildV4())));
      const text =
        style === "json"
          ? JSON.stringify(list, null, 2)
          : style === "csv"
            ? `uuid\n${list.join("\n")}`
            : style === "sql-in"
              ? `(${list.map((s) => `'${s}'`).join(", ")})`
              : style === "quoted"
                ? list.map((s) => `"${s}"`).join(", ")
                : list.join("\n");
      return out(text, style === "json" ? "uuids.json" : style === "csv" ? "uuids.csv" : "uuids.txt", { count: n, style });
    },
  }),
};
