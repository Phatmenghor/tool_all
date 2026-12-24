/* API Tools: XML-RPC and JSON-RPC tools of the SOAP group. XML-RPC serialization and response decoding are delegated to the XML Tools engines. */
import type { Opts } from "../../shared/opts";
import { TextOut } from "../../shared/report";
import { rpcTools } from "../../xml/tools/rpc";
import { emptyRequest, toCurl, toRawHttp, type RequestSpec } from "../core/request";
import { buildRequest, idWarnings, JSONRPC_ERRORS, validateResponses, type RpcCall, type RpcRequestObject } from "../core/jsonrpc";
import { NET_OPTIONS, netOut, runNet } from "../core/rpcnet";
import { formatXml, opt, parseHeaderLines } from "../core/soap";
import { defineTool, fail, fromBoth, out, parseJson, pick, selectOpt, type ApiOption, type ApiToolMap } from "../core/spec";

const rpcInput = (en: string, kh: string, req = true): ApiOption => ({
  name: "input",
  type: "textarea",
  required: req,
  default: "",
  desc: [en, kh],
});
const endpointOpt = opt(
  "endpoint",
  "text",
  "https://example.com/RPC2",
  "The RPC endpoint URL (http or https).",
  "URL endpoint RPC (http ឬ https)។",
);
const XR_LIM: [string, string] = [
  "XML-RPC values: string, int (32-bit), boolean, double, array and struct; dateTime.iso8601 and base64 are decoded on responses only. Browser limits (CORS, mixed content) apply when sending.",
  "តម្លៃ XML-RPC៖ string, int (32-bit), boolean, double, array និង struct ហើយ dateTime.iso8601 និង base64 ត្រូវបាន decode តែនៅលើចម្លើយប៉ុណ្ណោះ។ ការកំណត់របស់កម្មវិធីរុករក (CORS, mixed content) មានជាធរមានពេលផ្ញើ។",
];

async function xmlRpcBody(text: string, o: Opts): Promise<string> {
  const method = o.str("method", "", true)!;
  const r = (await rpcTools["xml-rpc-request-generator"].run({
    text: text.trim() || "[]",
    options: { source: text.trim() || "[]", method },
  })) as TextOut;
  return formatXml(r.text, 2);
}

function xmlRpcSpec(url: string, xml: string, extra: string): RequestSpec {
  const s = emptyRequest();
  s.method = "POST";
  s.url = url;
  s.headers = [{ name: "Content-Type", value: "text/xml" }, ...parseHeaderLines(extra)];
  s.body = { kind: "raw", text: xml.replace(/>\s+</g, "><") };
  return s;
}

const decodeXmlRpc = async (body: string): Promise<string> =>
  JSON.stringify(await rpcTools["xml-rpc-response-parser"].run({ text: body, options: { source: body } }), null, 2);

const XR_OK =
  '<?xml version="1.0"?><methodResponse><params><param><value><struct><member><name>total</name><value><int>3</int></value></member></struct></value></param></params></methodResponse>';
const XR_FAULT =
  '<?xml version="1.0"?><methodResponse><fault><value><struct><member><name>faultCode</name><value><int>4</int></value></member><member><name>faultString</name><value><string>Too many parameters.</string></value></member></struct></value></fault></methodResponse>';

function jsonRpcBuild(text: string, o: Opts): { requests: RpcRequestObject[]; batch: boolean } {
  const mode = o.choice("mode", ["single", "notification", "batch"] as const, "single");
  let n = 0;
  const auto = () => ++n;
  const method = o.str("method", "") ?? "";
  const idMode = o.choice("idMode", ["auto", "number", "string", "null"] as const, "auto");
  const idValue = o.str("idValue", "1") ?? "1";
  if (mode === "batch") {
    const list = parseJson(text);
    if (!Array.isArray(list) || !list.length)
      fail("BAD_BATCH", [
        "For a batch, the input must be a non-empty JSON array of {method, params, id, notification} objects.",
        "សម្រាប់ batch input ត្រូវជា array JSON មិនទទេនៃវត្ថុ {method, params, id, notification}។",
      ]);
    if (list.length > 100) fail("BATCH_TOO_LARGE", ["A batch may hold at most 100 calls.", "batch អាចមានការហៅអតិបរមា 100។"]);
    const calls: RpcCall[] = list.map((c: Record<string, unknown>) => {
      if (!c || typeof c !== "object" || Array.isArray(c))
        return fail("BAD_BATCH", ["Every batch item must be an object.", "ធាតុ batch នីមួយៗត្រូវជាវត្ថុ។"]);
      return { method: c.method as string, params: c.params, id: c.notification === true ? false : (c.id as RpcCall["id"]) };
    });
    return { requests: calls.map((c) => buildRequest(c, auto)), batch: true };
  }
  let params: unknown;
  if (text.trim()) params = parseJson(text);
  let id: RpcCall["id"] = undefined;
  if (mode === "notification") id = false;
  else if (idMode === "number") id = Number(idValue);
  else if (idMode === "string") id = idValue;
  else if (idMode === "null") id = null;
  return { requests: [buildRequest({ method, params, id }, auto)], batch: false };
}

function jsonRpcSpec(url: string, requests: RpcRequestObject[], batch: boolean, extra: string): RequestSpec {
  const s = emptyRequest();
  s.method = "POST";
  s.url = url;
  s.headers = [
    { name: "Content-Type", value: "application/json" },
    { name: "Accept", value: "application/json" },
    ...parseHeaderLines(extra),
  ];
  s.body = { kind: "json", text: JSON.stringify(batch ? requests : requests[0]) };
  return s;
}

const JR_LIM: [string, string] = [
  "JSON-RPC 2.0 only (not 1.0). A batch holds at most 100 calls here. Over HTTP the response of notifications is empty (204 or 200 with no body).",
  "JSON-RPC 2.0 តែប៉ុណ្ណោះ (មិនមែន 1.0)។ batch មានការហៅអតិបរមា 100 នៅទីនេះ។ តាម HTTP ចម្លើយនៃ notification គឺទទេ (204 ឬ 200 គ្មានខ្លឹមសារ)។",
];

const jrOptions: ApiOption[] = [
  opt(
    "method",
    "text",
    "subtract",
    "The method name (not used in batch mode; names starting with rpc. are reserved).",
    "ឈ្មោះ method (មិនប្រើក្នុងរបៀប batch ឈ្មោះដែលចាប់ផ្តើមដោយ rpc. ត្រូវបានបម្រុងទុក)។",
  ),
  selectOpt("mode", ["single", "notification", "batch"], "single", [
    "single: one call with an id; notification: no id, no response; batch: an array of calls.",
    "single៖ ការហៅមួយមាន id notification៖ គ្មាន id គ្មានចម្លើយ batch៖ array នៃការហៅ។",
  ]),
  selectOpt("idMode", ["auto", "number", "string", "null"], "auto", [
    "How the id is chosen: auto numbers from 1, or a fixed value.",
    "របៀបជ្រើស id៖ auto លេខចាប់ពី 1 ឬតម្លៃថេរ។",
  ]),
  opt("idValue", "text", "1", "The id used when idMode is number or string.", "id ដែលប្រើពេល idMode ជា number ឬ string។"),
];

export const SOAP_RPC_TOOLS: ApiToolMap = {
  "xml-rpc-request-builder": defineTool({
    nameKh: "កម្មវិធីបង្កើត XML-RPC Request",
    desc: [
      "Builds an XML-RPC methodCall from a method name and a JSON array of parameters (strings, ints, doubles, booleans, arrays, structs), with the HTTP request and cURL.",
      "បង្កើត methodCall របស់ XML-RPC ពីឈ្មោះ method និង array JSON នៃប៉ារ៉ាម៉ែត្រ (string int double boolean array struct) ជាមួយសំណើ HTTP និង cURL។",
    ],
    use: [
      "Use it for WordPress XML-RPC, Bugzilla, Odoo and other legacy XML-RPC endpoints where you need exact request bytes.",
      "ប្រើសម្រាប់ XML-RPC របស់ WordPress, Bugzilla, Odoo និង endpoint XML-RPC ចាស់ផ្សេងទៀត ដែលអ្នកត្រូវការ byte សំណើពិតប្រាកដ។",
    ],
    kind: "builder",
    sensitive: true,
    ui: { inputLanguage: "json", outputLanguage: "text" },
    options: [
      rpcInput(
        'The parameters as a JSON array, for example ["a", 1, {"k": true}].',
        'ប៉ារ៉ាម៉ែត្រជា array JSON ឧទាហរណ៍ ["a", 1, {"k": true}]។',
        false,
      ),
      opt("method", "text", "examples.getStateName", "The XML-RPC method name.", "ឈ្មោះ method របស់ XML-RPC។"),
      endpointOpt,
      opt("headers", "textarea", "", "Extra HTTP headers, one `Name: value` per line.", "ក្បាល HTTP បន្ថែម មួយបន្ទាត់ក្នុងមួយ `ឈ្មោះ: តម្លៃ`។"),
    ],
    samples: [
      { input: "[41]" },
      {
        input: '["alice", 3.5, true, [1, 2], {"role": "admin", "tags": ["a", "b"]}]',
        options: { method: "user.create", headers: "X-Trace: 1" },
      },
    ],
    limits: XR_LIM,
    related: ["xml-rpc-request-tester", "json-rpc-request-builder"],
    run: fromBoth(async (text, o) => {
      const xml = await xmlRpcBody(text, o);
      const spec = xmlRpcSpec(o.str("endpoint", "")!, xml, o.str("headers", "") ?? "");
      return out(
        [
          "# XML-RPC methodCall",
          xml,
          "",
          "# HTTP request",
          toRawHttp(spec),
          "",
          "# cURL",
          toCurl(spec, { multiline: true, redact: true }),
          "",
        ].join("\n"),
        "xml-rpc-request.txt",
        "text/plain",
        { method: o.str("method", "") },
      );
    }, false),
  }),

  "xml-rpc-request-tester": defineTool({
    nameKh: "កម្មវិធីសាកល្បង XML-RPC Request",
    desc: [
      "Sends an XML-RPC call from the browser and decodes the methodResponse (values or fault); a pasted response can also be decoded offline.",
      "ផ្ញើការហៅ XML-RPC ពីកម្មវិធីរុករក ហើយ decode methodResponse (តម្លៃ ឬ fault)៖ ចម្លើយដែលបិទភ្ជាប់ក៏អាច decode ក្រៅបណ្តាញបានដែរ។",
    ],
    use: [
      "Use it to call an XML-RPC method and see the decoded result or fault code without writing a client.",
      "ប្រើដើម្បីហៅ method XML-RPC និងមើលលទ្ធផល ឬកូដ fault ដែល decode ដោយមិនសរសេរ client។",
    ],
    kind: "network",
    sensitive: true,
    ui: { inputLanguage: "json", outputLanguage: "text" },
    options: [
      rpcInput("The parameters as a JSON array.", "ប៉ារ៉ាម៉ែត្រជា array JSON។", false),
      opt("method", "text", "examples.getStateName", "The XML-RPC method name.", "ឈ្មោះ method របស់ XML-RPC។"),
      endpointOpt,
      opt("headers", "textarea", "", "Extra HTTP headers, one `Name: value` per line.", "ក្បាល HTTP បន្ថែម មួយបន្ទាត់ក្នុងមួយ `ឈ្មោះ: តម្លៃ`។"),
      opt("response", "textarea", "", "A methodResponse to decode locally (optional).", "methodResponse ដើម្បី decode ក្នុងម៉ាស៊ីន (ជាជម្រើស)។"),
      ...NET_OPTIONS,
    ],
    samples: [
      { input: "[41]", options: { dryRun: true, response: XR_OK } },
      { input: '["x"]', options: { dryRun: true, method: "sample.fail", response: XR_FAULT } },
    ],
    limits: XR_LIM,
    related: ["xml-rpc-request-builder", "json-rpc-request-tester"],
    run: fromBoth(async (text, o) => {
      const xml = await xmlRpcBody(text, o);
      const spec = xmlRpcSpec(o.str("endpoint", "")!, xml, o.str("headers", "") ?? "");
      const r = await runNet(spec, o, { title: ["XML-RPC Request Tester", "XML-RPC Request Tester"], prettyResponse: (b) => b });
      let extra = "";
      const pasted = o.str("response", "") ?? "";
      const bodies: [string, string][] = [];
      if (pasted) bodies.push(["pasted response", pasted]);
      if (r.result && !("failed" in r.result)) bodies.push(["received response", r.result.bodyText]);
      for (const [label, b] of bodies) {
        try {
          extra += `\n=== Decoded ${label} ===\n${await decodeXmlRpc(b)}\n`;
        } catch (e) {
          extra += `\n=== Decoded ${label} ===\nnot a valid XML-RPC methodResponse: ${e instanceof Error ? e.message : String(e)}\n`;
        }
      }
      return netOut({ ...r, text: r.text + extra }, "xml-rpc-test.txt");
    }, false),
  }),

  "json-rpc-request-builder": defineTool({
    nameKh: "កម្មវិធីបង្កើត JSON-RPC Request",
    desc: [
      "Builds JSON-RPC 2.0 requests: single call, notification (no id) or batch, enforcing the id and params rules, with the HTTP request, cURL and the error code table.",
      "បង្កើតសំណើ JSON-RPC 2.0៖ ការហៅតែមួយ notification (គ្មាន id) ឬ batch ដោយអនុវត្តច្បាប់ id និង params ជាមួយសំណើ HTTP cURL និងតារាងកូដកំហុស។",
    ],
    use: [
      "Use it for Ethereum nodes, LSP servers and other JSON-RPC services where a malformed id or params gives only -32600.",
      "ប្រើសម្រាប់ node Ethereum, ម៉ាស៊ីនមេ LSP និងសេវា JSON-RPC ផ្សេងទៀត ដែល id ឬ params មិនត្រឹមត្រូវផ្តល់តែ -32600។",
    ],
    kind: "builder",
    sensitive: true,
    ui: { inputLanguage: "json", outputLanguage: "json" },
    options: [
      rpcInput(
        "Params as a JSON array or object; in batch mode an array of {method, params, id, notification}.",
        "params ជា array ឬវត្ថុ JSON ក្នុងរបៀប batch ជា array នៃ {method, params, id, notification}។",
        false,
      ),
      ...jrOptions,
      endpointOpt,
      opt("headers", "textarea", "", "Extra HTTP headers, one `Name: value` per line.", "ក្បាល HTTP បន្ថែម មួយបន្ទាត់ក្នុងមួយ `ឈ្មោះ: តម្លៃ`។"),
    ],
    samples: [
      { input: "[42, 23]" },
      {
        input:
          '[{"method":"sum","params":[1,2,4]},{"method":"notify_hello","params":[7],"notification":true},{"method":"get_data","id":"a"}]',
        options: { mode: "batch" },
      },
    ],
    limits: JR_LIM,
    related: ["json-rpc-request-tester", "xml-rpc-request-builder"],
    run: fromBoth((text, o) => {
      const { requests, batch } = jsonRpcBuild(text, o);
      const spec = jsonRpcSpec(o.str("endpoint", "https://example.com/rpc")!, requests, batch, o.str("headers", "") ?? "");
      const body = JSON.stringify(batch ? requests : requests[0], null, 2);
      const warn = idWarnings(requests);
      return out(
        [
          "# JSON-RPC 2.0 request",
          body,
          "",
          "# HTTP request",
          toRawHttp(spec),
          "",
          "# cURL",
          toCurl(spec, { multiline: true, redact: true }),
          "",
          "# Rules applied",
          '- jsonrpc is exactly "2.0"; params is an array or an object',
          "- a request without id is a notification: the server must not answer it",
          "- a batch is answered with an array (order not guaranteed); match by id",
          ...(warn.length ? ["", "# Warnings", ...warn.map((w) => `- ${w}`)] : []),
          "",
          "# Error codes",
          ...JSONRPC_ERRORS.map((e) => `${e.code}  ${e.message}: ${pick(e.meaning)}`),
          "",
        ].join("\n"),
        "json-rpc-request.txt",
        "text/plain",
        { calls: requests.length, batch },
      );
    }, false),
  }),

  "json-rpc-request-tester": defineTool({
    nameKh: "កម្មវិធីសាកល្បង JSON-RPC Request",
    desc: [
      "Sends a JSON-RPC 2.0 call or batch from the browser and checks the response against the spec: id matching, result xor error, error object shape and known codes. A pasted response can be checked offline.",
      "ផ្ញើការហៅ ឬ batch JSON-RPC 2.0 ពីកម្មវិធីរុករក ហើយពិនិត្យចម្លើយតាមស្តង់ដារ៖ ផ្គូផ្គង id result xor error រូបរាង error និងកូដស្គាល់។ ចម្លើយដែលបិទភ្ជាប់អាចពិនិត្យក្រៅបណ្តាញបាន។",
    ],
    use: [
      "Use it to prove a JSON-RPC server follows the spec, for example that a notification gets no answer and ids come back intact.",
      "ប្រើដើម្បីបង្ហាញថាម៉ាស៊ីនមេ JSON-RPC ធ្វើតាមស្តង់ដារ ឧទាហរណ៍ notification មិនទទួលចម្លើយ និង id ត្រឡប់មកដដែល។",
    ],
    kind: "network",
    sensitive: true,
    ui: { inputLanguage: "json", outputLanguage: "text" },
    options: [
      rpcInput(
        "Params as a JSON array or object; in batch mode an array of calls.",
        "params ជា array ឬវត្ថុ JSON ក្នុងរបៀប batch ជា array នៃការហៅ។",
        false,
      ),
      ...jrOptions,
      endpointOpt,
      opt("headers", "textarea", "", "Extra HTTP headers, one `Name: value` per line.", "ក្បាល HTTP បន្ថែម មួយបន្ទាត់ក្នុងមួយ `ឈ្មោះ: តម្លៃ`។"),
      opt("response", "textarea", "", "A response to check locally (optional).", "ចម្លើយដើម្បីពិនិត្យក្នុងម៉ាស៊ីន (ជាជម្រើស)។"),
      ...NET_OPTIONS,
    ],
    samples: [
      { input: "[42, 23]", options: { dryRun: true, response: '{"jsonrpc":"2.0","result":19,"id":1}' } },
      {
        input: '[{"method":"sum","params":[1,2]},{"method":"ping","notification":true}]',
        options: {
          dryRun: true,
          mode: "batch",
          response: '[{"jsonrpc":"2.0","result":3,"id":1},{"jsonrpc":"2.0","error":{"code":-32601,"message":"Method not found"},"id":9}]',
        },
      },
    ],
    limits: JR_LIM,
    related: ["json-rpc-request-builder", "xml-rpc-request-tester"],
    run: fromBoth(async (text, o) => {
      const { requests, batch } = jsonRpcBuild(text, o);
      const spec = jsonRpcSpec(o.str("endpoint", "https://example.com/rpc")!, requests, batch, o.str("headers", "") ?? "");
      const r = await runNet(spec, o, { title: ["JSON-RPC Request Tester", "JSON-RPC Request Tester"] });
      const pasted = o.str("response", "") ?? "";
      const sets: [string, string][] = [];
      if (pasted) sets.push(["pasted response", pasted]);
      if (r.result && !("failed" in r.result)) sets.push(["received response", r.result.bodyText]);
      let extra = "";
      for (const [label, body] of sets) {
        const v = validateResponses(requests, batch, body);
        extra += `\n=== Check of the ${label} ===\n${v.findings.map((f) => `${f.level.toUpperCase().padEnd(7)} ${f.message}`).join("\n")}\n`;
        r.meta.errors = v.findings.filter((f) => f.level === "error").length;
      }
      return netOut({ ...r, text: r.text + extra }, "json-rpc-test.txt");
    }, false),
  }),
};
