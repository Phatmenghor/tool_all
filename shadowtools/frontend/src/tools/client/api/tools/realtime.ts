/* API Tools: WebSocket and Server-Sent Events tools, plus the real-time message inspector (Socket.IO, STOMP and MQTT live in realtime-2.ts). */
import {
  boolOpt,
  defineTool,
  fail,
  fromBoth,
  fromText,
  inputOpt,
  numOpt,
  out,
  selectOpt,
  textOpt,
  areaOpt,
  type ApiToolMap,
} from "../core/spec";
import { decodeMqtt, decodeSio, decodeStomp, backoffSchedule, fromHex, parseSse, utf8Bytes, type SseEvent } from "../core/rt-codecs";
import {
  SSE_BROWSER_NOTE,
  fetchStreamText,
  parseHeaderLines,
  redactUrl,
  runEventSource,
  runWsSession,
  targetNotice,
  wsPlan,
  wsTarget,
  type SessionLog,
} from "../core/realtime";
import { RT, messageSteps, runWsTool, wsCommon } from "../core/rt-tools";
import { shq } from "../core/request";
import { REALTIME_TOOLS_2 } from "./realtime-2";

const msgBox = (en: string, kh: string) => ({ ...inputOpt, required: false, default: "", desc: [en, kh] as const });
const SAMPLE_URL = "wss://echo.example.com/ws";

/* ------------------------------------------------------------------ pure helpers: message viewer / formatter */

interface Msg {
  n: number;
  dir: "sent" | "received" | "unknown";
  time?: string;
  raw: string;
}
function parseMessageLog(text: string): Msg[] {
  const msgs: Msg[] = [];
  const lines = text.split(/\r?\n/);
  if (lines.length > 20000) fail("TOO_LARGE", ["At most 20000 lines.", "អតិបរមា ២០០០០ បន្ទាត់។"]);
  for (const l0 of lines) {
    if (!l0.trim()) continue;
    let l = l0;
    let time: string | undefined;
    const tm = /^\[?(\d{4}-\d\d-\d\dT[\d:.]+Z?|\d\d:\d\d:\d\d(?:\.\d+)?)\]?\s+/.exec(l);
    if (tm) {
      time = tm[1];
      l = l.slice(tm[0].length);
    }
    let dir: Msg["dir"] = "unknown";
    const dm = /^(>>?|<<?|->|<-|SEND:?|RECV:?|OUT:?|IN:?)\s*/i.exec(l);
    if (dm) {
      dir = /^(>|->|SEND|OUT)/i.test(dm[1]) ? "sent" : "received";
      l = l.slice(dm[0].length);
    }
    msgs.push({ n: msgs.length + 1, dir, time, raw: l });
  }
  return msgs;
}
function describeMessage(raw: string): { kind: string; size: number; pretty?: string; hint?: string } {
  const size = utf8Bytes(raw).length;
  const t = raw.trim();
  if (/^(hex:)?\s*([0-9a-f]{2}[\s:]?){4,}$/i.test(t) && /\s|^hex:/i.test(t))
    return { kind: "binary (hex)", size: Math.floor(t.replace(/hex:|[\s:]/gi, "").length / 2) };
  if (/^[[{"]/.test(t) || /^-?\d/.test(t) || /^(true|false|null)$/.test(t)) {
    try {
      const v = JSON.parse(t) as unknown;
      let hint: string | undefined;
      if (v && typeof v === "object" && !Array.isArray(v)) {
        const o = v as Record<string, unknown>;
        const key = ["type", "event", "action", "op", "method", "cmd", "command", "topic", "channel"].find((k) => typeof o[k] === "string");
        hint = key ? `${key}=${String(o[key])}` : `keys: ${Object.keys(o).slice(0, 6).join(", ")}`;
        if (o.jsonrpc === "2.0") hint = `JSON-RPC 2.0 ${o.method ? "request " + String(o.method) : o.error ? "error" : "response"}`;
      } else if (Array.isArray(v)) hint = `array of ${v.length}`;
      return { kind: "JSON", size, pretty: JSON.stringify(v, null, 2), hint };
    } catch {
      /* fall through */
    }
  }
  return { kind: "text", size };
}

/* ------------------------------------------------------------------ SSE helpers */

function sseReport(p: ReturnType<typeof parseSse>, withPretty = true): string {
  const lines: string[] = ["== Stream summary =="];
  lines.push(
    `Events: ${p.events.length}, comments: ${p.comments.length}, last event id: ${p.lastEventId || "(none)"}${p.retry !== undefined ? `, retry: ${p.retry} ms` : ""}`,
  );
  lines.push(
    `Line endings: CRLF ${p.lineEndings.crlf}, LF ${p.lineEndings.lf}, CR ${p.lineEndings.cr}${p.bom ? ", UTF-8 BOM present (stripped)" : ""}`,
  );
  const types = new Map<string, number>();
  for (const e of p.events) types.set(e.event, (types.get(e.event) ?? 0) + 1);
  if (types.size) lines.push(`Event types: ${Array.from(types, ([k, v]) => `${k} x${v}`).join(", ")}`);
  lines.push("", "== Events ==");
  p.events.forEach((e: SseEvent, i) => {
    lines.push(
      `#${i + 1} (line ${e.line}) event=${e.event}${e.id ? ` id=${e.id}` : ""}${e.retry !== undefined ? ` retry=${e.retry}` : ""}`,
    );
    let shown = e.data;
    if (withPretty) {
      try {
        shown = JSON.stringify(JSON.parse(e.data), null, 2);
      } catch {
        /* plain text data */
      }
    }
    for (const l of shown.split("\n").slice(0, 60)) lines.push(`  ${l}`);
  });
  if (p.comments.length) lines.push("", "== Comments (keep-alives) ==", ...p.comments.slice(0, 50).map((c) => `  : ${c}`));
  if (p.warnings.length) lines.push("", "== Warnings ==", ...p.warnings.slice(0, 50).map((w) => `  - ${w}`));
  return lines.join("\n");
}

const sseCurl = (
  url: string,
  headers: { name: string; value: string }[],
  method: string,
  body: string | undefined,
  redact: boolean,
): string =>
  [
    "curl -N --no-buffer",
    ...(method !== "GET" ? [`-X ${method}`] : []),
    `-H ${shq("Accept: text/event-stream")}`,
    ...headers.map(
      (h) =>
        `-H ${shq(`${h.name}: ${redact && /^(authorization|cookie|x-api-key|x-auth-token)$/i.test(h.name) ? "<REDACTED>" : h.value}`)}`,
    ),
    ...(body ? [`--data ${shq(body)}`] : []),
    shq(redactUrl(url, redact)),
  ].join(" ");

/* ------------------------------------------------------------------ the tools */

const wsLimits = {
  limits: [
    "Runs in the browser: the server must allow this page's Origin, and an https page cannot open ws:// to a non-loopback host. The browser hides the reason for a failed handshake. Browsers cannot set custom headers or send protocol-level ping/pong frames.",
    "ដំណើរការក្នុងកម្មវិធីរុករក៖ ម៉ាស៊ីនមេត្រូវអនុញ្ញាត Origin របស់ទំព័រនេះ ហើយទំព័រ https មិនអាចបើក ws:// ទៅម៉ាស៊ីនមិនមែន loopback ទេ។ កម្មវិធីរុករកលាក់មូលហេតុនៃការបរាជ័យ handshake។ មិនអាចកំណត់ header ផ្ទាល់ខ្លួន ឬផ្ញើ ping/pong ប្រូតូកូលបានទេ។",
  ] as const,
};
const net = { kind: "network" as const, sensitive: true, ...wsLimits };

const BASE_NET_OPTS = [RT.url, RT.protocols, RT.headers, RT.listenMs, RT.connectTimeoutMs, RT.maxEvents, RT.dryRun, RT.redact];

export const WEBSOCKET_TOOLS: ApiToolMap = {
  "websocket-client": defineTool({
    nameKh: "កម្មវិធីភ្ញៀវ WebSocket",
    desc: [
      "Open a WebSocket from this browser, send the messages you type (one per line, hex: prefix for binary) and watch what comes back, with a timestamped log.",
      "បើក WebSocket ពីកម្មវិធីរុករកនេះ ផ្ញើសារដែលអ្នកវាយ (មួយបន្ទាត់ក្នុងមួយសារ, បុព្វបទ hex: សម្រាប់ binary) ហើយមើលអ្វីដែលត្រឡប់មកវិញ ជាមួយកំណត់ហេតុមានពេលវេលា។",
    ],
    use: [
      "Use it for an interactive-style session against a ws:// or wss:// endpoint; the dry run shows the exact handshake and the websocat/wscat/curl equivalents first.",
      "ប្រើសម្រាប់សម័យសាកល្បងជាមួយ endpoint ws:// ឬ wss:// ការដំណើរការសាកល្បងបង្ហាញ handshake ពិតប្រាកដ និងពាក្យបញ្ជា websocat/wscat/curl ស្មើគ្នាជាមុន។",
    ],
    ...net,
    options: [
      msgBox("Messages to send, one per line (optional).", "សារដែលត្រូវផ្ញើ មួយបន្ទាត់ក្នុងមួយសារ (ជាជម្រើស)។"),
      ...BASE_NET_OPTS,
      RT.messageDelayMs,
    ],
    samples: [
      { input: '{"type":"hello"}', options: { url: SAMPLE_URL, dryRun: true } },
      {
        input: "subscribe orders\nhex: 01 02 ff",
        options: {
          url: "wss://api.example.com/stream?token=abc123secret",
          protocols: "graphql-ws, v1.json",
          headers: "Authorization: Bearer abc123secret\nX-Trace: 7",
          dryRun: true,
          listenMs: 5000,
        },
      },
    ],
    related: ["websocket-connection-tester", "websocket-message-sender", "websocket-message-viewer", "real-time-api-message-inspector"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromBoth(async (text, o) => {
      const c = wsCommon(o);
      return runWsTool(
        c,
        { steps: messageSteps(text || o.str("input", "") || "", o.int("messageDelayMs", 200, 0, 5000)) },
        "WebSocket client",
      );
    }),
  }),

  "websocket-connection-tester": defineTool({
    nameKh: "ឧបករណ៍សាកល្បងការតភ្ជាប់ WebSocket",
    desc: [
      "Open and immediately close a WebSocket to check that the endpoint accepts the handshake: open time, negotiated subprotocol, close code meaning and a failure checklist.",
      "បើក និងបិទ WebSocket ភ្លាមៗ ដើម្បីពិនិត្យថា endpoint ទទួល handshake៖ ពេលបើក subprotocol ដែលបានចរចា អត្ថន័យ close code និងបញ្ជីពិនិត្យការបរាជ័យ។",
    ],
    use: [
      "Use it as a quick health check before wiring a client; it sends no messages.",
      "ប្រើជាការពិនិត្យសុខភាពរហ័សមុនភ្ជាប់ client វាមិនផ្ញើសារទេ។",
    ],
    ...net,
    options: [...BASE_NET_OPTS.filter((x) => !["listenMs", "maxEvents"].includes(x.name))],
    samples: [
      { options: { url: SAMPLE_URL, dryRun: true } },
      { options: { url: "ws://localhost:8080/socket", protocols: "chat.v2", connectTimeoutMs: 3000, dryRun: true } },
    ],
    related: ["websocket-client", "websocket-ping-pong-tester", "websocket-authentication-tester"],
    ui: { outputLanguage: "text" },
    run: fromBoth(async (_t, o) => {
      const c = wsCommon(o);
      return runWsTool({ ...c, listenMs: 200 }, { onOpen: (ctx) => ctx.close() }, "WebSocket connection test");
    }),
  }),

  "websocket-message-sender": defineTool({
    nameKh: "ឧបករណ៍ផ្ញើសារ WebSocket",
    desc: [
      "Send a scripted series of text or binary messages (optionally repeated) with a delay between them, then report what the server answered.",
      "ផ្ញើសារអត្ថបទ ឬ binary ជាស៊េរីតាមស្គ្រីប (អាចធ្វើម្តងទៀត) ជាមួយការពន្យាពេលរវាងសារ ហើយរាយការណ៍ចម្លើយពីម៉ាស៊ីនមេ។",
    ],
    use: [
      "Use it to replay a fixed conversation, for example login then subscribe; it caps messages (25) and repeats (10) to avoid flooding a server.",
      "ប្រើដើម្បីលេងឡើងវិញនូវការសន្ទនាថេរ ឧទាហរណ៍ login រួច subscribe វាកំណត់សារ (២៥) និងការធ្វើម្តងទៀត (១០) ដើម្បីកុំលិចម៉ាស៊ីនមេ។",
    ],
    ...net,
    options: [
      msgBox(
        "Messages to send, one per line; `hex:` prefix = binary; lines starting with # are skipped.",
        "សារដែលត្រូវផ្ញើ មួយបន្ទាត់ក្នុងមួយសារ; `hex:` = binary; បន្ទាត់ចាប់ផ្តើមដោយ # ត្រូវរំលង។",
      ),
      ...BASE_NET_OPTS,
      RT.messageDelayMs,
      numOpt("repeat", 1, 1, 10, ["How many times the whole list is sent (1 to 10).", "ចំនួនដងដែលបញ្ជីទាំងមូលត្រូវបានផ្ញើ (១ ដល់ ១០)។"]),
    ],
    samples: [
      { input: '{"op":"login","user":"demo"}\n{"op":"subscribe","channel":"orders"}', options: { url: SAMPLE_URL, dryRun: true } },
      {
        input: "# heartbeat\nping\nhex: de ad be ef",
        options: { url: "wss://api.example.com/ws", repeat: 3, messageDelayMs: 500, dryRun: true },
      },
    ],
    related: ["websocket-client", "websocket-message-formatter"],
    run: fromBoth(async (text, o) => {
      const c = wsCommon(o);
      const base = messageSteps(text || "", 0, 25);
      if (!base.length) fail("MISSING_INPUT", ["Enter at least one message to send.", "សូមបញ្ចូលសារយ៉ាងហោចណាស់មួយ។"]);
      const repeat = o.int("repeat", 1, 1, 10);
      const gap = o.int("messageDelayMs", 200, 0, 5000);
      const steps = Array.from({ length: repeat }, () => base)
        .flat()
        .slice(0, 100)
        .map((s, i) => ({ ...s, delayMs: gap * (i + 1) }));
      if (steps.length > 100) fail("TOO_MANY", ["At most 100 messages per run.", "សារអតិបរមា ១០០ ក្នុងមួយដំណើរការ។"]);
      return runWsTool(
        { ...c, listenMs: Math.min(30000, Math.max(c.listenMs, steps.length * gap + 500)) },
        { steps, extraPlan: [`${steps.length} message(s) scheduled, ${gap} ms apart`] },
        "WebSocket message sender",
      );
    }),
  }),

  "websocket-message-viewer": defineTool({
    nameKh: "កម្មវិធីមើលសារ WebSocket",
    desc: [
      "Paste a WebSocket message log (one message per line, optional > / < direction and timestamp) and see each message classified as JSON, text or binary with size and pretty-printed JSON.",
      "បិទភ្ជាប់កំណត់ហេតុសារ WebSocket (មួយបន្ទាត់ក្នុងមួយសារ ទិសដៅ > / < និងពេលវេលាជាជម្រើស) ហើយមើលសារនីមួយៗចាត់ថ្នាក់ជា JSON អត្ថបទ ឬ binary ជាមួយទំហំ និង JSON ដែលតម្រឹម។",
    ],
    use: [
      "Use it to read a log copied from browser DevTools (Network, WS tab) or a terminal without sending anything.",
      "ប្រើដើម្បីអានកំណត់ហេតុដែលចម្លងពី DevTools របស់កម្មវិធីរុករក ឬ terminal ដោយមិនផ្ញើអ្វីទាំងអស់។",
    ],
    kind: "parser",
    options: [
      { ...inputOpt, desc: ["The message log, one message per line.", "កំណត់ហេតុសារ មួយបន្ទាត់ក្នុងមួយសារ។"] },
      boolOpt("pretty", true, ["Show pretty-printed JSON under each JSON message.", "បង្ហាញ JSON ដែលតម្រឹមក្រោមសារ JSON នីមួយៗ។"]),
      textOpt("filter", "", ["Only show messages containing this text.", "បង្ហាញតែសារដែលមានអត្ថបទនេះ។"]),
    ],
    samples: [
      { input: '> {"type":"subscribe","channel":"prices"}\n< {"type":"subscribed","channel":"prices"}\n< ping' },
      {
        input:
          '[2026-01-02T10:00:00Z] > {"jsonrpc":"2.0","id":1,"method":"eth_subscribe","params":["newHeads"]}\n[2026-01-02T10:00:01Z] < hex: 81 05 68 65 6c 6c 6f\n< {"jsonrpc":"2.0","id":1,"result":"0xabc"}',
        options: { filter: "jsonrpc", pretty: false },
      },
    ],
    related: ["websocket-message-formatter", "real-time-api-message-inspector"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromText((text, o) => {
      const filter = (o.str("filter", "") ?? "").toLowerCase();
      const pretty = o.bool("pretty", true);
      const msgs = parseMessageLog(text).filter((m) => !filter || m.raw.toLowerCase().includes(filter));
      const lines: string[] = [];
      let sent = 0;
      let recv = 0;
      let bytes = 0;
      const kinds = new Map<string, number>();
      for (const m of msgs) {
        const d = describeMessage(m.raw);
        if (m.dir === "sent") sent++;
        if (m.dir === "received") recv++;
        bytes += d.size;
        kinds.set(d.kind, (kinds.get(d.kind) ?? 0) + 1);
        lines.push(`#${m.n} ${m.dir.toUpperCase()}${m.time ? ` ${m.time}` : ""} [${d.kind}, ${d.size} B]${d.hint ? ` ${d.hint}` : ""}`);
        if (pretty && d.pretty && d.pretty.includes("\n"))
          lines.push(
            ...d.pretty
              .split("\n")
              .slice(0, 80)
              .map((l) => `    ${l}`),
          );
        else lines.push(`    ${m.raw.length > 300 ? m.raw.slice(0, 300) + "..." : m.raw}`);
      }
      const head = `Messages: ${msgs.length} (sent ${sent}, received ${recv}), total ${bytes} bytes; kinds: ${Array.from(kinds, ([k, v]) => `${k} x${v}`).join(", ") || "none"}\n`;
      return out(head + "\n" + lines.join("\n") + "\n", "websocket-messages.txt", "text/plain", { messages: msgs.length, bytes });
    }),
  }),

  "websocket-message-formatter": defineTool({
    nameKh: "ឧបករណ៍តម្រឹមសារ WebSocket",
    desc: [
      "Reformat messages line by line: pretty-print or minify JSON, sort keys, turn them into NDJSON, a shell-safe websocat argument, or a hex dump of the UTF-8 bytes.",
      "តម្រឹមសារម្តងមួយបន្ទាត់៖ តម្រឹម ឬបង្រួម JSON តម្រៀប key ប្តូរទៅជា NDJSON អាគុយម៉ង់ websocat ដែលសុវត្ថិភាព shell ឬ hex dump នៃ byte UTF-8។",
    ],
    use: [
      "Use it to prepare a payload for the sender tool or a terminal client, or to compact a pretty message before sending.",
      "ប្រើដើម្បីរៀបចំ payload សម្រាប់ឧបករណ៍ផ្ញើ ឬ client ក្នុង terminal ឬបង្រួមសារមុនផ្ញើ។",
    ],
    kind: "formatter",
    options: [
      {
        ...inputOpt,
        desc: [
          "Messages, one per line (for pretty mode a single multi-line JSON document is also accepted).",
          "សារ មួយបន្ទាត់ក្នុងមួយសារ (សម្រាប់ pretty អាចបញ្ចូល JSON ច្រើនបន្ទាត់មួយបានដែរ)។",
        ],
      },
      selectOpt("mode", ["pretty", "minify", "ndjson", "shell", "hex"], "minify", [
        "pretty, minify, ndjson, shell (quoted for a terminal) or hex.",
        "pretty, minify, ndjson, shell (ដាក់ក្នុងសញ្ញាសម្រាប់ terminal) ឬ hex។",
      ]),
      boolOpt("sortKeys", false, ["Sort object keys alphabetically.", "តម្រៀប key របស់ object តាមអក្ខរក្រម។"]),
      numOpt("indent", 2, 1, 8, ["Spaces per level in pretty mode.", "ចំនួនចន្លោះក្នុងមួយកម្រិតក្នុងរបៀប pretty។"]),
    ],
    samples: [
      { input: '{"b": 2,\n "a": [1, 2]}', options: { mode: "pretty" } },
      { input: '{"op":"ping"}\n{"z":1,"a":{"y":2,"x":3}}\nnot json', options: { mode: "shell", sortKeys: true } },
    ],
    related: ["websocket-message-viewer", "websocket-message-sender"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromText((text, o) => {
      const mode = o.str("mode", "minify", false, ["pretty", "minify", "ndjson", "shell", "hex"]) ?? "minify";
      const sortKeys = o.bool("sortKeys", false);
      const indent = o.int("indent", 2, 1, 8);
      const sort = (v: unknown, depth = 0): unknown => {
        if (depth > 200 || !v || typeof v !== "object") return v;
        if (Array.isArray(v)) return v.map((x) => sort(x, depth + 1));
        const r: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
        for (const k of Object.keys(v).sort()) r[k] = sort((v as Record<string, unknown>)[k], depth + 1);
        return r;
      };
      const fmtOne = (raw: string): string => {
        if (mode === "hex") return Array.from(utf8Bytes(raw), (b) => b.toString(16).padStart(2, "0")).join(" ");
        let v: unknown;
        try {
          v = JSON.parse(raw);
        } catch {
          if (mode === "shell") return shq(raw);
          throw new Error("not valid JSON (left unchanged)");
        }
        const s = JSON.stringify(sortKeys ? sort(v) : v, null, mode === "pretty" ? indent : undefined);
        return mode === "shell" ? shq(s) : s;
      };
      const items =
        mode === "pretty" && /^\s*[{[]/.test(text) && !text.trim().includes("}\n{")
          ? [text.trim()]
          : text.split(/\r?\n/).filter((l) => l.trim());
      if (items.length > 20000) fail("TOO_LARGE", ["At most 20000 messages.", "សារអតិបរមា ២០០០០។"]);
      const res: string[] = [];
      const problems: string[] = [];
      items.forEach((raw, i) => {
        try {
          res.push(fmtOne(raw));
        } catch (e) {
          problems.push(`line ${i + 1}: ${(e as Error).message}`);
          res.push(raw);
        }
      });
      const body = mode === "ndjson" ? res.join("\n") : res.join(mode === "pretty" ? "\n\n" : "\n");
      return out(
        body + "\n" + (problems.length ? `\n# problems:\n# ${problems.join("\n# ")}\n` : ""),
        "websocket-messages.txt",
        "text/plain",
        { messages: items.length, problems: problems.length },
      );
    }),
  }),

  "websocket-connection-monitor": defineTool({
    nameKh: "កម្មវិធីតាមដានការតភ្ជាប់ WebSocket",
    desc: [
      "Stay connected for a chosen time and record every message with timestamps: message rate, idle gaps, bytes and the close code if the server drops you.",
      "នៅភ្ជាប់ក្នុងរយៈពេលដែលបានជ្រើស ហើយកត់ត្រាសារនីមួយៗជាមួយពេលវេលា៖ អត្រាសារ ចន្លោះទំនេរ byte និង close code ប្រសិនបើម៉ាស៊ីនមេផ្តាច់។",
    ],
    use: [
      "Use it to observe a feed (prices, logs, notifications) and check how steady it is; the run is capped at 30 seconds and 500 events.",
      "ប្រើដើម្បីសង្កេត feed (តម្លៃ កំណត់ហេតុ ការជូនដំណឹង) និងពិនិត្យភាពស្មើ ការដំណើរការកំណត់ត្រឹម ៣០ វិនាទី និង ៥០០ ព្រឹត្តិការណ៍។",
    ],
    ...net,
    options: [
      {
        ...inputOpt,
        required: false,
        default: "",
        desc: [
          "Optional message sent once after connecting (for example a subscribe).",
          "សារជាជម្រើសដែលផ្ញើម្តងបន្ទាប់ពីតភ្ជាប់ (ឧទាហរណ៍ subscribe)។",
        ],
      },
      ...BASE_NET_OPTS,
    ],
    samples: [
      { options: { url: SAMPLE_URL, dryRun: true } },
      {
        input: '{"action":"subscribe","topics":["trades"]}',
        options: { url: "wss://stream.example.com/v2?apikey=k_live_123", listenMs: 15000, maxEvents: 300, dryRun: true },
      },
    ],
    related: ["websocket-client", "websocket-ping-pong-tester", "websocket-reconnection-tester"],
    run: fromBoth(async (text, o) => {
      const c = wsCommon(o);
      return runWsTool(
        c,
        {
          steps: text.trim() ? [{ delayMs: 0, data: text.trim(), label: "initial" }] : [],
          afterLog: (log) => {
            const recv = log.events.filter((e) => e.dir === "recv");
            const gaps = recv.slice(1).map((e, i) => e.t - recv[i].t);
            const lines = ["== Monitor statistics =="];
            lines.push(
              `Received ${recv.length} message(s) in ${log.totalMs} ms${recv.length > 1 ? ` (${((recv.length / Math.max(log.totalMs, 1)) * 1000).toFixed(2)} msg/s)` : ""}`,
            );
            if (gaps.length)
              lines.push(
                `Gap between messages: min ${Math.min(...gaps)} ms, max ${Math.max(...gaps)} ms, average ${Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length)} ms`,
              );
            if (log.opened && recv.length === 0)
              lines.push(
                "Silent connection: no message arrived. Some servers only talk after a subscribe message (put it in the editor box).",
              );
            return lines;
          },
        },
        "WebSocket connection monitor",
      );
    }),
  }),

  "websocket-ping-pong-tester": defineTool({
    nameKh: "ឧបករណ៍សាកល្បង Ping/Pong WebSocket",
    desc: [
      "Send application-level ping messages at an interval and measure the round-trip time of the answers (min, average, max, lost). Protocol-level ping/pong frames cannot be sent from a browser.",
      "ផ្ញើសារ ping កម្រិតកម្មវិធីតាមចន្លោះពេល ហើយវាស់ពេលទៅមកនៃចម្លើយ (តូចបំផុត មធ្យម ធំបំផុត បាត់)។ frame ping/pong កម្រិតប្រូតូកូលមិនអាចផ្ញើពីកម្មវិធីរុករកបានទេ។",
    ],
    use: [
      "Use it to measure latency to a server that echoes a message or answers a JSON ping; the browser already answers server pings automatically.",
      "ប្រើដើម្បីវាស់ latency ទៅម៉ាស៊ីនមេដែលឆ្លើយតបសារ ឬ JSON ping កម្មវិធីរុករកឆ្លើយ ping របស់ម៉ាស៊ីនមេដោយស្វ័យប្រវត្តិរួចហើយ។",
    ],
    ...net,
    options: [
      textOpt("pingMessage", '{"type":"ping"}', ["The application-level ping message to send.", "សារ ping កម្រិតកម្មវិធីដែលត្រូវផ្ញើ។"]),
      textOpt("expect", "", [
        "Text that identifies the answer (for example pong); empty = any message counts as the answer.",
        "អត្ថបទដែលសម្គាល់ចម្លើយ (ឧទាហរណ៍ pong); ទទេ = សារណាក៏ជាចម្លើយ។",
      ]),
      numOpt("count", 5, 1, 20, ["Number of pings (1 to 20).", "ចំនួន ping (១ ដល់ ២០)។"]),
      numOpt("intervalMs", 500, 100, 5000, ["Delay between pings in milliseconds.", "ការពន្យាពេលរវាង ping គិតជាមិល្លីវិនាទី។"]),
      ...BASE_NET_OPTS.filter((x) => !["listenMs", "maxEvents"].includes(x.name)),
    ],
    samples: [
      { options: { url: SAMPLE_URL, dryRun: true } },
      { options: { url: "wss://api.example.com/ws", pingMessage: "ping", expect: "pong", count: 10, intervalMs: 250, dryRun: true } },
    ],
    related: ["websocket-connection-monitor", "websocket-client"],
    run: fromBoth(async (_t, o) => {
      const c = wsCommon(o);
      const count = o.int("count", 5, 1, 20);
      const interval = o.int("intervalMs", 500, 100, 5000);
      const ping = o.str("pingMessage", '{"type":"ping"}', false, null, 2000) ?? "ping";
      const expect = o.str("expect", "") ?? "";
      const sentAt: number[] = [];
      const rtts: number[] = [];
      const steps = Array.from({ length: count }, (_v, i) => ({ delayMs: interval * (i + 1), data: ping, label: `ping#${i + 1}` }));
      return runWsTool(
        { ...c, listenMs: Math.min(30000, interval * (count + 1) + 500) },
        {
          steps,
          extraPlan: [
            "Application-level ping only: browsers cannot send protocol-level ping frames (opcode 0x9); they answer server pings with pong automatically.",
          ],
          afterLog: (log: SessionLog) => {
            const sends = log.events.filter((e) => e.dir === "send").map((e) => e.t);
            const recvs = log.events.filter((e) => e.dir === "recv" && (!expect || e.data.includes(expect))).map((e) => e.t);
            sentAt.push(...sends);
            let ri = 0;
            for (const st of sends) {
              while (ri < recvs.length && recvs[ri] < st) ri++;
              if (ri < recvs.length) rtts.push(recvs[ri++] - st);
            }
            const lines = ["== Ping/pong statistics =="];
            lines.push(`Pings sent: ${sends.length}, answers matched: ${rtts.length}, lost: ${Math.max(0, sends.length - rtts.length)}`);
            if (rtts.length)
              lines.push(
                `RTT: min ${Math.min(...rtts)} ms, avg ${Math.round(rtts.reduce((a, b) => a + b, 0) / rtts.length)} ms, max ${Math.max(...rtts)} ms (timer resolution about 1 ms; includes browser scheduling)`,
              );
            else if (sends.length) lines.push("No answer matched. Check the ping message format and the expect text.");
            return lines;
          },
        },
        "WebSocket ping/pong tester",
      );
    }),
  }),

  "websocket-reconnection-tester": defineTool({
    nameKh: "ឧបករណ៍សាកល្បងការតភ្ជាប់ឡើងវិញ WebSocket",
    desc: [
      "Compute the reconnect schedule of a backoff strategy (fixed, linear, exponential, with jitter and a cap) and optionally try real reconnect attempts, at most 5 with each delay capped at 3 seconds.",
      "គណនាកាលវិភាគតភ្ជាប់ឡើងវិញនៃយុទ្ធសាស្ត្រ backoff (ថេរ លីនេអ៊ែរ អិចស្ប៉ូណង់ស្យែល ជាមួយ jitter និងកម្រិតកំណត់) និងអាចសាកល្បងការតភ្ជាប់ពិតបានអតិបរមា ៥ ដង ដោយពន្យារមិនលើស ៣ វិនាទី។",
    ],
    use: [
      "Use it to design a reconnect policy that does not stampede a recovering server, or to see how fast a flaky endpoint accepts a connection.",
      "ប្រើដើម្បីរចនាគោលការណ៍តភ្ជាប់ឡើងវិញដែលមិនលិចម៉ាស៊ីនមេដែលកំពុងស្តារ ឬមើលថា endpoint មិនស្ថិរភាពទទួលការតភ្ជាប់លឿនប៉ុណ្ណា។",
    ],
    ...net,
    options: [
      ...BASE_NET_OPTS.filter((x) => ["url", "protocols", "connectTimeoutMs", "dryRun", "redact"].includes(x.name)),
      selectOpt("strategy", ["fixed", "linear", "exponential"], "exponential", [
        "Backoff growth: fixed, linear or exponential.",
        "ការកើនឡើងនៃ backoff៖ ថេរ លីនេអ៊ែរ ឬអិចស្ប៉ូណង់ស្យែល។",
      ]),
      numOpt("baseMs", 500, 10, 60000, ["First delay in milliseconds.", "ការពន្យាដំបូង គិតជាមិល្លីវិនាទី។"]),
      numOpt("factor", 2, 1, 10, ["Multiplier per attempt (exponential).", "មេគុណក្នុងមួយការព្យាយាម (អិចស្ប៉ូណង់ស្យែល)។"]),
      numOpt("maxDelayMs", 30000, 10, 600000, ["Cap of a single delay in milliseconds.", "កម្រិតកំណត់នៃការពន្យាមួយ គិតជាមិល្លីវិនាទី។"]),
      selectOpt("jitter", ["none", "full", "equal"], "full", [
        "Jitter: none, full (random 0..delay) or equal (half fixed, half random).",
        "Jitter៖ គ្មាន ពេញ (ចៃដន្យ 0..delay) ឬស្មើ (ពាក់កណ្តាលថេរ ពាក់កណ្តាលចៃដន្យ)។",
      ]),
      numOpt("attempts", 8, 1, 50, ["Attempts in the simulated schedule (1 to 50).", "ចំនួនការព្យាយាមក្នុងកាលវិភាគ (១ ដល់ ៥០)។"]),
      numOpt("seed", 42, 0, 4294967295, ["Seed so the jitter is reproducible.", "Seed ដើម្បីឱ្យ jitter អាចបង្កើតឡើងវិញ។"]),
    ],
    samples: [
      { options: { url: SAMPLE_URL, dryRun: true } },
      { options: { url: "ws://localhost:9000/ws", strategy: "linear", baseMs: 1000, jitter: "equal", attempts: 6, dryRun: true } },
    ],
    related: ["websocket-connection-tester", "websocket-connection-monitor"],
    run: fromBoth(async (_t, o) => {
      const c = wsCommon(o);
      const sched = backoffSchedule({
        strategy: o.choice("strategy", ["fixed", "linear", "exponential"], "exponential"),
        baseMs: o.int("baseMs", 500, 10, 60000),
        factor: o.num("factor", 2, 1, 10),
        maxMs: o.int("maxDelayMs", 30000, 10, 600000),
        jitter: o.choice("jitter", ["none", "full", "equal"], "full"),
        attempts: o.int("attempts", 8, 1, 50),
        seed: o.int("seed", 42, 0, 4294967295),
      });
      const lines = ["WebSocket reconnection tester", "", "== Simulated backoff schedule ==", "attempt  raw delay  applied delay  elapsed"];
      for (const r of sched)
        lines.push(
          `${String(r.attempt).padStart(7)}  ${String(r.rawMs).padStart(8)}ms  ${String(r.delayMs).padStart(11)}ms  ${String(r.cumulativeMs).padStart(6)}ms`,
        );
      lines.push(
        `Total wait if every attempt fails: ${sched[sched.length - 1].cumulativeMs} ms`,
        "Jitter spreads clients over time so thousands of reconnects do not hit the server in the same instant (thundering herd).",
        "",
      );
      lines.push(wsPlan(c.target, { protocols: c.protocols, headers: c.headers, redact: c.redact }));
      if (c.dryRun) return out(lines.join("\n") + "\n\nDry run: no real attempts were made.\n", "reconnect-plan.txt");
      lines.push("", "== Real attempts (max 5, delay capped at 3000 ms) ==");
      const real = Math.min(5, sched.length);
      let ok = false;
      for (let i = 0; i < real && !ok; i++) {
        const log = await runWsSession({
          url: c.target.wsUrl,
          protocols: c.protocols,
          listenMs: 300,
          connectTimeoutMs: c.connectTimeoutMs,
          onOpen: (ctx) => ctx.close(),
        });
        ok = log.opened;
        lines.push(
          `attempt ${i + 1}: ${ok ? `connected in ${log.openMs} ms` : log.timedOut ? "timeout" : `failed (code ${log.closeCode ?? "n/a"})`}`,
        );
        if (!ok && i < real - 1) await new Promise((r) => setTimeout(r, Math.min(sched[i].delayMs, 3000)));
      }
      lines.push(ok ? "Result: the endpoint accepted a connection." : "Result: no real attempt succeeded.");
      return out(lines.join("\n") + "\n", "reconnect-report.txt", "text/plain", { connected: ok });
    }),
  }),

  "websocket-authentication-tester": defineTool({
    nameKh: "ឧបករណ៍សាកល្បងការផ្ទៀងផ្ទាត់ WebSocket",
    desc: [
      "Compare the three ways a browser can authenticate a WebSocket (query token, subprotocol, first message) and optionally test one against your endpoint, with and without the token.",
      "ប្រៀបធៀបវិធីបីដែលកម្មវិធីរុករកអាចផ្ទៀងផ្ទាត់ WebSocket (token ក្នុង query, subprotocol, សារដំបូង) ហើយអាចសាកល្បងមួយទៅលើ endpoint របស់អ្នក ទាំងមានទាំងគ្មាន token។",
    ],
    use: [
      "Use it to pick a scheme that works around the missing Authorization header and to confirm the server rejects an unauthenticated socket.",
      "ប្រើដើម្បីជ្រើសគម្រោងដែលជៀសវាងការខ្វះ header Authorization និងបញ្ជាក់ថាម៉ាស៊ីនមេបដិសេធ socket ដែលគ្មានការផ្ទៀងផ្ទាត់។",
    ],
    ...net,
    options: [
      ...BASE_NET_OPTS.filter((x) => ["url", "listenMs", "connectTimeoutMs", "dryRun", "redact"].includes(x.name)),
      { ...RT.token, type: "password" },
      selectOpt("scheme", ["query", "subprotocol", "first-message"], "query", [
        "Which scheme to test for real.",
        "គម្រោងណាមួយដែលត្រូវសាកល្បងពិតប្រាកដ។",
      ]),
      textOpt("queryParam", "token", ["Query parameter name for the query scheme.", "ឈ្មោះ query parameter សម្រាប់គម្រោង query។"]),
      textOpt("firstMessage", '{"type":"auth","token":"{{token}}"}', [
        "First-message template; {{token}} is replaced.",
        "ទម្រង់សារដំបូង; {{token}} ត្រូវបានជំនួស។",
      ]),
    ],
    samples: [
      { options: { url: SAMPLE_URL, token: "demo-token-123", dryRun: true } },
      { options: { url: "wss://api.example.com/ws?room=1", token: "eyJhbGciOi.demo.sig", scheme: "subprotocol", dryRun: true } },
    ],
    related: ["websocket-client", "websocket-connection-tester"],
    run: fromBoth(async (_t, o) => {
      const c = wsCommon(o);
      const token = o.str("token", "") ?? "";
      if (!token)
        fail("MISSING_OPTION", [
          "Enter a (test) token to build the authentication variants.",
          "សូមបញ្ចូល token (សាកល្បង) ដើម្បីបង្កើតវ៉ារ្យ៉ង់ផ្ទៀងផ្ទាត់។",
        ]);
      const scheme = o.choice("scheme", ["query", "subprotocol", "first-message"], "query");
      const param = o.str("queryParam", "token", false, null, 60) ?? "token";
      const tpl = o.str("firstMessage", '{"type":"auth","token":"{{token}}"}', false, null, 2000) ?? "";
      const u = new URL(c.target.wsUrl);
      const withQ = new URL(u.toString());
      withQ.searchParams.set(param, token);
      const shown = (s: string): string => (c.redact ? s.split(token).join("<TOKEN>") : s);
      const msg = tpl.split("{{token}}").join(token);
      const lines = ["WebSocket authentication tester", "", "== The three browser-compatible schemes =="];
      lines.push(
        `1. query:         ${shown(withQ.toString())}`,
        "   + simple, works everywhere; - the token lands in server, proxy and browser logs and in Referer-less history: use a short-lived, single-use ticket.",
      );
      lines.push(
        `2. subprotocol:  new WebSocket(url, ["access_token", "${c.redact ? "<TOKEN>" : token}"])  -> Sec-WebSocket-Protocol: access_token, ${c.redact ? "<TOKEN>" : token}`,
        "   + not in the URL; - the server must pick and echo ONE of the offered values, and tokens must be valid header tokens (no spaces or commas).",
      );
      lines.push(
        `3. first-message: after open send ${shown(msg)}`,
        "   + keeps the token out of URLs and headers; - the connection is open and unauthenticated until the message is processed: the server must close it quickly (policy violation 1008 or an app code such as 4401).",
      );
      lines.push(
        "",
        "Cookies: a browser sends the target host's cookies on the handshake automatically (same rules as other requests): cookie-based sessions work but require Origin checks against cross-site WebSocket hijacking.",
        "Authorization headers cannot be set from a browser WebSocket: " +
          "use one of the schemes above or a terminal client (websocat -H).",
      );
      lines.push("", wsPlan(c.target, { protocols: c.protocols, headers: c.headers, redact: c.redact }));
      if (c.dryRun) return out(lines.join("\n") + "\n\nDry run: no connection was opened.\n", "websocket-auth.txt");
      lines.push("", "== Real test ==");
      const run = async (label: string, url: string, protocols: string[], first?: string) => {
        const log = await runWsSession({
          url,
          protocols,
          listenMs: c.listenMs,
          connectTimeoutMs: c.connectTimeoutMs,
          onOpen: first ? (ctx) => ctx.send(first, "auth") : undefined,
        });
        const answer = log.events
          .filter((e) => e.dir === "recv")
          .map((e) => e.data)
          .slice(0, 3)
          .join(" | ");
        lines.push(
          `${label}: ${log.opened ? "opened" : "refused"}${log.closeCode !== undefined ? `, close ${log.closeCode} (${log.closeCode === 1008 || (log.closeCode >= 4401 && log.closeCode <= 4403) ? "typical auth rejection" : "other"})` : ""}${answer ? `, server said: ${shown(answer)}` : ""}`,
        );
        return log;
      };
      const without = await run("without token", c.target.wsUrl, c.protocols);
      const withTok =
        scheme === "query"
          ? await run("with token (query)", withQ.toString(), c.protocols)
          : scheme === "subprotocol"
            ? await run("with token (subprotocol)", c.target.wsUrl, [...c.protocols, "access_token", token])
            : await run("with token (first message)", c.target.wsUrl, c.protocols, msg);
      lines.push(
        !without.opened && withTok.opened
          ? "Verdict: authentication is enforced at the handshake (rejected without, accepted with the token)."
          : without.opened && withTok.opened
            ? "Verdict: BOTH connections opened. If the endpoint should be protected, it may enforce auth only after messages (first-message scheme) or not at all."
            : "Verdict: the token was not accepted, or the endpoint is unreachable from this browser.",
      );
      return out(shownAll(lines.join("\n"), token, c.redact) + "\n", "websocket-auth.txt", "text/plain", { authenticated: withTok.opened });
    }),
  }),
};
function shownAll(text: string, token: string, redact: boolean): string {
  return redact && token.length >= 3 ? text.split(token).join("<TOKEN>") : text;
}

/* ------------------------------------------------------------------ Server-Sent Events */

const sseNet = {
  kind: "network" as const,
  sensitive: true,
  limits: [
    `${SSE_BROWSER_NOTE[0]} Runs in the browser; the server needs CORS for this origin.`,
    `${SSE_BROWSER_NOTE[1]} ដំណើរការក្នុងកម្មវិធីរុករក ម៉ាស៊ីនមេត្រូវមាន CORS សម្រាប់ origin នេះ។`,
  ] as const,
};
const sseUrl = { ...textOpt("url", "", ["Stream URL (http:// or https://).", "URL stream (http:// ឬ https://)។"]), required: true };

export const SSE_TOOLS: ApiToolMap = {
  "server-sent-events-client": defineTool({
    nameKh: "កម្មវិធីភ្ញៀវ Server-Sent Events",
    desc: [
      "Open an EventSource to a text/event-stream endpoint and list the events it delivers (message and named events) with ids and timing.",
      "បើក EventSource ទៅ endpoint text/event-stream ហើយរាយព្រឹត្តិការណ៍ដែលវាបញ្ជូន (សារ និងព្រឹត្តិការណ៍មានឈ្មោះ) ជាមួយ id និងពេលវេលា។",
    ],
    use: [
      "Use it to watch a one-way server push (notifications, progress, logs); it stops at the first error so a failing server is not hammered by automatic reconnects.",
      "ប្រើដើម្បីមើលការរុញពីម៉ាស៊ីនមេម្ខាង (ការជូនដំណឹង វឌ្ឍនភាព កំណត់ហេតុ) វាឈប់នៅកំហុសដំបូង ដើម្បីកុំឲ្យការតភ្ជាប់ឡើងវិញស្វ័យប្រវត្តិវាយម៉ាស៊ីនមេដែលខូច។",
    ],
    ...sseNet,
    options: [
      {
        ...inputOpt,
        required: false,
        default: "",
        desc: [
          "Named events to listen for, comma separated (the default `message` event is always listened to).",
          "ព្រឹត្តិការណ៍មានឈ្មោះដែលត្រូវស្តាប់ ញែកដោយក្បៀស (ព្រឹត្តិការណ៍ `message` លំនាំដើមតែងតែត្រូវបានស្តាប់)។",
        ],
      },
      sseUrl,
      boolOpt("withCredentials", false, [
        "Send cookies with the request (the server then needs Access-Control-Allow-Credentials).",
        "ផ្ញើ cookie ជាមួយសំណើ (ម៉ាស៊ីនមេត្រូវមាន Access-Control-Allow-Credentials)។",
      ]),
      RT.listenMs,
      numOpt("maxEvents", 50, 1, 500, ["Stop after this many events.", "ឈប់បន្ទាប់ពីព្រឹត្តិការណ៍ចំនួននេះ។"]),
      RT.dryRun,
      RT.redact,
    ],
    samples: [
      { options: { url: "https://api.example.com/events", dryRun: true } },
      {
        input: "order.created, order.paid",
        options: {
          url: "https://api.example.com/stream?token=s3cr3t",
          withCredentials: true,
          listenMs: 10000,
          maxEvents: 200,
          dryRun: true,
        },
      },
    ],
    related: ["server-sent-events-tester", "server-sent-events-stream-viewer"],
    run: fromBoth(async (text, o) => {
      const t = wsTarget(o.str("url", "", false, null, 4100) ?? "", ["http"]);
      const url = t.url.toString();
      const redact = o.bool("redact", true);
      const names = (text || "")
        .split(/[,\s]+/)
        .filter((n) => /^[\w.:-]{1,60}$/.test(n))
        .slice(0, 20);
      const lines = [
        "Server-Sent Events client",
        "",
        "== Plan ==",
        `GET ${redactUrl(url, redact)}`,
        "Accept: text/event-stream (set by the browser)",
        "Cache-Control: no-cache (set by the browser)",
        `Last-Event-ID: <sent automatically by the browser on reconnect>`,
        `Listening for: message${names.length ? ", " + names.join(", ") : ""}`,
        ...targetNotice(t).map((n) => `Note: ${n}`),
        `Note: ${SSE_BROWSER_NOTE[0]}`,
        "",
        "== Equivalent command ==",
        sseCurl(url, [], "GET", undefined, redact),
      ];
      if (o.bool("dryRun", false)) return out(lines.join("\n") + "\n\nDry run: nothing was opened.\n", "sse-plan.txt");
      const log = await runEventSource({
        url,
        eventNames: names,
        withCredentials: o.bool("withCredentials", false),
        listenMs: o.int("listenMs", 3000, 200, 30000),
        maxEvents: o.int("maxEvents", 50, 1, 500),
      });
      lines.push(
        "",
        "== Result ==",
        `Opened: ${log.opened ? `yes (${log.openMs} ms)` : "no"}; events: ${log.events.length}; stopped by: ${log.closedBy}`,
      );
      if (log.errored && !log.opened)
        lines.push(
          "The connection failed. EventSource does not say why: check CORS (Access-Control-Allow-Origin), the status (must be 200), Content-Type text/event-stream and mixed content.",
        );
      for (const e of log.events) lines.push(`[${String(e.t).padStart(5)} ms] ${e.type}${e.id ? ` id=${e.id}` : ""}: ${e.data}`);
      return out(
        redact ? lines.join("\n").split(url).join(redactUrl(url, true)) + "\n" : lines.join("\n") + "\n",
        "sse-session.txt",
        "text/plain",
        { events: log.events.length },
      );
    }),
  }),

  "server-sent-events-tester": defineTool({
    nameKh: "ឧបករណ៍សាកល្បង Server-Sent Events",
    desc: [
      "Read an SSE endpoint with streaming fetch (so custom headers and POST work) and check the contract: 200 status, text/event-stream, no buffering headers, parseable events, retry and ids.",
      "អាន endpoint SSE ដោយ fetch streaming (ដូច្នេះ header ផ្ទាល់ខ្លួន និង POST ដំណើរការ) ហើយពិនិត្យកិច្ចសន្យា៖ ស្ថានភាព 200, text/event-stream, គ្មាន header buffering, ព្រឹត្តិការណ៍អាចញែកបាន, retry និង id។",
    ],
    use: [
      "Use it when the endpoint needs an Authorization header or a POST body, which EventSource cannot send, or to diagnose why a stream arrives in one lump.",
      "ប្រើនៅពេល endpoint ត្រូវការ header Authorization ឬខ្លឹមសារ POST ដែល EventSource មិនអាចផ្ញើ ឬវិភាគមូលហេតុដែល stream មកជាដុំតែមួយ។",
    ],
    ...sseNet,
    options: [
      {
        ...inputOpt,
        required: false,
        default: "",
        desc: ["Request body for POST (leave empty for GET).", "ខ្លឹមសារសំណើសម្រាប់ POST (ទុកទទេសម្រាប់ GET)។"],
      },
      sseUrl,
      selectOpt("method", ["GET", "POST"], "GET", ["HTTP method of the stream request.", "វិធីសាស្ត្រ HTTP នៃសំណើ stream។"]),
      areaOpt("headers", "", [
        "Request headers, one `Name: value` per line (fetch can send Authorization; forbidden headers are dropped by the browser).",
        "header សំណើ មួយបន្ទាត់ក្នុងមួយ `ឈ្មោះ: តម្លៃ` (fetch អាចផ្ញើ Authorization; header ហាមឃាត់ត្រូវបានលុបដោយកម្មវិធីរុករក)។",
      ]),
      RT.listenMs,
      numOpt("maxKb", 256, 1, 2048, ["Maximum bytes read, in KiB.", "byte អតិបរមាដែលអាន គិតជា KiB។"]),
      RT.dryRun,
      RT.redact,
    ],
    samples: [
      { options: { url: "https://api.example.com/events", dryRun: true } },
      {
        input: '{"prompt":"hi","stream":true}',
        options: {
          url: "https://api.example.com/v1/chat",
          method: "POST",
          headers: "Authorization: Bearer sk-test-123\nContent-Type: application/json",
          dryRun: true,
          listenMs: 8000,
        },
      },
    ],
    related: ["server-sent-events-client", "server-sent-events-stream-viewer"],
    run: fromBoth(async (text, o) => {
      const t = wsTarget(o.str("url", "", false, null, 4100) ?? "", ["http"]);
      const method = o.choice("method", ["GET", "POST"], "GET");
      const redact = o.bool("redact", true);
      const headers = parseHeaderLines(o.str("headers", "", false, null, 20000) ?? "");
      if (!headers.some((h) => h.name.toLowerCase() === "accept")) headers.unshift({ name: "Accept", value: "text/event-stream" });
      const body = method === "POST" ? text : undefined;
      const curl = sseCurl(
        t.url.toString(),
        headers.filter((h) => h.name.toLowerCase() !== "accept"),
        method,
        body,
        redact,
      );
      const lines = [
        "Server-Sent Events tester",
        "",
        "== Plan ==",
        `${method} ${redactUrl(t.url.toString(), redact)}`,
        ...headers.map((h) => `${h.name}: ${redact && /^(authorization|cookie|x-api-key)$/i.test(h.name) ? "<REDACTED>" : h.value}`),
        ...targetNotice(t).map((n) => `Note: ${n}`),
        "",
        "== Equivalent command ==",
        curl,
      ];
      if (o.bool("dryRun", false)) return out(lines.join("\n") + "\n\nDry run: nothing was sent.\n", "sse-test-plan.txt");
      const r = await fetchStreamText(
        t.url.toString(),
        { method, headers, body },
        { listenMs: o.int("listenMs", 3000, 200, 30000), maxBytes: o.int("maxKb", 256, 1, 2048) * 1024 },
      );
      if ("failed" in r) {
        lines.push(
          "",
          "== Result ==",
          `Failed: ${r.message}`,
          "The browser blocked or could not reach the endpoint (CORS, mixed content, offline). Run the curl command above from a terminal.",
        );
        return out(lines.join("\n") + "\n", "sse-test.txt");
      }
      const ct = r.headers.find((h) => h.name.toLowerCase() === "content-type")?.value ?? "";
      const checks: string[] = [];
      const check = (ok: boolean, good: string, bad: string) => checks.push(`${ok ? "PASS" : "FAIL"}  ${ok ? good : bad}`);
      check(r.status === 200, "status 200", `status is ${r.status} (SSE needs 200; a browser fails the connection otherwise)`);
      check(
        /^text\/event-stream/i.test(ct),
        `Content-Type ${ct}`,
        `Content-Type is "${ct || "missing"}" (must be text/event-stream or EventSource fails the connection)`,
      );
      const cc = r.headers.find((h) => h.name.toLowerCase() === "cache-control")?.value ?? "";
      check(
        /no-cache|no-store/i.test(cc),
        `Cache-Control ${cc}`,
        "Cache-Control: no-cache is recommended so proxies do not cache the stream",
      );
      const ce = r.headers.find((h) => h.name.toLowerCase() === "content-encoding")?.value;
      if (ce) checks.push(`WARN  Content-Encoding ${ce}: compression can buffer events in proxies; flush after every event`);
      const xab = r.headers.find((h) => h.name.toLowerCase() === "x-accel-buffering")?.value;
      checks.push(`INFO  X-Accel-Buffering: ${xab ?? "absent"} (for nginx set "no" to stop buffering of the stream)`);
      const p = parseSse(r.text);
      check(
        p.events.length > 0 || p.comments.length > 0,
        `${p.events.length} event(s) and ${p.comments.length} comment(s) parsed in ${r.timeMs} ms`,
        "no event or keep-alive comment arrived during the listen window",
      );
      lines.push(
        "",
        "== Result ==",
        `HTTP ${r.status} ${r.statusText}, ${r.text.length} chars read${r.truncated ? " (truncated at the cap)" : ""}`,
        ...checks,
        "",
        sseReport(p),
      );
      return out(lines.join("\n") + "\n", "sse-test.txt", "text/plain", { status: r.status, events: p.events.length });
    }),
  }),

  "server-sent-events-stream-viewer": defineTool({
    nameKh: "កម្មវិធីមើល stream Server-Sent Events",
    desc: [
      "Paste raw text/event-stream text and see it parsed by the WHATWG algorithm: data, event, id and retry fields, comments, BOM, mixed line endings and the incomplete last event.",
      "បិទភ្ជាប់អត្ថបទ text/event-stream ដើម ហើយមើលវាត្រូវបានញែកតាមក្បួនដោះស្រាយ WHATWG៖ វាល data, event, id, retry មតិយោបល់ BOM ចុងបន្ទាត់ចម្រុះ និងព្រឹត្តិការណ៍ចុងក្រោយមិនពេញលេញ។",
    ],
    use: [
      "Use it to debug a stream captured with curl -N or DevTools and to see exactly which events a browser would dispatch.",
      "ប្រើដើម្បីបំបាត់កំហុស stream ដែលចាប់ដោយ curl -N ឬ DevTools និងមើលថាព្រឹត្តិការណ៍ណាខ្លះដែលកម្មវិធីរុករកនឹងបញ្ជូន។",
    ],
    kind: "parser",
    options: [
      { ...inputOpt, desc: ["The raw text/event-stream text.", "អត្ថបទ text/event-stream ដើម។"] },
      boolOpt("pretty", true, ["Pretty-print JSON data fields.", "តម្រឹមវាល data ដែលជា JSON។"]),
      textOpt("lastEventId", "", ["Initial Last-Event-ID (the id the client already has).", "Last-Event-ID ដំបូង (id ដែល client មានរួចហើយ)។"]),
    ],
    samples: [
      { input: "event: greeting\ndata: hello\n\ndata: second\ndata: line\n\n: keep-alive\n\n" },
      {
        input:
          '\uFEFFid: 41\nretry: 3000\nevent: update\ndata: {"n":1,"ok":true}\n\r\nid: 42\r\ndata: {"n":2}\r\n\r\nfoo: bar\nretry: soon\ndata: unfinished',
        options: { pretty: true },
      },
    ],
    related: ["server-sent-events-client", "server-sent-events-tester", "real-time-api-message-inspector"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromText((text, o) => {
      const p = parseSse(text, o.str("lastEventId", "") ?? "");
      return out(sseReport(p, o.bool("pretty", true)) + "\n", "sse-stream.txt", "text/plain", {
        events: p.events.length,
        warnings: p.warnings.length,
      });
    }),
  }),
};

/* ------------------------------------------------------------------ inspector */

type Verdict = { proto: string; detail: string };
function classify(msg: string): Verdict {
  const t = msg.trim();
  if (/^(CONNECT|STOMP|CONNECTED|SEND|SUBSCRIBE|UNSUBSCRIBE|MESSAGE|RECEIPT|ERROR|DISCONNECT|ACK|NACK|BEGIN|COMMIT|ABORT)\r?\n/.test(msg)) {
    const f = decodeStomp(utf8Bytes(msg.endsWith("\u0000") ? msg : msg + "\u0000")).frames[0];
    return {
      proto: "STOMP",
      detail: f
        ? `${f.command}${f.headers.find(([k]) => k === "destination") ? " -> " + f.headers.find(([k]) => k === "destination")![1] : ""}`
        : "frame",
    };
  }
  if (/^(event|data|id|retry):/m.test(msg) && !/^[{[]/.test(t)) return { proto: "SSE", detail: "text/event-stream fields" };
  if (/^(?:hex:)?\s*(?:[0-9a-f]{2}[\s:]?){2,}$/i.test(t)) {
    try {
      const b = fromHex(t.replace(/^hex:/i, ""));
      const p = decodeMqtt(b);
      return { proto: "MQTT", detail: `${p.type}${p.fields.topic ? " " + String(p.fields.topic) : ""}` };
    } catch {
      return { proto: "binary", detail: "hex bytes that are not a valid MQTT packet" };
    }
  }
  if (/^0\{.*"sid"/.test(t)) return { proto: "Engine.IO", detail: "open packet (handshake)" };
  if (t === "2" || t === "3" || t === "2probe" || t === "3probe" || t === "5" || t === "6")
    return { proto: "Engine.IO", detail: ({ 2: "ping", 3: "pong", 5: "upgrade", 6: "noop" } as Record<string, string>)[t[0]] ?? t };
  if (/^4[0-6]/.test(t)) {
    try {
      const p = decodeSio(t.slice(1));
      return {
        proto: "Socket.IO",
        detail: `${["CONNECT", "DISCONNECT", "EVENT", "ACK", "CONNECT_ERROR", "BINARY_EVENT", "BINARY_ACK"][p.type]}${p.nsp !== "/" ? " " + p.nsp : ""}${p.id !== undefined ? " id=" + p.id : ""}${Array.isArray(p.data) && typeof p.data[0] === "string" ? " " + p.data[0] : ""}`,
      };
    } catch {
      /* not a valid packet */
    }
  }
  if (/^[{[]/.test(t)) {
    try {
      const v = JSON.parse(t) as Record<string, unknown>;
      if (v && typeof v === "object" && !Array.isArray(v)) {
        if (v.jsonrpc === "2.0") return { proto: "JSON-RPC 2.0", detail: String(v.method ?? (v.error ? "error" : "result")) };
        if (
          typeof v.type === "string" &&
          /^(connection_init|connection_ack|subscribe|next|complete|ping|pong|start|data|stop|connection_error|ka)$/.test(v.type)
        )
          return { proto: "GraphQL over WebSocket", detail: v.type };
        if (typeof v.event === "string" && ("topic" in v || "ref" in v)) return { proto: "Phoenix channels", detail: v.event };
        return {
          proto: "JSON",
          detail:
            typeof v.type === "string"
              ? `type=${v.type}`
              : typeof v.event === "string"
                ? `event=${v.event}`
                : `keys: ${Object.keys(v).slice(0, 5).join(", ")}`,
        };
      }
      return { proto: "JSON", detail: Array.isArray(v) ? `array of ${(v as unknown[]).length}` : "value" };
    } catch {
      /* not JSON */
    }
  }
  return { proto: "text", detail: "plain text" };
}

export const INSPECTOR_TOOLS: ApiToolMap = {
  "real-time-api-message-inspector": defineTool({
    nameKh: "កម្មវិធីត្រួតពិនិត្យសារ API ពេលវេលាជាក់ស្តែង",
    desc: [
      "Paste captured real-time traffic and detect the framing of each message: JSON, JSON-RPC, GraphQL over WebSocket, Socket.IO/Engine.IO, STOMP, MQTT (hex) or SSE, with a protocol summary.",
      "បិទភ្ជាប់ traffic ពេលវេលាជាក់ស្តែងដែលបានចាប់ ហើយរកឃើញទម្រង់នៃសារនីមួយៗ៖ JSON, JSON-RPC, GraphQL over WebSocket, Socket.IO/Engine.IO, STOMP, MQTT (hex) ឬ SSE ជាមួយសេចក្តីសង្ខេបប្រូតូកូល។",
    ],
    use: [
      "Use it when you do not know which protocol a WebSocket carries: separate messages with a line containing only ---, or put one message per line.",
      "ប្រើនៅពេលអ្នកមិនដឹងថា WebSocket ដឹកជញ្ជូនប្រូតូកូលអ្វី៖ បំបែកសារដោយបន្ទាត់មាន --- តែមួយ ឬដាក់មួយសារក្នុងមួយបន្ទាត់។",
    ],
    kind: "inspector",
    options: [
      {
        ...inputOpt,
        desc: [
          "Captured messages: one per line, or separated by a line with only ---.",
          "សារដែលបានចាប់៖ មួយបន្ទាត់ក្នុងមួយសារ ឬបំបែកដោយបន្ទាត់មាន --- តែមួយ។",
        ],
      },
      boolOpt("showDetails", true, ["Show the detail column for every message.", "បង្ហាញជួរលម្អិតសម្រាប់សារនីមួយៗ។"]),
    ],
    samples: [
      { input: '0{"sid":"abc","upgrades":[],"pingInterval":25000,"pingTimeout":20000}\n40\n42["chat",{"msg":"hi"}]\n2\n3' },
      {
        input:
          "CONNECT\naccept-version:1.2\nhost:/\n\n^@\n---\nSUBSCRIBE\nid:0\ndestination:/queue/a\n\n^@\n---\n30 07 00 03 61 2f 62 68 69\n---\n" +
          '{"jsonrpc":"2.0","method":"ping","id":1}\n---\n{"type":"connection_init"}',
      },
    ],
    related: [
      "websocket-message-viewer",
      "socketio-event-tester",
      "stomp-message-tester",
      "mqtt-client",
      "server-sent-events-stream-viewer",
    ],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromText((raw, o) => {
      const text = raw.replace(/\^@/g, "\u0000"); // NUL cannot be typed: ^@ marks the STOMP terminator
      let msgs: string[];
      if (/^---\s*$/m.test(text))
        msgs = text
          .split(/^---\s*$/m)
          .map((s) => s.replace(/^\r?\n|\r?\n$/g, ""))
          .filter((s) => s.trim());
      else if (/^(CONNECT|STOMP|SEND|SUBSCRIBE|MESSAGE|CONNECTED)\r?\n/.test(text) || /^(event|data):/m.test(text)) msgs = [text];
      else msgs = text.split(/\r?\n/).filter((l) => l.trim());
      if (msgs.length > 5000) fail("TOO_LARGE", ["At most 5000 messages.", "សារអតិបរមា ៥០០០។"]);
      const counts = new Map<string, number>();
      const rows = msgs.map((m, i) => {
        const v = classify(m);
        const key = v.proto === "Engine.IO" ? "Socket.IO" : v.proto; // Engine.IO is the transport layer of Socket.IO
        counts.set(key, (counts.get(key) ?? 0) + 1);
        return `#${i + 1}  ${v.proto.padEnd(22)} ${o.bool("showDetails", true) ? v.detail : ""}`;
      });
      const top = Array.from(counts).sort((a, b) => b[1] - a[1]);
      const verdict = top.length
        ? `Likely protocol: ${top[0][0]}${
            top.length > 1
              ? ` (also seen: ${top
                  .slice(1)
                  .map(([k, v]) => `${k} x${v}`)
                  .join(", ")})`
              : ""
          }`
        : "No messages";
      return out(`${verdict}\nMessages: ${msgs.length}\n\n${rows.join("\n")}\n`, "realtime-inspection.txt", "text/plain", {
        messages: msgs.length,
      });
    }),
  }),
};

export const REALTIME_TOOLS: ApiToolMap = { ...WEBSOCKET_TOOLS, ...SSE_TOOLS, ...INSPECTOR_TOOLS, ...REALTIME_TOOLS_2 };
