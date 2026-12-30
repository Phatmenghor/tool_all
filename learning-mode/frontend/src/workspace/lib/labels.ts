/* Label helpers for the result pane. */
import type { ClientTool } from "@/tools/types";

/** The result pane's title: the engine's own (English) label in English, the shared translated word in Khmer. */
export function outputLabelOf(engine: Pick<ClientTool, "outputLabel">, locale: string, t: (key: string) => string): string {
  return locale === "kh" || !engine.outputLabel ? t("studio.output") : engine.outputLabel;
}
