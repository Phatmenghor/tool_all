"use client";

/* Workspace layout and result pane for JWT Tools: bilingual enrichment, empty-select safety, mode-aware options and dynamic highlighting. */
import { useMemo } from "react";
import { FormResultLayout } from "../../layouts/form-result";
import type { CodeLanguage, LayoutProps, ToolSession, ToolShape } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";
import { JwtInput } from "./input";
import {
  adaptJwtValuesForUi,
  emptySentinelFieldsOf,
  enrichJwtShape,
  filterVisibleJwtFields,
  unadaptJwtValueFromUi,
  unadaptJwtValuesFromUi,
} from "./labels";

/** Form layout for JWT tools: enriches labels/help, translates optional-empty select values safely and wires custom input/result panes. */
export function JwtFormLayout(props: LayoutProps) {
  const { detail, shape, session } = props;
  const slug = detail.tool.slug;

  const enrichedShape = useMemo(() => enrichJwtShape(shape, slug), [shape, slug]);
  const sentinelFields = useMemo(() => emptySentinelFieldsOf(enrichedShape), [enrichedShape]);
  const allFields = useMemo(
    () => [...enrichedShape.formFields, ...enrichedShape.optionFields],
    [enrichedShape.formFields, enrichedShape.optionFields],
  );

  const adaptedSession = useMemo<ToolSession>(() => {
    if (sentinelFields.size === 0) return session;
    return {
      ...session,
      values: adaptJwtValuesForUi(session.values, sentinelFields),
      setValues: (next) => session.setValues(unadaptJwtValuesFromUi(next, sentinelFields)),
      setValue: (name, value) => session.setValue(name, unadaptJwtValueFromUi(name, value, sentinelFields)),
    };
  }, [session, sentinelFields]);

  const visibleOptionFields = useMemo(
    () => filterVisibleJwtFields(slug, enrichedShape.optionFields, session.values, allFields),
    [slug, enrichedShape.optionFields, session.values, allFields],
  );

  const layoutShape = useMemo<ToolShape>(
    () =>
      visibleOptionFields.length === enrichedShape.optionFields.length
        ? enrichedShape
        : { ...enrichedShape, optionFields: visibleOptionFields },
    [enrichedShape, visibleOptionFields],
  );

  return (
    <FormResultLayout
      {...props}
      shape={layoutShape}
      session={adaptedSession}
      screen={{
        ...props.screen,
        panels: {
          ...props.screen?.panels,
          input: JwtInput,
          output: JwtResultPane,
        },
      }}
    />
  );
}

const RESULT_MIME_LANGUAGE = new Map<string, CodeLanguage>([
  ["application/json", "json"],
  ["text/yaml", "yaml"],
  ["application/yaml", "yaml"],
  ["application/x-yaml", "yaml"],
  ["text/typescript", "typescript"],
  ["application/typescript", "typescript"],
  ["text/javascript", "code"],
  ["application/javascript", "code"],
  ["text/x-python", "code"],
  ["text/x-php", "code"],
  ["text/x-go", "code"],
  ["text/x-ruby", "code"],
  ["text/x-rust", "code"],
  ["text/x-shellscript", "code"],
  ["text/x-java-source", "code"],
  ["text/x-csharp", "code"],
  ["text/x-kotlin", "code"],
]);

const RESULT_EXT_LANGUAGE = new Map<string, CodeLanguage>([
  ["json", "json"],
  ["yml", "yaml"],
  ["yaml", "yaml"],
  ["ts", "typescript"],
  ["tsx", "typescript"],
  ["js", "code"],
  ["mjs", "code"],
  ["cjs", "code"],
  ["java", "code"],
  ["py", "code"],
  ["cs", "code"],
  ["php", "code"],
  ["go", "code"],
  ["kt", "code"],
  ["rb", "code"],
  ["rs", "code"],
  ["sh", "code"],
  ["conf", "code"],
  ["properties", "text"],
  ["hex", "text"],
]);

const PROPERTIES_LINE_RE = /^(?:#[^\n]*\r?\n)*\s*[A-Za-z0-9_.-]+\s*=/;

function looksLikeJson(text: string | undefined): boolean {
  const trimmed = text?.trim();
  if (!trimmed || (trimmed[0] !== "{" && trimmed[0] !== "[")) return false;
  try {
    JSON.parse(trimmed);
    return true;
  } catch {
    return false;
  }
}

/** Derives syntax highlighting from the emitted file MIME type, extension and content (e.g. YAML vs .properties, encode text vs decode JSON). */
export function resolveJwtOutputLanguage(
  file: { name?: string; mime?: string } | undefined,
  text: string | undefined,
  fallback: CodeLanguage,
): CodeLanguage {
  const mime = file?.mime?.split(";")[0]?.trim().toLowerCase() ?? "";
  const byMime = RESULT_MIME_LANGUAGE.get(mime);
  if (byMime) return byMime;

  const rawName = file?.name?.trim().toLowerCase() ?? "";
  const baseName = rawName.split("/").pop() ?? rawName;
  const ext = baseName.includes(".") ? (baseName.split(".").pop() ?? "") : "";

  if ((ext === "yml" || ext === "yaml") && text && PROPERTIES_LINE_RE.test(text.trim())) {
    return "text";
  }

  const byExt = RESULT_EXT_LANGUAGE.get(ext);
  if (byExt) return byExt;

  if (ext === "txt" || (!ext && fallback === "text")) {
    return looksLikeJson(text) ? "json" : "text";
  }

  return fallback;
}

/** Result pane for JWT tools: aligns CodeView syntax highlighting with the actual emitted output format. */
export function JwtResultPane(props: LayoutProps) {
  const outputLanguage = resolveJwtOutputLanguage(
    props.runner.output?.file,
    props.runner.output?.text,
    props.shape.outputLanguage,
  );
  return <ResultPane {...props} shape={{ ...props.shape, outputLanguage }} />;
}
