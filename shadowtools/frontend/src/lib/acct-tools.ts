/* The 20 Accounting & Invoicing Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/accounting-invoicing-tools.json); this file only classifies slugs. */

export type AcctGroup = "documents" | "reports" | "calc";

export const ACCT_GROUPS: Record<AcctGroup, readonly string[]> = {
  documents: ["pdf-invoice-generator", "pdf-receipt-generator", "credit-note-pdf-generator", "petty-cash-voucher-pdf-generator"],
  reports: [
    "expense-ledger-csv-summarizer",
    "accounts-receivable-aging-analyzer",
    "bank-reconciliation-matcher",
    "double-entry-journal-validator",
    "balance-sheet-summary-generator",
    "profit-loss-income-statement-pdf",
  ],
  calc: [
    "asset-depreciation-calculator",
    "break-even-unit-economics-calculator",
    "net-to-gross-tax-reverse-calculator",
    "payroll-deduction-net-pay-calculator",
    "commission-tiered-payout-calculator",
    "cash-flow-runway-burn-rate-calculator",
    "loan-amortization-schedule-csv",
    "vat-gst-return-summary-calculator",
    "currency-exchange-gain-loss-calculator",
    "retained-earnings-statement-calculator",
  ],
};

const GROUP_BY_SLUG = new Map<string, AcctGroup>(
  (Object.entries(ACCT_GROUPS) as [AcctGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const ACCT_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function acctGroupOf(slug: string): AcctGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "pdf-invoice-generator" -> "pdfInvoiceGenerator": the key stem used for per-tool extra guide copy (guide.acct.x.<stem>). */
export function acctExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
