"use client";

/* Free API admin page for the platform-wide limits (retention, rate limits, modules). */
import Link from "next/link";
import { useEffect, useState } from "react";
import { AppButton, AppCard, AppCheckboxField, AppInput } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useAppDispatch } from "@/redux/store";
import { FreeApiPolicy, fetchFreeApiPolicyService, saveFreeApiPolicyService } from "../store/thunks/free-api-thunks";
import { freeApiLabel, panel } from "./ui";

/** Editable platform limits with a save button. */
export default function AdminPanel() {
  const { t, locale } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const [policy, setPolicy] = useState<FreeApiPolicy>({});
  const [message, setMessage] = useState("");

  useEffect(() => {
    dispatch(fetchFreeApiPolicyService())
      .unwrap()
      .then(setPolicy)
      .catch((e: string) => setMessage(`${freeApiLabel(locale, "policyLoadError")} ${e}`));
  }, [dispatch, locale]);

  async function save() {
    if (Object.values(policy).some((v) => typeof v !== "boolean" && !(Number(v) >= 1)))
      return setMessage(freeApiLabel(locale, "invalidPolicyNumber"));
    try {
      setPolicy(await dispatch(saveFreeApiPolicyService(policy)).unwrap());
      setMessage(t("freeApi.common.saved"));
    } catch (e) {
      setMessage(String(e));
    }
  }

  return (
    <AppCard className={panel}>
      <h2 className="title-section">{t("freeApi.admin.title")}</h2>
      <p role="status">{message}</p>
      <AppButton variant="outline" size="sm" asChild>
        <Link href="/admin/tools/free-api/edit">{t("freeApi.admin.listing")}</Link>
      </AppButton>
      {Object.entries(policy).map(([k, v]) =>
        typeof v === "boolean" ? (
          <AppCheckboxField
            key={k}
            label={k.replaceAll("_", " ")}
            checked={v}
            onChange={(checked) => setPolicy({ ...policy, [k]: checked })}
          />
        ) : (
          <label className="block space-y-1 text-sm" key={k}>
            {k.replaceAll("_", " ")}
            <AppInput type="number" value={v} min={1} onChange={(e) => setPolicy({ ...policy, [k]: Number(e.target.value) })} />
          </label>
        ),
      )}
      {Object.keys(policy).length > 0 && <AppButton onClick={save}>{t("freeApi.common.save")}</AppButton>}
    </AppCard>
  );
}
