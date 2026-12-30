/* Terms of service screen: translated static text inside the shared static page shell. */
import { StaticPage } from "./static-page";
import { getT } from "@/i18n/server";

const USING_KEYS = ["using1", "using2", "using3"] as const;

/** Terms of service page body (server component). */
export async function TermsOfService() {
  const { t } = await getT();
  return (
    <StaticPage title={t("legal.terms.title")} updated="2026-11-30">
      <p>{t("legal.terms.intro")}</p>
      <h2 className="title-section">{t("legal.terms.usingHeading")}</h2>
      <ul>
        {USING_KEYS.map((k) => (
          <li key={k}>{t(`legal.terms.${k}`)}</li>
        ))}
      </ul>
      <h2 className="title-section">{t("legal.terms.limitsHeading")}</h2>
      <p>{t("legal.terms.limits")}</p>
      <h2 className="title-section">{t("legal.terms.paidHeading")}</h2>
      <p>{t("legal.terms.paid")}</p>
    </StaticPage>
  );
}
