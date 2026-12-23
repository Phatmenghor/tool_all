/* Free API: shared card style and small helpers used by every panel. */

/** Spacing and radius added to AppCard for every Free API panel. */
export const panel = "min-w-0 space-y-4 rounded-2xl p-5";

/** Method colours: GET green, POST blue, PUT orange, PATCH purple, DELETE red. */
export const methodColors: Record<string, string> = {
  GET: "text-emerald-700 dark:text-emerald-300",
  POST: "text-blue-700 dark:text-blue-300",
  PUT: "text-orange-700 dark:text-orange-300",
  PATCH: "text-purple-700 dark:text-purple-300",
  DELETE: "text-red-700 dark:text-red-300",
};

/** The first endpoint opened in the playground. */
export const DEFAULT_OPERATION = "get_api_v1_ecommerce_products";

/** Translates a message key (from `useOptionalI18n().t`). */
export type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Pretty-prints a value as JSON. */
export const formatJson = (value: unknown) => JSON.stringify(value, null, 2);

/** Saves text as a file in the browser. */
export function downloadText(name: string, content: string) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(new Blob([content], { type: "application/json" }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** "3 d 4 h" style remaining time. */
export function remaining(hours: number) {
  return hours >= 24 ? `${Math.floor(hours / 24)} d ${hours % 24} h` : `${hours} h`;
}

/** Warning text for a key that is close to expiring. */
export function expiryNotice(warning: string | null | undefined, t: Translate) {
  if (warning === "IN_1_HOUR") return t("freeApi.expiry.in1Hour");
  if (warning === "IN_1_DAY") return t("freeApi.expiry.in1Day");
  if (warning === "IN_3_DAYS") return t("freeApi.expiry.in3Days");
  return "";
}

/** A fresh sample body shaped like the example: numbers, text and flags get new values, ids and links stay. */
export function sampleFrom(example: unknown): unknown {
  const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];
  if (Array.isArray(example)) return example.map(sampleFrom);
  if (example && typeof example === "object") {
    return Object.fromEntries(
      Object.entries(example).map(([key, value]) => {
        if (/id$/i.test(key) || key === "status" || key === "code") return [key, value];
        if (typeof value === "number")
          return [key, Number.isInteger(value) ? 1 + Math.floor(Math.random() * 100) : Math.round(Math.random() * 10000) / 100 + 1];
        if (typeof value === "boolean") return [key, pick([true, false])];
        if (typeof value === "string" && /email/i.test(key)) return [key, `sample${Math.floor(Math.random() * 9000 + 1000)}@example.com`];
        if (typeof value === "string") return [key, `${value.replace(/ \d+$/, "")} ${Math.floor(Math.random() * 900 + 100)}`];
        return [key, sampleFrom(value)];
      }),
    );
  }
  return example;
}
