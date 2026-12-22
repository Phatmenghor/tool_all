"use client";

/** Error state for the root routes. */
import { useEffect } from "react";
import { ErrorState } from "@/components/site/error-state";

export default function SiteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.warn("Site route error:", error?.digest || error?.message);
  }, [error]);

  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  return <ErrorState variant={offline ? "offline" : "error"} digest={error?.digest} onRetry={reset} compact />;
}
