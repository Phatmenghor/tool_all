/* Which tools and fields must never be remembered, stored in history, or put in a share link. */
import type { OptionField } from "@/features/catalogs";

const SENSITIVE_SLUG = /password|passphrase|secret|jwt|encrypt|decrypt|cipher|private|token|hmac|aes|rsa|pgp|key-?pair|otp|totp|signature/i;

/** Security tools handle secrets by nature, so nothing they receive is ever kept. */
export function isSensitiveTool(slug: string, catalogSlug?: string | null): boolean {
  return catalogSlug === "security-privacy-tools" || SENSITIVE_SLUG.test(slug);
}

/** A field whose value could be a secret: password boxes and anything named like one. */
export function isSensitiveField(f: OptionField): boolean {
  return f.type === "password" || SENSITIVE_SLUG.test(f.name);
}
