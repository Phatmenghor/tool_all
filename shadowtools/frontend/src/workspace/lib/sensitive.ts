/* Which tools and fields must never be remembered, stored in history, or put in a share link. */
import type { OptionField } from "@/features/categories";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { API_UI } from "@/tools/client/api/ui-meta";
import { NGINX_LOG_SLUGS } from "@/tools/client/nginx/logs/slugs";
import { URL_SENSITIVE_SLUGS } from "@/workspace/screens/url/slug-sets";
import { DOCKER_SENSITIVE_SLUGS } from "@/workspace/screens/docker/slug-sets";
import { GIT_SENSITIVE_SLUGS } from "@/workspace/screens/git/slug-sets";
import { CRON_SENSITIVE_SLUGS } from "@/workspace/screens/cron/slug-sets";

const SENSITIVE_SLUG =
  /password|passphrase|secret|jwt|encrypt|decrypt|cipher|private|token|hmac|aes|rsa|pgp|key-?pair|otp|totp|signature|connection-string|ssl-connection|pgbouncer|hba-configuration|sensitive-data|create-user|alter-user|permission-analyzer/i;

/** Security tools handle secrets by nature, so nothing they receive is ever kept. */
const SENSITIVE_NODES = new Set([
  "security-privacy-tools",
  "security-privacy",
  "security-tools",
  "xml-security",
  "yaml-security",
  "security-and-access-control",
  "jwt-tools",
  "api-security-tools",
  "api-authentication-and-authorization",
]);
const SECURITY_TOOL_SLUGS = new Set<string>([
  ...CLIENT_CATEGORY_SLUGS["security-privacy-tools"],
  ...CLIENT_CATEGORY_SLUGS["crypto-tools"],
  ...CLIENT_CATEGORY_SLUGS["jwt-tools"],
  ...URL_SENSITIVE_SLUGS,
  ...DOCKER_SENSITIVE_SLUGS,
  ...GIT_SENSITIVE_SLUGS,
  ...CRON_SENSITIVE_SLUGS,
  "hashids-encoder-decoder",
  "session-id-generator",
  "cryptographically-secure-id-generator",
]);

/**
 * Categories were restructured (the tool's `categorySlug` is now the top category and the old category became a subcategory), so a
 * tool is sensitive when ANY of its category, subcategory or group slugs is a security node, or it is one of the known security
 * tools, or its slug reads like a secret. Pass every node slug you have.
 */
export function isSensitiveTool(slug: string, ...nodeSlugs: (string | null | undefined)[]): boolean {
  return (
    SECURITY_TOOL_SLUGS.has(slug) ||
    API_UI[slug]?.[2] === 1 ||
    nodeSlugs.some((n) => !!n && SENSITIVE_NODES.has(n)) ||
    SENSITIVE_SLUG.test(slug)
  );
}

/** Tools that take pasted server output (error logs, headers, certificates, status pages). */
const PASTED_OUTPUT_SLUGS = new Set([
  "nginx-content-security-policy-validator",
  "nginx-cookie-security-checker",
  "nginx-security-headers-scanner",
  "nginx-ssl-certificate-checker",
  "nginx-ssl-certificate-expiry-checker",
  "nginx-cache-header-checker",
  "nginx-compression-checker",
  "nginx-cors-header-tester",
  "nginx-localhost-header-analyzer",
  "nginx-mime-type-checker",
  "nginx-version-checker",
  "nginx-http-header-checker",
  "nginx-http-protocol-checker",
  "nginx-http-redirect-checker",
  "nginx-http-response-checker",
  "nginx-website-availability-checker",
  "nginx-dns-lookup",
  "nginx-ssl-chain-checker",
  "nginx-tls-protocol-checker",
  "nginx-error-troubleshooter",
  "nginx-status-analyzer",
]);

/** Whether a share link may carry the tool's text inputs. Pasted logs and server status hold IP addresses and query strings. */
export function canShareInputs(slug: string, sensitive: boolean, takesFiles: boolean): boolean {
  return !sensitive && !takesFiles && !NGINX_LOG_SLUGS.has(slug) && !PASTED_OUTPUT_SLUGS.has(slug);
}

/** A field whose value could be a secret: password boxes and anything named like one. */
export function isSensitiveField(f: OptionField): boolean {
  return f.type === "password" || f.name === "salt" || SENSITIVE_SLUG.test(f.name);
}
