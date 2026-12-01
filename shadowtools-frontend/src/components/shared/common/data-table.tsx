/* Dynamic data table with optional toolbar header, sortable columns, scroll controls, and pagination. */
"use client";

import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { AppButton } from "@/components/custom";
import { cn } from "@/lib/utils";
import { Eye } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { RowDetail } from "./row-detail";

export interface TableColumn<T = any> {
  key: string;
  label: string;
  className?: string;
  render?: (item: T, index: number) => ReactNode;
  sortable?: boolean;
  truncate?: boolean;
  maxWidth?: string;
  minWidth?: string;
  width?: string;
  isPinnedRight?: boolean;
}

interface DataTableWithPaginationProps<T = any> {
  data: T[] | null;
  columns: TableColumn<T>[];
  /** Eye action on every row that opens a detail dialog (default on). */
  viewable?: boolean;
  /** Rows per page, used to number the automatic # column across pages (default 15). */
  pageSize?: number;
  /** Custom detail handler for the eye action (replaces the generic detail dialog). */
  onView?: (item: T) => void;
  /** Field names to leave out of the detail dialog (internal / duplicate fields). */
  detailHide?: string[];
  /** Fields shown in the detail's Audit section (defaults to created/updated at/by). */
  detailAudit?: string[];
  loading?: boolean;
  emptyMessage?: string;
  className?: string;
  onRowClick?: (item: T) => void;
  getRowKey?: (item: T, index: number) => string | number;

  /* Dynamic table header options */
  tableTitle?: string;
  headerActions?: ReactNode;
  totalElements?: number;
  sortKey?: string;
  sortOrder?: "asc" | "desc";
  onSortChange?: (key: string) => void;

  /* Pagination props */
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  paginationSize?: "sm" | "md" | "lg";
  showPagination?: boolean;
}

export function DataTableWithPagination<T = any>({
  data,
  columns: baseColumns,
  viewable = true,
  pageSize = 15,
  onView,
  detailHide,
  detailAudit,
  loading = false,
  emptyMessage = "No data found",
  className = "",
  onRowClick,
  getRowKey = (_, index) => index,
  tableTitle,
  headerActions,
  totalElements,
  sortKey,
  sortOrder = "asc",
  onSortChange,
  currentPage,
  totalPages,
  onPageChange,
  paginationSize = "md",
  showPagination = true,
}: DataTableWithPaginationProps<T>) {
  const tableData: T[] = Array.isArray(data) ? data : [];

  const eye = (item: T) =>
    onView ? <ActionButton icon={<Eye className="h-4 w-4" />} tooltip="View details" onClick={() => onView(item)} /> : <RowDetail data={item} hide={detailHide} auditKeys={detailAudit} title={tableTitle ? `${tableTitle} details` : "Details"} />;

  // Every action cell starts with the eye (view details); tables without actions get an Actions column.
  const columns = useMemo<TableColumn<T>[]>(() => {
    // "#" always on the left (pages that define their own index column keep it)
    const withIndex: TableColumn<T>[] = baseColumns.some((c) => c.key === "index")
      ? baseColumns
      : [{ key: "index", label: "#", width: "60px", render: (_: T, i: number) => <span className="font-medium text-muted-foreground">{(Math.max(1, currentPage) - 1) * pageSize + i + 1}</span> }, ...baseColumns];
    if (!viewable) return withIndex;
    const actions = withIndex.find((c) => c.key === "actions");
    if (actions) {
      return withIndex.map((c) =>
        c === actions
          ? {
              ...c,
              render: (item: T, index: number) => (
                <div className="flex items-center gap-2">
                  {eye(item)}
                  {c.render?.(item, index)}
                </div>
              ),
            }
          : c
      );
    }
    return [...withIndex, { key: "actions", label: "Actions", render: (item: T) => eye(item) }];
  }, [baseColumns, viewable, tableTitle, onView, detailHide, detailAudit, currentPage, pageSize]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    checkScroll();
    window.addEventListener("resize", checkScroll);
    return () => window.removeEventListener("resize", checkScroll);
  }, [tableData.length, columns.length]);

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  const sizeClasses = {
    sm: { button: "h-8 px-3 text-xs", icon: "h-3 w-3", pageButton: "h-8 min-w-8 text-xs" },
    md: { button: "h-9 px-4 text-sm", icon: "h-4 w-4", pageButton: "h-9 min-w-9 text-sm" },
    lg: { button: "h-10 px-5 text-base", icon: "h-5 w-5", pageButton: "h-10 min-w-10 text-base" },
  };
  const classes = sizeClasses[paginationSize];

  const getPaginationItems = (): (number | "ellipsis")[] => {
    const items: (number | "ellipsis")[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) items.push(i);
      return items;
    }
    items.push(1);
    let start = Math.max(2, currentPage - 1);
    let end = Math.min(totalPages - 1, currentPage + 1);
    if (currentPage <= 3) {
      start = 2;
      end = 4;
    }
    if (currentPage >= totalPages - 2) {
      start = totalPages - 3;
      end = totalPages - 1;
    }
    if (start > 2) items.push("ellipsis");
    for (let i = start; i <= end; i++) items.push(i);
    if (end < totalPages - 1) items.push("ellipsis");
    items.push(totalPages);
    return items;
  };

  const renderHeaderCell = (column: TableColumn<T>) => {
    const isSorted = sortKey === column.key;
    const sortable = column.sortable && onSortChange;

    return (
      <th
        key={column.key}
        className={cn(
          "px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/70 bg-muted/40 whitespace-nowrap",
          column.isPinnedRight && "sticky right-0 z-10 bg-muted/80 backdrop-blur-sm",
          column.className
        )}
        style={{
          ...(column.width && { width: column.width }),
          ...(column.maxWidth && { maxWidth: column.maxWidth }),
          ...(column.minWidth && { minWidth: column.minWidth }),
        }}
      >
        {sortable ? (
          <button
            type="button"
            onClick={() => onSortChange(column.key)}
            className="inline-flex items-center gap-1.5 font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>{column.label}</span>
            {isSorted ? (
              sortOrder === "asc" ? (
                <ArrowUp className="h-3.5 w-3.5 text-primary" />
              ) : (
                <ArrowDown className="h-3.5 w-3.5 text-primary" />
              )
            ) : (
              <ArrowUpDown className="h-3 w-3 opacity-50" />
            )}
          </button>
        ) : (
          column.label
        )}
      </th>
    );
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <div className={cn("overflow-x-auto rounded-2xl border border-border/80 bg-card shadow-2xs", className)}>
          <table className="w-full text-sm">
            <thead>
              <tr>{columns.map(renderHeaderCell)}</tr>
            </thead>
            <tbody>
              {[...Array(8)].map((_, i) => (
                <tr key={i} className="border-b border-border/40 last:border-0">
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className="px-4 py-3"
                      style={{
                        ...(column.width && { width: column.width }),
                        ...(column.maxWidth && { maxWidth: column.maxWidth }),
                        ...(column.minWidth && { minWidth: column.minWidth }),
                      }}
                    >
                      <div className="h-4 animate-pulse rounded-md bg-muted/70" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  const hasToolbar = !!(tableTitle || headerActions || canScrollLeft || canScrollRight || totalElements !== undefined);

  return (
    <div className="space-y-3">
      <div className={cn("overflow-hidden rounded-2xl border border-border/80 bg-card shadow-2xs", className)}>
        {hasToolbar && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/25 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {tableTitle && <span className="font-semibold text-foreground">{tableTitle}</span>}
              {totalElements !== undefined && (
                <span>
                  {totalElements} {totalElements === 1 ? "entry" : "entries"}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {headerActions}
              {(canScrollLeft || canScrollRight) && (
                <div className="flex items-center gap-1">
                  <AppButton
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 rounded-lg"
                    disabled={!canScrollLeft}
                    onClick={() => scrollByAmount(-240)}
                    aria-label="Scroll table left"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </AppButton>
                  <AppButton
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 rounded-lg"
                    disabled={!canScrollRight}
                    onClick={() => scrollByAmount(240)}
                    aria-label="Scroll table right"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </AppButton>
                </div>
              )}
            </div>
          </div>
        )}

        <div ref={scrollRef} onScroll={checkScroll} className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>{columns.map(renderHeaderCell)}</tr>
            </thead>
            <tbody>
              {tableData.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                  >
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                tableData.map((item, index) => (
                  <tr
                    key={getRowKey(item, index)}
                    className={cn(
                      "border-b border-border/50 last:border-0 text-sm transition-colors hover:bg-muted/35",
                      onRowClick && "cursor-pointer"
                    )}
                    onClick={() => onRowClick?.(item)}
                  >
                    {columns.map((column) => {
                      const cellContent = column.render
                        ? column.render(item, index)
                        : String(item[column.key as keyof T] ?? "---");

                      return (
                        <td
                          key={column.key}
                          className={cn(
                            "px-4 py-3",
                            column.isPinnedRight && "sticky right-0 bg-card/95 backdrop-blur-sm",
                            column.className
                          )}
                          style={{
                            ...(column.width && { width: column.width }),
                            ...(column.maxWidth && { maxWidth: column.maxWidth }),
                            ...(column.minWidth && { minWidth: column.minWidth }),
                          }}
                        >
                          <div
                            className={cn(
                              "whitespace-nowrap",
                              column.truncate !== false && "truncate"
                            )}
                            style={
                              column.maxWidth || column.width
                                ? { maxWidth: column.maxWidth || column.width }
                                : undefined
                            }
                            title={
                              typeof cellContent === "string" ? cellContent : undefined
                            }
                          >
                            {cellContent}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showPagination && totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-xs text-muted-foreground">
            Page {currentPage} of {totalPages}
          </p>
          <div className="flex items-center gap-1">
            <AppButton
              variant="outline"
              size="sm"
              className={cn("rounded-xl", classes.button)}
              disabled={currentPage <= 1}
              onClick={() => onPageChange(currentPage - 1)}
            >
              <ChevronLeft className={classes.icon} />
              <span className="ml-1 hidden sm:inline">Previous</span>
            </AppButton>

            {getPaginationItems().map((item, idx) =>
              item === "ellipsis" ? (
                <span key={`e-${idx}`} className="px-2 text-xs text-muted-foreground">
                  ...
                </span>
              ) : (
                <AppButton
                  key={item}
                  variant={item === currentPage ? "default" : "outline"}
                  size="sm"
                  className={cn("rounded-xl", classes.pageButton)}
                  onClick={() => onPageChange(item)}
                >
                  {item}
                </AppButton>
              )
            )}

            <AppButton
              variant="outline"
              size="sm"
              className={cn("rounded-xl", classes.button)}
              disabled={currentPage >= totalPages}
              onClick={() => onPageChange(currentPage + 1)}
            >
              <span className="mr-1 hidden sm:inline">Next</span>
              <ChevronRight className={classes.icon} />
            </AppButton>
          </div>
        </div>
      )}
    </div>
  );
}
