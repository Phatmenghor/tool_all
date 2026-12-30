/* JSON-RPC 2.0 request building and response validation (spec: https://www.jsonrpc.org/specification). */
import { fail, type Pair } from "./spec";

export const JSONRPC_ERRORS: { code: string; message: string; meaning: Pair }[] = [
  { code: "-32700", message: "Parse error", meaning: ["Invalid JSON was received by the server.", "ម៉ាស៊ីនមេទទួលបាន JSON មិនត្រឹមត្រូវ។"] },
  {
    code: "-32600",
    message: "Invalid Request",
    meaning: ["The JSON sent is not a valid Request object.", "JSON ដែលផ្ញើមិនមែនជាវត្ថុ Request ត្រឹមត្រូវទេ។"],
  },
  {
    code: "-32601",
    message: "Method not found",
    meaning: ["The method does not exist or is not available.", "វិធីសាស្ត្រមិនមាន ឬមិនអាចប្រើបាន។"],
  },
  { code: "-32602", message: "Invalid params", meaning: ["Invalid method parameter(s).", "ប៉ារ៉ាម៉ែត្រវិធីសាស្ត្រមិនត្រឹមត្រូវ។"] },
  { code: "-32603", message: "Internal error", meaning: ["Internal JSON-RPC error.", "កំហុសខាងក្នុង JSON-RPC។"] },
  {
    code: "-32000 to -32099",
    message: "Server error",
    meaning: ["Reserved for implementation-defined server errors.", "បម្រុងទុកសម្រាប់កំហុសម៉ាស៊ីនមេដែលកំណត់ដោយការអនុវត្ត។"],
  },
];

export interface RpcCall {
  method: string;
  params?: unknown;
  /** undefined means "generate", null means a literal null id, false means a notification. */
  id?: string | number | null | false;
}

export type RpcRequestObject = { jsonrpc: "2.0"; method: string; params?: unknown; id?: string | number | null };

const BAD: Pair = ["{detail}", "{detail}"];

export function buildRequest(c: RpcCall, autoId: () => number): RpcRequestObject {
  if (typeof c.method !== "string" || !c.method.trim())
    fail("BAD_METHOD", ["The method must be a non-empty string.", "method ត្រូវជាអក្សរមិនទទេ។"]);
  if (c.method.startsWith("rpc."))
    fail("RESERVED_METHOD", [
      "Method names starting with rpc. are reserved by the JSON-RPC 2.0 specification.",
      "ឈ្មោះ method ដែលចាប់ផ្តើមដោយ rpc. ត្រូវបានបម្រុងទុកដោយ JSON-RPC 2.0។",
    ]);
  if (c.params !== undefined && (c.params === null || typeof c.params !== "object"))
    fail("BAD_PARAMS", [
      "params must be an array (by position) or an object (by name), never a bare value.",
      "params ត្រូវជា array (តាមទីតាំង) ឬ object (តាមឈ្មោះ) មិនមែនតម្លៃទទេទេ។",
    ]);
  const req: RpcRequestObject = { jsonrpc: "2.0", method: c.method };
  if (c.params !== undefined) req.params = c.params;
  if (c.id === false) return req;
  const id = c.id === undefined ? autoId() : c.id;
  if (typeof id === "number" && !Number.isInteger(id))
    fail("BAD_ID", ["A numeric id should not contain fractional parts.", "id ជាលេខមិនគួរមានផ្នែកទសភាគទេ។"]);
  if (id !== null && typeof id !== "number" && typeof id !== "string")
    fail("BAD_ID", ["id must be a string, a number or null.", "id ត្រូវជាអក្សរ លេខ ឬ null។"]);
  req.id = id;
  return req;
}

/** Warnings about the ids of a set of requests. */
export function idWarnings(reqs: RpcRequestObject[]): string[] {
  const w: string[] = [];
  const seen = new Set<string>();
  for (const r of reqs) {
    if (r.id === null) w.push("id null is allowed but discouraged: responses to errors also use null.");
    if (r.id !== undefined) {
      const k = JSON.stringify(r.id);
      if (seen.has(k)) w.push(`Duplicate id ${k} in a batch: responses cannot be matched.`);
      seen.add(k);
    }
  }
  return w;
}

export interface RpcFinding {
  level: "error" | "warning" | "info";
  message: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Validates a response text (single or batch) against the requests that produced it. */
export function validateResponses(
  requests: RpcRequestObject[],
  batch: boolean,
  text: string,
): { findings: RpcFinding[]; responses: unknown } {
  const findings: RpcFinding[] = [];
  const add = (level: RpcFinding["level"], message: string) => findings.push({ level, message });
  const expected = requests.filter((r) => r.id !== undefined);
  if (!text.trim()) {
    if (expected.length) add("error", "Empty response but the request had ids: a response is required for every non-notification.");
    else add("info", "Empty response is correct: all requests were notifications.");
    return { findings, responses: null };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    add("error", `The response is not valid JSON: ${e instanceof Error ? e.message : String(e)}`);
    return { findings, responses: null };
  }
  const list = Array.isArray(parsed) ? parsed : [parsed];
  if (batch && !Array.isArray(parsed) && !(isObj(parsed) && isObj(parsed.error)))
    add("warning", "A batch request was sent but the response is not an array.");
  if (!batch && Array.isArray(parsed)) add("warning", "A single request was sent but the response is an array.");
  if (Array.isArray(parsed) && !parsed.length) add("error", "An empty array is not a valid response.");
  const matched = new Set<string>();
  for (const [i, r] of list.entries()) {
    const at = list.length > 1 ? `[${i}] ` : "";
    if (!isObj(r)) {
      add("error", `${at}A response must be an object.`);
      continue;
    }
    if (r.jsonrpc !== "2.0") add("error", `${at}jsonrpc must be exactly "2.0".`);
    const hasResult = "result" in r;
    const hasError = "error" in r;
    if (hasResult === hasError) add("error", `${at}A response must contain exactly one of result and error.`);
    if (!("id" in r)) add("error", `${at}The id member is required (null when the request id could not be read).`);
    if (hasError) {
      const e = r.error;
      if (!isObj(e) || !Number.isInteger(e.code) || typeof e.message !== "string")
        add("error", `${at}error must be an object with an integer code and a string message.`);
      else {
        const code = e.code as number;
        const known = JSONRPC_ERRORS.find((x) => x.code === String(code));
        add(
          "info",
          `${at}error ${code}: ${known ? known.message : code >= -32099 && code <= -32000 ? "Server error (implementation-defined)" : code >= -32768 && code <= -32000 ? "reserved for the specification" : "application error"}.`,
        );
      }
    }
    if ("id" in r) {
      const k = JSON.stringify(r.id);
      if (r.id !== null && !requests.some((q) => JSON.stringify(q.id) === k))
        add("error", `${at}id ${k} matches no request that was sent.`);
      matched.add(k);
    }
  }
  for (const q of expected) if (!matched.has(JSON.stringify(q.id))) add("warning", `No response for request id ${JSON.stringify(q.id)}.`);
  if (!expected.length) add("warning", "All requests were notifications, so the server should not have answered at all.");
  if (!findings.some((f) => f.level === "error")) add("info", "The response is a valid JSON-RPC 2.0 response for this request.");
  return { findings, responses: parsed };
}

export function parseRequestsText(text: string): { requests: RpcRequestObject[]; batch: boolean } {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch (e) {
    return fail("INVALID_JSON", ["The request is not valid JSON: {detail}.", "សំណើមិនមែនជា JSON ត្រឹមត្រូវទេ៖ {detail}។"], {
      detail: e instanceof Error ? e.message : String(e),
    });
  }
  const batch = Array.isArray(v);
  const list: unknown[] = batch ? (v as unknown[]) : [v];
  if (!list.length) fail("EMPTY_BATCH", ["An empty batch is invalid (error -32600).", "batch ទទេមិនត្រឹមត្រូវទេ (កំហុស -32600)។"]);
  if (list.length > 100) fail("BATCH_TOO_LARGE", ["A batch may hold at most 100 requests here.", "batch អាចមានសំណើអតិបរមា 100 នៅទីនេះ។"]);
  const requests = list.map((c) => {
    if (!isObj(c) || c.jsonrpc !== "2.0" || typeof c.method !== "string")
      return fail("BAD_REQUEST", BAD, { detail: 'Each request needs "jsonrpc":"2.0" and a string "method".' });
    return c as RpcRequestObject;
  });
  return { requests, batch };
}
