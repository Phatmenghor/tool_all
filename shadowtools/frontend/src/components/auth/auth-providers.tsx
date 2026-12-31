/* Provider sign-in block under the email forms: "or" divider, Google, Telegram and one "coming soon" line. */
"use client";

import type { ReactNode } from "react";
import { AppButton } from "@/components/custom/app-button";
import { AUTH_BUTTON } from "@/components/auth/auth-styles";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { getGoogleClientId } from "@/config/env";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { UserAuthResponseModel } from "@/features/auth/store/models/response/auth-response";
import { cn } from "@/lib/utils";

/* Google's and Telegram's own brand colours: the marks must stay recognisable in both themes. */
function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function TelegramIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="11" fill="#fff" />
      <path
        fill="#229ED9"
        d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"
      />
    </svg>
  );
}

/**
 * A provider that is not integrated yet: inert (aria-disabled, no handler, no redirect, no request) but focusable,
 * so keyboard and screen reader users can find the "coming soon" line it points to.
 */
function PreviewButton({ icon, label, testId }: { icon: ReactNode; label: string; testId: string }) {
  return (
    <AppButton
      type="button"
      variant="outline"
      aria-disabled="true"
      aria-describedby="auth-providers-soon"
      data-testid={testId}
      className={cn(
        AUTH_BUTTON,
        "hover:border-border-strong cursor-not-allowed whitespace-normal py-2 text-[0.9375rem] hover:bg-card active:scale-100",
      )}
    >
      {icon}
      <span>{label}</span>
    </AppButton>
  );
}

/** Google is the real button when it is configured; otherwise it is a preview like Telegram. */
export function AuthProviders({ onGoogleSuccess }: { onGoogleSuccess: (result: UserAuthResponseModel) => void }) {
  const { t } = useOptionalI18n();
  const googleReady = Boolean(getGoogleClientId());
  return (
    <div className="auth-providers">
      <div className="flex items-center gap-3 text-[0.8125rem] text-muted-foreground" role="separator">
        <span className="h-px flex-1 bg-border" />
        {t("auth.or")}
        <span className="h-px flex-1 bg-border" />
      </div>
      {/* Side by side where the card is wide enough for both labels, else stacked; a row's cells are equal. */}
      <div className="auth-provider-list grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
        {googleReady ? (
          <div className="auth-button flex min-w-0 items-center [&>div]:w-full">
            <GoogleSignInButton hideDivider onSuccess={onGoogleSuccess} />
          </div>
        ) : (
          <PreviewButton icon={<GoogleIcon />} label={t("auth.continueWithGoogle")} testId="google-preview" />
        )}
        <PreviewButton icon={<TelegramIcon />} label={t("auth.continueWithTelegram")} testId="telegram-preview" />
      </div>
      <p id="auth-providers-soon" className="auth-note text-center text-[0.8125rem] text-muted-foreground">
        {t(googleReady ? "auth.telegramComingSoon" : "auth.comingSoon")}
      </p>
    </div>
  );
}
