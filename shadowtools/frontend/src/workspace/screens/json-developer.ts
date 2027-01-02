/* JSON Tools (144) and Developer Tools (23, without free-api). JSON Tools are text in on the left, result on the right; Developer Tools keep the layout inferred for each tool.
 * Category defaults first, then one small entry per tool: the 3-6 options worth showing first, the syntax tint of the input and the result,
 * and the few tools that get a tree, table, change report or file preview. */
import { registerCategoryScreen, registerToolScreen } from "../registry";
import { registerSendTargets } from "../lib/send-to";
import type { CodeLanguage, ToolScreen } from "../lib/types";
import { BinaryTextInput, extraOutput } from "./json-developer-panels";

registerCategoryScreen("json-tools", { layout: "editor-output" });

const J: CodeLanguage = "json";
const X: CodeLanguage = "text";
const K: CodeLanguage = "code";
const TS: CodeLanguage = "typescript";
const SQL: CodeLanguage = "sql";
const HTML: CodeLanguage = "html";
const CSV: CodeLanguage = "csv";
const MD: CodeLanguage = "markdown";
const YAML: CodeLanguage = "yaml";

type Entry = ToolScreen & { slugs: string[] };

/** One group of tools that share a screen. */
const group = (slugs: string[], screen: ToolScreen): Entry => ({ ...screen, slugs });

const def = (inL: CodeLanguage, outL: CodeLanguage, basic: string[], extra: ToolScreen = {}): ToolScreen => ({
  inputLanguage: inL,
  outputLanguage: outL,
  basicOptions: basic,
  ...extra,
});

/** JSON in, source code out. */
const codegen = (slugs: string[], out: CodeLanguage, basic: string[]) => {
  const name = basic.find((option) => option === "rootName" || option === "collection");
  return group(
    slugs,
    def(
      J,
      out,
      basic.filter((option) => option !== name),
      name ? { inlineOptions: [name] } : {},
    ),
  );
};

const JSON_DEVELOPER_SCREENS: Entry[] = [
  group(["json-to-c"], def(J, K, ["rootName", "allOptional"])),
  group(["json-to-zig"], def(J, K, ["rootName", "allOptional"])),
  group(["json-to-fsharp"], def(J, K, ["rootName", "allOptional"])),
  group(["json-to-ocaml"], def(J, K, ["rootName", "allOptional"])),
  group(["json-to-julia"], def(J, K, ["rootName", "allOptional"])),
  group(["json-to-nim"], def(J, K, ["rootName", "allOptional"])),
  group(["json-to-crystal"], def(J, K, ["rootName", "allOptional"])),
  group(["json-to-d"], def(J, K, ["rootName", "allOptional"])),
  group(["json-to-clojure"], def(J, K, ["rootName", "allOptional"])),
  group(["json-to-erlang"], def(J, K, ["rootName", "allOptional"])),
  group(["json-to-pascal"], def(J, K, ["rootName", "allOptional"])),
  group(["json-to-powershell"], def(J, K, ["rootName", "allOptional"])),
  group(["json-array-join"], def(J, J, ["separator", "skipNull"])),
  group(["json-array-intersection"], def(J, J, ["ignoreCase", "compact"])),
  group(["json-array-union"], def(J, J, ["ignoreCase", "compact"])),
  group(["json-array-difference"], def(J, J, ["ignoreCase", "compact"])),
  group(["json-array-distinct"], def(J, J, ["ignoreCase", "compact"])),
  group(["json-array-chunk"], def(J, J, ["size", "compact"])),
  group(["json-array-shuffle"], def(J, J, ["seed", "compact"])),
  group(["json-array-slice"], def(J, J, ["start", "end", "compact"])),
  group(["json-array-reverse"], def(J, J, ["compact"])),
  group(["json-array-frequency"], def(J, J, ["ignoreCase", "mostFirst", "compact"])),
  group(["json-array-zip"], def(J, J, ["pad", "compact"])),
  group(["json-array-transpose"], def(J, J, ["pad", "compact"])),
  group(["json-array-statistics"], def(J, J, ["skipOther", "compact"])),
  group(["json-secret-detector"], def(J, J, ["patterns"])),
  group(["json-pii-detector"], def(J, J, ["phones"])),
  group(["json-duplicate-key-detector"], def(J, J, ["countOnly"])),
  group(["json-prototype-pollution-detector"], def(J, J, ["extended"])),
  group(["json-type-detector"], def(J, J, ["nested"])),
  group(["json-field-frequency"], def(J, J, ["ignoreCase"])),
  group(["json-value-frequency"], def(J, J, ["ignoreCase"])),
  group(["json-null-field-analyzer"], def(J, J, ["strings", "arrays", "objects"])),
  group(["json-sha256-hash"], def(J, J, ["algorithm", "canonical"])),
  group(["json-hmac-generator"], def(J, J, ["key", "algorithm", "canonical"])),
  group(["json-object-pick"], def(J, J, ["keys", "recursive", "missing", "indent"])),
  group(["json-object-omit"], def(J, J, ["keys", "recursive", "caseSensitive", "indent"])),
  group(["json-key-value-swap"], def(J, J, ["duplicates", "nonPrimitive", "recursive", "indent"])),
  group(["json-key-prefix"], def(J, J, ["prefix", "suffix", "mode", "recursive"])),
  group(["json-type-converter"], def(J, J, ["mode", "fields", "recursive", "preserveLargeIntegers"])),
  group(["json-null-value-replacer"], def(J, J, ["replacement", "parseAsJson", "replaceEmptyStrings", "replaceWhitespaceStrings"])),
  group(["json-default-value-injector"], def(J, J, ["defaults", "replaceNulls", "replaceEmptyStrings", "deep"])),
  group(["json-key-path-extractor"], def(J, J, ["format", "leafOnly", "arrayMode", "outputFormat"])),
  group(["json-value-replacer"], def(J, J, ["find", "replace", "matchMode", "parseValues"])),
  group(["json-field-mapper"], def(J, J, ["mapping", "keepUnmapped", "missing", "indent"])),
  group(["json-pivot"], def(J, J, ["rowKey", "columnKey", "valueKey", "aggregate"])),
  group(["json-unpivot"], def(J, J, ["idKeys", "valueKeys", "keyField", "valueField"])),
  // ---- JSON to source code ----
  codegen(["json-to-javascript"], K, ["rootName", "kind", "declaration", "indent"]),
  codegen(["json-to-java"], K, ["rootName", "kind", "package", "jackson", "builder"]),
  codegen(["json-to-python"], K, ["rootName", "kind", "indent"]),
  codegen(["json-to-go"], K, ["rootName", "package", "pointers", "indent"]),
  codegen(["json-to-kotlin"], K, ["rootName", "library", "indent"]),
  codegen(["json-to-dart"], K, ["rootName", "nullSafety", "fromJson", "toJson", "dates"]),
  codegen(["json-to-csharp"], K, ["rootName", "namespace", "library", "record"]),
  codegen(
    [
      "json-to-cpp",
      "json-to-php",
      "json-to-swift",
      "json-to-rust",
      "json-to-scala",
      "json-to-objective-c",
      "json-to-groovy",
      "json-to-lua",
      "json-to-perl",
      "json-to-r",
      "json-to-haskell",
      "json-to-visual-basic",
    ],
    K,
    ["rootName", "indent"],
  ),
  codegen(["json-to-ruby"], K, ["rootName", "keywordInit", "indent"]),
  codegen(["json-to-elixir"], K, ["rootName", "module", "indent"]),
  codegen(["json-to-react-props", "json-to-angular-interface"], TS, ["rootName", "indent", "dates"]),
  codegen(["json-to-python-pydantic", "json-to-python-dataclass"], K, ["rootName", "indent"]),
  codegen(["json-to-zod", "json-to-yup"], TS, ["rootName", "constName", "dates"]),
  codegen(["json-to-joi"], K, ["rootName", "constName", "dates"]),
  codegen(["json-to-graphql"], K, ["rootName", "inputs"]),
  codegen(["json-to-protobuf"], K, ["rootName", "package"]),
  codegen(["json-to-mongoose-schema"], K, ["rootName", "timestamps"]),
  codegen(["json-to-prisma-schema"], K, ["rootName", "primaryKey"]),
  codegen(["json-to-spring-boot-dto"], K, ["rootName", "suffix", "style", "package", "jackson", "validation"]),
  codegen(["json-to-jpa-entity"], K, ["rootName", "table", "primaryKey", "package", "lombok"]),
  codegen(["json-to-java-lombok"], K, ["rootName", "package", "jackson", "builder"]),
  codegen(["json-to-java-record"], K, ["rootName", "package", "jackson"]),
  codegen(["json-to-mongodb-document"], K, ["collection", "dates"]),
  group(["json-schema-to-typescript"], def(J, TS, ["rootName"])),
  group(["json-to-avro-schema"], def(J, J, ["rootName", "namespace", "indent"])),
  group(["json-to-openapi"], def(J, J, ["rootName", "indent"], { inlineOptions: ["path"] })),
  group(["json-to-json-schema", "json-schema-generator"], def(J, J, ["rootName", "draft", "requireAll", "additionalPropertiesFalse"])),

  // ---- JSON to SQL / requests / forms ----
  group(["json-to-sql"], def(J, SQL, ["statement", "dialect", "table", "keys"])),
  group(["json-to-sql-create-table"], def(J, SQL, ["dialect", "table", "primaryKey", "varchar"])),
  group(["json-to-sql-insert"], def(J, SQL, ["dialect", "table", "multiRow"])),
  group(["json-to-sql-update"], def(J, SQL, ["dialect", "table", "keys"])),
  group(["json-to-mock-api-response"], def(J, J, ["status", "envelope", "delay", "indent"])),
  group(["json-to-curl"], def(J, K, ["url", "method"], { inlineOptions: ["url", "method"], fieldLanguages: { headers: X } })),
  group(["json-to-form-data"], def(J, X, ["style"])),
  group(["json-to-html-form"], def(J, HTML, ["action"], { inlineOptions: ["action"] })),

  // ---- JSON to another data format ----
  group(["json-to-xml"], def(J, HTML, ["root", "indent", "declaration"])),
  group(["xml-to-json"], def(HTML, J, ["attributes", "autoTypes", "indent"], { textOnly: true })),
  group(["json-to-excel"], def(J, X, ["sheet"], { live: false })),
  group(["excel-to-json"], def(X, J, ["sheet", "header", "indent"], { layout: "file-batch" })),
  group(["json-to-html-table"], def(J, HTML, ["className"])),
  group(["html-table-to-json"], def(HTML, J, ["tableNumber", "autoTypes", "indent"])),
  group(["json-to-markdown"], def(J, MD, [])),
  group(["markdown-table-to-json"], def(MD, J, ["autoTypes", "indent"])),
  group(["json-to-toml", "json-to-properties", "json-to-text"], def(J, X, [])),
  group(["toml-to-json"], def(X, J, ["indent"])),
  group(["properties-to-json"], def(X, J, ["autoTypes", "indent"])),
  group(["json-to-bson", "json-to-messagepack"], def(J, X, [])),
  group(["bson-to-json", "messagepack-to-json"], def(X, J, ["indent"], { textOnly: true, panels: { input: BinaryTextInput } })),
  group(["json-to-jsonl"], def(J, J, [])),
  group(["jsonl-to-json"], def(K, J, ["skipBad", "indent"], { textOnly: true })),
  group(["json-to-base64"], def(J, X, ["minify", "urlSafe", "dataUri"])),
  group(["base64-to-json"], def(X, J, ["indent"])),
  group(["json-to-url-parameters"], def(J, X, ["style", "question"])),
  group(["url-parameters-to-json"], def(X, J, ["autoTypes", "indent"])),
  group(["json-to-env"], def(J, X, ["separator", "export"])),
  group(["env-to-json"], def(X, J, ["separator", "lowercase", "autoTypes", "indent"])),
  group(["sql-results-to-json"], def(X, J, ["indent"])),
  group(["json-to-pdf"], def(J, X, ["fontSize"], { live: false, panels: { output: extraOutput("file", "studio.json.preview") } })),
  group(["text-to-json"], def(X, J, ["mode", "autoTypes", "indent"])),
  group(["json-to-tsv"], def(J, CSV, ["header", "safe"])),
  group(["tsv-to-json"], def(CSV, J, ["header", "autoTypes", "nested", "indent"], { textOnly: true })),
  group(["json-to-json5"], def(J, K, ["indent"])),
  group(["json5-to-json"], def(K, J, ["indent"])),

  // ---- view, check and compare ----
  group(["json-beautifier"], def(J, J, ["indent", "sortKeys"])),
  group(["json-editor"], def(J, J, ["indent", "sortKeys"], { inlineOptions: ["mode"] })),
  group(["json-validator"], def(J, X, [], { panels: { output: extraOutput("report", "studio.json.report") } })),
  group(["json-viewer", "json-tree-viewer"], def(J, X, ["depth"], { panels: { output: extraOutput("tree", "studio.view.tree") } })),
  group(
    ["json-table-viewer"],
    def(J, X, ["sortBy", "order", "pageSize"], {
      inlineOptions: ["search", "page"],
      panels: { output: extraOutput("table", "studio.view.table") },
    }),
  ),
  group(["json-graph-viewer"], def(J, X, ["maxNodes"], { panels: { output: extraOutput("file", "studio.json.graph") } })),
  group(
    ["json-compare", "json-diff"],
    def(J, X, ["arrays", "arrayKey"], { panels: { output: extraOutput("report", "studio.json.changes") } }),
  ),
  group(["json-schema-compare"], def(J, X, [], { panels: { output: extraOutput("report", "studio.json.changes") } })),
  group(["json-repair"], def(K, J, ["indent"])),
  group(["json-escape"], def(X, X, ["quotes"])),
  group(["json-unescape"], def(X, X, [])),
  group(["json-stringify"], def(J, X, ["mode", "sortKeys"])),
  group(["json-parse"], def(K, J, ["indent"])),
  group(
    ["json-size-calculator", "json-structure-analyzer", "json-statistics", "json-array-counter", "json-depth-calculator"],
    def(J, X, []),
  ),
  group(["json-key-counter"], def(J, X, ["limit"])),
  group(["json-schema-viewer"], def(J, X, [])),
  group(["json-schema-validator"], def(J, X, ["draft"], { panels: { output: extraOutput("report", "studio.json.report") } })),

  // ---- edit and reshape ----
  group(["json-sort-keys"], def(J, J, ["order", "deep", "indent"])),
  group(["json-sort-array"], def(J, J, ["by", "order", "indent"], { inlineOptions: ["by"] })),
  group(["json-remove-duplicates"], def(J, J, ["by", "indent"])),
  group(["json-remove-null-values", "json-remove-empty-fields"], def(J, J, ["arrays", "indent"])),
  group(["json-merge"], def(J, J, ["arrays", "indent"])),
  group(["json-split"], def(J, K, ["mode", "size"])),
  group(["json-flatten", "json-unflatten"], def(J, J, ["separator", "arrays", "indent"])),
  group(["json-search-replace"], def(J, J, ["where", "regex", "matchCase"], { inlineOptions: ["replace"] })),
  group(["json-key-renamer"], def(J, J, [], { fieldLanguages: { map: X } })),
  group(["json-case-converter"], def(J, J, ["style", "indent"])),
  group(["json-mask-sensitive-data"], def(J, J, ["style", "fields", "patterns", "indent"])),
  group(["json-random-data-generator"], def(J, J, ["count", "seed", "indent"], { regenerate: true })),
  group(["json-filter"], def(J, J, ["mode", "indent"], { fieldLanguages: { keys: X } })),
  group(["json-key-extractor"], def(J, J, ["mode", "indent"])),
  group(["json-value-extractor"], def(J, J, ["key", "indent"], { inlineOptions: ["key"] })),
  group(["json-array-to-object"], def(J, J, ["key", "indent"], { inlineOptions: ["key"] })),
  group(["json-object-to-array"], def(J, J, ["mode", "keyName", "addKey"])),
  group(["json-schema-to-json"], def(J, J, ["indent"])),
  group(["json-schema-faker"], def(J, J, ["indent"], { regenerate: true })),
  group(["json-schema-editor"], def(J, J, ["draft", "tidy", "indent"])),
  group(["json-canonicalizer"], def(J, J, [])),
  group(["json-data-generator"], def(X, J, ["count", "seed", "indent"], { regenerate: true })),
  group(["json-redactor"], def(J, J, ["action", "indent"], { fieldLanguages: { fields: X } })),
  group(["json-anonymizer"], def(J, J, ["salt", "indent"], { fieldLanguages: { fields: X } })),
  group(["json-array-pagination"], def(J, J, ["meta", "indent"], { inlineOptions: ["page", "pageSize"] })),
  group(["json-array-group-by"], def(J, J, ["output", "indent"], { inlineOptions: ["key"] })),
  group(["json-array-filter"], def(J, J, ["indent"], { inlineOptions: ["condition"] })),
  group(["json-array-aggregator"], def(J, J, ["indent"], { inlineOptions: ["field", "groupBy", "operations"] })),

  // ---- queries and patches ----
  group(["jsonpath-tester"], def(J, J, ["paths", "indent"], { inlineOptions: ["query"] })),
  group(["jmespath-tester"], def(J, J, ["indent"], { inlineOptions: ["query"] })),
  group(["json-pointer-tester"], def(J, J, ["listAll", "indent"], { inlineOptions: ["pointer"] })),
  group(["json-query-editor"], def(J, J, ["indent"], { inlineOptions: ["language", "query"] })),
  group(["json-expression-evaluator"], def(J, J, ["indent"], { inlineOptions: ["expression"] })),
  group(["json-patch-generator", "json-patch-apply"], def(J, J, ["indent"])),
  group(["json-merge-patch"], def(J, J, ["mode", "indent"])),

  // ---- Developer Tools ----
  group(["json-formatter"], def(J, J, ["indent", "sortKeys"])),
  group(["json-minifier"], def(J, J, ["sortKeys"])),
  group(["json-to-yaml"], def(J, YAML, ["indent", "sortKeys"])),
  group(["yaml-to-json"], def(YAML, J, ["indent", "sortKeys"])),
  group(["json-to-csv"], def(J, CSV, ["delimiter", "flatten", "escapeFormulas"])),
  group(["csv-to-json"], def(CSV, J, ["delimiter", "header", "inferTypes", "indent"])),
  group(["sql-formatter"], def(SQL, SQL, ["dialect", "keywordCase", "indent", "stripComments"])),
  group(["base64-encoder"], def(X, X, ["urlSafe", "padding", "lineWrap", "dataUri"])),
  group(["base64-decoder"], def(X, X, ["output", "charset"])),
  group(["url-encoder", "url-decoder"], def(X, X, ["mode"])),
  group(["hash-generator"], def(X, X, ["algorithm", "encoding", "uppercase"])),
  group(["uuid-generator"], def(X, X, ["version", "count", "hyphens", "uppercase"])),
  group(["password-generator"], def(X, X, ["mode", "length", "count", "uppercase", "digits", "symbols"])),
  group(["regex-tester"], def(X, J, ["replacement", "global", "ignoreCase", "multiline"])),
  group(["text-diff-checker"], def(X, X, ["ignoreWhitespace", "ignoreCase", "trimLines", "contextLines"])),
  group(["case-converter"], def(X, X, ["case", "perLine"])),
  group(["word-char-byte-counter"], def(X, J, [])),
  group(["lorem-ipsum-generator"], def(X, X, ["unit", "count", "format", "startWithLorem"])),
  group(["unix-timestamp-converter"], def(X, J, ["unit", "timezone"])),
  group(["cron-expression-parser"], def(X, J, ["count", "startFrom"])),
];

/** Every slug this file configures, without the pilot (json-to-typescript lives in screens/json.ts). */
export const JSON_DEVELOPER_SLUGS = JSON_DEVELOPER_SCREENS.flatMap((e) => e.slugs);

for (const { slugs, ...screen } of JSON_DEVELOPER_SCREENS) {
  for (const slug of slugs) {
    const own: ToolScreen = { ...screen };
    if (own.basicOptions && own.basicOptions.length === 0) delete own.basicOptions;
    registerToolScreen(slug, own);
  }
}

// Results that are JSON can go straight into these tools (the receiving tool fills its first box).
registerSendTargets("json", [
  { slug: "json-viewer", label: "JSON Viewer" },
  { slug: "json-validator", label: "JSON Validator" },
  { slug: "jsonpath-tester", label: "JSONPath Tester" },
  { slug: "json-to-json-schema", label: "JSON to JSON Schema" },
  { slug: "json-sort-keys", label: "JSON Sort Keys" },
  { slug: "json-flatten", label: "JSON Flatten" },
  { slug: "json-to-xml", label: "JSON to XML" },
  { slug: "json-to-markdown", label: "JSON to Markdown" },
  { slug: "json-to-zod", label: "JSON to Zod" },
  { slug: "json-diff", label: "JSON Diff" },
]);
