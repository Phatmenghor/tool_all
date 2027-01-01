/* RowDetail: the eye action. Opens a dialog listing every field of a record, formatted for reading. */
"use client";

import { useState, type ReactNode } from "react";
import { Eye } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { AppImage } from "@/components/custom/app-image";
import { AppSkeleton } from "@/components/custom/app-skeleton";
import { AuditSection, DetailItem, DetailModal, DetailSection } from "@/components/shared/modal/detail-modal";
import type { AppModalSize } from "@/components/custom/app-modal";
import { translator, DEFAULT_LOCALE } from "@/i18n";
import type { Translate } from "@/constants/filters";
import { isMediaPath } from "@/lib/media";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { useOptionalI18n } from "@/context/i18n-provider";

const HIDDEN_KEYS = new Set(["password", "version", "isDeleted", "deletedAt", "deletedBy", "passwordHash", "tokenHash", "authority"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AUDIT_KEYS = ["createdAt", "createdBy", "updatedAt", "updatedBy"];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const URL_RE = /^https?:\/\/\S+$/i;
/** Fields that are long-form content: always full width. */
const WIDE_KEYS = new Set([
  "description",
  "shortDescription",
  "seoDescription",
  "introContent",
  "details",
  "value",
  "definition",
  "presetOptions",
  "message",
  "adminNote",
]);
const CONDITION_KEYS = new Set(["status", "action", "entityType"]);

/** Last-resort label for a field nobody named: "toolName" becomes "Tool Name". */
const humanize = (key: string) =>
  key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/^./, (c) => c.toUpperCase());

/** Field label: the caller's or column's label first, then the translated `fieldLabels.<key>`, then humanize as the fallback. */
function labelOf(key: string, t: Translate, labels?: Record<string, string>): string {
  const given = labels?.[key];
  if (given) return given;
  const id = `fieldLabels.${key}`;
  const known = t(id);
  return known !== id ? known : humanize(key);
}

const TEXT_TONE: Record<string, string> = {
  ACTIVE: "text-success",
  READY: "text-success",
  IMPLEMENTED: "text-success",
  TESTED: "text-success",
  CREATE: "text-success",
  LOGIN: "text-info",
  UPDATE: "text-warning",
  PLANNED: "text-warning",
  DRAFT: "text-warning",
  DELETE: "text-destructive",
  FAILED: "text-destructive",
  BLOCKED: "text-destructive",
  PENDING: "text-warning",
  APPROVED: "text-info",
  REJECTED: "text-destructive",
  DONE: "text-success",
  INACTIVE: "text-muted-foreground",
  DISABLED: "text-muted-foreground",
};

function ConditionText({ children, tone }: { children: ReactNode; tone?: string }) {
  return <span className={`font-medium ${tone ?? "text-foreground"}`}>{children}</span>;
}

function CodeBlock({ text }: { text: string }) {
  return (
    <pre
      data-testid="code-block"
      className="max-h-72 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-foreground"
    >
      {text}
    </pre>
  );
}

function tryJson(v: string): unknown | undefined {
  const t = v.trim();
  if (!(t.startsWith("{") || t.startsWith("["))) return undefined;
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
}

const defaultT = translator(DEFAULT_LOCALE);

/** Formats one field. `wide` = give it the full modal width. */
function formatValue(key: string, value: unknown, t: Translate = defaultT): { node: ReactNode; wide: boolean } {
  if (value === null || value === undefined || value === "") return { node: <span className="text-muted-foreground">—</span>, wide: false };
  if (typeof value === "boolean") {
    return {
      node: <ConditionText tone={value ? "text-success" : "text-muted-foreground"}>{value ? t("table.yes") : t("table.no")}</ConditionText>,
      wide: false,
    };
  }
  if (typeof value === "number") return { node: value.toLocaleString(), wide: false };
  if (typeof value === "string") {
    if (CONDITION_KEYS.has(key)) return { node: <ConditionText tone={TEXT_TONE[value.toUpperCase()]}>{value}</ConditionText>, wide: false };
    if (ISO_DATE.test(value)) return { node: dateTimeFormat(value), wide: false };
    if (/(avatar|cover|image|photo|icon).*url$/i.test(key) || isMediaPath(value)) {
      return { node: <AppImage src={value} alt={labelOf(key, t)} size="md" frameClassName="h-28 w-48" />, wide: false };
    }
    if (URL_RE.test(value))
      return {
        node: (
          <a href={value} target="_blank" rel="noopener noreferrer" className="break-all text-primary hover:underline">
            {value}
          </a>
        ),
        wide: value.length > 60,
      };
    const json = tryJson(value);
    if (json !== undefined) return { node: <CodeBlock text={JSON.stringify(json, null, 2)} />, wide: true };
    if (WIDE_KEYS.has(key) || value.length > 80 || value.includes("\n")) {
      return { node: <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{value}</p>, wide: true };
    }
    return { node: <span className="break-words">{value}</span>, wide: false };
  }
  if (Array.isArray(value) && value.every((v) => typeof v !== "object" || v === null)) {
    return value.length
      ? { node: value.join(", "), wide: value.join(", ").length > 80 }
      : { node: <span className="text-muted-foreground">{t("table.none")}</span>, wide: false };
  }
  return { node: <CodeBlock text={JSON.stringify(value, null, 2)} />, wide: true };
}

/** Picks the modal width from the content: nested data / long text / many fields get more room. */
function detailSizeFor(entries: [string, unknown][]): AppModalSize {
  const nested =
    entries.some(([, v]) => typeof v === "object" && v !== null) ||
    entries.some(([, v]) => typeof v === "string" && tryJson(v) !== undefined);
  const long = entries.some(([, v]) => typeof v === "string" && v.length > 160);
  if (nested) return "full";
  if (long || entries.length > 10) return "3xl";
  return "2xl";
}

/** Per-page tweaks to the Information section: custom value rendering, labels, and fields moved to the end. */
export type DetailFields = { render?: Record<string, (value: unknown) => ReactNode>; labels?: Record<string, string>; last?: string[] };

/** Controlled record detail dialog (Information + Audit sections); used by RowDetail and by pages that load the record first. */
export function RecordDetailModal({
  data,
  title,
  onClose,
  onEdit,
  hide = [],
  auditKeys = AUDIT_KEYS,
  extra,
  fields,
  headerActions,
  loading = false,
}: {
  data: unknown;
  title: string;
  onClose: () => void;
  onEdit?: () => void;
  hide?: string[];
  auditKeys?: string[];
  /** Page-specific section shown after Information (e.g. a history table). */ extra?: ReactNode;
  fields?: DetailFields;
  /** Controls shown in the dialog header (e.g. a language switch). */
  headerActions?: ReactNode;
  /** Placeholders instead of the record while it is still arriving. */
  loading?: boolean;
}) {
  const { t } = useOptionalI18n();
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  // database ids are never shown: hide id fields (id, userId, ...) and any UUID value
  const entries = Object.entries(record).filter(
    ([k, v]) => !HIDDEN_KEYS.has(k) && !hide.includes(k) && k !== "id" && !/Id$/.test(k) && !(typeof v === "string" && UUID.test(v)),
  );
  const audit = [...auditKeys, ...("lastLoginAt" in record && !auditKeys.includes("lastLoginAt") ? ["lastLoginAt"] : [])];
  const last = fields?.last ?? [];
  const info = entries.filter(([k]) => !audit.includes(k)).sort(([a], [b]) => (last.includes(a) ? 1 : 0) - (last.includes(b) ? 1 : 0));
  if (loading) {
    return (
      <DetailModal isOpen onClose={onClose} title={title} size={detailSizeFor(info)}>
        <div className="space-y-3" aria-busy="true">
          <AppSkeleton className="h-6 w-1/3" />
          <AppSkeleton className="h-40 w-full rounded-2xl" />
        </div>
      </DetailModal>
    );
  }
  return (
    <DetailModal
      isOpen
      onClose={onClose}
      title={title}
      size={extra && detailSizeFor(info) === "2xl" ? "3xl" : detailSizeFor(info)}
      onEdit={onEdit}
      headerActions={headerActions}
    >
      <div className="space-y-4">
        <DetailSection title={t("table.information")} columns={2}>
          {info.map(([key, value]) => {
            const custom = fields?.render?.[key];
            const f = custom ? { node: custom(value), wide: last.includes(key) } : formatValue(key, value, t);
            return <DetailItem key={key} label={labelOf(key, t, fields?.labels)} value={f.node} wide={f.wide || last.includes(key)} />;
          })}
        </DetailSection>
        {extra}
        <AuditSection
          items={audit.map((k) => {
            const v = record[k];
            return {
              label: labelOf(k, t, fields?.labels),
              value: typeof v === "string" && ISO_DATE.test(v) ? dateTimeFormat(v) : ((v as ReactNode) ?? undefined),
            };
          })}
        />
      </div>
    </DetailModal>
  );
}

/** Eye button that opens the detail dialog of one row. */
export function RowDetail({
  data,
  title,
  tooltip,
  onEdit,
  hide,
  auditKeys,
  labels,
  headerActions,
}: {
  data: unknown;
  title?: string;
  tooltip?: string;
  onEdit?: () => void;
  hide?: string[];
  auditKeys?: string[];
  /** Field labels (usually the table's column labels) shown in the dialog. */
  labels?: Record<string, string>;
  /** Controls shown in the dialog header (e.g. a language switch). */
  headerActions?: ReactNode;
}) {
  const { t } = useOptionalI18n();
  const [open, setOpen] = useState(false);
  if (!data || typeof data !== "object") return null;
  return (
    <>
      <ActionButton icon={<Eye className="h-4 w-4" />} tooltip={tooltip ?? t("table.viewDetails")} onClick={() => setOpen(true)} />
      {open && (
        <RecordDetailModal
          data={data}
          hide={hide}
          auditKeys={auditKeys}
          fields={labels ? { labels } : undefined}
          headerActions={headerActions}
          title={title ?? t("table.details")}
          onClose={() => setOpen(false)}
          onEdit={
            onEdit
              ? () => {
                  setOpen(false);
                  onEdit();
                }
              : undefined
          }
        />
      )}
    </>
  );
}
