/* Privacy policy screen: translated static text inside the shared static page shell. */
import { StaticPage } from "./static-page";
import { getT } from "@/i18n/server";

const FILE_KEYS = ["files1", "files2", "files3", "files4", "files5"] as const;
const ACCOUNT_KEYS = ["account1", "account2", "account3", "account4"] as const;

/** Privacy policy page body (server component). */
export async function PrivacyPolicy() {
  const { t } = await getT();
  return (
    <StaticPage title={t("legal.privacy.title")} updated="2026-12-30">
      <p>{t("legal.privacy.intro")}</p>
      <h2 className="title-section">{t("legal.privacy.filesHeading")}</h2>
      <ul>
        {FILE_KEYS.map((k) => (
          <li key={k}>{t(`legal.privacy.${k}`)}</li>
        ))}
      </ul>
      <h2 className="title-section">{t("legal.privacy.accountHeading")}</h2>
      <ul>
        {ACCOUNT_KEYS.map((k) => (
          <li key={k}>{t(`legal.privacy.${k}`)}</li>
        ))}
      </ul>
      <h2 className="title-section">{t("legal.privacy.choicesHeading")}</h2>
      <p>{t("legal.privacy.choices")}</p>
    </StaticPage>
  );
}
