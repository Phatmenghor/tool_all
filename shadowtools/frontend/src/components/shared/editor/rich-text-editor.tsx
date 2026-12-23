"use client";

/* Rich-text editor (TipTap) for tool guides and FAQs. Keeps a clean formatting toolbar while preserving
 * any existing `rt-*` classes and callout HTML allowed by the backend sanitizer. */
import { useEffect, useState } from "react";
import { AppTextarea } from "@/components/custom/app-textarea";
import { AppToggleButton } from "@/components/custom/app-toggle-button";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import {
  Bold,
  Code,
  FileCode2,
  Heading2,
  Heading3,
  Info,
  Italic,
  Lightbulb,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Redo2,
  TriangleAlert,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { Callout, RtSpan } from "./rt-extensions";

export interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  disabled?: boolean;
  /** Accessible name for the editing area. */
  label?: string;
}

function Btn({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <AppToggleButton
      title={label}
      aria-label={label}
      active={!!active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="inline-flex h-8 min-h-0 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
      activeClassName="bg-primary/10 text-primary"
    >
      {children}
    </AppToggleButton>
  );
}
const Sep = () => <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />;

export function RichTextEditor({ value, onChange, placeholder, minHeight = 160, disabled, label }: RichTextEditorProps) {
  const { t } = useOptionalI18n();
  const [source, setSource] = useState(false);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    content: value || "",
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: { openOnClick: false, autolink: false, HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" } },
      }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder: placeholder ?? "" }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      RtSpan,
      Callout,
    ],
    editorProps: {
      attributes: {
        class: "rt-content prose prose-sm max-w-none px-3 py-2.5 text-foreground outline-none dark:prose-invert",
        "aria-label": label ?? t("common.richText"),
        role: "textbox",
        "aria-multiline": "true",
      },
    },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? "" : e.getHTML()),
  });

  // external value changes (switching record, reset) -> editor
  useEffect(() => {
    if (!editor) return;
    const current = editor.isEmpty ? "" : editor.getHTML();
    if ((value || "") !== current) editor.commands.setContent(value || "", { emitUpdate: false });
  }, [value, editor]);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [disabled, editor]);

  if (!editor)
    return (
      <div
        className="w-full rounded-xl border border-[var(--border-subtle-hex)] bg-[var(--bg-surface)]"
        style={{ minHeight }}
        aria-busy="true"
      />
    );
  const c = () => editor.chain().focus();
  const off = !!disabled || source;

  const addLink = () => {
    const prev = (editor.getAttributes("link").href as string | undefined) ?? "";
    const url = window.prompt(t("admin.toolStudio.editor.linkPrompt"), prev);
    if (url === null) return;
    if (url.trim() === "") c().extendMarkRange("link").unsetLink().run();
    else if (/^(https?:\/\/|mailto:)/i.test(url.trim())) c().extendMarkRange("link").setLink({ href: url.trim() }).run();
  };

  return (
    <div
      className={cn(
        "w-full overflow-hidden rounded-xl border border-[var(--border-subtle-hex)] bg-[var(--bg-surface)] focus-within:ring-2 focus-within:ring-ring/40",
        disabled && "opacity-70",
      )}
      data-testid="rich-text-editor"
    >
      <div
        className="flex flex-wrap items-center gap-0.5 border-b border-[var(--border-subtle-hex)] bg-muted/40 px-2 py-1.5"
        role="toolbar"
        aria-label={t("admin.toolStudio.editor.toolbar")}
      >
        <Btn label={t("admin.toolStudio.editor.undo")} onClick={() => c().undo().run()} disabled={off || !editor.can().undo()}>
          <Undo2 className="h-4 w-4" />
        </Btn>
        <Btn label={t("admin.toolStudio.editor.redo")} onClick={() => c().redo().run()} disabled={off || !editor.can().redo()}>
          <Redo2 className="h-4 w-4" />
        </Btn>
        <Sep />
        <Btn
          label={t("admin.toolStudio.editor.paragraph")}
          active={editor.isActive("paragraph")}
          disabled={off}
          onClick={() => c().setParagraph().run()}
        >
          <Pilcrow className="h-4 w-4" />
        </Btn>
        <Btn
          label="H2"
          active={editor.isActive("heading", { level: 2 })}
          disabled={off}
          onClick={() => c().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="h-4 w-4" />
        </Btn>
        <Btn
          label="H3"
          active={editor.isActive("heading", { level: 3 })}
          disabled={off}
          onClick={() => c().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 className="h-4 w-4" />
        </Btn>
        <Sep />
        <Btn
          label={t("admin.toolStudio.editor.bold")}
          active={editor.isActive("bold")}
          disabled={off}
          onClick={() => c().toggleBold().run()}
        >
          <Bold className="h-4 w-4" />
        </Btn>
        <Btn
          label={t("admin.toolStudio.editor.italic")}
          active={editor.isActive("italic")}
          disabled={off}
          onClick={() => c().toggleItalic().run()}
        >
          <Italic className="h-4 w-4" />
        </Btn>
        <Btn
          label={t("admin.toolStudio.editor.underline")}
          active={editor.isActive("underline")}
          disabled={off}
          onClick={() => c().toggleUnderline().run()}
        >
          <UnderlineIcon className="h-4 w-4" />
        </Btn>
        <Btn
          label={t("admin.toolStudio.editor.inlineCode")}
          active={editor.isActive("code")}
          disabled={off}
          onClick={() => c().toggleCode().run()}
        >
          <Code className="h-4 w-4" />
        </Btn>
        <Sep />
        <Btn
          label={t("admin.toolStudio.editor.bulletList")}
          active={editor.isActive("bulletList")}
          disabled={off}
          onClick={() => c().toggleBulletList().run()}
        >
          <List className="h-4 w-4" />
        </Btn>
        <Btn
          label={t("admin.toolStudio.editor.orderedList")}
          active={editor.isActive("orderedList")}
          disabled={off}
          onClick={() => c().toggleOrderedList().run()}
        >
          <ListOrdered className="h-4 w-4" />
        </Btn>
        <Sep />
        <Btn label={t("admin.toolStudio.editor.link")} active={editor.isActive("link")} disabled={off} onClick={addLink}>
          <Link2 className="h-4 w-4" />
        </Btn>
        <Btn
          label={t("admin.toolStudio.editor.calloutInfo")}
          active={editor.isActive("callout", { variant: "info" })}
          disabled={off}
          onClick={() => c().toggleCallout("info").run()}
        >
          <Info className="h-4 w-4" />
        </Btn>
        <Btn
          label={t("admin.toolStudio.editor.calloutTip")}
          active={editor.isActive("callout", { variant: "tip" })}
          disabled={off}
          onClick={() => c().toggleCallout("tip").run()}
        >
          <Lightbulb className="h-4 w-4" />
        </Btn>
        <Btn
          label={t("admin.toolStudio.editor.calloutWarn")}
          active={editor.isActive("callout", { variant: "warn" })}
          disabled={off}
          onClick={() => c().toggleCallout("warn").run()}
        >
          <TriangleAlert className="h-4 w-4" />
        </Btn>
        <span className="flex-1" />
        <Btn label={t("admin.toolStudio.editor.source")} active={source} disabled={!!disabled} onClick={() => setSource((s) => !s)}>
          <FileCode2 className="h-4 w-4" />
        </Btn>
      </div>
      {source ? (
        <AppTextarea
          aria-label={t("admin.toolStudio.editor.source")}
          spellCheck={false}
          value={value}
          disabled={disabled}
          onChange={(e) => {
            onChange(e.target.value);
            editor.commands.setContent(e.target.value, { emitUpdate: false });
          }}
          className="block min-h-0 w-full resize-y rounded-none border-0 bg-[var(--bg-surface)] p-3 font-mono text-xs text-foreground shadow-none outline-none hover:border-0 focus-visible:ring-0 md:text-xs"
          style={{ minHeight }}
        />
      ) : (
        <div style={{ minHeight }} className="w-full cursor-text bg-[var(--bg-surface)]" onClick={() => editor.chain().focus().run()}>
          <EditorContent editor={editor} />
        </div>
      )}
    </div>
  );
}
