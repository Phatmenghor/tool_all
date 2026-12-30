"use client";

/** Auth card component (site area). */
import type { ReactNode } from "react";
import { FadeIn } from "@/components/site/motion-primitives";
import { cn } from "@/lib/utils";

/** Props of AuthCard. */
export interface AuthCardProps {
  title: string;
  /** Large copy beside the card, shown from 1024px: a light first line, an accent second line and one sentence. */
  hero: { line1: string; line2: string; text: string };
  /** The two-column screens (register): 660px instead of 496px. */
  wide?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

/** The one stage of every auth screen: hero copy and a glass card with heading, content and footer link. */
export function AuthCard({ title, hero, wide = false, children, footer }: AuthCardProps) {
  return (
    <FadeIn className={cn("auth-stage", wide && "auth-stage-wide")}>
      <div className="auth-hero">
        <p className="auth-hero-title">
          <span className="block">{hero.line1}</span>
          <span className="auth-hero-accent block">{hero.line2}</span>
        </p>
        <p className="auth-hero-text">{hero.text}</p>
      </div>
      <div className="auth-card w-full">
        <h1 className="break-words text-[1.75rem] font-[650] leading-snug tracking-tight text-title sm:text-[1.875rem]">{title}</h1>
        <div className="auth-body">
          {children}
          {footer && <div className="auth-footer text-center text-[0.9375rem]">{footer}</div>}
        </div>
      </div>
    </FadeIn>
  );
}
