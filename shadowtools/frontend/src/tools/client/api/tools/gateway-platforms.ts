/* API Tools, gateway group part 1: multi-gateway route/config generators and platform-specific configs
 * (Nginx, Kong, Spring Cloud Gateway, Apache APISIX, Traefik, Envoy, Reverse Proxy). */
import { defineTool, fail, fromForm, out, splitList, type ApiToolMap } from "../core/spec";
import {
  A,
  B,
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
  gwPath,
  gwUrl,
  ngxQuote,
  parseTargets,
  renderNginxHttp,
  urlHostPort,
  yml,
  type GatewayPlatform,
} from "../core/gateway";

interface RouteSpec {
  id: string;
  path: string;
  upstream: URL;
  methods: string[];
  stripPrefix: boolean;
}

function parseRouteSpecs(raw: string): RouteSpec[] {
  const routes: RouteSpec[] = [];
  let idx = 0;
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const parts = trimmed.split(/\s+/);
    if (parts.length < 3)
      fail("BAD_ROUTE", [
        "Each route line must be `id /path http://upstream:port [METHODS]`.",
        "បន្ទាត់ផ្លូវនីមួយៗត្រូវជា `id /path http://upstream:port [METHODS]`។",
      ]);
    const [id, path, target, methodsRaw] = parts;
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,62}$/.test(id))
      fail("BAD_ROUTE", ["Invalid route id `{id}`.", "id ផ្លូវ `{id}` មិនត្រឹមត្រូវ។"], { id: id.slice(0, 40) });
    if (!/^\/[A-Za-z0-9._~/%:@+=,*-]{0,200}$/.test(path) || path.includes(".."))
      fail("BAD_ROUTE", ["Invalid route path `{p}`.", "ផ្លូវ `{p}` មិនត្រឹមត្រូវ។"], { p: path.slice(0, 60) });
    let u: URL;
    try {
      u = new URL(target);
      if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("scheme");
      if (u.username || u.password) throw new Error("creds");
    } catch {
      return fail("BAD_ROUTE", ["Invalid upstream URL `{u}` in route `{id}`.", "URL upstream `{u}` មិនត្រឹមត្រូវក្នុងផ្លូវ `{id}`។"], {
        u: target.slice(0, 60),
        id,
      });
    }
    const methods = methodsRaw
      ? methodsRaw
          .split(",")
          .map((m) => m.trim().toUpperCase())
          .filter(Boolean)
      : ["GET", "POST", "PUT", "DELETE"];
    for (const m of methods)
      if (!/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(m))
        fail("BAD_ROUTE", ["Unsupported method `{m}`.", "វិធីសាស្ត្រ `{m}` មិនគាំទ្រ។"], { m });
    routes.push({ id, path, upstream: u, methods: [...new Set(methods)], stripPrefix: true });
    idx++;
    if (idx > 50) fail("TOO_MANY_ROUTES", ["At most 50 routes per configuration.", "អតិបរមា 50 ផ្លូវក្នុងមួយការកំណត់។"]);
  }
  if (!routes.length) fail("BAD_ROUTE", ["Enter at least one route line.", "សូមបញ្ចូលបន្ទាត់ផ្លូវយ៉ាងតិចមួយ។"]);
  return routes;
}

function buildRouteForPlatform(gw: GatewayPlatform, host: string, r: RouteSpec, tls: boolean): string {
  const hp = urlHostPort(r.upstream);
  if (gw === "kong") {
    return yml({
      _format_version: "3.0",
      services: [
        {
          name: r.id,
          url: r.upstream.href.replace(/\/$/, ""),
          routes: [
            {
              name: `${r.id}-route`,
              hosts: [host],
              paths: [r.path],
              methods: r.methods,
              strip_path: r.stripPrefix,
              protocols: tls ? ["https"] : ["http", "https"],
            },
          ],
        },
      ],
    });
  }
  if (gw === "apisix") {
    return yml({
      routes: [
        {
          id: r.id,
          name: r.id,
          host,
          uri: `${r.path.replace(/\/$/, "")}/*`,
          methods: r.methods,
          ...(r.stripPrefix ? { plugins: { "proxy-rewrite": { regex_uri: [`^${r.path.replace(/\/$/, "")}/(.*)`, "/$1"] } } } : {}),
          upstream: { type: "roundrobin", scheme: hp.scheme, nodes: { [`${hp.host}:${hp.port}`]: 1 } },
        },
      ],
    });
  }
  if (gw === "traefik") {
    const middlewares = r.stripPrefix ? [`${r.id}-strip`] : [];
    return yml({
      http: {
        routers: {
          [r.id]: {
            rule: `Host(\`${host}\`) && PathPrefix(\`${r.path}\`)`,
            entryPoints: [tls ? "websecure" : "web"],
            service: r.id,
            ...(tls ? { tls: {} } : {}),
            ...(middlewares.length ? { middlewares } : {}),
          },
        },
        services: { [r.id]: { loadBalancer: { servers: [{ url: r.upstream.href.replace(/\/$/, "") }] } } },
        ...(r.stripPrefix ? { middlewares: { [`${r.id}-strip`]: { stripPrefix: { prefixes: [r.path] } } } } : {}),
      },
    });
  }
  if (gw === "envoy") {
    return yml({
      static_resources: {
        listeners: [
          {
            name: "api_listener",
            address: { socket_address: { address: "0.0.0.0", port_value: tls ? 8443 : 8080 } },
            filter_chains: [
              {
                filters: [
                  {
                    name: "envoy.filters.network.http_connection_manager",
                    typed_config: {
                      "@type": "type.googleapis.com/envoy.extensions.filters.network.http_connection_manager.v3.HttpConnectionManager",
                      stat_prefix: "ingress_http",
                      route_config: {
                        name: "local_route",
                        virtual_hosts: [
                          {
                            name: r.id,
                            domains: [host],
                            routes: [
                              {
                                match: { prefix: r.path },
                                route: { cluster: `${r.id}_cluster`, ...(r.stripPrefix ? { prefix_rewrite: "/" } : {}) },
                              },
                            ],
                          },
                        ],
                      },
                      http_filters: [
                        {
                          name: "envoy.filters.http.router",
                          typed_config: { "@type": "type.googleapis.com/envoy.extensions.filters.http.router.v3.Router" },
                        },
                      ],
                    },
                  },
                ],
              },
            ],
          },
        ],
        clusters: [
          {
            name: `${r.id}_cluster`,
            type: "STRICT_DNS",
            connect_timeout: "5s",
            lb_policy: "ROUND_ROBIN",
            load_assignment: {
              cluster_name: `${r.id}_cluster`,
              endpoints: [{ lb_endpoints: [{ endpoint: { address: { socket_address: { address: hp.host, port_value: hp.port } } } }] }],
            },
          },
        ],
      },
    });
  }
  if (gw === "spring-cloud-gateway") {
    return yml({
      spring: {
        cloud: {
          gateway: {
            routes: [
              {
                id: r.id,
                uri: r.upstream.href.replace(/\/$/, ""),
                predicates: [`Host=${host}`, `Path=${r.path.replace(/\/$/, "")}/**`, `Method=${r.methods.join(",")}`],
                filters: r.stripPrefix ? [`StripPrefix=${r.path.split("/").filter(Boolean).length}`] : [],
              },
            ],
          },
        },
      },
    });
  }
  return renderNginxHttp((http) => {
    http.sub("upstream", [`${r.id}_upstream`], "u", (u) => {
      u.d("server", `${hp.host}:${hp.port}`);
      u.d("keepalive", 32);
    });
    addNginxServer(http, host, tls, (srv) => {
      srv.sub("location", [`${r.path.replace(/\/$/, "")}/`], "l", (loc) => {
        loc.d("limit_except", ...r.methods, "{ deny all; }").comment("Allow only configured methods");
        loc.d("proxy_http_version", "1.1");
        loc.d("proxy_set_header", "Host", "$host");
        loc.d("proxy_set_header", "X-Real-IP", "$remote_addr");
        loc.d("proxy_set_header", "X-Forwarded-For", "$proxy_add_x_forwarded_for");
        loc.d("proxy_set_header", "X-Forwarded-Proto", "$scheme");
        loc.d("proxy_pass", `${hp.scheme}://${r.id}_upstream${r.stripPrefix ? "/" : ""}`);
      });
    });
  });
}

const DEFAULT_ROUTES =
  "users /v1/users http://users-svc:8080 GET,POST,PUT,DELETE\norders /v1/orders http://orders-svc:8081 GET,POST\nbilling /v1/billing http://billing-svc:8082 GET,POST";

export const GATEWAY_PLATFORM_TOOLS: ApiToolMap = {
  "api-gateway-route-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត API Gateway Route",
    desc: [
      "Generates a single API gateway route definition (host, path prefix, allowed methods, prefix stripping and upstream target) for Kong, APISIX, Traefik, Envoy, Nginx or Spring Cloud Gateway.",
      "បង្កើតនិយមន័យ route API gateway មួយ (host បុព្វបទផ្លូវ វិធីសាស្ត្រដែលអនុញ្ញាត ការកាត់បុព្វបទ និង upstream) សម្រាប់ Kong, APISIX, Traefik, Envoy, Nginx ឬ Spring Cloud Gateway។",
    ],
    use: [
      "Add a new service route to your API gateway without memorising each vendor's YAML or block syntax.",
      "បន្ថែម route សេវាថ្មីទៅ API gateway ដោយមិនចាំវាក្យសម្ពន្ធ YAML ឬ block របស់អ្នកផ្គត់ផ្គង់នីមួយៗ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      GW_PLATFORM_OPT,
      T("name", "orders-api", "Route and service identifier.", "អត្តសញ្ញាណ route និងសេវា។"),
      T("host", "api.example.com", "Public API hostname.", "ឈ្មោះម៉ាស៊ីន API សាធារណៈ។"),
      T("path", "/v1/orders", "Public URL path prefix.", "បុព្វបទផ្លូវ URL សាធារណៈ។"),
      T("upstream", "http://orders-svc:8080", "Upstream service http(s) URL.", "URL http(s) នៃសេវា upstream ។"),
      T("methods", "GET,POST,PUT,DELETE", "Allowed HTTP methods, comma separated.", "វិធីសាស្ត្រ HTTP ដែលអនុញ្ញាត បំបែកដោយក្បៀស។"),
      B("stripPrefix", true, "Strip the route path prefix before forwarding upstream.", "កាត់បុព្វបទផ្លូវចេញមុនបញ្ជូនទៅ upstream ។"),
      B("tls", true, "Expose the route on HTTPS/TLS.", "បើក route លើ HTTPS/TLS ។"),
    ],
    samples: [
      { options: { gateway: "kong" } },
      {
        options: {
          gateway: "envoy",
          name: "payments",
          host: "pay.example.com",
          path: "/v2/payments",
          upstream: "http://payments:9000",
          methods: "GET,POST",
          stripPrefix: false,
          tls: true,
        },
      },
    ],
    limits: GW_LIMIT,
    related: ["api-gateway-configuration-generator", "api-path-rewrite-generator", "api-routing-rule-generator"],
    run: fromForm((o) => {
      const gw = o.choice("gateway", ["kong", "apisix", "traefik", "envoy", "nginx", "spring-cloud-gateway"] as const, "kong");
      const r: RouteSpec = {
        id: gwIdent(o, "name", "orders-api"),
        path: gwPath(o, "path", "/v1/orders"),
        upstream: gwUrl(o, "upstream", "http://orders-svc:8080"),
        methods: gwMethods(o, "methods", "GET,POST,PUT,DELETE"),
        stripPrefix: o.bool("stripPrefix", true),
      };
      const host = gwHost(o, "host", "api.example.com");
      const tls = o.bool("tls", true);
      if (gw === "nginx") {
        const hp = urlHostPort(r.upstream);
        const cfg = renderNginxHttp((http) => {
          http.sub("upstream", [`${r.id}_upstream`], "u", (u) => {
            u.d("server", `${hp.host}:${hp.port}`);
            u.d("keepalive", 32);
          });
          addNginxServer(http, host, tls, (srv) => {
            srv.sub("location", [`${r.path.replace(/\/$/, "")}/`], "l", (loc) => {
              loc.d("proxy_http_version", "1.1");
              loc.d("proxy_set_header", "Host", "$host");
              loc.d("proxy_set_header", "X-Real-IP", "$remote_addr");
              loc.d("proxy_set_header", "X-Forwarded-For", "$proxy_add_x_forwarded_for");
              loc.d("proxy_set_header", "X-Forwarded-Proto", "$scheme");
              loc.d("proxy_pass", `${hp.scheme}://${r.id}_upstream${r.stripPrefix ? "/" : ""}`);
            });
          });
        });
        return gatewayOut(gw, cfg, "gateway-route", { route: r.id });
      }
      return gatewayOut(gw, buildRouteForPlatform(gw, host, r, tls), "gateway-route", { route: r.id });
    }),
  }),

  "api-gateway-configuration-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត API Gateway Configuration",
    desc: [
      "Generates a complete multi-route API gateway configuration with global timeouts, rate limits and security defaults for Kong, APISIX, Traefik, Envoy, Nginx or Spring Cloud Gateway.",
      "បង្កើតការកំណត់ API gateway ច្រើនផ្លូវពេញលេញជាមួយ timeout សកល ដែនកំណត់អត្រា និងលំនាំដើមសុវត្ថិភាពសម្រាប់ Kong, APISIX, Traefik, Envoy, Nginx ឬ Spring Cloud Gateway។",
    ],
    use: [
      "Bootstrap a gateway config from a list of microservices (`id /path http://service:port METHODS`).",
      "ចាប់ផ្ដើមការកំណត់ gateway ពីបញ្ជី microservice (`id /path http://service:port METHODS`)។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      GW_PLATFORM_OPT,
      T("host", "api.example.com", "Public gateway hostname.", "ឈ្មោះម៉ាស៊ីន gateway សាធារណៈ។"),
      A(
        "routes",
        DEFAULT_ROUTES,
        "Routes, one per line: `id /path http://host:port GET,POST`.",
        "ផ្លូវ មួយបន្ទាត់ក្នុងមួយផ្លូវ៖ `id /path http://host:port GET,POST`។",
      ),
      N("rateLimitPerMinute", 120, 0, 1_000_000, "Global per-IP requests per minute (0 disables).", "ចំនួនសំណើក្នុងមួយនាទីក្នុងមួយ IP (0 បិទ)។"),
      N("timeoutMs", 10000, 100, 300000, "Upstream read timeout in milliseconds.", "timeout អាន upstream គិតជាមិល្លីវិនាទី។"),
      B("tls", true, "Serve over HTTPS/TLS.", "ផ្ដល់សេវាលើ HTTPS/TLS ។"),
    ],
    samples: [
      { options: { gateway: "kong" } },
      { options: { gateway: "spring-cloud-gateway", host: "edge.shop.example", rateLimitPerMinute: 300, timeoutMs: 5000 } },
    ],
    limits: GW_LIMIT,
    related: ["api-gateway-route-generator", "api-gateway-security-configuration-generator", "kong-api-gateway-configuration-generator"],
    run: fromForm((o) => {
      const gw = o.choice("gateway", ["kong", "apisix", "traefik", "envoy", "nginx", "spring-cloud-gateway"] as const, "kong");
      const host = gwHost(o, "host", "api.example.com");
      const routes = parseRouteSpecs(o.str("routes", DEFAULT_ROUTES) ?? DEFAULT_ROUTES);
      const rl = o.int("rateLimitPerMinute", 120, 0, 1_000_000);
      const timeoutMs = o.int("timeoutMs", 10000, 100, 300000);
      const tls = o.bool("tls", true);
      let body: string;
      if (gw === "kong") {
        body = yml({
          _format_version: "3.0",
          services: routes.map((r) => ({
            name: r.id,
            url: r.upstream.href.replace(/\/$/, ""),
            read_timeout: timeoutMs,
            write_timeout: timeoutMs,
            connect_timeout: Math.min(5000, timeoutMs),
            routes: [
              {
                name: `${r.id}-route`,
                hosts: [host],
                paths: [r.path],
                methods: r.methods,
                strip_path: true,
                protocols: tls ? ["https"] : ["http", "https"],
              },
            ],
          })),
          ...(rl > 0 ? { plugins: [{ name: "rate-limiting", config: { minute: rl, policy: "local", limit_by: "ip" } }] } : {}),
        });
      } else if (gw === "apisix") {
        body = yml({
          routes: routes.map((r) => {
            const hp = urlHostPort(r.upstream);
            return {
              id: r.id,
              host,
              uri: `${r.path.replace(/\/$/, "")}/*`,
              methods: r.methods,
              ...(rl > 0 ? { plugins: { "limit-count": { count: rl, time_window: 60, key: "remote_addr", rejected_code: 429 } } } : {}),
              upstream: {
                type: "roundrobin",
                scheme: hp.scheme,
                timeout: {
                  connect: Math.min(5, Math.ceil(timeoutMs / 1000)),
                  send: Math.ceil(timeoutMs / 1000),
                  read: Math.ceil(timeoutMs / 1000),
                },
                nodes: { [`${hp.host}:${hp.port}`]: 1 },
              },
            };
          }),
        });
      } else if (gw === "traefik") {
        const routers: Record<string, unknown> = {};
        const services: Record<string, unknown> = {};
        const middlewares: Record<string, unknown> = {};
        if (rl > 0) middlewares["global-rate-limit"] = { rateLimit: { average: rl, period: "1m", burst: Math.max(1, Math.round(rl / 5)) } };
        for (const r of routes) {
          middlewares[`${r.id}-strip`] = { stripPrefix: { prefixes: [r.path] } };
          routers[r.id] = {
            rule: `Host(\`${host}\`) && PathPrefix(\`${r.path}\`)`,
            entryPoints: [tls ? "websecure" : "web"],
            service: r.id,
            ...(tls ? { tls: {} } : {}),
            middlewares: [rl > 0 ? "global-rate-limit" : "", `${r.id}-strip`].filter(Boolean),
          };
          services[r.id] = { loadBalancer: { servers: [{ url: r.upstream.href.replace(/\/$/, "") }] } };
        }
        body = yml({ http: { routers, services, middlewares } });
      } else if (gw === "envoy") {
        const secs = `${Math.max(0.1, timeoutMs / 1000)}s`;
        body = yml({
          static_resources: {
            listeners: [
              {
                name: "gateway_listener",
                address: { socket_address: { address: "0.0.0.0", port_value: tls ? 8443 : 8080 } },
                filter_chains: [
                  {
                    filters: [
                      {
                        name: "envoy.filters.network.http_connection_manager",
                        typed_config: {
                          "@type": "type.googleapis.com/envoy.extensions.filters.network.http_connection_manager.v3.HttpConnectionManager",
                          stat_prefix: "ingress_http",
                          route_config: {
                            name: "gateway_routes",
                            virtual_hosts: [
                              {
                                name: "api_gateway",
                                domains: [host],
                                routes: routes.map((r) => ({
                                  match: { prefix: r.path },
                                  route: { cluster: `${r.id}_cluster`, timeout: secs, prefix_rewrite: "/" },
                                })),
                              },
                            ],
                          },
                          http_filters: [
                            {
                              name: "envoy.filters.http.router",
                              typed_config: { "@type": "type.googleapis.com/envoy.extensions.filters.http.router.v3.Router" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                ],
              },
            ],
            clusters: routes.map((r) => {
              const hp = urlHostPort(r.upstream);
              return {
                name: `${r.id}_cluster`,
                type: "STRICT_DNS",
                connect_timeout: "5s",
                lb_policy: "ROUND_ROBIN",
                load_assignment: {
                  cluster_name: `${r.id}_cluster`,
                  endpoints: [{ lb_endpoints: [{ endpoint: { address: { socket_address: { address: hp.host, port_value: hp.port } } } }] }],
                },
              };
            }),
          },
        });
      } else if (gw === "spring-cloud-gateway") {
        body = yml({
          spring: {
            cloud: {
              gateway: {
                httpclient: { connectTimeout: Math.min(5000, timeoutMs), responseTimeout: `${timeoutMs}ms` },
                routes: routes.map((r) => ({
                  id: r.id,
                  uri: r.upstream.href.replace(/\/$/, ""),
                  predicates: [`Host=${host}`, `Path=${r.path.replace(/\/$/, "")}/**`, `Method=${r.methods.join(",")}`],
                  filters: [`StripPrefix=${r.path.split("/").filter(Boolean).length}`],
                })),
              },
            },
          },
        });
      } else {
        const readSec = `${Math.max(1, Math.ceil(timeoutMs / 1000))}s`;
        body = renderNginxHttp((http) => {
          if (rl > 0) http.d("limit_req_zone", "$binary_remote_addr", "zone=api_gw:10m", `rate=${rl}r/m`);
          for (const r of routes) {
            const hp = urlHostPort(r.upstream);
            http.sub("upstream", [`${r.id}_upstream`], "u", (u) => {
              u.d("server", `${hp.host}:${hp.port}`);
              u.d("keepalive", 32);
            });
          }
          addNginxServer(http, host, tls, (srv) => {
            srv.d("proxy_connect_timeout", "5s");
            srv.d("proxy_read_timeout", readSec);
            srv.d("proxy_send_timeout", readSec);
            for (const r of routes) {
              const hp = urlHostPort(r.upstream);
              srv.sub("location", [`${r.path.replace(/\/$/, "")}/`], "l", (loc) => {
                if (rl > 0) {
                  loc.d("limit_req", "zone=api_gw", `burst=${Math.max(1, Math.round(rl / 5))}`, "nodelay");
                  loc.d("limit_req_status", 429);
                }
                loc.d("proxy_http_version", "1.1");
                loc.d("proxy_set_header", "Connection", '""');
                loc.d("proxy_set_header", "Host", "$host");
                loc.d("proxy_set_header", "X-Real-IP", "$remote_addr");
                loc.d("proxy_set_header", "X-Forwarded-For", "$proxy_add_x_forwarded_for");
                loc.d("proxy_set_header", "X-Forwarded-Proto", "$scheme");
                loc.d("proxy_pass", `${hp.scheme}://${r.id}_upstream/`);
              });
            }
          });
        });
      }
      return gatewayOut(gw, body, "api-gateway", { routes: routes.length });
    }),
  }),

  "nginx-api-gateway-configuration-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត Nginx API Gateway Configuration",
    desc: [
      "Generates an Nginx API gateway configuration using the shared Nginx directive builder: upstream keepalive pools, TLS 1.2/1.3, rate limiting, JSON error responses and per-service locations.",
      "បង្កើតការកំណត់ Nginx API gateway ដោយប្រើ Nginx directive builder រួម៖ upstream keepalive pool, TLS 1.2/1.3 ដែនកំណត់អត្រា ការឆ្លើយតបកំហុស JSON និង location តាមសេវា។",
    ],
    use: [
      "Deploy Nginx as a lightweight API gateway with clean JSON error responses and keepalive upstream pools.",
      "ដាក់ពង្រាយ Nginx ជា API gateway ស្រាលជាមួយការឆ្លើយតបកំហុស JSON ស្អាត និង keepalive upstream pool ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "code" },
    options: [
      T("host", "api.example.com", "Public server_name.", "server_name សាធារណៈ។"),
      A("routes", DEFAULT_ROUTES, "Routes (`id /path http://host:port METHODS`).", "ផ្លូវ (`id /path http://host:port METHODS`)។"),
      N("rateLimitRps", 20, 0, 100000, "Per-IP rate limit in requests/second (0 disables).", "ដែនកំណត់អត្រាក្នុងមួយ IP គិតជាសំណើ/វិនាទី (0 បិទ)។"),
      N("maxBodyMb", 2, 1, 1024, "client_max_body_size in megabytes.", "client_max_body_size គិតជាមេហ្គាបៃ។"),
      B("tls", true, "Listen on 443 with TLS 1.2/1.3 and HTTP/2.", "ស្តាប់លើ port 443 ជាមួយ TLS 1.2/1.3 និង HTTP/2 ។"),
      B("jsonErrors", true, "Return JSON payloads for 429/502/503/504 errors.", "ត្រឡប់ JSON សម្រាប់កំហុស 429/502/503/504 ។"),
    ],
    samples: [{ options: {} }, { options: { host: "gw.internal", rateLimitRps: 50, maxBodyMb: 10, tls: false, jsonErrors: true } }],
    limits: GW_LIMIT,
    related: [
      "api-gateway-configuration-generator",
      "api-reverse-proxy-configuration-generator",
      "api-load-balancing-configuration-generator",
    ],
    verify: { label: ["Validate syntax with nginx -t", "ផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធដោយ nginx -t"], command: "nginx -t -c /etc/nginx/nginx.conf" },
    run: fromForm((o) => {
      const host = gwHost(o, "host", "api.example.com");
      const routes = parseRouteSpecs(o.str("routes", DEFAULT_ROUTES) ?? DEFAULT_ROUTES);
      const rps = o.int("rateLimitRps", 20, 0, 100000);
      const mb = o.int("maxBodyMb", 2, 1, 1024);
      const tls = o.bool("tls", true);
      const jsonErr = o.bool("jsonErrors", true);
      const cfg = renderNginxHttp((http) => {
        if (rps > 0) http.d("limit_req_zone", "$binary_remote_addr", "zone=api_limit:10m", `rate=${rps}r/s`);
        for (const r of routes) {
          const hp = urlHostPort(r.upstream);
          http.sub("upstream", [`${r.id}_backend`], "u", (u) => {
            u.d("server", `${hp.host}:${hp.port}`);
            u.d("keepalive", 64);
          });
        }
        addNginxServer(http, host, tls, (srv) => {
          srv.d("client_max_body_size", `${mb}m`);
          srv.d("add_header", "X-Content-Type-Options", "nosniff", "always");
          srv.d("add_header", "X-Request-Id", "$request_id", "always");
          if (jsonErr) {
            srv.d("error_page", 429, "=@err_429");
            srv.d("error_page", 502, 503, 504, "=@err_5xx");
            srv.sub("location", ["=", "@err_429"], "l", (l) => {
              l.d("default_type", "application/json");
              l.d("return", 429, ngxQuote('{"error":"too_many_requests"}'));
            });
            srv.sub("location", ["=", "@err_5xx"], "l", (l) => {
              l.d("default_type", "application/json");
              l.d("return", 503, ngxQuote('{"error":"upstream_unavailable"}'));
            });
          }
          for (const r of routes) {
            const hp = urlHostPort(r.upstream);
            srv.sub("location", [`${r.path.replace(/\/$/, "")}/`], "l", (loc) => {
              if (rps > 0) {
                loc.d("limit_req", "zone=api_limit", `burst=${Math.max(2, rps * 2)}`, "nodelay");
                loc.d("limit_req_status", 429);
              }
              loc.d("proxy_http_version", "1.1");
              loc.d("proxy_set_header", "Connection", '""');
              loc.d("proxy_set_header", "Host", "$host");
              loc.d("proxy_set_header", "X-Request-Id", "$request_id");
              loc.d("proxy_set_header", "X-Forwarded-For", "$proxy_add_x_forwarded_for");
              loc.d("proxy_set_header", "X-Forwarded-Proto", "$scheme");
              loc.d("proxy_pass", `${hp.scheme}://${r.id}_backend/`);
            });
          }
        });
      });
      return out(cfg, "nginx-api-gateway.conf", "text/plain", { routes: routes.length });
    }),
  }),

  "kong-api-gateway-configuration-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត Kong API Gateway Configuration",
    desc: [
      'Generates a Kong DB-less declarative `kong.yaml` (`_format_version: "3.0"`) with services, routes, upstreams, targets, healthchecks and optional plugins.',
      'បង្កើតឯកសារ Kong DB-less `kong.yaml` (`_format_version: "3.0"`) ជាមួយ services, routes, upstreams, targets, healthchecks និង plugins ជម្រើស។',
    ],
    use: [
      "Generate a ready-to-import Kong 3.x declarative config for `deck gateway sync` or DB-less mode.",
      "បង្កើតការកំណត់ Kong 3.x declarative សម្រាប់ `deck gateway sync` ឬ DB-less mode ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      T("name", "orders-service", "Kong service and upstream name.", "ឈ្មោះ service និង upstream របស់ Kong ។"),
      T("host", "api.example.com", "Public route host.", "host ផ្លូវសាធារណៈ។"),
      T("path", "/v1/orders", "Public route path prefix.", "បុព្វបទផ្លូវសាធារណៈ។"),
      A(
        "targets",
        "orders-1:8080 weight=100\norders-2:8080 weight=100",
        "Upstream targets (`host:port [weight=N]`).",
        "គោលដៅ upstream (`host:port [weight=N]`)។",
      ),
      T("methods", "GET,POST,PUT,DELETE", "Allowed HTTP methods.", "វិធីសាស្ត្រ HTTP ដែលអនុញ្ញាត។"),
      B("stripPath", true, "Strip matched path prefix.", "កាត់បុព្វបទផ្លូវដែលត្រូវគ្នា។"),
      N("rateLimitPerMinute", 100, 0, 1_000_000, "Per-minute rate limit plugin (0 disables).", "ដែនកំណត់អត្រាក្នុងមួយនាទី (0 បិទ)។"),
      B("correlationId", true, "Enable the correlation-id plugin.", "បើក plugin correlation-id ។"),
    ],
    samples: [
      { options: {} },
      { options: { name: "catalog", host: "shop.example.com", path: "/v2/catalog", rateLimitPerMinute: 250, stripPath: false } },
    ],
    limits: GW_LIMIT,
    related: ["api-gateway-configuration-generator", "api-gateway-rate-limit-generator", "api-gateway-health-check-generator"],
    verify: { label: ["Validate declarative config with decK", "ផ្ទៀងផ្ទាត់ការកំណត់ជាមួយ decK"], command: "deck file validate -s kong.yaml" },
    run: fromForm((o) => {
      const name = gwIdent(o, "name", "orders-service");
      const host = gwHost(o, "host", "api.example.com");
      const path = gwPath(o, "path", "/v1/orders");
      const targets = parseTargets(o.str("targets", "orders-1:8080 weight=100\norders-2:8080 weight=100") ?? "");
      const methods = gwMethods(o, "methods", "GET,POST,PUT,DELETE");
      const strip = o.bool("stripPath", true);
      const rl = o.int("rateLimitPerMinute", 100, 0, 1_000_000);
      const corr = o.bool("correlationId", true);
      const plugins: unknown[] = [];
      if (rl > 0)
        plugins.push({ name: "rate-limiting", config: { minute: rl, policy: "local", limit_by: "ip", hide_client_headers: false } });
      if (corr)
        plugins.push({ name: "correlation-id", config: { header_name: "X-Request-ID", generator: "uuid#counter", echo_downstream: true } });
      const doc = {
        _format_version: "3.0",
        _transform: true,
        upstreams: [
          {
            name: `${name}-upstream`,
            algorithm: "round-robin",
            healthchecks: {
              active: { http_path: "/health", healthy: { interval: 10, successes: 2 }, unhealthy: { interval: 5, http_failures: 3 } },
            },
            targets: targets.map((t) => ({ target: `${t.host}:${t.port}`, weight: t.weight })),
          },
        ],
        services: [
          {
            name,
            protocol: "http",
            host: `${name}-upstream`,
            port: 80,
            retries: 2,
            connect_timeout: 5000,
            read_timeout: 15000,
            write_timeout: 15000,
            routes: [{ name: `${name}-route`, hosts: [host], paths: [path], methods, strip_path: strip, protocols: ["https"] }],
            ...(plugins.length ? { plugins } : {}),
          },
        ],
      };
      return out(yml(doc), "kong.yaml", "application/yaml", { targets: targets.length });
    }),
  }),

  "spring-cloud-gateway-configuration-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត Spring Cloud Gateway Configuration",
    desc: [
      "Generates Spring Cloud Gateway `application.yml` routes with Host/Path/Method predicates, StripPrefix, Retry, CircuitBreaker and HTTP client timeouts.",
      "បង្កើត routes Spring Cloud Gateway `application.yml` ជាមួយ predicates Host/Path/Method, StripPrefix, Retry, CircuitBreaker និង timeout របស់ HTTP client ។",
    ],
    use: [
      "Configure Spring Boot 3 / Spring Cloud Gateway routes without wrestling with YAML indentation or filter names.",
      "កំណត់រចនាសម្ពន្ធ routes Spring Boot 3 / Spring Cloud Gateway ដោយមិនខ្វល់អំពីការចូលបន្ទាត់ YAML ឬឈ្មោះ filter ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      T("host", "api.example.com", "Public Host predicate.", "Host predicate សាធារណៈ។"),
      A("routes", DEFAULT_ROUTES, "Routes (`id /path http://host:port METHODS`).", "ផ្លូវ (`id /path http://host:port METHODS`)។"),
      N("connectTimeoutMs", 3000, 100, 60000, "HTTP client connect timeout (ms).", "timeout តភ្ជាប់ HTTP client (ms)។"),
      N("responseTimeoutMs", 10000, 100, 300000, "HTTP client response timeout (ms).", "timeout ឆ្លើយតប HTTP client (ms)។"),
      B(
        "circuitBreaker",
        true,
        "Attach a Resilience4j CircuitBreaker filter per route.",
        "ភ្ជាប់ filter CircuitBreaker របស់ Resilience4j តាមផ្លូវនីមួយៗ។",
      ),
      B("retryGet", true, "Retry safe GET calls on 502/503/504.", "សាកល្បងឡើងវិញលើ GET ដែលមានសុវត្ថិភាពពេល 502/503/504 ។"),
    ],
    samples: [
      { options: {} },
      { options: { host: "gw.acme.example", connectTimeoutMs: 2000, responseTimeoutMs: 8000, circuitBreaker: false, retryGet: true } },
    ],
    limits: GW_LIMIT,
    related: ["api-gateway-configuration-generator", "api-gateway-retry-generator", "api-circuit-breaker-configuration-generator"],
    run: fromForm((o) => {
      const host = gwHost(o, "host", "api.example.com");
      const routes = parseRouteSpecs(o.str("routes", DEFAULT_ROUTES) ?? DEFAULT_ROUTES);
      const connect = o.int("connectTimeoutMs", 3000, 100, 60000);
      const response = o.int("responseTimeoutMs", 10000, 100, 300000);
      const cb = o.bool("circuitBreaker", true);
      const retry = o.bool("retryGet", true);
      const doc = {
        spring: {
          cloud: {
            gateway: {
              httpclient: { connectTimeout: connect, responseTimeout: `${response}ms` },
              defaultFilters: ["SecureHeaders"],
              routes: routes.map((r) => {
                const filters: unknown[] = [`StripPrefix=${r.path.split("/").filter(Boolean).length}`];
                if (cb) filters.push({ name: "CircuitBreaker", args: { name: `${r.id}Cb`, fallbackUri: `forward:/fallback/${r.id}` } });
                if (retry)
                  filters.push({
                    name: "Retry",
                    args: { retries: 2, statuses: ["BAD_GATEWAY", "SERVICE_UNAVAILABLE", "GATEWAY_TIMEOUT"], methods: ["GET"] },
                  });
                return {
                  id: r.id,
                  uri: r.upstream.href.replace(/\/$/, ""),
                  predicates: [`Host=${host}`, `Path=${r.path.replace(/\/$/, "")}/**`, `Method=${r.methods.join(",")}`],
                  filters,
                };
              }),
            },
          },
        },
      };
      return out(yml(doc), "application-gateway.yml", "application/yaml", { routes: routes.length });
    }),
  }),

  "apache-apisix-configuration-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត Apache APISIX Configuration",
    desc: [
      "Generates an Apache APISIX standalone `apisix.yaml` configuration with routes, upstreams, proxy-rewrite, limit-count and Prometheus metrics plugins.",
      "បង្កើតការកំណត់ Apache APISIX standalone `apisix.yaml` ជាមួយ routes, upstreams, proxy-rewrite, limit-count និង plugin Prometheus metrics ។",
    ],
    use: [
      "Provision APISIX standalone mode configs cleanly with the required `#END` marker.",
      "រៀបចំការកំណត់ APISIX standalone mode ស្អាតជាមួយសញ្ញា `#END` ដែលតម្រូវ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      T("name", "orders", "Route and upstream identifier.", "អត្តសញ្ញាណ route និង upstream ។"),
      T("host", "api.example.com", "Public host match.", "host សាធារណៈដែលត្រូវគ្នា។"),
      T("path", "/v1/orders", "URI prefix.", "បុព្វបទ URI ។"),
      A(
        "targets",
        "orders-1:8080 weight=1\norders-2:8080 weight=1",
        "Upstream nodes (`host:port [weight=N]`).",
        "nodes upstream (`host:port [weight=N]`)។",
      ),
      S(
        "lb",
        ["roundrobin", "chash", "ewma", "least_conn"],
        "roundrobin",
        "APISIX load balancing algorithm.",
        "ក្បួនដោះស្រាយ load balancing របស់ APISIX ។",
      ),
      N("rateLimitPerMinute", 120, 0, 1_000_000, "limit-count requests per 60s (0 disables).", "ចំនួនសំណើ limit-count ក្នុង 60s (0 បិទ)។"),
      B("prometheus", true, "Enable the prometheus metrics plugin.", "បើក plugin prometheus metrics ។"),
    ],
    samples: [
      { options: {} },
      {
        options: {
          name: "search",
          host: "search.example.com",
          path: "/v1/search",
          lb: "least_conn",
          rateLimitPerMinute: 600,
          prometheus: true,
        },
      },
    ],
    limits: GW_LIMIT,
    related: ["api-gateway-configuration-generator", "api-load-balancing-configuration-generator", "api-gateway-rate-limit-generator"],
    run: fromForm((o) => {
      const name = gwIdent(o, "name", "orders");
      const host = gwHost(o, "host", "api.example.com");
      const path = gwPath(o, "path", "/v1/orders");
      const targets = parseTargets(o.str("targets", "orders-1:8080 weight=1\norders-2:8080 weight=1") ?? "");
      const lb = o.choice("lb", ["roundrobin", "chash", "ewma", "least_conn"] as const, "roundrobin");
      const rl = o.int("rateLimitPerMinute", 120, 0, 1_000_000);
      const prom = o.bool("prometheus", true);
      const nodes: Record<string, number> = {};
      for (const t of targets) nodes[`${t.host}:${t.port}`] = t.weight;
      const plugins: Record<string, unknown> = { "proxy-rewrite": { regex_uri: [`^${path.replace(/\/$/, "")}/(.*)`, "/$1"] } };
      if (rl > 0) plugins["limit-count"] = { count: rl, time_window: 60, key_type: "var", key: "remote_addr", rejected_code: 429 };
      if (prom) plugins.prometheus = { prefer_name: true };
      const doc = {
        upstreams: [
          {
            id: `${name}_up`,
            name: `${name}_upstream`,
            type: lb,
            ...(lb === "chash" ? { key: "remote_addr" } : {}),
            nodes,
            timeout: { connect: 5, send: 15, read: 15 },
          },
        ],
        routes: [{ id: `${name}_route`, name, host, uri: `${path.replace(/\/$/, "")}/*`, upstream_id: `${name}_up`, plugins }],
      };
      return gatewayOut("apisix", yml(doc), "apisix", { nodes: targets.length });
    }),
  }),

  "traefik-api-route-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត Traefik API Route",
    desc: [
      "Generates a Traefik v3 dynamic file-provider YAML with HTTP router rule, TLS, StripPrefix, rateLimit, security headers and load-balanced backend servers.",
      "បង្កើត YAML dynamic file-provider របស់ Traefik v3 ជាមួយ router rule HTTP, TLS, StripPrefix, rateLimit ក្បាលសុវត្ថិភាព និងម៉ាស៊ីនមេ backend ។",
    ],
    use: [
      "Define Traefik routers, middlewares and services in YAML without mixing up rule expressions or middleware lists.",
      "កំណត់ router, middleware និង service របស់ Traefik ជា YAML ដោយមិនច្រឡំកន្សោម rule ឬបញ្ជី middleware ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      T("name", "orders-api", "Router and service name.", "ឈ្មោះ router និង service ។"),
      T("host", "api.example.com", "Host rule value.", "តម្លៃ Host rule ។"),
      T("path", "/v1/orders", "PathPrefix rule value.", "តម្លៃ PathPrefix rule ។"),
      A(
        "targets",
        "http://orders-1:8080\nhttp://orders-2:8080",
        "Backend server URLs, one per line.",
        "URL ម៉ាស៊ីនមេ backend មួយបន្ទាត់ក្នុងមួយ URL ។",
      ),
      B("stripPrefix", true, "Attach StripPrefix middleware.", "ភ្ជាប់ StripPrefix middleware ។"),
      B("tls", true, "Enable TLS on the websecure entrypoint.", "បើក TLS លើ entrypoint websecure ។"),
      N("rateLimitPerSecond", 50, 0, 100000, "Average requests/second (0 disables).", "សំណើមធ្យមក្នុងមួយវិនាទី (0 បិទ)។"),
    ],
    samples: [
      { options: {} },
      { options: { name: "billing", host: "billing.example.com", path: "/api/billing", stripPrefix: false, rateLimitPerSecond: 100 } },
    ],
    limits: GW_LIMIT,
    related: ["api-gateway-route-generator", "api-path-rewrite-generator", "api-gateway-cors-generator"],
    run: fromForm((o) => {
      const name = gwIdent(o, "name", "orders-api");
      const host = gwHost(o, "host", "api.example.com");
      const path = gwPath(o, "path", "/v1/orders");
      const rawUrls = splitList(o.str("targets", "http://orders-1:8080\nhttp://orders-2:8080") ?? "");
      if (!rawUrls.length) fail("INVALID_TARGET", ["Provide at least one backend URL.", "សូមផ្ដល់ URL backend យ៉ាងតិចមួយ។"]);
      const servers = rawUrls.map((raw) => {
        try {
          const u = new URL(raw);
          if ((u.protocol !== "http:" && u.protocol !== "https:") || u.username || u.password) throw new Error("bad");
          return { url: u.href.replace(/\/$/, "") };
        } catch {
          return fail("INVALID_URL", ["Invalid backend URL `{u}`.", "URL backend `{u}` មិនត្រឹមត្រូវ។"], { u: raw.slice(0, 60) });
        }
      });
      const strip = o.bool("stripPrefix", true);
      const tls = o.bool("tls", true);
      const rps = o.int("rateLimitPerSecond", 50, 0, 100000);
      const middlewares: Record<string, unknown> = {};
      const mList: string[] = [];
      if (strip) {
        middlewares[`${name}-strip`] = { stripPrefix: { prefixes: [path] } };
        mList.push(`${name}-strip`);
      }
      if (rps > 0) {
        middlewares[`${name}-ratelimit`] = { rateLimit: { average: rps, period: "1s", burst: Math.max(2, rps * 2) } };
        mList.push(`${name}-ratelimit`);
      }
      const doc = {
        http: {
          routers: {
            [name]: {
              rule: `Host(\`${host}\`) && PathPrefix(\`${path}\`)`,
              entryPoints: [tls ? "websecure" : "web"],
              service: name,
              ...(tls ? { tls: {} } : {}),
              ...(mList.length ? { middlewares: mList } : {}),
            },
          },
          services: {
            [name]: { loadBalancer: { passHostHeader: true, healthCheck: { path: "/health", interval: "10s", timeout: "3s" }, servers } },
          },
          ...(Object.keys(middlewares).length ? { middlewares } : {}),
        },
      };
      return out(yml(doc), "traefik-route.yaml", "application/yaml", { servers: servers.length });
    }),
  }),

  "envoy-api-route-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត Envoy API Route",
    desc: [
      "Generates an Envoy v3 static configuration with listener, HttpConnectionManager, virtual host route, retry/timeout policy and STRICT_DNS cluster.",
      "បង្កើតការកំណត់ Envoy v3 static ជាមួយ listener, HttpConnectionManager, virtual host route, គោលការណ៍ retry/timeout និង cluster STRICT_DNS ។",
    ],
    use: [
      "Scaffold a valid Envoy v3 YAML route and upstream cluster with typed_config URLs filled in correctly.",
      "បង្កើត route និង upstream cluster Envoy v3 YAML ត្រឹមត្រូវជាមួយ typed_config URLs ពេញលេញ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "yaml" },
    options: [
      T("name", "orders_api", "Virtual host and cluster base name.", "ឈ្មោះមូលដ្ឋាន virtual host និង cluster ។"),
      T("host", "api.example.com", "Virtual host domain.", "domain របស់ virtual host ។"),
      T("path", "/v1/orders", "Route prefix match.", "បុព្វបទ route ដែលត្រូវគ្នា។"),
      T("rewrite", "/", "Prefix rewrite sent to the cluster (empty keeps path).", "ការសរសេរបុព្វបទឡើងវិញផ្ញើទៅ cluster (ទទេរក្សាផ្លូវដើម)។"),
      A("targets", "orders-1:8080\norders-2:8080", "Cluster endpoints (`host:port`).", "endpoint cluster (`host:port`)។"),
      N("listenPort", 8080, 1, 65535, "Envoy listener port.", "port ស្តាប់របស់ Envoy ។"),
      N("timeoutSec", 10, 1, 300, "Per-route timeout in seconds.", "timeout ក្នុងមួយ route គិតជាវិនាទី។"),
    ],
    samples: [
      { options: {} },
      { options: { name: "inventory", host: "inv.example.com", path: "/api/inv", rewrite: "", listenPort: 10000, timeoutSec: 5 } },
    ],
    limits: GW_LIMIT,
    related: ["api-gateway-route-generator", "api-gateway-retry-generator", "api-gateway-health-check-generator"],
    verify: { label: ["Validate Envoy config mode", "ផ្ទៀងផ្ទាត់ការកំណត់ Envoy"], command: "envoy --mode validate -c envoy.yaml" },
    run: fromForm((o) => {
      const name = gwIdent(o, "name", "orders_api");
      const host = gwHost(o, "host", "api.example.com");
      const path = gwPath(o, "path", "/v1/orders");
      const rawRewrite = (o.str("rewrite", "/") ?? "/").trim();
      const rewrite = rawRewrite ? gwPath(o, "rewrite", "/") : "";
      const targets = parseTargets(o.str("targets", "orders-1:8080\norders-2:8080") ?? "");
      const port = o.int("listenPort", 8080, 1, 65535);
      const timeoutSec = o.int("timeoutSec", 10, 1, 300);
      const doc = {
        static_resources: {
          listeners: [
            {
              name: `${name}_listener`,
              address: { socket_address: { address: "0.0.0.0", port_value: port } },
              filter_chains: [
                {
                  filters: [
                    {
                      name: "envoy.filters.network.http_connection_manager",
                      typed_config: {
                        "@type": "type.googleapis.com/envoy.extensions.filters.network.http_connection_manager.v3.HttpConnectionManager",
                        stat_prefix: name,
                        route_config: {
                          name: `${name}_routes`,
                          virtual_hosts: [
                            {
                              name,
                              domains: [host],
                              routes: [
                                {
                                  match: { prefix: path },
                                  route: {
                                    cluster: `${name}_cluster`,
                                    timeout: `${timeoutSec}s`,
                                    ...(rewrite ? { prefix_rewrite: rewrite } : {}),
                                    retry_policy: {
                                      retry_on: "5xx,connect-failure,reset",
                                      num_retries: 2,
                                      per_try_timeout: `${Math.max(1, Math.floor(timeoutSec / 2))}s`,
                                    },
                                  },
                                },
                              ],
                            },
                          ],
                        },
                        http_filters: [
                          {
                            name: "envoy.filters.http.router",
                            typed_config: { "@type": "type.googleapis.com/envoy.extensions.filters.http.router.v3.Router" },
                          },
                        ],
                      },
                    },
                  ],
                },
              ],
            },
          ],
          clusters: [
            {
              name: `${name}_cluster`,
              type: "STRICT_DNS",
              connect_timeout: "5s",
              lb_policy: "ROUND_ROBIN",
              load_assignment: {
                cluster_name: `${name}_cluster`,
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
        },
      };
      return out(yml(doc), "envoy.yaml", "application/yaml", { endpoints: targets.length });
    }),
  }),

  "api-reverse-proxy-configuration-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត API Reverse Proxy Configuration",
    desc: [
      "Generates an API reverse proxy configuration with forwarding headers, WebSocket upgrade support, streaming/buffering control and timeouts for Nginx, Envoy, Traefik, Caddy or HAProxy.",
      "បង្កើតការកំណត់ reverse proxy API ជាមួយក្បាលបញ្ជូនបន្ត ការគាំទ្រ WebSocket upgrade ការគ្រប់គ្រង buffering/streaming និង timeout សម្រាប់ Nginx, Envoy, Traefik, Caddy ឬ HAProxy ។",
    ],
    use: [
      "Put a reverse proxy in front of an HTTP or WebSocket/SSE API service with clean X-Forwarded-* headers.",
      "ដាក់ reverse proxy នៅមុខសេវា HTTP ឬ WebSocket/SSE API ជាមួយក្បាល X-Forwarded-* ត្រឹមត្រូវ។",
    ],
    kind: "generator",
    ui: { outputLanguage: "code" },
    options: [
      S("proxy", ["nginx", "envoy", "traefik", "caddy", "haproxy"], "nginx", "Reverse proxy software.", "កម្មវិធី reverse proxy ។"),
      T("host", "api.example.com", "Public hostname.", "ឈ្មោះម៉ាស៊ីនសាធារណៈ។"),
      T("upstream", "http://api-backend:8080", "Upstream service URL.", "URL សេវា upstream ។"),
      B("websocket", true, "Forward WebSocket Upgrade/Connection headers.", "បញ្ជូនបន្តក្បាល WebSocket Upgrade/Connection ។"),
      B("streaming", false, "Disable response buffering (for SSE / chunked streams).", "បិទ buffering ការឆ្លើយតប (សម្រាប់ SSE / stream)។"),
      N("timeoutSec", 60, 1, 3600, "Upstream read/write timeout in seconds.", "timeout អាន/សរសេរ upstream គិតជាវិនាទី។"),
    ],
    samples: [
      { options: {} },
      {
        options: {
          proxy: "caddy",
          host: "events.example.com",
          upstream: "http://events:3000",
          websocket: true,
          streaming: true,
          timeoutSec: 120,
        },
      },
    ],
    limits: GW_LIMIT,
    related: ["nginx-api-gateway-configuration-generator", "api-gateway-timeout-generator", "api-request-header-transformation-generator"],
    run: fromForm((o) => {
      const proxy = o.choice("proxy", ["nginx", "envoy", "traefik", "caddy", "haproxy"] as const, "nginx");
      const host = gwHost(o, "host", "api.example.com");
      const u = gwUrl(o, "upstream", "http://api-backend:8080");
      const hp = urlHostPort(u);
      const ws = o.bool("websocket", true);
      const stream = o.bool("streaming", false);
      const sec = o.int("timeoutSec", 60, 1, 3600);
      if (proxy === "nginx") {
        const cfg = renderNginxHttp((http) => {
          if (ws) {
            http.sub("map", ["$http_upgrade", "$connection_upgrade"], "free", (m) => {
              m.entry("default", "upgrade");
              m.entry("''", "close");
            });
          }
          addNginxServer(http, host, true, (srv) => {
            srv.sub("location", ["/"], "l", (loc) => {
              loc.d("proxy_http_version", "1.1");
              loc.d("proxy_set_header", "Host", "$host");
              loc.d("proxy_set_header", "X-Real-IP", "$remote_addr");
              loc.d("proxy_set_header", "X-Forwarded-For", "$proxy_add_x_forwarded_for");
              loc.d("proxy_set_header", "X-Forwarded-Proto", "$scheme");
              if (ws) {
                loc.d("proxy_set_header", "Upgrade", "$http_upgrade");
                loc.d("proxy_set_header", "Connection", "$connection_upgrade");
              } else loc.d("proxy_set_header", "Connection", '""');
              if (stream) {
                loc.d("proxy_buffering", "off");
                loc.d("proxy_cache", "off");
              }
              loc.d("proxy_read_timeout", `${sec}s`);
              loc.d("proxy_send_timeout", `${sec}s`);
              loc.d("proxy_pass", u.href.replace(/\/$/, ""));
            });
          });
        });
        return out(cfg, "reverse-proxy-nginx.conf", "text/plain", { proxy });
      }
      if (proxy === "traefik") {
        return out(
          yml({
            http: {
              routers: { api: { rule: `Host(\`${host}\`)`, entryPoints: ["websecure"], service: "api", tls: {} } },
              services: {
                api: {
                  loadBalancer: {
                    passHostHeader: true,
                    ...(stream ? { responseForwarding: { flushInterval: "1ms" } } : {}),
                    servers: [{ url: u.href.replace(/\/$/, "") }],
                  },
                },
              },
            },
          }),
          "reverse-proxy-traefik.yaml",
          "application/yaml",
          { proxy },
        );
      }
      if (proxy === "envoy") {
        return out(
          yml({
            static_resources: {
              listeners: [
                {
                  name: "proxy_listener",
                  address: { socket_address: { address: "0.0.0.0", port_value: 8080 } },
                  filter_chains: [
                    {
                      filters: [
                        {
                          name: "envoy.filters.network.http_connection_manager",
                          typed_config: {
                            "@type":
                              "type.googleapis.com/envoy.extensions.filters.network.http_connection_manager.v3.HttpConnectionManager",
                            stat_prefix: "reverse_proxy",
                            use_remote_address: true,
                            ...(ws ? { upgrade_configs: [{ upgrade_type: "websocket" }] } : {}),
                            route_config: {
                              name: "proxy_route",
                              virtual_hosts: [
                                {
                                  name: "api",
                                  domains: [host],
                                  routes: [{ match: { prefix: "/" }, route: { cluster: "api_backend", timeout: `${sec}s` } }],
                                },
                              ],
                            },
                            http_filters: [
                              {
                                name: "envoy.filters.http.router",
                                typed_config: { "@type": "type.googleapis.com/envoy.extensions.filters.http.router.v3.Router" },
                              },
                            ],
                          },
                        },
                      ],
                    },
                  ],
                },
              ],
              clusters: [
                {
                  name: "api_backend",
                  type: "STRICT_DNS",
                  connect_timeout: "5s",
                  load_assignment: {
                    cluster_name: "api_backend",
                    endpoints: [
                      { lb_endpoints: [{ endpoint: { address: { socket_address: { address: hp.host, port_value: hp.port } } } }] },
                    ],
                  },
                },
              ],
            },
          }),
          "reverse-proxy-envoy.yaml",
          "application/yaml",
          { proxy },
        );
      }
      if (proxy === "caddy") {
        const lines = [
          `${host} {`,
          `    reverse_proxy ${u.href.replace(/\/$/, "")} {`,
          `        header_up X-Real-IP {remote_host}`,
          `        header_up X-Forwarded-Proto {scheme}`,
          ...(stream ? ["        flush_interval -1"] : []),
          `        transport http {`,
          `            response_header_timeout ${sec}s`,
          `        }`,
          `    }`,
          `}`,
        ];
        return out(lines.join("\n") + "\n", "Caddyfile", "text/plain", { proxy });
      }
      const haproxy = [
        "frontend api_front",
        `    bind *:443 ssl crt /etc/haproxy/certs/${host}.pem alpn h2,http/1.1`,
        "    mode http",
        "    option forwardfor",
        `    acl host_api hdr(host) -i ${host}`,
        "    use_backend api_back if host_api",
        "",
        "backend api_back",
        "    mode http",
        `    timeout server ${sec}s`,
        ...(ws ? [`    timeout tunnel ${Math.max(sec, 300)}s`] : []),
        "    http-request set-header X-Forwarded-Proto https if { ssl_fc }",
        `    server api1 ${hp.host}:${hp.port} check`,
      ].join("\n");
      return out(haproxy + "\n", "haproxy.cfg", "text/plain", { proxy });
    }),
  }),
};
