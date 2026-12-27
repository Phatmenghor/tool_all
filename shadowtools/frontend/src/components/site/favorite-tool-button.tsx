"use client";

/** Favorite tool button component (site area). */
import { useContext, useSyncExternalStore, type MouseEvent } from "react";
import { Heart } from "lucide-react";
import { usePathname } from "next/navigation";
import { ReactReduxContext } from "react-redux";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useRouter } from "@/hooks/use-router";
import { AppButton, AppIconButton } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { ROUTES } from "@/constants/app-routes/routes";
import { toggleFavoriteOptimistic } from "@/lib/favorites-sync";
import { cn } from "@/lib/utils";
import type { RootState } from "@/redux/store";
import type { ToolSummary } from "@/features/categories";
import { getToken } from "@/utils/local-storage/token";

/** Props of FavoriteToolButton. */
export interface FavoriteToolButtonProps {
  tool?: ToolSummary;
  toolId?: string;
  compact?: boolean;
  iconOnly?: boolean;
  className?: string;
}

const EMPTY_FAVORITES: ToolSummary[] = [];
const noopSubscribe = () => () => {};

function buildFallbackSummary(id: string, savedToolName: string, categoryName: string): ToolSummary {
  return {
    id,
    code: id,
    name: savedToolName,
    slug: id,
    categorySlug: "tools",
    categoryName,
    status: "READY",
    usable: true,
  };
}

/** Heart button that saves or removes a tool from the favorites. */
export function FavoriteToolButton({ tool, toolId, compact = false, iconOnly = false, className }: FavoriteToolButtonProps) {
  const reduxCtx = useContext(ReactReduxContext);
  const store = reduxCtx?.store;
  const targetId = tool?.id ?? toolId ?? "";
  const { t } = useOptionalI18n();
  const router = useRouter();
  const pathname = usePathname();

  const favorites = useSyncExternalStore(
    store ? store.subscribe : noopSubscribe,
    () => (store ? ((store.getState() as RootState).account?.favorites ?? EMPTY_FAVORITES) : EMPTY_FAVORITES),
    () => EMPTY_FAVORITES,
  );

  const saved = Boolean(targetId && favorites.some((t) => t.id === targetId));

  const handleToggle = (e: MouseEvent<HTMLButtonElement>) => {
    if (iconOnly) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!targetId) return;
    if (!getToken()) {
      router.push(`${ROUTES.AUTH.LOGIN}?next=${encodeURIComponent(pathname || ROUTES.PUBLIC.TOOLS)}`);
      return;
    }
    if (!store) return;

    const latestFavorites = (store.getState() as RootState).account?.favorites ?? EMPTY_FAVORITES;
    const summary = tool ?? buildFallbackSummary(targetId, t("site.savedTool"), t("nav.tools"));

    const { nextSaved } = toggleFavoriteOptimistic({
      dispatch: store.dispatch,
      favorites: latestFavorites,
      tool: summary,
      onError: (msg) => showToast.error(msg || t("nav.favUpdateFailed")),
    });
    showToast.success(nextSaved ? t("nav.savedToFavorites") : t("nav.removedFromFavorites"));
  };

  if (iconOnly) {
    return (
      <AppIconButton
        bare
        onClick={handleToggle}
        aria-pressed={saved}
        label={
          saved
            ? t("nav.removeNamedFromFavorites", { name: tool?.name ?? t("nav.thisTool") })
            : t("nav.saveNamedToFavorites", { name: tool?.name ?? t("nav.thisTool") })
        }
        title={saved ? t("nav.savedToFavorites") : t("nav.saveToFavorites")}
        className={cn(
          "relative z-10 flex h-[var(--control-sm)] w-[var(--control-sm)] shrink-0 items-center justify-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          saved
            ? "bg-rose-500/15 text-rose-500 hover:bg-rose-500/25"
            : "bg-muted/80 text-muted-foreground hover:bg-rose-500/15 hover:text-rose-500",
          className,
        )}
      >
        <Heart className={cn("h-4 w-4 transition-transform duration-150", saved && "scale-110 fill-current")} aria-hidden="true" />
      </AppIconButton>
    );
  }

  return (
    <AppButton
      variant={saved ? "soft" : "outline"}
      size="sm"
      onClick={handleToggle}
      aria-pressed={saved}
      title={saved ? t("nav.saved") : t("nav.saveTool")}
      aria-label={saved ? t("nav.saved") : t("nav.saveTool")}
      className={cn(
        "shrink-0",
        compact
          ? "h-[var(--control-md)] w-[var(--control-md)] gap-0 rounded-full px-0 sm:h-[var(--control-sm)] sm:w-auto sm:gap-2 sm:rounded-lg sm:px-3"
          : "gap-2",
        saved && "text-rose-600 dark:text-rose-400",
        className,
      )}
    >
      <Heart className={cn("h-4 w-4", saved && "fill-current")} aria-hidden="true" />
      <span className={compact ? "sr-only sm:not-sr-only" : undefined}>{saved ? t("nav.saved") : t("nav.saveTool")}</span>
    </AppButton>
  );
}
