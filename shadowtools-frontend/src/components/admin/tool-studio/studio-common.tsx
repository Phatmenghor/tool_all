"use client";

import { FieldShell } from "@/components/admin/entity-fields";
import { AppInput } from "@/components/custom";
import { Textarea } from "@/components/ui/textarea";
import { API_ENDPOINTS } from "@/constants/api/endpoints";
import { useOptionalI18n } from "@/context/i18n-provider";
import { axiosClientWithAuth } from "@/utils/axios";

export const errMsg = (e: unknown, fallback: string) =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message || (e instanceof Error ? e.message : fallback);

export const studioApi = {
  saveSection: <T,>(toolId: string, body: unknown) => axiosClientWithAuth.put<{ data: T }>(API_ENDPOINTS.ADMIN.TOOL_SECTIONS(toolId), body),
  deleteSection: (toolId: string, id: string) => axiosClientWithAuth.delete(API_ENDPOINTS.ADMIN.TOOL_SECTION_BY_ID(toolId, id)),
  reorderSections: (toolId: string, orderedIds: string[]) => axiosClientWithAuth.put(API_ENDPOINTS.ADMIN.TOOL_SECTIONS_REORDER(toolId), { orderedIds }),
  saveFaq: <T,>(toolId: string, body: unknown) => axiosClientWithAuth.put<{ data: T }>(API_ENDPOINTS.ADMIN.TOOL_FAQS(toolId), body),
  deleteFaq: (toolId: string, id: string) => axiosClientWithAuth.delete(API_ENDPOINTS.ADMIN.TOOL_FAQ_BY_ID(toolId, id)),
  reorderFaqs: (toolId: string, orderedIds: string[]) => axiosClientWithAuth.put(API_ENDPOINTS.ADMIN.TOOL_FAQS_REORDER(toolId), { orderedIds }),
  saveTranslations: (toolId: string, body: unknown) => axiosClientWithAuth.put(API_ENDPOINTS.ADMIN.TOOL_TRANSLATIONS(toolId), body),
  saveDefinition: (toolId: string, definition: unknown) => axiosClientWithAuth.put(API_ENDPOINTS.ADMIN.TOOL_DEFINITION(toolId), { definition }),
};

/** Bilingual EN + KH field pair. Renders two FieldShells (a fragment) so it lays out 2-per-row inside a FormSection grid. */
export function Pair({ id, label, en, kh, onEn, onKh, area, rows = 2 }: {
  id: string; label: string; en?: string | null; kh?: string | null;
  onEn: (v: string) => void; onKh: (v: string) => void; area?: boolean; rows?: number;
}) {
  const { t } = useOptionalI18n();
  return (
    <>
      <FieldShell id={`${id}-en`} label={`${label} · ${t("admin.toolStudio.langEn")}`}>
        {area
          ? <Textarea id={`${id}-en`} rows={rows} value={en ?? ""} onChange={(e) => onEn(e.target.value)} />
          : <AppInput id={`${id}-en`} className="h-10" value={en ?? ""} onChange={(e) => onEn(e.target.value)} />}
      </FieldShell>
      <FieldShell id={`${id}-kh`} label={`${label} · ${t("admin.toolStudio.langKh")}`}>
        {area
          ? <Textarea id={`${id}-kh`} lang="km" rows={rows} value={kh ?? ""} onChange={(e) => onKh(e.target.value)} />
          : <AppInput id={`${id}-kh`} lang="km" className="h-10" value={kh ?? ""} onChange={(e) => onKh(e.target.value)} />}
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

export const toKey = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "section";
export const stripHtml = (h?: string | null) => (h ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

export const SECTION_TYPES = ["HTML", "STEPS", "PRIVACY"] as const;
export const TOOL_STATUSES = ["PLANNED", "DESIGNED", "IN_PROGRESS", "IMPLEMENTED", "TESTED", "READY", "BLOCKED"] as const;
export const TOOL_STRATEGIES = ["SERVER_PYTHON", "CLIENT_SIDE", "HYBRID", "JAVA_BACKEND", "CUSTOM"] as const;
export const OPTION_TYPES = ["textarea", "text", "number", "select", "boolean", "password", "color", "pageRange"] as const;
