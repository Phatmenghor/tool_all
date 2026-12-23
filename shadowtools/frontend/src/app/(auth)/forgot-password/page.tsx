/* Route file: forgot-password page (not indexed). */
import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { ForgotPasswordScreen } from "@/features/auth/components/forgot-password-screen";

/** Translated title for the forgot-password page (not indexed). */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("meta.forgotTitle"), robots: { index: false } };
}

/** Route component: forgot password page. */
export default function ForgotPasswordPage() {
  return <ForgotPasswordScreen />;
}
