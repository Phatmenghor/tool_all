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
    <div className="shrink-0 space-y-2 border-b border-border/60 px-3 py-2">
      {keys.map((k) => (
        <AppAlert key={k} look={k === "sensitive" ? "compact" : "soft"}>
          {t(`apiTools.notices.${k}`)}
        </AppAlert>
      ))}
    </div>
  );
}
