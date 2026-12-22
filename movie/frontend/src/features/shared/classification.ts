import { createElement } from "react";
import { z } from "zod";
import { Edit, Trash } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import type { TableColumn } from "@/components/shared/common/data-table";
import { AppBadge } from "@/components/custom/app-badge";
import type { Locale } from "@/i18n";
import { classificationText } from "@/lib/localized-catalog";

export type Classification = {
  id: string;
  name: string;
  name_km: string | null;
  description: string | null;
  sort_order: number;
  status: "ACTIVE" | "INACTIVE";
  created_at: string;
  updated_at: string;
};

export const classificationFields = {
  category: { endpoint: "categories", labels: "categories", id: "category_id", adminFilter: "categoryId" },
  movieType: { endpoint: "movie-types", labels: "movieTypes", id: "movie_type_id", adminFilter: "movieTypeId" },
  group: { endpoint: "groups", labels: "groups", id: "group_id", adminFilter: "groupId" },
} as const;

export type ClassificationKey = keyof typeof classificationFields;

export const classificationKeys = Object.keys(classificationFields) as ClassificationKey[];

export type ClassificationOptions = Record<ClassificationKey, Classification[]>;

/** Validates classification names, display order, and status. */
export const classificationSchema = z.object({
  name: z.string().trim().min(1, "validation.nameRequired").max(120),
  name_km: z.string().max(120),
  description: z.string().max(500),
  sort_order: z.number().int().min(-2147483648).max(2147483647),
  status: z.enum(["ACTIVE", "INACTIVE"]),
  image_url: z.string().max(255).optional(),
});

export type ClassificationFormValues = z.infer<typeof classificationSchema>;

export interface ClassificationTableOptions<T extends Classification> {
  t: (key: string) => string;
  locale: Locale;
  allowed: boolean;
  onEdit: (row: T) => void;
  onDelete: (row: T) => void;
}

/** Builds columns and row actions for the classification table. */
export const classificationTableColumns = <T extends Classification>({
  t, locale, allowed, onEdit, onDelete,
}: ClassificationTableOptions<T>): TableColumn<T>[] => [
  {
    key: "name",
    label: t("common.name"),
    sortable: true,
    render: (row) => classificationText(row, locale),
  },
  {
    key: "status",
    label: t("common.status"),
    render: (row) => createElement(
      AppBadge,
      { variant: row.status === "ACTIVE" ? "default" : "secondary" },
      t(row.status === "ACTIVE" ? "common.active" : "common.inactive"),
    ),
  },
  {
    key: "actions",
    label: t("common.actions"),
    render: (row) => allowed && createElement(
      "div",
      { className: "flex items-center gap-2" },
      createElement(ActionButton, {
        icon: createElement(Edit, { className: "h-4 w-4" }),
        tooltip: t("common.edit"),
        onClick: () => onEdit(row),
      }),
      createElement(ActionButton, {
        icon: createElement(Trash, { className: "h-4 w-4" }),
        tooltip: t("common.delete"),
        variant: "destructive",
        onClick: () => onDelete(row),
      }),
    ),
  },
];
