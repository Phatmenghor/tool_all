/* Route file: renders the LoginScreen feature container. */
import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { LoginScreen } from "@/features/auth/components/login-screen";

/** Translated browser title. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("meta.loginTitle") };
}

export default function LoginPage() {
  return <LoginScreen />;
}
