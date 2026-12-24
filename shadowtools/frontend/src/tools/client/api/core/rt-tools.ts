/* Option definitions and run helpers shared by the real-time tool files (WebSocket, Socket.IO, SSE, STOMP, MQTT). */
import { Opts } from "../../shared/opts";
import { boolOpt, numOpt, textOpt, areaOpt, selectOpt, out, type ApiOption, type Pair } from "./spec";
import {
  parseHeaderLines,
  redactUrl,
  splitProtocols,
  wsPlan,
  wsTarget,
  runWsSession,
  formatEvents,
  sessionSummary,
  type HeaderLine,
  type SessionLog,
  type SessionSpec,
  type WsTarget,
} from "./realtime";

const P = (en: string, kh: string): Pair => [en, kh];

export const RT = {
  url: {
    ...textOpt(
      "url",
      "",
      P(
        "WebSocket URL: ws:// or wss:// (http(s):// is mapped to ws(s)://).",
        "URL WebSocket៖ ws:// ឬ wss:// (http(s):// ត្រូវបានបំលែងទៅ ws(s)://)។",
      ),
    ),
    required: true,
  } as ApiOption,
  protocols: textOpt(
    "protocols",
    "",
    P("Subprotocols to offer, comma separated (Sec-WebSocket-Protocol).", "subprotocol ដែលត្រូវផ្តល់ ញែកដោយក្បៀស (Sec-WebSocket-Protocol)។"),
  ),
  headers: areaOpt(
    "headers",
    "",
    P(
      "Headers you would like to send, one `Name: value` per line. A browser WebSocket ignores them (only shown in the terminal commands).",
      "header ដែលចង់ផ្ញើ មួយបន្ទាត់ក្នុងមួយ `ឈ្មោះ: តម្លៃ`។ WebSocket កម្មវិធីរុករកមិនអើពើវា (បង្ហាញតែក្នុងពាក្យបញ្ជា terminal)។",
    ),
  ),
  listenMs: numOpt(
    "listenMs",
    3000,
    200,
    30000,
    P(
      "How long to stay connected after the connection opens, in milliseconds (200 to 30000).",
      "រយៈពេលនៅភ្ជាប់បន្ទាប់ពីបើក គិតជាមិល្លីវិនាទី (២០០ ដល់ ៣០០០០)។",
    ),
  ),
  connectTimeoutMs: numOpt(
    "connectTimeoutMs",
    8000,
    500,
    30000,
    P("Maximum time to wait for the connection to open, in milliseconds.", "រយៈពេលអតិបរមារង់ចាំការបើកការតភ្ជាប់ គិតជាមិល្លីវិនាទី។"),
  ),
  maxEvents: numOpt("maxEvents", 100, 1, 500, P("Maximum number of events kept in the log.", "ចំនួនព្រឹត្តិការណ៍អតិបរមាដែលរក្សាក្នុងកំណត់ហេតុ។")),
  dryRun: boolOpt("dryRun", false),
  redact: boolOpt("redact", true),
  messages: areaOpt(
    "messages",
    "",
    P(
      "Messages to send after the connection opens, one per line. Prefix `hex:` to send the rest as binary bytes.",
      "សារដែលត្រូវផ្ញើបន្ទាប់ពីតភ្ជាប់ មួយបន្ទាត់ក្នុងមួយសារ។ ដាក់មុខ `hex:` ដើម្បីផ្ញើជា binary។",
    ),
  ),
  messageDelayMs: numOpt(
    "messageDelayMs",
    200,
    0,
    5000,
    P("Delay between consecutive messages, in milliseconds.", "ការពន្យាពេលរវាងសារបន្តបន្ទាប់ គិតជាមិល្លីវិនាទី។"),
  ),
  token: textOpt("token", "", P("Token or secret (kept only in this browser tab).", "token ឬសម្ងាត់ (រក្សាតែក្នុងផ្ទាំងនេះ)។")),
};
export const sel = selectOpt;

export interface WsCommon {
  target: WsTarget;
  protocols: string[];
  headers: HeaderLine[];
  redact: boolean;
  dryRun: boolean;
  listenMs: number;
  connectTimeoutMs: number;
  maxEvents: number;
}
export function wsCommon(o: Opts, allow?: ("ws" | "http")[]): WsCommon {
  return {
    target: wsTarget(o.str("url", "", false, null, 4100) ?? "", allow),
    protocols: splitProtocols(o.str("protocols", "", false, null, 500) ?? ""),
    headers: parseHeaderLines(o.str("headers", "", false, null, 20000) ?? ""),
    redact: o.bool("redact", true),
    dryRun: o.bool("dryRun", false),
    listenMs: o.int("listenMs", 3000, 200, 30000),
    connectTimeoutMs: o.int("connectTimeoutMs", 8000, 500, 30000),
    maxEvents: o.int("maxEvents", 100, 1, 500),
  };
}

/** Message lines -> steps. `hex:` prefix sends binary; `#` lines and blanks are skipped. */
export function messageSteps(text: string, delayMs: number, max = 25): { delayMs: number; data: string | Uint8Array; label?: string }[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#"));
  return lines.slice(0, max).map((l, i) => {
    if (l.startsWith("hex:")) {
      const clean = l.slice(4).replace(/[\s:,]|0x/gi, "");
      if (!/^([0-9a-fA-F]{2})*$/.test(clean)) throw new Error(`line ${i + 1}: hex: needs whole bytes`);
      const b = new Uint8Array(clean.length / 2);
      for (let k = 0; k < b.length; k++) b[k] = parseInt(clean.slice(k * 2, k * 2 + 2), 16);
      return { delayMs: delayMs * (i + 1), data: b, label: "binary" };
    }
    return { delayMs: delayMs * (i + 1), data: l };
  });
}

/** Builds the standard network output: plan, optional result and log. */
export async function runWsTool(
  c: WsCommon,
  spec: Omit<SessionSpec, "url" | "protocols" | "listenMs" | "connectTimeoutMs" | "maxEvents"> & {
    extraPlan?: string[];
    afterLog?: (log: SessionLog) => string[];
  },
  title: string,
): Promise<ReturnType<typeof out>> {
  const plan = wsPlan(c.target, { protocols: c.protocols, headers: c.headers, redact: c.redact, extra: spec.extraPlan });
  if (c.dryRun)
    return out(
      `${title}\n\n${plan}\n\nDry run: nothing was sent. Uncheck dry run to open the connection from this browser.\n`,
      "websocket-plan.txt",
    );
  const log = await runWsSession({
    ...spec,
    url: c.target.wsUrl,
    protocols: c.protocols,
    listenMs: c.listenMs,
    connectTimeoutMs: c.connectTimeoutMs,
    maxEvents: c.maxEvents,
  });
  const extra = spec.afterLog?.(log) ?? [];
  const text = `${title}\n\n${plan}\n\n${sessionSummary(log)}\n\n== Log ==\n${formatEvents(log.events)}${extra.length ? "\n\n" + extra.join("\n") : ""}\n`;
  return out(redactSecretsIn(text, c), "websocket-session.txt", "text/plain", { connected: log.opened, events: log.events.length });
}

/** Last line of defence: the full URL (with its secrets) must not appear in a redacted report. */
function redactSecretsIn(text: string, c: WsCommon): string {
  if (!c.redact) return text;
  return text.split(c.target.wsUrl).join(redactUrl(c.target.wsUrl, true));
}
