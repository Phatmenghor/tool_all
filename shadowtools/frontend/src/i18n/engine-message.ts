/**
 * Khmer for the English error messages engines throw. The English wording stays in the engine; each one has a template
 * under `engineErrors.msg` (en + kh), where {{a}}, {{b}} stand for the values written into the sentence.
 */
import { MESSAGES } from "./index";
import { lookupCategoryText } from "./category-text";
import { runtimeT } from "./runtime";

type Template = { key: string; pattern: RegExp; names: string[]; fixed: number };

let templates: Template[] | undefined;

function compile(): Template[] {
  const msg = (MESSAGES.en as unknown as { engineErrors: { msg: Record<string, string> } }).engineErrors.msg;
  return Object.entries(msg)
    .map(([key, english]) => {
      const names: string[] = [];
      let fixed = 0;
      const source = english
        .split(/\{\{(\w+)\}\}/)
        .map((part, i) => {
          if (i % 2) {
            names.push(part);
            return "([\\s\\S]*?)";
          }
          fixed += part.length;
          return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        })
        .join("");
      return { key: `engineErrors.msg.${key}`, pattern: new RegExp(`^${source}$`), names, fixed };
    })
    .sort((a, b) => b.fixed - a.fixed); // the most specific sentence wins
}

/** The message in the language the page shows; unchanged in English and when no template matches. */
export function localizeEngineMessage(message: string): string {
  if (typeof document === "undefined" || document.documentElement.lang !== "km") return message;
  for (const { key, pattern, names } of (templates ??= compile())) {
    const found = pattern.exec(message);
    if (!found) continue;
    // A value that is itself a field label ("Static root") is shown with its Khmer name when there is one.
    const vars = Object.fromEntries(names.map((n, i) => [n, lookupCategoryText(runtimeT, found[i + 1]) ?? found[i + 1]]));
    return runtimeT(key, vars);
  }
  return message;
}
