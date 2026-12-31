import { expectedLabel } from "./kh-lines";
/* Programs that validate, encode, normalize and edit the query of URLs, in 11 languages, with reference implementations used for the expected output. */
import { strictEnc, lit, type GLang, type Lang } from "./c-codegen";

export const VALID_RX =
  "^[Hh][Tt][Tt][Pp][Ss]?://[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*(?::([0-9]{1,5}))?(?:[/?#][^\\x00-\\x20\\x7f]*)?$";
const SPLIT_RX = "^([A-Za-z][A-Za-z0-9+.-]*)://([^/?#]*)([^?#]*)(\\?[^#]*)?(#.*)?$";

export function refValid(u: string): boolean {
  if (u.length > 2048) return false;
  const m = new RegExp(VALID_RX).exec(u);
  if (!m) return false;
  if (m[1] !== undefined) {
    const p = Number(m[1]);
    if (p < 1 || p > 65535) return false;
  }
  return true;
}
export function refNormalize(u: string): string {
  const m = new RegExp(SPLIT_RX).exec(u);
  if (!m || m[2].includes("@")) return "invalid";
  const scheme = m[1].toLowerCase();
  let auth = m[2].toLowerCase();
  if (scheme === "http" && auth.endsWith(":80")) auth = auth.slice(0, -3);
  if (scheme === "https" && auth.endsWith(":443")) auth = auth.slice(0, -4);
  return `${scheme}://${auth}${m[3] === "" ? "/" : m[3]}${m[4] ?? ""}`;
}
export function refQuery(u: string, set: [string, string] | null, remove: string): string {
  const hash = u.indexOf("#");
  const frag = hash >= 0 ? u.slice(hash) : "";
  const rest = hash >= 0 ? u.slice(0, hash) : u;
  const qi = rest.indexOf("?");
  const head = qi >= 0 ? rest.slice(0, qi) : rest;
  let params = qi >= 0 && qi < rest.length - 1 ? rest.slice(qi + 1).split("&") : [];
  const nameOf = (p: string) => (p.includes("=") ? p.slice(0, p.indexOf("=")) : p);
  if (remove) params = params.filter((p) => nameOf(p) !== remove);
  if (set) {
    const entry = `${strictEnc(set[0])}=${strictEnc(set[1])}`;
    let done = false;
    params = params.flatMap((p) => (nameOf(p) === strictEnc(set[0]) ? (done ? [] : ((done = true), [entry])) : [p]));
    if (!done) params.push(entry);
  }
  return `${head}${params.length ? `?${params.join("&")}` : ""}${frag}`;
}

const hdr = (c: string, lines: string[]) => `${c} ${expectedLabel()}\n${lines.map((l) => `${c}   ${l}`).join("\n")}\n`;

type Feature = "validate" | "encode" | "normalize" | "query";
export interface GenOpts {
  items: string[];
  setName: string;
  setValue: string;
  removeName: string;
}

export function generic(feature: Feature, lang: GLang, g: GenOpts): string {
  const L = (s: string) => lit(lang as Lang, s);
  const items = g.items;
  const C = lang === "python" || lang === "ruby" ? "#" : "//";
  const expected =
    feature === "validate"
      ? items.map((u) => `${u} -> ${refValid(u) ? "valid" : "invalid"}`)
      : feature === "encode"
        ? items.map((u) => strictEnc(u))
        : feature === "normalize"
          ? items.map((u) => refNormalize(u))
          : items.map((u) => refQuery(u, g.setName ? [g.setName, g.setValue] : null, g.removeName));
  const exp = (lang === "php" ? "" : "") + hdr(C, expected);
  const arrLit = (xs: string[], open: string, close: string) => `${open}${xs.map(L).join(", ")}${close}`;
  const set = g.setName ? ([g.setName, g.setValue] as const) : null;
  switch (feature) {
    case "validate": {
      const rx = VALID_RX;
      switch (lang) {
        case "javascript":
        case "typescript": {
          const ts = lang === "typescript";
          return `${exp}const URL_PATTERN = new RegExp(${L(rx)});\n\nexport function isValidUrl(value${ts ? ": string" : ""})${ts ? ": boolean" : ""} {\n  if (value.length > 2048) return false;\n  const match = URL_PATTERN.exec(value);\n  if (!match) return false;\n  if (match[1] !== undefined) {\n    const port = Number(match[1]);\n    if (port < 1 || port > 65535) return false;\n  }\n  return true;\n}\n\nfor (const url of ${arrLit(items, "[", "]")}) {\n  console.log(\`\${url} -> \${isValidUrl(url) ? "valid" : "invalid"}\`);\n}\n`;
        }
        case "python":
          return `${exp}import re\n\nURL_PATTERN = re.compile(${L(rx)})\n\n\ndef is_valid_url(value: str) -> bool:\n    if len(value) > 2048:\n        return False\n    match = URL_PATTERN.fullmatch(value)\n    if not match:\n        return False\n    if match.group(1) is not None and not 1 <= int(match.group(1)) <= 65535:\n        return False\n    return True\n\n\nfor url in ${arrLit(items, "[", "]")}:\n    print(f"{url} -> {'valid' if is_valid_url(url) else 'invalid'}")\n`;
        case "java":
          return `${exp}import java.util.regex.Matcher;\nimport java.util.regex.Pattern;\n\npublic class UrlValidator {\n    private static final Pattern URL_PATTERN = Pattern.compile(${L(rx)});\n\n    public static boolean isValidUrl(String value) {\n        if (value.length() > 2048) return false;\n        Matcher m = URL_PATTERN.matcher(value);\n        if (!m.matches()) return false;\n        if (m.group(1) != null) {\n            int port = Integer.parseInt(m.group(1));\n            if (port < 1 || port > 65535) return false;\n        }\n        return true;\n    }\n\n    public static void main(String[] args) {\n        for (String url : new String[] ${arrLit(items, "{", "}")}) {\n            System.out.println(url + " -> " + (isValidUrl(url) ? "valid" : "invalid"));\n        }\n    }\n}\n`;
        case "kotlin":
          return `${exp}private val URL_PATTERN = Regex(${L(rx)})\n\nfun isValidUrl(value: String): Boolean {\n    if (value.length > 2048) return false\n    val match = URL_PATTERN.matchEntire(value) ?: return false\n    val port = match.groups[1]?.value?.toInt()\n    return port == null || port in 1..65535\n}\n\nfun main() {\n    for (url in listOf(${items.map(L).join(", ")})) {\n        println("$url -> \${if (isValidUrl(url)) "valid" else "invalid"}")\n    }\n}\n`;
        case "csharp":
          return `${exp}using System;\nusing System.Text.RegularExpressions;\n\npublic static class UrlValidator\n{\n    private static readonly Regex UrlPattern = new Regex(${L(rx)});\n\n    public static bool IsValidUrl(string value)\n    {\n        if (value.Length > 2048) return false;\n        var m = UrlPattern.Match(value);\n        if (!m.Success) return false;\n        if (m.Groups[1].Success)\n        {\n            var port = int.Parse(m.Groups[1].Value);\n            if (port < 1 || port > 65535) return false;\n        }\n        return true;\n    }\n\n    public static void Main()\n    {\n        foreach (var url in new[] { ${items.map(L).join(", ")} })\n        {\n            Console.WriteLine(url + " -> " + (IsValidUrl(url) ? "valid" : "invalid"));\n        }\n    }\n}\n`;
        case "go":
          return `${exp}package main\n\nimport (\n\t"fmt"\n\t"regexp"\n\t"strconv"\n)\n\nvar urlPattern = regexp.MustCompile(${L(rx)})\n\nfunc isValidURL(value string) bool {\n\tif len(value) > 2048 {\n\t\treturn false\n\t}\n\tm := urlPattern.FindStringSubmatch(value)\n\tif m == nil {\n\t\treturn false\n\t}\n\tif m[1] != "" {\n\t\tport, _ := strconv.Atoi(m[1])\n\t\tif port < 1 || port > 65535 {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n\nfunc main() {\n\tfor _, url := range []string{${items.map(L).join(", ")}} {\n\t\tverdict := "invalid"\n\t\tif isValidURL(url) {\n\t\t\tverdict = "valid"\n\t\t}\n\t\tfmt.Println(url + " -> " + verdict)\n\t}\n}\n`;
        case "php":
          return `<?php\n${exp}\nfunction is_valid_url(string $value): bool\n{\n    if (strlen($value) > 2048) {\n        return false;\n    }\n    if (!preg_match('~' . ${L(rx)} . '~D', $value, $m)) {\n        return false;\n    }\n    if (isset($m[1]) && $m[1] !== '') {\n        $port = (int) $m[1];\n        if ($port < 1 || $port > 65535) {\n            return false;\n        }\n    }\n    return true;\n}\n\nforeach ([${items.map(L).join(", ")}] as $url) {\n    echo $url, ' -> ', is_valid_url($url) ? 'valid' : 'invalid', PHP_EOL;\n}\n`;
        case "ruby":
          return `${exp}URL_PATTERN = Regexp.new(${L(rx)})\n\ndef valid_url?(value)\n  return false if value.length > 2048\n  match = URL_PATTERN.match(value)\n  return false unless match\n  return false if match[1] && !(1..65535).cover?(match[1].to_i)\n  true\nend\n\n${arrLit(items, "[", "]")}.each do |url|\n  puts "#{url} -> #{valid_url?(url) ? 'valid' : 'invalid'}"\nend\n`;
        case "swift":
          return `${exp}import Foundation\n\nlet urlPattern = try! NSRegularExpression(pattern: ${L(rx)})\n\nfunc isValidURL(_ value: String) -> Bool {\n    if value.count > 2048 { return false }\n    let range = NSRange(value.startIndex..., in: value)\n    guard let m = urlPattern.firstMatch(in: value, range: range), m.range == range else { return false }\n    let portRange = m.range(at: 1)\n    if portRange.location != NSNotFound, let r = Range(portRange, in: value), let port = Int(value[r]) {\n        if port < 1 || port > 65535 { return false }\n    }\n    return true\n}\n\nfor url in ${arrLit(items, "[", "]")} {\n    print("\\(url) -> \\(isValidURL(url) ? "valid" : "invalid")")\n}\n`;
        default:
          return `${exp}final urlPattern = RegExp(${L(rx)});\n\nbool isValidUrl(String value) {\n  if (value.length > 2048) return false;\n  final m = urlPattern.firstMatch(value);\n  if (m == null || m.start != 0 || m.end != value.length) return false;\n  final port = m.group(1);\n  if (port != null) {\n    final n = int.parse(port);\n    if (n < 1 || n > 65535) return false;\n  }\n  return true;\n}\n\nvoid main() {\n  for (final url in ${arrLit(items, "[", "]")}) {\n    print('$url -> \${isValidUrl(url) ? "valid" : "invalid"}');\n  }\n}\n`;
      }
    }
    case "encode": {
      switch (lang) {
        case "javascript":
        case "typescript": {
          const ts = lang === "typescript";
          return `${exp}export const encodeComponent = (value${ts ? ": string" : ""})${ts ? ": string" : ""} =>\n  encodeURIComponent(value).replace(/[!'()*]/g, (c) => \`%\${c.charCodeAt(0).toString(16).toUpperCase()}\`);\n\nfor (const text of ${arrLit(items, "[", "]")}) {\n  const encoded = encodeComponent(text);\n  console.log(encoded);\n  if (decodeURIComponent(encoded) !== text) throw new Error("round trip failed");\n}\n`;
        }
        case "python":
          return `${exp}from urllib.parse import quote, unquote\n\nfor text in ${arrLit(items, "[", "]")}:\n    encoded = quote(text, safe="")\n    print(encoded)\n    assert unquote(encoded) == text, "round trip failed"\n`;
        case "java":
          return `${exp}import java.net.URLDecoder;\nimport java.net.URLEncoder;\nimport java.nio.charset.StandardCharsets;\n\npublic class UrlEncoding {\n    static String encode(String value) {\n        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20").replace("*", "%2A").replace("%7E", "~");\n    }\n\n    public static void main(String[] args) {\n        for (String text : new String[] ${arrLit(items, "{", "}")}) {\n            String encoded = encode(text);\n            System.out.println(encoded);\n            if (!URLDecoder.decode(encoded, StandardCharsets.UTF_8).equals(text)) throw new IllegalStateException("round trip failed");\n        }\n    }\n}\n`;
        case "kotlin":
          return `${exp}import java.net.URLDecoder\nimport java.net.URLEncoder\n\nfun encode(value: String): String =\n    URLEncoder.encode(value, Charsets.UTF_8).replace("+", "%20").replace("*", "%2A").replace("%7E", "~")\n\nfun main() {\n    for (text in listOf(${items.map(L).join(", ")})) {\n        val encoded = encode(text)\n        println(encoded)\n        check(URLDecoder.decode(encoded, Charsets.UTF_8) == text) { "round trip failed" }\n    }\n}\n`;
        case "csharp":
          return `${exp}using System;\n\npublic static class UrlEncoding\n{\n    public static void Main()\n    {\n        foreach (var text in new[] { ${items.map(L).join(", ")} })\n        {\n            var encoded = Uri.EscapeDataString(text);\n            Console.WriteLine(encoded);\n            if (Uri.UnescapeDataString(encoded) != text) throw new InvalidOperationException("round trip failed");\n        }\n    }\n}\n`;
        case "go":
          return `${exp}package main\n\nimport (\n\t"fmt"\n\t"net/url"\n\t"strings"\n)\n\nfunc main() {\n\tfor _, text := range []string{${items.map(L).join(", ")}} {\n\t\tencoded := strings.ReplaceAll(url.QueryEscape(text), "+", "%20")\n\t\tfmt.Println(encoded)\n\t\tdecoded, err := url.QueryUnescape(encoded)\n\t\tif err != nil || decoded != text {\n\t\t\tpanic("round trip failed")\n\t\t}\n\t}\n}\n`;
        case "php":
          return `<?php\n${exp}\nforeach ([${items.map(L).join(", ")}] as $text) {\n    $encoded = rawurlencode($text);\n    echo $encoded, PHP_EOL;\n    if (rawurldecode($encoded) !== $text) {\n        throw new RuntimeException('round trip failed');\n    }\n}\n`;
        case "ruby":
          return `${exp}require "erb"\nrequire "uri"\n\n${arrLit(items, "[", "]")}.each do |text|\n  encoded = ERB::Util.url_encode(text)\n  puts encoded\n  raise "round trip failed" unless URI.decode_www_form_component(encoded) == text\nend\n`;
        case "swift":
          return `${exp}import Foundation\n\nlet unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")\n\nfor text in ${arrLit(items, "[", "]")} {\n    let encoded = text.addingPercentEncoding(withAllowedCharacters: unreserved) ?? text\n    print(encoded)\n    precondition(encoded.removingPercentEncoding == text, "round trip failed")\n}\n`;
        default:
          return `${exp}String encode(String value) =>\n    Uri.encodeComponent(value).replaceAllMapped(RegExp(r"[!'()*]"), (m) => '%\${m[0]!.codeUnitAt(0).toRadixString(16).toUpperCase()}');\n\nvoid main() {\n  for (final text in ${arrLit(items, "[", "]")}) {\n    final encoded = encode(text);\n    print(encoded);\n    if (Uri.decodeComponent(encoded) != text) throw StateError('round trip failed');\n  }\n}\n`;
      }
    }
    case "normalize": {
      const rx = SPLIT_RX;
      switch (lang) {
        case "javascript":
        case "typescript": {
          const ts = lang === "typescript";
          return `${exp}const PARTS = new RegExp(${L(rx)});\n\nexport function normalizeUrl(value${ts ? ": string" : ""})${ts ? ": string" : ""} {\n  const m = PARTS.exec(value);\n  if (!m || m[2].includes("@")) return "invalid";\n  const scheme = m[1].toLowerCase();\n  let authority = m[2].toLowerCase();\n  if (scheme === "http" && authority.endsWith(":80")) authority = authority.slice(0, -3);\n  if (scheme === "https" && authority.endsWith(":443")) authority = authority.slice(0, -4);\n  return \`\${scheme}://\${authority}\${m[3] === "" ? "/" : m[3]}\${m[4] ?? ""}\`;\n}\n\nfor (const url of ${arrLit(items, "[", "]")}) console.log(normalizeUrl(url));\n`;
        }
        case "python":
          return `${exp}import re\n\nPARTS = re.compile(${L(rx)})\n\n\ndef normalize_url(value: str) -> str:\n    m = PARTS.fullmatch(value)\n    if not m or "@" in m.group(2):\n        return "invalid"\n    scheme = m.group(1).lower()\n    authority = m.group(2).lower()\n    if scheme == "http" and authority.endswith(":80"):\n        authority = authority[:-3]\n    if scheme == "https" and authority.endswith(":443"):\n        authority = authority[:-4]\n    return f"{scheme}://{authority}{m.group(3) or '/'}{m.group(4) or ''}"\n\n\nfor url in ${arrLit(items, "[", "]")}:\n    print(normalize_url(url))\n`;
        case "java":
          return `${exp}import java.util.Locale;\nimport java.util.regex.Matcher;\nimport java.util.regex.Pattern;\n\npublic class UrlNormalizer {\n    private static final Pattern PARTS = Pattern.compile(${L(rx)});\n\n    static String normalize(String value) {\n        Matcher m = PARTS.matcher(value);\n        if (!m.matches() || m.group(2).contains("@")) return "invalid";\n        String scheme = m.group(1).toLowerCase(Locale.ROOT);\n        String authority = m.group(2).toLowerCase(Locale.ROOT);\n        if (scheme.equals("http") && authority.endsWith(":80")) authority = authority.substring(0, authority.length() - 3);\n        if (scheme.equals("https") && authority.endsWith(":443")) authority = authority.substring(0, authority.length() - 4);\n        String path = m.group(3).isEmpty() ? "/" : m.group(3);\n        return scheme + "://" + authority + path + (m.group(4) == null ? "" : m.group(4));\n    }\n\n    public static void main(String[] args) {\n        for (String url : new String[] ${arrLit(items, "{", "}")}) {\n            System.out.println(normalize(url));\n        }\n    }\n}\n`;
        case "kotlin":
          return `${exp}private val PARTS = Regex(${L(rx)})\n\nfun normalizeUrl(value: String): String {\n    val m = PARTS.matchEntire(value) ?: return "invalid"\n    if ("@" in m.groupValues[2]) return "invalid"\n    val scheme = m.groupValues[1].lowercase()\n    var authority = m.groupValues[2].lowercase()\n    if (scheme == "http" && authority.endsWith(":80")) authority = authority.dropLast(3)\n    if (scheme == "https" && authority.endsWith(":443")) authority = authority.dropLast(4)\n    val path = m.groupValues[3].ifEmpty { "/" }\n    return "$scheme://$authority$path\${m.groupValues[4]}"\n}\n\nfun main() {\n    for (url in listOf(${items.map(L).join(", ")})) println(normalizeUrl(url))\n}\n`;
        case "csharp":
          return `${exp}using System;\nusing System.Text.RegularExpressions;\n\npublic static class UrlNormalizer\n{\n    private static readonly Regex Parts = new Regex(${L(rx)});\n\n    public static string Normalize(string value)\n    {\n        var m = Parts.Match(value);\n        if (!m.Success || m.Groups[2].Value.Contains('@')) return "invalid";\n        var scheme = m.Groups[1].Value.ToLowerInvariant();\n        var authority = m.Groups[2].Value.ToLowerInvariant();\n        if (scheme == "http" && authority.EndsWith(":80")) authority = authority[..^3];\n        if (scheme == "https" && authority.EndsWith(":443")) authority = authority[..^4];\n        var path = m.Groups[3].Value.Length == 0 ? "/" : m.Groups[3].Value;\n        return scheme + "://" + authority + path + m.Groups[4].Value;\n    }\n\n    public static void Main()\n    {\n        foreach (var url in new[] { ${items.map(L).join(", ")} }) Console.WriteLine(Normalize(url));\n    }\n}\n`;
        case "go":
          return `${exp}package main\n\nimport (\n\t"fmt"\n\t"regexp"\n\t"strings"\n)\n\nvar parts = regexp.MustCompile(${L(rx)})\n\nfunc normalize(value string) string {\n\tm := parts.FindStringSubmatch(value)\n\tif m == nil || strings.Contains(m[2], "@") {\n\t\treturn "invalid"\n\t}\n\tscheme := strings.ToLower(m[1])\n\tauthority := strings.ToLower(m[2])\n\tif scheme == "http" && strings.HasSuffix(authority, ":80") {\n\t\tauthority = strings.TrimSuffix(authority, ":80")\n\t}\n\tif scheme == "https" && strings.HasSuffix(authority, ":443") {\n\t\tauthority = strings.TrimSuffix(authority, ":443")\n\t}\n\tpath := m[3]\n\tif path == "" {\n\t\tpath = "/"\n\t}\n\treturn scheme + "://" + authority + path + m[4]\n}\n\nfunc main() {\n\tfor _, url := range []string{${items.map(L).join(", ")}} {\n\t\tfmt.Println(normalize(url))\n\t}\n}\n`;
        case "php":
          return `<?php\n${exp}\nfunction normalize_url(string $value): string\n{\n    if (!preg_match('~' . ${L(rx)} . '~D', $value, $m) || str_contains($m[2], '@')) {\n        return 'invalid';\n    }\n    $scheme = strtolower($m[1]);\n    $authority = strtolower($m[2]);\n    if ($scheme === 'http' && str_ends_with($authority, ':80')) {\n        $authority = substr($authority, 0, -3);\n    }\n    if ($scheme === 'https' && str_ends_with($authority, ':443')) {\n        $authority = substr($authority, 0, -4);\n    }\n    $path = ($m[3] ?? '') === '' ? '/' : $m[3];\n    return $scheme . '://' . $authority . $path . ($m[4] ?? '');\n}\n\nforeach ([${items.map(L).join(", ")}] as $url) {\n    echo normalize_url($url), PHP_EOL;\n}\n`;
        case "ruby":
          return `${exp}PARTS = Regexp.new(${L(rx)})\n\ndef normalize_url(value)\n  m = PARTS.match(value)\n  return "invalid" if m.nil? || m[2].include?("@")\n  scheme = m[1].downcase\n  authority = m[2].downcase\n  authority = authority[0...-3] if scheme == "http" && authority.end_with?(":80")\n  authority = authority[0...-4] if scheme == "https" && authority.end_with?(":443")\n  path = m[3].empty? ? "/" : m[3]\n  "#{scheme}://#{authority}#{path}#{m[4]}"\nend\n\n${arrLit(items, "[", "]")}.each { |url| puts normalize_url(url) }\n`;
        case "swift":
          return `${exp}import Foundation\n\nlet parts = try! NSRegularExpression(pattern: ${L(rx)})\n\nfunc group(_ m: NSTextCheckingResult, _ i: Int, in s: String) -> String {\n    let r = m.range(at: i)\n    guard r.location != NSNotFound, let range = Range(r, in: s) else { return "" }\n    return String(s[range])\n}\n\nfunc normalize(_ value: String) -> String {\n    let full = NSRange(value.startIndex..., in: value)\n    guard let m = parts.firstMatch(in: value, range: full), m.range == full else { return "invalid" }\n    let scheme = group(m, 1, in: value).lowercased()\n    var authority = group(m, 2, in: value).lowercased()\n    if authority.contains("@") { return "invalid" }\n    if scheme == "http" && authority.hasSuffix(":80") { authority.removeLast(3) }\n    if scheme == "https" && authority.hasSuffix(":443") { authority.removeLast(4) }\n    let path = group(m, 3, in: value)\n    return "\\(scheme)://\\(authority)\\(path.isEmpty ? "/" : path)\\(group(m, 4, in: value))"\n}\n\nfor url in ${arrLit(items, "[", "]")} {\n    print(normalize(url))\n}\n`;
        default:
          return `${exp}final parts = RegExp(${L(rx)});\n\nString normalizeUrl(String value) {\n  final m = parts.firstMatch(value);\n  if (m == null || m.start != 0 || m.end != value.length || m.group(2)!.contains('@')) return 'invalid';\n  final scheme = m.group(1)!.toLowerCase();\n  var authority = m.group(2)!.toLowerCase();\n  if (scheme == 'http' && authority.endsWith(':80')) authority = authority.substring(0, authority.length - 3);\n  if (scheme == 'https' && authority.endsWith(':443')) authority = authority.substring(0, authority.length - 4);\n  final path = m.group(3)!.isEmpty ? '/' : m.group(3)!;\n  return '$scheme://$authority$path\${m.group(4) ?? ''}';\n}\n\nvoid main() {\n  for (final url in ${arrLit(items, "[", "]")}) {\n    print(normalizeUrl(url));\n  }\n}\n`;
      }
    }
    default: {
      const sn = set ? strictEnc(set[0]) : "";
      const se = set ? `${strictEnc(set[0])}=${strictEnc(set[1])}` : "";
      const rm = g.removeName;
      switch (lang) {
        case "javascript":
        case "typescript": {
          const ts = lang === "typescript";
          return `${exp}export function editQuery(value${ts ? ": string" : ""})${ts ? ": string" : ""} {\n  const hash = value.indexOf("#");\n  const fragment = hash >= 0 ? value.slice(hash) : "";\n  const rest = hash >= 0 ? value.slice(0, hash) : value;\n  const q = rest.indexOf("?");\n  const head = q >= 0 ? rest.slice(0, q) : rest;\n  let params${ts ? ": string[]" : ""} = q >= 0 && q < rest.length - 1 ? rest.slice(q + 1).split("&") : [];\n  const nameOf = (p${ts ? ": string" : ""}) => (p.includes("=") ? p.slice(0, p.indexOf("=")) : p);\n${rm ? `  params = params.filter((p) => nameOf(p) !== ${L(rm)});\n` : ""}${set ? `  let done = false;\n  params = params.flatMap((p) => (nameOf(p) === ${L(sn)} ? (done ? [] : ((done = true), [${L(se)}])) : [p]));\n  if (!done) params.push(${L(se)});\n` : ""}  return head + (params.length ? "?" + params.join("&") : "") + fragment;\n}\n\nfor (const url of ${arrLit(items, "[", "]")}) console.log(editQuery(url));\n`;
        }
        case "python":
          return `${exp}def edit_query(value: str) -> str:\n    head, hash, fragment = value.partition("#")\n    fragment = hash + fragment\n    path, mark, query = head.partition("?")\n    params = query.split("&") if query else []\n    name_of = lambda p: p.split("=", 1)[0]\n${rm ? `    params = [p for p in params if name_of(p) != ${L(rm)}]\n` : ""}${set ? `    out, done = [], False\n    for p in params:\n        if name_of(p) == ${L(sn)}:\n            if not done:\n                out.append(${L(se)})\n                done = True\n        else:\n            out.append(p)\n    if not done:\n        out.append(${L(se)})\n    params = out\n` : ""}    return path + ("?" + "&".join(params) if params else "") + fragment\n\n\nfor url in ${arrLit(items, "[", "]")}:\n    print(edit_query(url))\n`;
        case "java":
          return `${exp}import java.util.ArrayList;\nimport java.util.List;\n\npublic class QueryEditor {\n    static String nameOf(String p) {\n        int i = p.indexOf('=');\n        return i < 0 ? p : p.substring(0, i);\n    }\n\n    static String edit(String value) {\n        int hash = value.indexOf('#');\n        String fragment = hash >= 0 ? value.substring(hash) : "";\n        String rest = hash >= 0 ? value.substring(0, hash) : value;\n        int q = rest.indexOf('?');\n        String head = q >= 0 ? rest.substring(0, q) : rest;\n        List<String> params = new ArrayList<>();\n        if (q >= 0 && q < rest.length() - 1) for (String p : rest.substring(q + 1).split("&", -1)) params.add(p);\n${rm ? `        params.removeIf(p -> nameOf(p).equals(${L(rm)}));\n` : ""}${set ? `        List<String> out = new ArrayList<>();\n        boolean done = false;\n        for (String p : params) {\n            if (nameOf(p).equals(${L(sn)})) {\n                if (!done) out.add(${L(se)});\n                done = true;\n            } else out.add(p);\n        }\n        if (!done) out.add(${L(se)});\n        params = out;\n` : ""}        return head + (params.isEmpty() ? "" : "?" + String.join("&", params)) + fragment;\n    }\n\n    public static void main(String[] args) {\n        for (String url : new String[] ${arrLit(items, "{", "}")}) System.out.println(edit(url));\n    }\n}\n`;
        case "kotlin":
          return `${exp}fun nameOf(p: String) = p.substringBefore("=")\n\nfun editQuery(value: String): String {\n    val fragment = if ('#' in value) "#" + value.substringAfter('#') else ""\n    val rest = value.substringBefore('#')\n    val head = rest.substringBefore('?')\n    var params = if ('?' in rest && rest.substringAfter('?').isNotEmpty()) rest.substringAfter('?').split("&") else emptyList()\n${rm ? `    params = params.filter { nameOf(it) != ${L(rm)} }\n` : ""}${set ? `    val out = mutableListOf<String>()\n    var done = false\n    for (p in params) {\n        if (nameOf(p) == ${L(sn)}) {\n            if (!done) out.add(${L(se)})\n            done = true\n        } else out.add(p)\n    }\n    if (!done) out.add(${L(se)})\n    params = out\n` : ""}    return head + (if (params.isEmpty()) "" else "?" + params.joinToString("&")) + fragment\n}\n\nfun main() {\n    for (url in listOf(${items.map(L).join(", ")})) println(editQuery(url))\n}\n`;
        case "csharp":
          return `${exp}using System;\nusing System.Collections.Generic;\nusing System.Linq;\n\npublic static class QueryEditor\n{\n    static string NameOf(string p) => p.Contains('=') ? p[..p.IndexOf('=')] : p;\n\n    public static string Edit(string value)\n    {\n        int hash = value.IndexOf('#');\n        string fragment = hash >= 0 ? value[hash..] : "";\n        string rest = hash >= 0 ? value[..hash] : value;\n        int q = rest.IndexOf('?');\n        string head = q >= 0 ? rest[..q] : rest;\n        var ps = q >= 0 && q < rest.Length - 1 ? rest[(q + 1)..].Split('&').ToList() : new List<string>();\n${rm ? `        ps = ps.Where(p => NameOf(p) != ${L(rm)}).ToList();\n` : ""}${set ? `        var output = new List<string>();\n        bool done = false;\n        foreach (var p in ps)\n        {\n            if (NameOf(p) == ${L(sn)}) { if (!done) output.Add(${L(se)}); done = true; }\n            else output.Add(p);\n        }\n        if (!done) output.Add(${L(se)});\n        ps = output;\n` : ""}        return head + (ps.Count == 0 ? "" : "?" + string.Join("&", ps)) + fragment;\n    }\n\n    public static void Main()\n    {\n        foreach (var url in new[] { ${items.map(L).join(", ")} }) Console.WriteLine(Edit(url));\n    }\n}\n`;
        case "go":
          return `${exp}package main\n\nimport (\n\t"fmt"\n\t"strings"\n)\n\nfunc nameOf(p string) string {\n\tname, _, _ := strings.Cut(p, "=")\n\treturn name\n}\n\nfunc editQuery(value string) string {\n\tfragment := ""\n\tif i := strings.Index(value, "#"); i >= 0 {\n\t\tfragment = value[i:]\n\t\tvalue = value[:i]\n\t}\n\thead, query, _ := strings.Cut(value, "?")\n\tvar params []string\n\tif query != "" {\n\t\tparams = strings.Split(query, "&")\n\t}\n${rm ? `\tkept := params[:0:0]\n\tfor _, p := range params {\n\t\tif nameOf(p) != ${L(rm)} {\n\t\t\tkept = append(kept, p)\n\t\t}\n\t}\n\tparams = kept\n` : ""}${set ? `\tvar out []string\n\tdone := false\n\tfor _, p := range params {\n\t\tif nameOf(p) == ${L(sn)} {\n\t\t\tif !done {\n\t\t\t\tout = append(out, ${L(se)})\n\t\t\t}\n\t\t\tdone = true\n\t\t} else {\n\t\t\tout = append(out, p)\n\t\t}\n\t}\n\tif !done {\n\t\tout = append(out, ${L(se)})\n\t}\n\tparams = out\n` : ""}\tif len(params) > 0 {\n\t\thead += "?" + strings.Join(params, "&")\n\t}\n\treturn head + fragment\n}\n\nfunc main() {\n\tfor _, url := range []string{${items.map(L).join(", ")}} {\n\t\tfmt.Println(editQuery(url))\n\t}\n}\n`;
        case "php":
          return `<?php\n${exp}\nfunction name_of(string $p): string\n{\n    return explode('=', $p, 2)[0];\n}\n\nfunction edit_query(string $value): string\n{\n    $fragment = '';\n    if (($hash = strpos($value, '#')) !== false) {\n        $fragment = substr($value, $hash);\n        $value = substr($value, 0, $hash);\n    }\n    $parts = explode('?', $value, 2);\n    $params = isset($parts[1]) && $parts[1] !== '' ? explode('&', $parts[1]) : [];\n${rm ? `    $params = array_values(array_filter($params, fn($p) => name_of($p) !== ${L(rm)}));\n` : ""}${set ? `    $out = [];\n    $done = false;\n    foreach ($params as $p) {\n        if (name_of($p) === ${L(sn)}) {\n            if (!$done) {\n                $out[] = ${L(se)};\n            }\n            $done = true;\n        } else {\n            $out[] = $p;\n        }\n    }\n    if (!$done) {\n        $out[] = ${L(se)};\n    }\n    $params = $out;\n` : ""}    return $parts[0] . ($params ? '?' . implode('&', $params) : '') . $fragment;\n}\n\nforeach ([${items.map(L).join(", ")}] as $url) {\n    echo edit_query($url), PHP_EOL;\n}\n`;
        case "ruby":
          return `${exp}def name_of(p)\n  p.split("=", 2).first\nend\n\ndef edit_query(value)\n  value, fragment = value.split("#", 2)\n  fragment = fragment ? "#" + fragment : ""\n  head, query = value.split("?", 2)\n  params = query.nil? || query.empty? ? [] : query.split("&")\n${rm ? `  params = params.reject { |p| name_of(p) == ${L(rm)} }\n` : ""}${set ? `  out = []\n  done = false\n  params.each do |p|\n    if name_of(p) == ${L(sn)}\n      out << ${L(se)} unless done\n      done = true\n    else\n      out << p\n    end\n  end\n  out << ${L(se)} unless done\n  params = out\n` : ""}  head + (params.empty? ? "" : "?" + params.join("&")) + fragment\nend\n\n${arrLit(items, "[", "]")}.each { |url| puts edit_query(url) }\n`;
        case "swift":
          return `${exp}import Foundation\n\nfunc nameOf(_ p: String) -> String { String(p.split(separator: "=", maxSplits: 1, omittingEmptySubsequences: false).first ?? "") }\n\nfunc editQuery(_ input: String) -> String {\n    var value = input\n    var fragment = ""\n    if let i = value.firstIndex(of: "#") {\n        fragment = String(value[i...])\n        value = String(value[..<i])\n    }\n    var head = value\n    var params: [String] = []\n    if let q = value.firstIndex(of: "?") {\n        head = String(value[..<q])\n        let query = String(value[value.index(after: q)...])\n        if !query.isEmpty { params = query.components(separatedBy: "&") }\n    }\n${rm ? `    params = params.filter { nameOf($0) != ${L(rm)} }\n` : ""}${set ? `    var out: [String] = []\n    var done = false\n    for p in params {\n        if nameOf(p) == ${L(sn)} {\n            if !done { out.append(${L(se)}) }\n            done = true\n        } else { out.append(p) }\n    }\n    if !done { out.append(${L(se)}) }\n    params = out\n` : ""}    return head + (params.isEmpty ? "" : "?" + params.joined(separator: "&")) + fragment\n}\n\nfor url in ${arrLit(items, "[", "]")} {\n    print(editQuery(url))\n}\n`;
        default:
          return `${exp}String nameOf(String p) => p.split('=').first;\n\nString editQuery(String value) {\n  var fragment = '';\n  final hash = value.indexOf('#');\n  if (hash >= 0) {\n    fragment = value.substring(hash);\n    value = value.substring(0, hash);\n  }\n  final q = value.indexOf('?');\n  final head = q >= 0 ? value.substring(0, q) : value;\n  var params = q >= 0 && q < value.length - 1 ? value.substring(q + 1).split('&') : <String>[];\n${rm ? `  params = params.where((p) => nameOf(p) != ${L(rm)}).toList();\n` : ""}${set ? `  final out = <String>[];\n  var done = false;\n  for (final p in params) {\n    if (nameOf(p) == ${L(sn)}) {\n      if (!done) out.add(${L(se)});\n      done = true;\n    } else {\n      out.add(p);\n    }\n  }\n  if (!done) out.add(${L(se)});\n  params = out;\n` : ""}  return head + (params.isEmpty ? '' : '?\${params.join('&')}') + fragment;\n}\n\nvoid main() {\n  for (final url in ${arrLit(items, "[", "]")}) {\n    print(editQuery(url));\n  }\n}\n`;
      }
    }
  }
}
