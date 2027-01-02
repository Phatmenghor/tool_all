export type ResultKind = "json" | "text";

export interface SendTarget {
  slug: string;
  /** Short label shown in the menu (an i18n key under studio.send.* is used when present). */
  label: string;
}

const TARGETS: Record<ResultKind, SendTarget[]> = {
  json: [
    { slug: "json-formatter", label: "JSON Formatter" },
    { slug: "json-minifier", label: "JSON Minifier" },
    { slug: "json-to-typescript", label: "JSON to TypeScript" },
    { slug: "json-to-yaml", label: "JSON to YAML" },
    { slug: "json-to-csv", label: "JSON to CSV" },
  ],
  text: [
    { slug: "word-char-byte-counter", label: "Word, character and byte counter" },
    { slug: "base64-encoder", label: "Base64 encoder" },
    { slug: "url-encoder", label: "URL encoder" },
    { slug: "text-diff-checker", label: "Text diff checker" },
  ],
};

/** Lets a family add its own targets (for example image tools accepting an image result). */
export function registerSendTargets(kind: ResultKind, targets: SendTarget[]): void {
  const list = TARGETS[kind];
  for (const t of targets) if (!list.some((x) => x.slug === t.slug)) list.push(t);
}

/** Lists the tools a result can be sent to. */
export function sendTargetsFor(kind: ResultKind, currentSlug: string): SendTarget[] {
  return TARGETS[kind].filter((t) => t.slug !== currentSlug);
}

const KEY = "st.handoff.v1";
export const HANDOFF_MAX_CHARS = 200_000;

interface Handoff {
  slug: string;
  text: string;
  at: number;
}

/** Saves a result so the next tool can pick it up. */
export function stashHandoff(slug: string, text: string): boolean {
  if (text.length > HANDOFF_MAX_CHARS) return false;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ slug, text, at: Date.now() } satisfies Handoff));
    return true;
  } catch {
    return false;
  }
}

/** Reads and clears the hand-off meant for this tool. Stale (over a minute old) or foreign hand-offs are dropped. */
export function takeHandoff(slug: string): string | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const h = JSON.parse(raw) as Handoff;
    if (h.slug !== slug) return null;
    sessionStorage.removeItem(KEY);
    return Date.now() - h.at < 60_000 && typeof h.text === "string" ? h.text : null;
  } catch {
    return null;
  }
}

/** The input a hand-off fills: the main text, or the first textarea option. */
export function handoffTarget(inputs: { id: string }[]): string | null {
  return inputs[0]?.id ?? null;
}

/** Returns the text of a result, or an empty string. */
export function resultText(output: { text?: string; json?: unknown } | null): string {
  if (!output) return "";
  if (output.text !== undefined) return output.text;
  if (output.json) return JSON.stringify(output.json, null, 2);
  return "";
}
