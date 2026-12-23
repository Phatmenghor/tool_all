import JSZip from "jszip";
import { clampPercent } from "@/lib/progress";
import { PdfPasswordRequiredError } from "@/tools/pdf/pdf-shared";
import type { ClientTool } from "@/tools/types";
import { runtimeT } from "@/i18n/runtime";

export type TableDetectionMode = "auto" | "lattice" | "stream";
export type TableTrimMode = "clean" | "raw";
export type TableExportFormat = "both" | "csv" | "json";

export interface ExtractTablesOptions {
  pages: string;
  detectionMode: TableDetectionMode;
  trimMode: TableTrimMode;
  exportFormat: TableExportFormat;
}

export const DEFAULT_EXTRACT_TABLES_OPTIONS: ExtractTablesOptions = {
  pages: "",
  detectionMode: "auto",
  trimMode: "clean",
  exportFormat: "both",
};

export interface ExtractedPdfTable {
  id: string;
  page: number;
  table: number;
  rows: string[][];
}

export interface InspectedTablePdf {
  pageCount: number;
  firstWidth: number;
  firstHeight: number;
}

export interface ProcessedTablePdfItem {
  id: string;
  originalName: string;
  baseName: string;
  pageCount: number;
  tables: ExtractedPdfTable[];
}

interface TextToken {
  text: string;
  x0: number;
  x1: number;
  top: number;
  bottom: number;
  cx: number;
  cy: number;
  fontSize: number;
}

interface LineSeg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

type Matrix6 = [number, number, number, number, number, number];

type PdfJsModule = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let cachedPdfJs: PdfJsModule | null = null;

async function loadPdfJs(): Promise<PdfJsModule> {
  if (cachedPdfJs) return cachedPdfJs;
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const isVitest = typeof process !== "undefined" && Boolean(process.env?.VITEST);
  if (typeof window !== "undefined" && !isVitest) {
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  }
  cachedPdfJs = pdfjs;
  return pdfjs;
}

const stemOf = (name: string) => name.replace(/\.pdf$/i, "").trim() || "document";

function isPasswordError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; message?: string; code?: number };
  return e.name === "PasswordException" || e.code === 1 || e.code === 2 || /password|encrypted/i.test(e.message ?? "");
}

/**
 * Parses human page-range notation ("1, 3-5, 8") into sorted unique 1-based page numbers.
 * Blank input returns all pages `1..totalPages`.
 */
export function parsePageRange(spec: string, totalPages: number): number[] {
  const maxPage = Math.max(0, Math.floor(totalPages));
  if (maxPage === 0) return [];
  const raw = spec.trim();
  if (!raw) {
    return Array.from({ length: maxPage }, (_, i) => i + 1);
  }

  const chosen = new Set<number>();
  for (const part of raw.split(",")) {
    const token = part.trim();
    if (!token) continue;
    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(token);
    if (rangeMatch) {
      const a = Math.max(1, Number.parseInt(rangeMatch[1], 10));
      const b = Math.min(maxPage, Number.parseInt(rangeMatch[2], 10));
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      for (let p = lo; p <= hi; p++) chosen.add(p);
      continue;
    }
    if (/^\d+$/.test(token)) {
      const p = Number.parseInt(token, 10);
      if (p >= 1 && p <= maxPage) chosen.add(p);
    }
  }
  return Array.from(chosen).sort((a, b) => a - b);
}

async function openPdfJsDocument(file: File, password?: string) {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  try {
    const task = pdfjs.getDocument({
      data,
      password: password || undefined,
      verbosity: 0,
      useSystemFonts: true,
    });
    return { pdfjs, task, doc: await task.promise };
  } catch (err) {
    if (isPasswordError(err)) {
      throw new PdfPasswordRequiredError();
    }
    throw new Error(runtimeT("engineErrors.engines.couldNotReadThisFile"));
  }
}

export async function inspectPdfForTables(file: File, password?: string): Promise<InspectedTablePdf> {
  const { task, doc } = await openPdfJsDocument(file, password);
  try {
    const pageCount = doc.numPages;
    let firstWidth = 595.28;
    let firstHeight = 841.89;
    if (pageCount > 0) {
      const firstPage = await doc.getPage(1);
      const vp = firstPage.getViewport({ scale: 1 });
      firstWidth = vp.width;
      firstHeight = vp.height;
    }
    return { pageCount, firstWidth, firstHeight };
  } finally {
    await task.destroy();
  }
}

function mulMatrix(m1: Matrix6, m2: Matrix6): Matrix6 {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyPoint(m: Matrix6, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function clusterValues(vals: number[], tol = 3.0): number[] {
  if (vals.length === 0) return [];
  const sorted = [...vals].sort((a, b) => a - b);
  const groups: number[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const lastGroup = groups[groups.length - 1];
    if (sorted[i] - lastGroup[lastGroup.length - 1] <= tol) {
      lastGroup.push(sorted[i]);
    } else {
      groups.push([sorted[i]]);
    }
  }
  return groups.map((g) => g.reduce((a, b) => a + b, 0) / g.length);
}

function normalizeGridRows(rows: string[][], trimMode: TableTrimMode): string[][] {
  if (rows.length === 0) return [];
  const mapped = rows.map((r) => r.map((cell) => (trimMode === "clean" ? cell.replace(/\s+/g, " ").trim() : cell.trim())));
  if (trimMode === "raw") return mapped;

  const nonEmptyRows = mapped.filter((r) => r.some((c) => c.length > 0));
  if (nonEmptyRows.length === 0) return [];

  const colCount = Math.max(...nonEmptyRows.map((r) => r.length));
  const keepCols: boolean[] = new Array(colCount).fill(false);
  for (const r of nonEmptyRows) {
    for (let c = 0; c < colCount; c++) {
      if ((r[c] ?? "").length > 0) keepCols[c] = true;
    }
  }
  if (!keepCols.some(Boolean)) return [];

  return nonEmptyRows.map((r) => {
    const filtered: string[] = [];
    for (let c = 0; c < colCount; c++) {
      if (keepCols[c]) filtered.push(r[c] ?? "");
    }
    return filtered;
  });
}

function collectSegmentsFromPathBuffer(
  buffer: ArrayLike<number>,
  ctm: Matrix6,
  viewportTransform: Matrix6,
  stroked: boolean,
  outSegments: LineSeg[],
) {
  const full = mulMatrix(viewportTransform, ctm);
  let i = 0;
  let curX = 0;
  let curY = 0;
  let startX = 0;
  let startY = 0;
  const subSegments: LineSeg[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const trackPt = (px: number, py: number) => {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  };

  while (i < buffer.length) {
    const op = buffer[i++];
    if (op === 0 && i + 1 < buffer.length) {
      const [px, py] = applyPoint(full, buffer[i++], buffer[i++]);
      curX = px;
      curY = py;
      startX = px;
      startY = py;
      trackPt(px, py);
    } else if (op === 1 && i + 1 < buffer.length) {
      const [px, py] = applyPoint(full, buffer[i++], buffer[i++]);
      subSegments.push({ x1: curX, y1: curY, x2: px, y2: py });
      curX = px;
      curY = py;
      trackPt(px, py);
    } else if (op === 2 && i + 5 < buffer.length) {
      i += 4;
      const [px, py] = applyPoint(full, buffer[i++], buffer[i++]);
      curX = px;
      curY = py;
      trackPt(px, py);
    } else if (op === 3 && i + 3 < buffer.length) {
      i += 2;
      const [px, py] = applyPoint(full, buffer[i++], buffer[i++]);
      curX = px;
      curY = py;
      trackPt(px, py);
    } else if (op === 4) {
      if (Math.hypot(curX - startX, curY - startY) > 0.5) {
        subSegments.push({ x1: curX, y1: curY, x2: startX, y2: startY });
      }
      curX = startX;
      curY = startY;
    } else {
      break;
    }
  }

  if (stroked) {
    outSegments.push(...subSegments);
  } else if (Number.isFinite(minX)) {
    const w = maxX - minX;
    const h = maxY - minY;
    if (h <= 4 && w >= 12) {
      const cy = (minY + maxY) / 2;
      outSegments.push({ x1: minX, y1: cy, x2: maxX, y2: cy });
    } else if (w <= 4 && h >= 12) {
      const cx = (minX + maxX) / 2;
      outSegments.push({ x1: cx, y1: minY, x2: cx, y2: maxY });
    }
  }
}

async function extractPageTokensAndSegments(
  pdfjs: PdfJsModule,
  page: Awaited<ReturnType<Awaited<ReturnType<typeof openPdfJsDocument>>["doc"]["getPage"]>>,
) {
  const viewport = page.getViewport({ scale: 1 });
  const vt = viewport.transform as Matrix6;

  const textContent = await page.getTextContent();
  const tokens: TextToken[] = [];
  for (const item of textContent.items) {
    if (!("str" in item)) continue;
    const raw = item.str;
    if (!raw || !raw.trim()) continue;

    const tx = pdfjs.Util.transform(vt, item.transform);
    const fontSize = Math.max(6, Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || item.height || 10);
    const width = Math.max(1, item.width || raw.length * fontSize * 0.45);
    const x0 = tx[4];
    const bottom = tx[5];
    const top = bottom - fontSize;
    tokens.push({
      text: raw,
      x0,
      x1: x0 + width,
      top,
      bottom,
      cx: x0 + width / 2,
      cy: top + fontSize / 2,
      fontSize,
    });
  }

  const ops = await page.getOperatorList();
  const segments: LineSeg[] = [];
  const ctmStack: Matrix6[] = [];
  let ctm: Matrix6 = [1, 0, 0, 1, 0, 0];

  const STROKE_OPS = new Set([
    pdfjs.OPS.stroke,
    pdfjs.OPS.closeStroke,
    pdfjs.OPS.fillStroke,
    pdfjs.OPS.eoFillStroke,
    pdfjs.OPS.closeFillStroke,
    pdfjs.OPS.closeEOFillStroke,
  ]);

  let pendingSegments: LineSeg[] = [];
  let curX = 0;
  let curY = 0;

  for (let idx = 0; idx < ops.fnArray.length; idx++) {
    const fn = ops.fnArray[idx];
    const args = ops.argsArray[idx];

    if (fn === pdfjs.OPS.save) {
      ctmStack.push([...ctm]);
    } else if (fn === pdfjs.OPS.restore) {
      ctm = ctmStack.pop() ?? [1, 0, 0, 1, 0, 0];
    } else if (fn === pdfjs.OPS.transform && Array.isArray(args) && args.length >= 6) {
      ctm = mulMatrix(ctm, [args[0], args[1], args[2], args[3], args[4], args[5]]);
    } else if (fn === pdfjs.OPS.constructPath && Array.isArray(args)) {
      if (typeof args[0] === "number" && Array.isArray(args[1])) {
        const stroked = STROKE_OPS.has(args[0]);
        for (const buf of args[1]) {
          if (buf && typeof buf.length === "number") {
            collectSegmentsFromPathBuffer(buf, ctm, vt, stroked, segments);
          }
        }
      }
    } else if (fn === pdfjs.OPS.moveTo && Array.isArray(args) && args.length >= 2) {
      const [px, py] = applyPoint(mulMatrix(vt, ctm), args[0], args[1]);
      curX = px;
      curY = py;
    } else if (fn === pdfjs.OPS.lineTo && Array.isArray(args) && args.length >= 2) {
      const [px, py] = applyPoint(mulMatrix(vt, ctm), args[0], args[1]);
      pendingSegments.push({ x1: curX, y1: curY, x2: px, y2: py });
      curX = px;
      curY = py;
    } else if (fn === pdfjs.OPS.rectangle && Array.isArray(args) && args.length >= 4) {
      const full = mulMatrix(vt, ctm);
      const [x, y, w, h] = [args[0], args[1], args[2], args[3]];
      const [p1x, p1y] = applyPoint(full, x, y);
      const [p2x, p2y] = applyPoint(full, x + w, y);
      const [p3x, p3y] = applyPoint(full, x + w, y + h);
      const [p4x, p4y] = applyPoint(full, x, y + h);
      pendingSegments.push(
        { x1: p1x, y1: p1y, x2: p2x, y2: p2y },
        { x1: p2x, y1: p2y, x2: p3x, y2: p3y },
        { x1: p3x, y1: p3y, x2: p4x, y2: p4y },
        { x1: p4x, y1: p4y, x2: p1x, y2: p1y },
      );
    } else if (STROKE_OPS.has(fn) && pendingSegments.length > 0) {
      segments.push(...pendingSegments);
      pendingSegments = [];
    } else if ((fn === pdfjs.OPS.fill || fn === pdfjs.OPS.eoFill || fn === pdfjs.OPS.endPath) && pendingSegments.length > 0) {
      pendingSegments = [];
    }
  }

  return { tokens, segments };
}

function extractLatticeTables(
  tokens: TextToken[],
  segments: LineSeg[],
  trimMode: TableTrimMode,
): { rowsList: string[][][]; consumed: Set<TextToken> } {
  const horiz: Array<{ y: number; x0: number; x1: number }> = [];
  const vert: Array<{ x: number; y0: number; y1: number }> = [];

  for (const s of segments) {
    const dx = Math.abs(s.x2 - s.x1);
    const dy = Math.abs(s.y2 - s.y1);
    if (dy <= 2.5 && dx >= 12) {
      horiz.push({ y: (s.y1 + s.y2) / 2, x0: Math.min(s.x1, s.x2), x1: Math.max(s.x1, s.x2) });
    } else if (dx <= 2.5 && dy >= 10) {
      vert.push({ x: (s.x1 + s.x2) / 2, y0: Math.min(s.y1, s.y2), y1: Math.max(s.y1, s.y2) });
    }
  }

  if (horiz.length < 3 || vert.length < 3) {
    return { rowsList: [], consumed: new Set() };
  }

  // Group intersecting segments into connected table bounding boxes
  type Box = { x0: number; y0: number; x1: number; y1: number; hs: typeof horiz; vs: typeof vert };
  const visitedH = new Array(horiz.length).fill(false);
  const visitedV = new Array(vert.length).fill(false);
  const boxes: Box[] = [];
  const tol = 4;

  for (let i = 0; i < horiz.length; i++) {
    if (visitedH[i]) continue;
    const queueH = [i];
    const queueV: number[] = [];
    visitedH[i] = true;
    const boxHs: typeof horiz = [];
    const boxVs: typeof vert = [];

    while (queueH.length > 0 || queueV.length > 0) {
      while (queueH.length > 0) {
        const hi = queueH.pop()!;
        const h = horiz[hi];
        boxHs.push(h);
        for (let vi = 0; vi < vert.length; vi++) {
          if (visitedV[vi]) continue;
          const v = vert[vi];
          if (v.x >= h.x0 - tol && v.x <= h.x1 + tol && h.y >= v.y0 - tol && h.y <= v.y1 + tol) {
            visitedV[vi] = true;
            queueV.push(vi);
          }
        }
      }
      while (queueV.length > 0) {
        const vi = queueV.pop()!;
        const v = vert[vi];
        boxVs.push(v);
        for (let hi = 0; hi < horiz.length; hi++) {
          if (visitedH[hi]) continue;
          const h = horiz[hi];
          if (v.x >= h.x0 - tol && v.x <= h.x1 + tol && h.y >= v.y0 - tol && h.y <= v.y1 + tol) {
            visitedH[hi] = true;
            queueH.push(hi);
          }
        }
      }
    }

    const xs = clusterValues(
      boxVs.map((v) => v.x),
      3.0,
    );
    const ys = clusterValues(
      boxHs.map((h) => h.y),
      3.0,
    );
    if (xs.length >= 3 && ys.length >= 3) {
      boxes.push({
        x0: xs[0],
        x1: xs[xs.length - 1],
        y0: ys[0],
        y1: ys[ys.length - 1],
        hs: boxHs,
        vs: boxVs,
      });
    }
  }

  boxes.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const consumed = new Set<TextToken>();
  const rowsList: string[][][] = [];

  for (const box of boxes) {
    const xs = clusterValues(
      box.vs.map((v) => v.x),
      3.0,
    );
    const ys = clusterValues(
      box.hs.map((h) => h.y),
      3.0,
    );
    if (xs.length < 3 || ys.length < 3) continue;

    const rowCount = ys.length - 1;
    const colCount = xs.length - 1;
    const grid: TextToken[][][] = Array.from({ length: rowCount }, () => Array.from({ length: colCount }, () => []));

    for (const tok of tokens) {
      if (tok.cx < box.x0 - 2 || tok.cx > box.x1 + 2 || tok.cy < box.y0 - 2 || tok.cy > box.y1 + 2) {
        continue;
      }
      let rIdx = -1;
      for (let r = 0; r < rowCount; r++) {
        if (tok.cy >= ys[r] - 1.5 && tok.cy <= ys[r + 1] + 1.5) {
          rIdx = r;
          break;
        }
      }
      let cIdx = -1;
      for (let c = 0; c < colCount; c++) {
        if (tok.cx >= xs[c] - 1.5 && tok.cx <= xs[c + 1] + 1.5) {
          cIdx = c;
          break;
        }
      }
      if (rIdx >= 0 && cIdx >= 0) {
        grid[rIdx][cIdx].push(tok);
        consumed.add(tok);
      }
    }

    const rawRows = grid.map((rowCells) =>
      rowCells.map((cellTokens) => {
        const ordered = [...cellTokens].sort((a, b) => (Math.abs(a.top - b.top) > a.fontSize * 0.5 ? a.top - b.top : a.x0 - b.x0));
        return ordered.map((t) => t.text).join(" ");
      }),
    );

    const cleaned = normalizeGridRows(rawRows, trimMode);
    if (cleaned.length >= 2 && (cleaned[0]?.length ?? 0) >= 2) {
      rowsList.push(cleaned);
    }
  }

  return { rowsList, consumed };
}

function extractStreamTables(tokens: TextToken[], consumed: Set<TextToken>, trimMode: TableTrimMode): string[][][] {
  const remaining = tokens.filter((t) => !consumed.has(t));
  if (remaining.length < 4) return [];

  const sorted = [...remaining].sort((a, b) => a.top - b.top || a.x0 - b.x0);
  const visualLines: TextToken[][] = [];
  for (const tok of sorted) {
    const lastLine = visualLines[visualLines.length - 1];
    if (lastLine && Math.abs(lastLine[0].cy - tok.cy) <= Math.max(4, tok.fontSize * 0.55)) {
      lastLine.push(tok);
    } else {
      visualLines.push([tok]);
    }
  }

  interface SpanCell {
    x0: number;
    x1: number;
    text: string;
  }

  const candidateLines: Array<{ y: number; fontSize: number; cells: SpanCell[] }> = [];
  for (const line of visualLines) {
    line.sort((a, b) => a.x0 - b.x0);
    const spans: SpanCell[] = [];
    for (const tok of line) {
      const prev = spans[spans.length - 1];
      const gap = prev ? tok.x0 - prev.x1 : 0;
      if (prev && gap <= Math.max(8, tok.fontSize * 0.9)) {
        prev.x1 = Math.max(prev.x1, tok.x1);
        prev.text = `${prev.text}${gap > 1.5 ? " " : ""}${tok.text}`;
      } else {
        spans.push({ x0: tok.x0, x1: tok.x1, text: tok.text });
      }
    }
    const avgFont = line.reduce((s, t) => s + t.fontSize, 0) / line.length;
    const avgY = line.reduce((s, t) => s + t.cy, 0) / line.length;
    candidateLines.push({ y: avgY, fontSize: avgFont, cells: spans });
  }

  const groups: Array<typeof candidateLines> = [];
  let current: typeof candidateLines = [];

  for (const row of candidateLines) {
    if (row.cells.length < 2) {
      if (current.length >= 2) groups.push(current);
      current = [];
      continue;
    }
    if (current.length === 0) {
      current = [row];
    } else {
      const prev = current[current.length - 1];
      const dy = row.y - prev.y;
      if (dy <= Math.max(28, prev.fontSize * 2.6)) {
        current.push(row);
      } else {
        if (current.length >= 2) groups.push(current);
        current = [row];
      }
    }
  }
  if (current.length >= 2) groups.push(current);

  const out: string[][][] = [];
  for (const group of groups) {
    const colStarts = clusterValues(
      group.flatMap((r) => r.cells.map((c) => c.x0)),
      14,
    );
    if (colStarts.length < 2) continue;

    const rawRows = group.map((r) => {
      const cols = new Array(colStarts.length).fill("");
      for (const cell of r.cells) {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let ci = 0; ci < colStarts.length; ci++) {
          const d = Math.abs(cell.x0 - colStarts[ci]);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = ci;
          }
        }
        cols[bestIdx] = cols[bestIdx] ? `${cols[bestIdx]} ${cell.text}` : cell.text;
      }
      return cols;
    });

    const cleaned = normalizeGridRows(rawRows, trimMode);
    if (cleaned.length >= 2 && (cleaned[0]?.length ?? 0) >= 2) {
      out.push(cleaned);
    }
  }

  return out;
}

/**
 * Extracts structured tables from a local PDF in 100% browser JavaScript using pdfjs-dist.
 * Supports "lattice" (ruled lines), "stream" (whitespace-aligned columns), and "auto" (lattice first + stream fallback).
 */
export async function extractTablesFromPdf(
  file: File,
  options: ExtractTablesOptions = DEFAULT_EXTRACT_TABLES_OPTIONS,
  password?: string,
  onProgress?: (pct: number) => void,
): Promise<Omit<ProcessedTablePdfItem, "id">> {
  onProgress?.(1);
  const { pdfjs, task, doc } = await openPdfJsDocument(file, password);
  try {
    const totalPages = doc.numPages;
    const targetPages = parsePageRange(options.pages, totalPages);
    if (targetPages.length === 0) {
      throw new Error(
        options.pages.trim()
          ? runtimeT("engineErrors.engines.noValidPageNumbers", { pages: options.pages, totalPages })
          : runtimeT("engineErrors.engines.thisPdfHasNoPages"),
      );
    }

    const extracted: ExtractedPdfTable[] = [];
    for (let i = 0; i < targetPages.length; i++) {
      const pageNum = targetPages[i];
      const page = await doc.getPage(pageNum);
      const { tokens, segments } = await extractPageTokensAndSegments(pdfjs, page);
      let tableOrdinal = 1;

      const consumed = new Set<TextToken>();
      if (options.detectionMode === "auto" || options.detectionMode === "lattice") {
        const lattice = extractLatticeTables(tokens, segments, options.trimMode);
        for (const rows of lattice.rowsList) {
          extracted.push({
            id: `p${pageNum}-t${tableOrdinal}`,
            page: pageNum,
            table: tableOrdinal,
            rows,
          });
          tableOrdinal++;
        }
        for (const tok of lattice.consumed) consumed.add(tok);
      }

      if (options.detectionMode === "stream" || options.detectionMode === "auto") {
        const streamRows = extractStreamTables(tokens, consumed, options.trimMode);
        for (const rows of streamRows) {
          extracted.push({
            id: `p${pageNum}-t${tableOrdinal}`,
            page: pageNum,
            table: tableOrdinal,
            rows,
          });
          tableOrdinal++;
        }
      }

      onProgress?.(clampPercent(Math.round(((i + 1) / targetPages.length) * 95), 2, 99));
    }

    onProgress?.(100);
    return {
      originalName: file.name,
      baseName: stemOf(file.name),
      pageCount: totalPages,
      tables: extracted,
    };
  } finally {
    await task.destroy();
  }
}

export function tableToCsv(rows: string[][]): string {
  return rows
    .map((r) =>
      r
        .map((cell) => {
          const val = String(cell ?? "");
          return /[",\r\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;
        })
        .join(","),
    )
    .join("\r\n");
}

/** Every table of one PDF in a single CSV: tables one after another, a blank line between them. */
export function tablesToCombinedCsv(tables: Pick<ExtractedPdfTable, "rows">[]): string {
  return tables
    .map((t) => tableToCsv(t.rows))
    .filter((csv) => csv.length > 0)
    .join("\r\n\r\n");
}

export function tableToTsv(rows: string[][]): string {
  return rows.map((r) => r.map((cell) => String(cell ?? "").replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
}

export function tableToMarkdown(rows: string[][]): string {
  if (rows.length === 0) return "";
  const colCount = Math.max(...rows.map((r) => r.length));
  const normalizeRow = (r: string[]) =>
    Array.from({ length: colCount }, (_, c) =>
      String(r[c] ?? "")
        .replace(/\|/g, "\\|")
        .replace(/\r?\n/g, " "),
    );
  const head = normalizeRow(rows[0]);
  const sep = Array.from({ length: colCount }, () => "---");
  const body = rows.slice(1).map(normalizeRow);
  return [head, sep, ...body].map((r) => `| ${r.join(" | ")} |`).join("\n");
}

export function parseCsvToRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csv[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && csv[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.length > 0));
}

export function tablesToJson(tables: Pick<ExtractedPdfTable, "page" | "table" | "rows">[]): string {
  return JSON.stringify(
    {
      tables: tables.map((t) => ({ page: t.page, table: t.table, rows: t.rows })),
    },
    null,
    2,
  );
}

/** Packages extracted tables from one or many PDFs into a ZIP archive with CSV and/or JSON files. */
export async function buildExtractedTablesZip(
  items: ProcessedTablePdfItem[],
  format: TableExportFormat = "both",
  onProgress?: (pct: number) => void,
): Promise<Blob> {
  const zip = new JSZip();
  const multiFile = items.length > 1;
  const usedNames = new Map<string, number>();

  const uniquePrefix = (base: string) => {
    const c = usedNames.get(base) ?? 0;
    usedNames.set(base, c + 1);
    return c === 0 ? base : `${base} (${c + 1})`;
  };

  for (const item of items) {
    const prefix = uniquePrefix(item.baseName);
    const folder = multiFile ? `${prefix}/` : "";
    if (format === "both" || format === "json") {
      zip.file(`${folder}${prefix}_tables.json`, tablesToJson(item.tables));
    }
    if (format === "both" || format === "csv") {
      for (const tbl of item.tables) {
        zip.file(`${folder}${prefix}_p${tbl.page}_table${tbl.table}.csv`, tableToCsv(tbl.rows));
      }
    }
  }

  onProgress?.(1);
  const blob = await zip.generateAsync({ type: "blob" }, (meta) => {
    onProgress?.(clampPercent(Math.round(meta.percent), 1, 99));
  });
  onProgress?.(100);
  return blob;
}

export const extractPdfTablesTool: ClientTool = {
  engineCode: "extract-pdf-tables",
  hideTextInput: true,
  fileAccept: ".pdf",
  outputLabel: "Extracted Tables (JSON)",
  async run({ options, files }) {
    if (!files || files.length === 0) {
      throw new Error(runtimeT("engineErrors.engines.selectAtLeastOnePdf"));
    }
    const resolved: ExtractTablesOptions = {
      pages: String(options.pages ?? ""),
      detectionMode: (["auto", "lattice", "stream"].includes(String(options.detectionMode))
        ? options.detectionMode
        : "auto") as TableDetectionMode,
      trimMode: (options.trimMode === "raw" ? "raw" : "clean") as TableTrimMode,
      exportFormat: (["both", "csv", "json"].includes(String(options.exportFormat)) ? options.exportFormat : "both") as TableExportFormat,
    };

    const results: ProcessedTablePdfItem[] = [];
    for (let i = 0; i < files.length; i++) {
      results.push({ id: String(i), ...(await extractTablesFromPdf(files[i], resolved)) });
    }

    if (results.length === 1) {
      const jsonText = tablesToJson(results[0].tables);
      return {
        text: jsonText,
        file: {
          name: `${results[0].baseName}_tables.json`,
          content: new Blob([jsonText], { type: "application/json;charset=utf-8" }),
          mime: "application/json",
        },
        stats: [
          { label: "Pages", value: String(results[0].pageCount) },
          { label: "Tables found", value: String(results[0].tables.length) },
        ],
      };
    }

    const totalTables = results.reduce((s, r) => s + r.tables.length, 0);
    const zipBlob = await buildExtractedTablesZip(results, resolved.exportFormat);
    return {
      text: JSON.stringify(
        results.map((r) => ({ file: r.originalName, tablesFound: r.tables.length, tables: r.tables })),
        null,
        2,
      ),
      file: { name: "extracted-pdf-tables.zip", content: zipBlob, mime: "application/zip" },
      stats: [
        { label: "Files", value: String(results.length) },
        { label: "Tables found", value: String(totalTables) },
      ],
    };
  },
};
