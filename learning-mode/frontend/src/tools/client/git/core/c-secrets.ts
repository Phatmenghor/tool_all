/* Heuristic secret detection on pasted text. Findings carry the rule, location and a MASKED preview; the full secret is never returned.
 * Detection is pattern based (known token formats, private key blocks, credential assignments, URLs with credentials, high-entropy values next to
 * a secret-like name). It misses custom and encoded secrets, so an empty result never proves that a repository is clean. */

export type Severity = "high" | "medium" | "low";
export interface SecretRule {
  id: string;
  title: string;
  group: "api-key" | "token" | "private-key" | "password" | "credential" | "env";
  severity: Severity;
  re: RegExp;
  /** Capture group that holds the secret value (default: the whole match). */
  group_?: number;
  entropy?: number;
}
export interface Finding {
  rule: string;
  title: string;
  group: SecretRule["group"];
  severity: Severity;
  file: string;
  line: number;
  masked: string;
  length: number;
}

const RULES: SecretRule[] = [
  {
    id: "aws-access-key-id",
    title: "AWS access key ID",
    group: "api-key",
    severity: "high",
    re: /\b((?:AKIA|ASIA|AGPA|AIDA|AROA|ANPA)[A-Z0-9]{16})\b/g,
  },
  {
    id: "aws-secret-access-key",
    title: "AWS secret access key",
    group: "api-key",
    severity: "high",
    re: /aws.{0,20}?(?:secret|sk).{0,20}?['"=:\s]+([A-Za-z0-9/+=]{40})\b/gi,
    entropy: 3.5,
  },
  { id: "github-token", title: "GitHub token", group: "token", severity: "high", re: /\b(gh[pousr]_[A-Za-z0-9]{36,255})\b/g },
  {
    id: "github-fine-grained-pat",
    title: "GitHub fine-grained personal access token",
    group: "token",
    severity: "high",
    re: /\b(github_pat_[A-Za-z0-9_]{50,255})\b/g,
  },
  { id: "gitlab-pat", title: "GitLab personal access token", group: "token", severity: "high", re: /\b(glpat-[A-Za-z0-9_-]{20,})\b/g },
  { id: "slack-token", title: "Slack token", group: "token", severity: "high", re: /\b(xox[abprs]-[A-Za-z0-9-]{10,})\b/g },
  { id: "stripe-live-key", title: "Stripe live key", group: "api-key", severity: "high", re: /\b((?:sk|rk)_live_[A-Za-z0-9]{16,})\b/g },
  { id: "google-api-key", title: "Google API key", group: "api-key", severity: "high", re: /\b(AIza[0-9A-Za-z_-]{35})\b/g },
  {
    id: "sendgrid-key",
    title: "SendGrid API key",
    group: "api-key",
    severity: "high",
    re: /\b(SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,})\b/g,
  },
  { id: "npm-token", title: "npm access token", group: "token", severity: "high", re: /\b(npm_[A-Za-z0-9]{36})\b/g },
  { id: "twilio-key", title: "Twilio API key", group: "api-key", severity: "medium", re: /\b(SK[0-9a-f]{32})\b/g },
  {
    id: "private-key-block",
    title: "Private key block",
    group: "private-key",
    severity: "high",
    re: /(-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----)/g,
  },
  {
    id: "jwt",
    title: "JSON Web Token",
    group: "token",
    severity: "medium",
    re: /\b(eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b/g,
  },
  {
    id: "url-credentials",
    title: "Credentials inside a URL",
    group: "credential",
    severity: "high",
    re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@'"]+:([^\s/@'"]{3,})@[^\s'"]+/gi,
  },
  {
    id: "azure-storage-key",
    title: "Azure storage account key",
    group: "api-key",
    severity: "high",
    re: /AccountKey=([A-Za-z0-9+/=]{40,})/g,
  },
  {
    id: "generic-password",
    title: "Hard-coded password",
    group: "password",
    severity: "medium",
    // "_" is a word character, so db_password needs its own lookbehind
    re: /(?:\b|(?<=[_-]))(?:pass(?:word|wd)?|pwd)\b["']?\s*[:=]\s*["']([^"'\s$<{][^"'\s]{5,})["']/gi,
    entropy: 2.2,
  },
  {
    id: "generic-secret",
    title: "Hard-coded secret or token",
    group: "credential",
    severity: "medium",
    re: /\b(?:[A-Za-z0-9_-]*(?:secret|token|api[_-]?key|apikey|auth[_-]?key|access[_-]?key|client[_-]?secret))\b["']?\s*[:=]\s*["']?([A-Za-z0-9_\-/+=.]{16,})["']?/gi,
    entropy: 3.3,
  },
];
export const RULE_IDS = RULES.map((r) => r.id);
export const RULE_TITLES: Record<string, string> = Object.fromEntries(RULES.map((r) => [r.id, r.title]));

const PLACEHOLDER =
  /^(?:x{4,}|\*{4,}|<[^>]*>|\$\{?[A-Za-z_]+\}?|\{\{.*\}\}|changeme|change[_-]?me|your[_-].*|example.*|dummy.*|test(?:ing)?|password|secret|placeholder|redacted|todo|none|null|undefined|\.{3,})$/i;

export const entropy = (s: string): number => {
  const f = new Map<string, number>();
  for (const c of s) f.set(c, (f.get(c) ?? 0) + 1);
  let h = 0;
  for (const n of f.values()) h -= (n / s.length) * Math.log2(n / s.length);
  return h;
};

/** Shows the type-revealing prefix and the length only. Never more than 4 characters of the value. */
export function mask(secret: string): string {
  const n = [...secret].length;
  if (n <= 8) return `${"*".repeat(n)} (${n} chars)`;
  const keep = /^(?:gh[pousr]_|github_pat_|glpat-|xox[abprs]-|sk_live_|rk_live_|AKIA|ASIA|npm_|SG\.|eyJ|AIza)/.exec(secret)?.[0] ?? "";
  const head = keep || [...secret].slice(0, 2).join("");
  return `${head}${"*".repeat(8)} (${n} chars)`;
}

const ENV_FILE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.]*)\s*=\s*(.*)$/;
const SECRET_NAME =
  /(?:secret|token|passw(?:or)?d|pwd|api[_-]?key|private[_-]?key|credential|auth|access[_-]?key|signing[_-]?key|salt|dsn|connection[_-]?string)/i;

export interface ScanOptions {
  only?: ReadonlySet<string>;
  /** Treat the text as an environment file (KEY=value lines). */
  envFile?: boolean;
}

/** Scans one line; `file` and `line` label the findings. */
export function scanLine(text: string, file: string, line: number, opts: ScanOptions = {}): Finding[] {
  if (text.length > 20_000) return [];
  const found: Finding[] = [];
  const seen = new Set<string>();
  for (const r of RULES) {
    if (opts.only && !opts.only.has(r.id)) continue;
    r.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = r.re.exec(text))) {
      const value = m[1] ?? m[0];
      if (m[0].length === 0) r.re.lastIndex += 1;
      // a token whose body is one repeated character (ghp_xxxxxxxx..., sk-0000000...) is a documentation placeholder
      if (/^(?:[A-Za-z]{1,6}[_.-])?(.)\1{11,}$/.test(value)) continue;
      if (PLACEHOLDER.test(value) || /^(?:AKIAIOSFODNN7EXAMPLE|wJalrXUtnFEMI\/K7MDENG\/bPxRfiCYEXAMPLEKEY)$/.test(value)) continue;
      if (r.entropy && entropy(value) < r.entropy) continue;
      const key = `${r.id}:${value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      // a specific rule beats the generic ones on the same value
      if (
        (r.id === "generic-secret" || r.id === "generic-password") &&
        found.some((f) => f.length === [...value].length && f.rule !== r.id)
      )
        continue;
      found.push({
        rule: r.id,
        title: r.title,
        group: r.group,
        severity: r.severity,
        file,
        line,
        masked: r.group === "private-key" ? "-----BEGIN ... PRIVATE KEY----- (body not shown)" : mask(value),
        length: [...value].length,
      });
    }
  }
  if (opts.envFile && (!opts.only || opts.only.has("env-secret"))) {
    const e = ENV_FILE.exec(text);
    if (e && SECRET_NAME.test(e[1])) {
      const v = e[2].trim().replace(/^["']|["']$/g, "");
      if (v.length >= 4 && !PLACEHOLDER.test(v) && !found.some((f) => f.line === line)) {
        found.push({
          rule: "env-secret",
          title: `Secret value in environment variable ${e[1]}`,
          group: "env",
          severity: "medium",
          file,
          line,
          masked: mask(v),
          length: [...v].length,
        });
      }
    }
  }
  return found;
}

export function scanText(text: string, file = "(input)", opts: ScanOptions = {}): Finding[] {
  const all: Finding[] = [];
  const ls = text.split(/\r\n|\r|\n/);
  for (let i = 0; i < ls.length && all.length < 5000; i += 1) all.push(...scanLine(ls[i], file, i + 1, opts));
  return all;
}

/** A text where every secret value is replaced by its masked form. */
export function maskText(text: string, opts: ScanOptions = {}): { text: string; count: number } {
  let count = 0;
  let inKey = false;
  const outLines = text.split(/\r\n|\r|\n/).map((line) => {
    if (inKey) {
      if (/-----END [A-Z ]*PRIVATE KEY(?: BLOCK)?-----/.test(line)) inKey = false;
      return /-----END /.test(line) ? line : "[key body removed]";
    }
    if (/-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----/.test(line) && !/-----END /.test(line)) {
      inKey = true;
      count += 1;
      return line;
    }
    if (line.length > 20_000) return line;
    let res = line;
    for (const r of RULES) {
      if (opts.only && !opts.only.has(r.id)) continue;
      r.re.lastIndex = 0;
      res = res.replace(r.re, (...args) => {
        const m = args[0] as string;
        const g = typeof args[1] === "string" ? (args[1] as string) : m;
        if (PLACEHOLDER.test(g) || (r.entropy && entropy(g) < r.entropy)) return m;
        count += 1;
        return r.group === "private-key" ? m : m.replace(g, mask(g));
      });
    }
    return res;
  });
  return { text: outLines.join("\n"), count };
}

export const SENSITIVE_FILES: { re: RegExp; why: string; severity: Severity }[] = [
  { re: /(^|\/)\.env(?:\.(?!example$|sample$|template$|dist$)[^/]+)?$/i, why: "environment file, usually holds secrets", severity: "high" },
  { re: /(^|\/)id_(?:rsa|dsa|ecdsa|ed25519)$/, why: "SSH private key", severity: "high" },
  { re: /\.(?:pem|key|p12|pfx|jks|keystore)$/i, why: "key or certificate store", severity: "high" },
  { re: /(^|\/)\.npmrc$/, why: "npm config, may hold an auth token", severity: "medium" },
  { re: /(^|\/)\.pypirc$/, why: "PyPI credentials", severity: "high" },
  { re: /(^|\/)\.netrc$|(^|\/)_netrc$/, why: "network credentials", severity: "high" },
  { re: /(^|\/)\.git-credentials$/, why: "stored Git credentials", severity: "high" },
  { re: /(^|\/)credentials(?:\.json)?$|(^|\/)\.aws\/credentials$/, why: "cloud credentials", severity: "high" },
  { re: /(^|\/)(?:secrets?|service[-_]account)[^/]*\.(?:json|ya?ml|toml|txt)$/i, why: "secrets or service account file", severity: "high" },
  { re: /(^|\/)terraform\.tfstate(?:\.backup)?$|\.tfvars$/, why: "Terraform state or variables (may hold secrets)", severity: "medium" },
  { re: /(^|\/)\.kube\/config$|(^|\/)kubeconfig$/, why: "Kubernetes credentials", severity: "high" },
  { re: /(^|\/)\.docker\/config\.json$/, why: "Docker registry credentials", severity: "high" },
  { re: /\.(?:sql|dump|bak)$/i, why: "database dump or backup", severity: "medium" },
  {
    re: /(^|\/)(?:wp-config\.php|settings\.local\.py|appsettings\.Production\.json)$/,
    why: "application config with secrets",
    severity: "medium",
  },
  { re: /\.(?:kdbx|keychain|gpg|asc)$/i, why: "password store or key file", severity: "medium" },
];
