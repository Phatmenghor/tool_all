/* The 20 Security & Privacy Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/security-privacy-tools.json); this file only classifies slugs. */

export type SecGroup = "crypto" | "check";

export const SEC_GROUPS: Record<SecGroup, readonly string[]> = {
  crypto: [
    "aes-gcm-text-encryptor",
    "encrypted-file-vault",
    "pbkdf2-scrypt-password-hasher",
    "ssh-keypair-generator",
    "ssh-public-key-inspector",
    "csr-generator-decoder",
    "totp-2fa-authenticator-helper",
    "hkdf-key-derivation-tool",
    "fernet-token-encryptor-decryptor",
    "ed25519-x25519-keypair-generator",
    "random-recovery-codes-generator",
  ],
  check: [
    "csp-header-builder",
    "cors-policy-header-generator",
    "pii-secret-redactor",
    "api-key-leak-scanner",
    "sri-subresource-integrity-generator",
    "pem-der-certificate-converter",
    "password-entropy-crack-time-calculator",
    "jwt-signature-verifier",
    "zero-width-steganography-detector",
  ],
};

const GROUP_BY_SLUG = new Map<string, SecGroup>(
  (Object.entries(SEC_GROUPS) as [SecGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const SEC_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function secGroupOf(slug: string): SecGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "aes-gcm-text-encryptor" -> "aesGcmTextEncryptor": the key stem used for per-tool extra guide copy (guide.sec.x.<stem>). */
export function secExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
