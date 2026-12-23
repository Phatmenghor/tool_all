/* Extra ways to look at a text result, worked out from the text itself: Tree for JSON, Table for lists of records, Diff against the input. */

/** Parses JSON, or returns null when it is not valid. */
export function tryParseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  const t = text.trim();
  if (!t || !(t.startsWith("{") || t.startsWith("[") || t.startsWith('"'))) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(t) };
  } catch {
    return { ok: false };
  }
}

/** Line (1-based) of a JSON syntax error, or null when the text is valid JSON or empty. */
export function jsonErrorLine(text: string): { line: number; message: string } | null {
  if (!text.trim()) return null;
  try {
    JSON.parse(text);
    return null;
  } catch (e) {
    const message = e instanceof Error ? e.message : "Invalid JSON";
    const lc = message.match(/line (\d+)/i);
    if (lc) return { line: Number(lc[1]), message };
    const pos = message.match(/position (\d+)/i);
    if (pos) return { line: text.slice(0, Number(pos[1])).split("\n").length, message };
    return { line: text.split("\n").length, message };
  }
}

export interface TableData {
  columns: string[];
  rows: Record<string, string>[];
  truncated: boolean;
}

const cell = (v: unknown): string => (v === null ? "null" : typeof v === "object" ? JSON.stringify(v) : String(v));

/** A list of objects becomes a table. Anything else returns null. */
export function toTable(value: unknown, maxRows = 500): TableData | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  if (!value.every((r) => r && typeof r === "object" && !Array.isArray(r))) return null;
  const columns: string[] = [];
  for (const r of value as Record<string, unknown>[]) for (const k of Object.keys(r)) if (!columns.includes(k)) columns.push(k);
  if (columns.length === 0 || columns.length > 40) return null;
  const rows = (value as Record<string, unknown>[])
    .slice(0, maxRows)
    .map((r) => Object.fromEntries(columns.map((c) => [c, c in r ? cell(r[c]) : ""])));
  return { columns, rows, truncated: value.length > maxRows };
}

export type DiffLine = { type: "same" | "add" | "del"; text: string };

/** Line diff (longest common subsequence). Inputs past the cap are not compared, so a huge paste can never freeze the tab. */
export function lineDiff(a: string, b: string, maxLines = 1500): DiffLine[] | null {
  const A = a.split("\n");
  const B = b.split("\n");
  if (A.length > maxLines || B.length > maxLines) return null;
  const n = A.length;
  const m = B.length;
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) {
      out.push({ type: "same", text: A[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: "del", text: A[i++] });
    } else {
      out.push({ type: "add", text: B[j++] });
    }
  }
  while (i < n) out.push({ type: "del", text: A[i++] });
  while (j < m) out.push({ type: "add", text: B[j++] });
  return out;
}

/** What a text result is, so the workspace can offer compatible next tools. */
export function outputKind(text: string): "json" | "text" {
  return tryParseJson(text).ok ? "json" : "text";
}
