/* Which tools and fields must never be remembered, stored in history, or put in a share link. */
import type { OptionField } from "@/features/categories";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { API_UI } from "@/tools/client/api/ui-meta";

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

/** A field whose value could be a secret: password boxes and anything named like one. */
export function isSensitiveField(f: OptionField): boolean {
  return f.type === "password" || f.name === "salt" || SENSITIVE_SLUG.test(f.name);
}
