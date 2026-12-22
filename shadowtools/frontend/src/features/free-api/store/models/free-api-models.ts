/**
 * Free API - types and zod schemas.
 * The schemas validate what the platform returns for API keys and statistics, so a malformed
 * response shows a clear error instead of breaking the page.
 */
import { z } from "zod";
import contract from "../../free-api-contract.json";

/** One documented endpoint, as listed in free-api-contract.json. */
export type Operation = (typeof contract)[number];

/** Retention choices offered when a key is created (days). */
export const RETENTION_DAYS = [1, 3, 7, 14, 30, 60, 90] as const;
export const DEFAULT_RETENTION_DAYS = 7;

/** An API key as listed in "My API Keys" (the secret is never part of a listing). */
export const apiKeySchema = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string().nullish(),
  maskedKey: z.string(),
  status: z.enum(["ACTIVE", "DISABLED", "EXPIRING_SOON", "EXPIRED", "REVOKED"]),
  createdAt: z.string(),
  lastUsed: z.string().nullish(),
  expiresAt: z.string(),
  remainingHours: z.number(),
  /** IN_3_DAYS, IN_1_DAY or IN_1_HOUR when the key is about to expire. */
  expiryWarning: z.enum(["IN_3_DAYS", "IN_1_DAY", "IN_1_HOUR"]).nullish(),
  totalRequests: z.number(),
  records: z.number(),
  /** Only present right after create or regenerate. */
  secret: z.string().optional(),
});
export type ApiKey = z.infer<typeof apiKeySchema>;

/** Storage and retention figures of one key. */
export const apiKeyUsageSchema = z.object({
  status: z.string(),
  expiresAt: z.string(),
  remainingHours: z.number(),
  records: z.number(),
  maxRecords: z.number(),
  remainingRecords: z.number(),
  uploadBytes: z.number(),
  maxUploadBytes: z.number(),
  totalRequests: z.number(),
});
export type ApiKeyUsage = z.infer<typeof apiKeyUsageSchema>;

/** Request statistics of one key. */
export const apiKeyStatisticsSchema = z.object({
  totalRequests: z.number(),
  requestsToday: z.number(),
  successful: z.number(),
  failed: z.number(),
  averageResponseMs: z.number(),
  methods: z.record(z.string(), z.number()),
  statuses: z.record(z.string(), z.number()),
  daily: z.array(z.object({ date: z.string(), count: z.number() })),
  topEndpoints: z.array(z.object({ endpoint: z.string(), count: z.number() })),
});
export type ApiKeyStatistics = z.infer<typeof apiKeyStatisticsSchema>;

/** Create-key form. */
export const createKeySchema = z.object({
  name: z.string().trim().min(1, "Key name is required").max(100, "Name must be at most 100 characters"),
  description: z.string().max(500, "Description must be at most 500 characters").optional(),
  retentionDays: z.number().int().min(1).max(90),
});
export type CreateKeyRequest = z.infer<typeof createKeySchema>;

/** Actions available on a key. */
export type KeyAction = "extend" | "regenerate" | "enable" | "disable" | "reset" | "revoke";

/** One finished playground request, kept in the on-page history. */
export interface HistoryEntry {
  id: string;
  method: string;
  url: string;
  status: number;
  millis: number;
  at: string;
}
