/* Pure print layout & paper calculators (port of print_tools.py calculators). */
import { xErr } from "../shared/xkit";

const PAPERS: Record<string, [number, number]> = {
  a4: [210.0, 297.0],
  letter: [215.9, 279.4],
  a3: [297.0, 420.0],
  legal: [215.9, 355.6],
};
const LB: Record<string, number> = { bond: 3.7597, text: 1.4802, cover: 2.7036, index: 1.8139 };
const CALIPER: Record<string, number> = { "70": 0.09, "80": 0.1, "90": 0.11, "100": 0.12, "120gloss": 0.115, news: 0.075 };

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const pyFloatStr1 = (n: number) => {
  const v = r1(n);
  return Number.isInteger(v) ? `${v}.0` : String(v);
};
const gFmt = (n: number) => Number(n.toPrecision(6)).toString();

export const PRINT_CALC_HANDLERS: Record<string, (p: Record<string, any>) => Record<string, unknown>> = {
  "duplex-page-order-calculator": (p) => {
    const n = Math.floor(Number(p.pages ?? 8));
    if (p.mode === "duplex") {
      const odd: number[] = [];
      const even: number[] = [];
      for (let i = 1; i <= n; i += 2) odd.push(i);
      for (let i = 2; i <= n; i += 2) even.push(i);
      const rev = p.stack === "face-down";
      const pass2 = rev ? [...even].reverse() : even;
      const sheets = odd.map((o, i) => ({ sheet: i + 1, front: o, back: o + 1 <= n ? o + 1 : "blank" }));
      const oddHead = odd.slice(0, 12).join(",") + (odd.length > 12 ? "..." : "");
      return {
        answer: `Print pages ${oddHead} first, then reload and print the even pages`,
        pages: n,
        sheetsOfPaper: odd.length,
        pass1OddPages: odd.join(", "),
        pass2EvenPages: pass2.join(", "),
        pass2Note: rev
          ? "Even pages are listed in reverse because the first pass leaves page 1 at the bottom of the stack."
          : "Even pages are in normal order because page 1 is on top.",
        sheets: sheets.slice(0, 500),
      };
    }
    const total = Math.ceil(n / 4) * 4;
    const blanks = total - n;
    const spb = Math.floor(Number(p.sheets_per_booklet ?? 0));
    const perGroup = spb ? spb * 4 : total;
    const groups: number[][] = [];
    if (perGroup !== total) {
      for (let g = 0; g < total; g += perGroup) {
        const end = Math.min(g + perGroup, total);
        groups.push(Array.from({ length: end - g }, (_, i) => g + i));
      }
    } else {
      groups.push(Array.from({ length: total }, (_, i) => i));
    }
    const out: Array<Record<string, unknown>> = [];
    let sheetNo = 0;
    const lab = (v: number) => (v <= n ? String(v) : "blank");
    groups.forEach((pages0, gi) => {
      const base = pages0[0];
      const cnt = pages0.length;
      for (let s = 0; s < Math.floor(cnt / 4); s++) {
        sheetNo++;
        let fl = base + cnt - 2 * s;
        let fr = base + 2 * s + 1;
        let bl = base + 2 * s + 2;
        let br = base + cnt - 2 * s - 1;
        if (p.binding === "rtl") {
          [fl, fr, bl, br] = [fr, fl, br, bl];
        }
        out.push({
          group: gi + 1,
          sheet: sheetNo,
          "front left": lab(fl),
          "front right": lab(fr),
          "back left": lab(bl),
          "back right": lab(br),
        });
      }
    });
    const seq = out.flatMap((r) => [String(r["front left"]), String(r["front right"]), String(r["back left"]), String(r["back right"])]);
    return {
      answer: `${sheetNo} sheets of paper (${sheetNo * 2} printed sides), ${blanks} blank page(s) added`,
      pages: n,
      paddedTo: total,
      blankPages: blanks,
      sheetsOfPaper: sheetNo,
      booklets: groups.length,
      pdfPageSequence: seq.join(", "),
      howToPrint: "Print the pages in this order as 2-up, double-sided with flip on the short edge, then fold the stack in half.",
      sheets: out,
    };
  },

  "poster-banner-margin-calculator": (p) => {
    const f: Record<string, number> = { cm: 10.0, in: 25.4, mm: 1.0 };
    const mul = f[String(p.unit ?? "cm")] ?? 10.0;
    const W = Number(p.width ?? 100) * mul;
    const H = Number(p.height ?? 70) * mul;
    const [pw, ph] = PAPERS[String(p.paper ?? "a4")] ?? PAPERS.a4;
    const ov = Number(p.overlap ?? 10);
    const mg = Number(p.margin ?? 0);
    const opts = [
      ["portrait", pw, ph] as const,
      ["landscape", ph, pw] as const,
    ].map(([name, a, b]) => {
      const ua = a - 2 * mg;
      const ub = b - 2 * mg;
      if (ua <= ov || ub <= ov) {
        throw xErr("OVERLAP_TOO_LARGE", "The overlap and margins leave no printable area on the sheet.");
      }
      const cols = Math.max(1, Math.ceil((W - ov) / (ua - ov)));
      const rows = Math.max(1, Math.ceil((H - ov) / (ub - ov)));
      return {
        orientation: name,
        across: cols,
        down: rows,
        sheets: cols * rows,
        coveredWidthMm: r1(cols * (ua - ov) + ov),
        coveredHeightMm: r1(rows * (ub - ov) + ov),
      };
    });
    const best = [...opts].sort((a, b) => a.sheets - b.sheets || (a.orientation === "portrait" ? -1 : 1))[0];
    return {
      answer: `${best.sheets} sheets (${best.across} across x ${best.down} down, ${best.orientation})`,
      posterMm: `${gFmt(W)} x ${gFmt(H)}`,
      bestOrientation: best.orientation,
      sheets: best.sheets,
      across: best.across,
      down: best.down,
      options: opts,
      wasteMm: `${pyFloatStr1(best.coveredWidthMm - W)} wide, ${pyFloatStr1(best.coveredHeightMm - H)} high`,
    };
  },

  "paper-weight-gsm-caliper-converter": (p) => {
    const val = Number(p.value ?? 80);
    const unit = String(p.unit ?? "gsm");
    const gsm = unit === "gsm" ? val : val * (LB[unit] ?? 1);
    const k = ({ uncoated: 1.25, coated: 0.95, card: 1.35 }[String(p.stock ?? "uncoated")] ?? 1.25);
    const micron = gsm * k;
    const conv: Record<string, number> = {};
    for (const [u, mult] of Object.entries(LB)) conv[u] = r1(gsm / mult);
    const kind = gsm < 70
      ? "light (leaflets)"
      : gsm < 100
        ? "standard office paper"
        : gsm < 170
          ? "heavy (brochures, flyers)"
          : gsm < 250
            ? "light card (postcards)"
            : "thick card (covers)";
    return {
      answer: `${gsm.toFixed(1)} gsm = ${pyFloatStr1(conv.bond)} lb bond; about ${Math.round(micron)} microns thick`,
      gsm: r1(gsm),
      lbBond: conv.bond,
      lbText: conv.text,
      lbCover: conv.cover,
      lbIndex: conv.index,
      caliperMicrons: Math.round(micron),
      caliperMm: r3(micron / 1000),
      caliperPoints: r1(micron / 25.4),
      sheetsPer10mm: Math.trunc(10000 / micron),
      typicalUse: kind,
      note: "Thickness is an estimate. Paper makers publish exact values.",
    };
  },

  "book-spine-width-calculator": (p) => {
    let pages = Math.floor(Number(p.pages ?? 300));
    if (pages % 2) pages += 1;
    const cal = Number(p.caliper ?? 0) || (CALIPER[String(p.paper ?? "80")] ?? 0.1);
    const block = (pages / 2) * cal;
    const extra = p.binding === "hardback" ? 6.0 : 0.0;
    const spine = block + extra;
    const trimW = Number(p.trim_w ?? 148);
    const trimH = Number(p.trim_h ?? 210);
    const bleed = Number(p.bleed ?? 3);
    const coverW = 2 * trimW + spine + 2 * bleed + (p.binding === "hardback" ? 34.0 : 0);
    const coverH = trimH + 2 * bleed + (p.binding === "hardback" ? 34.0 : 0);
    return {
      answer: `Spine width ${spine.toFixed(2)} mm for ${pages} pages`,
      pagesUsed: pages,
      sheets: pages / 2,
      sheetThicknessMm: cal,
      bookBlockMm: r2(block),
      spineMm: r2(spine),
      spineInches: r3(spine / 25.4),
      fullCoverWidthMm: r2(coverW),
      fullCoverHeightMm: r2(coverH),
      spineTextFits: spine >= 6 ? "yes" : "no (under 6 mm, leave the spine blank)",
      note: "Printers publish their own spine formula. Confirm with them before final artwork.",
    };
  },
};
