/* The 16 AI & Prompt Engineering Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/ai-prompt-utilities.json); this file only classifies slugs. */

export type PromptGroup = "estimate" | "build" | "check";

const PROMPT_GROUPS: Record<PromptGroup, readonly string[]> = {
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

export function promptGroupOf(slug: string): PromptGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}
