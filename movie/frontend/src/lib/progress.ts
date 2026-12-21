/* Programmatic navigation shares the NProgress instance configured by the root loader. */
import NProgress from "nprogress";

let expiry: number | undefined;

export function startProgress() {
  if (typeof window === "undefined") return;
  window.clearTimeout(expiry);
  NProgress.start();
  expiry = window.setTimeout(finishProgress, 20000);
}

export function finishProgress() {
  if (typeof window === "undefined") return;
  window.clearTimeout(expiry);
  expiry = undefined;
  NProgress.done();
}

/** Ignore external links and in-page anchors. */
export function isRouteChange(href: string | URL): boolean {
  if (typeof window === "undefined") return false;
  try {
    const url = new URL(href.toString(), window.location.href);
    return (
      url.origin === window.location.origin &&
      (url.pathname !== window.location.pathname ||
        url.search !== window.location.search)
    );
  } catch {
    return false;
  }
}
