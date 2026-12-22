import { Edit, Trash } from "lucide-react";
import type { Movie } from "./movies.model";
import { ActionButton } from "@/components/button/action-button";
import type { TableColumn } from "@/components/shared/common/data-table";
import { AppImage } from "@/components/custom/app-image";
import type { Locale } from "@/i18n";
import { movieClassifications } from "@/lib/localized-catalog";

interface Options {
  t: (key: string) => string;
  locale: Locale;
  formatNumber: (value: number) => string;
  allowed: boolean;
  onEdit: (row: Movie) => void;
  onDelete: (row: Movie) => void;
}

/** Builds columns and row actions for the movies table. */
export const moviesTableColumns = ({
  t, locale, formatNumber, allowed, onEdit, onDelete,
}: Options): TableColumn<Movie>[] => [
  {
    key: "title",
    label: t("movies.fieldTitle"),
    sortable: true,
    render: (row) => (
      <div className="flex items-center gap-3">
        <AppImage
          src={row.thumbnail_url}
          alt=""
          size="sm"
          className="h-10 w-16 rounded object-cover"
        />
        <span className="text-sm font-medium">{row.title}</span>
      </div>
    ),
  },
  {
    key: "category",
    label: t("categories.entity"),
    render: (row) => movieClassifications(row, locale).category,
  },
  {
    key: "movie_type",
    label: t("movieTypes.entity"),
    render: (row) => movieClassifications(row, locale).movieType,
  },
  {
    key: "group",
    label: t("groups.entity"),
    render: (row) => movieClassifications(row, locale).group,
  },
  {
    key: "rating",
    label: t("movies.rating"),
    render: (row) => formatNumber(row.rating),
  },
  {
    key: "actions",
    label: t("common.actions"),
    render: (row) => allowed && (
      <div className="flex items-center gap-2">
        <ActionButton
          icon={<Edit className="h-4 w-4" />}
          tooltip={t("common.edit")}
          onClick={() => onEdit(row)}
        />
        <ActionButton
          icon={<Trash className="h-4 w-4" />}
          tooltip={t("common.delete")}
          variant="destructive"
          onClick={() => onDelete(row)}
        />
      </div>
    ),
  },
];
