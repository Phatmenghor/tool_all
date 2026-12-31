/* DetailModal: the ONE read-only detail dialog, built on AppModal (header / scrollable body / footer).
 * Compose the body with DetailSection + DetailItem; add footer buttons through `actions`, `onEdit` or `primary`.
 * Long values (`wide`, or auto-detected: text over 80 chars / multi-line) span the full modal width, stacked label-over-value. */
"use client";

import type { ReactNode } from "react";
import { Eye, Pencil } from "lucide-react";
import { AppButton } from "@/components/custom/app-button";
import { AppModal, AppModalBody, AppModalFooter, AppModalHeader, AppModalIcon, type AppModalSize } from "@/components/custom/app-modal";
import { cn } from "@/lib/utils";
import { useOptionalI18n } from "@/context/i18n-provider";

/** Props of DetailModal. */
export interface DetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** Avatar / icon shown before the title in the header. */
  leading?: ReactNode;
  /** Badge shown next to the title (status, mode ...). */
  badge?: ReactNode;
  /** Controls in the header row, next to the close button (e.g. DetailLocaleSwitch). */
  headerActions?: ReactNode;
  size?: AppModalSize;
  children: ReactNode;
  /** Extra footer buttons (rendered before Close). */
  actions?: ReactNode;
  /** Primary action rendered last (right-most), after Close. */
  primary?: ReactNode;
  /** Adds an Edit button to the footer. */
  onEdit?: () => void;
  editLabel?: string;
  closeLabel?: string;
  /** Remove body padding (for hero images that bleed to the edges). */
  flush?: boolean;
}

/** Read-only detail dialog with an optional Edit button. */
export function DetailModal({
  isOpen,
  onClose,
  title,
  description,
  leading,
  badge,
  headerActions,
  size = "lg",
  children,
  actions,
  primary,
  onEdit,
  editLabel,
  closeLabel,
  flush = false,
}: DetailModalProps) {
  const { t } = useOptionalI18n();
  return (
    <AppModal open={isOpen} onClose={onClose} size={size}>
      <AppModalHeader
        title={title}
        description={description ?? t("modal.detailDescription")}
        leading={
          leading ?? (
            <AppModalIcon tone="detail">
              <Eye />
            </AppModalIcon>
          )
        }
        badge={badge}
        actions={headerActions}
      />
      <AppModalBody flush={flush}>{children}</AppModalBody>
      <AppModalFooter>
        {actions}
        <AppButton type="button" variant="secondary" onClick={onClose}>
          {closeLabel ?? t("common.close")}
        </AppButton>
        {onEdit && (
          <AppButton type="button" onClick={onEdit} leftIcon={<Pencil />}>
            {editLabel ?? t("common.edit")}
          </AppButton>
        )}
        {primary}
      </AppModalFooter>
    </AppModal>
  );
}

/** A titled group of items. columns={2} (default): short fields in a responsive 2-column grid, `wide` fields span both. */
export function DetailSection({
  title,
  children,
  className,
  columns = 2,
}: {
  title: string;
  children: ReactNode;
  className?: string;
  columns?: 1 | 2;
}) {
  return (
    <section className={cn("rounded-2xl bg-muted/40 p-4 ring-1 ring-border/50", className)}>
      <h3 title={title} className="mb-1 truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {title}
      </h3>
      <dl
        className={cn(
          columns === 2
            ? "grid grid-cols-1 md:grid-cols-2 md:gap-x-8 [&>div:last-child]:border-0 [&>div]:border-b [&>div]:border-border/60"
            : "divide-y divide-border/60",
        )}
      >
        {children}
      </dl>
    </section>
  );
}

const isLongText = (v: unknown) => typeof v === "string" && (v.length > 80 || v.includes("\n"));

/** One label / value row. Empty values render a muted "---". `wide` (or a long string) = full width, stacked. */
export function DetailItem({ label, value, className, wide }: { label: string; value?: ReactNode; className?: string; wide?: boolean }) {
  const { t } = useOptionalI18n();
  const empty = value === null || value === undefined || value === "";
  const full = wide ?? isLongText(value);
  return (
    <div
      data-wide={full || undefined}
      className={cn(
        "py-2.5 text-sm",
        full ? "flex flex-col gap-1.5 md:col-span-2" : "grid gap-0.5 sm:grid-cols-[8rem_1fr] sm:gap-3",
        className,
      )}
    >
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 break-words", empty ? "text-muted-foreground" : full ? "" : "font-medium")}>
        {empty ? t("admin.common.notSet") : value}
      </dd>
    </div>
  );
}

/** The one Audit block every detail modal uses: Created at/by, Updated at/by (+ Last sign-in when given), same lines as the other sections. */
export function AuditSection({ items, className }: { items: { label: string; value?: ReactNode }[]; className?: string }) {
  const { t } = useOptionalI18n();
  return (
    <DetailSection title={t("table.audit")} columns={2} className={className}>
      {items.map((i) => (
        <DetailItem key={i.label} label={i.label} value={i.value} wide={false} />
      ))}
    </DetailSection>
  );
}
