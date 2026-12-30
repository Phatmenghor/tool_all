/* API Tools: WSDL tools of the SOAP group. wsdl-viewer, wsdl-validator and wsdl-generator delegate to the XML Tools WSDL engines (the same
 * functions the XML family exposes) and add the API-oriented model on top. */
import { pick } from "../core/spec";
import { ClientToolError } from "../../shared/report";
import { escapeXml, printXml } from "../../xml/core/serialize";
import { integrationTools } from "../../xml/tools/protocol";
import { wsdlTools } from "../../xml/tools/wsdl";
import { TextOut } from "../../shared/report";
import { defineTool, fail, fromText, jsonOut, out, selectOpt, type ApiOption, type ApiToolMap } from "../core/spec";
import { buildEnvelope, formatXml, opt, parseSafe, soapHeaders, type SoapVersion } from "../core/soap";
import {
  flattenOperations,
  lintWsdl,
  operationSignature,
  parseWsdl,
  sampleRequestBody,
  type FlatOperation,
  type WsdlModel,
} from "../core/wsdl";

export const SAMPLE_WSDL_11 = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://schemas.xmlsoap.org/wsdl/" xmlns:soap="http://schemas.xmlsoap.org/wsdl/soap/" xmlns:tns="http://example.com/orders" xmlns:xs="http://www.w3.org/2001/XMLSchema" targetNamespace="http://example.com/orders" name="OrderService">
  <types>
    <xs:schema targetNamespace="http://example.com/orders" elementFormDefault="qualified">
      <xs:element name="GetOrder"><xs:complexType><xs:sequence><xs:element name="orderId" type="xs:int"/><xs:element name="verbose" type="xs:boolean" minOccurs="0"/></xs:sequence></xs:complexType></xs:element>
      <xs:element name="GetOrderResponse"><xs:complexType><xs:sequence><xs:element name="status" type="tns:Status"/><xs:element name="lines" type="tns:Line" maxOccurs="unbounded"/></xs:sequence></xs:complexType></xs:element>
      <xs:element name="CancelOrder"><xs:complexType><xs:sequence><xs:element name="orderId" type="xs:long"/><xs:element name="reason" type="xs:string"/></xs:sequence></xs:complexType></xs:element>
      <xs:element name="CancelOrderResponse"><xs:complexType><xs:sequence><xs:element name="cancelledAt" type="xs:dateTime"/></xs:sequence></xs:complexType></xs:element>
      <xs:simpleType name="Status"><xs:restriction base="xs:string"><xs:enumeration value="NEW"/><xs:enumeration value="SHIPPED"/></xs:restriction></xs:simpleType>
      <xs:complexType name="Line"><xs:sequence><xs:element name="sku" type="xs:string"/><xs:element name="qty" type="xs:int"/></xs:sequence><xs:attribute name="note" type="xs:string"/></xs:complexType>
    </xs:schema>
  </types>
  <message name="GetOrderRequest"><part name="parameters" element="tns:GetOrder"/></message>
  <message name="GetOrderResponse"><part name="parameters" element="tns:GetOrderResponse"/></message>
  <message name="CancelOrderRequest"><part name="parameters" element="tns:CancelOrder"/></message>
  <message name="CancelOrderResponse"><part name="parameters" element="tns:CancelOrderResponse"/></message>
  <portType name="OrderPortType">
    <operation name="GetOrder"><input message="tns:GetOrderRequest"/><output message="tns:GetOrderResponse"/></operation>
    <operation name="CancelOrder"><input message="tns:CancelOrderRequest"/><output message="tns:CancelOrderResponse"/></operation>
  </portType>
  <binding name="OrderBinding" type="tns:OrderPortType">
    <soap:binding style="document" transport="http://schemas.xmlsoap.org/soap/http"/>
    <operation name="GetOrder"><soap:operation soapAction="http://example.com/orders/GetOrder"/><input><soap:body use="literal"/></input><output><soap:body use="literal"/></output></operation>
    <operation name="CancelOrder"><soap:operation soapAction="http://example.com/orders/CancelOrder"/><input><soap:body use="literal"/></input><output><soap:body use="literal"/></output></operation>
  </binding>
  <service name="OrderService"><port name="OrderPort" binding="tns:OrderBinding"><soap:address location="https://example.com/ws/orders"/></port></service>
</definitions>`;

export const SAMPLE_WSDL_20 = `<?xml version="1.0" encoding="UTF-8"?>
<description xmlns="http://www.w3.org/ns/wsdl" xmlns:tns="http://example.com/orders" xmlns:wsoap="http://www.w3.org/ns/wsdl/soap" xmlns:xs="http://www.w3.org/2001/XMLSchema" targetNamespace="http://example.com/orders">
  <types>
    <xs:schema targetNamespace="http://example.com/orders" elementFormDefault="qualified">
      <xs:element name="GetOrder"><xs:complexType><xs:sequence><xs:element name="orderId" type="xs:int"/></xs:sequence></xs:complexType></xs:element>
      <xs:element name="GetOrderResponse"><xs:complexType><xs:sequence><xs:element name="status" type="xs:string"/></xs:sequence></xs:complexType></xs:element>
    </xs:schema>
  </types>
  <interface name="OrdersInterface"><operation name="GetOrder" pattern="http://www.w3.org/ns/wsdl/in-out"><input element="tns:GetOrder"/><output element="tns:GetOrderResponse"/></operation></interface>
  <binding name="OrdersBinding" interface="tns:OrdersInterface" type="http://www.w3.org/ns/wsdl/soap" wsoap:protocol="http://www.w3.org/2003/05/soap/bindings/HTTP/"><operation ref="tns:GetOrder" wsoap:action="urn:GetOrder"/></binding>
  <service name="OrdersService" interface="tns:OrdersInterface"><endpoint name="OrdersEndpoint" binding="tns:OrdersBinding" address="https://example.com/ws/orders"/></service>
</description>`;

const wsdlInput: ApiOption = {
  name: "input",
  type: "textarea",
  required: true,
  desc: ["The WSDL 1.1 or 2.0 document (XML).", "ឯកសារ WSDL 1.1 ឬ 2.0 (XML)។"],
};
const opFilter = opt("operation", "text", "", "Only this operation (empty means all operations).", "តែប្រតិបត្តិការនេះ (ទទេមានន័យថាទាំងអស់)។");
const LIM_IMPORTS: [string, string] = [
  "The WSDL is read as given: imported or included documents (wsdl:import, xs:import) are not fetched, so their types fall back to plain string values. No DTD or entity is ever resolved.",
  "WSDL ត្រូវបានអានដូចដែលបានផ្តល់៖ ឯកសារនាំចូល (wsdl:import, xs:import) មិនត្រូវបានទាញយកទេ ដូច្នេះប្រភេទរបស់វាប្រើតម្លៃ string ធម្មតា។ គ្មាន DTD ឬ entity ណាមួយត្រូវបានដោះស្រាយទេ។",
];

function pickOps(m: WsdlModel, name: string): FlatOperation[] {
  const all = flattenOperations(m);
  const list = name ? all.filter((o) => o.name === name) : all;
  if (!list.length)
    fail(
      "NO_OPERATION",
      name
        ? ["The WSDL has no operation named {name}. Available: {list}.", "WSDL មិនមានប្រតិបត្តិការឈ្មោះ {name} ទេ។ មាន៖ {list}។"]
        : ["The WSDL defines no operations.", "WSDL មិនកំណត់ប្រតិបត្តិការណាមួយទេ។"],
      { name, list: all.map((o) => o.name).join(", ") },
    );
  return list;
}

const asObject = (r: unknown): Record<string, unknown> => (r instanceof TextOut ? { text: r.text } : (r as Record<string, unknown>));

// ------------------------------------------------------------------ Java and C# name helpers

const JAVA_RESERVED = new Set(
  "abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null".split(
    " ",
  ),
);
const CS_RESERVED = new Set(
  "abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while".split(
    " ",
  ),
);

function ident(name: string, reserved: Set<string>, upper = false): string {
  let s = name.replace(/[^A-Za-z0-9_]+(.)?/g, (_m, c: string | undefined) => (c ? c.toUpperCase() : ""));
  if (!s || /^\d/.test(s)) s = "_" + s;
  s = upper ? s[0].toUpperCase() + s.slice(1) : s[0].toLowerCase() + s.slice(1);
  return reserved.has(s) ? `${s}_` : s;
}
const javaStr = (s: string): string =>
  `"${s
    .replace(/[\\"]/g, "\\$&")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`)}"`;
const csStr = (s: string): string => javaStr(s);

const JAVA_T: Record<string, [string, string]> = {
  string: ["String", "String"],
  int: ["int", "Integer"],
  integer: ["BigInteger", "BigInteger"],
  long: ["long", "Long"],
  short: ["short", "Short"],
  byte: ["byte", "Byte"],
  decimal: ["BigDecimal", "BigDecimal"],
  double: ["double", "Double"],
  float: ["float", "Float"],
  boolean: ["boolean", "Boolean"],
  dateTime: ["XMLGregorianCalendar", "XMLGregorianCalendar"],
  date: ["XMLGregorianCalendar", "XMLGregorianCalendar"],
  time: ["XMLGregorianCalendar", "XMLGregorianCalendar"],
  base64Binary: ["byte[]", "byte[]"],
  hexBinary: ["byte[]", "byte[]"],
};
const CS_T: Record<string, string> = {
  string: "string",
  int: "int",
  integer: "System.Numerics.BigInteger",
  long: "long",
  short: "short",
  byte: "sbyte",
  decimal: "decimal",
  double: "double",
  float: "float",
  boolean: "bool",
  dateTime: "System.DateTime",
  date: "System.DateTime",
  time: "System.DateTime",
  base64Binary: "byte[]",
  hexBinary: "byte[]",
  anyURI: "string",
};

function javaType(t: string, many: boolean, imports: Set<string>): string {
  const complex = t.startsWith("complex:");
  const base = complex ? ident(t.slice(8), JAVA_RESERVED, true) : (JAVA_T[t] ?? ["String", "String"])[many ? 1 : 0];
  if (base === "BigInteger") imports.add("java.math.BigInteger");
  if (base === "BigDecimal") imports.add("java.math.BigDecimal");
  if (base === "XMLGregorianCalendar") imports.add("javax.xml.datatype.XMLGregorianCalendar");
  if (many) {
    imports.add("java.util.List");
    return `List<${complex ? base : (JAVA_T[t] ?? ["String", "String"])[1]}>`;
  }
  return base;
}
function csType(t: string, many: boolean): string {
  const base = t.startsWith("complex:") ? ident(t.slice(8), CS_RESERVED, true) : (CS_T[t] ?? "string");
  return many ? `${base}[]` : base;
}

function javaClient(m: WsdlModel, ops: FlatOperation[], o: { pkg: string; jakarta: boolean; wsdlUrl: string; endpoint: string }): string {
  const jx = o.jakarta ? "jakarta" : "javax";
  const imports = new Set<string>([`${jx}.jws.WebMethod`, `${jx}.jws.WebParam`, `${jx}.jws.WebResult`, `${jx}.jws.WebService`]);
  const svc = m.services[0]?.name || m.name || "Service";
  const pt = ops[0].portType;
  const sei = ident(pt, JAVA_RESERVED, true);
  const methods = ops.map((op) => {
    const sig = operationSignature(m, op);
    const params = sig.params
      .map((p) => `@WebParam(name = ${javaStr(p.name)}) ${javaType(p.xsdType, p.many, imports)} ${ident(p.name, JAVA_RESERVED)}`)
      .join(", ");
    const ret = sig.returns ? javaType(sig.returns.xsdType, sig.returns.many, imports) : "void";
    return [
      `    @WebMethod(operationName = ${javaStr(op.name)}${op.soapAction !== undefined ? `, action = ${javaStr(op.soapAction)}` : ""})`,
      ...(sig.returns ? [`    @WebResult(name = ${javaStr(sig.returns.name)})`] : []),
      `    ${ret} ${ident(op.name, JAVA_RESERVED)}(${params});`,
    ].join("\n");
  });
  const first = ops[0];
  const sig0 = operationSignature(m, first);
  const args = sig0.params
    .map((p) =>
      p.many
        ? "java.util.Collections.emptyList()"
        : p.xsdType === "string"
          ? '"value"'
          : /^(int|short|byte)$/.test(p.xsdType)
            ? "1"
            : p.xsdType === "long"
              ? "1L"
              : p.xsdType === "boolean"
                ? "true"
                : /^(double|float)$/.test(p.xsdType)
                  ? "1.0"
                  : "null",
    )
    .join(", ");
  const sortedImports = [...imports]
    .sort()
    .map((i) => `import ${i};`)
    .join("\n");
  return [
    `// 1) Recommended: let the JDK tool generate the full client (types included).`,
    `//    wsimport ${o.jakarta ? "(Jakarta XML Web Services: use the wsimport of the jakarta.xml.ws-api / metro tools)" : "(JDK 8 or the jaxws-tools package)"}`,
    `//    wsimport -keep -extension -p ${o.pkg} -s src/main/java -d target/classes ${JSON.stringify(o.wsdlUrl)}`,
    `//    Maven alternative: org.codehaus.mojo:jaxws-maven-plugin, goal wsimport, <wsdlUrls><wsdlUrl>${escapeXml(o.wsdlUrl)}</wsdlUrl></wsdlUrls>`,
    `//`,
    `// 2) ${pick(["Hand-written JAX-WS skeleton for the same contract (complex types come from wsimport).", "គ្រោង JAX-WS សរសេរដោយដៃសម្រាប់កិច្ចសន្យាដដែល (ប្រភេទស្មុគស្មាញមកពី wsimport)។"])}`,
    `package ${o.pkg};`,
    "",
    sortedImports,
    "",
    `@WebService(name = ${javaStr(pt)}, targetNamespace = ${javaStr(m.targetNamespace)})`,
    `public interface ${sei} {`,
    methods.join("\n\n"),
    "}",
    "",
    `// ${pick(["Client usage (separate file Client.java)", "ការប្រើប្រាស់កម្មវិធីភ្ញៀវ (ឯកសារ Client.java ដាច់ដោយឡែក)"])}`,
    `// import ${jx}.xml.ws.BindingProvider; import ${jx}.xml.ws.Service; import javax.xml.namespace.QName; import java.net.URL;`,
    `// Service service = Service.create(new URL(${javaStr(o.wsdlUrl)}), new QName(${javaStr(m.targetNamespace)}, ${javaStr(svc)}));`,
    `// ${sei} port = service.getPort(${sei}.class);`,
    `// ((BindingProvider) port).getRequestContext().put(BindingProvider.ENDPOINT_ADDRESS_PROPERTY, ${javaStr(o.endpoint)});`,
    `// var result = port.${ident(first.name, JAVA_RESERVED)}(${args});`,
    "",
  ].join("\n");
}

function csClient(m: WsdlModel, ops: FlatOperation[], o: { ns: string; wsdlUrl: string; endpoint: string }): string {
  const pt = ops[0].portType;
  const iface = "I" + ident(pt, CS_RESERVED, true);
  const soap12 = ops[0].soapVersion === "1.2";
  const https = /^https:/i.test(o.endpoint);
  const methods = ops.map((op) => {
    const sig = operationSignature(m, op);
    const ps = sig.params.map((p) => `${csType(p.xsdType, p.many)} ${ident(p.name, CS_RESERVED)}`).join(", ");
    const ret = sig.returns ? `Task<${csType(sig.returns.xsdType, sig.returns.many)}>` : "Task";
    return `        [OperationContract(Action = ${csStr(op.soapAction ?? "")}, ReplyAction = "*")]\n        ${ret} ${ident(op.name, CS_RESERVED, true)}Async(${ps});`;
  });
  const sig0 = operationSignature(m, ops[0]);
  const args = sig0.params
    .map((p) =>
      p.many
        ? "null"
        : p.xsdType === "string"
          ? '"value"'
          : p.xsdType === "boolean"
            ? "true"
            : /^(int|short|byte|long|double|float|decimal|integer)$/.test(p.xsdType)
              ? "1"
              : "default",
    )
    .join(", ");
  const binding = soap12
    ? `var binding = new CustomBinding(\n                new TextMessageEncodingBindingElement(MessageVersion.Soap12, Encoding.UTF8),\n                new ${https ? "HttpsTransportBindingElement" : "HttpTransportBindingElement"}());`
    : `var binding = new BasicHttpBinding(${https ? "BasicHttpSecurityMode.Transport" : "BasicHttpSecurityMode.None"});`;
  return [
    `// 1) Recommended: generate the proxy with the official tools`,
    `//    dotnet tool install --global dotnet-svcutil`,
    `//    dotnet-svcutil ${JSON.stringify(o.wsdlUrl)} -n "*,${o.ns}" -d ./Connected`,
    `//    .NET Framework: svcutil.exe /language:cs /namespace:*,${o.ns} /out:Client.cs ${JSON.stringify(o.wsdlUrl)}`,
    `//`,
    `// 2) Hand-written System.ServiceModel skeleton (needs the System.ServiceModel.Http NuGet package on .NET)`,
    `using System;`,
    `using System.ServiceModel;`,
    ...(soap12 ? ["using System.ServiceModel.Channels;", "using System.Text;"] : []),
    `using System.Threading.Tasks;`,
    "",
    `namespace ${o.ns}`,
    `{`,
    `    [ServiceContract(Namespace = ${csStr(m.targetNamespace)}, Name = ${csStr(pt)})]`,
    `    public interface ${iface}`,
    `    {`,
    methods.join("\n\n"),
    `    }`,
    "",
    `    public static class Program`,
    `    {`,
    `        public static async Task Main()`,
    `        {`,
    `            ${binding}`,
    `            var factory = new ChannelFactory<${iface}>(binding, new EndpointAddress(${csStr(o.endpoint)}));`,
    `            var client = factory.CreateChannel();`,
    `            var result = await client.${ident(ops[0].name, CS_RESERVED, true)}Async(${args});`,
    `            Console.WriteLine(result);`,
    `            factory.Close();`,
    `        }`,
    `    }`,
    `}`,
    "",
  ].join("\n");
}

const pkgOk = (s: string, what: string): string => {
  if (!/^[A-Za-z_][\w]*(\.[A-Za-z_][\w]*)*$/.test(s))
    fail(
      "BAD_NAME",
      ["{what} must be a dotted identifier such as com.example.client.", "{what} ត្រូវជា identifier មានចំណុច ដូចជា com.example.client។"],
      { what },
    );
  return s;
};

export const SOAP_WSDL_TOOLS: ApiToolMap = {
  "wsdl-viewer": defineTool({
    nameKh: "កម្មវិធីមើល WSDL",
    desc: [
      "Reads a WSDL 1.1 or 2.0 document and shows services with ports and endpoints, bindings (SOAP version, style, transport), portTypes or interfaces with their operations, and messages.",
      "អានឯកសារ WSDL 1.1 ឬ 2.0 ហើយបង្ហាញសេវាជាមួយ port និង endpoint, binding (កំណែ SOAP style transport), portType ឬ interface ជាមួយប្រតិបត្តិការ និង message។",
    ],
    use: [
      "Use it to understand an unknown service contract before calling it: which endpoint, which SOAP version, which operations.",
      "ប្រើដើម្បីយល់ពីកិច្ចសន្យាសេវាដែលមិនស្គាល់ មុនហៅវា៖ endpoint មួយណា កំណែ SOAP មួយណា ប្រតិបត្តិការអ្វីខ្លះ។",
    ],
    kind: "parser",
    ui: { inputLanguage: "xml", outputLanguage: "json" },
    options: [wsdlInput],
    samples: [{ input: SAMPLE_WSDL_11 }, { input: SAMPLE_WSDL_20 }],
    limits: LIM_IMPORTS,
    related: ["wsdl-operation-extractor", "wsdl-validator", "wsdl-to-soap-request-generator"],
    run: fromText(async (text) => {
      const m = parseWsdl(text);
      const base = asObject(await integrationTools["wsdl-viewer"].run({ text, options: { source: text } }));
      return jsonOut(
        {
          ...base,
          name: m.name ?? null,
          services: m.services,
          bindings: m.bindings.map((b) => ({
            name: b.name,
            binds: b.type,
            soapVersion: b.soapVersion ?? null,
            style: b.style ?? null,
            transport: b.transport ?? null,
            operations: b.operations.map((x) => x.name),
          })),
          portTypes: m.portTypes.map((p) => ({ name: p.name, operations: p.operations.map((x) => x.name) })),
          messages: m.messages.map((x) => ({ name: x.name, parts: x.parts.map((p) => p.name) })),
          imports: m.imports,
        },
        "wsdl-overview.json",
      );
    }),
  }),

  "wsdl-operation-extractor": defineTool({
    nameKh: "កម្មវិធីស្រង់ប្រតិបត្តិការ WSDL",
    desc: [
      "Lists every operation of a WSDL with its SOAPAction, SOAP version, style, endpoint, input and output element or message, and declared faults, as JSON, a table or plain text.",
      "រាយរាល់ប្រតិបត្តិការនៃ WSDL ជាមួយ SOAPAction កំណែ SOAP style endpoint ធាតុ ឬ message input និង output និង fault ដែលបានប្រកាស ជា JSON តារាង ឬអត្ថបទធម្មតា។",
    ],
    use: [
      "Use it when you need the operation list and the exact SOAPAction for each one, for example to feed a test or a client.",
      "ប្រើពេលអ្នកត្រូវការបញ្ជីប្រតិបត្តិការ និង SOAPAction ពិតប្រាកដនីមួយៗ ឧទាហរណ៍ដើម្បីបញ្ចូលទៅការសាកល្បង ឬ client។",
    ],
    kind: "parser",
    ui: { inputLanguage: "xml", outputLanguage: "json" },
    options: [wsdlInput, selectOpt("format", ["json", "table", "text"], "json", ["Output format.", "ទម្រង់លទ្ធផល។"])],
    samples: [{ input: SAMPLE_WSDL_11 }, { input: SAMPLE_WSDL_20, options: { format: "table" } }],
    limits: LIM_IMPORTS,
    related: ["wsdl-viewer", "wsdl-to-soap-request-generator", "soap-action-header-generator"],
    run: fromText((text, o) => {
      const m = parseWsdl(text);
      const ops = flattenOperations(m).map((x) => ({
        operation: x.name,
        portType: x.portType,
        soapAction: x.soapAction ?? null,
        soapVersion: x.soapVersion ?? null,
        style: x.style,
        endpoint: x.endpoint ?? null,
        input: x.input?.element?.raw ?? x.input?.message?.raw ?? null,
        output: x.output?.element?.raw ?? x.output?.message?.raw ?? null,
        faults: x.faults,
        oneWay: !x.output,
      }));
      const f = o.choice("format", ["json", "table", "text"] as const, "json");
      if (f === "json")
        return jsonOut(
          { wsdlVersion: m.version, targetNamespace: m.targetNamespace, count: ops.length, operations: ops },
          "wsdl-operations.json",
          { operations: ops.length },
        );
      const cols = ["operation", "soapAction", "soapVersion", "input", "output"] as const;
      const rows = ops.map((x) => cols.map((c) => String(x[c] ?? "-")));
      if (f === "table") {
        const w = cols.map((c, i) => Math.max(c.length, ...rows.map((r) => r[i].length)));
        const line = (r: string[]) => r.map((v, i) => v.padEnd(w[i])).join(" | ");
        return out(
          [line([...cols]), w.map((n) => "-".repeat(n)).join("-+-"), ...rows.map(line), ""].join("\n"),
          "wsdl-operations.txt",
          "text/plain",
          { operations: ops.length },
        );
      }
      return out(
        ops
          .map(
            (x) =>
              `${x.operation}\n  soapAction: ${x.soapAction ?? "-"}\n  endpoint: ${x.endpoint ?? "-"}\n  input: ${x.input ?? "-"}  output: ${x.output ?? "(one-way)"}\n`,
          )
          .join("\n"),
        "wsdl-operations.txt",
        "text/plain",
        { operations: ops.length },
      );
    }),
  }),

  "wsdl-validator": defineTool({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ WSDL",
    desc: [
      "Validates the structure of a WSDL 1.1 or 2.0 with the XML Tools engine, then cross-checks references: binding to portType, port to binding, operations to messages, duplicate names, addresses and soapAction.",
      "ផ្ទៀងផ្ទាត់រចនាសម្ព័ន្ធ WSDL 1.1 ឬ 2.0 ដោយម៉ាស៊ីន XML Tools បន្ទាប់មកពិនិត្យឆ្លងការយោង៖ binding ទៅ portType port ទៅ binding ប្រតិបត្តិការទៅ message ឈ្មោះស្ទួន អាសយដ្ឋាន និង soapAction។",
    ],
    use: [
      "Use it before publishing or consuming a WSDL: it finds dangling references that make code generators fail with unclear errors.",
      "ប្រើមុនផ្សព្វផ្សាយ ឬប្រើ WSDL៖ វារកឃើញការយោងដែលដាច់ ដែលធ្វើឱ្យ code generator បរាជ័យដោយកំហុសមិនច្បាស់លាស់។",
    ],
    kind: "validator",
    ui: { inputLanguage: "xml", outputLanguage: "json" },
    options: [wsdlInput],
    samples: [
      { input: SAMPLE_WSDL_11 },
      {
        input: SAMPLE_WSDL_11.replace('binding="tns:OrderBinding"', 'binding="tns:Missing"').replace(
          'type="tns:OrderPortType"',
          'type="tns:Nope"',
        ),
      },
    ],
    limits: [
      "It checks structure and references, not the XSD types themselves (use the XML Tools XSD validator for schema rules). Imports are not fetched.",
      "វាពិនិត្យរចនាសម្ព័ន្ធ និងការយោង មិនមែនប្រភេទ XSD ខ្លួនឯងទេ (ប្រើ XSD validator របស់ XML Tools សម្រាប់ច្បាប់ schema)។ ការនាំចូលមិនត្រូវបានទាញយកទេ។",
    ],
    related: ["wsdl-viewer", "wsdl-editor", "wsdl-generator"],
    run: fromText(async (text) => {
      if (/<!DOCTYPE|<!ENTITY/i.test(text))
        return jsonOut({ valid: false, error: "DTD and entity declarations are rejected (XXE protection)." }, "wsdl-validation.json", {
          valid: false,
        });
      let engine: Record<string, unknown>;
      try {
        engine = asObject(await wsdlTools["wsdl-validator"].run({ text, options: { source: text } }));
      } catch (e) {
        if (e instanceof ClientToolError) return jsonOut({ valid: false, error: e.message }, "wsdl-validation.json", { valid: false });
        throw e;
      }
      const problems = lintWsdl(parseWsdl(text));
      return jsonOut(
        { ...engine, valid: problems.length === 0, structureValid: true, problemCount: problems.length, problems },
        "wsdl-validation.json",
        { valid: problems.length === 0 },
      );
    }),
  }),

  "wsdl-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត WSDL",
    desc: [
      "Generates a starter WSDL 1.1 (document/literal, SOAP 1.1 binding) for one operation from a target namespace, using the XML Tools generator; the result is parsed back to prove it is well-formed.",
      "បង្កើត WSDL 1.1 ចាប់ផ្តើម (document/literal, SOAP 1.1 binding) សម្រាប់ប្រតិបត្តិការមួយពី target namespace ដោយ generator របស់ XML Tools ហើយលទ្ធផលត្រូវបាន parse ត្រឡប់ដើម្បីបញ្ជាក់ថាត្រឹមត្រូវ។",
    ],
    use: [
      "Use it to bootstrap a contract-first service, then refine the types with the WSDL Editor.",
      "ប្រើដើម្បីចាប់ផ្តើមសេវាបែប contract-first បន្ទាប់មកកែសម្រួលប្រភេទជាមួយ WSDL Editor។",
    ],
    kind: "generator",
    ui: { outputLanguage: "xml" },
    options: [
      {
        name: "input",
        type: "textarea",
        required: true,
        desc: [
          "The target namespace URI (for example http://example.com/orders).",
          "target namespace URI (ឧទាហរណ៍ http://example.com/orders)។",
        ],
      },
      opt("operation", "text", "GetOrder", "Operation name.", "ឈ្មោះប្រតិបត្តិការ។"),
      opt("service", "text", "Orders", "Service name.", "ឈ្មោះសេវា។"),
      opt("endpoint", "text", "https://example.com/soap", "Endpoint URL.", "URL endpoint។"),
    ],
    samples: [
      { input: "http://example.com/orders" },
      {
        input: "urn:example:billing",
        options: { operation: "CreateInvoice", service: "Billing", endpoint: "http://localhost:8080/billing" },
      },
    ],
    limits: [
      "One operation with string input and output; add real types and more operations with the WSDL Editor or your own schema.",
      "ប្រតិបត្តិការមួយដែលមាន input និង output ជា string៖ បន្ថែមប្រភេទពិតប្រាកដ និងប្រតិបត្តិការច្រើនទៀតជាមួយ WSDL Editor ឬ schema របស់អ្នក។",
    ],
    related: ["wsdl-editor", "wsdl-validator", "wsdl-viewer"],
    run: fromText(async (text, o) => {
      const r = asObject(
        await wsdlTools["wsdl-generator"].run({
          text,
          options: {
            source: text,
            operation: o.str("operation", "GetOrder"),
            service: o.str("service", "Orders"),
            endpoint: o.str("endpoint", "https://example.com/soap"),
          },
        }),
      );
      const xml = String(r.text ?? "");
      parseWsdl(xml);
      return out(formatXml(xml, 2) + "\n", "service.wsdl", "application/xml", { operations: 1 });
    }),
  }),

  "wsdl-editor": defineTool({
    nameKh: "កម្មវិធីកែសម្រួល WSDL",
    desc: [
      "Applies one safe edit to a WSDL and re-checks it: change the endpoint address, rename or remove an operation, set the target namespace or the service name, or just reformat.",
      "អនុវត្តការកែសម្រួលមួយដោយសុវត្ថិភាពលើ WSDL ហើយពិនិត្យឡើងវិញ៖ ប្តូរអាសយដ្ឋាន endpoint ប្តូរឈ្មោះ ឬលុបប្រតិបត្តិការ កំណត់ target namespace ឬឈ្មោះសេវា ឬគ្រាន់តែតម្រឹមឡើងវិញ។",
    ],
    use: [
      "Use it to point a downloaded WSDL at a test server or to trim operations before generating a client.",
      "ប្រើដើម្បីប្តូរ WSDL ដែលបានទាញយកទៅម៉ាស៊ីនមេសាកល្បង ឬកាត់ប្រតិបត្តិការមុនបង្កើត client។",
    ],
    kind: "converter",
    ui: { inputLanguage: "xml", outputLanguage: "xml" },
    options: [
      wsdlInput,
      selectOpt(
        "action",
        ["format", "set-endpoint", "rename-operation", "remove-operation", "set-target-namespace", "set-service-name"],
        "set-endpoint",
        ["The edit to apply.", "ការកែសម្រួលដែលត្រូវអនុវត្ត។"],
      ),
      opt("target", "text", "", "Operation name for rename and remove.", "ឈ្មោះប្រតិបត្តិការសម្រាប់ប្តូរឈ្មោះ និងលុប។"),
      opt(
        "value",
        "text",
        "http://localhost:8080/ws/orders",
        "The new value: URL, operation name, namespace or service name.",
        "តម្លៃថ្មី៖ URL ឈ្មោះប្រតិបត្តិការ namespace ឬឈ្មោះសេវា។",
      ),
    ],
    samples: [
      { input: SAMPLE_WSDL_11, options: { action: "set-endpoint", value: "http://localhost:8080/ws/orders" } },
      { input: SAMPLE_WSDL_11, options: { action: "remove-operation", target: "CancelOrder" } },
    ],
    limits: [
      "Renaming an operation does not rename its messages or schema elements, and the target namespace change does not rewrite prefixes in types; re-validate after editing.",
      "ការប្តូរឈ្មោះប្រតិបត្តិការមិនប្តូរឈ្មោះ message ឬធាតុ schema របស់វាទេ ហើយការប្តូរ target namespace មិនសរសេរ prefix ក្នុង types ឡើងវិញទេ៖ សូមផ្ទៀងផ្ទាត់ម្តងទៀតបន្ទាប់ពីកែ។",
    ],
    related: ["wsdl-validator", "wsdl-viewer", "wsdl-generator"],
    run: fromText((text, o) => {
      parseWsdl(text);
      const doc = parseSafe(text);
      const root = doc.documentElement;
      const action = o.str("action", "format")!;
      const value = o.str("value", "") ?? "";
      const target = o.str("target", "") ?? "";
      const all = Array.from(root.getElementsByTagName("*"));
      let changed = 0;
      if (action === "set-endpoint") {
        if (!/^https?:\/\/[^\s"<>]+$/i.test(value))
          fail("BAD_URL", ["The endpoint must be an http or https URL.", "endpoint ត្រូវជា URL http ឬ https។"]);
        for (const e of all) {
          if (e.localName === "address" && e.hasAttribute("location")) {
            e.setAttribute("location", value);
            changed++;
          } else if (e.localName === "endpoint" && e.hasAttribute("address")) {
            e.setAttribute("address", value);
            changed++;
          }
        }
      } else if (action === "rename-operation" || action === "remove-operation") {
        if (!target) fail("NO_TARGET", ["Enter the operation name in target.", "សូមបញ្ចូលឈ្មោះប្រតិបត្តិការក្នុង target។"]);
        if (action === "rename-operation" && !/^[A-Za-z_][\w.-]*$/.test(value))
          fail("BAD_NAME", ["The new operation name is not a valid XML name.", "ឈ្មោះប្រតិបត្តិការថ្មីមិនមែនជាឈ្មោះ XML ត្រឹមត្រូវទេ។"]);
        const wns = root.namespaceURI;
        for (const e of all) {
          if (e.localName !== "operation" || e.namespaceURI !== wns) continue;
          const nm = e.getAttribute("name") ?? e.getAttribute("ref")?.replace(/^.*:/, "");
          if (nm !== target) continue;
          if (action === "remove-operation") e.parentNode?.removeChild(e);
          else if (e.hasAttribute("name")) e.setAttribute("name", value);
          else e.setAttribute("ref", e.getAttribute("ref")!.replace(/[^:]*$/, value));
          changed++;
        }
        if (!changed) fail("NO_OPERATION", ["No operation named {name} was found.", "រកមិនឃើញប្រតិបត្តិការឈ្មោះ {name} ទេ។"], { name: target });
      } else if (action === "set-target-namespace") {
        if (!/^[A-Za-z][A-Za-z0-9+.-]*:\S+$/.test(value))
          fail("BAD_NAMESPACE", ["The namespace must be an absolute URI.", "namespace ត្រូវជា URI ពេញលេញ។"]);
        root.setAttribute("targetNamespace", value);
        changed = 1;
      } else if (action === "set-service-name") {
        if (!/^[A-Za-z_][\w.-]*$/.test(value))
          fail("BAD_NAME", ["The service name is not a valid XML name.", "ឈ្មោះសេវាមិនមែនជាឈ្មោះ XML ត្រឹមត្រូវទេ។"]);
        for (const e of all)
          if (e.localName === "service" && e.namespaceURI === root.namespaceURI) {
            e.setAttribute("name", value);
            changed++;
          }
      }
      const result = printXml(doc, { source: text, indent: 2 });
      const problems = lintWsdl(parseWsdl(result));
      return out(result + "\n", "edited.wsdl", "application/xml", { action, changes: changed, problems: problems.length });
    }),
  }),

  "wsdl-to-soap-request-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត SOAP Request ពី WSDL",
    desc: [
      "Builds a sample SOAP request for each operation straight from the WSDL types: document/literal wrappers, rpc style, enums, nested and repeated elements, attributes, with deterministic example values.",
      "បង្កើតសំណើ SOAP គំរូសម្រាប់ប្រតិបត្តិការនីមួយៗដោយផ្ទាល់ពីប្រភេទក្នុង WSDL៖ document/literal rpc enum ធាតុជាន់គ្នា និងធ្វើឡើងវិញ គុណលក្ខណៈ ជាមួយតម្លៃគំរូថេរ។",
    ],
    use: [
      "Use it to get a ready-to-edit request body for every operation instead of writing XML by hand from the schema.",
      "ប្រើដើម្បីទទួលបាន body សំណើរួចរាល់សម្រាប់កែ សម្រាប់ប្រតិបត្តិការនីមួយៗ ជំនួសឱ្យការសរសេរ XML ដោយដៃពី schema។",
    ],
    kind: "generator",
    ui: { inputLanguage: "xml", outputLanguage: "xml" },
    options: [
      wsdlInput,
      opFilter,
      selectOpt("version", ["auto", "1.1", "1.2"], "auto", [
        "SOAP version; auto follows the WSDL binding.",
        "កំណែ SOAP៖ auto តាម binding ក្នុង WSDL។",
      ]),
      opt("includeOptional", "boolean", true, "Include optional elements and attributes.", "រួមបញ្ចូលធាតុ និងគុណលក្ខណៈជាជម្រើស។"),
    ],
    samples: [
      { input: SAMPLE_WSDL_11, options: { operation: "GetOrder" } },
      { input: SAMPLE_WSDL_11, options: { version: "1.2", includeOptional: false } },
    ],
    limits: LIM_IMPORTS,
    related: ["wsdl-operation-extractor", "soap-request-builder", "soap-api-client"],
    run: fromText((text, o) => {
      const m = parseWsdl(text);
      const ops = pickOps(m, o.str("operation", "") ?? "").slice(0, 40);
      const want = o.str("version", "auto")!;
      const parts: string[] = [];
      const notes = new Set<string>();
      for (const op of ops) {
        const version: SoapVersion = want === "auto" ? (op.soapVersion ?? "1.1") : (want as SoapVersion);
        const s = sampleRequestBody(m, op, o.bool("includeOptional", true));
        s.notes.forEach((n) => notes.add(n));
        const env = buildEnvelope({ version, body: s.xml || "" });
        parts.push(
          `<!-- operation ${op.name}; ${soapHeaders(version, op.soapAction ?? "")
            .map((h) => `${h.name}: ${h.value}`)
            .join("; ")
            .replaceAll("--", "- -")}${op.endpoint ? `; endpoint ${op.endpoint.replaceAll("--", "- -")}` : ""} -->\n${env}`,
        );
      }
      const trailer = [...notes].map((n) => `<!-- note: ${n.replaceAll("--", "- -")} -->`).join("\n");
      return out(parts.join("\n\n") + (trailer ? `\n\n${trailer}` : "") + "\n", "soap-requests.xml", "application/xml", {
        operations: ops.length,
      });
    }),
  }),

  "wsdl-to-java-client-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត Java Client ពី WSDL",
    desc: [
      "Produces a JAX-WS style Java service interface and client usage from a WSDL, plus the real wsimport command line and the Maven jaxws plugin hint for generating the complete client.",
      "បង្កើត service interface Java បែប JAX-WS និងការប្រើ client ពី WSDL ព្រមទាំងពាក្យបញ្ជា wsimport ពិតប្រាកដ និងគន្លឹះ Maven jaxws plugin សម្រាប់បង្កើត client ពេញលេញ។",
    ],
    use: [
      "Use it to see the contract as Java quickly and to get the exact wsimport call for your WSDL URL.",
      "ប្រើដើម្បីមើលកិច្ចសន្យាជា Java យ៉ាងលឿន និងទទួលបានការហៅ wsimport ពិតប្រាកដសម្រាប់ URL WSDL របស់អ្នក។",
    ],
    kind: "generator",
    ui: { inputLanguage: "xml", outputLanguage: "code" },
    verify: {
      label: ["Generate and compile the full client", "បង្កើត និង compile client ពេញលេញ"],
      command: "wsimport -keep -extension -p com.example.client -s src/main/java -d target/classes <WSDL URL>",
    },
    options: [
      wsdlInput,
      opFilter,
      opt("package", "text", "com.example.client", "Java package of the generated code.", "package Java នៃកូដដែលបានបង្កើត។"),
      opt(
        "wsdlUrl",
        "text",
        "https://example.com/ws/orders?wsdl",
        "The URL (or file path) where the WSDL is served; used in the commands.",
        "URL (ឬផ្លូវឯកសារ) ដែល WSDL ត្រូវបានផ្តល់ ប្រើក្នុងពាក្យបញ្ជា។",
      ),
      opt(
        "jakarta",
        "boolean",
        false,
        "Use the jakarta.* namespaces (Jakarta EE 9+) instead of javax.*.",
        "ប្រើ namespace jakarta.* (Jakarta EE 9+) ជំនួស javax.*។",
      ),
    ],
    samples: [
      { input: SAMPLE_WSDL_11, options: {} },
      {
        input: SAMPLE_WSDL_11,
        options: { operation: "GetOrder", package: "org.acme.orders", jakarta: true, wsdlUrl: "http://localhost:8080/orders?wsdl" },
      },
    ],
    limits: [
      "The skeleton maps simple XSD types; complex types are referenced by name and come from wsimport. Always prefer the wsimport output for real use.",
      "skeleton ប្តូរប្រភេទ XSD សាមញ្ញ៖ ប្រភេទស្មុគស្មាញត្រូវបានយោងតាមឈ្មោះ ហើយមកពី wsimport។ សូមប្រើលទ្ធផល wsimport សម្រាប់ការប្រើប្រាស់ពិតប្រាកដ។",
    ],
    related: ["wsdl-to-csharp-client-generator", "wsdl-operation-extractor", "wsdl-validator"],
    run: fromText((text, o) => {
      const m = parseWsdl(text);
      const ops = pickOps(m, o.str("operation", "") ?? "");
      const code = javaClient(m, ops, {
        pkg: pkgOk(o.str("package", "com.example.client")!, "package"),
        jakarta: o.bool("jakarta", false),
        wsdlUrl: o.str("wsdlUrl", "")!,
        endpoint: ops[0].endpoint ?? o.str("wsdlUrl", "")!.replace(/\?wsdl$/i, ""),
      });
      return out(code, "OrderClient.java", "text/x-java-source", { operations: ops.length });
    }),
  }),

  "wsdl-to-csharp-client-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត C# Client ពី WSDL",
    desc: [
      "Produces a System.ServiceModel (WCF) style C# service contract and client call from a WSDL (BasicHttpBinding for SOAP 1.1, a custom binding for 1.2), plus the real dotnet-svcutil and svcutil commands.",
      "បង្កើត service contract និងការហៅ client C# បែប System.ServiceModel (WCF) ពី WSDL (BasicHttpBinding សម្រាប់ SOAP 1.1 custom binding សម្រាប់ 1.2) ព្រមទាំងពាក្យបញ្ជា dotnet-svcutil និង svcutil ពិតប្រាកដ។",
    ],
    use: [
      "Use it to get a .NET starting point and the exact svcutil call that generates the full typed proxy.",
      "ប្រើដើម្បីទទួលបានចំណុចចាប់ផ្តើម .NET និងការហៅ svcutil ពិតប្រាកដដែលបង្កើត proxy មានប្រភេទពេញលេញ។",
    ],
    kind: "generator",
    ui: { inputLanguage: "xml", outputLanguage: "code" },
    verify: { label: ["Generate the typed proxy", "បង្កើត proxy មានប្រភេទ"], command: 'dotnet-svcutil <WSDL URL> -n "*,Example.Client"' },
    options: [
      wsdlInput,
      opFilter,
      opt("namespace", "text", "Example.Client", "C# namespace of the generated code.", "namespace C# នៃកូដដែលបានបង្កើត។"),
      opt(
        "wsdlUrl",
        "text",
        "https://example.com/ws/orders?wsdl",
        "The URL (or file path) where the WSDL is served; used in the commands.",
        "URL (ឬផ្លូវឯកសារ) ដែល WSDL ត្រូវបានផ្តល់ ប្រើក្នុងពាក្យបញ្ជា។",
      ),
    ],
    samples: [
      { input: SAMPLE_WSDL_11, options: {} },
      { input: SAMPLE_WSDL_20, options: { namespace: "Acme.Orders", wsdlUrl: "http://localhost:5000/orders?wsdl" } },
    ],
    limits: [
      "Complex types are referenced by name and come from svcutil; WS-Security and custom bindings need extra configuration.",
      "ប្រភេទស្មុគស្មាញត្រូវបានយោងតាមឈ្មោះ ហើយមកពី svcutil៖ WS-Security និង custom binding ត្រូវការការកំណត់បន្ថែម។",
    ],
    related: ["wsdl-to-java-client-generator", "wsdl-operation-extractor", "wsdl-validator"],
    run: fromText((text, o) => {
      const m = parseWsdl(text);
      const ops = pickOps(m, o.str("operation", "") ?? "");
      const code = csClient(m, ops, {
        ns: pkgOk(o.str("namespace", "Example.Client")!, "namespace"),
        wsdlUrl: o.str("wsdlUrl", "")!,
        endpoint: ops[0].endpoint ?? o.str("wsdlUrl", "")!.replace(/\?wsdl$/i, ""),
      });
      return out(code, "OrderClient.cs", "text/plain", { operations: ops.length });
    }),
  }),
};
