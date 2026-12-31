/* UUID Validation & Analysis (15 tools): validate, detect, inspect, parse, compare, dedupe, sort, statistics, collision odds, benchmark. */
import { bytesToBig, toBase64, toHex, utf8 } from "../core/bytes";
import { generateChunked } from "../core/chunk";
import { env } from "../core/env";
import { fail } from "../core/errors";
import { readList } from "../core/listops";
import { capRows } from "../core/rows";
import { defineTool, inputOpt, out, sel, type IdTool } from "../core/spec";
import {
  NAMESPACES,
  TimeState,
  V7State,
  VARIANT_LABEL,
  buildV1,
  buildV4,
  buildV6,
  formatUuid,
  inspectUuid,
  isMax,
  isNil,
  nameBased,
  parseUuid,
  variantOf,
  versionOf,
  type Uuid,
} from "../core/uuid";

interface Row {
  input: string;
  valid: boolean;
  uuid?: Uuid;
}

const parseRow = (input: string): Row => {
  try {
    return { input, valid: true, uuid: parseUuid(input).bytes };
  } catch {
    return { input, valid: false };
  }
};
const rowsOf = (text: string, max?: number) => readList(text).map(parseRow).slice(0, max);
const canon = (u: Uuid) => formatUuid(u);
const strictOk = (u: Uuid) => isNil(u) || isMax(u) || (variantOf(u) === "rfc9562" && versionOf(u) >= 1 && versionOf(u) <= 8);

const inputO = inputOpt();
const sample = "5df41881-3aed-3515-88a7-2f4a814cf09e\n018f3c1e-7b2a-7c3d-8e4f-5a6b7c8d9e0f";
const mixed = "{6BA7B810-9DAD-11D1-80B4-00C04FD430C8}\nurn:uuid:00000000-0000-0000-0000-000000000000\n123";

/** Field layout per RFC 9562 for the parser tool. */
function fields(u: Uuid) {
  const h = toHex(u);
  const v = versionOf(u);
  const base = {
    hex: h,
    groups: [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)],
    version: v,
    variant: variantOf(u),
  };
  if (variantOf(u) !== "rfc9562") return base;
  if (v === 1)
    return {
      ...base,
      layout: {
        time_low: h.slice(0, 8),
        time_mid: h.slice(8, 12),
        time_hi_and_version: h.slice(12, 16),
        clock_seq_and_variant: h.slice(16, 20),
        node: h.slice(20),
      },
    };
  if (v === 6)
    return {
      ...base,
      layout: {
        time_high: h.slice(0, 8),
        time_mid: h.slice(8, 12),
        time_low_and_version: h.slice(12, 16),
        clock_seq_and_variant: h.slice(16, 20),
        node: h.slice(20),
      },
    };
  if (v === 7)
    return { ...base, layout: { unix_ts_ms: h.slice(0, 12), ver: "7", rand_a: h.slice(13, 16), var: "10", rand_b: h.slice(16) } };
  if (v === 3 || v === 5)
    return { ...base, layout: { hash_high: h.slice(0, 12), ver: String(v), hash_mid: h.slice(13, 16), var: "10", hash_low: h.slice(16) } };
  if (v === 4)
    return { ...base, layout: { random_a: h.slice(0, 12), ver: "4", random_b: h.slice(13, 16), var: "10", random_c: h.slice(16) } };
  if (v === 8)
    return { ...base, layout: { custom_a: h.slice(0, 12), ver: "8", custom_b: h.slice(13, 16), var: "10", custom_c: h.slice(16) } };
  return base;
}

/** SQL Server uniqueidentifier comparison key: stored bytes 10..15, 8, 9, 6, 7, 4, 5, 0..3 after the mixed-endian swap. */
export function sqlServerKey(u: Uuid): Uint8Array {
  const s = Uint8Array.from(u);
  s.subarray(0, 4).reverse();
  s.subarray(4, 6).reverse();
  s.subarray(6, 8).reverse();
  return Uint8Array.from([...s.subarray(10, 16), s[8], s[9], s[6], s[7], s[4], s[5], ...s.subarray(0, 4)]);
}
const cmp = (a: Uint8Array, b: Uint8Array) => {
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
};

const BITS_BY_VERSION: Record<string, number> = { "4": 122, "7": 74 };
const hr = (x: number) => (x === 0 ? "0" : x >= 0.001 && x < 1e6 ? x.toPrecision(4) : x.toExponential(3));
const VERSION_NAMES: Record<number, string> = {
  1: "time-based (Gregorian)",
  2: "DCE security",
  3: "name-based MD5",
  4: "random",
  5: "name-based SHA-1",
  6: "reordered time-based",
  7: "Unix time-ordered",
  8: "custom",
};

export const uuidAnalysisTools: Record<string, IdTool> = {
  "uuid-validator": defineTool({
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ UUID",
    overview: [
      "Checks every line against the UUID text forms and, in strict mode, against the RFC 9562 version and variant rules.",
      "ពិនិត្យបន្ទាត់នីមួយៗតាមទម្រង់អត្ថបទ UUID ហើយក្នុងរបៀបតឹងរ៉ឹង តាមច្បាប់កំណែ និង variant របស់ RFC 9562។",
    ],
    use: [
      "you receive UUIDs from users, files or other systems and must reject malformed ones before storing them.",
      "អ្នកទទួល UUID ពីអ្នកប្រើ ឯកសារ ឬប្រព័ន្ធផ្សេង ហើយត្រូវបដិសេធតម្លៃខុសទម្រង់មុនរក្សាទុក។",
    ],
    limit: [
      "Valid means well-formed, not that the UUID was ever issued by anything. RFC 9562 defines versions 1 to 8; nil and max are special values.",
      "ត្រឹមត្រូវមានន័យថាមានទម្រង់ត្រឹមត្រូវ មិនមែនថា UUID ធ្លាប់ត្រូវបានចេញដោយអ្វីទេ។ RFC 9562 កំណត់កំណែ 1 ដល់ 8 ហើយ nil និង max ជាតម្លៃពិសេស។",
    ],
    input: true,
    options: [
      inputO,
      {
        name: "strict",
        type: "boolean",
        default: false,
        desc: [
          "Also require an RFC 9562 variant and version 1 to 8 (nil and max are accepted).",
          "ទាមទារ variant RFC 9562 និងកំណែ 1 ដល់ 8 ផងដែរ (nil និង max ត្រូវបានទទួល)។",
        ],
      },
    ],
    samples: [
      { input: sample },
      { input: `c232ab00-9414-11ec-b3c8-9f6bdeced846\nnot-a-uuid\n00000000-0000-0000-7000-000000000000`, strict: true },
    ],
    related: ["uuid-format-checker", "uuid-version-detector", "uuid-inspector"],
    refs: ["rfc9562"],
    verify: "python3 -c \"import uuid,sys; uuid.UUID(sys.argv[1]); print('valid')\" <uuid>",
    run: (o, text) => {
      const strict = o.bool("strict", false);
      const rows = rowsOf(text).map((r) => (r.valid && strict && !strictOk(r.uuid!) ? { ...r, valid: false } : r));
      return {
        total: rows.length,
        valid: rows.filter((r) => r.valid).length,
        invalid: rows.filter((r) => !r.valid).length,
        strict,
        ...capRows(rows.map((r) => ({ input: r.input, valid: r.valid }))),
      };
    },
  }),
  "uuid-version-detector": defineTool({
    nameKh: "ឧបករណ៍រកកំណែ UUID",
    overview: [
      "Reads the 4 version bits of each UUID and names the version with its generation method.",
      "អានប៊ីតកំណែ ៤ ប៊ីតនៃ UUID នីមួយៗ ហើយបញ្ជាក់ឈ្មោះកំណែជាមួយវិធីបង្កើត។",
    ],
    use: [
      "you want to know whether UUIDs in a table are random (v4), time-ordered (v7) or name-based (v5).",
      "អ្នកចង់ដឹងថា UUID ក្នុងតារាងជាចៃដន្យ (v4) តាមលំដាប់ពេល (v7) ឬតាមឈ្មោះ (v5)។",
    ],
    limit: [
      "The version is only a claim written in the bits; a hand-made UUID can carry any version. Only RFC 9562 variant UUIDs have meaningful versions.",
      "កំណែគ្រាន់តែជាការអះអាងសរសេរក្នុងប៊ីត; UUID ធ្វើដោយដៃអាចមានកំណែណាក៏បាន។ មានតែ UUID variant RFC 9562 ប៉ុណ្ណោះដែលមានកំណែមានអត្ថន័យ។",
    ],
    input: true,
    options: [inputO],
    samples: [
      { input: sample },
      {
        input:
          "c232ab00-9414-11ec-b3c8-9f6bdeced846\n1ec9414c-232a-6b00-b3c8-9f6bdeced846\n2489e9ad-2ee2-8e00-8ec9-32d5f69181c0\n00000000-0000-0000-0000-000000000000",
      },
    ],
    related: ["uuid-variant-detector", "uuid-versions-comparison", "uuid-inspector"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const rows = rowsOf(text).map((r) => {
        if (!r.valid) return { input: r.input, valid: false };
        const u = r.uuid!;
        const special = isNil(u) ? "nil" : isMax(u) ? "max" : undefined;
        const v = versionOf(u);
        return {
          input: r.input,
          valid: true,
          version: special ?? v,
          meaning: special
            ? "special value"
            : variantOf(u) !== "rfc9562"
              ? "not an RFC 9562 variant: version bits are not meaningful"
              : (VERSION_NAMES[v] ?? "unassigned"),
        };
      });
      return { total: rows.length, ...capRows(rows) };
    },
  }),
  "uuid-variant-detector": defineTool({
    nameKh: "ឧបករណ៍រក Variant របស់ UUID",
    overview: [
      "Reads the variant bits (the top bits of byte 8) and reports NCS, RFC 9562, Microsoft or reserved.",
      "អានប៊ីត variant (ប៊ីតខាងលើនៃបៃទី ៨) ហើយរាយការណ៍ NCS RFC 9562 Microsoft ឬរក្សាទុក។",
    ],
    use: [
      "you debug interoperability: Microsoft GUIDs and old NCS values use other variants than RFC 9562.",
      "អ្នក debug ភាពអាចប្រើជាមួយគ្នា៖ GUID របស់ Microsoft និងតម្លៃ NCS ចាស់ប្រើ variant ខុសពី RFC 9562។",
    ],
    limit: [
      "Variant 10xx (RFC 9562) covers virtually every UUID in use. A different variant often means the value is not a UUID at all.",
      "Variant 10xx (RFC 9562) គ្របដណ្តប់ UUID ស្ទើរតែទាំងអស់ដែលកំពុងប្រើ។ variant ផ្សេងច្រើនតែមានន័យថាតម្លៃមិនមែនជា UUID ទេ។",
    ],
    input: true,
    options: [inputO],
    samples: [
      { input: sample },
      { input: "00000000-0000-0000-7000-000000000000\n00000000-0000-0000-c000-000000000000\n00000000-0000-0000-e000-000000000000" },
    ],
    related: ["uuid-version-detector", "uuid-inspector", "uuid-rfc-9562-reference"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const rows = rowsOf(text).map((r) =>
        r.valid
          ? {
              input: r.input,
              valid: true,
              variant: variantOf(r.uuid!),
              meaning: VARIANT_LABEL[variantOf(r.uuid!)],
              byte8: toHex(r.uuid!.subarray(8, 9)),
            }
          : { input: r.input, valid: false },
      );
      return { total: rows.length, ...capRows(rows) };
    },
  }),
  "uuid-inspector": defineTool({
    nameKh: "ឧបករណ៍ត្រួតពិនិត្យ UUID",
    overview: [
      "Shows everything readable from a UUID: forms, version, variant, embedded time, node, clock sequence and byte views.",
      "បង្ហាញអ្វីៗទាំងអស់ដែលអាចអានពី UUID៖ ទម្រង់ កំណែ variant ពេលវេលាបង្កប់ node លំដាប់នាឡិកា និងទិដ្ឋភាពបៃ។",
    ],
    use: [
      "you need one report that answers what a UUID is and when it was created.",
      "អ្នកត្រូវការរបាយការណ៍មួយដែលឆ្លើយថា UUID ជាអ្វី និងបង្កើតពេលណា។",
    ],
    limit: [
      "Embedded times are values written in the bytes. They do not prove when or by whom the UUID was created.",
      "ពេលវេលាបង្កប់គឺជាតម្លៃដែលសរសេរក្នុងបៃ។ វាមិនបញ្ជាក់ពេល ឬអ្នកបង្កើត UUID ទេ។",
    ],
    input: true,
    options: [inputO],
    samples: [
      { input: "c232ab00-9414-11ec-b3c8-9f6bdeced846" },
      { input: "017f22e2-79b0-7cc3-98c4-dc0c0c07398f\n5df41881-3aed-3515-88a7-2f4a814cf09e" },
    ],
    related: ["uuid-parser", "uuid-timestamp-extractor", "uuid-format-checker"],
    refs: ["rfc9562"],
    verify: 'python3 -c "import uuid,sys; u=uuid.UUID(sys.argv[1]); print(u.version, u.variant, u.hex)" <uuid>',
    run: (o, text) => {
      const rows = rowsOf(text).map((r) => {
        if (!r.valid) return { input: r.input, valid: false };
        const u = r.uuid!;
        return {
          valid: true,
          form: parseUuid(r.input).form,
          ...inspectUuid(u),
          upper: formatUuid(u, { upper: true }),
          compact: formatUuid(u, { hyphens: false }),
          urn: formatUuid(u, { urn: true }),
          integer: bytesToBig(u).toString(),
          base64: toBase64(u),
        };
      });
      return rows.length === 1 ? rows[0] : { total: rows.length, ...capRows(rows) };
    },
  }),
  "uuid-parser": defineTool({
    nameKh: "ឧបករណ៍ញែក UUID",
    overview: [
      "Splits a UUID into the named RFC 9562 fields of its version, such as time_low, rand_a or custom_c.",
      "បំបែក UUID ជាវាលដែលមានឈ្មោះតាម RFC 9562 នៃកំណែរបស់វា ដូចជា time_low rand_a ឬ custom_c។",
    ],
    use: ["you study or document the exact bit layout of a UUID value.", "អ្នកសិក្សា ឬចងក្រងឯកសាររចនាសម្ព័ន្ធប៊ីតច្បាស់លាស់នៃតម្លៃ UUID។"],
    limit: [
      "Field names follow RFC 9562 for versions 1 and 3 to 8 (version 2 is not specified there). Values are read, not verified.",
      "ឈ្មោះវាលតាម RFC 9562 សម្រាប់កំណែ 1 និង 3 ដល់ 8 (កំណែ 2 មិនត្រូវបានបញ្ជាក់ទេ)។ តម្លៃត្រូវបានអាន មិនត្រូវបានផ្ទៀងផ្ទាត់ទេ។",
    ],
    input: true,
    options: [inputO],
    samples: [{ input: "c232ab00-9414-11ec-b3c8-9f6bdeced846" }, { input: "017f22e2-79b0-7cc3-98c4-dc0c0c07398f" }],
    related: ["uuid-inspector", "uuid-rfc-9562-reference", "uuid-to-binary"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const rows = rowsOf(text).map((r) => (r.valid ? { input: r.input, ...fields(r.uuid!) } : { input: r.input, valid: false }));
      return rows.length === 1 ? rows[0] : { total: rows.length, ...capRows(rows) };
    },
  }),
  "uuid-timestamp-extractor": defineTool({
    nameKh: "ឧបករណ៍ស្រង់ពេលវេលាពី UUID",
    overview: [
      "Extracts the creation time from version 1, 6 and 7 UUIDs as ISO 8601 and Unix milliseconds.",
      "ស្រង់ពេលបង្កើតពី UUID កំណែ 1 6 និង 7 ជា ISO 8601 និងមីលីវិនាទី Unix។",
    ],
    use: [
      "you order or audit records by the time embedded in their time-based UUID keys.",
      "អ្នកតម្រៀប ឬត្រួតពិនិត្យកំណត់ត្រាតាមពេលវេលាបង្កប់ក្នុងគន្លឹះ UUID តាមពេលវេលា។",
    ],
    limit: [
      "Only versions 1, 6 and 7 carry a time; other versions return no timestamp. The time is as claimed by the generating clock, which may be wrong or forged.",
      "មានតែកំណែ 1 6 និង 7 ទេដែលមានពេលវេលា; កំណែផ្សេងមិនផ្តល់ពេលវេលា។ ពេលវេលាគឺតាមនាឡិកាអ្នកបង្កើត ដែលអាចខុស ឬក្លែង។",
    ],
    input: true,
    options: [inputO],
    samples: [
      { input: "c232ab00-9414-11ec-b3c8-9f6bdeced846\n017f22e2-79b0-7cc3-98c4-dc0c0c07398f" },
      { input: "1ec9414c-232a-6b00-b3c8-9f6bdeced846\n5df41881-3aed-3515-88a7-2f4a814cf09e" },
    ],
    related: ["uuid-inspector", "uuid-v7-generator", "uuid-v1-to-uuid-v6-converter"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const rows = rowsOf(text).map((r) => {
        if (!r.valid) return { input: r.input, valid: false };
        const i = inspectUuid(r.uuid!);
        if (i.timestampUnixMs === undefined)
          return { input: r.input, version: i.version, timestamp: null, note: "this version carries no timestamp" };
        return {
          input: r.input,
          version: i.version,
          iso: i.timestampIso,
          unixMs: i.timestampUnixMs,
          unixSeconds: Math.floor(i.timestampUnixMs / 1000),
        };
      });
      return { total: rows.length, ...capRows(rows) };
    },
  }),
  "uuid-namespace-inspector": defineTool({
    nameKh: "ឧបករណ៍ត្រួតពិនិត្យ Namespace UUID",
    overview: [
      "Tests whether a v3 or v5 UUID was derived from given names under a namespace, and whether a UUID is one of the predefined namespaces.",
      "សាកល្បងថា UUID v3 ឬ v5 ត្រូវបានបង្កើតពីឈ្មោះដែលបានផ្តល់ក្រោម namespace ឬអត់ និងថា UUID ជា namespace កំណត់ជាមុនឬអត់។",
    ],
    use: [
      "you want to confirm which name a name-based UUID came from, or recognise the standard DNS, URL, OID and X.500 namespaces.",
      "អ្នកចង់បញ្ជាក់ថា UUID តាមឈ្មោះបានមកពីឈ្មោះអ្វី ឬស្គាល់ namespace ស្តង់ដារ DNS URL OID និង X.500។",
    ],
    limit: [
      "A hash cannot be reversed: the tool only confirms names you supply. A match proves nothing about who generated the UUID.",
      "ហាសមិនអាចបញ្ច្រាសបានទេ៖ ឧបករណ៍គ្រាន់តែបញ្ជាក់ឈ្មោះដែលអ្នកផ្តល់។ ការត្រូវគ្នាមិនបញ្ជាក់អ្នកបង្កើត UUID ទេ។",
    ],
    input: true,
    options: [
      inputO,
      {
        name: "names",
        type: "textarea",
        default: "",
        desc: ["Candidate names to test, one per line.", "ឈ្មោះបេក្ខភាពដែលត្រូវសាកល្បង មួយក្នុងមួយបន្ទាត់។"],
      },
      {
        name: "namespace",
        type: "text",
        default: "all",
        desc: ["Namespace to try: all, dns, url, oid, x500 or a UUID.", "Namespace ដែលត្រូវសាកល្បង៖ all dns url oid x500 ឬ UUID។"],
      },
    ],
    samples: [
      { input: "5df41881-3aed-3515-88a7-2f4a814cf09e", names: "www.example.com\nexample.org" },
      { input: "6ba7b810-9dad-11d1-80b4-00c04fd430c8\n2ed6657d-e927-568b-95e1-2665a8aea6a2", names: "www.example.com", namespace: "dns" },
    ],
    related: ["uuid-namespace-reference", "name-based-uuid-generator", "namespace-uuid-generator"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const names = (o.str("names", "") ?? "").split(/\r?\n/).filter(Boolean).slice(0, 10000);
      const nsRaw = (o.str("namespace", "all") ?? "all").toLowerCase();
      const spaces: [string, string][] =
        nsRaw === "all"
          ? Object.entries(NAMESPACES)
          : [[nsRaw, nsRaw in NAMESPACES ? NAMESPACES[nsRaw] : formatUuid(parseUuid(nsRaw).bytes)]];
      const rows = rowsOf(text).map((r) => {
        if (!r.valid) return { input: r.input, valid: false };
        const u = r.uuid!;
        const known = Object.entries(NAMESPACES).find(([, v]) => v === canon(u))?.[0];
        const v = versionOf(u);
        const matches: { namespace: string; name: string }[] = [];
        if (v === 3 || v === 5)
          for (const [label, ns] of spaces)
            for (const n of names)
              if (canon(nameBased(v, parseUuid(ns).bytes, utf8(n))) === canon(u)) matches.push({ namespace: label, name: n });
        return { input: r.input, version: v, predefinedNamespace: known ?? null, nameBased: v === 3 || v === 5, matches };
      });
      return { total: rows.length, ...capRows(rows) };
    },
  }),
  "uuid-format-checker": defineTool({
    nameKh: "ឧបករណ៍ពិនិត្យទម្រង់ UUID",
    overview: [
      "Reports the text form of each UUID (standard, compact, braced, URN), its letter case and whether it matches the canonical lowercase form of RFC 9562.",
      "រាយការណ៍ទម្រង់អត្ថបទនៃ UUID នីមួយៗ (ស្តង់ដារ បង្រួម វង់ក្រចក URN) ទម្រង់អក្សរ និងថាវាត្រូវនឹងទម្រង់ lowercase ស្តង់ដារ RFC 9562 ឬអត់។",
    ],
    use: [
      "you normalise data from mixed sources and need to find values that are not canonical.",
      "អ្នកធ្វើឱ្យទិន្នន័យពីប្រភពចម្រុះទៅជាស្តង់ដារ ហើយត្រូវរកតម្លៃដែលមិនស្តង់ដារ។",
    ],
    limit: [
      "RFC 9562 says producers should output lowercase but consumers must accept both cases; non-canonical values are valid, just not preferred.",
      "RFC 9562 ថាអ្នកផលិតគួរបញ្ចេញ lowercase ប៉ុន្តែអ្នកប្រើត្រូវទទួលទាំងពីរ; តម្លៃមិនស្តង់ដារនៅតែត្រឹមត្រូវ គ្រាន់តែមិនគួរប្រើ។",
    ],
    input: true,
    options: [inputO],
    samples: [{ input: sample }, { input: mixed }],
    related: ["uuid-validator", "uuid-to-lowercase", "uuid-to-compact-format"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const rows = rowsOf(text).map((r) => {
        if (!r.valid) return { input: r.input, valid: false };
        const p = parseUuid(r.input);
        return {
          input: r.input,
          valid: true,
          form: p.form,
          case: p.mixedCase ? "mixed" : p.upper ? "upper" : "lower",
          canonical: r.input === canon(p.bytes),
          canonicalForm: canon(p.bytes),
        };
      });
      return { total: rows.length, canonical: rows.filter((r) => "canonical" in r && r.canonical).length, ...capRows(rows) };
    },
  }),
  "uuid-comparison": defineTool({
    nameKh: "ឧបករណ៍ប្រៀបធៀប UUID",
    overview: [
      "Compares two UUIDs: equality, byte order, which bytes differ, time difference and the SQL Server sort order.",
      "ប្រៀបធៀប UUID ពីរ៖ ភាពស្មើ លំដាប់បៃ បៃដែលខុសគ្នា ភាពខុសគ្នានៃពេលវេលា និងលំដាប់តម្រៀប SQL Server។",
    ],
    use: [
      "you debug why two systems sort the same UUIDs differently or check two values are the same despite different text forms.",
      "អ្នក debug ហេតុអ្វីប្រព័ន្ធពីរតម្រៀប UUID ដូចគ្នាខុសគ្នា ឬពិនិត្យថាតម្លៃពីរដូចគ្នាទោះទម្រង់អត្ថបទខុស។",
    ],
    limit: [
      "Compares exactly two values (the first two lines). The SQL Server order is its byte-group comparison and may differ from other databases.",
      "ប្រៀបធៀបតម្លៃពីរប៉ុណ្ណោះ (បន្ទាត់ពីរដំបូង)។ លំដាប់ SQL Server គឺជាការប្រៀបធៀបក្រុមបៃ ហើយអាចខុសពីមូលដ្ឋានទិន្នន័យផ្សេង។",
    ],
    input: true,
    options: [inputO],
    samples: [
      { input: "c232ab00-9414-11ec-b3c8-9f6bdeced846\nC232AB00941411ECB3C89F6BDECED846" },
      { input: "017f22e2-79b0-7cc3-98c4-dc0c0c07398f\n017f22e2-79b1-7000-8000-000000000000" },
    ],
    related: ["uuid-sorter", "uuid-byte-order-converter", "uuid-duplicate-finder"],
    refs: ["rfc9562", "sqlserver"],
    run: (o, text) => {
      const rows = rowsOf(text);
      if (rows.length !== 2) fail("needTwoValues");
      const bad = rows.find((r) => !r.valid);
      if (bad) fail("invalidUuid", { value: bad.input });
      const [ua, ub] = [rows[0].uuid!, rows[1].uuid!];
      const c = cmp(ua, ub);
      const sql = cmp(sqlServerKey(ua), sqlServerKey(ub));
      const ia = inspectUuid(ua);
      const ib = inspectUuid(ub);
      const word = (n: number) => (n === 0 ? "equal" : n < 0 ? "a < b" : "a > b");
      return {
        a: canon(ua),
        b: canon(ub),
        equal: c === 0,
        byteOrder: word(c),
        sqlServerOrder: word(sql),
        differingByteIndexes: [...ua].map((x, i) => (x === ub[i] ? -1 : i)).filter((i) => i >= 0),
        sameVersion: ia.version === ib.version,
        ...(ia.timestampUnixMs !== undefined && ib.timestampUnixMs !== undefined
          ? { timeDifferenceMs: ib.timestampUnixMs - ia.timestampUnixMs }
          : {}),
      };
    },
  }),
  "uuid-duplicate-finder": defineTool({
    nameKh: "ឧបករណ៍រក UUID ស្ទួន",
    overview: [
      "Finds UUIDs that appear more than once after normalising case, hyphens, braces and urn:uuid: so different spellings of one value count together.",
      "រក UUID ដែលលេចឡើងលើសពីមួយដងក្រោយធ្វើឱ្យអក្សរធំតូច សញ្ញាដក វង់ក្រចក និង urn:uuid: ស្តង់ដារ ដូច្នេះការសរសេរផ្សេងនៃតម្លៃតែមួយរាប់ជាមួយគ្នា។",
    ],
    use: [
      "you merge exports or check a key column and must see which values are repeated and how often.",
      "អ្នកបញ្ចូលការនាំចេញ ឬពិនិត្យជួរគន្លឹះ ហើយត្រូវមើលតម្លៃណាដែលស្ទួន និងប៉ុន្មានដង។",
    ],
    limit: [
      "Sees only the pasted list, so it says nothing about duplicates elsewhere. Lines that are not UUIDs are compared as plain text.",
      "ឃើញតែបញ្ជីដែលបានបិទភ្ជាប់ ដូច្នេះមិនប្រាប់អំពីតម្លៃស្ទួននៅកន្លែងផ្សេងទេ។ បន្ទាត់ដែលមិនមែន UUID ត្រូវប្រៀបធៀបជាអត្ថបទធម្មតា។",
    ],
    input: true,
    options: [inputO],
    samples: [
      {
        input:
          "c232ab00-9414-11ec-b3c8-9f6bdeced846\nC232AB00-9414-11EC-B3C8-9F6BDECED846\n{5df41881-3aed-3515-88a7-2f4a814cf09e}\n5df418813aed351588a72f4a814cf09e\n5df41881-3aed-3515-88a7-2f4a814cf09e\nunique-text",
      },
      { input: "00000000-0000-0000-0000-000000000000\n00000000-0000-0000-0000-000000000000\nabc\nabc" },
    ],
    related: ["uuid-duplicate-remover", "id-duplicate-finder", "uuid-statistics-analyzer"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const counts = new Map<string, number>();
      const rows = rowsOf(text);
      for (const r of rows) {
        const k = r.valid ? canon(r.uuid!) : r.input;
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
      const dups = [...counts].filter(([, n]) => n > 1).map(([value, count]) => ({ value, count }));
      return {
        total: rows.length,
        distinct: counts.size,
        duplicateValues: dups.length,
        duplicateLines: dups.reduce((s, d) => s + d.count - 1, 0),
        notUuid: rows.filter((r) => !r.valid).length,
        ...capRows(dups),
      };
    },
  }),
  "uuid-duplicate-remover": defineTool({
    nameKh: "ឧបករណ៍លុប UUID ស្ទួន",
    overview: [
      "Removes repeated UUIDs while keeping the first occurrence and the original order, comparing normalised values.",
      "លុប UUID ដែលស្ទួន ដោយរក្សាការលេចឡើងដំបូង និងលំដាប់ដើម ដោយប្រៀបធៀបតម្លៃដែលធ្វើឱ្យស្តង់ដារ។",
    ],
    use: ["you clean a list before importing it or before adding a unique constraint.", "អ្នកសម្អាតបញ្ជីមុននាំចូល ឬមុនបន្ថែម unique constraint។"],
    limit: [
      "Works on the pasted list only. By default kept values are written in canonical lowercase form; turn that off to keep the original spelling.",
      "ដំណើរការលើបញ្ជីដែលបានបិទភ្ជាប់ប៉ុណ្ណោះ។ តាមលំនាំដើមតម្លៃដែលរក្សាត្រូវបានសរសេរជា lowercase ស្តង់ដារ; បិទដើម្បីរក្សាការសរសេរដើម។",
    ],
    input: true,
    options: [
      inputO,
      {
        name: "canonical",
        type: "boolean",
        default: true,
        desc: ["Write kept UUIDs in canonical lowercase form.", "សរសេរ UUID ដែលរក្សាជាទម្រង់ lowercase ស្តង់ដារ។"],
      },
    ],
    samples: [
      { input: "c232ab00-9414-11ec-b3c8-9f6bdeced846\nC232AB00-9414-11EC-B3C8-9F6BDECED846\n5df41881-3aed-3515-88a7-2f4a814cf09e" },
      { input: "{5DF41881-3AED-3515-88A7-2F4A814CF09E}\n5df41881-3aed-3515-88a7-2f4a814cf09e", canonical: false },
    ],
    related: ["uuid-duplicate-finder", "id-duplicate-remover", "uuid-sorter"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const canonical = o.bool("canonical", true);
      const seen = new Set<string>();
      const kept: string[] = [];
      const all = rowsOf(text);
      for (const r of all) {
        const k = r.valid ? canon(r.uuid!) : r.input;
        if (seen.has(k)) continue;
        seen.add(k);
        kept.push(canonical && r.valid ? k : r.input);
      }
      return out(kept.join("\n"), "uuids.txt", { input: all.length, kept: kept.length, removed: all.length - kept.length });
    },
  }),
  "uuid-sorter": defineTool({
    nameKh: "ឧបករណ៍តម្រៀប UUID",
    overview: [
      "Sorts UUIDs by byte value, by embedded timestamp (v1, v6, v7) or in the SQL Server uniqueidentifier order.",
      "តម្រៀប UUID តាមតម្លៃបៃ តាមពេលវេលាបង្កប់ (v1 v6 v7) ឬតាមលំដាប់ uniqueidentifier របស់ SQL Server។",
    ],
    use: [
      "you need the order a database or an API would give, or want to list time-based UUIDs from oldest to newest.",
      "អ្នកត្រូវការលំដាប់ដែលមូលដ្ឋានទិន្នន័យ ឬ API ផ្តល់ ឬចង់រាយ UUID តាមពេលវេលាពីចាស់ទៅថ្មី។",
    ],
    limit: [
      "Time order only applies to versions 1, 6 and 7 (other values go to the end). Database collations and types can order UUIDs differently. Invalid lines are listed last.",
      "លំដាប់ពេលវេលាអនុវត្តតែលើកំណែ 1 6 និង 7 (តម្លៃផ្សេងទៅចុង)។ collation និងប្រភេទមូលដ្ឋានទិន្នន័យអាចតម្រៀប UUID ខុសគ្នា។ បន្ទាត់មិនត្រឹមត្រូវរាយនៅចុងក្រោយ។",
    ],
    input: true,
    options: [
      inputO,
      sel("order", ["bytes", "time", "sqlserver"], "bytes"),
      { name: "descending", type: "boolean", default: false, desc: ["Reverse the order.", "បញ្ច្រាសលំដាប់។"] },
    ],
    samples: [
      { input: "017f22e2-79b1-7000-8000-000000000000\n017f22e2-79b0-7cc3-98c4-dc0c0c07398f\n5df41881-3aed-3515-88a7-2f4a814cf09e" },
      {
        input: "c232ab00-9414-11ec-b3c8-9f6bdeced846\n1ec9414c-232a-6b00-b3c8-9f6bdeced846\n017f22e2-79b0-7cc3-98c4-dc0c0c07398f",
        order: "time",
        descending: true,
      },
    ],
    related: ["uuid-comparison", "sequential-uuid-generator", "id-list-sorter"],
    refs: ["rfc9562", "sqlserver"],
    run: (o, text) => {
      const order = o.choice("order", ["bytes", "time", "sqlserver"] as const, "bytes");
      const rows = rowsOf(text);
      const valid = rows.filter((r) => r.valid);
      const time = (u: Uuid) => inspectUuid(u).timestampUnixMs;
      const sorted = [...valid].sort((x, y) => {
        if (order === "time") {
          const tx = time(x.uuid!);
          const ty = time(y.uuid!);
          if (tx === undefined || ty === undefined) return tx === ty ? 0 : tx === undefined ? 1 : -1;
          return tx - ty || cmp(x.uuid!, y.uuid!);
        }
        return order === "sqlserver" ? cmp(sqlServerKey(x.uuid!), sqlServerKey(y.uuid!)) : cmp(x.uuid!, y.uuid!);
      });
      if (o.bool("descending", false)) sorted.reverse();
      const lines = [...sorted.map((r) => canon(r.uuid!)), ...rows.filter((r) => !r.valid).map((r) => r.input)];
      return out(lines.join("\n"), "uuids.txt", { sorted: sorted.length, invalidAtEnd: rows.length - valid.length, order });
    },
  }),
  "uuid-statistics-analyzer": defineTool({
    nameKh: "ឧបករណ៍វិភាគស្ថិតិ UUID",
    overview: [
      "Summarises a list: counts by version, variant, text form and case, duplicates, time range of time-based values and bit balance.",
      "សង្ខេបបញ្ជី៖ ចំនួនតាមកំណែ variant ទម្រង់អត្ថបទ និងអក្សរធំតូច តម្លៃស្ទួន ជួរពេលវេលានៃតម្លៃតាមពេល និងតុល្យភាពប៊ីត។",
    ],
    use: [
      "you audit a column or an export to see what kinds of UUIDs it really contains.",
      "អ្នកត្រួតពិនិត្យជួរឈរ ឬការនាំចេញ ដើម្បីមើលថាវាមាន UUID ប្រភេទអ្វីខ្លះ។",
    ],
    limit: [
      "Bit balance is a rough sanity check of randomness, not a randomness test, and says nothing about uniqueness outside the list.",
      "តុល្យភាពប៊ីតជាការពិនិត្យសមហេតុផលរដុបនៃភាពចៃដន្យ មិនមែនតេស្តភាពចៃដន្យទេ ហើយមិនប្រាប់អំពីភាពមិនស្ទួននៅខាងក្រៅបញ្ជីទេ។",
    ],
    input: true,
    options: [inputO],
    samples: [
      { input: sample },
      { input: "c232ab00-9414-11ec-b3c8-9f6bdeced846\nC232AB00-9414-11EC-B3C8-9F6BDECED846\n017f22e2-79b0-7cc3-98c4-dc0c0c07398f\nbad" },
    ],
    related: ["uuid-version-detector", "uuid-duplicate-finder", "uuid-collision-probability-calculator"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const rows = rowsOf(text);
      const valid = rows.filter((r) => r.valid);
      const tally = (f: (r: Row) => string) => {
        const m: Record<string, number> = {};
        for (const r of valid) m[f(r)] = (m[f(r)] ?? 0) + 1;
        return m;
      };
      const times = valid.map((r) => inspectUuid(r.uuid!).timestampUnixMs).filter((t): t is number => t !== undefined);
      let ones = 0;
      for (const r of valid) for (const b of r.uuid!) for (let i = 0; i < 8; i += 1) ones += (b >> i) & 1;
      const caseOf = (r: Row) => {
        const p = parseUuid(r.input);
        return p.mixedCase ? "mixed" : p.upper ? "upper" : "lower";
      };
      return {
        total: rows.length,
        valid: valid.length,
        invalid: rows.length - valid.length,
        distinct: new Set(valid.map((r) => canon(r.uuid!))).size,
        byVersion: tally((r) => String(versionOf(r.uuid!))),
        byVariant: tally((r) => variantOf(r.uuid!)),
        byForm: tally((r) => parseUuid(r.input).form),
        byCase: tally(caseOf),
        ...(times.length
          ? { earliest: new Date(Math.min(...times)).toISOString(), latest: new Date(Math.max(...times)).toISOString() }
          : {}),
        oneBitRatio: valid.length ? Number((ones / (valid.length * 128)).toFixed(4)) : null,
      };
    },
  }),
  "uuid-collision-probability-calculator": defineTool({
    nameKh: "ឧបករណ៍គណនាប្រូបាប៊ីលីតេបុកគ្នានៃ UUID",
    overview: [
      "Estimates the chance that at least two of n UUIDs are equal using the birthday approximation, from the version's random bits or your own bit count.",
      "ប៉ាន់ស្មានឱកាសដែលយ៉ាងតិចពីរក្នុង n UUID ស្មើគ្នា ដោយការប៉ាន់ស្មានថ្ងៃកំណើត ពីប៊ីតចៃដន្យនៃកំណែ ឬចំនួនប៊ីតរបស់អ្នក។",
    ],
    use: ["you size an identifier space and want a number instead of a feeling.", "អ្នកកំណត់ទំហំលំហលេខសម្គាល់ ហើយចង់បានលេខជំនួសអារម្មណ៍។"],
    limit: [
      "This is a probability, never a guarantee: generators with weak randomness, shared seeds or bugs collide far more often. v7 counts only its 74 random bits per millisecond.",
      "នេះជាប្រូបាប៊ីលីតេ មិនមែនការធានាទេ៖ ឧបករណ៍បង្កើតដែលចៃដន្យខ្សោយ seed ចែករំលែក ឬមានកំហុស បុកគ្នាញឹកជាងច្រើន។ v7 រាប់តែប៊ីតចៃដន្យ ៧៤ ក្នុងមួយមីលីវិនាទី។",
    ],
    options: [
      {
        name: "count",
        type: "number",
        default: 1000000000,
        min: 2,
        desc: ["Number of UUIDs generated into the same space.", "ចំនួន UUID ដែលបង្កើតក្នុងលំហតែមួយ។"],
      },
      sel("version", ["4", "7", "custom"], "4"),
      {
        name: "bits",
        type: "number",
        default: 122,
        min: 1,
        max: 512,
        desc: ["Random bits used when version is custom.", "ប៊ីតចៃដន្យដែលប្រើពេលកំណែជា custom។"],
      },
    ],
    samples: [
      { count: 1000000000, version: "4" },
      { count: 1000000, version: "custom", bits: 64 },
    ],
    related: ["id-uniqueness-probability-calculator", "id-collision-probability-reference", "distributed-id-collision-calculator"],
    refs: ["birthday", "rfc9562"],
    run: (o) => {
      const n = o.num("count", 1e9, 2);
      const ver = o.choice("version", ["4", "7", "custom"] as const, "4");
      const bits = ver === "custom" ? o.int("bits", 122, 1, 512) : BITS_BY_VERSION[ver];
      const space = 2 ** bits;
      const p = -Math.expm1(-((n * (n - 1)) / 2 / space));
      const nFor = (q: number) => Math.sqrt(2 * space * -Math.log1p(-q));
      return {
        values: n,
        randomBits: bits,
        space: hr(space),
        probabilityOfAnyCollision: p,
        probabilityText: hr(p),
        oneIn: p > 0 ? hr(1 / p) : "infinity",
        valuesFor1PercentChance: hr(nFor(0.01)),
        valuesFor50PercentChance: hr(nFor(0.5)),
        note: "Birthday approximation 1 - exp(-n(n-1)/2N) for ideal uniform random bits: an estimate, not a guarantee of uniqueness.",
      };
    },
  }),
  "uuid-generation-benchmark": defineTool({
    nameKh: "ការវាស់ល្បឿនបង្កើត UUID",
    overview: [
      "Generates a batch of UUIDs of each chosen version on your device and reports counts and, optionally, the measured time and rate.",
      "បង្កើតក្រុម UUID នៃកំណែនីមួយៗដែលបានជ្រើសលើឧបករណ៍របស់អ្នក ហើយរាយការណ៍ចំនួន និងជាជម្រើស ពេលវេលា និងអត្រាដែលបានវាស់។",
    ],
    use: [
      "you compare the cost of v4, v7 and v1 generation in this browser before choosing one.",
      "អ្នកប្រៀបធៀបថ្លៃបង្កើត v4 v7 និង v1 ក្នុងកម្មវិធីរុករកនេះមុនជ្រើសរើស។",
    ],
    limit: [
      "Timings depend on your device, browser and load and are not a general benchmark of any library. Generation here is a plain loop, not a production workload.",
      "ពេលវេលាអាស្រ័យលើឧបករណ៍ កម្មវិធីរុករក និងបន្ទុករបស់អ្នក ហើយមិនមែនជា benchmark ទូទៅរបស់បណ្ណាល័យណាទេ។ ការបង្កើតនៅទីនេះគ្រាន់តែជាសៀគ្វីធម្មតា មិនមែនបន្ទុកផលិតកម្មទេ។",
    ],
    options: [
      {
        name: "count",
        type: "number",
        default: 10000,
        min: 1,
        max: 100000,
        desc: ["UUIDs generated per version.", "UUID ដែលបានបង្កើតក្នុងមួយកំណែ។"],
      },
      {
        name: "versions",
        type: "text",
        default: "1,4,6,7",
        desc: ["Comma separated versions to measure (1, 4, 6, 7).", "កំណែដែលត្រូវវាស់ ខណ្ឌដោយក្បៀស (1 4 6 7)។"],
      },
      {
        name: "timings",
        type: "boolean",
        default: true,
        desc: ["Include measured milliseconds and rates (they differ on every run).", "រួមបញ្ចូលមីលីវិនាទី និងអត្រាដែលបានវាស់ (ខុសគ្នារាល់ការដំណើរការ)។"],
      },
    ],
    samples: [
      { count: 1000, versions: "4,7", timings: false },
      { count: 5000, versions: "1,4,6,7", timings: false },
    ],
    related: ["bulk-uuid-generator", "uuid-v7-generator", "uuid-v4-vs-uuid-v7"],
    refs: ["rfc9562"],
    run: async (o) => {
      const n = o.int("count", 10000, 1, 100000);
      const vs = [...new Set((o.str("versions", "1,4,6,7") ?? "").split(/[,\s]+/).filter(Boolean))];
      if (vs.length === 0 || vs.some((v) => !["1", "4", "6", "7"].includes(v))) fail("invalidRange");
      const timings = o.bool("timings", true);
      const results: Record<string, unknown>[] = [];
      for (const v of vs) {
        const st = new TimeState();
        const s7 = new V7State();
        const now = env.now();
        const t0 = performance.now();
        const list = await generateChunked(n, () =>
          v === "4" ? buildV4() : v === "7" ? s7.next(now) : v === "6" ? buildV6(st.next(now)) : buildV1(st.next(now)),
        );
        const ms = performance.now() - t0;
        results.push({
          version: Number(v),
          generated: list.length,
          distinct: new Set(list.map((u) => toHex(u))).size,
          ...(timings ? { ms: Number(ms.toFixed(2)), perSecond: ms > 0 ? Math.round((n / ms) * 1000) : null } : {}),
        });
      }
      return { countPerVersion: n, results, note: timings ? "Timings measured with performance.now on this device." : "Timings disabled." };
    },
  }),
};
