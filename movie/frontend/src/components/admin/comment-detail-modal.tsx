"use client";

import { RecordDetailModal } from "@/components/shared/common/row-detail";
import { DetailModal } from "@/components/shared/modal/detail-modal";
import { useI18n } from "@/context/i18n-provider";
import { useGetCommentByIdQuery } from "@/redux/features/resource-details-api";

/** Displays the selected movie comment. */
export function CommentDetailModal({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const query = useGetCommentByIdQuery(id, { refetchOnMountOrArgChange: true });
  const data = query.currentData;
  const title = t("common.details");

  if (!data) {
    return (
      <DetailModal isOpen title={title} onClose={onClose}>
        {query.isError ? (
          <p role="alert" className="text-destructive">{t("errors.requestFailed")}</p>
        ) : <p role="status">{t("common.loading")}</p>}
      </DetailModal>
    );
  }

  return (
    <RecordDetailModal
      data={{ author_name: data.author_name, movie_title: data.movie_title ?? data.movie_id, content: data.content, created_at: data.created_at, updated_at: data.updated_at }}
      fields={{ labels: { author_name: t("comments.author"), movie_title: t("comments.movie"), content: t("comments.content") } }}
      title={title}
      onClose={onClose}
      auditKeys={["created_at", "updated_at"]}
    />
  );
}
