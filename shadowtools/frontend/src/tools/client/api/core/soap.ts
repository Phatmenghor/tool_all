/* SOAP / XML-RPC / JSON-RPC shared helpers of the API Tools: envelopes, headers, WS-Security, faults, validation. The XML parsing, escaping and
 * formatting engines belong to the XML Tools family (src/tools/client/xml/core) and are reused, never copied. */
import { escapeAttribute, escapeXml, printXml } from "../../xml/core/serialize";
import { parseXml } from "../../xml/core/parse";
import { xmlName } from "../../xml/core/names";
import type { HeaderPair, RequestSpec } from "./request";
import { emptyRequest } from "./request";
import type { Opts } from "../../shared/opts";
import { fail, pick, type ApiOption, type Pair } from "./spec";

export const NS11 = "http://schemas.xmlsoap.org/soap/envelope/";
export const NS12 = "http://www.w3.org/2003/05/soap-envelope";
export const WSSE = "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd";
export const WSU = "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd";
export const PW_TEXT = "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordText";
export const PW_DIGEST = "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest";
export const B64_ENC = "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary";
export const WSA = "http://www.w3.org/2005/08/addressing";

export type SoapVersion = "1.1" | "1.2";
export const nsOf = (v: SoapVersion): string => (v === "1.2" ? NS12 : NS11);

const BAD_XML: Pair = ["The XML is not usable: {detail}", "XML មិនអាចប្រើបានទេ៖ {detail}"];

/** Parses XML through the shared hardened parser (DTD, entities, huge or deep input are rejected) and rethrows with the page language. */
export function parseSafe(xml: string): Document {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml))
    fail("XML_DTD_REJECTED", [
      "A DOCTYPE or ENTITY declaration was found. SOAP messages must not contain a DTD, and entities are never resolved here (XXE / billion laughs protection).",
      "បានរកឃើញការប្រកាស DOCTYPE ឬ ENTITY។ សារ SOAP មិនត្រូវមាន DTD ទេ ហើយ entity មិនដែលត្រូវបានដោះស្រាយទេ (ការពារ XXE / billion laughs)។",
    ]);
  try {
    return parseXml(xml);
  } catch (e) {
    return fail("INVALID_XML", BAD_XML, { detail: e instanceof Error ? e.message : String(e) });
  }
}

/** Parses and pretty prints (or minifies with indent 0) an XML text. */
export function formatXml(xml: string, indent = 2): string {
  const doc = parseSafe(xml);
  return printXml(doc, { source: xml, indent, stripLayout: indent === 0 });
}

export function envelopePrefix(raw: string | null | undefined): string {
  const p = (raw ?? "soapenv").trim() || "soapenv";
  if (/^(xml|xmlns)/i.test(p) || p.includes(":"))
    fail("BAD_PREFIX", ["Invalid namespace prefix: {p}.", "បុព្វបទ namespace មិនត្រឹមត្រូវ៖ {p}។"], { p });
  return xmlName(p);
}

/** `prefix=uri` lines (or `prefix uri`) into a map. */
export function parseNamespaces(raw: string | null | undefined): Record<string, string> {
  const map: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const line of (raw ?? "").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const m = /^([^\s=]+)\s*[=\s]\s*(\S.*)$/.exec(t);
    if (!m)
      fail("BAD_NAMESPACE", ["Namespace line {line} must look like prefix=uri.", "បន្ទាត់ namespace {line} ត្រូវមានទម្រង់ prefix=uri។"], {
        line: t,
      });
    const [, prefix, uri] = m;
    if (/^(xml|xmlns)$/i.test(prefix) || prefix === "__proto__")
      fail("BAD_PREFIX", ["Invalid namespace prefix: {p}.", "បុព្វបទ namespace មិនត្រឹមត្រូវ៖ {p}។"], { p: prefix });
    map[xmlName(prefix)] = uri.trim();
    if (Object.keys(map).length > 40) fail("TOO_MANY", ["At most 40 namespaces are allowed.", "អនុញ្ញាតអតិបរមា 40 namespace។"]);
  }
  return map;
}

export interface EnvelopeInput {
  version: SoapVersion;
  body: string;
  header?: string;
  prefix?: string;
  namespaces?: Record<string, string>;
  indent?: number;
  declaration?: boolean;
}

/** Wraps header and body fragments in a SOAP envelope; the result is parsed (well-formedness, DOCTYPE) and pretty printed. */
export function buildEnvelope(i: EnvelopeInput): string {
  const p = envelopePrefix(i.prefix);
  const decl = i.declaration === false ? "" : '<?xml version="1.0" encoding="UTF-8"?>\n';
  const ns = Object.entries(i.namespaces ?? {})
    .map(([k, v]) => ` xmlns:${k}="${escapeAttribute(v)}"`)
    .join("");
  const header = i.header?.trim() ? `<${p}:Header>${i.header.trim()}</${p}:Header>` : "";
  const raw = `${decl}<${p}:Envelope xmlns:${p}="${nsOf(i.version)}"${ns}>${header}<${p}:Body>${(i.body ?? "").trim()}</${p}:Body></${p}:Envelope>`;
  return finalize(raw, i.indent ?? 2);
}

function finalize(raw: string, indent: number): string {
  const doc = parseSafe(raw);
  return printXml(doc, { source: raw, indent, stripLayout: indent === 0 });
}

/** True when the text is already an Envelope (root element local name). */
export function isEnvelope(xml: string): boolean {
  return /^\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*<(?:[\w.-]+:)?Envelope[\s>]/.test(xml);
}

export function detectVersion(xml: string): SoapVersion {
  if (xml.includes(NS12)) return "1.2";
  return "1.1";
}

/** Envelope as given, or a body fragment wrapped into an envelope. */
export function ensureEnvelope(xml: string, version: SoapVersion, namespaces: Record<string, string> = {}): string {
  return isEnvelope(xml) ? finalize(xml, 2) : buildEnvelope({ version, body: xml, namespaces });
}

const TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

/** `Name: value` lines to header pairs; CR/LF injection and invalid names are rejected. */
export function parseHeaderLines(raw: string | null | undefined): HeaderPair[] {
  const out: HeaderPair[] = [];
  for (const line of (raw ?? "").split(/\n/)) {
    const t = line.replace(/\r$/, "");
    if (!t.trim()) continue;
    const c = t.indexOf(":");
    const name = c < 1 ? "" : t.slice(0, c).trim();
    if (!TOKEN.test(name) || /[\r\n\0]/.test(t))
      fail("BAD_HEADER", ["Header line is not valid: {line}", "បន្ទាត់ក្បាលមិនត្រឹមត្រូវ៖ {line}"], { line: t.slice(0, 80) });
    out.push({ name, value: t.slice(c + 1).trim() });
  }
  return out;
}

export function checkAction(action: string): string {
  if (/[\r\n\0"]/.test(action))
    fail("BAD_ACTION", ["The SOAP action must not contain quotes or line breaks.", "SOAP action មិនត្រូវមានសញ្ញាសម្រង់ ឬការចុះបន្ទាត់ទេ។"]);
  return action;
}

/** SOAP 1.1 uses a SOAPAction header, 1.2 puts action="..." into the Content-Type. */
export function soapHeaders(version: SoapVersion, action: string): HeaderPair[] {
  const a = checkAction(action);
  if (version === "1.2") return [{ name: "Content-Type", value: `application/soap+xml; charset=utf-8${a ? `; action="${a}"` : ""}` }];
  return [
    { name: "Content-Type", value: "text/xml; charset=utf-8" },
    { name: "SOAPAction", value: `"${a}"` },
  ];
}

export function soapSpec(o: { url: string; version: SoapVersion; action: string; xml: string; headers?: HeaderPair[] }): RequestSpec {
  const spec = emptyRequest();
  spec.method = "POST";
  spec.url = o.url;
  const mine = soapHeaders(o.version, o.action);
  const names = new Set((o.headers ?? []).map((h) => h.name.toLowerCase()));
  spec.headers = [...mine.filter((h) => !names.has(h.name.toLowerCase())), ...(o.headers ?? [])];
  spec.body = { kind: "raw", text: o.xml };
  return spec;
}

// ------------------------------------------------------------------ WS-Security

export interface WsSecInput {
  username: string;
  password?: string;
  mode: "none" | "text" | "digest";
  timestamp: boolean;
  created: string;
  ttlSec: number;
  nonce?: string;
  version: SoapVersion;
  prefix?: string;
}

const b64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));

/** UsernameToken digest per the OASIS profile: Base64(SHA-1(nonce + created + password)). */
export async function passwordDigest(nonceB64: string, created: string, password: string): Promise<string> {
  const nonce = Uint8Array.from(atob(nonceB64), (c) => c.charCodeAt(0));
  const rest = new TextEncoder().encode(created + password);
  const all = new Uint8Array(nonce.length + rest.length);
  all.set(nonce);
  all.set(rest, nonce.length);
  return b64(new Uint8Array(await crypto.subtle.digest("SHA-1", all)));
}

export function isoNoMs(d: Date): string {
  return d.toISOString().replace(/\.\d+Z$/, "Z");
}

/** The <wsse:Security> header block. Passwords are placeholders unless a value was typed in (then text, or the computed digest). */
export async function wsSecurityBlock(i: WsSecInput): Promise<string> {
  const p = envelopePrefix(i.prefix);
  const created = i.created === "now" ? isoNoMs(new Date()) : i.created;
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(created))
    fail("BAD_CREATED", [
      "created must be a UTC time such as 2024-01-15T10:00:00Z (or now).",
      "created ត្រូវជាម៉ោង UTC ដូចជា 2024-01-15T10:00:00Z (ឬ now)។",
    ]);
  const lines: string[] = [`<wsse:Security xmlns:wsse="${WSSE}" xmlns:wsu="${WSU}" ${p}:mustUnderstand="1">`];
  if (i.timestamp) {
    const exp = isoNoMs(new Date(new Date(created).getTime() + Math.max(1, i.ttlSec) * 1000));
    lines.push(`  <wsu:Timestamp wsu:Id="TS-1"><wsu:Created>${created}</wsu:Created><wsu:Expires>${exp}</wsu:Expires></wsu:Timestamp>`);
  }
  if (i.mode !== "none") {
    if (!i.username) fail("NO_USER", ["A user name is needed for a UsernameToken.", "ត្រូវការឈ្មោះអ្នកប្រើសម្រាប់ UsernameToken។"]);
    lines.push('  <wsse:UsernameToken wsu:Id="UsernameToken-1">', `    <wsse:Username>${escapeXml(i.username)}</wsse:Username>`);
    if (i.mode === "text")
      lines.push(`    <wsse:Password Type="${PW_TEXT}">${i.password ? escapeXml(i.password) : "&lt;PASSWORD&gt;"}</wsse:Password>`);
    else {
      const nonce = i.nonce || "d2Vic2VydmljZXMtbm9uY2UtMDE=";
      try {
        atob(nonce);
      } catch {
        fail("BAD_NONCE", ["The nonce must be Base64.", "nonce ត្រូវជា Base64។"]);
      }
      const digest = i.password ? await passwordDigest(nonce, created, i.password) : "&lt;BASE64(SHA1(nonce + created + password))&gt;";
      lines.push(
        `    <wsse:Password Type="${PW_DIGEST}">${digest}</wsse:Password>`,
        `    <wsse:Nonce EncodingType="${B64_ENC}">${escapeXml(nonce)}</wsse:Nonce>`,
        `    <wsu:Created>${created}</wsu:Created>`,
      );
    }
    lines.push("  </wsse:UsernameToken>");
  }
  lines.push("</wsse:Security>");
  return lines.join("\n");
}

// ------------------------------------------------------------------ faults

const FAULT_11 = ["VersionMismatch", "MustUnderstand", "Client", "Server"];
const FAULT_12 = ["VersionMismatch", "MustUnderstand", "DataEncodingUnknown", "Sender", "Receiver"];
const MAP_TO_12: Record<string, string> = { Client: "Sender", Server: "Receiver" };
const MAP_TO_11: Record<string, string> = { Sender: "Client", Receiver: "Server" };

export const faultCodes = (v: SoapVersion): string[] => (v === "1.2" ? FAULT_12 : FAULT_11);

export interface FaultInput {
  version: SoapVersion;
  code: string;
  subcode?: string;
  reason: string;
  lang?: string;
  detail?: string;
  actor?: string;
  node?: string;
  prefix?: string;
  faultNs?: string;
}

export function buildFault(f: FaultInput): string {
  const p = envelopePrefix(f.prefix);
  const base = f.code.replace(/^.*:/, "").split(".")[0];
  const known = f.version === "1.2" ? (MAP_TO_12[base] ?? base) : (MAP_TO_11[base] ?? base);
  if (!faultCodes(f.version).includes(known))
    fail(
      "BAD_FAULT_CODE",
      ["Fault code {c} is not defined for SOAP {v}. Use one of: {list}.", "កូដ Fault {c} មិនមានក្នុង SOAP {v} ទេ។ សូមប្រើ៖ {list}។"],
      { c: f.code, v: f.version, list: faultCodes(f.version).join(", ") },
    );
  const lang = f.lang && /^[A-Za-z]{1,8}(-[A-Za-z0-9]{1,8})*$/.test(f.lang) ? f.lang : "en";
  const dotted = f.code.includes(".") && f.version === "1.1" ? f.code.replace(/^.*:/, "").replace(/^[^.]+/, known) : known;
  const reason = escapeXml(f.reason);
  const detail = f.detail?.trim() ? f.detail.trim() : "";
  let inner: string;
  if (f.version === "1.1") {
    inner = `<faultcode>${p}:${dotted}</faultcode><faultstring xml:lang="${lang}">${reason}</faultstring>${f.actor ? `<faultactor>${escapeXml(f.actor)}</faultactor>` : ""}${detail ? `<detail>${detail}</detail>` : ""}`;
  } else {
    const sub = f.subcode?.trim();
    const faultNs = f.faultNs || "urn:example:faults";
    const subXml = sub
      ? `<${p}:Subcode><${p}:Value>${sub.includes(":") ? escapeXml(sub) : `f:${xmlName(sub)}`}</${p}:Value></${p}:Subcode>`
      : "";
    inner = `<${p}:Code><${p}:Value>${p}:${known}</${p}:Value>${subXml}</${p}:Code><${p}:Reason><${p}:Text xml:lang="${lang}">${reason}</${p}:Text></${p}:Reason>${f.node ? `<${p}:Node>${escapeXml(f.node)}</${p}:Node>` : ""}${f.actor ? `<${p}:Role>${escapeXml(f.actor)}</${p}:Role>` : ""}${detail ? `<${p}:Detail>${detail}</${p}:Detail>` : ""}`;
    if (sub && !sub.includes(":"))
      return buildEnvelope({ version: "1.2", prefix: p, namespaces: { f: faultNs }, body: `<${p}:Fault>${inner}</${p}:Fault>` });
  }
  return buildEnvelope({ version: f.version, prefix: p, body: `<${p}:Fault>${inner}</${p}:Fault>` });
}

export interface FaultInfo {
  version: SoapVersion;
  isFault: boolean;
  code?: string;
  subcodes?: string[];
  reason?: string;
  reasons?: { lang: string; text: string }[];
  actor?: string;
  node?: string;
  detail?: string;
  blame?: string;
  retry?: string;
  httpStatus: string;
}

const kidsOf = (el: Element): Element[] => Array.from(el.children);
const named = (el: Element, local: string): Element | undefined => kidsOf(el).find((c) => c.localName === local);

/** Reads a SOAP 1.1 or 1.2 fault from an envelope (never executes or resolves anything). */
export function analyzeFault(xml: string): FaultInfo {
  const doc = parseSafe(xml);
  const root = doc.documentElement;
  const version: SoapVersion = root.namespaceURI === NS12 ? "1.2" : "1.1";
  if (root.localName !== "Envelope" || (root.namespaceURI !== NS11 && root.namespaceURI !== NS12))
    fail("NOT_SOAP", ["The root element is not a SOAP 1.1 or 1.2 Envelope.", "ធាតុរូតមិនមែនជា SOAP 1.1 ឬ 1.2 Envelope ទេ។"]);
  const body = kidsOf(root).find((c) => c.localName === "Body" && c.namespaceURI === root.namespaceURI);
  const fault = body && kidsOf(body).find((c) => c.localName === "Fault" && c.namespaceURI === root.namespaceURI);
  if (!fault) return { version, isFault: false, httpStatus: "2xx expected (no Fault in the Body)" };
  const info: FaultInfo = {
    version,
    isFault: true,
    httpStatus: "500 Internal Server Error is the normal HTTP status of a fault (400 for a SOAP 1.2 Sender fault is also allowed)",
  };
  if (version === "1.1") {
    info.code = named(fault, "faultcode")?.textContent?.trim();
    info.reason = named(fault, "faultstring")?.textContent?.trim();
    info.actor = named(fault, "faultactor")?.textContent?.trim();
    info.detail = named(fault, "detail")
      ? new XMLSerializer().serializeToString(named(fault, "detail")!).replace(/^<detail[^>]*>|<\/detail>$/g, "")
      : undefined;
  } else {
    const code = named(fault, "Code");
    info.code = code && named(code, "Value")?.textContent?.trim();
    const subs: string[] = [];
    for (let s = code && named(code, "Subcode"); s; s = named(s, "Subcode")) subs.push(named(s, "Value")?.textContent?.trim() ?? "");
    if (subs.length) info.subcodes = subs;
    const texts = named(fault, "Reason") ? kidsOf(named(fault, "Reason")!).filter((c) => c.localName === "Text") : [];
    info.reasons = texts.map((t) => ({
      lang: t.getAttributeNS("http://www.w3.org/XML/1998/namespace", "lang") ?? "",
      text: t.textContent?.trim() ?? "",
    }));
    info.reason = info.reasons[0]?.text;
    info.node = named(fault, "Node")?.textContent?.trim();
    info.actor = named(fault, "Role")?.textContent?.trim();
    const d = named(fault, "Detail");
    info.detail = d ? new XMLSerializer().serializeToString(d).replace(/^<[^>]*>|<\/[^>]*>$/g, "") : undefined;
  }
  const local = (info.code ?? "").replace(/^.*:/, "").split(".")[0];
  const side = MAP_TO_12[local] ?? local;
  info.blame =
    side === "Sender"
      ? "Sender (client): the request is wrong; fix it, do not retry unchanged."
      : side === "Receiver"
        ? "Receiver (server): the processing failed; the same request may succeed later."
        : side === "VersionMismatch"
          ? "Envelope namespace is not understood by the receiver: check the SOAP version."
          : side === "MustUnderstand"
            ? "A header block marked mustUnderstand was not understood: remove it or fix the endpoint."
            : side === "DataEncodingUnknown"
              ? "The receiver does not support the data encoding of the message."
              : "Unknown fault code: the sender uses a custom code.";
  info.retry = side === "Receiver" ? "Retry with backoff is reasonable." : side ? "Do not retry the same message." : "Unknown.";
  return info;
}

// ------------------------------------------------------------------ validation

export type Severity = "error" | "warning" | "info";
export interface Issue {
  severity: Severity;
  code: string;
  message: string;
}

const MSG = {
  E001: ["The message is not well-formed XML: {detail}", "សារមិនមែនជា XML ត្រឹមត្រូវទេ៖ {detail}"],
  E002: [
    "A DOCTYPE or ENTITY declaration is present: SOAP forbids a DTD in messages and it is never processed here.",
    "មាន DOCTYPE ឬ ENTITY៖ SOAP ហាមមាន DTD ក្នុងសារ ហើយមិនដែលដំណើរការទេ។",
  ],
  E003: ["The root element is {name}, not Envelope.", "ធាតុរូតគឺ {name} មិនមែន Envelope ទេ។"],
  E004: [
    "The Envelope namespace {ns} is neither SOAP 1.1 ({a}) nor SOAP 1.2 ({b}).",
    "namespace {ns} របស់ Envelope មិនមែន SOAP 1.1 ({a}) ឬ SOAP 1.2 ({b}) ទេ។",
  ],
  E005: ["The Envelope has no Body.", "Envelope មិនមាន Body ទេ។"],
  E006: ["The Envelope has {n} Body elements; exactly one is allowed.", "Envelope មាន Body {n}៖ អនុញ្ញាតតែមួយ។"],
  E007: ["The Header must come before the Body.", "Header ត្រូវនៅមុន Body។"],
  E008: ["The Envelope has {n} Header elements; at most one is allowed.", "Envelope មាន Header {n}៖ អនុញ្ញាតយ៉ាងច្រើនមួយ។"],
  E009: [
    "Unexpected element {name} inside the Envelope (SOAP 1.2 allows only Header and Body).",
    "ធាតុ {name} ដែលមិនរំពឹងទុកក្នុង Envelope (SOAP 1.2 អនុញ្ញាតតែ Header និង Body)។",
  ],
  W009: [
    "Element {name} follows the Body; SOAP 1.1 tolerates it but most stacks reject it.",
    "ធាតុ {name} នៅក្រោយ Body៖ SOAP 1.1 អត់ឱន ប៉ុន្តែ stack ភាគច្រើនបដិសេធ។",
  ],
  E010: [
    'mustUnderstand="{v}" on {name} is not valid for SOAP {ver} ({allowed}).',
    'mustUnderstand="{v}" លើ {name} មិនត្រឹមត្រូវសម្រាប់ SOAP {ver} ({allowed})។',
  ],
  E011: ["Header block {name} must be namespace qualified.", "Header block {name} ត្រូវមាន namespace។"],
  W012: [
    "Attribute {attr} on {name} belongs to the other SOAP version (use {use}).",
    "គុណលក្ខណៈ {attr} លើ {name} ជារបស់ SOAP កំណែផ្សេង (ប្រើ {use})។",
  ],
  W013: [
    "Body child {name} has no namespace; qualify it so the receiver can dispatch it.",
    "កូនរបស់ Body {name} គ្មាន namespace៖ សូមដាក់ namespace ដើម្បីឱ្យអ្នកទទួលបញ្ជូនបាន។",
  ],
  E014: ["A Fault must be the only child of the Body.", "Fault ត្រូវជាកូនតែមួយរបស់ Body។"],
  E015: ["SOAP 1.1 Fault needs faultcode and faultstring.", "SOAP 1.1 Fault ត្រូវការ faultcode និង faultstring។"],
  E016: ["SOAP 1.2 Fault needs Code/Value and Reason/Text.", "SOAP 1.2 Fault ត្រូវការ Code/Value និង Reason/Text។"],
  E017: ["A request must not contain a Fault.", "សំណើមិនត្រូវមាន Fault ទេ។"],
  I018: ["The Body is empty (valid for one-way or void operations).", "Body ទទេ (ត្រឹមត្រូវសម្រាប់ប្រតិបត្តិការ one-way ឬ void)។"],
  I019: ["{n} header block(s) require understanding (mustUnderstand).", "header block {n} ត្រូវតែយល់ (mustUnderstand)។"],
  W020: [
    "The XML declaration says encoding {enc}; UTF-8 is the interoperable choice.",
    "XML declaration ប្រើ encoding {enc}៖ UTF-8 ជាជម្រើសដែលដំណើរការជាមួយគ្នាបាន។",
  ],
  W021: [
    "A Fault's SOAP 1.1 children must be unqualified; {name} is qualified.",
    "កូនរបស់ SOAP 1.1 Fault ត្រូវគ្មាន namespace៖ {name} មាន namespace។",
  ],
} as const satisfies Record<string, Pair>;

export type MsgKey = keyof typeof MSG;

const mk = (code: MsgKey, vars?: Record<string, string | number>): Issue => ({
  severity: code.startsWith("E") ? "error" : code.startsWith("W") ? "warning" : "info",
  code,
  message: pick(MSG[code]).replace(/\{(\w+)\}/g, (_, k: string) => String(vars?.[k] ?? "")),
});

export interface Validation {
  valid: boolean;
  version?: SoapVersion;
  errors: Issue[];
  warnings: Issue[];
  info: Issue[];
  headerBlocks: string[];
  bodyChildren: string[];
}

/** Structural SOAP validation. `kind` decides the fault rules (a request must not carry a Fault). */
export function validateEnvelope(xml: string, kind: "request" | "response"): Validation {
  const issues: Issue[] = [];
  const v: Validation = { valid: false, errors: [], warnings: [], info: [], headerBlocks: [], bodyChildren: [] };
  const done = (): Validation => {
    v.errors = issues.filter((i) => i.severity === "error");
    v.warnings = issues.filter((i) => i.severity === "warning");
    v.info = issues.filter((i) => i.severity === "info");
    v.valid = v.errors.length === 0;
    return v;
  };
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) {
    issues.push(mk("E002"));
    return done();
  }
  let doc: Document;
  try {
    doc = parseXml(xml);
  } catch (e) {
    issues.push(mk("E001", { detail: e instanceof Error ? e.message : String(e) }));
    return done();
  }
  const enc = /^\s*<\?xml[^>]*encoding\s*=\s*["']([^"']+)["']/i.exec(xml)?.[1];
  if (enc && !/^utf-?8$/i.test(enc)) issues.push(mk("W020", { enc }));
  const root = doc.documentElement;
  if (root.localName !== "Envelope") {
    issues.push(mk("E003", { name: root.localName }));
    return done();
  }
  if (root.namespaceURI !== NS11 && root.namespaceURI !== NS12) {
    issues.push(mk("E004", { ns: root.namespaceURI ?? "(none)", a: NS11, b: NS12 }));
    return done();
  }
  const ver: SoapVersion = root.namespaceURI === NS12 ? "1.2" : "1.1";
  v.version = ver;
  const ns = root.namespaceURI;
  const kids = kidsOf(root);
  const bodies = kids.filter((k) => k.localName === "Body" && k.namespaceURI === ns);
  const headers = kids.filter((k) => k.localName === "Header" && k.namespaceURI === ns);
  if (!bodies.length) issues.push(mk("E005"));
  else if (bodies.length > 1) issues.push(mk("E006", { n: bodies.length }));
  if (headers.length > 1) issues.push(mk("E008", { n: headers.length }));
  if (bodies.length && headers.length && kids.indexOf(headers[0]) > kids.indexOf(bodies[0])) issues.push(mk("E007"));
  const firstBody = bodies.length ? kids.indexOf(bodies[0]) : -1;
  for (const k of kids) {
    if (headers.includes(k) || bodies.includes(k)) continue;
    issues.push(mk(ver === "1.2" || (firstBody >= 0 && kids.indexOf(k) < firstBody) ? "E009" : "W009", { name: k.tagName }));
  }
  const wrongActor = ver === "1.1" ? "role" : "actor";
  const allowedMu = ver === "1.1" ? '"0" or "1"' : '"true", "false", "0" or "1"';
  let mu = 0;
  for (const h of headers) {
    for (const block of kidsOf(h)) {
      v.headerBlocks.push(block.tagName);
      if (!block.namespaceURI) issues.push(mk("E011", { name: block.tagName }));
      const muv = block.getAttributeNS(ns, "mustUnderstand");
      if (muv !== null && muv !== "") {
        const ok = ver === "1.1" ? ["0", "1"].includes(muv) : ["true", "false", "0", "1"].includes(muv);
        if (!ok) issues.push(mk("E010", { v: muv, name: block.tagName, ver, allowed: allowedMu }));
        if (muv === "1" || muv === "true") mu++;
      }
      if (block.hasAttributeNS(ns, wrongActor))
        issues.push(mk("W012", { attr: wrongActor, name: block.tagName, use: ver === "1.1" ? "actor" : "role" }));
    }
  }
  if (mu) issues.push(mk("I019", { n: mu }));
  for (const b of bodies.slice(0, 1)) {
    const bk = kidsOf(b);
    v.bodyChildren = bk.map((c) => c.tagName);
    if (!bk.length) issues.push(mk("I018"));
    const faults = bk.filter((c) => c.localName === "Fault" && c.namespaceURI === ns);
    if (faults.length && bk.length !== 1) issues.push(mk("E014"));
    if (faults.length && kind === "request") issues.push(mk("E017"));
    for (const c of bk) if (!c.namespaceURI && !faults.includes(c)) issues.push(mk("W013", { name: c.tagName }));
    for (const f of faults) {
      if (ver === "1.1") {
        if (!named(f, "faultcode") || !named(f, "faultstring")) issues.push(mk("E015"));
        for (const c of kidsOf(f)) if (c.namespaceURI) issues.push(mk("W021", { name: c.tagName }));
      } else {
        const code = named(f, "Code");
        const reason = named(f, "Reason");
        if (!code || !named(code, "Value") || !reason || !named(reason, "Text")) issues.push(mk("E016"));
      }
    }
  }
  return done();
}

export function validationReport(v: Validation, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    valid: v.valid,
    soapVersion: v.version ?? null,
    errorCount: v.errors.length,
    warningCount: v.warnings.length,
    errors: v.errors,
    warnings: v.warnings,
    info: v.info,
    headerBlocks: v.headerBlocks,
    bodyChildren: v.bodyChildren,
    ...extra,
  };
}

// ------------------------------------------------------------------ JSON to XML body

const MAX_NODES = 5000;

/** JSON object to XML elements: keys become elements, arrays repeat, `@name` keys are attributes, `#text` is the text. */
export function jsonToXml(value: unknown, name: string, prefix = "", depth = 0, counter = { n: 0 }): string {
  if (depth > 24) fail("TOO_DEEP", ["The JSON is nested deeper than 24 levels.", "JSON ជ្រៅលើសពី 24 កម្រិត។"]);
  if (++counter.n > MAX_NODES) fail("TOO_BIG", ["The JSON has more than 5000 nodes.", "JSON មានលើស 5000 node។"]);
  const tag = (prefix ? `${prefix}:` : "") + xmlName(name);
  if (Array.isArray(value)) return value.map((v) => jsonToXml(v, name, prefix, depth, counter)).join("");
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    let attrs = "";
    let inner = "";
    for (const k of Object.keys(o)) {
      if (k === "__proto__") continue;
      if (k.startsWith("@")) attrs += ` ${xmlName(k.slice(1), true)}="${escapeAttribute(String(o[k] ?? ""))}"`;
      else if (k === "#text") inner += escapeXml(String(o[k] ?? ""));
      else inner += jsonToXml(o[k], k, prefix, depth + 1, counter);
    }
    return inner ? `<${tag}${attrs}>${inner}</${tag}>` : `<${tag}${attrs}/>`;
  }
  if (value === null || value === undefined) return `<${tag} xsi:nil="true" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"/>`;
  return `<${tag}>${escapeXml(String(value))}</${tag}>`;
}

// ------------------------------------------------------------------ option helpers

export const opt = (
  name: string,
  type: ApiOption["type"],
  def: string | number | boolean,
  en: string,
  kh: string,
  extra: Partial<ApiOption> = {},
): ApiOption => ({
  name,
  type,
  default: def,
  desc: [en, kh],
  ...extra,
});

export const OPT = {
  version: (def: SoapVersion = "1.1"): ApiOption =>
    opt(
      "version",
      "select",
      def,
      "SOAP version: 1.1 (text/xml + SOAPAction header) or 1.2 (application/soap+xml).",
      "កំណែ SOAP៖ 1.1 (text/xml + ក្បាល SOAPAction) ឬ 1.2 (application/soap+xml)។",
      {
        options: [{ value: "1.1" }, { value: "1.2" }],
      },
    ),
  namespaces: opt(
    "namespaces",
    "textarea",
    "",
    "Extra namespace declarations, one prefix=uri per line.",
    "ការប្រកាស namespace បន្ថែម មួយបន្ទាត់ក្នុងមួយ prefix=uri។",
  ),
  prefix: opt("prefix", "text", "soapenv", "Prefix used for the SOAP envelope namespace.", "បុព្វបទសម្រាប់ namespace របស់ SOAP envelope។"),
  action: opt(
    "action",
    "text",
    "",
    "The SOAP action URI of the operation (empty when the service needs none).",
    "SOAP action URI នៃប្រតិបត្តិការ (ទទេ បើសេវាមិនត្រូវការ)។",
  ),
  endpoint: opt(
    "endpoint",
    "text",
    "https://example.com/ws/orders",
    "Service endpoint URL (http or https).",
    "URL endpoint របស់សេវា (http ឬ https)។",
  ),
  header: opt(
    "header",
    "textarea",
    "",
    "XML for the SOAP Header (header blocks), without the Header element itself.",
    "XML សម្រាប់ SOAP Header (header block) ដោយមិនមានធាតុ Header ខ្លួនឯង។",
  ),
  indent: opt("indent", "number", 2, "Spaces per indentation level (0 minifies).", "ចំនួនចន្លោះក្នុងមួយកម្រិតចូលបន្ទាត់ (0 គឺបង្រួម)។", {
    min: 0,
    max: 8,
  }),
  httpHeaders: opt(
    "headers",
    "textarea",
    "",
    "Extra HTTP headers, one `Name: value` per line.",
    "ក្បាល HTTP បន្ថែម មួយបន្ទាត់ក្នុងមួយ `ឈ្មោះ: តម្លៃ`។",
  ),
  wsMode: opt(
    "wsMode",
    "select",
    "none",
    "WS-Security UsernameToken: none, PasswordText or PasswordDigest.",
    "WS-Security UsernameToken៖ គ្មាន PasswordText ឬ PasswordDigest។",
    {
      options: [{ value: "none" }, { value: "text" }, { value: "digest" }],
    },
  ),
  wsUser: opt("wsUser", "text", "", "WS-Security user name.", "ឈ្មោះអ្នកប្រើ WS-Security។"),
  wsPassword: opt(
    "wsPassword",
    "password",
    "",
    "Password; leave empty to get a <PASSWORD> placeholder. Use a throw-away value.",
    "ពាក្យសម្ងាត់ ទុកទទេដើម្បីទទួលបាន placeholder <PASSWORD>។ ប្រើតម្លៃសាកល្បង។",
  ),
  wsTimestamp: opt(
    "wsTimestamp",
    "boolean",
    false,
    "Add a WS-Security Timestamp (Created and Expires).",
    "បន្ថែម WS-Security Timestamp (Created និង Expires)។",
  ),
  wsCreated: opt(
    "wsCreated",
    "text",
    "2024-01-15T10:00:00Z",
    "UTC creation time of the token or the word now (fixed by default so output is reproducible).",
    "ម៉ោងបង្កើត UTC ឬពាក្យ now (កំណត់ថេរតាមលំនាំដើមដើម្បីឱ្យលទ្ធផលដដែល)។",
  ),
  wsTtl: opt("wsTtl", "number", 300, "Lifetime of the Timestamp in seconds.", "អាយុកាលរបស់ Timestamp គិតជាវិនាទី។", { min: 1, max: 86400 }),
  wsNonce: opt("wsNonce", "text", "d2Vic2VydmljZXMtbm9uY2UtMDE=", "Base64 nonce for PasswordDigest.", "nonce Base64 សម្រាប់ PasswordDigest។"),
};

export async function wsFromOpts(o: Opts, version: SoapVersion, prefix?: string): Promise<string> {
  const mode = o.choice("wsMode", ["none", "text", "digest"] as const, "none");
  const timestamp = o.bool("wsTimestamp", false);
  if (mode === "none" && !timestamp) return "";
  return wsSecurityBlock({
    username: o.str("wsUser", "") ?? "",
    password: o.str("wsPassword", "") ?? "",
    mode,
    timestamp,
    created: o.str("wsCreated", "2024-01-15T10:00:00Z") ?? "",
    ttlSec: o.num("wsTtl", 300),
    nonce: o.str("wsNonce", "") ?? "",
    version,
    prefix,
  });
}
