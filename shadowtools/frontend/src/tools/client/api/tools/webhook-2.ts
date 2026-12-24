/* API Tools: the honest local webhook inspectors and generators (receiver, listener, delivery history, replay, retry simulator ...).
 * None of them hosts an endpoint: they work on requests pasted by the user and keep an in-memory list for the browser session only. */
import { toCurl } from "../core/request";
import { NET_OPTIONS, netOut, runNet } from "../core/rpcnet";
import { opt } from "../core/soap";
import { defineTool, fail, fromBoth, jsonOut, out, pick, selectOpt, type ApiOption, type ApiToolMap } from "../core/spec";
import {
  FRAMEWORKS,
  HMAC_ALGS,
  PROVIDERS,
  detectProvider,
  describeEvent,
  endpointCode,
  getH,
  hashSeed,
  parseCapture,
  requirementsText,
  rng,
  sessionAdd,
  sessionEntries,
  signHeaders,
  toB64,
  toB64Url,
  toHex,
  verifyDelivery,
  type Capture,
  type Framework,
  type Provider,
  NO_HOSTING,
} from "../core/webhook";
import {
  NET_LIMIT,
  SECRET_NOTE,
  genericFrom,
  genericOpts,
  headersOpt,
  providerOf,
  secretOpt,
  shown,
  tsFrom,
  urlOpt,
} from "./webhook-common";
import { parseHeaderLines } from "../core/soap";

export const CAP_GITHUB = `POST /hooks/github HTTP/1.1
Host: example.com
Content-Type: application/json
User-Agent: GitHub-Hookshot/044aadd
X-GitHub-Event: ping
X-GitHub-Delivery: 72d3162e-cc78-11e3-81ab-4c9367dc0958
X-Hub-Signature-256: sha256=bcf4aa51133ef9ab7d02f9da6e30ed7529389095a3c94d76a76608dfd05e2c49

{"zen":"Keep it logically awesome."}`;

export const CAP_STRIPE = `POST /hooks/stripe HTTP/1.1
Host: example.com
Content-Type: application/json
Stripe-Signature: t=1700000000,v1=dfb4777aaaec4ea29ff455dd4df7fe6b2ef71096ad3a93a158db7e100109ea91

{"id":"evt_1","object":"event","type":"invoice.paid"}`;

const captureInput = (
  en = "The captured request: a raw HTTP request or a cURL command copied from your logs.",
  kh = "សំណើដែលបានចាប់យក៖ សំណើ HTTP ដើម ឬពាក្យបញ្ជា cURL ដែលចម្លងពី log របស់អ្នក។",
): ApiOption => ({ name: "input", type: "textarea", required: true, default: "", desc: [en, kh] });
const autoProvider = selectOpt("provider", ["auto", ...PROVIDERS], "auto", [
  "Provider scheme; auto detects it from the headers.",
  "គ្រោងការណ៍ provider៖ auto រកឃើញពីក្បាល។",
]);
const nowOpt = opt(
  "now",
  "text",
  "",
  "Clock for the replay window in Unix seconds (empty uses the current time).",
  "នាឡិកាសម្រាប់ផ្ទាំងបង្ហាញឡើងវិញ គិតជា Unix seconds (ទទេប្រើពេលបច្ចុប្បន្ន)។",
);
const tolOpt = opt(
  "toleranceSec",
  "number",
  300,
  "Replay window in seconds for timestamped schemes.",
  "ផ្ទាំងបង្ហាញឡើងវិញគិតជាវិនាទី សម្រាប់គ្រោងការណ៍មាន timestamp។",
  { min: 1, max: 86400 },
);
const frameworkOpt = selectOpt("framework", FRAMEWORKS, "express", [
  "Framework of the starter receiver code.",
  "framework នៃកូដ receiver ចាប់ផ្តើម។",
]);
const LOCAL_LIMIT: [string, string] = [
  "Local inspector: it never receives or hosts anything. Pasted text can lose exact bytes (line endings, trailing newline), which changes HMACs; the session list lives in memory and disappears when the page is reloaded.",
  "ឧបករណ៍ត្រួតពិនិត្យក្នុងម៉ាស៊ីន៖ វាមិនដែលទទួល ឬបង្ហោះអ្វីទេ។ អត្ថបទដែលបិទភ្ជាប់អាចបាត់ byte ពិតប្រាកដ (ចុងបន្ទាត់ បន្ទាត់ថ្មីនៅចុង) ដែលប្តូរ HMAC ហើយបញ្ជីសម័យនៅក្នុងអង្គចងចាំ ហើយបាត់ពេលផ្ទុកទំព័រឡើងវិញ។",
];

function nowOf(o: { str: (n: string, d?: string | null) => string | null }): number {
  const v = (o.str("now", "") ?? "").trim();
  if (!v) return Math.floor(Date.now() / 1000);
  if (!/^\d{1,12}$/.test(v)) fail("BAD_NOW", ["now must be Unix seconds.", "now ត្រូវជា Unix seconds។"]);
  return Number(v);
}

const verdict = (c: { name: string; ok: boolean; detail: string }): string => `${c.ok ? "PASS" : "FAIL"}  ${c.name}: ${c.detail}`;

/** Splits a pasted log into captures: blocks separated by a line of three or more dashes. */
function splitBlocks(text: string): string[] {
  const blocks = text
    .split(/^\s*-{3,}\s*$/m)
    .map((b) => b.trim())
    .filter(Boolean);
  if (!blocks.length) fail("MISSING_INPUT", ["Paste at least one captured request.", "សូមបិទភ្ជាប់សំណើដែលបានចាប់យកយ៉ាងហោចណាស់មួយ។"]);
  if (blocks.length > 200) fail("TOO_MANY", ["At most 200 captures per run.", "អតិបរមា 200 ការចាប់យកក្នុងមួយដំណើរការ។"]);
  return blocks;
}

function metaOf(block: string): { meta: Record<string, string>; rest: string } {
  const m = /^@\s*([^\n]*)\n?/.exec(block);
  if (!m) return { meta: {}, rest: block };
  const meta: Record<string, string> = {};
  for (const kv of m[1].split(/\s+/)) {
    const i = kv.indexOf("=");
    if (i > 0) meta[kv.slice(0, i)] = kv.slice(i + 1);
  }
  return { meta, rest: block.slice(m[0].length) };
}

interface Judged {
  c: Capture;
  provider: Provider;
  event: string;
  deliveryId: string;
  sig: "valid" | "invalid" | "not-checked";
  checks: { name: string; ok: boolean; detail: string }[];
  meta: Record<string, string>;
  bodyHash: string;
}

async function judgeCapture(
  raw: string,
  o: Parameters<typeof genericFrom>[0],
  opts: { secret: string; now: number; tol: number; provider: string; record: boolean },
): Promise<Judged> {
  const { meta, rest } = metaOf(raw);
  const c = parseCapture(rest);
  const provider = opts.provider === "auto" ? detectProvider(c.headers) : (opts.provider as Provider);
  const d = describeEvent(c, provider);
  let sig: Judged["sig"] = "not-checked";
  let checks: Judged["checks"] = [];
  if (opts.secret) {
    const v = await verifyDelivery({
      provider,
      headers: c.headers,
      body: c.body,
      secret: opts.secret,
      now: opts.now,
      toleranceSec: opts.tol,
      generic: genericFrom(o),
    });
    checks = v.checks;
    sig = v.valid ? "valid" : "invalid";
  }
  if (opts.record) sessionAdd(c, { signature: sig, provider });
  return { c, provider, event: d.event, deliveryId: d.deliveryId, sig, checks, meta, bodyHash: hashSeed(c.body).toString(16) };
}

const recordOpt = opt(
  "record",
  "boolean",
  true,
  "Add the request to the in-memory session list (cleared when the page reloads).",
  "បន្ថែមសំណើទៅបញ្ជីសម័យក្នុងអង្គចងចាំ (សម្អាតពេលផ្ទុកទំព័រឡើងវិញ)។",
);

const flatten = (v: unknown, path: string, rows: [string, string, string][], depth: number, max: number): void => {
  if (rows.length >= max) return;
  if (depth > 64) {
    rows.push([path, "...", "(maximum depth)"]);
    return;
  }
  if (Array.isArray(v)) {
    rows.push([path || "$", "array", `[${v.length}]`]);
    v.slice(0, 50).forEach((x, i) => flatten(x, `${path}[${i}]`, rows, depth + 1, max));
  } else if (v && typeof v === "object") {
    const keys = Object.keys(v);
    rows.push([path || "$", "object", `{${keys.length}}`]);
    for (const k of keys) flatten((v as Record<string, unknown>)[k], path ? `${path}.${k}` : k, rows, depth + 1, max);
  } else
    rows.push([
      path || "$",
      v === null ? "null" : typeof v,
      typeof v === "string" ? JSON.stringify(v.length > 80 ? `${v.slice(0, 80)}...` : v) : String(v),
    ]);
};

/** Maximum nesting of a JSON text without parsing it (so hostile depth is rejected before JSON.parse and recursion). */
export function jsonDepth(text: string): number {
  let d = 0;
  let max = 0;
  let inStr = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === "\\") i++;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === "{" || ch === "[") max = Math.max(max, ++d);
    else if (ch === "}" || ch === "]") d--;
  }
  return max;
}

function parsePayload(text: string): { kind: "json" | "form"; value: unknown } {
  const t = text.trim();
  if (/^[[{]/.test(t) || /^(["\d-]|true|false|null)/.test(t)) {
    if (jsonDepth(t) > 200) fail("TOO_DEEP", ["The JSON is nested deeper than 200 levels.", "JSON ជ្រៅលើសពី 200 កម្រិត។"]);
    try {
      return { kind: "json", value: JSON.parse(t) };
    } catch (e) {
      return fail("BAD_JSON", ["The payload is not valid JSON: {detail}.", "payload មិនមែនជា JSON ត្រឹមត្រូវទេ៖ {detail}។"], {
        detail: e instanceof Error ? e.message : String(e),
      });
    }
  }
  if (/^[^=\s&]+=/.test(t)) {
    const o: Record<string, string | string[]> = Object.create(null) as Record<string, string | string[]>;
    for (const kv of t.split("&")) {
      const i = kv.indexOf("=");
      const dec = (s: string) => {
        try {
          return decodeURIComponent(s.replace(/\+/g, " "));
        } catch {
          return s;
        }
      };
      const k = dec(i < 0 ? kv : kv.slice(0, i));
      if (k === "__proto__") continue;
      const val = dec(i < 0 ? "" : kv.slice(i + 1));
      const prev = o[k];
      o[k] = prev === undefined ? val : Array.isArray(prev) ? [...prev, val] : [prev, val];
    }
    if (o.payload && typeof o.payload === "string" && /^\s*[{[]/.test(o.payload)) {
      try {
        if (jsonDepth(o.payload) <= 200) return { kind: "form", value: { ...o, payload: JSON.parse(o.payload) } };
      } catch {
        /* keep the string */
      }
    }
    return { kind: "form", value: o };
  }
  return fail("UNKNOWN_FORMAT", [
    "The payload is neither JSON nor application/x-www-form-urlencoded text.",
    "payload មិនមែនជា JSON ឬអត្ថបទ application/x-www-form-urlencoded ទេ។",
  ]);
}

function sortKeys(v: unknown, depth = 0): unknown {
  if (depth > 200) return v;
  if (Array.isArray(v)) return v.map((x) => sortKeys(x, depth + 1));
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, sortKeys((v as Record<string, unknown>)[k], depth + 1)]),
    );
  return v;
}

const hms = (s: number): string =>
  `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m ${String(Math.floor(s % 60)).padStart(2, "0")}s`;

export const WEBHOOK_INSPECTOR_TOOLS: ApiToolMap = {
  "webhook-receiver": defineTool({
    nameKh: "កម្មវិធីត្រួតពិនិត្យ Webhook Receiver",
    desc: [
      "A LOCAL receiver simulator: paste a request your endpoint received (raw HTTP or cURL) and it parses it, detects the provider, verifies the signature and replay window, and tells you what to answer. It does not host an endpoint.",
      "ឧបករណ៍ក្លែង receiver ក្នុងម៉ាស៊ីន៖ បិទភ្ជាប់សំណើដែល endpoint របស់អ្នកទទួលបាន (HTTP ដើម ឬ cURL) វានឹង parse រកឃើញ provider ផ្ទៀងផ្ទាត់ហត្ថលេខា និងផ្ទាំងបង្ហាញឡើងវិញ ហើយប្រាប់អ្នកអំពីចម្លើយ។ វាមិនបង្ហោះ endpoint ទេ។",
    ],
    use: [
      "Use it to debug a delivery you captured in your logs, and to get a starter receiver with raw-body signature checking.",
      "ប្រើដើម្បី debug ការបញ្ជូនដែលអ្នកចាប់បានក្នុង log និងដើម្បីទទួលបាន receiver ចាប់ផ្តើមដែលមានការផ្ទៀងផ្ទាត់ហត្ថលេខាលើ body ដើម។",
    ],
    kind: "inspector",
    sensitive: true,
    ui: { inputLanguage: "text", outputLanguage: "text" },
    options: [captureInput(), autoProvider, secretOpt(), nowOpt, tolOpt, frameworkOpt, recordOpt, ...genericOpts],
    samples: [
      { input: CAP_GITHUB, options: { secret: "s3cret" } },
      { input: CAP_STRIPE, options: { secret: "whsec_test_secret", now: "1700000100", framework: "fastapi" } },
    ],
    limits: LOCAL_LIMIT,
    related: ["webhook-listener", "webhook-signature-validator", "webhook-endpoint-generator", "webhook-request-inspector"],
    run: fromBoth(async (text, o) => {
      if (!text.trim()) fail("MISSING_INPUT", ["Paste a captured request.", "សូមបិទភ្ជាប់សំណើដែលបានចាប់យក។"]);
      const secret = o.str("secret", "") ?? "";
      const j = await judgeCapture(text, o, {
        secret,
        now: nowOf(o),
        tol: o.int("toleranceSec", 300, 1, 86400),
        provider: o.str("provider", "auto")!,
        record: o.bool("record", true),
      });
      const fw = o.choice("framework", FRAMEWORKS, "express") as Framework;
      const answer =
        j.sig === "invalid"
          ? "401 Unauthorized (or 400 for a stale timestamp), and do not process the payload."
          : "200 OK immediately; process asynchronously and deduplicate by event id.";
      const lines = [
        "# Webhook Receiver (local inspector)",
        pick(NO_HOSTING),
        "",
        "## Request",
        `${j.c.method} ${j.c.url}`,
        `provider: ${j.provider}   event: ${j.event || "-"}   delivery id: ${j.deliveryId || "-"}   body: ${new TextEncoder().encode(j.c.body).length} bytes`,
        "",
        "## Signature",
        ...(secret ? j.checks.map(verdict) : ["Not checked: enter the signing secret to verify."]),
        "",
        "## What your endpoint should answer",
        answer,
        "",
        requirementsText(),
        "",
        `## Starter receiver (${fw})`,
        endpointCode(fw, j.provider, {
          path: (() => {
            try {
              return new URL(j.c.url, "https://x.invalid").pathname;
            } catch {
              return "/webhook";
            }
          })(),
          envVar: "WEBHOOK_SECRET",
          tolerance: o.int("toleranceSec", 300, 1, 86400),
          generic: genericFrom(o),
        }),
      ];
      return out(lines.join("\n"), "webhook-receiver.txt", "text/plain", {
        provider: j.provider,
        signature: j.sig,
        session: sessionEntries().length,
      });
    }, false),
  }),

  "webhook-listener": defineTool({
    nameKh: "កម្មវិធីត្រួតពិនិត្យ Webhook Listener",
    desc: [
      "A LOCAL listener feed: paste several captured requests separated by --- lines and see them as a timeline with provider, event, delivery id, signature verdict and duplicate detection. It cannot listen on a port.",
      "ព័ត៌មានបញ្ជូន listener ក្នុងម៉ាស៊ីន៖ បិទភ្ជាប់សំណើដែលបានចាប់យកច្រើនដែលបំបែកដោយបន្ទាត់ --- ហើយមើលជាបន្ទាត់ពេលវេលាជាមួយ provider event delivery id លទ្ធផលហត្ថលេខា និងការរកឃើញស្ទួន។ វាមិនអាចស្តាប់ port បានទេ។",
    ],
    use: [
      "Use it on a batch of captures (for example from a reverse proxy log) to spot bad signatures and duplicate deliveries at a glance.",
      "ប្រើលើបណ្តុំនៃការចាប់យក (ឧទាហរណ៍ពី log reverse proxy) ដើម្បីរកឃើញហត្ថលេខាមិនត្រឹមត្រូវ និងការបញ្ជូនស្ទួនភ្លាមៗ។",
    ],
    kind: "inspector",
    sensitive: true,
    ui: { inputLanguage: "text", outputLanguage: "text" },
    options: [
      captureInput("Captured requests separated by a line of three dashes (---).", "សំណើដែលបានចាប់យក បំបែកដោយបន្ទាត់ដាច់បី (---)។"),
      autoProvider,
      secretOpt(),
      nowOpt,
      tolOpt,
      recordOpt,
      opt("includeSession", "boolean", false, "Also list the earlier entries of this browser session.", "ក៏រាយធាតុមុនៗនៃសម័យកម្មវិធីរុករកនេះដែរ។"),
      ...genericOpts,
    ],
    samples: [
      { input: `${CAP_GITHUB}\n---\n${CAP_GITHUB}\n---\n${CAP_STRIPE}`, options: { secret: "s3cret", now: "1700000100" } },
      { input: CAP_STRIPE, options: { secret: "wrong", now: "1700001000", provider: "stripe" } },
    ],
    limits: LOCAL_LIMIT,
    tips: [
      [
        "To really listen you need a public HTTPS URL: run your receiver (see the Webhook Endpoint Generator) and expose it with a tunnel such as ngrok or cloudflared; this page cannot do that.",
        "ដើម្បីស្តាប់ពិតប្រាកដ អ្នកត្រូវការ URL HTTPS សាធារណៈ៖ ដំណើរការ receiver របស់អ្នក (មើល Webhook Endpoint Generator) ហើយបើកវាតាម tunnel ដូចជា ngrok ឬ cloudflared ទំព័រនេះមិនអាចធ្វើបានទេ។",
      ],
    ],
    related: ["webhook-receiver", "webhook-delivery-history", "webhook-endpoint-generator"],
    run: fromBoth(async (text, o) => {
      const blocks = splitBlocks(text);
      const rows: string[] = [];
      const seen = new Map<string, number>();
      let bad = 0;
      let dup = 0;
      for (const [i, b] of blocks.entries()) {
        const j = await judgeCapture(b, o, {
          secret: o.str("secret", "") ?? "",
          now: nowOf(o),
          tol: o.int("toleranceSec", 300, 1, 86400),
          provider: o.str("provider", "auto")!,
          record: o.bool("record", true),
        });
        const key = j.deliveryId || j.bodyHash;
        const prev = seen.get(key);
        seen.set(key, (prev ?? 0) + 1);
        if (prev) dup++;
        if (j.sig === "invalid") bad++;
        rows.push(
          `${String(i + 1).padStart(3)}  ${j.provider.padEnd(8)} ${(j.event || "-").padEnd(26)} ${(j.deliveryId || "-").slice(0, 36).padEnd(36)} ${j.sig.padEnd(11)}${prev ? " DUPLICATE" : ""}`,
        );
      }
      const lines = [
        "# Webhook Listener (local feed)",
        pick(NO_HOSTING),
        "",
        `  #  provider event                      delivery id                          signature`,
        ...rows,
        "",
        `${blocks.length} request(s), ${bad} with a bad signature, ${dup} duplicate(s).`,
      ];
      if (o.bool("includeSession", false))
        lines.push(
          "",
          "## Session list",
          ...sessionEntries().map((e) => `${e.at}. ${e.provider} ${e.event || "-"} ${e.method} ${e.path} ${e.signature}`),
        );
      return out(lines.join("\n") + "\n", "webhook-listener.txt", "text/plain", {
        requests: blocks.length,
        badSignatures: bad,
        duplicates: dup,
      });
    }, false),
  }),

  "webhook-request-inspector": defineTool({
    nameKh: "កម្មវិធីត្រួតពិនិត្យ Webhook Request",
    desc: [
      "Parses a captured webhook request and reports its anatomy: URL and query, headers grouped (signature, delivery, content), body type and size, detected provider and event, and warnings such as secrets in the URL.",
      "Parse សំណើ webhook ដែលបានចាប់យក ហើយរាយការណ៍រចនាសម្ព័ន្ធ៖ URL និង query ក្បាលដែលដាក់ជាក្រុម (ហត្ថលេខា delivery មាតិកា) ប្រភេទ និងទំហំ body provider និង event ដែលរកឃើញ និងការព្រមានដូចជាសម្ងាត់ក្នុង URL។",
    ],
    use: [
      "Use it to understand an unknown webhook before writing a handler: what identifies it, what is signed, what to deduplicate on.",
      "ប្រើដើម្បីយល់ពី webhook មិនស្គាល់ មុនសរសេរ handler៖ អ្វីកំណត់អត្តសញ្ញាណវា អ្វីត្រូវបានចុះហត្ថលេខា និងអ្វីដែលត្រូវបំបាត់ស្ទួន។",
    ],
    kind: "parser",
    sensitive: true,
    ui: { inputLanguage: "text", outputLanguage: "json" },
    options: [captureInput()],
    samples: [
      { input: CAP_GITHUB },
      {
        input:
          "curl -X POST 'https://example.com/hook?token=abc123&x=1' -H 'Content-Type: application/x-www-form-urlencoded' -H 'Authorization: Bearer topsecret' -d 'payload=%7B%22a%22%3A1%7D&b=2'",
      },
    ],
    limits: LOCAL_LIMIT,
    related: ["webhook-receiver", "webhook-payload-viewer", "webhook-signature-validator"],
    run: fromBoth((text) => {
      const c = parseCapture(text);
      const provider = detectProvider(c.headers);
      const d = describeEvent(c, provider);
      let u: URL | null = null;
      try {
        u = new URL(c.url);
      } catch {
        /* relative */
      }
      const query = u
        ? [...u.searchParams.entries()].map(([k, v]) => ({ name: k, value: /token|key|secret|sig|auth|pass/i.test(k) ? "<redacted>" : v }))
        : [];
      const group = (re: RegExp) =>
        c.headers
          .filter((h) => re.test(h.name))
          .map((h) => ({ name: h.name, value: /authorization|token|cookie/i.test(h.name) ? "<redacted>" : h.value }));
      const ct = getH(c.headers, "Content-Type") ?? "";
      const bytes = new TextEncoder().encode(c.body).length;
      let bodyKind = "empty";
      let bodyOk = true;
      if (c.body) {
        if (/^\s*[[{]/.test(c.body)) {
          bodyKind = "json";
          try {
            JSON.parse(c.body);
          } catch {
            bodyOk = false;
          }
        } else if (/^\s*</.test(c.body)) bodyKind = "xml";
        else if (/^[^=\s&]+=/.test(c.body)) bodyKind = "form";
        else bodyKind = "text";
      }
      const warnings: string[] = [];
      if (!ct && c.body) warnings.push("No Content-Type header: receivers cannot know how to parse the body.");
      if (bodyKind === "json" && ct && !/json/i.test(ct)) warnings.push(`The body looks like JSON but Content-Type is ${ct}.`);
      if (!bodyOk) warnings.push("The body looks like JSON but does not parse.");
      if (query.some((q) => q.value === "<redacted>"))
        warnings.push(
          "A secret-looking query parameter is in the URL: URLs end up in logs and proxies; use a header or body signature instead.",
        );
      if (u && u.protocol === "http:")
        warnings.push("The URL is plain http: signatures do not protect the content from being read; use https in production.");
      if (c.headers.filter((h) => h.name.toLowerCase() === "content-type").length > 1) warnings.push("Duplicate Content-Type headers.");
      if (!group(/signature|token|hmac/i).length && !getH(c.headers, "Authorization"))
        warnings.push("No signature, token or Authorization header: anyone who knows the URL can post to this endpoint.");
      if (bytes > 1_000_000) warnings.push("The body is larger than 1 MB: set a body size limit on the receiver.");
      return jsonOut(
        {
          method: c.method,
          url: u ? { scheme: u.protocol.replace(":", ""), host: u.host, path: u.pathname, query } : c.url,
          detectedProvider: provider,
          event: d.event || null,
          deliveryId: d.deliveryId || null,
          signatureAndAuth: group(/signature|token|hmac|authorization/i),
          deliveryHeaders: group(/delivery|event|webhook|hook-id|request-id|uuid|retry|timestamp/i),
          contentHeaders: group(/^content-|^accept|^user-agent/i),
          body: { kind: bodyKind, bytes, contentType: ct || null, validSyntax: bodyOk },
          warnings,
          curl: toCurl(
            {
              method: c.method,
              url: c.url,
              headers: c.headers,
              body: c.body ? { kind: "raw", text: c.body } : { kind: "none" },
              opts: {},
              warnings: [],
            },
            { redact: true },
          ),
        },
        "webhook-request.json",
        { provider, warnings: warnings.length },
      );
    }, false),
  }),

  "webhook-payload-viewer": defineTool({
    nameKh: "កម្មវិធីមើល Webhook Payload",
    desc: [
      "Shows a webhook payload (JSON or form-encoded, including the Slack and GitHub form `payload=` convention) as a path table with types and values, plus size, depth and key counts.",
      "បង្ហាញ payload webhook (JSON ឬ form-encoded រួមទាំងអនុសញ្ញា `payload=` របស់ Slack និង GitHub) ជាតារាង path ជាមួយប្រភេទ និងតម្លៃ ព្រមទាំងទំហំ ជម្រៅ និងចំនួន key។",
    ],
    use: [
      "Use it to find the field you need (for example data.object.id) in a large event.",
      "ប្រើដើម្បីរកវាលដែលអ្នកត្រូវការ (ឧទាហរណ៍ data.object.id) ក្នុង event ធំ។",
    ],
    kind: "parser",
    sensitive: true,
    ui: { inputLanguage: "json", outputLanguage: "text" },
    options: [
      captureInput("The payload body (JSON or form-encoded).", "body payload (JSON ឬ form-encoded)។"),
      opt("maxRows", "number", 200, "Maximum number of path rows to list.", "ចំនួនជួរ path អតិបរមាដែលត្រូវរាយ។", { min: 10, max: 2000 }),
    ],
    samples: [
      {
        input:
          '{"id":"evt_1","type":"invoice.paid","data":{"object":{"id":"in_1","amount_paid":4900,"lines":[{"id":"il_1"},{"id":"il_2"}]}},"livemode":false}',
      },
      { input: "payload=%7B%22action%22%3A%22opened%22%2C%22number%22%3A7%7D&token=abc", options: { maxRows: 20 } },
    ],
    limits: [
      "Arrays show their first 50 items; nesting deeper than 200 levels is rejected before parsing.",
      "array បង្ហាញធាតុ 50 ដំបូង៖ ការដាក់ជាន់ជ្រៅលើសពី 200 កម្រិតត្រូវបានបដិសេធមុន parse។",
    ],
    related: ["webhook-payload-formatter", "webhook-payload-validator", "webhook-request-inspector"],
    run: fromBoth((text, o) => {
      const p = parsePayload(text);
      const rows: [string, string, string][] = [];
      const max = o.int("maxRows", 200, 10, 2000);
      flatten(p.value, "", rows, 0, max);
      const w0 = Math.max(4, ...rows.map((r) => r[0].length));
      const lines = [
        `format: ${p.kind}   size: ${new TextEncoder().encode(text).length} bytes   paths: ${rows.length}${rows.length >= max ? " (truncated)" : ""}`,
        "",
        `${"path".padEnd(w0)}  type     value`,
        ...rows.map((r) => `${r[0].padEnd(w0)}  ${r[1].padEnd(7)}  ${r[2]}`),
      ];
      return out(lines.join("\n") + "\n", "webhook-payload.txt", "text/plain", { paths: rows.length, format: p.kind });
    }, false),
  }),

  "webhook-payload-formatter": defineTool({
    nameKh: "កម្មវិធីតម្រឹម Webhook Payload",
    desc: [
      "Pretty prints, minifies or key-sorts a webhook JSON payload and converts form-encoded payloads to JSON. Remember that formatting changes the bytes: sign and verify the original.",
      "តម្រឹម បង្រួម ឬតម្រៀប key នៃ payload JSON របស់ webhook ហើយបំលែង payload form-encoded ទៅជា JSON។ ចាំថាការតម្រឹមផ្លាស់ប្តូរ byte៖ ចុះហត្ថលេខា និងផ្ទៀងផ្ទាត់ដើម។",
    ],
    use: [
      "Use it to read a minified payload or to normalize two payloads before diffing them.",
      "ប្រើដើម្បីអាច payload ដែលបានបង្រួម ឬធ្វើឱ្យ payload ពីរមានលំនាំដូចគ្នា មុនប្រៀបធៀប។",
    ],
    kind: "formatter",
    ui: { inputLanguage: "json", outputLanguage: "json" },
    options: [
      captureInput("The payload body (JSON or form-encoded).", "body payload (JSON ឬ form-encoded)។"),
      opt("indent", "number", 2, "Spaces per indentation level (0 minifies).", "ចំនួនចន្លោះក្នុងមួយកម្រិតចូលបន្ទាត់ (0 គឺបង្រួម)។", { min: 0, max: 8 }),
      opt("sortKeys", "boolean", false, "Sort object keys alphabetically.", "តម្រៀប key របស់វត្ថុតាមអក្ខរក្រម។"),
    ],
    samples: [{ input: '{"b":1,"a":{"z":true,"y":[1,2]}}' }, { input: "a=1&b=x%20y&b=z", options: { indent: 0, sortKeys: true } }],
    limits: [
      "Formatting never keeps the original bytes: a signature computed over the original body will not match the formatted text.",
      "ការតម្រឹមមិនរក្សា byte ដើមទេ៖ ហត្ថលេខាដែលគណនាលើ body ដើមនឹងមិនត្រូវនឹងអត្ថបទដែលបានតម្រឹមទេ។",
    ],
    related: ["webhook-payload-viewer", "webhook-payload-validator"],
    run: fromBoth((text, o) => {
      const p = parsePayload(text);
      const v = o.bool("sortKeys", false) ? sortKeys(p.value) : p.value;
      const n = o.int("indent", 2, 0, 8);
      return out(JSON.stringify(v, null, n || undefined) + "\n", "payload.json", "application/json", { from: p.kind });
    }, false),
  }),

  "webhook-payload-validator": defineTool({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ Webhook Payload",
    desc: [
      "Checks a payload against the documented shape of a provider (Stripe event object, GitHub and GitLab events, Slack and Discord message limits) plus your own required paths.",
      "ពិនិត្យ payload តាមរូបរាងដែលបានចងក្រងឯកសាររបស់ provider (វត្ថុ event របស់ Stripe, event GitHub និង GitLab ដែនកំណត់សាររបស់ Slack និង Discord) ព្រមទាំង path ដែលត្រូវការរបស់អ្នក។",
    ],
    use: [
      "Use it before posting to Discord or Slack (limits make the API return 400) or to validate fixtures for a handler.",
      "ប្រើមុនផ្ញើទៅ Discord ឬ Slack (ដែនកំណត់ធ្វើឱ្យ API ត្រឡប់ 400) ឬដើម្បីផ្ទៀងផ្ទាត់ fixture សម្រាប់ handler។",
    ],
    kind: "validator",
    ui: { inputLanguage: "json", outputLanguage: "json" },
    options: [
      captureInput("The JSON payload.", "payload JSON។"),
      selectOpt("provider", PROVIDERS, "stripe", ["Which provider's rules to apply.", "ច្បាប់របស់ provider ណាមួយត្រូវអនុវត្ត។"]),
      opt(
        "requiredPaths",
        "text",
        "",
        "Comma separated dotted paths that must exist, for example data.object.id.",
        "path មានចំណុចបំបែកដោយក្បៀស ដែលត្រូវតែមាន ឧទាហរណ៍ data.object.id។",
      ),
    ],
    samples: [
      {
        input:
          '{"id":"evt_1","object":"event","type":"invoice.paid","created":1700000000,"livemode":false,"data":{"object":{"id":"in_1"}}}',
        options: { provider: "stripe", requiredPaths: "data.object.id" },
      },
      { input: '{"content":"","embeds":[{"title":"x"}]}', options: { provider: "discord" } },
    ],
    limits: [
      "The rules cover the documented required fields and limits, not every event type; an empty error list does not guarantee the provider accepts the payload.",
      "ច្បាប់គ្របដណ្តប់វាលចាំបាច់ និងដែនកំណត់ដែលបានចងក្រងឯកសារ មិនមែនគ្រប់ប្រភេទ event ទេ៖ បញ្ជីកំហុសទទេមិនធានាថា provider ទទួល payload ទេ។",
    ],
    related: ["webhook-payload-generator", "discord-webhook-tester", "slack-webhook-tester"],
    run: fromBoth((text, o) => {
      const p = parsePayload(text);
      const errors: string[] = [];
      const warnings: string[] = [];
      const v = p.value as Record<string, unknown>;
      const prov = providerOf(o, "stripe");
      if (!v || typeof v !== "object" || Array.isArray(v)) errors.push("The top level must be a JSON object.");
      else {
        const isStr = (x: unknown, max: number, name: string) => {
          if (x !== undefined && typeof x !== "string") errors.push(`${name} must be a string.`);
          else if (typeof x === "string" && x.length > max) errors.push(`${name} is ${x.length} characters; the limit is ${max}.`);
        };
        if (prov === "stripe") {
          if (typeof v.id !== "string" || !v.id.startsWith("evt_")) errors.push('id must be a string starting with "evt_".');
          if (v.object !== "event") errors.push('object must be "event".');
          if (typeof v.type !== "string") errors.push("type must be a string such as invoice.paid.");
          if (!Number.isInteger(v.created)) errors.push("created must be an integer Unix timestamp.");
          if (typeof v.livemode !== "boolean") errors.push("livemode must be a boolean.");
          if (!v.data || typeof v.data !== "object" || typeof (v.data as Record<string, unknown>).object !== "object")
            errors.push("data.object must be an object.");
        } else if (prov === "github") {
          if (!v.repository && !v.hook && !v.organization) warnings.push("Most GitHub events carry repository (ping carries hook).");
          if (!v.sender) warnings.push("GitHub events normally carry sender.");
          if (["opened", "closed", "created", "deleted"].includes(String(v.action)) === false && v.action !== undefined)
            warnings.push(`Unusual action "${String(v.action)}".`);
        } else if (prov === "gitlab") {
          if (typeof v.object_kind !== "string") errors.push("object_kind (push, merge_request, issue, pipeline ...) is required.");
        } else if (prov === "slack") {
          if (v.type === "url_verification") {
            if (typeof v.challenge !== "string") errors.push("url_verification needs a challenge string.");
          } else if (v.type === "event_callback") {
            if (typeof v.event !== "object" || !v.event) errors.push("event_callback needs an event object.");
            if (typeof v.event_id !== "string") warnings.push("event_id is used to deduplicate retries.");
          } else {
            if (v.text === undefined && v.blocks === undefined && v.attachments === undefined)
              errors.push("An incoming message needs text, blocks or attachments.");
            if (Array.isArray(v.blocks) && v.blocks.length > 50) errors.push(`blocks has ${v.blocks.length} items; the limit is 50.`);
            if (v.blocks !== undefined && v.text === undefined)
              warnings.push("Add text as the notification fallback when you send blocks.");
          }
        } else if (prov === "discord") {
          isStr(v.content, 2000, "content");
          isStr(v.username, 80, "username");
          if (v.content === undefined || v.content === "")
            if (!(Array.isArray(v.embeds) && v.embeds.length) && !v.components && !v.file)
              errors.push("A message needs content, embeds, components or a file.");
          if (Array.isArray(v.embeds)) {
            if (v.embeds.length > 10) errors.push(`embeds has ${v.embeds.length} items; the limit is 10.`);
            let total = 0;
            for (const [i, e] of (v.embeds as Record<string, unknown>[]).entries()) {
              isStr(e.title, 256, `embeds[${i}].title`);
              isStr(e.description, 4096, `embeds[${i}].description`);
              if (Array.isArray(e.fields) && e.fields.length > 25)
                errors.push(`embeds[${i}].fields has ${e.fields.length} items; the limit is 25.`);
              total += String(e.title ?? "").length + String(e.description ?? "").length;
            }
            if (total > 6000) errors.push(`The embeds hold ${total} characters of title and description; the combined limit is 6000.`);
          }
        } else if (v.id === undefined && v.type === undefined)
          warnings.push("No id or type field: receivers cannot deduplicate or route this event.");
        for (const path of (o.str("requiredPaths", "") ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)) {
          let cur: unknown = v;
          for (const k of path.split(".")) cur = cur && typeof cur === "object" ? (cur as Record<string, unknown>)[k] : undefined;
          if (cur === undefined) errors.push(`Required path ${path} is missing.`);
        }
      }
      return jsonOut({ valid: errors.length === 0, provider: prov, errors, warnings }, "webhook-payload-validation.json", {
        valid: errors.length === 0,
      });
    }, false),
  }),

  "webhook-secret-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើតសម្ងាត់ Webhook",
    desc: [
      "Generates random webhook signing secrets with crypto.getRandomValues in whsec_, hex, Base64, Base64URL or alphanumeric form and shows their entropy in bits.",
      "បង្កើតសម្ងាត់ចុះហត្ថលេខា webhook ចៃដន្យដោយ crypto.getRandomValues ជាទម្រង់ whsec_ hex Base64 Base64URL ឬអក្សរលេខ ហើយបង្ហាញ entropy គិតជា bit។",
    ],
    use: [
      "Use it to create the shared secret for your own webhook senders and receivers, then store it in a secret manager or environment variable.",
      "ប្រើដើម្បីបង្កើតសម្ងាត់ចែករំលែកសម្រាប់អ្នកផ្ញើ និងអ្នកទទួល webhook របស់អ្នក ហើយរក្សាទុកក្នុង secret manager ឬ environment variable។",
    ],
    kind: "generator",
    sensitive: true,
    ui: { outputLanguage: "text" },
    options: [
      {
        name: "input",
        type: "textarea",
        required: false,
        default: "",
        desc: ["Not used; choose the format below.", "មិនប្រើទេ ជ្រើសទម្រង់ខាងក្រោម។"],
      },
      selectOpt("format", ["whsec", "hex", "base64", "base64url", "alnum"], "whsec", [
        "Output format: whsec (whsec_ + Base64, Stripe style), hex, Base64, Base64URL or alphanumeric.",
        "ទម្រង់៖ whsec (whsec_ + Base64 បែប Stripe), hex, Base64, Base64URL ឬអក្សរលេខ។",
      ]),
      opt("bytes", "number", 32, "Random bytes (16 to 128); 32 bytes is 256 bits.", "byte ចៃដន្យ (16 ដល់ 128)៖ 32 byte គឺ 256 bit។", {
        min: 16,
        max: 128,
      }),
      opt("count", "number", 1, "How many secrets to generate.", "ចំនួនសម្ងាត់ដែលត្រូវបង្កើត។", { min: 1, max: 10 }),
      opt(
        "prefix",
        "text",
        "",
        "Optional extra prefix (whsec_ is added by the whsec format).",
        "បុព្វបទបន្ថែមជាជម្រើស (whsec_ ត្រូវបានបន្ថែមដោយទម្រង់ whsec)។",
      ),
    ],
    samples: [
      { input: "", options: { format: "whsec", bytes: 32 } },
      { input: "", options: { format: "hex", bytes: 48, count: 2, prefix: "myapp_" } },
    ],
    limits: [
      "Secrets are created in your browser and never leave it; they are not saved anywhere, so copy and store them yourself. Each run gives different values.",
      "សម្ងាត់ត្រូវបានបង្កើតក្នុងកម្មវិធីរុករករបស់អ្នក ហើយមិនចាកចេញពីវាទេ ហើយមិនត្រូវបានរក្សាទុកនៅកន្លែងណាទេ ដូច្នេះសូមចម្លង និងរក្សាទុកដោយខ្លួនឯង។ ការដំណើរការនីមួយៗផ្តល់តម្លៃខុសគ្នា។",
    ],
    related: ["webhook-signature-generator", "webhook-hmac-validator", "webhook-endpoint-generator"],
    run: fromBoth((_t, o) => {
      const n = o.int("bytes", 32, 16, 128);
      const fmt = o.choice("format", ["whsec", "hex", "base64", "base64url", "alnum"] as const, "whsec");
      const count = o.int("count", 1, 1, 10);
      const prefix = o.str("prefix", "") ?? "";
      if (!/^[\w.-]{0,32}$/.test(prefix))
        fail("BAD_PREFIX", [
          "The prefix may contain letters, digits, _ . - only (up to 32).",
          "បុព្វបទអាចមានអក្សរ លេខ _ . - ប៉ុណ្ណោះ (រហូតដល់ 32)។",
        ]);
      const secrets: string[] = [];
      let bits = n * 8;
      for (let i = 0; i < count; i++) {
        const b = crypto.getRandomValues(new Uint8Array(n));
        let s: string;
        if (fmt === "hex") s = toHex(b);
        else if (fmt === "base64") s = toB64(b);
        else if (fmt === "base64url") s = toB64Url(b);
        else if (fmt === "alnum") {
          const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
          // rejection sampling: no modulo bias
          const out2: string[] = [];
          while (out2.length < n)
            for (const x of crypto.getRandomValues(new Uint8Array(n * 2))) if (x < 248 && out2.length < n) out2.push(chars[x % 62]);
          s = out2.join("");
          bits = Math.floor(n * Math.log2(62));
        } else s = `whsec_${toB64(b)}`;
        secrets.push(prefix + s);
      }
      const rating = bits >= 256 ? "excellent" : bits >= 128 ? "strong (128 bits is the usual minimum for HMAC keys)" : "weak";
      return out(
        [
          ...secrets,
          "",
          `entropy: ${bits} bits (${rating})`,
          "length: " + secrets[0].length + " characters",
          "",
          "Store it in a secret manager or an environment variable (for example WEBHOOK_SECRET), never in source control; rotate it by accepting both the old and new secret during a short overlap.",
          "",
        ].join("\n"),
        "webhook-secret.txt",
        "text/plain",
        { entropyBits: bits, count },
      );
    }, false),
  }),

  "webhook-retry-simulator": defineTool({
    nameKh: "កម្មវិធីក្លែងការព្យាយាមម្តងទៀត Webhook",
    desc: [
      "Simulates a sender's retry schedule: exponential, linear, fixed or Fibonacci backoff with optional jitter and a deterministic seed, a delay cap, and the attempt on which your receiver recovers, as a schedule table.",
      "ក្លែងកាលវិភាគព្យាយាមម្តងទៀតរបស់អ្នកផ្ញើ៖ backoff ជាអិចស្ប៉ូណង់ស្យែល លីនេអ៊ែរ ថេរ ឬ Fibonacci ជាមួយ jitter ជាជម្រើស និង seed ថេរ ដែនកំណត់ពេលយឺត និងការព្យាយាមដែល receiver ជាសះស្បើយ ជាតារាងកាលវិភាគ។",
    ],
    use: [
      "Use it to see how long a receiver outage can last before events are lost, and when duplicates will arrive.",
      "ប្រើដើម្បីមើលថា receiver ដាច់អាចយូរប៉ុនណា មុន event បាត់ និងពេលដែលស្ទួននឹងមកដល់។",
    ],
    kind: "inspector",
    ui: { outputLanguage: "text" },
    options: [
      {
        name: "input",
        type: "textarea",
        required: false,
        default: "",
        desc: [
          "Optional: the HTTP statuses your receiver returns per attempt, comma separated (for example 503,503,200). Overrides successOn.",
          "ជាជម្រើស៖ HTTP status ដែល receiver ត្រឡប់តាមការព្យាយាមនីមួយៗ បំបែកដោយក្បៀស (ឧទាហរណ៍ 503,503,200)។ ជំនួស successOn។",
        ],
      },
      selectOpt("strategy", ["exponential", "linear", "fixed", "fibonacci", "slack-like"], "exponential", [
        "Backoff shape. slack-like follows the documented Slack pattern (immediately, 1 minute, 5 minutes); real senders differ, check their docs.",
        "រូបរាង backoff។ slack-like ធ្វើតាមលំនាំដែល Slack បានចងក្រងឯកសារ (ភ្លាមៗ 1 នាទី 5 នាទី) ហើយអ្នកផ្ញើពិតខុសគ្នា សូមពិនិត្យឯកសាររបស់ពួកគេ។",
      ]),
      opt("baseSec", "number", 30, "First delay in seconds.", "ពេលយឺតដំបូងគិតជាវិនាទី។", { min: 1, max: 86400 }),
      opt("factor", "number", 2, "Multiplier per attempt (exponential).", "ពហុគុណក្នុងមួយការព្យាយាម (អិចស្ប៉ូណង់ស្យែល)។", { min: 1, max: 10 }),
      opt("maxDelaySec", "number", 3600, "Upper bound for one delay in seconds.", "ដែនកំណត់ខាងលើនៃពេលយឺតមួយ គិតជាវិនាទី។", {
        min: 1,
        max: 604800,
      }),
      opt(
        "attempts",
        "number",
        8,
        "Number of retries to simulate (after the first delivery).",
        "ចំនួនការព្យាយាមម្តងទៀតដែលត្រូវក្លែង (បន្ទាប់ពីការបញ្ជូនដំបូង)។",
        { min: 1, max: 50 },
      ),
      selectOpt("jitter", ["none", "full", "equal"], "none", [
        "Jitter: none, full (random 0..delay) or equal (delay/2 + random 0..delay/2).",
        "Jitter៖ none, full (ចៃដន្យ 0..delay) ឬ equal (delay/2 + ចៃដន្យ 0..delay/2)។",
      ]),
      opt("seed", "text", "1", "Seed so the jitter is reproducible.", "Seed ដើម្បីឱ្យ jitter អាចធ្វើឡើងវិញបាន។"),
      opt(
        "successOn",
        "number",
        0,
        "Attempt number (0 is the first delivery) on which the receiver answers 2xx; -1 means never.",
        "លេខការព្យាយាម (0 គឺការបញ្ជូនដំបូង) ដែល receiver ឆ្លើយ 2xx៖ -1 មានន័យថាមិនដែល។",
        { min: -1, max: 50 },
      ),
    ],
    samples: [
      { input: "", options: { strategy: "exponential", baseSec: 60, attempts: 6, successOn: 4 } },
      { input: "503,500,429,200", options: { strategy: "fibonacci", baseSec: 10, jitter: "full", seed: "42" } },
    ],
    limits: [
      "A generic model: real providers publish their own schedules and may stop retrying or disable the endpoint after repeated failures. Nothing is sent.",
      "ម៉ូដែលទូទៅ៖ provider ពិតផ្សព្វផ្សាយកាលវិភាគផ្ទាល់ខ្លួន ហើយអាចឈប់ព្យាយាម ឬបិទ endpoint បន្ទាប់ពីបរាជ័យម្តងហើយម្តងទៀត។ គ្មានអ្វីត្រូវបានផ្ញើទេ។",
    ],
    related: ["webhook-event-simulator", "webhook-response-generator", "webhook-delivery-history"],
    run: fromBoth((text, o) => {
      const r = rng(o.str("seed", "1") ?? "1");
      const base = o.int("baseSec", 30, 1, 86400);
      const factor = o.num("factor", 2, 1, 10);
      const cap = o.int("maxDelaySec", 3600, 1, 604800);
      const n = o.int("attempts", 8, 1, 50);
      const strat = o.choice("strategy", ["exponential", "linear", "fixed", "fibonacci", "slack-like"] as const, "exponential");
      const jit = o.choice("jitter", ["none", "full", "equal"] as const, "none");
      const statuses = text
        .split(/[,\s]+/)
        .filter(Boolean)
        .map(Number);
      if (statuses.some((s) => !Number.isInteger(s) || s < 100 || s > 599))
        fail("BAD_STATUS", ["Statuses must be HTTP codes between 100 and 599.", "status ត្រូវជាកូដ HTTP រវាង 100 និង 599។"]);
      const succeed = statuses.length ? statuses.findIndex((s) => s >= 200 && s < 300) : o.int("successOn", 0, -1, 50);
      const fibs = [1, 1];
      for (let i = 2; i < 60; i++) fibs.push(fibs[i - 1] + fibs[i - 2]);
      const delayOf = (k: number): number => {
        if (strat === "slack-like") return [0, 60, 300][k - 1] ?? 300;
        const raw =
          strat === "exponential"
            ? base * factor ** (k - 1)
            : strat === "linear"
              ? base * k
              : strat === "fixed"
                ? base
                : base * fibs[k - 1];
        return Math.min(cap, Math.round(raw));
      };
      const rows: string[] = [`${"attempt".padEnd(8)}${"wait".padEnd(11)}${"jitter".padEnd(9)}${"elapsed".padEnd(13)}outcome`];
      let t = 0;
      rows.push(
        `${"0".padEnd(8)}${"-".padEnd(11)}${"-".padEnd(9)}${hms(0).padEnd(13)}${succeed === 0 ? "2xx delivered" : `HTTP ${statuses[0] ?? "5xx"} failed`}`,
      );
      let delivered = succeed === 0;
      const limit = strat === "slack-like" ? Math.min(n, 3) : n;
      for (let k = 1; k <= limit && !delivered; k++) {
        const d = delayOf(k);
        const w = jit === "none" ? d : jit === "full" ? Math.round(r() * d) : Math.round(d / 2 + r() * (d / 2));
        t += w;
        const ok = succeed >= 0 && k === succeed;
        delivered = ok;
        rows.push(
          `${String(k).padEnd(8)}${hms(w).padEnd(11)}${(jit === "none" ? "-" : `${w - d >= 0 ? "+" : ""}${w - d}s`).padEnd(9)}${hms(t).padEnd(13)}${ok ? "2xx delivered" : `HTTP ${statuses[k] ?? "5xx"} failed`}`,
        );
      }
      rows.push(
        "",
        delivered
          ? `Delivered after ${hms(t)} on retry ${rows.length - 3 < 0 ? 0 : rows.length - 3}; the receiver saw the same event ${rows.length - 2} time(s): it must be idempotent.`
          : `Not delivered within ${limit} retries (${hms(t)}): the event is dropped or the sender disables the endpoint. Recover by redelivery or a replay from your own logs.`,
      );
      return out(
        [`strategy: ${strat}, base ${base}s, factor ${factor}, cap ${cap}s, jitter ${jit}`, "", ...rows, ""].join("\n"),
        "webhook-retries.txt",
        "text/plain",
        { delivered, totalSec: t },
      );
    }, false),
  }),

  "webhook-replay-tool": defineTool({
    nameKh: "កម្មវិធីបញ្ជូនឡើងវិញ Webhook",
    desc: [
      "Takes a captured webhook request, optionally re-signs it with a fresh timestamp (needed for Stripe and Slack replay windows) and replays it to the same or another URL from your browser, with the cURL equivalent.",
      "យកសំណើ webhook ដែលបានចាប់យក ចុះហត្ថលេខាឡើងវិញដោយ timestamp ថ្មីជាជម្រើស (ត្រូវការសម្រាប់ផ្ទាំងបង្ហាញឡើងវិញរបស់ Stripe និង Slack) ហើយបញ្ជូនឡើងវិញទៅ URL ដដែល ឬផ្សេងពីកម្មវិធីរុករក ជាមួយ cURL ស្មើគ្នា។",
    ],
    use: [
      "Use it to reproduce a failed delivery against your fixed handler or a local server.",
      "ប្រើដើម្បីបង្កើតឡើងវិញនូវការបញ្ជូនដែលបរាជ័យទៅ handler ដែលបានជួសជុល ឬម៉ាស៊ីនមេក្នុងម៉ាស៊ីន។",
    ],
    kind: "network",
    sensitive: true,
    ui: { inputLanguage: "text", outputLanguage: "text" },
    options: [
      captureInput(),
      urlOpt("http://localhost:3000/webhooks"),
      autoProvider,
      secretOpt(),
      opt("timestamp", "text", "now", "Unix seconds for the new signature, or now.", "Unix seconds សម្រាប់ហត្ថលេខាថ្មី ឬ now។"),
      opt(
        "resign",
        "boolean",
        true,
        "Recompute the signature (needs the secret); off replays the captured headers unchanged.",
        "គណនាហត្ថលេខាឡើងវិញ (ត្រូវការសម្ងាត់)៖ បិទនឹងបញ្ជូនក្បាលដែលបានចាប់យកដដែល។",
      ),
      opt(
        "markReplay",
        "boolean",
        false,
        "Add an X-Webhook-Replay: true header so your logs can tell replays apart.",
        "បន្ថែមក្បាល X-Webhook-Replay: true ដើម្បីឱ្យ log របស់អ្នកបែងចែក replay។",
      ),
      headersOpt,
      ...genericOpts,
      ...NET_OPTIONS,
    ],
    samples: [
      {
        input: CAP_STRIPE,
        options: { dryRun: true, secret: "whsec_test_secret", timestamp: "1700000500", url: "http://localhost:4242/webhook" },
      },
      { input: CAP_GITHUB, options: { dryRun: true, resign: false, markReplay: true, url: "http://localhost:3000/hooks/github" } },
    ],
    limits: NET_LIMIT,
    tips: [SECRET_NOTE],
    related: ["webhook-sender", "webhook-signature-generator", "webhook-delivery-history"],
    run: fromBoth(async (text, o) => {
      const c = parseCapture(text);
      const provider = o.str("provider", "auto") === "auto" ? detectProvider(c.headers) : (o.str("provider", "auto") as Provider);
      const url = o.str("url", "") || c.url;
      if (!/^https?:\/\//i.test(url))
        fail("NO_URL", ["The capture has no absolute URL: enter the target url.", "ការចាប់យកមិនមាន URL ពេញលេញទេ៖ សូមបញ្ចូល url គោលដៅ។"]);
      const drop = /^(host|content-length|connection|transfer-encoding|accept-encoding)$/i;
      let headers = c.headers.filter((h) => !drop.test(h.name));
      const notes: string[] = [];
      if (o.bool("resign", true)) {
        const secret = o.str("secret", "") ?? "";
        if (!secret) fail("NO_SECRET", ["Re-signing needs the secret (or turn resign off).", "ការចុះហត្ថលេខាឡើងវិញត្រូវការសម្ងាត់ (ឬបិទ resign)។"]);
        const g = genericFrom(o);
        const s = await signHeaders(provider, secret, c.body, tsFrom(o), g);
        const old = new Set([
          "x-hub-signature",
          "x-hub-signature-256",
          "stripe-signature",
          "x-slack-signature",
          "x-slack-request-timestamp",
          "x-gitlab-token",
          g.header.toLowerCase(),
          g.timestampHeader.toLowerCase(),
        ]);
        headers = [...headers.filter((h) => !old.has(h.name.toLowerCase())), ...s.headers];
        notes.push(`Re-signed as ${provider}: ${s.steps[0] ?? ""}`);
      }
      if (o.bool("markReplay", false)) headers.push({ name: "X-Webhook-Replay", value: "true" });
      headers.push(...parseHeaderLines(o.str("headers", "")));
      const spec = {
        method: c.method === "GET" ? "POST" : c.method,
        url,
        headers,
        body: { kind: "raw" as const, text: c.body },
        opts: {},
        warnings: [],
      };
      const r = await runNet(spec, o, { title: ["Webhook Replay", "Webhook Replay"], note: SECRET_NOTE });
      return netOut(
        {
          ...r,
          text:
            r.text +
            `\n${notes.join("\n")}\nThe replayed request keeps the captured body bytes (line endings are normalized to LF when pasted).\n`,
        },
        "webhook-replay.txt",
      );
    }, false),
  }),

  "webhook-delivery-history": defineTool({
    nameKh: "កម្មវិធីមើលប្រវត្តិការបញ្ជូន Webhook",
    desc: [
      "Builds a delivery history from pasted captures (optionally with `@ status=500 ms=240` lines): events, attempts per event id, status codes, latency and success rate. It is a local log view, not a server-side history.",
      "បង្កើតប្រវត្តិការបញ្ជូនពីការចាប់យកដែលបានបិទភ្ជាប់ (ជាជម្រើសជាមួយបន្ទាត់ `@ status=500 ms=240`)៖ event ការព្យាយាមតាម event id status code latency និងអត្រាជោគជ័យ។ វាជាទិដ្ឋភាព log ក្នុងម៉ាស៊ីន មិនមែនប្រវត្តិលើម៉ាស៊ីនមេទេ។",
    ],
    use: [
      "Use it to see which events were retried, how often your endpoint failed and how slow it answered.",
      "ប្រើដើម្បីមើលថា event មួយណាត្រូវបានព្យាយាមម្តងទៀត endpoint របស់អ្នកបរាជ័យញឹកញាប់ប៉ុនណា និងឆ្លើយយឺតប៉ុនណា។",
    ],
    kind: "inspector",
    sensitive: true,
    ui: { inputLanguage: "text", outputLanguage: "text" },
    options: [
      captureInput(
        "Captures separated by --- lines; an optional first line `@ status=200 ms=120` gives the answer of each delivery.",
        "ការចាប់យកបំបែកដោយបន្ទាត់ ---៖ បន្ទាត់ដំបូងជាជម្រើស `@ status=200 ms=120` ផ្តល់ចម្លើយនៃការបញ្ជូននីមួយៗ។",
      ),
      opt(
        "includeSession",
        "boolean",
        false,
        "Also list the entries recorded earlier in this browser session.",
        "ក៏រាយធាតុដែលបានកត់ត្រាមុននៅក្នុងសម័យកម្មវិធីរុករកនេះដែរ។",
      ),
    ],
    samples: [
      { input: `@ status=503 ms=1200\n${CAP_STRIPE}\n---\n@ status=200 ms=180\n${CAP_STRIPE}\n---\n@ status=200 ms=95\n${CAP_GITHUB}` },
      { input: CAP_GITHUB },
    ],
    limits: LOCAL_LIMIT,
    related: ["webhook-listener", "webhook-retry-simulator", "webhook-replay-tool"],
    run: fromBoth((text, o) => {
      const blocks = splitBlocks(text);
      const groups = new Map<string, { provider: Provider; event: string; attempts: { status?: number; ms?: number }[] }>();
      const lat: number[] = [];
      let ok = 0;
      let known = 0;
      for (const b of blocks) {
        const { meta, rest } = metaOf(b);
        const c = parseCapture(rest);
        const p = detectProvider(c.headers);
        const d = describeEvent(c, p);
        const key = d.deliveryId || `body:${hashSeed(c.body).toString(16)}`;
        const g = groups.get(key) ?? { provider: p, event: d.event, attempts: [] };
        const status = meta.status ? Number(meta.status) : undefined;
        const ms = meta.ms ? Number(meta.ms) : undefined;
        g.attempts.push({ status, ms });
        groups.set(key, g);
        if (status !== undefined) {
          known++;
          if (status >= 200 && status < 300) ok++;
        }
        if (ms !== undefined && Number.isFinite(ms)) lat.push(ms);
      }
      lat.sort((a, b) => a - b);
      const p50 = lat.length ? lat[Math.floor((lat.length - 1) / 2)] : null;
      const p95 = lat.length ? lat[Math.min(lat.length - 1, Math.ceil(lat.length * 0.95) - 1)] : null;
      const retried = [...groups.values()].filter((g) => g.attempts.length > 1).length;
      const lines = [
        "# Webhook Delivery History (local log view)",
        pick(NO_HOSTING),
        "",
        `${"event id".padEnd(38)}${"provider".padEnd(9)}${"event".padEnd(26)}attempts (status/ms)`,
        ...[...groups.entries()].map(
          ([k, g]) =>
            `${k.slice(0, 36).padEnd(38)}${g.provider.padEnd(9)}${(g.event || "-").slice(0, 24).padEnd(26)}${g.attempts.map((a) => `${a.status ?? "?"}/${a.ms ?? "?"}`).join("  ")}`,
        ),
        "",
        `deliveries: ${blocks.length}, unique events: ${groups.size}, retried events: ${retried}`,
        `success rate: ${known ? `${Math.round((ok / known) * 100)}% (${ok}/${known} with a status)` : "unknown (no status lines)"}`,
        `latency p50: ${p50 ?? "-"} ms, p95: ${p95 ?? "-"} ms`,
      ];
      if (o.bool("includeSession", false))
        lines.push(
          "",
          "## Session list",
          ...sessionEntries().map((e) => `${e.at}. ${e.provider} ${e.event || "-"} ${e.method} ${e.path} ${e.signature}`),
        );
      return out(lines.join("\n") + "\n", "webhook-history.txt", "text/plain", { deliveries: blocks.length, unique: groups.size, retried });
    }, false),
  }),

  "webhook-response-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើតចម្លើយ Webhook",
    desc: [
      "Generates the HTTP response a webhook receiver should send in a given situation (ack, accepted, bad signature, stale timestamp, rate limited, retry later, gone, Slack challenge) with headers, body and what the sender does next.",
      "បង្កើតចម្លើយ HTTP ដែល receiver webhook គួរផ្ញើក្នុងស្ថានភាពណាមួយ (ack, accepted, ហត្ថលេខាមិនត្រឹមត្រូវ timestamp ហួសសម័យ ត្រូវកំណត់អត្រា ព្យាយាមម្តងទៀតនៅពេលក្រោយ gone, challenge របស់ Slack) ជាមួយក្បាល body និងអ្វីដែលអ្នកផ្ញើធ្វើបន្ទាប់។",
    ],
    use: [
      "Use it to decide the right status code for each failure so that senders retry only when they should.",
      "ប្រើដើម្បីសម្រេចកូដ status ត្រឹមត្រូវសម្រាប់ការបរាជ័យនីមួយៗ ដើម្បីឱ្យអ្នកផ្ញើព្យាយាមម្តងទៀតតែពេលគួរ។",
    ],
    kind: "generator",
    ui: { inputLanguage: "json", outputLanguage: "text" },
    options: [
      {
        name: "input",
        type: "textarea",
        required: false,
        default: "",
        desc: [
          "For the slack-challenge scenario: the url_verification request body.",
          "សម្រាប់សេណារីយ៉ូ slack-challenge៖ body សំណើ url_verification។",
        ],
      },
      selectOpt(
        "scenario",
        ["ack", "accepted", "no-content", "bad-signature", "stale-timestamp", "rate-limited", "retry-later", "gone", "slack-challenge"],
        "ack",
        ["The situation to answer.", "ស្ថានភាពដែលត្រូវឆ្លើយ។"],
      ),
      opt(
        "retryAfterSec",
        "number",
        120,
        "Retry-After seconds for rate-limited and retry-later.",
        "វិនាទី Retry-After សម្រាប់ rate-limited និង retry-later។",
        { min: 1, max: 86400 },
      ),
      opt(
        "requestId",
        "text",
        "req_7f3a9c",
        "Value of the X-Request-Id header (helps support find the delivery).",
        "តម្លៃនៃក្បាល X-Request-Id (ជួយផ្នែកគាំទ្ររកការបញ្ជូន)។",
      ),
    ],
    samples: [
      { input: "", options: { scenario: "ack" } },
      {
        input: '{"token":"t","challenge":"3eZbrw1aBm2rZgRNFdxV2595E9CY3gmdALWMmHkvFXO7tYXAYM8P","type":"url_verification"}',
        options: { scenario: "slack-challenge" },
      },
    ],
    limits: [
      "Retry behaviour differs per provider (Stripe retries non-2xx for days, GitHub never retries automatically, Slack retries a few times): the column describes the common convention; check the provider docs.",
      "ឥរិយាបថព្យាយាមម្តងទៀតខុសគ្នាតាម provider (Stripe ព្យាយាមម្តងទៀត non-2xx ជាច្រើនថ្ងៃ GitHub មិនព្យាយាមដោយស្វ័យប្រវត្តិ Slack ព្យាយាមមួយចំនួន)៖ ជួរពិពណ៌នាអនុសញ្ញាទូទៅ សូមពិនិត្យឯកសាររបស់ provider។",
    ],
    related: ["webhook-endpoint-generator", "webhook-retry-simulator", "webhook-receiver"],
    run: fromBoth((text, o) => {
      const sc = o.choice(
        "scenario",
        [
          "ack",
          "accepted",
          "no-content",
          "bad-signature",
          "stale-timestamp",
          "rate-limited",
          "retry-later",
          "gone",
          "slack-challenge",
        ] as const,
        "ack",
      );
      const ra = String(o.int("retryAfterSec", 120, 1, 86400));
      const rid = (o.str("requestId", "req_7f3a9c") ?? "").replace(/[^\w.-]/g, "").slice(0, 64);
      const T: Record<typeof sc, [number, string, [string, string][], string, string]> = {
        ack: [
          200,
          "OK",
          [["Content-Type", "application/json"]],
          '{"received":true}',
          "Delivered: the sender marks the event done. Do the real work after answering.",
        ],
        accepted: [
          202,
          "Accepted",
          [["Content-Type", "application/json"]],
          '{"status":"queued"}',
          "Delivered: the event is queued for asynchronous processing.",
        ],
        "no-content": [204, "No Content", [], "", "Delivered: nothing to send back (Discord answers like this)."],
        "bad-signature": [
          401,
          "Unauthorized",
          [["Content-Type", "application/json"]],
          '{"error":"invalid signature"}',
          "Failed: the sender usually counts it as a failure; fix the secret instead of waiting for retries. Never tell the caller which part was wrong.",
        ],
        "stale-timestamp": [
          400,
          "Bad Request",
          [["Content-Type", "application/json"]],
          '{"error":"timestamp outside tolerance"}',
          "Failed: a replay or clock drift; the sender's retry carries a fresh timestamp.",
        ],
        "rate-limited": [
          429,
          "Too Many Requests",
          [
            ["Retry-After", ra],
            ["Content-Type", "application/json"],
          ],
          '{"error":"rate limited"}',
          "Failed but temporary: well-behaved senders wait for Retry-After before retrying.",
        ],
        "retry-later": [
          503,
          "Service Unavailable",
          [
            ["Retry-After", ra],
            ["Content-Type", "application/json"],
          ],
          '{"error":"temporarily unavailable"}',
          "Failed but temporary: use it during deployments so the sender retries later.",
        ],
        gone: [
          410,
          "Gone",
          [["Content-Type", "application/json"]],
          '{"error":"endpoint removed"}',
          "Failed permanently: some senders disable the endpoint after repeated 410 or 4xx answers.",
        ],
        "slack-challenge": [
          200,
          "OK",
          [["Content-Type", "text/plain"]],
          "",
          "Delivered: Slack requires the challenge value echoed back to confirm the Request URL.",
        ],
      };
      const [status, reason, baseHeaders, baseBody, effect] = T[sc];
      let headers = baseHeaders;
      let body = baseBody;
      if (sc === "slack-challenge") {
        const j = parsePayload(text || '{"challenge":"CHALLENGE_VALUE","type":"url_verification"}').value as Record<string, unknown>;
        if (typeof j.challenge !== "string" || /[\r\n]/.test(j.challenge))
          fail("NO_CHALLENGE", [
            "The input needs a url_verification body with a challenge string.",
            "input ត្រូវការ body url_verification ដែលមាន challenge ជាអក្សរ។",
          ]);
        body = j.challenge;
      }
      headers = [...headers, ["X-Request-Id", rid]];
      const bytes = new TextEncoder().encode(body).length;
      const raw = [`HTTP/1.1 ${status} ${reason}`, ...headers.map(([k, v]) => `${k}: ${v}`), `Content-Length: ${bytes}`, "", body].join(
        "\r\n",
      );
      const express = `res.status(${status})${headers
        .filter(([k]) => k !== "Content-Type")
        .map(([k, v]) => `.set(${JSON.stringify(k)}, ${JSON.stringify(v)})`)
        .join(
          "",
        )}.${body ? (headers.some(([, v]) => v === "application/json") ? `json(${body})` : `type("text/plain").send(${JSON.stringify(body)})`) : "end()"};`;
      return out(
        ["# Response", raw, "", "# What the sender does next", effect, "", "# Express", express, ""].join("\n"),
        "webhook-response.txt",
        "text/plain",
        { status },
      );
    }, false),
  }),

  "webhook-endpoint-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត Webhook Endpoint",
    desc: [
      "Generates receiver code for Express, Spring Boot, FastAPI or Go with the provider's signature scheme: raw-body access, constant-time comparison, timestamp tolerance, fast 2xx and an idempotency hook.",
      "បង្កើតកូដ receiver សម្រាប់ Express, Spring Boot, FastAPI ឬ Go ជាមួយគ្រោងការណ៍ហត្ថលេខារបស់ provider៖ ចូលដំណើរការ body ដើម ការប្រៀបធៀបពេលថេរ ការអត់ឱនទៅលើ timestamp 2xx លឿន និងចំណុច idempotency។",
    ],
    use: [
      "Use it as the starting point of a real webhook endpoint that you deploy behind HTTPS.",
      "ប្រើជាចំណុចចាប់ផ្តើមនៃ endpoint webhook ពិតប្រាកដដែលអ្នកដាក់ឱ្យដំណើរការក្រោម HTTPS។",
    ],
    kind: "generator",
    sensitive: true,
    ui: { outputLanguage: "code" },
    options: [
      {
        name: "input",
        type: "textarea",
        required: false,
        default: "",
        desc: ["Not used; choose the framework and provider below.", "មិនប្រើទេ ជ្រើស framework និង provider ខាងក្រោម។"],
      },
      frameworkOpt,
      selectOpt(
        "provider",
        PROVIDERS.filter((p) => p !== "discord"),
        "github",
        [
          "The signature scheme to verify (Discord incoming webhooks are outbound only and unsigned).",
          "គ្រោងការណ៍ហត្ថលេខាដែលត្រូវផ្ទៀងផ្ទាត់ (incoming webhook របស់ Discord គឺចេញក្រៅប៉ុណ្ណោះ ហើយគ្មានហត្ថលេខា)។",
        ],
      ),
      opt("path", "text", "/webhooks/github", "The route path of the endpoint.", "ផ្លូវ route នៃ endpoint។"),
      opt(
        "envVar",
        "text",
        "WEBHOOK_SECRET",
        "Environment variable that holds the secret (never hard-code it).",
        "environment variable ដែលផ្ទុកសម្ងាត់ (កុំសរសេរក្នុងកូដ)។",
      ),
      opt(
        "toleranceSec",
        "number",
        300,
        "Replay window in seconds (Stripe and Slack style schemes).",
        "ផ្ទាំងបង្ហាញឡើងវិញគិតជាវិនាទី (គ្រោងការណ៍បែប Stripe និង Slack)។",
        { min: 1, max: 86400 },
      ),
      ...genericOpts,
    ],
    samples: [
      { input: "", options: { framework: "express", provider: "github" } },
      { input: "", options: { framework: "fastapi", provider: "stripe", path: "/stripe/webhook", envVar: "STRIPE_WEBHOOK_SECRET" } },
    ],
    limits: [
      "Starter code, not a drop-in service: add your own queue, logging, body size limit at the proxy and error handling. It must run behind HTTPS on a public address to receive anything.",
      "កូដចាប់ផ្តើម មិនមែនសេវាបញ្ចូលភ្លាមៗទេ៖ បន្ថែម queue, logging, ដែនកំណត់ទំហំ body នៅ proxy និងការគ្រប់គ្រងកំហុសរបស់អ្នក។ វាត្រូវដំណើរការក្រោម HTTPS លើអាសយដ្ឋានសាធារណៈដើម្បីទទួលអ្វីមួយ។",
    ],
    related: ["webhook-receiver", "webhook-response-generator", "webhook-secret-generator"],
    run: fromBoth((_t, o) => {
      const path = o.str("path", "/webhook")!;
      const env = o.str("envVar", "WEBHOOK_SECRET")!;
      if (!/^\/[\w\-./:{}]*$/.test(path))
        fail("BAD_PATH", ["The path may contain letters, digits and - _ . / : { } only.", "ផ្លូវអាចមានអក្សរ លេខ និង - _ . / : { } ប៉ុណ្ណោះ។"]);
      if (!/^[A-Z][A-Z0-9_]{0,63}$/.test(env))
        fail("BAD_ENV", ["The environment variable must look like WEBHOOK_SECRET.", "environment variable ត្រូវមានទម្រង់ដូច WEBHOOK_SECRET។"]);
      const fw = o.choice("framework", FRAMEWORKS, "express") as Framework;
      const p = providerOf(o, "github");
      const code = endpointCode(fw, p, { path, envVar: env, tolerance: o.int("toleranceSec", 300, 1, 86400), generic: genericFrom(o) });
      const ext = fw === "express" ? "js" : fw === "fastapi" ? "py" : fw === "go" ? "go" : "java";
      return out(code, `webhook-receiver.${ext}`, "text/plain", { framework: fw, provider: p });
    }, false),
  }),
};

export { HMAC_ALGS, shown, tsFrom };
