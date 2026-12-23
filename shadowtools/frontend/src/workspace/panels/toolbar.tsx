"use client";

/* The top-bar controls every layout shares: option summary, Options popover, Share, History. */
import { Check, History, Link2, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useOptionalI18n } from "@/context/i18n-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AppButton } from "@/components/custom";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { optionSummary } from "../lib/options";
import { isSensitiveTool } from "../lib/sensitive";
import type { LayoutProps } from "../lib/types";
import { OptionsPopover } from "../shell/options-popover";
import { workspaceActions, type WorkspaceState } from "../state/workspace-slice";

type Root = { workspace: WorkspaceState };

/** Options, remember and reset controls above the input. */
export function ToolbarControls({ detail, shape, session, runner, previewMode }: LayoutProps) {
  const { t, locale } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const remember = useAppSelector((s) => (s as unknown as Root).workspace.remember);
  const [shared, setShared] = useState(false);
  const sensitive = isSensitiveTool(detail.tool.slug, detail.tool.catalogSlug);
  const chips = optionSummary(shape.optionFields, session.values, locale, 3, t("studio.on"), t("studio.off"));

  const share = async () => {
    const built = session.buildShare();
    if (!built) return;
    try {
      await navigator.clipboard.writeText(built.url);
      setShared(true);
      window.setTimeout(() => setShared(false), 1800);
      toast.success(built.inputsDropped ? t("studio.shareTrimmed") : t("studio.shareCopied"));
    } catch {
      toast.error(t("studio.shareFailed"));
    }
  };

  return (
    <>
      {chips.length > 0 && (
        <p
          className="hidden min-w-0 truncate pr-1 text-xs text-muted-foreground lg:block"
          data-testid="options-summary"
          title={chips.join(" · ")}
        >
          {chips.join(" · ")}
        </p>
      )}
      {shape.optionFields.length > 0 && (
        <OptionsPopover
          fields={shape.optionFields}
          basicNames={shape.basicNames}
          values={session.values}
          onChange={session.setValues}
          onReset={session.resetOptions}
          changedCount={session.changedCount}
          disabled={runner.running && !shape.live}
          footer={
            !sensitive && !previewMode ? (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => dispatch(workspaceActions.setRemember(e.target.checked))}
                  className="h-3.5 w-3.5 accent-primary"
                  data-testid="remember-options"
                />
                {t("studio.remember")}
              </label>
            ) : null
          }
        />
      )}
      {!previewMode && !sensitive && (
        <AppButton
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void share()}
          title={t("studio.share")}
          data-testid="share-button"
          leftIcon={shared ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
        >
          <span className="sr-only xl:not-sr-only">{shared ? t("studio.shareCopiedShort") : t("studio.share")}</span>
        </AppButton>
      )}
      {!previewMode && !sensitive && (
        <HistoryMenu
          slug={detail.tool.slug}
          onRestore={(text) => session.setInputText(shape.inputs[0]?.id ?? "text", text)}
          canRestore={shape.inputs.length > 0}
        />
      )}
    </>
  );
}

function HistoryMenu({ slug, onRestore, canRestore }: { slug: string; onRestore: (text: string) => void; canRestore: boolean }) {
  const { t, locale } = useOptionalI18n();
  const formatDate = (at: number) =>
    new Date(at).toLocaleString(locale === "kh" ? "km-KH" : "en-US", { dateStyle: "medium", timeStyle: "short" });
  const dispatch = useAppDispatch();
  const all = useAppSelector((s) => (s as unknown as Root).workspace.history);
  const items = all.filter((h) => h.slug === slug);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <AppButton
          type="button"
          variant="ghost"
          size="sm"
          title={t("studio.history")}
          data-testid="history-button"
          leftIcon={<History className="h-3.5 w-3.5" />}
        >
          <span className="sr-only xl:not-sr-only">{t("studio.history")}</span>
        </AppButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 w-72 overflow-y-auto">
        <DropdownMenuLabel className="text-xs text-muted-foreground">{t("studio.history")}</DropdownMenuLabel>
        {items.length === 0 && (
          <p className="px-2 py-3 text-xs text-muted-foreground" data-testid="history-empty">
            {t("studio.historyEmpty")}
          </p>
        )}
        {items.map((h) => (
          <DropdownMenuItem
            key={h.id}
            disabled={!canRestore || h.input === undefined}
            onSelect={() => h.input !== undefined && onRestore(h.input)}
            className="flex-col items-start gap-0.5"
            data-testid="history-item"
          >
            <span className="w-full truncate font-mono text-xs">{h.preview || "…"}</span>
            <span className="text-[11px] text-muted-foreground">{formatDate(h.at)}</span>
          </DropdownMenuItem>
        ))}
        {items.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => dispatch(workspaceActions.clearHistory(slug))}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="mr-2 h-3.5 w-3.5" />
              {t("studio.clearHistory")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
