"use client";

/* sign-pdf editor: the real PDF page with any number of signatures on it. Draw on the page, type a name or upload an image,
 * then drag each signature where it belongs. Switch pages and PDFs freely: every PDF keeps its own signatures. */
import { AppImage } from "@/components/custom/app-image";
import { AlertTriangle, ChevronLeft, ChevronRight, Loader2, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  AppSkeleton,
  AppAlert,
  AppButton,
  AppFileInput,
  AppIconButton,
  AppInput,
  AppSegmentBar,
  AppSelect,
  AppSlider,
  AppSwatchPicker,
} from "@/components/custom";
import { usePdfPagePreview, clamp } from "@/components/tools/pdf/use-pdf-page-preview";
import {
  INK_COLORS,
  SIGN_FONTS,
  drawStrokes,
  imageRatio,
  strokesToPng,
  textToPng,
  type SignStamp,
  type SigStroke,
} from "@/components/tools/pdf/signature-utils";
import { cn } from "@/lib/utils";
import { usePdfUi } from "@/components/tools/pdf/pdf-ui-i18n";

interface SignEditorFile {
  id: string;
  name: string;
  file: File;
  pageCount: number;
  password?: string;
}

interface Props {
  files: SignEditorFile[];
  stamps: Record<string, SignStamp[]>;
  onChange: (next: Record<string, SignStamp[]>) => void;
  disabled?: boolean;
}

const uid = () => Math.random().toString(36).slice(2, 10);

export function SignEditor({ files, stamps, onChange, disabled }: Props) {
  const tr = usePdfUi();
  const [fileIdx, setFileIdx] = useState(0);
  const [page, setPage] = useState(1);
  const [panel, setPanel] = useState<null | "draw" | "type">("draw");
  const [penWidth, setPenWidth] = useState(3);
  const [fontIdx, setFontIdx] = useState(0);
  const [color, setColor] = useState(INK_COLORS[0]);
  const [typed, setTyped] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<SigStroke[]>([]);
  const drawing = useRef(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; mode: "move" | "resize" | "w" | "h"; sx: number; sy: number; start: SignStamp } | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const trashRef = useRef<HTMLDivElement>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overTrash, setOverTrash] = useState(false);

  const cur = files[Math.min(fileIdx, files.length - 1)];
  const pageCount = cur?.pageCount ?? 1;
  const pageNo = Math.min(page, pageCount);
  const { page: preview, error: pageError } = usePdfPagePreview(cur?.file ?? null, pageNo, cur?.password);
  const [shown, setShown] = useState<{ key: string; page: NonNullable<typeof preview> } | null>(null);
  const [pageInput, setPageInput] = useState("1");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    if (preview && cur) setShown({ key: `${cur.id}:${pageNo}`, page: preview });
  }, [preview, cur, pageNo]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setPageInput(String(pageNo));
  }, [pageNo]);
  const loading = !preview && !pageError;
  const view = preview ?? shown?.page ?? null;
  const list = cur ? (stamps[cur.id] ?? []) : [];
  const here = list.filter((s) => s.page === pageNo);

  if (!cur) return <p className="text-xs text-muted-foreground">{tr("Add a PDF above to sign it.")}</p>;

  const setList = (next: SignStamp[]) => onChange({ ...stamps, [cur.id]: next });

  const addStamp = async (file: File) => {
    try {
      const ratio = await imageRatio(file);
      const w = 26;
      const pr = view?.ratio ?? 1.41;
      const s: SignStamp = {
        id: uid(),
        page: pageNo,
        w,
        ratio,
        x: 62,
        y: clamp(86 - (w * ratio) / pr, 0, 90),
        file,
        url: URL.createObjectURL(file),
      };
      setList([...list, s]);
      setSelected(s.id);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Could not add this signature."));
    }
  };

  const remove = (id: string) => {
    const target = list.find((s) => s.id === id);
    const next = list.filter((s) => s.id !== id);
    if (target && !next.some((s) => s.url === target.url)) {
      URL.revokeObjectURL(target.url);
    }
    setList(next);
    setSelected(null);
  };
  const fit = (s: SignStamp): SignStamp => {
    const pr = view?.ratio ?? 1.41;
    const w = clamp(s.w, 4, 100);
    const ratio = clamp(s.ratio, 0.03, (pr * 100) / w);
    const h = (w * ratio) / pr;
    return { ...s, w, ratio, x: clamp(s.x, 0, 100 - w), y: clamp(s.y, 0, Math.max(0, 100 - h)) };
  };
  const patch = (next: SignStamp) => setList(list.map((s) => (s.id === next.id ? fit(next) : s)));

  const down = (s: SignStamp, mode: "move" | "resize" | "w" | "h") => (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelected(s.id);
    if (mode === "move") setDragId(s.id);
    drag.current = { id: s.id, mode, sx: e.clientX, sy: e.clientY, start: s };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    const box = boxRef.current?.getBoundingClientRect();
    if (!d || !box) return;
    if (d.mode === "move") {
      const t = trashRef.current?.getBoundingClientRect();
      const m = 24; // forgiving drop zone around the bin
      setOverTrash(!!t && e.clientX >= t.left - m && e.clientX <= t.right + m && e.clientY >= t.top - m && e.clientY <= t.bottom + m);
    }
    const dx = ((e.clientX - d.sx) / box.width) * 100;
    const dy = ((e.clientY - d.sy) / box.height) * 100;
    const pr = view?.ratio ?? 1.41;
    const st = d.start;
    if (d.mode === "move") patch({ ...st, x: st.x + dx, y: st.y + dy });
    else if (d.mode === "w") {
      // width only: the height on the page stays exactly where it is
      const h0 = (st.w * st.ratio) / pr;
      const w = Math.max(4, Math.min(st.w + dx, 100 - st.x));
      patch({ ...st, w, ratio: (h0 * pr) / w });
    } else if (d.mode === "h") {
      const h = Math.min(Math.max(1, (st.w * st.ratio) / pr + dy), 100 - st.y);
      patch({ ...st, ratio: (h * pr) / st.w });
    } else {
      // corner: zoom both together, keeping the shape
      const w = Math.min(st.w + dx, 100 - st.x);
      patch({ ...st, w });
    }
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d && d.mode === "move" && overTrash) remove(d.id);
    setDragId(null);
    setOverTrash(false);
  };

  const pt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / Math.max(1, r.width)) * e.currentTarget.width,
      y: ((e.clientY - r.top) / Math.max(1, r.height)) * e.currentTarget.height,
    };
  };
  const repaint = (c: string, w = penWidth) => {
    const cv = canvasRef.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    drawStrokes(ctx, strokes.current, c, 0, 0, w);
  };
  const closePanel = () => {
    strokes.current = [];
    setPanel(null);
    setTyped("");
  };
  const resetPad = () => {
    strokes.current = [];
    setTyped("");
    repaint(color);
  };
  const commit = async () => {
    const f = panel === "draw" ? await strokesToPng(strokes.current, color, penWidth) : await textToPng(typed, color, fontIdx);
    if (!f) {
      setError(panel === "draw" ? tr("Draw your signature first.") : tr("Type your name first."));
      return;
    }
    await addStamp(f);
    resetPad(); // stay in the same mode so the next signature is one gesture away
  };

  const swatches = (
    <AppSwatchPicker
      aria-label={tr("Ink colour")}
      value={color}
      swatches={INK_COLORS.slice(0, 5)}
      onChange={(c) => {
        setColor(c);
        repaint(c);
      }}
    />
  );

  // story-style bar: one segment per page, lit when it has signatures; tap to jump
  const story = (
    <AppSegmentBar
      data-testid="sign-story"
      count={pageCount}
      active={pageNo}
      onSelect={setPage}
      marks={Object.fromEntries(Array.from({ length: pageCount }, (_, i) => [i + 1, list.filter((x) => x.page === i + 1).length]))}
      labelFor={(n, c) =>
        c ? tr(c === 1 ? "Page {{n}}, {{count}} signature" : "Page {{n}}, {{count}} signatures", { n, count: c }) : tr("Page {{n}}", { n })
      }
    />
  );

  return (
    <div className="space-y-3" data-testid="sign-editor">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-muted/30 p-1.5 text-xs">
        {files.length > 1 && (
          <div className="min-w-0 max-w-full sm:max-w-[200px]">
            <AppSelect
              size="sm"
              aria-label={tr("Swap PDF")}
              value={String(Math.min(fileIdx, files.length - 1))}
              onValueChange={(v) => {
                setFileIdx(Number(v));
                setPage(1);
                setSelected(null);
              }}
              options={files.map((f, i) => ({
                value: String(i),
                label: `${f.name}${(stamps[f.id]?.length ?? 0) > 0 ? ` (${stamps[f.id].length})` : ""}`,
              }))}
            />
          </div>
        )}
        <div className="inline-flex items-center gap-1" role="group" aria-label={tr("Page")}>
          <AppIconButton
            variant="outline"
            disabled={pageNo <= 1}
            label={tr("Previous page")}
            className="h-[var(--control-sm)] w-[var(--control-sm)]"
            onClick={() => setPage(pageNo - 1)}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </AppIconButton>
          <label className="inline-flex items-center gap-1 tabular-nums" data-testid="sign-page-label">
            <span className="sr-only">{tr("Go to page")}</span>
            <AppInput
              type="number"
              inputMode="numeric"
              min={1}
              max={pageCount}
              value={pageInput}
              aria-label={tr("Go to page")}
              data-testid="sign-page-input"
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => {
                const n = Math.round(Number(pageInput));
                if (Number.isFinite(n) && n >= 1) setPage(Math.min(n, pageCount));
                setPageInput(String(Math.min(Math.max(1, Math.round(Number(pageInput)) || pageNo), pageCount)));
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }}
              className="h-[var(--control-sm)] w-14 rounded-lg px-2 text-center text-xs tabular-nums"
            />
            <span className="tabular-nums text-muted-foreground">/ {pageCount}</span>
          </label>
          <AppIconButton
            variant="outline"
            disabled={pageNo >= pageCount}
            label={tr("Next page")}
            className="h-[var(--control-sm)] w-[var(--control-sm)]"
            onClick={() => setPage(pageNo + 1)}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </AppIconButton>
        </div>
        <AppButton
          type="button"
          size="sm"
          variant={panel === "draw" ? "default" : "outline"}
          disabled={disabled}
          aria-pressed={panel === "draw"}
          data-testid="sign-draw"
          onClick={() => setPanel(panel === "draw" ? null : "draw")}
        >
          {tr("Draw")}
        </AppButton>
        <AppButton
          type="button"
          size="sm"
          variant={panel === "type" ? "default" : "outline"}
          disabled={disabled}
          aria-pressed={panel === "type"}
          onClick={() => setPanel(panel === "type" ? null : "type")}
        >
          {tr("Type")}
        </AppButton>
        <AppButton type="button" size="sm" variant="outline" disabled={disabled} onClick={() => uploadRef.current?.click()}>
          {tr("Upload")}
        </AppButton>
        <AppFileInput
          ref={uploadRef}
          accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
          data-testid="sign-upload"
          onFiles={([f]) => {
            if (f) void addStamp(f);
          }}
        />
        {pageCount > 1 && selected && list.some((s) => s.id === selected) && (
          <AppButton
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => {
              const s = list.find((x) => x.id === selected)!;
              const extra = Array.from({ length: pageCount }, (_, i) => i + 1)
                .filter((p) => p !== s.page && !list.some((o) => o.page === p && o.file === s.file))
                .map((p) => ({ ...s, id: uid(), page: p }));
              setList([...list, ...extra]);
            }}
          >
            {tr("Copy to all pages")}
          </AppButton>
        )}
      </div>

      {panel === "draw" && (
        <div className="space-y-2 rounded-2xl border border-border/70 p-3">
          <canvas
            ref={canvasRef}
            width={560}
            height={160}
            aria-label={tr("Signature drawing pad")}
            data-testid="sign-pad"
            className="h-28 w-full touch-none rounded-lg border border-border bg-white"
            onPointerDown={(e) => {
              drawing.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              strokes.current = [...strokes.current, [pt(e)]];
              const ctx = e.currentTarget.getContext("2d");
              if (ctx) drawStrokes(ctx, [strokes.current[strokes.current.length - 1]], color, 0, 0, penWidth);
            }}
            onPointerMove={(e) => {
              if (!drawing.current) return;
              const ctx = e.currentTarget.getContext("2d");
              const st = strokes.current[strokes.current.length - 1];
              if (!ctx || !st) return;
              const p = pt(e);
              drawStrokes(ctx, [[st[st.length - 1], p]], color, 0, 0, penWidth);
              st.push(p);
            }}
            onPointerUp={() => {
              drawing.current = false;
            }}
            onPointerLeave={() => {
              drawing.current = false;
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            {swatches}
            <AppSlider
              label={tr("Pen")}
              min={1}
              max={10}
              value={penWidth}
              data-testid="sign-pen"
              aria-label={tr("Pen thickness")}
              onValueChange={(v) => {
                setPenWidth(v);
                repaint(color, v);
              }}
            />
            <span className="ml-auto" />
            <AppButton type="button" size="sm" variant="ghost" onClick={resetPad}>
              {tr("Clear")}
            </AppButton>
            <AppButton type="button" size="sm" variant="ghost" onClick={closePanel}>
              {tr("Cancel")}
            </AppButton>
            <AppButton type="button" size="sm" data-testid="sign-add" onClick={() => void commit()}>
              {tr("Add to page {{n}}", { n: pageNo })}
            </AppButton>
          </div>
        </div>
      )}
      {panel === "type" && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/70 p-3">
          <AppInput
            aria-label={tr("Typed signature")}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !disabled) {
                e.preventDefault();
                void commit();
              }
            }}
            placeholder={tr("Your name")}
            className="h-[var(--control-md)] min-w-0 flex-1 basis-40"
            style={{ color, font: SIGN_FONTS[fontIdx].css.replace("{size}", "18") }}
          />
          {swatches}
          <AppSelect
            size="sm"
            aria-label={tr("Signature font")}
            value={String(fontIdx)}
            onValueChange={(v) => setFontIdx(Number(v))}
            options={SIGN_FONTS.map((f, i) => ({ value: String(i), label: tr(f.label) }))}
          />
          <AppButton type="button" size="sm" variant="ghost" onClick={closePanel}>
            {tr("Cancel")}
          </AppButton>
          <AppButton type="button" size="sm" onClick={() => void commit()}>
            {tr("Add to page {{n}}", { n: pageNo })}
          </AppButton>
        </div>
      )}
      {error && (
        <AppAlert look="compact" className="font-normal">
          {error}
        </AppAlert>
      )}

      {pageCount > 1 && story}

      {pageError ? (
        <AppAlert look="soft" role="alert">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{tr("This page could not be shown.")}</span>
        </AppAlert>
      ) : !view ? (
        <AppSkeleton
          className="mx-auto w-full max-w-md overflow-hidden rounded-lg border border-border bg-muted/40"
          style={{ aspectRatio: "1 / 1.414" }}
          data-testid="sign-skeleton"
          aria-busy="true"
        >
          <div className="space-y-2 p-6">
            <AppSkeleton className="h-3 w-2/3 rounded" />
            <AppSkeleton className="h-2 w-1/2 rounded" />
            <AppSkeleton className="h-2 w-5/6 rounded" />
            <AppSkeleton className="h-2 w-3/4 rounded" />
          </div>
        </AppSkeleton>
      ) : (
        <div className="mx-auto w-full max-w-md">
          <div
            ref={boxRef}
            className="relative w-full select-none overflow-hidden rounded-lg border border-border bg-white shadow-sm"
            style={{ aspectRatio: `1 / ${view.ratio}` }}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onPointerDown={() => setSelected(null)}
            data-testid="sign-page"
            aria-busy={loading}
          >
            <AppImage
              local
              src={view.url}
              alt={tr("Page {{n}}", { n: pageNo })}
              className={cn(
                "pointer-events-none absolute inset-0 h-full w-full transition duration-200 motion-reduce:transition-none",
                loading && "scale-[0.995] opacity-40 blur-[1px]",
              )}
              draggable={false}
            />
            {dragId && (
              <div
                ref={trashRef}
                data-testid="sign-trash"
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center justify-center rounded-full border shadow-md backdrop-blur transition-all duration-150 motion-reduce:transition-none",
                  overTrash
                    ? "h-14 w-14 border-destructive bg-destructive text-destructive-foreground"
                    : "h-11 w-11 border-border bg-card/95 text-foreground",
                )}
              >
                <Trash2 className={cn("transition-all motion-reduce:transition-none", overTrash ? "h-6 w-6" : "h-5 w-5")} />
              </div>
            )}
            {loading && (
              <div
                className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background/70 backdrop-blur-[1px]"
                data-testid="sign-loading"
                role="status"
              >
                <Loader2 className="h-6 w-6 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />
                <span className="text-xs font-medium text-foreground">{tr("Loading page {{n}}…", { n: pageNo })}</span>
              </div>
            )}
            {!loading &&
              here.map((s) => (
                <div
                  key={s.id}
                  role="slider"
                  tabIndex={0}
                  aria-label={tr("Signature: drag to move")}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(s.x)}
                  aria-valuetext={`${Math.round(s.x)}% from left, ${Math.round(s.y)}% from top`}
                  className={cn(
                    "absolute cursor-move touch-none transition-opacity motion-reduce:transition-none",
                    dragId === s.id && overTrash && "opacity-40",
                    selected === s.id ? "ring-2 ring-primary" : "ring-1 ring-primary/40 hover:ring-primary/70",
                  )}
                  style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, height: `${(s.w * s.ratio) / view.ratio}%` }}
                  onPointerDown={down(s, "move")}
                  onKeyDown={(e) => {
                    const step = e.shiftKey ? 5 : 1;
                    const m: Record<string, [number, number]> = {
                      ArrowLeft: [-step, 0],
                      ArrowRight: [step, 0],
                      ArrowUp: [0, -step],
                      ArrowDown: [0, step],
                    };
                    if (e.key === "Delete" || e.key === "Backspace") {
                      e.preventDefault();
                      remove(s.id);
                      return;
                    }
                    if (m[e.key]) {
                      e.preventDefault();
                      patch({ ...s, x: s.x + m[e.key][0], y: s.y + m[e.key][1] });
                    }
                  }}
                  data-testid="sign-stamp"
                >
                  <AppImage local src={s.url} alt="" className="pointer-events-none h-full w-full" draggable={false} />
                  {selected === s.id && !disabled && (
                    <AppIconButton
                      variant="destructive"
                      label={tr("Remove signature")}
                      title={tr("Remove")}
                      data-testid="sign-stamp-remove"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        remove(s.id);
                      }}
                      className="absolute -right-3 -top-3 h-6 w-6 rounded-full border-2 border-background p-0 transition-transform hover:scale-110 motion-reduce:transition-none"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </AppIconButton>
                  )}
                  {selected === s.id && !disabled && (
                    <>
                      <span
                        aria-hidden="true"
                        title={tr("Width")}
                        data-testid="sign-handle-w"
                        onPointerDown={down(s, "w")}
                        className="absolute -right-1.5 top-1/2 h-6 w-3 -translate-y-1/2 cursor-ew-resize touch-none rounded-full border-2 border-background bg-primary shadow"
                      />
                      <span
                        aria-hidden="true"
                        title={tr("Height")}
                        data-testid="sign-handle-h"
                        onPointerDown={down(s, "h")}
                        className="absolute -bottom-1.5 left-1/2 h-3 w-6 -translate-x-1/2 cursor-ns-resize touch-none rounded-full border-2 border-background bg-primary shadow"
                      />
                      <span
                        aria-hidden="true"
                        title={tr("Zoom")}
                        data-testid="sign-handle-zoom"
                        onPointerDown={down(s, "resize")}
                        className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize touch-none rounded-full border-2 border-background bg-primary shadow"
                      />
                    </>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      <p className="text-center text-xs text-muted-foreground">
        {list.length === 0
          ? tr("Draw, type or upload a signature, then drag it into place.")
          : tr(
              list.length === 1
                ? "{{count}} signature on this PDF · drag to move · drag the edge dots to stretch width or height, the corner dot to zoom · drag to the bin or press Delete to remove"
                : "{{count}} signatures on this PDF · drag to move · drag the edge dots to stretch width or height, the corner dot to zoom · drag to the bin or press Delete to remove",
              { count: list.length },
            )}
      </p>
    </div>
  );
}
