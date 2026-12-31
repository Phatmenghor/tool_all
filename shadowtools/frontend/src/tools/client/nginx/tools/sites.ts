/* Reusable server bodies: static site, single page app, PHP-FPM, proxied app, hidden-file protection. Used by many generators. */
import { Block, COMPRESSIBLE_TYPES, gzipBlock, proxyBody, securityHeaders, type ProxyOpts, type SecurityHeaderOpts } from "../builders";

export const STATIC_EXT = "css|js|mjs|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|eot";

export const DEFAULT_SEC_HEADERS: SecurityHeaderOpts = {
  xFrame: "SAMEORIGIN",
  xContentType: true,
  referrer: "strict-origin-when-cross-origin",
  permissions: "camera=(), microphone=(), geolocation=()",
};

/** Deny dotfiles (except /.well-known) and common backup / source artefacts. */
export function denyHidden(b: Block): void {
  b.sub("location", ["~", "/\\.(?!well-known)"], "l", (l) => {
    l.d("deny", "all");
    l.d("access_log", "off");
    l.d("log_not_found", "off");
  });
}

export interface StaticOpts {
  /** Try $uri.html before the directory (clean URLs). */
  cleanUrls?: boolean;
  root: string;
  index?: string;
  spa?: boolean;
  cache?: boolean;
  cacheDays?: number;
  gzip?: boolean;
  repeatHeaders?: (b: Block) => void;
  hidden?: boolean;
  errorPage404?: boolean;
  /** Fallback for SPA: file name. */
  fallback?: string;
}

export function staticSite(b: Block, o: StaticOpts): void {
  b.d("root", o.root);
  b.d("index", ...(o.index ?? "index.html").split(/\s+/));
  if (o.gzip) gzipBlock(b);
  if (o.hidden !== false) denyHidden(b);
  if (o.cache) {
    b.sub("location", ["~*", `\\.(?:${STATIC_EXT})$`], "l", (l) => {
      l.d("expires", `${o.cacheDays ?? 30}d`);
      l.d("add_header", "Cache-Control", '"public, immutable"');
      o.repeatHeaders?.(l);
      l.d("access_log", "off");
    });
  }
  if (o.spa) {
    const fb = o.fallback ?? "/index.html";
    b.sub("location", ["=", fb], "l", (l) => {
      l.d("add_header", "Cache-Control", '"no-cache"');
      o.repeatHeaders?.(l);
    });
    b.sub("location", ["/"], "l", (l) => {
      l.d("try_files", "$uri", "$uri/", fb);
    });
  } else {
    b.sub("location", ["/"], "l", (l) => {
      l.d("try_files", "$uri", ...(o.cleanUrls ? ["$uri.html"] : []), "$uri/", "=404");
    });
    if (o.errorPage404) b.d("error_page", 404, "/404.html");
  }
}

export interface PhpOpts {
  root: string;
  socket: string;
  index?: string;
  frontController?: boolean;
  uploads?: string;
  repeatHeaders?: (b: Block) => void;
}

export function phpSite(b: Block, o: PhpOpts): void {
  b.d("root", o.root);
  b.d("index", ...(o.index ?? "index.php index.html").split(/\s+/));
  denyHidden(b);
  b.sub("location", ["/"], "l", (l) => {
    l.d("try_files", "$uri", "$uri/", o.frontController ? "/index.php?$query_string" : "=404");
  });
  b.sub("location", ["~", "\\.php$"], "l", (l) => {
    l.d("try_files", "$uri", "=404");
    l.d("fastcgi_split_path_info", "^(.+\\.php)(/.+)$");
    l.d("fastcgi_pass", o.socket);
    l.d("fastcgi_index", "index.php");
    l.d("include", "fastcgi_params");
    l.d("fastcgi_param", "SCRIPT_FILENAME", "$document_root$fastcgi_script_name");
    l.d("fastcgi_param", "PATH_INFO", "$fastcgi_path_info");
    l.d("fastcgi_read_timeout", "60s");
  });
  if (o.uploads) {
    b.sub("location", ["~", `^/${o.uploads.replace(/^\/|\/$/g, "")}/.*\\.php$`], "l", (l) => {
      l.d("deny", "all");
    });
  }
}

export function proxySite(b: Block, path: string, o: ProxyOpts): void {
  b.sub("location", [path], "l", (l) => proxyBody(l, o));
}

export { gzipBlock, securityHeaders, COMPRESSIBLE_TYPES };
