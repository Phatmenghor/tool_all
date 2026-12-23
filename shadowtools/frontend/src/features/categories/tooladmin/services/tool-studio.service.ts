/* Tool studio API: preview, sections, FAQs and translations of one admin tool. */
import { API_ENDPOINTS } from "@/constants/api/endpoints";
import { axiosClientWithAuth } from "@/utils/axios";
import type { AdminToolPreview } from "@/features/categories/categories.model";

const ADMIN = API_ENDPOINTS.ADMIN;

/** Loads the admin preview of a tool in the given language. */
export async function fetchToolPreview(slug: string, locale: string): Promise<AdminToolPreview> {
  const res = await axiosClientWithAuth.get<{ data: AdminToolPreview }>(ADMIN.TOOL_PREVIEW(slug), {
    headers: { "Accept-Language": locale },
  });
  return res.data.data;
}

/** Studio write calls; every function resolves when the server accepted the change. */
export const studioApi = {
  saveSection: async (toolId: string, body: unknown): Promise<void> => {
    await axiosClientWithAuth.put(ADMIN.TOOL_SECTIONS(toolId), body);
  },
  deleteSection: async (toolId: string, id: string): Promise<void> => {
    await axiosClientWithAuth.delete(ADMIN.TOOL_SECTION_BY_ID(toolId, id));
  },
  reorderSections: async (toolId: string, orderedIds: string[]): Promise<void> => {
    await axiosClientWithAuth.put(ADMIN.TOOL_SECTIONS_REORDER(toolId), { orderedIds });
  },
  saveFaq: async (toolId: string, body: unknown): Promise<void> => {
    await axiosClientWithAuth.put(ADMIN.TOOL_FAQS(toolId), body);
  },
  deleteFaq: async (toolId: string, id: string): Promise<void> => {
    await axiosClientWithAuth.delete(ADMIN.TOOL_FAQ_BY_ID(toolId, id));
  },
  reorderFaqs: async (toolId: string, orderedIds: string[]): Promise<void> => {
    await axiosClientWithAuth.put(ADMIN.TOOL_FAQS_REORDER(toolId), { orderedIds });
  },
  saveTranslations: async (toolId: string, body: unknown): Promise<void> => {
    await axiosClientWithAuth.put(ADMIN.TOOL_TRANSLATIONS(toolId), body);
  },
};
