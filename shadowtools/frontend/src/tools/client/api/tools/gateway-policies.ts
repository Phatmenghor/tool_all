/* API Tools, gateway group part 2: cross-cutting gateway policy generators
 * (header transforms, path rewrite, routing rules, load balancing, caching, rate limits, auth, timeouts, retries, CORS, logging, health checks). */
import { defineTool, fail, fromForm, splitList, type ApiToolMap } from "../core/spec";
import {
  A,
  B,
  GATEWAY_PLATFORMS,
  GW_LIMIT,
  GW_PLATFORM_OPT,
  N,
  S,
  T,
  addNginxServer,
  gatewayOut,
  gwHost,
  gwIdent,
  gwMethods,
  gwOrigins,
  gwPath,
  ngxQuote,
  parseHeaderNames,
  parseHeaderSpecs,
  parseStatusCodes,
  parseTargets,
  renderNginxHttp,
  yml,
} from "../core/gateway";

const HEADER_NAME_ONLY = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]{1,80}$/;

function buildHeaderTransform(dir: "request" | "response") {
  const isReq = dir === "request";
  const defAdd = isReq
    ? "X-Gateway-Service: orders\nX-Forwarded-Region: ap-southeast-1"
    : "X-Content-Type-Options: nosniff\nX-Frame-Options: DENY";
  const defRem = isReq ? "X-Internal-Debug, X-Client-Spoof" : "Server, X-Powered-By";
  return defineTool({
    nameKh: isReq ? "កម្មវិធីបង្កើតការបំប្លែង Request Header API" : "កម្មវិធីបង្កើតការបំប្លែង Response Header API",
    desc: isReq
      ? [
          "Generates API gateway configuration to add, set or strip HTTP request headers before forwarding to the upstream for Kong, APISIX, Traefik, Envoy, Nginx or Spring Cloud Gateway.",
          "បង្កើតការកំណត់ API gateway ដើម្បីបន្ថែម កំណត់ ឬលុប request header HTTP មុនបញ្ជូនទៅ upstream សម្រាប់ Kong, APISIX, Traefik, Envoy, Nginx ឬ Spring Cloud Gateway។",
        ]
      : [
          "Generates API gateway configuration to add, override or remove HTTP response headers returned to clients for Kong, APISIX, Traefik, Envoy, Nginx or Spring Cloud Gateway.",
          "បង្កើតការកំណត់ API gateway ដើម្បីបន្ថែម កែប្រែ ឬលុប response header HTTP ដែលត្រឡប់ទៅ client សម្រាប់ Kong, APISIX, Traefik, Envoy, Nginx ឬ Spring Cloud Gateway។",
        ],
    use: isReq
      ? [
          "Inject tenant/correlation headers and strip untrusted client headers at the API edge.",
          "បញ្ចូល header tenant/correlation និងលុប header client ដែលមិនទុកចិត្តនៅ API edge ។",
        ]
      : [
          "Add security headers and strip server-fingerprinting headers consistently across every API response.",
          "បន្ថែម security header និងលុប header បង្ហាញព័ត៌មានម៉ាស៊ីនមេឱ្យស៊ីសង្វាក់លើគ្រប់ការឆ្លើយតប API ។",
        ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      GW_PLATFORM_OPT,
      A("setHeaders", defAdd, "Headers to set, one `Name: value` per line.", "ក្បាលដែលត្រូវកំណត់ មួយបន្ទាត់ក្នុងមួយ `Name: value`។"),
      T("removeHeaders", defRem, "Header names to remove, comma separated.", "ឈ្មោះក្បាលដែលត្រូវលុប បំបែកដោយក្បៀស។"),
    ],
    samples: [{ options: { gateway: "kong" } }, { options: { gateway: "nginx", setHeaders: defAdd, removeHeaders: defRem } }],
    limits: GW_LIMIT,
    related: [
      isReq ? "api-response-header-transformation-generator" : "api-request-header-transformation-generator",
      "api-gateway-route-generator",
      "api-security-header-checker",
    ],
    run: fromForm((o) => {
      const gw = o.choice("gateway", GATEWAY_PLATFORMS, "kong");
      const setList = parseHeaderSpecs(o.str("setHeaders", defAdd) ?? "");
      const remList = parseHeaderNames(o.str("removeHeaders", defRem) ?? "");
      if (!setList.length && !remList.length)
        fail("EMPTY_TRANSFORM", ["Specify at least one header to set or remove.", "សូមបញ្ជាក់ក្បាលយ៉ាងតិចមួយដើម្បីកំណត់ ឬលុប។"]);
      let body: string;
      if (gw === "kong") {
        body = yml({
          plugins: [
            {
              name: isReq ? "request-transformer" : "response-transformer",
              config: {
                ...(setList.length
                  ? {
                      replace: { headers: setList.map((h) => `${h.name}:${h.value}`) },
                      add: { headers: setList.map((h) => `${h.name}:${h.value}`) },
                    }
                  : {}),
                ...(remList.length ? { remove: { headers: remList } } : {}),
              },
            },
          ],
        });
      } else if (gw === "apisix") {
        const pluginName = isReq ? "proxy-rewrite" : "response-rewrite";
        const setObj: Record<string, string> = {};
        for (const h of setList) setObj[h.name] = h.value;
        body = yml({
          plugins: {
            [pluginName]: { headers: { ...(setList.length ? { set: setObj } : {}), ...(remList.length ? { remove: remList } : {}) } },
          },
        });
      } else if (gw === "traefik") {
        const map: Record<string, string> = {};
        for (const h of setList) map[h.name] = h.value;
        for (const n of remList) map[n] = "";
        body = yml({
          http: { middlewares: { [`${dir}-headers`]: { headers: { [isReq ? "customRequestHeaders" : "customResponseHeaders"]: map } } } },
        });
      } else if (gw === "envoy") {
        body = yml({
          route: {
            [isReq ? "request_headers_to_add" : "response_headers_to_add"]: setList.map((h) => ({
              header: { key: h.name, value: h.value },
              append_action: "OVERWRITE_IF_EXISTS_OR_ADD",
            })),
            [isReq ? "request_headers_to_remove" : "response_headers_to_remove"]: remList,
          },
        });
      } else if (gw === "spring-cloud-gateway") {
        const filters = [
          ...setList.map((h) => `${isReq ? "SetRequestHeader" : "SetResponseHeader"}=${h.name}, ${h.value}`),
          ...remList.map((n) => `${isReq ? "RemoveRequestHeader" : "RemoveResponseHeader"}=${n}`),
        ];
        body = yml({ spring: { cloud: { gateway: { defaultFilters: filters } } } });
      } else {
        body = renderNginxHttp((http) => {
          addNginxServer(http, "api.example.com", true, (srv) => {
            srv.sub("location", ["/v1/"], "l", (loc) => {
              if (isReq) {
                for (const h of setList) loc.d("proxy_set_header", h.name, ngxQuote(h.value));
                for (const n of remList) loc.d("proxy_set_header", n, '""');
              } else {
                for (const h of setList) loc.d("add_header", h.name, ngxQuote(h.value), "always");
                for (const n of remList) loc.d("proxy_hide_header", n);
              }
              loc.d("proxy_pass", "http://api_backend");
            });
          });
        });
      }
      return gatewayOut(gw, body, `${dir}-headers`, { set: setList.length, remove: remList.length });
    }),
  });
}

export const GATEWAY_POLICY_TOOLS: ApiToolMap = {
  "api-request-header-transformation-generator": buildHeaderTransform("request"),
  "api-response-header-transformation-generator": buildHeaderTransform("response"),

  "api-path-rewrite-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើតការសរសេរផ្លូវ API ឡើងវិញ",
    desc: [
      "Generates path prefix stripping or regex URL rewrite rules for Kong, APISIX, Traefik, Envoy, Nginx or Spring Cloud Gateway.",
      "បង្កើតច្បាប់កាត់បុព្វបទផ្លូវ ឬសរសេរ URL ឡើងវិញដោយ regex សម្រាប់ Kong, APISIX, Traefik, Envoy, Nginx ឬ Spring Cloud Gateway។",
    ],
    use: [
      "Map external versioned paths like `/api/v1/orders/*` to internal paths like `/orders/*` cleanly across gateways.",
      "បម្លែងផ្លូវកំណែខាងក្រៅដូចជា `/api/v1/orders/*` ទៅផ្លូវខាងក្នុងដូចជា `/orders/*` ឱ្យស្អាតតាម gateway ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      GW_PLATFORM_OPT,
      T("fromPath", "/api/v1/orders", "External incoming path prefix.", "បុព្វបទផ្លូវចូលខាងក្រៅ។"),
      T("toPath", "/orders", "Rewritten upstream path prefix.", "បុព្វបទផ្លូវ upstream ដែលបានសរសេរឡើងវិញ។"),
      B("preserveSuffix", true, "Append the remainder of the path after the prefix.", "ភ្ជាប់ផ្នែកដែលនៅសល់នៃផ្លូវបន្ទាប់ពីបុព្វបទ។"),
    ],
    samples: [
      { options: { gateway: "apisix" } },
      { options: { gateway: "nginx", fromPath: "/public/v2", toPath: "/internal", preserveSuffix: true } },
    ],
    limits: GW_LIMIT,
    related: ["api-gateway-route-generator", "api-routing-rule-generator", "rest-api-versioning-generator"],
    run: fromForm((o) => {
      const gw = o.choice("gateway", GATEWAY_PLATFORMS, "apisix");
      const from = gwPath(o, "fromPath", "/api/v1/orders").replace(/\/$/, "") || "/";
      const to = gwPath(o, "toPath", "/orders").replace(/\/$/, "") || "/";
      const keep = o.bool("preserveSuffix", true);
      const escFrom = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      let body: string;
      if (gw === "apisix") {
        body = yml({
          plugins: { "proxy-rewrite": keep ? { regex_uri: [`^${escFrom}/?(.*)`, `${to === "/" ? "" : to}/$1`] } : { uri: to } },
        });
      } else if (gw === "kong") {
        body = yml({
          services: [{ name: "rewritten-service", path: to, routes: [{ name: "rewritten-route", paths: [from], strip_path: true }] }],
        });
      } else if (gw === "traefik") {
        body = yml({
          http: {
            middlewares: {
              "api-rewrite": keep
                ? { replacePathRegex: { regex: `^${escFrom}/?(.*)`, replacement: `${to === "/" ? "" : to}/$1` } }
                : { replacePath: { path: to } },
            },
          },
        });
      } else if (gw === "envoy") {
        body = yml({
          route: keep
            ? { prefix_rewrite: to === "/" ? "/" : `${to}/` }
            : { regex_rewrite: { pattern: { regex: `^${escFrom}.*$` }, substitution: to } },
        });
      } else if (gw === "spring-cloud-gateway") {
        body = yml({
          filters: [keep ? `RewritePath=${escFrom}/?(?<segment>.*), ${to === "/" ? "" : to}/$\\{segment}` : `SetPath=${to}`],
        });
      } else {
        body = renderNginxHttp((http) => {
          addNginxServer(http, "api.example.com", true, (srv) => {
            srv.sub("location", [`${from}/`], "l", (loc) => {
              loc.d("rewrite", ngxQuote(`^${escFrom}/?(.*)$`), keep ? `${to === "/" ? "" : to}/$1` : to, "break");
              loc.d("proxy_pass", "http://api_backend");
            });
          });
        });
      }
      return gatewayOut(gw, body, "path-rewrite", { from, to });
    }),
  }),

  "api-routing-rule-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើតច្បាប់ Routing API",
    desc: [
      "Generates host, path, method, header and canary traffic-splitting routing rules for Kong, APISIX, Traefik, Envoy, Nginx or Spring Cloud Gateway.",
      "បង្កើតច្បាប់ routing តាម host ផ្លូវ វិធីសាស្ត្រ ក្បាល និងការបំបែកចរាចរណ៍ canary សម្រាប់ Kong, APISIX, Traefik, Envoy, Nginx ឬ Spring Cloud Gateway។",
    ],
    use: [
      "Route beta users by header (`X-Api-Channel: canary`) or split a percentage of traffic to a v2 service.",
      "បញ្ជូនអ្នកប្រើ beta តាមក្បាល (`X-Api-Channel: canary`) ឬបំបែកភាគរយចរាចរណ៍ទៅសេវា v2 ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      GW_PLATFORM_OPT,
      T("host", "api.example.com", "Public API host.", "host API សាធារណៈ។"),
      T("path", "/v1/orders", "Path prefix.", "បុព្វបទផ្លូវ។"),
      T("headerName", "X-Api-Channel", "Header name to match (optional).", "ឈ្មោះក្បាលដែលត្រូវគ្នា (ជម្រើស)។"),
      T("headerValue", "canary", "Header value to match.", "តម្លៃក្បាលដែលត្រូវគ្នា។"),
      N(
        "canaryPercent",
        10,
        0,
        100,
        "Percentage of traffic sent to the canary backend (0-100).",
        "ភាគរយចរាចរណ៍ផ្ញើទៅ canary backend (0-100)។",
      ),
    ],
    samples: [
      { options: { gateway: "envoy" } },
      { options: { gateway: "traefik", headerName: "X-Tier", headerValue: "enterprise", canaryPercent: 25 } },
    ],
    limits: GW_LIMIT,
    related: ["api-gateway-route-generator", "api-load-balancing-configuration-generator", "api-path-rewrite-generator"],
    run: fromForm((o) => {
      const gw = o.choice("gateway", GATEWAY_PLATFORMS, "envoy");
      const host = gwHost(o, "host", "api.example.com");
      const path = gwPath(o, "path", "/v1/orders");
      const hdr = (o.str("headerName", "X-Api-Channel") ?? "").trim();
      const val = (o.str("headerValue", "canary") ?? "").trim();
      if (hdr && !HEADER_NAME_ONLY.test(hdr))
        fail("INVALID_HEADER", ["Invalid header name `{h}`.", "ឈ្មោះក្បាល `{h}` មិនត្រឹមត្រូវ។"], { h: hdr });
      if (/[\r\n\u0000]/.test(val))
        fail("INVALID_HEADER", ["Header value must not contain control characters.", "តម្លៃក្បាលមិនត្រូវមានតួអក្សរបញ្ជាទេ។"]);
      const canary = o.int("canaryPercent", 10, 0, 100);
      const stable = 100 - canary;
      let body: string;
      if (gw === "envoy") {
        body = yml({
          virtual_hosts: [
            {
              name: "api_routing",
              domains: [host],
              routes: [
                ...(hdr
                  ? [{ match: { prefix: path, headers: [{ name: hdr, string_match: { exact: val } }] }, route: { cluster: "api_canary" } }]
                  : []),
                {
                  match: { prefix: path },
                  route: {
                    weighted_clusters: {
                      clusters: [
                        { name: "api_stable", weight: stable },
                        { name: "api_canary", weight: canary },
                      ],
                    },
                  },
                },
              ],
            },
          ],
        });
      } else if (gw === "traefik") {
        body = yml({
          http: {
            routers: {
              ...(hdr
                ? {
                    "api-canary-header": {
                      rule: `Host(\`${host}\`) && PathPrefix(\`${path}\`) && Header(\`${hdr}\`, \`${val}\`)`,
                      service: "api-canary",
                      priority: 20,
                    },
                  }
                : {}),
              "api-weighted": { rule: `Host(\`${host}\`) && PathPrefix(\`${path}\`)`, service: "api-split", priority: 10 },
            },
            services: {
              "api-split": {
                weighted: {
                  services: [
                    { name: "api-stable", weight: stable },
                    { name: "api-canary", weight: canary },
                  ],
                },
              },
              "api-stable": { loadBalancer: { servers: [{ url: "http://api-v1:8080" }] } },
              "api-canary": { loadBalancer: { servers: [{ url: "http://api-v2:8080" }] } },
            },
          },
        });
      } else if (gw === "apisix") {
        body = yml({
          routes: [
            {
              id: "api-routing",
              host,
              uri: `${path.replace(/\/$/, "")}/*`,
              upstream: { type: "roundrobin", nodes: { "api-v1:8080": 1 } },
              plugins: {
                "traffic-split": {
                  rules: [
                    ...(hdr
                      ? [
                          {
                            match: [{ vars: [[`http_${hdr.toLowerCase().replace(/-/g, "_")}`, "==", val]] }],
                            weighted_upstreams: [{ upstream: { type: "roundrobin", nodes: { "api-v2:8080": 1 } }, weight: 1 }],
                          },
                        ]
                      : []),
                    {
                      weighted_upstreams: [
                        { upstream: { type: "roundrobin", nodes: { "api-v2:8080": 1 } }, weight: canary },
                        { weight: stable },
                      ],
                    },
                  ],
                },
              },
            },
          ],
        });
      } else if (gw === "kong") {
        body = yml({
          _format_version: "3.0",
          services: [
            {
              name: "api-stable",
              url: "http://api-v1:8080",
              routes: [{ name: "stable-route", hosts: [host], paths: [path] }],
            },
            ...(hdr
              ? [
                  {
                    name: "api-canary",
                    url: "http://api-v2:8080",
                    routes: [{ name: "canary-header-route", hosts: [host], paths: [path], headers: { [hdr]: [val] } }],
                  },
                ]
              : []),
          ],
          upstreams: [
            {
              name: "api-weighted",
              targets: [
                { target: "api-v1:8080", weight: stable },
                { target: "api-v2:8080", weight: canary },
              ],
            },
          ],
        });
      } else if (gw === "spring-cloud-gateway") {
        body = yml({
          spring: {
            cloud: {
              gateway: {
                routes: [
                  ...(hdr
                    ? [
                        {
                          id: "api-canary-header",
                          uri: "http://api-v2:8080",
                          order: 1,
                          predicates: [`Host=${host}`, `Path=${path}/**`, `Header=${hdr}, ^${val}$`],
                        },
                      ]
                    : []),
                  {
                    id: "api-canary-weight",
                    uri: "http://api-v2:8080",
                    order: 2,
                    predicates: [`Host=${host}`, `Path=${path}/**`, `Weight=api-group, ${canary}`],
                  },
                  {
                    id: "api-stable-weight",
                    uri: "http://api-v1:8080",
                    order: 3,
                    predicates: [`Host=${host}`, `Path=${path}/**`, `Weight=api-group, ${stable}`],
                  },
                ],
              },
            },
          },
        });
      } else {
        body = renderNginxHttp((http) => {
          http.sub("split_clients", ["$request_id", "$canary_pool"], "free", (sc) => {
            sc.entry(`${canary}%`, "api_canary");
            sc.entry("*", "api_stable");
          });
          http.sub("upstream", ["api_stable"], "u", (u) => {
            u.d("server", "api-v1:8080");
          });
          http.sub("upstream", ["api_canary"], "u", (u) => {
            u.d("server", "api-v2:8080");
          });
          addNginxServer(http, host, true, (srv) => {
            srv.sub("location", [`${path.replace(/\/$/, "")}/`], "l", (loc) => {
              loc.d("proxy_pass", "http://$canary_pool");
            });
          });
        });
      }
      return gatewayOut(gw, body, "routing-rules", { canaryPercent: canary });
    }),
  }),

  "api-load-balancing-configuration-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត API Load Balancing Configuration",
    desc: [
      "Generates upstream load balancing pools (round-robin, least-connections, weighted, IP/header hash) with passive failure thresholds across API gateways.",
      "បង្កើត upstream load balancing pool (round-robin, least-connections, weighted, IP/header hash) ជាមួយកម្រិតបរាជ័យអកម្មតាម API gateway ។",
    ],
    use: [
      "Distribute API traffic across multiple backend replicas with weights and connection pooling.",
      "ចែកចាយចរាចរណ៍ API ឆ្លងកាត់ backend replica ច្រើនជាមួយទម្ងន់ និង connection pooling ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      GW_PLATFORM_OPT,
      T("name", "api_pool", "Upstream pool name.", "ឈ្មោះ upstream pool ។"),
      S("algorithm", ["round-robin", "least-conn", "ip-hash"], "round-robin", "Load balancing algorithm.", "ក្បួនដោះស្រាយ load balancing ។"),
      A(
        "targets",
        "api-1:8080 weight=3\napi-2:8080 weight=2\napi-3:8080 weight=1",
        "Backend servers (`host:port [weight=N]`).",
        "ម៉ាស៊ីនមេ backend (`host:port [weight=N]`)។",
      ),
      N("maxFails", 3, 1, 20, "Consecutive failures before marking a server unhealthy.", "ការបរាជ័យជាប់គ្នាមុនសម្គាល់ម៉ាស៊ីនមេថាមិនដំណើរការ។"),
      N("failTimeoutSec", 30, 1, 600, "Ejection / fail timeout window in seconds.", "រយៈពេល fail timeout គិតជាវិនាទី។"),
    ],
    samples: [
      { options: { gateway: "nginx" } },
      { options: { gateway: "envoy", algorithm: "least-conn", maxFails: 5, failTimeoutSec: 20 } },
    ],
    limits: GW_LIMIT,
    related: ["api-gateway-health-check-generator", "api-gateway-configuration-generator", "nginx-api-gateway-configuration-generator"],
    run: fromForm((o) => {
      const gw = o.choice("gateway", GATEWAY_PLATFORMS, "nginx");
      const name = gwIdent(o, "name", "api_pool");
      const alg = o.choice("algorithm", ["round-robin", "least-conn", "ip-hash"] as const, "round-robin");
      const targets = parseTargets(o.str("targets", "api-1:8080 weight=3\napi-2:8080 weight=2\napi-3:8080 weight=1") ?? "");
      const maxFails = o.int("maxFails", 3, 1, 20);
      const failSec = o.int("failTimeoutSec", 30, 1, 600);
      let body: string;
      if (gw === "nginx") {
        body = renderNginxHttp((http) => {
          http.sub("upstream", [name], "u", (u) => {
            if (alg === "least-conn") u.d("least_conn");
            else if (alg === "ip-hash") u.d("ip_hash");
            for (const t of targets)
              u.d("server", `${t.host}:${t.port}`, `weight=${t.weight}`, `max_fails=${maxFails}`, `fail_timeout=${failSec}s`);
            u.d("keepalive", 64);
          });
        });
      } else if (gw === "kong") {
        body = yml({
          upstreams: [
            {
              name,
              algorithm: alg === "least-conn" ? "least-connections" : alg === "ip-hash" ? "consistent-hashing" : "round-robin",
              ...(alg === "ip-hash" ? { hash_on: "ip" } : {}),
              healthchecks: { passive: { unhealthy: { http_failures: maxFails, timeouts: maxFails } } },
              targets: targets.map((t) => ({ target: `${t.host}:${t.port}`, weight: t.weight * 10 })),
            },
          ],
        });
      } else if (gw === "apisix") {
        const nodes: Record<string, number> = {};
        for (const t of targets) nodes[`${t.host}:${t.port}`] = t.weight;
        body = yml({
          upstreams: [
            {
              id: name,
              type: alg === "least-conn" ? "least_conn" : alg === "ip-hash" ? "chash" : "roundrobin",
              ...(alg === "ip-hash" ? { key: "remote_addr" } : {}),
              nodes,
              checks: { passive: { unhealthy: { http_failures: maxFails, timeouts: maxFails } } },
            },
          ],
        });
      } else if (gw === "envoy") {
        body = yml({
          clusters: [
            {
              name,
              type: "STRICT_DNS",
              connect_timeout: "5s",
              lb_policy: alg === "least-conn" ? "LEAST_REQUEST" : alg === "ip-hash" ? "RING_HASH" : "ROUND_ROBIN",
              outlier_detection: { consecutive_5xx: maxFails, base_ejection_time: `${failSec}s`, max_ejection_percent: 50 },
              load_assignment: {
                cluster_name: name,
                endpoints: [
                  {
                    lb_endpoints: targets.map((t) => ({
                      endpoint: { address: { socket_address: { address: t.host, port_value: t.port } } },
                      load_balancing_weight: t.weight,
                    })),
                  },
                ],
              },
            },
          ],
        });
      } else if (gw === "traefik") {
        body = yml({
          http: {
            services: {
              [name]: {
                loadBalancer: {
                  ...(alg === "ip-hash" ? { sticky: { cookie: { name: "lb_affinity", httpOnly: true, secure: true } } } : {}),
                  servers: targets.map((t) => ({ url: `http://${t.host}:${t.port}` })),
                },
              },
            },
          },
        });
      } else {
        body = yml({
          spring: {
            cloud: {
              loadbalancer: {
                configurations: alg === "round-robin" ? "default" : "weighted",
                healthCheck: { interval: `${failSec}s` },
              },
              discovery: {
                client: {
                  simple: {
                    instances: {
                      [name]: targets.map((t) => ({ uri: `http://${t.host}:${t.port}`, metadata: { weight: String(t.weight) } })),
                    },
                  },
                },
              },
            },
          },
        });
      }
      return gatewayOut(gw, body, "load-balancing", { algorithm: alg, targets: targets.length });
    }),
  }),

  "api-cache-configuration-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត API Cache Configuration",
    desc: [
      "Generates gateway response caching configuration (TTL, cacheable methods and status codes, Vary keys, stale-while-revalidate and Authorization bypass).",
      "បង្កើតការកំណត់ response caching របស់ gateway (TTL វិធីសាស្ត្រ និងកូដស្ថានភាពដែលអាច cache, Vary key, stale-while-revalidate និងការរំលង Authorization)។",
    ],
    use: [
      "Cache read-heavy public API responses at the gateway while bypassing authenticated requests safely.",
      "Cache ការឆ្លើយតប API សាធារណៈដែលអានច្រើននៅ gateway ខណៈរំលងសំណើដែលមានការផ្ទៀងផ្ទាត់ដោយសុវត្ថិភាព។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      GW_PLATFORM_OPT,
      N("ttlSec", 60, 1, 86400, "Cache TTL in seconds.", "TTL នៃ cache គិតជាវិនាទី។"),
      T("statuses", "200,301,404", "Cacheable HTTP status codes.", "កូដស្ថានភាព HTTP ដែលអាច cache ។"),
      T("varyHeaders", "Accept,Accept-Encoding", "Vary header names included in cache keys.", "ឈ្មោះក្បាល Vary ដែលដាក់ក្នុង cache key ។"),
      B("bypassAuth", true, "Bypass cache when Authorization or Cookie is present.", "រំលង cache នៅពេលមាន Authorization ឬ Cookie ។"),
      B("staleOnError", true, "Serve stale cached responses if the upstream fails.", "បម្រើការឆ្លើយតប cache ចាស់ប្រសិនបើ upstream បរាជ័យ។"),
    ],
    samples: [
      { options: { gateway: "nginx" } },
      { options: { gateway: "kong", ttlSec: 300, statuses: "200", bypassAuth: true, staleOnError: false } },
    ],
    limits: [
      "Never cache responses containing user-specific data without varying on a verified identity or bypassing on Authorization/Cookie. Envoy and Traefik OSS require external cache filters/plugins.",
      "កុំ cache ការឆ្លើយតបដែលមានទិន្នន័យផ្ទាល់ខ្លួនរបស់អ្នកប្រើដោយគ្មានការបែងចែកអត្តសញ្ញាណ ឬរំលងលើ Authorization/Cookie។ Envoy និង Traefik OSS ត្រូវការ filter/plugin cache ខាងក្រៅ។",
    ],
    related: ["http-cache-control-generator", "http-etag-generator", "nginx-api-gateway-configuration-generator"],
    run: fromForm((o) => {
      const gw = o.choice("gateway", GATEWAY_PLATFORMS, "nginx");
      const ttl = o.int("ttlSec", 60, 1, 86400);
      const statuses = parseStatusCodes(o.str("statuses", "200,301,404") ?? "200,301,404");
      const vary = parseHeaderNames(o.str("varyHeaders", "Accept,Accept-Encoding") ?? "");
      const bypass = o.bool("bypassAuth", true);
      const stale = o.bool("staleOnError", true);
      let body: string;
      if (gw === "nginx") {
        body = renderNginxHttp((http) => {
          http.d(
            "proxy_cache_path",
            "/var/cache/nginx/api",
            "levels=1:2",
            "keys_zone=api_cache:20m",
            "max_size=1g",
            `inactive=${Math.max(ttl * 2, 600)}s`,
            "use_temp_path=off",
          );
          addNginxServer(http, "api.example.com", true, (srv) => {
            srv.sub("location", ["/v1/"], "l", (loc) => {
              loc.d("proxy_cache", "api_cache");
              loc.d("proxy_cache_methods", "GET", "HEAD");
              loc.d("proxy_cache_valid", ...statuses, `${ttl}s`);
              loc.d(
                "proxy_cache_key",
                ngxQuote(
                  `$scheme$request_method$host$request_uri${vary.map((h) => `$http_${h.toLowerCase().replace(/-/g, "_")}`).join("")}`,
                ),
              );
              if (bypass) {
                loc.d("proxy_cache_bypass", "$http_authorization", "$http_cookie");
                loc.d("proxy_no_cache", "$http_authorization", "$http_cookie");
              }
              if (stale) loc.d("proxy_cache_use_stale", "error", "timeout", "updating", "http_500", "http_502", "http_503", "http_504");
              loc.d("add_header", "X-Cache-Status", "$upstream_cache_status", "always");
              loc.d("proxy_pass", "http://api_backend");
            });
          });
        });
      } else if (gw === "kong") {
        body = yml({
          plugins: [
            {
              name: "proxy-cache",
              config: {
                request_method: ["GET", "HEAD"],
                response_code: statuses,
                content_type: ["application/json", "application/problem+json"],
                cache_ttl: ttl,
                strategy: "memory",
                cache_control: true,
                vary_headers: vary,
              },
            },
          ],
        });
      } else if (gw === "apisix") {
        body = yml({
          plugins: {
            "proxy-cache": {
              cache_zone: "disk_cache_one",
              cache_key: ["$uri", "$args", ...vary.map((h) => `$http_${h.toLowerCase().replace(/-/g, "_")}`)],
              cache_bypass: bypass ? ["$http_authorization", "$http_cookie"] : [],
              cache_method: ["GET", "HEAD"],
              cache_http_status: statuses,
              hide_cache_headers: false,
              no_cache: bypass ? ["$http_authorization", "$http_cookie"] : [],
            },
          },
        });
      } else if (gw === "spring-cloud-gateway") {
        body = yml({
          spring: {
            cloud: {
              gateway: {
                routes: [
                  {
                    id: "cached-api",
                    uri: "http://api-backend:8080",
                    predicates: ["Path=/v1/**", "Method=GET,HEAD"],
                    filters: [
                      { name: "LocalResponseCache", args: { size: "128MB", timeToLive: `${ttl}s` } },
                      ...(vary.length ? [`SetResponseHeader=Vary, ${vary.join(", ")}`] : []),
                    ],
                  },
                ],
              },
            },
          },
        });
      } else if (gw === "envoy") {
        body = yml({
          http_filters: [
            {
              name: "envoy.filters.http.cache",
              typed_config: {
                "@type": "type.googleapis.com/envoy.extensions.filters.http.cache.v3.CacheConfig",
                typed_config: { "@type": "type.googleapis.com/envoy.extensions.http.cache.simple_http_cache.v3.SimpleHttpCacheConfig" },
                allowed_vary_headers: vary.map((h) => ({ exact: h.toLowerCase() })),
              },
            },
          ],
        });
      } else {
        body = yml({
          http: {
            middlewares: {
              "api-cache-headers": {
                headers: {
                  customResponseHeaders: {
                    "Cache-Control": `${bypass ? "public" : "private"}, max-age=${ttl}${stale ? `, stale-while-revalidate=${Math.min(ttl, 60)}` : ""}`,
                    ...(vary.length ? { Vary: vary.join(", ") } : {}),
                  },
                },
              },
            },
          },
        });
      }
      return gatewayOut(gw, body, "api-cache", { ttlSec: ttl });
    }),
  }),

  "api-gateway-rate-limit-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត API Gateway Rate Limit",
    desc: [
      "Generates API gateway rate-limiting rules (requests per window, burst, key by IP or header, HTTP 429 response) for Kong, APISIX, Traefik, Envoy, Nginx or Spring Cloud Gateway.",
      "បង្កើតច្បាប់ rate limiting របស់ API gateway (ចំនួនសំណើក្នុងមួយចន្លោះពេល burst កំណត់តាម IP ឬក្បាល និង HTTP 429) សម្រាប់ Kong, APISIX, Traefik, Envoy, Nginx ឬ Spring Cloud Gateway។",
    ],
    use: [
      "Protect API routes against spikes and abuse with consistent 429 throttling across gateways.",
      "ការពារផ្លូវ API ពីការកើនឡើងភ្លាមៗ និងការបំពាន ដោយប្រើ 429 throttling ស៊ីសង្វាក់តាម gateway ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      GW_PLATFORM_OPT,
      N("limit", 100, 1, 1_000_000, "Allowed requests per window.", "ចំនួនសំណើដែលអនុញ្ញាតក្នុងមួយចន្លោះពេល។"),
      N("windowSec", 60, 1, 86400, "Window size in seconds.", "ទំហំចន្លោះពេលគិតជាវិនាទី។"),
      N("burst", 20, 1, 100000, "Burst capacity above the sustained rate.", "សមត្ថភាព burst លើសអត្រាធម្មតា។"),
      S("keyBy", ["ip", "header", "consumer"], "ip", "How clients are bucketed.", "របៀបបែងចែកក្រុម client ។"),
      T("headerName", "X-API-Key", "Header name when keyBy is header.", "ឈ្មោះក្បាលពេល keyBy ជា header ។"),
    ],
    samples: [
      { options: { gateway: "kong" } },
      { options: { gateway: "nginx", limit: 300, windowSec: 60, burst: 50, keyBy: "header", headerName: "X-API-Key" } },
    ],
    limits: GW_LIMIT,
    related: ["api-rate-limit-configuration-generator", "api-rate-limit-calculator", "api-gateway-security-configuration-generator"],
    run: fromForm((o) => {
      const gw = o.choice("gateway", GATEWAY_PLATFORMS, "kong");
      const limit = o.int("limit", 100, 1, 1_000_000);
      const win = o.int("windowSec", 60, 1, 86400);
      const burst = o.int("burst", 20, 1, 100000);
      const keyBy = o.choice("keyBy", ["ip", "header", "consumer"] as const, "ip");
      const hdr = (o.str("headerName", "X-API-Key") ?? "X-API-Key").trim();
      if (keyBy === "header" && !HEADER_NAME_ONLY.test(hdr))
        fail("INVALID_HEADER", ["Invalid header name `{h}`.", "ឈ្មោះក្បាល `{h}` មិនត្រឹមត្រូវ។"], { h: hdr });
      const perMin = Math.max(1, Math.round((limit * 60) / win));
      const perSec = Math.max(1, Math.round(limit / win));
      let body: string;
      if (gw === "kong") {
        body = yml({
          plugins: [
            {
              name: "rate-limiting",
              config: {
                ...(win <= 1 ? { second: limit } : { minute: perMin }),
                policy: "local",
                limit_by: keyBy,
                ...(keyBy === "header" ? { header_name: hdr } : {}),
                hide_client_headers: false,
                error_code: 429,
                error_message: "API rate limit exceeded",
              },
            },
          ],
        });
      } else if (gw === "apisix") {
        const keyVar =
          keyBy === "header" ? `http_${hdr.toLowerCase().replace(/-/g, "_")}` : keyBy === "consumer" ? "consumer_name" : "remote_addr";
        body = yml({
          plugins: {
            "limit-count": {
              count: limit,
              time_window: win,
              key_type: "var",
              key: keyVar,
              rejected_code: 429,
              show_limit_quota_header: true,
            },
          },
        });
      } else if (gw === "traefik") {
        body = yml({
          http: {
            middlewares: {
              "api-rate-limit": {
                rateLimit: {
                  average: limit,
                  period: `${win}s`,
                  burst,
                  sourceCriterion: keyBy === "header" ? { requestHeaderName: hdr } : { ipStrategy: { depth: 1 } },
                },
              },
            },
          },
        });
      } else if (gw === "envoy") {
        body = yml({
          http_filters: [
            {
              name: "envoy.filters.http.local_ratelimit",
              typed_config: {
                "@type": "type.googleapis.com/envoy.extensions.filters.http.local_ratelimit.v3.LocalRateLimit",
                stat_prefix: "http_local_rate_limiter",
                token_bucket: { max_tokens: burst, tokens_per_fill: limit, fill_interval: `${win}s` },
                filter_enabled: { runtime_key: "local_rate_limit_enabled", default_value: { numerator: 100, denominator: "HUNDRED" } },
                filter_enforced: { runtime_key: "local_rate_limit_enforced", default_value: { numerator: 100, denominator: "HUNDRED" } },
                status: { code: "TooManyRequests" },
              },
            },
          ],
        });
      } else if (gw === "spring-cloud-gateway") {
        body = yml({
          filters: [
            {
              name: "RequestRateLimiter",
              args: {
                "redis-rate-limiter.replenishRate": perSec,
                "redis-rate-limiter.burstCapacity": Math.max(perSec, burst),
                "redis-rate-limiter.requestedTokens": 1,
                "key-resolver": keyBy === "header" ? "#{@apiKeyResolver}" : "#{@ipKeyResolver}",
              },
            },
          ],
        });
      } else {
        const keyExpr = keyBy === "header" ? `$http_${hdr.toLowerCase().replace(/-/g, "_")}` : "$binary_remote_addr";
        body = renderNginxHttp((http) => {
          http.d("limit_req_zone", keyExpr, "zone=api_rl:10m", `rate=${perMin}r/m`);
          addNginxServer(http, "api.example.com", true, (srv) => {
            srv.sub("location", ["/v1/"], "l", (loc) => {
              loc.d("limit_req", "zone=api_rl", `burst=${burst}`, "nodelay");
              loc.d("limit_req_status", 429);
              loc.d("proxy_pass", "http://api_backend");
            });
          });
        });
      }
      return gatewayOut(gw, body, "rate-limit", { limit, windowSec: win });
    }),
  }),

  "api-gateway-authentication-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត API Gateway Authentication",
    desc: [
      "Generates gateway authentication configuration for JWT, API Key, OIDC or mTLS across Kong, APISIX, Traefik, Envoy, Nginx and Spring Cloud Gateway using secret placeholders.",
      "បង្កើតការកំណត់ authentication របស់ gateway សម្រាប់ JWT, API Key, OIDC ឬ mTLS ឆ្លងកាត់ Kong, APISIX, Traefik, Envoy, Nginx និង Spring Cloud Gateway ដោយប្រើ placeholder សម្ងាត់។",
    ],
    use: [
      "Enforce JWT validation, API keys or mutual TLS at the API gateway edge without embedding real keys in config files.",
      "អនុវត្តការផ្ទៀងផ្ទាត់ JWT សោ API ឬ mutual TLS នៅ API gateway edge ដោយមិនបង្កប់សោពិតក្នុងឯកសារកំណត់។",
    ],
    kind: "generator",
    sensitive: true,
    ui: { outputLanguage: "yaml" },
    options: [
      GW_PLATFORM_OPT,
      S("scheme", ["jwt", "api-key", "mtls"], "jwt", "Authentication mechanism.", "យន្តការផ្ទៀងផ្ទាត់។"),
      T("issuer", "https://auth.example.com", "JWT issuer URL.", "URL issuer នៃ JWT ។"),
      T(
        "jwksUri",
        "https://auth.example.com/.well-known/jwks.json",
        "JWKS endpoint URL for JWT verification.",
        "URL JWKS endpoint សម្រាប់ផ្ទៀងផ្ទាត់ JWT ។",
      ),
      T("headerName", "X-API-Key", "Header carrying the API key.", "ក្បាលដែលផ្ទុកសោ API ។"),
    ],
    samples: [
      { options: { gateway: "envoy", scheme: "jwt" } },
      { options: { gateway: "kong", scheme: "api-key", headerName: "X-Client-Key" } },
    ],
    limits: [
      "Always uses placeholders for signing keys, JWKS secrets and CA certificates; never commit real credentials to repository configs.",
      "តែងតែប្រើ placeholder សម្រាប់សោចុះហត្ថលេខា សម្ងាត់ JWKS និងវិញ្ញាបនបត្រ CA កុំ commit ព័ត៌មានសម្ងាត់ពិតទៅក្នុង repository ។",
    ],
    related: [
      "api-gateway-security-configuration-generator",
      "mutual-tls-configuration-generator",
      "api-authorization-configuration-generator",
    ],
    run: fromForm((o) => {
      const gw = o.choice("gateway", GATEWAY_PLATFORMS, "envoy");
      const scheme = o.choice("scheme", ["jwt", "api-key", "mtls"] as const, "jwt");
      const issuer = (o.str("issuer", "https://auth.example.com") ?? "").trim();
      const jwks = (o.str("jwksUri", "https://auth.example.com/.well-known/jwks.json") ?? "").trim();
      const hdr = (o.str("headerName", "X-API-Key") ?? "X-API-Key").trim();
      if (scheme === "jwt") {
        for (const [k, raw] of [
          ["issuer", issuer],
          ["jwksUri", jwks],
        ] as const) {
          try {
            const u = new URL(raw);
            if (u.protocol !== "https:") throw new Error("https");
          } catch {
            fail("INVALID_URL", ["{k} must be a valid https:// URL.", "{k} ត្រូវតែជា URL https:// ត្រឹមត្រូវ។"], { k });
          }
        }
      }
      if (scheme === "api-key" && !HEADER_NAME_ONLY.test(hdr))
        fail("INVALID_HEADER", ["Invalid API key header name.", "ឈ្មោះក្បាលសោ API មិនត្រឹមត្រូវ។"]);
      let body: string;
      if (gw === "envoy") {
        body =
          scheme === "jwt"
            ? yml({
                http_filters: [
                  {
                    name: "envoy.filters.http.jwt_authn",
                    typed_config: {
                      "@type": "type.googleapis.com/envoy.extensions.filters.http.jwt_authn.v3.JwtAuthentication",
                      providers: {
                        api_jwt: {
                          issuer,
                          remote_jwks: { http_uri: { uri: jwks, cluster: "jwks_cluster", timeout: "5s" }, cache_duration: "300s" },
                          from_headers: [{ name: "Authorization", value_prefix: "Bearer " }],
                        },
                      },
                      rules: [{ match: { prefix: "/v1" }, requires: { provider_name: "api_jwt" } }],
                    },
                  },
                ],
              })
            : scheme === "api-key"
              ? yml({
                  http_filters: [
                    {
                      name: "envoy.filters.http.api_key_auth",
                      typed_config: {
                        "@type": "type.googleapis.com/envoy.extensions.filters.http.api_key_auth.v3.ApiKeyAuth",
                        credentials: [{ key: "${API_KEY_PLACEHOLDER}", client: "partner-a" }],
                        key_sources: [{ header: hdr }],
                      },
                    },
                  ],
                })
              : yml({
                  transport_socket: {
                    name: "envoy.transport_sockets.tls",
                    typed_config: {
                      "@type": "type.googleapis.com/envoy.extensions.transport_sockets.tls.v3.DownstreamTlsContext",
                      require_client_certificate: true,
                      common_tls_context: {
                        tls_certificates: [
                          {
                            certificate_chain: { filename: "/etc/envoy/certs/server.crt" },
                            private_key: { filename: "/etc/envoy/certs/server.key" },
                          },
                        ],
                        validation_context: { trusted_ca: { filename: "/etc/envoy/certs/client-ca.crt" } },
                      },
                    },
                  },
                });
      } else if (gw === "kong") {
        body =
          scheme === "jwt"
            ? yml({
                plugins: [{ name: "jwt", config: { claims_to_verify: ["exp"], header_names: ["Authorization"] } }],
                consumers: [{ username: "app-client" }],
                jwt_secrets: [{ consumer: "app-client", algorithm: "RS256", key: issuer, rsa_public_key: "<PUBLIC_KEY_PEM_PLACEHOLDER>" }],
              })
            : scheme === "api-key"
              ? yml({
                  plugins: [{ name: "key-auth", config: { key_names: [hdr], hide_credentials: true } }],
                  consumers: [{ username: "partner-a" }],
                  keyauth_credentials: [{ consumer: "partner-a", key: "${API_KEY_PLACEHOLDER}" }],
                })
              : yml({
                  plugins: [
                    {
                      name: "mtls-auth",
                      config: { ca_certificates: ["<CA_CERT_UUID_PLACEHOLDER>"], revocation_check_mode: "IGNORE_CA_ERROR" },
                    },
                  ],
                });
      } else if (gw === "apisix") {
        body =
          scheme === "jwt"
            ? yml({
                plugins: {
                  "openid-connect": {
                    discovery: `${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`,
                    client_id: "${OIDC_CLIENT_ID}",
                    client_secret: "${OIDC_CLIENT_SECRET}",
                    bearer_only: true,
                  },
                },
              })
            : scheme === "api-key"
              ? yml({
                  plugins: { "key-auth": { header: hdr, hide_credentials: true } },
                  consumers: [{ username: "partner-a", plugins: { "key-auth": { key: "${API_KEY_PLACEHOLDER}" } } }],
                })
              : yml({
                  ssls: [
                    {
                      id: "mtls-1",
                      sni: "api.example.com",
                      cert: "<SERVER_CERT_PEM>",
                      key: "<SERVER_KEY_PEM>",
                      client: { ca: "<CLIENT_CA_PEM>", depth: 2 },
                    },
                  ],
                });
      } else if (gw === "spring-cloud-gateway") {
        body =
          scheme === "jwt"
            ? yml({ spring: { security: { oauth2: { resourceserver: { jwt: { issuerUri: issuer, jwkSetUri: jwks } } } } } })
            : scheme === "mtls"
              ? yml({
                  server: {
                    ssl: {
                      enabled: true,
                      clientAuth: "need",
                      keyStore: "classpath:keystore.p12",
                      keyStorePassword: "${KEYSTORE_PASSWORD}",
                      trustStore: "classpath:truststore.p12",
                      trustStorePassword: "${TRUSTSTORE_PASSWORD}",
                    },
                  },
                })
              : yml({
                  spring: {
                    cloud: {
                      gateway: {
                        routes: [
                          {
                            id: "key-protected",
                            uri: "http://api-backend:8080",
                            predicates: ["Path=/v1/**", `Header=${hdr}, .+`],
                            filters: [`RemoveRequestHeader=${hdr}`],
                          },
                        ],
                      },
                    },
                  },
                });
      } else if (gw === "traefik") {
        body =
          scheme === "mtls"
            ? yml({
                tls: {
                  options: {
                    "api-mtls": {
                      clientAuth: { caFiles: ["/etc/traefik/certs/client-ca.crt"], clientAuthType: "RequireAndVerifyClientCert" },
                    },
                  },
                },
              })
            : yml({
                http: {
                  middlewares: {
                    [`api-${scheme}`]: {
                      forwardAuth: {
                        address: "http://auth-service:8080/verify",
                        trustForwardHeader: false,
                        authRequestHeaders: [scheme === "jwt" ? "Authorization" : hdr],
                      },
                    },
                  },
                },
              });
      } else {
        body = renderNginxHttp((http) => {
          addNginxServer(http, "api.example.com", true, (srv) => {
            if (scheme === "mtls") {
              srv.d("ssl_client_certificate", "/etc/nginx/certs/client-ca.crt");
              srv.d("ssl_verify_client", "on");
            }
            srv.sub("location", ["/v1/"], "l", (loc) => {
              if (scheme !== "mtls") loc.d("auth_request", "/_auth_verify");
              loc.d("proxy_pass", "http://api_backend");
            });
            if (scheme !== "mtls") {
              srv.sub("location", ["=", "/_auth_verify"], "l", (loc) => {
                loc.d("internal");
                loc.d("proxy_pass", "http://auth-service:8080/verify");
                loc.d("proxy_pass_request_body", "off");
                loc.d("proxy_set_header", "Content-Length", '""');
                loc.d(
                  "proxy_set_header",
                  scheme === "jwt" ? "Authorization" : hdr,
                  scheme === "jwt" ? "$http_authorization" : `$http_${hdr.toLowerCase().replace(/-/g, "_")}`,
                );
              });
            }
          });
        });
      }
      return gatewayOut(gw, body, `gateway-auth-${scheme}`, { scheme });
    }),
  }),

  "api-gateway-timeout-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត API Gateway Timeout",
    desc: [
      "Generates coordinated connect, read, write, idle and overall request timeout settings for Kong, APISIX, Traefik, Envoy, Nginx or Spring Cloud Gateway.",
      "បង្កើតការកំណត់ timeout តភ្ជាប់ អាន សរសេរ idle និងសំណើសរុបដែលស៊ីសង្វាក់គ្នាសម្រាប់ Kong, APISIX, Traefik, Envoy, Nginx ឬ Spring Cloud Gateway។",
    ],
    use: [
      "Prevent hanging upstream connections and cascading thread-pool exhaustion with explicit timeout budgets.",
      "ការពារការតភ្ជាប់ upstream ដែលជាប់គាំង និងការអស់ thread-pool ដោយប្រើថវិកា timeout ច្បាស់លាស់។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      GW_PLATFORM_OPT,
      N("connectMs", 3000, 100, 60000, "Upstream TCP/TLS connect timeout (ms).", "timeout តភ្ជាប់ TCP/TLS upstream (ms)។"),
      N("readMs", 15000, 100, 600000, "Upstream read/response timeout (ms).", "timeout អាន/ឆ្លើយតប upstream (ms)។"),
      N("writeMs", 15000, 100, 600000, "Upstream write/send timeout (ms).", "timeout សរសេរ/ផ្ញើ upstream (ms)។"),
      N("idleMs", 60000, 1000, 3600000, "Keepalive idle connection timeout (ms).", "timeout ការតភ្ជាប់ keepalive idle (ms)។"),
    ],
    samples: [
      { options: { gateway: "nginx" } },
      { options: { gateway: "envoy", connectMs: 2000, readMs: 8000, writeMs: 8000, idleMs: 30000 } },
    ],
    limits: GW_LIMIT,
    related: ["api-gateway-retry-generator", "api-timeout-budget-calculator", "api-gateway-configuration-generator"],
    run: fromForm((o) => {
      const gw = o.choice("gateway", GATEWAY_PLATFORMS, "nginx");
      const connect = o.int("connectMs", 3000, 100, 60000);
      const read = o.int("readMs", 15000, 100, 600000);
      const write = o.int("writeMs", 15000, 100, 600000);
      const idle = o.int("idleMs", 60000, 1000, 3600000);
      const toSec = (ms: number): string => `${Math.max(1, Math.ceil(ms / 1000))}s`;
      let body: string;
      if (gw === "nginx") {
        body = renderNginxHttp((http) => {
          addNginxServer(http, "api.example.com", true, (srv) => {
            srv.d("keepalive_timeout", toSec(idle));
            srv.sub("location", ["/v1/"], "l", (loc) => {
              loc.d("proxy_connect_timeout", toSec(connect));
              loc.d("proxy_read_timeout", toSec(read));
              loc.d("proxy_send_timeout", toSec(write));
              loc.d("proxy_pass", "http://api_backend");
            });
          });
        });
      } else if (gw === "kong") {
        body = yml({
          services: [
            { name: "api-service", url: "http://api-backend:8080", connect_timeout: connect, read_timeout: read, write_timeout: write },
          ],
        });
      } else if (gw === "apisix") {
        body = yml({
          upstreams: [
            {
              id: "api-up",
              type: "roundrobin",
              nodes: { "api-backend:8080": 1 },
              timeout: { connect: connect / 1000, send: write / 1000, read: read / 1000 },
              keepalive_pool: { size: 320, idle_timeout: idle / 1000, requests: 1000 },
            },
          ],
        });
      } else if (gw === "envoy") {
        body = yml({
          route: { cluster: "api_cluster", timeout: `${read / 1000}s`, idle_timeout: `${idle / 1000}s` },
          cluster: {
            name: "api_cluster",
            connect_timeout: `${connect / 1000}s`,
            common_http_protocol_options: { idle_timeout: `${idle / 1000}s` },
          },
        });
      } else if (gw === "traefik") {
        body = yml({
          http: {
            serversTransports: {
              "api-transport": {
                forwardingTimeouts: { dialTimeout: `${connect}ms`, responseHeaderTimeout: `${read}ms`, idleConnTimeout: `${idle}ms` },
              },
            },
          },
        });
      } else {
        body = yml({
          spring: {
            cloud: {
              gateway: {
                httpclient: { connectTimeout: connect, responseTimeout: `${read}ms`, pool: { maxIdleTime: `${idle}ms` } },
              },
            },
          },
        });
      }
      return gatewayOut(gw, body, "gateway-timeout", { connectMs: connect, readMs: read });
    }),
  }),

  "api-gateway-retry-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត API Gateway Retry",
    desc: [
      "Generates safe idempotent retry policies (attempt count, per-try timeout, retryable status codes and methods) for Kong, APISIX, Traefik, Envoy, Nginx or Spring Cloud Gateway.",
      "បង្កើតគោលការណ៍ retry idempotent សុវត្ថិភាព (ចំនួនការព្យាយាម timeout ក្នុងមួយការព្យាយាម កូដស្ថានភាព និងវិធីសាស្ត្រ) សម្រាប់ Kong, APISIX, Traefik, Envoy, Nginx ឬ Spring Cloud Gateway។",
    ],
    use: [
      "Retry transient 502/503/504 errors on GET/HEAD/PUT/DELETE without duplicating non-idempotent POST writes.",
      "សាកល្បងឡើងវិញលើកំហុសបណ្ដោះអាសន្ន 502/503/504 សម្រាប់ GET/HEAD/PUT/DELETE ដោយមិនធ្វើឱ្យ POST ស្ទួន។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      GW_PLATFORM_OPT,
      N("retries", 3, 1, 10, "Maximum retry attempts after the initial call.", "ចំនួនការព្យាយាម retry អតិបរមាបន្ទាប់ពីការហៅដំបូង។"),
      N("perTryTimeoutMs", 2000, 100, 60000, "Per-attempt timeout in milliseconds.", "timeout ក្នុងមួយការព្យាយាមគិតជាមិល្លីវិនាទី។"),
      T("statuses", "502,503,504", "HTTP status codes eligible for retry.", "កូដស្ថានភាព HTTP ដែលអាច retry ។"),
      T("methods", "GET,HEAD,OPTIONS", "Idempotent HTTP methods to retry.", "វិធីសាស្ត្រ HTTP idempotent ដែលត្រូវ retry ។"),
    ],
    samples: [
      { options: { gateway: "envoy" } },
      { options: { gateway: "spring-cloud-gateway", retries: 2, perTryTimeoutMs: 1500, statuses: "502,503,504", methods: "GET" } },
    ],
    limits: [
      "Only retry idempotent requests (or requests carrying an Idempotency-Key); cap retries and total timeout so retries cannot trigger a retry storm.",
      "retry តែសំណើ idempotent (ឬសំណើមាន Idempotency-Key) កំណត់ចំនួន retry និង timeout សរុបដើម្បីជៀសវាង retry storm ។",
    ],
    related: ["api-retry-configuration-generator", "api-gateway-timeout-generator", "api-exponential-backoff-calculator"],
    run: fromForm((o) => {
      const gw = o.choice("gateway", GATEWAY_PLATFORMS, "envoy");
      const retries = o.int("retries", 3, 1, 10);
      const perTry = o.int("perTryTimeoutMs", 2000, 100, 60000);
      const statuses = parseStatusCodes(o.str("statuses", "502,503,504") ?? "502,503,504");
      const methods = gwMethods(o, "methods", "GET,HEAD,OPTIONS");
      let body: string;
      if (gw === "envoy") {
        body = yml({
          route: {
            cluster: "api_cluster",
            retry_policy: {
              retry_on: "retriable-status-codes,connect-failure,reset",
              retriable_status_codes: statuses,
              num_retries: retries,
              per_try_timeout: `${perTry / 1000}s`,
              retry_back_off: { base_interval: "0.2s", max_interval: "2s" },
            },
          },
        });
      } else if (gw === "nginx") {
        const mapped = statuses.filter((s) => [500, 502, 503, 504, 429].includes(s)).map((s) => `http_${s}`);
        body = renderNginxHttp((http) => {
          addNginxServer(http, "api.example.com", true, (srv) => {
            srv.sub("location", ["/v1/"], "l", (loc) => {
              loc.d("proxy_next_upstream", "error", "timeout", ...mapped);
              loc.d("proxy_next_upstream_tries", retries + 1);
              loc.d("proxy_next_upstream_timeout", `${Math.ceil(((retries + 1) * perTry) / 1000)}s`);
              loc.d("proxy_pass", "http://api_backend");
            });
          });
        });
      } else if (gw === "kong") {
        body = yml({
          services: [{ name: "api-service", url: "http://api-backend:8080", retries, connect_timeout: perTry, read_timeout: perTry }],
        });
      } else if (gw === "apisix") {
        body = yml({
          upstreams: [
            {
              id: "api-up",
              type: "roundrobin",
              nodes: { "api-backend:8080": 1 },
              retries,
              retry_timeout: Math.ceil(((retries + 1) * perTry) / 1000),
            },
          ],
        });
      } else if (gw === "traefik") {
        body = yml({ http: { middlewares: { "api-retry": { retry: { attempts: retries + 1, initialInterval: "200ms" } } } } });
      } else {
        const names: Record<number, string> = {
          429: "TOO_MANY_REQUESTS",
          500: "INTERNAL_SERVER_ERROR",
          502: "BAD_GATEWAY",
          503: "SERVICE_UNAVAILABLE",
          504: "GATEWAY_TIMEOUT",
        };
        body = yml({
          filters: [
            {
              name: "Retry",
              args: {
                retries,
                statuses: statuses.map((s) => names[s] ?? String(s)),
                methods,
                backoff: { firstBackoff: "200ms", maxBackoff: "2000ms", factor: 2, basedOnPreviousValue: false },
              },
            },
          ],
        });
      }
      return gatewayOut(gw, body, "gateway-retry", { retries });
    }),
  }),

  "api-gateway-cors-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត API Gateway CORS",
    desc: [
      "Generates strict CORS gateway policies with explicit allowed origins (never `*` with credentials), methods, headers, exposed headers and preflight max-age.",
      "បង្កើតគោលការណ៍ CORS តឹងរឹងសម្រាប់ gateway ជាមួយ origin ជាក់លាក់ (មិនប្រើ `*` ជាមួយ credentials) វិធីសាស្ត្រ ក្បាល និង preflight max-age ។",
    ],
    use: [
      "Enable browser clients on known origins to call your API gateway cleanly without weakening origin security.",
      "អនុញ្ញាតឱ្យ browser client លើ origin ដែលស្គាល់ហៅ API gateway ដោយមិនបន្ថយសុវត្ថិភាព origin ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      GW_PLATFORM_OPT,
      T(
        "origins",
        "https://app.example.com,https://admin.example.com",
        "Explicit allowed origins, comma separated (no `*`).",
        "origin ដែលអនុញ្ញាតជាក់លាក់ បំបែកដោយក្បៀស (គ្មាន `*`)។",
      ),
      T("methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS", "Allowed HTTP methods.", "វិធីសាស្ត្រ HTTP ដែលអនុញ្ញាត។"),
      T("headers", "Authorization,Content-Type,X-Request-ID", "Allowed request headers.", "ក្បាលសំណើដែលអនុញ្ញាត។"),
      T(
        "exposedHeaders",
        "X-Request-ID,X-RateLimit-Remaining",
        "Response headers exposed to JavaScript.",
        "ក្បាលឆ្លើយតបដែលបង្ហាញដល់ JavaScript ។",
      ),
      B("credentials", false, "Allow cookies / Authorization credentials.", "អនុញ្ញាត cookies / Authorization credentials ។"),
      N("maxAgeSec", 600, 0, 86400, "Preflight cache duration in seconds.", "រយៈពេល cache preflight គិតជាវិនាទី។"),
    ],
    samples: [
      { options: { gateway: "kong" } },
      { options: { gateway: "spring-cloud-gateway", origins: "https://web.example.com", credentials: true, maxAgeSec: 3600 } },
    ],
    limits: GW_LIMIT,
    related: ["api-cors-configuration-generator", "api-cors-tester", "api-cors-preflight-tester"],
    run: fromForm((o) => {
      const gw = o.choice("gateway", GATEWAY_PLATFORMS, "kong");
      const origins = gwOrigins(o.str("origins", "https://app.example.com,https://admin.example.com") ?? "");
      const methods = gwMethods(o, "methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
      const headers = parseHeaderNames(o.str("headers", "Authorization,Content-Type,X-Request-ID") ?? "");
      const exposed = parseHeaderNames(o.str("exposedHeaders", "X-Request-ID,X-RateLimit-Remaining") ?? "");
      const creds = o.bool("credentials", false);
      const maxAge = o.int("maxAgeSec", 600, 0, 86400);
      let body: string;
      if (gw === "kong") {
        body = yml({
          plugins: [
            {
              name: "cors",
              config: {
                origins,
                methods,
                headers,
                exposed_headers: exposed,
                credentials: creds,
                max_age: maxAge,
                preflight_continue: false,
              },
            },
          ],
        });
      } else if (gw === "apisix") {
        body = yml({
          plugins: {
            cors: {
              allow_origins: origins.join(","),
              allow_methods: methods.join(","),
              allow_headers: headers.join(","),
              expose_headers: exposed.join(","),
              allow_credential: creds,
              max_age: maxAge,
            },
          },
        });
      } else if (gw === "traefik") {
        body = yml({
          http: {
            middlewares: {
              "api-cors": {
                headers: {
                  accessControlAllowOriginList: origins,
                  accessControlAllowMethods: methods,
                  accessControlAllowHeaders: headers,
                  accessControlExposeHeaders: exposed,
                  accessControlAllowCredentials: creds,
                  accessControlMaxAge: maxAge,
                  addVaryHeader: true,
                },
              },
            },
          },
        });
      } else if (gw === "envoy") {
        body = yml({
          cors: {
            allow_origin_string_match: origins.map((x) => ({ exact: x })),
            allow_methods: methods.join(", "),
            allow_headers: headers.join(", "),
            expose_headers: exposed.join(", "),
            allow_credentials: creds,
            max_age: String(maxAge),
          },
        });
      } else if (gw === "spring-cloud-gateway") {
        body = yml({
          spring: {
            cloud: {
              gateway: {
                globalcors: {
                  "cors-configurations": {
                    "[/**]": {
                      allowedOrigins: origins,
                      allowedMethods: methods,
                      allowedHeaders: headers,
                      exposedHeaders: exposed,
                      allowCredentials: creds,
                      maxAge,
                    },
                  },
                },
              },
            },
          },
        });
      } else {
        body = renderNginxHttp((http) => {
          http.sub("map", ["$http_origin", "$cors_origin"], "free", (m) => {
            m.entry("default", '""');
            for (const orig of origins) m.entry(ngxQuote(orig), "$http_origin");
          });
          addNginxServer(http, "api.example.com", true, (srv) => {
            srv.sub("location", ["/v1/"], "l", (loc) => {
              loc.d("add_header", "Access-Control-Allow-Origin", "$cors_origin", "always");
              loc.d("add_header", "Vary", "Origin", "always");
              loc.d("add_header", "Access-Control-Allow-Methods", ngxQuote(methods.join(", ")), "always");
              loc.d("add_header", "Access-Control-Allow-Headers", ngxQuote(headers.join(", ")), "always");
              if (exposed.length) loc.d("add_header", "Access-Control-Expose-Headers", ngxQuote(exposed.join(", ")), "always");
              if (creds) loc.d("add_header", "Access-Control-Allow-Credentials", '"true"', "always");
              loc.d("proxy_pass", "http://api_backend");
            });
          });
        });
      }
      return gatewayOut(gw, body, "gateway-cors", { origins: origins.length });
    }),
  }),

  "api-gateway-logging-configuration-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត API Gateway Logging Configuration",
    desc: [
      "Generates structured JSON access logging configurations with request correlation IDs, latency timings and automatic exclusion of sensitive headers (Authorization, Cookie, API keys).",
      "បង្កើតការកំណត់ access log JSON មានរចនាសម្ព័ន្ធជាមួយ request correlation ID រយៈពេលយឺត និងការដកក្បាលរសើប (Authorization, Cookie, API keys) ដោយស្វ័យប្រវត្តិ។",
    ],
    use: [
      "Emit machine-parsable JSON logs with trace IDs and latency metrics while keeping credentials out of log sinks.",
      "បញ្ចេញ log JSON ដែលអាចញែកបានដោយម៉ាស៊ីនជាមួយ trace ID និងរង្វាស់ភាពយឺត ខណៈមិនឱ្យព័ត៌មានសម្ងាត់ចូល log ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      GW_PLATFORM_OPT,
      T("correlationHeader", "X-Request-ID", "Request correlation / trace header name.", "ឈ្មោះក្បាល correlation / trace នៃសំណើ។"),
      T(
        "redactHeaders",
        "Authorization,Cookie,Set-Cookie,X-API-Key",
        "Sensitive headers excluded or redacted from logs.",
        "ក្បាលរសើបដែលដកចេញ ឬបិទបាំងពី log ។",
      ),
      B("includeLatency", true, "Log upstream and total request durations.", "កត់ត្រារយៈពេល upstream និងសំណើសរុប។"),
    ],
    samples: [
      { options: { gateway: "nginx" } },
      { options: { gateway: "envoy", correlationHeader: "X-Correlation-ID", includeLatency: true } },
    ],
    limits: [
      "Never log request/response bodies or Authorization/Cookie/X-API-Key headers in production; verify your log collector also strips query tokens.",
      "កុំកត់ត្រា body ឬក្បាល Authorization/Cookie/X-API-Key ក្នុងផលិតកម្ម សូមផ្ទៀងផ្ទាត់ថា log collector របស់អ្នកក៏លុប token ក្នុង query ដែរ។",
    ],
    related: ["api-sensitive-header-detector", "api-secret-masking-tool", "api-gateway-configuration-generator"],
    run: fromForm((o) => {
      const gw = o.choice("gateway", GATEWAY_PLATFORMS, "nginx");
      const corr = (o.str("correlationHeader", "X-Request-ID") ?? "X-Request-ID").trim();
      if (!HEADER_NAME_ONLY.test(corr)) fail("INVALID_HEADER", ["Invalid correlation header name.", "ឈ្មោះក្បាល correlation មិនត្រឹមត្រូវ។"]);
      const redact = parseHeaderNames(o.str("redactHeaders", "Authorization,Cookie,Set-Cookie,X-API-Key") ?? "");
      const latency = o.bool("includeLatency", true);
      let body: string;
      if (gw === "nginx") {
        const fields = [
          `"ts":"$time_iso8601"`,
          `"request_id":"$request_id"`,
          `"method":"$request_method"`,
          `"uri":"$uri"`,
          `"status":$status`,
          `"bytes":$body_bytes_sent`,
          ...(latency ? [`"request_time":$request_time`, `"upstream_time":"$upstream_response_time"`] : []),
          `"remote_addr":"$remote_addr"`,
        ];
        body = renderNginxHttp((http) => {
          http.d("log_format", "api_json", "escape=json", `'{'${fields.join(",")}}'`.replace(/'\{'(.*)\}'/, `'{$1}'`));
          addNginxServer(http, "api.example.com", true, (srv) => {
            srv.d("access_log", "/var/log/nginx/api-access.json", "api_json");
            srv.d("error_log", "/var/log/nginx/api-error.log", "warn");
          });
        });
      } else if (gw === "envoy") {
        body = yml({
          access_log: [
            {
              name: "envoy.access_loggers.stdout",
              typed_config: {
                "@type": "type.googleapis.com/envoy.extensions.access_loggers.stream.v3.StdoutAccessLog",
                log_format: {
                  json_format: {
                    ts: "%START_TIME%",
                    request_id: `%REQ(${corr})%`,
                    method: "%REQ(:METHOD)%",
                    path: "%REQ(X-ENVOY-ORIGINAL-PATH?:PATH)%",
                    status: "%RESPONSE_CODE%",
                    bytes_sent: "%BYTES_SENT%",
                    ...(latency ? { duration_ms: "%DURATION%", upstream_ms: "%RESP(X-ENVOY-UPSTREAM-SERVICE-TIME)%" } : {}),
                  },
                },
              },
            },
          ],
        });
      } else if (gw === "traefik") {
        const hdrModes: Record<string, string> = { [corr]: "keep" };
        for (const h of redact) hdrModes[h] = "drop";
        body = yml({ accessLog: { format: "json", fields: { defaultMode: "keep", headers: { defaultMode: "drop", names: hdrModes } } } });
      } else if (gw === "kong") {
        body = yml({
          plugins: [
            {
              name: "file-log",
              config: {
                path: "/dev/stdout",
                custom_fields_by_lua: {
                  request_id: `return kong.request.get_header(${JSON.stringify(corr)})`,
                  ...(latency ? { proxy_latency_ms: "return kong.ctx.shared.proxy_latency" } : {}),
                },
              },
            },
          ],
        });
      } else if (gw === "apisix") {
        body = yml({
          plugins: {
            "file-logger": { path: "/dev/stdout", include_req_body: false, include_resp_body: false },
          },
          plugin_metadata: {
            "file-logger": {
              log_format: {
                ts: "$time_iso8601",
                request_id: `$http_${corr.toLowerCase().replace(/-/g, "_")}`,
                method: "$request_method",
                uri: "$uri",
                status: "$status",
                ...(latency ? { request_time: "$request_time", upstream_time: "$upstream_response_time" } : {}),
              },
            },
          },
        });
      } else {
        body = yml({
          logging: {
            level: { "org.springframework.cloud.gateway": "INFO", "reactor.netty.http.client": "WARN" },
            pattern: { console: "%d{ISO8601} %-5level [%X{traceId},%X{spanId}] %logger{36} - %msg%n" },
          },
          management: { tracing: { sampling: { probability: 1.0 } } },
        });
      }
      return gatewayOut(gw, body, "gateway-logging", { redactedHeaders: redact.length });
    }),
  }),

  "api-gateway-health-check-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត API Gateway Health Check",
    desc: [
      "Generates active and passive upstream health check configurations (probe path, interval, timeout, healthy/unhealthy thresholds) for Kong, APISIX, Traefik, Envoy, Nginx or Spring Cloud Gateway.",
      "បង្កើតការកំណត់ health check upstream សកម្ម និងអកម្ម (ផ្លូវ probe ចន្លោះពេល timeout កម្រិតដំណើរការ/បរាជ័យ) សម្រាប់ Kong, APISIX, Traefik, Envoy, Nginx ឬ Spring Cloud Gateway។",
    ],
    use: [
      "Automatically eject failing API backend instances and re-admit them only after consecutive healthy probes.",
      "ដក instance backend API ដែលបរាជ័យដោយស្វ័យប្រវត្តិ ហើយទទួលយកវិញតែបន្ទាប់ពី probe ដំណើរការជាប់គ្នា។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      GW_PLATFORM_OPT,
      T("path", "/health/ready", "Health probe path on the upstream.", "ផ្លូវ health probe លើ upstream ។"),
      N("intervalSec", 10, 1, 300, "Active check interval in seconds.", "ចន្លោះពេលត្រួតពិនិត្យសកម្មគិតជាវិនាទី។"),
      N("timeoutSec", 3, 1, 60, "Probe timeout in seconds.", "timeout របស់ probe គិតជាវិនាទី។"),
      N("healthyThreshold", 2, 1, 20, "Consecutive 2xx responses to mark healthy.", "ការឆ្លើយតប 2xx ជាប់គ្នាដើម្បីសម្គាល់ថាដំណើរការ។"),
      N("unhealthyThreshold", 3, 1, 20, "Consecutive failures to mark unhealthy.", "ការបរាជ័យជាប់គ្នាដើម្បីសម្គាល់ថាមិនដំណើរការ។"),
      T("expectedStatuses", "200,204", "HTTP status codes treated as healthy.", "កូដស្ថានភាព HTTP ដែលចាត់ទុកថាដំណើរការ។"),
    ],
    samples: [
      { options: { gateway: "envoy" } },
      { options: { gateway: "kong", path: "/actuator/health/readiness", intervalSec: 15, unhealthyThreshold: 4 } },
    ],
    limits: [
      "NGINX Open Source supports passive health checks (`max_fails`/`fail_timeout`) natively; active HTTP probes require NGINX Plus or a third-party module.",
      "NGINX Open Source គាំទ្រតែ passive health check (`max_fails`/`fail_timeout`) ជាលំនាំដើម active HTTP probe ត្រូវការ NGINX Plus ឬ module ភាគីទីបី។",
    ],
    related: ["api-load-balancing-configuration-generator", "api-readiness-probe-generator", "api-liveness-probe-generator"],
    run: fromForm((o) => {
      const gw = o.choice("gateway", GATEWAY_PLATFORMS, "envoy");
      const path = gwPath(o, "path", "/health/ready");
      const interval = o.int("intervalSec", 10, 1, 300);
      const timeout = o.int("timeoutSec", 3, 1, 60);
      const healthy = o.int("healthyThreshold", 2, 1, 20);
      const unhealthy = o.int("unhealthyThreshold", 3, 1, 20);
      const statuses = parseStatusCodes(o.str("expectedStatuses", "200,204") ?? "200,204");
      let body: string;
      if (gw === "envoy") {
        body = yml({
          health_checks: [
            {
              timeout: `${timeout}s`,
              interval: `${interval}s`,
              healthy_threshold: healthy,
              unhealthy_threshold: unhealthy,
              http_health_check: { path, expected_statuses: statuses.map((s) => ({ start: s, end: s + 1 })) },
            },
          ],
          outlier_detection: { consecutive_5xx: unhealthy, interval: `${interval}s`, base_ejection_time: `${interval * 3}s` },
        });
      } else if (gw === "kong") {
        body = yml({
          upstreams: [
            {
              name: "api-upstream",
              healthchecks: {
                active: {
                  type: "http",
                  http_path: path,
                  timeout,
                  healthy: { interval, successes: healthy, http_statuses: statuses },
                  unhealthy: {
                    interval: Math.max(2, Math.floor(interval / 2)),
                    http_failures: unhealthy,
                    timeouts: unhealthy,
                    http_statuses: [500, 502, 503, 504],
                  },
                },
                passive: {
                  healthy: { successes: healthy, http_statuses: statuses },
                  unhealthy: { http_failures: unhealthy, timeouts: unhealthy },
                },
              },
            },
          ],
        });
      } else if (gw === "apisix") {
        body = yml({
          upstreams: [
            {
              id: "api-up",
              type: "roundrobin",
              nodes: { "api-1:8080": 1, "api-2:8080": 1 },
              checks: {
                active: {
                  type: "http",
                  http_path: path,
                  timeout,
                  healthy: { interval, successes: healthy, http_statuses: statuses },
                  unhealthy: { interval: Math.max(2, Math.floor(interval / 2)), http_failures: unhealthy, timeouts: unhealthy },
                },
                passive: { unhealthy: { http_failures: unhealthy, timeouts: unhealthy } },
              },
            },
          ],
        });
      } else if (gw === "traefik") {
        body = yml({
          http: {
            services: {
              "api-service": {
                loadBalancer: {
                  healthCheck: { path, interval: `${interval}s`, timeout: `${timeout}s`, status: statuses[0] },
                  servers: [{ url: "http://api-1:8080" }, { url: "http://api-2:8080" }],
                },
              },
            },
          },
        });
      } else if (gw === "spring-cloud-gateway") {
        body = yml({
          spring: {
            cloud: {
              loadbalancer: {
                healthCheck: {
                  path: { default: path },
                  interval: `${interval}s`,
                  refetchInstances: true,
                  refetchInstancesInterval: `${interval * 3}s`,
                },
              },
            },
          },
        });
      } else {
        body = renderNginxHttp((http) => {
          http.comment(`NGINX OSS passive health check; active HTTP probe on ${path} requires NGINX Plus.`);
          http.sub("upstream", ["api_backend"], "u", (u) => {
            u.d("server", "api-1:8080", `max_fails=${unhealthy}`, `fail_timeout=${interval * 3}s`);
            u.d("server", "api-2:8080", `max_fails=${unhealthy}`, `fail_timeout=${interval * 3}s`);
            u.d("keepalive", 32);
          });
        });
      }
      return gatewayOut(gw, body, "gateway-health-check", { path, intervalSec: interval });
    }),
  }),
};
void splitList;
