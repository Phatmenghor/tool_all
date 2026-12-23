/* Types of a tool's documentation: one typed ToolDoc per tool, every text in English and Khmer. */

/** A piece of content in both languages (content data, not UI chrome). */
export interface DocText {
  en: string;
  kh: string;
}

/** One option / input field of the tool. */
export interface DocField {
  name: string;
  description: DocText;
  /** Default value as shown to the reader. */
  default?: string;
  /** Allowed values (enum members, ranges). */
  allowed?: string[];
}

/** A copyable example (config, command, input sample). */
export interface DocExample {
  title: DocText;
  description?: DocText;
  /** The code or command shown in the highlighted block and copied by the copy button. */
  code: string;
  language?: DocCodeLanguage;
  /** Expected output or result, shown below the code. */
  output?: string;
  /** Set on nginx examples that `scripts/verify-nginx-doc-examples.mjs` checks with a real `nginx -t`. */
  verify?: boolean;
}

export type DocCodeLanguage = "json" | "yaml" | "sql" | "csv" | "html" | "markdown" | "typescript" | "code" | "text" | "nginx" | "bash";

/** A symptom with its cause and fix. */
export interface DocError {
  problem: DocText;
  cause: DocText;
  fix: DocText;
}

/** Version or module compatibility row (e.g. nginx version, module, edition). */
export interface DocCompatibility {
  name: string;
  support: DocText;
  note?: DocText;
}

/** A command that proves the result works (e.g. `nginx -t`). */
export interface DocCommand {
  label: DocText;
  command: string;
  language?: DocCodeLanguage;
}

export interface DocLink {
  label: DocText;
  url: string;
}

/** Full documentation of one tool (plan section 4). */
export interface ToolDoc {
  slug: string;
  overview: DocText;
  purpose: DocText;
  whenToUse: DocText;
  steps: DocText[];
  fields: DocField[];
  examples: { basic: DocExample[]; advanced: DocExample[] };
  useCases: DocText[];
  bestPractices: DocText[];
  errors: DocError[];
  security: DocText[];
  compatibility: DocCompatibility[];
  verify: DocCommand[];
  links: DocLink[];
  /** Slugs of related tools. */
  related: string[];
  /** Questions and answers (the fallback doc carries the database FAQs here). */
  faq?: { question: DocText; answer: DocText }[];
  /** Known limits of the tool. */
  limitations?: DocText[];
}

export type DocLocale = "en" | "kh";

/** Where a documentation came from: hand-written (registry) or derived from the database content. */
export type DocSource = "registry" | "fallback";

/** The tool page tabs. */
export type ToolTab = "tool" | "docs" | "examples";
