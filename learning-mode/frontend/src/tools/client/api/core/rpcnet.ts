/* The shared "build, preview, optionally send" runner of the SOAP, RPC and webhook network tools. It only uses core/send.ts (browser fetch,
 * no server relay), always shows the cURL equivalent and the target classification, and redacts secrets by default. */
import type { Opts } from "../../shared/opts";
import { TextOut } from "../../shared/report";
import { parseHttpUrl, toCurl, type RequestSpec } from "./request";
import { CORS_NOTE, isFailure, previewOf, sendRequest, type SendFailure, type SendResult } from "./send";
import { opt } from "./soap";
import { LIMITS, pick, type ApiOption, type Pair } from "./spec";

/** Replaces secret-looking values in a text body (WS-Security passwords, JSON secrets, tokens). */
export function redactText(text: string): string {
  return text
    .replace(/(<(?:[\w.-]+:)?(?:Password|Nonce|BinarySecurityToken|Secret|Token)\b[^>]*>)[^<]*/gi, "$1&lt;redacted&gt;")
    .replace(
      /("(?:password|passwd|secret|token|access_token|refresh_token|api_?key|client_secret|authorization)"\s*:\s*)"(?:[^"\\]|\\.)*"/gi,
      '$1"<redacted>"',
    )
    .replace(/((?:password|secret|token|api_?key|client_secret)=)[^&\s"']+/gi, "$1<redacted>");
}

/** Hides tokens carried in URLs: query secrets and the token part of Discord and Slack incoming webhook URLs. */
export function redactUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  for (const k of [...u.searchParams.keys()]) if (/token|key|secret|sig|auth|password/i.test(k)) u.searchParams.set(k, "<redacted>");
  let s = u.toString();
  s = s
    .replace(/(\/api\/webhooks\/\d+\/)[\w.-]+/, "$1<redacted>")
    .replace(/(hooks\.slack\.com\/(?:services|triggers)\/[A-Z0-9]+\/[A-Z0-9]+\/)[\w-]+/, "$1<redacted>");
  return s.replaceAll("%3Credacted%3E", "<redacted>");
}

export function redactSpec(spec: RequestSpec): RequestSpec {
  const clone = structuredClone(spec);
  clone.url = redactUrl(clone.url);
  if (clone.body.text) clone.body.text = redactText(clone.body.text);
  return clone;
}

/** Options every network tool of this family shares. */
export const NET_OPTIONS: ApiOption[] = [
  opt(
    "dryRun",
    "boolean",
    false,
    "Only build the request and show its cURL equivalent; nothing is sent.",
    "គ្រាន់តែបង្កើតសំណើ និងបង្ហាញ cURL ស្មើគ្នា គ្មានអ្វីត្រូវបានផ្ញើទេ។",
  ),
  opt(
    "redact",
    "boolean",
    true,
    "Replace secrets (tokens, passwords, webhook URL tokens) in the displayed output.",
    "ជំនួសសម្ងាត់ (token ពាក្យសម្ងាត់ token ក្នុង URL) នៅក្នុងលទ្ធផលដែលបង្ហាញ។",
  ),
  opt(
    "timeoutMs",
    "number",
    15000,
    "Maximum time to wait for the response, in milliseconds.",
    "រយៈពេលអតិបរមាសម្រាប់រង់ចាំការឆ្លើយតប គិតជាមិល្លីវិនាទី។",
    { min: 100, max: LIMITS.timeoutMs },
  ),
];

export interface NetResult {
  text: string;
  sent: boolean;
  result?: SendResult | SendFailure;
  meta: Record<string, unknown>;
}

const SECTION = (title: string): string => `\n=== ${title} ===\n`;

/** Builds the report of a request (and of its response when it was sent). */
export async function runNet(
  spec: RequestSpec,
  opts: Opts,
  info: { title: Pair; note?: Pair; prettyResponse?: (body: string, contentType: string) => string },
): Promise<NetResult> {
  const dryRun = opts.bool("dryRun", false);
  const redact = opts.bool("redact", true);
  parseHttpUrl(spec.url);
  const shown = redact ? redactSpec(spec) : spec;
  const pv = previewOf(spec);
  const lines: string[] = [
    pick(info.title),
    dryRun
      ? pick(["Dry run: nothing was sent.", "ដំណើរការសាកល្បង៖ គ្មានអ្វីត្រូវបានផ្ញើទេ។"])
      : pick([
          "Sent directly from your browser (no Learning Mode server in between).",
          "ផ្ញើដោយផ្ទាល់ពីកម្មវិធីរុករករបស់អ្នក (គ្មានម៉ាស៊ីនមេ Learning Mode នៅចន្លោះទេ)។",
        ]),
  ];
  lines.push(`${spec.method} ${shown.url}`, `Target: ${pv.target.host} (${pv.target.kind})`, ...pv.notes);
  if (info.note) lines.push(pick(info.note));
  lines.push(SECTION("cURL"), toCurl(shown, { multiline: true, redact }));
  const meta: Record<string, unknown> = { method: spec.method, host: pv.target.host, targetClass: pv.target.kind, dryRun };
  let result: SendResult | SendFailure | undefined;
  if (!dryRun) {
    result = await sendRequest(spec, { timeoutMs: opts.int("timeoutMs", 15000, 100, LIMITS.timeoutMs), followRedirects: true });
    if (isFailure(result)) {
      lines.push(
        SECTION(pick(["Failed", "បរាជ័យ"])),
        `${result.kind}: ${result.message} (${result.timeMs} ms)`,
        "",
        pick(CORS_NOTE),
        ...result.notes,
      );
      meta.failed = result.kind;
    } else {
      const ct = result.headers.find((h) => h.name.toLowerCase() === "content-type")?.value ?? "";
      let body = result.bodyText;
      if (info.prettyResponse) {
        try {
          body = info.prettyResponse(body, ct);
        } catch {
          /* keep the raw body */
        }
      }
      lines.push(
        SECTION(`${pick(["Response", "ចម្លើយតប"])} ${result.status} ${result.statusText} (${result.timeMs} ms, ${result.bodyBytes} B)`),
        ...result.headers.map((h) => `${h.name}: ${redact && /set-cookie|authorization/i.test(h.name) ? "<redacted>" : h.value}`),
        "",
        redact ? redactText(body) : body,
        ...(result.truncated ? [pick(["(response truncated at the display limit)", "(ចម្លើយតបត្រូវបានកាត់ត្រឹមដែនកំណត់បង្ហាញ)"])] : []),
        ...result.notes,
      );
      meta.status = result.status;
      meta.timeMs = result.timeMs;
    }
  }
  return { text: lines.join("\n") + "\n", sent: !dryRun, result, meta };
}

export const netOut = (r: NetResult, filename = "request-report.txt"): TextOut => new TextOut(r.text, filename, "text/plain", r.meta);
