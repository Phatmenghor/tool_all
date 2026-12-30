/* API Tools: helpers shared by the language templates (DTO planning, auth placeholders, indentation, file paths). */
import { fail } from "./spec";
import { clean, comment, dedupe, ident, type ApiEndpoint, type ApiField, type ApiModel, type GenCtx, type AuthStyle } from "./endpoints";

export interface DtoDef {
  name: string;
  fields: ApiField[];
  example: unknown;
}
export interface DtoPlan {
  defs: DtoDef[];
  req: Map<ApiEndpoint, DtoDef>;
  res: Map<ApiEndpoint, { dto: DtoDef; array: boolean }>;
}

const signature = (fields: ApiField[]): string => JSON.stringify(fields.map((f) => [f.name, f.type, f.itemType ?? "", f.required]));

/** One DTO per distinct field set of a request body / response; identical shapes share a type. */
export function planDtos(model: ApiModel): DtoPlan {
  const defs: DtoDef[] = [];
  const bySig = new Map<string, DtoDef>();
  const taken: string[] = [];
  const get = (ep: ApiEndpoint, fields: ApiField[], example: unknown, suffix: string): DtoDef => {
    const sig = signature(fields);
    const known = bySig.get(sig);
    if (known) return known;
    const [name] = dedupe([...taken, ident(ep.name, "pascal", "Operation") + suffix]).slice(-1);
    taken.push(name);
    const def: DtoDef = { name, fields, example: Array.isArray(example) ? example.find((x) => x && typeof x === "object") : example };
    bySig.set(sig, def);
    defs.push(def);
    return def;
  };
  const req = new Map<ApiEndpoint, DtoDef>();
  const res = new Map<ApiEndpoint, { dto: DtoDef; array: boolean }>();
  for (const ep of model.endpoints) {
    if (ep.body && ep.body.fields.length && ["POST", "PUT", "PATCH", "DELETE"].includes(ep.method))
      req.set(ep, get(ep, ep.body.fields, ep.body.example, "Request"));
    if (ep.response && ep.response.fields.length)
      res.set(ep, { dto: get(ep, ep.response.fields, ep.response.example, "Response"), array: Array.isArray(ep.response.example) });
  }
  return { defs, req, res };
}

export const AUTH_ENV = { token: "API_TOKEN", key: "API_KEY", user: "API_USER", pass: "API_PASSWORD" } as const;

/** What an auth style needs: the header or credentials source (never a real secret). */
export function authNote(auth: AuthStyle, header: string): string {
  switch (auth) {
    case "bearer":
      return `Authorization: Bearer <${AUTH_ENV.token}> (read from the ${AUTH_ENV.token} environment variable)`;
    case "api-key":
      return `${header}: <${AUTH_ENV.key}> (read from the ${AUTH_ENV.key} environment variable)`;
    case "basic":
      return `Authorization: Basic base64(<${AUTH_ENV.user}>:<${AUTH_ENV.pass}>) (read from the ${AUTH_ENV.user} and ${AUTH_ENV.pass} environment variables)`;
    default:
      return "no authentication";
  }
}

export const ind = (s: string, n: number): string =>
  s
    .split("\n")
    .map((l) => (l ? " ".repeat(n) + l : l))
    .join("\n");

/** One-line description of an endpoint for doc comments. */
export const opDoc = (e: ApiEndpoint): string => comment(`${e.method} ${e.path}${e.summary ? " - " + e.summary : ""}`);

export const pkgPath = (pkg: string): string => pkg.replace(/\./g, "/");

/** Full request path with the placeholders renamed to the sanitized identifiers, e.g. `/users/{id}`. */
export function identPath(e: ApiEndpoint): string {
  return e.parts.map((p) => ("lit" in p ? p.lit : `{${p.param.ident}}`)).join("");
}

/** Server generators mount literal route segments into router DSLs (Express, Nest, Flask, Laravel ...): only plain segments are accepted. */
export function strictRoutes(ctx: GenCtx): void {
  for (const e of ctx.model.endpoints) {
    for (const p of e.parts) {
      if ("lit" in p && !/^[A-Za-z0-9\-._~/]*$/.test(p.lit)) {
        fail(
          "INVALID_PATH",
          [
            "Server generators accept only letters, digits and - . _ ~ / in literal route segments: {path}.",
            "ឧបករណ៍បង្កើត server ទទួលតែអក្សរ ខ្ទង់ និង - . _ ~ / ក្នុងផ្នែកផ្លូវថេរ៖ {path}។",
          ],
          { path: clean(e.path).slice(0, 60) },
        );
      }
    }
  }
}
