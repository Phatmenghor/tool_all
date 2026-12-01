"use client";

import { ErrorState } from "@/components/site/error-state";
import { useI18n } from "@/context/i18n-provider";

export default function NotFound() {
  const { t } = useI18n();
  return <ErrorState title="404" description={t("errors.notFound")} />;
}
