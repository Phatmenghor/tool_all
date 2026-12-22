"use client";

/** Error state for the account routes. */
import { useEffect } from "react";
import { ErrorState } from "@/components/site/error-state";

export default function AccountError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.warn("Account route error:", error?.digest || error?.message);
  }, [error]);

  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  return <ErrorState variant={offline ? "offline" : "error"} area="account" compact digest={error?.digest} onRetry={reset} />;
}
