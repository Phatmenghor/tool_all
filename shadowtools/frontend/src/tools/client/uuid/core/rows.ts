/* Caps long result lists so a report with 100,000 rows stays readable. */
export const RESULT_CAP = 1000;

export function capRows<T>(rows: readonly T[]): { results: T[]; truncated: boolean } {
  return { results: rows.slice(0, RESULT_CAP), truncated: rows.length > RESULT_CAP };
}
