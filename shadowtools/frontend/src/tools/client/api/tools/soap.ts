/* API Tools: SOAP and XML API tools (SOAP_TOOLS). Envelope, header, fault, validation and network tools live here; the WSDL tools are in
 * soap-wsdl.ts and the XML-RPC / JSON-RPC tools in soap-rpc.ts. XML parsing, formatting and fault/WSDL engines come from the XML Tools family. */
import { Opts } from "../../shared/opts";
import { integrationTools } from "../../xml/tools/protocol";
import { escapeXml } from "../../xml/core/serialize";
import { jsonOut, out, defineTool, fail, fromBoth, fromText, parseJson, selectOpt, type ApiToolMap, type ApiOption } from "../core/spec";
import { parseHttpMessage, toRawHttp, type HeaderPair } from "../core/request";
import { NET_OPTIONS, netOut, runNet } from "../core/rpcnet";
import {
  OPT,
  WSA,
  analyzeFault,
  buildEnvelope,
  buildFault,
  checkAction,
  detectVersion,
  ensureEnvelope,
  faultCodes,
  formatXml,
  isEnvelope,
  jsonToXml,
  opt,
  parseHeaderLines,
  parseNamespaces,
  parseSafe,
  soapHeaders,
  soapSpec,
  validateEnvelope,
  validationReport,
  wsFromOpts,
  type SoapVersion,
} from "../core/soap";
import { toCurl } from "../core/request";
import { SOAP_RPC_TOOLS } from "./soap-rpc";
import { SOAP_WSDL_TOOLS } from "./soap-wsdl";

const BODY = '<m:GetOrder xmlns:m="http://example.com/orders"><m:orderId>1001</m:orderId></m:GetOrder>';
const REQ_ENV = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body>${BODY}</soapenv:Body></soapenv:Envelope>`;
const RESP_BODY =
  '<m:GetOrderResponse xmlns:m="http://example.com/orders"><m:status>SHIPPED</m:status><m:total currency="USD">42.50</m:total></m:GetOrderResponse>';
const RESP_ENV = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body>${RESP_BODY}</soapenv:Body></soapenv:Envelope>`;
const FAULT_11 =
  '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body><soapenv:Fault><faultcode>soapenv:Client</faultcode><faultstring>Order 1001 not found</faultstring><detail><e:code xmlns:e="urn:example:errors">E404</e:code></detail></soapenv:Fault></soapenv:Body></soapenv:Envelope>';
const FAULT_12 =
  '<env:Envelope xmlns:env="http://www.w3.org/2003/05/soap-envelope" xmlns:f="urn:example:faults"><env:Body><env:Fault><env:Code><env:Value>env:Sender</env:Value><env:Subcode><env:Value>f:OrderNotFound</env:Value></env:Subcode></env:Code><env:Reason><env:Text xml:lang="en">Order 1001 not found</env:Text></env:Reason><env:Detail><f:orderId>1001</f:orderId></env:Detail></env:Fault></env:Body></env:Envelope>';

const inputXml = (en: string, kh: string, def = ""): ApiOption => ({
  name: "input",
  type: "textarea",
  required: true,
  default: def,
  desc: [en, kh],
});
const optionalInput = (en: string, kh: string): ApiOption => ({
  name: "input",
  type: "textarea",
  required: false,
  default: "",
  desc: [en, kh],
});
const ver = (o: Opts): SoapVersion => o.choice("version", ["1.1", "1.2"] as const, "1.1");

const REAL_NOTE = [
  "SOAP over HTTP: the browser sends the request itself, so the service must allow this site with CORS; otherwise copy the cURL command.",
  "SOAP តាម HTTP៖ កម្មវិធីរុករកផ្ញើសំណើដោយខ្លួនឯង ដូច្នេះសេវាត្រូវអនុញ្ញាតគេហទំព័រនេះតាម CORS បើមិនដូច្នោះទេ សូមចម្លងពាក្យបញ្ជា cURL។",
] as const;

/** Sections of a built SOAP request: envelope, HTTP request and cURL. */
function describeRequest(xml: string, version: SoapVersion, action: string, url: string, extra: HeaderPair[]): string {
  const spec = soapSpec({ url, version, action, xml, headers: extra });
  return [
    `# SOAP ${version} envelope`,
    xml,
    "",
    "# HTTP request",
    toRawHttp(spec),
    "",
    "# cURL",
    toCurl(spec, { multiline: true, redact: true }),
    "",
  ].join("\n");
}

const NET_COMMON: ApiOption[] = [
  OPT.endpoint,
  OPT.version(),
  OPT.action,
  OPT.httpHeaders,
  OPT.wsMode,
  OPT.wsUser,
  OPT.wsPassword,
  OPT.wsTimestamp,
  OPT.wsCreated,
  ...NET_OPTIONS,
];

async function netRequest(text: string, o: Opts) {
  const version = ver(o);
  const url = o.str("endpoint", "")!;
  if (!url) fail("NO_URL", ["Enter the service endpoint URL.", "សូមបញ្ចូល URL endpoint របស់សេវា។"]);
  const ws = await wsFromOpts(o, version);
  let xml: string;
  if (isEnvelope(text)) {
    xml = text;
    if (ws)
      fail("WS_WITH_ENVELOPE", [
        "WS-Security options need a body fragment as input, not a full Envelope (add the header yourself).",
        "ជម្រើស WS-Security ត្រូវការបំណែក body ជា input មិនមែន Envelope ពេញទេ (សូមបន្ថែម header ខ្លួនឯង)។",
      ]);
  } else xml = buildEnvelope({ version, body: text, header: ws });
  const action = o.str("action", "") ?? "";
  const spec = soapSpec({ url, version, action, xml: formatXml(xml, 0), headers: parseHeaderLines(o.str("headers", "")) });
  return { spec, xml, version };
}

const prettyXml = (b: string): string => formatXml(b, 2);

const SENSITIVE = true;

export const SOAP_CORE_TOOLS: ApiToolMap = {
  "soap-envelope-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត SOAP Envelope",
    desc: [
      "Wraps a body (and optional header, namespaces and WS-Security UsernameToken or Timestamp) into a well-formed SOAP 1.1 or 1.2 envelope.",
      "ដាក់ body (និង header, namespace, WS-Security UsernameToken ឬ Timestamp ជាជម្រើស) ក្នុង SOAP 1.1 ឬ 1.2 envelope ត្រឹមត្រូវ។",
    ],
    use: [
      "Use it when you have the operation XML and need the envelope around it, with the right namespace for the SOAP version.",
      "ប្រើពេលអ្នកមាន XML របស់ប្រតិបត្តិការ ហើយត្រូវការ envelope ជុំវិញវា ជាមួយ namespace ត្រឹមត្រូវតាមកំណែ SOAP។",
    ],
    kind: "generator",
    sensitive: SENSITIVE,
    ui: { inputLanguage: "xml", outputLanguage: "xml" },
    options: [
      inputXml("The body content: one or more XML elements (the operation).", "មាតិកា body៖ ធាតុ XML មួយ ឬច្រើន (ប្រតិបត្តិការ)។"),
      OPT.version(),
      OPT.prefix,
      OPT.namespaces,
      OPT.header,
      OPT.wsMode,
      OPT.wsUser,
      OPT.wsPassword,
      OPT.wsTimestamp,
      OPT.wsCreated,
      OPT.wsTtl,
      OPT.wsNonce,
      OPT.indent,
    ],
    samples: [
      { input: BODY, options: { version: "1.1" } },
      {
        input: "<ord:CreateOrder><ord:sku>A-7</ord:sku><ord:qty>2</ord:qty></ord:CreateOrder>",
        options: {
          version: "1.2",
          prefix: "env",
          namespaces: "ord=http://example.com/orders",
          wsMode: "digest",
          wsUser: "alice",
          wsTimestamp: true,
          wsTtl: 120,
        },
      },
    ],
    limits: [
      "Fragments are checked for well-formedness only; they are not validated against a schema. A real password typed here is used to compute the digest in your browser only.",
      "បំណែកត្រូវបានពិនិត្យតែភាពត្រឹមត្រូវនៃ XML ប៉ុណ្ណោះ មិនត្រូវបានផ្ទៀងផ្ទាត់នឹង schema ទេ។ ពាក្យសម្ងាត់ដែលវាយនៅទីនេះត្រូវបានប្រើគណនា digest ក្នុងកម្មវិធីរុករករបស់អ្នកតែប៉ុណ្ណោះ។",
    ],
    related: ["soap-request-builder", "soap-header-generator", "soap-body-generator", "soap-request-validator"],
    run: fromText(async (text, o) => {
      const version = ver(o);
      const prefix = o.str("prefix", "soapenv")!;
      const header = [o.str("header", "") ?? "", await wsFromOpts(o, version, prefix)].filter(Boolean).join("\n");
      const xml = buildEnvelope({
        version,
        body: text,
        header,
        prefix,
        namespaces: parseNamespaces(o.str("namespaces", "")),
        indent: o.int("indent", 2, 0, 8),
      });
      return out(xml + "\n", "envelope.xml", "application/xml", { soapVersion: version, bytes: xml.length });
    }),
  }),

  "soap-header-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត SOAP Header",
    desc: [
      "Generates SOAP header blocks: WS-Security (UsernameToken, Timestamp), WS-Addressing (To, Action, MessageID, ReplyTo) or a custom block with mustUnderstand and role/actor.",
      "បង្កើត SOAP header block៖ WS-Security (UsernameToken, Timestamp) WS-Addressing (To, Action, MessageID, ReplyTo) ឬ block ផ្ទាល់ខ្លួនដែលមាន mustUnderstand និង role/actor។",
    ],
    use: [
      "Use it to produce just the Header of a message, including the version-specific attributes (actor for 1.1, role and relay for 1.2).",
      "ប្រើដើម្បីបង្កើតតែ Header នៃសារ រួមទាំងគុណលក្ខណៈតាមកំណែ (actor សម្រាប់ 1.1, role និង relay សម្រាប់ 1.2)។",
    ],
    kind: "generator",
    sensitive: SENSITIVE,
    ui: { inputLanguage: "xml", outputLanguage: "xml" },
    options: [
      optionalInput(
        "Content of the custom header block (XML), used when kind is custom.",
        "មាតិកា header block ផ្ទាល់ខ្លួន (XML) ប្រើពេល kind ជា custom។",
      ),
      selectOpt("kind", ["ws-security", "ws-addressing", "custom"], "ws-security", ["Which header to generate.", "header ដែលត្រូវបង្កើត។"]),
      OPT.version(),
      OPT.prefix,
      OPT.wsMode,
      OPT.wsUser,
      OPT.wsPassword,
      OPT.wsTimestamp,
      OPT.wsCreated,
      OPT.wsTtl,
      OPT.wsNonce,
      opt("to", "text", "https://example.com/ws/orders", "WS-Addressing To address.", "អាសយដ្ឋាន To របស់ WS-Addressing។"),
      opt("wsaAction", "text", "http://example.com/orders/GetOrder", "WS-Addressing Action URI.", "Action URI របស់ WS-Addressing។"),
      opt(
        "messageId",
        "text",
        "urn:uuid:3f2a9c1e-5b7d-4e21-9a0c-6d1f8b2e4a10",
        "WS-Addressing MessageID (use a fresh unique value per message).",
        "MessageID របស់ WS-Addressing (ប្រើតម្លៃថ្មីតែមួយគត់ក្នុងមួយសារ)។",
      ),
      opt(
        "replyTo",
        "text",
        "http://www.w3.org/2005/08/addressing/anonymous",
        "WS-Addressing ReplyTo address.",
        "អាសយដ្ឋាន ReplyTo របស់ WS-Addressing។",
      ),
      opt("blockName", "text", "TraceId", "Local name of the custom header block.", "ឈ្មោះក្នុងតំបន់នៃ header block ផ្ទាល់ខ្លួន។"),
      opt(
        "blockNamespace",
        "text",
        "urn:example:trace",
        "Namespace of the custom header block (header blocks must be namespace qualified).",
        "namespace នៃ header block ផ្ទាល់ខ្លួន (header block ត្រូវមាន namespace)។",
      ),
      opt(
        "mustUnderstand",
        "boolean",
        false,
        "Mark the block mustUnderstand=1 so receivers that do not understand it must fault.",
        "កំណត់ block ជា mustUnderstand=1 ដើម្បីឱ្យអ្នកទទួលដែលមិនយល់ត្រូវ fault។",
      ),
      opt(
        "role",
        "text",
        "",
        "Target node: actor (SOAP 1.1) or role (SOAP 1.2) URI.",
        "node គោលដៅ៖ actor (SOAP 1.1) ឬ role (SOAP 1.2) URI។",
      ),
    ],
    samples: [
      { input: "", options: { kind: "ws-security", wsMode: "text", wsUser: "alice", wsTimestamp: true } },
      {
        input: "ab-42",
        options: { kind: "custom", version: "1.2", mustUnderstand: true, role: "http://www.w3.org/2003/05/soap-envelope/role/next" },
      },
    ],
    limits: [
      "The envelope shown around the header has an empty Body so that the result is a valid message you can paste into your own.",
      "envelope ដែលបង្ហាញជុំវិញ header មាន Body ទទេ ដើម្បីឱ្យលទ្ធផលជាសារត្រឹមត្រូវ ដែលអ្នកអាចបិទភ្ជាប់ចូលសារផ្ទាល់ខ្លួន។",
    ],
    related: ["soap-envelope-generator", "soap-request-validator"],
    run: fromBoth(async (text, o) => {
      const version = ver(o);
      const prefix = o.str("prefix", "soapenv")!;
      const kind = o.choice("kind", ["ws-security", "ws-addressing", "custom"] as const, "ws-security");
      const mu = o.bool("mustUnderstand", false) ? ` ${prefix}:mustUnderstand="1"` : "";
      let header = "";
      if (kind === "ws-security") {
        header = await wsFromOpts(
          new Opts({ ...o.raw, wsMode: o.str("wsMode", "none") === "none" && !o.bool("wsTimestamp", false) ? "text" : o.raw.wsMode }),
          version,
          prefix,
        );
      } else if (kind === "ws-addressing") {
        header = [
          `<wsa:To xmlns:wsa="${WSA}"${mu}>${escapeXml(o.str("to", "")!)}</wsa:To>`,
          `<wsa:Action xmlns:wsa="${WSA}"${mu}>${escapeXml(o.str("wsaAction", "")!)}</wsa:Action>`,
          `<wsa:MessageID xmlns:wsa="${WSA}">${escapeXml(o.str("messageId", "")!)}</wsa:MessageID>`,
          `<wsa:ReplyTo xmlns:wsa="${WSA}"><wsa:Address>${escapeXml(o.str("replyTo", "")!)}</wsa:Address></wsa:ReplyTo>`,
        ].join("\n");
      } else {
        const name = o.str("blockName", "Block")!;
        const ns = o.str("blockNamespace", "")!;
        if (!ns)
          fail("NO_NAMESPACE", [
            "A custom header block must be namespace qualified: enter blockNamespace.",
            "header block ផ្ទាល់ខ្លួនត្រូវមាន namespace៖ សូមបញ្ចូល blockNamespace។",
          ]);
        const role = o.str("role", "")!;
        const roleAttr = role ? ` ${prefix}:${version === "1.1" ? "actor" : "role"}="${escapeXml(role).replaceAll('"', "&quot;")}"` : "";
        header = `<h:${name} xmlns:h="${escapeXml(ns).replaceAll('"', "&quot;")}"${mu}${roleAttr}>${escapeXml(text.trim())}</h:${name}>`;
      }
      const xml = buildEnvelope({ version, prefix, body: "", header });
      return out(xml + "\n", "soap-header.xml", "application/xml", { soapVersion: version, kind });
    }, false),
  }),

  "soap-body-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត SOAP Body",
    desc: [
      "Turns a JSON object into the XML body of a SOAP operation: keys become elements, arrays repeat, @name keys become attributes and #text is element text.",
      "បំលែងវត្ថុ JSON ទៅជា body XML របស់ប្រតិបត្តិការ SOAP៖ key ក្លាយជាធាតុ array ធ្វើឡើងវិញ key @name ជាគុណលក្ខណៈ ហើយ #text ជាអត្ថបទ។",
    ],
    use: [
      "Use it when you know the parameters as JSON and want the namespaced operation element without hand-writing XML.",
      "ប្រើពេលអ្នកស្គាល់ប៉ារ៉ាម៉ែត្រជា JSON ហើយចង់បានធាតុប្រតិបត្តិការមាន namespace ដោយមិនសរសេរ XML ដោយដៃ។",
    ],
    kind: "generator",
    ui: { inputLanguage: "json", outputLanguage: "xml" },
    options: [
      inputXml("The operation parameters as a JSON object.", "ប៉ារ៉ាម៉ែត្រប្រតិបត្តិការជាវត្ថុ JSON។"),
      opt("operation", "text", "GetOrder", "Name of the operation element that wraps the parameters.", "ឈ្មោះធាតុប្រតិបត្តិការដែលរុំប៉ារ៉ាម៉ែត្រ។"),
      opt(
        "namespace",
        "text",
        "http://example.com/orders",
        "Namespace URI of the operation element (empty for none).",
        "namespace URI នៃធាតុប្រតិបត្តិការ (ទទេ បើគ្មាន)។",
      ),
      opt("nsPrefix", "text", "m", "Prefix for that namespace.", "បុព្វបទសម្រាប់ namespace នោះ។"),
      opt("envelope", "boolean", false, "Wrap the body in a SOAP envelope.", "រុំ body ក្នុង SOAP envelope។"),
      OPT.version(),
    ],
    samples: [
      { input: '{"orderId": 1001}' },
      {
        input: '{"items": [{"@sku": "A-7", "qty": 2}, {"@sku": "B-9", "qty": 1}], "note": "a < b & c", "gift": null}',
        options: { operation: "CreateOrder", envelope: true, version: "1.2" },
      },
    ],
    limits: [
      "JSON has no attribute or namespace concept beyond the @ and #text conventions; schema-driven bodies come from the WSDL to SOAP Request Generator.",
      "JSON មិនមានគំនិត attribute ឬ namespace លើសពីអនុសញ្ញា @ និង #text ទេ៖ body តាម schema មកពី WSDL to SOAP Request Generator។",
    ],
    related: ["soap-envelope-generator", "wsdl-to-soap-request-generator"],
    run: fromText((text, o) => {
      const data = parseJson(text);
      const op = o.str("operation", "Operation")!;
      const ns = o.str("namespace", "")!;
      const px = ns ? o.str("nsPrefix", "m")! : "";
      const inner = jsonToXml(data && typeof data === "object" && !Array.isArray(data) ? data : { value: data }, op, px).replace(
        /^(<[^\s>/]+)/,
        ns ? `$1 xmlns:${px}="${escapeXml(ns).replaceAll('"', "&quot;")}"` : "$1",
      );
      const body = inner;
      const xml = o.bool("envelope", false) ? buildEnvelope({ version: ver(o), body }) : formatXml(body, 2);
      return out(xml + "\n", "soap-body.xml", "application/xml");
    }),
  }),

  "soap-fault-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត SOAP Fault",
    desc: [
      "Builds a SOAP 1.1 (faultcode, faultstring, faultactor, detail) or SOAP 1.2 (Code, Subcode, Reason, Node, Role, Detail) fault message, checking the code against the version.",
      "បង្កើតសារ fault របស់ SOAP 1.1 (faultcode, faultstring, faultactor, detail) ឬ SOAP 1.2 (Code, Subcode, Reason, Node, Role, Detail) ដោយពិនិត្យកូដតាមកំណែ។",
    ],
    use: [
      "Use it to prepare error responses for a service or mock, or to see how Client/Server map to Sender/Receiver between versions.",
      "ប្រើដើម្បីរៀបចំចម្លើយកំហុសសម្រាប់សេវា ឬ mock ឬមើលពីរបៀបដែល Client/Server ត្រូវនឹង Sender/Receiver រវាងកំណែ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "xml" },
    options: [
      inputXml("The human readable reason (faultstring / Reason text).", "មូលហេតុដែលមនុស្សអាចអានបាន (faultstring / អត្ថបទ Reason)។"),
      OPT.version("1.2"),
      selectOpt("code", ["Client", "Server", "Sender", "Receiver", "VersionMismatch", "MustUnderstand", "DataEncodingUnknown"], "Server", [
        "Fault code. Client/Server are SOAP 1.1 names, Sender/Receiver the 1.2 equivalents; either is converted.",
        "កូដ fault។ Client/Server ជាឈ្មោះ SOAP 1.1 Sender/Receiver ជាសមមូល 1.2 ហើយអាចប្រើបានទាំងពីរ។",
      ]),
      opt(
        "subcode",
        "text",
        "",
        "SOAP 1.2 Subcode (QName like f:OrderNotFound, or a bare name).",
        "SOAP 1.2 Subcode (QName ដូចជា f:OrderNotFound ឬឈ្មោះទទេ)។",
      ),
      opt("lang", "text", "en", "xml:lang of the reason text.", "xml:lang នៃអត្ថបទ reason។"),
      opt("detail", "textarea", "", "Detail XML (application error information).", "XML Detail (ព័ត៌មានកំហុសកម្មវិធី)។"),
      opt("actor", "text", "", "faultactor (1.1) or Role (1.2): the node that faulted.", "faultactor (1.1) ឬ Role (1.2)៖ node ដែល fault។"),
      opt("node", "text", "", "SOAP 1.2 Node URI.", "SOAP 1.2 Node URI។"),
    ],
    samples: [
      { input: "Order 1001 not found", options: { version: "1.1", code: "Client" } },
      {
        input: "Order 1001 not found",
        options: {
          version: "1.2",
          code: "Client",
          subcode: "OrderNotFound",
          detail: '<f:orderId xmlns:f="urn:example:faults">1001</f:orderId>',
          actor: "http://example.com/ws/orders",
        },
      },
    ],
    limits: [
      "The HTTP status is not part of the message: serve a fault with 500 (or 400 for a SOAP 1.2 Sender fault).",
      "HTTP status មិនមែនជាផ្នែកនៃសារទេ៖ ផ្តល់ fault ជាមួយ 500 (ឬ 400 សម្រាប់ SOAP 1.2 Sender fault)។",
    ],
    related: ["soap-fault-analyzer", "soap-response-validator"],
    run: fromText((text, o) => {
      const version = ver(o);
      const code = o.str("code", "Server")!;
      const xml = buildFault({
        version,
        code,
        subcode: o.str("subcode", "") ?? "",
        reason: text.trim(),
        lang: o.str("lang", "en") ?? "en",
        detail: o.str("detail", "") ?? "",
        actor: o.str("actor", "") ?? "",
        node: o.str("node", "") ?? "",
      });
      const note = `<!-- HTTP: 500 Internal Server Error; valid fault codes for SOAP ${version}: ${faultCodes(version).join(", ")} -->`;
      return out(`${xml}\n${note}\n`, "soap-fault.xml", "application/xml", { soapVersion: version });
    }),
  }),

  "soap-fault-analyzer": defineTool({
    nameKh: "កម្មវិធីវិភាគ SOAP Fault",
    desc: [
      "Reads a SOAP 1.1 or 1.2 fault: code, subcodes, reasons per language, actor/role, node and detail, with a hint who is at fault and whether a retry makes sense.",
      "អាន fault របស់ SOAP 1.1 ឬ 1.2៖ កូដ subcode មូលហេតុតាមភាសា actor/role node និង detail ព្រមទាំងគន្លឹះថាអ្នកណាខុស និងគួរព្យាយាមម្តងទៀតឬអត់។",
    ],
    use: [
      "Use it on an error response from a SOAP service to understand what the fault means before changing code.",
      "ប្រើលើចម្លើយកំហុសពីសេវា SOAP ដើម្បីយល់ថា fault មានន័យអ្វី មុនកែកូដ។",
    ],
    kind: "analyzer",
    ui: { inputLanguage: "xml", outputLanguage: "json" },
    options: [inputXml("A SOAP envelope containing a Fault.", "SOAP envelope ដែលមាន Fault។")],
    samples: [{ input: FAULT_11 }, { input: FAULT_12 }],
    limits: [
      "Structure is checked by the XML Tools SOAP engine (one Body, Header first, Fault alone); DTDs and entities are rejected.",
      "រចនាសម្ព័ន្ធត្រូវបានពិនិត្យដោយម៉ាស៊ីន SOAP របស់ XML Tools (Body មួយ Header មុន Fault តែម្នាក់ឯង) ហើយ DTD និង entity ត្រូវបានបដិសេធ។",
    ],
    related: ["soap-fault-generator", "soap-response-validator", "soap-response-viewer"],
    run: fromText(async (text) => {
      parseSafe(text);
      const base = (await integrationTools["soap-fault-analyzer"].run({ text, options: { source: text } })) as Record<string, unknown>;
      return jsonOut({ ...analyzeFault(text), structureCheck: base }, "soap-fault-analysis.json");
    }),
  }),

  "soap-request-validator": defineTool({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ SOAP Request",
    desc: [
      "Checks a SOAP request envelope: well-formedness, no DTD, envelope namespace, exactly one Body, Header before Body, mustUnderstand values, qualified header blocks and no Fault.",
      "ពិនិត្យ SOAP request envelope៖ XML ត្រឹមត្រូវ គ្មាន DTD namespace របស់ envelope Body តែមួយ Header មុន Body តម្លៃ mustUnderstand header block មាន namespace និងគ្មាន Fault។",
    ],
    use: [
      "Use it before sending a request, or when a server answers VersionMismatch or a vague 400 for a message you built by hand.",
      "ប្រើមុនផ្ញើសំណើ ឬពេលម៉ាស៊ីនមេឆ្លើយ VersionMismatch ឬ 400 មិនច្បាស់ចំពោះសារដែលអ្នកសរសេរដោយដៃ។",
    ],
    kind: "validator",
    ui: { inputLanguage: "xml", outputLanguage: "json" },
    options: [inputXml("The SOAP request envelope.", "SOAP request envelope។"), { name: "strict", type: "boolean", default: false }],
    samples: [
      { input: REQ_ENV },
      {
        input:
          '<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"><s:Body><GetOrder/></s:Body><s:Header><x:Auth xmlns:x="urn:x" s:mustUnderstand="yes"/></s:Header></s:Envelope>',
        options: { strict: true },
      },
    ],
    related: ["soap-response-validator", "soap-request-formatter", "soap-envelope-generator"],
    run: fromText((text, o) => {
      const v = validateEnvelope(text, "request");
      const strict = o.bool("strict", false);
      return jsonOut(validationReport(v, { valid: v.valid && (!strict || !v.warnings.length) }), "soap-request-validation.json", {
        valid: v.valid,
      });
    }),
  }),

  "soap-response-validator": defineTool({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ SOAP Response",
    desc: [
      "Checks a SOAP response envelope and its Fault shape: 1.1 needs faultcode and faultstring, 1.2 needs Code/Value and Reason/Text, and a Fault must be the only Body child.",
      "ពិនិត្យ SOAP response envelope និងរូបរាង Fault៖ 1.1 ត្រូវការ faultcode និង faultstring 1.2 ត្រូវការ Code/Value និង Reason/Text ហើយ Fault ត្រូវជាកូនតែមួយរបស់ Body។",
    ],
    use: [
      "Use it on what a service returned to find out whether the message itself is malformed or the problem is only the business error.",
      "ប្រើលើអ្វីដែលសេវាបានត្រឡប់ ដើម្បីដឹងថាសារខ្លួនវាខូច ឬបញ្ហាគ្រាន់តែជាកំហុសអាជីវកម្ម។",
    ],
    kind: "validator",
    ui: { inputLanguage: "xml", outputLanguage: "json" },
    options: [inputXml("The SOAP response envelope.", "SOAP response envelope។"), { name: "strict", type: "boolean", default: false }],
    samples: [
      { input: RESP_ENV },
      { input: FAULT_12.replace('<env:Reason><env:Text xml:lang="en">Order 1001 not found</env:Text></env:Reason>', "") },
    ],
    related: ["soap-request-validator", "soap-fault-analyzer", "soap-response-viewer"],
    run: fromText((text, o) => {
      const v = validateEnvelope(text, "response");
      const strict = o.bool("strict", false);
      return jsonOut(validationReport(v, { valid: v.valid && (!strict || !v.warnings.length) }), "soap-response-validation.json", {
        valid: v.valid,
      });
    }),
  }),

  "soap-request-formatter": defineTool({
    nameKh: "កម្មវិធីតម្រឹម SOAP Request",
    desc: [
      "Pretty prints or minifies a SOAP message without changing mixed content, with a structural check of the envelope.",
      "តម្រឹម ឬបង្រួមសារ SOAP ដោយមិនប្តូរមាតិកាចម្រុះ ព្រមទាំងពិនិត្យរចនាសម្ព័ន្ធ envelope។",
    ],
    use: [
      "Use it to make a one-line message readable for review or to shrink it before putting it into a test file.",
      "ប្រើដើម្បីធ្វើឱ្យសារមួយបន្ទាត់អាចអានបាន ឬបង្រួមមុនដាក់ក្នុងឯកសារសាកល្បង។",
    ],
    kind: "formatter",
    ui: { inputLanguage: "xml", outputLanguage: "xml" },
    options: [
      inputXml("The SOAP message.", "សារ SOAP។"),
      OPT.indent,
      { name: "sortAttributes", type: "boolean", default: false, desc: ["Sort attributes alphabetically.", "តម្រៀបគុណលក្ខណៈតាមអក្ខរក្រម។"] },
    ],
    samples: [
      { input: REQ_ENV },
      {
        input: `<?xml version="1.0"?>\n<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope">\n  <s:Body>\n    <q b="2" a="1"><x>1</x></q>\n  </s:Body>\n</s:Envelope>`,
        options: { indent: 0, sortAttributes: true },
      },
    ],
    related: ["soap-request-validator", "soap-envelope-generator"],
    run: fromText((text, o) => {
      const doc = parseSafe(text);
      const indent = o.int("indent", 2, 0, 8);
      const { printXml } = requirePrint();
      const xml = printXml(doc, { source: text, indent, stripLayout: indent === 0, sortAttributes: o.bool("sortAttributes", false) });
      const v = validateEnvelope(text, "request");
      return out(xml + "\n", "soap-message.xml", "application/xml", {
        soapVersion: v.version ?? "n/a",
        structureOk: v.valid,
        warnings: v.warnings.length,
      });
    }),
  }),

  "soap-action-header-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត SOAP Action Header",
    desc: [
      "Generates the SOAPAction header for SOAP 1.1 and the action parameter of the Content-Type for SOAP 1.2, from an action URI or from a namespace and operation.",
      "បង្កើតក្បាល SOAPAction សម្រាប់ SOAP 1.1 និងប៉ារ៉ាម៉ែត្រ action ក្នុង Content-Type សម្រាប់ SOAP 1.2 ពី action URI ឬពី namespace និងប្រតិបត្តិការ។",
    ],
    use: [
      "Use it when a service answers with a missing or wrong action error and you need the exact header form for each SOAP version.",
      "ប្រើពេលសេវាឆ្លើយកំហុស action បាត់ ឬខុស ហើយអ្នកត្រូវការទម្រង់ក្បាលច្បាស់លាស់សម្រាប់កំណែ SOAP នីមួយៗ។",
    ],
    kind: "generator",
    options: [
      optionalInput(
        "The action URI. Leave empty to build it from namespace and operation.",
        "action URI។ ទុកទទេដើម្បីបង្កើតពី namespace និងប្រតិបត្តិការ។",
      ),
      opt("namespace", "text", "http://example.com/orders", "Target namespace of the service.", "namespace គោលដៅរបស់សេវា។"),
      opt("operation", "text", "GetOrder", "Operation name.", "ឈ្មោះប្រតិបត្តិការ។"),
      selectOpt("separator", ["/", "#", ":"], "/", [
        "How namespace and operation are joined (/ is the .NET and JAX-WS default, # is common in WSDL).",
        "របៀបភ្ជាប់ namespace និងប្រតិបត្តិការ (/ ជាលំនាំដើម .NET និង JAX-WS # ជាទូទៅក្នុង WSDL)។",
      ]),
    ],
    samples: [
      { input: "", options: {} },
      { input: "urn:getOrder", options: { operation: "x" } },
    ],
    limits: [
      "Some services ignore the action, others require an exact match with the WSDL soapAction; read it from the WSDL when you can.",
      "សេវាខ្លះមិនអើពើនឹង action ខ្លះទៀតតម្រូវឱ្យត្រូវគ្នាបេះបិទនឹង soapAction ក្នុង WSDL៖ សូមអានពី WSDL ពេលអាចធ្វើបាន។",
    ],
    related: ["soap-1-1-request-builder", "soap-1-2-request-builder", "wsdl-operation-extractor"],
    run: fromBoth((text, o) => {
      const sep = o.str("separator", "/")!;
      const ns = (o.str("namespace", "") ?? "").replace(/[/#:]$/, "");
      const op = o.str("operation", "") ?? "";
      const action = checkAction(text.trim() || (ns && op ? `${ns}${sep}${op}` : op));
      const lines = [
        `action: ${action || "(empty)"}`,
        "",
        "# SOAP 1.1",
        ...soapHeaders("1.1", action).map((h) => `${h.name}: ${h.value}`),
        "",
        "# SOAP 1.2",
        ...soapHeaders("1.2", action).map((h) => `${h.name}: ${h.value}`),
        "",
        "# cURL fragments",
        `-H 'Content-Type: text/xml; charset=utf-8' -H 'SOAPAction: "${action}"'   # 1.1`,
        `-H 'Content-Type: application/soap+xml; charset=utf-8; action="${action}"'   # 1.2`,
        "",
      ];
      if (!action) lines.push('# An empty SOAPAction (SOAPAction: "") is valid for 1.1 and means the receiver decides from the body.');
      return out(lines.join("\n"), "soap-action.txt", "text/plain", { action });
    }, false),
  }),
};

function requirePrint() {
  // lazily imported shape kept tiny so that the formatter above reads top-down
  return { printXml: printXmlImpl };
}
import { printXml as printXmlImpl } from "../../xml/core/serialize";

function versionedBuilder(version: SoapVersion) {
  const other = version === "1.1" ? "1.2" : "1.1";
  return defineTool({
    nameKh: version === "1.1" ? "កម្មវិធីបង្កើត SOAP 1.1 Request" : "កម្មវិធីបង្កើត SOAP 1.2 Request",
    desc:
      version === "1.1"
        ? [
            "Builds a complete SOAP 1.1 request from an operation name, namespace and JSON parameters: envelope, text/xml with the SOAPAction header, raw HTTP and cURL.",
            "បង្កើតសំណើ SOAP 1.1 ពេញលេញពីឈ្មោះប្រតិបត្តិការ namespace និងប៉ារ៉ាម៉ែត្រ JSON៖ envelope, text/xml ជាមួយក្បាល SOAPAction, HTTP ដើម និង cURL។",
          ]
        : [
            "Builds a complete SOAP 1.2 request from an operation name, namespace and JSON parameters: envelope, application/soap+xml with the action parameter, raw HTTP and cURL.",
            "បង្កើតសំណើ SOAP 1.2 ពេញលេញពីឈ្មោះប្រតិបត្តិការ namespace និងប៉ារ៉ាម៉ែត្រ JSON៖ envelope, application/soap+xml ជាមួយប៉ារ៉ាម៉ែត្រ action, HTTP ដើម និង cURL។",
          ],
    use:
      version === "1.1"
        ? [
            "Use it for legacy and .NET ASMX or JAX-WS endpoints that speak SOAP 1.1 and need a quoted SOAPAction header.",
            "ប្រើសម្រាប់ endpoint ចាស់ និង .NET ASMX ឬ JAX-WS ដែលប្រើ SOAP 1.1 ហើយត្រូវការក្បាល SOAPAction ដែលមានសញ្ញាសម្រង់។",
          ]
        : [
            "Use it for services that speak SOAP 1.2, where the action travels inside the Content-Type and there is no SOAPAction header.",
            "ប្រើសម្រាប់សេវាដែលប្រើ SOAP 1.2 ដែល action ស្ថិតក្នុង Content-Type ហើយគ្មានក្បាល SOAPAction។",
          ],
    kind: "builder",
    sensitive: SENSITIVE,
    ui: { inputLanguage: "json", outputLanguage: "text" },
    options: [
      inputXml("The operation parameters as a JSON object (@attr for attributes).", "ប៉ារ៉ាម៉ែត្រប្រតិបត្តិការជាវត្ថុ JSON (@attr សម្រាប់គុណលក្ខណៈ)។"),
      opt("operation", "text", "GetOrder", "Operation name.", "ឈ្មោះប្រតិបត្តិការ។"),
      opt("namespace", "text", "http://example.com/orders", "Operation namespace.", "namespace របស់ប្រតិបត្តិការ។"),
      OPT.endpoint,
      opt(
        "action",
        "text",
        "",
        `SOAP action; empty builds namespace/operation (a SOAP ${other} service may need a different one).`,
        `SOAP action៖ ទទេនឹងបង្កើត namespace/operation (សេវា SOAP ${other} អាចត្រូវការតម្លៃផ្សេង)។`,
      ),
      OPT.httpHeaders,
      OPT.wsMode,
      OPT.wsUser,
      OPT.wsPassword,
      OPT.wsTimestamp,
    ],
    samples: [
      { input: '{"orderId": 1001}', options: {} },
      {
        input: '{"items": [{"@sku": "A-7", "qty": 2}], "express": true}',
        options: { operation: "CreateOrder", wsMode: "text", wsUser: "alice", wsTimestamp: true, headers: "X-Request-Id: 7" },
      },
    ],
    limits: [
      "Nothing is sent. Use the SOAP API Client to send the result, or copy the cURL command.",
      "គ្មានអ្វីត្រូវបានផ្ញើទេ។ ប្រើ SOAP API Client ដើម្បីផ្ញើលទ្ធផល ឬចម្លងពាក្យបញ្ជា cURL។",
    ],
    related:
      version === "1.1"
        ? ["soap-1-2-request-builder", "soap-action-header-generator", "soap-api-client"]
        : ["soap-1-1-request-builder", "soap-action-header-generator", "soap-api-client"],
    run: fromText(async (text, o) => {
      const op = o.str("operation", "Operation")!;
      const ns = o.str("namespace", "")!;
      const px = ns ? "m" : "";
      const data = parseJson(text);
      const bodyObj = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : { value: data };
      const decl = ns ? ` xmlns:m="${escapeXml(ns).replaceAll('"', "&quot;")}"` : "";
      const children = Object.keys(bodyObj)
        .filter((k) => k !== "__proto__")
        .map((k) => (k.startsWith("@") || k === "#text" ? "" : jsonToXml(bodyObj[k], k, px)))
        .join("");
      const attrs = Object.keys(bodyObj)
        .filter((k) => k.startsWith("@") && k !== "@__proto__")
        .map((k) => jsonToXml({ [k]: bodyObj[k] }, "x").match(/^<x( [^>]*)\/?>/)?.[1] ?? "")
        .join("");
      const ws = await wsFromOpts(o, version);
      const xml = buildEnvelope({
        version,
        header: ws,
        body: `<${px ? "m:" : ""}${op}${decl}${attrs}>${children}</${px ? "m:" : ""}${op}>`,
      });
      const action = o.str("action", "") || (ns ? `${ns.replace(/\/$/, "")}/${op}` : op);
      return out(
        describeRequest(xml, version, action, o.str("endpoint", "")!, parseHeaderLines(o.str("headers", ""))),
        `soap-${version}-request.txt`,
        "text/plain",
        { soapVersion: version, action },
      );
    }),
  });
}

export const SOAP_BUILDER_TOOLS: ApiToolMap = {
  "soap-1-1-request-builder": versionedBuilder("1.1"),
  "soap-1-2-request-builder": versionedBuilder("1.2"),

  "soap-request-builder": defineTool({
    nameKh: "កម្មវិធីបង្កើត SOAP Request",
    desc: [
      "Builds a SOAP request from an XML body or a complete envelope: validates it, adds WS-Security if asked, and shows the HTTP request with the right headers for the chosen version, plus cURL.",
      "បង្កើតសំណើ SOAP ពី body XML ឬ envelope ពេញលេញ៖ ផ្ទៀងផ្ទាត់ បន្ថែម WS-Security បើស្នើ ហើយបង្ហាញសំណើ HTTP ជាមួយក្បាលត្រឹមត្រូវតាមកំណែ ព្រមទាំង cURL។",
    ],
    use: [
      "Use it when you already have the XML (from a WSDL tool or a capture) and want the exact bytes and headers to send.",
      "ប្រើពេលអ្នកមាន XML រួចហើយ (ពីឧបករណ៍ WSDL ឬការចាប់យក) ហើយចង់បាន byte និងក្បាលពិតប្រាកដដើម្បីផ្ញើ។",
    ],
    kind: "builder",
    sensitive: SENSITIVE,
    ui: { inputLanguage: "xml", outputLanguage: "text" },
    options: [
      inputXml("An XML body fragment or a full SOAP envelope.", "បំណែក body XML ឬ SOAP envelope ពេញលេញ។"),
      OPT.version(),
      OPT.endpoint,
      OPT.action,
      OPT.namespaces,
      OPT.header,
      OPT.httpHeaders,
      OPT.wsMode,
      OPT.wsUser,
      OPT.wsPassword,
      OPT.wsTimestamp,
      OPT.wsCreated,
    ],
    samples: [
      { input: BODY, options: { action: "http://example.com/orders/GetOrder" } },
      { input: REQ_ENV.replace("1/", "1/"), options: { version: "1.1", headers: "Accept-Language: km" } },
    ],
    limits: [
      "A full envelope is used as is (WS-Security options then need a body fragment). Nothing is sent.",
      "envelope ពេញលេញត្រូវបានប្រើដូចដើម (ជម្រើស WS-Security ត្រូវការបំណែក body)។ គ្មានអ្វីត្រូវបានផ្ញើទេ។",
    ],
    related: ["soap-envelope-generator", "soap-api-client", "soap-request-validator"],
    run: fromText(async (text, o) => {
      const version = isEnvelope(text) ? detectVersion(text) : ver(o);
      const ws = await wsFromOpts(o, version);
      const xml = isEnvelope(text)
        ? ws
          ? fail("WS_WITH_ENVELOPE", [
              "WS-Security options need a body fragment, not a full Envelope.",
              "ជម្រើស WS-Security ត្រូវការបំណែក body មិនមែន Envelope ពេញទេ។",
            ])
          : ensureEnvelope(text, version)
        : buildEnvelope({
            version,
            body: text,
            header: [o.str("header", "") ?? "", ws].filter(Boolean).join("\n"),
            namespaces: parseNamespaces(o.str("namespaces", "")),
          });
      const v = validateEnvelope(xml, "request");
      const note = v.valid ? "" : `# Validation problems\n${v.errors.map((e) => `- ${e.code}: ${e.message}`).join("\n")}\n\n`;
      return out(
        note + describeRequest(xml, version, o.str("action", "") ?? "", o.str("endpoint", "")!, parseHeaderLines(o.str("headers", ""))),
        "soap-request.txt",
        "text/plain",
        { soapVersion: version, valid: v.valid },
      );
    }),
  }),
};

const checks = (o: Opts, res: { status: number; body: string; fault: boolean }): { lines: string[]; pass: boolean } => {
  const lines: string[] = [];
  let pass = true;
  const expect = o.int("expectStatus", 200);
  const mark = (ok: boolean, text: string) => {
    lines.push(`${ok ? "PASS" : "FAIL"}  ${text}`);
    if (!ok) pass = false;
  };
  if (expect > 0) mark(res.status === expect, `HTTP status is ${expect} (got ${res.status})`);
  const ef = o.choice("expectFault", ["any", "none", "required"] as const, "none");
  if (ef === "none") mark(!res.fault, "the Body has no Fault");
  if (ef === "required") mark(res.fault, "the Body contains a Fault");
  const needle = o.str("contains", "") ?? "";
  if (needle) mark(res.body.includes(needle), `the response contains "${needle}"`);
  return { lines, pass };
};

export const SOAP_NET_TOOLS: ApiToolMap = {
  "soap-api-client": defineTool({
    nameKh: "កម្មវិធីភ្ជាប់ SOAP API",
    desc: [
      "Sends a SOAP 1.1 or 1.2 request from the browser to your endpoint (body fragment or full envelope) and shows the formatted answer, fault analysis and the cURL equivalent.",
      "ផ្ញើសំណើ SOAP 1.1 ឬ 1.2 ពីកម្មវិធីរុករកទៅ endpoint របស់អ្នក (បំណែក body ឬ envelope ពេញ) ហើយបង្ហាញចម្លើយដែលតម្រឹម ការវិភាគ fault និង cURL ស្មើគ្នា។",
    ],
    use: [
      "Use it to call a SOAP service quickly with the correct headers, with WS-Security if needed, without installing SoapUI.",
      "ប្រើដើម្បីហៅសេវា SOAP យ៉ាងលឿនជាមួយក្បាលត្រឹមត្រូវ និង WS-Security បើត្រូវការ ដោយមិនចាំបាច់ដំឡើង SoapUI។",
    ],
    kind: "network",
    sensitive: SENSITIVE,
    ui: { inputLanguage: "xml", outputLanguage: "text" },
    options: [inputXml("An XML body fragment or a full SOAP envelope.", "បំណែក body XML ឬ SOAP envelope ពេញលេញ។"), ...NET_COMMON],
    samples: [
      { input: BODY, options: { dryRun: true, action: "http://example.com/orders/GetOrder" } },
      {
        input: BODY,
        options: {
          dryRun: true,
          version: "1.2",
          wsMode: "digest",
          wsUser: "alice",
          wsPassword: "s3cret",
          wsTimestamp: true,
          headers: "X-Env: staging",
        },
      },
    ],
    limits: [
      "Runs in your browser: the service must allow this site by CORS and https pages cannot call plain http (except localhost). Only http and https, at most one request per run, response capped at 1 MB for display.",
      "ដំណើរការក្នុងកម្មវិធីរុករក៖ សេវាត្រូវអនុញ្ញាតគេហទំព័រនេះតាម CORS ហើយទំព័រ https មិនអាចហៅ http ធម្មតាបានទេ (លើកលែង localhost)។ ត្រឹម http និង https សំណើមួយក្នុងមួយដំណើរការ ហើយចម្លើយត្រូវកាត់ត្រឹម 1 MB សម្រាប់បង្ហាញ។",
    ],
    tips: [[REAL_NOTE[0], REAL_NOTE[1]]],
    related: ["soap-request-tester", "soap-request-builder", "soap-response-viewer", "soap-fault-analyzer"],
    run: fromText(async (text, o) => {
      const { spec } = await netRequest(text, o);
      const r = await runNet(spec, o, { title: ["SOAP API Client", "SOAP API Client"], prettyResponse: prettyXml });
      return netOut(r, "soap-client.txt");
    }),
  }),

  "soap-request-tester": defineTool({
    nameKh: "កម្មវិធីសាកល្បង SOAP Request",
    desc: [
      "Sends a SOAP request and checks the answer against expectations: HTTP status, fault required or forbidden, and a text the response must contain, with a PASS or FAIL line for each.",
      "ផ្ញើសំណើ SOAP ហើយពិនិត្យចម្លើយតាមការរំពឹងទុក៖ HTTP status ត្រូវមាន ឬហាម fault និងអត្ថបទដែលចម្លើយត្រូវមាន ដោយមានបន្ទាត់ PASS ឬ FAIL សម្រាប់នីមួយៗ។",
    ],
    use: [
      "Use it for a quick smoke test of a SOAP operation, for example to prove that a bad id returns a Client fault with status 500.",
      "ប្រើសម្រាប់ smoke test រហ័សនៃប្រតិបត្តិការ SOAP ឧទាហរណ៍ដើម្បីបង្ហាញថា id មិនត្រឹមត្រូវត្រឡប់ Client fault ជាមួយ status 500។",
    ],
    kind: "network",
    sensitive: SENSITIVE,
    ui: { inputLanguage: "xml", outputLanguage: "text" },
    options: [
      inputXml("An XML body fragment or a full SOAP envelope.", "បំណែក body XML ឬ SOAP envelope ពេញលេញ។"),
      ...NET_COMMON,
      opt("expectStatus", "number", 200, "Expected HTTP status (0 skips the check).", "HTTP status ដែលរំពឹងទុក (0 រំលងការពិនិត្យ)។", {
        min: 0,
        max: 599,
      }),
      selectOpt("expectFault", ["none", "any", "required"], "none", [
        "none: the Body must not be a Fault; required: it must be; any: do not check.",
        "none៖ Body មិនត្រូវជា Fault required៖ ត្រូវតែជា any៖ មិនពិនិត្យ។",
      ]),
      opt("contains", "text", "", "Text that must appear in the response body.", "អត្ថបទដែលត្រូវមានក្នុងខ្លឹមសារចម្លើយ។"),
    ],
    samples: [
      { input: BODY, options: { dryRun: true, expectStatus: 200, contains: "SHIPPED" } },
      { input: BODY, options: { dryRun: true, version: "1.2", expectFault: "required", expectStatus: 500 } },
    ],
    limits: [
      "Checks run only after a real send; in a dry run the expectations are listed but not evaluated.",
      "ការពិនិត្យដំណើរការតែបន្ទាប់ពីផ្ញើពិតប្រាកដ៖ ក្នុង dry run ការរំពឹងទុកត្រូវបានរាយ ប៉ុន្តែមិនត្រូវបានវាយតម្លៃទេ។",
    ],
    related: ["soap-api-client", "soap-response-validator", "soap-fault-analyzer"],
    run: fromText(async (text, o) => {
      const { spec } = await netRequest(text, o);
      const r = await runNet(spec, o, { title: ["SOAP Request Tester", "SOAP Request Tester"], prettyResponse: prettyXml });
      let verdict = "";
      if (r.sent && r.result && !("failed" in r.result)) {
        let fault = false;
        try {
          fault = analyzeFault(r.result.bodyText).isFault;
        } catch {
          /* not SOAP */
        }
        const c = checks(o, { status: r.result.status, body: r.result.bodyText, fault });
        verdict = `\n=== Checks ===\n${c.lines.join("\n")}\nRESULT: ${c.pass ? "PASS" : "FAIL"}\n`;
        r.meta.pass = c.pass;
      } else if (!r.sent) {
        verdict = `\n=== Checks (not evaluated in a dry run) ===\nexpectStatus=${o.int("expectStatus", 200)} expectFault=${o.str("expectFault", "none")} contains=${JSON.stringify(o.str("contains", "") ?? "")}\n`;
      } else r.meta.pass = false;
      return netOut({ ...r, text: r.text + verdict }, "soap-test.txt");
    }),
  }),
};

export const SOAP_VIEW_TOOLS: ApiToolMap = {
  "soap-response-viewer": defineTool({
    nameKh: "កម្មវិធីមើល SOAP Response",
    desc: [
      "Opens a SOAP response (a bare envelope or a raw HTTP response with status line and headers) and lists the header blocks, the body entries, the fault and the formatted body.",
      "បើកចម្លើយ SOAP (envelope ទទេ ឬចម្លើយ HTTP ដើមដែលមានបន្ទាត់ status និងក្បាល) ហើយរាយ header block ធាតុ body fault និង body ដែលតម្រឹម។",
    ],
    use: [
      "Use it on a captured response to see what came back and whether the Content-Type matches the SOAP version.",
      "ប្រើលើចម្លើយដែលបានចាប់យក ដើម្បីមើលអ្វីដែលត្រឡប់មក និងថា Content-Type ត្រូវនឹងកំណែ SOAP ឬអត់។",
    ],
    kind: "parser",
    ui: { inputLanguage: "xml", outputLanguage: "json" },
    options: [
      inputXml("A SOAP response envelope, or a raw HTTP response containing one.", "SOAP response envelope ឬចម្លើយ HTTP ដើមដែលមានវា។"),
    ],
    samples: [
      { input: RESP_ENV },
      { input: `HTTP/1.1 500 Internal Server Error\nContent-Type: application/soap+xml; charset=utf-8\n\n${FAULT_12}` },
    ],
    related: ["soap-fault-analyzer", "soap-response-validator", "soap-request-formatter"],
    run: fromText((text) => {
      let xml = text.trim();
      let http: Record<string, unknown> | undefined;
      let contentType = "";
      if (/^HTTP\/\d/i.test(xml)) {
        const m = parseHttpMessage(xml);
        if (m.kind !== "response") fail("NOT_RESPONSE", ["That is a request, not a response.", "នោះជាសំណើ មិនមែនចម្លើយទេ។"]);
        contentType = m.headers.find((h) => h.name.toLowerCase() === "content-type")?.value ?? "";
        http = { status: m.status, reason: m.reason, headers: m.headers };
        xml = m.body.trim();
      }
      const v = validateEnvelope(xml, "response");
      const doc = parseSafe(xml);
      const root = doc.documentElement;
      const info = analyzeFault(xml);
      const kidsOfEl = (e: Element) => Array.from(e.children);
      const header = kidsOfEl(root).find((c) => c.localName === "Header");
      const body = kidsOfEl(root).find((c) => c.localName === "Body");
      const entry = (e: Element) => ({
        name: e.localName,
        namespace: e.namespaceURI,
        attributes: Object.fromEntries(
          Array.from(e.attributes)
            .filter((a) => !a.name.startsWith("xmlns"))
            .map((a) => [a.name, a.value]),
        ),
        children: e.children.length,
        text: e.children.length ? undefined : e.textContent?.trim(),
      });
      const mismatch =
        contentType && v.version
          ? v.version === "1.2"
            ? !/application\/soap\+xml/i.test(contentType)
            : !/text\/xml/i.test(contentType)
          : false;
      return jsonOut(
        {
          soapVersion: v.version ?? null,
          http,
          contentTypeMatchesVersion: contentType ? !mismatch : undefined,
          headerBlocks: header ? kidsOfEl(header).map(entry) : [],
          bodyEntries: body ? kidsOfEl(body).map(entry) : [],
          fault: info.isFault ? info : null,
          validation: { valid: v.valid, errors: v.errors, warnings: v.warnings },
          formattedBody: formatXml(xml, 2),
        },
        "soap-response.json",
        { fault: info.isFault },
      );
    }),
  }),
};

export const SOAP_TOOLS: ApiToolMap = {
  ...SOAP_CORE_TOOLS,
  ...SOAP_BUILDER_TOOLS,
  ...SOAP_NET_TOOLS,
  ...SOAP_VIEW_TOOLS,
  ...SOAP_WSDL_TOOLS,
  ...SOAP_RPC_TOOLS,
};
