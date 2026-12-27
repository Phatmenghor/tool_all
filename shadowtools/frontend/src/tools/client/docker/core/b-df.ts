/* Agent B: parsers for `docker system df`, `docker images`, `docker ps -a`, `docker volume ls`, `docker network ls` output shared by the storage and cleanup tools. */
import { cell, fail, parseBytes, parseTable, type Table } from "./b-kit";

export interface DfRow {
  type: string;
  total: number;
  active: number;
  sizeBytes: number;
  reclaimableBytes: number;
  reclaimablePct: number | null;
}
const num = (s: string): number => {
  const n = Number(s.trim());
  return Number.isFinite(n) ? n : 0;
};

/** Parses the summary table of `docker system df`. Rows after a blank line (the -v detail tables) are ignored. */
export function parseDf(text: string): DfRow[] {
  const first = text.split(/\r?\n\s*\r?\n/)[0];
  const t = parseTable(first);
  if (!t.header.some((h) => /^type$/i.test(h)) || !t.header.some((h) => /^reclaimable$/i.test(h)))
    fail("bNoData", { what: "docker system df table (TYPE, TOTAL, ACTIVE, SIZE, RECLAIMABLE)" });
  return t.rows.map((r) => {
    const rec = cell(r, "RECLAIMABLE");
    const m = /^(\S+)(?:\s*\((\d+)%\))?/.exec(rec);
    const size = parseBytes(cell(r, "SIZE")) ?? 0;
    return {
      type: cell(r, "TYPE"),
      total: num(cell(r, "TOTAL")),
      active: num(cell(r, "ACTIVE")),
      sizeBytes: size,
      reclaimableBytes: m ? (parseBytes(m[1]) ?? 0) : 0,
      reclaimablePct: m && m[2] ? Number(m[2]) : null,
    };
  });
}

/** True when the table has a header row with the given column. */
export const hasColumn = (t: Table, name: string): boolean => t.header.some((h) => h.toLowerCase() === name.toLowerCase());
