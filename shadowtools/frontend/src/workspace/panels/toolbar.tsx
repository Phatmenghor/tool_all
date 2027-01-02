"use client";

/* The top-bar controls every layout shares: option summary, Options popover, Share, History. On a tool page Share and History sit in the
 * "more actions" menu of the page header; without that header (admin preview, Focus mode) they stay in the top bar. */
import { Check, Ellipsis, History, Link2, Trash2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { useOptionalI18n } from "@/context/i18n-provider";
import {
  AppCheckboxField,
  AppIconButton,
  AppDropdownMenu as DropdownMenu,
  AppDropdownMenuContent as DropdownMenuContent,
  AppDropdownMenuItem as DropdownMenuItem,
  AppDropdownMenuLabel as DropdownMenuLabel,
  AppDropdownMenuSeparator as DropdownMenuSeparator,
  AppDropdownMenuTrigger as DropdownMenuTrigger,
} from "@/components/custom";
import { TOOL_HEADER_ACTIONS_ID } from "@/components/site/tool-header";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { optionSummary } from "../lib/options";
import { isSensitiveTool } from "../lib/sensitive";
import type { LayoutProps } from "../lib/types";
import { OptionsPopover } from "../shell/options-popover";
import { useToolLayout } from "../state/hooks";
import { workspaceActions, type WorkspaceState } from "../state/workspace-slice";

type Root = { workspace: WorkspaceState };

const noSubscribe = () => () => {};
const headerSlot = () => document.getElementById(TOOL_HEADER_ACTIONS_ID);
const noSlot = () => null;

/** "Remember my options", offered on public tool pages only and never for sensitive tools. */
export function RememberOptions({ detail, previewMode }: Pick<LayoutProps, "detail" | "previewMode">) {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const remember = useAppSelector((s) => (s as unknown as Root).workspace.remember);
  const { slug, categorySlug, subcategorySlug } = detail.tool;
  if (previewMode || isSensitiveTool(slug, categorySlug, subcategorySlug)) return null;
  return (
    <AppCheckboxField
      inline
      label={t("studio.remember")}
      checked={remember}
      onChange={(on) => dispatch(workspaceActions.setRemember(on))}
      data-testid="remember-options"
    />
  );
}

/** Options, remember and reset controls above the input. `optionsBeside`: the options have their own column instead. */
export function ToolbarControls({ detail, shape, session, runner, previewMode, optionsBeside }: LayoutProps & { optionsBeside?: boolean }) {
  const { t, locale } = useOptionalI18n();
  const [shared, setShared] = useState(false);
  const sensitive = isSensitiveTool(detail.tool.slug, detail.tool.categorySlug, detail.tool.subcategorySlug);
  const chips = optionSummary(shape.optionFields, session.values, locale, 3, t("studio.on"), t("studio.off"));
  const [{ focus }] = useToolLayout(detail.tool.slug);
  const slot = useSyncExternalStore(noSubscribe, headerSlot, noSlot);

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

  const history: HistoryProps = {
    slug: detail.tool.slug,
    onRestore: (text) => session.setInputText(shape.inputs[0]?.id ?? "text", text),
    canRestore: shape.inputs.length > 0,
  };

  return (
    <>
      {!optionsBeside && shape.optionFields.length > 0 && (
        <OptionsPopover
          fields={shape.optionFields}
          summary={chips.join(" · ")}
          basicNames={shape.basicNames}
          values={session.values}
          onChange={session.setValues}
          onReset={session.resetOptions}
          changedCount={session.changedCount}
          disabled={runner.running && !shape.live}
          footer={<RememberOptions detail={detail} previewMode={previewMode} />}
        />
      )}
      {!previewMode &&
        !sensitive &&
        (slot && !focus ? (
          createPortal(
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <AppIconButton label={t("studio.moreActions")} className="h-11 w-11 rounded-full" data-testid="tool-more-button">
                  <Ellipsis aria-hidden="true" />
                </AppIconButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-80 w-72 overflow-y-auto">
                <DropdownMenuItem onSelect={() => void share()} data-testid="share-button">
                  <Link2 className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                  {t("studio.share")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <HistoryItems {...history} />
              </DropdownMenuContent>
            </DropdownMenu>,
            slot,
          )
        ) : (
          <>
            <AppIconButton
              label={shared ? t("studio.shareCopiedShort") : t("studio.share")}
              className="h-[var(--control-sm)] w-[var(--control-sm)]"
              onClick={() => void share()}
              data-testid="share-button"
            >
              {shared ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
            </AppIconButton>
            <HistoryMenu {...history} />
          </>
        ))}
    </>
  );
}

interface HistoryProps {
  slug: string;
  onRestore: (text: string) => void;
  canRestore: boolean;
}

function HistoryMenu(props: HistoryProps) {
  const { t } = useOptionalI18n();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <AppIconButton label={t("studio.history")} className="h-[var(--control-sm)] w-[var(--control-sm)]" data-testid="history-button">
          <History aria-hidden="true" />
        </AppIconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 w-72 overflow-y-auto">
        <HistoryItems {...props} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Recent runs of this tool, as menu items. */
function HistoryItems({ slug, onRestore, canRestore }: HistoryProps) {
  const { t, locale } = useOptionalI18n();
  const formatDate = (at: number) =>
    new Date(at).toLocaleString(locale === "kh" ? "km-KH" : "en-US", { dateStyle: "medium", timeStyle: "short" });
  const dispatch = useAppDispatch();
  const all = useAppSelector((s) => (s as unknown as Root).workspace.history);
  const items = all.filter((h) => h.slug === slug);
  return (
    <>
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
          <span className="text-xs text-muted-foreground">{formatDate(h.at)}</span>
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
    </>
  );
}
