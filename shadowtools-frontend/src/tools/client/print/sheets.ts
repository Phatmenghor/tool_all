/* Printable PDF sheets & thermal receipt PNG generators (port of print_tools.py sheet tools). */
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "@cantoo/pdf-lib";
import { D, Dec, q2 } from "../shared/doc-common";
import { encodeImage, makeRgbaImage, fillRect } from "../shared/img-canvas";
import { parseHexColor, safeText, wrapLines } from "../shared/pdf-doc";
import { FileOut } from "../shared/report";
import { linesOf, xErr } from "../shared/xkit";

const MM = 72 / 25.4;

function paperPt(name: unknown): [number, number] {
  return name === "LETTER" ? [612, 792] : [595.28, 841.89];
}

function fitLines(lines: string[], font: PDFFont, maxW: number, maxH: number, start = 14, low = 5.5): [number, string[]] {
  let size = start;
  while (size >= low) {
    const wrapped = lines.flatMap((ln) => {
      const w = wrapLines(ln, font, size, maxW);
      return w.length ? w : [""];
    });
    if (wrapped.length * size * 1.2 <= maxH) return [size, wrapped];
    size -= 0.5;
  }
  const wrapped = lines.flatMap((ln) => {
    const w = wrapLines(ln, font, low, maxW);
    return w.length ? w : [""];
  });
  return [low, wrapped.slice(0, Math.max(1, Math.trunc(maxH / (low * 1.2))))];
}

function drawDashedRect(page: PDFPage, x: number, y: number, w: number, h: number, color = rgb(0.65, 0.65, 0.65), thickness = 0.5): void {
  const dash = { borderColor: color, borderWidth: thickness, borderDashArray: [3, 3] };
  page.drawRectangle({ x, y, width: w, height: h, ...dash });
}

const LABELS: Record<string, [string, number, number, number, number, number, number, number, number, string]> = {
  "a4-21": ["A4", 63.5, 38.1, 3, 7, 7.2, 15.15, 66.04, 38.1, "21 per sheet, 63.5 x 38.1 mm (Avery L7160)"],
  "a4-14": ["A4", 99.1, 38.1, 2, 7, 4.65, 15.15, 101.6, 38.1, "14 per sheet, 99.1 x 38.1 mm (Avery L7163)"],
  "a4-10": ["A4", 99.1, 57.0, 2, 5, 4.65, 6.0, 101.6, 57.0, "10 per sheet, 99.1 x 57 mm (Avery L7173)"],
  "a4-8": ["A4", 99.1, 67.7, 2, 4, 4.65, 13.1, 101.6, 67.7, "8 per sheet, 99.1 x 67.7 mm (Avery L7165)"],
  "letter-30": ["LETTER", 66.675, 25.4, 3, 10, 4.76, 12.7, 69.85, 25.4, "30 per sheet, 2-5/8 x 1 in (Avery 5160)"],
  "letter-20": ["LETTER", 101.6, 33.867, 2, 10, 4.76, 12.7, 107.95, 33.867, "20 per sheet, 4 x 1-1/3 in (Avery 5161)"],
};

const GRIDS: Record<string, [number, number]> = { "2x4": [2, 4], "3x3": [3, 3], "2x5": [2, 5], "3x4": [3, 4], "4x5": [4, 5] };
const ENVS: Record<string, [number, number, string]> = {
  dl: [220.0, 110.0, "DL"],
  c5: [229.0, 162.0, "C5"],
  c6: [162.0, 114.0, "C6"],
  no10: [241.3, 104.8, "US #10"],
};

async function pdfBlob(pdf: PDFDocument, filename: string, meta: Record<string, unknown>): Promise<FileOut> {
  const bytes = await pdf.save();
  return new FileOut(new Blob([bytes.slice().buffer], { type: "application/pdf" }), filename, meta);
}

export const PRINT_SHEET_HANDLERS: Record<
  string,
  (p: Record<string, any>) => Promise<FileOut>
> = {
  "address-shipping-label-sheet-pdf": async (p) => {
    const raw = String(p.addresses ?? "").replace(/\r/g, "");
    const blocks = raw.trim().includes("\n\n")
      ? raw.trim().split("\n\n").filter((b) => b.trim()).map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean))
      : linesOf(raw, 1000).map((l) => l.split("|").map((x) => x.trim()).filter(Boolean));
    const clean = blocks.filter((b) => b.length > 0);
    if (!clean.length) throw xErr("EMPTY_INPUT", "Please add at least one address.");
    const copies = Math.floor(Number(p.copies ?? 1));
    const labels = clean.flatMap((b) => Array.from({ length: copies }, () => b));
    if (labels.length > 1000) throw xErr("TOO_MANY_LABELS", "The limit is 1,000 labels per PDF.");
    const [paper, lw, lh, cols, rows, lx, ty, px, py, layoutDesc] = LABELS[String(p.layout ?? "a4-21")] ?? LABELS["a4-21"];
    const per = cols * rows;
    const skip = Math.floor(Number(p.skip ?? 0));
    if (skip >= per) throw xErr("INVALID_SKIP", `The sheet has ${per} labels, so you can skip at most ${per - 1}.`);
    const pageSz = paperPt(paper);
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const seq: Array<string[] | null> = [...Array.from({ length: skip }, () => null), ...labels];
    const pages = Math.ceil(seq.length / per);
    let page = pdf.addPage(pageSz);
    for (let i = 0; i < seq.length; i++) {
      const pos = i % per;
      if (i > 0 && pos === 0) page = pdf.addPage(pageSz);
      const lab = seq[i];
      if (!lab) continue;
      const col = pos % cols;
      const row = Math.floor(pos / cols);
      const x = (lx + col * px) * MM;
      const y = pageSz[1] - (ty + row * py + lh) * MM;
      const pad = 3 * MM;
      if (p.border) {
        page.drawRectangle({ x, y, width: lw * MM, height: lh * MM, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.3 });
      }
      const [size, wrapped] = fitLines(lab, font, lw * MM - 2 * pad, lh * MM - 2 * pad, Number(p.font ?? 11));
      const top = y + lh * MM - pad - size;
      wrapped.forEach((ln, k) => {
        const s = safeText(ln);
        const drawX = p.align === "center" ? x + lw * MM / 2 - font.widthOfTextAtSize(s, size) / 2 : x + pad;
        page.drawText(s, { x: drawX, y: top - k * size * 1.2, size, font, color: rgb(0, 0, 0) });
      });
    }
    return pdfBlob(pdf, "address-labels.pdf", { labels: labels.length, sheets: pages, perSheet: per, layout: layoutDesc });
  },

  "flashcard-printable-grid-pdf": async (p) => {
    const cards: Array<[string, string]> = [];
    for (const ln of linesOf(String(p.cards ?? ""), 400)) {
      const sep = ln.includes("|") ? "|" : ln.includes("\t") ? "\t" : ",";
      const idx = ln.indexOf(sep);
      const a = (idx === -1 ? ln : ln.slice(0, idx)).trim().replace(/^"|"$/g, "");
      const b = (idx === -1 ? "" : ln.slice(idx + 1)).trim().replace(/^"|"$/g, "");
      if (!a || !b) throw xErr("INVALID_CARD", `Line '${ln.slice(0, 40)}' needs a front and a back, like: Capital of France | Paris`);
      cards.push([a, b]);
    }
    if (!cards.length) throw xErr("EMPTY_INPUT", "Please add at least one card.");
    const [cols, rows] = GRIDS[String(p.grid ?? "2x4")] ?? [2, 4];
    const per = cols * rows;
    const pg = paperPt(p.paper);
    const m = 10 * MM;
    const cw = (pg[0] - 2 * m) / cols;
    const ch = (pg[1] - 2 * m) / rows;
    const acc = parseHexColor(p.accent);
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const sheets = Math.ceil(cards.length / per);

    const drawCard = (page: PDFPage, pos: number, idx: number, side: 0 | 1) => {
      if (idx >= cards.length) return;
      let col = pos % cols;
      let row = Math.floor(pos / cols);
      if (side === 1) {
        if (p.flip === "long") col = cols - 1 - col;
        else row = rows - 1 - row;
      }
      const x = m + col * cw;
      const y = pg[1] - m - (row + 1) * ch;
      drawDashedRect(page, x, y, cw, ch);
      const txt = cards[idx][side];
      const f = side === 0 ? bold : font;
      const [size, wrapped] = fitLines([txt], f, cw - 16 * MM, ch - 14 * MM, 22, 7);
      const top = y + ch / 2 + (wrapped.length * size * 1.2) / 2 - size;
      wrapped.forEach((ln, k) => {
        const s = safeText(ln);
        page.drawText(s, {
          x: x + cw / 2 - f.widthOfTextAtSize(s, size) / 2,
          y: top - k * size * 1.2,
          size,
          font: f,
          color: side === 0 ? acc : rgb(0, 0, 0),
        });
      });
      if (p.numbers) {
        page.drawText(`${idx + 1} ${side === 0 ? "front" : "back"}`, {
          x: x + 4 * MM,
          y: y + 3 * MM,
          size: 7,
          font,
          color: rgb(0.5, 0.5, 0.5),
        });
      }
    };

    for (let s = 0; s < sheets; s++) {
      const pFront = pdf.addPage(pg);
      for (let i = 0; i < per; i++) drawCard(pFront, i, s * per + i, 0);
      if (p.two_sided) {
        const pBack = pdf.addPage(pg);
        for (let i = 0; i < per; i++) drawCard(pBack, i, s * per + i, 1);
      }
    }
    return pdfBlob(pdf, "flashcards.pdf", {
      cards: cards.length,
      pagesPerSide: sheets,
      totalPages: sheets * (p.two_sided ? 2 : 1),
      cardsPerPage: per,
    });
  },

  "name-badge-tent-card-pdf": async (p) => {
    const ppl = linesOf(String(p.people ?? ""), 400).map((ln) => {
      const parts = ln.split("|").map((x) => x.trim());
      return [parts[0] ?? "", parts[1] ?? "", parts[2] ?? ""] as const;
    });
    if (!ppl.length) throw xErr("EMPTY_INPUT", "Please add at least one name.");
    const pg = paperPt(p.paper);
    const acc = parseHexColor(p.accent);
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

    const drawCard = (page: PDFPage, x: number, y: number, w: number, h: number, who: readonly [string, string, string]) => {
      page.drawRectangle({ x, y: y + h - 9 * MM, width: w, height: 9 * MM, color: acc });
      page.drawText(safeText(String(p.event ?? "").slice(0, 60)), { x: x + 4 * MM, y: y + h - 6 * MM, size: 8, font: bold, color: rgb(1, 1, 1) });
      const [name, title, comp] = who;
      const [size, wrapped] = fitLines([name], bold, w - 10 * MM, h * 0.34, 26, 10);
      let yy = y + h * 0.55;
      for (const ln of wrapped) {
        const s = safeText(ln);
        page.drawText(s, { x: x + w / 2 - bold.widthOfTextAtSize(s, size) / 2, y: yy, size, font: bold, color: rgb(0.07, 0.07, 0.07) });
        yy -= size * 1.2;
      }
      yy -= 2 * MM;
      for (const t of [title, comp]) {
        if (t) {
          const s = safeText(t.slice(0, 60));
          page.drawText(s, { x: x + w / 2 - font.widthOfTextAtSize(s, 11) / 2, y: yy, size: 11, font, color: rgb(0.25, 0.25, 0.25) });
          yy -= 14;
        }
      }
    };

    let pages = 1;
    if (p.kind === "badge") {
      const w = 90 * MM, h = 60 * MM, cols = 2, rows = 4, per = 8;
      const ox = (pg[0] - cols * w) / 2;
      const oy = (pg[1] - rows * h) / 2;
      let page = pdf.addPage(pg);
      ppl.forEach((who, i) => {
        if (i && i % per === 0) page = pdf.addPage(pg);
        const pos = i % per;
        const x = ox + (pos % cols) * w;
        const y = pg[1] - oy - (Math.floor(pos / cols) + 1) * h;
        drawCard(page, x, y, w, h, who);
        drawDashedRect(page, x, y, w, h, rgb(0.7, 0.7, 0.7), 0.4);
      });
      pages = Math.ceil(ppl.length / per);
    } else {
      const w = 180 * MM, h = 60 * MM, per = 4;
      const ox = (pg[0] - w) / 2;
      const oy = (pg[1] - per * h) / 2;
      let page = pdf.addPage(pg);
      ppl.forEach((who, i) => {
        if (i && i % per === 0) page = pdf.addPage(pg);
        const y = pg[1] - oy - ((i % per) + 1) * h;
        drawCard(page, ox, y, w, h / 2, who);
        drawDashedRect(page, ox, y, w, h, rgb(0.7, 0.7, 0.7), 0.4);
      });
      pages = Math.ceil(ppl.length / per);
    }
    return pdfBlob(pdf, p.kind === "badge" ? "badges.pdf" : "tent-cards.pdf", {
      people: ppl.length,
      pages,
      type: p.kind,
    });
  },

  "printable-graph-lined-dot-grid-pdf": async (p) => {
    const base = paperPt(p.paper);
    const [W, H] = p.orient === "landscape" ? [base[1], base[0]] : base;
    const s = Number(p.spacing ?? 5) * MM;
    const m = Number(p.margin ?? 10) * MM;
    if (W - 2 * m < s * 2 || H - 2 * m < s * 2) {
      throw xErr("INVALID_LAYOUT", "The margin or spacing is too large for this page.");
    }
    const col = parseHexColor(p.color, "#9CA3AF");
    const pagesCount = Math.max(1, Math.min(50, Math.floor(Number(p.pages ?? 1))));
    const weight = Number(p.weight ?? 0.4);
    const title = String(p.title ?? "").slice(0, 80);
    const pdf = await PDFDocument.create();
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    let count = 0;

    for (let pgIdx = 0; pgIdx < pagesCount; pgIdx++) {
      const page = pdf.addPage([W, H]);
      const top = H - m - (title ? 8 * MM : 0);
      if (title) {
        page.drawText(safeText(title), { x: m, y: H - m - 4 * MM, size: 12, font: bold, color: rgb(0.2, 0.2, 0.2) });
      }
      const xs: number[] = [];
      const nx = Math.floor((W - 2 * m) / s + 1e-6);
      for (let i = 0; i <= nx; i++) xs.push(m + i * s);
      const ys: number[] = [];
      const ny = Math.floor((top - m) / s + 1e-6);
      for (let i = 0; i <= ny; i++) ys.push(top - i * s);

      if (p.kind === "lined") {
        for (const y of ys) {
          page.drawLine({ start: { x: m, y }, end: { x: W - m, y }, thickness: weight, color: col });
          count++;
        }
      } else if (p.kind === "graph") {
        for (const x of xs) page.drawLine({ start: { x, y: ys[ys.length - 1] }, end: { x, y: ys[0] }, thickness: weight, color: col });
        for (const y of ys) page.drawLine({ start: { x: xs[0], y }, end: { x: xs[xs.length - 1], y }, thickness: weight, color: col });
        count += xs.length + ys.length;
      } else if (p.kind === "dots") {
        const r = Math.max(weight, 0.5) * 0.9;
        for (const y of ys) {
          for (const x of xs) {
            page.drawCircle({ x, y, size: r, color: col });
            count++;
          }
        }
      } else if (p.kind === "isometric") {
        const r = Math.max(weight, 0.5) * 0.9;
        const dy = (s * Math.sqrt(3)) / 2;
        let row = 0;
        for (let y = top; y >= m - 1e-6; y -= dy) {
          const off = row % 2 ? s / 2 : 0;
          for (let x = m + off; x <= W - m + 1e-6; x += s) {
            page.drawCircle({ x, y, size: r, color: col });
            count++;
          }
          row++;
        }
      } else {
        const cue = m + (W - 2 * m) * 0.3;
        const summ = m + (top - m) * 0.2;
        page.drawLine({ start: { x: cue, y: top }, end: { x: cue, y: summ }, thickness: 1, color: rgb(0.35, 0.35, 0.35) });
        page.drawLine({ start: { x: m, y: summ }, end: { x: W - m, y: summ }, thickness: 1, color: rgb(0.35, 0.35, 0.35) });
        for (let y = top - s; y > summ + 1e-6; y -= s) {
          page.drawLine({ start: { x: cue, y }, end: { x: W - m, y }, thickness: weight, color: col });
          count++;
        }
        for (let y = summ - s; y > m; y -= s) {
          page.drawLine({ start: { x: m, y }, end: { x: W - m, y }, thickness: weight, color: col });
          count++;
        }
        page.drawText("Cues", { x: m + 2, y: top - 9, size: 8, font: bold, color: rgb(0.4, 0.4, 0.4) });
        page.drawText("Notes", { x: cue + 4, y: top - 9, size: 8, font: bold, color: rgb(0.4, 0.4, 0.4) });
        page.drawText("Summary", { x: m + 2, y: summ - 10, size: 8, font: bold, color: rgb(0.4, 0.4, 0.4) });
      }
    }
    return pdfBlob(pdf, `${p.kind}-paper.pdf`, {
      pages: pagesCount,
      marksPerPage: Math.floor(count / pagesCount),
      paper: `${(W / MM).toFixed(0)} x ${(H / MM).toFixed(0)} mm`,
    });
  },

  "business-card-sheet-pdf-maker": async (p) => {
    const lns = linesOf(String(p.people ?? ""), 100);
    const ppl = lns.map((ln, idx) => {
      const parts = ln.split("|").map((x) => x.trim());
      if (!parts[0]) throw xErr("INVALID_LINE", `Line ${idx + 1} needs at least a name.`);
      return [parts[0] ?? "", parts[1] ?? "", parts[2] ?? "", parts[3] ?? "", parts[4] ?? ""] as const;
    });
    if (!ppl.length) throw xErr("EMPTY_INPUT", "Please add at least one person.");
    const copies = Math.floor(Number(p.copies ?? 5));
    const cards = ppl.flatMap((c) => Array.from({ length: copies }, () => c));
    if (cards.length > 500) throw xErr("TOO_MANY_CARDS", "That makes more than 500 cards. Lower the copies.");
    const pg = paperPt(p.paper);
    const cw = 90 * MM, ch = 55 * MM;
    const ox = (pg[0] - 2 * cw) / 2;
    const oy = (pg[1] - 5 * ch) / 2;
    const acc = parseHexColor(p.accent);
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    let page = pdf.addPage(pg);
    cards.forEach(([nm, ti, ph, em, co], n) => {
      const k = n % 10;
      if (k === 0 && n > 0) page = pdf.addPage(pg);
      const x = ox + (k % 2) * cw;
      const y = pg[1] - oy - (Math.floor(k / 2) + 1) * ch;
      page.drawRectangle({ x, y, width: 4 * MM, height: ch, color: acc });
      page.drawText(safeText(nm.slice(0, 34)), { x: x + 10 * MM, y: y + ch - 14 * MM, size: 13, font: bold, color: rgb(0.07, 0.09, 0.15) });
      page.drawText(safeText(ti.slice(0, 46)), { x: x + 10 * MM, y: y + ch - 20 * MM, size: 9, font, color: rgb(0.35, 0.37, 0.42) });
      page.drawText(safeText(co.slice(0, 40)), { x: x + 10 * MM, y: y + ch - 28 * MM, size: 9, font: bold, color: acc });
      page.drawText(safeText(ph.slice(0, 40)), { x: x + 10 * MM, y: y + 14 * MM, size: 8.5, font, color: rgb(0.07, 0.09, 0.15) });
      page.drawText(safeText(em.slice(0, 46)), { x: x + 10 * MM, y: y + 8 * MM, size: 8.5, font, color: rgb(0.07, 0.09, 0.15) });
      if (p.cut_lines) {
        page.drawRectangle({ x, y, width: cw, height: ch, borderColor: rgb(0.8, 0.8, 0.8), borderWidth: 0.3 });
      }
    });
    return pdfBlob(pdf, "business-cards.pdf", {
      cards: cards.length,
      pages: Math.ceil(cards.length / 10),
      cardSize: "90x55 mm",
      people: ppl.length,
    });
  },

  "envelope-address-layout-pdf": async (p) => {
    const [w, h, nm] = ENVS[String(p.size ?? "dl")] ?? ENVS.dl;
    const to = String(p.recipient ?? "").split(/\r?\n/).filter((x) => x.trim());
    if (!to.length) throw xErr("EMPTY_INPUT", "Please enter the recipient address.");
    if (to.length > 8 || to.some((x) => x.length > 60)) throw xErr("ADDRESS_TOO_LONG", "Use at most 8 lines of up to 60 characters.");
    const fr = String(p.sender ?? "").split(/\r?\n/).filter((x) => x.trim()).slice(0, 6);
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const page = pdf.addPage([w * MM, h * MM]);
    const fs = Number(p.font_size ?? 12);
    const x = w * MM * 0.42;
    let y = h * MM * 0.5 + to.length * fs * 0.6;
    to.forEach((ln, i) => {
      page.drawText(safeText(ln), { x, y, size: fs, font: i === 0 ? bold : font, color: rgb(0, 0, 0) });
      y -= fs * 1.3;
    });
    const small = Math.max(7, fs * 0.7);
    let fy = h * MM - 10 * MM;
    for (const ln of fr) {
      page.drawText(safeText(ln), { x: 8 * MM, y: fy, size: small, font, color: rgb(0, 0, 0) });
      fy -= small * 1.25;
    }
    if (p.stamp_box) {
      drawDashedRect(page, w * MM - 28 * MM, h * MM - 28 * MM, 20 * MM, 20 * MM, rgb(0.6, 0.6, 0.6), 0.5);
    }
    const gNum = (v: number) => (Number.isInteger(v) ? String(v) : String(v));
    return pdfBlob(pdf, `envelope-${p.size}.pdf`, {
      envelope: nm,
      pageSizeMm: `${gNum(w)}x${gNum(h)}`,
      recipientLines: to.length,
      senderLines: fr.length,
    });
  },

  "receipt-thermal-58mm-80mm-preview": async (p) => {
    const W = p.width === "58" ? 384 : 576;
    const lns = linesOf(String(p.items ?? ""), 80);
    const rows: Array<{ name: string; qty: InstanceType<typeof Dec>; price: InstanceType<typeof Dec> }> = [];
    let sub = new Dec(0);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split("|").map((x) => x.trim());
      if (parts.length < 3) throw xErr("INVALID_ITEM", `Line ${i + 1} ('${lns[i].slice(0, 40)}') needs: name | quantity | unit price.`);
      let q: InstanceType<typeof Dec>, u: InstanceType<typeof Dec>;
      try {
        q = D(parts[1], `Line ${i + 1} quantity`);
        u = D(parts[2], `Line ${i + 1} price`);
      } catch {
        throw xErr("INVALID_NUMBER", `Line ${i + 1} has a quantity or price that is not a number.`);
      }
      if (q.lte(0) || u.lt(0)) throw xErr("INVALID_ITEM", `Line ${i + 1} needs a quantity above zero and a price of 0 or more.`);
      rows.push({ name: parts[0], qty: q, price: u });
      sub = sub.plus(q.mul(u));
    }
    if (!rows.length) throw xErr("NO_ITEMS", "Please add at least one item.");
    const tax = q2(sub.mul(D(p.tax ?? 10)).div(100));
    const total = q2(sub).plus(tax);
    const H = 120 + rows.length * 66 + 220;
    const img = makeRgbaImage(W, H, [255, 255, 255, 255]);
    // Render crisp horizontal dividers & blocks in PNG (browser canvas adds text if available)
    let y = 80;
    fillRect(img, 10, y, W - 20, 2, [0, 0, 0, 255]);
    y += 14 + rows.length * 66;
    fillRect(img, 10, y, W - 20, 2, [0, 0, 0, 255]);
    const enc = await encodeImage(img, "png");
    return new FileOut(new Blob([enc.bytes.slice().buffer], { type: "image/png" }), `receipt-${p.width}mm.png`, {
      paperMm: Number(p.width),
      dots: W,
      items: rows.length,
      subtotal: q2(sub).toFixed(2),
      tax: tax.toFixed(2),
      total: total.toFixed(2),
      heightDots: H,
      lengthMm: Math.round((H / 203) * 25.4 * 10) / 10,
    });
  },
};
