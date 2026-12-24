/* Real-time wire codecs implemented locally: Engine.IO v4 / Socket.IO v5, STOMP 1.2, MQTT 3.1.1 and the WHATWG Server-Sent Events parser.
 * Pure functions only: nothing here opens a connection. Every decoder treats its input as hostile (caps, bounds checks, no recursion). */

export const MAX_FRAME_BYTES = 1_000_000;
const enc = new TextEncoder();
const strictUtf8 = new TextDecoder("utf-8", { fatal: true });

export const toHex = (b: Uint8Array, sep = " "): string =>
  Array.from(b, (x) => x.toString(16).padStart(2, "0"))
    .join(sep)
    .toUpperCase();
export function fromHex(text: string): Uint8Array {
  const clean = text.replace(/0x/gi, "").replace(/[\s,:_-]+/g, "");
  if (!/^[0-9a-fA-F]*$/.test(clean) || clean.length % 2) throw new Error("hex text must contain whole bytes (0-9, a-f)");
  if (clean.length / 2 > MAX_FRAME_BYTES) throw new Error("too many bytes");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}
export const utf8Bytes = (s: string): Uint8Array => enc.encode(s);

/* ------------------------------------------------------------------ Engine.IO v4 / Socket.IO v5 */

export const EIO_TYPES = ["open", "close", "ping", "pong", "message", "upgrade", "noop"] as const;
export const SIO_TYPES = ["CONNECT", "DISCONNECT", "EVENT", "ACK", "CONNECT_ERROR", "BINARY_EVENT", "BINARY_ACK"] as const;

export interface SioPacket {
  type: number;
  nsp: string;
  id?: number;
  data?: unknown;
  attachments?: number;
}

/** Socket.IO packet text (without the leading Engine.IO message type "4"). */
export function encodeSio(p: SioPacket): string {
  if (!Number.isInteger(p.type) || p.type < 0 || p.type > 6) throw new Error("Socket.IO packet type must be 0..6");
  if (p.nsp && !p.nsp.startsWith("/")) throw new Error("namespace must start with /");
  if (p.nsp.includes(",")) throw new Error("namespace must not contain a comma");
  if (p.type === 2 || p.type === 5) {
    if (!Array.isArray(p.data) || typeof p.data[0] !== "string" || !p.data[0])
      throw new Error("an EVENT needs an array whose first item is the event name");
  }
  let s = String(p.type);
  if ((p.type === 5 || p.type === 6) && p.attachments) s += `${p.attachments}-`;
  if (p.nsp && p.nsp !== "/") s += `${p.nsp},`;
  if (p.id !== undefined) {
    if (!Number.isInteger(p.id) || p.id < 0) throw new Error("ack id must be a non-negative integer");
    s += String(p.id);
  }
  if (p.data !== undefined) s += JSON.stringify(p.data);
  return s;
}

export function decodeSio(text: string): SioPacket {
  if (!/^[0-6]/.test(text)) throw new Error("Socket.IO packet must start with a type digit 0-6");
  const type = Number(text[0]);
  let i = 1;
  const p: SioPacket = { type, nsp: "/" };
  if (type === 5 || type === 6) {
    const m = /^(\d{1,4})-/.exec(text.slice(i));
    if (!m) throw new Error("binary packet needs <attachments>-");
    p.attachments = Number(m[1]);
    i += m[0].length;
  }
  if (text[i] === "/") {
    const end = text.indexOf(",", i);
    p.nsp = end === -1 ? text.slice(i) : text.slice(i, end);
    i = end === -1 ? text.length : end + 1;
  }
  const idm = /^\d{1,15}/.exec(text.slice(i));
  if (idm && (type === 2 || type === 3 || type === 5 || type === 6)) {
    p.id = Number(idm[0]);
    i += idm[0].length;
  }
  const rest = text.slice(i);
  if (rest) {
    try {
      p.data = JSON.parse(rest);
    } catch {
      throw new Error("the packet payload is not valid JSON");
    }
  }
  if ((type === 2 || type === 5) && !(Array.isArray(p.data) && typeof p.data[0] === "string"))
    throw new Error('an EVENT payload must be ["event", ...args]');
  if ((type === 3 || type === 6) && !Array.isArray(p.data)) throw new Error("an ACK payload must be an array");
  if (type === 3 || type === 6) if (p.id === undefined) throw new Error("an ACK needs the ack id");
  return p;
}

export interface EioPacket {
  type: number;
  typeName: string;
  data: string;
  sio?: SioPacket;
  open?: { sid?: string; upgrades?: unknown; pingInterval?: number; pingTimeout?: number; maxPayload?: number };
}

/** Engine.IO v4 packet as it arrives in one WebSocket text frame. */
export function decodeEio(frame: string): EioPacket {
  if (!/^[0-6]/.test(frame)) throw new Error("Engine.IO packet must start with a type digit 0-6");
  const type = Number(frame[0]);
  const data = frame.slice(1);
  const p: EioPacket = { type, typeName: EIO_TYPES[type], data };
  if (type === 0) {
    try {
      p.open = JSON.parse(data) as EioPacket["open"];
    } catch {
      throw new Error("the Engine.IO open packet must be JSON ({sid, upgrades, pingInterval, pingTimeout})");
    }
  }
  if (type === 4) p.sio = decodeSio(data);
  return p;
}
export const encodeEio = (type: number, data = ""): string => `${type}${data}`;
/** HTTP long-polling bodies carry several packets separated by the record separator U+001E. */
export const splitEioPayload = (payload: string): string[] => payload.split("\u001e").filter((s) => s.length);

/* ------------------------------------------------------------------ STOMP 1.2 */

export interface StompFrame {
  command: string;
  headers: [string, string][];
  body: string;
  bodyBytes: number;
}

const CLIENT_COMMANDS = ["SEND", "SUBSCRIBE", "UNSUBSCRIBE", "BEGIN", "COMMIT", "ABORT", "ACK", "NACK", "DISCONNECT", "CONNECT", "STOMP"];
const SERVER_COMMANDS = ["CONNECTED", "MESSAGE", "RECEIPT", "ERROR"];
export const STOMP_COMMANDS = [...CLIENT_COMMANDS, ...SERVER_COMMANDS];
const REQUIRED_HEADERS: Record<string, string[]> = {
  CONNECT: ["accept-version", "host"],
  STOMP: ["accept-version", "host"],
  CONNECTED: ["version"],
  SEND: ["destination"],
  SUBSCRIBE: ["destination", "id"],
  UNSUBSCRIBE: ["id"],
  ACK: ["id"],
  NACK: ["id"],
  BEGIN: ["transaction"],
  COMMIT: ["transaction"],
  ABORT: ["transaction"],
  MESSAGE: ["destination", "message-id", "subscription"],
  RECEIPT: ["receipt-id"],
};

export function stompEscape(v: string): string {
  return v.replace(/[\\\r\n:]/g, (c) => (c === "\\" ? "\\\\" : c === "\r" ? "\\r" : c === "\n" ? "\\n" : "\\c"));
}
export function stompUnescape(v: string): string {
  return v.replace(/\\(.?)/gs, (_m, c: string) => {
    if (c === "\\") return "\\";
    if (c === "r") return "\r";
    if (c === "n") return "\n";
    if (c === "c") return ":";
    throw new Error(`undefined header escape "\\${c}" (STOMP 1.2 allows only \\r \\n \\c \\\\)`);
  });
}

/** Encodes one frame. CONNECT/STOMP/CONNECTED headers are never escaped (spec: for backward compatibility). Adds content-length for a non-empty body unless one is given. */
export function encodeStomp(
  f: { command: string; headers: [string, string][]; body?: string },
  o: { contentLength?: boolean } = {},
): Uint8Array {
  const command = f.command.toUpperCase();
  if (!STOMP_COMMANDS.includes(command)) throw new Error(`unknown STOMP command ${f.command}`);
  const body = utf8Bytes(f.body ?? "");
  if (body.length > MAX_FRAME_BYTES) throw new Error("body too large");
  const headers = [...f.headers];
  const noEscape = ["CONNECT", "STOMP", "CONNECTED"].includes(command);
  const hasCl = headers.some(([k]) => k.toLowerCase() === "content-length");
  if (!hasCl && body.length && o.contentLength !== false) headers.push(["content-length", String(body.length)]);
  let head = command + "\n";
  for (const [k, v] of headers) {
    if (!k) throw new Error("empty header name");
    if (k.includes("\u0000") || v.includes("\u0000")) throw new Error("NUL is not allowed in headers");
    if (noEscape && /[\r\n:]/.test(k + v)) throw new Error(`${command} headers cannot contain CR, LF or colon (they are not escaped)`);
    head += `${noEscape ? k : stompEscape(k)}:${noEscape ? v : stompEscape(v)}\n`;
  }
  head += "\n";
  const h = utf8Bytes(head);
  if (!hasCl && !headers.some(([k]) => k === "content-length") && body.includes(0))
    throw new Error("a body containing NUL needs content-length");
  const out = new Uint8Array(h.length + body.length + 1);
  out.set(h, 0);
  out.set(body, h.length);
  return out;
}

export interface StompDecoded {
  frames: StompFrame[];
  heartbeats: number;
  errors: string[];
  /** Bytes after the last complete frame (an incomplete frame). */
  remainder: number;
}

/** Decodes a stream of frames (a WebSocket text message may carry one, a pasted log many). */
export function decodeStomp(input: Uint8Array): StompDecoded {
  const res: StompDecoded = { frames: [], heartbeats: 0, errors: [], remainder: 0 };
  const dec = new TextDecoder("utf-8", { fatal: false });
  let i = 0;
  const n = input.length;
  while (i < n && res.frames.length < 500) {
    while (i < n && (input[i] === 10 || input[i] === 13)) {
      if (input[i] === 10) res.heartbeats++;
      i++;
    }
    if (i >= n) break;
    const start = i;
    // head ends at the first empty line
    let j = i;
    let headEnd = -1;
    while (j < n) {
      if (input[j] === 10 && (input[j + 1] === 10 || (input[j + 1] === 13 && input[j + 2] === 10))) {
        headEnd = j + (input[j + 1] === 10 ? 2 : 3);
        break;
      }
      if (input[j] === 0) break;
      j++;
    }
    if (headEnd === -1) {
      if (j < n && input[j] === 0) res.errors.push(`frame at byte ${start}: NUL before the blank line that ends the headers`);
      res.remainder = n - start;
      break;
    }
    const lines = dec.decode(input.subarray(i, headEnd)).split(/\r?\n/);
    lines.pop();
    lines.pop();
    const command = lines.shift() ?? "";
    const headers: [string, string][] = [];
    const noEscape = ["CONNECT", "STOMP", "CONNECTED"].includes(command);
    let bad = false;
    if (!STOMP_COMMANDS.includes(command)) res.errors.push(`frame at byte ${start}: unknown command "${command.slice(0, 30)}"`);
    for (const line of lines) {
      const c = line.indexOf(":");
      if (c < 0) {
        res.errors.push(`frame at byte ${start}: header line without colon: "${line.slice(0, 30)}"`);
        bad = true;
        continue;
      }
      try {
        headers.push(
          noEscape ? [line.slice(0, c), line.slice(c + 1)] : [stompUnescape(line.slice(0, c)), stompUnescape(line.slice(c + 1))],
        );
      } catch (e) {
        res.errors.push(`frame at byte ${start}: ${(e as Error).message}`);
        bad = true;
      }
    }
    const clRaw = headers.find(([k]) => k === "content-length")?.[1];
    let bodyEnd: number;
    if (clRaw !== undefined && /^\d+$/.test(clRaw) && Number(clRaw) <= MAX_FRAME_BYTES) {
      bodyEnd = headEnd + Number(clRaw);
      if (bodyEnd >= n) {
        res.remainder = n - start;
        break;
      }
      if (input[bodyEnd] !== 0) {
        res.errors.push(`frame at byte ${start}: content-length ${clRaw} is not followed by the NUL terminator`);
        bad = true;
        const z = input.indexOf(0, headEnd);
        if (z < 0) {
          res.remainder = n - start;
          break;
        }
        bodyEnd = z;
      }
    } else {
      if (clRaw !== undefined)
        res.errors.push(`frame at byte ${start}: invalid content-length "${clRaw.slice(0, 20)}", reading to the first NUL instead`);
      const z = input.indexOf(0, headEnd);
      if (z < 0) {
        res.remainder = n - start;
        break;
      }
      bodyEnd = z;
    }
    const body = input.subarray(headEnd, bodyEnd);
    if (!bad || command) res.frames.push({ command, headers, body: dec.decode(body), bodyBytes: body.length });
    i = bodyEnd + 1;
  }
  return res;
}

export function validateStompFrame(f: StompFrame): string[] {
  const issues: string[] = [];
  const names = new Set(f.headers.map(([k]) => k));
  for (const r of REQUIRED_HEADERS[f.command] ?? []) if (!names.has(r)) issues.push(`${f.command} requires the "${r}" header`);
  const seen = new Set<string>();
  for (const [k] of f.headers) {
    if (seen.has(k)) issues.push(`repeated header "${k}": only the first value counts (STOMP 1.2 section Repeated Header Entries)`);
    seen.add(k);
  }
  if (
    [
      "CONNECT",
      "STOMP",
      "SUBSCRIBE",
      "UNSUBSCRIBE",
      "BEGIN",
      "COMMIT",
      "ABORT",
      "DISCONNECT",
      "ACK",
      "NACK",
      "CONNECTED",
      "RECEIPT",
    ].includes(f.command) &&
    f.bodyBytes
  )
    issues.push(`${f.command} must not have a body`);
  const cl = f.headers.find(([k]) => k === "content-length")?.[1];
  if (cl !== undefined && Number(cl) !== f.bodyBytes) issues.push(`content-length ${cl} does not match the body (${f.bodyBytes} bytes)`);
  const ack = f.headers.find(([k]) => k === "ack")?.[1];
  if (f.command === "SUBSCRIBE" && ack !== undefined && !["auto", "client", "client-individual"].includes(ack))
    issues.push(`ack must be auto, client or client-individual (got "${ack}")`);
  if (f.command === "SEND" && !f.headers.some(([k]) => k === "content-type") && f.bodyBytes)
    issues.push("SEND with a body should have a content-type header (recommended)");
  return issues;
}

/* ------------------------------------------------------------------ MQTT 3.1.1 */

export const MQTT_TYPES = [
  "",
  "CONNECT",
  "CONNACK",
  "PUBLISH",
  "PUBACK",
  "PUBREC",
  "PUBREL",
  "PUBCOMP",
  "SUBSCRIBE",
  "SUBACK",
  "UNSUBSCRIBE",
  "UNSUBACK",
  "PINGREQ",
  "PINGRESP",
  "DISCONNECT",
  "",
] as const;
export const CONNACK_CODES = [
  "Connection Accepted",
  "unacceptable protocol version",
  "identifier rejected",
  "server unavailable",
  "bad user name or password",
  "not authorized",
];

export function encodeRemainingLength(n: number): number[] {
  if (!Number.isInteger(n) || n < 0 || n > 268_435_455) throw new Error("remaining length must be 0..268435455");
  const out: number[] = [];
  do {
    let b = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) b |= 0x80;
    out.push(b);
  } while (n > 0);
  return out;
}
export function decodeRemainingLength(b: Uint8Array, at: number): { value: number; bytes: number } {
  let mult = 1;
  let value = 0;
  for (let k = 0; k < 4; k++) {
    if (at + k >= b.length) throw new Error("truncated remaining length");
    const d = b[at + k];
    value += (d & 127) * mult;
    if (!(d & 128)) return { value, bytes: k + 1 };
    mult *= 128;
  }
  throw new Error("malformed remaining length (continuation bit on the 4th byte)");
}

export function mqttString(s: string): number[] {
  const u = utf8Bytes(s);
  if (u.length > 65535) throw new Error("string longer than 65535 bytes");
  if (s.includes("\u0000")) throw new Error("U+0000 is not allowed in an MQTT UTF-8 string");
  return [u.length >> 8, u.length & 255, ...u];
}

function frame(first: number, body: number[] | Uint8Array): Uint8Array {
  const rl = encodeRemainingLength(body.length);
  const out = new Uint8Array(1 + rl.length + body.length);
  out[0] = first;
  out.set(rl, 1);
  out.set(body, 1 + rl.length);
  return out;
}

export interface MqttConnect {
  clientId: string;
  keepAlive?: number;
  cleanSession?: boolean;
  username?: string;
  password?: string;
  will?: { topic: string; payload: Uint8Array; qos: 0 | 1 | 2; retain: boolean };
}
export function encodeConnect(c: MqttConnect): Uint8Array {
  let flags = 0;
  if (c.cleanSession !== false) flags |= 0x02;
  if (c.will) flags |= 0x04 | (c.will.qos << 3) | (c.will.retain ? 0x20 : 0);
  if (c.password !== undefined && c.username === undefined) throw new Error("MQTT 3.1.1 cannot send a password without a user name");
  if (c.username !== undefined) flags |= 0x80;
  if (c.password !== undefined) flags |= 0x40;
  const ka = c.keepAlive ?? 60;
  if (!Number.isInteger(ka) || ka < 0 || ka > 65535) throw new Error("keep alive must be 0..65535 seconds");
  const body: number[] = [0, 4, 0x4d, 0x51, 0x54, 0x54, 4, flags, ka >> 8, ka & 255, ...mqttString(c.clientId)];
  if (c.will) {
    body.push(...mqttString(c.will.topic), c.will.payload.length >> 8, c.will.payload.length & 255, ...c.will.payload);
  }
  if (c.username !== undefined) body.push(...mqttString(c.username));
  if (c.password !== undefined) {
    const p = utf8Bytes(c.password);
    body.push(p.length >> 8, p.length & 255, ...p);
  }
  return frame(0x10, body);
}
export function encodePublish(p: {
  topic: string;
  payload: Uint8Array;
  qos: 0 | 1 | 2;
  retain?: boolean;
  dup?: boolean;
  packetId?: number;
}): Uint8Array {
  const err = validateTopicName(p.topic);
  if (err) throw new Error(err);
  if (p.qos > 0 && (!p.packetId || p.packetId > 65535)) throw new Error("QoS 1/2 needs a packet identifier 1..65535");
  const body: number[] = [...mqttString(p.topic)];
  if (p.qos > 0) body.push(p.packetId! >> 8, p.packetId! & 255);
  const first = 0x30 | (p.dup ? 8 : 0) | (p.qos << 1) | (p.retain ? 1 : 0);
  return frame(first, new Uint8Array([...body, ...p.payload]));
}
export function encodeSubscribe(packetId: number, filters: { filter: string; qos: 0 | 1 | 2 }[]): Uint8Array {
  if (!filters.length) throw new Error("SUBSCRIBE needs at least one topic filter");
  const body: number[] = [packetId >> 8, packetId & 255];
  for (const f of filters) {
    const e = validateTopicFilter(f.filter);
    if (e) throw new Error(`${f.filter}: ${e}`);
    body.push(...mqttString(f.filter), f.qos);
  }
  return frame(0x82, body);
}
export function encodeUnsubscribe(packetId: number, filters: string[]): Uint8Array {
  const body: number[] = [packetId >> 8, packetId & 255];
  for (const f of filters) {
    const e = validateTopicFilter(f);
    if (e) throw new Error(`${f}: ${e}`);
    body.push(...mqttString(f));
  }
  return frame(0xa2, body);
}
export const encodePuback = (id: number): Uint8Array => frame(0x40, [id >> 8, id & 255]);
export const encodePingreq = (): Uint8Array => new Uint8Array([0xc0, 0]);
export const encodeDisconnect = (): Uint8Array => new Uint8Array([0xe0, 0]);

export interface MqttPacket {
  type: string;
  flags: number;
  length: number;
  fields: Record<string, unknown>;
}

/** Decodes the first packet in `b` from offset 0; `length` is the total bytes consumed. */
export function decodeMqtt(b: Uint8Array): MqttPacket {
  if (b.length < 2) throw new Error("truncated packet (needs at least 2 bytes)");
  const t = b[0] >> 4;
  const flags = b[0] & 15;
  const type = MQTT_TYPES[t];
  if (!type) throw new Error(`reserved packet type ${t}`);
  const rl = decodeRemainingLength(b, 1);
  if (rl.value > MAX_FRAME_BYTES) throw new Error(`remaining length ${rl.value} exceeds the safe cap of ${MAX_FRAME_BYTES}`);
  const start = 1 + rl.bytes;
  if (start + rl.value > b.length)
    throw new Error(`truncated packet: remaining length ${rl.value} but only ${b.length - start} bytes follow`);
  const body = b.subarray(start, start + rl.value);
  const pkt: MqttPacket = { type, flags, length: start + rl.value, fields: {} };
  const exactFlags: Record<string, number> = {
    CONNECT: 0,
    CONNACK: 0,
    PUBACK: 0,
    PUBREC: 0,
    PUBREL: 2,
    PUBCOMP: 0,
    SUBSCRIBE: 2,
    SUBACK: 0,
    UNSUBSCRIBE: 2,
    UNSUBACK: 0,
    PINGREQ: 0,
    PINGRESP: 0,
    DISCONNECT: 0,
  };
  if (type in exactFlags && flags !== exactFlags[type])
    throw new Error(
      `${type} fixed-header flags must be ${exactFlags[type].toString(2).padStart(4, "0")} (got ${flags.toString(2).padStart(4, "0")})`,
    );
  let p = 0;
  const u16 = (): number => {
    if (p + 2 > body.length) throw new Error(`${type}: truncated field`);
    const v = (body[p] << 8) | body[p + 1];
    p += 2;
    return v;
  };
  const str = (): string => {
    const n = u16();
    if (p + n > body.length) throw new Error(`${type}: string length ${n} runs past the packet`);
    let s: string;
    try {
      s = strictUtf8.decode(body.subarray(p, p + n));
    } catch {
      throw new Error(`${type}: string is not valid UTF-8`);
    }
    if (s.includes("\u0000")) throw new Error(`${type}: string contains U+0000`);
    p += n;
    return s;
  };
  switch (type) {
    case "CONNECT": {
      const name = str();
      const level = body[p++];
      const cf = body[p++];
      if (level === undefined || cf === undefined) throw new Error("CONNECT: truncated");
      const keepAlive = u16();
      const f: Record<string, unknown> = { protocolName: name, protocolLevel: level, cleanSession: !!(cf & 2), keepAlive };
      if (name !== "MQTT") throw new Error(`CONNECT: protocol name must be "MQTT" (got "${name}")`);
      if (cf & 1) throw new Error("CONNECT: reserved flag bit 0 must be 0");
      f.clientId = str();
      if (cf & 4) {
        f.willTopic = str();
        const n = u16();
        f.willPayloadHex = toHex(body.subarray(p, p + n));
        p += n;
        f.willQos = (cf >> 3) & 3;
        f.willRetain = !!(cf & 0x20);
      }
      if (cf & 0x80) f.username = str();
      if (cf & 0x40) {
        const n = u16();
        f.passwordBytes = n;
        p += n;
      }
      pkt.fields = f;
      break;
    }
    case "CONNACK":
      if (body.length !== 2) throw new Error("CONNACK must have a 2-byte variable header");
      pkt.fields = { sessionPresent: !!(body[0] & 1), returnCode: body[1], meaning: CONNACK_CODES[body[1]] ?? "reserved" };
      break;
    case "PUBLISH": {
      const qos = (flags >> 1) & 3;
      if (qos === 3) throw new Error("PUBLISH: QoS 3 is invalid");
      const topic = str();
      const f: Record<string, unknown> = { dup: !!(flags & 8), qos, retain: !!(flags & 1), topic };
      if (qos > 0) f.packetId = u16();
      const payload = body.subarray(p);
      f.payloadBytes = payload.length;
      f.payloadHex = toHex(payload.subarray(0, 64));
      try {
        f.payloadText = strictUtf8.decode(payload);
      } catch {
        /* binary payload */
      }
      pkt.fields = f;
      break;
    }
    case "PUBACK":
    case "PUBREC":
    case "PUBREL":
    case "PUBCOMP":
    case "UNSUBACK":
      if (body.length !== 2) throw new Error(`${type} must carry exactly the 2-byte packet identifier`);
      pkt.fields = { packetId: u16() };
      break;
    case "SUBSCRIBE": {
      const f: Record<string, unknown> = { packetId: u16() };
      const filters: { filter: string; qos: number }[] = [];
      while (p < body.length) {
        const filter = str();
        const qos = body[p++];
        if (qos === undefined || qos > 2) throw new Error("SUBSCRIBE: requested QoS must be 0, 1 or 2");
        filters.push({ filter, qos });
      }
      if (!filters.length) throw new Error("SUBSCRIBE must contain at least one topic filter");
      f.filters = filters;
      pkt.fields = f;
      break;
    }
    case "SUBACK": {
      const id = u16();
      const codes = Array.from(body.subarray(p));
      if (!codes.length) throw new Error("SUBACK must contain at least one return code");
      for (const c of codes) if (![0, 1, 2, 0x80].includes(c)) throw new Error(`SUBACK: invalid return code 0x${c.toString(16)}`);
      pkt.fields = { packetId: id, returnCodes: codes.map((c) => (c === 0x80 ? "0x80 failure" : `granted QoS ${c}`)) };
      break;
    }
    case "UNSUBSCRIBE": {
      const f: Record<string, unknown> = { packetId: u16() };
      const filters: string[] = [];
      while (p < body.length) filters.push(str());
      f.filters = filters;
      pkt.fields = f;
      break;
    }
    case "PINGREQ":
    case "PINGRESP":
    case "DISCONNECT":
      if (body.length) throw new Error(`${type} must have remaining length 0`);
      break;
  }
  return pkt;
}

/** Splits a concatenation of packets. */
export function decodeMqttStream(b: Uint8Array): { packets: MqttPacket[]; errors: string[] } {
  const packets: MqttPacket[] = [];
  const errors: string[] = [];
  let off = 0;
  while (off < b.length && packets.length < 500) {
    try {
      const p = decodeMqtt(b.subarray(off));
      packets.push(p);
      off += p.length;
    } catch (e) {
      errors.push(`at byte ${off}: ${(e as Error).message}`);
      break;
    }
  }
  return { packets, errors };
}

export function validateTopicName(t: string): string | null {
  if (!t) return "a topic name must not be empty";
  if (t.includes("\u0000")) return "a topic must not contain U+0000";
  if (utf8Bytes(t).length > 65535) return "a topic must not exceed 65535 bytes";
  if (/[+#]/.test(t)) return "a topic NAME must not contain wildcards (+ or #); wildcards are only valid in filters";
  return null;
}
export function validateTopicFilter(f: string): string | null {
  if (!f) return "a topic filter must contain at least one character";
  if (f.includes("\u0000")) return "a topic filter must not contain U+0000";
  if (utf8Bytes(f).length > 65535) return "a topic filter must not exceed 65535 bytes";
  const levels = f.split("/");
  for (let i = 0; i < levels.length; i++) {
    const l = levels[i];
    if (l.includes("#")) {
      if (l !== "#") return `"#" must occupy a whole level (found "${l}")`;
      if (i !== levels.length - 1) return '"#" must be the last character of the filter';
    }
    if (l.includes("+") && l !== "+") return `"+" must occupy a whole level (found "${l}")`;
  }
  return null;
}
/** Does `filter` match `topic`? `$`-topics are not matched by a filter starting with a wildcard (spec 4.7.2). */
export function topicMatches(filter: string, topic: string): boolean {
  if (validateTopicFilter(filter) || validateTopicName(topic)) return false;
  if (topic.startsWith("$") && (filter.startsWith("#") || filter.startsWith("+"))) return false;
  const f = filter.split("/");
  const t = topic.split("/");
  for (let i = 0; i < f.length; i++) {
    if (f[i] === "#") return true;
    if (i >= t.length) return false;
    if (f[i] !== "+" && f[i] !== t[i]) return false;
  }
  return f.length === t.length;
}

/* ------------------------------------------------------------------ Server-Sent Events (WHATWG HTML section 9.2.6) */

export interface SseEvent {
  event: string;
  data: string;
  id: string;
  retry?: number;
  /** Index (1-based) of the first line of the event. */
  line: number;
}
export interface SseParsed {
  events: SseEvent[];
  comments: string[];
  retry?: number;
  lastEventId: string;
  bom: boolean;
  lineEndings: { crlf: number; lf: number; cr: number };
  warnings: string[];
  /** True when the text ended in the middle of an event (it is discarded, like a browser does). */
  incomplete: boolean;
  unknownFields: string[];
}

export function parseSse(input: string, lastEventId = ""): SseParsed {
  let text = input;
  const bom = text.charCodeAt(0) === 0xfeff;
  if (bom) text = text.slice(1);
  const endings = { crlf: (text.match(/\r\n/g) ?? []).length, lf: 0, cr: 0 };
  endings.lf = (text.replace(/\r\n/g, "").match(/\n/g) ?? []).length;
  endings.cr = (text.replace(/\r\n/g, "").match(/\r/g) ?? []).length;
  const res: SseParsed = {
    events: [],
    comments: [],
    lastEventId,
    bom,
    lineEndings: endings,
    warnings: [],
    incomplete: false,
    unknownFields: [],
  };
  const lines = text.split(/\r\n|\n|\r/);
  const endsClean = /(\r\n|\n|\r)$/.test(text) || text === "";
  if (endsClean) lines.pop();
  let data: string[] = [];
  let evType = "";
  let id = lastEventId;
  let dirty = false;
  let first = 0;
  let evRetry: number | undefined;
  lines.forEach((line, idx) => {
    if (res.events.length >= 5000) return;
    if (line === "") {
      if (data.length) {
        res.events.push({
          event: evType || "message",
          data: data.join("\n"),
          id,
          ...(evRetry !== undefined ? { retry: evRetry } : {}),
          line: first,
        });
        res.lastEventId = id;
      } else if (dirty) res.warnings.push(`line ${idx + 1}: blank line with no data: the event is not dispatched (fields ignored)`);
      data = [];
      evType = "";
      evRetry = undefined;
      dirty = false;
      return;
    }
    if (line.startsWith(":")) {
      res.comments.push(line.slice(1).replace(/^ /, ""));
      return;
    }
    if (!dirty) first = idx + 1;
    dirty = true;
    const c = line.indexOf(":");
    const field = c < 0 ? line : line.slice(0, c);
    let value = c < 0 ? "" : line.slice(c + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    switch (field) {
      case "event":
        evType = value;
        break;
      case "data":
        data.push(value);
        break;
      case "id":
        if (value.includes("\u0000")) res.warnings.push(`line ${idx + 1}: id containing NUL is ignored`);
        else id = value;
        break;
      case "retry":
        if (/^\d+$/.test(value)) {
          evRetry = Number(value);
          res.retry = evRetry;
        } else res.warnings.push(`line ${idx + 1}: retry must be digits only (got "${value.slice(0, 20)}"): ignored`);
        break;
      default:
        res.unknownFields.push(field);
        res.warnings.push(`line ${idx + 1}: unknown field "${field.slice(0, 30)}" is ignored by browsers`);
    }
  });
  if (dirty && (data.length || evType)) {
    res.incomplete = true;
    res.warnings.push("the text ends before the blank line that completes the last event: browsers discard it");
  } else if (!endsClean && lines.length) {
    res.warnings.push("the last line is not terminated by a line ending");
  }
  return res;
}

/* ------------------------------------------------------------------ reconnection backoff */

export interface BackoffOptions {
  strategy: "fixed" | "linear" | "exponential";
  baseMs: number;
  factor: number;
  maxMs: number;
  jitter: "none" | "full" | "equal";
  attempts: number;
  seed: number;
}
/** Deterministic mulberry32 PRNG so the same seed gives the same schedule. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function backoffSchedule(o: BackoffOptions): { attempt: number; rawMs: number; delayMs: number; cumulativeMs: number }[] {
  const rnd = prng(o.seed);
  let cum = 0;
  const rows = [];
  for (let k = 1; k <= o.attempts; k++) {
    const raw = o.strategy === "fixed" ? o.baseMs : o.strategy === "linear" ? o.baseMs * k : o.baseMs * Math.pow(o.factor, k - 1);
    const capped = Math.min(raw, o.maxMs);
    const delay = o.jitter === "none" ? capped : o.jitter === "full" ? rnd() * capped : capped / 2 + (rnd() * capped) / 2;
    cum += delay;
    rows.push({ attempt: k, rawMs: Math.round(raw), delayMs: Math.round(delay), cumulativeMs: Math.round(cum) });
  }
  return rows;
}
