import { afterEach, describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import { REALTIME_TOOLS } from "../tools/realtime";
import { expectToolsComplete } from "./helpers";
import {
  backoffSchedule,
  decodeEio,
  decodeMqtt,
  decodeRemainingLength,
  decodeSio,
  decodeStomp,
  encodeConnect,
  encodePublish,
  encodeRemainingLength,
  encodeSio,
  encodeStomp,
  encodeSubscribe,
  parseSse,
  toHex,
  topicMatches,
  utf8Bytes,
  validateTopicFilter,
  validateTopicName,
} from "../core/rt-codecs";
import { redactUrl, setRealtimeFactories, wsTarget, type EsLike, type WsLike } from "../core/realtime";

const SLUGS = [
  "websocket-client",
  "websocket-connection-tester",
  "websocket-message-sender",
  "websocket-message-viewer",
  "websocket-message-formatter",
  "websocket-connection-monitor",
  "websocket-ping-pong-tester",
  "websocket-reconnection-tester",
  "websocket-authentication-tester",
  "socketio-client",
  "socketio-event-tester",
  "server-sent-events-client",
  "server-sent-events-tester",
  "server-sent-events-stream-viewer",
  "stomp-client",
  "stomp-message-tester",
  "mqtt-client",
  "mqtt-publish-tester",
  "mqtt-subscription-tester",
  "real-time-api-message-inspector",
];

async function run(slug: string, input: string, options: Record<string, unknown> = {}): Promise<string> {
  const t = REALTIME_TOOLS[slug];
  const defaults = Object.fromEntries(t.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
  const r = await t.run({ text: input, options: { ...defaults, ...options } });
  return r instanceof TextOut ? r.text : JSON.stringify(r);
}
async function fails(slug: string, input: string, options: Record<string, unknown> = {}): Promise<string> {
  try {
    await run(slug, input, options);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error("expected failure");
}

/** Fake WebSocket driven by a script: `onSend` may return replies. */
class FakeWs implements WsLike {
  static last: FakeWs | undefined;
  static reply: (data: string | Uint8Array, ws: FakeWs) => void = () => undefined;
  static refuse = false;
  sent: (string | Uint8Array)[] = [];
  readyState = 0;
  protocol = "";
  extensions = "";
  binaryType = "blob";
  onopen: WsLike["onopen"] = null;
  onmessage: WsLike["onmessage"] = null;
  onerror: WsLike["onerror"] = null;
  onclose: WsLike["onclose"] = null;
  constructor(
    public url: string,
    public protocols: string[],
  ) {
    FakeWs.last = this;
    setTimeout(() => {
      if (FakeWs.refuse) {
        this.onerror?.({});
        this.readyState = 3;
        this.onclose?.({ code: 1006, reason: "", wasClean: false });
        return;
      }
      this.readyState = 1;
      this.protocol = protocols[0] ?? "";
      this.onopen?.({});
    }, 5);
  }
  send(d: string | Uint8Array) {
    this.sent.push(d);
    FakeWs.reply(d, this);
  }
  push(d: string | Uint8Array) {
    setTimeout(
      () => this.onmessage?.({ data: d instanceof Uint8Array ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d }),
      1,
    );
  }
  close() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.onclose?.({ code: 1000, reason: "done", wasClean: true });
  }
}
afterEach(() => {
  setRealtimeFactories({});
  FakeWs.reply = () => undefined;
  FakeWs.refuse = false;
  FakeWs.last = undefined;
});
const useFake = () => setRealtimeFactories({ ws: (u, p) => new FakeWs(u, p) });

describe("realtime tool map", () => {
  it("is complete, bilingual and runnable", async () => {
    await expectToolsComplete(REALTIME_TOOLS, SLUGS);
  }, 60000);
});

describe("MQTT 3.1.1 codec (spec examples)", () => {
  it("remaining length varint boundaries from the spec table", () => {
    const cases: [number, number[]][] = [
      [0, [0]],
      [127, [0x7f]],
      [128, [0x80, 1]],
      [16383, [0xff, 0x7f]],
      [16384, [0x80, 0x80, 1]],
      [2097151, [0xff, 0xff, 0x7f]],
      [2097152, [0x80, 0x80, 0x80, 1]],
      [268435455, [0xff, 0xff, 0xff, 0x7f]],
    ];
    for (const [n, b] of cases) {
      expect(encodeRemainingLength(n)).toEqual(b);
      expect(decodeRemainingLength(Uint8Array.from(b), 0)).toEqual({ value: n, bytes: b.length });
    }
    expect(() => encodeRemainingLength(268435456)).toThrow();
    expect(() => decodeRemainingLength(Uint8Array.from([0x80, 0x80, 0x80, 0x80, 1]), 0)).toThrow(/malformed/);
  });
  it("encodes CONNECT, PUBLISH, SUBSCRIBE exactly", () => {
    expect(toHex(encodeConnect({ clientId: "test", keepAlive: 60 }))).toBe("10 10 00 04 4D 51 54 54 04 02 00 3C 00 04 74 65 73 74");
    expect(toHex(encodePublish({ topic: "a/b", payload: utf8Bytes("hi"), qos: 0 }))).toBe("30 07 00 03 61 2F 62 68 69");
    expect(toHex(encodePublish({ topic: "a/b", payload: utf8Bytes("hi"), qos: 1, packetId: 10, retain: true }))).toBe(
      "33 09 00 03 61 2F 62 00 0A 68 69",
    );
    expect(toHex(encodeSubscribe(1, [{ filter: "a/#", qos: 1 }]))).toBe("82 08 00 01 00 03 61 2F 23 01");
  });
  it("decodes packets and rejects hostile ones", () => {
    const c = decodeMqtt(encodeConnect({ clientId: "id1", username: "u", password: "p", keepAlive: 30 }));
    expect(c.fields).toMatchObject({ clientId: "id1", username: "u", keepAlive: 30, protocolLevel: 4 });
    expect(decodeMqtt(Uint8Array.from([0x20, 2, 0, 5])).fields).toMatchObject({ returnCode: 5, meaning: "not authorized" });
    expect(decodeMqtt(Uint8Array.from([0x90, 4, 0, 1, 1, 0x80])).fields.returnCodes).toEqual(["granted QoS 1", "0x80 failure"]);
    expect(decodeMqtt(Uint8Array.from([0xc0, 0])).type).toBe("PINGREQ");
    expect(() => decodeMqtt(Uint8Array.from([0x30, 0x7f, 0, 1]))).toThrow(/truncated/);
    expect(() => decodeMqtt(Uint8Array.from([0x82, 0x03, 0, 1, 0]))).toThrow();
    expect(() => decodeMqtt(Uint8Array.from([0x80, 0]))).toThrow(/flags/);
    expect(() => decodeMqtt(Uint8Array.from([0x30, 0x06, 0, 4, 0xff, 0xfe, 0, 0]))).toThrow(/UTF-8/);
    expect(() => decodeMqtt(Uint8Array.from([0x00, 0]))).toThrow(/reserved/);
    expect(() => decodeMqtt(Uint8Array.from([0x30, 0xff, 0xff, 0xff, 0x7f]))).toThrow(/cap/);
    expect(() => encodeConnect({ clientId: "x", password: "p" })).toThrow(/user name/);
  });
  it("validates topic names and filters", () => {
    expect(validateTopicFilter("a/+/c")).toBeNull();
    expect(validateTopicFilter("#")).toBeNull();
    expect(validateTopicFilter("a/#/b")).toMatch(/last/);
    expect(validateTopicFilter("a+")).toMatch(/whole level/);
    expect(validateTopicFilter("a/b#")).toMatch(/whole level/);
    expect(validateTopicFilter("")).toMatch(/at least/);
    expect(validateTopicName("a/+")).toMatch(/wildcard/);
    expect(topicMatches("sensors/+/temp", "sensors/k/temp")).toBe(true);
    expect(topicMatches("sensors/+/temp", "sensors/a/b/temp")).toBe(false);
    expect(topicMatches("sport/#", "sport")).toBe(true);
    expect(topicMatches("#", "$SYS/x")).toBe(false);
    expect(topicMatches("$SYS/#", "$SYS/x")).toBe(true);
  });
});

describe("Socket.IO codec", () => {
  it("encodes and decodes the documented packet forms", () => {
    expect("4" + encodeSio({ type: 2, nsp: "/", data: ["event", { a: 1 }] })).toBe('42["event",{"a":1}]');
    expect(encodeSio({ type: 0, nsp: "/" })).toBe("0");
    expect(encodeSio({ type: 0, nsp: "/admin", data: { token: "x" } })).toBe('0/admin,{"token":"x"}');
    expect(encodeSio({ type: 2, nsp: "/admin", id: 12, data: ["e"] })).toBe('2/admin,12["e"]');
    const ack = decodeSio('313["ok"]');
    expect(ack).toMatchObject({ type: 3, id: 13, data: ["ok"], nsp: "/" });
    expect(decodeSio('2/chat,5["m",1]')).toMatchObject({ nsp: "/chat", id: 5 });
    expect(decodeSio("1/chat")).toMatchObject({ type: 1, nsp: "/chat" });
    expect(decodeSio('51-["img",{"_placeholder":true,"num":0}]')).toMatchObject({ type: 5, attachments: 1 });
  });
  it("decodes Engine.IO open and rejects garbage", () => {
    const p = decodeEio('0{"sid":"abc","upgrades":[],"pingInterval":25000,"pingTimeout":20000}');
    expect(p.open?.pingInterval).toBe(25000);
    expect(decodeEio("2").typeName).toBe("ping");
    expect(() => decodeEio("9")).toThrow();
    expect(() => decodeEio("0notjson")).toThrow();
    expect(() => decodeSio("2[1]")).toThrow(/EVENT/);
    expect(() => decodeSio("3[]")).toThrow(/ack id/);
    expect(() => decodeSio("2{bad")).toThrow(/JSON/);
    expect(() => encodeSio({ type: 2, nsp: "/", data: [] })).toThrow();
    expect(() => encodeSio({ type: 2, nsp: "bad", data: ["x"] })).toThrow(/namespace/);
  });
});

describe("STOMP 1.2 codec", () => {
  it("escapes headers and sets content-length (spec rules)", () => {
    const b = encodeStomp({
      command: "SEND",
      headers: [
        ["destination", "/queue/a"],
        ["x", "a:b\\c\nd"],
      ],
      body: "héllo",
    });
    const t = new TextDecoder().decode(b);
    expect(t).toBe("SEND\ndestination:/queue/a\nx:a\\cb\\\\c\\nd\ncontent-length:6\n\nhéllo\u0000");
    const d = decodeStomp(b);
    expect(d.errors).toEqual([]);
    expect(d.frames[0].headers[1]).toEqual(["x", "a:b\\c\nd"]);
    expect(d.frames[0].body).toBe("héllo");
  });
  it("does not escape CONNECT headers and rejects colons there", () => {
    const t = new TextDecoder().decode(
      encodeStomp({
        command: "CONNECT",
        headers: [
          ["accept-version", "1.2"],
          ["host", "/"],
        ],
      }),
    );
    expect(t).toBe("CONNECT\naccept-version:1.2\nhost:/\n\n\u0000");
    expect(() => encodeStomp({ command: "CONNECT", headers: [["login", "a:b"]] })).toThrow(/not escaped/);
  });
  it("honours content-length with embedded NUL and decodes several frames and heart-beats", () => {
    const raw = utf8Bytes("MESSAGE\ncontent-length:3\n\na\u0000b\u0000\n\nERROR\n\noops\u0000");
    const d = decodeStomp(raw);
    expect(d.frames.map((f) => f.command)).toEqual(["MESSAGE", "ERROR"]);
    expect(d.frames[0].body).toBe("a\u0000b");
    expect(d.heartbeats).toBeGreaterThan(0);
  });
  it("reports hostile frames without crashing", () => {
    expect(decodeStomp(utf8Bytes("SEND\ncontent-length:99999999\n\nx\u0000")).errors.join()).toMatch(/content-length/);
    expect(decodeStomp(utf8Bytes("SEND\nbad\\tescape:1\n\n\u0000")).errors.join()).toMatch(/escape/);
    expect(decodeStomp(utf8Bytes("SEND\nno-colon\n\n\u0000")).errors.join()).toMatch(/colon/);
    expect(decodeStomp(utf8Bytes("SEND\ndestination:/a\n\nunfinished")).remainder).toBeGreaterThan(0);
    expect(decodeStomp(utf8Bytes("FOO\n\n\u0000")).errors.join()).toMatch(/unknown command/);
  });
});

describe("SSE parser (WHATWG)", () => {
  it("handles fields, comments, BOM, line endings and incomplete events", () => {
    const p = parseSse("\uFEFF: hi\r\nid: 5\r\nevent: x\r\ndata: a\r\ndata: b\r\n\r\ndata:c\rretry: 100\r\rdata: lost");
    expect(p.bom).toBe(true);
    expect(p.events).toHaveLength(2);
    expect(p.events[0]).toMatchObject({ event: "x", data: "a\nb", id: "5" });
    expect(p.events[1]).toMatchObject({ event: "message", data: "c", retry: 100 });
    expect(p.comments).toEqual(["hi"]);
    expect(p.incomplete).toBe(true);
    expect(p.lineEndings.crlf).toBeGreaterThan(0);
    expect(p.lineEndings.cr).toBeGreaterThan(0);
  });
  it("ignores bad retry, NUL ids and empty-data events", () => {
    const p = parseSse("retry: soon\ndata: x\n\nid: a\u0000b\ndata: y\n\nevent: only\n\n");
    expect(p.events.map((e) => e.data)).toEqual(["x", "y"]);
    expect(p.events[1].id).toBe("");
    expect(p.warnings.join()).toMatch(/retry/);
    expect(parseSse("data\n\n").events[0].data).toBe("");
    expect(parseSse("data: a\n\n", "7").events[0].id).toBe("7");
  });
});

describe("backoff and URL safety", () => {
  it("is deterministic and capped", () => {
    const o = { strategy: "exponential" as const, baseMs: 100, factor: 2, maxMs: 500, jitter: "none" as const, attempts: 5, seed: 1 };
    expect(backoffSchedule(o).map((r) => r.delayMs)).toEqual([100, 200, 400, 500, 500]);
    expect(backoffSchedule({ ...o, jitter: "full" })).toEqual(backoffSchedule({ ...o, jitter: "full" }));
    expect(backoffSchedule({ ...o, strategy: "linear" }).map((r) => r.rawMs)).toEqual([100, 200, 300, 400, 500]);
  });
  it("accepts ws/http, rejects other schemes and redacts secrets", () => {
    expect(wsTarget("https://a.example.com/x").wsUrl).toBe("wss://a.example.com/x");
    expect(() => wsTarget("file:///etc/passwd")).toThrow();
    expect(() => wsTarget("javascript:alert(1)")).toThrow();
    expect(() => wsTarget("ws://a b")).toThrow();
    expect(wsTarget("ws://127.0.0.1:1/").kind).toBe("loopback");
    expect(redactUrl("wss://u:p@h/x?token=abc&room=1")).not.toMatch(/abc|:p@/);
  });
});

describe("WebSocket tools (dry run and fake socket)", () => {
  it("client dry run shows the handshake, browser limits and terminal commands", async () => {
    const t = await run("websocket-client", "hi", {
      url: "wss://api.example.com/ws?token=sekret1",
      protocols: "v1.json",
      headers: "Authorization: Bearer sekret1",
      dryRun: true,
    });
    expect(t).toContain("Sec-WebSocket-Protocol: v1.json");
    expect(t).toContain("NOT sendable");
    expect(t).toContain("websocat");
    expect(t).toContain("wscat");
    expect(t).toContain("curl --http1.1");
    expect(t).not.toContain("sekret1");
    expect(t).toContain("Dry run");
  });
  it("rejects bad schemes and header lines", async () => {
    expect(await fails("websocket-client", "", { url: "ftp://x/y" })).toMatch(/Only/);
    expect(await fails("websocket-client", "", { url: "wss://x/y", headers: "no colon" })).toMatch(/Name: value/);
    expect(await fails("websocket-client", "", { url: "" })).toMatch(/URL/);
  });
  it("client sends messages and logs replies through the factory", async () => {
    useFake();
    FakeWs.reply = (d, ws) => ws.push("echo:" + String(d));
    const t = await run("websocket-client", "one\ntwo", { url: "ws://localhost:1/x", listenMs: 300, messageDelayMs: 20 });
    expect(t).toContain("Connected: yes");
    expect(t).toContain("echo:one");
    expect(t).toContain("echo:two");
    expect(FakeWs.last?.sent).toEqual(["one", "two"]);
  });
  it("connection tester explains a refused connection", async () => {
    useFake();
    FakeWs.refuse = true;
    const t = await run("websocket-connection-tester", "", { url: "ws://localhost:1/x" });
    expect(t).toContain("Connected: no");
    expect(t).toContain("1006");
    expect(t).toContain("Origin");
  });
  it("ping/pong tester measures RTT of matching answers", async () => {
    useFake();
    FakeWs.reply = (d, ws) => ws.push(d === "ping" ? "pong" : "noise");
    const t = await run("websocket-ping-pong-tester", "", {
      url: "ws://localhost:1/x",
      pingMessage: "ping",
      expect: "pong",
      count: 3,
      intervalMs: 100,
    });
    expect(t).toMatch(/Pings sent: 3, answers matched: 3, lost: 0/);
    expect(t).toMatch(/RTT: min/);
    expect(t).toContain("protocol-level ping");
  }, 10000);
  it("message sender caps messages and sends binary", async () => {
    useFake();
    const t = await run("websocket-message-sender", "a\nhex: 01 02", { url: "ws://localhost:1/x", messageDelayMs: 20, repeat: 2 });
    expect(FakeWs.last?.sent).toHaveLength(4);
    expect(FakeWs.last?.sent[1]).toEqual(Uint8Array.from([1, 2]));
    expect(t).toContain("binary");
    expect(await fails("websocket-message-sender", "x\nhex: zz", { url: "ws://localhost:1/x" })).toBeTruthy();
    expect(await fails("websocket-message-sender", "", { url: "ws://localhost:1/x" })).toMatch(/at least one/);
  });
  it("event cap protects the log", async () => {
    useFake();
    FakeWs.reply = () => undefined;
    const t = await run("websocket-connection-monitor", "go", { url: "ws://localhost:1/x", listenMs: 300, maxEvents: 2 });
    expect(t).toContain("event cap of 2");
  });
  it("monitor reports statistics", async () => {
    useFake();
    FakeWs.reply = (_d, ws) => {
      ws.push("a");
      ws.push("b");
    };
    const t = await run("websocket-connection-monitor", "sub", { url: "ws://localhost:1/x", listenMs: 300 });
    expect(t).toContain("Received 2 message(s)");
  });
  it("reconnection tester simulates the schedule and tries real attempts", async () => {
    const d = await run("websocket-reconnection-tester", "", {
      url: "ws://localhost:1/x",
      strategy: "exponential",
      baseMs: 100,
      jitter: "none",
      attempts: 4,
      dryRun: true,
    });
    expect(d).toMatch(/1 +100ms +100ms/);
    expect(d).toMatch(/4 +800ms/);
    useFake();
    FakeWs.refuse = true;
    const r = await run("websocket-reconnection-tester", "", {
      url: "ws://localhost:1/x",
      baseMs: 10,
      jitter: "none",
      attempts: 2,
      connectTimeoutMs: 500,
    });
    expect(r).toContain("attempt 2: failed");
    expect(r).toContain("no real attempt succeeded");
  }, 15000);
  it("authentication tester compares schemes and never prints the token when redacting", async () => {
    const d = await run("websocket-authentication-tester", "", { url: "wss://a.example.com/ws", token: "tok-abcdef", dryRun: true });
    expect(d).toContain("first-message");
    expect(d).toContain("<TOKEN>");
    expect(d).not.toContain("tok-abcdef");
    expect(await fails("websocket-authentication-tester", "", { url: "wss://a.example.com/ws", dryRun: true })).toMatch(/token/);
    useFake();
    FakeWs.reply = () => undefined;
    const r = await run("websocket-authentication-tester", "", {
      url: "ws://localhost:1/x",
      token: "tok-abcdef",
      scheme: "subprotocol",
      listenMs: 200,
    });
    expect(r).toContain("without token");
    expect(r).toContain("with token (subprotocol)");
    expect(r).not.toContain("tok-abcdef");
  });
});

describe("pure WebSocket tools", () => {
  it("viewer classifies messages", async () => {
    const t = await run("websocket-message-viewer", '> {"jsonrpc":"2.0","method":"sub","id":1}\n< hello\n< 81 05 68 65 6c', {});
    expect(t).toContain("Messages: 3 (sent 1, received 2)");
    expect(t).toContain("JSON-RPC 2.0");
    expect(t).toContain("binary (hex)");
    expect(await fails("websocket-message-viewer", "  ")).toBeTruthy();
  });
  it("formatter minifies, sorts, shell-quotes and reports invalid lines", async () => {
    expect(await run("websocket-message-formatter", '{"b": 1, "a": 2}', { mode: "minify", sortKeys: true })).toContain('{"a":2,"b":1}');
    const sh = await run("websocket-message-formatter", `{"x":"it's"}`, { mode: "shell" });
    expect(sh).toContain(`'{"x":"it'\\''s"}'`);
    expect(await run("websocket-message-formatter", "oops", { mode: "minify" })).toContain("not valid JSON");
    expect(await run("websocket-message-formatter", "A", { mode: "hex" })).toContain("41");
    expect(await run("websocket-message-formatter", '{"__proto__":{"x":1},"a":1}', { mode: "minify", sortKeys: true })).toContain(
      "__proto__",
    );
  });
});

describe("Server-Sent Events tools", () => {
  it("stream viewer reports events, comments and warnings", async () => {
    const t = await run("server-sent-events-stream-viewer", 'id: 1\nevent: tick\ndata: {"n":1}\n\n: ping\n\nbogus: 1\ndata: 2\n\n');
    expect(t).toContain("Events: 2");
    expect(t).toContain("event=tick");
    expect(t).toContain("unknown field");
    expect(t).toContain('"n": 1');
  });
  it("client dry run explains EventSource limits", async () => {
    const t = await run("server-sent-events-client", "", { url: "https://a.example.com/e?token=zz9", dryRun: true });
    expect(t).toContain("cannot set custom headers");
    expect(t).toContain("curl -N");
    expect(t).not.toContain("zz9");
  });
  it("client uses the EventSource factory and stops on the cap", async () => {
    setRealtimeFactories({
      es: () => {
        const handlers: Record<string, ((e: { data: string; lastEventId: string; type: string }) => void)[]> = {};
        const es: EsLike = {
          readyState: 0,
          onopen: null,
          onmessage: null,
          onerror: null,
          addEventListener: (t, fn) => void (handlers[t] ??= []).push(fn),
          close: () => undefined,
        };
        setTimeout(() => {
          es.onopen?.({});
          es.onmessage?.({ data: "m1", lastEventId: "1", type: "message" });
          handlers["named"]?.[0]({ data: "n1", lastEventId: "2", type: "named" });
        }, 5);
        return es;
      },
    });
    const t = await run("server-sent-events-client", "named", { url: "http://localhost:1/e", listenMs: 500, maxEvents: 2 });
    expect(t).toContain("message");
    expect(t).toContain("named");
    expect(t).toContain("stopped by: cap");
  });
  it("tester checks status, content-type and parses a streamed body", async () => {
    setRealtimeFactories({
      fetch: (async () =>
        new Response("event: a\ndata: 1\n\n: hb\n\n", {
          status: 200,
          headers: { "content-type": "text/event-stream", "cache-control": "no-cache" },
        })) as typeof fetch,
    });
    const t = await run("server-sent-events-tester", "", { url: "http://localhost:1/e", listenMs: 300 });
    expect(t).toContain("PASS  status 200");
    expect(t).toContain("PASS  Content-Type text/event-stream");
    expect(t).toContain("Events: 1");
    setRealtimeFactories({
      fetch: (async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch,
    });
    expect(await run("server-sent-events-tester", "", { url: "http://localhost:1/e", listenMs: 300 })).toContain("FAIL  Content-Type");
    setRealtimeFactories({ fetch: (async () => Promise.reject(new TypeError("Failed to fetch"))) as typeof fetch });
    expect(await run("server-sent-events-tester", "", { url: "http://localhost:1/e", listenMs: 300 })).toContain("CORS");
  });
  it("tester dry run supports POST with redacted authorization", async () => {
    const t = await run("server-sent-events-tester", '{"a":1}', {
      url: "https://a.example.com/s",
      method: "POST",
      headers: "Authorization: Bearer sk-secret-1",
      dryRun: true,
    });
    expect(t).toContain("-X POST");
    expect(t).not.toContain("sk-secret-1");
  });
});

describe("Socket.IO tools", () => {
  it("event tester encodes with ack ids and decodes frames", async () => {
    const e = await run("socketio-event-tester", 'chat {"m":1}\n!join "lobby"', { mode: "encode", namespace: "/admin", firstAckId: 7 });
    expect(e).toContain('4/admin,{"m":1}'.replace('{"m":1}', "") ? '42/admin,["chat",{"m":1}]' : "");
    expect(e).toContain('42/admin,7["join","lobby"]');
    expect(e).toContain('43/admin,7["<response>"]');
    const d = await run("socketio-event-tester", '0{"sid":"s","upgrades":[],"pingInterval":25000,"pingTimeout":20000}\n42["a",1]\n2\n9x', {
      mode: "decode",
    });
    expect(d).toContain("pingInterval=25000ms");
    expect(d).toContain("Socket.IO EVENT");
    expect(d).toContain("server ping");
    expect(d).toContain("INVALID");
    expect(await fails("socketio-event-tester", "x {bad", { mode: "encode" })).toMatch(/JSON/);
  });
  it("client dry run prints the wire packets", async () => {
    const t = await run("socketio-client", '!ask {"q":1}', {
      url: "https://s.example.com",
      namespace: "/admin",
      auth: '{"token":"abc"}',
      dryRun: true,
    });
    expect(t).toContain("EIO=4&transport=websocket");
    expect(t).toContain('40/admin,{"token":"abc"}'.slice(0, 9));
    expect(t).toContain('42/admin,1["ask",{"q":1}]');
  });
  it("client handshake against a fake server: open, ping, connect, event, ack", async () => {
    useFake();
    FakeWs.reply = (d, ws) => {
      if (typeof d === "string" && d.startsWith("40")) {
        ws.push('40{"sid":"zz"}');
        ws.push("2");
      }
      if (typeof d === "string" && d.startsWith("42")) ws.push('431["answer"]');
    };
    setTimeout(() => FakeWs.last?.push('0{"sid":"abc","upgrades":[],"pingInterval":25000,"pingTimeout":20000}'), 20);
    const t = await run("socketio-client", '!ask {"q":1}', { url: "http://localhost:1", listenMs: 400 });
    expect(FakeWs.last?.url).toContain("/socket.io/?EIO=4&transport=websocket");
    expect(FakeWs.last?.sent).toContain("3");
    expect(FakeWs.last?.sent.some((s) => s === '421["ask",{"q":1}]')).toBe(true);
    expect(t).toContain("ACK id=1");
  });
});

describe("STOMP tools", () => {
  it("message tester builds, escapes and validates", async () => {
    const t = await run("stomp-message-tester", "hello", { mode: "build", command: "SEND", frameHeaders: "destination:/q\nnote:a\\:b" });
    expect(t).toContain("content-length:5");
    expect(t).toContain("^@");
    const bad = await run("stomp-message-tester", "", { mode: "build", command: "SUBSCRIBE", frameHeaders: "destination:/q" });
    expect(bad).toContain('requires the "id" header');
    const p = await run("stomp-message-tester", "SEND\ncontent-length:2\n\nabc^@", { mode: "parse" });
    expect(p).toContain("does not match the body");
  });
  it("client dry run hides the passcode and a fake broker gets CONNECT/SUBSCRIBE/SEND", async () => {
    const d = await run("stomp-client", "x", {
      url: "ws://localhost:1/ws",
      login: "u",
      passcode: "pw-secret",
      destination: "/q",
      dryRun: true,
    });
    expect(d).toContain("passcode:<REDACTED>");
    expect(d).not.toContain("pw-secret");
    useFake();
    FakeWs.reply = (frame, ws) => {
      if (String(frame).startsWith("CONNECT")) ws.push("CONNECTED\nversion:1.2\n\n\u0000");
      if (String(frame).startsWith("DISCONNECT")) ws.push("RECEIPT\nreceipt-id:bye-1\n\n\u0000");
    };
    const t = await run("stomp-client", "payload", {
      url: "ws://localhost:1/ws",
      subscribe: "/topic/a",
      destination: "/queue/b",
      listenMs: 400,
    });
    const sent = (FakeWs.last?.sent ?? []).map(String);
    expect(sent[0]).toMatch(/^CONNECT\naccept-version:1.2,1.1/);
    expect(sent.some((s) => s.startsWith("SUBSCRIBE\nid:sub-0\ndestination:/topic/a"))).toBe(true);
    expect(sent.some((s) => s.startsWith("SEND") && s.includes("payload"))).toBe(true);
    expect(t).toContain("RECEIPT");
  });
});

describe("MQTT tools", () => {
  it("client dry run prints hex packets, mosquitto commands and the TCP limit", async () => {
    const t = await run("mqtt-client", "21", {
      url: "wss://b.example.com:8084/mqtt",
      topic: "a/b",
      subscribe: "a/#",
      username: "u",
      password: "pw-secret",
      dryRun: true,
    });
    expect(t).toContain("CONNECT: 10 ");
    expect(t).toContain("mosquitto_sub");
    expect(t).toContain("mosquitto_pub");
    expect(t).toContain("native TCP");
    expect(t).not.toContain("pw-secret");
    expect(t).toContain('subprotocol "mqtt"');
  });
  it("client validates topics", async () => {
    expect(await fails("mqtt-client", "", { url: "ws://x/", topic: "a/+" })).toMatch(/wildcard/);
    expect(await fails("mqtt-client", "", { url: "ws://x/", subscribe: "a/#/b" })).toMatch(/last/);
    expect(await fails("mqtt-client", "", { url: "ws://x/" })).toMatch(/topic/);
    expect(await fails("mqtt-client", "", { url: "ws://x/", subscribe: "a", password: "p" })).toMatch(/user name/);
  });
  it("talks MQTT to a fake broker: CONNACK, SUBACK, PUBLISH QoS1 and PUBACK", async () => {
    useFake();
    FakeWs.reply = (d, ws) => {
      if (!(d instanceof Uint8Array)) return;
      const p = decodeMqtt(d);
      if (p.type === "CONNECT") ws.push(Uint8Array.from([0x20, 2, 0, 0]));
      if (p.type === "SUBSCRIBE") {
        ws.push(Uint8Array.from([0x90, 3, 0, 1, 1]));
        ws.push(encodePublish({ topic: "a/b", payload: utf8Bytes("incoming"), qos: 0 }));
      }
      if (p.type === "PUBLISH") ws.push(Uint8Array.from([0x40, 2, 0, 2]));
    };
    const t = await run("mqtt-client", "x", { url: "ws://localhost:1/mqtt", subscribe: "a/#", topic: "a/b", qos: "1", listenMs: 400 });
    expect(FakeWs.last?.protocols).toEqual(["mqtt"]);
    expect(t).toContain("CONNACK Connection Accepted");
    expect(t).toContain("SUBACK granted QoS 1");
    expect(t).toContain("PUBLISH a/b qos=0: incoming");
    expect(t).toContain("PUBACK id=2");
  });
  it("rejected credentials are reported", async () => {
    useFake();
    FakeWs.reply = (d, ws) => d instanceof Uint8Array && ws.push(Uint8Array.from([0x20, 2, 0, 4]));
    const t = await run("mqtt-publish-tester", "x", { url: "ws://localhost:1/mqtt", topic: "t/1", listenMs: 300 });
    expect(t).toContain("bad user name or password");
  });
  it("publish tester shows the exact packet and rejects wildcard topics", async () => {
    const t = await run("mqtt-publish-tester", "hi", { url: "ws://localhost:1/m", topic: "a/b", qos: "0", dryRun: true });
    expect(t).toContain("30 07 00 03 61 2F 62 68 69");
    expect(await fails("mqtt-publish-tester", "hi", { url: "ws://localhost:1/m", topic: "a/#", dryRun: true })).toMatch(/wildcard/);
  });
  it("subscription tester validates and matches filters offline", async () => {
    const t = await run("mqtt-subscription-tester", "sensors/k/temp\nsensors/a/b/temp\n$SYS/up", {
      url: "ws://localhost:1/m",
      filters: "sensors/+/temp, #, a/#/b, x+",
      dryRun: true,
    });
    expect(t).toContain("sensors/+/temp: sensors/k/temp");
    expect(t).toMatch(/INVALID {2}a\/#\/b/);
    expect(t).toMatch(/INVALID {2}x\+/);
    expect(t).toMatch(/#: sensors\/k\/temp, sensors\/a\/b\/temp(?!, \$SYS)/);
  });
});

describe("real-time message inspector", () => {
  it("detects Socket.IO, STOMP, MQTT, JSON-RPC and GraphQL-WS", async () => {
    const t = await run(
      "real-time-api-message-inspector",
      '0{"sid":"a","upgrades":[]}\n42["x",1]\n2\n---\nCONNECT\naccept-version:1.2\n\n^@\n---\n30 07 00 03 61 2f 62 68 69\n---\n{"jsonrpc":"2.0","method":"m","id":1}\n---\n{"type":"connection_init"}',
    );
    expect(t).toContain("STOMP");
    expect(t).toContain("MQTT");
    expect(t).toContain("JSON-RPC 2.0");
    expect(t).toContain("GraphQL over WebSocket");
    const s = await run("real-time-api-message-inspector", '0{"sid":"a","upgrades":[]}\n40\n42["x",1]\n2\n3');
    expect(s).toContain("Likely protocol: Socket.IO");
    expect(s).toContain("Engine.IO");
    expect(await run("real-time-api-message-inspector", "event: a\ndata: 1\n\n")).toContain("SSE");
  });
});
