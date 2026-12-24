/* API Tools: gRPC. A browser cannot speak native gRPC (HTTP/2 trailers and raw framing are not exposed to scripts), so the network tools use
 * gRPC-Web (grpc-web-text, base64) through core/send.ts and always print the equivalent grpcurl command. */
import { Opts } from "../../shared/opts";
import { decodeWire, wireText } from "../../encoding/core/protobuf";
import {
  boolOpt,
  defineTool,
  fail,
  fromBoth,
  fromText,
  inputOpt,
  numOpt,
  out,
  parseJson,
  selectOpt,
  textOpt,
  areaOpt,
  type ApiOption,
  type ApiToolMap,
  type Pair,
} from "../core/spec";
import { toCurl, shq, type RequestSpec } from "../core/request";
import { CORS_NOTE, classifyTarget, isFailure, sendRequest } from "../core/send";
import { toHex } from "../core/rt-codecs";
import { bytesFromText, bytesToJson, bytesToText, jsonToBytes } from "../core/protojs";
import {
  STATUS_CODES,
  analyzeGrpcurlLog,
  checkMetadata,
  describeFrames,
  emptyGrpcurl,
  formatTimeout,
  frameMessage,
  grpcPercentDecode,
  httpToGrpc,
  parseFrames,
  parseGrpcurl,
  parseMetadataLines,
  parseReflection,
  parseTimeout,
  parseTrailers,
  statusByCode,
  statusByName,
  writeGrpcurl,
  type GrpcurlSpec,
} from "../core/grpc";
import { parseProto, ProtoSyntaxError, topServices } from "../core/protoparse";
import { PROTO_TOOLS } from "./grpc-proto";

export const grpcHooks: { fetchImpl?: typeof fetch } = {};

const SCHEMA = `syntax = "proto3";
package demo.v1;
message HelloRequest { string name = 1; }
message HelloReply { string message = 1; int32 count = 2; }
service Greeter {
  rpc SayHello(HelloRequest) returns (HelloReply);
  rpc Watch(HelloRequest) returns (stream HelloReply);
  rpc Upload(stream HelloRequest) returns (HelloReply);
  rpc Chat(stream HelloRequest) returns (stream HelloReply);
}`;
const LIM_WEB: Pair = [
  "Browsers cannot speak native gRPC: only gRPC-Web (unary and server streaming, no client or bidirectional streaming) works, and only if the server or an Envoy/grpc-web proxy enables it and allows CORS for this origin. Responses are read as grpc-web-text (base64). Use the printed grpcurl command for native gRPC, local servers and streaming.",
  "កម្មវិធីរុករកមិនអាចនិយាយ gRPC ដើមបានទេ៖ មានតែ gRPC-Web (unary និង server streaming គ្មាន client ឬ bidirectional streaming) ប៉ុណ្ណោះដំណើរការ ហើយលុះត្រាតែម៉ាស៊ីនមេ ឬ proxy Envoy/grpc-web បើក និងអនុញ្ញាត CORS សម្រាប់ origin នេះ។ ចម្លើយត្រូវបានអានជា grpc-web-text (base64)។ ប្រើពាក្យបញ្ជា grpcurl សម្រាប់ gRPC ដើម server ក្នុងម៉ាស៊ីន និង streaming។",
];

/* ------------------------------------------------------------------ shared call building */

const D = (en: string, kh: string): Pair => [en, kh];
const O = {
  url: {
    ...textOpt(
      "url",
      "",
      D(
        "Base URL of the gRPC-Web endpoint (http:// or https://, host and optional port).",
        "URL មូលដ្ឋាននៃ endpoint gRPC-Web (http:// ឬ https:// host និង port ជាជម្រើស)។",
      ),
    ),
    required: true,
  } as ApiOption,
  service: {
    ...textOpt(
      "service",
      "",
      D("Fully-qualified service name, for example demo.v1.Greeter.", "ឈ្មោះ service ពេញលេញ ឧទាហរណ៍ demo.v1.Greeter។"),
    ),
    required: true,
  } as ApiOption,
  method: {
    ...textOpt("method", "", D("RPC method name, for example SayHello.", "ឈ្មោះ rpc method ឧទាហរណ៍ SayHello។")),
    required: true,
  } as ApiOption,
  metadata: areaOpt(
    "metadata",
    "",
    D(
      "Call metadata (headers), one `key: value` per line; keys ending in -bin carry base64.",
      "metadata នៃការហៅ (header) មួយ `key: value` ក្នុងមួយបន្ទាត់ key បញ្ចប់ដោយ -bin ផ្ទុក base64។",
    ),
  ),
  schema: areaOpt(
    "schema",
    "",
    D("The .proto schema, needed to turn JSON into protobuf and back.", "schema .proto ត្រូវការដើម្បីបំលែង JSON ទៅ protobuf និងត្រឡប់វិញ។"),
  ),
  requestType: textOpt(
    "requestType",
    "",
    D("Request message name in the schema (default: taken from the rpc definition).", "ឈ្មោះសារសំណើក្នុង schema (លំនាំដើម៖ យកពីនិយមន័យ rpc)។"),
  ),
  responseType: textOpt(
    "responseType",
    "",
    D("Response message name in the schema (default: taken from the rpc definition).", "ឈ្មោះសារចម្លើយក្នុង schema (លំនាំដើម៖ យកពីនិយមន័យ rpc)។"),
  ),
  deadlineMs: numOpt(
    "deadlineMs",
    0,
    0,
    3_600_000,
    D("Deadline sent as grpc-timeout, in milliseconds (0 = none).", "ពេលកំណត់ដែលផ្ញើជា grpc-timeout គិតជាមិល្លីវិនាទី (0 = គ្មាន)។"),
  ),
  timeoutMs: numOpt(
    "timeoutMs",
    15000,
    500,
    30000,
    D("How long the browser waits for the whole response, in milliseconds.", "រយៈពេលដែលកម្មវិធីរុករករង់ចាំចម្លើយទាំងមូល គិតជាមិល្លីវិនាទី។"),
  ),
  dryRun: boolOpt("dryRun", false),
  redact: boolOpt("redact", true),
};
const CALL_OPTS: ApiOption[] = [
  O.url,
  O.service,
  O.method,
  O.metadata,
  O.schema,
  O.requestType,
  O.responseType,
  O.deadlineMs,
  O.timeoutMs,
  O.dryRun,
  O.redact,
];

interface Call {
  base: URL;
  service: string;
  method: string;
  path: string;
  headers: { name: string; value: string }[];
  payload: Uint8Array;
  payloadNote: string;
  frameB64: string;
  frameHex: string;
  schema: string;
  reqType: string;
  resType: string;
  redact: boolean;
}

function baseUrl(raw: string): URL {
  const s = raw.trim();
  if (!s) fail("MISSING_INPUT", ["Enter the gRPC-Web endpoint URL.", "សូមបញ្ចូល URL endpoint gRPC-Web។"]);
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return fail("BAD_URL", ["The URL is not valid: {d}.", "URL មិនត្រឹមត្រូវ៖ {d}។"], { d: s.slice(0, 60) });
  }
  if (u.protocol !== "http:" && u.protocol !== "https:")
    fail(
      "BAD_URL",
      [
        "Only http:// and https:// URLs work for gRPC-Web (got {s}).",
        "មានតែ URL http:// និង https:// ប៉ុណ្ណោះដំណើរការសម្រាប់ gRPC-Web (បាន {s})។",
      ],
      { s: u.protocol },
    );
  return u;
}
function names(service: string, method: string): void {
  if (!/^[A-Za-z_][\w]*(\.[A-Za-z_][\w]*)*$/.test(service))
    fail("INVALID_OPTION", ["The service name must look like pkg.Service.", "ឈ្មោះ service ត្រូវមានទម្រង់ pkg.Service។"]);
  if (!/^[A-Za-z_]\w*$/.test(method))
    fail("INVALID_OPTION", ["The method name must be a plain identifier.", "ឈ្មោះ method ត្រូវជា identifier ធម្មតា។"]);
}
function metadataHeaders(text: string, deadlineMs: number): { name: string; value: string }[] {
  const entries = parseMetadataLines(text);
  const bad = entries.flatMap((e) => checkMetadata(e.key, e.value).filter((i) => i.level === "error"));
  if (bad.length)
    fail("INVALID_METADATA", ["Metadata problem: {d}.", "បញ្ហា metadata៖ {d}។"], {
      d: bad
        .map((b) => `${b.key}: ${b.message}`)
        .join("; ")
        .slice(0, 300),
    });
  const h = entries.map((e) => ({ name: e.key, value: e.value }));
  if (deadlineMs > 0) h.push({ name: "grpc-timeout", value: formatTimeout(deadlineMs) });
  return h;
}
function schemaRpc(
  schema: string,
  service: string,
  method: string,
): { req?: string; res?: string; reqStream?: boolean; resStream?: boolean } {
  if (!schema.trim()) return {};
  try {
    const f = parseProto(schema);
    const s = topServices(f).find((x) => (f.package ? f.package + "." : "") + x.name === service || x.name === service);
    const r = s?.rpcs.find((x) => x.name === method);
    if (!r) return {};
    const pkg = f.package ? f.package + "." : "";
    const q = (t: string) => (t.startsWith(".") ? t.slice(1) : t.includes(".") ? t : pkg + t);
    return { req: q(r.req), res: q(r.res), reqStream: r.reqStream, resStream: r.resStream };
  } catch (e) {
    if (e instanceof ProtoSyntaxError)
      return fail("PROTO_SYNTAX", ["Schema error at line {l}, column {c}: {m}.", "កំហុស schema នៅបន្ទាត់ {l} ជួរឈរ {c}៖ {m}។"], {
        l: e.line,
        c: e.col,
        m: e.message,
      });
    throw e;
  }
}
/** Request body: `hex:` / base64: prefix for raw message bytes, empty for an empty message, otherwise JSON through the schema. */
async function messageBytes(text: string, schema: string, type: string): Promise<{ bytes: Uint8Array; note: string }> {
  const t = text.trim();
  if (!t) return { bytes: new Uint8Array(0), note: "empty message (all fields at their defaults)" };
  const hex = /^hex:/i.exec(t);
  if (hex) return { bytes: bytesFromText(t.slice(4), "hex"), note: "raw message bytes from hex:" };
  const b64 = /^base64:/i.exec(t);
  if (b64) return { bytes: bytesFromText(t.slice(7), "base64"), note: "raw message bytes from base64:" };
  if (!schema.trim())
    fail("NEED_SCHEMA", [
      "To send JSON you must paste the .proto schema, or give raw bytes as `hex: 0a 03 61 62 63`.",
      "ដើម្បីផ្ញើ JSON អ្នកត្រូវបិទភ្ជាប់ schema .proto ឬផ្តល់ byte ដើមជា `hex: 0a 03 61 62 63`។",
    ]);
  const j = parseJson(t);
  const r = await jsonToBytes(schema, type, j);
  return { bytes: r.bytes, note: `JSON encoded as ${r.message}` };
}
async function buildCall(text: string, o: Opts): Promise<Call> {
  const base = baseUrl(o.str("url", "", false, null, 4100) ?? "");
  const service = (o.str("service", "", true, null, 300) ?? "").trim();
  const method = (o.str("method", "", true, null, 200) ?? "").trim();
  names(service, method);
  const schema = o.str("schema", "", false, null, 1_000_000) ?? "";
  const rpc = schemaRpc(schema, service, method);
  const reqType = (o.str("requestType", "") ?? "") || rpc.req || "";
  const resType = (o.str("responseType", "") ?? "") || rpc.res || "";
  const { bytes, note } = await messageBytes(text, schema, reqType);
  const frame = frameMessage(bytes);
  const headers = [
    { name: "content-type", value: "application/grpc-web-text" },
    { name: "accept", value: "application/grpc-web-text" },
    { name: "x-grpc-web", value: "1" },
    { name: "x-user-agent", value: "grpc-web-shadowtools/1.0" },
    ...metadataHeaders(o.str("metadata", "", false, null, 100000) ?? "", o.int("deadlineMs", 0, 0, 3_600_000)),
  ];
  return {
    base,
    service,
    method,
    path: `/${service}/${method}`,
    headers,
    payload: bytes,
    payloadNote: note + (rpc.reqStream ? " (note: the rpc is client-streaming)" : ""),
    frameB64: bytesToText(frame, "base64"),
    frameHex: toHex(frame),
    schema,
    reqType,
    resType,
    redact: o.bool("redact", true),
  };
}
function specOf(c: Call): RequestSpec {
  return {
    method: "POST",
    url: new URL(c.path, c.base).toString(),
    headers: c.headers,
    body: { kind: "raw", text: c.frameB64 },
    opts: {},
    warnings: [],
  };
}
function grpcurlOf(c: Call, o: Opts, jsonText: string): string {
  const s = emptyGrpcurl();
  s.address = c.base.host.includes(":") ? c.base.host : `${c.base.hostname}:${c.base.protocol === "https:" ? 443 : 80}`;
  s.plaintext = c.base.protocol === "http:";
  s.headers = c.headers
    .filter((h) => !["content-type", "accept", "x-grpc-web", "x-user-agent", "grpc-timeout"].includes(h.name))
    .map((h) => `${h.name}: ${h.value}`);
  const dl = o.int("deadlineMs", 0, 0, 3_600_000);
  if (dl > 0) s.maxTime = String(Math.max(1, Math.ceil(dl / 1000)));
  s.symbol = `${c.service}/${c.method}`;
  if (jsonText.trim() && /^[{[]/.test(jsonText.trim())) s.data = JSON.stringify(JSON.parse(jsonText));
  if (!c.schema.trim()) s.noReflect = true;
  return writeGrpcurl(s, { redact: c.redact, multiline: true });
}
const NATIVE_NOTE =
  "Native gRPC (HTTP/2 + trailers) is not possible from a browser: this uses gRPC-Web with grpc-web-text (base64). The grpcurl command below speaks real gRPC.";

function planText(c: Call, o: Opts, jsonText: string, title: string): string[] {
  const t = classifyTarget(c.base.toString());
  const lines = [
    title,
    "",
    "== Request ==",
    `POST ${new URL(c.path, c.base).toString()}`,
    ...c.headers.map((h) => `${h.name}: ${c.redact && /^(authorization|cookie|x-api-key)$/i.test(h.name) ? "<REDACTED>" : h.value}`),
  ];
  lines.push(
    "",
    `Message: ${c.payloadNote}; ${c.payload.length} byte(s)`,
    `Frame (5-byte prefix: flag 00 + length): ${c.frameHex.length > 200 ? c.frameHex.slice(0, 200) + " ..." : c.frameHex}`,
    `Body (base64): ${c.frameB64.length > 200 ? c.frameB64.slice(0, 200) + "..." : c.frameB64}`,
  );
  if (t.kind !== "public") lines.push("", `Note: target ${t.host} is ${t.kind}: the request leaves YOUR browser and goes straight to it.`);
  lines.push(
    "",
    `Note: ${NATIVE_NOTE}`,
    "",
    "== Equivalent cURL (gRPC-Web) ==",
    toCurl(specOf(c), { multiline: true, redact: c.redact }),
    "",
    "== Equivalent grpcurl (native gRPC) ==",
    grpcurlOf(c, o, jsonText),
  );
  return lines;
}

/* ------------------------------------------------------------------ response analysis */

function decodeB64Chunks(text: string): Uint8Array {
  const clean = text.replace(/\s+/g, "");
  const parts: number[] = [];
  const re = /[A-Za-z0-9+/]*={0,2}/g;
  for (const m of clean.matchAll(re)) {
    if (!m[0]) continue;
    const s = m[0].replace(/=+$/, "");
    if (s.length % 4 === 1) fail("INVALID_BYTES", ["Invalid base64 in the gRPC-Web text body.", "base64 មិនត្រឹមត្រូវក្នុងខ្លឹមសារ gRPC-Web text។"]);
    const bin = atob(s.padEnd(Math.ceil(s.length / 4) * 4, "="));
    for (let i = 0; i < bin.length; i++) parts.push(bin.charCodeAt(i));
    if (parts.length > 8_000_000) fail("TOO_LARGE", ["The response is larger than 8 MB.", "ចម្លើយធំជាង ៨ MB។"]);
  }
  return Uint8Array.from(parts);
}
export interface Analysis {
  lines: string[];
  statusName?: string;
  statusCode?: number;
  messages: unknown[];
  dataFrames: number;
}
async function analyzeResponseBytes(bytes: Uint8Array, schema: string, resType: string): Promise<Analysis> {
  const { frames, errors } = parseFrames(bytes);
  const a: Analysis = { lines: [], messages: [], dataFrames: 0 };
  for (const [i, f] of frames.entries()) {
    if (f.trailers) {
      const tr = parseTrailers(f.payload);
      a.lines.push(`trailers (frame ${i + 1}):`);
      for (const t of tr) {
        const v = t.name === "grpc-message" ? grpcPercentDecode(t.value) : t.value;
        a.lines.push(`  ${t.name}: ${v}`);
        if (t.name === "grpc-status" && /^\d+$/.test(t.value)) {
          a.statusCode = Number(t.value);
          a.statusName = statusByCode(a.statusCode)?.name ?? "unknown code";
        }
      }
      continue;
    }
    a.dataFrames++;
    if (f.compressed) {
      a.lines.push(`message ${a.dataFrames}: compressed (grpc-encoding is needed to inflate it): ${f.length} bytes`);
      continue;
    }
    if (schema.trim() && resType) {
      try {
        const { json } = await bytesToJson(schema, resType, f.payload);
        a.messages.push(json);
        a.lines.push(`message ${a.dataFrames}: ${JSON.stringify(json)}`);
        continue;
      } catch (e) {
        a.lines.push(`message ${a.dataFrames}: cannot decode as ${resType}: ${(e as Error).message}`);
      }
    }
    try {
      const w = decodeWire(f.payload);
      a.messages.push(w.length);
      a.lines.push(
        `message ${a.dataFrames} (${f.length} bytes, schema-less):`,
        ...wireText(w)
          .split("\n")
          .slice(0, 40)
          .map((l) => "  " + l),
      );
    } catch {
      a.lines.push(`message ${a.dataFrames}: ${toHex(f.payload.subarray(0, 64))}`);
    }
  }
  for (const e of errors) a.lines.push(`! ${e}`);
  return a;
}
function decodeBodyAuto(text: string): Uint8Array {
  const t = text.trim();
  if (/^(?:[0-9a-fA-F]{2}[\s:]*)+$/.test(t) && /^(00|80|01|81)/.test(t.replace(/[\s:]/g, ""))) return bytesFromText(t, "hex");
  return decodeB64Chunks(t);
}

/* ------------------------------------------------------------------ network runner */

async function runCall(text: string, o: Opts, title: string, extra?: (a: Analysis, ms: number, status: number) => string[]) {
  const c = await buildCall(text, o);
  const lines = planText(c, o, text, title);
  if (o.bool("dryRun", false)) return out(lines.join("\n") + "\n\nDry run: nothing was sent.\n", "grpc-plan.txt");
  const r = await sendRequest(specOf(c), {
    timeoutMs: o.int("timeoutMs", 15000, 500, 30000),
    maxBodyBytes: 2_000_000,
    followRedirects: false,
    ...(grpcHooks.fetchImpl ? { fetchImpl: grpcHooks.fetchImpl } : {}),
  });
  lines.push("", "== Response ==");
  if (isFailure(r)) {
    lines.push(
      `Failed after ${r.timeMs} ms (${r.kind}): ${r.message}`,
      CORS_NOTE[0],
      "For gRPC-Web the server (or its Envoy proxy) must also allow the headers x-grpc-web, content-type, x-user-agent and grpc-timeout, and expose grpc-status and grpc-message.",
    );
    return out(lines.join("\n") + "\n", "grpc-result.txt", "text/plain", { ok: false });
  }
  lines.push(`HTTP ${r.status} ${r.statusText} in ${r.timeMs} ms, ${r.bodyBytes} body bytes${r.truncated ? " (truncated)" : ""}`);
  const ct = r.headers.find((h) => h.name === "content-type")?.value ?? "";
  const hs = r.headers.find((h) => h.name === "grpc-status")?.value;
  lines.push(`content-type: ${ct || "(missing)"}`);
  let a: Analysis = { lines: [], messages: [], dataFrames: 0 };
  if (r.status !== 200 && hs === undefined) {
    const g = httpToGrpc(r.status);
    lines.push(`The server answered plain HTTP ${r.status}, not gRPC-Web. Mapped gRPC status: ${g.name} (${g.code}).`);
    a.statusCode = g.code;
    a.statusName = g.name;
  } else if (r.bodyText.trim()) {
    try {
      a = await analyzeResponseBytes(decodeB64Chunks(r.bodyText), c.schema, c.resType);
    } catch (e) {
      lines.push(
        `Cannot read the body as grpc-web-text: ${(e as Error).message}. Did the server answer binary (application/grpc-web+proto)? Send accept: application/grpc-web-text.`,
      );
    }
  }
  if (hs !== undefined && a.statusCode === undefined) {
    a.statusCode = Number(hs);
    a.statusName = statusByCode(Number(hs))?.name;
    lines.push(
      `grpc-status in headers (trailers-only response): ${hs} ${a.statusName ?? ""} ${grpcPercentDecode(r.headers.find((h) => h.name === "grpc-message")?.value ?? "")}`,
    );
  }
  lines.push(...a.lines);
  if (a.statusCode !== undefined) {
    const s = statusByCode(a.statusCode);
    lines.push("", `Status: ${a.statusCode} ${s?.name ?? ""}${s ? ` - ${s.meaning} Retry: ${s.retry}.` : ""}`);
  } else lines.push("", "No grpc-status was found in the response (the stream was cut or the server is not a gRPC-Web endpoint).");
  if (extra) lines.push(...extra(a, r.timeMs, r.status));
  return out(lines.join("\n") + "\n", "grpc-result.txt", "text/plain", {
    status: a.statusName ?? r.status,
    messages: a.dataFrames,
    timeMs: r.timeMs,
  });
}

const netBase = { kind: "network" as const, sensitive: true, limits: LIM_WEB };
const REQ_HINT = D(
  "The request message: JSON (needs the schema), `hex: 0a 03 61 62 63` raw bytes, or empty for an empty message.",
  "សារសំណើ៖ JSON (ត្រូវការ schema) byte ដើម `hex: 0a 03 61 62 63` ឬទទេសម្រាប់សារទទេ។",
);
const reqBox: ApiOption = { ...inputOpt, required: false, default: "", desc: REQ_HINT };
const S1 = { service: "demo.v1.Greeter", method: "SayHello", schema: SCHEMA, url: "https://api.example.com", dryRun: true };

/* ------------------------------------------------------------------ stream testers */

function streamTool(kind: "server" | "client" | "bidi") {
  const label = { server: "server streaming", client: "client streaming", bidi: "bidirectional streaming" }[kind];
  return fromBoth((text, o) => {
    const address = (o.str("address", "localhost:50051", false, null, 300) ?? "").trim();
    const service = (o.str("service", "demo.v1.Greeter", false, null, 300) ?? "").trim();
    const method = (o.str("method", "", true, null, 200) ?? "").trim();
    names(service, method);
    const schema = o.str("schema", "", false, null, 1_000_000) ?? "";
    const rpc = schemaRpc(schema, service, method);
    const messages = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"))
      .slice(0, 100);
    const lines = [`gRPC ${label} tester`, ""];
    const expected = { server: [false, true], client: [true, false], bidi: [true, true] }[kind];
    if (rpc.req !== undefined && (rpc.reqStream !== expected[0] || rpc.resStream !== expected[1]))
      lines.push(
        `! The schema declares ${service}/${method} as ${rpc.reqStream ? "client-streaming" : "unary request"} and ${rpc.resStream ? "server-streaming" : "unary response"}: that does not match a ${label} call.`,
        "",
      );
    lines.push("== Call shape ==");
    lines.push(
      kind === "server"
        ? "One request message, then the server sends 0..n response messages and finishes with trailers (grpc-status). The client may cancel at any time; DEADLINE_EXCEEDED applies to the whole stream."
        : kind === "client"
          ? "The client sends 1..n request messages and half-closes; the server answers with exactly one response message and trailers. A deadline covers the whole upload."
          : "Both sides send independently on one HTTP/2 stream until each half-closes; the server's trailers end the call. Order across the two directions is not defined, only within each.",
    );
    lines.push(
      "",
      "== Browser support ==",
      kind === "server"
        ? "gRPC-Web supports server streaming (frames arrive on one response): see the gRPC Client tool for a browser call."
        : "gRPC-Web has NO client or bidirectional streaming (fetch cannot stream a request body in all browsers and the protocol does not define it): use grpcurl or a native client.",
    );
    const s = emptyGrpcurl();
    s.address = address;
    s.plaintext = !/:443$/.test(address) && o.bool("plaintext", true);
    s.symbol = `${service}/${method}`;
    s.verbose = 1;
    s.maxTime = String(o.int("maxTime", 30, 1, 3600));
    for (const h of parseMetadataLines(o.str("metadata", "", false, null, 100000) ?? "")) s.headers.push(`${h.key}: ${h.value}`);
    const jsonMsgs = messages.filter((m) => /^[{[]/.test(m));
    if (kind === "server") s.data = jsonMsgs[0] ? JSON.stringify(JSON.parse(jsonMsgs[0])) : "{}";
    else s.data = "@";
    const red = o.bool("redact", true);
    lines.push("", "== grpcurl command ==");
    if (kind === "server" || !jsonMsgs.length) lines.push(writeGrpcurl(s, { redact: red, multiline: true }));
    else
      lines.push(
        `${writeGrpcurl(s, { redact: red, multiline: true })} <<'EOF'`,
        ...jsonMsgs.map((m) => JSON.stringify(JSON.parse(m))),
        "EOF",
        "# -d @ reads the messages from stdin until EOF; EOF = half-close of the request stream",
      );
    const frames: string[] = [];
    if (messages.length) {
      lines.push("", "== Frame simulation (request direction, gRPC wire format) ==");
      messages.forEach((m, i) => {
        void (async () => undefined)();
        frames.push(m);
        void i;
      });
    }
    return Promise.all(
      messages.map(async (m, i) => {
        try {
          const { bytes } = await messageBytes(m, schema, rpc.req ?? o.str("requestType", "") ?? "");
          return `#${i + 1} ${frameMessage(bytes).length} bytes: ${toHex(frameMessage(bytes).subarray(0, 40))}${bytes.length > 35 ? " ..." : ""}`;
        } catch (e) {
          return `#${i + 1} cannot encode: ${(e as Error).message}`;
        }
      }),
    ).then((fr) => {
      lines.push(...fr);
      if (kind === "client" || kind === "bidi")
        if (messages.length)
          lines.push(
            `Half-close after message ${messages.length}: the client sends END_STREAM (empty DATA frame with the END_STREAM flag).`,
          );
      const log = o.str("log", "", false, null, 500000) ?? "";
      if (log.trim()) {
        const a = analyzeGrpcurlLog(log);
        lines.push(
          "",
          "== Analysis of the pasted log ==",
          `Requests sent: ${a.sentCount ?? "unknown"}; responses received: ${a.responses}; headers: ${a.headers ? "yes" : "no"}; trailers: ${a.trailers ? "yes" : "no"}`,
          `Final status: ${a.statusCode ?? "not found"}${a.statusMessage ? ` (${a.statusMessage})` : ""}`,
        );
        const st = a.statusCode ? statusByName(a.statusCode) : undefined;
        if (st) lines.push(`${st.name}: ${st.meaning} Retry: ${st.retry}.`);
        if (kind === "server" && a.responses === 0 && a.statusCode === "OK")
          lines.push("Finding: the stream completed with OK but sent no message (an empty stream is legal; check the filter).");
        if (kind === "client" && a.responses > 1)
          lines.push(
            `Finding: ${a.responses} responses on a client-streaming call: only one is allowed, the server violates the contract.`,
          );
        if (kind === "client" && a.sentCount !== undefined && messages.length && a.sentCount !== messages.length)
          lines.push(`Finding: ${messages.length} message(s) were planned but the log says ${a.sentCount} were sent.`);
        if (a.statusCode === "DEADLINE_EXCEEDED")
          lines.push(
            "Finding: the deadline expired. For streams the deadline covers the whole call: raise -max-time or send keepalive messages.",
          );
        if (a.statusCode === "UNAVAILABLE")
          lines.push(
            "Finding: UNAVAILABLE mid-stream usually means a connection reset or proxy idle timeout: check keepalive (grpc.keepalive_time_ms) and load balancer timeouts.",
          );
        if (a.statusCode === "UNIMPLEMENTED")
          lines.push(
            "Finding: UNIMPLEMENTED means the path /package.Service/Method does not exist on the server: check the package and service name spelling.",
          );
      }
      lines.push(
        "",
        "== Checklist ==",
        "- Set a deadline (-max-time) so a stuck stream cannot hang forever.",
        "- Handle trailers: the status arrives only at the end, after all messages.",
        "- Use keepalive pings for long-lived streams; proxies drop idle HTTP/2 connections.",
        "- Respect flow control: a slow reader makes the sender block.",
      );
      return out(lines.join("\n") + "\n", "grpc-stream.txt", "text/plain", { messages: messages.length });
    });
  });
}
const streamOpts = (reqDesc: Pair): ApiOption[] => [
  { ...inputOpt, required: false, default: "", desc: reqDesc },
  textOpt(
    "address",
    "localhost:50051",
    D("Server address host:port for the grpcurl command.", "អាសយដ្ឋានម៉ាស៊ីនមេ host:port សម្រាប់ពាក្យបញ្ជា grpcurl។"),
  ),
  textOpt("service", "demo.v1.Greeter", D("Fully-qualified service name.", "ឈ្មោះ service ពេញលេញ។")),
  { ...textOpt("method", "", D("RPC method name.", "ឈ្មោះ rpc method។")), required: true },
  boolOpt(
    "plaintext",
    true,
    D("Use -plaintext (no TLS), typical for local servers.", "ប្រើ -plaintext (គ្មាន TLS) ធម្មតាសម្រាប់ server ក្នុងម៉ាស៊ីន។"),
  ),
  O.metadata,
  O.schema,
  O.requestType,
  numOpt("maxTime", 30, 1, 3600, D("grpcurl -max-time in seconds.", "grpcurl -max-time គិតជាវិនាទី។")),
  areaOpt(
    "log",
    "",
    D("Optional: paste the output of `grpcurl -v` to analyse the run.", "ជាជម្រើស៖ បិទភ្ជាប់លទ្ធផល `grpcurl -v` ដើម្បីវិភាគការដំណើរការ។"),
  ),
  O.redact,
];
const STREAM_LOG = `Resolved method descriptor:\nrpc Chat ( stream .demo.v1.HelloRequest ) returns ( stream .demo.v1.HelloReply );\n\nRequest metadata to send:\n(empty)\n\nResponse headers received:\ncontent-type: application/grpc\n\nResponse contents:\n{\n  "message": "Hello a"\n}\n\nResponse contents:\n{\n  "message": "Hello b"\n}\n\nResponse trailers received:\n(empty)\nSent 2 requests and received 2 responses`;
const STREAM_ERR = `Response contents:\n{\n  "message": "Hello a"\n}\n\nERROR:\n  Code: Unavailable\n  Message: transport is closing\nSent 3 requests and received 1 response`;

/* ------------------------------------------------------------------ the tools */

export const GRPC_ONLY: ApiToolMap = {
  "grpc-client": defineTool({
    nameKh: "កម្មវិធីភ្ញៀវ gRPC",
    desc: [
      "Call a gRPC method from the browser through gRPC-Web: JSON in, schema-driven encoding, 5-byte framing, response frames and trailers decoded back to JSON, with the status code explained.",
      "ហៅ gRPC method ពីកម្មវិធីរុករកតាម gRPC-Web៖ បញ្ចូល JSON អ៊ិនកូដតាម schema បន្ទះ ៥ byte ឌីកូដ frame ចម្លើយ និង trailers ត្រឡប់ជា JSON ជាមួយការពន្យល់កូដស្ថានភាព។",
    ],
    use: [
      "Use it against a service exposed through gRPC-Web (Envoy, grpc-web proxy, Connect); for native gRPC copy the printed grpcurl command.",
      "ប្រើជាមួយ service ដែលបង្ហាញតាម gRPC-Web (Envoy, grpc-web proxy, Connect) សម្រាប់ gRPC ដើមចម្លងពាក្យបញ្ជា grpcurl ដែលបោះពុម្ព។",
    ],
    ...netBase,
    options: [reqBox, ...CALL_OPTS],
    samples: [
      { input: '{"name":"Sokha"}', options: S1 },
      {
        input: "",
        options: {
          ...S1,
          method: "Watch",
          metadata: "authorization: Bearer tok-123\nx-request-id: r1",
          deadlineMs: 5000,
          url: "http://localhost:8080",
        },
      },
    ],
    related: ["grpc-request-builder", "grpc-unary-request-tester", "grpc-server-streaming-tester", "grpcurl-command-generator"],
    ui: { inputLanguage: "json", outputLanguage: "text" },
    run: fromBoth((text, o) => runCall(text, o, "gRPC client (gRPC-Web)")),
  }),

  "grpc-request-builder": defineTool({
    nameKh: "កម្មវិធីបង្កើតសំណើ gRPC",
    desc: [
      "Build a gRPC-Web request offline: JSON or raw bytes to protobuf, the 5-byte length-prefixed frame, base64 body for grpc-web-text, headers with grpc-timeout, and the cURL and grpcurl equivalents.",
      "បង្កើតសំណើ gRPC-Web ក្រៅបណ្តាញ៖ JSON ឬ byte ដើមទៅ protobuf frame ដែលមានបុព្វបទប្រវែង ៥ byte ខ្លឹមសារ base64 សម្រាប់ grpc-web-text header ជាមួយ grpc-timeout និង cURL និង grpcurl ស្មើគ្នា។",
    ],
    use: [
      "Use it to see exactly what goes on the wire or to hand the request to another tool; nothing is sent.",
      "ប្រើដើម្បីមើលអ្វីដែលទៅលើខ្សែពិតប្រាកដ ឬប្រគល់សំណើទៅឧបករណ៍ផ្សេង គ្មានអ្វីត្រូវបានផ្ញើទេ។",
    ],
    kind: "builder",
    sensitive: true,
    limits: LIM_WEB,
    options: [reqBox, O.url, O.service, O.method, O.metadata, O.schema, O.requestType, O.deadlineMs, O.redact],
    samples: [
      { input: '{"name":"Sokha"}', options: { ...S1 } },
      {
        input: "hex: 0a 05 53 6f 6b 68 61",
        options: {
          url: "http://localhost:8080",
          service: "demo.v1.Greeter",
          method: "SayHello",
          deadlineMs: 2500,
          metadata: "x-trace-bin: AQID",
        },
      },
    ],
    related: ["grpc-client", "json-to-protocol-buffers", "grpc-metadata-generator"],
    ui: { inputLanguage: "json", outputLanguage: "text" },
    run: fromBoth(async (text, o) => {
      const c = await buildCall(text, o);
      return out(planText(c, o, text, "gRPC request builder").join("\n") + "\n", "grpc-request.txt", "text/plain", {
        bytes: c.payload.length,
      });
    }),
  }),

  "grpc-request-tester": defineTool({
    nameKh: "ឧបករណ៍សាកល្បងសំណើ gRPC",
    desc: [
      "Call a gRPC-Web method and assert on the result: expected grpc-status, maximum latency, and a JSON subset the first response message must contain; prints PASS or FAIL per check.",
      "ហៅ gRPC-Web method ហើយបញ្ជាក់លទ្ធផល៖ grpc-status ដែលរំពឹង ពេលយឺតអតិបរមា និងសំណុំរងនៃ JSON ដែលសារចម្លើយទីមួយត្រូវមាន ហើយបោះពុម្ព PASS ឬ FAIL ក្នុងមួយការពិនិត្យ។",
    ],
    use: [
      "Use it as a smoke test of one endpoint; for repeated latency measurements use the unary request tester.",
      "ប្រើជាការសាកល្បងរហ័សនៃ endpoint មួយ សម្រាប់វាស់ពេលវេលាម្តងហើយម្តងទៀតប្រើឧបករណ៍សាកល្បង unary។",
    ],
    ...netBase,
    options: [
      reqBox,
      ...CALL_OPTS,
      selectOpt(
        "expectStatus",
        [...STATUS_CODES.map((s) => s.name)],
        "OK",
        D("The grpc-status the call must finish with.", "grpc-status ដែលការហៅត្រូវបញ្ចប់។"),
      ),
      numOpt(
        "maxLatencyMs",
        0,
        0,
        60000,
        D("Fail when slower than this, in ms (0 = no limit).", "បរាជ័យបើយឺតជាងនេះ គិតជា ms (0 = គ្មានដែនកំណត់)។"),
      ),
      areaOpt(
        "expectJson",
        "",
        D("JSON that the first response message must contain (subset match).", "JSON ដែលសារចម្លើយទីមួយត្រូវមាន (ផ្គូផ្គងសំណុំរង)។"),
      ),
    ],
    samples: [
      { input: '{"name":"Sokha"}', options: { ...S1, expectJson: '{"message":"Hello Sokha"}' } },
      { input: "", options: { ...S1, method: "Missing", expectStatus: "UNIMPLEMENTED", maxLatencyMs: 500 } },
    ],
    related: ["grpc-client", "grpc-unary-request-tester", "grpc-status-code-reference"],
    run: fromBoth((text, o) =>
      runCall(text, o, "gRPC request tester", (a, ms) => {
        const lines = ["", "== Assertions =="];
        const want = o.str("expectStatus", "OK") ?? "OK";
        lines.push(`${a.statusName === want ? "PASS" : "FAIL"}  status ${a.statusName ?? "none"} (expected ${want})`);
        const lim = o.int("maxLatencyMs", 0, 0, 60000);
        if (lim > 0) lines.push(`${ms <= lim ? "PASS" : "FAIL"}  latency ${ms} ms (limit ${lim} ms)`);
        const ej = (o.str("expectJson", "", false, null, 100000) ?? "").trim();
        if (ej) {
          const subset = (exp: unknown, act: unknown): boolean =>
            exp && typeof exp === "object" && act && typeof act === "object"
              ? Object.entries(exp as object).every(
                  ([k, v]) => Object.prototype.hasOwnProperty.call(act, k) && subset(v, (act as Record<string, unknown>)[k]),
                )
              : exp === act;
          lines.push(
            `${a.messages[0] !== undefined && subset(parseJson(ej), a.messages[0]) ? "PASS" : "FAIL"}  first message contains the expected JSON`,
          );
        }
        return lines;
      }),
    ),
  }),

  "grpc-unary-request-tester": defineTool({
    nameKh: "ឧបករណ៍សាកល្បងសំណើ gRPC Unary",
    desc: [
      "Call one unary gRPC-Web method several times (sequentially, at most 10) and report latency min, average and max, the status of each call and whether the answers are identical.",
      "ហៅ unary gRPC-Web method មួយច្រើនដង (តាមលំដាប់ អតិបរមា ១០) ហើយរាយការណ៍ពេលយឺត តូចបំផុត មធ្យម ធំបំផុត ស្ថានភាពនៃការហៅនីមួយៗ និងថាតើចម្លើយដូចគ្នាឬអត់។",
    ],
    use: [
      "Use it to compare cold and warm latency or to check idempotency of a read call; it is not a load tester (the cap protects the server).",
      "ប្រើដើម្បីប្រៀបធៀបពេលយឺតត្រជាក់ និងក្តៅ ឬពិនិត្យ idempotency នៃការហៅអាន វាមិនមែនជាឧបករណ៍សាកល្បងបន្ទុកទេ (ដែនកំណត់ការពារម៉ាស៊ីនមេ)។",
    ],
    ...netBase,
    options: [reqBox, ...CALL_OPTS, numOpt("repeat", 3, 1, 10, D("Number of sequential calls (1 to 10).", "ចំនួនការហៅតាមលំដាប់ (១ ដល់ ១០)។"))],
    samples: [
      { input: '{"name":"Sokha"}', options: S1 },
      { input: '{"name":"A"}', options: { ...S1, repeat: 5, deadlineMs: 3000 } },
    ],
    related: ["grpc-client", "grpc-request-tester"],
    run: fromBoth(async (text, o) => {
      const repeat = o.int("repeat", 3, 1, 10);
      if (o.bool("dryRun", false)) return runCall(text, o, `gRPC unary request tester (${repeat} sequential call(s) planned)`);
      const c = await buildCall(text, o);
      const times: number[] = [];
      const rows: string[] = [];
      const bodies = new Set<string>();
      for (let i = 0; i < repeat; i++) {
        const r = await sendRequest(specOf(c), {
          timeoutMs: o.int("timeoutMs", 15000, 500, 30000),
          followRedirects: false,
          ...(grpcHooks.fetchImpl ? { fetchImpl: grpcHooks.fetchImpl } : {}),
        });
        if (isFailure(r)) {
          rows.push(`#${i + 1}: failed (${r.kind}) after ${r.timeMs} ms: ${r.message}`);
          continue;
        }
        times.push(r.timeMs);
        bodies.add(r.bodyText.trim());
        let st = r.headers.find((h) => h.name === "grpc-status")?.value;
        if (st === undefined) {
          try {
            const a = await analyzeResponseBytes(decodeB64Chunks(r.bodyText), c.schema, c.resType);
            st = a.statusCode !== undefined ? String(a.statusCode) : undefined;
          } catch {
            /* unreadable body */
          }
        }
        rows.push(
          `#${i + 1}: HTTP ${r.status}, grpc-status ${st ?? "?"}${st !== undefined ? " " + (statusByCode(Number(st))?.name ?? "") : ""}, ${r.timeMs} ms`,
        );
      }
      const lines = [...planText(c, o, text, "gRPC unary request tester"), "", "== Calls ==", ...rows];
      if (times.length)
        lines.push(
          "",
          `Latency: min ${Math.min(...times)} ms, avg ${Math.round(times.reduce((a, b) => a + b, 0) / times.length)} ms, max ${Math.max(...times)} ms over ${times.length} call(s). The first call includes connection setup.`,
          bodies.size === 1 ? "All answers are byte-identical." : `${bodies.size} different answers were received.`,
        );
      else lines.push("", CORS_NOTE[0]);
      return out(lines.join("\n") + "\n", "grpc-unary.txt", "text/plain", { calls: times.length });
    }),
  }),

  "grpc-server-streaming-tester": defineTool({
    nameKh: "ឧបករណ៍សាកល្បង gRPC Server Streaming",
    desc: [
      "Call a server-streaming method through gRPC-Web, count the streamed messages, check the trailers, or only build the grpcurl command and analyse a pasted `grpcurl -v` log.",
      "ហៅ method server-streaming តាម gRPC-Web រាប់សារដែលស្ទ្រីម ពិនិត្យ trailers ឬគ្រាន់តែបង្កើតពាក្យបញ្ជា grpcurl និងវិភាគកំណត់ហេតុ `grpcurl -v` ដែលបានបិទភ្ជាប់។",
    ],
    use: [
      "Use it for watch/subscribe style calls; the browser reads the stream until it ends or the timeout, so very long streams need grpcurl.",
      "ប្រើសម្រាប់ការហៅរបៀប watch/subscribe កម្មវិធីរុករកអាន stream រហូតដល់ចប់ ឬអស់ពេល ដូច្នេះ stream វែងខ្លាំងត្រូវការ grpcurl។",
    ],
    ...netBase,
    options: [
      reqBox,
      ...CALL_OPTS,
      numOpt("minMessages", 1, 0, 1000, D("Minimum number of streamed messages expected.", "ចំនួនសារស្ទ្រីមអប្បបរមាដែលរំពឹង។")),
      areaOpt(
        "log",
        "",
        D("Optional: a pasted `grpcurl -v` log to analyse instead of calling.", "ជាជម្រើស៖ កំណត់ហេតុ `grpcurl -v` ដែលបិទភ្ជាប់ដើម្បីវិភាគជំនួសការហៅ។"),
      ),
    ],
    samples: [
      { input: '{"name":"Sokha"}', options: { ...S1, method: "Watch" } },
      { input: '{"name":"Sokha"}', options: { ...S1, method: "Watch", minMessages: 3, log: STREAM_LOG, deadlineMs: 10000 } },
    ],
    related: ["grpc-client", "grpc-client-streaming-tester", "grpc-bidirectional-streaming-tester"],
    run: fromBoth(async (text, o) => {
      const log = o.str("log", "", false, null, 500000) ?? "";
      const res = await runCall(text, o, "gRPC server streaming tester", (a) => [
        `${a.dataFrames >= o.int("minMessages", 1, 0, 1000) ? "PASS" : "FAIL"}  ${a.dataFrames} message(s) streamed (expected at least ${o.int("minMessages", 1, 0, 1000)})`,
      ]);
      if (!log.trim()) return res;
      const a = analyzeGrpcurlLog(log);
      return out(
        `${res.text}\n== Analysis of the pasted log ==\nresponses: ${a.responses}, headers: ${a.headers}, trailers: ${a.trailers}, status: ${a.statusCode ?? "not found"}${a.statusMessage ? ` (${a.statusMessage})` : ""}\n${a.responses >= o.int("minMessages", 1, 0, 1000) ? "PASS" : "FAIL"}  log contains ${a.responses} message(s)\n`,
        "grpc-result.txt",
        "text/plain",
        { messages: a.responses },
      );
    }),
  }),

  "grpc-client-streaming-tester": defineTool({
    nameKh: "ឧបករណ៍សាកល្បង gRPC Client Streaming",
    desc: [
      "Plan a client-streaming call: the grpcurl command with the messages on stdin, the exact length-prefixed frames of each request message, half-close semantics and an analysis of a pasted `grpcurl -v` log.",
      "រៀបចំផែនការហៅ client-streaming៖ ពាក្យបញ្ជា grpcurl ជាមួយសារលើ stdin frame មានបុព្វបទប្រវែងពិតប្រាកដនៃសារសំណើនីមួយៗ និយមន័យ half-close និងការវិភាគកំណត់ហេតុ `grpcurl -v`។",
    ],
    use: [
      "Use it because a browser cannot do client streaming: this tool is a honest simulator and log analyser, it never sends anything.",
      "ប្រើព្រោះកម្មវិធីរុករកមិនអាចធ្វើ client streaming បាន៖ ឧបករណ៍នេះជាកម្មវិធីក្លែងធ្វើ និងវិភាគកំណត់ហេតុដោយស្មោះត្រង់ វាមិនផ្ញើអ្វីទេ។",
    ],
    kind: "inspector",
    sensitive: true,
    limits: LIM_WEB,
    options: streamOpts(D("Request messages, one JSON per line (or `hex: ...`).", "សារសំណើ JSON មួយក្នុងមួយបន្ទាត់ (ឬ `hex: ...`)។")),
    samples: [
      { input: '{"name":"a"}\n{"name":"b"}', options: { method: "Upload", schema: SCHEMA } },
      {
        input: "hex: 0a 01 61\nhex: 0a 01 62\nhex: 0a 01 63",
        options: { method: "Upload", address: "api.example.com:443", log: STREAM_ERR, metadata: "authorization: Bearer abc" },
      },
    ],
    related: ["grpc-server-streaming-tester", "grpc-bidirectional-streaming-tester", "grpcurl-command-generator"],
    run: streamTool("client"),
  }),

  "grpc-bidirectional-streaming-tester": defineTool({
    nameKh: "ឧបករណ៍សាកល្បង gRPC Bidirectional Streaming",
    desc: [
      "Plan a bidirectional streaming call: grpcurl command with stdin messages, request frames, ordering and half-close rules, and an analysis of a pasted log (sent vs received counts, trailers, final status).",
      "រៀបចំផែនការហៅ bidirectional streaming៖ ពាក្យបញ្ជា grpcurl ជាមួយសារ stdin frame សំណើ ច្បាប់លំដាប់ និង half-close និងការវិភាគកំណត់ហេតុ (ចំនួនផ្ញើធៀបទទួល trailers ស្ថានភាពចុងក្រោយ)។",
    ],
    use: [
      "Use it for chat/echo style RPCs; a browser cannot open them, so the tool simulates the frames and explains a captured session honestly.",
      "ប្រើសម្រាប់ RPC របៀប chat/echo កម្មវិធីរុករកមិនអាចបើកបាន ដូច្នេះឧបករណ៍ក្លែងធ្វើ frame និងពន្យល់សម័យដែលបានចាប់ដោយស្មោះត្រង់។",
    ],
    kind: "inspector",
    sensitive: true,
    limits: LIM_WEB,
    options: streamOpts(D("Request messages, one JSON per line (or `hex: ...`).", "សារសំណើ JSON មួយក្នុងមួយបន្ទាត់ (ឬ `hex: ...`)។")),
    samples: [
      { input: '{"name":"a"}\n{"name":"b"}', options: { method: "Chat", schema: SCHEMA, log: STREAM_LOG } },
      { input: "", options: { method: "Chat", address: "api.example.com:443", log: STREAM_ERR } },
    ],
    related: ["grpc-client-streaming-tester", "grpc-server-streaming-tester", "grpc-status-code-reference"],
    run: streamTool("bidi"),
  }),

  "grpc-response-viewer": defineTool({
    nameKh: "កម្មវិធីមើលចម្លើយ gRPC",
    desc: [
      "Decode a captured gRPC-Web response (grpc-web-text base64 or hex frames): frame flags and lengths, each message as JSON (with a schema) or a raw field tree, trailers and the explained grpc-status.",
      "ឌីកូដចម្លើយ gRPC-Web ដែលបានចាប់ (grpc-web-text base64 ឬ frame hex)៖ flag និងប្រវែង frame សារនីមួយៗជា JSON (ជាមួយ schema) ឬដើមឈើវាលដើម trailers និង grpc-status ដែលបានពន្យល់។",
    ],
    use: [
      "Use it to read the body copied from DevTools or curl output when a gRPC-Web call misbehaves; hostile or truncated frames are reported, never crash.",
      "ប្រើដើម្បីអានខ្លឹមសារដែលចម្លងពី DevTools ឬ curl នៅពេលការហៅ gRPC-Web ខុសប្រក្រតី frame ខូច ឬខ្វះត្រូវបានរាយការណ៍ មិនគាំងទេ។",
    ],
    kind: "parser",
    options: [
      {
        ...inputOpt,
        desc: D("The response body: base64 (grpc-web-text) or hex of the frames.", "ខ្លឹមសារចម្លើយ៖ base64 (grpc-web-text) ឬ hex នៃ frame។"),
      },
      O.schema,
      O.responseType,
    ],
    samples: [
      { input: "AAAAAAcKBUhlbGxvgAAAABBncnBjLXN0YXR1czogMA0K" },
      {
        input:
          "00 00 00 00 07 0a 05 48 65 6c 6c 6f 80 00 00 00 2e 67 72 70 63 2d 73 74 61 74 75 73 3a 20 35 0d 0a 67 72 70 63 2d 6d 65 73 73 61 67 65 3a 20 6e 6f 74 25 32 30 66 6f 75 6e 64 0d 0a",
        options: { schema: SCHEMA, responseType: "HelloReply" },
      },
    ],
    limits: LIM_WEB,
    related: ["grpc-client", "protocol-buffers-to-json", "grpc-status-code-reference"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromText(async (text, o) => {
      const bytes = decodeBodyAuto(text);
      const a = await analyzeResponseBytes(bytes, o.str("schema", "", false, null, 1_000_000) ?? "", o.str("responseType", "") ?? "");
      const st = a.statusCode !== undefined ? statusByCode(a.statusCode) : undefined;
      const lines = [
        `Bytes: ${bytes.length}`,
        ...describeFrames(bytes),
        "",
        ...a.lines,
        "",
        st
          ? `Status ${st.code} ${st.name}: ${st.meaning} Suggested HTTP: ${st.http}. Retry: ${st.retry}.`
          : "No grpc-status trailer in this body (a trailers-only response carries it in the HTTP headers).",
      ];
      return out(lines.join("\n") + "\n", "grpc-response.txt", "text/plain", { messages: a.dataFrames });
    }),
  }),

  "grpc-metadata-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត metadata gRPC",
    desc: [
      "Build and validate call metadata: reserved header and grpc- prefix rules, -bin suffix base64 values, grpc-timeout units, then grpcurl flags, gRPC-Web headers and Go, Java, Node and Python snippets.",
      "បង្កើត និងផ្ទៀងផ្ទាត់ metadata ការហៅ៖ ច្បាប់ header ដែលកក់ និងបុព្វបទ grpc- តម្លៃ base64 នៃបច្ច័យ -bin ឯកតា grpc-timeout បន្ទាប់មកទង់ grpcurl header gRPC-Web និងកូដ Go, Java, Node និង Python។",
    ],
    use: [
      "Use it before wiring auth or tracing headers into a client: it rejects keys the library owns and values the transport cannot carry.",
      "ប្រើមុនភ្ជាប់ header auth ឬ tracing ទៅ client៖ វាបដិសេធ key ដែល library ជាម្ចាស់ និងតម្លៃដែល transport មិនអាចដឹកជញ្ជូន។",
    ],
    kind: "builder",
    sensitive: true,
    options: [
      { ...inputOpt, desc: D("Metadata, one `key: value` per line.", "metadata មួយ `key: value` ក្នុងមួយបន្ទាត់។") },
      numOpt(
        "deadlineMs",
        0,
        0,
        3_600_000,
        D("Add grpc-timeout for this deadline in ms (0 = none).", "បន្ថែម grpc-timeout សម្រាប់ពេលកំណត់នេះ គិតជា ms (0 = គ្មាន)។"),
      ),
      textOpt("bearerToken", "", D("Optional: adds `authorization: Bearer <token>`.", "ជាជម្រើស៖ បន្ថែម `authorization: Bearer <token>`។")),
      O.redact,
    ],
    samples: [
      { input: "x-request-id: r-42\nx-tenant: acme" },
      { input: "x-trace-bin: AQIDBA==\nx-user: sok", options: { deadlineMs: 2500, bearerToken: "tok_live_123" } },
    ],
    related: ["grpc-metadata-inspector", "grpc-request-builder", "grpcurl-command-generator"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromText((text, o) => {
      const entries = parseMetadataLines(text);
      const tok = o.str("bearerToken", "") ?? "";
      if (tok) entries.push({ key: "authorization", value: `Bearer ${tok}`, binary: false });
      const dl = o.int("deadlineMs", 0, 0, 3_600_000);
      const red = o.bool("redact", true);
      const shown = (e: { key: string; value: string }) =>
        red && /^(authorization|cookie|x-api-key)$/.test(e.key) ? "<REDACTED>" : e.value;
      const lines = ["== Validation =="];
      let errors = 0;
      for (const e of entries) {
        const iss = checkMetadata(e.key, e.value);
        errors += iss.filter((i) => i.level === "error").length;
        lines.push(
          `${iss.some((i) => i.level === "error") ? "INVALID" : "ok     "}  ${e.key}${e.binary ? " (binary)" : ""}${iss.map((i) => `\n         ${i.level}: ${i.message}`).join("")}`,
        );
      }
      if (dl > 0)
        lines.push(
          `ok       grpc-timeout: ${formatTimeout(dl)} (set by the client library from the deadline, do not send it as metadata in native clients)`,
        );
      const good = entries.filter((e) => !checkMetadata(e.key, e.value).some((i) => i.level === "error"));
      const q = (s: string) => JSON.stringify(s);
      lines.push(
        "",
        "== grpcurl ==",
        good.map((e) => `-H ${shq(`${e.key}: ${shown(e)}`)}`).join(" ") || "(none)",
        "",
        "== gRPC-Web / HTTP headers ==",
        ...good.map((e) => `${e.key}: ${shown(e)}`),
        ...(dl > 0 ? [`grpc-timeout: ${formatTimeout(dl)}`] : []),
      );
      const txt = good.filter((e) => !e.binary);
      lines.push(
        "",
        "== Go ==",
        `md := metadata.Pairs(${txt.map((e) => `${q(e.key)}, ${q(shown(e))}`).join(", ")})`,
        "ctx := metadata.NewOutgoingContext(ctx, md)",
      );
      lines.push(
        "",
        "== Java ==",
        "Metadata md = new Metadata();",
        ...txt.map((e) => `md.put(Metadata.Key.of(${q(e.key)}, Metadata.ASCII_STRING_MARSHALLER), ${q(shown(e))});`),
        "stub = MetadataUtils.attachHeaders(stub, md);",
      );
      lines.push(
        "",
        "== Node.js (@grpc/grpc-js) ==",
        "const md = new grpc.Metadata();",
        ...good.map((e) => `md.add(${q(e.key)}, ${e.binary ? `Buffer.from(${q(e.value)}, "base64")` : q(shown(e))});`),
      );
      lines.push(
        "",
        "== Python ==",
        `metadata = [${txt.map((e) => `(${q(e.key)}, ${q(shown(e))})`).join(", ")}]`,
        "stub.Method(request, metadata=metadata)",
      );
      return out(lines.join("\n") + "\n", "grpc-metadata.txt", "text/plain", { entries: entries.length, errors });
    }),
  }),

  "grpc-metadata-inspector": defineTool({
    nameKh: "កម្មវិធីត្រួតពិនិត្យ metadata gRPC",
    desc: [
      "Inspect pasted headers or trailers (HTTP/2 or `grpcurl -v` output): classify each entry as pseudo, reserved, protocol or custom, decode -bin values, grpc-timeout and grpc-status, and flag invalid keys and values.",
      "ត្រួតពិនិត្យ header ឬ trailers ដែលបានបិទភ្ជាប់ (HTTP/2 ឬលទ្ធផល `grpcurl -v`)៖ ចាត់ថ្នាក់ pseudo, reserved, protocol ឬផ្ទាល់ខ្លួន ឌីកូដតម្លៃ -bin, grpc-timeout និង grpc-status ហើយបង្ហាញ key និងតម្លៃមិនត្រឹមត្រូវ។",
    ],
    use: [
      "Use it to understand what a server or proxy actually returned, for example grpc-status-details-bin (a google.rpc.Status) or a malformed content-type.",
      "ប្រើដើម្បីយល់ពីអ្វីដែលម៉ាស៊ីនមេ ឬ proxy ពិតជាត្រឡប់ ឧទាហរណ៍ grpc-status-details-bin (google.rpc.Status) ឬ content-type ខុស។",
    ],
    kind: "parser",
    sensitive: true,
    options: [
      {
        ...inputOpt,
        desc: D("Pasted headers/trailers, one `name: value` per line.", "header/trailers ដែលបានបិទភ្ជាប់ មួយ `name: value` ក្នុងមួយបន្ទាត់។"),
      },
    ],
    samples: [
      { input: "content-type: application/grpc+proto\ngrpc-status: 14\ngrpc-message: connection%20reset\nx-request-id: abc" },
      {
        input:
          ":status: 200\ncontent-type: application/grpc-web-text\ngrpc-timeout: 5S\ngrpc-encoding: gzip\nx-trace-bin: AQID\nGRPC-Custom: A\nauthorization: Bearer abc\ngrpc-status-details-bin: CAUSBm1pc3Npbmc",
      },
    ],
    related: ["grpc-metadata-generator", "grpc-response-viewer", "grpc-status-code-reference"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromText((text) => {
      const lines: string[] = [];
      let bad = 0;
      for (const raw of text.split(/\r?\n/).slice(0, 500)) {
        const m = /^\s*(:?[^\s:][^:]*?)\s*:\s*(.*?)\s*$/.exec(raw.startsWith(":") ? raw.replace(/^:/, "\u0001") : raw) ?? null;
        if (!m) continue;
        const key = m[1].replace("\u0001", ":");
        const value = m[2];
        const lower = key.toLowerCase();
        const cls = key.startsWith(":")
          ? "pseudo-header"
          : lower.startsWith("grpc-")
            ? "protocol (grpc-)"
            : ["content-type", "te", "user-agent", "accept-encoding"].includes(lower)
              ? "HTTP/2 or protocol"
              : "custom metadata";
        const iss = key.startsWith(":")
          ? []
          : checkMetadata(lower, value).filter((i) => i.level !== "info" && !(i.message.includes("reserved") && cls !== "custom metadata"));
        if (/[A-Z]/.test(key) && !key.startsWith(":"))
          iss.push({ level: "warning", key, message: "uppercase letters: HTTP/2 requires lowercase names" });
        bad += iss.filter((i) => i.level === "error").length;
        lines.push(`${key}: ${lower.includes("authorization") || lower === "cookie" ? "<sensitive>" : value}   [${cls}]`);
        if (lower === "grpc-status" && /^\d+$/.test(value))
          lines.push(`    status ${value} = ${statusByCode(Number(value))?.name ?? "unknown code"}`);
        if (lower === "grpc-message") lines.push(`    decoded: ${grpcPercentDecode(value)}`);
        if (lower === "grpc-timeout") {
          const t = parseTimeout(value);
          lines.push("ms" in t ? `    deadline: ${t.ms} ms` : `    ${t.error}`);
        }
        if (lower === "content-type")
          lines.push(
            /^application\/grpc(-web(-text)?)?(\+(proto|json))?$/.test(value.split(";")[0].trim())
              ? "    valid gRPC content-type"
              : "    not a gRPC content-type (application/grpc[+proto|+json], application/grpc-web[-text][+proto])",
          );
        if (lower === "grpc-encoding") lines.push(`    message compression: ${value}`);
        if (lower.endsWith("-bin") && /^[A-Za-z0-9+/_-]*={0,2}$/.test(value)) {
          try {
            const b = bytesFromText(value, "base64");
            lines.push(
              `    ${b.length} byte(s): ${toHex(b.subarray(0, 32))}${
                lower === "grpc-status-details-bin"
                  ? "\n" +
                    wireText(decodeWire(b))
                      .split("\n")
                      .map((l) => "      " + l)
                      .join("\n") +
                    "\n      (google.rpc.Status: 1 code, 2 message, 3 details[Any])"
                  : ""
              }`,
            );
          } catch {
            lines.push("    not decodable as base64 or protobuf");
          }
        }
        for (const i of iss) lines.push(`    ${i.level.toUpperCase()}: ${i.message}`);
      }
      if (!lines.length) fail("MISSING_INPUT", ["No `name: value` header lines were found.", "រកមិនឃើញបន្ទាត់ header `name: value` ទេ។"]);
      return out(lines.join("\n") + "\n", "grpc-metadata-report.txt", "text/plain", { problems: bad });
    }),
  }),

  "grpc-server-reflection-viewer": defineTool({
    nameKh: "កម្មវិធីមើល gRPC Server Reflection",
    desc: [
      "Read pasted reflection results: `grpcurl list`, `list Service`, `describe` output or a FileDescriptorSet JSON; get a service and method tree, a reconstructed .proto and ready-to-run grpcurl commands.",
      "អានលទ្ធផល reflection ដែលបានបិទភ្ជាប់៖ `grpcurl list`, `list Service`, លទ្ធផល `describe` ឬ FileDescriptorSet JSON ទទួលបានដើមឈើ service និង method .proto ដែលសាងសង់ឡើងវិញ និងពាក្យបញ្ជា grpcurl រួចរាល់។",
    ],
    use: [
      "Use it because a browser cannot call the reflection service itself (native gRPC): run grpcurl, paste the output here and explore it.",
      "ប្រើព្រោះកម្មវិធីរុករកមិនអាចហៅ reflection service ដោយខ្លួនឯងបាន (gRPC ដើម)៖ ដំណើរការ grpcurl បិទភ្ជាប់លទ្ធផលនៅទីនេះ ហើយរុករក។",
    ],
    kind: "inspector",
    options: [
      {
        ...inputOpt,
        desc: D(
          "Output of grpcurl list/describe, or a FileDescriptorSet as JSON.",
          "លទ្ធផលនៃ grpcurl list/describe ឬ FileDescriptorSet ជា JSON។",
        ),
      },
      textOpt(
        "address",
        "localhost:50051",
        D("Server address used in the generated grpcurl commands.", "អាសយដ្ឋានម៉ាស៊ីនមេដែលប្រើក្នុងពាក្យបញ្ជា grpcurl ដែលបានបង្កើត។"),
      ),
      boolOpt("plaintext", true, D("Add -plaintext to the commands.", "បន្ថែម -plaintext ទៅពាក្យបញ្ជា។")),
    ],
    samples: [
      { input: "demo.v1.Greeter\ngrpc.reflection.v1alpha.ServerReflection\ngrpc.health.v1.Health" },
      {
        input:
          '{"file":[{"name":"demo.proto","package":"demo.v1","syntax":"proto3","messageType":[{"name":"HelloRequest","field":[{"name":"name","number":1,"label":"LABEL_OPTIONAL","type":"TYPE_STRING"}]},{"name":"HelloReply","field":[{"name":"message","number":1,"label":"LABEL_OPTIONAL","type":"TYPE_STRING"}]}],"service":[{"name":"Greeter","method":[{"name":"SayHello","inputType":".demo.v1.HelloRequest","outputType":".demo.v1.HelloReply"},{"name":"Watch","inputType":".demo.v1.HelloRequest","outputType":".demo.v1.HelloReply","serverStreaming":true}]}]}]}',
        options: { address: "api.example.com:443", plaintext: false },
      },
    ],
    limits: LIM_WEB,
    related: ["grpcurl-command-generator", "protocol-buffers-viewer"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: fromText((text, o) => {
      const r = parseReflection(text);
      const addr = o.str("address", "localhost:50051", false, null, 300) ?? "localhost:50051";
      const pt = o.bool("plaintext", true);
      const base = (extra: string) => `grpcurl ${pt ? "-plaintext " : ""}${shq(addr)} ${extra}`;
      const lines: string[] = [];
      if (r.kind === "list") {
        const l = r.list ?? [];
        const isMethod = l.length > 0 && l.every((x) => x.split(".").length > 2 && /^[A-Z]/.test(x.split(".").pop() ?? ""));
        lines.push(`Reflection list (${l.length} name(s))`);
        for (const n of l) {
          const internal = /^grpc\.(reflection|health|channelz|binlog)/.test(n);
          lines.push(`  ${n}${internal ? "  (infrastructure service)" : ""}`, `      ${base(`describe ${shq(n)}`)}`);
          if (isMethod) lines.push(`      ${base(`${shq(n.replace(/\.([^.]+)$/, "/$1"))}`)}`);
        }
        lines.push("", "Next: `grpcurl list <service>` shows its methods, `describe <name>` its schema.");
      } else {
        const proto = r.proto ?? "";
        let f;
        try {
          f = parseProto(proto);
        } catch (e) {
          if (e instanceof ProtoSyntaxError)
            return fail(
              "PROTO_SYNTAX",
              ["Cannot read the described schema at line {l}, column {c}: {m}.", "មិនអាចអាន schema ដែលបានពិពណ៌នានៅបន្ទាត់ {l} ជួរឈរ {c}៖ {m}។"],
              { l: e.line, c: e.col, m: e.message },
            );
          throw e;
        }
        lines.push(r.kind === "descriptor-json" ? `FileDescriptorSet with ${r.files} file(s)` : "grpcurl describe output", "");
        for (const s of topServices(f)) {
          const full = `${f.package ? f.package + "." : ""}${s.name}`;
          lines.push(`service ${full}`);
          for (const m of s.rpcs) {
            const sh =
              m.reqStream && m.resStream
                ? "bidirectional streaming"
                : m.reqStream
                  ? "client streaming"
                  : m.resStream
                    ? "server streaming"
                    : "unary";
            lines.push(
              `  rpc ${m.name} (${m.reqStream ? "stream " : ""}${m.req}) -> (${m.resStream ? "stream " : ""}${m.res})  [${sh}]`,
              `      ${base(`-d '{}' ${shq(`${full}/${m.name}`)}`)}`,
            );
          }
        }
        lines.push("", "== Reconstructed .proto ==", proto.trimEnd());
      }
      return out(lines.join("\n") + "\n", "reflection.txt", "text/plain", { kind: r.kind });
    }),
  }),

  "grpcurl-command-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើតពាក្យបញ្ជា gRPCurl",
    desc: [
      "Generate a correct, shell-safe grpcurl command for call, list or describe: TLS or plaintext, certificates, headers, JSON data (or stdin for streams), proto files or reflection, timeouts and output flags.",
      "បង្កើតពាក្យបញ្ជា grpcurl ត្រឹមត្រូវ សុវត្ថិភាព shell សម្រាប់ call, list ឬ describe៖ TLS ឬ plaintext វិញ្ញាបនបត្រ header ទិន្នន័យ JSON (ឬ stdin សម្រាប់ stream) ឯកសារ proto ឬ reflection ពេលវេលា និងទង់លទ្ធផល។",
    ],
    use: [
      "Use it to produce the command for native gRPC calls, which a browser cannot make; every value is quoted so a hostile name or JSON cannot inject shell code.",
      "ប្រើដើម្បីបង្កើតពាក្យបញ្ជាសម្រាប់ការហៅ gRPC ដើមដែលកម្មវិធីរុករកមិនអាចធ្វើ គ្រប់តម្លៃត្រូវបានដាក់សញ្ញាសម្រង់ ដូច្នេះឈ្មោះ ឬ JSON អាក្រក់មិនអាចបញ្ចូលកូដ shell បានទេ។",
    ],
    kind: "builder",
    sensitive: true,
    options: [
      {
        ...inputOpt,
        required: false,
        default: "",
        desc: D(
          "Request message as JSON (leave empty for `{}`; for streams use @ to read stdin).",
          "សារសំណើជា JSON (ទុកទទេសម្រាប់ `{}`; សម្រាប់ stream ប្រើ @ ដើម្បីអាន stdin)។",
        ),
      },
      selectOpt(
        "action",
        ["call", "list", "describe"],
        "call",
        D(
          "What to do: call a method, list services/methods, or describe a symbol.",
          "អ្វីដែលត្រូវធ្វើ៖ ហៅ method រាយ service/method ឬពិពណ៌នានិមិត្តសញ្ញា។",
        ),
      ),
      { ...textOpt("address", "localhost:50051", D("Server address host:port.", "អាសយដ្ឋានម៉ាស៊ីនមេ host:port។")), required: true },
      textOpt(
        "symbol",
        "",
        D(
          "Method (pkg.Service/Method) for call, service or message name for list/describe.",
          "method (pkg.Service/Method) សម្រាប់ call, ឈ្មោះ service ឬ message សម្រាប់ list/describe។",
        ),
      ),
      selectOpt(
        "tls",
        ["plaintext", "tls", "insecure"],
        "tls",
        D(
          "plaintext = no TLS, tls = verify certificates, insecure = TLS without verification (testing only).",
          "plaintext = គ្មាន TLS tls = ផ្ទៀងផ្ទាត់វិញ្ញាបនបត្រ insecure = TLS គ្មានការផ្ទៀងផ្ទាត់ (សាកល្បងតែប៉ុណ្ណោះ)។",
        ),
      ),
      textOpt("cacert", "", D("Path of the CA certificate file.", "ផ្លូវឯកសារវិញ្ញាបនបត្រ CA។")),
      textOpt("cert", "", D("Path of the client certificate (mutual TLS).", "ផ្លូវវិញ្ញាបនបត្រ client (mutual TLS)។")),
      textOpt("keyFile", "", D("Path of the client private key.", "ផ្លូវសោឯកជន client។")),
      O.metadata,
      textOpt(
        "proto",
        "",
        D(
          "Proto file path(s), comma separated (otherwise server reflection is used).",
          "ផ្លូវឯកសារ proto ញែកដោយក្បៀស (បើមិនដូច្នេះប្រើ server reflection)។",
        ),
      ),
      textOpt("importPath", "", D("Import path(s) for proto files, comma separated.", "ផ្លូវ import សម្រាប់ឯកសារ proto ញែកដោយក្បៀស។")),
      textOpt("authority", "", D("Override the :authority header.", "ជំនួស header :authority។")),
      numOpt("maxTime", 0, 0, 86400, D("Total time limit in seconds (0 = none).", "ដែនកំណត់ពេលវេលាសរុបគិតជាវិនាទី (0 = គ្មាន)។")),
      boolOpt("verbose", false, D("Add -v (headers, trailers and counts).", "បន្ថែម -v (header trailers និងចំនួន)។")),
      boolOpt("emitDefaults", false, D("Print default values in JSON output.", "បោះពុម្ពតម្លៃលំនាំដើមក្នុងលទ្ធផល JSON។")),
      boolOpt("multiline", true, D("Break the command over several lines.", "បំបែកពាក្យបញ្ជាច្រើនបន្ទាត់។")),
      O.redact,
    ],
    samples: [
      { input: '{"name":"Sokha"}', options: { address: "localhost:50051", symbol: "demo.v1.Greeter/SayHello", tls: "plaintext" } },
      {
        input: "@",
        options: {
          address: "api.example.com:443",
          symbol: "demo.v1.Greeter/Chat",
          metadata: "authorization: Bearer tok_123",
          cacert: "/etc/ssl/ca.pem",
          maxTime: 30,
          verbose: true,
        },
      },
    ],
    limits: [
      "grpcurl must be installed; flags follow grpcurl 1.8+. The command is generated, never executed.",
      "ត្រូវដំឡើង grpcurl; ទង់តាម grpcurl 1.8+។ ពាក្យបញ្ជាត្រូវបានបង្កើត មិនដែលដំណើរការទេ។",
    ],
    verify: { label: D("Check that grpcurl is installed", "ពិនិត្យថាបានដំឡើង grpcurl"), command: "grpcurl -version" },
    related: ["grpcurl-command-parser", "grpc-client", "grpc-server-reflection-viewer"],
    ui: { inputLanguage: "json", outputLanguage: "bash" },
    run: fromBoth((text, o) => {
      const s: GrpcurlSpec = emptyGrpcurl();
      s.address = (o.str("address", "", true, null, 300) ?? "").trim();
      if (/[\s]/.test(s.address)) fail("INVALID_OPTION", ["The address must not contain spaces.", "អាសយដ្ឋានមិនត្រូវមានចន្លោះទេ។"]);
      s.action = o.choice("action", ["call", "list", "describe"], "call");
      s.symbol = (o.str("symbol", "", false, null, 400) ?? "").trim() || undefined;
      if (s.action === "call" && !s.symbol)
        fail("MISSING_OPTION", [
          "A call needs the method, for example demo.v1.Greeter/SayHello.",
          "ការហៅត្រូវការ method ឧទាហរណ៍ demo.v1.Greeter/SayHello។",
        ]);
      const tls = o.choice("tls", ["plaintext", "tls", "insecure"], "tls");
      s.plaintext = tls === "plaintext";
      s.insecure = tls === "insecure";
      s.cacert = o.str("cacert", "") || undefined;
      s.cert = o.str("cert", "") || undefined;
      s.key = o.str("keyFile", "") || undefined;
      s.authority = o.str("authority", "") || undefined;
      for (const m of parseMetadataLines(o.str("metadata", "", false, null, 100000) ?? "")) s.headers.push(`${m.key}: ${m.value}`);
      s.protos = (o.str("proto", "") ?? "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      s.importPaths = (o.str("importPath", "") ?? "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      const mt = o.int("maxTime", 0, 0, 86400);
      if (mt) s.maxTime = String(mt);
      s.verbose = o.bool("verbose", false) ? 1 : 0;
      s.emitDefaults = o.bool("emitDefaults", false);
      if (s.action === "call") {
        const t = text.trim();
        if (t === "@") s.data = "@";
        else if (t) s.data = JSON.stringify(parseJson(t));
        else s.data = "{}";
      }
      const cmd = writeGrpcurl(s, { redact: o.bool("redact", true), multiline: o.bool("multiline", true) });
      const notes = [
        tls === "insecure" ? "-insecure skips certificate verification: use it only against test servers." : "",
        s.plaintext && /:443$/.test(s.address) ? "Port 443 normally serves TLS: -plaintext will fail." : "",
        s.data === "@" ? "-d @ reads messages from stdin: pipe one JSON per line (client and bidirectional streaming)." : "",
        !s.protos.length && s.action === "call" ? "No -proto given: the server must have reflection enabled." : "",
      ].filter(Boolean);
      return out(`${cmd}\n${notes.length ? "\n" + notes.map((n) => `# ${n}`).join("\n") + "\n" : ""}`, "grpcurl.sh", "text/x-shellscript", {
        action: s.action,
      });
    }),
  }),

  "grpcurl-command-parser": defineTool({
    nameKh: "កម្មវិធីញែកពាក្យបញ្ជា gRPCurl",
    desc: [
      "Parse a grpcurl command into its parts (address, method, TLS mode, headers, data, protos, timeouts), normalise it and warn about risky or inconsistent flags such as -insecure or -plaintext on port 443.",
      "ញែកពាក្យបញ្ជា grpcurl ជាផ្នែក (អាសយដ្ឋាន method របៀប TLS header ទិន្នន័យ proto ពេលវេលា) ធ្វើឱ្យមានលក្ខណៈស្តង់ដារ និងព្រមានអំពីទង់ប្រថុយ ឬមិនស៊ីសង្វាក់ដូចជា -insecure ឬ -plaintext លើច្រក 443។",
    ],
    use: [
      "Use it to review a command from a runbook or chat before running it; it never executes anything and redacts secrets by default.",
      "ប្រើដើម្បីពិនិត្យពាក្យបញ្ជាពី runbook ឬ chat មុនដំណើរការ វាមិនដំណើរការអ្វីទេ ហើយបិទបាំងសម្ងាត់តាមលំនាំដើម។",
    ],
    kind: "parser",
    sensitive: true,
    options: [{ ...inputOpt, desc: D("The grpcurl command.", "ពាក្យបញ្ជា grpcurl។") }, O.redact],
    samples: [
      { input: 'grpcurl -plaintext -d \'{"name":"Sokha"}\' localhost:50051 demo.v1.Greeter/SayHello' },
      {
        input:
          "grpcurl -insecure -H 'authorization: Bearer abc' -H \"x-id: 7\" -max-time 10 -proto api.proto -import-path ./protos -d @ api.example.com:443 demo.v1.Greeter/Chat",
      },
    ],
    related: ["grpcurl-command-generator", "grpc-metadata-inspector"],
    ui: { inputLanguage: "bash", outputLanguage: "text" },
    run: fromText((text, o) => {
      const { spec, warnings, unknown } = parseGrpcurl(text);
      const red = o.bool("redact", true);
      const lines = [
        `Action: ${spec.action}${spec.symbol ? ` ${spec.symbol}` : ""}`,
        `Address: ${spec.address || "(missing)"}`,
        `Transport: ${spec.plaintext ? "plaintext (no TLS)" : spec.insecure ? "TLS, certificate NOT verified" : "TLS" + (spec.cacert ? ` with CA ${spec.cacert}` : "")}${spec.cert ? ", client certificate (mutual TLS)" : ""}`,
      ];
      lines.push(
        `Schema source: ${spec.protos.length || spec.protosets.length ? `proto files (${[...spec.protos, ...spec.protosets].join(", ")})` : "server reflection"}`,
      );
      if (spec.headers.length)
        lines.push(
          "Headers:",
          ...spec.headers.map(
            (h) => "  " + (red && /^(authorization|cookie|x-api-key)\s*:/i.test(h) ? h.replace(/:.*/, ": <REDACTED>") : h),
          ),
        );
      if (spec.data !== undefined)
        lines.push(`Data: ${spec.data === "@" ? "stdin (@)" : spec.data.length > 300 ? spec.data.slice(0, 300) + "..." : spec.data}`);
      if (spec.maxTime) lines.push(`Max time: ${spec.maxTime}s`);
      lines.push(
        `Output: ${spec.verbose ? "verbose" : "default"}${spec.emitDefaults ? ", emit defaults" : ""}${spec.format ? `, format ${spec.format}` : ""}`,
      );
      if (unknown.length) lines.push("", `Unknown flags (kept out of the normalised command): ${unknown.join(" ")}`);
      if (warnings.length) lines.push("", "== Warnings ==", ...warnings.map((w) => `- ${w}`));
      lines.push("", "== Normalised command ==", writeGrpcurl(spec, { redact: red, multiline: true }));
      return out(lines.join("\n") + "\n", "grpcurl-parsed.txt", "text/plain", { warnings: warnings.length });
    }),
  }),

  "grpc-status-code-reference": defineTool({
    nameKh: "ឯកសារយោងកូដស្ថានភាព gRPC",
    desc: [
      "All 17 gRPC status codes (0 to 16) with the canonical HTTP mapping, meaning, when to return each, and whether a client should retry; look up by number, name or HTTP status.",
      "កូដស្ថានភាព gRPC ទាំង ១៧ (0 ដល់ 16) ជាមួយការផ្គូផ្គង HTTP ស្តង់ដារ អត្ថន័យ ពេលណាត្រូវត្រឡប់ និងថាតើ client គួរព្យាយាមម្តងទៀតឬអត់ ស្វែងរកតាមលេខ ឈ្មោះ ឬស្ថានភាព HTTP។",
    ],
    use: [
      "Use it when choosing a status for a server error or deciding a client retry policy (UNAVAILABLE and RESOURCE_EXHAUSTED are the retry-with-backoff codes).",
      "ប្រើនៅពេលជ្រើសស្ថានភាពសម្រាប់កំហុសម៉ាស៊ីនមេ ឬសម្រេចគោលការណ៍ព្យាយាមម្តងទៀតរបស់ client (UNAVAILABLE និង RESOURCE_EXHAUSTED គឺជាកូដព្យាយាមជាមួយ backoff)។",
    ],
    kind: "reference",
    options: [
      {
        ...inputOpt,
        required: false,
        default: "",
        desc: D(
          "Optional filter: a code (14), a name (UNAVAILABLE) or an HTTP status (503). Empty lists all.",
          "តម្រងជាជម្រើស៖ កូដ (14) ឈ្មោះ (UNAVAILABLE) ឬស្ថានភាព HTTP (503)។ ទទេ = រាយទាំងអស់។",
        ),
      },
    ],
    samples: [{ input: "" }, { input: "503" }],
    related: ["grpc-response-viewer", "grpc-metadata-inspector"],
    run: fromBoth((text) => {
      const q = text.trim();
      let list = STATUS_CODES;
      const lines: string[] = [];
      if (q) {
        const n = /^\d+$/.test(q) ? Number(q) : NaN;
        list = STATUS_CODES.filter((s) => s.code === n || s.http === n || s.name.includes(q.toUpperCase().replace(/[\s-]+/g, "_")));
        if (!list.length) {
          lines.push(`No gRPC status matches "${q.slice(0, 40)}".`);
          return out(lines.join("\n") + "\n", "grpc-status.txt");
        }
        if (/^\d+$/.test(q) && Number(q) >= 100)
          lines.push(
            `A plain HTTP ${q} response (no gRPC trailers) maps to gRPC ${httpToGrpc(Number(q)).name} (${httpToGrpc(Number(q)).code}).`,
            "",
          );
      }
      lines.push("code  name                 http  meaning / when / retry");
      for (const s of list)
        lines.push(
          `${String(s.code).padStart(4)}  ${s.name.padEnd(20)} ${String(s.http).padEnd(5)} ${s.meaning}`,
          `${" ".repeat(32)}Use: ${s.use}`,
          `${" ".repeat(32)}Retry: ${s.retry}`,
        );
      lines.push(
        "",
        "The HTTP column is the usual gRPC-to-HTTP mapping (grpc-gateway, Envoy); native gRPC always answers HTTP 200 and carries the status in the grpc-status trailer.",
      );
      return out(lines.join("\n") + "\n", "grpc-status.txt", "text/plain", { codes: list.length });
    }),
  }),
};

export const GRPC_TOOLS: ApiToolMap = { ...GRPC_ONLY, ...PROTO_TOOLS };

void streamTool;
void baseUrl;
