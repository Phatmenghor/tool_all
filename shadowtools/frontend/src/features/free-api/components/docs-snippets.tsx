"use client";

/* Free API: copyable request samples, status codes and downloadable collections for one endpoint. */
import { copyText } from "@/components/shared/common/copy-text";
import { useState } from "react";
import { AppButton, AppCard, AppSelect } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import contract from "../free-api-contract.json";
import { Operation } from "../store/models/free-api-models";
import { buildPostmanCollection, freeApiOrigin } from "../services/free-api.service";
import { downloadText, formatJson, panel } from "./ui";

const LANGUAGES = ["cURL", "JavaScript", "Python", "Java"] as const;

/** One request sample in the chosen language. */
function sample(language: (typeof LANGUAGES)[number], op: Operation, url: string, json: boolean) {
  const body = formatJson(op.example);
  switch (language) {
    case "cURL":
      return `curl -X ${op.method} '${url}' -H 'X-API-Key: YOUR_API_KEY'${json ? ` -H 'Content-Type: application/json' -d '${body}'` : ""}`;
    case "Python":
      return `requests.request("${op.method}", "${url}", headers={"X-API-Key": "YOUR_API_KEY"}${json ? `, json=${body}` : ""})`;
    case "Java":
      return `HttpRequest.newBuilder(URI.create("${url}")).header("X-API-Key", "YOUR_API_KEY").method("${op.method}", ${json ? `HttpRequest.BodyPublishers.ofString("""\n${body}""")` : "HttpRequest.BodyPublishers.noBody()"}).build()`;
    default:
      return `fetch("${url}", { method: "${op.method}", headers: { "X-API-Key": "YOUR_API_KEY"${json ? ', "Content-Type": "application/json"' : ""} }${json ? `, body: JSON.stringify(${body})` : ""} })`;
  }
}

interface Props {
  op: Operation;
  url: string;
  json: boolean;
}

/** Request samples and status code table for one endpoint. */
export default function DocsSnippets({ op, url, json }: Props) {
  const { t } = useOptionalI18n();
  const [language, setLanguage] = useState<(typeof LANGUAGES)[number]>("cURL");
  const snippet = sample(language, op, url.split("?")[0].replace(/\/0$/, "/1"), json);
  return (
    <AppCard className={panel}>
      <AppSelect
        aria-label={t("freeApi.docs.languageLabel")}
        value={language}
        onValueChange={(v) => setLanguage(v as (typeof LANGUAGES)[number])}
        options={LANGUAGES.map((x) => ({ value: x, label: x }))}
      />
      <pre className="overflow-auto text-xs">{snippet}</pre>
      <AppButton variant="outline" size="sm" onClick={() => void copyText(snippet, { announce: true })}>
        {t("freeApi.docs.copyRequest")}
      </AppButton>
      <ul className="text-sm">
        <li>200 / 201 {t("freeApi.docs.s200")}</li>
        <li>400 / 422 {t("freeApi.docs.s400")}</li>
        <li>401 {t("freeApi.docs.s401")}</li>
        <li>404 {t("freeApi.docs.s404")}</li>
        <li>429 {t("freeApi.docs.s429")}</li>
      </ul>
      <AppButton variant="outline" size="sm" asChild>
        <a href={`${freeApiOrigin}/v3/api-docs`}>OpenAPI</a>
      </AppButton>
      <AppButton
        variant="outline"
        size="sm"
        onClick={() => downloadText("shadowtools-free-api.postman_collection.json", formatJson(buildPostmanCollection(contract)))}
      >
        Postman
      </AppButton>
    </AppCard>
  );
}
