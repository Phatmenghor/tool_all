/* Searches offline YAML references by term, explanation and example. */
import type { YamlTool } from "../tools/spec";
import { anchors, multiline, schemas, syntax, tags, types, versions, type Entry } from "./language";
import { ci, compose, kubernetes, openapi, spring } from "./platform";

export const referenceEntries = {
  "yaml-syntax-reference": syntax,
  "yaml-data-types-reference": types,
  "yaml-anchors-and-aliases-reference": anchors,
  "yaml-tags-reference": tags,
  "yaml-multiline-strings-reference": multiline,
  "yaml-schema-reference": schemas,
  "yaml-1-1-and-1-2-comparison": versions,
  "docker-compose-yaml-reference": compose,
  "kubernetes-yaml-reference": kubernetes,
  "ci-cd-yaml-reference": ci,
  "spring-boot-yaml-reference": spring,
  "openapi-yaml-reference": openapi,
};

function reference(entries: Entry[]): YamlTool {
  return {
    options: [{ name: "search", type: "text", default: "" }],
    run({ options, text }) {
      const query = String(options.search ?? text ?? "")
        .trim()
        .toLowerCase();
      const khmer = typeof document !== "undefined" && document.documentElement.lang === "km";
      return {
        matches: entries
          .filter((entry) => entry.some((part) => part.toLowerCase().includes(query)))
          .map(([term, en, kh, example]) => ({ term, description: khmer ? kh : en, example })),
      };
    },
  };
}

export const referenceTools = Object.fromEntries(Object.entries(referenceEntries).map(([slug, entries]) => [slug, reference(entries)]));
