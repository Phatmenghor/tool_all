/* Render-time Khmer for the guide text (How to use, About, Good to know). The seeded Khmer sentences mention option names in English,
 * e.g. "សូមមើលការកំណត់ (Position, Format)"; this swaps each of them for the Khmer label the option shows in the workspace. */
import type { ToolDefinitionJson } from "@/features/categories";
import { lookupCategoryText } from "./category-text";

type Translate = (key: string) => string;

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** English option name -> Khmer label, for every field, choice, file box and example of a tool. */
export function guideLabelPairs(t: Translate, d: ToolDefinitionJson): Map<string, string> {
  const pairs = new Map<string, string>();
  const add = (en: string | null | undefined, kh: string | null | undefined) => {
    const english = en?.trim();
    if (!english || pairs.has(english)) return;
    const khmer = kh?.trim() || lookupCategoryText(t, english);
    if (khmer && khmer !== english) pairs.set(english, khmer);
  };
  for (const f of d.options ?? []) {
    add(f.label, f.labelKh);
    for (const o of f.options ?? []) add(o.label, o.labelKh);
  }
  add(d.files?.label, undefined);
  add(d.extraFile?.label, undefined);
  const ws = d.workspace;
  add(ws?.inputLabelEn, ws?.inputLabelKh);
  for (const e of ws?.examples ?? []) add(e.label, e.labelKh);
  pairs.set("Try an example", t("workspace.tryExample"));
  pairs.set("Run", t("workspace.run"));
  return pairs;
}

/** The Khmer guide HTML with every English option name in its text (not its tags) replaced by the Khmer label. */
export function localizeGuideHtml(html: string, pairs: Map<string, string>): string {
  if (!html || pairs.size === 0) return html;
  const sorted = [...pairs.keys()].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(
    sorted.map((en) => `(?<![A-Za-z0-9])${escapeRegExp(escapeHtml(en))}(?![A-Za-z0-9]${en === "Run" ? "| [A-Za-z]" : ""})`).join("|"),
    "g",
  );
  const byEscaped = new Map(sorted.map((en) => [escapeHtml(en), pairs.get(en) as string]));
  let inCode = 0;
  return html
    .split(/(<[^>]*>)/)
    .map((part) => {
      if (part.startsWith("<")) {
        // Commands and samples inside <code> or <pre> are copied by the user, so they keep their words.
        if (/^<(code|pre)[\s>]/i.test(part)) inCode += 1;
        else if (/^<\/(code|pre)\s*>/i.test(part)) inCode -= 1;
        return part;
      }
      return inCode > 0 ? part : part.replace(pattern, (m) => escapeHtml(byEscaped.get(m) ?? m));
    })
    .join("");
}
