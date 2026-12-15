"use client";

/* Visual helpers shown above a tool's option form: they read the picked file and fill the matching options.
 *  - trim tools: play the file and set start / end from the playhead
 *  - crop-image: drag a crop box on the picture */
import { Flag, FlagTriangleRight, Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppButton } from "@/components/custom";
import type { OptionValues } from "@/components/tools/options-form";
import { cn } from "@/lib/utils";

interface Props {
  slug: string;
  files: File[];
  values: OptionValues;
  onChange: (v: OptionValues) => void;
  disabled?: boolean;
  /** Option names the tool has (lets a helper know which fields it can fill). */
  fieldNames?: string[];
}

const TRIM: Record<string, { kind: "video" | "audio"; end: "end" | "length" | "duration" }> = {
  "video-trimmer-cutter": { kind: "video", end: "end" },
  "audio-trimmer-cutter": { kind: "audio", end: "end" },
  "audio-ringtone-maker": { kind: "audio", end: "length" },
  "video-to-gif-converter": { kind: "video", end: "duration" },
};

const CSV_TOOLS = new Set(["filter-csv-rows", "sort-csv-rows", "deduplicate-csv-rows", "split-csv-file"]);

export const hasToolAssist = (slug: string) => slug in TRIM || slug === "crop-image" || slug === "image-editor" || slug === "watermark-image" || CSV_TOOLS.has(slug);

/** 75.4 -> "1:15", 3725 -> "1:02:05" */
export function formatClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}
/** "1:15" | "75" | "0:01:15" -> seconds (NaN when not a time) */
export function parseClock(v: unknown): number {
  const t = String(v ?? "").trim();
  if (!t) return NaN;
  const parts = t.split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return NaN;
  return parts.reduce((a, n) => a * 60 + n, 0);
}

function useObjectUrl(file: File | undefined) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url;
}

function TrimAssist({ slug, file, values, onChange, disabled }: { slug: string; file: File; values: OptionValues; onChange: (v: OptionValues) => void; disabled?: boolean }) {
  const cfg = TRIM[slug];
  const url = useObjectUrl(file);
  const ref = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const [dur, setDur] = useState(0);
  const [now, setNow] = useState(0);
  const start = parseClock(values.start ?? "0:00");
  const startS = Number.isFinite(start) ? start : 0;
  const endRaw = cfg.end === "end" ? parseClock(values.end) : startS + Number(values[cfg.end] ?? 0);
  const endS = Number.isFinite(endRaw) && endRaw > startS ? endRaw : dur;
  const pct = (x: number) => (dur ? Math.min(100, Math.max(0, (x / dur) * 100)) : 0);

  const setStart = () => onChange({ ...values, start: formatClock(now) });
  const setEnd = () => {
    if (now <= startS) return;
    onChange({ ...values, [cfg.end]: cfg.end === "end" ? formatClock(now) : Math.round((now - startS) * 10) / 10 });
  };
  const seekTrack = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (ref.current && dur) ref.current.currentTime = ((e.clientX - r.left) / r.width) * dur;
  };
  const common = { ref, src: url ?? undefined, controls: true, preload: "metadata", onLoadedMetadata: () => setDur(ref.current?.duration || 0), onTimeUpdate: () => setNow(ref.current?.currentTime || 0), className: "w-full rounded-xl bg-black" } as const;

  return (
    <div className="space-y-3 rounded-2xl border border-border/70 bg-muted/20 p-3" data-testid="trim-assist">
      {cfg.kind === "video" ? <video {...common} className="max-h-64 w-full rounded-xl bg-black" /> : <audio {...common} className="w-full" />}
      <div role="presentation" onClick={seekTrack} className="relative h-3 cursor-pointer rounded-full bg-muted" data-testid="trim-track">
        {dur > 0 && <div className="absolute inset-y-0 rounded-full bg-primary/60" style={{ left: `${pct(startS)}%`, width: `${Math.max(0.5, pct(endS) - pct(startS))}%` }} />}
        {dur > 0 && <div className="absolute -top-1 h-5 w-0.5 bg-foreground" style={{ left: `${pct(now)}%` }} />}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {dur === 0 ? <span className="inline-flex items-center gap-1 text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />Reading the file…</span> : (
          <>
            <AppButton type="button" size="sm" variant="outline" disabled={disabled} onClick={setStart} leftIcon={<Flag className="h-4 w-4" />} data-testid="trim-set-start">Start here</AppButton>
            <AppButton type="button" size="sm" variant="outline" disabled={disabled || now <= startS} onClick={setEnd} leftIcon={<FlagTriangleRight className="h-4 w-4" />} data-testid="trim-set-end">{cfg.end === "end" ? "End here" : "Length to here"}</AppButton>
            <span className={cn("ml-auto tabular-nums text-muted-foreground")}>Now {formatClock(now)} · Keep {formatClock(startS)} – {formatClock(endS)} of {formatClock(dur)}</span>
          </>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground">Play to the moment you want, then tap Start here or {cfg.end === "end" ? "End here" : "Length to here"}. The boxes below update.</p>
    </div>
  );
}

function CropAssist({ file, values, onChange, disabled }: { file: File; values: OptionValues; onChange: (v: OptionValues) => void; disabled?: boolean }) {
  const url = useObjectUrl(file);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: "move" | "tl" | "tr" | "bl" | "br"; sx: number; sy: number; r: { x: number; y: number; w: number; h: number } } | null>(null);
  const pixels = String(values.unit ?? "percent") === "pixels";
  const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) && v !== "" && v !== undefined ? Number(v) : d);

  // the crop as percent of the picture, whatever unit the options use
  const r = (() => {
    const x = num(values.x, 10), y = num(values.y, 10), w = num(values.width, 80), h = num(values.height, 80);
    if (!pixels) return { x, y, w, h };
    if (!nat) return { x: 10, y: 10, w: 80, h: 80 };
    return { x: (x / nat.w) * 100, y: (y / nat.h) * 100, w: (w / nat.w) * 100, h: (h / nat.h) * 100 };
  })();

  const write = (n: { x: number; y: number; w: number; h: number }) => {
    const c = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    const w = c(n.w, 2, 100), h = c(n.h, 2, 100);
    const x = c(n.x, 0, 100 - w), y = c(n.y, 0, 100 - h);
    if (pixels && nat) onChange({ ...values, x: Math.round((x / 100) * nat.w), y: Math.round((y / 100) * nat.h), width: Math.round((w / 100) * nat.w), height: Math.round((h / 100) * nat.h) });
    else onChange({ ...values, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, width: Math.round(w * 10) / 10, height: Math.round(h * 10) / 10 });
  };
  const down = (mode: "move" | "tl" | "tr" | "bl" | "br") => (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault(); e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { mode, sx: e.clientX, sy: e.clientY, r };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current, b = box.current?.getBoundingClientRect();
    if (!d || !b) return;
    const dx = ((e.clientX - d.sx) / b.width) * 100, dy = ((e.clientY - d.sy) / b.height) * 100;
    const o = d.r;
    if (d.mode === "move") write({ ...o, x: o.x + dx, y: o.y + dy });
    else {
      const left = d.mode.includes("l"), top = d.mode.includes("t");
      const nx = left ? Math.min(o.x + dx, o.x + o.w - 2) : o.x, ny = top ? Math.min(o.y + dy, o.y + o.h - 2) : o.y;
      write({ x: nx, y: ny, w: left ? o.w - (nx - o.x) : Math.max(2, o.w + dx), h: top ? o.h - (ny - o.y) : Math.max(2, o.h + dy) });
    }
  };
  const up = () => { drag.current = null; };
  const handle = "absolute h-4 w-4 rounded-full border-2 border-white bg-primary shadow touch-none";

  return (
    <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/20 p-3" data-testid="crop-assist">
      <div ref={box} className="relative mx-auto w-full max-w-lg select-none overflow-hidden rounded-xl bg-black/80" style={nat ? { aspectRatio: `${nat.w} / ${nat.h}` } : undefined} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="Picture to crop" className="block w-full" draggable={false} onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
        )}
        {nat && (
          <div data-testid="crop-box" onPointerDown={down("move")} className="absolute cursor-move touch-none border-2 border-dashed border-white" style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%`, boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)" }}>
            <span onPointerDown={down("tl")} className={cn(handle, "-left-2 -top-2 cursor-nwse-resize")} />
            <span onPointerDown={down("tr")} className={cn(handle, "-right-2 -top-2 cursor-nesw-resize")} />
            <span onPointerDown={down("bl")} className={cn(handle, "-bottom-2 -left-2 cursor-nesw-resize")} />
            <span onPointerDown={down("br")} className={cn(handle, "-bottom-2 -right-2 cursor-nwse-resize")} />
          </div>
        )}
      </div>
      <p className="text-center text-[11px] text-muted-foreground">{nat ? `Crop ${Math.round((r.w / 100) * nat.w)} × ${Math.round((r.h / 100) * nat.h)} px. ` : ""}Drag the box to move it and the corners to resize.</p>
    </div>
  );
}


const nz = (v: unknown, d: number) => (v === undefined || v === "" || !Number.isFinite(Number(v)) ? d : Number(v));

/** Live, approximate picture of the image editor settings (the real result is rendered when you run the tool). */
function EditorAssist({ file, values }: { file: File; values: OptionValues }) {
  const url = useObjectUrl(file);
  const rot = nz(values.rotate, 0) + nz(values.straighten, 0);
  const flip = String(values.flip ?? "none");
  const sx = flip === "horizontal" || flip === "both" ? -1 : 1, sy = flip === "vertical" || flip === "both" ? -1 : 1;
  const preset = String(values.filter ?? "none");
  const presetCss = preset === "grayscale" || preset === "bw" ? "grayscale(1)" + (preset === "bw" ? " contrast(2)" : "") : preset === "sepia" ? "sepia(1)" : preset === "invert" ? "invert(1)" : preset === "duotone" ? "grayscale(1) sepia(1) hue-rotate(190deg)" : "";
  const css = [`brightness(${Math.max(0, 1 + nz(values.brightness, 0) / 100)})`, `contrast(${Math.max(0, 1 + nz(values.contrast, 0) / 100)})`, `saturate(${Math.max(0, 1 + nz(values.saturation, 0) / 100)})`, `hue-rotate(${nz(values.hue, 0)}deg)`, nz(values.blur, 0) > 0 ? `blur(${nz(values.blur, 0) / 4}px)` : "", presetCss].filter(Boolean).join(" ");
  const vig = nz(values.vignette, 0), bw = nz(values.border_width, 0);
  return (
    <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/20 p-3" data-testid="editor-assist">
      <div className="mx-auto flex max-h-72 w-full max-w-lg items-center justify-center overflow-hidden rounded-xl bg-black/70 p-2">
        <div className="relative inline-block max-w-full" style={{ outline: bw ? `${Math.min(24, Math.max(1, bw / 4))}px solid ${String(values.border_color ?? "#ffffff")}` : undefined, transform: `rotate(${rot}deg) scale(${sx}, ${sy})`, transition: "transform .2s" }}>
          {url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="Preview" draggable={false} className="block max-h-64 max-w-full" style={{ filter: css }} />
          )}
          {vig > 0 && <span className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse at center, transparent ${Math.max(20, 80 - vig * 0.5)}%, rgba(0,0,0,${Math.min(0.9, vig / 100)}) 100%)` }} />}
        </div>
      </div>
      <p className="text-center text-[11px] text-muted-foreground">Live preview (approximate). Sharpen, pixelate and the exact tones are applied when you run the tool.</p>
    </div>
  );
}

function WatermarkAssist({ file, values }: { file: File; values: OptionValues }) {
  const url = useObjectUrl(file);
  const text = String(values.text ?? "").trim() || "Your text";
  const tile = String(values.layout ?? "single") === "tile";
  const pos = String(values.position ?? "bottom-right");
  const size = nz(values.size, 8), opacity = nz(values.opacity, 50) / 100, angle = nz(values.angle, 0);
  const color = String(values.color ?? "#ffffff");
  const place: React.CSSProperties = { top: pos.startsWith("top") ? "4%" : pos.startsWith("bottom") ? undefined : "50%", bottom: pos.startsWith("bottom") ? "4%" : undefined, left: pos.endsWith("left") ? "4%" : pos.endsWith("right") ? undefined : "50%", right: pos.endsWith("right") ? "4%" : undefined };
  const tx = (pos.endsWith("center") || pos === "center" ? "-50%" : "0"), ty = (pos === "center" ? "-50%" : "0");
  const fs = { fontSize: `${size * 0.6}cqw`, color, opacity, textShadow: "0 0 3px rgba(0,0,0,.5)", fontWeight: 700, whiteSpace: "nowrap" } as const;
  return (
    <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/20 p-3" data-testid="watermark-assist">
      <div className="mx-auto w-full max-w-lg overflow-hidden rounded-xl bg-black/70">
        <div className="relative" style={{ containerType: "inline-size" }}>
          {url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="Preview" draggable={false} className="block w-full" />
          )}
          {tile ? (
            <div className="pointer-events-none absolute inset-0 grid place-content-center gap-[6cqw] overflow-hidden" style={{ transform: `rotate(${-angle || -30}deg) scale(1.5)` }}>
              {Array.from({ length: 5 }, (_, i) => <span key={i} style={fs}>{`${text}   ${text}   ${text}`}</span>)}
            </div>
          ) : (
            <span className="pointer-events-none absolute" style={{ ...place, ...fs, transform: `translate(${tx}, ${ty}) rotate(${-angle}deg)` }}>{text}</span>
          )}
        </div>
      </div>
      <p className="text-center text-[11px] text-muted-foreground">Live preview (approximate).</p>
    </div>
  );
}

const DELIMS: Record<string, string> = { comma: ",", semicolon: ";", tab: "\t", pipe: "|" };

/** Small CSV reader for the preview (quotes, doubled quotes, CRLF). Only the first rows are read. */
export function parseCsvPreview(text: string, delimiter: string, maxRows = 6): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length && rows.length < maxRows; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === delimiter) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (rows.length < maxRows && (cell || row.length)) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows;
}
export function detectDelimiter(text: string): string {
  const line = text.split(/\r?\n/, 1)[0] ?? "";
  const best = [",", ";", "\t", "|"].map((d) => [d, line.split(d).length] as const).sort((a, b) => b[1] - a[1])[0];
  return best[1] > 1 ? best[0] : ",";
}

/** First rows of the CSV with clickable column names that fill the tool's column option(s). */
function CsvAssist({ file, values, onChange, disabled, fieldNames = [] }: { file: File; values: OptionValues; onChange: (v: OptionValues) => void; disabled?: boolean; fieldNames?: string[] }) {
  const [rows, setRows] = useState<string[][] | null>(null);
  const targets = ["column", "column2", "columns"].filter((n) => fieldNames.includes(n));
  const [target, setTarget] = useState(targets[0] ?? "column");
  const hasHeader = values.header !== false;
  const delimOpt = String(values.delimiter ?? "auto");
  useEffect(() => {
    let off = false;
    file.slice(0, 65536).text().then((t) => {
      if (off) return;
      const d = DELIMS[delimOpt] ?? detectDelimiter(t);
      setRows(parseCsvPreview(t, d, 6));
    }).catch(() => !off && setRows([]));
    return () => { off = true; };
  }, [file, delimOpt]);
  if (!rows) return null;
  if (!rows.length) return <p className="text-xs text-muted-foreground">The file looks empty.</p>;
  const cols = Math.max(...rows.map((r) => r.length));
  const head = hasHeader ? rows[0] : Array.from({ length: cols }, (_, i) => String.fromCharCode(65 + (i % 26)));
  const body = (hasHeader ? rows.slice(1) : rows).slice(0, 5);
  const letter = (i: number) => String.fromCharCode(65 + (i % 26));
  const labelOf: Record<string, string> = { column: "Column", column2: "Second column", columns: "Compare columns" };
  const pick = (i: number) => {
    const name = hasHeader && head[i] ? head[i] : letter(i);
    if (target === "columns") {
      const cur = String(values.columns ?? "").split(",").map((x) => x.trim()).filter(Boolean);
      onChange({ ...values, columns: (cur.includes(name) ? cur.filter((x) => x !== name) : [...cur, name]).join(", ") });
    } else onChange({ ...values, [target]: name });
  };
  const chosen = (name: string) => targets.some((t) => String(values[t] ?? "").split(",").map((x) => x.trim()).includes(name));
  return (
    <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/20 p-3" data-testid="csv-assist">
      {targets.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">Click a column name to fill:</span>
          {targets.map((t) => (
            <AppButton key={t} type="button" size="sm" variant={target === t ? "default" : "outline"} disabled={disabled} onClick={() => setTarget(t)} data-testid={`csv-target-${t}`}>{labelOf[t]}</AppButton>
          ))}
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-border/60 bg-background">
        <table className="w-full text-left text-xs">
          <thead>
            <tr>
              {Array.from({ length: cols }, (_, i) => {
                const name = hasHeader && head[i] ? head[i] : letter(i);
                return (
                  <th key={i} className="whitespace-nowrap border-b border-border/60 p-1.5">
                    <button type="button" disabled={disabled || targets.length === 0} data-testid={`csv-col-${i}`} onClick={() => pick(i)}
                      className={cn("rounded-md px-2 py-1 font-semibold transition", chosen(name) ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-primary/15")}>{name}</button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {body.map((r, ri) => (
              <tr key={ri} className="odd:bg-muted/20">
                {Array.from({ length: cols }, (_, i) => <td key={i} className="max-w-[12rem] truncate whitespace-nowrap px-2.5 py-1 text-muted-foreground">{r[i] ?? ""}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted-foreground">First {body.length} rows. {targets.length ? "The boxes below update when you click a name." : ""}</p>
    </div>
  );
}

export function ToolAssist({ slug, files, values, onChange, disabled, fieldNames }: Props) {
  const file = files[0];
  if (!file) return null;
  if (slug in TRIM) return <TrimAssist slug={slug} file={file} values={values} onChange={onChange} disabled={disabled} />;
  if (CSV_TOOLS.has(slug)) return <CsvAssist file={file} values={values} onChange={onChange} disabled={disabled} fieldNames={fieldNames} />;
  if (slug === "image-editor") return <EditorAssist file={file} values={values} />;
  if (slug === "watermark-image") return <WatermarkAssist file={file} values={values} />;
  if (slug === "crop-image") return <CropAssist file={file} values={values} onChange={onChange} disabled={disabled} />;
  return null;
}
