/* Business ID tools with their own engines: incremental (continues a last ID), W3C trace and span IDs, session IDs and RFC 5322 Message-IDs. */
import { toBase64, toHex } from "../core/bytes";
import { generateChunked } from "../core/chunk";
import { env } from "../core/env";
import { LIMITS, fail } from "../core/errors";
import { plain, round1 } from "../core/random";
import { countOpt, defineTool, out, sel, type IdTool } from "../core/spec";
import { renderSequence, startInstant } from "../core/templates";
import { businessLimit, padOpt, startOpt, stepOpt } from "./business-common";

const nonZeroHex = (bytes: number): string => {
  for (;;) {
    const b = env.random(bytes);
    if (b.some((x) => x !== 0)) return toHex(b);
  }
};

/** Splits `INV-0099-A` into prefix `INV-`, number 99, width 4 and suffix `-A` by scanning from the end (no regex backtracking). */
function parseLast(raw: string): { prefix: string; value: number; width: number; suffix: string } {
  const s = plain(raw, 128);
  let end = s.length;
  while (end > 0 && !/[0-9]/.test(s[end - 1])) end -= 1;
  let start = end;
  while (start > 0 && /[0-9]/.test(s[start - 1])) start -= 1;
  if (start === end) fail("invalidPattern");
  if (end - start > 15) fail("valueTooLarge");
  return { prefix: s.slice(0, start), value: Number(s.slice(start, end)), width: end - start, suffix: s.slice(end) };
}

const isTraceId = (s: string) => /^[0-9a-f]{32}$/.test(s) && /[1-9a-f]/.test(s);
const sampledOpt = {
  name: "sampled",
  type: "boolean",
  default: true,
  desc: ["Set the sampled flag (01) in the traceparent header; off writes 00.", "កំណត់ទង់ sampled (01) ក្នុង header traceparent; បិទសរសេរ 00។"],
} as const;

const DOMAIN_LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
function checkDomain(raw: string): string {
  const d = raw.trim();
  const labels = d.split(".");
  if (d.length > 253 || labels.length < 2 || !labels.every((l) => DOMAIN_LABEL.test(l)) || /^[0-9]+$/.test(labels[labels.length - 1]))
    fail("invalidDomain", { domain: d.slice(0, 60) });
  return d;
}

export const businessSpecialTools: Record<string, IdTool> = {
  "incremental-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់បន្ថែមជាបន្តបន្ទាប់",
    overview: [
      "Continues numbering after the last ID you paste: it keeps the prefix, suffix and zero padding and counts on from the number inside.",
      "បន្តលេខរៀងបន្ទាប់ពីលេខសម្គាល់ចុងក្រោយដែលអ្នកបិទភ្ជាប់៖ រក្សាបុព្វបទ បច្ច័យ និងការបំពេញសូន្យ ហើយរាប់បន្តពីលេខខាងក្នុង។",
    ],
    use: [
      "you know the last number used (for example TCK-00041) and need the next few in the same shape.",
      "អ្នកដឹងលេខចុងក្រោយដែលបានប្រើ (ឧទាហរណ៍ TCK-00041) ហើយត្រូវការលេខបន្ទាប់ពីរបីក្នុងរូបរាងដូចគ្នា។",
    ],
    limit: businessLimit(
      "It trusts the last ID you paste: if another person has already used the next numbers, they will repeat. The digits are taken from the end of the ID, before any trailing non-digit suffix.",
      "វាជឿលេខសម្គាល់ចុងក្រោយដែលអ្នកបិទភ្ជាប់៖ ប្រសិនបើអ្នកផ្សេងបានប្រើលេខបន្ទាប់រួចហើយ វានឹងស្ទួន។ ខ្ទង់ត្រូវបានយកពីចុងលេខសម្គាល់ មុនបច្ច័យដែលមិនមែនជាខ្ទង់។",
    ),
    options: [
      countOpt(5),
      {
        name: "lastId",
        type: "text",
        default: "",
        desc: [
          "The last ID in use; leave empty to start from the options below.",
          "លេខសម្គាល់ចុងក្រោយដែលកំពុងប្រើ; ទុកទទេដើម្បីចាប់ផ្តើមពីជម្រើសខាងក្រោម។",
        ],
      },
      { name: "prefix", type: "text", default: "ID-" },
      startOpt(1000),
      stepOpt,
      padOpt(0),
    ],
    samples: [{ count: 3 }, { count: 3, lastId: "TCK-00041", step: 2 }],
    related: ["sequential-number-generator", "ticket-id-generator", "database-sequence-generator"],
    refs: ["pgseq"],
    volatile: false,
    run: async (o) => {
      const last = o.str("lastId", "", false, null, 400);
      const step = o.int("step", 1, 1, 1_000_000);
      let plan = {
        prefix: o.str("prefix", "ID-", false, null, 100) ?? "",
        suffix: "",
        startAt: o.int("startAt", 1000, 0, 1e15),
        padding: o.int("padding", 0, 0, 20),
      };
      if (last) {
        const p = parseLast(last);
        plan = { prefix: p.prefix, suffix: p.suffix, startAt: p.value + step, padding: p.width };
      }
      const list = await renderSequence({
        template: "{SEQ}",
        count: o.int("count", 1, 1, LIMITS.maxItems),
        step,
        startMs: 0,
        offsetMin: 0,
        period: "none",
        periods: 1,
        ...plan,
      });
      return out(list.join("\n"), "ids.txt", {
        count: list.length,
        first: list[0],
        last: list[list.length - 1],
        status: "candidates, not issued",
      });
    },
  }),
  "trace-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត Trace ID",
    overview: [
      "Creates W3C Trace Context trace IDs (16 random bytes as 32 lowercase hex digits, never all zero) or full traceparent headers 00-<trace-id>-<span-id>-01.",
      "បង្កើត trace ID តាម W3C Trace Context (បៃចៃដន្យ 16 ជាខ្ទង់ hex អក្សរតូច 32 មិនដែលសូន្យទាំងអស់) ឬ header traceparent ពេញលេញ 00-<trace-id>-<span-id>-01។",
    ],
    use: [
      "you test distributed tracing, craft a traceparent header for curl, or need sample trace IDs for fixtures.",
      "អ្នកសាកល្បង distributed tracing បង្កើត header traceparent សម្រាប់ curl ឬត្រូវការ trace ID គំរូសម្រាប់ fixture។",
    ],
    limit: [
      "A trace ID created by hand belongs to no tracing backend; your tracer normally creates it at the first service and propagates it. It is random, not guaranteed unique, and carries no meaning.",
      "trace ID ដែលបង្កើតដោយដៃមិនជាកម្មសិទ្ធិរបស់ backend តាមដានណាទេ; tracer របស់អ្នកជាធម្មតាបង្កើតវានៅសេវាដំបូង ហើយបញ្ជូនបន្ត។ វាចៃដន្យ មិនធានាភាពមិនស្ទួន ហើយមិនមានន័យអ្វីទេ។",
    ],
    options: [
      countOpt(3),
      {
        ...sel("format", ["trace-id", "traceparent", "json"], "trace-id"),
        desc: [
          "Output: the bare trace ID, a traceparent header or JSON with all parts.",
          "លទ្ធផល៖ trace ID ទទេ header traceparent ឬ JSON ដែលមានគ្រប់ផ្នែក។",
        ],
      },
      sampledOpt,
    ],
    samples: [{ count: 3 }, { count: 2, format: "traceparent", sampled: false }],
    related: ["span-id-generator", "request-id-generator", "correlation-id-generator"],
    refs: ["w3ctrace", "webcrypto"],
    volatile: true,
    run: async (o) => {
      const format = o.choice("format", ["trace-id", "traceparent", "json"], "trace-id");
      const flags = o.bool("sampled", true) ? "01" : "00";
      const list = await generateChunked(o.int("count", 1, 1, LIMITS.maxItems), () => {
        const t = nonZeroHex(16);
        if (format === "trace-id") return t;
        const s = nonZeroHex(8);
        const header = `00-${t}-${s}-${flags}`;
        return format === "traceparent" ? header : JSON.stringify({ traceId: t, spanId: s, traceparent: header });
      });
      return out(list.join("\n"), format === "json" ? "traces.jsonl" : "traces.txt", { count: list.length, bitsPerTraceId: 128 });
    },
  }),
  "span-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត Span ID",
    overview: [
      "Creates W3C Trace Context span IDs (8 random bytes as 16 lowercase hex digits, never all zero); give a trace ID to get ready traceparent headers.",
      "បង្កើត span ID តាម W3C Trace Context (បៃចៃដន្យ 8 ជាខ្ទង់ hex អក្សរតូច 16 មិនដែលសូន្យទាំងអស់); ផ្តល់ trace ID ដើម្បីទទួលបាន header traceparent ត្រៀមរួច។",
    ],
    use: [
      "you add a child span by hand to an existing trace, or need sample span IDs for tests.",
      "អ្នកបន្ថែម span កូនដោយដៃទៅ trace ដែលមានស្រាប់ ឬត្រូវការ span ID គំរូសម្រាប់ការសាកល្បង។",
    ],
    limit: [
      "Span IDs only have 64 bits, so they are unique within one trace in practice but never globally. The trace ID you pass must be 32 lowercase hex digits and not all zero. Real spans are reported by your tracer.",
      "span ID មានតែ 64 ប៊ីត ដូច្នេះមិនស្ទួនក្នុង trace មួយក្នុងការអនុវត្ត ប៉ុន្តែមិនមែនជាសកលទេ។ trace ID ដែលអ្នកផ្តល់ត្រូវតែជាខ្ទង់ hex អក្សរតូច 32 និងមិនសូន្យទាំងអស់។ span ពិតត្រូវបានរាយការណ៍ដោយ tracer របស់អ្នក។",
    ],
    options: [
      countOpt(3),
      {
        name: "traceId",
        type: "text",
        default: "",
        desc: [
          "Optional trace ID (32 lowercase hex digits); when set, each line is a full traceparent header.",
          "trace ID ជាជម្រើស (ខ្ទង់ hex អក្សរតូច 32); ពេលកំណត់ បន្ទាត់នីមួយៗជា header traceparent ពេញលេញ។",
        ],
      },
      sampledOpt,
    ],
    samples: [{ count: 3 }, { count: 2, traceId: "4bf92f3577b34da6a3ce929d0e0e4736" }],
    related: ["trace-id-generator", "request-id-generator", "hexadecimal-id-generator"],
    refs: ["w3ctrace", "webcrypto"],
    volatile: true,
    run: async (o) => {
      const trace = (o.str("traceId", "", false, null, 100) ?? "").trim();
      if (trace && !isTraceId(trace)) fail("invalidTraceId");
      const flags = o.bool("sampled", true) ? "01" : "00";
      const list = await generateChunked(o.int("count", 1, 1, LIMITS.maxItems), () =>
        trace ? `00-${trace}-${nonZeroHex(8)}-${flags}` : nonZeroHex(8),
      );
      return out(list.join("\n"), "spans.txt", { count: list.length, bitsPerSpanId: 64 });
    },
  }),
  "session-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត Session ID",
    overview: [
      "Draws session identifier candidates with at least 128 bits from crypto.getRandomValues, written as base64url or hex.",
      "ដក session identifier បេក្ខភាពដែលមានយ៉ាងតិច 128 ប៊ីតពី crypto.getRandomValues សរសេរជា base64url ឬ hex។",
    ],
    use: [
      "you want to see the right size and shape of an opaque session ID, or need one for a local test fixture.",
      "អ្នកចង់ឃើញទំហំ និងរូបរាងត្រឹមត្រូវនៃ session ID ស្រអាប់ ឬត្រូវការមួយសម្រាប់ fixture សាកល្បងក្នុងម៉ាស៊ីន។",
    ],
    limit: [
      "A real session ID must be issued, stored and expired by the server that owns the session (OWASP advises at least 64 bits of entropy, 128 here). A value copied from a web page is not tied to any session and must never be used as a production secret. Nothing is stored or sent from this page.",
      "session ID ពិតត្រូវតែចេញ រក្សាទុក និងផុតកំណត់ដោយម៉ាស៊ីនមេដែលជាម្ចាស់ session (OWASP ណែនាំយ៉ាងតិច 64 ប៊ីត នៅទីនេះ 128)។ តម្លៃដែលចម្លងពីទំព័របណ្ដាញមិនភ្ជាប់នឹង session ណាទេ ហើយមិនត្រូវប្រើជាអាថ៌កំបាំងផលិតកម្មឡើយ។ គ្មានអ្វីត្រូវបានរក្សាទុក ឬផ្ញើពីទំព័រនេះទេ។",
    ],
    options: [
      countOpt(1),
      {
        name: "bits",
        type: "number",
        default: 192,
        min: 128,
        max: 1024,
        desc: ["Random bits per ID, rounded up to whole bytes (at least 128).", "ប៊ីតចៃដន្យក្នុងមួយលេខសម្គាល់ ត្រូវបានបង្គត់ឡើងទៅបៃពេញ (យ៉ាងតិច 128)។"],
      },
      { ...sel("encoding", ["base64url", "hex"], "base64url"), desc: ["How the random bytes are written.", "របៀបសរសេរបៃចៃដន្យ។"] },
    ],
    samples: [{ count: 2 }, { count: 2, bits: 256, encoding: "hex" }],
    related: ["cryptographically-secure-id-generator", "request-id-generator", "unique-id-generation-best-practices"],
    refs: ["owaspsession", "rfc6265", "webcrypto"],
    volatile: true,
    sensitive: true,
    run: async (o) => {
      const bytes = Math.ceil(o.int("bits", 192, 128, 1024) / 8);
      const hex = o.choice("encoding", ["base64url", "hex"], "base64url") === "hex";
      const list = await generateChunked(o.int("count", 1, 1, LIMITS.maxItems), () =>
        hex ? toHex(env.random(bytes)) : toBase64(env.random(bytes), true, false),
      );
      return out(list.join("\n"), "sessions.txt", {
        count: list.length,
        entropyBits: round1(bytes * 8),
        status: "candidates, must be issued by a server",
      });
    },
  }),
  "message-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត Message-ID",
    overview: [
      "Creates RFC 5322 Message-ID header values of the form <20260315093000.k3m9x2q7w4n8c1v5b6z0@example.com> from a timestamp, random characters and your domain.",
      "បង្កើតតម្លៃ header Message-ID តាម RFC 5322 ក្នុងទម្រង់ <20260315093000.k3m9x2q7w4n8c1v5b6z0@example.com> ពីត្រាពេលវេលា តួអក្សរចៃដន្យ និងដែនរបស់អ្នក។",
    ],
    use: [
      "you send mail from your own code or test threading with In-Reply-To and References headers.",
      "អ្នកផ្ញើអ៊ីមែលពីកូដផ្ទាល់ខ្លួន ឬសាកល្បង threading ជាមួយ header In-Reply-To និង References។",
    ],
    limit: [
      "RFC 5322 asks for a globally unique value built on a domain you control: use your own domain, not someone else's. Mail servers may replace the header, the random part is not guaranteed unique, and internationalised domains must be given in punycode.",
      "RFC 5322 ស្នើតម្លៃមិនស្ទួនជាសកលដែលសាងសង់លើដែនដែលអ្នកគ្រប់គ្រង៖ សូមប្រើដែនរបស់អ្នកផ្ទាល់ មិនមែនដែនរបស់អ្នកដទៃ។ ម៉ាស៊ីនមេអ៊ីមែលអាចជំនួស header ផ្នែកចៃដន្យមិនធានាភាពមិនស្ទួន ហើយដែនអន្តរជាតិត្រូវផ្តល់ជា punycode។",
    ],
    options: [
      countOpt(3),
      {
        name: "domain",
        type: "text",
        required: true,
        default: "example.com",
        desc: [
          "Domain after the @ sign (letters, digits and hyphens in dot-separated labels).",
          "ដែនបន្ទាប់ពីសញ្ញា @ (អក្សរ ខ្ទង់ និងសញ្ញាដកក្នុង label ដែលខណ្ឌដោយចំណុច)។",
        ],
      },
      {
        name: "randomChars",
        type: "number",
        default: 20,
        min: 8,
        max: 64,
        desc: ["Random characters in the left part.", "តួអក្សរចៃដន្យក្នុងផ្នែកខាងឆ្វេង។"],
      },
      {
        name: "date",
        type: "text",
        default: "",
        desc: [
          "Fixed ISO 8601 date-time for the timestamp part; empty uses the current clock.",
          "កាលបរិច្ឆេទ-ពេលវេលា ISO 8601 ថេរសម្រាប់ផ្នែកត្រាពេលវេលា; ទទេប្រើនាឡិកាបច្ចុប្បន្ន។",
        ],
      },
    ],
    samples: [{ count: 3 }, { count: 2, domain: "mail.shop.example.org", randomChars: 12, date: "2026-03-15T09:30:00Z" }],
    related: ["notification-id-generator", "request-id-generator", "uuid-v4-generator"],
    refs: ["rfc5322", "webcrypto"],
    volatile: true,
    run: async (o) => {
      const domain = checkDomain(o.str("domain", "example.com", false, null, 300) ?? "");
      const list = await renderSequence({
        template: `{YYYY}{MM}{DD}{HH}{mm}{ss}.{RAND:${o.int("randomChars", 20, 8, 64)}:lalnum}`,
        count: o.int("count", 1, 1, LIMITS.maxItems),
        startAt: 0,
        step: 1,
        padding: 0,
        startMs: startInstant(o.str("date", null, false, null, 40), 0),
        offsetMin: 0,
        period: "none",
        periods: 1,
        prefix: "<",
        suffix: `@${domain}>`,
        unique: true,
      });
      return out(list.join("\n"), "message-ids.txt", { count: list.length, status: "generated, not sent" });
    },
  }),
};
