"use client";

/** React context: client provider. */
import store from "@/redux/store";
import { ReactNode } from "react";
import { Provider } from "react-redux";
import { Toaster } from "sonner";
import { AuthBootstrap } from "@/components/shared/common/auth-bootstrap";
import { OfflineBanner } from "@/components/site/offline-banner";
import { ThemeProvider, useTheme } from "@/context/theme-provider";
import { I18nProvider, useOptionalI18n } from "@/context/i18n-provider";
import { DEFAULT_LOCALE, type Locale } from "@/i18n";

interface ClientProvidersProps {
  children: ReactNode;
  initialLocale?: Locale;
}

/** The one toast host. Its look lives under `.app-toaster` in globals.css. */
function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  const { t } = useOptionalI18n();
  return (
    <Toaster
      className="app-toaster"
      theme={resolvedTheme}
      position="top-right"
      duration={4000}
      closeButton
      offset={{ top: "calc(var(--header-height) + 0.75rem)", right: "1rem" }}
      mobileOffset={{ top: "0.75rem" }}
      toastOptions={{ className: "toast-compact", closeButtonAriaLabel: t("common.closeNotification") }}
    />
  );
}

export function ClientProviders({ children, initialLocale = DEFAULT_LOCALE }: ClientProvidersProps) {
  return (
    <Provider store={store}>
      <ThemeProvider>
        <I18nProvider initialLocale={initialLocale}>
          <AuthBootstrap />
          <OfflineBanner />
          {children}
          <ThemedToaster />
        </I18nProvider>
      </ThemeProvider>
    </Provider>
  );
}
