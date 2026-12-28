/* Shared types for the tool workspace. */
import type { ReactNode } from "react";
import type { OptionField, ToolDetail } from "@/features/categories";
import type { ClientTool, ClientToolOutput } from "@/tools/types";
import type { OptionValues } from "@/components/tools/options-form";

type LayoutId = "editor-output" | "form-result" | "file-batch";

/** What an input editor edits: the engine's main text, or one of the tool's textarea options. */
export type InputSpec = { id: string; kind: "text" } | { id: string; kind: "field"; field: OptionField };

export interface FileRules {
  label: string;
  accept: string[];
  min: number;
  max: number;
}

/** Everything the workspace needs to know about a tool, worked out once from its category definition and engine. */
export interface ToolShape {
  layout: LayoutId;
  inputs: InputSpec[];
  /** Fields shown as a form in the input pane (form-result layout). */
  formFields: OptionField[];
  /** Required fields that must stay in view (a regex pattern, a file tool's required setting): shown above the editor or files, never in the popover. */
  inlineFields: OptionField[];
  /** Fields shown in the options popover. */
  optionFields: OptionField[];
  /** Names of the options shown first in the popover; the rest sit under "More options". */
  basicNames: string[];
  files: FileRules | null;
  live: boolean;
  regenerate: boolean;
  /** Syntax tint for the input and output editors. */
  inputLanguage: CodeLanguage;
  outputLanguage: CodeLanguage;
}

export type CodeLanguage = "json" | "yaml" | "sql" | "csv" | "html" | "markdown" | "typescript" | "code" | "text";

export interface ToolSession {
  text: string;
  setText: (v: string) => void;
  values: OptionValues;
  setValues: (v: OptionValues) => void;
  setValue: (name: string, v: string | number | boolean | undefined) => void;
  files: File[];
  setFiles: (f: File[]) => void;
  resetAll: () => void;
  /** How often Clear was pressed: the result of a manual run goes away with it, even when only fields were filled. */
  resetCount?: number;
  resetOptions: () => void;
  changedCount: number;
  /** Text of one input by id ("text" or "field:<name>"). */
  inputText: (id: string) => string;
  setInputText: (id: string, v: string) => void;
  /** Link for the current options and small text inputs; null on the server. */
  buildShare: () => { url: string; inputsDropped: boolean } | null;
}

export interface RunState {
  output: ClientToolOutput | null;
  error: string | null;
  running: boolean;
  progress: number;
  detail: string | null;
  doneSec: string | null;
  stale: boolean;
  run: () => void;
  cancel: () => void;
  /** Why the tool cannot run yet (a missing required option or file), or null. */
  reason: string | null;
  /** The main text is longer than the browser-only limit. */
  tooLong: boolean;
}

/** Props every layout receives. */
export interface LayoutProps {
  detail: ToolDetail;
  engine: ClientTool;
  shape: ToolShape;
  session: ToolSession;
  runner: RunState;
  examples: { label: string; text: string; options?: Record<string, unknown> }[];
  /** Fill the inputs with a sample (the first example, or the options' own example texts). Null when the tool has none. */
  onSample: (() => void) | null;
  applyExample: (index: number) => void;
  /** The matching ToolScreen, for panel overrides. */
  screen?: ToolScreen;
  previewMode: boolean;
}

/** A tool screen: which layout to use and which panels to replace. Everything is optional. */
export interface ToolScreen {
  layout?: LayoutId;
  /** Replace the whole layout with your own component. */
  Layout?: (props: LayoutProps) => ReactNode;
  /** Replace single panels of the chosen layout. */
  panels?: Partial<{
    input: (props: LayoutProps) => ReactNode;
    inputNotice: (props: LayoutProps) => ReactNode;
    output: (props: LayoutProps) => ReactNode;
    options: (props: LayoutProps) => ReactNode;
  }>;
  /** form-result only: which option fields sit in the form ("all" or a list of names); the rest go to the Options popover. */
  formFields?: string[] | "all";
  /** Option names to show first in the popover (the rest go under "More options"). */
  basicOptions?: string[];
  /** Options shown inline above the editor or files instead of in the popover (for the settings that decide what the tool does, such as a query or pointer). */
  inlineOptions?: string[];
  /** Options rendered by this screen's own panels: kept out of the popover and the inline block. */
  panelOptions?: string[];
  inputLanguage?: CodeLanguage;
  outputLanguage?: CodeLanguage;
  /** Syntax tint for single inputs, by option name; overrides `inputLanguage` for those editors (a second box that is not JSON). */
  fieldLanguages?: Record<string, CodeLanguage>;
  live?: boolean;
  /** Keep a Regenerate button next to live results (random output). Defaults to the slug-based guess. */
  regenerate?: boolean;
  /** Treat the tool as a text tool even when its definition lists an optional file: the pasted text is the input. */
  textOnly?: boolean;
  /** Fall back to the previous page instead of the new workspace (use only while a family is not migrated). */
  legacy?: boolean;
}
