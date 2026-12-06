"use client";

/* Rich-text editor (TipTap) for tool guides and FAQs. Output is plain HTML limited to what the backend HtmlSanitizerService allows:
 * standard tags + `rt-*` classes (colour / size / font / callout) + text-align. Used for EN and KH bodies. */
import { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Code, Code2, Heading2, Heading3, Heading4, Info, Italic, Link2, List, ListOrdered,
  Minus, Pilcrow, Quote, Redo2, Strikethrough, Table2, Underline as UnderlineIcon, Undo2, FileCode2, Lightbulb, TriangleAlert,
} from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { Callout, RtSpan, type RtGroup } from "./rt-extensions";

export interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  disabled?: boolean;
  /** Accessible name for the editing area. */
  label?: string;
}

const COLORS = [
  { cls: "", key: "default", swatch: "bg-foreground" },
  { cls: "rt-text-primary", key: "primary", swatch: "bg-primary" },
  { cls: "rt-text-success", key: "success", swatch: "bg-emerald-600" },
  { cls: "rt-text-warning", key: "warning", swatch: "bg-amber-600" },
  { cls: "rt-text-danger", key: "danger", swatch: "bg-red-600" },
  { cls: "rt-text-muted", key: "muted", swatch: "bg-muted-foreground" },
];

function Btn({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn("inline-flex h-8 min-h-0 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40", active && "bg-primary/10 text-primary")}
    >
      {children}
    </button>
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
      StarterKit.configure({ heading: { levels: [2, 3, 4] }, link: { openOnClick: false, autolink: false, HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" } } }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder: placeholder ?? "" }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      RtSpan,
      Callout,
    ],
    editorProps: { attributes: { class: "rt-content prose prose-sm max-w-none px-3 py-2 outline-none dark:prose-invert", "aria-label": label ?? "Rich text", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? "" : e.getHTML()),
  });

  // external value changes (switching record, reset) -> editor
  useEffect(() => {
    if (!editor) return;
    const current = editor.isEmpty ? "" : editor.getHTML();
    if ((value || "") !== current) editor.commands.setContent(value || "", { emitUpdate: false });
  }, [value, editor]);

  useEffect(() => { editor?.setEditable(!disabled); }, [disabled, editor]);

  if (!editor) return <div className="rounded-xl border border-border bg-muted/30" style={{ minHeight }} aria-busy="true" />;
  const c = () => editor.chain().focus();
  const off = !!disabled || source;
  const setClass = (g: RtGroup, cls: string) => c().setRtClass(g, cls || null).run();
  const activeClass = (g: RtGroup) => ((editor.getAttributes("rtSpan").class as string | undefined) ?? "").split(/\s+/).find((x) => x.startsWith(`rt-${g === "color" ? "text" : g}-`)) ?? "";

  const addLink = () => {
    const prev = (editor.getAttributes("link").href as string | undefined) ?? "";
    const url = window.prompt(t("admin.toolStudio.editor.linkPrompt"), prev);
    if (url === null) return;
    if (url.trim() === "") c().extendMarkRange("link").unsetLink().run();
    else if (/^(https?:\/\/|mailto:)/i.test(url.trim())) c().extendMarkRange("link").setLink({ href: url.trim() }).run();
  };

  return (
    <div className={cn("overflow-hidden rounded-xl border border-border bg-background", disabled && "opacity-70")} data-testid="rich-text-editor">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-muted/40 px-1.5 py-1" role="toolbar" aria-label={t("admin.toolStudio.editor.toolbar")}>
        <Btn label={t("admin.toolStudio.editor.undo")} onClick={() => c().undo().run()} disabled={off || !editor.can().undo()}><Undo2 className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.redo")} onClick={() => c().redo().run()} disabled={off || !editor.can().redo()}><Redo2 className="h-4 w-4" /></Btn>
        <Sep />
        <Btn label={t("admin.toolStudio.editor.paragraph")} active={editor.isActive("paragraph")} disabled={off} onClick={() => c().setParagraph().run()}><Pilcrow className="h-4 w-4" /></Btn>
        <Btn label="H2" active={editor.isActive("heading", { level: 2 })} disabled={off} onClick={() => c().toggleHeading({ level: 2 }).run()}><Heading2 className="h-4 w-4" /></Btn>
        <Btn label="H3" active={editor.isActive("heading", { level: 3 })} disabled={off} onClick={() => c().toggleHeading({ level: 3 }).run()}><Heading3 className="h-4 w-4" /></Btn>
        <Btn label="H4" active={editor.isActive("heading", { level: 4 })} disabled={off} onClick={() => c().toggleHeading({ level: 4 }).run()}><Heading4 className="h-4 w-4" /></Btn>
        <Sep />
        <Btn label={t("admin.toolStudio.editor.bold")} active={editor.isActive("bold")} disabled={off} onClick={() => c().toggleBold().run()}><Bold className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.italic")} active={editor.isActive("italic")} disabled={off} onClick={() => c().toggleItalic().run()}><Italic className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.underline")} active={editor.isActive("underline")} disabled={off} onClick={() => c().toggleUnderline().run()}><UnderlineIcon className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.strike")} active={editor.isActive("strike")} disabled={off} onClick={() => c().toggleStrike().run()}><Strikethrough className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.inlineCode")} active={editor.isActive("code")} disabled={off} onClick={() => c().toggleCode().run()}><Code className="h-4 w-4" /></Btn>
        <Sep />
        <Btn label={t("admin.toolStudio.editor.bulletList")} active={editor.isActive("bulletList")} disabled={off} onClick={() => c().toggleBulletList().run()}><List className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.orderedList")} active={editor.isActive("orderedList")} disabled={off} onClick={() => c().toggleOrderedList().run()}><ListOrdered className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.quote")} active={editor.isActive("blockquote")} disabled={off} onClick={() => c().toggleBlockquote().run()}><Quote className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.codeBlock")} active={editor.isActive("codeBlock")} disabled={off} onClick={() => c().toggleCodeBlock().run()}><Code2 className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.rule")} disabled={off} onClick={() => c().setHorizontalRule().run()}><Minus className="h-4 w-4" /></Btn>
        <Sep />
        <Btn label={t("admin.toolStudio.editor.alignLeft")} active={editor.isActive({ textAlign: "left" })} disabled={off} onClick={() => c().setTextAlign("left").run()}><AlignLeft className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.alignCenter")} active={editor.isActive({ textAlign: "center" })} disabled={off} onClick={() => c().setTextAlign("center").run()}><AlignCenter className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.alignRight")} active={editor.isActive({ textAlign: "right" })} disabled={off} onClick={() => c().setTextAlign("right").run()}><AlignRight className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.alignJustify")} active={editor.isActive({ textAlign: "justify" })} disabled={off} onClick={() => c().setTextAlign("justify").run()}><AlignJustify className="h-4 w-4" /></Btn>
        <Sep />
        <Select value={activeClass("size") || "none"} disabled={off} onValueChange={(v) => setClass("size", v === "none" ? "" : v)}>
          <SelectTrigger aria-label={t("admin.toolStudio.editor.fontSize")} className="h-8 min-h-0 w-[110px] px-2 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{t("admin.toolStudio.editor.sizeNormal")}</SelectItem>
            <SelectItem value="rt-size-sm">{t("admin.toolStudio.editor.sizeSmall")}</SelectItem>
            <SelectItem value="rt-size-lg">{t("admin.toolStudio.editor.sizeLarge")}</SelectItem>
            <SelectItem value="rt-size-xl">{t("admin.toolStudio.editor.sizeXLarge")}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={activeClass("font") || "none"} disabled={off} onValueChange={(v) => setClass("font", v === "none" ? "" : v)}>
          <SelectTrigger aria-label={t("admin.toolStudio.editor.fontFamily")} className="h-8 min-h-0 w-[120px] px-2 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{t("admin.toolStudio.editor.fontDefault")}</SelectItem>
            <SelectItem value="rt-font-serif">{t("admin.toolStudio.editor.fontSerif")}</SelectItem>
            <SelectItem value="rt-font-mono">{t("admin.toolStudio.editor.fontMono")}</SelectItem>
          </SelectContent>
        </Select>
        <span className="ml-1 inline-flex items-center gap-1" role="group" aria-label={t("admin.toolStudio.editor.textColor")}>
          {COLORS.map((col) => (
            <button key={col.key} type="button" disabled={off} title={t(`admin.toolStudio.editor.color.${col.key}`)} aria-label={t(`admin.toolStudio.editor.color.${col.key}`)}
              aria-pressed={activeClass("color") === col.cls && (col.cls !== "" || !activeClass("color"))}
              onMouseDown={(e) => e.preventDefault()} onClick={() => setClass("color", col.cls)}
              className={cn("h-4 w-4 min-h-0 rounded-full border border-border", col.swatch, activeClass("color") === col.cls && "ring-2 ring-primary ring-offset-1")} />
          ))}
        </span>
        <Sep />
        <Btn label={t("admin.toolStudio.editor.calloutInfo")} active={editor.isActive("callout", { variant: "info" })} disabled={off} onClick={() => c().toggleCallout("info").run()}><Info className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.calloutTip")} active={editor.isActive("callout", { variant: "tip" })} disabled={off} onClick={() => c().toggleCallout("tip").run()}><Lightbulb className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.calloutWarn")} active={editor.isActive("callout", { variant: "warn" })} disabled={off} onClick={() => c().toggleCallout("warn").run()}><TriangleAlert className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.link")} active={editor.isActive("link")} disabled={off} onClick={addLink}><Link2 className="h-4 w-4" /></Btn>
        <Btn label={t("admin.toolStudio.editor.table")} disabled={off} onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 className="h-4 w-4" /></Btn>
        <span className="flex-1" />
        <Btn label={t("admin.toolStudio.editor.source")} active={source} disabled={!!disabled} onClick={() => setSource((s) => !s)}><FileCode2 className="h-4 w-4" /></Btn>
      </div>
      {source ? (
        <textarea
          aria-label={t("admin.toolStudio.editor.source")}
          spellCheck={false}
          value={value}
          disabled={disabled}
          onChange={(e) => { onChange(e.target.value); editor.commands.setContent(e.target.value, { emitUpdate: false }); }}
          className="block w-full resize-y bg-background p-3 font-mono text-xs outline-none"
          style={{ minHeight }}
        />
      ) : (
        <div style={{ minHeight }} className="cursor-text" onClick={() => editor.chain().focus().run()}>
          <EditorContent editor={editor} />
        </div>
      )}
    </div>
  );
}
