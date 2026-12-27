"use client";

/* Inline contents of a ZIP result: image thumbnails + a file list with per-item Preview and Save, shown right inside the
 * ResultPanel so people never have to guess what is in an archive. Everything is read in the browser from the result
 * the user already downloaded from our API; nothing is uploaded and no entry is ever executed or rendered as HTML. */
import { AppImage } from "@/components/custom/app-image";
import JSZip from "jszip";
import { ChevronDown, Download, Eye, FileArchive, FileText, FolderOpen, ImageIcon, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { AppButton } from "@/components/custom";
import { formatBytes } from "@/components/tools/file-dropzone";
import { isPreviewableFile, type FilePreviewTarget } from "@/components/tools/file-preview-modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { saveBlobAs } from "@/lib/download";
import { showToast } from "@/components/shared/common/show-toast";

const IMAGE_RE = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;
const MAX_GALLERY_ITEMS = 120;

export interface ArchiveItem {
  path: string;
  name: string;
  sizeBytes: number;
  blob: Blob;
  isImage: boolean;
  url?: string;
}

const baseName = (p: string) => p.split("/").pop() || p;

async function readArchive(blob: Blob): Promise<{ items: ArchiveItem[]; total: number }> {
  const zip = await JSZip.loadAsync(blob);
  const entries = Object.values(zip.files).filter((e) => !e.dir && !/(^|\/)(__MACOSX|\.DS_Store)/.test(e.name));
  const items: ArchiveItem[] = [];
  for (const e of entries.slice(0, MAX_GALLERY_ITEMS)) {
    const isImage = IMAGE_RE.test(e.name);
    const raw = await e.async("blob");
    const typed =
      isImage && !raw.type
        ? new Blob([raw], {
            type: e.name.toLowerCase().endsWith(".svg")
              ? "image/svg+xml"
              : `image/${e.name.split(".").pop()!.toLowerCase().replace("jpg", "jpeg")}`,
          })
        : raw;
    items.push({
      path: e.name,
      name: baseName(e.name),
      sizeBytes: typed.size,
      blob: typed,
      isImage,
      url: isImage ? URL.createObjectURL(typed) : undefined,
    });
  }
  return { items, total: entries.length };
}

const saveBlob = saveBlobAs;

interface Props {
  /** The downloaded ZIP result. */
  blob: Blob | null;
  loading?: boolean;
  onPreview: (target: FilePreviewTarget) => void;
}

export function ArchiveGallery({ blob, loading = false, onPreview }: Props) {
  const { t } = useOptionalI18n();
  const [state, setState] = useState<{ items: ArchiveItem[]; total: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);

  /** Shows a spinner on the clicked button while the file is handed to the browser, so the click always gives feedback. */
  const save = (i: ArchiveItem) => {
    if (saving) return;
    setSaving(i.path);
    window.setTimeout(() => {
      try {
        saveBlob(i.blob, i.name);
      } catch (e) {
        showToast.error(e instanceof Error ? e.message : t("filePreview.saveFailed"));
      } finally {
        window.setTimeout(() => setSaving(null), 600);
      }
    }, 120);
  };

  useEffect(() => {
    if (!blob) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
      setState(null);
      return;
    }
    let cancelled = false;
    let made: ArchiveItem[] = [];
    setFailed(false);
    readArchive(blob)
      .then((r) => {
        made = r.items;
        if (cancelled) r.items.forEach((i) => i.url && URL.revokeObjectURL(i.url));
        else setState(r);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      made.forEach((i) => i.url && URL.revokeObjectURL(i.url));
    };
  }, [blob]);

  if (failed)
    return (
      <p className="text-xs text-muted-foreground" role="status">
        {t("workspace.archiveError")}
      </p>
    );
  if (loading || (blob && !state)) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {t("workspace.archiveLoading")}
      </p>
    );
  }
  if (!state || state.items.length === 0) return null;

  const images = state.items.filter((i) => i.isImage);
  const others = state.items.filter((i) => !i.isImage);
  const byFolder = new Map<string, ArchiveItem[]>();
  for (const i of images) {
    const idx = i.path.lastIndexOf("/");
    const folder = idx > 0 ? i.path.slice(0, idx) : "";
    byFolder.set(folder, [...(byFolder.get(folder) ?? []), i]);
  }
  const groups = Array.from(byFolder.entries());
  const hidden = state.total - state.items.length;
  const actions = (i: ArchiveItem) => (
    <div className="flex shrink-0 items-center gap-1">
      {isPreviewableFile(i.name) && (
        <AppButton
          type="button"
          variant="ghost"
          size="sm"
          className="h-[var(--control-sm)] w-[var(--control-sm)] gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5"
          leftIcon={<Eye className="h-3.5 w-3.5" />}
          aria-label={`${t("workspace.previewItem")} ${i.name}`}
          title={t("workspace.previewItem")}
          onClick={() => onPreview({ file: i.blob, filename: i.name, subtitle: i.path !== i.name ? i.path : undefined })}
        >
          <span className="sr-only sm:not-sr-only">{t("workspace.previewItem")}</span>
        </AppButton>
      )}
      <AppButton
        type="button"
        variant="ghost"
        size="sm"
        className="h-[var(--control-sm)] w-[var(--control-sm)] gap-0 px-0 sm:w-auto sm:gap-1.5 sm:px-2.5"
        leftIcon={<Download className="h-3.5 w-3.5" />}
        loading={saving === i.path}
        disabled={!!saving && saving !== i.path}
        aria-label={`${t("workspace.saveItem")} ${i.name}`}
        title={t("workspace.saveItem")}
        onClick={() => save(i)}
      >
        <span className="sr-only sm:not-sr-only">{t("workspace.saveItem")}</span>
      </AppButton>
    </div>
  );

  return (
    <details
      open
      className="group/archive overflow-hidden rounded-xl border border-border/70 bg-background/70"
      data-testid="archive-gallery"
      aria-label={t("workspace.archiveContents")}
      role="region"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-3 py-2.5 text-sm font-medium transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:px-4 [&::-webkit-details-marker]:hidden">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden="true">
          <FileArchive className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1 truncate">{t("workspace.archiveContents")}</span>
        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
          {state.total}
        </span>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open/archive:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="space-y-3 border-t border-border/50 p-2.5 sm:p-3">
        {groups.map(([folder, list]) => (
          <div key={folder || "_root"} className="space-y-2" data-testid="archive-group">
            {groups.length > 1 && (
              <div className="flex items-center gap-2 text-sm font-semibold">
                <FolderOpen className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 truncate" title={folder}>
                  {folder || "/"}
                </span>
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {list.length}
                </span>
              </div>
            )}
            <ul
              className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-5"
              aria-label={t("workspace.archiveImages")}
            >
              {list.map((i) => (
                <li
                  key={i.path}
                  className="shadow-2xs group overflow-hidden rounded-2xl border border-border/70 bg-background transition hover:-translate-y-0.5 hover:shadow-md"
                  data-testid="archive-image"
                >
                  <div className="relative">
                    <AppButton
                      bare
                      className="block aspect-[4/3] w-full bg-[repeating-conic-gradient(var(--muted)_0%_25%,transparent_0%_50%)] bg-[length:16px_16px]"
                      onClick={() => onPreview({ file: i.blob, filename: i.name, subtitle: i.path !== i.name ? i.path : undefined })}
                      aria-label={`${t("workspace.previewItem")} ${i.name}`}
                    >
                      <AppImage local src={i.url} alt={i.name} loading="lazy" className="h-full w-full object-contain" />
                    </AppButton>
                    <span
                      className="pointer-events-none absolute right-1.5 top-1.5 rounded-full bg-background/90 p-1 text-muted-foreground opacity-0 shadow-sm transition group-hover:opacity-100"
                      aria-hidden="true"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div className="flex items-center gap-1 px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium" title={i.path}>
                        {i.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{formatBytes(i.sizeBytes)}</p>
                    </div>
                    <AppButton
                      type="button"
                      variant="soft"
                      size="icon"
                      className="h-[var(--control-sm)] w-[var(--control-sm)] shrink-0 rounded-full"
                      aria-label={`${t("workspace.saveItem")} ${i.name}`}
                      title={t("workspace.saveItem")}
                      loading={saving === i.path}
                      disabled={!!saving && saving !== i.path}
                      onClick={() => save(i)}
                    >
                      {saving !== i.path && <Download className="h-4 w-4" />}
                    </AppButton>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {others.length > 0 && (
          <ul
            className="divide-y divide-border/50 overflow-hidden rounded-lg border border-border/60"
            aria-label={t("workspace.archiveFiles")}
          >
            {others.map((i) => (
              <li
                key={i.path}
                className="flex items-center gap-2.5 px-2.5 py-2 transition-colors hover:bg-muted/40 sm:px-3"
                data-testid="archive-file"
              >
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                    /\.pdf$/i.test(i.name) ? "bg-red-500/10 text-red-600 dark:text-red-400" : "bg-primary/10 text-primary",
                  )}
                  aria-hidden="true"
                >
                  {i.isImage ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={i.path}>
                    {i.name}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {formatBytes(i.sizeBytes)}
                    {i.path !== i.name ? ` · ${i.path.slice(0, i.path.lastIndexOf("/"))}` : ""}
                  </p>
                </div>
                {actions(i)}
              </li>
            ))}
          </ul>
        )}
        {hidden > 0 && <p className="text-xs text-muted-foreground">{t("workspace.archiveMore", { count: hidden })}</p>}
      </div>
    </details>
  );
}
