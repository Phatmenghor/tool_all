/* API Tools: the cURL group. Builder, parser, formatter, validator and tester of cURL commands, the four "request to cURL" importers, and (curl-2.ts) the 22 "cURL to X" converters. */
import { Opts } from "../../shared/opts";
import { ClientToolError } from "../../shared/report";
import { parseAxiosCall, parseFetchCall, parsePostmanRequest } from "../core/curl-import";
import { buildRequest, executeRequest, inputBox, netOptions } from "../core/net-tool";
import {
  getHeader,
  httpMessageToSpec,
  isSecretHeader,
  parseCurl,
  parseHttpMessage,
  shellTokenize,
  toCurl,
  type RequestSpec,
} from "../core/request";
import { defineTool, fromBoth, fromText, jsonOut, out, type ApiTool, type ApiToolMap, type Pair } from "../core/spec";
import { isFailure } from "../core/send";
import { CONVERT_TOOLS } from "./curl-2";

const SECRET_QUERY =
  /(?:^|[?&])(?:access_token|refresh_token|id_token|token|api[_-]?key|apikey|key|secret|client_secret|password|passwd|pwd|sig|signature|auth)=([^&#]+)/i;
const redactWord = (s: string): string => (s ? "<redacted>" : "");

// ------------------------------------------------------------------ parser report

function maskUrl(url: string): string {
  return url
    .replace(
      /((?:[?&])(?:access_token|refresh_token|token|api[_-]?key|apikey|key|secret|client_secret|password|passwd|sig|signature|auth)=)[^&#]+/gi,
      "$1REDACTED",
    )
    .replace(/^([a-z][a-z0-9+.-]*:\/\/[^/?#@:]*):[^/?#@]*@/i, "$1:REDACTED@");
}

function describeUrl(url: string): Record<string, unknown> {
  try {
    const u = new URL(url);
    return {
      scheme: u.protocol.replace(":", ""),
      username: u.username || undefined,
      host: u.hostname,
      port: u.port || undefined,
      path: u.pathname,
      query: u.search ? u.search.slice(1) : undefined,
      fragment: u.hash ? u.hash.slice(1) : undefined,
    };
  } catch {
    return { raw: url, note: "Not an absolute URL (it may hold {{variables}} or lack a scheme)." };
  }
}

function queryParams(url: string, redact: boolean): { name: string; value: string }[] {
  const i = url.indexOf("?");
  if (i < 0) return [];
  const dec = (s: string): string => {
    try {
      return decodeURIComponent(s.replace(/\+/g, " "));
    } catch {
      return s;
    }
  };
  return url
    .slice(i + 1)
    .split("#")[0]
    .split("&")
    .filter(Boolean)
    .map((kv) => {
      const e = kv.indexOf("=");
      const name = dec(e < 0 ? kv : kv.slice(0, e));
      const value = dec(e < 0 ? "" : kv.slice(e + 1));
      return { name, value: redact && SECRET_QUERY.test(`?${kv}`) ? redactWord(value) : value };
    });
}

function flagList(command: string): string[] {
  let tokens: { value: string; op?: boolean }[] = [];
  try {
    tokens = shellTokenize(command.replace(/\^\r?\n/g, " ")).tokens;
  } catch {
    return [];
  }
  const flags = new Set<string>();
  for (const t of tokens) {
    if (t.op) break;
    if (/^--[A-Za-z0-9][\w.-]*/.test(t.value)) flags.add(t.value.split("=")[0]);
    else if (/^-[A-Za-z0-9#]/.test(t.value) && !/^-\d/.test(t.value)) for (const ch of t.value.slice(1)) flags.add(`-${ch}`);
  }
  return [...flags];
}

function parserReport(command: string, redact: boolean): Record<string, unknown> {
  const spec = parseCurl(command);
  const ct = getHeader(spec, "content-type");
  const auth = spec.auth
    ? spec.auth.type === "basic"
      ? { type: "basic", user: spec.auth.user, password: redact ? redactWord(spec.auth.pass) : spec.auth.pass }
      : { type: "bearer", token: redact ? redactWord(spec.auth.token) : spec.auth.token }
    : (() => {
        const a = getHeader(spec, "authorization");
        if (!a) return undefined;
        const m = /^(\w+)\s+(.*)$/.exec(a);
        return {
          type: (m?.[1] ?? "custom").toLowerCase(),
          header: "Authorization",
          value: redact ? `${m ? m[1] + " " : ""}<redacted>` : a,
        };
      })();
  const body = spec.body;
  const text = body.text ?? "";
  return {
    method: spec.method,
    url: describeUrl(redact ? maskUrl(spec.url) : spec.url),
    fullUrl: redact ? maskUrl(spec.url).replace(/REDACTED/g, "<redacted>") : spec.url,
    queryParams: queryParams(spec.url, redact),
    headers: spec.headers.map((h) => ({ name: h.name, value: redact && isSecretHeader(h.name) ? "<redacted>" : h.value })),
    auth,
    cookie: spec.opts.cookie ? (redact ? "<redacted>" : spec.opts.cookie) : undefined,
    body: {
      kind: body.kind,
      contentType: ct ?? (body.kind === "json" ? "application/json (implied by cURL as form data unless -H is given)" : undefined),
      bytes: new TextEncoder().encode(text).length,
      fileReference: /^@[^\n]+$/.test(text) ? text.slice(1) : undefined,
      fields: body.fields?.map((f) => ({
        name: f.name,
        kind: f.file ? "file" : "text",
        ...(f.file ? { file: f.file } : { value: f.value }),
        ...(f.contentType ? { contentType: f.contentType } : {}),
      })),
      preview:
        body.kind === "multipart" || body.kind === "none"
          ? undefined
          : text.length > 400
            ? `${text.slice(0, 400)}... (${text.length} chars)`
            : text,
    },
    transport: spec.opts,
    flagsUsed: flagList(command),
    warnings: spec.warnings,
  };
}

// ------------------------------------------------------------------ validator

type Level = "error" | "warning" | "info";
interface Issue {
  level: Level;
  code: string;
  message: string;
  fix?: string;
}

const KNOWN_SHORT = new Set("0123456aABcCdDeEfFgGhHiIjJkKlLmMnNoOpPqQrRsStTuUvVwWxXyYzZ#:".split(""));
const SHORT_ARG = new Set("AbcCdDeEFHKmoPQrtTuUwxXYyzZ".split(""));
const KNOWN_LONG = new Set(
  `abstract-unix-socket alt-svc anyauth append aws-sigv4 basic ca-native cacert capath cert cert-status cert-type ciphers compressed compressed-ssh config connect-timeout connect-to continue-at cookie cookie-jar create-dirs create-file-mode crlf crlfile curves data data-ascii data-binary data-raw data-urlencode delegation digest disable disable-eprt disable-epsv disallow-username-in-url dns-interface dns-ipv4-addr dns-ipv6-addr dns-servers doh-cert-status doh-insecure doh-url dump-header ech egd-file engine etag-compare etag-save expect100-timeout fail fail-early fail-with-body false-start form form-escape form-string ftp-account ftp-alternative-to-user ftp-create-dirs ftp-method ftp-pasv ftp-port ftp-pret ftp-skip-pasv-ip ftp-ssl-ccc ftp-ssl-ccc-mode ftp-ssl-control get globoff happy-eyeballs-timeout haproxy-clientip haproxy-protocol head header help hostpubmd5 hostpubsha256 hsts http0.9 http1.0 http1.1 http2 http2-prior-knowledge http3 http3-only ignore-content-length include insecure interface ipfs-gateway ipv4 ipv6 json junk-session-cookies keepalive-time key key-type krb libcurl limit-rate list-only local-port location location-trusted login-options mail-auth mail-from mail-rcpt mail-rcpt-allowfails manual max-filesize max-redirs max-time metalink mptcp negotiate netrc netrc-file netrc-optional next no-alpn no-buffer no-clobber no-keepalive no-npn no-progress-meter no-sessionid noproxy ntlm ntlm-wb oauth2-bearer output output-dir parallel parallel-immediate parallel-max pass path-as-is pinnedpubkey post301 post302 post303 preproxy progress-bar proto proto-default proto-redir proxy proxy-anyauth proxy-basic proxy-ca-native proxy-cacert proxy-capath proxy-cert proxy-cert-type proxy-ciphers proxy-crlfile proxy-digest proxy-header proxy-http2 proxy-insecure proxy-key proxy-key-type proxy-negotiate proxy-ntlm proxy-pass proxy-pinnedpubkey proxy-service-name proxy-ssl-allow-beast proxy-ssl-auto-client-cert proxy-tls13-ciphers proxy-tlsauthtype proxy-tlspassword proxy-tlsuser proxy-tlsv1 proxy-user proxy1.0 proxytunnel pubkey quote random-file range rate raw referer remote-header-name remote-name remote-name-all remote-time remove-on-error request request-target resolve retry retry-all-errors retry-connrefused retry-delay retry-max-time sasl-authzid sasl-ir service-name show-error show-headers silent skip-existing socks4 socks4a socks5 socks5-basic socks5-gssapi socks5-gssapi-nec socks5-gssapi-service socks5-hostname speed-limit speed-time ssl ssl-allow-beast ssl-auto-client-cert ssl-no-revoke ssl-reqd ssl-revoke-best-effort sslv2 sslv3 stderr styled-output suppress-connect-headers tcp-fastopen tcp-nodelay telnet-option tftp-blksize tftp-no-options time-cond tls-earlydata tls-max tls13-ciphers tlsauthtype tlspassword tlsuser tlsv1 tlsv1.0 tlsv1.1 tlsv1.2 tlsv1.3 tr-encoding trace trace-ascii trace-config trace-ids trace-time unix-socket upload-file upload-flags url url-query use-ascii user user-agent variable verbose version vlan-priority write-out xattr`.split(
    /\s+/,
  ),
);
const LONG_ARG = new Set(
  "alt-svc aws-sigv4 cacert capath cert cert-type ciphers config connect-timeout connect-to continue-at cookie cookie-jar curves data data-ascii data-binary data-raw data-urlencode delegation dns-servers doh-url dump-header etag-compare etag-save expect100-timeout form form-string header hostpubsha256 interface json key key-type keepalive-time limit-rate local-port login-options max-filesize max-redirs max-time netrc-file noproxy oauth2-bearer output output-dir parallel-max pass pinnedpubkey proto proto-default proto-redir proxy proxy-header proxy-user pubkey quote range rate referer request request-target resolve retry retry-delay retry-max-time speed-limit speed-time stderr time-cond tls-max tls13-ciphers trace trace-ascii unix-socket upload-file url url-query user user-agent variable write-out".split(
    " ",
  ),
);

const WITH_VALUE_ENV = /^\$\{?[A-Za-z_]\w*\}?$|\$\{?[A-Za-z_]\w*\}?$/;

function lint(command: string): { issues: Issue[]; method?: string; url?: string } {
  const issues: Issue[] = [];
  const add = (level: Level, code: string, message: string, fix?: string): void =>
    void issues.push({ level, code, message, ...(fix ? { fix } : {}) });
  if (!command.trim()) {
    add("error", "EMPTY", "The command is empty.");
    return { issues };
  }
  if (/[\u201c\u201d\u2018\u2019]/.test(command))
    add(
      "error",
      "SMART_QUOTES",
      "The command contains typographic (curly) quotes copied from a document; the shell does not treat them as quotes.",
      "Replace them with plain ' or \" characters.",
    );
  if (/\^\r?\n/.test(command))
    add(
      "warning",
      "WINDOWS_CARET",
      "Lines end with ^ (Windows cmd continuation). This tool joins them, but Linux and macOS shells need a backslash instead.",
      "Use \\ at the end of the line in bash/zsh.",
    );
  let tokens: { value: string; op?: boolean }[];
  try {
    tokens = shellTokenize(command.replace(/\^\r?\n/g, " ")).tokens;
  } catch (e) {
    add(
      "error",
      "UNBALANCED_QUOTE",
      e instanceof ClientToolError ? e.message : "A quote is not closed.",
      "Close the quote, and escape an apostrophe inside single quotes as '\\''.",
    );
    return { issues };
  }
  let i = 0;
  while (i < tokens.length && (tokens[i].value === "sudo" || /^\w+=/.test(tokens[i].value))) i++;
  if (!tokens[i] || !/^(?:.*\/)?curl(?:\.exe)?$/i.test(tokens[i].value)) {
    add("error", "NOT_CURL", "The command must start with curl.");
    return { issues };
  }
  if (/curl\.exe/i.test(tokens[i].value))
    add("info", "CURL_EXE", "curl.exe is the Windows build; options are the same, quoting rules follow cmd or PowerShell.");
  const args: string[] = [];
  for (let k = i + 1; k < tokens.length; k++) {
    if (tokens[k].op) {
      const prev = args[args.length - 1] ?? "";
      if (tokens[k].value === "&" && /^https?:\/\/|\?/.test(prev))
        add(
          "error",
          "UNQUOTED_AMPERSAND",
          `An unquoted & after "${prev.slice(0, 50)}" ends the command in the shell, so the rest of the query string is lost.`,
          "Wrap the whole URL in single quotes.",
        );
      else
        add(
          "warning",
          "SHELL_OPERATOR",
          `The shell operator "${tokens[k].value}" ends the cURL arguments; everything after it is another command or a redirect.`,
          "Quote the argument if the operator is part of it.",
        );
      break;
    }
    args.push(tokens[k].value);
  }
  const urls: string[] = [];
  const headers: { name: string; value: string }[] = [];
  const data: string[] = [];
  let method: string | undefined;
  let hasForm = false;
  let hasJsonFlag = false;
  let useGet = false;
  let head = false;
  let userArg: string | undefined;
  let insecure = false;
  for (let a = 0; a < args.length; a++) {
    const t = args[a];
    const take = (): string | undefined => (a + 1 < args.length ? args[++a] : undefined);
    if (t.startsWith("--") && t.length > 2) {
      const eq = t.indexOf("=");
      const name = eq > 0 ? t.slice(2, eq) : t.slice(2);
      let val: string | undefined = eq > 0 ? t.slice(eq + 1) : undefined;
      if (!KNOWN_LONG.has(name) && !/^(?:no-)/.test(name)) {
        const near = [...KNOWN_LONG].find((k) => k.startsWith(name.slice(0, 4)) && Math.abs(k.length - name.length) <= 3);
        add(
          "error",
          "UNKNOWN_FLAG",
          `Unknown option --${name}.`,
          near ? `Did you mean --${near}?` : "Check the spelling with curl --help all.",
        );
        if (/^(?:header|data|user|request|output|url|form|cookie|proxy)/.test(name) && val === undefined) take();
        continue;
      }
      if (LONG_ARG.has(name) && val === undefined) {
        val = take();
        if (val === undefined) add("error", "MISSING_VALUE", `Option --${name} needs a value.`);
      }
      handle(name, val);
    } else if (t.startsWith("-") && t.length > 1 && !/^-\d/.test(t)) {
      for (let k = 1; k < t.length; k++) {
        const ch = t[k];
        if (!KNOWN_SHORT.has(ch)) {
          add("error", "UNKNOWN_FLAG", `Unknown option -${ch}.`, "Check the spelling with curl --help all.");
          continue;
        }
        if (SHORT_ARG.has(ch)) {
          const rest = t.slice(k + 1);
          const val = rest || take();
          if (val === undefined) add("error", "MISSING_VALUE", `Option -${ch} needs a value.`);
          handle(SHORT_NAMES[ch] ?? ch, val);
          break;
        }
        handle(SHORT_NAMES[ch] ?? ch, undefined);
      }
    } else urls.push(t);
  }
  function handle(name: string, val: string | undefined): void {
    switch (name) {
      case "request":
        method = val?.toUpperCase();
        break;
      case "header":
        if (val !== undefined) {
          if (!/^[^:;\s][^:;]*[:;]/.test(val)) add("error", "HEADER_NO_COLON", `Header "${val.slice(0, 40)}" has no colon (Name: value).`);
          else {
            const c = val.search(/[:;]/);
            headers.push({ name: val.slice(0, c).trim(), value: val.slice(c + 1).trim() });
          }
        }
        break;
      case "data":
      case "data-raw":
      case "data-binary":
      case "data-ascii":
      case "data-urlencode":
        if (val !== undefined) data.push(val);
        break;
      case "json":
        if (val !== undefined) data.push(val);
        hasJsonFlag = true;
        break;
      case "form":
      case "form-string":
        hasForm = true;
        break;
      case "user":
        userArg = val;
        break;
      case "get":
        useGet = true;
        break;
      case "head":
        head = true;
        break;
      case "insecure":
        insecure = true;
        break;
      case "url":
        if (val) urls.push(val);
        break;
      default:
        break;
    }
  }
  if (!urls.length) add("error", "NO_URL", "No URL was found.");
  if (urls.length > 1)
    add("info", "MULTIPLE_URLS", `${urls.length} URLs were given; curl fetches each of them, the converters use only the first.`);
  const url = urls[0];
  if (url) {
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url) && !url.startsWith("{{"))
      add(
        "warning",
        "NO_SCHEME",
        `The URL "${url.slice(0, 50)}" has no scheme; curl assumes http:// (or the protocol of its default).`,
        "Write the full https:// URL.",
      );
    if (/^http:\/\//i.test(url) && (userArg || headers.some((h) => isSecretHeader(h.name))))
      add(
        "warning",
        "CLEAR_TEXT_CREDENTIALS",
        "Credentials are sent over plain http:// where anyone on the path can read them.",
        "Use https://.",
      );
    if (SECRET_QUERY.test(url))
      add(
        "warning",
        "SECRET_IN_URL",
        "The URL carries a secret in its query string; URLs end up in logs, history and proxies.",
        "Send it in a header instead.",
      );
    if (/^[a-z]+:\/\/[^/?#@]*:[^/?#@]*@/i.test(url))
      add("warning", "PASSWORD_IN_URL", "The URL embeds user:password; it is visible in process lists and shell history.");
  }
  if (userArg && userArg.includes(":") && !WITH_VALUE_ENV.test(userArg.slice(userArg.indexOf(":") + 1)))
    add(
      "warning",
      "PASSWORD_ON_COMMAND_LINE",
      "-u user:password puts the password in shell history and the process list.",
      "Use -u user: and let curl prompt, or --netrc, or read it from an environment variable.",
    );
  for (const h of headers) {
    if (isSecretHeader(h.name) && h.value && !WITH_VALUE_ENV.test(h.value.replace(/^\w+\s+/, "")))
      add(
        "warning",
        "SECRET_IN_COMMAND",
        `Header ${h.name} holds a literal credential; it stays in shell history and logs.`,
        `Read it from an environment variable: -H "${h.name}: Bearer $TOKEN".`,
      );
    if (WITH_VALUE_ENV.test(h.value.replace(/^\w+\s+/, "")) && /^\$/.test(h.value.replace(/^\w+\s+/, "")))
      add("info", "ENV_VARIABLE", `Header ${h.name} uses a shell variable; this tool does not expand variables, the shell does.`);
  }
  const dupes = headers.map((h) => h.name.toLowerCase()).filter((n, k, arr) => arr.indexOf(n) !== k && n !== "cookie");
  for (const d of new Set(dupes)) add("info", "DUPLICATE_HEADER", `Header ${d} is given more than once.`);
  if (insecure)
    add(
      "warning",
      "INSECURE",
      "-k/--insecure turns TLS certificate verification off: anyone can impersonate the server.",
      "Trust the right CA with --cacert instead.",
    );
  if (hasForm && data.length)
    add("error", "FORM_AND_DATA", "-F (multipart) and -d (urlencoded) cannot be combined; curl rejects the mix.", "Use only one of them.");
  if (method === "GET" && data.length && !useGet)
    add(
      "warning",
      "GET_WITH_BODY",
      "-X GET with -d sends a body on a GET request, which many servers ignore or reject.",
      "Use -G to move -d data into the query string.",
    );
  if (method === "POST" && (data.length || hasForm))
    add("info", "REDUNDANT_METHOD", "-X POST is redundant with -d or -F; curl already uses POST.");
  if (head && method && method !== "HEAD")
    add(
      "warning",
      "HEAD_AND_METHOD",
      "-I sends HEAD; combining it with -X changes the method but still reads the response as headers only.",
    );
  const ct = headers.find((h) => h.name.toLowerCase() === "content-type")?.value ?? "";
  const joined = data.join("&");
  if (data.length && !hasJsonFlag && !ct && /^\s*[[{]/.test(joined))
    add(
      "warning",
      "JSON_WITHOUT_CONTENT_TYPE",
      "The body looks like JSON but no Content-Type header is set; curl sends application/x-www-form-urlencoded and most APIs reject it.",
      "Add -H 'Content-Type: application/json' or use --json.",
    );
  if (data.length && /json/i.test(ct) && /^[\w.%+-]+=[^{]*(?:&[\w.%+-]+=[^&]*)*$/.test(joined) && !joined.startsWith("@"))
    add("warning", "FORM_BODY_JSON_TYPE", "The Content-Type says JSON but the body looks like key=value form data.");
  if (data.some((d) => /(?:^|[&"'{,\s])(?:password|passwd|secret|client_secret|api_?key|token)["']?\s*[:=]/i.test(d)))
    add(
      "info",
      "SECRET_IN_BODY",
      "The request body contains a password, token or secret field; mind where this command is stored or pasted.",
    );
  if (data.some((d) => d.startsWith("@") && d.length > 1))
    add(
      "info",
      "BODY_FROM_FILE",
      "A body is read from a file (@path); the file must exist when the command runs. Note that -d strips newlines from the file, --data-binary keeps them.",
    );
  return { issues, method: method ?? (data.length || hasForm ? "POST" : head ? "HEAD" : "GET"), url };
}

const SHORT_NAMES: Record<string, string> = {
  X: "request",
  H: "header",
  d: "data",
  F: "form",
  u: "user",
  k: "insecure",
  G: "get",
  I: "head",
  L: "location",
};

// ------------------------------------------------------------------ shared pieces

const notesLine = (spec: RequestSpec): string =>
  spec.warnings.length ? `\n${spec.warnings.map((w) => `# warning: ${w}`).join("\n")}\n` : "\n";

const TIPS: Pair[] = [
  [
    'Prefer an environment variable for tokens: -H "Authorization: Bearer $TOKEN" keeps the secret out of the file you share.',
    'ប្រើអថេរបរិស្ថានសម្រាប់ token៖ -H "Authorization: Bearer $TOKEN" រក្សាសម្ងាត់ឱ្យនៅក្រៅឯកសារដែលអ្នកចែករំលែក។',
  ],
];

const LIMIT_PARSE: Pair = [
  "The parser understands the common request options (method, headers, body, form, auth, cookies, redirects, timeouts, HTTP version); other cURL options are listed as warnings, never executed, and shell substitutions $(...) and backticks are kept as plain text.",
  "កម្មវិធីវិភាគយល់ជម្រើសសំណើទូទៅ (វិធីសាស្ត្រ ក្បាល ខ្លឹមសារ form auth cookie ការបញ្ជូនបន្ត ពេលកំណត់ កំណែ HTTP) ជម្រើស cURL ផ្សេងត្រូវបានរាយជាការព្រមាន មិនដែលដំណើរការទេ ហើយ $(...) និង backtick ត្រូវបានរក្សាជាអក្សរធម្មតា។",
];

const D_REDACT: Pair = [
  "Replace secrets (tokens, passwords, API keys, cookies) with placeholders in the output.",
  "ជំនួសសម្ងាត់ (token ពាក្យសម្ងាត់ សោ API cookie) ក្នុងលទ្ធផលដោយ placeholder។",
];

// ------------------------------------------------------------------ tools

const generator = defineTool({
  nameKh: "កម្មវិធីបង្កើតពាក្យបញ្ជា cURL",
  desc: [
    "Builds a copy-ready cURL command from form fields (method, URL, query, headers, body, auth) or from a pasted request, with long or short flags, one option per line and safe shell quoting of every value.",
    "បង្កើតពាក្យបញ្ជា cURL ដែលអាចចម្លងបានពីវាលទម្រង់ (វិធីសាស្ត្រ URL query ក្បាល ខ្លឹមសារ auth) ឬពីសំណើដែលបិទភ្ជាប់ ជាមួយជម្រើសវែង ឬខ្លី មួយជម្រើសក្នុងមួយបន្ទាត់ និងការដាក់សញ្ញាកូដសែលដោយសុវត្ថិភាពសម្រាប់គ្រប់តម្លៃ។",
  ],
  use: [
    "Use it to write a command from scratch without remembering flags; to start from an existing command, paste it and override single fields.",
    "ប្រើដើម្បីសរសេរពាក្យបញ្ជាថ្មីដោយមិនចាំជម្រើស ឬបិទភ្ជាប់ពាក្យបញ្ជាដែលមានស្រាប់ ហើយកែតែវាលណាមួយ។",
  ],
  kind: "builder",
  sensitive: true,
  options: [
    inputBox([
      "Optional: an existing cURL command, raw HTTP request or JSON request to start from. The fields below override it.",
      "ជម្រើស៖ ពាក្យបញ្ជា cURL សំណើ HTTP ឬ JSON ដែលមានស្រាប់។ វាលខាងក្រោមត្រួតលើវា។",
    ]),
    ...netOptions({ omit: ["timeoutMs", "followRedirects", "maxBodyKb", "dryRun", "redact"] }),
    {
      name: "flags",
      type: "select",
      default: "long",
      options: [{ value: "long" }, { value: "short" }],
      desc: ["Use readable long flags (--request) or compact short flags (-X).", "ប្រើជម្រើសវែងដែលងាយអាន (--request) ឬខ្លីតូច (-X)។"],
    },
    {
      name: "multiline",
      type: "boolean",
      default: true,
      desc: ["Put every option on its own line with a trailing backslash.", "ដាក់ជម្រើសនីមួយៗលើបន្ទាត់ផ្ទាល់ខ្លួនជាមួយ backslash នៅចុង។"],
    },
    {
      name: "followRedirects",
      type: "boolean",
      default: false,
      desc: ["Add -L so cURL follows redirects.", "បន្ថែម -L ដើម្បីឱ្យ cURL តាមការបញ្ជូនបន្ត។"],
    },
    {
      name: "insecure",
      type: "boolean",
      default: false,
      desc: [
        "Add -k (skip TLS verification). Only for local test servers; the output warns about it.",
        "បន្ថែម -k (រំលងការផ្ទៀងផ្ទាត់ TLS)។ សម្រាប់ម៉ាស៊ីនមេសាកល្បងក្នុងស្រុកប៉ុណ្ណោះ ហើយលទ្ធផលមានព្រមាន។",
      ],
    },
    {
      name: "compressed",
      type: "boolean",
      default: false,
      desc: ["Add --compressed to accept gzip/br responses.", "បន្ថែម --compressed ដើម្បីទទួលចម្លើយ gzip/br។"],
    },
    { name: "silent", type: "boolean", default: false, desc: ["Add -s to hide the progress meter.", "បន្ថែម -s ដើម្បីលាក់របាររីកចម្រើន។"] },
    {
      name: "includeHeaders",
      type: "boolean",
      default: false,
      desc: ["Add -i to print the response headers.", "បន្ថែម -i ដើម្បីបោះពុម្ពក្បាលចម្លើយ។"],
    },
    {
      name: "timeoutSec",
      type: "number",
      default: 0,
      min: 0,
      max: 600,
      desc: ["Maximum total time in seconds (--max-time); 0 means no limit.", "ពេលសរុបអតិបរមាគិតជាវិនាទី (--max-time)៖ 0 មានន័យថាគ្មានដែនកំណត់។"],
    },
    { name: "redact", type: "boolean", default: true, desc: D_REDACT },
  ],
  samples: [
    { options: { method: "GET", url: "https://api.example.com/v1/users", query: "page=2\nlimit=20", headers: "Accept: application/json" } },
    {
      options: {
        method: "POST",
        url: "https://api.example.com/v1/orders",
        body: '{"sku":"A-100","qty":2}',
        token: "demo-token",
        flags: "short",
        followRedirects: true,
        compressed: true,
        timeoutSec: 30,
        multiline: true,
      },
    },
  ],
  limits: [
    "Builds the command text only; it is never run. With redact on, secrets are shown as <redacted> placeholders: switch it off only on your own machine.",
    "បង្កើតតែអត្ថបទពាក្យបញ្ជា មិនដែលដំណើរការទេ។ ពេលបើក redact សម្ងាត់បង្ហាញជា <redacted>៖ បិទវាតែលើម៉ាស៊ីនរបស់អ្នកប៉ុណ្ណោះ។",
  ],
  related: ["curl-command-parser", "curl-command-formatter", "curl-command-validator", "curl-request-tester"],
  tips: TIPS,
  ui: { inputLanguage: "bash", outputLanguage: "bash" },
  verify: { label: ["Check your cURL version", "ពិនិត្យកំណែ cURL របស់អ្នក"], command: "curl --version" },
  run: fromBoth((text, opts) => {
    const built = buildRequest(text, opts);
    const spec = built.spec;
    if (!getHeader(spec, "content-type") && (spec.body.kind === "json" || spec.body.kind === "form"))
      spec.headers.push({
        name: "Content-Type",
        value: spec.body.kind === "json" ? "application/json" : "application/x-www-form-urlencoded",
      });
    spec.opts = {
      ...spec.opts,
      ...(opts.bool("followRedirects", false) ? { followRedirects: true } : {}),
      ...(opts.bool("insecure", false) ? { insecure: true } : {}),
      ...(opts.bool("compressed", false) ? { compressed: true } : {}),
      ...(opts.bool("silent", false) ? { silent: true } : {}),
      ...(opts.bool("includeHeaders", false) ? { includeHeaders: true } : {}),
      ...(opts.int("timeoutSec", 0, 0, 600) ? { timeoutSec: opts.int("timeoutSec", 0, 0, 600) } : {}),
    };
    const redact = opts.bool("redact", true);
    const cmd = toCurl(spec, {
      flags: opts.choice("flags", ["long", "short"] as const, "long"),
      multiline: opts.bool("multiline", true),
      redact,
    });
    const notes: string[] = [];
    if (spec.opts.insecure) notes.push("# warning: -k disables TLS certificate verification; use it only against local test servers.");
    if (redact && (spec.auth || spec.headers.some((h) => isSecretHeader(h.name))))
      notes.push("# secrets are shown as <redacted>; turn redact off on your own machine to get the real values.");
    if (built.undefinedNames.length) notes.push(`# undefined variables left as {{placeholders}}: ${built.undefinedNames.join(", ")}`);
    return out(`${cmd}\n${notes.length ? "\n" + notes.join("\n") + "\n" : ""}`, "request.sh", "text/plain", {
      method: spec.method,
      headers: spec.headers.length,
    });
  }),
});

const parser = defineTool({
  nameKh: "កម្មវិធីវិភាគពាក្យបញ្ជា cURL",
  desc: [
    "Parses a cURL command (quotes, $'...' strings, line continuations, clustered flags like -sSL) into a structured report: method, URL parts, query parameters, headers, auth, body kind and fields, transport flags and warnings.",
    "វិភាគពាក្យបញ្ជា cURL (សញ្ញាកូដ អក្សរ $'...' ការបន្តបន្ទាត់ ជម្រើសចង្កោមដូច -sSL) ទៅជារបាយការណ៍មានរចនាសម្ព័ន្ធ៖ វិធីសាស្ត្រ ផ្នែក URL ប៉ារ៉ាម៉ែត្រ query ក្បាល auth ប្រភេទ និងវាលខ្លឹមសារ ជម្រើសដឹកជញ្ជូន និងការព្រមាន។",
  ],
  use: [
    "Use it to understand a command from a bug report, a docs page or a browser Copy as cURL before you run or convert it.",
    "ប្រើដើម្បីយល់ពាក្យបញ្ជាពីរបាយការណ៍កំហុស ទំព័រឯកសារ ឬ Copy as cURL ពីកម្មវិធីរុករក មុនពេលដំណើរការ ឬបំប្លែង។",
  ],
  kind: "parser",
  sensitive: true,
  options: [
    { name: "input", type: "textarea", required: true, desc: ["The cURL command to analyse.", "ពាក្យបញ្ជា cURL ដែលត្រូវវិភាគ។"] },
    { name: "redact", type: "boolean", default: true, desc: D_REDACT },
  ],
  samples: [
    { input: "curl -sSL 'https://api.example.com/v1/search?q=hello%20world&page=2' -H 'Accept: application/json'" },
    {
      input:
        'curl -X POST https://api.example.com/v1/login?api_key=abc123 \\\n  -H \'Authorization: Bearer sk_live_demo\' \\\n  -H \'Content-Type: application/json\' \\\n  -d \'{"user":"ada","password":"pw"}\' --max-time 15 --retry 3',
    },
  ],
  limits: LIMIT_PARSE,
  related: ["curl-command-validator", "curl-command-formatter", "curl-to-postman"],
  tips: TIPS,
  ui: { inputLanguage: "bash", outputLanguage: "json" },
  run: fromText((text, opts) => {
    const report = parserReport(text, opts.bool("redact", true));
    return jsonOut(report, "curl-report.json", {
      method: report.method as string,
      headers: (report.headers as unknown[]).length,
      warnings: (report.warnings as unknown[]).length,
    });
  }),
});

const formatter = defineTool({
  nameKh: "កម្មវិធីរៀបចំទម្រង់ពាក្យបញ្ជា cURL",
  desc: [
    "Rewrites a cURL command in a clean canonical layout: long or short flags, one option per line with backslashes, consistent single quoting, optional alphabetical header order.",
    "សរសេរពាក្យបញ្ជា cURL ឡើងវិញជាទម្រង់ស្អាតតាមស្តង់ដារ៖ ជម្រើសវែង ឬខ្លី មួយជម្រើសក្នុងមួយបន្ទាត់ជាមួយ backslash ការដាក់សញ្ញាកូដឯកវចនៈស្របគ្នា និងលំដាប់ក្បាលតាមអក្សរ (ជម្រើស)។",
  ],
  use: [
    "Use it to make a long one-line command reviewable in a pull request or a runbook; it keeps values byte for byte (redact is off by default).",
    "ប្រើដើម្បីធ្វើឱ្យពាក្យបញ្ជាវែងមួយបន្ទាត់ងាយពិនិត្យក្នុង pull request ឬ runbook ដោយរក្សាតម្លៃដូចដើម (redact បិទតាមលំនាំដើម)។",
  ],
  kind: "formatter",
  sensitive: true,
  options: [
    { name: "input", type: "textarea", required: true, desc: ["The cURL command to reformat.", "ពាក្យបញ្ជា cURL ដែលត្រូវរៀបចំទម្រង់ឡើងវិញ។"] },
    {
      name: "flags",
      type: "select",
      default: "long",
      options: [{ value: "long" }, { value: "short" }],
      desc: ["Use readable long flags (--request) or compact short flags (-X).", "ប្រើជម្រើសវែងដែលងាយអាន (--request) ឬខ្លីតូច (-X)។"],
    },
    {
      name: "multiline",
      type: "boolean",
      default: true,
      desc: ["Put every option on its own line with a trailing backslash.", "ដាក់ជម្រើសនីមួយៗលើបន្ទាត់ផ្ទាល់ខ្លួនជាមួយ backslash នៅចុង។"],
    },
    { name: "sortHeaders", type: "boolean", default: false, desc: ["Sort the headers alphabetically.", "តម្រៀបក្បាលសំណើតាមលំដាប់អក្សរ។"] },
    { name: "redact", type: "boolean", default: false, desc: D_REDACT },
  ],
  samples: [
    { input: "curl -X GET 'https://api.example.com/v1/items?limit=5' -H 'Accept: application/json' -H 'X-Request-Id: 7f3a'" },
    {
      input:
        "curl -sSL -X POST https://api.example.com/v1/items -H 'Content-Type: application/json' -H 'Authorization: Bearer demo-token' -H 'Accept: application/json' --data-raw '{\"a\":1}' --compressed -m 20",
      options: { flags: "short", sortHeaders: true, redact: true },
    },
  ],
  limits: [
    "Only options that the parser models are written back (method, headers, body, auth, cookies, redirects, timeouts, proxy, HTTP version); other options are listed under the command as warnings so nothing is lost silently.",
    "សរសេរត្រឡប់តែជម្រើសដែលកម្មវិធីវិភាគស្គាល់ (វិធីសាស្ត្រ ក្បាល ខ្លឹមសារ auth cookie ការបញ្ជូនបន្ត ពេលកំណត់ proxy កំណែ HTTP) ជម្រើសផ្សេងត្រូវបានរាយខាងក្រោមជាការព្រមាន ដើម្បីកុំឱ្យបាត់ដោយស្ងាត់ៗ។",
  ],
  related: ["curl-command-parser", "curl-command-validator", "curl-command-generator"],
  tips: TIPS,
  ui: { inputLanguage: "bash", outputLanguage: "bash" },
  run: fromText((text, opts) => {
    const spec = parseCurl(text);
    if (opts.bool("sortHeaders", false)) spec.headers.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    const cmd = toCurl(spec, {
      flags: opts.choice("flags", ["long", "short"] as const, "long"),
      multiline: opts.bool("multiline", true),
      redact: opts.bool("redact", false),
    });
    return out(`${cmd}${notesLine(spec)}`, "request.sh", "text/plain", { lines: cmd.split("\n").length, warnings: spec.warnings.length });
  }),
});

const validator = defineTool({
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ពាក្យបញ្ជា cURL",
  desc: [
    "Lints a cURL command: unknown or misspelled flags, unbalanced or curly quotes, unquoted & and shell operators, missing URL or scheme, conflicting -d/-F/-X/-G, JSON without Content-Type, insecure -k, and secrets in the URL, headers, -u or body.",
    "ត្រួតពិនិត្យពាក្យបញ្ជា cURL៖ ជម្រើសមិនស្គាល់ ឬសរសេរខុស សញ្ញាកូដមិនបិទ ឬកោង & និងប្រតិបត្តិករសែលដែលមិនដាក់សញ្ញាកូដ ខ្វះ URL ឬ scheme ជម្រើស -d/-F/-X/-G ប៉ះទង្គិច JSON គ្មាន Content-Type -k មិនសុវត្ថិភាព និងសម្ងាត់ក្នុង URL ក្បាល -u ឬខ្លឹមសារ។",
  ],
  use: [
    "Use it before pasting a command into a script, CI job or ticket: each finding has a code and a fix, errors mean the command will not do what it looks like.",
    "ប្រើមុនបិទភ្ជាប់ពាក្យបញ្ជាក្នុងស្គ្រីប CI ឬ ticket៖ រាល់ការរកឃើញមានកូដ និងវិធីដោះស្រាយ ហើយកំហុសមានន័យថាពាក្យបញ្ជានឹងមិនធ្វើអ្វីដូចដែលមើលទៅទេ។",
  ],
  kind: "validator",
  sensitive: true,
  options: [
    { name: "input", type: "textarea", required: true, desc: ["The cURL command to check.", "ពាក្យបញ្ជា cURL ដែលត្រូវពិនិត្យ។"] },
    {
      name: "strict",
      type: "boolean",
      default: false,
      desc: ["Treat warnings as errors when deciding if the command is valid.", "ចាត់ទុកការព្រមានជាកំហុសពេលសម្រេចថាពាក្យបញ្ជាត្រឹមត្រូវ។"],
    },
  ],
  samples: [
    { input: "curl -X POST https://api.example.com/v1/items -H 'Content-Type: application/json' -d '{\"a\":1}'" },
    {
      input:
        "curl -k -u admin:hunter2 -H 'Authorization: Bearer sk_live_abc' -X GET -d '{\"q\":1}' --header-x 1 https://api.example.com/v1/search?a=1&b=2",
      options: { strict: true },
    },
  ],
  limits: [
    "A static check of the text: it does not run the command, resolve variables or contact the server. The option list follows curl 8.x; a flag added in a newer curl may be reported as unknown.",
    "ការត្រួតពិនិត្យអត្ថបទបែបឋិតិវន្ត៖ មិនដំណើរការពាក្យបញ្ជា មិនពង្រីកអថេរ ហើយមិនទាក់ទងម៉ាស៊ីនមេទេ។ បញ្ជីជម្រើសតាម curl 8.x ជម្រើសដែលបន្ថែមក្នុង curl ថ្មីអាចត្រូវបានរាយការណ៍ថាមិនស្គាល់។",
  ],
  related: ["curl-command-parser", "curl-command-formatter", "curl-command-generator"],
  tips: TIPS,
  ui: { inputLanguage: "bash", outputLanguage: "json" },
  run: fromText((text, opts) => {
    const { issues, method, url } = lint(text);
    const errors = issues.filter((i) => i.level === "error").length;
    const warnings = issues.filter((i) => i.level === "warning").length;
    const strict = opts.bool("strict", false);
    const valid = errors === 0 && (!strict || warnings === 0);
    return jsonOut(
      {
        valid,
        summary: { errors, warnings, info: issues.filter((i) => i.level === "info").length },
        method,
        url: url ? url.replace(SECRET_QUERY, (m) => m.replace(/=.*/, "=<redacted>")) : undefined,
        issues,
      },
      "curl-lint.json",
      { valid, errors, warnings },
    );
  }),
});

const tester = defineTool({
  nameKh: "កម្មវិធីសាកល្បងសំណើ cURL",
  desc: [
    "Takes a cURL command, converts it with the shared parser and sends it from your browser with fetch, then reports status, headers, a pretty-printed body, timing and the redacted equivalent cURL; dryRun only builds and shows it.",
    "យកពាក្យបញ្ជា cURL បំប្លែងដោយកម្មវិធីវិភាគរួម ហើយផ្ញើពីកម្មវិធីរុករករបស់អ្នកដោយ fetch រួចរាយការណ៍ស្ថានភាព ក្បាល ខ្លឹមសារដែលរៀបចំស្អាត ពេលវេលា និង cURL ស្មើគ្នាដែលលាក់សម្ងាត់ ហើយ dryRun គ្រាន់តែបង្កើត និងបង្ហាញ។",
  ],
  use: [
    "Use it to check that a copied command works without opening a terminal; for hosts the browser cannot reach (CORS), run the shown cURL yourself.",
    "ប្រើដើម្បីពិនិត្យថាពាក្យបញ្ជាដែលបានចម្លងដំណើរការដោយមិនបើ terminal៖ សម្រាប់ម៉ាស៊ីនដែលកម្មវិធីរុករកចូលមិនបាន (CORS) សូមដំណើរការ cURL ដែលបានបង្ហាញដោយខ្លួនឯង។",
  ],
  kind: "network",
  sensitive: true,
  options: [
    { name: "input", type: "textarea", required: true, desc: ["The cURL command to send.", "ពាក្យបញ្ជា cURL ដែលត្រូវផ្ញើ។"] },
    ...netOptions({ omit: ["method", "url", "query", "headers", "body", "bodyType", "token", "username", "password", "vars"] }),
  ],
  samples: [
    { input: "curl https://api.example.com/v1/status -H 'Accept: application/json'", options: { dryRun: true } },
    {
      input:
        "curl -X POST https://api.example.com/v1/echo -H 'Authorization: Bearer demo-token' -H 'Content-Type: application/json' -d '{\"ping\":true}' -L --max-time 10",
      options: { dryRun: true, redact: true },
    },
  ],
  limits: [
    "Runs in the browser with fetch: cross-origin servers must allow CORS, the browser sets Host, Cookie, Origin and User-Agent itself, cURL-only options (-k, proxies, HTTP version, client certificates) are ignored, and an https page cannot call plain http (except localhost). Each run sends one request and caps the response.",
    "ដំណើរការក្នុងកម្មវិធីរុករកដោយ fetch៖ ម៉ាស៊ីនមេឆ្លងដែនត្រូវអនុញ្ញាត CORS កម្មវិធីរុករកកំណត់ Host Cookie Origin និង User-Agent ដោយខ្លួនវា ជម្រើសសម្រាប់តែ cURL (-k proxy កំណែ HTTP វិញ្ញាបនបត្រ client) ត្រូវបានមិនយកចិត្តទុកដាក់ ហើយទំព័រ https មិនអាចហៅ http ធម្មតាបានទេ (លើកលែង localhost)។ ការដំណើរការមួយផ្ញើសំណើមួយ ហើយកំណត់ទំហំចម្លើយ។",
  ],
  related: ["curl-command-validator", "curl-command-parser", "rest-api-client", "api-request-tester"],
  tips: [["Start with dryRun to review the request, then send it.", "ចាប់ផ្តើមដោយ dryRun ដើម្បីពិនិត្យសំណើ រួចទើបផ្ញើ។"], ...TIPS],
  ui: { inputLanguage: "bash", outputLanguage: "text" },
  run: fromBoth(async (text, opts) => {
    const built = buildRequest(text, opts);
    const ex = await executeRequest("cURL request test", built, opts, {
      before: built.spec.opts.insecure ? ["-k/--insecure cannot be applied in a browser: TLS is always verified."] : [],
    });
    const r = ex.result;
    return out(
      ex.text,
      "request-report.txt",
      "text/plain",
      ex.dryRun || !r
        ? { dryRun: true }
        : isFailure(r)
          ? { failed: r.kind, timeMs: r.timeMs }
          : { status: r.status, timeMs: r.timeMs, bytes: r.bodyBytes },
    );
  }),
});

// ------------------------------------------------------------------ X to cURL

interface Importer {
  nameKh: string;
  desc: Pair;
  use: Pair;
  inputDesc: Pair;
  parse: (text: string, opts: Opts) => { spec: RequestSpec; note?: string };
  samples: ApiTool["samples"];
  related: string[];
  limits: Pair;
  extra?: ApiTool["options"];
}

function importer(c: Importer): ApiTool {
  return defineTool({
    nameKh: c.nameKh,
    desc: c.desc,
    use: c.use,
    kind: "converter",
    sensitive: true,
    options: [
      { name: "input", type: "textarea", required: true, desc: c.inputDesc },
      ...(c.extra ?? []),
      {
        name: "flags",
        type: "select",
        default: "long",
        options: [{ value: "long" }, { value: "short" }],
        desc: ["Use readable long flags (--request) or compact short flags (-X).", "ប្រើជម្រើសវែងដែលងាយអាន (--request) ឬខ្លីតូច (-X)។"],
      },
      {
        name: "multiline",
        type: "boolean",
        default: true,
        desc: ["Put every option on its own line with a trailing backslash.", "ដាក់ជម្រើសនីមួយៗលើបន្ទាត់ផ្ទាល់ខ្លួនជាមួយ backslash នៅចុង។"],
      },
      { name: "redact", type: "boolean", default: true, desc: D_REDACT },
    ],
    samples: c.samples,
    limits: c.limits,
    related: c.related,
    tips: TIPS,
    ui: { inputLanguage: "code", outputLanguage: "bash" },
    verify: { label: ["Run the command (against a test server)", "ដំណើរការពាក្យបញ្ជា (ទល់នឹងម៉ាស៊ីនមេសាកល្បង)"], command: "sh request.sh" },
    run: fromText((text, opts) => {
      const { spec, note } = c.parse(text, opts);
      const cmd = toCurl(spec, {
        flags: opts.choice("flags", ["long", "short"] as const, "long"),
        multiline: opts.bool("multiline", true),
        redact: opts.bool("redact", true),
      });
      const lines = [...(note ? [`# ${note}`] : []), ...spec.warnings.map((w) => `# warning: ${w}`)];
      return out(`${lines.length ? lines.join("\n") + "\n" : ""}${cmd}\n`, "request.sh", "text/plain", {
        method: spec.method,
        headers: spec.headers.length,
      });
    }),
  });
}

const SAFE_JS: Pair = [
  "The call text is read with a small literal parser, never executed: strings, numbers, objects, arrays, JSON.stringify(...), URLSearchParams(...), new Headers(...), string concatenation and `${name}` templates are supported (variables become {{name}} placeholders); functions, spreads and other expressions are rejected with a clear message.",
  "អត្ថបទការហៅត្រូវបានអានដោយកម្មវិធីវិភាគតម្លៃតូចមួយ មិនដែលដំណើរការទេ៖ គាំទ្រអក្សរ លេខ object array JSON.stringify(...) URLSearchParams(...) new Headers(...) ការបូកអក្សរ និង template `${name}` (អថេរក្លាយជា placeholder {{name}}) ហើយអនុគមន៍ spread និងកន្សោមផ្សេងត្រូវបានបដិសេធដោយសារច្បាស់លាស់។",
];

const httpToCurl = importer({
  nameKh: "សំណើ HTTP ទៅ cURL",
  desc: [
    "Converts a raw HTTP/1.x request message (request line, headers, blank line, body) into a cURL command: the Host header and target become the URL, hop-by-hop headers are dropped and the body kind is detected.",
    "បំប្លែងសារសំណើ HTTP/1.x ឆៅ (បន្ទាត់សំណើ ក្បាល បន្ទាត់ទទេ ខ្លឹមសារ) ទៅជាពាក្យបញ្ជា cURL៖ ក្បាល Host និងគោលដៅក្លាយជា URL ក្បាល hop-by-hop ត្រូវបានលុប ហើយប្រភេទខ្លឹមសារត្រូវបានរកឃើញ។",
  ],
  use: [
    "Use it for requests copied from Wireshark, proxy logs, RFC examples or a server's access dump when you want to replay them from a terminal.",
    "ប្រើសម្រាប់សំណើដែលចម្លងពី Wireshark កំណត់ហេតុ proxy ឧទាហរណ៍ RFC ឬ dump របស់ម៉ាស៊ីនមេ នៅពេលចង់ដំណើរការឡើងវិញពី terminal។",
  ],
  inputDesc: [
    "A raw HTTP request, for example `POST /v1/items HTTP/1.1` then headers, a blank line and the body.",
    "សំណើ HTTP ឆៅ ឧទាហរណ៍ `POST /v1/items HTTP/1.1` បន្ទាប់មកក្បាល បន្ទាត់ទទេ និងខ្លឹមសារ។",
  ],
  extra: [
    {
      name: "scheme",
      type: "select",
      default: "https",
      options: [{ value: "https" }, { value: "http" }],
      desc: [
        "Scheme used when the request target is only a path (the raw message does not carry it).",
        "scheme ដែលប្រើនៅពេលគោលដៅសំណើមានតែផ្លូវ (សារឆៅមិនមាន scheme ទេ)។",
      ],
    },
  ],
  parse: (text, opts) => ({ spec: httpMessageToSpec(parseHttpMessage(text), opts.str("scheme", "https") ?? "https") }),
  samples: [
    { input: "GET /v1/users?page=2 HTTP/1.1\nHost: api.example.com\nAccept: application/json\n" },
    {
      input:
        'POST /v1/orders HTTP/1.1\nHost: localhost:8080\nContent-Type: application/json\nAuthorization: Bearer demo-token\nContent-Length: 24\n\n{"sku":"A-1","qty":3}',
      options: { scheme: "http", flags: "short" },
    },
  ],
  related: ["postman-request-to-curl", "curl-command-parser", "curl-command-formatter"],
  limits: [
    "HTTP/1.x text only (no HTTP/2 frames, no chunked decoding); a response message is refused. Content-Length, Connection and Transfer-Encoding are removed because cURL computes them.",
    "តែអត្ថបទ HTTP/1.x ប៉ុណ្ណោះ (គ្មានស៊ុម HTTP/2 គ្មានការ decode chunked) សារចម្លើយត្រូវបានបដិសេធ។ Content-Length Connection និង Transfer-Encoding ត្រូវបានលុបព្រោះ cURL គណនាវាដោយខ្លួនឯង។",
  ],
});

const postmanToCurl = importer({
  nameKh: "សំណើ Postman ទៅ cURL",
  desc: [
    "Converts a Postman request, collection item or whole v2.0/v2.1 collection export into a cURL command: URL parts, enabled headers, raw, urlencoded, form-data, file and GraphQL bodies, and bearer, basic and API-key auth.",
    "បំប្លែងសំណើ Postman ធាតុ collection ឬ collection v2.0/v2.1 ទាំងមូលទៅជាពាក្យបញ្ជា cURL៖ ផ្នែក URL ក្បាលដែលបើក ខ្លឹមសារ raw urlencoded form-data file និង GraphQL និង auth bearer basic និង API key។",
  ],
  use: [
    "Use it to share a Postman request with someone who works in a terminal, or to move a collection request into CI; pick a request of a large collection with the index option.",
    "ប្រើដើម្បីចែករំលែកសំណើ Postman ជាមួយអ្នកដែលធ្វើការក្នុង terminal ឬផ្លាស់ទីសំណើ collection ទៅ CI ហើយជ្រើសសំណើក្នុង collection ធំដោយជម្រើស index។",
  ],
  inputDesc: [
    "Postman JSON: a request object, a collection item, or the full collection export.",
    "JSON របស់ Postman៖ object សំណើ ធាតុ collection ឬការនាំចេញ collection ពេញលេញ។",
  ],
  extra: [
    {
      name: "index",
      type: "number",
      default: 0,
      min: 0,
      max: 5000,
      desc: [
        "Zero-based number of the request to convert when the JSON holds several (folders are flattened in order).",
        "លេខ (ចាប់ពី 0) នៃសំណើដែលត្រូវបំប្លែងពេល JSON មានច្រើន (ថតត្រូវបានរុញរាបស្មើតាមលំដាប់)។",
      ],
    },
  ],
  parse: (text, opts) => {
    const r = parsePostmanRequest(text, opts.int("index", 0, 0, 5000));
    return { spec: r.spec, note: r.total > 1 ? `Request ${r.name ? `"${r.name}" ` : ""}of ${r.total} in the collection.` : undefined };
  },
  samples: [
    {
      input: JSON.stringify({
        method: "GET",
        header: [{ key: "Accept", value: "application/json" }],
        url: {
          raw: "https://api.example.com/v1/users?page=2",
          protocol: "https",
          host: ["api", "example", "com"],
          path: ["v1", "users"],
          query: [{ key: "page", value: "2" }],
        },
      }),
    },
    {
      input: JSON.stringify({
        info: { name: "Demo", schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
        item: [
          {
            name: "Folder",
            item: [
              { name: "List", request: { method: "GET", url: "https://api.example.com/v1/items" } },
              {
                name: "Create",
                request: {
                  method: "POST",
                  header: [{ key: "Content-Type", value: "application/json" }],
                  auth: { type: "bearer", bearer: [{ key: "token", value: "demo-token", type: "string" }] },
                  body: { mode: "raw", raw: '{"name":"Ada"}', options: { raw: { language: "json" } } },
                  url: { raw: "https://api.example.com/v1/items" },
                },
              },
            ],
          },
        ],
      }),
      options: { index: 1 },
    },
  ],
  related: ["curl-to-postman", "http-request-to-curl", "curl-command-parser"],
  limits: [
    "Reads the static JSON only: pre-request scripts, tests, collection or environment variables ({{name}} stays as written), OAuth 1/2, AWS and Digest auth are not evaluated (unsupported auth types are reported as warnings).",
    "អានតែ JSON ឋិតិវន្ត៖ ស្គ្រីប pre-request តេស្ត អថេរ collection ឬបរិស្ថាន ({{name}} នៅដដែល) និង auth OAuth 1/2 AWS និង Digest មិនត្រូវបានគណនាទេ (ប្រភេទ auth ដែលមិនគាំទ្រត្រូវបានរាយជាការព្រមាន)។",
  ],
});

const fetchToCurl = importer({
  nameKh: "សំណើ Fetch ទៅ cURL",
  desc: [
    "Converts a JavaScript fetch(url, { method, headers, body }) call into a cURL command; JSON.stringify bodies, URLSearchParams, Headers, concatenation and `${token}` templates are understood without running any code.",
    "បំប្លែងការហៅ fetch(url, { method, headers, body }) របស់ JavaScript ទៅជាពាក្យបញ្ជា cURL៖ យល់ខ្លឹមសារ JSON.stringify URLSearchParams Headers ការបូកអក្សរ និង template `${token}` ដោយមិនដំណើរការកូដ។",
  ],
  use: [
    "Use it to reproduce a front-end request in a terminal, or to turn a fetch snippet from a bug report into something you can run.",
    "ប្រើដើម្បីផលិតសំណើ front-end ឡើងវិញក្នុង terminal ឬប្តូរកូដ fetch ពីរបាយការណ៍កំហុសទៅជាអ្វីដែលអាចដំណើរការបាន។",
  ],
  inputDesc: [
    "JavaScript containing a fetch(...) call (an `await` or assignment in front is fine).",
    "JavaScript ដែលមានការហៅ fetch(...) (មាន `await` ឬការកំណត់នៅពីមុខក៏បាន)។",
  ],
  parse: (text) => ({ spec: parseFetchCall(text) }),
  samples: [
    { input: 'fetch("https://api.example.com/v1/users?page=2", { headers: { Accept: "application/json" } })' },
    {
      input:
        "const res = await fetch(`https://${host}/v1/items`, {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },\n  body: JSON.stringify({ name: 'Ada', tags: ['a', 'b'] }),\n});",
      options: { redact: false },
    },
  ],
  related: ["axios-request-to-curl", "curl-to-javascript-fetch", "http-request-to-curl"],
  limits: SAFE_JS,
});

const axiosToCurl = importer({
  nameKh: "សំណើ Axios ទៅ cURL",
  desc: [
    "Converts axios.get/post/put/patch/delete(url, data, config), axios(config) and axios.request(config) calls into a cURL command, including params, baseURL, auth, timeout and JSON object data.",
    "បំប្លែងការហៅ axios.get/post/put/patch/delete(url, data, config) axios(config) និង axios.request(config) ទៅជាពាក្យបញ្ជា cURL រួមទាំង params baseURL auth timeout និងទិន្នន័យ object JSON។",
  ],
  use: [
    "Use it to replay an axios call from an application log or a code review in a terminal without writing a script.",
    "ប្រើដើម្បីដំណើរការការហៅ axios ពីកំណត់ហេតុកម្មវិធី ឬការត្រួតពិនិត្យកូដឡើងវិញក្នុង terminal ដោយមិនសរសេរស្គ្រីប។",
  ],
  inputDesc: ["JavaScript containing an axios(...) or axios.method(...) call.", "JavaScript ដែលមានការហៅ axios(...) ឬ axios.method(...)។"],
  parse: (text) => ({ spec: parseAxiosCall(text) }),
  samples: [
    {
      input:
        "axios.get('https://api.example.com/v1/users', { params: { page: 2, q: 'ada lovelace' }, headers: { Accept: 'application/json' } })",
    },
    {
      input:
        "await axios({\n  method: 'post',\n  baseURL: 'https://api.example.com',\n  url: '/v1/orders',\n  headers: { 'X-Trace': 'abc' },\n  auth: { username: 'demo', password: 'pw' },\n  data: { sku: 'A-1', qty: 2 },\n  timeout: 5000,\n})",
      options: { flags: "short" },
    },
  ],
  related: ["fetch-request-to-curl", "curl-to-axios", "http-request-to-curl"],
  limits: SAFE_JS,
});

export const CURL_TOOLS: ApiToolMap = {
  "curl-command-generator": generator,
  "curl-command-parser": parser,
  "curl-command-formatter": formatter,
  "curl-command-validator": validator,
  "curl-request-tester": tester,
  ...CONVERT_TOOLS,
  "http-request-to-curl": httpToCurl,
  "postman-request-to-curl": postmanToCurl,
  "fetch-request-to-curl": fetchToCurl,
  "axios-request-to-curl": axiosToCurl,
};
