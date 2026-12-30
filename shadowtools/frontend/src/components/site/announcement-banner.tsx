/** Announcement banner component (site area). */
"use client";

import { Megaphone } from "lucide-react";
import { useOptionalI18n } from "@/context/i18n-provider";

/** Site-wide announcement strip (renders nothing when empty). */
export function AnnouncementBanner({ message }: { message?: string | null }) {
  const { t } = useOptionalI18n();
  const text = message?.trim();
  if (!text) return null;
  return (
    <div
      role="region"
      aria-label={t("site.announcement")}
      className="border-b bg-primary/10 px-4 py-2 text-center text-sm text-foreground"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2">
        <Megaphone className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
        <span className="min-w-0 break-words">{text}</span>
      </div>
    </div>
  );
}
