/* Works out a sensible layout for any tool from its category definition and engine, so every tool gets the new workspace. */
import type { OptionField, ToolDetail } from "@/features/categories";
import type { ClientTool } from "@/tools/types";
import { isLiveTool, isRegenerate } from "./run-policy";
import type { CodeLanguage, FileRules, InputSpec, ToolScreen, ToolShape } from "./types";

export type EngineTraits = Pick<ClientTool, "liveRun" | "hideTextInput" | "fileAccept">;

const BASIC_COUNT = 4;
/** A form-result tool with at most this many fields shows them all in the form. */
export const SMALL_FORM = 6;

/** Syntax tint guessed from the tool's slug: json-to-typescript reads JSON and writes TypeScript. */
export function languagesFor(slug: string): { input: CodeLanguage; output: CodeLanguage } {
  const to = slug.match(/^(.+?)-to-(.+)$/);
  const lang = (s: string): CodeLanguage => {
    if (/^(json5|jsonc|jsonl|jsonlines|ndjson)/.test(s)) return "code";
    if (s.startsWith("json")) return "json";
    if (s.startsWith("yaml")) return "yaml";
    if (s.startsWith("sql")) return "sql";
    if (s.startsWith("csv")) return "csv";
    if (s.startsWith("html")) return "html";
    if (s.startsWith("markdown")) return "markdown";
    if (s.startsWith("typescript")) return "typescript";
    if (
      /^(javascript|java|python|go|kotlin|dart|csharp|cpp|php|rust|swift|ruby|scala|c|zod|graphql|protobuf|mongoose|jsdoc|prisma|xml|toml)/.test(
        s,
      )
    )
      return "code";
    return "text";
  };
  if (to) return { input: lang(to[1]), output: lang(to[2]) };
  const own = lang(slug);
  return { input: own, output: own };
}

function fileRulesFor(detail: ToolDetail, engine?: EngineTraits | null): FileRules | null {
  const spec = detail.definition.files;
  const engineAccept = engine?.fileAccept
    ? engine.fileAccept
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean)
    : [];
  const accept = engineAccept.length ? engineAccept : (spec?.accept ?? []);
  if (!accept.length) return null;
  return { label: spec?.label ?? "File", accept, min: spec?.min ?? 1, max: spec?.max ?? 1 };
}

/** A form-result field is an "input" when it is required or when it is a free value (number, text, colour, …). */
const isFormInput = (f: OptionField) => f.required === true || (f.type !== "select" && f.type !== "boolean");

/** Works out the screen shape (inputs, options, outputs) of a tool. */
export function inferShape(detail: ToolDetail, engine?: EngineTraits | null, screen?: ToolScreen): ToolShape {
  const { tool, definition } = detail;
  const fields = definition.options ?? [];
  const files = screen?.textOnly ? null : fileRulesFor(detail, engine);
  const engineCode = tool.engineCode || tool.slug;

  const inputs: InputSpec[] = [];
  if (!files) {
    if (engine && !engine.hideTextInput) inputs.push({ id: "text", kind: "text" });
    for (const f of fields) if (f.type === "textarea") inputs.push({ id: `field:${f.name}`, kind: "field", field: f });
  }
  const inputNames = new Set(inputs.flatMap((i) => (i.kind === "field" ? [i.field.name] : [])));

  // A screen that names its form fields is a form, even when one of them is a multi-line note: the editor layout would hide the rest.
  const layout = screen?.layout ?? (files ? "file-batch" : inputs.length > 0 && !screen?.formFields ? "editor-output" : "form-result");

  let formFields: OptionField[] = [];
  let inlineFields: OptionField[] = [];
  let optionFields = fields.filter((f) => !inputNames.has(f.name));
  if (layout === "form-result") {
    const inputsOnly = fields.filter(isFormInput);
    // A small tool shows every field in its form (a calculator's "mode" is as much an input as its numbers).
    // A bigger one keeps free inputs in the form and tucks the settings into the Options popover.
    // A tool of only selects and switches (a generator) has no free inputs: its options are the form.
    formFields = fields.length <= SMALL_FORM || inputsOnly.length === 0 ? fields : inputsOnly;
    // A screen may choose the form fields itself.
    if (screen?.formFields === "all") formFields = fields;
    else if (screen?.formFields) {
      const wanted = new Set(screen.formFields);
      formFields = fields.filter((f) => wanted.has(f.name));
    }
    const formNames = new Set(formFields.map((f) => f.name));
    optionFields = fields.filter((f) => !formNames.has(f.name));
  } else {
    inlineFields = optionFields.filter(
      (f) => (f.required === true || screen?.inlineOptions?.includes(f.name) === true) && f.type !== "textarea",
    );
    const inlineNames = new Set(inlineFields.map((f) => f.name));
    optionFields = optionFields.filter((f) => !inlineNames.has(f.name));
  }

  // A screen can pull settings out of the popover: inline (the layout renders them) or into its own panels.
  const inlineNames = new Set(screen?.inlineOptions ?? []);
  const panelNames = new Set(screen?.panelOptions ?? []);
  if (inlineNames.size > 0 && layout !== "form-result") {
    const moved = optionFields.filter((f) => inlineNames.has(f.name));
    inlineFields = [...inlineFields, ...moved].sort((a, b) => fields.indexOf(a) - fields.indexOf(b));
    optionFields = optionFields.filter((f) => !inlineNames.has(f.name));
  }
  if (panelNames.size > 0) {
    formFields = formFields.filter((f) => !panelNames.has(f.name));
    inlineFields = inlineFields.filter((f) => !panelNames.has(f.name));
    optionFields = optionFields.filter((f) => !panelNames.has(f.name));
  }

  const langs = languagesFor(tool.slug);
  const basicNames = screen?.basicOptions ?? optionFields.slice(0, BASIC_COUNT).map((f) => f.name);

  return {
    layout,
    inputs,
    formFields,
    inlineFields,
    optionFields,
    basicNames,
    files,
    live:
      screen?.live ??
      isLiveTool({ slug: tool.slug, engineCode, categorySlug: tool.categorySlug, liveRun: engine?.liveRun, hasFiles: Boolean(files) }),
    regenerate: screen?.regenerate ?? isRegenerate(tool.slug),
    inputLanguage: screen?.inputLanguage ?? langs.input,
    outputLanguage: screen?.outputLanguage ?? langs.output,
  };
}
