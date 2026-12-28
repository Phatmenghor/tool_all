"use client";

/* Registers workspace screens and honesty/privacy notices for all 389 Color Tools.
 * Imported after calc-units-color-qr so the 5 legacy color slugs use the upgraded screen. */
import { useOptionalI18n } from "@/context/i18n-provider";
import { COLOR_TOOLS } from "@/tools/client/color";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import type { LayoutProps, ToolScreen } from "../../lib/types";
import { registerCategoryScreen, registerToolScreen } from "../../registry";
import { ColorOutput } from "./output";

function ColorInputNotice({ detail }: LayoutProps) {
  const { t } = useOptionalI18n();
  const spec = COLOR_TOOLS[detail.tool.slug];
  if (!spec) return null;
  const hasFiles = Boolean(spec.files);
  const status = spec.status;
  if (!hasFiles && !status) return null;

  return (
    <div className="space-y-1.5 text-xs">
      {status === "approximate" ? (
        <div className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-warning">
          {t("colorTools.notices.approximate", { note: spec.statusNote ?? "" })}
        </div>
      ) : null}
      {status === "experimental" ? (
        <div className="rounded-md border border-info/40 bg-info/10 px-3 py-2 text-info">
          {t("colorTools.notices.experimental", { note: spec.statusNote ?? "" })}
        </div>
      ) : null}
      {hasFiles ? (
        <div className="rounded-md border border-success/40 bg-success/10 px-3 py-2 text-success">
          {t("colorTools.notices.privacy")}
        </div>
      ) : null}
    </div>
  );
}

const colorScreen: ToolScreen = {
  layout: "form-result",
  live: false,
  formFields: "all",
  panels: {
    inputNotice: (p) => <ColorInputNotice {...p} />,
    output: (p) => <ColorOutput {...p} />,
  },
};

registerCategoryScreen("color-tools", colorScreen);

for (const slug of CLIENT_CATEGORY_SLUGS["color-tools"]) {
  registerToolScreen(slug, colorScreen);
}
