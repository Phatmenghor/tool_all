/* The 16 AI & Prompt Engineering Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The catalog itself lives in the backend (catalog/ai-prompt-utilities.json); this file only classifies slugs. */

export type PromptGroup = "estimate" | "build" | "check";

export const PROMPT_GROUPS: Record<PromptGroup, readonly string[]> = {
  estimate: [
    "llm-token-context-window-estimator",
    "llm-api-cost-throughput-calculator",
    "embedding-vector-storage-calculator",
    "llm-context-price-comparison-matrix",
  ],
  build: [
    "prompt-template-variable-expander",
    "chat-transcript-json-markdown-converter",
    "structured-output-json-schema-builder",
    "xml-tag-prompt-wrapper",
    "rag-text-chunker-preview",
    "few-shot-example-formatter",
    "csv-to-prompt-jsonl-builder",
    "prompt-whitespace-token-compressor",
  ],
  check: [
    "finetuning-jsonl-validator-counter",
    "prompt-ab-diff-comparator",
    "prompt-pii-secret-scrubber",
    "tool-function-calling-schema-validator",
  ],
};

const GROUP_BY_SLUG = new Map<string, PromptGroup>(
  (Object.entries(PROMPT_GROUPS) as [PromptGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const PROMPT_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function promptGroupOf(slug: string): PromptGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "llm-token-context-window-estimator" -> "llmTokenContextWindowEstimator": the key stem used for per-tool extra guide copy (guide.prompt.x.<stem>). */
export function promptExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
