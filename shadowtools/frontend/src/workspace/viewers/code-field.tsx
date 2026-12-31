"use client";

/* The editor tools use: CodeMirror once it has loaded, the plain tinted textarea until then (same size, so nothing jumps). */
import { lazy, Suspense } from "react";
import { CodeEditor, type CodeEditorProps } from "./code-editor";

const CodeMirrorEditor = lazy(() => import("./codemirror-editor").then((m) => ({ default: m.CodeMirrorEditor })));

/* jsdom has no layout for CodeMirror: unit tests use the textarea, and codemirror-editor.test.tsx covers the editor itself. */
const RICH = process.env.NODE_ENV !== "test";

export function CodeField(props: CodeEditorProps) {
  if (!RICH) return <CodeEditor {...props} />;
  return (
    <Suspense fallback={<CodeEditor {...props} />}>
      <CodeMirrorEditor {...props} />
    </Suspense>
  );
}
