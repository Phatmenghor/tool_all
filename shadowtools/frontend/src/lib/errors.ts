/* One place that turns any failure (API error, network problem, unknown throw) into a short, friendly sentence.
 * Friendly texts come from i18n (errors.friendly.*) in the language the provider last announced. */
import { DEFAULT_LOCALE, translator, type Locale } from "@/i18n";

interface ErrorLike {
  message?: string;
  code?: string;
  response?: { status?: number; data?: { message?: string } };
}

let activeT = translator(DEFAULT_LOCALE);

/** Tells the error helpers which language to use (called by the i18n provider on every locale change). */
export function setErrorLocale(locale: Locale): void {
  activeT = translator(locale);
}

/** Translates a key in the current language; for non-React code such as the axios layer. */
export function tError(key: string, vars?: Record<string, string | number>): string {
  return activeT(key, vars);
}

/** HTTP statuses that have a friendly message in errors.friendly.<status>. */
const FRIENDLY_STATUSES = new Set([400, 401, 403, 404, 408, 409, 413, 422, 429, 500, 502, 503, 504]);

/** Plain-language message for an HTTP status. */
const byStatus = (status: number): string => tError(`errors.friendly.${status}`);

/** Technical wording that should never reach a person. */
const TECHNICAL =
  /(exception|stack|null pointer|sql|hibernate|jdbc|undefined|nullpointer|status code \d+|axioserror|unexpected token|cannot read)/i;

/** Friendly one-line message for any error; `fallback` is used when nothing better is known. */
export function getErrorMessage(error: unknown, fallback?: string): string {
  const e = (error ?? {}) as ErrorLike;
  if (typeof error === "string" && error && !TECHNICAL.test(error)) return error;

  const status = e.response?.status;
  const serverMessage = e.response?.data?.message;

  // the API already sends friendly messages: trust them (except for server crashes / technical text)
  if (serverMessage && !TECHNICAL.test(serverMessage) && (!status || status < 500)) return serverMessage;

  if (!e.response && (e.code === "ERR_NETWORK" || /network error|failed to fetch/i.test(e.message ?? "")))
    return tError("errors.friendly.network");
  if (e.code === "ECONNABORTED") return byStatus(408);
  if (status && FRIENDLY_STATUSES.has(status)) return byStatus(status);
  if (serverMessage && !TECHNICAL.test(serverMessage)) return serverMessage;
  return fallback ?? tError("errors.friendly.generic");
}
