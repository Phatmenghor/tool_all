/* Root layout: html shell, fonts, providers and site-wide metadata. */
import type { Metadata, Viewport } from "next";
import "../styles/globals.css";
import { ReactNode, Suspense } from "react";
import { TopLoader } from "@/components/shared/common/top-loader";
import { ClientProviders } from "@/context/client-provider";
import { ScrollToTopOnRouteChange } from "@/components/shared/common/scroll-to-top-on-route-change";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { getLocale } from "@/i18n/server";
import { toHtmlLang, translator } from "@/i18n";
import { codeMono, latinSans, notoSansKhmer } from "@/i18n/fonts";

/** Site-wide metadata in the visitor's language. */
export async function generateMetadata(): Promise<Metadata> {
  const t = translator(await getLocale());
  return {
    metadataBase: new URL(SITE_URL),
    title: { template: `%s | ${SITE_NAME}`, default: t("meta.siteTitle", { site: SITE_NAME }) },
    description: t("meta.siteDescription"),
    applicationName: SITE_NAME,
    openGraph: { type: "website", siteName: SITE_NAME, url: SITE_URL },
    twitter: { card: "summary_large_image" },
  };
}

// Zooming is never disabled: pinch-zoom is an accessibility requirement.
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

/** Route component: root layout. */
export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  return (
    <html
      lang={toHtmlLang(locale)}
      className={`${latinSans.variable} ${codeMono.variable} ${notoSansKhmer.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("shadowtools-theme")||"system";var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme:dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light";if(!sessionStorage.getItem("st-intro")){sessionStorage.setItem("st-intro","1");document.documentElement.setAttribute("data-intro","");}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen overflow-x-hidden bg-background font-sans text-foreground antialiased transition-colors duration-200 selection:bg-primary/20">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
        >
          {translator(locale)("nav.skipToContent")}
        </a>
        <Suspense fallback={null}>
          <TopLoader />
        </Suspense>
        <ScrollToTopOnRouteChange />
        <ClientProviders initialLocale={locale}>{children}</ClientProviders>
      </body>
    </html>
  );
}
