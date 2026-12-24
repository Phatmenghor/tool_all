"use client";

/* Keeps each bounded XML engine's support details beside its input. */
import { AppButton, AppPopover, AppPopoverContent, AppPopoverTrigger } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { XML_PROFILE_DOCS } from "@/tools/docs/xml/profiles";
import type { LayoutProps } from "../../lib/types";

function XmlProfileNotice({ slug }: { slug: string }) {
  const { t, locale } = useOptionalI18n();
  const profile = XML_PROFILE_DOCS[slug];
  if (!profile) return null;
  return (
    <div className="shrink-0 border-b border-border/60 px-3 py-2">
      <AppPopover>
        <AppPopoverTrigger asChild>
          <AppButton variant="outline" size="sm">
            {t("xmlTools.profile.title")}
          </AppButton>
        </AppPopoverTrigger>
        <AppPopoverContent align="start" className="max-h-[60dvh] w-[min(28rem,90vw)] space-y-3 overflow-auto text-sm">
          <div>
            <h3 className="font-medium">{t("xmlTools.profile.supports")}</h3>
            <p className="mt-1 text-muted-foreground">{locale === "kh" ? profile.supported.kh : profile.supported.en}</p>
          </div>
          <div>
            <h3 className="font-medium">{t("xmlTools.profile.excludes")}</h3>
            <p className="mt-1 text-muted-foreground">{locale === "kh" ? profile.unsupported.kh : profile.unsupported.en}</p>
          </div>
        </AppPopoverContent>
      </AppPopover>
    </div>
  );
}

export function xmlProfileNotice({ detail }: LayoutProps) {
  return <XmlProfileNotice slug={detail.tool.slug} />;
}
