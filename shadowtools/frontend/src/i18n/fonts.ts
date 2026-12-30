/** Internationalisation: fonts. */
import localFont from "next/font/local";

// Inter and Geist Mono (SIL Open Font License), self-hosted so no font service is contacted.
export const latinSans = localFont({
  src: "../../public/fonts/Inter-latin.woff2",
  weight: "100 900",
  variable: "--font-latin",
  display: "swap",
  // no generic fallback here: it would render Khmer before Noto Sans Khmer gets a turn
  adjustFontFallback: "Arial",
});

export const codeMono = localFont({
  src: "../../public/fonts/GeistMono-latin.woff2",
  weight: "100 900",
  variable: "--font-mono",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

export const notoSansKhmer = localFont({
  src: "../../public/fonts/NotoSansKhmer-Variable.woff2",
  weight: "400 700",
  variable: "--font-khmer",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});
