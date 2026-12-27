"use client";

/** Studio common component (tool studio area). */
import { FieldShell } from "@/components/admin/entity-fields";
import { AppInput } from "@/components/custom";
import { AppTextarea as Textarea } from "@/components/custom/app-textarea";
import { getErrorMessage } from "@/lib/errors";
import { useOptionalI18n } from "@/context/i18n-provider";
import { studioApi } from "@/features/categories/tooladmin/services/tool-studio.service";

/** Friendly message for a failed studio call (kept for existing call sites). */
export const errMsg = (e: unknown, fallback: string) => getErrorMessage(e, fallback);

/** Studio write calls live in the tool-studio service. */
export { studioApi };

/** Bilingual EN + KH field pair. Renders two FieldShells (a fragment) so it lays out 2-per-row inside a FormSection grid. */
export function Pair({
  id,
  label,
  en,
  kh,
  onEn,
  onKh,
  area,
  rows = 2,
}: {
  id: string;
  label: string;
  en?: string | null;
  kh?: string | null;
  onEn: (v: string) => void;
  onKh: (v: string) => void;
  area?: boolean;
  rows?: number;
}) {
  const { t } = useOptionalI18n();
  return (
    <>
      <FieldShell id={`${id}-en`} label={`${label} · ${t("admin.toolStudio.langEn")}`}>
        {area ? (
          <Textarea id={`${id}-en`} rows={rows} value={en ?? ""} onChange={(e) => onEn(e.target.value)} />
        ) : (
          <AppInput id={`${id}-en`} className="h-[var(--control-md)]" value={en ?? ""} onChange={(e) => onEn(e.target.value)} />
        )}
      </FieldShell>
      <FieldShell id={`${id}-kh`} label={`${label} · ${t("admin.toolStudio.langKh")}`}>
        {area ? (
          <Textarea id={`${id}-kh`} lang="km" rows={rows} value={kh ?? ""} onChange={(e) => onKh(e.target.value)} />
        ) : (
          <AppInput id={`${id}-kh`} lang="km" className="h-[var(--control-md)]" value={kh ?? ""} onChange={(e) => onKh(e.target.value)} />
        )}
      </FieldShell>
    </>
  );
}

/** Moves item `from` by `delta` and returns the new array (or the same one when out of range). */
export function moved<T>(list: T[], from: number, delta: number): T[] {
  const to = from + delta;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it);
  return next;
}

export const toKey = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60) || "section";
export const stripHtml = (h?: string | null) =>
  (h ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const SECTION_TYPES = ["HTML", "STEPS", "PRIVACY"] as const;
export const TOOL_STATUSES = ["PLANNED", "DESIGNED", "IN_PROGRESS", "IMPLEMENTED", "TESTED", "READY", "BLOCKED"] as const;
