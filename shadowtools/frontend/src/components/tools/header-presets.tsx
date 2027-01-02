"use client";

/* Common headers picked from a list, so nobody has to remember how a token or API key is written. */
import { AppMultiSelect } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";

const PRESETS = [
  { key: "token", line: "Authorization: Bearer YOUR_TOKEN" },
  { key: "basic", line: "Authorization: Basic BASE64_OF_USER_AND_PASSWORD" },
  { key: "apiKey", line: "X-API-Key: YOUR_API_KEY" },
  { key: "accept", line: "Accept: application/json" },
  { key: "cookie", line: "Cookie: session=YOUR_SESSION" },
] as const;

/** What identifies a preset's line, whatever value was typed into it. */
const mark = (p: (typeof PRESETS)[number]) =>
  (p.key === "token" || p.key === "basic" ? p.line.split(" ").slice(0, 2).join(" ") : `${p.line.split(":")[0]}:`).toLowerCase();

export function selectedHeaders(text: string): string[] {
  const lines = text.split("\n").map((l) => l.trim().toLowerCase());
  return PRESETS.filter((p) => lines.some((l) => l.startsWith(mark(p)))).map((p) => p.key);
}

/** Adds the lines newly picked and removes the ones unpicked. A header of the same name is replaced, never sent twice. */
export function withHeaders(text: string, keys: string[]): string {
  const before = selectedHeaders(text);
  let lines = text.split("\n").filter((l) => l.trim() !== "");
  for (const p of PRESETS) {
    if (before.includes(p.key) && !keys.includes(p.key)) lines = lines.filter((l) => !l.trim().toLowerCase().startsWith(mark(p)));
  }
  for (const p of PRESETS) {
    if (before.includes(p.key) || !keys.includes(p.key)) continue;
    const name = `${p.line.split(":")[0].toLowerCase()}:`;
    const at = lines.findIndex((l) => l.trim().toLowerCase().startsWith(name));
    if (at < 0) lines.push(p.line);
    else lines[at] = p.line;
  }
  return lines.join("\n");
}

export function HeaderSelect({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const { t } = useOptionalI18n();
  // A few tools take their headers as a JSON object; a "Name: value" line would break it.
  if (value.trimStart().startsWith("{")) return null;
  return (
    <div className="min-w-0 space-y-1.5" data-testid="header-select">
      <span className="text-sm font-medium">{t("headerPresets.title")}</span>
      <AppMultiSelect
        aria-label={t("headerPresets.title")}
        options={PRESETS.map((p) => ({ value: p.key, label: t(`headerPresets.${p.key}`), description: p.line }))}
        value={selectedHeaders(value)}
        onChange={(keys) => onChange(withHeaders(value, keys))}
        disabled={disabled}
        allLabel={t("headerPresets.all")}
        noneLabel={t("headerPresets.none")}
        selectedLabel={t("headerPresets.selected")}
      />
    </div>
  );
}
