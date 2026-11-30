// src/app/layout.tsx
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "../styles/globals.css";
import { ReactNode } from "react";
import PageProgressBar from "@/components/shared/progressbar/global-n-progress";
import { ClientProviders } from "@/context/client-provider";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { getLocale } from "@/i18n/server";

const geistSans = localFont({ src: "../../public/fonts/GeistVF.woff", variable: "--font-geist-sans", weight: "100 900", display: "swap", fallback: ["system-ui", "arial"] });
const geistMono = localFont({ src: "../../public/fonts/GeistMonoVF.woff", variable: "--font-geist-mono", weight: "100 900", display: "swap", fallback: ["ui-monospace", "SFMono-Regular"] });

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
    <html lang={locale === "kh" ? "km" : "en"} className={`${geistSans.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("shadowtools-theme");var d=t?t==="dark":window.matchMedia("(prefers-color-scheme:dark)").matches;document.documentElement.classList.toggle("dark",d);}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen bg-background font-sans antialiased text-foreground selection:bg-primary/20 overflow-x-hidden transition-colors duration-200">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground">
          Skip to content
        </a>
        <ClientProviders>
          <PageProgressBar />
          {children}
        </ClientProviders>
      </body>
    </html>
  );
}
