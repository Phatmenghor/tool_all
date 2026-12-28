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
    // One line until opened: the full text took a third of a phone screen and pushed the inputs out of view.
    <div className="shrink-0 border-b border-border/60 px-3 py-2">
      <AppAlert look="compact" className="block space-y-1 font-normal leading-snug text-amber-700 dark:text-amber-400">
        <details className="group">
          <summary className="cursor-pointer truncate group-open:whitespace-normal">{t(`apiTools.notices.${keys[0]}`)}</summary>
          {keys.slice(1).map((k) => (
            <p key={k} className="pt-1">
              {t(`apiTools.notices.${k}`)}
            </p>
          ))}
        </details>
      </AppAlert>
    </div>
  );
}
