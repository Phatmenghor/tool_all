"use client";

/* Honesty banners for UUID & ID tools: test standard IDs, local browser sequences, and probabilistic uniqueness. */
import { AlertTriangle, Info } from "lucide-react";
import { AppAlert } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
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

const RANDOM_NOTICE_SLUGS = new Set(["bulk-id-generator", "mongodb-objectid-generator"]);

type NoticeSpec = { key: string; tone: "warning" | "info" };

/** Returns the i18n notice key and semantic tone for a UUID tool, or null when no notice applies. */
export function uuidNoticeFor(slug: string): NoticeSpec | null {
  const group = GROUP_OF[slug];
  if (group === "barcode-and-standard-identifiers") {
    return { key: "uuidTools.notices.standardId", tone: "warning" };
  }
  if (group === "sequential-and-business-id-generators") {
    return { key: "uuidTools.notices.localSequence", tone: "warning" };
  }
  if (
    RANDOM_NOTICE_SLUGS.has(slug) ||
    ((group === "uuid-generators" || group === "distributed-id-generators" || group === "random-id-generators") &&
      !DETERMINISTIC_GENERATORS.has(slug))
  ) {
    return { key: "uuidTools.notices.randomUniqueness", tone: "info" };
  }
  return null;
}

/** Renders a concise scope/honesty notice for standard barcodes, business sequences, and random ID generators. */
export function uuidInputNotice({ detail }: LayoutProps) {
  return <UuidNoticeBanner slug={detail.tool.slug} />;
}

export interface UuidNoticeBannerProps {
  slug: string;
  /** When true, omits the outer border/padding wrapper so the banner sits cleanly inside a padded form pane. */
  inline?: boolean;
}

/** Semantic status banner (warning/info) paired with an icon and accessible note role. */
export function UuidNoticeBanner({ slug, inline = false }: UuidNoticeBannerProps) {
  const { t } = useOptionalI18n();
  const notice = uuidNoticeFor(slug);
  if (!notice) return null;

  const isWarning = notice.tone === "warning";
  const banner = (
    <AppAlert
      role="note"
      data-testid="uuid-notice"
      data-tone={notice.tone}
      className={cn(
        "items-start px-3 py-2 text-xs font-normal leading-relaxed text-foreground",
        isWarning ? "border-warning/30 bg-warning-50 [&>svg]:text-warning" : "border-info/30 bg-info-50 [&>svg]:text-info",
      )}
    >
      {isWarning ? (
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span className="min-w-0 break-words">{t(notice.key)}</span>
    </AppAlert>
  );

  if (inline) return banner;
  return <div className="shrink-0 border-b border-border/60 px-3 py-2">{banner}</div>;
}
