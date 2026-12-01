// src/app/layout.tsx
import type { Metadata, Viewport } from "next";
import "../styles/globals.css";
import { ReactNode } from "react";
import NextTopLoader from "nextjs-toploader";
import { ClientProviders } from "@/context/client-provider";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { getLocale } from "@/i18n/server";
import { toHtmlLang } from "@/i18n";
import { notoSansKhmer, plusJakartaSans } from "@/i18n/fonts";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { template: `%s | ${SITE_NAME}`, default: `${SITE_NAME} - Free online PDF tools` },
  description: "Merge, split, compress, convert and protect PDFs online. Fast, private and free to start.",
  applicationName: SITE_NAME,
  openGraph: { type: "website", siteName: SITE_NAME, url: SITE_URL },
  twitter: { card: "summary_large_image" },
};

// Zooming is never disabled: pinch-zoom is an accessibility requirement.
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={toHtmlLang(locale)} className={`${plusJakartaSans.variable} ${notoSansKhmer.variable}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("shadowtools-theme")||"system";var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme:dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light";}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen bg-background font-sans antialiased text-foreground selection:bg-primary/20 overflow-x-hidden transition-colors duration-200">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground">
          Skip to content
        </a>
        {/* ONE global progress bar (nextjs-toploader, built on nprogress): shows on page changes only, never on button clicks */}
        <NextTopLoader color="hsl(var(--primary))" height={3} showSpinner={false} crawlSpeed={200} initialPosition={0.1} easing="cubic-bezier(0.22, 1, 0.36, 1)" speed={350} shadow="0 0 10px hsl(var(--primary) / 0.5)" zIndex={2000} />
        <ClientProviders initialLocale={locale}>
          {children}
        </ClientProviders>
      </body>
    </html>
  );
}
