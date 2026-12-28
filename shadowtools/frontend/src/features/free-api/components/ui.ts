/* Free API: shared card style, bilingual UI strings, formatters and sample helpers used by every panel. */
import type { Locale } from "@/i18n";

/** Spacing and radius added to AppCard for every Free API panel. */
export const panel = "min-w-0 space-y-4 rounded-2xl p-5";

/** Method colours: GET green, POST blue, PUT orange, PATCH purple, DELETE red. */
export const methodColors: Record<string, string> = {
  GET: "text-success",
  POST: "text-info",
  PUT: "text-warning",
  PATCH: "text-processing",
  DELETE: "text-error",
};

/** Method pill surfaces using semantic status tokens for light and dark themes. */
export const methodBadgeColors: Record<string, string> = {
  GET: "border-success/25 bg-success-50 text-success",
  POST: "border-info/25 bg-info-50 text-info",
  PUT: "border-warning/25 bg-warning-50 text-warning",
  PATCH: "border-processing/25 bg-processing-50 text-processing",
  DELETE: "border-error/25 bg-error-50 text-error",
};

/** Semantic badge surfaces for API key statuses. */
export const keyStatusBadgeColors: Record<string, string> = {
  ACTIVE: "border-success/25 bg-success-50 text-success",
  EXPIRING_SOON: "border-warning/25 bg-warning-50 text-warning",
  DISABLED: "border-offline/30 bg-offline-50 text-offline",
  EXPIRED: "border-error/25 bg-error-50 text-error",
  REVOKED: "border-error/25 bg-error-50 text-error",
};

/** Bilingual labels for Free API strings pending central i18n consolidation. */
const FREE_API_LABELS = {
  quickstartTitle: { en: "Quick start", kh: "ចាប់ផ្តើមរហ័ស" },
  noEndpoints: { en: "No matching endpoints", kh: "គ្មាន API ដែលត្រូវគ្នា" },
  endpointsCount: { en: "endpoints", kh: "API" },
  invalidJson: { en: "Request JSON is invalid. Check syntax and try again.", kh: "JSON នៃសំណើមិនត្រឹមត្រូវទេ។ សូមពិនិត្យទម្រង់ រួចព្យាយាមម្តងទៀត។" },
  requestCancelled: { en: "Request cancelled", kh: "បានបោះបង់សំណើ" },
  statusCodesTitle: { en: "Response status codes", kh: "កូដស្ថានភាពចម្លើយ" },
  noKeysYet: { en: "No API keys yet", kh: "មិនទាន់មានសោ API នៅឡើយទេ" },
  noKeysHint: {
    en: "Create a key above to save your own sandbox data and track usage.",
    kh: "បង្កើតសោខាងលើដើម្បីរក្សាទុកទិន្នន័យផ្ទាល់ខ្លួន និងតាមដានការប្រើប្រាស់។",
  },
  sandboxKeyHint: {
    en: "Tip: enter your API key in the Playground first to restore or export sandbox records.",
    kh: "គន្លឹះ៖ បញ្ចូលសោ API នៅក្នុងកន្លែងសាកល្បងជាមុនសិន ដើម្បីស្តារ ឬនាំចេញទិន្នន័យ។",
  },
  uploadImagesLabel: { en: "Image upload", kh: "ផ្ទុកឡើងរូបភាព" },
  accountAuthNote: {
    en: "Uses your signed-in website account session.",
    kh: "ប្រើសម័យគណនីដែលអ្នកបានចូលលើគេហទំព័រ។",
  },
  policyLoadError: { en: "Could not load Free API settings.", kh: "មិនអាចផ្ទុកការកំណត់ Free API បានទេ។" },
  invalidPolicyNumber: { en: "Every numeric limit must be at least 1.", kh: "កម្រិតលេខនីមួយៗត្រូវតែយ៉ាងតិច 1។" },
  keyStatus: {
    ACTIVE: { en: "Active", kh: "សកម្ម" },
    EXPIRING_SOON: { en: "Expiring soon", kh: "ជិតផុតកំណត់" },
    DISABLED: { en: "Disabled", kh: "បានបិទ" },
    EXPIRED: { en: "Expired", kh: "ផុតកំណត់" },
    REVOKED: { en: "Revoked", kh: "បានដកហូត" },
  },
} as const;

export type FreeApiLabelKey = Exclude<keyof typeof FREE_API_LABELS, "keyStatus">;

/** Reads a bilingual Free API UI label for the active locale. */
export function freeApiLabel(locale: Locale, key: FreeApiLabelKey): string {
  return FREE_API_LABELS[key][locale];
}

/** Localized label for an API key status enum value. */
export function keyStatusLabel(locale: Locale, status: string): string {
  const entry = FREE_API_LABELS.keyStatus[status as keyof typeof FREE_API_LABELS.keyStatus];
  return entry ? entry[locale] : status;
}

/** Semantic text colour class for an HTTP status code. */
export function httpStatusColor(status: number): string {
  if (status >= 200 && status < 300) return "text-success";
  if (status >= 400 && status < 500) return "text-warning";
  if (status >= 500) return "text-error";
  return "text-info";
}

/** Semantic badge surface for an HTTP status code group or code string. */
export function httpStatusBadgeColor(code: string): string {
  if (code.startsWith("2")) return "border-success/25 bg-success-50 text-success";
  if (code.startsWith("4")) return "border-warning/25 bg-warning-50 text-warning";
  if (code.startsWith("5")) return "border-error/25 bg-error-50 text-error";
  return "border-info/25 bg-info-50 text-info";
}

/** The first endpoint opened in the playground. */
export const DEFAULT_OPERATION = "get_api_v1_ecommerce_products";

/** Translates a message key (from `useOptionalI18n().t`). */
export type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Pretty-prints a value as JSON. */
export const formatJson = (value: unknown) => JSON.stringify(value, null, 2);

/** Formats a JSON value as a valid Python literal (True / False / None). */
export function toPythonLiteral(value: unknown, level = 0): string {
  if (value === null || value === undefined) return "None";
  if (typeof value === "boolean") return value ? "True" : "False";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "None";
  if (typeof value === "string") return JSON.stringify(value);
  const pad = "  ".repeat(level);
  const inner = "  ".repeat(level + 1);
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    return `[\n${value.map((item) => `${inner}${toPythonLiteral(item, level + 1)}`).join(",\n")}\n${pad}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return "{}";
  return `{\n${entries.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${toPythonLiteral(v, level + 1)}`).join(",\n")}\n${pad}}`;
}

/** Saves text as a file in the browser. */
export function downloadText(name: string, content: string, mime = "application/json") {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(new Blob([content], { type: mime }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** "3 d 4 h" style remaining time; clamps negative values and fractional hours. */
export function remaining(hours: number) {
  const whole = Math.max(0, Math.floor(Number.isFinite(hours) ? hours : 0));
  if (whole < 24) return `${whole} h`;
  const days = Math.floor(whole / 24);
  const rem = whole % 24;
  return rem === 0 ? `${days} d` : `${days} d ${rem} h`;
}

/** Warning text for a key that is close to expiring. */
export function expiryNotice(warning: string | null | undefined, t: Translate) {
  if (warning === "IN_1_HOUR") return t("freeApi.expiry.in1Hour");
  if (warning === "IN_1_DAY") return t("freeApi.expiry.in1Day");
  if (warning === "IN_3_DAYS") return t("freeApi.expiry.in3Days");
  return "";
}

const URL_RE = /^https?:\/\//i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

/** A fresh sample body shaped like the example: numbers, text and flags get new values, ids, links and ISO dates stay. */
export function sampleFrom(example: unknown): unknown {
  const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];
  if (Array.isArray(example)) return example.map(sampleFrom);
  if (example && typeof example === "object") {
    return Object.fromEntries(
      Object.entries(example).map(([key, value]) => {
        if (/id$/i.test(key) || /url$/i.test(key) || key === "status" || key === "code") return [key, value];
        if (typeof value === "number")
          return [key, Number.isInteger(value) ? 1 + Math.floor(Math.random() * 100) : Math.round(Math.random() * 10000) / 100 + 1];
        if (typeof value === "boolean") return [key, pick([true, false])];
        if (typeof value === "string" && (URL_RE.test(value) || ISO_DATE_RE.test(value))) return [key, value];
        if (typeof value === "string" && /email/i.test(key)) return [key, `sample${Math.floor(Math.random() * 9000 + 1000)}@example.com`];
        if (typeof value === "string") return [key, `${value.replace(/ \d+$/, "")} ${Math.floor(Math.random() * 900 + 100)}`];
        return [key, sampleFrom(value)];
      }),
    );
  }
  return example;
}
