/* Floating "Back to top" button, shown after scrolling about one screen; it stays above the footer. */
"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { AppButton } from "@/components/custom/app-button";
import { useOptionalI18n } from "@/context/i18n-provider";

const SHOW_AFTER = 900;

export function BackToTop() {
  const { t } = useOptionalI18n();
  const [view, setView] = useState({ shown: false, lift: 0 });

  useEffect(() => {
    const update = () => {
      const footer = document.getElementById("site-footer");
      const shown = window.scrollY > SHOW_AFTER;
      const lift = shown && footer ? Math.max(0, Math.round(window.innerHeight - footer.getBoundingClientRect().top)) : 0;
      setView((prev) => (prev.shown === shown && prev.lift === lift ? prev : { shown, lift }));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  if (!view.shown) return null;
  const toTop = () => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "instant" : "smooth" });
  };
  return (
    <AppButton
      bare
      aria-label={t("category.backToTop")}
      title={t("category.backToTop")}
      onClick={toTop}
      style={{
        bottom: `calc(1rem + env(safe-area-inset-bottom, 0px) + ${view.lift}px)`,
        right: "calc(1rem + env(safe-area-inset-right, 0px))",
      }}
      className="fixed z-40 grid size-12 place-items-center rounded-full border border-border bg-card text-foreground shadow-lg hover:bg-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowUp className="size-5" aria-hidden="true" />
    </AppButton>
  );
}
