"use client";

/** Google sign in button component (auth area). */
import { getGoogleClientId } from "@/config/env";
import { useEffect, useRef, useState } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { loadGoogleIdentity, type GoogleCredentialResponse } from "@/lib/google-identity";
import { showToast } from "@/components/shared/common/show-toast";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { googleLoginService } from "@/features/auth/store/thunks/auth-thunks";
import type { UserAuthResponseModel } from "@/features/auth/store/models/response/auth-response";
import { getErrorMessage } from "@/lib/errors";
import { AppButton } from "@/components/custom/app-button";
import { useLatest } from "@/hooks/use-latest";

/** "or" divider + the official Google button. Renders nothing when NEXT_PUBLIC_GOOGLE_CLIENT_ID is not set. */
export function GoogleSignInButton({
  onSuccess,
  hideDivider = false,
}: {
  onSuccess: (result: UserAuthResponseModel) => void;
  /** Set when the screen stacks it with the other providers and draws its own divider. */
  hideDivider?: boolean;
}) {
  const clientId = getGoogleClientId();
  const { t } = useOptionalI18n();
  const { dispatch } = useAuthState();
  const [failed, setFailed] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  // always call the latest handlers without re-initialising Google on every render
  const handlers = useLatest({ onSuccess, dispatch, t });

  useEffect(() => {
    if (!clientId || failed) return;
    let cancelled = false;
    loadGoogleIdentity()
      .then(() => {
        const api = window.google?.accounts.id;
        if (cancelled || !api || !holder.current) return;
        api.initialize({
          client_id: clientId,
          cancel_on_tap_outside: true,
          callback: async (response: GoogleCredentialResponse) => {
            const h = handlers.current;
            try {
              const result = await h.dispatch(googleLoginService(response.credential)).unwrap();
              h.onSuccess(result);
            } catch (error) {
              showToast.error(getErrorMessage(error, h.t("auth.googleFailed")));
            }
          },
        });
        const width = Math.max(200, Math.min(400, holder.current.offsetWidth || 320));
        api.renderButton(holder.current, {
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          width,
          logo_alignment: "center",
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [clientId, handlers, failed]);

  if (!clientId) return null;
  return (
    <div className={hideDivider ? undefined : "mt-5 space-y-4"} data-testid="google-sign-in">
      {!hideDivider && (
        <div className="flex items-center gap-3 text-xs uppercase text-muted-foreground" role="separator">
          <span className="h-px flex-1 bg-border" />
          {t("auth.or")}
          <span className="h-px flex-1 bg-border" />
        </div>
      )}
      {failed ? (
        <div className="space-y-2 text-center text-sm">
          <p role="alert" className="text-destructive">
            {t("errors.googleLoad")}
          </p>
          <AppButton type="button" variant="outline" onClick={() => setFailed(false)}>
            {t("common.retry")}
          </AppButton>
        </div>
      ) : (
        <div ref={holder} className="flex min-h-10 w-full justify-center" aria-label={t("auth.continueWithGoogle")} />
      )}
    </div>
  );
}
