/* Redirect configuration text for web servers and platforms. Targets must be a path or an absolute http(s) URL. */
import { invalid } from "../core/c-kit";

export const REDIRECT_TARGETS = ["nginx", "apache", "caddy", "express", "spring", "netlify", "vercel", "iis"] as const;
type Target = (typeof REDIRECT_TARGETS)[number];

interface Rule {
  from: string;
  to: string;
  status: number;
  prefix: boolean;
}

const SAFE_PATH = /^\/[A-Za-z0-9\-._~!$&'()*+,;=:@%/]*$/;
const SAFE_TO = /^(\/(?!\/)|https?:\/\/)[A-Za-z0-9\-._~!$&'()*+,;=:@%/?#[\]]*$/;

export function parseRedirects(lns: string[], def: number): Rule[] {
  return lns.map((l) => {
    const m = /^(\S+)\s*(?:->|=>|\s)\s*(\S+)(?:\s+(30[1-8]))?$/.exec(l);
    if (!m) return invalid(`bad rule: ${l.slice(0, 80)}`);
    let from = m[1];
    const prefix = from.endsWith("/*");
    if (prefix) from = from.slice(0, -1);
    if (!SAFE_PATH.test(from)) invalid(`unsafe source path: ${m[1].slice(0, 80)}`);
    if (!SAFE_TO.test(m[2])) invalid(`target must be a path or an http(s) URL: ${m[2].slice(0, 80)}`);
    return { from, to: m[2], status: m[3] ? Number(m[3]) : def, prefix };
  });
}

const rxEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const jsStr = (s: string) => JSON.stringify(s);
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export function redirectConfig(target: Target, lns: string[], def: number): { text: string; file: string; target: string; count: number } {
  const rules = parseRedirects(lns, def);
  const pre = (r: Rule) => (r.prefix && r.to.endsWith("/") ? `${r.to}$1` : r.to);
  let text = "";
  let file = "redirects.txt";
  switch (target) {
    case "nginx":
      file = "redirects.conf";
      text = `# Put inside the server { } block.\n${rules.map((r) => (r.prefix ? `location ^~ ${r.from} {\n    return ${r.status} ${r.to.endsWith("/") ? `${r.to}$request_uri` : r.to};\n}` : `location = ${r.from} {\n    return ${r.status} ${r.to};\n}`)).join("\n")}\n`;
      if (rules.some((r) => r.prefix && r.to.endsWith("/")))
        text +=
          "# Prefix rules that end with / keep the whole original path: change $request_uri to a rewrite if you want to drop the prefix.\n";
      break;
    case "apache":
      file = ".htaccess";
      text = `RewriteEngine On\n${rules.map((r) => (r.prefix ? `RewriteRule ^${rxEsc(r.from.replace(/^\//, ""))}(.*)$ ${pre(r)} [R=${r.status},L]` : `RewriteRule ^${rxEsc(r.from.replace(/^\//, ""))}$ ${r.to} [R=${r.status},L]`)).join("\n")}\n`;
      break;
    case "caddy":
      file = "Caddyfile";
      text = `${rules.map((r) => `redir ${r.prefix ? `${r.from}*` : r.from} ${r.prefix && r.to.endsWith("/") ? `${r.to}{uri}` : r.to} ${r.status}`).join("\n")}\n`;
      break;
    case "express":
      file = "redirects.js";
      text = `const express = require("express");\nconst router = express.Router();\n\n${rules.map((r) => `router.get(${jsStr(r.prefix ? `${r.from}*splat` : r.from)}, (req, res) => res.redirect(${r.status}, ${jsStr(r.to)}));`).join("\n")}\n\nmodule.exports = router;\n`;
      break;
    case "spring":
      file = "RedirectController.java";
      text = `import org.springframework.http.HttpHeaders;\nimport org.springframework.http.HttpStatus;\nimport org.springframework.http.ResponseEntity;\nimport org.springframework.web.bind.annotation.GetMapping;\nimport org.springframework.web.bind.annotation.RestController;\nimport java.net.URI;\n\n@RestController\npublic class RedirectController {\n${rules.map((r, i) => `\n    @GetMapping(${jsStr(r.prefix ? `${r.from}**` : r.from)})\n    public ResponseEntity<Void> redirect${i}() {\n        return ResponseEntity.status(${r.status}).location(URI.create(${jsStr(r.to)})).build();\n    }`).join("\n")}\n}\n`;
      break;
    case "netlify":
      file = "_redirects";
      text = `${rules.map((r) => `${r.prefix ? `${r.from}*` : r.from} ${r.prefix && r.to.endsWith("/") ? `${r.to}:splat` : r.to} ${r.status}`).join("\n")}\n`;
      break;
    case "vercel":
      file = "vercel.json";
      text = `${JSON.stringify({ redirects: rules.map((r) => ({ source: r.prefix ? `${r.from}:path*` : r.from, destination: r.prefix && r.to.endsWith("/") ? `${r.to}:path*` : r.to, statusCode: r.status })) }, null, 2)}\n`;
      break;
    default:
      file = "web.config";
      text = `<configuration>\n  <system.webServer>\n    <rewrite>\n      <rules>\n${rules.map((r, i) => `        <rule name="redirect-${i + 1}" stopProcessing="true">\n          <match url="^${xml(rxEsc(r.from.replace(/^\//, "")))}${r.prefix ? "(.*)" : "$"}" />\n          <action type="Redirect" url="${xml(pre(r))}" redirectType="${r.status === 301 ? "Permanent" : r.status === 302 ? "Found" : r.status === 303 ? "SeeOther" : r.status === 307 ? "Temporary" : "Permanent"}" />\n        </rule>`).join("\n")}\n      </rules>\n    </rewrite>\n  </system.webServer>\n</configuration>\n`;
  }
  return { text, file, target, count: rules.length };
}
