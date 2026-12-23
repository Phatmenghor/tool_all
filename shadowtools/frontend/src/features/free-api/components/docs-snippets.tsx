"use client";

/**
 * Free API - copyable request samples, status codes and downloadable collections for one endpoint.
 */
import { useState } from "react";
import contract from "../free-api-contract.json";
import { Operation } from "../store/models/free-api-models";
import { buildPostmanCollection, freeApiOrigin } from "../services/free-api.service";
import { Translate, button, downloadText, formatJson, input, panel } from "./ui";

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
  t: Translate;
}

export default function DocsSnippets({ op, url, json, t }: Props) {
  const [language, setLanguage] = useState<(typeof LANGUAGES)[number]>("cURL");
  const snippet = sample(language, op, url.split("?")[0].replace(/\/0$/, "/1"), json);
  return (
    <div className={panel}>
      <select
        aria-label="Language"
        className={input}
        value={language}
        onChange={(e) => setLanguage(e.target.value as (typeof LANGUAGES)[number])}
      >
        {LANGUAGES.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      <pre className="overflow-auto text-xs">{snippet}</pre>
      <button className={button} onClick={() => navigator.clipboard.writeText(snippet)}>
        {t("Copy request", "ចម្លងសំណើ")}
      </button>
      <ul className="text-sm">
        <li>200 / 201 {t("Success", "ជោគជ័យ")}</li>
        <li>400 / 422 {t("Invalid input", "ទិន្នន័យមិនត្រឹមត្រូវ")}</li>
        <li>401 {t("API key or credentials required", "ត្រូវការសោ API")}</li>
        <li>404 {t("Not found", "រកមិនឃើញ")}</li>
        <li>429 {t("Rate limit reached", "លើសកម្រិតកំណត់")}</li>
      </ul>
      <a className={button} href={`${freeApiOrigin}/v3/api-docs`}>
        OpenAPI
      </a>
      <button
        className={button}
        onClick={() => downloadText("shadowtools-free-api.postman_collection.json", formatJson(buildPostmanCollection(contract)))}
      >
        Postman
      </button>
    </div>
  );
}
