export interface ClientBatchItem {
  input: string;
  status: "ok" | "error";
  outputName?: string;
  mime?: string;
  sizeBytes?: number;
  blob?: Blob;
  text?: string;
  summary?: string;
  error?: string;
}

export interface ClientToolOutput {
  text?: string;
  html?: string;
  /** A structured report (calculators, converters, …) shown with the same KeyValueReport as server JSON results. */
  json?: Record<string, unknown>;
  file?: { name: string; content: string | Blob; mime: string };
  stats?: { label: string; value: string | number }[];
  meta?: Record<string, unknown>;
  /** Per-file results and errors when a batch runs across multiple uploaded files. */
  items?: ClientBatchItem[];
}

export interface ClientToolInput {
  text: string;
  options: Record<string, unknown>;
  files?: File[];
  onProgress?: (percent: number, detail?: string) => void;
  /** Aborted when the user cancels, runs again or leaves; engines that can stop their work listen to it. */
  signal?: AbortSignal;
}

interface ClientToolExample {
  label: string;
  text: string;
  options?: Record<string, unknown>;
}

export interface ClientTool {
  engineCode: string;
  /** Optional sample inputs shown as quick-fill chips. */
  examples?: ClientToolExample[];
  /** If true, re-run automatically whenever input or options change. */
  liveRun?: boolean;
  inputPlaceholder?: string;
  inputLabel?: string;
  outputLabel?: string;
  downloadFilename?: string;
  /** Hide main textarea when all inputs are structured option fields (e.g. calculators). */
  hideTextInput?: boolean;
  /** Optional local file picker (e.g. ".pdf") for browser-only viewers. */
  fileAccept?: string;
  /** Pure browser-side processor — never makes network calls with user data. */
  run: (input: ClientToolInput) => Promise<ClientToolOutput> | ClientToolOutput;
}
