"use client";

/* Honesty banners for UUID & ID tools: test standard IDs, local browser sequences, and probabilistic uniqueness. */
import { AppAlert } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { GROUP_OF } from "@/tools/client/uuid/groups";
import type { LayoutProps } from "../../lib/types";

const DETERMINISTIC_GENERATORS = new Set([
  "uuid-v3-generator",
  "uuid-v5-generator",
  "nil-uuid-generator",
  "max-uuid-generator",
  "name-based-uuid-generator",
  "hashids-encoder-decoder",
  "sqids-encoder-decoder",
]);

/** Renders a concise scope/honesty notice for standard barcodes, business sequences, and random ID generators. */
export function uuidInputNotice({ detail }: LayoutProps) {
  return <UuidNoticeBanner slug={detail.tool.slug} />;
}

function UuidNoticeBanner({ slug }: { slug: string }) {
  const { t } = useOptionalI18n();
  const group = GROUP_OF[slug];
  if (group === "barcode-and-standard-identifiers") {
    return (
      <div className="shrink-0 border-b border-border/60 px-3 py-2">
        <AppAlert look="soft">{t("uuidTools.notices.standardId")}</AppAlert>
      </div>
    );
  }
  if (group === "sequential-and-business-id-generators") {
    return (
      <div className="shrink-0 border-b border-border/60 px-3 py-2">
        <AppAlert look="soft">{t("uuidTools.notices.localSequence")}</AppAlert>
      </div>
    );
  }
  if (
    (group === "uuid-generators" || group === "distributed-id-generators" || group === "random-id-generators") &&
    !DETERMINISTIC_GENERATORS.has(slug)
  ) {
    return (
      <div className="shrink-0 border-b border-border/60 px-3 py-2">
        <AppAlert look="compact">{t("uuidTools.notices.randomUniqueness")}</AppAlert>
      </div>
    );
  }
  return null;
}
