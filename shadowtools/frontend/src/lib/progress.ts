/* Programmatic navigation (router.push / replace / back) drives the SAME nprogress bar that nextjs-toploader renders.
 * The bar is for real page changes only: a different pathname. Pagination, filters and tabs only change the query string
 * or run on buttons, so they never show it. */
import NProgress from "nprogress";
import { saveBlobAs } from "@/lib/download";
import { runtimeT } from "@/i18n/runtime";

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

export function clampPercent(n: number, min = 1, max = 100): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export interface SmoothProgressController {
  set: (realPct: number) => void;
  finish: () => void;
  stop: () => void;
}

/**
 * Starts at `start` (default 1%) immediately, gently advances toward `ceiling` (default 92%),
 * honors any higher real milestone via `set()`, and snaps cleanly to 100% on `finish()`.
 */
export function createSmoothProgress(
  onUpdate: (pct: number) => void,
  opts?: { start?: number; ceiling?: number; intervalMs?: number },
): SmoothProgressController {
  const start = clampPercent(opts?.start ?? 1, 1, 99);
  const ceiling = clampPercent(opts?.ceiling ?? 92, start, 99);
  const intervalMs = opts?.intervalMs ?? 160;

  let current = start;
  let stopped = false;
  onUpdate(current);

  const timer =
    typeof window !== "undefined"
      ? window.setInterval(() => {
          if (stopped || current >= ceiling) return;
          const remaining = ceiling - current;
          const step = Math.min(4, Math.max(1, Math.round(remaining * 0.055)));
          current = Math.min(ceiling, current + step);
          onUpdate(current);
        }, intervalMs)
      : null;

  const stop = () => {
    stopped = true;
    if (timer !== null && typeof window !== "undefined") {
      window.clearInterval(timer);
    }
  };

  return {
    set(realPct: number) {
      if (stopped) return;
      const next = clampPercent(realPct, 1, 100);
      if (next > current) {
        current = next;
        onUpdate(current);
      }
    },
    finish() {
      stop();
      onUpdate(100);
    },
    stop,
  };
}

/**
 * Downloads `url` as a Blob via XHR while reporting 1%-100% progress (smooth ticks when Content-Length is omitted),
 * then saves it with the shared `saveBlobAs`. Always settles: success, HTTP error, network error, abort or timeout.
 */
export function downloadUrlWithProgress(
  url: string,
  filename: string,
  onProgress: (pct: number) => void,
  authToken?: string | null,
  timeoutMs = 120_000,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const smooth = createSmoothProgress(onProgress, { start: 1, ceiling: 90, intervalMs: 90 });
    const fail = (message: string) => {
      smooth.stop();
      reject(new Error(message));
    };
    const xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.responseType = "blob";
    xhr.timeout = timeoutMs;
    if (authToken) xhr.setRequestHeader("Authorization", `Bearer ${authToken}`);

    xhr.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) smooth.set(clampPercent(Math.round((e.loaded / e.total) * 100), 1, 99));
    };
    xhr.onload = () => {
      const blob = xhr.response as Blob | null;
      if (xhr.status < 200 || xhr.status >= 300) return fail(runtimeT("engineErrors.lib.downloadFailed", { status: xhr.status }));
      if (!blob || typeof blob.size !== "number" || blob.size === 0) return fail(runtimeT("engineErrors.lib.theDownloadedFileWasEmpty"));
      try {
        saveBlobAs(blob, filename);
        smooth.finish();
        resolve();
      } catch (err) {
        fail(err instanceof Error ? err.message : runtimeT("engineErrors.lib.couldNotSaveTheFile"));
      }
    };
    xhr.onerror = () => fail(runtimeT("engineErrors.lib.networkErrorWhileDownloadingFile"));
    xhr.onabort = () => fail(runtimeT("engineErrors.lib.theDownloadWasCancelled"));
    xhr.ontimeout = () => fail(runtimeT("engineErrors.lib.theDownloadTookTooLong"));
    xhr.send();
  });
}
