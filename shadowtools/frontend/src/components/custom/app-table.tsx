/** Shared table: styled primitives (AppTable*) plus AppSimpleTable for typed columns and rows. */
import * as React from "react";
import { cn } from "@/lib/utils";

type Props<T> = React.HTMLAttributes<T>;

/* The <table> element. Add width, layout and border classes through className. */
export const AppTable = React.forwardRef<HTMLTableElement, React.TableHTMLAttributes<HTMLTableElement>>(({ className, ...props }, ref) => (
  <table ref={ref} className={cn("w-full text-left text-sm", className)} {...props} />
));
AppTable.displayName = "AppTable";

/* The <thead> element. */
export const AppTableHead = React.forwardRef<HTMLTableSectionElement, Props<HTMLTableSectionElement>>((props, ref) => (
  <thead ref={ref} {...props} />
));
AppTableHead.displayName = "AppTableHead";

/* The <tbody> element. */
export const AppTableBody = React.forwardRef<HTMLTableSectionElement, Props<HTMLTableSectionElement>>((props, ref) => (
  <tbody ref={ref} {...props} />
));
AppTableBody.displayName = "AppTableBody";

/* The <tr> element. */
export const AppTableRow = React.forwardRef<HTMLTableRowElement, Props<HTMLTableRowElement>>((props, ref) => <tr ref={ref} {...props} />);
AppTableRow.displayName = "AppTableRow";

/* A header cell (<th>). */
export const AppTableHeaderCell = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>((props, ref) => (
  <th ref={ref} {...props} />
));
AppTableHeaderCell.displayName = "AppTableHeaderCell";

/* A body cell (<td>). */
export const AppTableCell = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>((props, ref) => (
  <td ref={ref} {...props} />
));
AppTableCell.displayName = "AppTableCell";

export interface AppTableColumn<T> {
  key: string;
  /** Header content (text or a node such as a button). */
  header: React.ReactNode;
  /** Cell content; defaults to nothing. */
  render: (row: T, index: number) => React.ReactNode;
  className?: string;
  headerClassName?: string;
  /** Native tooltip for the cell. */
  title?: (row: T) => string;
}

export interface AppSimpleTableProps<T> {
  columns: AppTableColumn<T>[];
  rows: T[];
  getRowKey?: (row: T, index: number) => string | number;
  /** Smaller text and tighter cells. */
  compact?: boolean;
  /** Tint every other row. */
  striped?: boolean;
  /** Keep the header row visible while the body scrolls. */
  stickyHeader?: boolean;
  /** Accessible name; makes the scroll area a focusable region. */
  ariaLabel?: string;
  /** Classes for the scroll wrapper (border, radius, background). */
  className?: string;
  tableClassName?: string;
  headClassName?: string;
  bodyClassName?: string;
  /** Extra content under the table, inside the wrapper. */
  footer?: React.ReactNode;
}

/* Typed table in a horizontally scrolling wrapper. */
export function AppSimpleTable<T>({
  columns,
  rows,
  getRowKey,
  compact = false,
  striped = false,
  stickyHeader = false,
  ariaLabel,
  className,
  tableClassName,
  headClassName,
  bodyClassName,
  footer,
}: AppSimpleTableProps<T>) {
  const pad = compact ? "px-2.5 py-1" : "px-3 py-2";
  return (
    <div className={cn("overflow-x-auto", className)} {...(ariaLabel ? { role: "region", "aria-label": ariaLabel, tabIndex: 0 } : {})}>
      <AppTable className={cn(compact && "text-xs", tableClassName)}>
        <AppTableHead className={cn(stickyHeader && "sticky top-0", headClassName)}>
          <AppTableRow>
            {columns.map((c) => (
              <AppTableHeaderCell key={c.key} scope="col" className={cn(pad, "font-semibold", c.headerClassName)}>
                {c.header}
              </AppTableHeaderCell>
            ))}
          </AppTableRow>
        </AppTableHead>
        <AppTableBody className={bodyClassName}>
          {rows.map((row, i) => (
            <AppTableRow key={getRowKey ? getRowKey(row, i) : i} className={striped ? "odd:bg-muted/20" : undefined}>
              {columns.map((c) => (
                <AppTableCell key={c.key} title={c.title?.(row)} className={cn(pad, c.className)}>
                  {c.render(row, i)}
                </AppTableCell>
              ))}
            </AppTableRow>
          ))}
        </AppTableBody>
      </AppTable>
      {footer}
    </div>
  );
}
