import type { Opts } from "../shared/opts";
import { isObj, tableCellText, type J } from "./core";
import { flatten } from "./edit";

/** One set of columns, filters and page boundaries for the preview and text export. */
export function jsonTablePage(value: J, o: Opts) {
  const items: J[] = Array.isArray(value)
    ? value
    : isObj(value)
      ? Object.entries(value).map(([key, entry]) => ({ key, value: entry }))
      : [value];
  const columns = new Set<string>();
  const rows = items.map((it) => {
    const f = isObj(it) ? flatten(it, ".", false) : { value: it };
    for (const k of Object.keys(f)) columns.add(k);
    return f;
  });
  const q = (o.str("search", "") ?? "").toLowerCase();
  const list = rows.filter((row) => !q || Object.values(row).some((value) => tableCellText(value).toLowerCase().includes(q)));
  const sort = (o.str("sortBy", "") ?? "").trim();
  const direction = o.str("order", "asc") === "desc" ? -1 : 1;
  if (sort && columns.has(sort))
    list.sort((a, b) => {
      const x = Object.hasOwn(a, sort) ? a[sort] : null;
      const y = Object.hasOwn(b, sort) ? b[sort] : null;
      const r = typeof x === "number" && typeof y === "number" ? x - y : tableCellText(x).localeCompare(tableCellText(y));
      return r * direction;
    });
  const size = o.int("pageSize", 20, 1, 1000) ?? 20;
  const pages = Math.max(1, Math.ceil(list.length / size));
  const page = Math.min(pages, o.int("page", 1, 1, 100000) ?? 1);
  const pageRows = list.slice((page - 1) * size, page * size);
  const from = list.length ? (page - 1) * size + 1 : 0;
  const to = (page - 1) * size + pageRows.length;
  return {
    columns: o.bool("sortKeys", false) ? [...columns].sort() : [...columns],
    rows: pageRows,
    total: list.length,
    from,
    to,
    page,
    pages,
  };
}
