"use client";

/* Synthetic-data banners: personal, banking and healthcare generators say clearly that nothing is real, and every seeded tool explains reproducibility. */
import { AppAlert } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { GROUP_OF } from "@/tools/client/datagen/groups";
import type { LayoutProps } from "../../lib/types";

const STRONG = new Set(["banking-and-financial-test-data-generators", "healthcare-test-data-generators", "personal-data-generators"]);

export function dgInputNotice({ detail }: LayoutProps) {
  return <DgNoticeBanner slug={detail.tool.slug} />;
}

function DgNoticeBanner({ slug }: { slug: string }) {
  const { t } = useOptionalI18n();
  const group = GROUP_OF[slug];
  if (!STRONG.has(group)) return null;
  return (
    <div className="shrink-0 border-b border-border/60 px-3 py-2">
      <AppAlert look="soft">{t("dataGen.notices.synthetic")}</AppAlert>
    </div>
  );
}
