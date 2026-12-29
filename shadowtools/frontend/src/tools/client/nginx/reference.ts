/* Search over the directive database (used by the Directive Reference tool and the docs). */
import { CTX_LABEL, DIRECTIVES, unavailableReason, type DirectiveDef } from "./directives";
import "./directives-kh";
import { khActive } from "./kh";
import { OPTIONAL_MODULES, type Target } from "./target";

export interface DirectiveQuery {
  text?: string;
  context?: string;
  module?: string;
  target?: Target;
  commonOnly?: boolean;
}

/** Directives matching a text query (name prefix ranks first, then name contains, then description). */
export function searchDirectives(q: DirectiveQuery): DirectiveDef[] {
  const t = (q.text ?? "").trim().toLowerCase();
  const scored: [number, DirectiveDef][] = [];
  for (const d of DIRECTIVES) {
    if (q.context && q.context !== "any" && !d.contexts.some((c) => c === q.context)) continue;
    if (q.module && q.module !== "any" && d.module !== q.module) continue;
    if (q.commonOnly && !d.common) continue;
    let score = 3;
    if (t) {
      const n = d.name.toLowerCase();
      if (n === t) score = 0;
      else if (n.startsWith(t)) score = 1;
      else if (n.includes(t)) score = 2;
      else if (d.description.toLowerCase().includes(t) || d.module.includes(t)) score = 4;
      else continue;
    }
    scored.push([score, d]);
  }
  return scored.sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name)).map(([, d]) => d);
}

export function availabilityText(d: DirectiveDef, t?: Target): string {
  if (!t) return "";
  const why = unavailableReason(d, t, OPTIONAL_MODULES);
  if (!why) return "available";
  return why === "version"
    ? `needs nginx ${d.since}+`
    : why === "removed"
      ? `removed in ${d.removed}`
      : why === "module"
        ? `needs module ${d.module}`
        : "NGINX Plus only";
}

export const contextList = (d: DirectiveDef) => d.contexts.filter((c) => c !== "i").map((c) => CTX_LABEL[c]);

export function argSummary(d: DirectiveDef): string {
  const { min, max } = d.args;
  return max === Infinity ? `${min}+ arguments` : min === max ? `${min} argument${min === 1 ? "" : "s"}` : `${min}-${max} arguments`;
}

export function directiveMarkdown(d: DirectiveDef): string {
  return [
    `### ${d.name}`,
    khActive() && d.descriptionKh ? d.descriptionKh : d.description,
    "",
    `- Contexts: ${contextList(d).join(", ")}`,
    `- Arguments: ${argSummary(d)}`,
    `- Default: ${d.default || "none"}`,
    `- Since: ${d.since}${d.deprecated ? `, deprecated ${d.deprecated}` : ""}${d.removed ? `, removed ${d.removed}` : ""}`,
    `- Module: ${d.module}${d.plus ? " (NGINX Plus)" : ""}`,
    `- Repeatable: ${d.repeatable ? "yes" : "no"}`,
    "",
  ].join("\n");
}
