/* Shared option definitions and request helpers of the webhook tools. */
import type { Opts } from "../../shared/opts";
import { emptyRequest, type HeaderPair, type RequestSpec } from "../core/request";
import { redactUrl } from "../core/rpcnet";
import { opt } from "../core/soap";
import { fail, selectOpt, type ApiOption, type Pair } from "../core/spec";
import { DEFAULT_TS, GENERIC_DEFAULT, HMAC_ALGS, PROVIDERS, type Delivery, type GenericScheme, type Provider } from "../core/webhook";

export const SECRET_NOTE: Pair = [
  "Secrets stay in this browser tab. Use a throw-away test secret; the cURL output hides the signing secret and webhook URL tokens by default.",
  "សម្ងាត់នៅក្នុងផ្ទាំងកម្មវិធីរុករកនេះ។ ប្រើសម្ងាត់សាកល្បង ហើយលទ្ធផល cURL លាក់សម្ងាត់ហត្ថលេខា និង token ក្នុង URL តាមលំនាំដើម។",
];
export const NET_LIMIT: Pair = [
  "Sends from your browser: the receiving server must allow this site by CORS (a webhook endpoint often does not), and an https page cannot call plain http. Use the cURL output from a terminal when the browser blocks it. At most one request per run.",
  "ផ្ញើពីកម្មវិធីរុករករបស់អ្នក៖ ម៉ាស៊ីនមេទទួលត្រូវអនុញ្ញាតគេហទំព័រនេះតាម CORS (endpoint webhook ច្រើនតែមិនអនុញ្ញាត) ហើយទំព័រ https មិនអាចហៅ http ធម្មតាបានទេ។ ប្រើលទ្ធផល cURL ពី terminal ពេលកម្មវិធីរុករករារាំង។ អតិបរមាមួយសំណើក្នុងមួយដំណើរការ។",
];

export const providerOpt = (def: Provider = "generic", providers: readonly Provider[] = PROVIDERS): ApiOption =>
  selectOpt("provider", providers, def, ["Which sender's format to produce.", "ទម្រង់របស់អ្នកផ្ញើណាមួយដែលត្រូវបង្កើត។"]);
export const eventOpt = (
  en = "Event name (empty uses the first event of the provider).",
  kh = "ឈ្មោះ event (ទទេប្រើ event ដំបូងរបស់ provider)។",
): ApiOption => opt("event", "text", "", en, kh);
export const secretOpt = (def = ""): ApiOption => ({
  name: "secret",
  type: "password",
  default: def,
  desc: [
    "The signing secret (or GitLab token). Leave empty for an unsigned request.",
    "សម្ងាត់ហត្ថលេខា (ឬ token GitLab)។ ទុកទទេសម្រាប់សំណើគ្មានហត្ថលេខា។",
  ],
});
export const seedOpt = opt(
  "seed",
  "text",
  "1",
  "Seed for reproducible ids in the generated payload (same seed, same output).",
  "Seed សម្រាប់ id ដែលអាចធ្វើឡើងវិញក្នុង payload (seed ដូចគ្នា លទ្ធផលដូចគ្នា)។",
);
export const tsOpt = opt(
  "timestamp",
  "text",
  String(DEFAULT_TS),
  "Unix timestamp in seconds used in signatures and payloads, or the word now.",
  "Unix timestamp គិតជាវិនាទី ប្រើក្នុងហត្ថលេខា និង payload ឬពាក្យ now។",
);
export const urlOpt = (def: string): ApiOption =>
  opt("url", "text", def, "The webhook receiving URL (http or https).", "URL ទទួល webhook (http ឬ https)។");
export const headersOpt = opt(
  "headers",
  "textarea",
  "",
  "Extra HTTP headers, one `Name: value` per line.",
  "ក្បាល HTTP បន្ថែម មួយបន្ទាត់ក្នុងមួយ `ឈ្មោះ: តម្លៃ`។",
);
export const payloadInput = (
  en = "The JSON body to send; leave empty to use the generated event payload.",
  kh = "body JSON ដែលត្រូវផ្ញើ ទុកទទេដើម្បីប្រើ payload របស់ event ដែលបានបង្កើត។",
): ApiOption => ({ name: "input", type: "textarea", required: false, default: "", desc: [en, kh] });

export const genericOpts: ApiOption[] = [
  opt("sigHeader", "text", GENERIC_DEFAULT.header, "Signature header name (generic provider).", "ឈ្មោះក្បាលហត្ថលេខា (provider generic)។"),
  selectOpt("sigAlg", HMAC_ALGS, "sha256", ["HMAC hash algorithm (generic provider).", "ក្បួន hash របស់ HMAC (provider generic)។"]),
  selectOpt("sigEncoding", ["hex", "base64", "base64url"], "hex", [
    "Signature encoding (generic provider).",
    "ការអ៊ិនកូដហត្ថលេខា (provider generic)។",
  ]),
  opt(
    "sigPrefix",
    "text",
    GENERIC_DEFAULT.prefix,
    "Text put before the signature, for example sha256= (generic provider).",
    "អត្ថបទដាក់មុនហត្ថលេខា ឧទាហរណ៍ sha256= (provider generic)។",
  ),
  opt(
    "signTimestamp",
    "boolean",
    false,
    "Sign timestamp.body and send the timestamp header (generic provider).",
    "ចុះហត្ថលេខា timestamp.body ហើយផ្ញើក្បាល timestamp (provider generic)។",
  ),
  opt(
    "timestampHeader",
    "text",
    GENERIC_DEFAULT.timestampHeader,
    "Timestamp header name when signTimestamp is on.",
    "ឈ្មោះក្បាល timestamp ពេល signTimestamp បើក។",
  ),
];

export function genericFrom(o: Opts): GenericScheme {
  const header = o.str("sigHeader", GENERIC_DEFAULT.header)!;
  const tsHeader = o.str("timestampHeader", GENERIC_DEFAULT.timestampHeader)!;
  for (const h of [header, tsHeader])
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(h))
      fail("BAD_HEADER", ["{h} is not a valid header name.", "{h} មិនមែនជាឈ្មោះក្បាលត្រឹមត្រូវទេ។"], { h });
  return {
    header,
    alg: o.choice("sigAlg", HMAC_ALGS, "sha256"),
    encoding: o.choice("sigEncoding", ["hex", "base64", "base64url"] as const, "hex"),
    // An emptied field means "no prefix"; only a missing option takes the default.
    prefix: o.raw.sigPrefix === "" ? "" : (o.str("sigPrefix", GENERIC_DEFAULT.prefix) ?? ""),
    withTimestamp: o.bool("signTimestamp", false),
    timestampHeader: tsHeader,
  };
}

export function tsFrom(o: Opts, name = "timestamp"): number {
  const v = (o.str(name, String(DEFAULT_TS)) ?? "").trim();
  if (v === "now") return Math.floor(Date.now() / 1000);
  if (!/^\d{1,12}$/.test(v))
    fail("BAD_TIMESTAMP", ["The timestamp must be Unix seconds or the word now.", "timestamp ត្រូវជា Unix seconds ឬពាក្យ now។"]);
  return Number(v);
}

export const providerOf = (o: Opts, def: Provider = "generic"): Provider => o.choice("provider", PROVIDERS, def);

export function specOf(url: string, d: Delivery, extra: HeaderPair[] = []): RequestSpec {
  const s = emptyRequest();
  s.method = "POST";
  s.url = url;
  const names = new Set(extra.map((h) => h.name.toLowerCase()));
  s.headers = [...d.headers.filter((h) => !names.has(h.name.toLowerCase())), ...extra];
  s.body = { kind: "raw", text: d.body };
  return s;
}

/** The request as shown: secrets in the URL are redacted, the signature header stays (it is not the secret). */
export const shown = (s: RequestSpec, redact: boolean): RequestSpec => (redact ? { ...s, url: redactUrl(s.url) } : s);
