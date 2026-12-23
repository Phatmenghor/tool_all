/* Drop-in replacement for next/navigation's useRouter: router.push / replace / back to ANOTHER page show the global
 * progress bar (nextjs-toploader + nprogress). Same-page changes (pagination, filters) do not. */
"use client";

import { useMemo } from "react";
import { useRouter as useNextRouter } from "next/navigation";
import { finishProgress, isDifferentPage, startProgress } from "@/lib/progress";

export function useRouter() {
  const router = useNextRouter();
  return useMemo(
    () => ({
      ...router,
      push: (href: string, options?: Parameters<typeof router.push>[1]) => {
        if (isDifferentPage(href)) startProgress();
        router.push(href, options);
      },
      replace: (href: string, options?: Parameters<typeof router.replace>[1]) => {
        if (isDifferentPage(href)) startProgress();
        router.replace(href, options);
      },
      back: () => {
        const before = window.location.pathname;
        startProgress();
        router.back();
        // going back inside the same page (e.g. a pagination step) is not a page change: stop the bar again
        setTimeout(() => window.location.pathname === before && finishProgress(), 700);
      },
    }),
    [router],
  );
}
