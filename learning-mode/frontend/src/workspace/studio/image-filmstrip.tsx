"use client";

/* The inputs as a strip of thumbnails under the stage: pick one to preview, remove, reorder (collage) and add more. Shows each file's result size once a batch has run. */
import { useLayoutEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, X } from "lucide-react";
import { formatBytes } from "@/components/tools/file-dropzone";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import type { ClientBatchItem } from "@/tools/types";
import { useDisplayImage } from "./image-display";
import { AppButton, AppIconButton, AppImage } from "@/components/custom";

interface Props {
  files: File[];
  selected: number;
  onSelect: (i: number) => void;
  onRemove: (i: number) => void;
  onMove?: (from: number, to: number) => void;
  onAdd?: () => void;
  /** Per-file batch results, in file order (empty before a batch has run). */
  items?: ClientBatchItem[];
  /** The batch result no longer matches the options. */
  stale?: boolean;
  /** Every thumbnail counts as selected (the tool uses all files together). */
  all?: boolean;
}

/** Row of image thumbnails with add, remove and reorder actions. */
export function ImageFilmstrip({ files, selected, onSelect, onRemove, onMove, onAdd, items, stale, all }: Props) {
  const { t } = useOptionalI18n();
  const list = useRef<HTMLUListElement>(null);
  const pendingMove = useRef<{ file: File; to: number } | null>(null);

  useLayoutEffect(() => {
    const move = pendingMove.current;
    pendingMove.current = null;
    if (move && files[move.to] === move.file) {
      list.current?.querySelectorAll<HTMLButtonElement>("[data-filmstrip-select]")[move.to]?.focus();
    }
  }, [files]);

  const moveImage = (from: number, to: number) => {
    pendingMove.current = { file: files[from], to };
    onMove?.(from, to);
  };

  return (
    <ul
      ref={list}
      className="flex shrink-0 items-stretch gap-2 overflow-x-auto border-t border-border bg-toolbar px-2 py-2"
      role="list"
      aria-label={t("imageStudio.filmstrip")}
      data-testid="image-filmstrip"
    >
      {files.map((f, i) => (
        <Thumb
          key={`${f.name}-${f.size}-${f.lastModified}-${i}`}
          file={f}
          index={i}
          total={files.length}
          active={all || i === selected}
          onSelect={() => onSelect(i)}
          onRemove={() => onRemove(i)}
          onMove={onMove && moveImage}
          item={items?.[i]}
          stale={stale}
        />
      ))}
      {onAdd && (
        <li className="shrink-0">
          <AppButton
            bare
            type="button"
            onClick={onAdd}
            data-testid="filmstrip-add"
            className="flex h-[76px] w-[76px] shrink-0 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-input text-xs text-muted-foreground hover:border-primary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
            {t("imageStudio.add")}
          </AppButton>
        </li>
      )}
    </ul>
  );
}

function Thumb({
  file,
  index,
  total,
  active,
  onSelect,
  onRemove,
  onMove,
  item,
  stale,
}: {
  file: File;
  index: number;
  total: number;
  active: boolean;
  onSelect: () => void;
  onRemove: () => void;
  onMove?: Props["onMove"];
  item?: ClientBatchItem;
  stale?: boolean;
}) {
  const { t } = useOptionalI18n();
  const { image } = useDisplayImage(file, file.name);
  const failed = item?.status === "error";
  return (
    <li data-testid={`filmstrip-item-${index}`} className="group relative shrink-0">
      <AppButton
        bare
        type="button"
        onClick={onSelect}
        data-filmstrip-select=""
        aria-label={file.name}
        aria-pressed={active}
        title={failed ? `${file.name}: ${item?.error}` : file.name}
        className={cn(
          "flex h-[76px] w-[76px] items-center justify-center overflow-hidden rounded-lg border bg-[repeating-conic-gradient(hsl(var(--secondary))_0%_25%,hsl(var(--card))_0%_50%)] bg-[length:12px_12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
          active ? "border-primary ring-1 ring-primary" : "border-border hover:border-input",
          failed && "border-error/70",
        )}
      >
        {image ? (
          <AppImage local src={image.url} alt="" draggable={false} className="h-full w-full object-cover" />
        ) : (
          <span className="px-1 text-center text-xs leading-tight text-muted-foreground">{file.name.split(".").pop()?.toUpperCase()}</span>
        )}
      </AppButton>
      <span className="pointer-events-none absolute left-1 top-1 rounded bg-popover/90 px-1 text-xs font-medium text-foreground">
        {index + 1}
      </span>
      <AppButton
        bare
        type="button"
        onClick={onRemove}
        aria-label={`${t("imageStudio.remove")}: ${file.name}`}
        data-testid={`filmstrip-remove-${index}`}
        className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-popover/90 text-foreground opacity-100 hover:bg-destructive hover:text-destructive-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"
      >
        <X className="h-3 w-3" aria-hidden="true" />
      </AppButton>
      {onMove && total > 1 && (
        <div className="absolute bottom-5 left-1 right-1 flex justify-between opacity-100 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
          <AppButton
            bare
            type="button"
            disabled={index === 0}
            onClick={() => onMove(index, index - 1)}
            aria-label={`${t("imageStudio.moveLeft")}: ${file.name}`}
            className="flex h-5 w-5 items-center justify-center rounded bg-popover/90 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-30"
          >
            <ChevronLeft className="h-3 w-3" aria-hidden="true" />
          </AppButton>
          <AppIconButton
            bare
            label={`${t("imageStudio.moveRight")}: ${file.name}`}
            disabled={index === total - 1}
            onClick={() => onMove(index, index + 1)}
            className="flex h-5 w-5 items-center justify-center rounded bg-popover/90 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-30"
          >
            <ChevronRight className="h-3 w-3" aria-hidden="true" />
          </AppIconButton>
        </div>
      )}
      <p
        className={cn(
          "mt-0.5 w-[76px] truncate text-center text-xs tabular-nums",
          failed
            ? "text-error"
            : item?.sizeBytes !== undefined
              ? stale
                ? "text-muted-foreground"
                : "text-success"
              : "text-muted-foreground",
        )}
        data-testid={`filmstrip-size-${index}`}
      >
        {failed ? t("imageStudio.failed") : item?.sizeBytes !== undefined ? formatBytes(item.sizeBytes) : formatBytes(file.size)}
      </p>
    </li>
  );
}
