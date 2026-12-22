import { Trash } from "lucide-react";
import type { MovieComment } from "./comments.model";
import { ActionButton } from "@/components/button/action-button";
import type { TableColumn } from "@/components/shared/common/data-table";

interface Options {
  t: (key: string) => string;
  formatDate: (value: string, options?: Intl.DateTimeFormatOptions) => string;
  allowed: boolean;
  onDelete: (row: MovieComment) => void;
}

/** Builds columns and row actions for the comments table. */
export const commentsTableColumns = ({
  t, formatDate, allowed, onDelete,
}: Options): TableColumn<MovieComment>[] => [
  {
    key: "content",
    label: t("comments.content"),
    sortable: true,
    render: (row) => row.content,
  },
  {
    key: "author_name",
    label: t("comments.author"),
    render: (row) => row.author_name,
  },
  {
    key: "movie_title",
    label: t("comments.movie"),
    render: (row) => row.movie_title,
  },
  {
    key: "created_at",
    label: t("common.created"),
    render: (row) => formatDate(row.created_at, {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "Asia/Phnom_Penh",
    }),
  },
  {
    key: "actions",
    label: t("common.actions"),
    render: (row) => allowed && (
      <div className="flex items-center gap-2">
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
