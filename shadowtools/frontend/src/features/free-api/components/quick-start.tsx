"use client";

/* Free API overview: a first request that works without a key, in three languages, plus the downloadable collection. */
import { useState } from "react";
import { Copy, Download, ExternalLink } from "lucide-react";
import { AppButton, AppCard, AppTabs } from "@/components/custom";
import { copyText } from "@/components/shared/common/copy-text";
import { useOptionalI18n } from "@/context/i18n-provider";
import contract from "../free-api-contract.json";
import { buildPostmanCollection, freeApiOrigin } from "../services/free-api.service";
import { downloadText, formatJson, freeApiLabel, panel } from "./ui";

const url = `${freeApiOrigin}/api/v1/ecommerce/products`;
const SAMPLES = {
  cURL: `curl ${url}`,
  JavaScript: `const response = await fetch("${url}");\nconsole.log(await response.json());`,
  Python: `import requests\n\nprint(requests.get("${url}").json())`,
};
type Language = keyof typeof SAMPLES;

export default function QuickStart() {
  const { t } = useOptionalI18n();
  const [language, setLanguage] = useState<Language>("cURL");

  return (
    <AppCard className={panel}>
      <h2 className="text-xs font-medium text-muted-foreground">{freeApiLabel(t, "quickstartTitle")}</h2>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AppTabs
          look="segmented"
          aria-label={t("freeApi.docs.languageLabel")}
          className="max-w-full overflow-x-auto"
          value={language}
          onValueChange={(v) => setLanguage(v as Language)}
          items={Object.keys(SAMPLES).map((x) => ({ value: x, label: x }))}
        />
        <AppButton
          variant="outline"
          size="sm"
          leftIcon={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => void copyText(SAMPLES[language], { announce: true })}
        >
          {t("freeApi.common.copy")}
        </AppButton>
      </div>
      <pre className="overflow-x-auto rounded-xl border border-border bg-muted/40 p-3 font-mono text-xs leading-relaxed text-foreground">
        {SAMPLES[language]}
      </pre>
      <div className="flex flex-wrap gap-2">
        <AppButton variant="outline" size="sm" leftIcon={<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />} asChild>
          <a href={`${freeApiOrigin}/v3/api-docs`} target="_blank" rel="noopener noreferrer">
            OpenAPI
          </a>
        </AppButton>
        <AppButton
          variant="outline"
          size="sm"
          leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => downloadText("shadowtools-free-api.postman_collection.json", formatJson(buildPostmanCollection(contract)))}
        >
          Postman
        </AppButton>
      </div>
    </AppCard>
  );
}
