/* Windows remark for the admin tools listing: backend (Java) tests are banned on Windows work computers. */
"use client";

import { useSyncExternalStore } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";

type NavLike = { userAgentData?: { platform?: string }; platform?: string; userAgent?: string };

/** True when the page is opened on a Windows computer. Pure; pass a navigator-like object to test. */
export function isWindowsClient(nav?: NavLike | null): boolean {
  const n = nav === undefined ? (typeof navigator === "undefined" ? null : (navigator as NavLike)) : nav;
  if (!n) return false;
  const platform = n.userAgentData?.platform || n.platform || "";
  if (/^win/i.test(platform)) return true;
  return !platform && /\bWindows\b/i.test(n.userAgent ?? "");
}

const noSubscribe = () => () => {};

/** Server snapshot is false, so server and first client render agree. */
export function useIsWindowsClient(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => isWindowsClient(),
    () => false,
  );
}

/** Tools that run in the visitor's browser (or have no strategy) do not need the backend server. */
export function needsBackend(strategy?: string | null): boolean {
  return !!strategy && strategy !== "CLIENT_SIDE" && strategy !== "CLIENT" && strategy !== "FRONTEND";
}

/** Show the remark only on Windows, for backend tools whose automated status is not PASSED. */
export function showWindowsRemark(row: { strategy?: string | null; automatedStatus: string }, windows: boolean): boolean {
  return windows && needsBackend(row.strategy) && row.automatedStatus !== "PASSED";
}

export function WindowsTestingNotice({ windows }: { windows: boolean }) {
  const { t } = useOptionalI18n();
  if (!windows) return null;
  return (
    <div role="note" data-testid="windows-testing-notice" className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
      {t("admin.testing.windows.notice")}
    </div>
  );
}

export function WindowsRemark() {
  const { t } = useOptionalI18n();
  return (
    <span data-testid="windows-remark" className="mt-0.5 block text-xs text-muted-foreground">
      {t("admin.testing.windows.notTested")}
    </span>
  );
}
