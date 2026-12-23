/* Which tools and fields must never be remembered, stored in history, or put in a share link. */
import type { OptionField } from "@/features/categories";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";

const SENSITIVE_SLUG = /password|passphrase|secret|jwt|encrypt|decrypt|cipher|private|token|hmac|aes|rsa|pgp|key-?pair|otp|totp|signature/i;

/** Security tools handle secrets by nature, so nothing they receive is ever kept. */
const SENSITIVE_NODES = new Set(["security-privacy-tools", "security-privacy", "security-tools"]);
const SECURITY_TOOL_SLUGS = new Set<string>(CLIENT_CATEGORY_SLUGS["security-privacy-tools"]);

/**
 * Categories were restructured (the tool's `categorySlug` is now the top category and the old category became a subcategory), so a
 * tool is sensitive when ANY of its category, subcategory or group slugs is a security node, or it is one of the known security
 * tools, or its slug reads like a secret. Pass every node slug you have.
 */
export function isSensitiveTool(slug: string, ...nodeSlugs: (string | null | undefined)[]): boolean {
  return SECURITY_TOOL_SLUGS.has(slug) || nodeSlugs.some((n) => !!n && SENSITIVE_NODES.has(n)) || SENSITIVE_SLUG.test(slug);
}

/** A field whose value could be a secret: password boxes and anything named like one. */
export function isSensitiveField(f: OptionField): boolean {
  return f.type === "password" || SENSITIVE_SLUG.test(f.name);
}
