"use client";

import { RecordDetailModal } from "@/components/shared/common/row-detail";
import { DetailModal } from "@/components/shared/modal/detail-modal";
import { useI18n } from "@/context/i18n-provider";
import { type Classification } from "@/features/shared/classification";

/** Displays classification details and audit dates. */
export function ClassificationDetailModal({
  query,
  onClose,
}: {
  query: {
    currentData?: Classification;
    isError: boolean;
  };
  onClose: () => void;
}) {
  const { t } = useI18n();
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
      data={data}
      fields={{
        labels: {
          name: t("classification.nameEn"),
          name_km: t("classification.nameKm"),
          sort_order: t("classification.sortOrder"),
        },
      }}
      title={title}
      onClose={onClose}
      auditKeys={["created_at", "updated_at"]}
    />
  );
}
