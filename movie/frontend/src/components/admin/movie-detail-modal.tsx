"use client";

import { RecordDetailModal } from "@/components/shared/common/row-detail";
import { DetailModal } from "@/components/shared/modal/detail-modal";
import { useI18n } from "@/context/i18n-provider";
import { movieClassifications } from "@/lib/localized-catalog";
import { useGetMovieByIdQuery } from "@/redux/features/resource-details-api";

/** Displays details for the selected movie. */
export function MovieDetailModal({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const query = useGetMovieByIdQuery(id, { refetchOnMountOrArgChange: true });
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
  const names = movieClassifications(data, locale);
  return (
    <RecordDetailModal
      title={title}
      onClose={onClose}
      data={{
        thumbnail_url: data.thumbnail_url,
        title: data.title,
        rating: data.rating,
        provider: data.provider,
        video_url: data.video_url,
        embed_url: data.embed_url,
        duration_seconds: data.duration_seconds,
        category: names.category,
        movie_type: names.movieType,
        group: names.group,
      }}
      fields={{
        labels: {
          thumbnail_url: t("media.thumbnail"),
          title: t("movies.fieldTitle"),
          rating: t("movies.rating"),
          provider: t("providers.provider"),
          video_url: t("player.url"),
          duration_seconds: t("movies.durationSeconds"),
          category: t("categories.entity"),
          movie_type: t("movieTypes.entity"),
          group: t("groups.entity"),
        },
      }}
    />
  );
}
