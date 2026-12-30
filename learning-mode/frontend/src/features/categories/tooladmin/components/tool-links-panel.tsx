/* Admin: extra nodes a tool is linked into (shown there without duplicating the tool). Add and remove take effect at once. */
"use client";

import { useState } from "react";
import { Link2, X } from "lucide-react";
import { FieldShell } from "@/components/admin/entity-fields";
import { AppBadge } from "@/components/custom/app-badge";
import { AppButton } from "@/components/custom/app-button";
import { AppCombobox } from "@/components/custom/app-combobox";
import { AppIconButton } from "@/components/custom/app-icon-button";
import { showToast } from "@/components/shared/common/show-toast";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";
import { linkTool, unlinkTool } from "@/features/categories/admin/services/categories-admin.service";
import type { CategoryNode, CategorySummary } from "@/features/categories";

export interface ToolLinksPanelProps {
  toolId: string;
  /** The tool's primary subcategory id (cannot be linked again). */
  primaryId: string;
  tree: readonly CategoryNode[];
  links: readonly CategorySummary[];
  onChanged: (links: CategorySummary[]) => void;
}

/** Every node of the tree as "A / B / C" labels, for the link picker. */
function allNodes(tree: readonly CategoryNode[], trail: string[] = []): { value: string; label: string }[] {
  return tree.flatMap((n) => {
    const label = [...trail, n.name].join(" / ");
    return [{ value: n.id, label }, ...allNodes(n.children, [...trail, n.name])];
  });
}

/** Lists the links of a tool and lets the admin add or remove one. */
export function ToolLinksPanel({ toolId, primaryId, tree, links, onChanged }: ToolLinksPanelProps) {
  const { t } = useOptionalI18n();
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const taken = new Set([primaryId, ...links.map((l) => l.id)]);
  const options = allNodes(tree).filter((o) => !taken.has(o.value));

  const run = async (action: () => Promise<{ links: CategorySummary[] }>, ok: string) => {
    setBusy(true);
    try {
      onChanged((await action()).links);
      showToast.success(ok);
      setPick("");
    } catch (e) {
      showToast.error(getErrorMessage(e, t("admin.toolStudio.links.failed")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 md:col-span-2" data-testid="tool-links">
      <FieldShell
        label={t("admin.toolStudio.links.title")}
        hint={<p className="text-xs text-muted-foreground">{t("admin.toolStudio.links.hint")}</p>}
      >
        <div className="flex flex-wrap items-center gap-2">
          {links.length === 0 && <span className="text-sm text-muted-foreground">{t("admin.toolStudio.links.none")}</span>}
          {links.map((l) => (
            <AppBadge key={l.id} variant="outline" className="gap-1 py-1 pl-2.5 pr-1 text-xs">
              <Link2 className="h-3 w-3" aria-hidden="true" />
              {l.path.split("/").join(" / ")}
              <AppIconButton
                label={t("admin.toolStudio.links.remove", { name: l.name })}
                disabled={busy}
                onClick={() => void run(() => unlinkTool(toolId, l.id), t("admin.toolStudio.links.removed"))}
                className="h-5 w-5"
              >
                <X className="h-3 w-3" />
              </AppIconButton>
            </AppBadge>
          ))}
        </div>
      </FieldShell>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <AppCombobox
            options={options}
            value={pick}
            onValueChange={setPick}
            placeholder={t("admin.toolStudio.links.pick")}
            searchPlaceholder={t("category.searchCategories")}
            emptyText={t("category.noCategoryFound")}
            clearLabel={t("category.clearSearch")}
          />
        </div>
        <AppButton
          variant="outline"
          disabled={!pick || busy}
          loading={busy}
          onClick={() => void run(() => linkTool(toolId, pick), t("admin.toolStudio.links.added"))}
        >
          {t("admin.toolStudio.links.add")}
        </AppButton>
      </div>
    </div>
  );
}
