/* Route file: renders the RegisterScreen feature container. */
import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { RegisterScreen } from "@/features/auth/components/register-screen";

/** Translated browser title. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("meta.registerTitle") };
}

export default function RegisterPage() {
  return <RegisterScreen />;
}
