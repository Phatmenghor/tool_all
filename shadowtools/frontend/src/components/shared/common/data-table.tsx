/* Dynamic data table with optional toolbar header, sortable columns, scroll controls, and pagination. */
"use client";

import { AppTable, AppTableBody, AppTableCell, AppTableHead, AppTableHeaderCell, AppTableRow } from "@/components/custom/app-table";
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { AppButton, AppSkeleton } from "@/components/custom";
import { AppNativeSelect } from "@/components/custom/app-native-select";
import { cn } from "@/lib/utils";
import { Eye } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { RecordDetailModal, RowDetail, type DetailFields } from "./row-detail";
import { I18nPreviewScope, useOptionalI18n } from "@/context/i18n-provider";
import type { Locale } from "@/i18n";
import { scrollPageToTop } from "@/lib/scroll";

/** Page sizes offered by the table footer. */
const DEFAULT_PAGE_SIZE_OPTIONS = [5, 10, 15, 25, 50, 100];
/** The page-size selector only appears once there are at least this many rows in total. */
const PAGE_SIZE_MIN_TOTAL = 5;

/** One column of the data table. */
export interface TableColumn<T = unknown> {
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
  /** Field name sent to the API when this column is sorted (defaults to `key`). */
  sortField?: string;
}

interface DataTableWithPaginationProps<T = unknown> {
  data: T[] | null;
  columns: TableColumn<T>[];
  /** Eye action on every row that opens a detail dialog (default on). */
  viewable?: boolean;
  /** Rows per page: numbers the # column across pages and sets how many skeleton rows show while loading (default 15). */
  pageSize?: number;
  /** Choices in the "Rows per page" selector (default 5, 10, 15, 25, 50, 100). */
  pageSizeOptions?: number[];
  /** Called with the new size. The selector is only shown when this is provided AND total rows >= 5. */
  onPageSizeChange?: (size: number) => void;
  /** Controlled eye action: the row key whose detail dialog is open (kept in the encrypted ?q= by the page) and its change handler. */
  viewKey?: string | null;
  onViewKeyChange?: (key: string | null) => void;
  /** Adds an Edit button to the controlled detail dialog: switches from Detail to the page's Edit modal. */
  onEditRow?: (item: T) => void;
  /** Custom detail handler for the eye action (replaces the generic detail dialog). */
  onView?: (item: T) => void;
  /** Field names to leave out of the detail dialog (internal / duplicate fields). */
  detailHide?: string[];
  /** Fields shown in the detail's Audit section (defaults to created/updated at/by). */
  detailAudit?: string[];
  /** Extra section in the controlled detail dialog, built from the open row (e.g. its history). */
  detailExtra?: (item: T) => ReactNode;
  /** Controls in the controlled detail dialog's header, built from the open row (e.g. a language switch). */
  /** Replaces the record shown in the controlled detail dialog (e.g. its text in another language). */
  detailItem?: (item: T) => T;
  detailHeaderActions?: (item: T) => ReactNode;
  /** Shows the controlled detail dialog in its own language, whatever the site language is. */
  detailView?: { locale: Locale; title: string; labels: Record<string, string> };
  /** Custom rendering / labels / ordering for the controlled detail dialog's Information section. */
  detailFields?: DetailFields;
  loading?: boolean;
  emptyMessage?: ReactNode;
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

/** Data table with sorting, row detail, page size and pagination. */
export function DataTableWithPagination<T = unknown>({
  data,
  columns: baseColumns,
  viewable = true,
  pageSize = 15,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  onPageSizeChange,
  onView,
  viewKey,
  onViewKeyChange,
  onEditRow,
  detailHide,
  detailAudit,
  detailExtra,
  detailHeaderActions,
  detailItem,
  detailView,
  detailFields,
  loading = false,
  emptyMessage,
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
  // every page change brings the reader back to the top of the page
  const goToPage = (p: number) => {
    onPageChange(p);
    scrollPageToTop();
  };
  const { t } = useOptionalI18n();
  // the column headers double as the detail dialog's field labels
  const columnLabels = useMemo(
    () => Object.fromEntries(baseColumns.filter((c) => c.label && c.key !== "index" && c.key !== "actions").map((c) => [c.key, c.label])),
    [baseColumns],
  );
  const total = totalElements ?? tableData.length;
  const showPageSize = !!onPageSizeChange && total >= PAGE_SIZE_MIN_TOTAL;
  const sizeChoices = pageSizeOptions.includes(pageSize) ? pageSizeOptions : [...pageSizeOptions, pageSize].sort((a, b) => a - b);
  const firstRow = total === 0 ? 0 : (Math.max(1, currentPage) - 1) * pageSize + 1;
  const lastRow = Math.min(total, (Math.max(1, currentPage) - 1) * pageSize + tableData.length);

  const eye = (item: T, index = 0) =>
    onViewKeyChange && !onView ? (
      <ActionButton
        icon={<Eye className="h-4 w-4" />}
        tooltip={t("table.viewDetails")}
        onClick={() => onViewKeyChange(String(getRowKey(item, index)))}
      />
    ) : onView ? (
      <ActionButton icon={<Eye className="h-4 w-4" />} tooltip={t("table.viewDetails")} onClick={() => onView(item)} />
    ) : (
      <RowDetail
        data={item}
        hide={detailHide}
        auditKeys={detailAudit}
        labels={columnLabels}
        title={tableTitle ? t("table.detailsOf", { title: tableTitle }) : t("table.details")}
      />
    );

  // Every action cell starts with the eye (view details); tables without actions get an Actions column.
  const columns = useMemo<TableColumn<T>[]>(() => {
    // "#" always on the left (pages that define their own index column keep it)
    const withIndex: TableColumn<T>[] = baseColumns.some((c) => c.key === "index")
      ? baseColumns
      : [
          {
            key: "index",
            label: "#",
            width: "60px",
            render: (_: T, i: number) => (
              <span className="font-medium text-muted-foreground">{(Math.max(1, currentPage) - 1) * pageSize + i + 1}</span>
            ),
          },
          ...baseColumns,
        ];
    if (!viewable) return withIndex;
    const actions = withIndex.find((c) => c.key === "actions");
    if (actions) {
      return withIndex.map((c) =>
        c === actions
          ? {
              ...c,
              render: (item: T, index: number) => (
                <div className="flex items-center gap-2">
                  {eye(item, index)}
                  {c.render?.(item, index)}
                </div>
              ),
            }
          : c,
      );
    }
    return [...withIndex, { key: "actions", label: t("table.actions"), render: (item: T, index: number) => eye(item, index) }];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `eye` is rebuilt each render from exactly the props listed here
  }, [baseColumns, viewable, tableTitle, onView, detailHide, detailAudit, columnLabels, currentPage, pageSize, t]);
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
    sm: {
      button: "h-[var(--control-sm)] coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] px-3 text-xs",
      icon: "h-3 w-3",
      pageButton:
        "h-[var(--control-sm)] min-w-[var(--control-sm)] coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] text-xs",
    },
    md: {
      button: "h-[var(--control-md)] coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] px-4 text-sm",
      icon: "h-4 w-4",
      pageButton:
        "h-[var(--control-md)] min-w-[var(--control-md)] coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] text-sm",
    },
    lg: {
      button: "h-[var(--control-lg)] coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] px-5 text-base",
      icon: "h-5 w-5",
      pageButton:
        "h-[var(--control-lg)] min-w-[var(--control-lg)] coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] text-base",
    },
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
    const sortField = column.sortField ?? column.key;
    const isSorted = sortKey === sortField;
    const sortable = column.sortable && onSortChange;

    return (
      <AppTableHeaderCell
        key={column.key}
        className={cn(
          "whitespace-nowrap border-b border-border/70 bg-muted/40 px-4 py-3 text-left text-xs font-medium text-muted-foreground lg:py-2.5 min-[1920px]:py-3",
          column.isPinnedRight && "sticky right-0 z-10 bg-muted/80 backdrop-blur-sm",
          column.className,
        )}
        style={{
          ...(column.width && { width: column.width }),
          ...(column.maxWidth && { maxWidth: column.maxWidth }),
          ...(column.minWidth && { minWidth: column.minWidth }),
        }}
      >
        {sortable ? (
          <AppButton
            bare
            onClick={() => onSortChange(sortField)}
            className="inline-flex items-center gap-1.5 font-medium text-muted-foreground transition-colors hover:text-foreground"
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
          </AppButton>
        ) : (
          column.label
        )}
      </AppTableHeaderCell>
    );
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <div className={cn("overflow-x-auto rounded-[var(--radius-lg)] border border-border/80 bg-card", className)}>
          <AppTable className="w-full text-sm">
            <AppTableHead>
              <AppTableRow>{columns.map(renderHeaderCell)}</AppTableRow>
            </AppTableHead>
            <AppTableBody>
              {Array.from({ length: Math.max(1, pageSize) }, (_, i) => (
                <AppTableRow key={i} data-testid="skeleton-row" className="border-b border-border/40 last:border-0">
                  {columns.map((column) => (
                    <AppTableCell
                      key={column.key}
                      className="px-4 py-3 lg:py-2.5 min-[1920px]:py-3"
                      style={{
                        ...(column.width && { width: column.width }),
                        ...(column.maxWidth && { maxWidth: column.maxWidth }),
                        ...(column.minWidth && { minWidth: column.minWidth }),
                      }}
                    >
                      <AppSkeleton className="h-4 rounded-md" />
                    </AppTableCell>
                  ))}
                </AppTableRow>
              ))}
            </AppTableBody>
          </AppTable>
        </div>
      </div>
    );
  }

  const hasToolbar = !!(tableTitle || headerActions || canScrollLeft || canScrollRight || totalElements !== undefined);

  return (
    <div className="space-y-3">
      <div className={cn("overflow-hidden rounded-[var(--radius-lg)] border border-border/80 bg-card", className)}>
        {hasToolbar && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-toolbar px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
              {tableTitle && (
                <span title={tableTitle} className="min-w-0 truncate font-medium text-foreground">
                  {tableTitle}
                </span>
              )}
              {totalElements !== undefined && (
                <span className="tabular-nums">
                  {totalElements} {t(totalElements === 1 ? "sharedUi.entry" : "sharedUi.entries")}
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
                    className="h-[var(--control-sm)] w-[var(--control-sm)]"
                    disabled={!canScrollLeft}
                    onClick={() => scrollByAmount(-240)}
                    aria-label={t("table.scrollLeft")}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </AppButton>
                  <AppButton
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-[var(--control-sm)] w-[var(--control-sm)]"
                    disabled={!canScrollRight}
                    onClick={() => scrollByAmount(240)}
                    aria-label={t("table.scrollRight")}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </AppButton>
                </div>
              )}
            </div>
          </div>
        )}

        <div ref={scrollRef} onScroll={checkScroll} className="overflow-x-auto">
          <AppTable className="w-full text-sm">
            <AppTableHead>
              <AppTableRow>{columns.map(renderHeaderCell)}</AppTableRow>
            </AppTableHead>
            <AppTableBody>
              {tableData.length === 0 ? (
                <AppTableRow>
                  <AppTableCell colSpan={columns.length} className="px-4 py-10 text-center text-sm text-muted-foreground">
                    {emptyMessage ?? t("table.noData")}
                  </AppTableCell>
                </AppTableRow>
              ) : (
                tableData.map((item, index) => (
                  <AppTableRow
                    key={getRowKey(item, index)}
                    className={cn(
                      "border-b border-border/50 text-sm transition-colors last:border-0 hover:bg-muted/35",
                      onRowClick && "cursor-pointer",
                    )}
                    onClick={() => onRowClick?.(item)}
                  >
                    {columns.map((column) => {
                      const cellContent = column.render ? column.render(item, index) : String(item[column.key as keyof T] ?? "---");

                      return (
                        <AppTableCell
                          key={column.key}
                          className={cn(
                            "px-4 py-3 lg:py-2.5 min-[1920px]:py-3",
                            column.isPinnedRight && "sticky right-0 bg-card/95 backdrop-blur-sm",
                            column.className,
                          )}
                          style={{
                            ...(column.width && { width: column.width }),
                            ...(column.maxWidth && { maxWidth: column.maxWidth }),
                            ...(column.minWidth && { minWidth: column.minWidth }),
                          }}
                        >
                          <div
                            className={cn("whitespace-nowrap", column.truncate !== false && "truncate")}
                            style={column.maxWidth || column.width ? { maxWidth: column.maxWidth || column.width } : undefined}
                            title={typeof cellContent === "string" ? cellContent : undefined}
                          >
                            {cellContent}
                          </div>
                        </AppTableCell>
                      );
                    })}
                  </AppTableRow>
                ))
              )}
            </AppTableBody>
          </AppTable>
        </div>
      </div>

      {showPagination && (totalPages > 1 || showPageSize) && (
        <div className="flex min-w-0 flex-col items-center justify-between gap-3 px-1 sm:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground sm:justify-start">
            {showPageSize && (
              <label className="flex items-center gap-2">
                <span>{t("table.rowsPerPage")}</span>
                <AppNativeSelect
                  data-testid="page-size-select"
                  className={classes.pageButton}
                  aria-label={t("table.rowsPerPage")}
                  value={pageSize}
                  onChange={(e) => onPageSizeChange?.(Number(e.target.value))}
                  options={sizeChoices.map((n) => ({ value: n }))}
                />
              </label>
            )}
            {total > 0 && <span data-testid="showing-range">{t("table.showing", { from: firstRow, to: lastRow, total })}</span>}
            {totalPages > 1 && <span>{t("table.page", { page: currentPage, pages: totalPages })}</span>}
          </div>
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-1">
              <AppButton
                variant="outline"
                size="sm"
                className={classes.button}
                disabled={currentPage <= 1}
                onClick={() => goToPage(currentPage - 1)}
              >
                <ChevronLeft className={classes.icon} />
                <span className="ml-1 hidden sm:inline">{t("common.previous")}</span>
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
                    className={classes.pageButton}
                    onClick={() => goToPage(item)}
                  >
                    {item}
                  </AppButton>
                ),
              )}

              <AppButton
                variant="outline"
                size="sm"
                className={classes.button}
                disabled={currentPage >= totalPages}
                onClick={() => goToPage(currentPage + 1)}
              >
                <span className="mr-1 hidden sm:inline">{t("common.next")}</span>
                <ChevronRight className={classes.icon} />
              </AppButton>
            </div>
          )}
        </div>
      )}
      {viewKey != null &&
        onViewKeyChange &&
        (() => {
          const i = tableData.findIndex((r, idx) => String(getRowKey(r, idx)) === viewKey);
          if (i < 0) return null;
          const modal = (
            <RecordDetailModal
              data={detailItem ? detailItem(tableData[i]) : tableData[i]}
              hide={detailHide}
              auditKeys={detailAudit}
              title={detailView?.title ?? (tableTitle ? t("table.detailsOf", { title: tableTitle }) : t("table.details"))}
              onClose={() => onViewKeyChange(null)}
              onEdit={onEditRow ? () => onEditRow(tableData[i]) : undefined}
              extra={detailExtra?.(tableData[i])}
              headerActions={detailHeaderActions?.(tableData[i])}
              fields={{ ...detailFields, labels: { ...columnLabels, ...detailFields?.labels, ...detailView?.labels } }}
            />
          );
          return detailView ? <I18nPreviewScope locale={detailView.locale}>{modal}</I18nPreviewScope> : modal;
        })()}
    </div>
  );
}
