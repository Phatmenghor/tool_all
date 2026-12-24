/* Bilingual engine errors: every message is an i18n key under `uuidTools.errors` (EN + KH parts). */
import { ClientToolError } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";

/** Throws a user-facing error with a stable code and a translated message. */
export function fail(key: string, vars?: Record<string, string | number | bigint | null | undefined>): never {
  throw new ClientToolError(key.replace(/([A-Z])/g, "_$1").toUpperCase(), runtimeT(`uuidTools.errors.${key}`, vars));
}

/** Hard caps shared by every tool so a hostile input can never freeze the tab. */
export const LIMITS = {
  /** Maximum number of generated or processed IDs per run. */
  maxItems: 100_000,
  /** Maximum characters of pasted input. */
  maxChars: 5_000_000,
  /** Maximum length of one identifier line. */
  maxLine: 4096,
} as const;
