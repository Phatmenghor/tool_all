/* Heuristic detector for malicious requests in access logs. Every hit carries the rule, the matched text and the log line as evidence; nothing is guessed from IP reputation. */
import type { Severity } from "../analyze/report-model";
import type { LogRecord } from "./parse";

export interface Rule {
  id: string;
  label: string;
  severity: Severity;
  /** How sure the pattern is: strong patterns almost never occur in normal traffic. */
  confidence: "strong" | "medium";
  re: RegExp;
  /** What the pattern is applied to. */
  target: "url" | "ua" | "uaOrReferer" | "path";
  why: string;
  fix: string;
}

const SCANNERS =
  "sqlmap|nikto|nmap|masscan|wpscan|dirbuster|dirb|gobuster|feroxbuster|wfuzz|ffuf|nuclei|acunetix|nessus|openvas|havij|zgrab|zmap|burpsuite|w3af|arachni|metasploit|netsparker|appscan|jaeles|httpx|python-requests/2\\.[0-9]+ \\(scanner|libwww-perl|masscan|paros|skipfish|whatweb|commix|hydra|medusa|bsqlbf";

export const RULES: Rule[] = [
  {
    id: "SQLI",
    label: "SQL injection",
    severity: "high",
    confidence: "strong",
    target: "url",
    re: /(?:\bunion\b[\s/*+]+(?:all[\s/*+]+)?\bselect\b|\bselect\b[^&]{1,60}\bfrom\b[^&]{1,40}\b(?:information_schema|users|mysql\.user|pg_catalog)\b|'\s*(?:or|and)\s*'?\d+'?\s*=\s*'?\d+|\b(?:or|and)\s+\d+\s*=\s*\d+(?:\s*--|\s*#|\b)|\bsleep\s*\(\s*\d+\s*\)|\bbenchmark\s*\(|\bwaitfor\s+delay\b|\binformation_schema\b|\bload_file\s*\(|\binto\s+(?:out|dump)file\b|\bextractvalue\s*\(|;\s*drop\s+table\b|\bpg_sleep\s*\()/i,
    why: "The query string contains SQL syntax typical of injection probes (union select, tautologies, time-based sleeps).",
    fix: "Use parameterized queries in the application. In nginx a WAF (ModSecurity/Coraza) or a map on $request_uri with return 403 blocks the probes.",
  },
  {
    id: "XSS",
    label: "Cross-site scripting",
    severity: "high",
    confidence: "strong",
    target: "url",
    re: /(?:<\s*script|<\s*\/\s*script|javascript\s*:|\bon(?:error|load|mouseover|focus|click)\s*=|<\s*(?:svg|img|iframe|body)[^>]{0,40}\bon\w+\s*=|document\.cookie|\balert\s*\(|<\s*iframe|<\s*img[^>]+src\s*=)/i,
    why: "Script tags or event-handler attributes in the URL are used to test reflected XSS.",
    fix: 'Encode output in the application and set a Content-Security-Policy. Optionally block in nginx: if ($request_uri ~* "<script") { return 403; }',
  },
  {
    id: "TRAVERSAL",
    label: "Path traversal",
    severity: "high",
    confidence: "strong",
    target: "url",
    re: /(?:\.\.\/|\.\.\\|%2e%2e(?:%2f|%5c|\/|\\)|\.\.%2f|\.\.%5c|%252e%252e|\/etc\/(?:passwd|shadow|hosts)\b|\b(?:boot|win)\.ini\b|\/proc\/self\/|\/windows\/system32)/i,
    why: "Directory traversal sequences or system file names try to read files outside the web root.",
    fix: "Keep root/alias tight (alias with matching slashes), never build file paths from user input, and add: location ~* \\.\\./ { return 403; }",
  },
  {
    id: "RFI_LFI",
    label: "File inclusion",
    severity: "high",
    confidence: "strong",
    target: "url",
    re: /(?:\b(?:php|data|expect|zip|phar|file|ftp):\/\/|[?&][a-z_]+=(?:https?|ftp):\/\/[^&\s]+\.(?:txt|php|sh|jpg)\?*|\/proc\/self\/environ|\binput_wrapper\b|allow_url_include)/i,
    why: "A parameter value is a URL or a PHP stream wrapper, the shape of remote or local file inclusion attacks.",
    fix: "Disable allow_url_include in PHP and validate include parameters against an allow list.",
  },
  {
    id: "CMDI",
    label: "Command injection",
    severity: "critical",
    confidence: "strong",
    target: "url",
    re: /(?:[;|&`]\s*(?:cat|ls|id|whoami|uname|wget|curl|nc|ncat|bash|sh|powershell|cmd(?:\.exe)?|ping|nslookup|chmod|rm)\b(?:\s|%20|\+|$)|\$\(\s*(?:cat|id|whoami|wget|curl)\b|%0a\s*(?:cat|id|whoami|wget|curl)\b|\/bin\/(?:ba)?sh\b|cmd\.exe)/i,
    why: "Shell operators followed by system commands are the signature of command-injection attempts.",
    fix: "Never pass request data to a shell. Patch the endpoint, and check whether any of these requests returned 200.",
  },
  {
    id: "LOG4SHELL",
    label: "Log4Shell (JNDI) probe",
    severity: "critical",
    confidence: "strong",
    target: "url",
    re: /\$\{(?:jndi|\$\{|lower|upper|env|sys|::-j)[^}]*/i,
    why: "A ${jndi:...} string tries to trigger CVE-2021-44228 in Java services that log the request.",
    fix: "Update log4j (2.17.1+) and check outbound DNS/LDAP traffic from your Java hosts. The same string may also appear in User-Agent or headers.",
  },
  {
    id: "LOG4SHELL_UA",
    label: "Log4Shell in User-Agent or Referer",
    severity: "critical",
    confidence: "strong",
    target: "uaOrReferer",
    re: /\$\{(?:jndi|\$\{|lower|upper|env|sys|::-j)[^}]*/i,
    why: "The JNDI payload is in a header that Java applications often log.",
    fix: 'Update log4j and drop such requests at the edge: if ($http_user_agent ~* "\\$\\{jndi") { return 403; }',
  },
  {
    id: "SHELLSHOCK",
    label: "Shellshock probe",
    severity: "high",
    confidence: "strong",
    target: "uaOrReferer",
    re: /\(\)\s*\{\s*(?::|[a-z_]+)\s*;?\s*\}\s*;/i,
    why: "A bash function definition in a header is the Shellshock (CVE-2014-6271) test string.",
    fix: 'Patch bash and avoid CGI scripts. Block with: if ($http_user_agent ~ "\\(\\)\\s*\\{") { return 403; }',
  },
  {
    id: "SCANNER_UA",
    label: "Scanner or attack tool user agent",
    severity: "medium",
    confidence: "strong",
    target: "ua",
    re: new RegExp(`\\b(?:${SCANNERS})\\b`, "i"),
    why: "The User-Agent names a security scanner or attack tool. (A tool can fake its UA, so absence proves nothing.)",
    fix: "map $http_user_agent $bad_ua { default 0; ~*(sqlmap|nikto|nmap|masscan|wpscan|nuclei|gobuster|dirbuster|zgrab) 1; }  then  if ($bad_ua) { return 444; }",
  },
  {
    id: "SENSITIVE_FILE",
    label: "Probe for sensitive files",
    severity: "medium",
    confidence: "strong",
    target: "path",
    re: /(?:\/\.(?:env|git|svn|hg|aws|ssh|htpasswd|htaccess|DS_Store|bash_history|npmrc)\b|\/(?:wp-config\.php|config\.php\.bak|configuration\.php|web\.config|id_rsa|credentials|database\.yml|settings\.py|composer\.(?:json|lock)|package\.json)(?:\.(?:bak|old|save|swp|txt))?$|\/(?:backup|dump|db|database|site|www|html)\.(?:zip|tar|tar\.gz|sql|7z|rar)$|\.(?:sql|bak|old|swp|orig|log)$|\/(?:actuator\/(?:env|heapdump|mappings)|server-status|server-info|phpinfo\.php|info\.php|\.well-known\/security\.txt\.bak)|\/vendor\/phpunit\/)/i,
    why: "The path asks for configuration, credentials, VCS data or backups that must never be public.",
    fix: "location ~ /\\.(?!well-known) { deny all; }  and  location ~* \\.(sql|bak|old|swp|orig|log)$ { deny all; }. Make sure these files are not in the web root at all.",
  },
  {
    id: "ADMIN_PROBE",
    label: "Probe for admin panels and known exploits",
    severity: "low",
    confidence: "medium",
    target: "path",
    re: /(?:\/(?:phpmyadmin|pma|myadmin|adminer(?:\.php)?|wp-admin\/setup-config\.php|xmlrpc\.php|wp-content\/plugins\/[^/]+\/readme\.txt|cgi-bin\/|boaform|HNAP1|manager\/html|solr\/admin|jenkins\/script|console\/login|owa\/auth|ecp\/|autodiscover\/autodiscover\.xml|remote\/login|\+CSCOE\+|vpn\/index\.html|geoserver|struts|jmx-console|axis2)\b)/i,
    why: "Requests for software you may not even run: automated scanners looking for vulnerable installs.",
    fix: "Return 404/444 early for paths you do not use, rate limit the rest (limit_req).",
  },
  {
    id: "BAD_METHOD",
    label: "Unusual HTTP method",
    severity: "low",
    confidence: "medium",
    target: "path",
    re: /^$/,
    why: "A method other than GET/POST/HEAD/OPTIONS/PUT/PATCH/DELETE (CONNECT, TRACE, PROPFIND...) is used for probing proxies or WebDAV.",
    fix: "if ($request_method !~ ^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$) { return 405; }",
  },
  {
    id: "BINARY_REQUEST",
    label: "Binary or non-HTTP data on the HTTP port",
    severity: "low",
    confidence: "medium",
    target: "path",
    re: /^$/,
    why: "The request line contains escaped binary bytes (\\x16\\x03... is a TLS handshake sent to a plain HTTP port, \\x00 and SSH banners are scanners).",
    fix: "Nothing is exposed; block repeat offenders with fail2ban or a firewall rule.",
  },
];

const STANDARD_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

export interface Hit {
  rule: string;
  ip: string;
  time: number | null;
  status: number;
  evidence: string;
  request: string;
}

const safeDecode = (s: string): string => {
  let out = s;
  for (let i = 0; i < 2; i++) {
    try {
      const d = decodeURIComponent(out.replace(/\+/g, " "));
      if (d === out) break;
      out = d;
    } catch {
      break;
    }
  }
  return out;
};

export interface BruteStat {
  attempts: number;
  failed: number;
  first: number | null;
  last: number | null;
}

const LOGIN_PATH =
  /(?:\/(?:wp-login\.php|xmlrpc\.php|login|signin|sign-in|auth|authenticate|user\/login|admin\/login|administrator|j_security_check|session|oauth\/token|api\/(?:v\d+\/)?(?:auth|login|token)))(?:\/|$|\.)/i;

export class Detector {
  readonly counts = new Map<string, number>();
  readonly answered = new Map<string, number>();
  readonly hits: Hit[] = [];
  readonly byIp = new Map<string, Map<string, number>>();
  readonly brute = new Map<string, BruteStat>();
  total = 0;

  constructor(readonly maxHits = 3000) {}

  private record(rule: string, r: LogRecord, evidence: string): void {
    this.total += 1;
    this.counts.set(rule, (this.counts.get(rule) ?? 0) + 1);
    if (r.status >= 200 && r.status < 300) this.answered.set(rule, (this.answered.get(rule) ?? 0) + 1);
    let m = this.byIp.get(r.ip);
    if (!m && this.byIp.size < 20_000) {
      m = new Map();
      this.byIp.set(r.ip, m);
    }
    if (m) m.set(rule, (m.get(rule) ?? 0) + 1);
    if (this.hits.length < this.maxHits)
      this.hits.push({
        rule,
        ip: r.ip,
        time: r.time,
        status: r.status,
        evidence: evidence.slice(0, 120),
        request: `${r.method} ${(r.path + (r.query ? `?${r.query}` : "")).slice(0, 200)}`,
      });
  }

  /** Check one record. */
  feed(r: LogRecord): void {
    const url = safeDecode(r.path + (r.query ? `?${r.query}` : ""));
    const raw = r.path + (r.query ? `?${r.query}` : "");
    const hit = new Set<string>();
    for (const rule of RULES) {
      if (rule.re.source === "^$") continue;
      const subject =
        rule.target === "url"
          ? rule.id === "TRAVERSAL"
            ? `${raw} ${url}`
            : url
          : rule.target === "path"
            ? safeDecode(r.path)
            : rule.target === "ua"
              ? r.ua
              : `${r.ua} ${r.referer}`;
      const m = rule.re.exec(subject);
      if (m && !hit.has(rule.id)) {
        hit.add(rule.id);
        this.record(rule.id, r, m[0]);
      }
    }
    if (!STANDARD_METHODS.has(r.method) && r.method !== "-") this.record("BAD_METHOD", r, r.method);
    if (/\\x[0-9a-f]{2}/i.test(r.request) && !hit.has("BINARY_REQUEST")) this.record("BINARY_REQUEST", r, r.request.slice(0, 60));
    if ((r.method === "POST" || r.status === 401 || r.status === 403) && LOGIN_PATH.test(r.path)) {
      let b = this.brute.get(r.ip);
      if (!b && this.brute.size < 20_000) {
        b = { attempts: 0, failed: 0, first: r.time, last: r.time };
        this.brute.set(r.ip, b);
      }
      if (b) {
        b.attempts += 1;
        if (r.status === 401 || r.status === 403 || (r.status === 200 && /wp-login|login/i.test(r.path))) b.failed += 1;
        if (r.time !== null) {
          b.first = b.first === null ? r.time : Math.min(b.first, r.time);
          b.last = b.last === null ? r.time : Math.max(b.last, r.time);
        }
      }
    }
  }
}
