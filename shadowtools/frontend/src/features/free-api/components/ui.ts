/**
 * Free API - shared styles and small helpers used by every panel.
 */

export const panel = "min-w-0 rounded-2xl border bg-card p-5 space-y-4";
export const button =
  "inline-block rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50";
export const primary = "inline-block rounded-lg bg-primary px-4 py-2 text-primary-foreground font-semibold disabled:opacity-50";
export const input = "w-full rounded-lg border bg-background p-2";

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

/** Picks the English or Khmer text. */
export type Translate = (en: string, km: string) => string;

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
