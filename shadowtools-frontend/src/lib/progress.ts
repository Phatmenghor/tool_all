/* Programmatic navigation (router.push / replace / back) drives the SAME nprogress bar that nextjs-toploader renders.
 * The bar is for real page changes only: a different pathname. Pagination, filters and tabs only change the query string
 * or run on buttons, so they never show it. */
import NProgress from "nprogress";

export function startProgress() {
  if (typeof window === "undefined") return;
  NProgress.start();
}

export function finishProgress() {
  if (typeof window === "undefined") return;
  NProgress.done();
}

/** True only when `href` is a different PAGE (pathname) than the current one; query-string changes do not count. */
export function isDifferentPage(href: string | URL): boolean {
  if (typeof window === "undefined") return false;
  try {
    const url = new URL(href.toString(), window.location.href);
    return url.origin === window.location.origin && url.pathname !== window.location.pathname;
  } catch {
    return false;
  }
}
