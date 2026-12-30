/* The parts under and above an infinite list: the loading sentinel with its states, and the skip-to-footer link. */
"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { AppButton } from "@/components/custom/app-button";
import { ToolGridSkeleton } from "@/components/custom/app-skeleton";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useLatest } from "@/hooks/use-latest";

/** For card grids: cards outside the viewport skip layout and paint, so long lists stay cheap without virtualisation. */
export const LAZY_CARDS = "[&>*]:[content-visibility:auto] [&>*]:[contain-intrinsic-size:auto_12rem]";

const PREFETCH = "700px";
const SKIP_EVENT = "st:skip-to-footer";

const noSubscribe = () => () => {};

/** Visible only on keyboard focus. Loading pauses until the visitor scrolls back up, so the footer stays put. */
export function SkipToFooter() {
  const { t } = useOptionalI18n();
  return (
    <a
      href="#site-footer"
      onClick={(e) => {
        e.preventDefault();
        window.dispatchEvent(new Event(SKIP_EVENT));
        const footer = document.getElementById("site-footer");
        footer?.scrollIntoView();
        footer?.focus({ preventScroll: true });
      }}
      className="sr-only rounded-lg text-sm font-medium focus:not-sr-only focus:inline-flex focus:min-h-11 focus:items-center focus:border focus:border-border focus:bg-card focus:px-4"
    >
      {t("category.skipToFooter")}
    </a>
  );
}

export interface InfiniteFooterProps {
  /** Batches on screen. */
  pages: number;
  hasMore: boolean;
  loadingMore?: boolean;
  failed?: boolean;
  onLoadMore: () => void;
  onRetry?: () => void;
}

/** Asks for the next batch about 700px before the end; a button appears only without IntersectionObserver or on error. */
export function InfiniteFooter({ pages, hasMore, loadingMore = false, failed = false, onLoadMore, onRetry }: InfiniteFooterProps) {
  const { t } = useOptionalI18n();
  const supported = useSyncExternalStore(
    noSubscribe,
    () => typeof IntersectionObserver !== "undefined",
    () => true,
  );
  const sentinel = useRef<HTMLDivElement>(null);
  const skipped = useRef(false);
  const load = useLatest(onLoadMore);

  useEffect(() => {
    const onSkip = () => {
      skipped.current = true;
    };
    window.addEventListener(SKIP_EVENT, onSkip);
    return () => window.removeEventListener(SKIP_EVENT, onSkip);
  }, []);

  // re-created after every batch, so a sentinel that is still in range asks again
  useEffect(() => {
    if (!supported || !hasMore || failed || loadingMore || !sentinel.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) skipped.current = false;
        else if (!skipped.current) load.current();
      },
      { rootMargin: `${PREFETCH} 0px` },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [supported, hasMore, failed, loadingMore, pages, load]);

  return (
    <div className="space-y-4">
      {loadingMore && <ToolGridSkeleton count={3} />}
      <div ref={sentinel} aria-hidden="true" className="h-px" />
      {failed && (
        <div role="alert" className="flex flex-col items-center gap-2 text-center">
          <p className="text-sm text-muted-foreground">{t("category.loadMoreFailed")}</p>
          <AppButton type="button" variant="outline" onClick={onRetry}>
            {t("site.retry")}
          </AppButton>
        </div>
      )}
      {!supported && hasMore && !failed && !loadingMore && (
        <div className="flex justify-center">
          <AppButton type="button" variant="outline" onClick={onLoadMore}>
            {t("category.loadMore")}
          </AppButton>
        </div>
      )}
      {!hasMore && pages > 1 && <p className="text-center text-sm text-muted-foreground">{t("category.endOfResults")}</p>}
      <p className="sr-only" aria-live="polite">
        {loadingMore ? t("category.loadingMore") : ""}
      </p>
    </div>
  );
}
