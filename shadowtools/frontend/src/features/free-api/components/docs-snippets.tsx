"use client";

/* Free API: copyable request samples, status codes and downloadable collections for one endpoint. */
import { Copy, Download, ExternalLink } from "lucide-react";
import { useState } from "react";
import { AppBadge, AppButton, AppCard, AppTabs } from "@/components/custom";
import { copyText } from "@/components/shared/common/copy-text";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import contract from "../free-api-contract.json";
import { Operation } from "../store/models/free-api-models";
import { buildPostmanCollection, freeApiOrigin } from "../services/free-api.service";
import { downloadText, formatJson, freeApiLabel, httpStatusBadgeColor, panel, toPythonLiteral } from "./ui";

const LANGUAGES = ["cURL", "JavaScript", "Python", "Java"] as const;
export type SnippetLanguage = (typeof LANGUAGES)[number];

/** Escapes single quotes for POSIX shell single-quoted strings. */
const shellEscape = (text: string) => text.replaceAll("'", "'\\''");

/** One request sample in the chosen language. */
export function buildRequestSnippet(language: SnippetLanguage, op: Operation, url: string, json: boolean): string {
  const accountOnly = op.path.startsWith("/api/v1/api-keys");
  const authName = accountOnly ? "Authorization" : "X-API-Key";
  const authValue = accountOnly ? "Bearer YOUR_ACCESS_TOKEN" : "YOUR_API_KEY";
  const body = formatJson(op.example);
  switch (language) {
    case "cURL":
      return `curl -X ${op.method} '${shellEscape(url)}' -H '${authName}: ${authValue}'${json ? ` -H 'Content-Type: application/json' -d '${shellEscape(body)}'` : ""}`;
    case "Python":
      return `requests.request("${op.method}", "${url}", headers={"${authName}": "${authValue}"}${json ? `, json=${toPythonLiteral(op.example)}` : ""})`;
    case "Java":
      return `HttpRequest.newBuilder(URI.create("${url}")).header("${authName}", "${authValue}").method("${op.method}", ${json ? `HttpRequest.BodyPublishers.ofString("""\n${body}""")` : "HttpRequest.BodyPublishers.noBody()"}).build()`;
    default:
      return `fetch("${url}", { method: "${op.method}", headers: { "${authName}": "${authValue}"${json ? ', "Content-Type": "application/json"' : ""} }${json ? `, body: JSON.stringify(${body})` : ""} })`;
  }
}

interface Props {
  op: Operation;
  url: string;
  json: boolean;
}

const STATUS_ROWS = [
  ["200 / 201", "freeApi.docs.s200"],
  ["400 / 422", "freeApi.docs.s400"],
  ["401", "freeApi.docs.s401"],
  ["404", "freeApi.docs.s404"],
  ["429", "freeApi.docs.s429"],
] as const;

/** Request samples and status code table for one endpoint. */
export default function DocsSnippets({ op, url, json }: Props) {
  const { t, locale } = useOptionalI18n();
  const [language, setLanguage] = useState<SnippetLanguage>("cURL");
  // the typed record id is kept; query values are not, and an unusable id (shown as 0) becomes 1
  const sampleUrl = url.split("?")[0].replace(/\/0(?=\/|$)/, "/1");
  const snippet = buildRequestSnippet(language, op, sampleUrl, json);

  return (
    <AppCard className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AppTabs
          look="segmented"
          aria-label={t("freeApi.docs.languageLabel")}
          className="max-w-full overflow-x-auto"
          value={language}
          onValueChange={(v) => setLanguage(v as SnippetLanguage)}
          items={LANGUAGES.map((x) => ({ value: x, label: x }))}
        />
        <AppButton
          variant="outline"
          size="sm"
          leftIcon={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => void copyText(snippet, { announce: true })}
        >
          {t("freeApi.docs.copyRequest")}
        </AppButton>
      </div>
      <pre className="max-h-[50vh] overflow-auto rounded-xl border border-border bg-muted/40 p-3 font-mono text-xs leading-relaxed text-foreground">
        {snippet}
      </pre>
      <div className="space-y-2">
        <h3 className="text-xs font-medium text-muted-foreground">{freeApiLabel(locale, "statusCodesTitle")}</h3>
        <ul className="space-y-1.5 text-sm">
          {STATUS_ROWS.map(([code, key]) => (
            <li key={code} className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
              <AppBadge variant="outline" className={cn("font-mono tabular-nums", httpStatusBadgeColor(code))}>
                {code}
              </AppBadge>
              <span className="text-muted-foreground">{t(key)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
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
