/* RowDetail: the eye action. Opens a dialog listing every field of a record, formatted for reading. */
"use client";

import { useState, type ReactNode } from "react";
import { Eye } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { AppImage } from "@/components/custom/app-image";
import { DetailItem, DetailModal, DetailSection } from "@/components/shared/modal/detail-modal";
import { dateTimeFormat } from "@/utils/date/date-time-format";

const HIDDEN_KEYS = new Set(["password", "version", "isDeleted", "deletedAt", "deletedBy", "passwordHash", "tokenHash", "authority"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AUDIT_KEYS = ["createdAt", "createdBy", "updatedAt", "updatedBy"];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

const humanize = (key: string) =>
  key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/^./, (c) => c.toUpperCase());

function formatValue(key: string, value: unknown): ReactNode {
  if (value === null || value === undefined || value === "") return <span className="text-muted-foreground">—</span>;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return value.toLocaleString();
  if (typeof value === "string") {
    if (ISO_DATE.test(value)) return dateTimeFormat(value);
    if (/(avatar|cover|image|photo|icon).*url$/i.test(key) || value.startsWith("/api/v1/public/files/")) {
      return <AppImage src={value} alt={humanize(key)} size="medium" frameClassName="h-28 w-48" />;
    }
    return <span className="break-words">{value}</span>;
  }
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v !== "object" || v === null)) return value.length ? value.join(", ") : <span className="text-muted-foreground">None</span>;
    return <pre className="max-h-48 overflow-auto rounded-lg bg-muted p-2 text-xs">{JSON.stringify(value, null, 2)}</pre>;
  }
  return <pre className="max-h-48 overflow-auto rounded-lg bg-muted p-2 text-xs">{JSON.stringify(value, null, 2)}</pre>;
}

/** Controlled record detail dialog (Information + Audit sections). Used by RowDetail and by pages that load the record first. */
export function RecordDetailModal({ data, title, onClose, onEdit, hide = [], auditKeys = AUDIT_KEYS }: { data: unknown; title: string; onClose: () => void; onEdit?: () => void; hide?: string[]; auditKeys?: string[] }) {
  if (!data || typeof data !== "object") return null;
  // database ids are never shown: hide id fields (id, userId, ...) and any UUID value
  const entries = Object.entries(data as Record<string, unknown>).filter(
    ([k, v]) => !HIDDEN_KEYS.has(k) && !hide.includes(k) && k !== "id" && !/Id$/.test(k) && !(typeof v === "string" && UUID.test(v))
  );
  return (
    <DetailModal isOpen onClose={onClose} title={title} size="2xl" onEdit={onEdit}>
      <div className="space-y-4">
        <DetailSection title="Information" columns={2}>
          {entries.filter(([k]) => !auditKeys.includes(k)).map(([key, value]) => (
            <DetailItem key={key} label={humanize(key)} value={formatValue(key, value)} className={typeof value === "string" && value.length > 90 ? "md:col-span-2" : undefined} />
          ))}
        </DetailSection>
        {entries.some(([k]) => auditKeys.includes(k)) && (
          <DetailSection title="Audit" columns={2}>
            {auditKeys.filter((k) => entries.some(([e]) => e === k)).map((k) => (
              <DetailItem key={k} label={humanize(k)} value={formatValue(k, (data as Record<string, unknown>)[k])} />
            ))}
          </DetailSection>
        )}
      </div>
    </DetailModal>
  );
}

export function RowDetail({ data, title = "Details", tooltip = "View details", onEdit, hide, auditKeys }: { data: unknown; title?: string; tooltip?: string; onEdit?: () => void; hide?: string[]; auditKeys?: string[] }) {
  const [open, setOpen] = useState(false);
  if (!data || typeof data !== "object") return null;
  return (
    <>
      <ActionButton icon={<Eye className="h-4 w-4" />} tooltip={tooltip} onClick={() => setOpen(true)} />
      {open && <RecordDetailModal data={data} hide={hide} auditKeys={auditKeys} title={title} onClose={() => setOpen(false)} onEdit={onEdit ? () => { setOpen(false); onEdit(); } : undefined} />}
    </>
  );
}
