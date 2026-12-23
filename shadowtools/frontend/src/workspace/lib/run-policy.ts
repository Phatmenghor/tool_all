/* When a tool runs by itself (live) and when it needs an explicit Run. One place, shared by the workspace. */

/** Tools that answer instantly and keep nothing secret or random: results update as you type, with no Run click. */
export const LIVE_RUN_SLUGS = new Set([
  // generators that redraw
  "styled-qr-code-generator",
  "wifi-qr-generator",
  "vcard-qr-generator",
  "barcode-generator",
  // text
  "remove-extra-spaces",
  "remove-line-breaks",
  "remove-empty-lines",
  "find-and-replace-text",
  "compare-lists",
  "extract-emails",
  "extract-urls",
  "word-frequency-counter",
  // converters
  "length-distance-converter",
  "weight-mass-converter",
  "temperature-converter",
  "area-converter",
  "volume-capacity-converter",
  "speed-velocity-converter",
  "data-storage-converter",
  "css-typography-unit-converter",
  // colour
  "color-picker-inspector",
  "color-harmony-generator",
  "tints-and-shades-generator",
  "css-gradient-generator",
  "color-contrast-matrix-checker",
  // date and time
  "timezone-converter",
  "world-clock-meeting-planner",
  "add-subtract-time-calculator",
  "working-days-calculator",
  // developer
  "json-formatter",
  "json-minifier",
  "json-to-yaml",
  "yaml-to-json",
  "json-to-csv",
  "csv-to-json",
  "sql-formatter",
  "base64-encoder",
  "base64-decoder",
  "url-encoder",
  "url-decoder",
  "jwt-decoder",
  "hash-generator",
  "uuid-generator",
  "password-generator",
  "regex-tester",
  "text-diff-checker",
  "case-converter",
  "word-char-byte-counter",
  "lorem-ipsum-generator",
  "unix-timestamp-converter",
  "cron-expression-parser",
  "password-entropy-crack-time-calculator",
]);

/** Tools that update live on option changes AND keep an explicit Regenerate button to produce fresh values on demand. */
export const REGENERATE_SLUGS = new Set(["lorem-ipsum-generator", "uuid-generator", "password-generator"]);

/** Catalogs whose tools are cheap and deterministic, so they update live as you type. Calculators keep an explicit Run so required fields can block it. */
export const LIVE_CATALOGS = new Set([
  "developer-tools",
  "json-tools",
  "text-tools",
  "data-csv-tools",
  "unit-conversion-tools",
  "date-time-tools",
  "color-tools",
  "qr-barcode-tools",
]);

const RANDOM_HINT = /random|uuid|password|passphrase|lorem|dice|coin|shuffle|picker/;

/** Looks random by name but is a deterministic inspector. */
const NOT_RANDOM = new Set(["color-picker-inspector"]);

/** True for tools that give a new result each run. */
export function isRegenerate(slug: string): boolean {
  if (NOT_RANDOM.has(slug)) return false;
  return REGENERATE_SLUGS.has(slug) || RANDOM_HINT.test(slug);
}

/** True for tools that run as you type. */
export function isLiveTool(opts: {
  slug: string;
  engineCode: string;
  catalogSlug?: string | null;
  liveRun?: boolean;
  hasFiles: boolean;
}): boolean {
  if (opts.liveRun) return true;
  if (opts.hasFiles) return false;
  return LIVE_RUN_SLUGS.has(opts.engineCode) || LIVE_RUN_SLUGS.has(opts.slug) || LIVE_CATALOGS.has(opts.catalogSlug ?? "");
}
