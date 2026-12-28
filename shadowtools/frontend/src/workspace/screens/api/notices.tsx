"use client";

/* Safety and scope banners shown beside API tool inputs: sending tools, local inspectors and secret-handling tools. */
import { AppAlert } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { API_UI } from "@/tools/client/api/ui-meta";
import type { LayoutProps } from "../../lib/types";

export function apiInputNotice({ detail }: LayoutProps) {
  return <ApiNoticeBanner slug={detail.tool.slug} />;
}

function ApiNoticeBanner({ slug }: { slug: string }) {
  const { t } = useOptionalI18n();
  const row = API_UI[slug];
  if (!row) return null;
  const keys: string[] = [];
  if (row[1] === "network") keys.push("network");
  if (row[1] === "inspector") keys.push("inspector");
  if (row[2] === 1) keys.push("sensitive");
  if (keys.length === 0) return null;
  return (
    // One compact banner: two tall boxes pushed the inputs out of view.
    <div className="shrink-0 border-b border-border/60 px-3 py-2">
      <AppAlert look="compact" className="block space-y-1 font-normal leading-snug text-amber-700 dark:text-amber-400">
        {keys.map((k) => (
          <p key={k}>{t(`apiTools.notices.${k}`)}</p>
        ))}
      </AppAlert>
    </div>
  );
}
