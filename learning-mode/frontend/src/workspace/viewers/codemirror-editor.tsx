"use client";

/* CodeMirror 6 editor: language-aware highlighting, line numbers, search, undo and an error-line marker. Colours come from
 * the --code-* variables, so a theme change repaints at once. Loaded on demand by code-field.tsx. */
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { sql } from "@codemirror/lang-sql";
import { yaml } from "@codemirror/lang-yaml";
import { bracketMatching, HighlightStyle, indentOnInput, syntaxHighlighting } from "@codemirror/language";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState, RangeSetBuilder, type Extension } from "@codemirror/state";
import {
  Decoration,
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder as placeholderExtension,
  type DecorationSet,
} from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import type { CodeLanguage } from "../lib/types";
import type { CodeEditorProps } from "./code-editor";

const LANGUAGES: Partial<Record<CodeLanguage, () => Extension>> = {
  json: () => json(),
  yaml: () => yaml(),
  sql: () => sql(),
  html: () => html(),
  markdown: () => markdown(),
  typescript: () => javascript({ typescript: true, jsx: true }),
  code: () => javascript({ typescript: true, jsx: true }),
};

const color = (name: string) => ({ color: `var(--code-${name})` });

const HIGHLIGHT = HighlightStyle.define([
  { tag: t.propertyName, ...color("key") },
  { tag: [t.string, t.special(t.string)], ...color("string") },
  { tag: t.number, ...color("number") },
  { tag: t.bool, ...color("true") },
  { tag: t.null, ...color("null") },
  { tag: [t.keyword, t.modifier, t.operatorKeyword], ...color("keyword") },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], ...color("function") },
  { tag: t.typeName, ...color("type") },
  { tag: t.className, ...color("class") },
  { tag: t.constant(t.variableName), ...color("constant") },
  { tag: t.variableName, ...color("variable") },
  { tag: t.operator, ...color("operator") },
  { tag: [t.punctuation, t.separator], ...color("punct") },
  { tag: [t.brace, t.squareBracket, t.paren], ...color("brace") },
  { tag: t.comment, ...color("comment"), fontStyle: "italic" },
  { tag: t.regexp, ...color("regexp") },
  { tag: t.meta, ...color("annotation") },
  { tag: t.tagName, ...color("tag") },
  { tag: t.attributeName, ...color("attr") },
  { tag: t.attributeValue, ...color("attr-value") },
  { tag: t.heading, ...color("key"), fontWeight: "600" },
  { tag: t.invalid, ...color("error") },
]);

const THEME = EditorView.theme({
  "&": { height: "100%", backgroundColor: "var(--code-bg)", color: "var(--code-fg)", fontSize: "15px" },
  "&.cm-focused": { outline: "2px solid hsl(var(--ring))", outlineOffset: "-2px" },
  ".cm-scroller": { fontFamily: "var(--font-mono), var(--font-khmer), monospace", lineHeight: "26px" },
  ".cm-content": { caretColor: "var(--code-cursor)", padding: "8px 0" },
  ".cm-line": { padding: "0 14px" },
  ".cm-cursor": { borderLeftColor: "var(--code-cursor)", borderLeftWidth: "2px" },
  ".cm-gutters": {
    backgroundColor: "var(--code-gutter)",
    color: "var(--code-line-number)",
    borderRight: "1px solid var(--code-gutter-border)",
  },
  ".cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--code-active-line) 60%, transparent)" },
  ".cm-activeLineGutter": { backgroundColor: "var(--code-active-line)", color: "var(--code-line-number-active)" },
  "& .cm-selectionBackground, &.cm-focused .cm-selectionBackground": { backgroundColor: "var(--code-selection) !important" },
  "&.cm-focused .cm-matchingBracket": { backgroundColor: "var(--code-bracket)" },
  ".cm-searchMatch, .cm-selectionMatch": { backgroundColor: "var(--code-search)" },
  ".cm-placeholder": { color: "var(--code-placeholder)" },
  ".cm-errorLine": { backgroundColor: "hsl(var(--destructive) / 0.16)" },
  ".cm-panels": { backgroundColor: "var(--code-gutter)", color: "var(--code-fg)", borderColor: "var(--code-gutter-border)" },
});

function errorLineExtension(line: number | null | undefined): Extension {
  return EditorView.decorations.compute(["doc"], (state): DecorationSet => {
    const builder = new RangeSetBuilder<Decoration>();
    if (line && line > 0 && line <= state.doc.lines) {
      const at = state.doc.line(line).from;
      builder.add(at, at, Decoration.line({ class: "cm-errorLine" }));
    }
    return builder.finish();
  });
}

export function CodeMirrorEditor({
  value,
  onChange,
  language = "text",
  placeholder,
  errorLine,
  readOnly,
  disabled,
  maxLength,
  id,
  autoFocus,
  className,
  ...aria
}: CodeEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const changed = useRef(onChange);
  const config = useRef(new Compartment());
  useEffect(() => {
    changed.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!host.current) return;
    const editor = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          history(),
          drawSelection(),
          indentOnInput(),
          bracketMatching(),
          highlightSelectionMatches(),
          search({ top: true }),
          // Tab is left to the browser so keyboard users can move out of the editor; Ctrl/Cmd+] indents.
          keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
          EditorView.lineWrapping,
          syntaxHighlighting(HIGHLIGHT),
          THEME,
          config.current.of([]),
          EditorView.updateListener.of((update) => {
            const external = update.transactions.some((tr) => tr.isUserEvent("external"));
            if (update.docChanged && !external) changed.current(update.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = editor;
    if (autoFocus) editor.focus();
    return () => {
      editor.destroy();
      view.current = null;
    };
    // the document is created once; later values are synced below
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the editor is created once; later values are synced by the effect below
  }, []);

  const label = aria["aria-label"];
  const describedBy = aria["aria-describedby"];
  useEffect(() => {
    const locked = Boolean(readOnly || disabled);
    const attributes: Record<string, string> = { "data-testid": "code-editor-input", spellcheck: "false", autocapitalize: "off" };
    if (id) attributes.id = id;
    if (label) attributes["aria-label"] = label;
    if (describedBy) attributes["aria-describedby"] = describedBy;
    if (locked) attributes["aria-readonly"] = "true";
    view.current?.dispatch({
      effects: config.current.reconfigure([
        LANGUAGES[language]?.() ?? [],
        EditorState.readOnly.of(locked),
        EditorView.editable.of(!disabled),
        EditorView.contentAttributes.of(attributes),
        placeholder ? placeholderExtension(placeholder) : [],
        errorLineExtension(errorLine),
        maxLength ? EditorState.transactionFilter.of((tr) => (tr.newDoc.length > maxLength && tr.isUserEvent("input") ? [] : tr)) : [],
      ]),
    });
  }, [language, readOnly, disabled, placeholder, errorLine, maxLength, id, label, describedBy]);

  useEffect(() => {
    const editor = view.current;
    if (!editor || editor.state.doc.toString() === value) return;
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value }, userEvent: "external" });
  }, [value]);

  return <div ref={host} className={cn("h-full min-h-0 overflow-hidden", className)} data-testid="code-editor" />;
}
