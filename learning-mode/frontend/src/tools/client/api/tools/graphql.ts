/* API Tools: GraphQL (part 1: requests, subscriptions, builders, formatter, minifier, validators, variables, fragments, directives, introspection).
 * graphql-js is loaded lazily (core/gql.ts) so it only loads when a GraphQL tool runs. Part 2 is graphql-2.ts. */
import type { DocumentNode, GraphQLSchema } from "graphql";
import {
  GQL_LIMITS,
  buildOperation,
  hasDefault,
  checkText,
  describeError,
  fragmentsOf,
  gqlFail,
  loadGql,
  namedOf,
  parseDoc,
  parseVars,
  pickOperation,
  sampleVariables,
  schemaFrom,
  typeToString,
  type G,
} from "../core/gql";
import { GRAPHQL_TOOLS_2 } from "./graphql-2";
import {
  parseHttpUrl,
  toCurl,
  type HeaderPair,
  type RequestSpec,
  emptyRequest,
  isPlaceholderTarget,
  PLACEHOLDER_NOTE,
} from "../core/request";
import { CORS_NOTE, isFailure, previewOf, sendRequest } from "../core/send";
import {
  LIMITS,
  areaOpt,
  boolOpt,
  defineTool,
  fail,
  fromBoth,
  numOpt,
  out,
  selectOpt,
  textOpt,
  type ApiToolMap,
  type Pair,
} from "../core/spec";

const SCHEMA_OPT = (required = false) =>
  areaOpt("schema", "", [
    "A GraphQL schema in SDL" + (required ? "." : " (optional; enables type-aware checks)."),
    "schema GraphQL ជា SDL" + (required ? "។" : " (ជាជម្រើស បើកការត្រួតពិនិត្យតាមប្រភេទ)។"),
  ]);
const URL_OPT = textOpt("url", "https://example.com/graphql", ["The GraphQL endpoint URL.", "URL នៃ GraphQL endpoint។"]);
const VARS_OPT = areaOpt("variables", "", ["Variables as a JSON object (optional).", "variables ជា object JSON (ជាជម្រើស)។"]);
const OPNAME_OPT = textOpt("operationName", "", [
  "Name of the operation to run when the document has several.",
  "ឈ្មោះ operation ដែលត្រូវដំណើរការពេលឯកសារមានច្រើន។",
]);
const HEADERS_OPT = areaOpt("headers", "", [
  "Request headers, one `Name: value` per line (for example Authorization).",
  "ក្បាលសំណើ មួយ `ឈ្មោះ: តម្លៃ` ក្នុងមួយបន្ទាត់ (ឧទាហរណ៍ Authorization)។",
]);
const SAMPLE_SDL = `"""A registered user."""
type User { id: ID!, name: String!, email: String, role: Role!, posts(first: Int = 10): [Post!]! }
type Post { id: ID!, title: String!, author: User!, tags: [String!]! }
enum Role { ADMIN EDITOR READER }
input NewPost { title: String!, authorId: ID!, tags: [String!] }
union SearchResult = User | Post
type Query { user(id: ID!): User, users(first: Int = 20, role: Role): [User!]!, search(text: String!): [SearchResult!]! }
type Mutation { createPost(input: NewPost!): Post!, deleteUser(id: ID!): Boolean! }
type Subscription { postAdded(authorId: ID): Post! }
`;
const SAMPLE_QUERY = `query GetUser($id: ID!, $first: Int = 3) {
  user(id: $id) {
    id
    name
    posts(first: $first) { ...PostBits }
  }
}
fragment PostBits on Post { id title tags }
`;

/* ---------------------------------------------------------------- request building */

const HEADER_NAME = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;
function parseHeaders(text: string): HeaderPair[] {
  const out: HeaderPair[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || l.startsWith("#")) continue;
    const i = l.indexOf(":");
    if (i < 1)
      fail("INVALID_HEADER", ['Header line "{l}" must look like `Name: value`.', 'បន្ទាត់ header "{l}" ត្រូវមើលទៅដូច `Name: value`។'], {
        l: l.slice(0, 40),
      });
    const name = l.slice(0, i).trim();
    if (!HEADER_NAME.test(name))
      fail("INVALID_HEADER", ['Header name "{n}" is not valid.', 'ឈ្មោះ header "{n}" មិនត្រឹមត្រូវទេ។'], { n: name.slice(0, 40) });
    out.push({ name, value: l.slice(i + 1).trim() });
    if (out.length > 50) fail("TOO_LARGE", ["At most 50 headers.", "header អតិបរមា 50។"]);
  }
  return out;
}
function gqlSpec(
  url: string,
  query: string,
  vars: Record<string, unknown> | undefined,
  opName: string,
  headers: HeaderPair[],
): RequestSpec {
  parseHttpUrl(url);
  const spec = emptyRequest();
  spec.method = "POST";
  spec.url = url;
  const have = (n: string) => headers.some((h) => h.name.toLowerCase() === n);
  spec.headers = [
    ...(have("content-type") ? [] : [{ name: "Content-Type", value: "application/json" }]),
    ...(have("accept") ? [] : [{ name: "Accept", value: "application/graphql-response+json, application/json" }]),
    ...headers,
  ];
  spec.body = {
    kind: "json",
    text: JSON.stringify({ query, ...(vars ? { variables: vars } : {}), ...(opName ? { operationName: opName } : {}) }),
  };
  return spec;
}

async function netRun(
  text: string,
  o: import("../../shared/opts").Opts,
  extra: { localCheck?: (g: G, doc: DocumentNode) => string[]; mode?: string },
): Promise<ReturnType<typeof out>> {
  const { g, doc } = await parseDoc(text);
  const opName = (o.str("operationName", "") ?? "").trim();
  if (opName) pickOperation(g, doc, opName);
  const vars = parseVars(o.str("variables", ""));
  const mode = extra.mode ?? "run";
  const query = mode === "introspect" ? g.getIntrospectionQuery() : text;
  const spec = gqlSpec(
    o.str("url", "")!,
    query,
    mode === "introspect" ? undefined : vars,
    mode === "introspect" ? "" : opName,
    parseHeaders(o.str("headers", "") ?? ""),
  );
  const redact = o.bool("redact", true);
  const prev = previewOf(spec);
  const curl = redact ? prev.curl : toCurl(spec, { multiline: true });
  const local = extra.localCheck ? extra.localCheck(g, doc) : [];
  const head = `# Request\nPOST ${spec.url}\nBody: ${mode === "introspect" ? "introspection query" : `${query.length} chars of GraphQL${vars ? `, ${Object.keys(vars).length} variables` : ""}${opName ? `, operationName ${opName}` : ""}`}\n${local.length ? `Local validation: ${local.join("; ")}\n` : "Local validation: ok\n"}Target: ${prev.target.host} (${prev.target.kind})${prev.notes.length ? "\n" + prev.notes.join("\n") : ""}\n\n# cURL${redact ? " (secrets redacted)" : ""}\n${curl}\n`;
  const placeholder = isPlaceholderTarget(spec.url);
  if (o.bool("dryRun", true) || placeholder)
    return out(
      `${head}\nDry run: nothing was sent.${placeholder ? `\n${PLACEHOLDER_NOTE}` : ""}\nNote: browsers can only read the answer when the server allows CORS for this site.\n`,
      "graphql-request.txt",
      "text/plain",
      { dryRun: true },
    );
  const res = await sendRequest(spec, {
    timeoutMs: o.int("timeoutMs", 15000, 1000, LIMITS.timeoutMs),
    maxBodyBytes: o.int("maxBodyKb", 512, 1, 4096) * 1024,
  });
  if (isFailure(res))
    return out(
      `${head}\n# Result\nFAILED (${res.kind}) after ${res.timeMs} ms: ${res.message}\n\n${CORS_NOTE[0]}\n`,
      "graphql-request.txt",
      "text/plain",
      { failed: true },
    );
  let pretty = res.bodyText;
  let summary = "";
  let failedOnErrors = false;
  try {
    const j = JSON.parse(res.bodyText);
    pretty = JSON.stringify(j, null, 2);
    const { summarizeResponse } = await import("../core/gql-gen");
    const info = summarizeResponse(j);
    failedOnErrors = o.bool("failOnErrors", false) && info.errors > 0;
    summary = info.lines.join("\n");
  } catch {
    summary = "The body is not JSON.";
  }
  const ct = res.headers.find((h) => h.name.toLowerCase() === "content-type")?.value ?? "";
  return out(
    `${head}\n# Response\n${res.status} ${res.statusText}  ${res.timeMs} ms  ${res.bodyBytes} bytes${res.truncated ? " (truncated)" : ""}\nContent-Type: ${ct}\n${res.notes.map((n) => "Note: " + n).join("\n")}\n\n${failedOnErrors ? "FAIL: GraphQL response contains errors.\n" : ""}${summary}\n\n${pretty}\n`,
    "graphql-response.txt",
    "text/plain",
    { status: res.status, timeMs: res.timeMs, ...(failedOnErrors ? { failed: true } : {}) },
  );
}

const NET_OPTS = [
  boolOpt("dryRun", true),
  boolOpt("redact", true),
  numOpt("timeoutMs", 15000, 1000, LIMITS.timeoutMs),
  numOpt("maxBodyKb", 512, 1, 4096),
];

const playground = defineTool({
  nameKh: "កន្លែងសាកល្បង GraphQL (Playground)",
  desc: [
    "A small GraphQL playground: write a query, optionally paste the schema to validate it locally first, then run it (or the introspection query) against an endpoint from your browser and read a summary of data and errors.",
    "កន្លែងសាកល្បង GraphQL តូចមួយ៖ សរសេរ query អាចបិទភ្ជាប់ schema ដើម្បីផ្ទៀងផ្ទាត់មូលដ្ឋានជាមុន បន្ទាប់មកដំណើរការវា (ឬ introspection query) ទៅ endpoint ពីកម្មវិធីរុករក ហើយអានសេចក្តីសង្ខេបនៃ data និង errors។",
  ],
  use: [
    "Use it to explore an API interactively; use the Request Tester for a strict single-request check.",
    "ប្រើវាដើម្បីស្វែងរក API ជាអន្តរកម្ម ប្រើ Request Tester សម្រាប់ការត្រួតពិនិត្យសំណើតែមួយតឹងរ៉ឹង។",
  ],
  kind: "network",
  options: [
    areaOpt("input", SAMPLE_QUERY, ["The GraphQL document (queries, mutations, fragments).", "ឯកសារ GraphQL (query, mutation, fragment)។"]),
    URL_OPT,
    VARS_OPT,
    OPNAME_OPT,
    HEADERS_OPT,
    SCHEMA_OPT(),
    selectOpt("mode", ["run", "introspect"], "run", [
      "run sends your document; introspect sends the standard introspection query instead.",
      "run ផ្ញើឯកសាររបស់អ្នក introspect ផ្ញើ introspection query ស្តង់ដារជំនួស។",
    ]),
    ...NET_OPTS,
  ],
  samples: [
    { input: SAMPLE_QUERY, options: { dryRun: true, variables: '{"id": "1"}', schema: SAMPLE_SDL } },
    {
      input: "{ __typename }",
      options: { dryRun: true, mode: "introspect", url: "https://example.org/graphql", headers: "Authorization: Bearer abc123" },
    },
  ],
  sensitive: true,
  limits: [
    "Sent from your browser only: the endpoint must allow CORS for this site (or be same-origin); otherwise copy the cURL. No subscriptions (use the Subscription Tester) and no file uploads.",
    "ផ្ញើពីកម្មវិធីរុករកតែប៉ុណ្ណោះ endpoint ត្រូវអនុញ្ញាត CORS សម្រាប់គេហទំព័រនេះ បើមិនដូច្នោះចម្លង cURL។ គ្មាន subscription (ប្រើ Subscription Tester) និងការផ្ទុកឯកសារឡើង។",
  ],
  related: ["graphql-request-tester", "graphql-introspection-query-generator", "graphql-query-validator"],
  ui: { inputLanguage: "code", outputLanguage: "text" },
  run: fromBoth(async (text, o) =>
    netRun(text, o, {
      mode: o.choice("mode", ["run", "introspect"], "run"),
      localCheck: (g, doc) => {
        const sdl = (o.str("schema", "") ?? "").trim();
        if (!sdl) return [];
        let schema: GraphQLSchema;
        try {
          schema = g.buildSchema(sdl);
        } catch (e) {
          return [`schema: ${describeError(e)}`];
        }
        return g
          .validate(schema, doc)
          .slice(0, 5)
          .map((e) => e.message);
      },
    }),
  ),
});

const requestTester = defineTool({
  nameKh: "ឧបករណ៍សាកល្បងសំណើ GraphQL",
  desc: [
    "Sends one GraphQL request (POST application/json with query, variables, operationName) and checks the response: HTTP status, content type, data/errors shape and timing. Dry run builds the request and the equivalent cURL only.",
    "ផ្ញើសំណើ GraphQL មួយ (POST application/json ជាមួយ query, variables, operationName) ហើយពិនិត្យចម្លើយ៖ HTTP status, content type រូបរាង data/errors និងពេលវេលា។ Dry run បង្កើតតែសំណើ និង cURL ស្មើគ្នា។",
  ],
  use: [
    "Use it to verify one operation against a test endpoint, or to produce the exact request for a bug report.",
    "ប្រើវាដើម្បីផ្ទៀងផ្ទាត់ operation មួយលើ endpoint តេស្ត ឬបង្កើតសំណើជាក់លាក់សម្រាប់របាយការណ៍កំហុស។",
  ],
  kind: "network",
  options: [
    areaOpt("input", "query Countries { countries { code name } }", ["The GraphQL operation to send.", "operation GraphQL ដែលត្រូវផ្ញើ។"]),
    URL_OPT,
    VARS_OPT,
    OPNAME_OPT,
    HEADERS_OPT,
    boolOpt("failOnErrors", false, ["Report FAIL when the response contains errors.", "រាយការណ៍ FAIL ពេលចម្លើយមាន errors។"]),
    ...NET_OPTS,
  ],
  samples: [
    { input: "query Countries { countries { code name } }", options: { dryRun: true } },
    {
      input: "mutation Del($id: ID!) { deleteUser(id: $id) }",
      options: {
        dryRun: true,
        variables: '{"id":"7"}',
        operationName: "Del",
        headers: "Authorization: Bearer secret-token\nX-Trace: 1",
        url: "https://example.org/graphql",
      },
    },
  ],
  sensitive: true,
  limits: [
    "Browser fetch only: CORS and mixed content apply. Persisted queries, multipart uploads and GET are not sent (use the cURL for those).",
    "ប្រើ fetch កម្មវិធីរុករកតែប៉ុណ្ណោះ CORS និង mixed content ត្រូវអនុវត្ត។ persisted query, multipart upload និង GET មិនត្រូវបានផ្ញើទេ។",
  ],
  related: ["graphql-playground", "graphql-to-curl-converter", "graphql-response-viewer"],
  ui: { inputLanguage: "code", outputLanguage: "text" },
  run: fromBoth((text, o) => netRun(text, o, {})),
});

/* ---------------------------------------------------------------- subscriptions */

const SUB_PROTOCOLS = ["graphql-transport-ws", "graphql-ws"] as const;
const subscriptionTester = defineTool({
  nameKh: "ឧបករណ៍សាកល្បង GraphQL Subscription",
  desc: [
    "Opens a WebSocket to a GraphQL endpoint, runs the connection_init / subscribe handshake of the graphql-transport-ws protocol (or the legacy subscriptions-transport-ws one) and logs the messages it receives. Dry run only builds the message sequence and a websocat command.",
    "បើក WebSocket ទៅ GraphQL endpoint ដំណើរការ handshake connection_init / subscribe នៃ protocol graphql-transport-ws (ឬ subscriptions-transport-ws ចាស់) ហើយកត់ត្រាសារដែលទទួល។ Dry run បង្កើតតែលំដាប់សារ និងពាក្យបញ្ជា websocat។",
  ],
  use: [
    "Use it to check that a subscription connects, authenticates and streams events.",
    "ប្រើវាដើម្បីពិនិត្យថា subscription តភ្ជាប់ ផ្ទៀងផ្ទាត់ និងបញ្ជូនព្រឹត្តិការណ៍។",
  ],
  kind: "network",
  options: [
    areaOpt("input", "subscription OnPost($authorId: ID) { postAdded(authorId: $authorId) { id title } }", [
      "The subscription operation.",
      "operation subscription។",
    ]),
    textOpt("url", "wss://example.com/graphql", ["WebSocket endpoint (ws:// or wss://).", "WebSocket endpoint (ws:// ឬ wss://)។"]),
    VARS_OPT,
    OPNAME_OPT,
    areaOpt("connectionParams", "", [
      "JSON payload of connection_init (browsers cannot set WebSocket headers, so tokens go here).",
      "payload JSON នៃ connection_init (កម្មវិធីរុករកមិនអាចកំណត់ header WebSocket ទេ ដូច្នេះ token នៅទីនេះ)។",
    ]),
    selectOpt("protocol", [...SUB_PROTOCOLS], "graphql-transport-ws", [
      "Sub-protocol: graphql-transport-ws (current) or graphql-ws (legacy subscriptions-transport-ws).",
      "sub-protocol៖ graphql-transport-ws (បច្ចុប្បន្ន) ឬ graphql-ws (subscriptions-transport-ws ចាស់)។",
    ]),
    numOpt("maxMessages", 5, 1, 100, ["Stop after this many events.", "បញ្ឈប់បន្ទាប់ពីព្រឹត្តិការណ៍ចំនួននេះ។"]),
    numOpt("durationMs", 10000, 1000, 30000, ["Stop after this many milliseconds.", "បញ្ឈប់បន្ទាប់ពីមិល្លីវិនាទីចំនួននេះ។"]),
    boolOpt("dryRun", true),
    boolOpt("redact", true),
  ],
  samples: [
    {
      input: "subscription OnPost($authorId: ID) { postAdded(authorId: $authorId) { id title } }",
      options: { dryRun: true, variables: '{"authorId":"1"}' },
    },
    {
      input: "subscription { postAdded { id } }",
      options: {
        dryRun: true,
        protocol: "graphql-ws",
        url: "wss://example.org/graphql",
        connectionParams: '{"authToken":"abc"}',
        maxMessages: 3,
      },
    },
  ],
  sensitive: true,
  limits: [
    "Needs a server that accepts WebSocket connections from this site; SSE (graphql-sse) subscriptions are not covered. At most 100 messages and 30 s per run.",
    "ត្រូវការម៉ាស៊ីនមេដែលទទួលការតភ្ជាប់ WebSocket ពីគេហទំព័រនេះ មិនគ្របដណ្តប់ SSE (graphql-sse) ទេ។ សារអតិបរមា 100 និង 30 វិនាទីក្នុងមួយដំណើរការ។",
  ],
  related: ["graphql-request-tester", "graphql-playground"],
  ui: { inputLanguage: "code", outputLanguage: "text" },
  run: fromBoth(async (text, o) => {
    const { g, doc } = await parseDoc(text);
    const opName = (o.str("operationName", "") ?? "").trim();
    const op = pickOperation(g, doc, opName || null);
    if (op.operation !== "subscription")
      fail(
        "NOT_SUBSCRIPTION",
        ["The selected operation is a {k}, not a subscription.", "operation ដែលបានជ្រើសគឺ {k} មិនមែន subscription ទេ។"],
        { k: op.operation },
      );
    const url = (o.str("url", "") ?? "").trim();
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      return fail("BAD_URL", ["The URL is not valid.", "URL មិនត្រឹមត្រូវ។"]);
    }
    if (u.protocol !== "ws:" && u.protocol !== "wss:") fail("BAD_URL", ["Use a ws:// or wss:// URL.", "ប្រើ URL ws:// ឬ wss://។"]);
    const vars = parseVars(o.str("variables", ""));
    const cp = parseVars(o.str("connectionParams", ""));
    const proto = o.choice("protocol", [...SUB_PROTOCOLS], "graphql-transport-ws");
    const max = o.int("maxMessages", 5, 1, 100);
    const dur = o.int("durationMs", 10000, 1000, 30000);
    const redact = o.bool("redact", true);
    const id = "1";
    const payload = { query: text, ...(vars ? { variables: vars } : {}), ...(opName ? { operationName: opName } : {}) };
    const initMsg = { type: "connection_init", ...(cp ? { payload: cp } : {}) };
    const startMsg = proto === "graphql-transport-ws" ? { id, type: "subscribe", payload } : { id, type: "start", payload };
    const shown = (m: unknown) =>
      JSON.stringify(
        redact && m && typeof m === "object" && "payload" in (m as object) && (m as { type: string }).type === "connection_init"
          ? { ...(m as object), payload: "<redacted>" }
          : m,
      );
    const seq = [
      `-> ${shown(initMsg)}`,
      '<- {"type":"connection_ack"}',
      `-> ${JSON.stringify(startMsg).length > 600 ? JSON.stringify(startMsg).slice(0, 600) + "..." : JSON.stringify(startMsg)}`,
      `<- {"id":"${id}","type":"${proto === "graphql-transport-ws" ? "next" : "data"}","payload":{"data":{...}}}   (repeated per event)`,
      `-> {"id":"${id}","type":"${proto === "graphql-transport-ws" ? "complete" : "stop"}"}   (when you stop)`,
    ];
    const websocat = `websocat -n1 --protocol ${proto} ${JSON.stringify(u.toString())}`;
    const head = `# Message sequence (${proto})\n${seq.join("\n")}\n\n# Equivalent command\n${websocat}\n# then send the messages above, one per line\n\nTarget: ${u.host}\nNote: browsers cannot set headers on WebSocket requests; send credentials in connection_init (connectionParams) or a short-lived ticket in the URL.\n`;
    const placeholder = isPlaceholderTarget(url);
    if (o.bool("dryRun", true) || placeholder)
      return out(
        `${head}\nDry run: nothing was opened.\n${placeholder ? `${PLACEHOLDER_NOTE}\n` : ""}`,
        "graphql-subscription.txt",
        "text/plain",
        { dryRun: true },
      );
    const WS = (globalThis as { WebSocket?: typeof WebSocket }).WebSocket;
    if (!WS) return fail("UNSUPPORTED", ["WebSocket is not supported in this browser.", "កម្មវិធីរុករកនេះមិនគាំទ្រ WebSocket ទេ។"]);
    const log: string[] = [];
    let events = 0;
    const t0 = Date.now();
    await new Promise<void>((resolve) => {
      let ws: WebSocket;
      let done = false;
      const finish = (why: string) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        log.push(`[${Date.now() - t0} ms] closing: ${why}`);
        try {
          if (ws.readyState === 1) {
            ws.send(JSON.stringify({ id, type: proto === "graphql-transport-ws" ? "complete" : "stop" }));
            ws.close(1000);
          } else ws.close();
        } catch {
          /* already closed */
        }
        resolve();
      };
      const timer = setTimeout(() => finish(`time limit ${dur} ms`), dur);
      try {
        ws = new WS(u.toString(), proto);
      } catch (e) {
        log.push(`cannot open: ${e instanceof Error ? e.message : String(e)}`);
        clearTimeout(timer);
        resolve();
        return;
      }
      ws.onopen = () => {
        log.push(`[${Date.now() - t0} ms] open (subprotocol ${ws.protocol || "none"})`);
        ws.send(JSON.stringify(initMsg));
      };
      ws.onmessage = (ev: MessageEvent) => {
        const raw = typeof ev.data === "string" ? ev.data : "(binary)";
        log.push(`[${Date.now() - t0} ms] <- ${raw.length > 2000 ? raw.slice(0, 2000) + "..." : raw}`);
        let m: { type?: string; id?: string } = {};
        try {
          m = JSON.parse(raw);
        } catch {
          return;
        }
        if (m.type === "connection_ack") ws.send(JSON.stringify(startMsg));
        else if (m.type === "ping") ws.send(JSON.stringify({ type: "pong" }));
        else if (m.type === "next" || m.type === "data") {
          events++;
          if (events >= max) finish(`received ${max} events`);
        } else if (m.type === "complete") finish("server completed the subscription");
        else if (m.type === "error" || m.type === "connection_error") finish("server sent an error");
      };
      ws.onerror = () =>
        log.push(`[${Date.now() - t0} ms] error (the browser hides the reason; check the URL, CORS-like origin checks and the protocol)`);
      ws.onclose = (ev: CloseEvent) => {
        log.push(`[${Date.now() - t0} ms] closed code ${ev.code}${ev.reason ? " " + ev.reason : ""}`);
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve();
        }
      };
    });
    return out(`${head}\n# Log\n${log.join("\n")}\n\nEvents received: ${events}\n`, "graphql-subscription.txt", "text/plain", { events });
  }),
});

/* ---------------------------------------------------------------- builders */

const SELECT_OPT = textOpt("select", "", [
  "Fields to select as dotted paths, comma separated (for example `id, name, posts.title`); empty selects all scalar fields.",
  "វាលដែលត្រូវជ្រើសជាផ្លូវមានចំណុច ញែកដោយក្បៀស (ឧទាហរណ៍ `id, name, posts.title`) ទទេ = ជ្រើសវាល scalar ទាំងអស់។",
]);
function builderOpts(kind: "query" | "mutation", def: string) {
  return [
    areaOpt("input", SAMPLE_SDL, ["The GraphQL schema (SDL).", "schema GraphQL (SDL)។"]),
    textOpt("field", def, [`The ${kind} root field to call.`, `វាល root ${kind} ដែលត្រូវហៅ។`]),
    SELECT_OPT,
    numOpt("depth", 2, 1, 5, ["Nesting depth of the automatic selection.", "ជម្រៅ nested នៃការជ្រើសស្វ័យប្រវត្តិ។"]),
    boolOpt("allArgs", false, ["Declare optional arguments as variables too.", "ប្រកាសអាគុយម៉ង់ស្រេចចិត្តជា variable ផងដែរ។"]),
    boolOpt("typename", false, ["Add __typename to the selection.", "បន្ថែម __typename ទៅក្នុងការជ្រើស។"]),
    textOpt("operationName", "", ["Operation name (default derived from the field).", "ឈ្មោះ operation (លំនាំដើមបានមកពីវាល)។"]),
    numOpt("seed", 1, 0, 1_000_000, ["Seed for the sample variable values.", "Seed សម្រាប់តម្លៃ variable គំរូ។"]),
  ];
}
function builderRun(kind: "query" | "mutation") {
  return fromBoth(async (text, o) => {
    const { g, schema } = await schemaFrom(text);
    const sel = (o.str("select", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const p of sel)
      if (!/^[A-Za-z_][\w]*(\.[A-Za-z_][\w]*)*$/.test(p))
        fail("INVALID_INPUT", ['"{p}" is not a valid field path.', '"{p}" មិនមែនជាផ្លូវវាលត្រឹមត្រូវទេ។'], { p: p.slice(0, 40) });
    const r = buildOperation(
      g,
      schema,
      kind,
      {
        field: (o.str("field", "") ?? "").trim(),
        select: sel,
        autoDepth: o.int("depth", 2, 1, 5),
        allArgs: o.bool("allArgs", false),
        opName: (o.str("operationName", "") ?? "").trim(),
        typename: o.bool("typename", false),
      },
      o.int("seed", 1),
    );
    const errs = g.validate(schema, g.parse(r.text)).map((e) => e.message);
    return out(
      `${r.text}\n\n# Variables\n${JSON.stringify(r.vars, null, 2)}\n${r.issues.length ? "\n# Notes\n" + r.issues.map((i) => "- " + i).join("\n") + "\n" : ""}\n# Validation against the schema: ${errs.length ? errs.join("; ") : "ok"}\n`,
      `${kind}.graphql`,
      "text/plain",
      { valid: errs.length === 0 },
    );
  });
}
const queryBuilder = defineTool({
  nameKh: "ឧបករណ៍បង្កើត GraphQL Query",
  desc: [
    "Builds a valid query from a schema: pick a root field and the fields you want (or let it select scalars to a depth), and get the operation with typed variables for the arguments, sample variable values and a validation check.",
    "បង្កើត query ត្រឹមត្រូវពី schema៖ ជ្រើសវាល root និងវាលដែលចង់បាន (ឬឱ្យវាជ្រើស scalar រហូតដល់ជម្រៅ) ហើយទទួលបាន operation ជាមួយ variable មានប្រភេទសម្រាប់អាគុយម៉ង់ តម្លៃ variable គំរូ និងការត្រួតពិនិត្យ។",
  ],
  use: ["Use it to start a query from the schema instead of writing it by hand.", "ប្រើវាដើម្បីចាប់ផ្តើម query ពី schema ជំនួសការសរសេរដោយដៃ។"],
  kind: "builder",
  options: builderOpts("query", "user"),
  samples: [
    { input: SAMPLE_SDL, options: { field: "user" } },
    { input: SAMPLE_SDL, options: { field: "users", select: "id, name, posts.title", allArgs: true, typename: true } },
  ],
  related: ["graphql-mutation-builder", "graphql-variable-generator", "graphql-fragment-generator"],
  ui: { inputLanguage: "code", outputLanguage: "code" },
  run: builderRun("query"),
});
const mutationBuilder = defineTool({
  nameKh: "ឧបករណ៍បង្កើត GraphQL Mutation",
  desc: [
    "Builds a valid mutation from a schema: choose the mutation field, get typed variables (including input objects), sample variable values and the selection of what the mutation returns, validated against the schema.",
    "បង្កើត mutation ត្រឹមត្រូវពី schema៖ ជ្រើសវាល mutation ទទួល variable មានប្រភេទ (រួមទាំង input object) តម្លៃ variable គំរូ និងការជ្រើសអ្វីដែល mutation ត្រឡប់ ត្រួតពិនិត្យតាម schema។",
  ],
  use: [
    "Use it to produce a correct mutation and its variables JSON for a create/update/delete.",
    "ប្រើវាដើម្បីបង្កើត mutation ត្រឹមត្រូវ និង JSON variables សម្រាប់បង្កើត/កែ/លុប។",
  ],
  kind: "builder",
  options: builderOpts("mutation", "createPost"),
  samples: [
    { input: SAMPLE_SDL, options: { field: "createPost" } },
    { input: SAMPLE_SDL, options: { field: "deleteUser", operationName: "RemoveUser", seed: 9 } },
  ],
  related: ["graphql-query-builder", "graphql-variable-generator", "graphql-to-curl-converter"],
  ui: { inputLanguage: "code", outputLanguage: "code" },
  run: builderRun("mutation"),
});

/* ---------------------------------------------------------------- formatter / minifier */

function reindent(src: string, n: number): string {
  if (n === 2) return src;
  let inBlock = false;
  return src
    .split("\n")
    .map((l) => {
      const quotes = (l.match(/"""/g) ?? []).length;
      const was = inBlock;
      if (quotes % 2 === 1) inBlock = !inBlock;
      if (was) return l;
      return l.replace(/^( +)/, (m) => " ".repeat((m.length / 2) * n));
    })
    .join("\n");
}
const formatter = defineTool({
  nameKh: "ឧបករណ៍ធ្វើទ្រង់ទ្រាយ GraphQL Query",
  desc: [
    "Parses a GraphQL document (operations, fragments or SDL) with graphql-js and prints it in the canonical layout, with your indentation, so diffs stay small. Syntax errors show line and column.",
    "ញែកឯកសារ GraphQL (operation, fragment ឬ SDL) ដោយ graphql-js ហើយបោះពុម្ពក្នុងប្លង់ស្តង់ដារ ជាមួយការចូលបន្ទាត់របស់អ្នក ដើម្បីឱ្យ diff តូច។ កំហុសវាក្យសម្ព័ន្ធបង្ហាញបន្ទាត់ និងជួរឈរ។",
  ],
  use: ["Use it to normalise queries before committing or comparing them.", "ប្រើវាដើម្បីធ្វើឱ្យ query ស្តង់ដារមុន commit ឬប្រៀបធៀប។"],
  kind: "formatter",
  options: [
    areaOpt("input", "query($id:ID!){user(id:$id){id,name posts(first:3){title}}}", [
      "The GraphQL document to format.",
      "ឯកសារ GraphQL ដែលត្រូវធ្វើទ្រង់ទ្រាយ។",
    ]),
    numOpt("indent", 2, 1, 8),
  ],
  samples: [
    { input: "query($id:ID!){user(id:$id){id,name posts(first:3){title}}}" },
    { input: '# comment\ntype A{b:[C!]! """doc""" d(x:Int=1):String}\nextend type A{e:Int}', options: { indent: 4 } },
  ],
  limits: [
    "Comments are dropped by the GraphQL printer (this is how graphql-js prints).",
    "ការបោះពុម្ព GraphQL លុបមតិយោបល់ (នេះជារបៀប graphql-js បោះពុម្ព)។",
  ],
  related: ["graphql-query-minifier", "graphql-query-validator"],
  ui: { inputLanguage: "code", outputLanguage: "code" },
  run: fromBoth(async (text, o) => {
    const { g, doc } = await parseDoc(text);
    const printed = reindent(g.print(doc), o.int("indent", 2, 1, 8));
    return out(printed + "\n", "formatted.graphql", "text/plain", {
      definitions: doc.definitions.length,
      before: text.length,
      after: printed.length,
    });
  }),
});

const minifier = defineTool({
  nameKh: "ឧបករណ៍បង្រួម GraphQL Query",
  desc: [
    "Minifies a GraphQL document token by token with the graphql-js lexer: removes comments, whitespace and commas while keeping the spaces that separate names, and proves the result parses to the same document.",
    "បង្រួមឯកសារ GraphQL តាម token ដោយ lexer របស់ graphql-js៖ លុបមតិយោបល់ ចន្លោះ និងក្បៀស ខណៈរក្សាចន្លោះដែលញែកឈ្មោះ ហើយបង្ហាញថាលទ្ធផលញែកទៅជាឯកសារដូចគ្នា។",
  ],
  use: [
    "Use it to shrink a query for a URL, a persisted-query file or a log line.",
    "ប្រើវាដើម្បីបង្រួម query សម្រាប់ URL ឯកសារ persisted-query ឬបន្ទាត់ log។",
  ],
  kind: "formatter",
  options: [areaOpt("input", SAMPLE_QUERY, ["The GraphQL document to minify.", "ឯកសារ GraphQL ដែលត្រូវបង្រួម។"])],
  samples: [
    { input: SAMPLE_QUERY },
    {
      input: '# list\nquery A { a(x: "hello  world", y: [1, 2.5, -3]) @include(if: true) { ... on B { c } ...F } }\nfragment F on B { d }',
    },
  ],
  related: ["graphql-query-formatter", "graphql-to-curl-converter"],
  ui: { inputLanguage: "code", outputLanguage: "code" },
  run: fromBoth(async (text) => {
    const { g, doc } = await parseDoc(text);
    const lexer = new g.Lexer(new g.Source(text));
    let outp = "";
    let prev: { kind: string } | null = null;
    const wordy = (k: string) => k === g.TokenKind.NAME || k === g.TokenKind.INT || k === g.TokenKind.FLOAT;
    for (let t = lexer.advance(); t.kind !== g.TokenKind.EOF; t = lexer.advance()) {
      const piece =
        t.kind === g.TokenKind.BLOCK_STRING || t.kind === g.TokenKind.STRING
          ? text.slice(t.start, t.end)
          : t.kind === g.TokenKind.NAME || t.kind === g.TokenKind.INT || t.kind === g.TokenKind.FLOAT
            ? t.value!
            : text.slice(t.start, t.end);
      if (prev && wordy(prev.kind) && wordy(t.kind)) outp += " ";
      outp += piece;
      prev = t;
      if (outp.length > LIMITS.inputChars * 2) fail("TOO_LARGE", ["The output is too large.", "លទ្ធផលធំពេក។"]);
    }
    let same = false;
    try {
      same = g.print(g.parse(outp)) === g.print(doc);
    } catch {
      same = false;
    }
    if (!same)
      fail("MINIFY_MISMATCH", [
        "Internal check failed: the minified text does not parse to the same document.",
        "ការត្រួតពិនិត្យខាងក្នុងបរាជ័យ៖ អត្ថបទដែលបានបង្រួមមិនញែកទៅជាឯកសារដូចគ្នាទេ។",
      ]);
    return out(outp + "\n", "minified.graphql", "text/plain", {
      before: text.length,
      after: outp.length,
      saved: text.length ? `${Math.round((1 - outp.length / text.length) * 100)}%` : "0%",
    });
  }),
});

/* ---------------------------------------------------------------- query validator */

const queryValidator = defineTool({
  nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ GraphQL Query",
  desc: [
    "Validates a GraphQL document: syntax first, then (when you paste an SDL schema) every standard validation rule of graphql-js against it: unknown fields, wrong argument types, unused variables or fragments, fragment cycles and more, with line and column.",
    "ផ្ទៀងផ្ទាត់ឯកសារ GraphQL៖ វាក្យសម្ព័ន្ធមុន បន្ទាប់មក (ពេលអ្នកបិទភ្ជាប់ schema SDL) ច្បាប់ផ្ទៀងផ្ទាត់ស្តង់ដារទាំងអស់របស់ graphql-js៖ វាលមិនស្គាល់ ប្រភេទអាគុយម៉ង់ខុស variable ឬ fragment មិនប្រើ វដ្ត fragment និងច្រើនទៀត ជាមួយបន្ទាត់ និងជួរឈរ។",
  ],
  use: ["Use it to catch query mistakes before you ship them to a server.", "ប្រើវាដើម្បីចាប់កំហុស query មុនផ្ញើទៅម៉ាស៊ីនមេ។"],
  kind: "validator",
  options: [areaOpt("input", SAMPLE_QUERY, ["The GraphQL operation(s) to validate.", "operation GraphQL ដែលត្រូវផ្ទៀងផ្ទាត់។"]), SCHEMA_OPT()],
  samples: [
    { input: SAMPLE_QUERY, options: { schema: SAMPLE_SDL } },
    { input: "query($x: Int) { user(id: 1) { id nope } users(role: BOSS) { name } }", options: { schema: SAMPLE_SDL } },
  ],
  limits: [
    "Without a schema only the syntax is checked. Documents with more than 1500 fields skip the quadratic OverlappingFieldsCanBeMerged rule.",
    "ដោយគ្មាន schema ពិនិត្យតែវាក្យសម្ព័ន្ធ។ ឯកសារមានវាលលើស 1500 រំលងច្បាប់ OverlappingFieldsCanBeMerged។",
  ],
  related: ["graphql-schema-validator", "graphql-variable-validator", "graphql-query-formatter"],
  ui: { inputLanguage: "code", outputLanguage: "text" },
  run: fromBoth(async (text, o) => {
    const { g, doc } = await parseDoc(text);
    const ops = doc.definitions.filter((d) => d.kind === g.Kind.OPERATION_DEFINITION).length;
    const frs = doc.definitions.filter((d) => d.kind === g.Kind.FRAGMENT_DEFINITION).length;
    const sdl = (o.str("schema", "") ?? "").trim();
    if (!sdl)
      return out(
        `Syntax: OK (${ops} operations, ${frs} fragments).\nNo schema supplied, so field and type rules were not checked.\n`,
        "validation.txt",
        "text/plain",
        { errors: 0 },
      );
    const { schema } = await schemaFrom(sdl);
    let fields = 0;
    g.visit(doc, {
      Field() {
        fields++;
      },
    });
    if (fields > 50_000) fail("TOO_LARGE", ["The document has more than 50000 fields.", "ឯកសារមានវាលលើស 50000។"]);
    const rules = fields > 1500 ? g.specifiedRules.filter((r) => r.name !== "OverlappingFieldsCanBeMergedRule") : g.specifiedRules;
    const errs = g.validate(schema, doc, rules);
    const lines = errs
      .slice(0, 100)
      .map((e) => `- ${e.message}${e.locations?.[0] ? ` (line ${e.locations[0].line}, column ${e.locations[0].column})` : ""}`);
    return out(
      `Syntax: OK (${ops} operations, ${frs} fragments)\nSchema validation: ${errs.length ? `${errs.length} error(s)` : "OK"}${fields > 1500 ? "\nNote: OverlappingFieldsCanBeMerged skipped (very large document)." : ""}\n${lines.join("\n")}\n`,
      "validation.txt",
      "text/plain",
      { errors: errs.length },
    );
  }),
});

/* ---------------------------------------------------------------- variables */

const variableGenerator = defineTool({
  nameKh: "ឧបករណ៍បង្កើត GraphQL Variable",
  desc: [
    "Reads the variable definitions of an operation and produces a JSON variables object whose values match the declared types: scalars, enums, lists, non-null and nested input objects (with the schema), defaults honoured.",
    "អាននិយមន័យ variable នៃ operation ហើយបង្កើត object JSON variables ដែលតម្លៃត្រូវនឹងប្រភេទដែលបានប្រកាស៖ scalar, enum, list, non-null និង input object nested (ជាមួយ schema) គោរពតម្លៃលំនាំដើម។",
  ],
  use: ["Use it to get a ready variables JSON for testing an operation.", "ប្រើវាដើម្បីទទួលបាន JSON variables ដែលរួចរាល់សម្រាប់សាកល្បង operation។"],
  kind: "generator",
  options: [
    areaOpt("input", "mutation Create($input: NewPost!, $notify: Boolean = true, $tags: [String!]) { createPost(input: $input) { id } }", [
      "The operation whose variables to generate.",
      "operation ដែលត្រូវបង្កើត variable។",
    ]),
    SCHEMA_OPT(),
    OPNAME_OPT,
    boolOpt("includeOptional", false, [
      "Also fill optional input fields and variables with defaults.",
      "បំពេញវាល input និង variable ស្រេចចិត្តដែលមានតម្លៃលំនាំដើមផងដែរ។",
    ]),
    boolOpt("useDefaults", true, ["Use the default values written in the document.", "ប្រើតម្លៃលំនាំដើមដែលសរសេរក្នុងឯកសារ។"]),
    numOpt("seed", 1, 0, 1_000_000),
  ],
  samples: [
    {
      input: "mutation Create($input: NewPost!, $notify: Boolean = true, $tags: [String!]) { createPost(input: $input) { id } }",
      options: { schema: SAMPLE_SDL },
    },
    {
      input: "query Q($id: ID!, $first: Int!, $role: Role, $text: String!) { user(id: $id) { id } }",
      options: { schema: SAMPLE_SDL, includeOptional: true, seed: 4 },
    },
  ],
  limits: [
    "Without a schema only built-in scalars are known; custom types become null with a warning.",
    "ដោយគ្មាន schema ស្គាល់តែ scalar ដែលមានស្រាប់ ប្រភេទផ្ទាល់ខ្លួនក្លាយជា null ជាមួយការព្រមាន។",
  ],
  related: ["graphql-variable-validator", "graphql-query-builder"],
  ui: { inputLanguage: "code", outputLanguage: "json" },
  run: fromBoth(async (text, o) => {
    const { g, doc } = await parseDoc(text);
    const op = pickOperation(g, doc, (o.str("operationName", "") ?? "").trim() || null);
    const sdl = (o.str("schema", "") ?? "").trim();
    const schema = sdl ? (await schemaFrom(sdl)).schema : undefined;
    const r = sampleVariables(g, op, schema, o.int("seed", 1), o.bool("includeOptional", false), o.bool("useDefaults", true));
    return out(
      `${JSON.stringify(r.vars, null, 2)}\n${r.warnings.length ? "\n# Warnings\n" + r.warnings.map((w) => "- " + w).join("\n") + "\n" : ""}`,
      "variables.json",
      "application/json",
      { variables: Object.keys(r.vars).length },
    );
  }),
});

const variableValidator = defineTool({
  nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ GraphQL Variable",
  desc: [
    "Checks a variables JSON against the variable definitions of an operation using graphql-js input coercion: missing required variables, wrong scalar types, invalid enum values, unknown input fields and bad list shapes, each with its path.",
    "ពិនិត្យ JSON variables ធៀបនឹងនិយមន័យ variable នៃ operation ដោយ input coercion របស់ graphql-js៖ variable ចាំបាច់ដែលខ្វះ ប្រភេទ scalar ខុស តម្លៃ enum មិនត្រឹមត្រូវ វាល input មិនស្គាល់ និងរូបរាង list ខុស ជាមួយផ្លូវនីមួយៗ។",
  ],
  use: [
    'Use it when a server answers "Variable $x got invalid value" and you want to know exactly why.',
    'ប្រើវានៅពេលម៉ាស៊ីនមេឆ្លើយ "Variable $x got invalid value" ហើយអ្នកចង់ដឹងមូលហេតុពិតប្រាកដ។',
  ],
  kind: "validator",
  options: [
    areaOpt("input", "mutation Create($input: NewPost!, $notify: Boolean) { createPost(input: $input) { id } }", [
      "The operation with its variable definitions.",
      "operation ជាមួយនិយមន័យ variable។",
    ]),
    areaOpt("variables", '{"input": {"title": "Hi", "authorId": "1"}}', ["The variables JSON to check.", "JSON variables ដែលត្រូវពិនិត្យ។"]),
    SCHEMA_OPT(),
    OPNAME_OPT,
  ],
  samples: [
    {
      input: "mutation Create($input: NewPost!, $notify: Boolean) { createPost(input: $input) { id } }",
      options: { schema: SAMPLE_SDL, variables: '{"input": {"title": "Hi", "authorId": "1"}}' },
    },
    {
      input: "query Q($id: ID!, $first: Int, $role: Role) { user(id: $id) { id } }",
      options: { schema: SAMPLE_SDL, variables: '{"first": "ten", "role": "BOSS", "extra": 1}' },
    },
  ],
  limits: [
    "Without a schema only built-in scalar types can be checked; others are skipped with a note.",
    "ដោយគ្មាន schema ពិនិត្យបានតែប្រភេទ scalar ដែលមានស្រាប់ ផ្សេងទៀតត្រូវរំលងជាមួយកំណត់ចំណាំ។",
  ],
  related: ["graphql-variable-generator", "graphql-query-validator"],
  ui: { inputLanguage: "code", outputLanguage: "text" },
  run: fromBoth(async (text, o) => {
    const { g, doc } = await parseDoc(text);
    const op = pickOperation(g, doc, (o.str("operationName", "") ?? "").trim() || null);
    const vars = parseVars(o.str("variables", "")) ?? {};
    const sdl = (o.str("schema", "") ?? "").trim();
    const schema = sdl ? (await schemaFrom(sdl)).schema : g.buildSchema("type Query { _: Int }");
    const problems: string[] = [];
    const skipped: string[] = [];
    const defs = op.variableDefinitions ?? [];
    for (const d of defs) {
      const name = d.variable.name.value;
      const type = g.typeFromAST(schema, d.type as never) as never as import("graphql").GraphQLInputType | undefined;
      if (!type || !g.isInputType(type)) {
        skipped.push(`$${name}: type ${namedOf(g, d.type)} unknown without the schema (skipped)`);
        continue;
      }
      const has = Object.prototype.hasOwnProperty.call(vars, name);
      if (!has) {
        if (d.type.kind === g.Kind.NON_NULL_TYPE && !d.defaultValue)
          problems.push(`$${name}: required (${typeToString(g, d.type)}) but not provided`);
        continue;
      }
      if (vars[name] === null && d.type.kind === g.Kind.NON_NULL_TYPE) {
        problems.push(`$${name}: ${typeToString(g, d.type)} must not be null`);
        continue;
      }
      g.validateInputValue(vars[name], type, (err, path) =>
        problems.push(`$${name}${path && path.length ? "." + path.join(".") : ""}: ${err.message}`),
      );
    }
    const declared = new Set(defs.map((d) => d.variable.name.value));
    for (const k of Object.keys(vars)) if (!declared.has(k)) problems.push(`"${k}" is provided but the operation does not declare $${k}`);
    return out(
      `${problems.length ? `INVALID: ${problems.length} problem(s)\n${problems.map((p) => "- " + p).join("\n")}` : "VALID: the variables match the operation."}\n${skipped.length ? "\nSkipped:\n" + skipped.map((s) => "- " + s).join("\n") + "\n" : ""}`,
      "variables-check.txt",
      "text/plain",
      { problems: problems.length },
    );
  }),
});

/* ---------------------------------------------------------------- fragments, directives, introspection */

const fragmentGenerator = defineTool({
  nameKh: "ឧបករណ៍បង្កើត GraphQL Fragment",
  desc: [
    "Generates reusable fragments from a schema for one type or all object types: scalar fields, nested objects to a chosen depth, inline fragments for interfaces and unions, skipping fields that need required arguments.",
    "បង្កើត fragment ប្រើឡើងវិញពី schema សម្រាប់ប្រភេទមួយ ឬប្រភេទ object ទាំងអស់៖ វាល scalar object nested ដល់ជម្រៅដែលបានជ្រើស inline fragment សម្រាប់ interface និង union ដោយរំលងវាលដែលត្រូវការអាគុយម៉ង់ចាំបាច់។",
  ],
  use: ["Use it to bootstrap fragments for client components.", "ប្រើវាដើម្បីចាប់ផ្តើម fragment សម្រាប់ component ផ្នែក client។"],
  kind: "generator",
  options: [
    areaOpt("input", SAMPLE_SDL, ["The GraphQL schema (SDL).", "schema GraphQL (SDL)។"]),
    textOpt("type", "User", [
      "Type name to build a fragment for (empty = every object type).",
      "ឈ្មោះប្រភេទដែលត្រូវបង្កើត fragment (ទទេ = គ្រប់ប្រភេទ object)។",
    ]),
    textOpt("name", "", ["Fragment name (default <Type>Fields).", "ឈ្មោះ fragment (លំនាំដើម <Type>Fields)។"]),
    numOpt("depth", 1, 1, 4, ["1 = scalars only; 2+ include nested objects.", "1 = scalar តែប៉ុណ្ណោះ 2+ រួមទាំង object nested។"]),
    boolOpt("typename", false, ["Include __typename.", "រួមបញ្ចូល __typename។"]),
  ],
  samples: [
    { input: SAMPLE_SDL, options: { type: "User" } },
    { input: SAMPLE_SDL, options: { type: "SearchResult", depth: 2, typename: true, name: "SearchHit" } },
  ],
  related: ["graphql-query-builder", "graphql-directive-inspector"],
  ui: { inputLanguage: "code", outputLanguage: "code" },
  run: fromBoth(async (text, o) => {
    const { g, schema } = await schemaFrom(text);
    const want = (o.str("type", "") ?? "").trim();
    const depth = o.int("depth", 1, 1, 4);
    const tn = o.bool("typename", false);
    const hasReq = (args: readonly import("graphql").GraphQLArgument[]) => args.some((a) => g.isNonNullType(a.type) && !hasDefault(a));
    const body = (t: import("graphql").GraphQLNamedType, d: number, seen: Set<string>): string => {
      if (g.isUnionType(t))
        return `{ __typename ${t
          .getTypes()
          .map((m) => `... on ${m.name} ${body(m, d, seen)}`)
          .join(" ")} }`;
      if (!g.isObjectType(t) && !g.isInterfaceType(t)) return "";
      const parts: string[] = tn ? ["__typename"] : [];
      for (const f of Object.values(t.getFields())) {
        if (hasReq(f.args)) continue;
        const n = g.getNamedType(f.type);
        if (g.isScalarType(n) || g.isEnumType(n)) parts.push(f.name);
        else if (d > 1 && !seen.has(n.name)) {
          const b = body(n, d - 1, new Set([...seen, t.name]));
          if (b) parts.push(`${f.name} ${b}`);
        }
      }
      if (g.isInterfaceType(t))
        for (const impl of schema.getPossibleTypes(t)) parts.push(`... on ${impl.name} ${body(impl, d, new Set([...seen, t.name]))}`);
      if (!parts.length) parts.push("__typename");
      return `{ ${parts.join(" ")} }`;
    };
    let targets = Object.values(schema.getTypeMap())
      .filter((t) => !t.name.startsWith("__") && (g.isObjectType(t) || g.isInterfaceType(t) || g.isUnionType(t)))
      .filter((t) => !["Query", "Mutation", "Subscription"].includes(t.name));
    if (want) {
      const t = schema.getType(want);
      if (!t || !(g.isObjectType(t) || g.isInterfaceType(t) || g.isUnionType(t)))
        fail("NO_TYPE", ['No object, interface or union type named "{t}".', 'គ្មានប្រភេទ object, interface ឬ union ឈ្មោះ "{t}" ទេ។'], {
          t: want.slice(0, 40),
        });
      targets = [t];
    }
    const custom = (o.str("name", "") ?? "").trim();
    if (custom && !/^[_A-Za-z][_0-9A-Za-z]*$/.test(custom))
      fail("INVALID_INPUT", ["The fragment name is not a valid GraphQL name.", "ឈ្មោះ fragment មិនមែនជាឈ្មោះ GraphQL ត្រឹមត្រូវទេ។"]);
    const frags = targets
      .slice(0, 100)
      .map((t) => `fragment ${targets.length === 1 && custom ? custom : t.name + "Fields"} on ${t.name} ${body(t, depth, new Set())}`);
    const printed = frags.map((f) => g.print(g.parse(f))).join("\n\n");
    const first = targets[0];
    const fname = targets.length === 1 && custom ? custom : first.name + "Fields";
    return out(`${printed}\n\n# Usage\n# { ...${fname} }\n`, "fragments.graphql", "text/plain", { fragments: frags.length });
  }),
});

const DIR_LOC: Record<string, string> = {
  Field: "FIELD",
  FragmentSpread: "FRAGMENT_SPREAD",
  InlineFragment: "INLINE_FRAGMENT",
  FragmentDefinition: "FRAGMENT_DEFINITION",
  VariableDefinition: "VARIABLE_DEFINITION",
  SchemaDefinition: "SCHEMA",
  SchemaExtension: "SCHEMA",
  ScalarTypeDefinition: "SCALAR",
  ScalarTypeExtension: "SCALAR",
  ObjectTypeDefinition: "OBJECT",
  ObjectTypeExtension: "OBJECT",
  FieldDefinition: "FIELD_DEFINITION",
  InterfaceTypeDefinition: "INTERFACE",
  InterfaceTypeExtension: "INTERFACE",
  UnionTypeDefinition: "UNION",
  UnionTypeExtension: "UNION",
  EnumTypeDefinition: "ENUM",
  EnumTypeExtension: "ENUM",
  EnumValueDefinition: "ENUM_VALUE",
  InputObjectTypeDefinition: "INPUT_OBJECT",
  InputObjectTypeExtension: "INPUT_OBJECT",
};
const directiveInspector = defineTool({
  nameKh: "ឧបករណ៍ត្រួតពិនិត្យ GraphQL Directive",
  desc: [
    "Lists the directives declared in a document and every place they are used, and flags unknown directives, wrong locations and non-repeatable directives used twice, using the built-ins (@skip, @include, @deprecated, @specifiedBy, @oneOf) and your definitions.",
    "រាយ directive ដែលបានប្រកាសក្នុងឯកសារ និងគ្រប់កន្លែងដែលប្រើ ហើយសម្គាល់ directive មិនស្គាល់ ទីតាំងខុស និង directive មិនអាច repeat ដែលប្រើពីរដង ដោយប្រើ built-in (@skip, @include, @deprecated, @specifiedBy, @oneOf) និងនិយមន័យរបស់អ្នក។",
  ],
  use: [
    "Use it to audit custom directives (auth, cache, deprecation) in a schema or a query.",
    "ប្រើវាដើម្បីសវនកម្ម directive ផ្ទាល់ខ្លួន (auth, cache, deprecation) ក្នុង schema ឬ query។",
  ],
  kind: "analyzer",
  options: [
    areaOpt(
      "input",
      'directive @auth(role: String = "USER") on FIELD_DEFINITION | OBJECT\ndirective @cacheControl(maxAge: Int) repeatable on FIELD_DEFINITION\ntype Query {\n  me: String @auth(role: "ADMIN") @cacheControl(maxAge: 30)\n  old: String @deprecated(reason: "use me")\n}\n',
      ["A schema (SDL) or a query to inspect.", "schema (SDL) ឬ query ដែលត្រូវត្រួតពិនិត្យ។"],
    ),
    SCHEMA_OPT(),
  ],
  samples: [
    {
      input:
        'directive @auth(role: String = "USER") on FIELD_DEFINITION | OBJECT\ndirective @cacheControl(maxAge: Int) repeatable on FIELD_DEFINITION\ntype Query {\n  me: String @auth(role: "ADMIN") @cacheControl(maxAge: 30)\n  old: String @deprecated(reason: "use me")\n}\n',
    },
    {
      input:
        "query Q($a: Boolean!) { user(id: 1) @include(if: $a) @skip(if: false) @live { id @auth } ...F @defer }\nfragment F on User @include(if: true) { name }",
    },
  ],
  related: ["graphql-schema-validator", "graphql-query-validator"],
  ui: { inputLanguage: "code", outputLanguage: "text" },
  run: fromBoth(async (text, o) => {
    const { g, doc } = await parseDoc(text);
    const known = new Map<string, { locs: string[]; repeatable: boolean; args: string[] }>();
    for (const d of g.specifiedDirectives)
      known.set(d.name, {
        locs: [...d.locations],
        repeatable: d.isRepeatable ?? false,
        args: d.args.map((a) => `${a.name}: ${String(a.type)}`),
      });
    const declared: string[] = [];
    for (const def of doc.definitions) {
      if (def.kind !== g.Kind.DIRECTIVE_DEFINITION) continue;
      known.set(def.name.value, {
        locs: def.locations.map((l) => l.value),
        repeatable: def.repeatable,
        args: (def.arguments ?? []).map((a) => `${a.name.value}: ${g.print(a.type)}`),
      });
      declared.push(
        `@${def.name.value}(${(def.arguments ?? []).map((a) => `${a.name.value}: ${g.print(a.type)}`).join(", ")}) on ${def.locations.map((l) => l.value).join(" | ")}${def.repeatable ? " [repeatable]" : ""}`,
      );
    }
    const extraSdl = (o.str("schema", "") ?? "").trim();
    if (extraSdl)
      for (const d of (await schemaFrom(extraSdl)).schema.getDirectives())
        if (!known.has(d.name))
          known.set(d.name, {
            locs: [...d.locations],
            repeatable: d.isRepeatable ?? false,
            args: d.args.map((a) => `${a.name}: ${String(a.type)}`),
          });
    const uses: string[] = [];
    const problems: string[] = [];
    const count = new Map<string, number>();
    g.visit(doc, {
      enter(node, _k, _p, _path, ancestors) {
        const dirs = (node as { directives?: readonly import("graphql").DirectiveNode[] }).directives;
        if (!dirs || !dirs.length) return;
        let loc = DIR_LOC[node.kind];
        if (node.kind === g.Kind.OPERATION_DEFINITION) loc = node.operation.toUpperCase();
        if (node.kind === g.Kind.INPUT_VALUE_DEFINITION)
          loc = ancestors.some((a) => !Array.isArray(a) && (a as { kind: string }).kind === g.Kind.INPUT_OBJECT_TYPE_DEFINITION)
            ? "INPUT_FIELD_DEFINITION"
            : "ARGUMENT_DEFINITION";
        const seen = new Set<string>();
        const where = `${node.kind}${(node as { name?: { value: string } }).name ? " " + (node as { name: { value: string } }).name.value : ""}`;
        for (const d of dirs) {
          const n = d.name.value;
          count.set(n, (count.get(n) ?? 0) + 1);
          uses.push(`@${n} on ${where} [${loc ?? "?"}]`);
          const def = known.get(n);
          if (!def) problems.push(`@${n} on ${where}: unknown directive (declare it with \`directive @${n} on ${loc ?? "FIELD"}\`)`);
          else {
            if (loc && !def.locs.includes(loc)) problems.push(`@${n} on ${where}: not allowed at ${loc}; allowed: ${def.locs.join(", ")}`);
            if (seen.has(n) && !def.repeatable) problems.push(`@${n} on ${where}: used twice but not repeatable`);
          }
          seen.add(n);
        }
      },
    });
    const unusedDeclared = declared.length
      ? [...known.keys()].filter((k) => !g.specifiedDirectives.some((d) => d.name === k) && !count.has(k))
      : [];
    return out(
      `# Declared directives\n${declared.join("\n") || "(none in this document)"}\n\n# Built-in\n${g.specifiedDirectives.map((d) => `@${d.name} on ${d.locations.join(" | ")}${d.isRepeatable ? " [repeatable]" : ""}`).join("\n")}\n\n# Usages (${uses.length})\n${uses.slice(0, 200).join("\n") || "(none)"}\n\n# Problems (${problems.length})\n${problems.join("\n") || "none"}${unusedDeclared.length ? `\n\n# Declared but unused\n${unusedDeclared.map((d) => "@" + d).join(", ")}` : ""}\n`,
      "directives.txt",
      "text/plain",
      { usages: uses.length, problems: problems.length },
    );
  }),
});

const introspectionGenerator = defineTool({
  nameKh: "ឧបករណ៍បង្កើត GraphQL Introspection Query",
  desc: [
    "Generates the standard introspection query from graphql-js with the options your server supports (descriptions, specifiedByURL, repeatable directives, input value deprecation, oneOf) plus the JSON request body and a cURL command.",
    "បង្កើត introspection query ស្តង់ដារពី graphql-js ជាមួយជម្រើសដែលម៉ាស៊ីនមេរបស់អ្នកគាំទ្រ (descriptions, specifiedByURL, directive repeatable, input value deprecation, oneOf) ព្រមទាំង body សំណើ JSON និងពាក្យបញ្ជា cURL។",
  ],
  use: [
    "Use it to fetch a schema from an endpoint with a tool like cURL, then view it with the Introspection Viewer.",
    "ប្រើវាដើម្បីទាញ schema ពី endpoint ដោយឧបករណ៍ដូច cURL បន្ទាប់មកមើលជាមួយ Introspection Viewer។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", "", ["Not used (this tool has no text input).", "មិនប្រើ (ឧបករណ៍នេះមិនមានអត្ថបទបញ្ចូលទេ)។"]),
    URL_OPT,
    boolOpt("descriptions", true, ["Include descriptions.", "រួមបញ្ចូលការពិពណ៌នា។"]),
    boolOpt("specifiedByUrl", true, ["Include specifiedByURL of scalars.", "រួមបញ្ចូល specifiedByURL នៃ scalar។"]),
    boolOpt("directiveIsRepeatable", true, ["Ask whether directives are repeatable.", "សួរថា directive អាច repeat ឬអត់។"]),
    boolOpt("schemaDescription", true, ["Include the schema description.", "រួមបញ្ចូលការពិពណ៌នា schema។"]),
    boolOpt("inputValueDeprecation", false, [
      "Include deprecated input values (newer servers only).",
      "រួមបញ្ចូលតម្លៃ input ដែលលែងប្រើ (ម៉ាស៊ីនមេថ្មីប៉ុណ្ណោះ)។",
    ]),
    boolOpt("oneOf", false, ["Include isOneOf (newer servers only).", "រួមបញ្ចូល isOneOf (ម៉ាស៊ីនមេថ្មីប៉ុណ្ណោះ)។"]),
    boolOpt("compact", false, ["Minify the query.", "បង្រួម query។"]),
  ],
  samples: [
    { input: "", options: {} },
    {
      input: "",
      options: { url: "http://localhost:4000/graphql", descriptions: false, inputValueDeprecation: true, oneOf: true, compact: true },
    },
  ],
  related: ["graphql-introspection-viewer", "graphql-playground"],
  ui: { inputLanguage: "text", outputLanguage: "code" },
  run: fromForm2(async (o) => {
    const g = await loadGql();
    let q = g.getIntrospectionQuery({
      descriptions: o.bool("descriptions", true),
      specifiedByUrl: o.bool("specifiedByUrl", true),
      directiveIsRepeatable: o.bool("directiveIsRepeatable", true),
      schemaDescription: o.bool("schemaDescription", true),
      inputValueDeprecation: o.bool("inputValueDeprecation", false),
      oneOf: o.bool("oneOf", false),
    });
    if (o.bool("compact", false))
      q = g
        .print(g.parse(q))
        .replace(/\s+/g, " ")
        .replace(/ ?([{}(),:]) ?/g, "$1")
        .trim();
    const url = (o.str("url", "") ?? "").trim();
    parseHttpUrl(url);
    const spec = gqlSpec(url, q, undefined, "IntrospectionQuery", []);
    return out(
      `${q}\n\n# JSON request body\n${JSON.stringify({ query: q, operationName: "IntrospectionQuery" })}\n\n# cURL\n${toCurl(spec, { multiline: true })}\n\nSave the response as schema.json and open it in the GraphQL Introspection Viewer. Many production servers disable introspection.\n`,
      "introspection.graphql",
      "text/plain",
      { chars: q.length },
    );
  }),
});
function fromForm2(run: (o: import("../../shared/opts").Opts) => Promise<ReturnType<typeof out>>) {
  return fromBoth((_t, o) => run(o));
}

const introspectionViewer = defineTool({
  nameKh: "ឧបករណ៍មើល GraphQL Introspection",
  desc: [
    "Turns an introspection result (the JSON a server returns for the introspection query, with or without the data wrapper) into readable SDL using buildClientSchema and printSchema, and reports the type counts.",
    "បម្លែងលទ្ធផល introspection (JSON ដែលម៉ាស៊ីនមេត្រឡប់សម្រាប់ introspection query មានឬគ្មាន data wrapper) ទៅជា SDL ដែលអានបានដោយ buildClientSchema និង printSchema ហើយរាយការណ៍ចំនួនប្រភេទ។",
  ],
  use: [
    "Use it after fetching a schema with the introspection query to read or diff it.",
    "ប្រើវាបន្ទាប់ពីទាញ schema ដោយ introspection query ដើម្បីអាន ឬប្រៀបធៀប។",
  ],
  kind: "converter",
  options: [
    areaOpt(
      "input",
      '{"data":{"__schema":{"queryType":{"name":"Query"},"mutationType":null,"subscriptionType":null,"types":[{"kind":"OBJECT","name":"Query","fields":[{"name":"hello","args":[],"type":{"kind":"SCALAR","name":"String"},"isDeprecated":false}],"interfaces":[]},{"kind":"SCALAR","name":"String"},{"kind":"SCALAR","name":"Boolean"}],"directives":[]}}}',
      ["The introspection JSON.", "JSON introspection។"],
    ),
    boolOpt("sort", false, ["Sort types and fields alphabetically.", "តម្រៀបប្រភេទ និងវាលតាមអក្ខរក្រម។"]),
  ],
  samples: [
    {
      input:
        '{"data":{"__schema":{"queryType":{"name":"Query"},"mutationType":null,"subscriptionType":null,"types":[{"kind":"OBJECT","name":"Query","fields":[{"name":"hello","args":[],"type":{"kind":"SCALAR","name":"String"},"isDeprecated":false}],"interfaces":[]},{"kind":"SCALAR","name":"String"},{"kind":"SCALAR","name":"Boolean"}],"directives":[]}}}',
    },
    {
      input:
        '{"__schema":{"queryType":{"name":"Query"},"types":[{"kind":"OBJECT","name":"Query","fields":[{"name":"zeta","args":[],"type":{"kind":"SCALAR","name":"Int"},"isDeprecated":true,"deprecationReason":"gone"},{"name":"alpha","args":[],"type":{"kind":"SCALAR","name":"Int"},"isDeprecated":false}],"interfaces":[]},{"kind":"SCALAR","name":"Int"}],"directives":[]}}',
      options: { sort: true },
    },
  ],
  related: ["graphql-introspection-query-generator", "graphql-schema-viewer"],
  ui: { inputLanguage: "json", outputLanguage: "code" },
  run: fromBoth(async (text, o) => {
    checkText(text);
    const g = await loadGql();
    let j: unknown;
    try {
      j = JSON.parse(text);
    } catch (e) {
      return fail("INVALID_JSON", ["The input is not valid JSON: {detail}.", "ទិន្នន័យមិនមែនជា JSON ត្រឹមត្រូវទេ៖ {detail}។"], {
        detail: e instanceof Error ? e.message : String(e),
      });
    }
    const root = (j && typeof j === "object" ? j : {}) as Record<string, unknown>;
    const data = (root.data && typeof root.data === "object" ? root.data : root) as Record<string, unknown>;
    if (!data.__schema)
      fail("NO_SCHEMA", [
        "No __schema found. Paste the full JSON answer of the introspection query.",
        "រកមិនឃើញ __schema ទេ។ សូមបិទភ្ជាប់ចម្លើយ JSON ពេញនៃ introspection query។",
      ]);
    try {
      let schema = g.buildClientSchema(data as never);
      if (o.bool("sort", false)) schema = g.lexicographicSortSchema(schema);
      const sdl = g.printSchema(schema);
      const n = Object.keys(schema.getTypeMap()).filter((k) => !k.startsWith("__")).length;
      return out(sdl + "\n", "schema.graphql", "text/plain", { types: n, directives: schema.getDirectives().length });
    } catch (e) {
      return gqlFail(e);
    }
  }),
});

void GQL_LIMITS;
void fragmentsOf;
export const GRAPHQL_TOOLS: ApiToolMap = {
  "graphql-playground": playground,
  "graphql-request-tester": requestTester,
  "graphql-query-builder": queryBuilder,
  "graphql-mutation-builder": mutationBuilder,
  "graphql-subscription-tester": subscriptionTester,
  "graphql-query-formatter": formatter,
  "graphql-query-minifier": minifier,
  "graphql-query-validator": queryValidator,
  "graphql-variable-generator": variableGenerator,
  "graphql-variable-validator": variableValidator,
  "graphql-fragment-generator": fragmentGenerator,
  "graphql-directive-inspector": directiveInspector,
  "graphql-introspection-query-generator": introspectionGenerator,
  "graphql-introspection-viewer": introspectionViewer,
  ...GRAPHQL_TOOLS_2,
};
export type { Pair };
