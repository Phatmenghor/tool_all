"use client";

/* Shows each bounded YAML engine's supported scope and exclusions beside its input. */
import { AppButton, AppPopover, AppPopoverContent, AppPopoverTrigger } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { YAML_PROFILE_DOCS } from "@/tools/docs/yaml/profiles";
import type { LayoutProps } from "../../lib/types";

function YamlProfileNotice({ slug }: { slug: string }) {
  const { t, locale } = useOptionalI18n();
  const profile = YAML_PROFILE_DOCS[slug];
  if (!profile) return null;
  return (
    <div className="shrink-0 border-b border-border/60 px-3 py-2">
      <AppPopover>
        <AppPopoverTrigger asChild>
          <AppButton variant="outline" size="sm" data-testid="yaml-profile-button">
            {t("yamlTools.profile.title")}
          </AppButton>
        </AppPopoverTrigger>
        <AppPopoverContent align="start" className="max-h-[60dvh] w-[min(28rem,90vw)] space-y-3 overflow-auto text-sm">
          <div>
            <h3 className="font-medium">{t("yamlTools.profile.supports")}</h3>
            <p className="mt-1 text-muted-foreground">{locale === "kh" ? profile.supported.kh : profile.supported.en}</p>
          </div>
          <div>
            <h3 className="font-medium">{t("yamlTools.profile.excludes")}</h3>
            <p className="mt-1 text-muted-foreground">{locale === "kh" ? profile.unsupported.kh : profile.unsupported.en}</p>
          </div>
        </AppPopoverContent>
      </AppPopover>
    </div>
  );
}

export function yamlProfileNotice({ detail }: LayoutProps) {
  return <YamlProfileNotice slug={detail.tool.slug} />;
}
