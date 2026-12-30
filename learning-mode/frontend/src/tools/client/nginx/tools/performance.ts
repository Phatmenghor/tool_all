import { khActive } from "../kh";
/* Performance group: proxy cache, browser and static caching, gzip, brotli, proxy buffers, timeouts, keep-alive, worker calculators,
 * uploads, HTTP/2 and HTTP/3 generators, plus the performance analyzer. */
import { Block, brotliBlock, cacheZone, gzipBlock, proxyBody, upstreamBlock, websocketMap, COMPRESSIBLE_TYPES } from "../builders";
import { analyze } from "../analyzer";
import { analysisReport } from "../report";
import { textIn } from "../../shared/opts";
import { TextOut } from "../../shared/report";
import {
  TLS_OPTIONS,
  area,
  bool,
  defineTool,
  domainOpt,
  emitBundle,
  emitConfig,
  fail,
  genTool,
  intOpt,
  lines,
  num,
  pathOpt,
  safeArg,
  scaffold,
  sel,
  targetOptions,
  tlsFromOptions,
  txt,
  words,
  type ToolCtx,
} from "./common";
import { REPORT_FORMATS } from "./configuration";
import {} from "./sites";

const G = "Performance";
const BACKEND = txt("backend", "Backend URL (empty = static files)", "http://127.0.0.1:3000");

function backendOrStatic(c: ToolCtx, l: Block, extra: Parameters<typeof proxyBody>[1] extends infer P ? Partial<P> : never = {}): void {
  const backend = (c.o.str("backend", "") ?? "").trim();
  if (backend) {
    if (!/^https?:\/\/[^\s;{}]+$/.test(backend)) fail("The backend must be a URL such as http://127.0.0.1:3000.");
    proxyBody(l, { pass: backend, ...extra });
  } else {
    l.d("root", "/var/www/html");
    l.d("try_files", "$uri", "$uri/", "=404");
  }
}

const sizeOpt = (c: ToolCtx, name: string, def: string): string => {
  const v = (c.o.str(name, def) ?? def).trim();
  if (!/^\d+[kKmMgG]?$/.test(v)) fail(`${name}: "${v}" must be a size such as 512k, 10m or 1g.`);
  return v;
};

const timeOpt = (c: ToolCtx, name: string, def: string): string => {
  const v = (c.o.str(name, def) ?? def).trim();
  if (!/^\d+(ms|s|m|h|d)?$/.test(v)) fail(`${name}: "${v}" must be a time such as 500ms, 30s, 5m or 1h.`);
  return v;
};

const toBytes = (v: string): number => {
  const m = /^(\d+)([kKmMgG]?)$/.exec(v);
  if (!m) return NaN;
  return Number(m[1]) * ({ "": 1, k: 1024, m: 1048576, g: 1073741824 } as Record<string, number>)[m[2].toLowerCase()];
};

// ------------------------------------------------------------------------------------------------ proxy cache
genTool({
  slug: "nginx-proxy-cache-generator",
  name: "Proxy Cache Generator",
  group: G,
  basic: ["backend", "validity", "maxSize"],
  options: [
    txt("domain", "Domain", "example.com"),
    txt("backend", "Backend URL", "http://127.0.0.1:3000"),
    txt("cachePath", "Cache directory", "/var/cache/nginx/app"),
    txt("zoneName", "Zone name", "app_cache"),
    txt("zoneSize", "Keys zone size (1 MB holds about 8000 keys)", "10m"),
    txt("maxSize", "Maximum cache size on disk", "1g"),
    txt("inactive", "Remove entries not used for", "60m"),
    txt("levels", "Directory levels", "1:2"),
    area("validity", "Validity (status[,status...] time)", "200 301 302 10m\n404 1m", {
      required: true,
      rows: 3,
      help: "One rule per line: HTTP statuses then how long to keep, or 'any' for every status.",
    }),
    bool("useStale", "Serve stale content on errors and while updating", true),
    bool("lock", "Cache lock (only one request fills an entry)", true),
    bool("backgroundUpdate", "Refresh stale entries in the background", true),
    bool("revalidate", "Revalidate with conditional requests (ETag, Last-Modified)", true),
    num("minUses", "Cache after this many requests", 1, 1, 100),
    txt("bypassCookies", "Skip the cache when these cookies are present", "session sessionid PHPSESSID"),
    bool("bypassAuth", "Skip the cache for requests with an Authorization header", true),
    bool("ignoreHeaders", "Ignore backend Cache-Control, Expires and Set-Cookie for caching", false),
    bool("statusHeader", "Add X-Cache-Status header", true),
    txt("key", "Cache key", "$scheme$request_method$host$request_uri"),
    ...TLS_OPTIONS.slice(0, 1),
  ],
  examples: [{ label: "Aggressive public cache", options: { validity: "any 1h", ignoreHeaders: true, bypassCookies: "" } }],
  run(c) {
    const name = safeArg(c.o.str("zoneName", "app_cache") ?? "", "Zone name");
    if (!/^[A-Za-z0-9_]+$/.test(name)) fail("The zone name may contain letters, digits and _ only.");
    const rules = lines(c.o.str("validity", "") ?? "").map((l) => {
      const parts = l.split(/\s+/);
      const time = parts.pop() ?? "";
      if (!/^\d+(ms|s|m|h|d)?$/.test(time)) fail(`"${time}" is not a time (use 10m, 1h, 1d).`);
      for (const p of parts) if (!(p === "any" || /^[1-5]\d\d$/.test(p))) fail(`"${p}" is not an HTTP status or "any".`);
      return [...parts, time];
    });
    if (!rules.length) fail("Add at least one validity rule.");
    const cookies = words(c.o.str("bypassCookies", ""));
    for (const ck of cookies) if (!/^[A-Za-z0-9_.-]+$/.test(ck)) fail(`"${ck}" is not a valid cookie name.`);
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      tls: c.o.bool("tls") ? tlsFromOptions(c) : undefined,
      http(h) {
        cacheZone(h, {
          path: pathOpt(c, "cachePath", "/var/cache/nginx/app"),
          name,
          size: sizeOpt(c, "zoneSize", "10m"),
          maxSize: sizeOpt(c, "maxSize", "1g"),
          inactive: timeOpt(c, "inactive", "60m"),
          levels: safeArg(c.o.str("levels", "1:2") ?? "1:2", "Levels"),
          useTempPath: false,
        });
        if (cookies.length || c.o.bool("bypassAuth", true)) {
          h.sub("map", ["$http_cookie$http_authorization", "$skip_cache"], "free", (m) => {
            m.entry("default", 0);
            const parts = [...cookies.map((ck) => `${ck}=`), ...(c.o.bool("bypassAuth", true) ? ["Bearer "] : [])];
            if (parts.length) m.entry(`"~*(${parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})"`, 1);
          });
        }
      },
      server(s) {
        s.sub("location", ["/"], "l", (l) => {
          backendOrStatic(c, l);
          l.d("proxy_cache", name);
          l.d("proxy_cache_key", safeArg(c.o.str("key", "") ?? "", "Cache key"));
          for (const r of rules) l.d("proxy_cache_valid", ...r);
          l.d("proxy_cache_min_uses", intOpt(c, "minUses", 1, 1, 100));
          if (cookies.length || c.o.bool("bypassAuth", true)) {
            l.d("proxy_cache_bypass", "$skip_cache");
            l.d("proxy_no_cache", "$skip_cache");
          }
          if (c.o.bool("useStale", true))
            l.d("proxy_cache_use_stale", "error", "timeout", "invalid_header", "updating", "http_500", "http_502", "http_503", "http_504");
          if (c.o.bool("lock", true)) {
            l.d("proxy_cache_lock", "on");
            l.d("proxy_cache_lock_timeout", "5s");
          }
          if (c.o.bool("backgroundUpdate", true)) l.d("proxy_cache_background_update", "on");
          if (c.o.bool("revalidate", true)) l.d("proxy_cache_revalidate", "on");
          if (c.o.bool("ignoreHeaders")) l.d("proxy_ignore_headers", "Cache-Control", "Expires", "Set-Cookie");
          if (c.o.bool("statusHeader", true)) l.d("add_header", "X-Cache-Status", "$upstream_cache_status", "always");
        });
      },
    });
    return emitConfig(c, nodes, "proxy-cache.conf");
  },
});

// ------------------------------------------------------------------------------------------------ browser cache
genTool({
  slug: "nginx-browser-cache-generator",
  name: "Browser Cache Generator",
  group: G,
  basic: ["style", "html", "assets", "images"],
  options: [
    txt("domain", "Domain", "example.com"),
    sel("style", "Implementation", "map", [
      ["map", "One map by content type (compact)"],
      ["locations", "One location per file group"],
    ]),
    sel("html", "HTML pages", "no-cache", [
      ["no-cache", "Always revalidate (no-cache)"],
      ["5m", "5 minutes"],
      ["1h", "1 hour"],
    ]),
    sel("assets", "CSS and JavaScript", "1y", [
      ["1y", "1 year (use file names with a hash)"],
      ["30d", "30 days"],
      ["7d", "7 days"],
      ["1h", "1 hour"],
    ]),
    sel("images", "Images", "30d", [
      ["1y", "1 year"],
      ["30d", "30 days"],
      ["7d", "7 days"],
    ]),
    sel("fonts", "Fonts", "1y", [
      ["1y", "1 year"],
      ["30d", "30 days"],
    ]),
    sel("media", "Audio and video", "30d", [
      ["30d", "30 days"],
      ["7d", "7 days"],
    ]),
    bool("immutable", "Add Cache-Control: public, immutable to long-lived files", true),
    bool("etag", "ETag", true),
    bool("accessLogOff", "Do not log static files", true),
    txt("root", "Document root", "/var/www/html"),
  ],
  run(c) {
    const html = c.o.str("html", "no-cache") ?? "no-cache";
    const assets = c.o.str("assets", "1y") ?? "1y";
    const images = c.o.str("images", "30d") ?? "30d";
    const fonts = c.o.str("fonts", "1y") ?? "1y";
    const media = c.o.str("media", "30d") ?? "30d";
    const imm = c.o.bool("immutable", true);
    const dur = (v: string) => (v === "1y" ? "1y" : v);
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        if (c.o.str("style") !== "map") return;
        h.sub("map", ["$sent_http_content_type", "$expires"], "free", (m) => {
          m.entry("default", "off");
          m.entry("text/html", html === "no-cache" ? "epoch" : html);
          m.entry("text/css", dur(assets));
          m.entry("application/javascript", dur(assets));
          m.entry("text/javascript", dur(assets));
          m.entry("~image/", dur(images));
          m.entry("~font/", dur(fonts));
          m.entry("application/font-woff2", dur(fonts));
          m.entry("~video/", dur(media));
          m.entry("~audio/", dur(media));
        });
      },
      server(s) {
        s.d("root", pathOpt(c, "root", "/var/www/html"));
        s.d("etag", c.o.bool("etag", true) ? "on" : "off");
        if (c.o.str("style") === "map") {
          s.d("expires", "$expires");
          if (html === "no-cache")
            s.sub("location", ["~*", "\\.html?$|^/$"], "l", (l) => {
              l.d("add_header", "Cache-Control", '"no-cache"');
              l.d("try_files", "$uri", "$uri/", "=404");
            });
          s.sub("location", ["/"], "l", (l) => {
            l.d("try_files", "$uri", "$uri/", "=404");
            if (imm) l.d("add_header", "Cache-Control", '"public, immutable"');
          });
        } else {
          const group = (ext: string, d: string, immutable: boolean) =>
            s.sub("location", ["~*", `\\.(?:${ext})$`], "l", (l) => {
              l.d("expires", dur(d));
              l.d("add_header", "Cache-Control", immutable && imm ? '"public, immutable"' : '"public"');
              if (c.o.bool("accessLogOff", true)) l.d("access_log", "off");
            });
          group("css|js|mjs", assets, assets === "1y");
          group("png|jpe?g|gif|webp|avif|svg|ico", images, images === "1y");
          group("woff2?|ttf|otf|eot", fonts, true);
          group("mp4|webm|ogg|mp3|wav|flac", media, false);
          s.sub("location", ["/"], "l", (l) => {
            if (html === "no-cache") {
              l.d("add_header", "Cache-Control", '"no-cache"');
            } else l.d("expires", html);
            l.d("try_files", "$uri", "$uri/", "=404");
          });
        }
      },
    });
    return emitConfig(c, nodes, "browser-cache.conf");
  },
});

// ------------------------------------------------------------------------------------------------ static file cache
genTool({
  slug: "nginx-static-file-cache-generator",
  name: "Static File Cache Generator",
  group: G,
  basic: ["root", "openFiles", "fingerprinted"],
  options: [
    txt("domain", "Domain", "static.example.com"),
    txt("root", "Document root", "/var/www/static"),
    num("openFiles", "open_file_cache: files to remember", 10000, 0, 1000000),
    txt("openInactive", "open_file_cache: forget after", "30s"),
    txt("openValid", "open_file_cache_valid: recheck every", "60s"),
    num("openMinUses", "open_file_cache_min_uses", 2, 1, 100),
    bool("openErrors", "Cache lookup errors (missing files)", true),
    bool("sendfile", "sendfile, tcp_nopush, tcp_nodelay", true),
    bool("aio", "Threaded file IO (aio threads) for large files", false),
    bool("gzipStatic", "Serve pre-compressed .gz files (gzip_static)", true),
    bool("fingerprinted", "Immutable cache for hashed file names (app.3f9a1c2b.js)", true),
    sel("assetAge", "Other static files", "30d", [
      ["7d", "7 days"],
      ["30d", "30 days"],
      ["1y", "1 year"],
    ]),
    bool("etag", "ETag and Last-Modified", true),
  ],
  run(c) {
    const files = intOpt(c, "openFiles", 10000, 0, 1000000);
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        if (c.o.bool("sendfile", true)) {
          h.d("sendfile", "on");
          h.d("tcp_nopush", "on");
          h.d("tcp_nodelay", "on");
        }
        if (c.o.bool("aio")) {
          if (h.g.v("1.7.11")) h.d("aio", "threads");
        }
      },
      server(s) {
        s.d("root", pathOpt(c, "root", "/var/www/static"));
        if (files > 0) {
          s.d("open_file_cache", `max=${files}`, `inactive=${timeOpt(c, "openInactive", "30s")}`);
          s.d("open_file_cache_valid", timeOpt(c, "openValid", "60s"));
          s.d("open_file_cache_min_uses", intOpt(c, "openMinUses", 2, 1, 100));
          s.d("open_file_cache_errors", c.o.bool("openErrors", true) ? "on" : "off");
        }
        s.d("etag", c.o.bool("etag", true) ? "on" : "off");
        if (c.o.bool("gzipStatic", true)) s.d("gzip_static", "on");
        if (c.o.bool("fingerprinted", true))
          s.sub("location", ["~*", '"^.+\\.[0-9a-f]{8,}\\.(?:js|css|png|jpe?g|webp|svg|woff2?)$"'], "l", (l) => {
            l.d("expires", "1y");
            l.d("add_header", "Cache-Control", '"public, immutable"');
            l.d("access_log", "off");
          });
        s.sub("location", ["~*", "\\.(?:css|js|mjs|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf)$"], "l", (l) => {
          l.d("expires", c.o.str("assetAge", "30d") ?? "30d");
          l.d("add_header", "Cache-Control", '"public"');
          l.d("access_log", "off");
        });
        s.sub("location", ["/"], "l", (l) => l.d("try_files", "$uri", "$uri/", "=404"));
      },
    });
    return emitConfig(c, nodes, "static-cache.conf");
  },
});

// ------------------------------------------------------------------------------------------------ gzip
genTool({
  slug: "nginx-gzip-compression-generator",
  name: "Gzip Compression Generator",
  group: G,
  basic: ["level", "minLength", "types"],
  options: [
    num("level", "Compression level (1 fast ... 9 small)", 5, 1, 9, {
      help: "5 or 6 is the best trade-off; higher levels cost much more CPU for little gain.",
    }),
    num("minLength", "Smallest response to compress (bytes)", 256, 0, 1000000),
    sel("types", "File types", "web", [
      ["web", "Text, JSON, XML, SVG, fonts (recommended)"],
      ["text", "Text only (HTML, CSS, JS)"],
      ["custom", "My own list"],
    ]),
    area("customTypes", "Custom MIME types (one per line)", "text/plain\napplication/json", { required: false, rows: 4 }),
    bool("proxied", "Compress proxied responses (gzip_proxied any)", true),
    bool("vary", "Vary: Accept-Encoding", true),
    bool("gzipStatic", "Serve pre-compressed .gz files (gzip_static)", false),
    bool("gunzip", "Decompress for clients without gzip support (gunzip)", false),
    num("buffers", "gzip_buffers count (0 = default)", 0, 0, 128),
    sel("httpVersion", "Minimum HTTP version", "1.1", [
      ["1.1", "1.1"],
      ["1.0", "1.0"],
    ]),
    txt("disable", "Do not compress for these browsers (regex, empty = none)", ""),
    sel("scope", "Where", "http", [
      ["http", "Whole http block"],
      ["server", "One server"],
    ]),
  ],
  examples: [{ label: "Text only, max compression", options: { types: "text", level: 9 } }],
  run(c) {
    const kind = c.o.str("types", "web");
    const types =
      kind === "text"
        ? ["text/plain", "text/css", "text/xml", "text/javascript", "application/javascript"]
        : kind === "custom"
          ? lines(c.o.str("customTypes", ""))
          : COMPRESSIBLE_TYPES;
    if (!types.length) fail("Add at least one MIME type.");
    for (const t of types) if (!/^[a-z]+\/[A-Za-z0-9.+*-]+$/.test(t)) fail(`"${t}" is not a MIME type.`);
    const fill = (b: Block) => {
      gzipBlock(b, {
        level: intOpt(c, "level", 5, 1, 9),
        minLength: intOpt(c, "minLength", 256, 0, 1000000),
        types,
        proxied: c.o.bool("proxied", true),
        vary: c.o.bool("vary", true),
        static: c.o.bool("gzipStatic"),
      });
      if (c.o.bool("gunzip")) b.d("gunzip", "on");
      const n = intOpt(c, "buffers", 0, 0, 128);
      if (n) b.d("gzip_buffers", n, "16k");
      if (c.o.str("httpVersion") === "1.0") b.d("gzip_http_version", "1.0");
      const dis = safeArg((c.o.str("disable", "") ?? "").trim(), "gzip_disable");
      if (dis) b.d("gzip_disable", `"${dis}"`);
    };
    const nodes = scaffold(c, {
      domain: "example.com",
      noServer: c.o.str("scope", "http") === "http",
      http(h) {
        if (c.o.str("scope", "http") === "http") fill(h);
      },
      server(s) {
        fill(s);
        s.sub("location", ["/"], "l", (l) => l.d("try_files", "$uri", "$uri/", "=404"));
      },
    });
    return emitConfig(c, nodes, "gzip.conf");
  },
});

// ------------------------------------------------------------------------------------------------ brotli
genTool({
  slug: "nginx-brotli-compression-generator",
  name: "Brotli Compression Generator",
  group: G,
  basic: ["level", "minLength", "fallbackGzip"],
  options: [
    bool("mod_brotli", "Module: Brotli (ngx_brotli) is installed", true, "Untick to get a gzip-only configuration."),
    num("level", "Compression level (0-11)", 5, 0, 11, { help: "4-6 for dynamic content; 11 only for pre-compressed static files." }),
    num("minLength", "Smallest response to compress (bytes)", 256, 0, 1000000),
    bool("static", "Serve pre-compressed .br files (brotli_static)", true),
    bool("fallbackGzip", "Keep gzip for clients without Brotli", true),
    bool("dynamicLoad", "Module is dynamic (add load_module lines to the main context)", false),
  ],
  run(c) {
    const hasBr = c.t.modules.includes("brotli");
    const nodes = scaffold(c, {
      noServer: true,
      main(m) {
        if (hasBr && c.o.bool("dynamicLoad")) {
          m.d("load_module", "modules/ngx_http_brotli_filter_module.so");
          m.d("load_module", "modules/ngx_http_brotli_static_module.so");
        }
      },
      http(h) {
        if (hasBr)
          brotliBlock(h, {
            level: intOpt(c, "level", 5, 0, 11),
            minLength: intOpt(c, "minLength", 256, 0, 1000000),
            static: c.o.bool("static", true),
          });
        else {
          h.g.note(
            "brotli",
            "module",
            "Brotli is not part of the official nginx build, so this configuration uses gzip only. Install ngx_brotli, tick the module and generate again.",
          );
        }
        if (!hasBr || c.o.bool("fallbackGzip", true)) gzipBlock(h);
      },
    });
    if (hasBr && c.o.bool("dynamicLoad") && c.o.str("output") !== "full")
      c.g.note(
        "load_module",
        "info",
        "load_module belongs to the main context: put the two load_module lines at the top of nginx.conf (choose 'Complete nginx.conf' to see them).",
      );
    return emitConfig(c, nodes, "brotli.conf");
  },
});

// ------------------------------------------------------------------------------------------------ proxy buffers
genTool({
  slug: "nginx-proxy-buffer-generator",
  name: "Proxy Buffer Generator",
  group: G,
  basic: ["profile", "bufferSize", "buffers"],
  options: [
    txt("domain", "Domain", "example.com"),
    txt("backend", "Backend URL", "http://127.0.0.1:3000"),
    sel("profile", "Profile", "default", [
      ["default", "Balanced"],
      ["large-headers", "Large response headers (big cookies, JWTs)"],
      ["streaming", "Streaming / server-sent events (no buffering)"],
      ["downloads", "Large downloads (big buffers, temp files)"],
    ]),
    txt("bufferSize", "proxy_buffer_size (response header)", "8k"),
    txt("buffers", "proxy_buffers (count size)", "8 16k"),
    txt("busy", "proxy_busy_buffers_size", "32k"),
    txt("maxTemp", "proxy_max_temp_file_size (0 = never use temp files)", "1024m"),
    txt("tempWrite", "proxy_temp_file_write_size", "32k"),
    bool("requestBuffering", "Buffer request bodies", true),
    bool("clientBuffer", "Client body buffer tuned (client_body_buffer_size 128k)", true),
  ],
  examples: [
    { label: "Server-sent events", options: { profile: "streaming" } },
    { label: "Big cookies", options: { profile: "large-headers" } },
  ],
  run(c) {
    const profile = c.o.str("profile", "default");
    const P: Record<string, { size: string; buffers: string; busy: string; temp: string }> = {
      "large-headers": { size: "32k", buffers: "16 32k", busy: "64k", temp: "1024m" },
      downloads: { size: "16k", buffers: "32 64k", busy: "128k", temp: "4096m" },
    };
    const pick = (name: string, key: "size" | "buffers" | "busy" | "temp", def: string) =>
      P[profile ?? ""]?.[key] && (c.o.raw[name] === undefined || c.o.raw[name] === def)
        ? P[profile ?? ""][key]
        : (c.o.str(name, def) ?? def);
    const size = pick("bufferSize", "size", "8k");
    const buffers = pick("buffers", "buffers", "8 16k").trim();
    const busy = pick("busy", "busy", "32k");
    const parts = buffers.split(/\s+/);
    if (parts.length !== 2 || !/^\d+$/.test(parts[0]) || !/^\d+[kKmM]?$/.test(parts[1]))
      fail('proxy_buffers needs a count and a size, for example "8 16k".');
    const total = Number(parts[0]) * toBytes(parts[1]);
    const one = toBytes(parts[1]);
    if (profile !== "streaming") {
      if (toBytes(size) > total) fail("proxy_buffer_size is larger than all proxy_buffers together.");
      if (toBytes(busy) < Math.max(toBytes(size), one))
        fail("proxy_busy_buffers_size must be at least as large as proxy_buffer_size and one proxy_buffers buffer.");
      if (toBytes(busy) >= total - one)
        fail("proxy_busy_buffers_size must be smaller than the total of proxy_buffers minus one buffer, or nginx refuses to start.");
    }
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      server(s) {
        s.sub("location", ["/"], "l", (l) => {
          proxyBody(l, {
            pass: (c.o.str("backend", "http://127.0.0.1:3000") ?? "").trim(),
            websocket: false,
            requestBuffering: c.o.bool("requestBuffering", true) ? undefined : false,
          });
          if (profile === "streaming") {
            l.d("proxy_buffering", "off");
            l.d("proxy_cache", "off");
            l.d("add_header", "X-Accel-Buffering", "no");
            l.d("proxy_read_timeout", "1h");
            l.d("chunked_transfer_encoding", "on");
          } else {
            l.d("proxy_buffering", "on");
            l.d("proxy_buffer_size", size);
            l.d("proxy_buffers", ...parts);
            l.d("proxy_busy_buffers_size", busy);
            l.d("proxy_max_temp_file_size", pick("maxTemp", "temp", "1024m"));
            if ((c.o.str("maxTemp", "") ?? "") !== "0") l.d("proxy_temp_file_write_size", (c.o.str("tempWrite", "32k") ?? "32k").trim());
          }
          if (c.o.bool("clientBuffer", true)) l.d("client_body_buffer_size", "128k");
        });
      },
    });
    return emitConfig(c, nodes, "proxy-buffers.conf", [
      khActive()
        ? `# អង្គចងចាំបណ្ដោះអាសន្នក្នុងមួយការតភ្ជាប់: ${Math.round(total / 1024)}k (${parts[0]} x ${parts[1]}) + ${size} សម្រាប់ header`
        : `# Buffer memory per connection: ${Math.round(total / 1024)}k (${parts[0]} x ${parts[1]}) + ${size} header buffer`,
    ]);
  },
});

// ------------------------------------------------------------------------------------------------ timeouts
genTool({
  slug: "nginx-timeout-config-generator",
  name: "Timeout Config Generator",
  group: G,
  basic: ["profile", "readTimeout", "connectTimeout"],
  options: [
    txt("domain", "Domain", "example.com"),
    txt("backend", "Backend URL", "http://127.0.0.1:3000"),
    sel("profile", "Profile", "web", [
      ["web", "Web application"],
      ["api", "Fast API (fail quickly)"],
      ["slow", "Slow backend / reports"],
      ["realtime", "WebSocket / long polling"],
      ["custom", "My own values"],
    ]),
    txt("connectTimeout", "proxy_connect_timeout", "5s"),
    txt("readTimeout", "proxy_read_timeout", "60s"),
    txt("sendTimeout", "proxy_send_timeout", "60s"),
    txt("clientHeader", "client_header_timeout", "15s"),
    txt("clientBody", "client_body_timeout", "30s"),
    txt("clientSend", "send_timeout", "30s"),
    txt("keepalive", "keepalive_timeout", "65s"),
    txt("resolver", "resolver_timeout", "5s"),
    txt("nextTimeout", "proxy_next_upstream_timeout (0 = off)", "10s"),
    bool("lingering", "Shorter lingering_timeout for closing connections", false),
  ],
  examples: [{ label: "Report generator", options: { profile: "slow" } }],
  run(c) {
    const P: Record<string, [string, string, string]> = {
      web: ["5s", "60s", "60s"],
      api: ["2s", "15s", "15s"],
      slow: ["10s", "600s", "300s"],
      realtime: ["5s", "3600s", "3600s"],
    };
    const profile = c.o.str("profile", "web") ?? "web";
    const [cn, rd, sn] =
      profile === "custom"
        ? [timeOpt(c, "connectTimeout", "5s"), timeOpt(c, "readTimeout", "60s"), timeOpt(c, "sendTimeout", "60s")]
        : P[profile];
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        if (profile === "realtime") websocketMap(h);
      },
      server(s) {
        s.d("client_header_timeout", timeOpt(c, "clientHeader", "15s"));
        s.d("client_body_timeout", timeOpt(c, "clientBody", "30s"));
        s.d("send_timeout", timeOpt(c, "clientSend", "30s"));
        s.d("keepalive_timeout", timeOpt(c, "keepalive", "65s"));
        s.d("resolver_timeout", timeOpt(c, "resolver", "5s"));
        if (c.o.bool("lingering")) {
          s.d("lingering_time", "10s");
          s.d("lingering_timeout", "3s");
        }
        s.sub("location", ["/"], "l", (l) => {
          proxyBody(l, {
            pass: (c.o.str("backend", "http://127.0.0.1:3000") ?? "").trim(),
            websocket: profile === "realtime",
            connectTimeout: cn,
            readTimeout: rd,
            sendTimeout: sn,
            nextUpstream: "error timeout http_502 http_503 http_504",
          });
          const nt = timeOpt(c, "nextTimeout", "10s");
          if (nt !== "0") l.d("proxy_next_upstream_timeout", nt);
        });
      },
    });
    return emitConfig(c, nodes, "timeouts.conf");
  },
});

// ------------------------------------------------------------------------------------------------ keep-alive
genTool({
  slug: "nginx-keepalive-config-generator",
  name: "Keep-Alive Config Generator",
  group: G,
  basic: ["clientTimeout", "clientRequests", "upstreamConnections"],
  options: [
    txt("domain", "Domain", "example.com"),
    txt("servers", "Backend servers (space separated)", "10.0.0.11:8080 10.0.0.12:8080"),
    txt("clientTimeout", "Client keepalive_timeout", "65s"),
    num("clientRequests", "keepalive_requests per client connection", 1000, 1, 1000000),
    txt("clientTime", "keepalive_time (maximum connection age, nginx 1.19.10+)", "1h"),
    num("upstreamConnections", "Idle connections kept to the backends (per worker)", 32, 0, 4096),
    txt("upstreamTimeout", "Upstream keepalive_timeout (nginx 1.15.3+)", "60s"),
    num("upstreamRequests", "Upstream keepalive_requests (nginx 1.15.3+)", 1000, 1, 1000000),
    bool("tcp", "tcp_nodelay and tcp_nopush", true),
    bool("resetTimedOut", "Reset timed out connections", true),
  ],
  run(c) {
    const servers = words(c.o.str("servers", "")).map((a) => ({ address: safeArg(a, "Server") }));
    if (!servers.length) fail("Add at least one backend server.");
    const up = intOpt(c, "upstreamConnections", 32, 0, 4096);
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        h.d("keepalive_timeout", timeOpt(c, "clientTimeout", "65s"));
        h.d("keepalive_requests", intOpt(c, "clientRequests", 1000, 1, 1000000));
        h.d("keepalive_time", timeOpt(c, "clientTime", "1h"));
        if (c.o.bool("tcp", true)) {
          h.d("sendfile", "on");
          h.d("tcp_nodelay", "on");
          h.d("tcp_nopush", "on");
        }
        if (c.o.bool("resetTimedOut", true)) h.d("reset_timedout_connection", "on");
        upstreamBlock(h, {
          name: "app",
          servers,
          keepalive: up || undefined,
          keepaliveTimeout: up ? timeOpt(c, "upstreamTimeout", "60s") : undefined,
          keepaliveRequests: up ? intOpt(c, "upstreamRequests", 1000, 1, 1000000) : undefined,
        });
      },
      server(s) {
        s.sub("location", ["/"], "l", (l) => proxyBody(l, { pass: "http://app", keepalive: up > 0 }));
      },
    });
    return emitConfig(c, nodes, "keepalive.conf");
  },
});

// ------------------------------------------------------------------------------------------------ worker calculators
const WORKLOADS: Record<string, { label: string; perConn: number; fdPerClient: number }> = {
  static: { label: "Static files", perConn: 4, fdPerClient: 2 },
  proxy: { label: "Reverse proxy / load balancer", perConn: 32, fdPerClient: 2 },
  tls: { label: "TLS termination (many handshakes)", perConn: 64, fdPerClient: 2 },
  php: { label: "PHP-FPM / app server", perConn: 16, fdPerClient: 2 },
};

genTool({
  slug: "nginx-worker-process-calculator",
  name: "Worker Process Calculator",
  group: G,
  noOutput: true,
  basic: ["cores", "ramGb", "workload"],
  options: [
    num("cores", "CPU cores", 4, 1, 512),
    num("ramGb", "RAM for nginx (GB)", 4, 1, 4096),
    sel(
      "workload",
      "Workload",
      "proxy",
      Object.entries(WORKLOADS).map(([k, v]) => [k, v.label] as [string, string]),
    ),
    num("clients", "Peak concurrent clients you expect", 10000, 1, 10000000),
    num("ulimit", "Open files limit today (ulimit -n)", 1024, 256, 10000000),
    bool("pinCpu", "Pin workers to CPU cores (worker_cpu_affinity auto)", false),
    bool("multiAccept", "multi_accept on", false),
  ],
  examples: [{ label: "Big proxy node", options: { cores: 16, ramGb: 32, clients: 100000, workload: "proxy" } }],
  run(c) {
    const cores = intOpt(c, "cores", 4, 1, 512);
    const ram = intOpt(c, "ramGb", 4, 1, 4096);
    const w = WORKLOADS[c.o.str("workload", "proxy") ?? "proxy"] ?? WORKLOADS.proxy;
    const clients = intOpt(c, "clients", 10000, 1, 10000000);
    const ulimit = intOpt(c, "ulimit", 1024, 256, 10000000);
    const workers = cores;
    const fdNeeded = Math.ceil((clients * w.fdPerClient) / workers);
    const wc = Math.max(512, Math.min(65535, 2 ** Math.ceil(Math.log2(Math.max(fdNeeded, 512)))));
    const rlimit = Math.max(wc * 2, 1024);
    const maxClients = Math.floor((workers * wc) / w.fdPerClient);
    const memMb = Math.round((((wc * workers) / w.fdPerClient) * w.perConn) / 1024);
    const notes = [
      `${cores} cores -> worker_processes ${cores} (one worker per core; auto does the same).`,
      `${w.label}: each client uses about ${w.fdPerClient} file descriptors, so ${clients} clients need ${clients * w.fdPerClient} descriptors in total (${fdNeeded} per worker).`,
      `worker_connections ${wc}: ${workers} workers x ${wc} / ${w.fdPerClient} = ${maxClients} simultaneous clients.`,
      `worker_rlimit_nofile ${rlimit}: at least twice worker_connections. Your current ulimit -n is ${ulimit}${ulimit < rlimit ? ` - too low: raise it (LimitNOFILE=${rlimit} in the systemd unit or nofile in limits.conf)` : " - enough"}.`,
      `Estimated memory for connections: about ${memMb} MB of ${ram * 1024} MB (${Math.round((memMb / (ram * 1024)) * 100)}%).`,
    ];
    if (maxClients < clients)
      c.g.note(
        "worker_connections",
        "info",
        `With these values nginx serves at most ${maxClients} clients; you expect ${clients}. Add cores or reduce the workload.`,
      );
    if (memMb > ram * 1024 * 0.6)
      c.g.note("worker_connections", "info", "Connection memory takes more than 60% of RAM; reduce buffers or add memory.");
    const m = c.g.root();
    m.d("worker_processes", cores >= 1 ? "auto" : cores);
    if (c.o.bool("pinCpu")) m.d("worker_cpu_affinity", "auto");
    m.d("worker_rlimit_nofile", rlimit);
    m.sub("events", [], "ev", (e) => {
      e.d("worker_connections", wc);
      if (c.o.bool("multiAccept")) e.d("multi_accept", "on");
      e.d("use", "epoll");
    });
    const r = emitConfig(
      c,
      m.nodes,
      "workers.conf",
      notes.map((n) => `# ${n}`),
    );
    Object.assign(r.meta, { workerProcesses: workers, workerConnections: wc, workerRlimitNofile: rlimit, maxClients, memoryMb: memMb });
    return r;
  },
});

genTool({
  slug: "nginx-worker-connection-calculator",
  name: "Worker Connection Calculator",
  group: G,
  noOutput: true,
  basic: ["clients", "mode", "workers"],
  options: [
    num("clients", "Peak concurrent clients", 20000, 1, 100000000),
    num("workers", "worker_processes", 4, 1, 512),
    sel("mode", "nginx role", "proxy", [
      ["static", "Serves files (1 connection per client)"],
      ["proxy", "Proxy without upstream keep-alive (2 per client)"],
      ["proxy-keepalive", "Proxy with upstream keep-alive"],
    ]),
    num("upstreamKeepalive", "Upstream keepalive connections per worker", 32, 0, 4096),
    num("ulimit", "Open files limit (ulimit -n)", 65535, 256, 10000000),
    num("headroom", "Safety headroom (percent)", 25, 0, 200),
    bool("sysctl", "Also output kernel settings", true),
  ],
  run(c) {
    const clients = intOpt(c, "clients", 20000, 1, 100000000);
    const workers = intOpt(c, "workers", 4, 1, 512);
    const mode = c.o.str("mode", "proxy") ?? "proxy";
    const ka = intOpt(c, "upstreamKeepalive", 32, 0, 4096);
    const head = 1 + intOpt(c, "headroom", 25, 0, 200) / 100;
    const perClient = mode === "static" ? 1 : 2;
    const total = Math.ceil(clients * perClient * head) + (mode === "proxy-keepalive" ? ka * workers : 0);
    const wc = Math.ceil(total / workers);
    const rlimit = wc * 2;
    const ulimit = intOpt(c, "ulimit", 65535, 256, 10000000);
    const explain = [
      `${clients} clients x ${perClient} connection${perClient > 1 ? "s" : ""} per client x ${head.toFixed(2)} headroom${mode === "proxy-keepalive" ? ` + ${ka} idle upstream connections x ${workers} workers` : ""} = ${total} connections.`,
      `${total} / ${workers} workers = worker_connections ${wc}.`,
      `worker_rlimit_nofile ${rlimit} (twice worker_connections: sockets plus files).`,
      ulimit < rlimit
        ? `WARNING: ulimit -n is ${ulimit}, below ${rlimit}. Raise it (systemd LimitNOFILE=${rlimit}).`
        : `ulimit -n ${ulimit} is enough.`,
    ];
    if (wc > 65535)
      c.g.note(
        "worker_connections",
        "info",
        "worker_connections above 65535 needs more than one IP/port range on the proxy side; add workers or backend addresses.",
      );
    const m = c.g.root();
    m.d("worker_processes", workers);
    m.d("worker_rlimit_nofile", rlimit);
    m.sub("events", [], "ev", (e) => {
      e.d("worker_connections", wc);
      e.d("multi_accept", "off");
    });
    const files = [{ path: "nginx.conf (top)", content: "", lang: "nginx" as const }];
    const conf = emitConfig(
      c,
      m.nodes,
      "worker-connections.conf",
      explain.map((l) => `# ${l}`),
    );
    if (!c.o.bool("sysctl", true)) {
      Object.assign(conf.meta, { workerConnections: wc, workerRlimitNofile: rlimit });
      return conf;
    }
    const sysctl = [
      "# /etc/sysctl.d/99-nginx.conf  (apply with: sysctl --system)",
      `fs.file-max = ${Math.max(rlimit * workers * 2, 262144)}`,
      "net.core.somaxconn = 4096",
      "net.core.netdev_max_backlog = 4096",
      "net.ipv4.tcp_max_syn_backlog = 4096",
      "net.ipv4.ip_local_port_range = 10240 65535",
      "net.ipv4.tcp_tw_reuse = 1",
      "net.ipv4.tcp_fin_timeout = 15",
    ].join("\n");
    void files;
    const bundle = emitBundle(
      c,
      [
        { path: "nginx.conf (main + events)", content: conf.text, lang: "nginx" },
        { path: "/etc/sysctl.d/99-nginx.conf", content: sysctl + "\n", lang: "shell" },
      ],
      "worker-connections.txt",
    );
    Object.assign(bundle.meta, { workerConnections: wc, workerRlimitNofile: rlimit, totalConnections: total });
    return bundle;
  },
});

// ------------------------------------------------------------------------------------------------ file upload
genTool({
  slug: "nginx-file-upload-config-generator",
  name: "File Upload Config Generator",
  group: G,
  basic: ["maxSize", "path", "backend"],
  options: [
    txt("domain", "Domain", "example.com"),
    txt("path", "Upload endpoint", "/upload"),
    txt("backend", "Backend URL", "http://127.0.0.1:3000"),
    txt("maxSize", "Maximum upload size", "200m"),
    txt("bodyBuffer", "client_body_buffer_size", "256k"),
    txt("bodyTimeout", "client_body_timeout (time between two reads)", "120s"),
    txt("proxyTimeout", "proxy_read_timeout / send_timeout while the backend processes", "300s"),
    txt("tempPath", "client_body_temp_path", "/var/cache/nginx/client_temp"),
    bool("stream", "Stream to the backend without buffering (proxy_request_buffering off)", true),
    bool("methods", "Only allow POST and PUT on the endpoint", true),
    bool("rateLimit", "Limit uploads to 2 per second per IP", true),
    bool("errorJson", "JSON answer for 413", true),
    bool("cors", "Allow cross-origin uploads (CORS)", false),
  ],
  examples: [{ label: "Small avatars", options: { maxSize: "5m", stream: false } }],
  run(c) {
    const path = pathOpt(c, "path", "/upload");
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      http(h) {
        if (c.o.bool("rateLimit", true)) h.d("limit_req_zone", "$binary_remote_addr", "zone=uploads:10m", "rate=2r/s");
      },
      server(s) {
        if (c.o.bool("errorJson", true)) {
          s.d("error_page", 413, "@too_large");
          s.sub("location", ["@too_large"], "l", (l) => {
            l.d("default_type", "application/json");
            l.d("return", 413, '\'{"error":"file_too_large"}\'');
          });
        }
        s.sub("location", [path], "l", (l) => {
          l.d("client_max_body_size", sizeOpt(c, "maxSize", "200m"));
          l.d("client_body_buffer_size", sizeOpt(c, "bodyBuffer", "256k"));
          l.d("client_body_timeout", timeOpt(c, "bodyTimeout", "120s"));
          l.d("client_body_temp_path", pathOpt(c, "tempPath", "/var/cache/nginx/client_temp"));
          if (c.o.bool("methods", true)) l.sub("limit_except", ["POST", "PUT"], "x", (x) => x.d("deny", "all"));
          if (c.o.bool("rateLimit", true)) l.d("limit_req", "zone=uploads", "burst=10", "nodelay");
          if (c.o.bool("cors")) l.d("add_header", "Access-Control-Allow-Origin", "*", "always");
          proxyBody(l, {
            pass: (c.o.str("backend", "http://127.0.0.1:3000") ?? "").trim(),
            requestBuffering: c.o.bool("stream", true) ? false : undefined,
            readTimeout: timeOpt(c, "proxyTimeout", "300s"),
            sendTimeout: timeOpt(c, "proxyTimeout", "300s"),
          });
        });
        s.sub("location", ["/"], "l", (l) => l.d("return", 404));
      },
    });
    return emitConfig(c, nodes, "upload.conf");
  },
});

// ------------------------------------------------------------------------------------------------ HTTP/2
genTool({
  slug: "nginx-http-2-config-generator",
  name: "HTTP/2 Config Generator",
  group: G,
  basic: ["domain", "certPath", "keyPath"],
  options: [
    txt("domain", "Domain name(s)", "example.com"),
    txt("certPath", "Certificate path", "/etc/letsencrypt/live/example.com/fullchain.pem"),
    txt("keyPath", "Private key path", "/etc/letsencrypt/live/example.com/privkey.pem"),
    num("streams", "Concurrent streams per connection", 128, 1, 1024),
    txt("recvBuffer", "http2_recv_buffer_size (per worker)", "256k"),
    txt("chunk", "http2_chunk_size", "8k"),
    txt("bodyPreread", "http2_body_preread_size", "64k"),
    txt("keepaliveTimeout", "keepalive_timeout", "65s"),
    num("keepaliveRequests", "keepalive_requests", 1000, 1, 1000000),
    bool("redirectHttp", "Redirect HTTP to HTTPS", true),
    bool("gzip", "Gzip (HTTP/2 does not compress bodies)", true),
    BACKEND,
  ],
  run(c) {
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      tls: {
        cert: pathOpt(c, "certPath", ""),
        key: pathOpt(c, "keyPath", ""),
        http2: true,
        hsts: true,
        redirectHttp: c.o.bool("redirectHttp", true),
        profile: "intermediate",
      },
      http(h) {
        h.d("http2_recv_buffer_size", sizeOpt(c, "recvBuffer", "256k"));
        if (c.o.bool("gzip", true)) gzipBlock(h);
      },
      server(s) {
        s.d("http2_max_concurrent_streams", intOpt(c, "streams", 128, 1, 1024));
        s.d("http2_chunk_size", sizeOpt(c, "chunk", "8k"));
        s.d("http2_body_preread_size", sizeOpt(c, "bodyPreread", "64k"));
        s.d("keepalive_timeout", timeOpt(c, "keepaliveTimeout", "65s"));
        s.d("keepalive_requests", intOpt(c, "keepaliveRequests", 1000, 1, 1000000));
        s.sub("location", ["/"], "l", (l) => backendOrStatic(c, l));
        if (!c.g.v("1.25.1")) c.g.note("http2", "info", "On nginx before 1.25.1 HTTP/2 is enabled with the http2 parameter of listen.");
      },
    });
    c.g.note(
      "http2_push",
      "info",
      "HTTP/2 server push (http2_push) was removed in nginx 1.25.1 and is no longer supported by browsers; use Link: rel=preload instead.",
    );
    return emitConfig(c, nodes, "http2.conf", [
      khActive()
        ? "# សាកល្បង: curl -I --http2 https://example.com  (រកមើល 'HTTP/2 200')"
        : "# Test: curl -I --http2 https://example.com  (look for 'HTTP/2 200')",
    ]);
  },
});

// ------------------------------------------------------------------------------------------------ HTTP/3
genTool({
  slug: "nginx-http-3-config-generator",
  name: "HTTP/3 Config Generator",
  group: G,
  basic: ["domain", "certPath", "keyPath"],
  options: [
    txt("domain", "Domain name(s)", "example.com"),
    txt("certPath", "Certificate path", "/etc/letsencrypt/live/example.com/fullchain.pem"),
    txt("keyPath", "Private key path", "/etc/letsencrypt/live/example.com/privkey.pem"),
    txt("altSvcAge", "Alt-Svc max-age (seconds)", "86400"),
    bool("retry", "QUIC address validation (quic_retry)", true),
    bool("gso", "UDP segmentation offload (quic_gso)", false),
    bool("earlyData", "0-RTT early data (replay risk)", false),
    num("streams", "http3_max_concurrent_streams", 128, 1, 1024),
    bool("keepHttp2", "Keep HTTP/2 and HTTP/1.1 for clients without HTTP/3", true),
    bool("redirectHttp", "Redirect HTTP to HTTPS", true),
    BACKEND,
  ],
  examples: [{ label: "With early data", options: { earlyData: true } }],
  run(c) {
    if (!/^\d+$/.test(c.o.str("altSvcAge", "86400") ?? "")) fail("Alt-Svc max-age must be a number of seconds.");
    const supported = c.g.v("1.25.0");
    if (!supported)
      c.g.note(
        "http3",
        "version",
        `HTTP/3 needs nginx 1.25.0 or newer (target ${c.t.nginxVersion}); this configuration falls back to HTTP/2.`,
      );
    const age = c.o.str("altSvcAge", "86400");
    const nodes = scaffold(c, {
      domain: domainOpt(c),
      tls: {
        cert: pathOpt(c, "certPath", ""),
        key: pathOpt(c, "keyPath", ""),
        http2: c.o.bool("keepHttp2", true),
        http3: false,
        hsts: true,
        redirectHttp: c.o.bool("redirectHttp", true),
        profile: "modern",
      },
      server(s) {
        if (supported) {
          s.d("listen", 443, "quic", "reuseport");
          s.d("listen", "[::]:443", "quic", "reuseport");
          s.d("http3", "on");
          s.d("http3_max_concurrent_streams", intOpt(c, "streams", 128, 1, 1024));
          if (c.o.bool("retry", true)) s.d("quic_retry", "on");
          if (c.o.bool("gso")) s.d("quic_gso", "on");
          s.d("add_header", "Alt-Svc", `'h3=":443"; ma=${age}'`, "always");
        }
        if (c.o.bool("earlyData")) {
          s.d("ssl_early_data", "on");
          s.d("proxy_set_header", "Early-Data", "$ssl_early_data");
        }
        s.sub("location", ["/"], "l", (l) => backendOrStatic(c, l));
      },
    });
    return emitConfig(c, nodes, "http3.conf", [
      khActive()
        ? "# បើកច្រក UDP 443 ក្នុងជញ្ជាំងភ្លើង (ទុក TCP 443 ឱ្យបើក)។ សាកល្បង: curl --http3 -I https://example.com"
        : "# Open UDP 443 in the firewall (TCP 443 stays open). Test: curl --http3 -I https://example.com",
      khActive()
        ? "# ការផ្ទុកឡើងវិញមិនប្តូរការស្ដាប់ QUIC ទេ។ ចាប់ផ្តើម nginx ឡើងវិញពេលបន្ថែម 'quic' លើកដំបូង។"
        : "# Reload does not change QUIC listeners: restart nginx the first time you add 'quic'.",
    ]);
  },
});

// ------------------------------------------------------------------------------------------------ performance analyzer
defineTool({
  slug: "nginx-performance-config-analyzer",
  name: "Performance Config Analyzer",
  group: G,
  inputLanguage: "nginx",
  outputLanguage: "text",
  basic: ["reportFormat"],
  options: [
    area(
      "config",
      "nginx.conf",
      "events { worker_connections 512; }\nhttp {\n  server {\n    listen 443 ssl;\n    server_name example.com;\n    ssl_certificate /etc/ssl/a.pem;\n    ssl_certificate_key /etc/ssl/a.key;\n    location / { proxy_pass http://127.0.0.1:3000; }\n    location ~* \\.(js|css|png)$ { root /var/www; }\n  }\n}",
      { required: true, rows: 14 },
    ),
    REPORT_FORMATS,
    ...targetOptions(),
  ],
  run(c) {
    const src = textIn(c.o, "config", true, 1_000_000, "an nginx configuration");
    const a = analyze(src, c.t, ["performance"]);
    const fmt = c.o.choice("reportFormat", ["text", "markdown", "json", "csv"] as const, "text");
    return new TextOut(
      analysisReport(a, fmt),
      `nginx-performance-analysis.${fmt === "markdown" ? "md" : fmt === "text" ? "txt" : fmt}`,
      "text/plain",
      { score: a.score, grade: a.grade, performance: a.summary.performance, findings: a.findings },
    );
  },
});
