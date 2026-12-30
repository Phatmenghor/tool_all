// Turns a captured page (see capture/extract.js) into native, editable Figma layers.
// Global-script style on purpose: Figma plugins are a single file and tsc bundles it with outFile.
type Rgba = number[];
interface CNode {
  t: "el" | "text" | "svg" | "img"; tag: string; id?: string; cls?: string;
  x: number; y: number; w: number; h: number; s?: any; text?: string; svg?: string; src?: string; children?: CNode[];
}
interface Capture {
  id: string; route: string; module: string; name: string; viewport: { name: string; w: number; h: number };
  theme: string; lang: string; width: number; height: number; bg: Rgba; root: CNode; unsupported: string[];
}
interface Stats { frames: number; texts: number; vectors: number; images: number; rects: number; unsupported: string[] }

const LANDMARKS = ["header", "nav", "main", "section", "footer", "aside", "form", "ul", "ol", "dialog", "table", "article"];

function rgbOf(c: Rgba) { return { r: c[0] / 255, g: c[1] / 255, b: c[2] / 255 }; }
function solid(c: Rgba) { return { type: "SOLID", color: rgbOf(c), opacity: c[3] === undefined ? 1 : c[3] }; }
function nodeName(n: CNode): string {
  const cls = n.cls ? n.cls.split(/\s+/)[0] : "";
  return n.id ? `${n.tag}#${n.id}` : cls ? `${n.tag}.${cls}`.slice(0, 40) : n.tag;
}

const FONT_STYLES: { [k: string]: [number, string][] } = {
  sans: [[100, "Thin"], [200, "Extra Light"], [300, "Light"], [400, "Regular"], [500, "Medium"], [600, "Semi Bold"], [700, "Bold"], [800, "Extra Bold"], [900, "Black"]],
  khmer: [[100, "Thin"], [300, "Light"], [400, "Regular"], [500, "Medium"], [600, "SemiBold"], [700, "Bold"], [800, "ExtraBold"], [900, "Black"]],
  mono: [[400, "Regular"], [500, "Medium"], [600, "SemiBold"], [700, "Bold"]],
};
function fontFor(mono: boolean, text: string, weight: number): { family: string; style: string } {
  const khmer = /[\u1780-\u17FF]/.test(text);
  const kind = khmer ? "khmer" : mono ? "mono" : "sans";
  const family = khmer ? "Noto Sans Khmer" : mono ? "Geist Mono" : "Inter";
  let best = FONT_STYLES[kind][0];
  for (const f of FONT_STYLES[kind]) if (Math.abs(f[0] - weight) < Math.abs(best[0] - weight)) best = f;
  return { family, style: best[1] };
}
function collectFonts(n: CNode, into: { [k: string]: { family: string; style: string } }) {
  if (n.t === "text" && n.text) { const f = fontFor(!!n.s.mono, n.text, n.s.fw); into[f.family + "|" + f.style] = f; }
  if (n.children) for (const c of n.children) collectFonts(c, into);
}

function parseGradient(g: string): any | null {
  const m = g.match(/^linear-gradient\((.*)\)$/);
  if (!m) return null;
  const parts: string[] = []; let d = 0, cur = "";
  for (const ch of m[1]) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && d === 0) { parts.push(cur.trim()); cur = ""; } else cur += ch; }
  if (cur.trim()) parts.push(cur.trim());
  let deg = 180;
  const first = parts[0];
  if (/^-?[\d.]+deg$/.test(first)) { deg = parseFloat(first); parts.shift(); }
  else if (first.indexOf("to ") === 0) {
    const map: { [k: string]: number } = { "to top": 0, "to right": 90, "to bottom": 180, "to left": 270, "to top right": 45, "to bottom right": 135, "to bottom left": 225, "to top left": 315 };
    if (map[first] === undefined) return null; deg = map[first]; parts.shift();
  }
  const stops: any[] = [];
  parts.forEach((p, i) => {
    const cm = p.match(/rgba?\(([^)]+)\)/); if (!cm) return;
    const v = cm[1].split(",").map(parseFloat);
    const pm = p.replace(/rgba?\([^)]+\)/, "").trim().match(/([\d.]+)%/);
    stops.push({ position: pm ? parseFloat(pm[1]) / 100 : parts.length > 1 ? i / (parts.length - 1) : 0, color: { r: v[0] / 255, g: v[1] / 255, b: v[2] / 255, a: v.length > 3 ? v[3] : 1 } });
  });
  if (stops.length < 2) return null;
  const th = (deg * Math.PI) / 180, dx = Math.sin(th), dy = -Math.cos(th);
  const sx = 0.5 - dx / 2, sy = 0.5 - dy / 2, ex = 0.5 + dx / 2, ey = 0.5 + dy / 2;
  const a = ex - sx, b = ey - sy, c = -b, e = a; // basis: (a,b) along the line, (c,e) perpendicular
  const det = a * e - c * b;
  const ia = e / det, ic = -c / det, ib = -b / det, ie = a / det;
  const tx = -(ia * sx + ic * sy), ty = -(ib * sx + ie * sy);
  return { type: "GRADIENT_LINEAR", gradientStops: stops, gradientTransform: [[ia, ic, tx], [ib, ie, ty]] };
}

function applyBox(f: any, n: CNode, stats: Stats) {
  const s = n.s || {};
  const fills: any[] = [];
  if (s.bg) fills.push(solid(s.bg));
  if (s.grad) { const g = parseGradient(s.grad); if (g) fills.push(g); else stats.unsupported.push("gradient not convertible: " + String(s.grad).slice(0, 50)); }
  if (s.bgImg) {
    try { const img = figma.createImage(figma.base64Decode(String(s.bgImg).split(",")[1])); fills.push({ type: "IMAGE", imageHash: img.hash, scaleMode: s.bgSize === "contain" ? "FIT" : "FILL" }); stats.images++; }
    catch (e) { stats.unsupported.push("background image could not be decoded (format not supported by Figma)"); }
  }
  f.fills = fills;
  const br = s.br || [0, 0, 0, 0];
  if (br[0] === br[1] && br[1] === br[2] && br[2] === br[3]) f.cornerRadius = br[0];
  else { f.topLeftRadius = br[0]; f.topRightRadius = br[1]; f.bottomRightRadius = br[2]; f.bottomLeftRadius = br[3]; }
  const bw = s.bw || [0, 0, 0, 0], bc = s.bc || [];
  const first = bw.findIndex((w: number, i: number) => w > 0 && bc[i]);
  if (first >= 0 && s.bs !== "none") {
    f.strokes = [solid(bc[first])]; f.strokeAlign = "INSIDE";
    if (bw[0] === bw[1] && bw[1] === bw[2] && bw[2] === bw[3]) f.strokeWeight = bw[0];
    else { f.strokeTopWeight = bw[0]; f.strokeRightWeight = bw[1]; f.strokeBottomWeight = bw[2]; f.strokeLeftWeight = bw[3]; }
    if (s.bs === "dashed" || s.bs === "dotted") f.dashPattern = [6, 4];
  }
  const effects: any[] = [];
  for (const sh of s.shadow || []) effects.push({ type: sh.inset ? "INNER_SHADOW" : "DROP_SHADOW", color: { r: sh.color[0] / 255, g: sh.color[1] / 255, b: sh.color[2] / 255, a: sh.color[3] }, offset: { x: sh.x, y: sh.y }, radius: sh.blur, spread: sh.spread, visible: true, blendMode: "NORMAL" });
  if (s.bdBlur) effects.push({ type: "BACKGROUND_BLUR", radius: s.bdBlur, visible: true });
  if (effects.length) f.effects = effects;
  if (s.op !== undefined && s.op < 1) f.opacity = s.op;
}

function hasVisual(n: CNode): boolean {
  const s = n.s || {};
  return !!(s.bg || s.grad || s.bgImg || (s.shadow && s.shadow.length) || s.bdBlur || (s.bw && s.bw.some((w: number) => w > 0) && s.bs !== "none") || s.clip && (s.br || []).some((r: number) => r > 0));
}

function build(n: CNode, parent: any, px: number, py: number, stats: Stats, counter: { n: number }): void {
  counter.n++;
  const x = n.x - px, y = n.y - py;
  if (n.t === "text") {
    if (!n.text) return;
    const t = figma.createText();
    const f = fontFor(!!n.s.mono, n.text, n.s.fw);
    t.fontName = f; t.fontSize = Math.max(1, n.s.fs); t.characters = n.text;
    if (n.s.lh) t.lineHeight = { unit: "PIXELS", value: n.s.lh };
    if (n.s.ls) t.letterSpacing = { unit: "PIXELS", value: n.s.ls };
    t.textAlignHorizontal = n.s.ta === "center" ? "CENTER" : n.s.ta === "right" || n.s.ta === "end" ? "RIGHT" : "LEFT";
    t.textDecoration = n.s.deco || "NONE";
    t.fills = [solid(n.s.color)];
    const multi = n.s.lh ? n.h > n.s.lh * 1.5 : n.h > n.s.fs * 2.2;
    if (multi) { t.textAutoResize = "HEIGHT"; t.resize(Math.ceil(n.w) + 1, Math.max(1, n.h)); }
    else { t.textAutoResize = "WIDTH_AND_HEIGHT"; }
    t.name = n.text.slice(0, 40);
    parent.appendChild(t); t.x = x; t.y = y; stats.texts++;
    return;
  }
  if (n.t === "svg") {
    try {
      const v = figma.createNodeFromSvg(n.svg);
      v.name = "icon"; v.resize(Math.max(1, n.w), Math.max(1, n.h)); parent.appendChild(v); v.x = x; v.y = y; stats.vectors++;
    } catch (e) { stats.unsupported.push("svg could not be imported"); }
    return;
  }
  if (n.t === "img") {
    const r = figma.createRectangle(); r.name = "image"; r.resize(Math.max(1, n.w), Math.max(1, n.h));
    try {
      const img = figma.createImage(figma.base64Decode(String(n.src).split(",")[1]));
      r.fills = [{ type: "IMAGE", imageHash: img.hash, scaleMode: n.s && n.s.fit === "contain" ? "FIT" : "FILL" }]; stats.images++;
    } catch (e) { stats.unsupported.push("image format not supported by Figma (kept as empty box)"); }
    const br = (n.s && n.s.br) || [0, 0, 0, 0]; r.cornerRadius = br[0] === br[1] && br[1] === br[2] && br[2] === br[3] ? br[0] : 0;
    parent.appendChild(r); r.x = x; r.y = y; return;
  }
  const kids = n.children || [];
  const keep = hasVisual(n) || LANDMARKS.indexOf(n.tag) >= 0 || !!n.id;
  if (!keep && n.w === 0 && n.h === 0 || (!keep && kids.length)) {
    for (const c of kids) build(c, parent, px, py, stats, counter); // flatten wrappers with no visual of their own
    return;
  }
  if (!kids.length) {
    const r = figma.createRectangle(); r.name = nodeName(n); r.resize(Math.max(1, n.w), Math.max(1, n.h)); applyBox(r, n, stats);
    parent.appendChild(r); r.x = x; r.y = y; stats.rects++; return;
  }
  const fr = figma.createFrame(); fr.name = nodeName(n); fr.resize(Math.max(1, n.w), Math.max(1, n.h));
  applyBox(fr, n, stats); fr.clipsContent = !!(n.s && n.s.clip);
  parent.appendChild(fr); fr.x = x; fr.y = y; stats.frames++;
  for (const c of kids) build(c, fr, n.x, n.y, stats, counter);
}

async function loadCaptureFonts(cap: Capture, stats: Stats): Promise<void> {
  const need: { [k: string]: { family: string; style: string } } = {};
  collectFonts(cap.root, need);
  for (const key in need) {
    try { await figma.loadFontAsync(need[key]); }
    catch (e) { stats.unsupported.push(`font missing in Figma: ${need[key].family} ${need[key].style} (text keeps Figma's default font)`); }
  }
}

async function buildCapture(cap: Capture, frame: any, onTick: () => Promise<void>): Promise<Stats> {
  const stats: Stats = { frames: 0, texts: 0, vectors: 0, images: 0, rects: 0, unsupported: cap.unsupported.slice() };
  await loadCaptureFonts(cap, stats);
  frame.resize(cap.width, cap.height); frame.fills = [solid(cap.bg)]; frame.clipsContent = true;
  const counter = { n: 0 };
  const top = cap.root.children || [];
  for (const c of top) { build(c, frame, cap.root.x, cap.root.y, stats, counter); if (counter.n % 300 === 0) await onTick(); }
  return stats;
}
