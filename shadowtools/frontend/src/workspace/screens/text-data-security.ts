/* Text, CSV and security families: the right options first, result views that fit (summary rows, bar chart, result table, key cards, code and strength meters),
 * and chains between tools. The panels live in ./text-data-security/. */
import { createElement, type FC, type ReactNode } from "react";
import { registerCategoryScreen, registerToolScreen } from "../registry";
import { registerSendTargets } from "../lib/send-to";
import type { LayoutProps } from "../lib/types";
import { CsvInput, CsvOutput } from "./text-data-security/csv-panels";
import {
  AesInput,
  AesOutput,
  EntropyInput,
  EntropyOutput,
  SshInput,
  SshOutput,
  TotpInput,
  TotpOutput,
  VaultInput,
} from "./text-data-security/security-panels";
import { CHIPS, WordFrequencyOutput, statsPanel } from "./text-data-security/text-panels";

/** Turn a panel function into a real component so it can use hooks safely. */
function panel(Component: (props: LayoutProps) => ReactNode) {
  function Panel(props: LayoutProps) {
    return createElement(Component as FC<LayoutProps>, props);
  }
  return Panel;
}

// ----------------------------------------------------------------------------------------------- text-tools (8)
registerCategoryScreen("text-tools", { layout: "editor-output", inputLanguage: "text", outputLanguage: "text" });

registerToolScreen("remove-extra-spaces", {
  basicOptions: ["trimLines", "keepIndent", "fixSpecial"],
  panels: { output: statsPanel(CHIPS.removeExtraSpaces) },
});
registerToolScreen("remove-line-breaks", {
  basicOptions: ["replaceWith", "custom", "keepParagraphs", "trim"],
  panels: { output: statsPanel(CHIPS.removeLineBreaks) },
});
registerToolScreen("remove-empty-lines", {
  basicOptions: ["mode", "whitespaceOnly", "trimEnds"],
  panels: { output: statsPanel(CHIPS.removeEmptyLines) },
});
registerToolScreen("find-and-replace-text", {
  // What to find, what to put instead and how to match sit above the editor; the fine print is in Options.
  inlineOptions: ["replace", "mode"],
  basicOptions: ["caseSensitive", "multiline", "maxReplacements"],
  panels: { output: statsPanel(CHIPS.findReplace) },
});
registerToolScreen("compare-lists", {
  inlineOptions: ["mode"],
  basicOptions: ["caseSensitive", "trim", "skipEmpty"],
  outputLanguage: "csv",
  panels: { output: statsPanel(CHIPS.compareLists) },
});
registerToolScreen("extract-emails", {
  basicOptions: ["unique", "sort", "listFormat", "lowercase"],
  outputLanguage: "csv",
  panels: { output: statsPanel(CHIPS.extract) },
});
registerToolScreen("extract-urls", {
  basicOptions: ["unique", "sort", "listFormat", "includeWww"],
  outputLanguage: "csv",
  panels: { output: statsPanel(CHIPS.extract) },
});
registerToolScreen("word-frequency-counter", {
  basicOptions: ["top", "ignoreCommon", "caseSensitive", "minLength", "minCount", "format"],
  outputLanguage: "csv",
  panels: { output: panel(WordFrequencyOutput) },
});

// Any text result can be cleaned, compared or counted next.
registerSendTargets("text", [
  { slug: "remove-extra-spaces", label: "Remove Extra Spaces" },
  { slug: "remove-line-breaks", label: "Remove Line Breaks" },
  { slug: "remove-empty-lines", label: "Remove Empty Lines" },
  { slug: "find-and-replace-text", label: "Find and Replace Text" },
  { slug: "compare-lists", label: "Compare Two Lists" },
  { slug: "word-frequency-counter", label: "Word Frequency Counter" },
]);

// ----------------------------------------------------------------------------------------------- data-csv-tools (6)
registerCategoryScreen("data-csv-tools", {
  layout: "file-batch",
  inputLanguage: "csv",
  outputLanguage: "csv",
  panels: { input: panel(CsvInput), output: panel(CsvOutput) },
});
registerToolScreen("clean-csv-data", {
  basicOptions: ["trim", "collapse", "removeInvisible", "removeEmptyRows", "removeEmptyColumns", "nullTokens"],
});
registerToolScreen("deduplicate-csv-rows", {
  inlineOptions: ["columns", "keep"],
  basicOptions: ["caseSensitive", "trimSpaces", "header", "delimiter"],
});
registerToolScreen("filter-csv-rows", {
  inlineOptions: ["action", "operator", "value", "valueTo"],
  basicOptions: ["caseSensitive", "header", "delimiter", "column2"],
});
registerToolScreen("sort-csv-rows", {
  inlineOptions: ["order", "type"],
  basicOptions: ["header", "delimiter", "caseSensitive", "column2", "order2", "type2"],
});
registerToolScreen("split-csv-file", {
  inlineOptions: ["mode", "rowsPerFile", "parts", "column"],
  basicOptions: ["header", "repeatHeader", "delimiter"],
});
registerToolScreen("csv-to-sql-inserts", {
  inlineOptions: ["tableName", "dialect"],
  outputLanguage: "sql",
  basicOptions: ["createTable", "nullEmpty", "batchSize", "header"],
});

// ----------------------------------------------------------------------------------------------- security-privacy-tools (5)
// These handle secrets: nothing they receive is remembered, shared, recorded in history or offered to "Send to".
registerToolScreen("aes-gcm-text-encryptor", {
  panelOptions: ["mode", "password"],
  basicOptions: ["iterations"],
  panels: { input: panel(AesInput), output: panel(AesOutput) },
});
registerToolScreen("encrypted-file-vault", {
  panelOptions: ["mode", "password"],
  basicOptions: ["iterations"],
  panels: { input: panel(VaultInput) },
});
registerToolScreen("ssh-keypair-generator", {
  layout: "form-result",
  panelOptions: ["type", "bits", "comment", "passphrase"],
  panels: { input: panel(SshInput), output: panel(SshOutput) },
});
registerToolScreen("totp-2fa-authenticator-helper", {
  layout: "form-result",
  live: true,
  panelOptions: ["secret", "issuer", "account", "digits", "algorithm", "period", "at_time"],
  panels: { input: panel(TotpInput), output: panel(TotpOutput) },
});
registerToolScreen("password-entropy-crack-time-calculator", {
  layout: "form-result",
  live: true,
  panelOptions: ["length", "lower", "upper", "digits", "symbols", "extra", "password"],
  panels: { input: panel(EntropyInput), output: panel(EntropyOutput) },
});
