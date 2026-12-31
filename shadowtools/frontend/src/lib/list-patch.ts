/* The one place that patches a loaded list after a write, so no screen refetches it: a created row goes first, an updated
 * row is replaced by what the server returned, a deleted row is removed, and totals / page flags follow. All pure. */

export interface PageLike<T> {
  content: T[];
  pageNo: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  last?: boolean;
  hasNext?: boolean;
  hasPrevious?: boolean;
}

/** One write on a list that is not paged (tool sections, FAQs). */
export type ListChange<T> = { type: "save"; row: T } | { type: "remove"; id: string } | { type: "reorder"; ids: string[] };

type IdOf<T> = (row: T) => string;

/** Replaces the row with the same id; fields the server did not send are kept. */
export const replaceRow = <T>(rows: T[], row: T, idOf: IdOf<T>): T[] => rows.map((r) => (idOf(r) === idOf(row) ? { ...r, ...row } : r));

/** Replaces the row with the same id, or puts a new one first. */
export const upsertRow = <T>(rows: T[], row: T, idOf: IdOf<T>): T[] =>
  rows.some((r) => idOf(r) === idOf(row)) ? replaceRow(rows, row, idOf) : [row, ...rows];

export const removeRow = <T>(rows: T[], id: string, idOf: IdOf<T>): T[] => rows.filter((r) => idOf(r) !== id);

export function applyListChange<T extends { sortOrder: number }>(rows: T[], change: ListChange<T>, idOf: IdOf<T>): T[] {
  if (change.type === "save") return upsertRow(rows, change.row, idOf);
  if (change.type === "remove") return removeRow(rows, change.id, idOf);
  // the server numbers the rows 1..n in the order it was sent
  return rows.map((r) => {
    const at = change.ids.indexOf(idOf(r));
    return at < 0 ? r : { ...r, sortOrder: at + 1 };
  });
}

function withTotals<T, P extends PageLike<T>>(page: P, content: T[], total: number): P {
  const totalElements = Math.max(0, total);
  const totalPages = Math.max(1, Math.ceil(totalElements / page.pageSize));
  const last = page.pageNo >= totalPages;
  return { ...page, content, totalElements, totalPages, last, hasNext: !last, hasPrevious: page.pageNo > 1 };
}

/** A created row goes first and the total grows by one. */
export function addToPage<T, P extends PageLike<T>>(page: P, row: T, idOf: IdOf<T>): P {
  const others = removeRow(page.content, idOf(row), idOf);
  const added = others.length === page.content.length ? 1 : 0;
  return withTotals(page, [row, ...others], page.totalElements + added);
}

export function updateInPage<T, P extends PageLike<T>>(page: P, row: T, idOf: IdOf<T>): P {
  return { ...page, content: replaceRow(page.content, row, idOf) };
}

/** Call only after the server accepted the delete: the total drops by one. */
export function removeFromPage<T, P extends PageLike<T>>(page: P, id: string, idOf: IdOf<T>): P {
  return withTotals(page, removeRow(page.content, id, idOf), page.totalElements - 1);
}

/** Every matching row was deleted. */
export function clearPage<T, P extends PageLike<T>>(page: P): P {
  return withTotals<T, P>(page, [], 0);
}

/** True when deleting one row empties a page that is not the first (the list then goes back one page). */
export const emptiesLaterPage = (rowsOnPage: number, pageNo: number) => rowsOnPage === 1 && pageNo > 1;
