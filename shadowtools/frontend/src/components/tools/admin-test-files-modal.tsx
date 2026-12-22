"use client";

/** Admin test files modal component (tools area). */
import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, FolderOpen, Layers, Loader2, Search, Sparkles } from "lucide-react";
import { AppButton } from "@/components/custom";
import { FileTypeTile } from "@/components/tools/upload-drop-area";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { TestFileEntry, TestFilesListResponse } from "@/lib/admin-test-files";
import { cn } from "@/lib/utils";

type TabKey = "matched" | "compatible" | "negative";

const formatSize = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

export interface AdminTestFilesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalogSlug: string;
  toolSlug: string;
  toolName?: string;
  accept: string[];
  multiple: boolean;
  onSelectFiles: (files: File[]) => void;
  onBrowseLocal: () => void;
  /** Pick the best default file straight away (matched first, else first compatible) without showing the dialog. */
  autoSelect?: boolean;
}

async function fetchAsFile(entry: TestFileEntry): Promise<File> {
  const res = await fetch(entry.url);
  if (!res.ok) {
    throw new Error(`Failed to load ${entry.name} (${res.status})`);
  }
  const blob = await res.blob();
  return new File([blob], entry.name, { type: entry.mime || blob.type || "application/octet-stream" });
}

export function AdminTestFilesModal({
  open,
  onOpenChange,
  catalogSlug,
  toolSlug,
  toolName,
  accept,
  multiple,
  onSelectFiles,
  onBrowseLocal,
  autoSelect = false,
}: AdminTestFilesModalProps) {
  const { t } = useOptionalI18n();
  const [data, setData] = useState<TestFilesListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyLoadingFiles, setBusyLoadingFiles] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("matched");
  const [search, setSearch] = useState("");
  const [selectedUrls, setSelectedUrls] = useState<string[]>([]);

  const acceptKey = useMemo(() => accept.join(","), [accept]);

  useEffect(() => {
    if (!open) {
      setSearch("");
      setSelectedUrls([]);
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    const qs = new URLSearchParams({
      catalog: catalogSlug,
      slug: toolSlug,
      accept: acceptKey,
    });

    fetch(`/api/admin/test-files?${qs.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("unavailable");
        return (await res.json()) as TestFilesListResponse;
      })
      .then((json) => {
        if (!active) return;
        if (!json.available) {
          onOpenChange(false);
          onBrowseLocal();
          return;
        }
        setData(json);
        setTab(json.matched.length > 0 ? "matched" : "compatible");
        if (autoSelect) {
          const picks = json.matched.length > 0 ? (multiple ? json.matched : json.matched.slice(0, 1)) : json.compatible.slice(0, 1);
          if (picks.length > 0) {
            void Promise.all(picks.map(fetchAsFile))
              .then((files) => { if (active) { onSelectFiles(files); onOpenChange(false); } })
              .catch(() => { if (active) setError(t("admin.testFiles.loadError")); });
          } else {
            onOpenChange(false);
            onBrowseLocal();
          }
        }
      })
      .catch(() => {
        if (!active) return;
        onOpenChange(false);
        onBrowseLocal();
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, catalogSlug, toolSlug, acceptKey, onOpenChange, onBrowseLocal]);

  const list = useMemo(() => {
    if (!data) return [];
    const base = tab === "matched" ? data.matched : tab === "compatible" ? data.compatible : data.negative;
    const q = search.trim().toLowerCase();
    return q ? base.filter((e) => e.name.toLowerCase().includes(q)) : base;
  }, [data, tab, search]);

  const loadEntries = async (entries: TestFileEntry[]) => {
    if (!entries.length || busyLoadingFiles) return;
    setBusyLoadingFiles(true);
    setError(null);
    try {
      const files = await Promise.all(entries.map(fetchAsFile));
      onSelectFiles(files);
      onOpenChange(false);
    } catch {
      setError(t("admin.testFiles.loadError"));
    } finally {
      setBusyLoadingFiles(false);
    }
  };

  const toggleSelect = (url: string) => {
    setSelectedUrls((prev) => (prev.includes(url) ? prev.filter((u) => u !== url) : [...prev, url]));
  };

  const selectedEntries = useMemo(() => {
    if (!data || !selectedUrls.length) return [];
    const byUrl = new Map<string, TestFileEntry>();
    for (const e of [...data.matched, ...data.compatible, ...data.negative]) {
      byUrl.set(e.url, e);
    }
    return selectedUrls.map((u) => byUrl.get(u)).filter((e): e is TestFileEntry => Boolean(e));
  }, [data, selectedUrls]);

  const singleClickLoads = !multiple || (tab === "matched" && (data?.matched.length ?? 0) === 1);

  return (
    <Dialog open={open && !(autoSelect && !error)} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="admin-test-files-modal"
        className="flex max-h-[85dvh] w-[95vw] max-w-3xl flex-col gap-0 overflow-hidden p-0"
      >
        <DialogHeader className="border-b border-border/70 px-5 py-4 pr-12">
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{t("admin.testFiles.title", { tool: toolName || toolSlug })}</span>
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            {t("admin.testFiles.subtitle")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/25 px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "matched"}
              data-testid="test-tab-matched"
              onClick={() => setTab("matched")}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                tab === "matched"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-card text-muted-foreground ring-1 ring-border/70 hover:text-foreground",
              )}
            >
              {t("admin.testFiles.tabMatched", { count: data?.matched.length ?? 0 })}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "compatible"}
              data-testid="test-tab-compatible"
              onClick={() => setTab("compatible")}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                tab === "compatible"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-card text-muted-foreground ring-1 ring-border/70 hover:text-foreground",
              )}
            >
              {t("admin.testFiles.tabCompatible", { count: data?.compatible.length ?? 0 })}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "negative"}
              data-testid="test-tab-negative"
              onClick={() => setTab("negative")}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                tab === "negative"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-card text-muted-foreground ring-1 ring-border/70 hover:text-foreground",
              )}
            >
              {t("admin.testFiles.tabNegative", { count: data?.negative.length ?? 0 })}
            </button>
          </div>

          {multiple && tab === "matched" && (data?.matched.length ?? 0) > 1 && (
            <AppButton
              type="button"
              size="sm"
              data-testid="test-load-all"
              disabled={busyLoadingFiles}
              leftIcon={<Layers className="h-3.5 w-3.5" />}
              onClick={() => void loadEntries(data?.matched ?? [])}
            >
              {t("admin.testFiles.loadAll", { count: data?.matched.length ?? 0 })}
            </AppButton>
          )}
        </div>

        {(tab === "compatible" || tab === "negative") && (
          <div className="border-b border-border/50 px-5 py-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                data-testid="test-files-search"
                placeholder={t("admin.testFiles.searchPlaceholder")}
                className="h-9 w-full rounded-xl border border-border/70 bg-background pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>
        )}

        <div className="min-h-[220px] flex-1 overflow-y-auto p-5">
          {error && (
            <div role="alert" className="mb-3 flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{t("admin.testFiles.loading")}</span>
            </div>
          ) : list.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-2xl border border-dashed border-border/70 bg-muted/20 p-6 text-center text-sm text-muted-foreground">
              {tab === "matched" && !search ? t("admin.testFiles.emptyMatched") : t("admin.testFiles.emptySearch")}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
              {list.map((item) => {
                const isSelected = selectedUrls.includes(item.url);
                return (
                  <div
                    key={item.url}
                    data-testid={`test-file-card-${item.name}`}
                    className={cn(
                      "group relative flex flex-col overflow-hidden rounded-2xl border bg-card transition-all",
                      isSelected
                        ? "border-primary ring-2 ring-primary/30"
                        : "border-border/70 hover:border-primary/50 hover:shadow-sm",
                    )}
                  >
                    <button
                      type="button"
                      disabled={busyLoadingFiles}
                      onClick={() => {
                        if (singleClickLoads) {
                          void loadEntries([item]);
                        } else {
                          toggleSelect(item.url);
                        }
                      }}
                      className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-muted/30 p-2 focus:outline-none"
                    >
                      {item.previewable ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={item.url}
                          alt={item.name}
                          loading="lazy"
                          className="max-h-full max-w-full rounded-lg object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <FileTypeTile filename={item.name} />
                      )}
                      {!singleClickLoads && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full border text-[10px] transition-colors",
                            isSelected
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background/90 text-transparent group-hover:border-primary/60",
                          )}
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </button>

                    <div className="flex items-center justify-between gap-2 border-t border-border/50 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-foreground" title={item.name}>
                          {item.name}
                        </p>
                        <p className="text-[11px] tabular-nums text-muted-foreground">{formatSize(item.size)}</p>
                      </div>
                      <AppButton
                        type="button"
                        size="sm"
                        variant="soft"
                        data-testid={`use-test-file-${item.name}`}
                        disabled={busyLoadingFiles}
                        className="h-7 shrink-0 rounded-lg px-2.5 text-xs"
                        onClick={() => void loadEntries([item])}
                      >
                        {t("admin.testFiles.useFile")}
                      </AppButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter className="flex flex-col-reverse gap-2 border-t border-border/70 bg-muted/20 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <AppButton
            type="button"
            variant="outline"
            size="sm"
            data-testid="test-browse-pc"
            disabled={busyLoadingFiles}
            leftIcon={<FolderOpen className="h-4 w-4" />}
            onClick={() => {
              onOpenChange(false);
              onBrowseLocal();
            }}
          >
            {t("admin.testFiles.browsePc")}
          </AppButton>

          <div className="flex items-center justify-end gap-2">
            {busyLoadingFiles && (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t("admin.testFiles.loadingFiles")}
              </span>
            )}
            {!singleClickLoads && selectedEntries.length > 0 && (
              <AppButton
                type="button"
                size="sm"
                data-testid="test-load-selected"
                disabled={busyLoadingFiles}
                onClick={() => void loadEntries(selectedEntries)}
              >
                {t("admin.testFiles.loadSelected", { count: selectedEntries.length })}
              </AppButton>
            )}
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              disabled={busyLoadingFiles}
              onClick={() => onOpenChange(false)}
            >
              {t("previewModal.close")}
            </AppButton>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
