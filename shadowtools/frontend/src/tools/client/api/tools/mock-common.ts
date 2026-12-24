/* Shared helpers of the mock and test-generation tool files. */
import type { Opts } from "../../shared/opts";
import { D, bo, nu, se, tx } from "../core/an-kit";
import { isObj, safeKey, type Locale } from "../core/mockdata";
import {
  mockDefFromEndpoints,
  reasonOf,
  toExpressServer,
  toMockServer,
  toNodeServer,
  toOpenApi,
  toPrism,
  toSpringServer,
  toWireMock,
  type MockDef,
  type MockRoute,
} from "../core/mockgen";
import { LIST_SAMPLE, OPENAPI_SAMPLE, parseEndpoints, serverUrlOf } from "../core/mockspec";
import { fail, type ApiOption } from "../core/spec";

export { LIST_SAMPLE, OPENAPI_SAMPLE };

export const seedOpt = (): ApiOption =>
  tx(
    "seed",
    "1",
    "Seed for reproducible output: the same seed always gives the same data.",
    "Seed សម្រាប់លទ្ធផលដដែលៗ៖ seed ដូចគ្នាផ្តល់ទិន្នន័យដូចគ្នា។",
  );
export const localeOpt = (): ApiOption =>
  se(
    "locale",
    ["en", "km"],
    "en",
    "Language of generated names and addresses (km = Khmer script).",
    "ភាសានៃឈ្មោះ និងអាសយដ្ឋានដែលបង្កើត (km = អក្សរខ្មែរ)។",
  );
export const delayOpt = (def = 0): ApiOption =>
  nu(
    "delayMs",
    def,
    0,
    60000,
    "Simulated response delay per route in milliseconds (never waited in the browser).",
    "ការពន្យារពេលឆ្លើយតបក្លែងធ្វើក្នុងមួយ route គិតជាមិល្លីវិនាទី (មិនរង់ចាំពិតក្នុងកម្មវិធីរុករកទេ)។",
  );
export const countOpt = (def: number, max = 1000): ApiOption =>
  nu("count", def, 1, max, "How many items to generate.", "ចំនួនធាតុដែលត្រូវបង្កើត។");
export const baseUrlOpt = (def: string): ApiOption =>
  tx("baseUrl", def, "Base URL placed in front of every path.", "URL មូលដ្ឋានដែលដាក់មុនគ្រប់ផ្លូវ។");
export const nameOpt = (def: string): ApiOption => tx("name", def, "Name of the mock API or suite.", "ឈ្មោះរបស់ mock API ឬសំណុំតេស្ត។");

export const locOf = (o: Opts): Locale => (o.choice("locale", ["en", "km"] as const, "en") === "km" ? "km" : "en");
export const seedOf = (o: Opts): string => (o.str("seed", "1", false, null, 100) ?? "1") || "1";

export const NOT_HOSTED: [string, string] = [
  "Generates mock definitions and server code and simulates behaviour deterministically in memory in this browser tab. It does not host a public mock server, send requests or open ports.",
  "បង្កើតនិយមន័យ mock និងកូដ server ហើយក្លែងធ្វើឥរិយាបថដោយកំណត់ក្នុងអង្គចងចាំនៃផ្ទាំងកម្មវិធីរុករកនេះ។ វាមិនរៀបចំ mock server សាធារណៈ មិនផ្ញើសំណើ ឬបើក port ទេ។",
];

export function routeFromJson(v: unknown): MockRoute {
  if (!isObj(v) || typeof v.method !== "string" || typeof v.path !== "string")
    return fail("BAD_MOCK_DEF", ['Each route needs a "method" and a "path".', 'route នីមួយៗត្រូវការ "method" និង "path"។']);
  const status = Number(v.status ?? 200);
  if (!Number.isInteger(status) || status < 100 || status > 599)
    return fail("BAD_MOCK_DEF", ["Route status must be an integer between 100 and 599.", "ស្ថានភាព route ត្រូវជាចំនួនគត់ចន្លោះ 100 ដល់ 599។"]);
  const headers: Record<string, string> = {};
  if (isObj(v.headers))
    for (const [k, x] of Object.entries(v.headers))
      if (safeKey(k) && /^[A-Za-z0-9-]+$/.test(k) && !/[\r\n]/.test(String(x))) headers[k] = String(x);
  return {
    method: v.method.toUpperCase(),
    path: v.path.startsWith("/") ? v.path : "/" + v.path,
    status,
    contentType: typeof v.contentType === "string" ? v.contentType : status === 204 ? "" : "application/json",
    headers,
    ...(v.body !== undefined ? { body: v.body } : {}),
    ...(typeof v.delayMs === "number" ? { delayMs: Math.min(600000, Math.max(0, v.delayMs)) } : {}),
    ...(v.auth === true ? { auth: true } : {}),
    ...(typeof v.summary === "string" ? { summary: v.summary } : {}),
    ...(typeof v.samplePath === "string" ? { samplePath: v.samplePath } : {}),
  };
}

/** Reads a mock definition JSON (`{ routes: [...] }`), an OpenAPI document or an endpoint list. */
export function defFromInput(
  text: string,
  seed: string,
  locale: Locale,
  delayMs: number,
  name = "mock-api",
  opts: { requireOpenApi?: boolean } = {},
): MockDef {
  const t = text.trim();
  if (t.startsWith("{")) {
    try {
      const j: unknown = JSON.parse(t);
      if (isObj(j) && Array.isArray(j.routes)) {
        if (opts.requireOpenApi)
          return fail("NOT_OPENAPI", [
            "This tool needs an OpenAPI or Swagger document, not a mock definition.",
            "ឧបករណ៍នេះត្រូវការឯកសារ OpenAPI ឬ Swagger មិនមែននិយមន័យ mock ទេ។",
          ]);
        return {
          name: typeof j.name === "string" ? j.name : name,
          basePath: typeof j.basePath === "string" ? j.basePath : "",
          routes: j.routes.slice(0, 300).map(routeFromJson),
        };
      }
    } catch {
      /* fall through to the endpoint parser for its error message */
    }
  }
  if (opts.requireOpenApi && !/^[{[]/.test(t) && !/^(openapi|swagger)\s*:/m.test(t))
    return fail("NOT_OPENAPI", [
      "This tool needs an OpenAPI or Swagger document (JSON or YAML), not an endpoint list.",
      "ឧបករណ៍នេះត្រូវការឯកសារ OpenAPI ឬ Swagger (JSON ឬ YAML) មិនមែនបញ្ជី endpoint ទេ។",
    ]);
  const eps = parseEndpoints(t);
  const def = mockDefFromEndpoints(eps, seed, { locale, delayMs, name });
  if (opts.requireOpenApi) {
    try {
      const base = new URL(serverUrlOf(t, "http://localhost")).pathname.replace(/\/$/, "");
      def.basePath = base === "/" ? "" : base;
    } catch {
      /* relative server url */
      const raw = serverUrlOf(t, "");
      def.basePath = raw.startsWith("/") ? raw.replace(/\/$/, "") : "";
    }
  }
  return def;
}

export const rawResponse = (status: number, headers: Record<string, string>, body: string): string =>
  [`HTTP/1.1 ${status} ${reasonOf(status)}`.trimEnd(), ...Object.entries(headers).map(([k, v]) => `${k}: ${v}`), "", body]
    .join("\n")
    .trimEnd() + "\n";

/** Header block `Name: value` lines to a record; CR/LF injection and invalid names are rejected. */
export function parseHeaderLines(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\n/)) {
    const line = raw.replace(/\r$/, "").trim();
    if (!line) continue;
    const i = line.indexOf(":");
    const name = i < 1 ? "" : line.slice(0, i).trim();
    if (!/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(name) || !safeKey(name))
      return fail("BAD_HEADER", ['"{l}" is not a valid header line (Name: value).', '"{l}" មិនមែនជាបន្ទាត់ header ត្រឹមត្រូវ (Name: value) ទេ។'], {
        l: line.slice(0, 60),
      });
    out[name] = line.slice(i + 1).trim();
  }
  return out;
}

export const flag = bo;
export { D };

export function serverCode(
  def: MockDef,
  target: "node" | "express" | "spring" | "wiremock" | "mockserver" | "prism" | "openapi",
  pkg: string,
): { text: string; file: string } {
  switch (target) {
    case "node":
      return { text: toNodeServer(def), file: "mock-server.js" };
    case "express":
      return { text: toExpressServer(def), file: "mock-server-express.js" };
    case "spring":
      return { text: toSpringServer(def, pkg), file: "MockController.java" };
    case "wiremock":
      return { text: toWireMock(def), file: "wiremock-mappings.json" };
    case "mockserver":
      return { text: toMockServer(def), file: "mockserver-expectations.json" };
    case "prism":
      return { text: toPrism(def), file: "prism-mock.txt" };
    default:
      return { text: toOpenApi(def, def.name), file: "openapi.json" };
  }
}
