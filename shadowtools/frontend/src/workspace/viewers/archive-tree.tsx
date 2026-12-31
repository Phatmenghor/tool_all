"use client";

/* The inside of a ZIP as a folder tree: sizes, packed size, date, problems (unsafe paths, passwords), a filter, a preview of the picked image or text file,
 * and Download for one entry or for everything you ticked. Read from the central directory, so nothing is unpacked until you ask. */
import JSZip from "jszip";
import {
  ChevronDown,
  ChevronRight,
  Download,
  File as FileIcon,
  FolderOpen,
  Loader2,
  PackageOpen,
  Search,
  TriangleAlert,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppButton, AppInput, AppCheckbox, AppImage } from "@/components/custom";
import { formatBytes } from "@/components/tools/file-dropzone";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";
import { cn } from "@/lib/utils";
import { MAX_ENTRIES, MAX_UNCOMPRESSED, inspectZipCentralDir, safeMime, type ZipCdEntry } from "@/tools/client/archive/common";
import { buildZipArchive } from "@/tools/pdf/pdf-shared";
import { useObjectUrl } from "./file-preview";

interface Node {
  name: string;
  path: string;
  dir: boolean;
  entry?: ZipCdEntry;
  children: Node[];
}

const IMAGE_RE = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;
const TEXT_RE = /\.(txt|md|csv|tsv|json|xml|html?|css|js|ts|log|ya?ml|ini|srt|sql)$/i;

function buildTree(entries: ZipCdEntry[]): Node {
  const root: Node = { name: "", path: "", dir: true, children: [] };
  for (const e of entries) {
    const parts = e.filename.replace(/\\/g, "/").split("/").filter(Boolean);
    let cur = root;
    parts.forEach((part, i) => {
      const last = i === parts.length - 1;
      const path = parts.slice(0, i + 1).join("/");
      let next = cur.children.find((c) => c.name === part && c.dir === (!last || e.isDir));
      if (!next) {
        next = { name: part, path, dir: !last || e.isDir, children: [] };
        cur.children.push(next);
      }
      if (last && !e.isDir) next.entry = e;
      cur = next;
    });
  }
  const sort = (n: Node) => {
    n.children.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name, undefined, { numeric: true }));
    n.children.forEach(sort);
  };
  sort(root);
  return root;
}

const filesUnder = (n: Node): ZipCdEntry[] => (n.entry ? [n.entry] : n.children.flatMap(filesUnder));

/** A path that cannot escape the folder it is unpacked into. */
const safePath = (p: string) =>
  p
    .replace(/\\/g, "/")
    .split("/")
    .filter((s) => s && s !== "." && s !== "..")
    .join("/");

export interface ArchiveTreeProps {
  blob: Blob;
  name: string;
  /** Show Download for one entry and for the ticked ones. */
  extract?: boolean;
}

/** Tree of the files inside an archive. */
export function ArchiveTree({ blob, name, extract = true }: ArchiveTreeProps) {
  const { t } = useOptionalI18n();
  const [state, setState] = useState<{ entries: ZipCdEntry[]; comment: string } | null>(null);
  const [zip, setZip] = useState<JSZip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [filterClosed, setFilterClosed] = useState<Set<string>>(new Set());
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState(400);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setState(null);
    setZip(null);
    setError(null);
    setTicked(new Set());
    setPicked(null);
    (async () => {
      try {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const info = inspectZipCentralDir(bytes);
        if (info.entries.length > MAX_ENTRIES) throw new Error(t("filews.tooManyEntries", { max: MAX_ENTRIES.toLocaleString() }));
        const z = await JSZip.loadAsync(bytes);
        if (cancelled) return;
        setState(info);
        setZip(z);
        setOpen(new Set(info.entries.filter((e) => e.isDir || e.filename.includes("/")).map((e) => e.filename.split("/")[0])));
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : t("filews.notZip"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blob, t]);

  const tree = useMemo(() => (state ? buildTree(state.entries) : null), [state]);
  const q = query.trim().toLowerCase();
  const rows = useMemo(() => {
    const out: Node[] = [];
    const walk = (parent: Node) => {
      for (const node of parent.children) {
        if (q) {
          const matches = node.dir
            ? filesUnder(node).some((entry) => entry.filename.toLowerCase().includes(q))
            : node.path.toLowerCase().includes(q);
          if (!matches) continue;
        }
        out.push(node);
        if (node.dir && (q ? !filterClosed.has(node.path) : open.has(node.path))) walk(node);
      }
    };
    if (tree) walk(tree);
    return out;
  }, [tree, open, q, filterClosed]);

  const visibleChildren = useMemo(() => {
    const children = new Map<string, Node[]>();
    for (const node of rows.slice(0, limit)) {
      const parent = node.path.slice(0, Math.max(0, node.path.lastIndexOf("/")));
      const siblings = children.get(parent) ?? [];
      siblings.push(node);
      children.set(parent, siblings);
    }
    return children;
  }, [rows, limit]);

  const files = state?.entries.filter((e) => !e.isDir) ?? [];
  const totalRaw = files.reduce((n, e) => n + e.fileSize, 0);
  const totalPacked = files.reduce((n, e) => n + e.compressSize, 0);
  const problems = state?.entries.filter((e) => e.problem) ?? [];

  const read = async (e: ZipCdEntry): Promise<Blob> => {
    if (e.problem) throw new Error(t("filews.unsafeEntry", { name: e.filename, problem: e.problem }));
    if (e.fileSize > MAX_UNCOMPRESSED) throw new Error(t("filews.entryTooLarge", { mb: MAX_UNCOMPRESSED / 1048576 }));
    const f = zip?.file(e.filename);
    if (!f) throw new Error(t("filews.entryMissing"));
    const raw = await f.async("blob");
    return new Blob([raw], { type: safeMime(e.filename) });
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("pdfws.saveFailed"));
    } finally {
      setBusy(false);
    }
  };
  const saveOne = (e: ZipCdEntry) => run(async () => saveBlobAs(await read(e), e.filename.split("/").pop() || "file"));
  const selectedEntries = (): ZipCdEntry[] => {
    const set = new Set<string>();
    const out: ZipCdEntry[] = [];
    for (const p of ticked) {
      const node = findNode(tree!, p);
      if (!node) continue;
      for (const e of filesUnder(node))
        if (!set.has(e.filename)) {
          set.add(e.filename);
          out.push(e);
        }
    }
    return out;
  };
  const saveTicked = () =>
    run(async () => {
      const list = ticked.size ? selectedEntries() : files;
      if (list.reduce((n, e) => n + e.fileSize, 0) > MAX_UNCOMPRESSED)
        throw new Error(t("filews.selectionTooLarge", { mb: MAX_UNCOMPRESSED / 1048576 }));
      if (list.length === 1) return saveBlobAs(await read(list[0]), list[0].filename.split("/").pop() || "file");
      const parts: { name: string; data: Blob }[] = [];
      for (const e of list) parts.push({ name: safePath(e.filename), data: await read(e) });
      saveBlobAs(await buildZipArchive(parts), `${name.replace(/\.zip$/i, "") || "archive"}-selected.zip`);
    });

  const pickedEntry = picked ? (files.find((e) => e.filename === picked) ?? null) : null;

  if (error && !state)
    return (
      <p className="p-4 text-sm text-destructive" role="alert" data-testid="archive-error">
        {error}
      </p>
    );
  if (!state || !tree) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-label={t("workspace.processing")} />
      </div>
    );
  }

  const toggleTick = (n: Node) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(n.path)) next.delete(n.path);
      else next.add(n.path);
      return next;
    });

  const renderRows = (parent: string): React.ReactNode =>
    visibleChildren.get(parent)?.map((node) => {
      const isOpen = q ? !filterClosed.has(node.path) : open.has(node.path);
      const e = node.entry;
      return (
        <li key={node.path + (node.dir ? "/" : "")} data-testid={node.dir ? "archive-folder" : "archive-file"}>
          <div
            className={cn("flex items-center gap-1.5 px-2 py-0.5 hover:bg-muted/50", !node.dir && picked === node.path && "bg-primary/10")}
          >
            {extract && (
              <AppCheckbox
                checked={ticked.has(node.path)}
                onCheckedChange={() => toggleTick(node)}
                aria-label={node.name}
                className="h-3.5 w-3.5 shrink-0"
              />
            )}
            {node.dir ? (
              <AppButton
                bare
                type="button"
                aria-expanded={isOpen}
                onClick={() =>
                  (q ? setFilterClosed : setOpen)((prev) => {
                    const n = new Set(prev);
                    if (n.has(node.path)) n.delete(node.path);
                    else n.add(node.path);
                    return n;
                  })
                }
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <FolderOpen className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                <span className="truncate font-medium">{node.name}</span>
              </AppButton>
            ) : (
              <AppButton
                bare
                type="button"
                onClick={() => setPicked(node.path)}
                aria-current={picked === node.path || undefined}
                className="flex min-w-0 flex-1 items-center gap-1.5 pl-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                title={node.path}
              >
                <FileIcon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">{node.name}</span>
                {e?.problem && <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-warning" aria-label={e.problem} />}
              </AppButton>
            )}
            {e && (
              <>
                <span className="hidden shrink-0 text-xs tabular-nums text-muted-foreground sm:inline">{formatBytes(e.fileSize)}</span>
                {extract && (
                  <AppButton
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6 shrink-0"
                    disabled={busy}
                    aria-label={t("filews.downloadEntry", { name: node.name })}
                    onClick={() => void saveOne(e)}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </AppButton>
                )}
              </>
            )}
          </div>
          {node.dir && isOpen && visibleChildren.has(node.path) && (
            <ul role="list" className="pl-4">
              {renderRows(node.path)}
            </ul>
          )}
        </li>
      );
    });

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="archive-tree">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border/60 px-3 py-2">
        <PackageOpen className="h-4 w-4 text-primary" aria-hidden="true" />
        <p className="min-w-0 flex-1 truncate text-sm" data-testid="archive-summary">
          <span className="font-medium">{name}</span>
          <span className="text-muted-foreground">
            {" "}
            · {t("filews.entriesCount", { count: files.length })} · {formatBytes(totalRaw)} → {formatBytes(totalPacked)}{" "}
            {t("filews.packed")}
          </span>
        </p>
        <div className="relative w-full sm:w-48">
          <Search
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <AppInput
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setFilterClosed(new Set());
            }}
            placeholder={t("filews.filter")}
            aria-label={t("filews.filter")}
            className="h-8 rounded-lg pl-7 text-xs"
            data-testid="archive-filter"
          />
        </div>
        {extract && (
          <AppButton
            type="button"
            size="sm"
            variant="soft"
            loading={busy}
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={() => void saveTicked()}
            disabled={files.length === 0}
            data-testid="archive-download-selected"
          >
            {ticked.size ? t("filews.downloadTicked", { count: ticked.size }) : t("filews.downloadAll")}
          </AppButton>
        )}
      </div>
      {problems.length > 0 && (
        <p
          className="flex shrink-0 items-start gap-2 border-b border-warning/30 bg-warning/10 px-3 py-1.5 text-xs text-warning"
          role="status"
        >
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t("filews.problems", { count: problems.length })}
        </p>
      )}
      {error && (
        <p className="shrink-0 border-b border-border/60 px-3 py-1.5 text-xs text-destructive" role="alert">
          {error}
        </p>
      )}

      <ul className="min-h-0 flex-1 overflow-auto py-1 text-sm" role="list" aria-label={name}>
        {renderRows("")}
        {rows.length > limit && (
          <li className="px-3 py-2">
            <AppButton bare type="button" onClick={() => setLimit((l) => l + 400)} className="text-xs text-muted-foreground underline">
              {t("pdfws.showMore", { count: rows.length - limit })}
            </AppButton>
          </li>
        )}
        {rows.length === 0 && <li className="p-4 text-sm text-muted-foreground">{t("filews.noMatches")}</li>}
      </ul>

      {pickedEntry && <EntryPreview key={pickedEntry.filename} entry={pickedEntry} read={read} />}
    </div>
  );
}

function findNode(root: Node, path: string): Node | null {
  for (const c of root.children) {
    if (c.path === path) return c;
    if (c.dir && path.startsWith(c.path + "/")) {
      const hit = findNode(c, path);
      if (hit) return hit;
    }
  }
  return null;
}

/** A small preview of the picked entry: an image, or the first lines of a text file. */
function EntryPreview({ entry, read }: { entry: ZipCdEntry; read: (e: ZipCdEntry) => Promise<Blob> }) {
  const { t } = useOptionalI18n();
  const [blob, setBlob] = useState<Blob | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const isImage = IMAGE_RE.test(entry.filename);
  const isText = TEXT_RE.test(entry.filename);
  useEffect(() => {
    let cancelled = false;
    if (!isImage && !isText) return;
    read(entry)
      .then(async (b) => {
        if (cancelled) return;
        if (isImage) setBlob(b);
        else setText((await b.slice(0, 4000).text()) + (b.size > 4000 ? "\n…" : ""));
      })
      .catch((e) => !cancelled && setErr(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the preview reloads only when another entry is picked
  }, [entry.filename]);
  const url = useObjectUrl(blob);
  return (
    <div className="max-h-[40%] shrink-0 overflow-auto border-t border-border/60 bg-toolbar p-3" data-testid="archive-entry-preview">
      <p className="mb-1 truncate text-xs font-medium" title={entry.filename}>
        {entry.filename} · {formatBytes(entry.fileSize)}
      </p>
      {err ? <p className="text-xs text-destructive">{err}</p> : null}
      {isImage && url && (
        <AppImage
          local
          src={url}
          alt={entry.filename}
          className="max-h-48 max-w-full rounded border border-border bg-white object-contain"
        />
      )}
      {isText && text !== null && <pre className="whitespace-pre-wrap break-words font-mono text-xs">{text}</pre>}
      {!isImage && !isText && <p className="text-xs text-muted-foreground">{t("filews.noPreview")}</p>}
    </div>
  );
}
