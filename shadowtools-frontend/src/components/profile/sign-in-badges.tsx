"use client";

import { Check } from "lucide-react";
import { useOptionalI18n } from "@/context/i18n-provider";

export type AuthProvider = "LOCAL" | "GOOGLE" | "BOTH";
export interface AuthInfo { authProvider?: AuthProvider; emailVerified?: boolean; hasPassword?: boolean; googleLinked?: boolean }

const TONE = {
  google: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  email: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
  both: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  ok: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  warn: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  muted: "bg-muted text-muted-foreground",
};

export function Pill({ tone, children, testId }: { tone: keyof typeof TONE; children: React.ReactNode; testId?: string }) {
  return <span data-testid={testId} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE[tone]}`}>{children}</span>;
}

/** Sign-in method pill: Google / Email / Google + Email (older rows without authProvider count as Email). */
export function SignInPill({ user }: { user: AuthInfo }) {
  const { t } = useOptionalI18n();
  const p = user.authProvider ?? "LOCAL";
  if (p === "GOOGLE") return <Pill tone="google" testId="signin-google">{t("signIn.google")}</Pill>;
  if (p === "BOTH") return <Pill tone="both" testId="signin-both">{t("signIn.both")}</Pill>;
  return <Pill tone="email" testId="signin-email">{t("signIn.email")}</Pill>;
}

/** Subtle verified checkmark next to an email. */
export function VerifiedMark({ verified }: { verified?: boolean }) {
  const { t } = useOptionalI18n();
  if (!verified) return null;
  return <span data-testid="email-verified-mark" title={t("signIn.verified")} aria-label={t("signIn.verified")} className="inline-flex text-emerald-500"><Check className="h-3.5 w-3.5" /></span>;
}

export function useSignInRows(user: AuthInfo) {
  const { t } = useOptionalI18n();
  const p = user.authProvider ?? "LOCAL";
  const method = p === "GOOGLE" ? t("signIn.google") : p === "BOTH" ? t("signIn.methodBoth") : t("signIn.methodPassword");
  const linked = user.googleLinked ?? p !== "LOCAL";
  const hasPassword = user.hasPassword ?? p !== "GOOGLE";
  return { t, method, linked, hasPassword, verified: !!user.emailVerified };
}
