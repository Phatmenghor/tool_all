/* Unified error / status page component backed by AppStatusPage. */
"use client";

import { AppStatusPage, type AppStatusPageProps } from "@/components/custom/app-status-page";

export type ErrorStateProps = AppStatusPageProps;

/** Friendly full-page status screen for 404, 500, maintenance, 403, 401, offline, and rate limit states. */
export function ErrorState(props: ErrorStateProps) {
  return <AppStatusPage {...props} />;
}
