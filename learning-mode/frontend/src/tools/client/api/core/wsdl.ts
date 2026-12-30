/* WSDL 1.1 / 2.0 reader and XSD sample generator shared by the WSDL tools. Parsing goes through the XML family's hardened parser. */
import { escapeAttribute, escapeXml } from "../../xml/core/serialize";
import { NS11, NS12, parseSafe, type SoapVersion } from "./soap";
import { fail } from "./spec";

export const W11 = "http://schemas.xmlsoap.org/wsdl/";
export const W20 = "http://www.w3.org/ns/wsdl";
export const XSD = "http://www.w3.org/2001/XMLSchema";
const SOAP11_BIND = "http://schemas.xmlsoap.org/wsdl/soap/";
const SOAP12_BIND = "http://schemas.xmlsoap.org/wsdl/soap12/";
const W20_SOAP = "http://www.w3.org/ns/wsdl/soap";

export interface QRef {
  ns: string | null;
  local: string;
  raw: string;
}
export interface WsdlPart {
  name: string;
  element?: QRef;
  type?: QRef;
}
export interface WsdlIo {
  message?: QRef;
  element?: QRef;
  parts: WsdlPart[];
}
export interface WsdlOperation {
  name: string;
  input?: WsdlIo;
  output?: WsdlIo;
  faults: string[];
  pattern?: string;
  documentation?: string;
}
export interface WsdlBindingOp {
  name: string;
  soapAction?: string;
  style?: string;
  use?: string;
}
export interface WsdlBinding {
  name: string;
  type: string;
  soapVersion?: SoapVersion;
  style?: string;
  transport?: string;
  operations: WsdlBindingOp[];
}
export interface WsdlPort {
  name: string;
  binding: string;
  address?: string;
}
export interface WsdlModel {
  version: "1.1" | "2.0";
  name?: string;
  targetNamespace: string;
  services: { name: string; ports: WsdlPort[] }[];
  bindings: WsdlBinding[];
  portTypes: { name: string; operations: WsdlOperation[] }[];
  messages: { name: string; parts: WsdlPart[] }[];
  schemas: Element[];
  imports: string[];
  problems: string[];
}

const kids = (el: Element, ns: string | null, local?: string): Element[] =>
  Array.from(el.children).filter((c) => (ns === null || c.namespaceURI === ns) && (!local || c.localName === local));

function qref(el: Element, raw: string | null): QRef | undefined {
  if (!raw) return undefined;
  const i = raw.indexOf(":");
  const prefix = i < 0 ? null : raw.slice(0, i);
  return { ns: el.lookupNamespaceURI(prefix), local: i < 0 ? raw : raw.slice(i + 1), raw };
}

/** Reads a WSDL document into a model. Hostile documents are rejected by the shared parser (DTD, entities, size, depth). */
export function parseWsdl(text: string): WsdlModel {
  const doc = parseSafe(text);
  const root = doc.documentElement;
  const v11 = root.namespaceURI === W11 && root.localName === "definitions";
  const v20 = root.namespaceURI === W20 && root.localName === "description";
  if (!v11 && !v20)
    return fail("NOT_WSDL", [
      "The root element is neither wsdl:definitions (WSDL 1.1) nor wsdl:description (WSDL 2.0).",
      "ធាតុរូតមិនមែន wsdl:definitions (WSDL 1.1) ឬ wsdl:description (WSDL 2.0) ទេ។",
    ]);
  const wns = root.namespaceURI;
  const m: WsdlModel = {
    version: v11 ? "1.1" : "2.0",
    name: root.getAttribute("name") ?? undefined,
    targetNamespace: root.getAttribute("targetNamespace") ?? "",
    services: [],
    bindings: [],
    portTypes: [],
    messages: [],
    schemas: [],
    imports: [],
    problems: [],
  };
  for (const imp of [...kids(root, wns, "import"), ...kids(root, wns, "include")])
    m.imports.push(imp.getAttribute("location") ?? imp.getAttribute("namespace") ?? "");
  for (const t of kids(root, wns, "types")) m.schemas.push(...kids(t, XSD, "schema"));
  const ioOf = (el: Element | undefined): WsdlIo | undefined => {
    if (!el) return undefined;
    return { message: qref(el, el.getAttribute("message")), element: qref(el, el.getAttribute("element")), parts: [] };
  };
  for (const msg of kids(root, wns, "message"))
    m.messages.push({
      name: msg.getAttribute("name") ?? "",
      parts: kids(msg, wns, "part").map((p) => ({
        name: p.getAttribute("name") ?? "",
        element: qref(p, p.getAttribute("element")),
        type: qref(p, p.getAttribute("type")),
      })),
    });
  for (const pt of kids(root, wns, v11 ? "portType" : "interface")) {
    const ops: WsdlOperation[] = kids(pt, wns, "operation").map((op) => ({
      name: op.getAttribute("name") ?? "",
      input: ioOf(kids(op, wns, "input")[0]),
      output: ioOf(kids(op, wns, "output")[0]),
      faults: [...kids(op, wns, "fault"), ...kids(op, wns, "infault"), ...kids(op, wns, "outfault")].map(
        (f) => f.getAttribute("name") ?? f.getAttribute("ref") ?? f.getAttribute("message") ?? "",
      ),
      pattern: op.getAttribute("pattern") ?? undefined,
      documentation: kids(op, wns, "documentation")[0]?.textContent?.trim() || undefined,
    }));
    m.portTypes.push({ name: pt.getAttribute("name") ?? "", operations: ops });
  }
  for (const b of kids(root, wns, "binding")) {
    const sb = kids(b, null).find((c) => c.localName === "binding" && (c.namespaceURI === SOAP11_BIND || c.namespaceURI === SOAP12_BIND));
    const bind: WsdlBinding = {
      name: b.getAttribute("name") ?? "",
      type: (v20 ? b.getAttribute("interface") : b.getAttribute("type")) ?? "",
      operations: [],
    };
    if (sb) {
      bind.soapVersion = sb.namespaceURI === SOAP12_BIND ? "1.2" : "1.1";
      bind.style = sb.getAttribute("style") ?? "document";
      bind.transport = sb.getAttribute("transport") ?? undefined;
    } else if (v20 && (b.getAttributeNS(W20_SOAP, "protocol") || b.getAttribute("type")?.startsWith(W20_SOAP))) {
      bind.soapVersion = "1.2";
    }
    for (const op of kids(b, wns, "operation")) {
      const so = kids(op, null).find(
        (c) => c.localName === "operation" && (c.namespaceURI === SOAP11_BIND || c.namespaceURI === SOAP12_BIND),
      );
      const body = kids(kids(op, wns, "input")[0] ?? op, null).find((c) => c.localName === "body");
      bind.operations.push({
        name: (op.getAttribute("name") ?? op.getAttribute("ref") ?? "").replace(/^.*:/, ""),
        soapAction: so ? (so.getAttribute("soapAction") ?? undefined) : op.getAttributeNS(W20_SOAP, "action") || undefined,
        style: so?.getAttribute("style") ?? undefined,
        use: body?.getAttribute("use") ?? undefined,
      });
    }
    m.bindings.push(bind);
  }
  for (const s of kids(root, wns, "service"))
    m.services.push({
      name: s.getAttribute("name") ?? "",
      ports: kids(s, wns, v11 ? "port" : "endpoint").map((p) => ({
        name: p.getAttribute("name") ?? "",
        binding: p.getAttribute("binding") ?? "",
        address:
          kids(p, null)
            .find((c) => c.localName === "address")
            ?.getAttribute("location") ??
          p.getAttribute("address") ??
          undefined,
      })),
    });
  for (const msgIo of m.portTypes.flatMap((p) => p.operations).flatMap((o) => [o.input, o.output])) {
    if (msgIo?.message) msgIo.parts = m.messages.find((x) => x.name === msgIo.message!.local)?.parts ?? [];
  }
  return m;
}

/** Cross-reference problems of a model (a structural lint, not a full schema validation). */
export function lintWsdl(m: WsdlModel): string[] {
  const p: string[] = [];
  const dup = (kind: string, names: string[]) => {
    for (const n of new Set(names.filter((x, i) => names.indexOf(x) !== i))) p.push(`Duplicate ${kind} name "${n}".`);
  };
  dup(
    "message",
    m.messages.map((x) => x.name),
  );
  dup(
    "portType/interface",
    m.portTypes.map((x) => x.name),
  );
  dup(
    "binding",
    m.bindings.map((x) => x.name),
  );
  dup(
    "service",
    m.services.map((x) => x.name),
  );
  const local = (s: string) => s.replace(/^.*:/, "");
  const types = new Set(m.portTypes.map((x) => x.name));
  for (const b of m.bindings) {
    if (!b.name) p.push("A binding has no name.");
    if (!types.has(local(b.type)))
      p.push(`Binding "${b.name}" refers to the missing ${m.version === "1.1" ? "portType" : "interface"} "${b.type}".`);
    const pt = m.portTypes.find((x) => x.name === local(b.type));
    for (const op of b.operations) {
      if (pt && !pt.operations.some((o) => o.name === local(op.name)))
        p.push(
          `Binding "${b.name}" has operation "${op.name}" that the ${m.version === "1.1" ? "portType" : "interface"} does not define.`,
        );
      if (m.version === "1.1" && b.soapVersion && op.soapAction === undefined)
        p.push(`Binding "${b.name}" operation "${op.name}" has no soapAction (SOAP 1.1 expects the attribute, an empty string is fine).`);
    }
    if (pt)
      for (const o of pt.operations)
        if (!b.operations.some((x) => local(x.name) === o.name)) p.push(`Binding "${b.name}" does not bind operation "${o.name}".`);
  }
  const bindings = new Set(m.bindings.map((x) => x.name));
  for (const s of m.services)
    for (const port of s.ports) {
      if (!bindings.has(local(port.binding)))
        p.push(`Port "${port.name}" of service "${s.name}" refers to the missing binding "${port.binding}".`);
      if (!port.address) p.push(`Port "${port.name}" of service "${s.name}" has no address.`);
      else if (!/^https?:\/\//i.test(port.address)) p.push(`Port "${port.name}" address "${port.address}" is not an http(s) URL.`);
    }
  if (m.version === "1.1") {
    const msgs = new Set(m.messages.map((x) => x.name));
    for (const pt of m.portTypes)
      for (const o of pt.operations)
        for (const io of [o.input, o.output])
          if (io?.message && !msgs.has(io.message.local))
            p.push(`Operation "${o.name}" refers to the missing message "${io.message.raw}".`);
  }
  if (!m.services.length) p.push("The document defines no service (no endpoint address).");
  if (!m.targetNamespace) p.push("The document has no targetNamespace.");
  return p;
}

export const bindingOf = (m: WsdlModel, ref: string): WsdlBinding | undefined => m.bindings.find((b) => b.name === ref.replace(/^.*:/, ""));

export interface FlatOperation {
  name: string;
  portType: string;
  soapAction?: string;
  soapVersion?: SoapVersion;
  style: string;
  use?: string;
  endpoint?: string;
  binding?: string;
  input?: WsdlIo;
  output?: WsdlIo;
  faults: string[];
  pattern?: string;
}

/** One entry per portType operation, joined with the first binding and endpoint that serves it. */
export function flattenOperations(m: WsdlModel): FlatOperation[] {
  const res: FlatOperation[] = [];
  for (const pt of m.portTypes)
    for (const op of pt.operations) {
      const b = m.bindings.find((x) => x.type.replace(/^.*:/, "") === pt.name);
      const bo = b?.operations.find((x) => x.name === op.name);
      const port = m.services.flatMap((s) => s.ports).find((p) => b && p.binding.replace(/^.*:/, "") === b.name);
      res.push({
        name: op.name,
        portType: pt.name,
        soapAction: bo?.soapAction,
        soapVersion: b?.soapVersion,
        style: bo?.style ?? b?.style ?? "document",
        use: bo?.use,
        endpoint: port?.address,
        binding: b?.name,
        input: op.input,
        output: op.output,
        faults: op.faults,
        pattern: op.pattern,
      });
    }
  return res;
}

// ------------------------------------------------------------------ XSD index and sample generation

export interface SchemaIndex {
  elements: Map<string, Element>;
  complexTypes: Map<string, Element>;
  simpleTypes: Map<string, Element>;
  groups: Map<string, Element>;
  tnsOf: Map<Element, { tns: string; qualified: boolean }>;
}

const key = (ns: string | null, local: string): string => `{${ns ?? ""}}${local}`;

export function indexSchemas(schemas: Element[]): SchemaIndex {
  const idx: SchemaIndex = { elements: new Map(), complexTypes: new Map(), simpleTypes: new Map(), groups: new Map(), tnsOf: new Map() };
  for (const s of schemas) {
    const tns = s.getAttribute("targetNamespace") ?? "";
    const qualified = s.getAttribute("elementFormDefault") === "qualified";
    for (const c of kids(s, XSD)) {
      const n = c.getAttribute("name");
      if (!n) continue;
      idx.tnsOf.set(c, { tns, qualified });
      const k = key(tns, n);
      if (c.localName === "element") idx.elements.set(k, c);
      else if (c.localName === "complexType") idx.complexTypes.set(k, c);
      else if (c.localName === "simpleType") idx.simpleTypes.set(k, c);
      else if (c.localName === "group") idx.groups.set(k, c);
    }
  }
  return idx;
}

const BUILTIN: Record<string, string> = {
  string: "string",
  normalizedString: "string",
  token: "string",
  anyURI: "https://example.com/",
  language: "en",
  Name: "name",
  NCName: "name",
  ID: "id1",
  IDREF: "id1",
  NMTOKEN: "token",
  int: "1",
  integer: "1",
  long: "1",
  short: "1",
  byte: "1",
  unsignedInt: "1",
  unsignedLong: "1",
  unsignedShort: "1",
  unsignedByte: "1",
  nonNegativeInteger: "1",
  positiveInteger: "1",
  negativeInteger: "-1",
  nonPositiveInteger: "-1",
  decimal: "1.5",
  double: "1.5",
  float: "1.5",
  boolean: "true",
  date: "2024-01-15",
  dateTime: "2024-01-15T10:00:00Z",
  time: "10:00:00",
  duration: "P1D",
  gYear: "2024",
  gYearMonth: "2024-01",
  gMonth: "--01",
  gDay: "---15",
  gMonthDay: "--01-15",
  base64Binary: "SGVsbG8=",
  hexBinary: "48656C6C6F",
  QName: "tns:name",
  anyType: "string",
  anySimpleType: "string",
};

export interface GenCtx {
  idx: SchemaIndex;
  prefixes: Map<string, string>;
  notes: string[];
  includeOptional: boolean;
  nodes: number;
}

const MAX_DEPTH = 8;
const MAX_NODES = 600;

export function prefixFor(ctx: GenCtx, ns: string): string {
  let p = ctx.prefixes.get(ns);
  if (!p) {
    p = `ns${ctx.prefixes.size + 1}`;
    ctx.prefixes.set(ns, p);
  }
  return p;
}

function resolveType(el: Element, raw: string | null): { ns: string | null; local: string } | null {
  if (!raw) return null;
  const i = raw.indexOf(":");
  return { ns: el.lookupNamespaceURI(i < 0 ? null : raw.slice(0, i)), local: i < 0 ? raw : raw.slice(i + 1) };
}

function simpleSample(el: Element, ctx: GenCtx, depth: number): string {
  const r = kids(el, XSD, "restriction")[0];
  if (r) {
    const en = kids(r, XSD, "enumeration")[0];
    if (en) return en.getAttribute("value") ?? "";
    const base = resolveType(r, r.getAttribute("base"));
    let v = base ? typeSample(base, ctx, depth + 1) : "string";
    const max = Number(kids(r, XSD, "maxLength")[0]?.getAttribute("value"));
    const min = Number(kids(r, XSD, "minLength")[0]?.getAttribute("value"));
    if (Number.isFinite(max) && max > 0 && v.length > max) v = v.slice(0, max);
    if (Number.isFinite(min) && v.length < min) v = v.padEnd(min, "x");
    const lo = kids(r, XSD, "minInclusive")[0]?.getAttribute("value");
    if (lo !== undefined && lo !== null && /^-?\d+(\.\d+)?$/.test(lo)) v = lo;
    return v;
  }
  const list = kids(el, XSD, "list")[0];
  if (list) {
    const it = resolveType(list, list.getAttribute("itemType"));
    return it ? typeSample(it, ctx, depth + 1) : "string";
  }
  const un = kids(el, XSD, "union")[0];
  if (un) {
    const first = resolveType(un, (un.getAttribute("memberTypes") ?? "").split(/\s+/)[0]);
    return first ? typeSample(first, ctx, depth + 1) : "string";
  }
  return "string";
}

function typeSample(t: { ns: string | null; local: string }, ctx: GenCtx, depth: number): string {
  if (depth > MAX_DEPTH) return "string";
  if (t.ns === XSD) return BUILTIN[t.local] ?? "string";
  const st = ctx.idx.simpleTypes.get(key(t.ns, t.local));
  return st ? simpleSample(st, ctx, depth) : (BUILTIN[t.local] ?? "string");
}

/** Sample XML (without namespace declarations) of one xs:element declaration; `ctx.prefixes` collects the namespaces used. */
export function sampleElement(el: Element, ctx: GenCtx, depth = 0, ind = "  "): string {
  if (++ctx.nodes > MAX_NODES) return "";
  const pad = ind.repeat(depth);
  const ref = el.getAttribute("ref");
  if (ref) {
    const r = resolveType(el, ref);
    const target = r && ctx.idx.elements.get(key(r.ns, r.local));
    if (!target) {
      ctx.notes.push(`Element reference ${ref} is not defined in the WSDL types (imported schemas are not fetched).`);
      return `${pad}<!-- unresolved element ${escapeXml(ref).replaceAll("--", "- -")} -->\n`;
    }
    return sampleElement(target, ctx, depth, ind);
  }
  const name = el.getAttribute("name") ?? "item";
  const info = ctx.idx.tnsOf.get(el);
  const parentSchema = (() => {
    let p: Element | null = el;
    while (p && !(p.namespaceURI === XSD && p.localName === "schema")) p = p.parentElement;
    return p;
  })();
  const tns = info?.tns ?? parentSchema?.getAttribute("targetNamespace") ?? "";
  const qualified = info
    ? true
    : (el.getAttribute("form") ?? (parentSchema?.getAttribute("elementFormDefault") === "qualified" ? "qualified" : "unqualified")) ===
      "qualified";
  const tag = qualified && tns ? `${prefixFor(ctx, tns)}:${name}` : name;
  if (depth > MAX_DEPTH) return `${pad}<!-- ${escapeXml(name)}: maximum depth reached -->\n`;
  const typeRef = resolveType(el, el.getAttribute("type"));
  const inlineComplex = kids(el, XSD, "complexType")[0];
  const inlineSimple = kids(el, XSD, "simpleType")[0];
  let ct: Element | undefined = inlineComplex;
  if (!ct && typeRef && typeRef.ns !== XSD) ct = ctx.idx.complexTypes.get(key(typeRef.ns, typeRef.local));
  if (el.getAttribute("fixed") ?? el.getAttribute("default"))
    return `${pad}<${tag}>${escapeXml(el.getAttribute("fixed") ?? el.getAttribute("default") ?? "")}</${tag}>\n`;
  if (ct) {
    const { attrs, inner, text } = complexSample(ct, ctx, depth + 1, ind);
    if (inner) return `${pad}<${tag}${attrs}>\n${inner}${pad}</${tag}>\n`;
    return text !== undefined ? `${pad}<${tag}${attrs}>${escapeXml(text)}</${tag}>\n` : `${pad}<${tag}${attrs}/>\n`;
  }
  const value = inlineSimple ? simpleSample(inlineSimple, ctx, depth) : typeRef ? typeSample(typeRef, ctx, depth) : "string";
  return `${pad}<${tag}>${escapeXml(value)}</${tag}>\n`;
}

function complexSample(ct: Element, ctx: GenCtx, depth: number, ind: string, seen = 0): { attrs: string; inner: string; text?: string } {
  let attrs = "";
  let inner = "";
  let text: string | undefined;
  if (seen > 6) return { attrs, inner };
  const attr = (a: Element) => {
    const n = a.getAttribute("name");
    if (!n || (a.getAttribute("use") !== "required" && !ctx.includeOptional)) return;
    const t = resolveType(a, a.getAttribute("type"));
    const v = t ? typeSample(t, ctx, depth) : (a.getAttribute("fixed") ?? "string");
    attrs += ` ${n}="${escapeAttribute(a.getAttribute("fixed") ?? v)}"`;
  };
  const particle = (p: Element, inChoice = false): void => {
    const min = p.getAttribute("minOccurs");
    if (!inChoice && min === "0" && !ctx.includeOptional) return;
    switch (p.localName) {
      case "element":
        inner += sampleElement(p, ctx, depth, ind);
        break;
      case "sequence":
      case "all":
        for (const c of kids(p, XSD)) particle(c);
        break;
      case "choice": {
        const first = kids(p, XSD).find((c) => ["element", "sequence", "choice", "group", "any"].includes(c.localName));
        if (first) particle(first, true);
        break;
      }
      case "group": {
        const r = resolveType(p, p.getAttribute("ref"));
        const g = r && ctx.idx.groups.get(key(r.ns, r.local));
        if (g) for (const c of kids(g, XSD)) particle(c);
        break;
      }
      case "any":
        inner += `${ind.repeat(depth)}<!-- xs:any: any element from ${escapeXml(p.getAttribute("namespace") ?? "##any").replaceAll("--", "- -")} -->\n`;
        break;
      default:
    }
  };
  const content = (c: Element) => {
    for (const k of kids(c, XSD)) {
      if (k.localName === "attribute") attr(k);
      else if (["sequence", "all", "choice", "group", "any"].includes(k.localName)) particle(k);
    }
  };
  const cc = kids(ct, XSD, "complexContent")[0];
  const sc = kids(ct, XSD, "simpleContent")[0];
  if (cc) {
    const ext = kids(cc, XSD).find((c) => c.localName === "extension" || c.localName === "restriction");
    if (ext) {
      const b = resolveType(ext, ext.getAttribute("base"));
      const baseCt = b && ext.localName === "extension" ? ctx.idx.complexTypes.get(key(b.ns, b.local)) : undefined;
      if (baseCt) {
        const base = complexSample(baseCt, ctx, depth, ind, seen + 1);
        attrs += base.attrs;
        inner += base.inner;
      }
      content(ext);
    }
  } else if (sc) {
    const ext = kids(sc, XSD).find((c) => c.localName === "extension" || c.localName === "restriction");
    if (ext) {
      const b = resolveType(ext, ext.getAttribute("base"));
      text = b ? typeSample(b, ctx, depth) : "string";
      for (const a of kids(ext, XSD, "attribute")) attr(a);
    }
  } else content(ct);
  if (ct.getAttribute("mixed") === "true" && !inner) text = "text";
  return { attrs, inner, text };
}

export function namespaceDecls(ctx: GenCtx): string {
  return [...ctx.prefixes.entries()].map(([ns, p]) => ` xmlns:${p}="${escapeAttribute(ns)}"`).join("");
}

/** Body XML of the SOAP request of an operation (document/literal wrapper element, or the rpc wrapper with its parts). */
export function sampleRequestBody(m: WsdlModel, op: FlatOperation, includeOptional = true): { xml: string; notes: string[] } {
  const ctx: GenCtx = { idx: indexSchemas(m.schemas), prefixes: new Map(), notes: [], includeOptional, nodes: 0 };
  if (m.imports.length)
    ctx.notes.push(
      `The WSDL imports ${m.imports.length} other document(s); they are not fetched, so their types are sampled as plain strings.`,
    );
  const parts = op.input?.parts ?? [];
  let body = "";
  const elementDirect = op.input?.element;
  if (elementDirect) {
    const el = ctx.idx.elements.get(key(elementDirect.ns, elementDirect.local));
    body = el ? sampleElement(el, ctx, 1) : `    <!-- element ${escapeXml(elementDirect.raw)} not found in the WSDL types -->\n`;
  } else if (op.style === "rpc" || parts.some((p) => p.type && !p.element)) {
    const ns = m.targetNamespace;
    const wrapper = `${prefixFor(ctx, ns || "urn:example:rpc")}:${op.name}`;
    const inner = parts
      .map((p) => {
        if (p.element) {
          const el = ctx.idx.elements.get(key(p.element.ns, p.element.local));
          return el ? sampleElement(el, ctx, 2) : "";
        }
        const ct = p.type && ctx.idx.complexTypes.get(key(p.type.ns, p.type.local));
        if (ct) {
          const c = complexSample(ct, ctx, 3, "  ");
          return `      <${p.name}${c.attrs}>\n${c.inner}      </${p.name}>\n`;
        }
        return `      <${p.name}>${escapeXml(p.type ? typeSample(p.type, ctx, 0) : "string")}</${p.name}>\n`;
      })
      .join("");
    body = `    <${wrapper}>\n${inner}    </${wrapper}>\n`;
  } else if (parts[0]?.element) {
    const el = ctx.idx.elements.get(key(parts[0].element.ns, parts[0].element.local));
    body = el ? sampleElement(el, ctx, 1) : `    <!-- element ${escapeXml(parts[0].element.raw)} not found in the WSDL types -->\n`;
  } else {
    ctx.notes.push("The operation has no input message; the body is empty.");
  }
  // re-indent root of the sample so it sits two levels below Envelope
  const decls = namespaceDecls(ctx);
  const withDecls = decls && body ? body.replace(/^(\s*<[^\s>/]+)/, `$1${decls}`) : body;
  return { xml: withDecls, notes: ctx.notes };
}

/** Parameters and return value of an operation as flat name/type lists (for the Java and C# skeletons). */
export interface FlatParam {
  name: string;
  xsdType: string;
  many: boolean;
}
export function operationSignature(m: WsdlModel, op: FlatOperation): { params: FlatParam[]; returns: FlatParam | null; wrapper?: string } {
  const idx = indexSchemas(m.schemas);
  const fromElement = (ref: QRef | undefined): FlatParam[] | null => {
    if (!ref) return null;
    const el = idx.elements.get(key(ref.ns, ref.local));
    if (!el) return null;
    const typeRef = resolveType(el, el.getAttribute("type"));
    const ct =
      kids(el, XSD, "complexType")[0] ?? (typeRef && typeRef.ns !== XSD ? idx.complexTypes.get(key(typeRef.ns, typeRef.local)) : undefined);
    if (!ct) return [{ name: ref.local, xsdType: typeRef?.local ?? "string", many: false }];
    const seq = kids(ct, XSD).find((c) => ["sequence", "all"].includes(c.localName));
    return kids(seq ?? ct, XSD, "element").map((e) => {
      const t = resolveType(e, e.getAttribute("type"));
      const nm = e.getAttribute("name") ?? e.getAttribute("ref")?.replace(/^.*:/, "") ?? "arg";
      return {
        name: nm,
        xsdType: t ? (t.ns === XSD ? t.local : `complex:${t.local}`) : "complex:" + nm,
        many: e.getAttribute("maxOccurs") === "unbounded" || Number(e.getAttribute("maxOccurs")) > 1,
      };
    });
  };
  const partsToParams = (io: WsdlIo | undefined): FlatParam[] =>
    (io?.parts ?? []).map((p) => ({
      name: p.name,
      xsdType: p.type ? (p.type.ns === XSD ? p.type.local : `complex:${p.type.local}`) : `complex:${p.element?.local ?? p.name}`,
      many: false,
    }));
  const direct = fromElement(op.input?.element) ?? fromElement(op.input?.parts?.[0]?.element);
  const params = direct ?? partsToParams(op.input);
  const outDirect = fromElement(op.output?.element) ?? fromElement(op.output?.parts?.[0]?.element);
  const outs = outDirect ?? partsToParams(op.output);
  return { params, returns: outs[0] ?? null, wrapper: op.input?.element?.local ?? op.input?.parts?.[0]?.element?.local };
}

export const soapNsOf = (v: SoapVersion | undefined): string => (v === "1.2" ? NS12 : NS11);
