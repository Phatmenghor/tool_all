import { expectedLabel } from "./kh-lines";
/* Code generation for the URL programming tools: one URL model, literal quoting per language and the program templates. Every program prints the URL it builds
 * (or the verdicts it computes) and starts with a comment that holds the expected output, so the generated code can be compiled, run and compared. */
import { invalid } from "./c-kit";

export const BUILD_LANGS = [
  "java",
  "kotlin",
  "javascript",
  "typescript",
  "python",
  "csharp",
  "php",
  "go",
  "rust",
  "ruby",
  "swift",
  "dart",
] as const;
export type Lang = (typeof BUILD_LANGS)[number];
export const GENERIC_LANGS = [
  "javascript",
  "typescript",
  "python",
  "java",
  "csharp",
  "go",
  "php",
  "ruby",
  "kotlin",
  "swift",
  "dart",
] as const;
export type GLang = (typeof GENERIC_LANGS)[number];

export const EXT: Record<Lang, string> = {
  java: "java",
  kotlin: "kt",
  javascript: "js",
  typescript: "ts",
  python: "py",
  csharp: "cs",
  php: "php",
  go: "go",
  rust: "rs",
  ruby: "rb",
  swift: "swift",
  dart: "dart",
};
const COMMENT: Record<Lang, string> = {
  java: "//",
  kotlin: "//",
  javascript: "//",
  typescript: "//",
  python: "#",
  csharp: "//",
  php: "//",
  go: "//",
  rust: "//",
  ruby: "#",
  swift: "//",
  dart: "//",
};

export const strictEnc = (s: string): string =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export interface Model {
  scheme: string;
  host: string;
  port: number | null;
  path: string[];
  query: [string, string][];
  fragment: string | null;
}

export function parseModel(text: string): Model {
  const raw = text.trim();
  if (!raw) invalid("enter an example URL");
  if (raw.length > 2048 || /[\u0000-\u001f\s]/.test(raw))
    invalid("the URL is empty, too long or contains spaces or control characters (encode them first)");
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return invalid("not an absolute URL");
  }
  if (!/^(https?|wss?|ftp):$/.test(u.protocol)) invalid("only http, https, ws, wss and ftp URLs are supported");
  if (u.username || u.password) invalid("credentials in the URL are not generated: pass them separately");
  const dec = (s: string) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  };
  return {
    scheme: u.protocol.slice(0, -1),
    host: u.hostname,
    port: u.port ? Number(u.port) : null,
    path: u.pathname.split("/").slice(1).map(dec),
    query: [...u.searchParams.entries()],
    fragment: u.hash ? dec(u.hash.slice(1)) : null,
  };
}

/** The URL every builder program must print. `plus` = the language serializes query spaces as "+". */
export function canonical(m: Model, plus = false): string {
  const q = m.query.map(([k, v]) => `${enc(k, plus)}=${enc(v, plus)}`).join("&");
  return `${m.scheme}://${m.host}${m.port ? `:${m.port}` : ""}/${m.path.map(strictEnc).join("/")}${q ? `?${q}` : ""}${m.fragment !== null ? `#${strictEnc(m.fragment)}` : ""}`;
}
const enc = (s: string, plus: boolean) => (plus ? strictEnc(s).replace(/%20/g, "+") : strictEnc(s));

/** A string literal of the language. */
export function lit(lang: Lang, s: string): string {
  if (lang === "php" || lang === "ruby") return `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
  if (lang === "python") return JSON.stringify(s).replace(/\\u([0-9a-f]{4})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  let e = s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  if (lang === "kotlin" || lang === "dart") e = e.replace(/\$/g, "\\$");
  return `"${e}"`;
}
export const ident = (s: string, def: string): string => {
  const v = s.trim() || def;
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(v)) invalid("name must be an identifier");
  return v;
};

const arr = (lang: Lang, items: string[]) => items.join(", ") + (items.length && lang === "rust" ? "" : "");
const origin = (m: Model) => `${m.scheme}://${m.host}${m.port ? `:${m.port}` : ""}`;
const pairsOf = (m: Model) => m.query.map(([k, v]) => [k, v] as const);
export const plusLangs: Lang[] = ["rust", "dart"];
const head = (lang: Lang, expected: string) => `${COMMENT[lang]} ${expectedLabel()} ${expected}\n`;
const F = (m: Model) => (m.fragment !== null ? m.fragment : null);

export type Kind = "uri-builder" | "url-api" | "searchparams" | "builder" | "spring-component" | "ts-builder" | "next-builder";

/** The builder program of a language. */
export function builder(lang: Lang, m: Model, cls: string, runnable: boolean, variant: Kind = "builder"): string {
  const L = (s: string) => lit(lang, s);
  const exp = (plus = false) => head(lang, canonical(m, plus));
  const segs = m.path;
  const q = pairsOf(m);
  const fr = F(m);
  switch (lang) {
    case "java": {
      if (variant === "spring-component")
        return `${exp()}import java.net.URI;\nimport org.springframework.stereotype.Component;\nimport org.springframework.web.util.UriComponentsBuilder;\n\n@Component\npublic class ${cls} {\n\n    public URI build() {\n        return UriComponentsBuilder.newInstance()\n                .scheme(${L(m.scheme)})\n                .host(${L(m.host)})${m.port ? `\n                .port(${m.port})` : ""}\n                .pathSegment(${segs.map(L).join(", ")})${q.map(([k, v]) => `\n                .queryParam(${L(k)}, ${L(v)})`).join("")}${fr !== null ? `\n                .fragment(${L(fr)})` : ""}\n                .build()\n                .encode()\n                .toUri();\n    }${runnable ? `\n\n    public static void main(String[] args) {\n        System.out.println(new ${cls}().build());\n    }` : ""}\n}\n`;
      return `${exp()}import java.net.URI;\nimport java.net.URLEncoder;\nimport java.nio.charset.StandardCharsets;\n\npublic class ${cls} {\n\n    private static String enc(String value) {\n        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20").replace("*", "%2A").replace("%7E", "~");\n    }\n\n    public static URI build() {\n        String[] segments = {${arr(lang, segs.map(L))}};\n        String[][] query = {${q.map(([k, v]) => `{${L(k)}, ${L(v)}}`).join(", ")}};\n        StringBuilder sb = new StringBuilder(${L(origin(m))});\n        for (String segment : segments) {\n            sb.append('/').append(enc(segment));\n        }\n        for (int i = 0; i < query.length; i++) {\n            sb.append(i == 0 ? '?' : '&').append(enc(query[i][0])).append('=').append(enc(query[i][1]));\n        }\n${fr !== null ? `        sb.append('#').append(enc(${L(fr)}));\n` : ""}        return URI.create(sb.toString());\n    }${runnable ? `\n\n    public static void main(String[] args) {\n        System.out.println(build());\n    }` : ""}\n}\n`;
    }
    case "kotlin":
      return `${exp()}import java.net.URI\nimport java.net.URLEncoder\n\nprivate fun enc(value: String): String =\n    URLEncoder.encode(value, Charsets.UTF_8).replace("+", "%20").replace("*", "%2A").replace("%7E", "~")\n\nfun ${cls.replace(/^./, (c) => c.toLowerCase())}(): URI {\n    val segments = listOf(${segs.map(L).join(", ")})\n    val query = listOf<Pair<String, String>>(${q.map(([k, v]) => `${L(k)} to ${L(v)}`).join(", ")})\n    val sb = StringBuilder(${L(origin(m))})\n    segments.forEach { sb.append('/').append(enc(it)) }\n    query.forEachIndexed { i, (k, v) -> sb.append(if (i == 0) '?' else '&').append(enc(k)).append('=').append(enc(v)) }\n${fr !== null ? `    sb.append('#').append(enc(${L(fr)}))\n` : ""}    return URI.create(sb.toString())\n}\n${runnable ? `\nfun main() {\n    println(${cls.replace(/^./, (c) => c.toLowerCase())}())\n}\n` : ""}`;
    case "javascript":
    case "typescript": {
      const ts = lang === "typescript";
      if (variant === "searchparams") {
        return `${head(lang, canonical(m, true))}function buildUrl()${ts ? ": string" : ""} {\n  const url = new URL(${L(origin(m))});\n  url.pathname = ${L(`/${segs.map(strictEnc).join("/")}`)};\n  const params = new URLSearchParams();\n${q.map(([k, v]) => `  params.append(${L(k)}, ${L(v)});`).join("\n")}\n  url.search = params.toString();\n${fr !== null ? `  url.hash = ${L(strictEnc(fr))};\n` : ""}  return url.toString();\n}\n${runnable ? "\nconsole.log(buildUrl());\n" : "\nexport { buildUrl };\n"}`;
      }
      if (variant === "next-builder")
        return `${exp()}// lib/urls.ts: one place that builds every absolute URL of the site.\nconst SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? ${L(origin(m))}).replace(/\\/+$/, "");\n\nconst enc = (value: string): string =>\n  encodeURIComponent(value).replace(/[!'()*]/g, (c) => \`%\${c.charCodeAt(0).toString(16).toUpperCase()}\`);\n\nexport interface UrlParts {\n  segments: string[];\n  query?: Record<string, string>;\n  hash?: string;\n}\n\nexport function buildUrl({ segments, query = {}, hash }: UrlParts): string {\n  const path = segments.map(enc).join("/");\n  const qs = Object.entries(query)\n    .map(([k, v]) => \`\${enc(k)}=\${enc(v)}\`)\n    .join("&");\n  return \`\${SITE_URL}/\${path}\${qs ? \`?\${qs}\` : ""}\${hash === undefined ? "" : \`#\${enc(hash)}\`}\`;\n}\n\nexport const exampleUrl = buildUrl({\n  segments: [${segs.map(L).join(", ")}],\n  query: {${q.map(([k, v]) => ` ${L(k)}: ${L(v)}`).join(",")} },${fr !== null ? `\n  hash: ${L(fr)},` : ""}\n});\n${runnable ? "\nconsole.log(exampleUrl);\n" : "\n// <Link href={exampleUrl}>Open</Link>\n"}`;
      if (variant === "url-api")
        return `${exp()}function buildUrl() {\n  const url = new URL(${L(origin(m))});\n  const segments = [${segs.map(L).join(", ")}];\n  const enc = (value${ts ? ": string" : ""}) => encodeURIComponent(value).replace(/[!'()*]/g, (c) => \`%\${c.charCodeAt(0).toString(16).toUpperCase()}\`);\n  url.pathname = "/" + segments.map(enc).join("/");\n  const query${ts ? ": [string, string][]" : ""} = [${q.map(([k, v]) => `[${L(k)}, ${L(v)}]`).join(", ")}];\n  url.search = query.map(([k, v]) => \`\${enc(k)}=\${enc(v)}\`).join("&");\n${fr !== null ? `  url.hash = enc(${L(fr)});\n` : ""}  return url.href;\n}\n${runnable ? "\nconsole.log(buildUrl());\n" : "\nexport { buildUrl };\n"}`;
      return `${exp()}${ts ? "interface Parts {\n  segments: string[];\n  query: [string, string][];\n  hash?: string;\n}\n\n" : ""}const enc = (value${ts ? ": string" : ""})${ts ? ": string" : ""} =>\n  encodeURIComponent(value).replace(/[!'()*]/g, (c) => \`%\${c.charCodeAt(0).toString(16).toUpperCase()}\`);\n\nexport function buildUrl(origin${ts ? ": string" : ""}, { segments, query, hash }${ts ? ": Parts" : ""})${ts ? ": string" : ""} {\n  const path = segments.map(enc).join("/");\n  const qs = query.map(([k, v]) => \`\${enc(k)}=\${enc(v)}\`).join("&");\n  return \`\${origin}/\${path}\${qs ? \`?\${qs}\` : ""}\${hash === undefined ? "" : \`#\${enc(hash)}\`}\`;\n}\n${runnable ? `\nconsole.log(\n  buildUrl(${L(origin(m))}, {\n    segments: [${segs.map(L).join(", ")}],\n    query: [${q.map(([k, v]) => `[${L(k)}, ${L(v)}]`).join(", ")}],${fr !== null ? `\n    hash: ${L(fr)},` : ""}\n  }),\n);\n` : ""}`;
    }
    case "python":
      return `${exp()}from urllib.parse import quote, urlunsplit\n\n\ndef build_url() -> str:\n    segments = [${segs.map(L).join(", ")}]\n    query = [${q.map(([k, v]) => `(${L(k)}, ${L(v)})`).join(", ")}]\n    path = "/" + "/".join(quote(s, safe="") for s in segments)\n    qs = "&".join(f"{quote(k, safe='')}={quote(v, safe='')}" for k, v in query)\n    return urlunsplit((${L(m.scheme)}, ${L(m.host + (m.port ? `:${m.port}` : ""))}, path, qs, ${fr !== null ? `quote(${L(fr)}, safe="")` : '""'}))\n${runnable ? '\n\nif __name__ == "__main__":\n    print(build_url())\n' : ""}`;
    case "csharp":
      return `${exp()}using System;\nusing System.Linq;\n\npublic static class ${cls}\n{\n    public static Uri Build()\n    {\n        string[] segments = { ${segs.map(L).join(", ")} };\n        (string Key, string Value)[] query = { ${q.map(([k, v]) => `(${L(k)}, ${L(v)})`).join(", ")} };\n        var builder = new UriBuilder(${L(m.scheme)}, ${L(m.host)}, ${m.port ?? -1})\n        {\n            Path = "/" + string.Join("/", segments.Select(Uri.EscapeDataString)),\n            Query = string.Join("&", query.Select(p => Uri.EscapeDataString(p.Key) + "=" + Uri.EscapeDataString(p.Value))),\n${fr !== null ? `            Fragment = Uri.EscapeDataString(${L(fr)}),\n` : ""}        };\n        return new Uri(builder.ToString());\n    }\n${runnable ? "\n    public static void Main()\n    {\n        Console.WriteLine(Build().AbsoluteUri);\n    }\n" : ""}}\n`;
    case "php":
      return `<?php\n${exp()}\nfunction build_url(): string\n{\n    $segments = [${segs.map(L).join(", ")}];\n    $query = [${q.map(([k, v]) => `[${L(k)}, ${L(v)}]`).join(", ")}];\n    $path = '/' . implode('/', array_map('rawurlencode', $segments));\n    $qs = implode('&', array_map(fn($p) => rawurlencode($p[0]) . '=' . rawurlencode($p[1]), $query));\n    return ${L(origin(m))} . $path . ($qs !== '' ? '?' . $qs : '')${fr !== null ? ` . '#' . rawurlencode(${L(fr)})` : ""};\n}\n${runnable ? "\necho build_url(), PHP_EOL;\n" : ""}`;
    case "go":
      return `${exp()}package main\n\nimport (\n\t"fmt"\n\t"net/url"\n\t"strings"\n)\n\nfunc enc(s string) string {\n\treturn strings.ReplaceAll(url.QueryEscape(s), "+", "%20")\n}\n\nfunc buildURL() string {\n\tsegments := []string{${segs.map(L).join(", ")}}\n\tquery := [][2]string{${q.map(([k, v]) => `{${L(k)}, ${L(v)}}`).join(", ")}}\n\tvar sb strings.Builder\n\tsb.WriteString(${L(origin(m))})\n\tfor _, s := range segments {\n\t\tsb.WriteString("/" + enc(s))\n\t}\n\tfor i, p := range query {\n\t\tif i == 0 {\n\t\t\tsb.WriteString("?")\n\t\t} else {\n\t\t\tsb.WriteString("&")\n\t\t}\n\t\tsb.WriteString(enc(p[0]) + "=" + enc(p[1]))\n\t}\n${fr !== null ? `\tsb.WriteString("#" + enc(${L(fr)}))\n` : ""}\tu, err := url.Parse(sb.String())\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\treturn u.String()\n}\n\nfunc main() {\n\t${runnable ? "fmt.Println(buildURL())" : "_ = buildURL()"}\n}\n`;
    case "rust":
      return `${head(lang, canonical(m, true))}// Cargo.toml: url = "2"\nuse url::Url;\n\nfn build_url() -> Result<Url, url::ParseError> {\n    let mut url = Url::parse(${L(origin(m))})?;\n    {\n        let mut path = url.path_segments_mut().map_err(|_| url::ParseError::RelativeUrlWithCannotBeABaseBase)?;\n        path.clear();\n        path.extend([${segs.map(L).join(", ")}]);\n    }\n${q.length ? `    url.query_pairs_mut()${q.map(([k, v]) => `\n        .append_pair(${L(k)}, ${L(v)})`).join("")};\n` : ""}${fr !== null ? `    url.set_fragment(Some(${L(fr)}));\n` : ""}    Ok(url)\n}\n\nfn main() {\n    ${runnable ? 'println!("{}", build_url().expect("valid URL"));' : "let _ = build_url();"}\n}\n`;
    case "ruby":
      return `${exp()}require "erb"\nrequire "uri"\n\ndef build_url\n  segments = [${segs.map(L).join(", ")}]\n  query = [${q.map(([k, v]) => `[${L(k)}, ${L(v)}]`).join(", ")}]\n  path = "/" + segments.map { |s| ERB::Util.url_encode(s) }.join("/")\n  qs = query.map { |k, v| "#{ERB::Util.url_encode(k)}=#{ERB::Util.url_encode(v)}" }.join("&")\n  uri = URI.parse(${L(origin(m))})\n  uri.path = path\n  uri.query = qs unless qs.empty?\n${fr !== null ? `  uri.fragment = ERB::Util.url_encode(${L(fr)})\n` : ""}  uri.to_s\nend\n${runnable ? "\nputs build_url\n" : ""}`;
    case "swift":
      return `${exp()}import Foundation\n\nlet unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")\n\nfunc enc(_ value: String) -> String {\n    value.addingPercentEncoding(withAllowedCharacters: unreserved) ?? value\n}\n\nfunc buildURL() -> URL {\n    let segments = [${segs.map(L).join(", ")}]\n    let query: [(String, String)] = [${q.map(([k, v]) => `(${L(k)}, ${L(v)})`).join(", ")}]\n    var components = URLComponents()\n    components.scheme = ${L(m.scheme)}\n    components.host = ${L(m.host)}\n${m.port ? `    components.port = ${m.port}\n` : ""}    components.percentEncodedPath = "/" + segments.map(enc).joined(separator: "/")\n${q.length ? '    components.percentEncodedQuery = query.map { "\\(enc($0.0))=\\(enc($0.1))" }.joined(separator: "&")\n' : ""}${fr !== null ? `    components.percentEncodedFragment = enc(${L(fr)})\n` : ""}    return components.url!\n}\n${runnable ? "\nprint(buildURL().absoluteString)\n" : ""}`;
    case "dart":
      return `${head(lang, canonical(m, true))}void main() {\n  final uri = Uri(\n    scheme: ${L(m.scheme)},\n    host: ${L(m.host)},\n${m.port ? `    port: ${m.port},\n` : ""}    pathSegments: [${segs.map(L).join(", ")}],\n${q.length ? `    queryParameters: {${q.map(([k, v]) => `${L(k)}: ${L(v)}`).join(", ")}},\n` : ""}${fr !== null ? `    fragment: ${L(fr)},\n` : ""}  );\n  ${runnable ? "print(uri);" : "uri.toString();"}\n}\n`;
  }
}
