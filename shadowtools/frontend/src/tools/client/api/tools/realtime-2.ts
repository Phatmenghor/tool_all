/* API Tools: Socket.IO, STOMP and MQTT-over-WebSocket tools. All wire formats come from core/rt-codecs.ts (implemented locally, no client libraries). */
import { pick } from "../core/spec";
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
  type ApiOption,
  type ApiToolMap,
} from "../core/spec";
import {
  CONNACK_CODES,
  decodeEio,
  decodeMqtt,
  decodeSio,
  decodeStomp,
  encodeConnect,
  encodeDisconnect,
  encodeEio,
  encodePuback,
  encodePublish,
  encodeSio,
  encodeStomp,
  encodeSubscribe,
  splitEioPayload,
  stompEscape,
  toHex,
  topicMatches,
  utf8Bytes,
  validateStompFrame,
  validateTopicFilter,
  validateTopicName,
  SIO_TYPES,
  type StompFrame,
} from "../core/rt-codecs";
import { wsTarget, type Ctx } from "../core/realtime";
import { RT, runWsTool, wsCommon, type WsCommon } from "../core/rt-tools";
import { shq } from "../core/request";

const ws = {
  kind: "network" as const,
  sensitive: true,
  limits: [
    "Runs in the browser over a WebSocket: server must allow this page's Origin; custom headers and native TCP are impossible. The browser hides why a handshake failed.",
    "ដំណើរការក្នុងកម្មវិធីរុករកតាម WebSocket៖ ម៉ាស៊ីនមេត្រូវអនុញ្ញាត Origin របស់ទំព័រនេះ; header ផ្ទាល់ខ្លួន និង TCP ដើមមិនអាចធ្វើបានទេ។ កម្មវិធីរុករកលាក់មូលហេតុនៃការបរាជ័យ handshake។",
  ] as const,
};
const withDefault = (o: ApiOption, desc: readonly [string, string]): ApiOption => ({ ...o, desc });
const pw = (name: string, desc: readonly [string, string]): ApiOption => ({ name, type: "password", default: "", desc });
const bodyBox = (en: string, kh: string): ApiOption => ({ ...inputOpt, required: false, default: "", desc: [en, kh] });

/* ================================================================== Socket.IO */

interface SioEmit {
  event: string;
  args: unknown[];
  ack: boolean;
}
function parseEmits(text: string): SioEmit[] {
  const res: SioEmit[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let l = raw.trim();
    if (!l || l.startsWith("#")) continue;
    const ack = l.startsWith("!");
    if (ack) l = l.slice(1);
    const sp = l.search(/\s/);
    const event = sp < 0 ? l : l.slice(0, sp);
    const rest = sp < 0 ? "" : l.slice(sp + 1).trim();
    if (!event || /[,"\\]/.test(event))
      fail("INVALID_EVENT", ['"{e}" is not a valid event name.', '"{e}" មិនមែនជាឈ្មោះព្រឹត្តិការណ៍ត្រឹមត្រូវទេ។'], { e: event.slice(0, 40) });
    let args: unknown[] = [];
    if (rest) {
      try {
        // several JSON arguments may follow each other: {"a":1} "text" 5
        args = splitJsonValues(rest);
      } catch (e) {
        fail("INVALID_JSON", ["The arguments of event {e} are not valid JSON: {d}.", "អាគុយម៉ង់នៃព្រឹត្តិការណ៍ {e} មិនមែនជា JSON ត្រឹមត្រូវទេ៖ {d}។"], {
          e: event,
          d: (e as Error).message,
        });
      }
    }
    res.push({ event, args, ack });
    if (res.length > 25) fail("TOO_MANY", ["At most 25 events per run.", "ព្រឹត្តិការណ៍អតិបរមា ២៥ ក្នុងមួយដំណើរការ។"]);
  }
  return res;
}
/** Splits `{"a":1} [2] "x" 5` into parsed JSON values by growing a candidate until it parses. */
function splitJsonValues(s: string): unknown[] {
  const vals: unknown[] = [];
  let rest = s.trim();
  while (rest) {
    let ok = false;
    for (let end = 1; end <= rest.length; end++) {
      const cand = rest.slice(0, end);
      if (end < rest.length && !/\s/.test(rest[end]) && /^[-\d]/.test(cand) === false && rest[end] !== undefined && !/[}\]"]$/.test(cand))
        continue;
      try {
        vals.push(JSON.parse(cand));
        rest = rest.slice(end).trim();
        ok = true;
        break;
      } catch {
        /* grow */
      }
    }
    if (!ok) throw new Error(`cannot parse "${rest.slice(0, 30)}"`);
    if (vals.length > 20) throw new Error("too many arguments");
  }
  return vals;
}
function sioUrl(o: WsCommon, path: string): { url: string; engine: string } {
  const u = new URL(o.target.wsUrl);
  const base = path.startsWith("/") ? path : `/${path}`;
  u.pathname = base.endsWith("/") ? base : `${base}/`;
  u.searchParams.set("EIO", "4");
  u.searchParams.set("transport", "websocket");
  return { url: u.toString(), engine: `${u.protocol}//${u.host}${u.pathname}?EIO=4&transport=websocket` };
}

const sioOpts: ApiOption[] = [
  withDefault({ ...RT.url, name: "url" }, [
    "Server URL (http(s):// or ws(s)://); the Socket.IO path is added.",
    "URL ម៉ាស៊ីនមេ (http(s):// ឬ ws(s)://); path Socket.IO ត្រូវបានបន្ថែម។",
  ]),
  textOpt("path", "/socket.io/", ["Socket.IO path on the server (default /socket.io/).", "path Socket.IO លើម៉ាស៊ីនមេ (លំនាំដើម /socket.io/)។"]),
  textOpt("namespace", "/", ["Namespace to join, for example /admin (default /).", "namespace ដែលត្រូវចូលរួម ឧទាហរណ៍ /admin (លំនាំដើម /)។"]),
  areaOpt("auth", "", [
    "Optional JSON auth payload sent in the CONNECT packet (socket.auth).",
    "payload auth JSON ជាជម្រើសដែលផ្ញើក្នុងកញ្ចប់ CONNECT (socket.auth)។",
  ]),
  RT.listenMs,
  RT.connectTimeoutMs,
  RT.maxEvents,
  RT.dryRun,
  RT.redact,
];

export const SOCKETIO_TOOLS: ApiToolMap = {
  "socketio-client": defineTool({
    nameKh: "កម្មវិធីភ្ញៀវ Socket.IO",
    desc: [
      "Connect to a Socket.IO v3/v4 server over the WebSocket transport (Engine.IO v4, Socket.IO protocol v5), join a namespace, emit events (with ack ids) and log what the server sends.",
      "ភ្ជាប់ទៅម៉ាស៊ីនមេ Socket.IO v3/v4 តាម WebSocket transport (Engine.IO v4, ប្រូតូកូល Socket.IO v5) ចូល namespace បញ្ចេញព្រឹត្តិការណ៍ (ជាមួយ ack id) ហើយកត់ត្រាអ្វីដែលម៉ាស៊ីនមេផ្ញើ។",
    ],
    use: [
      "Use it to try a Socket.IO endpoint without installing socket.io-client; packets are encoded by this tool and shown in wire form.",
      "ប្រើដើម្បីសាកល្បង endpoint Socket.IO ដោយមិនចាំបាច់ដំឡើង socket.io-client កញ្ចប់ត្រូវបានអ៊ិនកូដដោយឧបករណ៍នេះ ហើយបង្ហាញជាទម្រង់ wire។",
    ],
    ...ws,
    limits: [
      "WebSocket transport only (no HTTP long-polling), Engine.IO v4 / Socket.IO v3+ only (EIO=3 servers of Socket.IO 2 are not supported), no binary attachments. Browser limits of WebSocket apply (no custom headers).",
      "WebSocket transport តែប៉ុណ្ណោះ (គ្មាន HTTP long-polling) Engine.IO v4 / Socket.IO v3+ តែប៉ុណ្ណោះ (មិនគាំទ្រ EIO=3 របស់ Socket.IO 2) គ្មាន binary attachment។ ដែនកំណត់ WebSocket របស់កម្មវិធីរុករកអនុវត្ត។",
    ],
    options: [
      bodyBox(
        "Events to emit, one per line: `name JSON-args`; prefix `!` to request an acknowledgement.",
        "ព្រឹត្តិការណ៍ដែលត្រូវបញ្ចេញ មួយបន្ទាត់ក្នុងមួយ៖ `ឈ្មោះ JSON-args`; បុព្វបទ `!` ដើម្បីស្នើ acknowledgement។",
      ),
      ...sioOpts,
    ],
    samples: [
      { input: 'chat {"msg":"hello"}', options: { url: "https://chat.example.com", dryRun: true } },
      {
        input: '!join {"room":"lobby"}\nmessage "hi" 5 {"x":1}',
        options: { url: "wss://app.example.com", namespace: "/admin", auth: '{"token":"abc123"}', dryRun: true },
      },
    ],
    related: ["socketio-event-tester", "websocket-client", "real-time-api-message-inspector"],
    run: fromBoth(async (text, o) => {
      const c = wsCommon(o);
      const emits = parseEmits(text);
      const nsp = o.str("namespace", "/", false, null, 100) ?? "/";
      const authText = (o.str("auth", "") ?? "").trim();
      let auth: unknown;
      if (authText) {
        try {
          auth = JSON.parse(authText);
        } catch {
          fail("INVALID_JSON", ["The auth payload is not valid JSON.", "payload auth មិនមែនជា JSON ត្រឹមត្រូវទេ។"]);
        }
      }
      const connectPacket = "4" + encodeSio({ type: 0, nsp, ...(auth !== undefined ? { data: auth } : {}) });
      const packets = emits.map((e, i) => "4" + encodeSio({ type: 2, nsp, ...(e.ack ? { id: i + 1 } : {}), data: [e.event, ...e.args] }));
      const eng = sioUrl(c, o.str("path", "/socket.io/", false, null, 200) ?? "/socket.io/");
      const target = wsTarget(eng.url);
      const wire = [
        "Packets this run will send (wire form):",
        `  ${redactWire(connectPacket, authText, c.redact)}   (CONNECT${nsp !== "/" ? " " + nsp : ""})`,
        ...packets.map(
          (p, i) => `  ${redactWire(p, authText, c.redact)}   (EVENT ${emits[i].event}${emits[i].ack ? `, ack id ${i + 1}` : ""})`,
        ),
        '  3   (PONG, answering every server "2" ping)',
      ];
      const cc: WsCommon = { ...c, target };
      return runWsTool(
        cc,
        {
          extraPlan: ["Engine.IO v4 over WebSocket: " + eng.engine.replace(/(token|auth)=[^&]*/gi, "$1=<REDACTED>"), ...wire],
          onMessage: (d, ctx) => {
            if (typeof d !== "string") return void ctx.log("recv", "binary frame (attachments are not supported)");
            let p;
            try {
              p = decodeEio(d);
            } catch (e) {
              ctx.log("error", `undecodable frame: ${(e as Error).message}`);
              return;
            }
            if (p.type === 0) {
              ctx.log(
                "info",
                `Engine.IO open: sid=${p.open?.sid} pingInterval=${p.open?.pingInterval} pingTimeout=${p.open?.pingTimeout} maxPayload=${p.open?.maxPayload}`,
              );
              ctx.send(connectPacket, "CONNECT");
            } else if (p.type === 2) ctx.send(encodeEio(3), "PONG");
            else if (p.type === 4 && p.sio) {
              const s = p.sio;
              ctx.log(
                "info",
                `${SIO_TYPES[s.type]}${s.nsp !== "/" ? " " + s.nsp : ""}${s.id !== undefined ? " id=" + s.id : ""} ${s.data !== undefined ? JSON.stringify(s.data).slice(0, 500) : ""}`,
              );
              if (s.type === 0) packets.forEach((pk, i) => ctx.send(pk, `emit ${emits[i].event}`));
              if (s.type === 4) return true;
              if (s.type === 2 && s.id !== undefined) ctx.send("4" + encodeSio({ type: 3, nsp, id: s.id, data: [] }), "auto ack");
            }
          },
        },
        "Socket.IO client",
      );
    }),
  }),

  "socketio-event-tester": defineTool({
    nameKh: "ឧបករណ៍សាកល្បងព្រឹត្តិការណ៍ Socket.IO",
    desc: [
      'Encode events into Engine.IO/Socket.IO wire packets (42["event",data], 40, 40/ns,, ack ids) or decode pasted frames into type, namespace, id and payload, with validation.',
      'អ៊ិនកូដព្រឹត្តិការណ៍ទៅជាកញ្ចប់ wire Engine.IO/Socket.IO (42["event",data], 40, 40/ns,, ack id) ឬបកកញ្ចប់ដែលបានបិទភ្ជាប់ជាប្រភេទ namespace id និង payload ជាមួយការផ្ទៀងផ្ទាត់។',
    ],
    use: [
      "Use it to read a frame from DevTools, to hand-craft a packet for a raw WebSocket tool, or to learn the protocol; nothing is sent.",
      "ប្រើដើម្បីអាន frame ពី DevTools បង្កើតកញ្ចប់ដោយដៃសម្រាប់ឧបករណ៍ WebSocket ឬរៀនប្រូតូកូល គ្មានអ្វីត្រូវបានផ្ញើទេ។",
    ],
    kind: "parser",
    options: [
      {
        ...inputOpt,
        desc: [
          "Encode mode: one `name JSON-args` per line (prefix `!` for ack). Decode mode: one frame per line (long-polling payloads with U+001E are split).",
          "របៀបអ៊ិនកូដ៖ `ឈ្មោះ JSON-args` មួយក្នុងមួយបន្ទាត់ (`!` សម្រាប់ ack)។ របៀបបកកូដ៖ មួយ frame ក្នុងមួយបន្ទាត់ (payload long-polling ដែលមាន U+001E ត្រូវបំបែក)។",
        ],
      },
      selectOpt("mode", ["encode", "decode"], "encode", ["encode or decode.", "អ៊ិនកូដ ឬ បកកូដ។"]),
      textOpt("namespace", "/", ["Namespace for encode mode.", "namespace សម្រាប់របៀបអ៊ិនកូដ។"]),
      numOpt("firstAckId", 1, 0, 1_000_000, [
        "First ack id used by `!` events in encode mode.",
        "ack id ដំបូងដែលប្រើដោយព្រឹត្តិការណ៍ `!` ក្នុងរបៀបអ៊ិនកូដ។",
      ]),
    ],
    samples: [
      { input: 'chat {"msg":"hi"}\n!join "lobby"', options: { mode: "encode" } },
      {
        input:
          '0{"sid":"abc","upgrades":["websocket"],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}\n40/admin,{"sid":"x"}\n42/admin,7["ev",1,{"a":2}]\n437["ok"]\n2\n44{"message":"Not authorized"}',
        options: { mode: "decode" },
      },
    ],
    related: ["socketio-client", "real-time-api-message-inspector"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromText((text, o) => {
      const mode = o.choice("mode", ["encode", "decode"], "encode");
      const lines: string[] = [];
      if (mode === "encode") {
        const nsp = o.str("namespace", "/", false, null, 100) ?? "/";
        let id = o.int("firstAckId", 1, 0, 1_000_000);
        lines.push(`Namespace: ${nsp}`, "", `${pick(["CONNECT frame:", "ស៊ុម CONNECT៖"])}   ${"4" + encodeSio({ type: 0, nsp })}`);
        for (const e of parseEmits(text)) {
          const pkt = encodeSio({ type: 2, nsp, ...(e.ack ? { id: id } : {}), data: [e.event, ...e.args] });
          lines.push(`EVENT ${e.event}${e.ack ? ` (ack id ${id})` : ""}:  4${pkt}`);
          if (e.ack) lines.push(`  expected ACK:  4${encodeSio({ type: 3, nsp, id, data: ["<response>"] })}`);
          if (e.ack) id++;
        }
        lines.push(
          "",
          'Frame = Engine.IO type "4" (message) + Socket.IO packet: <type>[<attachments>-][<namespace>,][<ack id>]<JSON>. The default namespace "/" is omitted.',
        );
      } else {
        const frames = text
          .split(/\r?\n/)
          .flatMap((l) => (l.includes("\u001e") ? splitEioPayload(l) : [l]))
          .filter((l) => l.length);
        if (frames.length > 5000) fail("TOO_LARGE", ["At most 5000 frames.", "frame អតិបរមា ៥០០០។"]);
        frames.forEach((f, i) => {
          try {
            const p = decodeEio(f);
            let d = `#${i + 1} Engine.IO ${p.typeName}`;
            if (p.open)
              d += ` sid=${p.open.sid} pingInterval=${p.open.pingInterval}ms pingTimeout=${p.open.pingTimeout}ms${p.open.maxPayload ? ` maxPayload=${p.open.maxPayload}` : ""}`;
            if (p.sio)
              d += ` -> Socket.IO ${SIO_TYPES[p.sio.type]} nsp=${p.sio.nsp}${p.sio.id !== undefined ? ` id=${p.sio.id}` : ""}${p.sio.data !== undefined ? ` data=${JSON.stringify(p.sio.data)}` : ""}`;
            if (p.type === 2) d += " (server ping: reply with 3)";
            lines.push(d);
          } catch (e) {
            lines.push(`#${i + 1} INVALID: ${(e as Error).message}`);
          }
        });
        void decodeSio;
      }
      return out(lines.join("\n") + "\n", "socketio-packets.txt");
    }),
  }),
};
const redactWire = (s: string, secret: string, on: boolean): string => {
  if (!on || !secret) return s;
  const compact = JSON.stringify(safeParse(secret));
  return compact && s.includes(compact) ? s.replace(compact, '"<REDACTED-AUTH>"') : s;
};
function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

/* ================================================================== STOMP */

const NUL_MARK = "^@";
const showNul = (s: string): string => s.replace(/\u0000/g, NUL_MARK);
function frameText(f: { command: string; headers: [string, string][]; body?: string }, redactKeys: string[] = []): string {
  const bytes = encodeStomp(f);
  const t = new TextDecoder().decode(bytes);
  let shown = showNul(t);
  for (const k of redactKeys) shown = shown.replace(new RegExp(`^(${k}:).*$`, "m"), "$1<REDACTED>");
  return shown;
}

const stompBase: ApiOption[] = [
  withDefault({ ...RT.url }, [
    "STOMP over WebSocket URL (ws:// or wss://), for example wss://host/ws.",
    "URL STOMP over WebSocket (ws:// ឬ wss://) ឧទាហរណ៍ wss://host/ws។",
  ]),
  textOpt("host", "/", ["Virtual host sent in the CONNECT host header.", "virtual host ដែលផ្ញើក្នុង header host នៃ CONNECT។"]),
  textOpt("login", "", ["Login (user name) for CONNECT.", "login (ឈ្មោះអ្នកប្រើ) សម្រាប់ CONNECT។"]),
  pw("passcode", [
    "Passcode (password) for CONNECT; redacted in the report.",
    "passcode (ពាក្យសម្ងាត់) សម្រាប់ CONNECT; ត្រូវបានបិទបាំងក្នុងរបាយការណ៍។",
  ]),
  textOpt("heartBeat", "0,0", [
    "heart-beat header: client-sends,client-wants in ms (0,0 = none).",
    "header heart-beat៖ client-sends,client-wants គិតជា ms (0,0 = គ្មាន)។",
  ]),
  textOpt("subscribe", "", ["Destination to SUBSCRIBE to, for example /topic/news.", "ទិសដៅដែលត្រូវ SUBSCRIBE ឧទាហរណ៍ /topic/news។"]),
  textOpt("destination", "", ["Destination to SEND the message body to.", "ទិសដៅដែលត្រូវ SEND ខ្លឹមសារសារទៅ។"]),
  textOpt("contentType", "text/plain", ["content-type of the SEND frame.", "content-type នៃ frame SEND។"]),
  RT.listenMs,
  RT.connectTimeoutMs,
  RT.maxEvents,
  RT.dryRun,
  RT.redact,
];

function stompFramesFor(o: {
  host: string;
  login: string;
  passcode: string;
  heartBeat: string;
  subscribe: string;
  destination: string;
  contentType: string;
  body: string;
}) {
  const connectHeaders: [string, string][] = [
    ["accept-version", "1.2,1.1"],
    ["host", o.host],
    ["heart-beat", o.heartBeat],
  ];
  if (o.login) connectHeaders.push(["login", o.login]);
  if (o.passcode) connectHeaders.push(["passcode", o.passcode]);
  return {
    connect: { command: "CONNECT", headers: connectHeaders },
    subscribe: o.subscribe
      ? {
          command: "SUBSCRIBE",
          headers: [
            ["id", "sub-0"],
            ["destination", o.subscribe],
            ["ack", "auto"],
          ] as [string, string][],
        }
      : undefined,
    send: o.destination
      ? {
          command: "SEND",
          headers: [
            ["destination", o.destination],
            ["content-type", o.contentType],
          ] as [string, string][],
          body: o.body,
        }
      : undefined,
    disconnect: { command: "DISCONNECT", headers: [["receipt", "bye-1"]] as [string, string][] },
  };
}

export const STOMP_TOOLS: ApiToolMap = {
  "stomp-client": defineTool({
    nameKh: "កម្មវិធីភ្ញៀវ STOMP",
    desc: [
      "Speak STOMP 1.2 over a WebSocket: CONNECT with credentials, SUBSCRIBE to a destination, SEND a message, receive MESSAGE/RECEIPT/ERROR frames and disconnect with a receipt.",
      "និយាយ STOMP 1.2 តាម WebSocket៖ CONNECT ជាមួយ credentials, SUBSCRIBE ទៅទិសដៅ, SEND សារ, ទទួល frame MESSAGE/RECEIPT/ERROR ហើយ DISCONNECT ជាមួយ receipt។",
    ],
    use: [
      "Use it against a Spring, ActiveMQ or RabbitMQ Web-STOMP endpoint; the frames are built by the local STOMP encoder and shown with ^@ for the NUL terminator.",
      "ប្រើជាមួយ endpoint Spring, ActiveMQ ឬ RabbitMQ Web-STOMP frame ត្រូវបានបង្កើតដោយអ៊ិនកូដ STOMP ក្នុងម៉ាស៊ីន ហើយបង្ហាញ ^@ សម្រាប់ NUL ចុងក្រោយ។",
    ],
    ...ws,
    limits: [
      "Plain STOMP over WebSocket only: SockJS fallback transports (/info, xhr-streaming) are not spoken. Passcodes travel in the CONNECT frame: use wss://. Browser WebSocket limits apply.",
      "មានតែ STOMP over WebSocket ធម្មតា៖ មិនគាំទ្រ SockJS fallback។ passcode ធ្វើដំណើរក្នុង frame CONNECT៖ ប្រើ wss://។ ដែនកំណត់ WebSocket របស់កម្មវិធីរុករកអនុវត្ត។",
    ],
    options: [bodyBox("Message body for the SEND frame.", "ខ្លឹមសារសារសម្រាប់ frame SEND។"), ...stompBase],
    samples: [
      {
        input: "hello",
        options: { url: "wss://broker.example.com/ws", subscribe: "/topic/news", destination: "/app/hello", dryRun: true },
      },
      {
        input: '{"id":7,"qty":2}',
        options: {
          url: "ws://localhost:15674/ws",
          host: "/",
          login: "guest",
          passcode: "guest",
          destination: "/queue/orders",
          contentType: "application/json",
          heartBeat: "10000,10000",
          dryRun: true,
        },
      },
    ],
    related: ["stomp-message-tester", "websocket-client", "real-time-api-message-inspector"],
    run: fromBoth(async (text, o) => {
      const c = wsCommon(o);
      const proto = c.protocols.length ? c.protocols : ["v12.stomp", "v11.stomp"];
      const cfg = {
        host: o.str("host", "/", false, null, 200) ?? "/",
        login: o.str("login", "") ?? "",
        passcode: o.str("passcode", "") ?? "",
        heartBeat: o.str("heartBeat", "0,0", false, null, 30) ?? "0,0",
        subscribe: o.str("subscribe", "") ?? "",
        destination: o.str("destination", "") ?? "",
        contentType: o.str("contentType", "text/plain", false, null, 100) ?? "text/plain",
        body: text,
      };
      if (!/^\d+,\d+$/.test(cfg.heartBeat))
        fail("INVALID_OPTION", ["heart-beat must look like 10000,10000.", "heart-beat ត្រូវមានទម្រង់ដូច 10000,10000។"]);
      const fr = stompFramesFor(cfg);
      const red = c.redact ? ["passcode"] : [];
      const shown = [
        frameText(fr.connect, red),
        fr.subscribe && frameText(fr.subscribe),
        fr.send && frameText(fr.send),
        frameText(fr.disconnect),
      ].filter(Boolean) as string[];
      let state = 0;
      const sendAll = (ctx: Ctx) => {
        if (fr.subscribe) ctx.send(new TextDecoder().decode(encodeStomp(fr.subscribe)), "SUBSCRIBE");
        if (fr.send) ctx.send(new TextDecoder().decode(encodeStomp(fr.send)), "SEND");
        ctx.send(new TextDecoder().decode(encodeStomp(fr.disconnect)), "DISCONNECT");
      };
      return runWsTool(
        { ...c, protocols: proto },
        {
          extraPlan: ["Frames this run will send (^@ = NUL byte):", ...shown.map((s) => "  " + s.replace(/\n/g, "\n  "))],
          onOpen: (ctx) => ctx.send(new TextDecoder().decode(encodeStomp(fr.connect)), "CONNECT"),
          onMessage: (d, ctx) => {
            const bytes = typeof d === "string" ? utf8Bytes(d) : d;
            const dec = decodeStomp(bytes);
            if (dec.heartbeats && !dec.frames.length) return void ctx.log("info", "heart-beat");
            for (const f of dec.frames) {
              ctx.log(
                "info",
                `${f.command} ${f.headers.map(([k, v]) => `${k}=${v}`).join(" ")}${f.body ? ` | ${f.body.slice(0, 500)}` : ""}`,
              );
              if (f.command === "CONNECTED" && state === 0) {
                state = 1;
                sendAll(ctx);
              }
              if (f.command === "ERROR") return true;
              if (f.command === "RECEIPT") return true;
            }
            for (const e of dec.errors) ctx.log("error", e);
          },
        },
        "STOMP client",
      );
    }),
  }),

  "stomp-message-tester": defineTool({
    nameKh: "ឧបករណ៍សាកល្បងសារ STOMP",
    desc: [
      "Build a STOMP 1.2 frame from a form (command, headers, body) with correct header escaping, content-length and NUL terminator, or parse and validate pasted frames. Nothing is sent.",
      "បង្កើត frame STOMP 1.2 ពីទម្រង់ (command, header, body) ជាមួយការគេចតួ header ត្រឹមត្រូវ content-length និង NUL ចុងក្រោយ ឬញែក និងផ្ទៀងផ្ទាត់ frame ដែលបានបិទភ្ជាប់។ គ្មានអ្វីត្រូវបានផ្ញើទេ។",
    ],
    use: [
      "Use it to check why a broker rejects a frame (missing header, wrong content-length, unescaped colon) or to produce exact bytes for a raw client.",
      "ប្រើដើម្បីពិនិត្យមូលហេតុដែល broker បដិសេធ frame (ខ្វះ header content-length ខុស colon មិនបានគេច) ឬបង្កើត byte ពិតប្រាកដសម្រាប់ client ដើម។",
    ],
    kind: "parser",
    options: [
      {
        ...inputOpt,
        desc: [
          "Build mode: the body. Parse mode: frames (^@ or a real NUL ends a frame).",
          "របៀបបង្កើត៖ ខ្លឹមសារ។ របៀបញែក៖ frame (^@ ឬ NUL ពិត បញ្ចប់ frame)។",
        ],
      },
      selectOpt("mode", ["build", "parse"], "build", ["build a frame or parse pasted frames.", "បង្កើត frame ឬញែក frame ដែលបានបិទភ្ជាប់។"]),
      selectOpt(
        "command",
        [
          "SEND",
          "SUBSCRIBE",
          "UNSUBSCRIBE",
          "CONNECT",
          "DISCONNECT",
          "ACK",
          "NACK",
          "BEGIN",
          "COMMIT",
          "ABORT",
          "MESSAGE",
          "RECEIPT",
          "ERROR",
          "CONNECTED",
        ],
        "SEND",
        ["Frame command (build mode).", "command នៃ frame (របៀបបង្កើត)។"],
      ),
      areaOpt("frameHeaders", "destination:/queue/a\ncontent-type:text/plain", [
        "Headers, one `name:value` per line (build mode); values are escaped for you.",
        "header មួយ `ឈ្មោះ:តម្លៃ` ក្នុងមួយបន្ទាត់ (របៀបបង្កើត); តម្លៃត្រូវបានគេចឲ្យអ្នក។",
      ]),
      boolOpt("contentLength", true, ["Add content-length for a non-empty body.", "បន្ថែម content-length សម្រាប់ខ្លឹមសារមិនទទេ។"]),
    ],
    samples: [
      {
        input: "hello: world",
        options: { mode: "build", command: "SEND", frameHeaders: "destination:/queue/a\ncontent-type:text/plain\nnote:a:b\\c" },
      },
      {
        input:
          "CONNECTED\nversion:1.2\nheart-beat:0,0\n\n^@\nMESSAGE\nsubscription:sub-0\nmessage-id:7\ndestination:/topic/x\ncontent-length:5\n\nhello^@\nSEND\ncontent-length:3\n\nabc^@",
        options: { mode: "parse" },
      },
    ],
    related: ["stomp-client", "real-time-api-message-inspector"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromBoth((text, o) => {
      const mode = o.choice("mode", ["build", "parse"], "build");
      const lines: string[] = [];
      if (mode === "build") {
        const command = o.choice(
          "command",
          [
            "SEND",
            "SUBSCRIBE",
            "UNSUBSCRIBE",
            "CONNECT",
            "DISCONNECT",
            "ACK",
            "NACK",
            "BEGIN",
            "COMMIT",
            "ABORT",
            "MESSAGE",
            "RECEIPT",
            "ERROR",
            "CONNECTED",
          ],
          "SEND",
        );
        const headers: [string, string][] = [];
        for (const l of (o.str("frameHeaders", "", false, null, 20000) ?? "").split(/\r?\n/)) {
          if (!l.trim()) continue;
          const c = l.indexOf(":");
          if (c <= 0)
            fail("INVALID_HEADER", ['Header line "{l}" must look like name:value.', 'បន្ទាត់ header "{l}" ត្រូវមានទម្រង់ ឈ្មោះ:តម្លៃ។'], {
              l: l.slice(0, 40),
            });
          headers.push([l.slice(0, c), l.slice(c + 1)]);
        }
        let bytes: Uint8Array;
        try {
          bytes = encodeStomp({ command, headers, body: text }, { contentLength: o.bool("contentLength", true) });
        } catch (e) {
          return fail("INVALID_FRAME", ["Cannot build the frame: {d}.", "មិនអាចបង្កើត frame៖ {d}។"], { d: (e as Error).message });
        }
        const frame: StompFrame = { command, headers, body: text, bodyBytes: utf8Bytes(text).length };
        lines.push(
          "== Wire text (^@ = NUL byte) ==",
          showNul(new TextDecoder().decode(bytes)),
          "",
          `== Bytes: ${bytes.length} ==`,
          toHex(bytes.subarray(0, 200)) + (bytes.length > 200 ? " ..." : ""),
        );
        const esc = headers.filter(([k, v]) => stompEscape(k) !== k || stompEscape(v) !== v);
        if (esc.length && !["CONNECT", "CONNECTED"].includes(command))
          lines.push("", `Escaped headers: ${esc.map(([k]) => k).join(", ")} (\\\\ \\n \\r \\c are applied for : \\ CR LF).`);
        const issues = validateStompFrame(frame);
        lines.push("", issues.length ? "== Validation ==" : "== Validation: no problems found ==", ...issues.map((i) => `  - ${i}`));
      } else {
        const raw = text.replace(/\^@/g, "\u0000");
        const dec = decodeStomp(utf8Bytes(raw.endsWith("\u0000") || !raw.trim() ? raw : raw + "\u0000"));
        lines.push(`Frames: ${dec.frames.length}, heart-beats: ${dec.heartbeats}, incomplete trailing bytes: ${dec.remainder}`);
        dec.frames.forEach((f, i) => {
          lines.push("", `== Frame ${i + 1}: ${f.command} ==`);
          for (const [k, v] of f.headers) lines.push(`  ${k}: ${v}`);
          lines.push(`  body (${f.bodyBytes} bytes): ${f.body.slice(0, 300)}`);
          for (const p of validateStompFrame(f)) lines.push(`  ! ${p}`);
        });
        if (dec.errors.length) lines.push("", "== Decode errors ==", ...dec.errors.map((e) => `  - ${e}`));
      }
      return out(lines.join("\n") + "\n", "stomp-frames.txt", "text/plain");
    }),
  }),
};

/* ================================================================== MQTT over WebSocket */

const mqttBase: ApiOption[] = [
  withDefault({ ...RT.url }, [
    "MQTT broker WebSocket URL (ws:// or wss://), for example wss://broker.example.com:8084/mqtt. Native tcp:// is impossible in a browser.",
    "URL WebSocket របស់ MQTT broker (ws:// ឬ wss://) ឧទាហរណ៍ wss://broker.example.com:8084/mqtt។ tcp:// ដើមមិនអាចធ្វើបានក្នុងកម្មវិធីរុករកទេ។",
  ]),
  textOpt("clientId", "shadowtools-test", ["MQTT client identifier.", "អត្តសញ្ញាណ client MQTT។"]),
  textOpt("username", "", ["User name (optional).", "ឈ្មោះអ្នកប្រើ (ជាជម្រើស)។"]),
  pw("password", ["Password (optional; redacted in the report).", "ពាក្យសម្ងាត់ (ជាជម្រើស; ត្រូវបានបិទបាំងក្នុងរបាយការណ៍)។"]),
  numOpt("keepAlive", 60, 0, 65535, ["Keep-alive in seconds (0 disables).", "keep-alive គិតជាវិនាទី (0 = បិទ)។"]),
  boolOpt("cleanSession", true, ["Start a clean session.", "ចាប់ផ្តើម clean session។"]),
  RT.listenMs,
  RT.connectTimeoutMs,
  RT.maxEvents,
  RT.dryRun,
  RT.redact,
];

interface MqttCfg {
  clientId: string;
  username?: string;
  password?: string;
  keepAlive: number;
  clean: boolean;
  subscribe: { filter: string; qos: 0 | 1 | 2 }[];
  publish?: { topic: string; payload: Uint8Array; qos: 0 | 1; retain: boolean };
}
function mqttCfg(o: import("../../shared/opts").Opts): Pick<MqttCfg, "clientId" | "username" | "password" | "keepAlive" | "clean"> {
  const clientId = o.str("clientId", "shadowtools-test", false, null, 200) ?? "shadowtools-test";
  const username = o.str("username", "") || undefined;
  const password = o.str("password", "") || undefined;
  if (password && !username)
    fail("INVALID_OPTION", ["MQTT 3.1.1 cannot send a password without a user name.", "MQTT 3.1.1 មិនអាចផ្ញើពាក្យសម្ងាត់ដោយគ្មានឈ្មោះអ្នកប្រើទេ។"]);
  return { clientId, username, password, keepAlive: o.int("keepAlive", 60, 0, 65535), clean: o.bool("cleanSession", true) };
}
function mqttPackets(cfg: MqttCfg): { name: string; bytes: Uint8Array }[] {
  const r = [
    {
      name: "CONNECT",
      bytes: encodeConnect({
        clientId: cfg.clientId,
        keepAlive: cfg.keepAlive,
        cleanSession: cfg.clean,
        username: cfg.username,
        password: cfg.password,
      }),
    },
  ];
  if (cfg.subscribe.length) r.push({ name: "SUBSCRIBE", bytes: encodeSubscribe(1, cfg.subscribe) });
  if (cfg.publish)
    r.push({ name: `PUBLISH QoS${cfg.publish.qos}`, bytes: encodePublish({ ...cfg.publish, packetId: cfg.publish.qos ? 2 : undefined }) });
  r.push({ name: "DISCONNECT", bytes: encodeDisconnect() });
  return r;
}
function mosquittoCommands(c: WsCommon, cfg: MqttCfg): string[] {
  const host = c.target.host;
  const auth = [
    ...(cfg.username ? [`-u ${shq(cfg.username)}`] : []),
    ...(cfg.password ? [`-P ${c.redact ? "'<PASSWORD>'" : shq(cfg.password)}`] : []),
  ];
  const tls = c.target.secure ? ["--cafile /path/to/ca.crt", "-p 8883"] : ["-p 1883"];
  const cmds: string[] = [];
  if (cfg.subscribe.length)
    cmds.push(
      `mosquitto_sub -h ${shq(host)} ${tls.join(" ")} -i ${shq(cfg.clientId)} ${auth.join(" ")} ${cfg.subscribe.map((s) => `-t ${shq(s.filter)} -q ${s.qos}`).join(" ")} -v`.replace(
        /\s+/g,
        " ",
      ),
    );
  if (cfg.publish)
    cmds.push(
      `mosquitto_pub -h ${shq(host)} ${tls.join(" ")} -i ${shq(cfg.clientId)} ${auth.join(" ")} -t ${shq(cfg.publish.topic)} -q ${cfg.publish.qos}${cfg.publish.retain ? " -r" : ""} -m ${shq(new TextDecoder().decode(cfg.publish.payload))}`.replace(
        /\s+/g,
        " ",
      ),
    );
  return cmds;
}

async function runMqtt(c: WsCommon, cfg: MqttCfg, title: string, extraAfter?: (events: string[]) => string[]) {
  const packets = mqttPackets(cfg);
  const redactBytes = (name: string, b: Uint8Array): string =>
    c.redact && name === "CONNECT" && cfg.password ? toHex(b).replace(toHex(utf8Bytes(cfg.password)), "<PASSWORD>") : toHex(b);
  const plan = [
    'MQTT 3.1.1 over WebSocket (subprotocol "mqtt"). A browser cannot open native TCP (1883/8883): only a broker WebSocket listener works.',
    "Packets this run will send:",
    ...packets.map((p) => `  ${p.name}: ${redactBytes(p.name, p.bytes)}`),
    "Equivalent terminal commands (native TCP):",
    ...mosquittoCommands(c, cfg).map((s) => "  " + s),
  ];
  const seen: string[] = [];
  let buf = new Uint8Array(0);
  let stage = 0;
  const res = await runWsTool(
    { ...c, protocols: ["mqtt"] },
    {
      binary: true,
      extraPlan: plan,
      onOpen: (ctx) => ctx.send(packets[0].bytes, "CONNECT"),
      onMessage: (d, ctx) => {
        if (typeof d === "string") return void ctx.log("error", "text frame received (MQTT uses binary frames)");
        const joined = new Uint8Array(buf.length + d.length);
        joined.set(buf, 0);
        joined.set(d, buf.length);
        buf = joined;
        for (;;) {
          if (!buf.length) break;
          let p;
          try {
            p = decodeMqtt(buf);
          } catch (e) {
            if (/truncated/.test((e as Error).message) && buf.length < 100000) break;
            ctx.log("error", `bad packet: ${(e as Error).message}`);
            buf = new Uint8Array(0);
            break;
          }
          buf = buf.subarray(p.length);
          const f = p.fields;
          let line = `${p.type} ${JSON.stringify(f)}`;
          if (p.type === "CONNACK") {
            line = `CONNACK ${CONNACK_CODES[Number(f.returnCode)] ?? f.returnCode}`;
            if (f.returnCode !== 0) {
              ctx.log("info", line);
              return true;
            }
            stage = 1;
            for (const pk of packets.slice(1, -1)) ctx.send(pk.bytes, pk.name);
            if (!cfg.subscribe.length && !cfg.publish) return true;
          } else if (p.type === "SUBACK") {
            line = `SUBACK ${(f.returnCodes as string[]).join(", ")}`;
            if (!cfg.publish && stage === 1 && !cfg.subscribe.length) return true;
          } else if (p.type === "PUBACK") {
            line = `PUBACK id=${f.packetId}`;
            ctx.log("info", line);
            if (cfg.publish && !cfg.subscribe.length) return true;
          } else if (p.type === "PUBLISH") {
            line = `PUBLISH ${String(f.topic)} qos=${f.qos}${f.retain ? " retain" : ""}: ${f.payloadText ?? "0x" + String(f.payloadHex)}`;
            if (Number(f.qos) === 1) ctx.send(encodePuback(Number(f.packetId)), "PUBACK");
          }
          ctx.log("info", line);
          seen.push(line);
        }
      },
      afterLog: (log) => extraAfter?.(log.events.map((e) => e.data)) ?? [],
    },
    title,
  );
  return res;
}

const mqttSamplesPub = { url: "wss://broker.example.com:8084/mqtt", dryRun: true };

export const MQTT_TOOLS: ApiToolMap = {
  "mqtt-client": defineTool({
    nameKh: "កម្មវិធីភ្ញៀវ MQTT",
    desc: [
      "Connect to an MQTT 3.1.1 broker over WebSocket, subscribe to filters, optionally publish one message and log the broker's CONNACK, SUBACK, PUBACK and incoming PUBLISH packets.",
      "ភ្ជាប់ទៅ MQTT 3.1.1 broker តាម WebSocket subscribe តម្រង publish សារមួយជាជម្រើស ហើយកត់ត្រាកញ្ចប់ CONNACK, SUBACK, PUBACK និង PUBLISH ចូលពី broker។",
    ],
    use: [
      "Use it to check a broker's WebSocket listener, credentials and topic ACLs; the packets come from a local MQTT encoder and the mosquitto_pub/sub equivalents are printed.",
      "ប្រើដើម្បីពិនិត្យ listener WebSocket របស់ broker credentials និង ACL ប្រធានបទ កញ្ចប់មកពីអ៊ិនកូដ MQTT ក្នុងម៉ាស៊ីន ហើយបោះពុម្ពពាក្យបញ្ជា mosquitto_pub/sub ស្មើគ្នា។",
    ],
    ...ws,
    limits: [
      "MQTT 3.1.1 over WebSocket only (QoS 0 and 1; QoS 2, MQTT 5 and native TCP/TLS are not available from a browser). Needs a broker WebSocket listener (for example EMQX 8083/8084, Mosquitto 9001).",
      "មានតែ MQTT 3.1.1 តាម WebSocket (QoS 0 និង 1; QoS 2, MQTT 5 និង TCP/TLS ដើមមិនមានពីកម្មវិធីរុករកទេ)។ ត្រូវការ listener WebSocket របស់ broker (ឧទាហរណ៍ EMQX 8083/8084, Mosquitto 9001)។",
    ],
    options: [
      bodyBox("Payload to publish (leave empty to only subscribe).", "payload ដែលត្រូវ publish (ទុកទទេដើម្បីតែ subscribe)។"),
      ...mqttBase,
      textOpt("subscribe", "", [
        "Topic filters to subscribe to, comma separated (+ and # wildcards).",
        "តម្រងប្រធានបទដែលត្រូវ subscribe ញែកដោយក្បៀស (wildcard + និង #)។",
      ]),
      textOpt("topic", "", ["Topic to publish to (no wildcards).", "ប្រធានបទដែលត្រូវ publish (គ្មាន wildcard)។"]),
      selectOpt("qos", ["0", "1"], "0", ["QoS for subscribe and publish (0 or 1).", "QoS សម្រាប់ subscribe និង publish (0 ឬ 1)។"]),
      boolOpt("retain", false, ["Publish with the retain flag.", "publish ជាមួយ flag retain។"]),
    ],
    samples: [
      { options: { ...mqttSamplesPub, subscribe: "sensors/+/temp" } },
      {
        input: '{"on":true}',
        options: {
          url: "wss://broker.example.com:8084/mqtt",
          username: "device1",
          password: "s3cret-pass",
          topic: "home/lamp/set",
          subscribe: "home/lamp/#",
          qos: "1",
          retain: true,
          dryRun: true,
        },
      },
    ],
    related: ["mqtt-publish-tester", "mqtt-subscription-tester", "real-time-api-message-inspector"],
    run: fromBoth(async (text, o) => {
      const c = wsCommon(o);
      const qos = Number(o.choice("qos", ["0", "1"], "0")) as 0 | 1;
      const subs = (o.str("subscribe", "", false, null, 2000) ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20);
      const topic = o.str("topic", "", false, null, 2000) ?? "";
      if (topic) {
        const e = validateTopicName(topic);
        if (e) fail("INVALID_TOPIC", ["Invalid topic: {d}.", "ប្រធានបទមិនត្រឹមត្រូវ៖ {d}។"], { d: e });
      }
      for (const f of subs) {
        const e = validateTopicFilter(f);
        if (e) fail("INVALID_TOPIC", ["Invalid topic filter {f}: {d}.", "តម្រងប្រធានបទ {f} មិនត្រឹមត្រូវ៖ {d}។"], { f, d: e });
      }
      if (!subs.length && !topic)
        fail("MISSING_OPTION", [
          "Give a topic filter to subscribe to and/or a topic to publish to.",
          "សូមផ្តល់តម្រងប្រធានបទសម្រាប់ subscribe និង/ឬប្រធានបទសម្រាប់ publish។",
        ]);
      const cfg: MqttCfg = {
        ...mqttCfg(o),
        subscribe: subs.map((filter) => ({ filter, qos })),
        ...(topic ? { publish: { topic, payload: utf8Bytes(text), qos, retain: o.bool("retain", false) } } : {}),
      };
      return runMqtt(c, cfg, "MQTT client");
    }),
  }),

  "mqtt-publish-tester": defineTool({
    nameKh: "ឧបករណ៍សាកល្បង MQTT Publish",
    desc: [
      "Validate a topic name, build the exact CONNECT and PUBLISH packets (hex, QoS 0/1, retain) and optionally publish through a broker's WebSocket listener, waiting for the PUBACK.",
      "ផ្ទៀងផ្ទាត់ឈ្មោះប្រធានបទ បង្កើតកញ្ចប់ CONNECT និង PUBLISH ពិតប្រាកដ (hex, QoS 0/1, retain) ហើយ publish តាម listener WebSocket របស់ broker ជាជម្រើស ដោយរង់ចាំ PUBACK។",
    ],
    use: [
      "Use it to prove that a payload is accepted for a topic with a given QoS, or to get the raw bytes to feed another client.",
      "ប្រើដើម្បីបញ្ជាក់ថា payload ត្រូវបានទទួលសម្រាប់ប្រធានបទជាមួយ QoS ដែលបានផ្តល់ ឬយក byte ដើមទៅបញ្ចូល client ផ្សេង។",
    ],
    ...ws,
    options: [
      bodyBox("The payload (UTF-8 text) to publish.", "payload (អត្ថបទ UTF-8) ដែលត្រូវ publish។"),
      ...mqttBase.filter((x) => !["listenMs", "maxEvents"].includes(x.name)),
      {
        ...textOpt("topic", "", ["Topic name to publish to (no + or # wildcards).", "ឈ្មោះប្រធានបទដែលត្រូវ publish (គ្មាន wildcard + ឬ #)។"]),
        required: true,
      },
      selectOpt("qos", ["0", "1"], "1", ["QoS 0 (fire and forget) or 1 (acknowledged).", "QoS 0 (ផ្ញើហើយភ្លេច) ឬ 1 (មានការបញ្ជាក់)។"]),
      boolOpt("retain", false, ["Publish with the retain flag.", "publish ជាមួយ flag retain។"]),
    ],
    samples: [
      { input: "21.5", options: { ...mqttSamplesPub, topic: "sensors/kitchen/temp", qos: "0" } },
      {
        input: '{"on":true}',
        options: {
          url: "wss://broker.example.com:8084/mqtt",
          username: "u",
          password: "p-secret",
          topic: "home/lamp/set",
          qos: "1",
          retain: true,
          dryRun: true,
        },
      },
    ],
    related: ["mqtt-client", "mqtt-subscription-tester"],
    run: fromBoth(async (text, o) => {
      const c = wsCommon(o);
      const topic = o.str("topic", "", true, null, 2000) ?? "";
      const e = validateTopicName(topic);
      if (e) fail("INVALID_TOPIC", ["Invalid topic: {d}.", "ប្រធានបទមិនត្រឹមត្រូវ៖ {d}។"], { d: e });
      const qos = Number(o.choice("qos", ["0", "1"], "1")) as 0 | 1;
      const cfg: MqttCfg = {
        ...mqttCfg(o),
        subscribe: [],
        publish: { topic, payload: utf8Bytes(text), qos, retain: o.bool("retain", false) },
      };
      const pk = encodePublish({ ...cfg.publish!, packetId: qos ? 2 : undefined });
      const dec = decodeMqtt(pk);
      return runMqtt(
        { ...c, listenMs: Math.min(c.listenMs, 5000) },
        cfg,
        `MQTT publish tester\n\nPUBLISH packet: ${toHex(pk)}\nDecoded back: ${JSON.stringify(dec.fields)}`,
      );
    }),
  }),

  "mqtt-subscription-tester": defineTool({
    nameKh: "ឧបករណ៍សាកល្បង MQTT Subscription",
    desc: [
      "Validate topic filters (+ and # rules), test which sample topics each filter matches (including the $SYS rule) and optionally subscribe through a broker to see the SUBACK return codes.",
      "ផ្ទៀងផ្ទាត់តម្រងប្រធានបទ (ច្បាប់ + និង #) សាកល្បងប្រធានបទគំរូដែលតម្រងនីមួយៗត្រូវគ្នា (រួមទាំងច្បាប់ $SYS) ហើយ subscribe តាម broker ជាជម្រើស ដើម្បីមើលកូដ SUBACK។",
    ],
    use: [
      "Use it to debug wildcards (why sensors/+/temp does not match sensors/a/b/temp) and to see whether the broker grants or refuses a subscription.",
      "ប្រើដើម្បីបំបាត់កំហុស wildcard (ហេតុអ្វី sensors/+/temp មិនត្រូវនឹង sensors/a/b/temp) និងមើលថា broker ផ្តល់ ឬបដិសេធការ subscribe។",
    ],
    ...ws,
    options: [
      {
        ...inputOpt,
        required: false,
        default: "",
        desc: ["Sample topic names to test against the filters, one per line.", "ឈ្មោះប្រធានបទគំរូសម្រាប់សាកល្បងជាមួយតម្រង មួយបន្ទាត់ក្នុងមួយ។"],
      },
      ...mqttBase,
      { ...textOpt("filters", "", ["Topic filters, comma separated.", "តម្រងប្រធានបទ ញែកដោយក្បៀស។"]), required: true },
      selectOpt("qos", ["0", "1"], "0", ["Requested QoS (0 or 1).", "QoS ដែលស្នើ (0 ឬ 1)។"]),
    ],
    samples: [
      {
        input: "sensors/kitchen/temp\nsensors/a/b/temp\n$SYS/broker/uptime",
        options: { ...mqttSamplesPub, filters: "sensors/+/temp, sensors/#, #" },
      },
      { options: { url: "ws://localhost:9001", filters: "home/+/status, a/#/b, sport+", dryRun: true } },
    ],
    related: ["mqtt-client", "mqtt-publish-tester"],
    run: fromBoth(async (text, o) => {
      const c = wsCommon(o);
      const filters = (o.str("filters", "", true, null, 5000) ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 30);
      const topics = text
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 200);
      const lines = ["MQTT subscription tester", "", "== Filter validation =="];
      const valid: string[] = [];
      for (const f of filters) {
        const e = validateTopicFilter(f);
        lines.push(`${e ? "INVALID" : "valid  "}  ${f}${e ? `  -> ${e}` : ""}`);
        if (!e) valid.push(f);
      }
      if (topics.length) {
        lines.push("", "== Matching ==");
        for (const f of valid) lines.push(`${f}: ${topics.filter((t) => topicMatches(f, t)).join(", ") || "(no sample topic matches)"}`);
        lines.push(
          "Rules: + matches exactly one level, # matches the rest (including the parent level) and must be last; filters starting with a wildcard never match topics starting with $.",
        );
      }
      if (!valid.length) return out(lines.join("\n") + "\n\nNo valid filter: nothing to subscribe.\n", "mqtt-subscription.txt");
      const qos = Number(o.choice("qos", ["0", "1"], "0")) as 0 | 1;
      const cfg: MqttCfg = { ...mqttCfg(o), subscribe: valid.map((filter) => ({ filter, qos })) };
      const net = await runMqtt(c, cfg, lines.join("\n"));
      return net;
    }),
  }),
};

export const REALTIME_TOOLS_2: ApiToolMap = { ...SOCKETIO_TOOLS, ...STOMP_TOOLS, ...MQTT_TOOLS };
