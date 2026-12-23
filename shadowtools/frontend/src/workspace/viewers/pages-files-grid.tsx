"use client";

/* Files as cards in the order they will be joined (Merge PDF, JPG / PNG to PDF). Drag a card, or use the arrows, to change the order. */
import { ArrowLeft, ArrowRight, GripVertical, Lock, Trash2 } from "lucide-react";
import { useState } from "react";
import { AppButton } from "@/components/custom";
import { formatBytes } from "@/components/tools/file-dropzone";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { useObjectUrl } from "./file-preview";
import { PageThumb } from "./pages-thumb";

export interface FileCard {
  id: string;
  file: File;
  pageCount?: number;
  password?: string;
  locked?: boolean;
}

interface Props {
  items: FileCard[];
  /** "pdf" draws page 1 of each file; "image" shows the picture itself. */
  kind: "pdf" | "image";
  activeId?: string | null;
  onActive?: (id: string) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (id: string) => void;
  disabled?: boolean;
}

function ImageThumb({ file }: { file: File }) {
  const url = useObjectUrl(file);
  return (
    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-md border border-border bg-white shadow-sm">
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" draggable={false} className="absolute inset-0 h-full w-full object-contain" />
      )}
    </div>
  );
}

/** Grid of the files whose pages can be picked. */
export function PagesFilesGrid({ items, kind, activeId, onActive, onMove, onRemove, disabled }: Props) {
  const { t } = useOptionalI18n();
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  if (items.length === 0)
    return (
      <p className="p-4 text-sm text-muted-foreground" data-testid="pages-empty">
        {t("pdfws.addToSeePages")}
      </p>
    );
  return (
    <ol
      className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] content-start gap-3 p-3"
      aria-label={t("pdfws.joinOrder")}
      data-testid="files-grid"
    >
      {items.map((it, idx) => (
        <li
          key={it.id}
          draggable={!disabled}
          data-testid={`file-card-${idx}`}
          onDragStart={(e) => {
            setDragFrom(idx);
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", it.id);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(idx);
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (dragFrom !== null) onMove(dragFrom, idx);
            setDragFrom(null);
            setDragOver(null);
          }}
          onDragEnd={() => {
            setDragFrom(null);
            setDragOver(null);
          }}
          className={cn(
            "shadow-2xs group relative min-w-0 cursor-grab rounded-xl border-2 bg-card p-1.5 transition active:cursor-grabbing motion-reduce:transition-none",
            dragFrom === idx && "opacity-40",
            dragOver === idx && dragFrom !== idx
              ? "border-primary bg-primary/10"
              : activeId === it.id
                ? "border-primary/60"
                : "border-border",
          )}
        >
          <AppButton
            bare
            type="button"
            className="block w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            onClick={() => onActive?.(it.id)}
            aria-label={it.file.name}
          >
            {kind === "pdf" ? (
              it.locked ? (
                <div className="flex aspect-[3/4] w-full items-center justify-center rounded-md border border-dashed border-border bg-muted/40">
                  <Lock className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                </div>
              ) : (
                <PageThumb file={it.file} page={1} password={it.password} />
              )
            ) : (
              <ImageThumb file={it.file} />
            )}
          </AppButton>
          <span className="absolute left-2 top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground/80 px-1 text-[11px] font-semibold tabular-nums text-background">
            {idx + 1}
          </span>
          <GripVertical className="absolute right-2 top-2 h-4 w-4 text-muted-foreground opacity-70" aria-hidden="true" />
          <p className="mt-1.5 truncate text-xs font-medium" title={it.file.name}>
            {it.file.name}
          </p>
          <p className="truncate text-[11px] tabular-nums text-muted-foreground">
            {formatBytes(it.file.size)}
            {it.pageCount !== undefined ? ` · ${t("pdfws.pagesCount", { count: it.pageCount })}` : ""}
          </p>
          <div className="mt-1 flex items-center justify-between">
            <div className="flex">
              <AppButton
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                disabled={disabled || idx === 0}
                aria-label={t("pdfws.moveEarlier", { name: it.file.name })}
                onClick={() => onMove(idx, idx - 1)}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </AppButton>
              <AppButton
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                disabled={disabled || idx === items.length - 1}
                aria-label={t("pdfws.moveLater", { name: it.file.name })}
                onClick={() => onMove(idx, idx + 1)}
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </AppButton>
            </div>
            <AppButton
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-destructive"
              disabled={disabled}
              aria-label={t("pdfws.removeFile", { name: it.file.name })}
              onClick={() => onRemove(it.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </AppButton>
          </div>
        </li>
      ))}
    </ol>
  );
}
