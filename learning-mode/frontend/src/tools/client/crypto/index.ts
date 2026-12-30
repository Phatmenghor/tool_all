/* Encryption & Hashing engine registry: every family merged into one slug -> CTool table and one engine table.
 * Slugs owned elsewhere are not built here: JWT / JWS / JWE / JWK / JWKS (JWT Tools), encoding-vs-encryption-vs-hashing (Encoding),
 * and the pre-existing password-generator (Developer engines), which this category links instead of duplicating. */
import type { ReportEngine } from "../shared/report";
import { khReport } from "./core/kh-prose";
import type { CTool } from "./core/spec";
import { ANALYSIS_TOOLS } from "./tools/analysis";
import { ASYM_TOOLS } from "./tools/asymmetric";
import { CERT_TOOLS } from "./tools/certs";
import { FILEENC_TOOLS } from "./tools/fileenc";
import { HASH_TOOLS } from "./tools/hash";
import { KEYGEN_TOOLS } from "./tools/keygen";
import { OTP_TOOLS, PQ_TOOLS } from "./tools/otp-pq";
import { PASSWORD_TOOLS } from "./tools/password";
import { REFERENCE_TOOLS } from "./tools/reference";
import { SYMMETRIC_TOOLS } from "./tools/symmetric";
import { TOKEN_TOOLS } from "./tools/token";

/** Manifest slugs implemented by another tool family; the seed links them into this subcategory. */
export const LINKED_SLUGS = [
  "jwt-security-reference",
  "pem-to-der-converter",
  "der-to-pem-converter",
  "password-generator",
  "encoding-vs-encryption-vs-hashing",
  "jwt-generator",
  "jwt-decoder",
  "jwt-signature-validator",
  "jwt-claims-validator",
  "jwt-expiration-checker",
  "jwt-security-analyzer",
  "jwt-algorithm-inspector",
  "jws-generator",
  "jws-validator",
  "jwe-encryption-decryption",
  "jwk-generator",
  "jwk-viewer",
  "jwk-to-pem-converter",
  "pem-to-jwk-converter",
  "jwks-generator",
  "jwks-validator",
  "jwt-secret-generator",
] as const;

const FAMILIES: Record<string, CTool>[] = [
  HASH_TOOLS,
  SYMMETRIC_TOOLS,
  ASYM_TOOLS,
  PASSWORD_TOOLS,
  OTP_TOOLS,
  PQ_TOOLS,
  KEYGEN_TOOLS,
  CERT_TOOLS,
  TOKEN_TOOLS,
  FILEENC_TOOLS,
  ANALYSIS_TOOLS,
  REFERENCE_TOOLS,
];

const ALL: Record<string, CTool> = {};
for (const family of FAMILIES)
  for (const [slug, spec] of Object.entries(family)) {
    if ((LINKED_SLUGS as readonly string[]).includes(slug)) continue;
    if (ALL[slug]) throw new Error(`Duplicate crypto tool ${slug}`);
    ALL[slug] = { ...spec, run: async (input) => khReport(await spec.run(input)) };
  }

/** Built here (the JWT family imports the same key code) but routed by the jwt-tools slug list, so they get no crypto route. */
const JWT_ROUTED_SLUGS = new Set([
  "hmac-secret-generator",
  "rsa-key-pair-generator",
  "ecc-key-pair-generator",
  "ed25519-key-pair-generator",
  "ed448-key-pair-generator",
]);

export const CRYPTO_TOOLS: Record<string, CTool> = ALL;
export const CRYPTO_ENGINES: Record<string, ReportEngine> = Object.fromEntries(
  Object.entries(ALL)
    .filter(([slug]) => !JWT_ROUTED_SLUGS.has(slug))
    .map(([slug, spec]) => [slug, spec.run]),
);
