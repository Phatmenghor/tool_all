/* All 20 Social Media Tools (100% browser-side, port of social_tools.py). */
import JSZip from "jszip";
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/social-media-tools.json";
import { addDays, iso, parseIsoDate, weekday } from "../shared/dates";
import { Dec } from "../shared/doc-common";
import {
  cropImage,
  decodeImage,
  encodeImage,
  fillRect,
  fitImage,
  makeRgbaImage,
  parseHexRgba,
  strokeRect,
  tryCanvas2d,
  type Rgba,
} from "../shared/img-canvas";
import { pyFixed } from "../shared/py";
import { FileOut, TextOut } from "../shared/report";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const enc = new TextEncoder();

const PRESETS: Record<string, [number, number, string]> = {
  "ig-square": [1080, 1080, "Instagram square"],
  "ig-portrait": [1080, 1350, "Instagram portrait 4:5"],
  "ig-landscape": [1080, 566, "Instagram landscape"],
  "story-reel": [1080, 1920, "Story / Reel / TikTok 9:16"],
  "youtube-thumb": [1280, 720, "YouTube thumbnail"],
  "x-post": [1600, 900, "X post image 16:9"],
  "linkedin-post": [1200, 627, "LinkedIn post"],
  "fb-post": [1200, 630, "Facebook link post"],
  "fb-cover": [820, 312, "Facebook cover"],
};

const LIMITS: Record<string, [number, number, number]> = {
  instagram: [2200, 150, 125],
  tiktok: [4000, 80, 100],
  x: [280, 160, 280],
  linkedin: [3000, 220, 210],
  facebook: [63206, 101, 477],
  youtube: [5000, 1000, 100],
};

const BLANK = "⠀";

function stemOf(files: File[], fallback: string): string {
  const name = files[0]?.name ?? fallback;
  const stem = (name.split(/[/\\]/).pop() ?? fallback).replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "");
  return (stem || fallback).slice(0, 60);
}

function escHtml(s: string, quote = false): string {
  let out = s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  if (quote) out = out.replace(/"/g, "&quot;");
  return out;
}

function xWeight(s: string): number {
  const replaced = s.replace(/https?:\/\/\S+/g, "x".repeat(23));
  let total = 0;
  for (const c of replaced) {
    const cp = c.codePointAt(0)!;
    if (
      (cp >= 0x1100 && cp <= 0x11ff) ||
      (cp >= 0x2e80 && cp <= 0xd7ff) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xff00 && cp <= 0xffef) ||
      cp >= 0x1f000
    ) {
      total += 2;
    } else {
      total += 1;
    }
  }
  return total;
}

function pLen(s: string, site: string): number {
  return site === "x" ? xWeight(s) : [...s].length;
}

function parseTs(s: string): number | null {
  const parts = s.split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((x) => !/^\d+$/.test(x))) return null;
  const v = parts.map(Number);
  if (v.slice(1).some((x) => x > 59)) return null;
  return v.length === 2 ? v[0] * 60 + v[1] : v[0] * 3600 + v[1] * 60 + v[2];
}

function fmtTsShort(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const HANDLE_RULES: Record<string, [number, number, RegExp, string]> = {
  instagram: [1, 30, /^[a-z0-9._]+$/, "letters, numbers, . and _"],
  x: [4, 15, /^[a-z0-9_]+$/, "letters, numbers and _"],
  tiktok: [2, 24, /^[a-z0-9._]+$/, "letters, numbers, . and _"],
  youtube: [3, 30, /^[a-z0-9._-]+$/, "letters, numbers, . _ and -"],
  facebook: [5, 50, /^[a-z0-9.]+$/, "letters, numbers and ."],
  linkedin: [3, 100, /^[a-z0-9-]+$/, "letters, numbers and -"],
};

function handleOk(h: string, rule: [number, number, RegExp, string]): boolean {
  const [lo, hi, rx] = rule;
  return h.length >= lo && h.length <= hi && rx.test(h) && !h.endsWith(".") && !h.includes("..") && !h.startsWith(".");
}

function wrapMeasure(s: string, fontPx: number, maxW: number, measure?: (t: string) => number): string[] {
  const meas = measure ?? ((t: string) => t.length * fontPx * 0.52);
  const words = s.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (meas(t) <= maxW || !cur) {
      cur = t;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function renderCanvasText(
  img: { width: number; height: number; rgba: Uint8Array },
  drawFn: (ctx: CanvasRenderingContext2D) => void,
): void {
  const c2d = tryCanvas2d(img.width, img.height);
  if (!c2d) return;
  const id = new ImageData(new Uint8ClampedArray(img.rgba), img.width, img.height);
  c2d.ctx.putImageData(id, 0, 0);
  drawFn(c2d.ctx);
  img.rgba.set(c2d.ctx.getImageData(0, 0, img.width, img.height).data);
}

const BOLD_MAP: Record<string, string> = {};
for (let i = 0; i < 26; i++) {
  BOLD_MAP[String.fromCharCode(65 + i)] = String.fromCodePoint(0x1d5d4 + i);
  BOLD_MAP[String.fromCharCode(97 + i)] = String.fromCodePoint(0x1d5ee + i);
}
for (let i = 0; i < 10; i++) {
  BOLD_MAP[String.fromCharCode(48 + i)] = String.fromCodePoint(0x1d7ec + i);
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function csvEsc(v: string): string {
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export const SOCIAL_ENGINES = xkitEngine(catalog, {
  "social-post-image-resizer": async (p, files) => {
    const file = files[0];
    if (!file) throw xErr("MISSING_FILES", "Please choose a picture.");
    const im = await decodeImage(file);
    const [w, h, label] = PRESETS[String(p.preset)];
    const bg = parseHexRgba(p.background, [255, 255, 255, 255]);
    const out = fitImage(im, w, h, p.fit === "pad" ? "pad" : "crop", String(p.focus), bg);
    const fmt = p.format === "jpg" ? "jpg" : "png";
    const { bytes, ext, mime } = await encodeImage(out, fmt, [bg[0], bg[1], bg[2]]);
    return new FileOut(new Blob([bytes as BlobPart], { type: mime }), `${stemOf(files, "picture")}-${p.preset}.${ext}`, {
      preset: label,
      width: w,
      height: h,
      from: `${im.width}x${im.height}`,
      fit: p.fit,
    });
  },

  "social-carousel-image-splitter": async (p, files) => {
    const file = files[0];
    if (!file) throw xErr("MISSING_FILES", "Please choose a picture.");
    const im = await decodeImage(file);
    const n = Math.floor(Number(p.slides));
    const sw = 1080;
    const sh = p.ratio === "square" ? 1080 : 1350;
    const full = fitImage(im, n * sw, sh, "crop", String(p.focus));
    const fmt = p.format === "jpg" ? "jpg" : "png";
    const zip = new JSZip();
    for (let i = 0; i < n; i++) {
      const tile = cropImage(full, i * sw, 0, sw, sh);
      const { bytes, ext } = await encodeImage(tile, fmt);
      zip.file(`slide-${String(i + 1).padStart(2, "0")}.${ext}`, bytes);
    }
    const zipBytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    return new FileOut(new Blob([zipBytes as BlobPart], { type: "application/zip" }), `${stemOf(files, "carousel")}-carousel.zip`, {
      slides: n,
      slideSize: `${sw}x${sh}`,
      totalWidth: n * sw,
    });
  },

  "instagram-grid-splitter": async (p, files) => {
    const file = files[0];
    if (!file) throw xErr("MISSING_FILES", "Please choose a picture.");
    const im = await decodeImage(file);
    const cols = 3;
    const rows = Number(String(p.grid)[2]);
    const tw = 360;
    const th = p.tile === "portrait" ? 450 : 360;
    const full = fitImage(im, cols * tw, rows * th, "crop");
    const fmt = p.format === "jpg" ? "jpg" : "png";
    const zip = new JSZip();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tile = cropImage(full, c * tw, r * th, tw, th);
        const { bytes, ext } = await encodeImage(tile, fmt);
        const order = (rows - 1 - r) * cols + (cols - c);
        zip.file(`post-${String(order).padStart(2, "0")}-row${r + 1}-col${c + 1}.${ext}`, bytes);
      }
    }
    const zipBytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    return new FileOut(new Blob([zipBytes as BlobPart], { type: "application/zip" }), `${stemOf(files, "grid")}-grid.zip`, {
      tiles: cols * rows,
      tileSize: `${tw}x${th}`,
      postingOrder: "post in the order of the file numbers 01, 02, 03 ...",
    });
  },

  "youtube-thumbnail-safe-zone-previewer": async (p, files) => {
    const file = files[0];
    if (!file) throw xErr("MISSING_FILES", "Please choose a picture.");
    const im = await decodeImage(file);
    const base = fitImage(im, 1280, 720, "crop");
    if (p.timestamp) {
      fillRect(base, 1280 - 190, 720 - 70, 1280, 720, [220, 38, 38, 140]);
    }
    if (p.safe) {
      strokeRect(base, 64, 36, 1280 - 64, 720 - 36, [16, 185, 129, 255], 4);
    }
    if (p.mobile) {
      const x0 = Math.floor((1280 - 960) / 2);
      fillRect(base, 0, 0, x0, 720, [0, 0, 0, 110]);
      fillRect(base, 1280 - x0, 0, 1280, 720, [0, 0, 0, 110]);
    }
    renderCanvasText(base, (ctx) => {
      ctx.font = "bold 22px sans-serif";
      if (p.timestamp) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText("timestamp", 1280 - 180, 720 - 30);
      }
      if (p.safe) {
        ctx.fillStyle = "#10B981";
        ctx.fillText("safe zone", 74, 66);
      }
      if (p.mobile) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText("4:3 mobile crop", Math.floor((1280 - 960) / 2) + 10, 700);
      }
    });
    const fmt = p.format === "jpg" ? "jpg" : "png";
    const { bytes, ext, mime } = await encodeImage(base, fmt);
    return new FileOut(new Blob([bytes as BlobPart], { type: mime }), `${stemOf(files, "thumbnail")}-safe-zone.${ext}`, {
      size: "1280x720",
      fileBytes: bytes.length,
      under2MB: bytes.length < 2 * 1024 * 1024 ? "yes" : "no",
      tip: "Keep faces and text inside the green safe zone.",
    });
  },

  "social-bio-caption-formatter": (p) => {
    const raw = String(p.text ?? "").replace(/\r/g, "");
    const lines = raw.split("\n").map((ln) => ln.replace(/[ \t]+/g, " ").trim());
    const mark: Record<string, string> = { dot: "•", dash: "–", arrow: "➜", check: "✓" };
    const out: string[] = [];
    for (let ln of lines) {
      const m = /^([-*•–➜✓]|\d+[.)])\s+(.*)$/.exec(ln);
      if (m && p.bullet !== "keep") {
        ln = p.bullet !== "none" ? `${mark[String(p.bullet)]} ${m[2]}` : m[2];
      }
      out.push(ln);
    }
    const paras: string[][] = [];
    let cur: string[] = [];
    for (const ln of out) {
      if (ln) cur.push(ln);
      else if (cur.length) {
        paras.push(cur);
        cur = [];
      }
    }
    if (cur.length) paras.push(cur);
    if (!paras.length) throw xErr("EMPTY_INPUT", "Please type some text.");
    const sepMap: Record<string, string> = { none: "", line: "—————", dots: "• • •", stars: "✦ ✦ ✦" };
    const sep = sepMap[String(p.divider)];
    const spacer = p.keep_breaks && (p.platform === "instagram" || p.platform === "tiktok") ? BLANK : "";
    const pieces: string[] = [];
    paras.forEach((para, i) => {
      if (i > 0) {
        pieces.push(spacer);
        if (sep) pieces.push(sep, spacer);
      }
      pieces.push(...para);
    });
    const res = pieces.join("\n");
    const [cap, bio] = LIMITS[String(p.platform)];
    const lim = p.kind === "bio" ? bio : cap;
    return {
      answer: `${res.length} of ${lim} characters`,
      characters: res.length,
      limit: lim,
      fits: res.length <= lim ? "yes" : "no",
      paragraphs: paras.length,
      spacerLines: pieces.filter((x) => x === BLANK).length,
      formattedText: res,
    };
  },

  "social-character-truncation-checker": (p) => {
    const t = String(p.text ?? "").trim();
    if (!t) throw xErr("EMPTY_INPUT", "Please type or paste your post.");
    const rows = Object.entries(LIMITS).map(([name, [cap, , fold]]) => {
      const n = name === "x" ? xWeight(t) : [...t].length;
      let shown = "(all of it)";
      if (name !== "x" && t.length > fold) {
        const prefix = t.slice(0, fold);
        const lastSpace = prefix.lastIndexOf(" ");
        shown = ((lastSpace > 0 ? prefix.slice(0, lastSpace) : prefix) + " ...").slice(0, 140);
      }
      return {
        platform: name === "x" ? "X" : name[0].toUpperCase() + name.slice(1),
        limit: cap,
        length: n,
        fits: n <= cap ? "yes" : `over by ${n - cap}`,
        "fold at": name === "x" ? "no fold" : fold,
        "shown before See more": shown,
      };
    });
    return {
      answer: `${t.length} characters (${rows.filter((r) => r.fits === "yes").length} of 6 platforms fit)`,
      characters: t.length,
      words: t.split(/\s+/).filter(Boolean).length,
      xWeightedLength: xWeight(t),
      platforms: rows,
    };
  },

  "hashtag-cleaner-grouper": (p) => {
    const banned = new Set(linesOf(p.banned, 500).map((b) => b.toLowerCase().replace(/[^\p{L}\p{N}_]/gu, "")));
    const prepared = String(p.text ?? "").replace(/,/g, " ").replace(/;/g, " ").replace(/\n/g, " ");
    const raw = prepared.split(/(?=#)/).filter((t) => t.trim());
    const out: string[] = [];
    const seen = new Set<string>();
    const dropped: string[] = [];
    for (const chunk of raw) {
      const stripped = chunk.trim();
      const words = stripped.startsWith("#") ? stripped.replace(/^#+/, "").split(/[\s_-]+/).filter(Boolean) : [stripped];
      let body: string;
      if (p.case === "camel") {
        body = words.map((w) => (words.length === 1 && w === w.toLowerCase() && w !== w.toUpperCase() ? w : w.slice(0, 1).toUpperCase() + w.slice(1))).join("");
      } else if (p.case === "lower") {
        body = words.join("").toLowerCase();
      } else {
        body = words.join("");
      }
      body = body.replace(/[^\p{L}\p{N}]/gu, "");
      if (!body || body.length > 100) {
        dropped.push(stripped.slice(0, 30));
        continue;
      }
      if (p.drop_numbers && /^\d+$/.test(body)) {
        dropped.push(`#${body}`);
        continue;
      }
      const key = body.toLowerCase();
      if (banned.has(key)) {
        dropped.push(`#${body}`);
        continue;
      }
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(`#${body}`);
    }
    if (!out.length) throw xErr("NO_HASHTAGS", "No usable hashtags were found.");
    const n = Math.floor(Number(p.per_set));
    const sets: string[][] = [];
    for (let i = 0; i < out.length; i += n) sets.push(out.slice(i, i + n));
    const data: Record<string, unknown> = {
      answer: `${out.length} clean hashtags in ${sets.length} set(s)`,
      kept: out.length,
      removed: dropped.length,
      sets: sets.length,
      cleanHashtags: out.join(" "),
      setList: sets.map((s, i) => ({ set: i + 1, tags: s.length, hashtags: s.join(" ") })),
    };
    if (dropped.length) data.removedList = dropped.slice(0, 50).map((d) => ({ removed: d }));
    return data;
  },

  "social-thread-splitter": (p) => {
    const site = String(p.site);
    const lim = ({ x: 280, threads: 500, bluesky: 300, mastodon: 500 } as Record<string, number>)[site];
    const src = String(p.text ?? "").trim();
    if (!src) throw xErr("EMPTY_INPUT", "Please paste the text.");
    const reserve = p.numbering === "none" ? 0 : 8;
    const room = lim - reserve;
    const units = src.split(/\n\s*\n/).map((para) => para.trim().split(/\s+/).join(" ").split(/(?<=[.!?])\s+/));
    const pieces: string[] = [];
    let cur = "";
    const flush = () => {
      if (cur.trim()) pieces.push(cur.trim());
      cur = "";
    };
    const add = (seg: string, joiner: string) => {
      const cand = cur ? cur + joiner + seg : seg;
      if (pLen(cand, site) <= room) {
        cur = cand;
        return;
      }
      flush();
      if (pLen(seg, site) <= room) {
        cur = seg;
        return;
      }
      for (const w of seg.split(" ")) {
        if (pLen(w, site) > room && !/^https?:\/\//.test(w)) {
          for (let i = 0; i < w.length; i += room - 1) {
            flush();
            cur = w.slice(i, i + room - 1);
          }
          continue;
        }
        const cw = cur ? `${cur} ${w}` : w;
        if (pLen(cw, site) <= room) cur = cw;
        else {
          flush();
          cur = w;
        }
      }
    };
    for (const para of units) {
      para.forEach((s, j) => add(s, j ? " " : "\n\n"));
    }
    flush();
    const n = pieces.length;
    const posts = pieces.map((t, idx) => {
      const i = idx + 1;
      const full = p.numbering === "none" ? t : p.numbering === "slash" ? `${t} ${i}/${n}` : `(${i}/${n}) ${t}`;
      if (pLen(full, site) > lim) {
        throw xErr("POST_TOO_LONG", "A post is still over the limit because of one very long word or link. Shorten it.");
      }
      return full;
    });
    return {
      answer: `${n} post(s) for ${site}`,
      posts: n,
      limit: lim,
      longestPost: Math.max(...posts.map((x) => pLen(x, site))),
      thread: posts.map((t, i) => ({ post: i + 1, length: pLen(t, site), text: t })),
      allPosts: posts.join("\n\n---\n\n"),
    };
  },

  "youtube-chapter-timestamp-formatter": (p) => {
    const items: Array<[number, string]> = [];
    const issues: Array<{ line: number; level: string; message: string }> = [];
    linesOf(p.text, 200).forEach((ln, idx) => {
      const i = idx + 1;
      const m = /^\W*(\d{1,2}(?::\d{1,2}){1,2})\s*[-–—:|.)]*\s*(.*)$/.exec(ln);
      if (!m) {
        issues.push({ line: i, level: "error", message: `'${ln.slice(0, 40)}' does not start with a time like 1:05.` });
        return;
      }
      const t = parseTs(m[1]);
      if (t === null) {
        issues.push({ line: i, level: "error", message: `'${m[1]}' is not a valid time (minutes and seconds go up to 59).` });
        return;
      }
      const title = m[2].trim();
      if (!title) {
        issues.push({ line: i, level: "error", message: `The chapter at ${m[1]} has no title.` });
        return;
      }
      items.push([t, title]);
    });
    if (!items.length) throw xErr("NO_CHAPTERS", "No valid chapters were found. Use lines like: 0:00 Intro");
    items.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
    if (items[0][0] !== 0) issues.push({ line: 0, level: "error", message: "The first chapter must start at 0:00." });
    if (items.length < 3) issues.push({ line: 0, level: "error", message: `YouTube needs at least 3 chapters (you have ${items.length}).` });
    for (let i = 0; i < items.length - 1; i++) {
      const a = items[i], b = items[i + 1];
      if (b[0] - a[0] < 10) {
        issues.push({ line: 0, level: "error", message: `'${a[1]}' and '${b[1]}' are only ${b[0] - a[0]} seconds apart. Chapters must be at least 10 seconds long.` });
      }
      if (a[0] === b[0]) {
        issues.push({ line: 0, level: "error", message: `Two chapters start at ${fmtTsShort(a[0])}.` });
      }
    }
    const vl = String(p.video_length ?? "").trim();
    if (vl) {
      const v = parseTs(vl);
      if (v === null) throw xErr("INVALID_TIME", "The video length must look like 15:00 or 1:05:00.");
      if (items[items.length - 1][0] >= v) {
        issues.push({ line: 0, level: "error", message: "The last chapter starts after the end of the video." });
      } else if (v - items[items.length - 1][0] < 10) {
        issues.push({ line: 0, level: "error", message: "The last chapter is shorter than 10 seconds." });
      }
    }
    const isLong = items[items.length - 1][0] >= 3600;
    const fmt = (t: number) =>
      isLong
        ? `${Math.floor(t / 3600)}:${String(Math.floor((t % 3600) / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`
        : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
    const block = items.map(([t, title]) => `${fmt(t)} ${title}`).join("\n");
    const errs = issues.filter((x) => x.level === "error").length;
    return {
      answer: errs === 0 ? "Chapters are valid" : `${errs} problem(s) found`,
      chapters: items.length,
      valid: errs === 0 ? "yes" : "no",
      problems: errs,
      ...(issues.length ? { issues } : {}),
      formattedChapters: block,
    };
  },

  "social-handle-availability-formatter": (p) => {
    const rawName = String(p.name ?? "").toLowerCase();
    const base = rawName.replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");
    const dotted = rawName.replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "");
    const under = dotted.replace(/\./g, "_");
    if (!base) throw xErr("INVALID_NAME", "The name needs at least one letter or number (A to Z, 0 to 9).");
    const extras = linesOf(p.extras, 40).map((e) => e.toLowerCase().replace(/[^a-z0-9]/g, ""));
    const cands = [base, under, dotted];
    for (const e of extras) {
      if (e) cands.push(`${base}${e}`, `${base}_${e}`, `${e}_${base}`);
    }
    cands.push(`the${base}`, `${base}1`, `${base}_`, `real${base}`, `${base}official`);
    const seen = new Set<string>();
    const rows: Array<Record<string, unknown>> = [];
    for (const c of cands) {
      if (!c || seen.has(c)) continue;
      seen.add(c);
      const row: Record<string, unknown> = { handle: c };
      let okc = 0;
      for (const [plat, rule] of Object.entries(HANDLE_RULES)) {
        const ok = handleOk(c, rule);
        if (ok) okc++;
        row[plat] = ok ? "ok" : "no";
      }
      row["works on"] = `${okc} of 6`;
      rows.push(row);
      if (rows.length >= Number(p.count)) break;
    }
    const rules = Object.entries(HANDLE_RULES).map(([k, v]) => ({ platform: k, length: `${v[0]} to ${v[1]}`, allowed: v[3] }));
    return {
      answer: `${rows.length} ideas; ${rows.filter((r) => r["works on"] === "6 of 6").length} work on all six`,
      ideas: rows.length,
      handles: rows,
      rules,
      note: "Only the format is checked. Open each app to see if the name is free.",
    };
  },

  "podcast-episode-show-notes-formatter": (p) => {
    const title = String(p.title ?? "").trim();
    if (!title) throw xErr("MISSING_TITLE", "Please enter the episode title.");
    const pairs = (src: unknown, what: string): Array<[string, string]> =>
      linesOf(String(src ?? ""), 100).map((ln) => {
        const idx = ln.indexOf("|");
        const a = (idx === -1 ? ln : ln.slice(0, idx)).trim();
        const b = (idx === -1 ? "" : ln.slice(idx + 1)).trim();
        if (b && !/^https?:\/\/\S+$/.test(b)) {
          throw xErr("INVALID_URL", `The link in the ${what} line '${ln.slice(0, 40)}' must start with http:// or https://.`);
        }
        return [a, b];
      });
    const guests = pairs(p.guests, "guest");
    const links = pairs(p.links, "link");
    const stamps: Array<[number, string]> = linesOf(p.timestamps, 100).map((ln) => {
      const m = /^(\d{1,2}(?::\d{1,2}){1,2})\s*[-–—]*\s*(.+)$/.exec(ln);
      const t = m ? parseTs(m[1]) : null;
      if (!m || t === null) throw xErr("INVALID_TIMESTAMP", `'${ln.slice(0, 40)}' must look like 3:10 Title.`);
      return [t, m[2].trim()];
    });
    stamps.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
    const fmt = (t: number) =>
      t >= 3600
        ? `${Math.floor(t / 3600)}:${String(Math.floor((t % 3600) / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`
        : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
    const take = linesOf(p.takeaways, 50);
    const summ = String(p.summary ?? "").trim();
    const f = String(p.format);
    let body: string;
    if (f === "rss") {
      const o: string[] = summ ? [`<p>${escHtml(summ)}</p>`] : [];
      if (guests.length) o.push(`<h3>Guests</h3><ul>${guests.map(([n, u]) => (u ? `<li><a href="${escHtml(u)}">${escHtml(n)}</a></li>` : `<li>${escHtml(n)}</li>`)).join("")}</ul>`);
      if (take.length) o.push(`<h3>Key takeaways</h3><ul>${take.map((t) => `<li>${escHtml(t)}</li>`).join("")}</ul>`);
      if (stamps.length) o.push(`<h3>Timestamps</h3><ul>${stamps.map(([t, n]) => `<li>${fmt(t)} ${escHtml(n)}</li>`).join("")}</ul>`);
      if (links.length) o.push(`<h3>Links</h3><ul>${links.map(([n, u]) => (u ? `<li><a href="${escHtml(u)}">${escHtml(n)}</a></li>` : `<li>${escHtml(n)}</li>`)).join("")}</ul>`);
      body = o.join("\n");
    } else {
      const h = f === "markdown" ? (s: string) => `## ${s}` : f === "youtube" ? (s: string) => s.toUpperCase() : (s: string) => s;
      const bul = f === "markdown" ? "- " : "• ";
      const o: string[] = summ ? [f === "markdown" ? `# ${title}` : title, "", summ] : [f === "markdown" ? `# ${title}` : title];
      if (guests.length) o.push("", h("Guests"), ...guests.map(([n, u]) => (f === "markdown" && u ? `${bul}[${n}](${u})` : `${bul}${n}${u ? `: ${u}` : ""}`)));
      if (take.length) o.push("", h("Key takeaways"), ...take.map((t) => bul + t));
      if (stamps.length) o.push("", h("Timestamps"), ...stamps.map(([t, n]) => `${fmt(t)} ${n}`));
      if (links.length) o.push("", h("Links"), ...links.map(([n, u]) => (f === "markdown" && u ? `${bul}[${n}](${u})` : `${bul}${n}${u ? `: ${u}` : ""}`)));
      body = o.join("\n");
    }
    return {
      answer: `Show notes (${f}), ${body.length} characters`,
      format: f,
      characters: body.length,
      guests: guests.length,
      timestamps: stamps.length,
      links: links.length,
      showNotes: body,
    };
  },

  "link-in-bio-static-html-generator": (p) => {
    const name = String(p.name ?? "").trim();
    if (!name) throw xErr("MISSING_NAME", "Please enter a name.");
    const acc = String(p.accent ?? "").trim();
    if (!/^#[0-9A-Fa-f]{6}$/.test(acc)) throw xErr("INVALID_COLOR", "The button colour must look like #2563EB.");
    const av = String(p.avatar ?? "").trim();
    if (av && !/^https:\/\/\S+$/.test(av)) throw xErr("INVALID_URL", "The picture address must start with https://.");
    const btns: string[] = [];
    for (const ln of linesOf(p.links, 30)) {
      const idx = ln.indexOf("|");
      const lab = (idx === -1 ? ln : ln.slice(0, idx)).trim();
      const url = (idx === -1 ? "" : ln.slice(idx + 1)).trim();
      if (!lab || !/^(https?:\/\/|mailto:|tel:)[^\s"'<>]+$/i.test(url)) {
        throw xErr("INVALID_LINK", `'${ln.slice(0, 40)}' must look like: Label | https://link (mailto: and tel: also work).`);
      }
      btns.push(`<a class="b" href="${escHtml(url, true)}" rel="noopener noreferrer" target="_blank">${escHtml(lab)}</a>`);
    }
    if (!btns.length) throw xErr("NO_LINKS", "Add at least one button.");
    const themes: Record<string, [string, string]> = {
      light: ["#F3F4F6", "#111827"],
      dark: ["#0B1220", "#F9FAFB"],
      gradient: ["linear-gradient(135deg,#6366F1,#EC4899)", "#FFFFFF"],
    };
    const [bg, fg] = themes[String(p.theme)];
    const bio = String(p.bio ?? "").trim();
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(name)}</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;justify-content:center;background:${bg};color:${fg};font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{width:100%;max-width:480px;padding:48px 20px;text-align:center}img{width:96px;height:96px;border-radius:50%;object-fit:cover}h1{margin:12px 0 4px;font-size:1.5rem}p{margin:0 0 24px;opacity:.8}
.b{display:block;margin:12px 0;padding:14px 18px;border-radius:12px;background:${acc};color:#fff;text-decoration:none;font-weight:600}.b:hover{filter:brightness(1.1)}</style></head>
<body><main>${av ? `<img src="${escHtml(av, true)}" alt="${escHtml(name)}">` : ""}<h1>${escHtml(name)}</h1>${bio ? `<p>${escHtml(bio)}</p>` : ""}
${btns.join("\n")}
</main></body></html>
`;
    return new TextOut(html, "link-in-bio.html", "text/html", {
      buttons: btns.length,
      theme: p.theme,
      fileBytes: enc.encode(html).length,
      selfContained: "yes",
    });
  },

  "og-social-share-preview-card-maker": async (p) => {
    const title = String(p.title ?? "").trim();
    if (!title) throw xErr("MISSING_TITLE", "Please enter a title.");
    const c = parseHexRgba(p.color, [37, 99, 235, 255]);
    let tc = parseHexRgba(p.text_color, [255, 255, 255, 255]);
    const W = 1200, H = 630;
    const img = makeRgbaImage(W, H, p.style === "stripe" ? [255, 255, 255, 255] : c);
    if (p.style === "gradient") {
      for (let y = 0; y < H; y++) {
        const k = y / H;
        const r = Math.trunc(c[0] * (1 - 0.45 * k));
        const g = Math.trunc(c[1] * (1 - 0.45 * k));
        const b = Math.trunc(c[2] * (1 - 0.45 * k));
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          img.rgba[i] = r;
          img.rgba[i + 1] = g;
          img.rgba[i + 2] = b;
          img.rgba[i + 3] = 255;
        }
      }
    } else if (p.style === "stripe") {
      fillRect(img, 0, 0, 36, H, c);
      if (tc[0] + tc[1] + tc[2] > 600) tc = [17, 24, 39, 255];
    }
    const pad = 90;
    const maxw = W - 2 * pad;
    let size = 84;
    let lines: string[] = [];
    while (size > 36) {
      lines = wrapMeasure(title, size, maxw);
      if (lines.length <= 3 && lines.every((l) => l.length * size * 0.52 <= maxw)) break;
      size -= 4;
    }
    lines = wrapMeasure(title, size, maxw).slice(0, 3);
    const sub = String(p.subtitle ?? "").trim();
    const brand = String(p.brand ?? "").trim();
    renderCanvasText(img, (ctx) => {
      ctx.fillStyle = `rgba(${tc[0]},${tc[1]},${tc[2]},1)`;
      ctx.font = `bold ${size}px sans-serif`;
      const th = lines.length * Math.trunc(size * 1.2) + (sub ? 60 : 0);
      let y = Math.floor((H - th) / 2) - 10 + size;
      for (const ln of lines) {
        const w = ctx.measureText(ln).width;
        ctx.fillText(ln, p.align === "center" ? Math.floor((W - w) / 2) : pad, y);
        y += Math.trunc(size * 1.2);
      }
      if (sub) {
        ctx.font = "36px sans-serif";
        ctx.fillStyle = `rgba(${tc[0]},${tc[1]},${tc[2]},0.82)`;
        const subLn = wrapMeasure(sub, 36, maxw, (t) => ctx.measureText(t).width)[0] ?? "";
        const w = ctx.measureText(subLn).width;
        ctx.fillText(subLn, p.align === "center" ? Math.floor((W - w) / 2) : pad, y + 14);
      }
      if (brand) {
        ctx.font = "bold 32px sans-serif";
        ctx.fillStyle = `rgba(${tc[0]},${tc[1]},${tc[2]},1)`;
        const w = ctx.measureText(brand).width;
        ctx.fillText(brand, p.align === "center" ? Math.floor((W - w) / 2) : pad, H - 50);
      }
    });
    const { bytes, mime } = await encodeImage(img, "png");
    return new FileOut(new Blob([bytes as BlobPart], { type: mime }), "share-preview.png", {
      size: "1200x630",
      titleLines: lines.length,
      titleFontSize: size,
    });
  },

  "social-engagement-rate-calculator": (p) => {
    const D = (v: unknown) => {
      try {
        return new Dec(String(v));
      } catch {
        throw xErr("INVALID_NUMBER", "A number could not be read.");
      }
    };
    const eng = D(p.likes).plus(D(p.comments)).plus(D(p.shares)).plus(D(p.saves));
    const q = (v: InstanceType<typeof Dec>) => v.toDecimalPlaces(2).toFixed(2);
    const pct = (num_: InstanceType<typeof Dec>, den: InstanceType<typeof Dec>) => (!den.isZero() ? `${q(num_.div(den).mul(100))}%` : "n/a (divide by zero)");
    const cost = (den: InstanceType<typeof Dec>, mult = 1) =>
      !den.isZero() && Number(p.spend) ? `$${q(D(p.spend).div(den).mul(mult))}` : !Number(p.spend) ? "n/a" : "n/a (no one to divide by)";
    const rows = [
      { measure: "Engagement rate by followers", value: pct(eng, D(p.followers)) },
      { measure: "Engagement rate by reach", value: pct(eng, D(p.reach)) },
      { measure: "Engagement rate by impressions", value: pct(eng, D(p.impressions)) },
      { measure: "Click-through rate (clicks / impressions)", value: pct(D(p.clicks), D(p.impressions)) },
      { measure: "CPM (cost per 1,000 impressions)", value: cost(D(p.impressions), 1000) },
      { measure: "Cost per engagement (CPE)", value: cost(eng) },
      { measure: "Cost per click (CPC)", value: cost(D(p.clicks)) },
      { measure: "ROAS (revenue / spend)", value: Number(p.spend) ? `${q(D(p.revenue).div(D(p.spend)))}x` : "n/a (no spend)" },
    ];
    let verdict = "no followers given";
    if (Number(p.followers)) {
      const r = eng.div(D(p.followers)).mul(100).toNumber();
      verdict = r >= 6 ? "excellent" : r >= 3 ? "good" : r >= 1 ? "average" : "low";
    }
    return {
      answer: `${Number(p.followers) ? `${q(eng.div(D(p.followers)).mul(100))}%` : "n/a"} engagement by followers (${verdict})`,
      totalEngagements: Math.trunc(eng.toNumber()),
      engagementRateByFollowers: rows[0].value,
      engagementRateByReach: rows[1].value,
      engagementRateByImpressions: rows[2].value,
      level: verdict,
      measures: rows,
    };
  },

  "social-poll-question-card-maker": async (p) => {
    const q = String(p.question ?? "").trim();
    if (!q) throw xErr("MISSING_QUESTION", "Please enter a question.");
    const ch = linesOf(p.choices, 10);
    if (ch.length < 2 || ch.length > 4) throw xErr("CHOICE_COUNT", "Give between 2 and 4 choices, one per line.");
    const c = parseHexRgba(p.color, [37, 99, 235, 255]);
    const dark = p.theme === "dark";
    const bg: Rgba = dark ? [17, 24, 39, 255] : [255, 255, 255, 255];
    const fg: Rgba = dark ? [243, 244, 246, 255] : [17, 24, 39, 255];
    const W = 1080, H = 1080, pad = 80;
    const img = makeRgbaImage(W, H, bg);
    fillRect(img, 0, 0, W, 24, c);
    let size = 76;
    let ql: string[] = [];
    while (size > 36) {
      ql = wrapMeasure(q, size, W - 2 * pad);
      if (ql.length <= 4) break;
      size -= 4;
    }
    ql = wrapMeasure(q, size, W - 2 * pad).slice(0, 4);
    let y = 100 + ql.length * Math.trunc(size * 1.25);
    y = Math.max(y + 40, 400);
    const bh = Math.min(120, Math.floor((H - 140 - y) / ch.length) - 20);
    for (let i = 0; i < ch.length; i++) {
      const cy = y + i * (bh + 20);
      fillRect(img, pad, cy, W - pad, cy + bh, [c[0], c[1], c[2], 30]);
      strokeRect(img, pad, cy, W - pad, cy + bh, c, 5);
    }
    renderCanvasText(img, (ctx) => {
      ctx.fillStyle = `rgb(${fg[0]},${fg[1]},${fg[2]})`;
      ctx.font = `bold ${size}px sans-serif`;
      let ty = 100 + size;
      for (const ln of ql) {
        ctx.fillText(ln, pad, ty);
        ty += Math.trunc(size * 1.25);
      }
      ctx.font = "40px sans-serif";
      for (let i = 0; i < ch.length; i++) {
        const cy = y + i * (bh + 20);
        ctx.beginPath();
        ctx.arc(pad + 46, cy + Math.floor(bh / 2), 18, 0, Math.PI * 2);
        ctx.strokeStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
        ctx.lineWidth = 5;
        ctx.stroke();
        const label = wrapMeasure(ch[i], 40, W - 2 * pad - 130, (t) => ctx.measureText(t).width)[0] ?? "";
        ctx.fillText(label, pad + 96, cy + Math.floor(bh / 2) + 14);
      }
      const footer = String(p.footer ?? "").trim();
      if (footer) {
        ctx.font = "32px sans-serif";
        ctx.fillStyle = `rgba(${fg[0]},${fg[1]},${fg[2]},0.67)`;
        const w = ctx.measureText(footer).width;
        ctx.fillText(footer, Math.floor((W - w) / 2), H - 55);
      }
    });
    const { bytes, mime } = await encodeImage(img, "png");
    return new FileOut(new Blob([bytes as BlobPart], { type: mime }), "poll-card.png", {
      size: "1080x1080",
      choices: ch.length,
      questionLines: ql.length,
    });
  },

  "youtube-title-description-previewer": (p) => {
    const t = String(p.title ?? "").trim();
    if (!t) throw xErr("MISSING_TITLE", "Please enter a video title.");
    if (t.length > 100) throw xErr("TITLE_TOO_LONG", `YouTube titles can be at most 100 characters. Yours has ${t.length}.`);
    const desc = String(p.description ?? "").trim();
    const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);
    const first = desc.replace(/\n/g, " ");
    const score = 100 - (t.length <= 60 ? 0 : Math.min(40, (t.length - 60) * 2)) - (t.length >= 30 ? 0 : 30 - t.length);
    return {
      answer: `${t.length} characters in the title; ${t.length <= 60 ? "fully visible" : "cut off in search"}`,
      titleLength: t.length,
      titleSearchPreview: cut(t, 60),
      titleMobilePreview: cut(t, 70),
      titleFullyVisibleInSearch: t.length <= 60 ? "yes" : "no",
      lengthScore: Math.max(0, score),
      descriptionLength: desc.length,
      descriptionSearchSnippet: desc ? cut(first, 157) : "(no description)",
      descriptionBeforeShowMore: desc ? cut(first, 100) : "(no description)",
      tips: [
        "Put the main keyword in the first 60 characters.",
        "Put the most important sentence and link in the first 100 characters of the description.",
        ...(t.length < 30 ? ["The title is under 30 characters; add detail."] : []),
      ],
    };
  },

  "tiktok-reel-safe-zone-overlay": async (p, files) => {
    const file = files[0];
    if (!file) throw xErr("MISSING_FILES", "Please choose a picture.");
    const zones: Record<string, [number, number, number, number]> = {
      tiktok: [130, 450, 140, 40],
      reels: [220, 420, 120, 40],
      shorts: [140, 480, 130, 40],
    };
    const [top, bot, right, left] = zones[String(p.platform)];
    const im = await decodeImage(file);
    const base = fitImage(im, 1080, 1920, p.fit === "pad" ? "pad" : "crop", "center", [0, 0, 0, 255]);
    const red: Rgba = [220, 38, 38, 120];
    fillRect(base, 0, 0, 1080, top, red);
    fillRect(base, 0, 1920 - bot, 1080, 1920, red);
    fillRect(base, 1080 - right, top, 1080, 1920 - bot, red);
    fillRect(base, 0, top, left, 1920 - bot, [220, 38, 38, 60]);
    strokeRect(base, left, top, 1080 - right, 1920 - bot, [16, 185, 129, 255], 6);
    renderCanvasText(base, (ctx) => {
      ctx.font = "bold 30px sans-serif";
      ctx.fillStyle = "#10B981";
      ctx.fillText("safe zone", left + 14, top + 38);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("caption, name and music", 20, 1920 - bot + 40);
      ctx.fillText("like", 1080 - right + 6, top + 38);
    });
    const fmt = p.format === "jpg" ? "jpg" : "png";
    const { bytes, ext, mime } = await encodeImage(base, fmt, [0, 0, 0]);
    return new FileOut(new Blob([bytes as BlobPart], { type: mime }), `${stemOf(files, "video-frame")}-safe-zone.${ext}`, {
      size: "1080x1920",
      platform: p.platform,
      safeArea: `${1080 - left - right}x${1920 - top - bot}`,
      topDanger: top,
      bottomDanger: bot,
      rightDanger: right,
    });
  },

  "linkedin-post-hook-formatter": (p) => {
    const raw = String(p.post ?? "").trim();
    if (!raw) throw xErr("EMPTY_INPUT", "Please paste your post.");
    if (raw.length > 3000) throw xErr("POST_TOO_LONG", `LinkedIn posts can be at most 3,000 characters. Yours has ${raw.length}.`);
    let text_: string;
    if (p.split) {
      const paras = raw.split(/\n\s*\n/).map((x) => x.replace(/\s+/g, " ").trim());
      text_ = paras.map((para) => para.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean).join("\n")).join("\n\n");
    } else {
      text_ = raw;
    }
    const first = text_.split("\n")[0];
    if (p.bold_hook) {
      text_ = [...first].map((ch) => BOLD_MAP[ch] ?? ch).join("") + text_.slice(first.length);
    }
    const fold = text_.slice(0, 210);
    const lines3 = text_.split("\n").slice(0, 3).join("\n");
    const shown = lines3.length > fold.length ? fold : lines3;
    let hook = 100;
    if (first.length > 140) hook -= 25;
    if (first.length < 20) hook -= 20;
    if (!/[\d?:]/.test(first)) hook -= 15;
    const fitNote = text_.length <= shown.length ? "the whole post fits above see more" : `the post is cut after about ${shown.length} characters`;
    return {
      answer: `${text_.length} characters; ${fitNote}`,
      formattedPost: text_,
      characters: text_.length,
      lines: text_.split("\n").length,
      visibleBeforeSeeMore: shown,
      firstLineLength: first.length,
      hookScore: Math.max(0, hook),
      tip: "Open with a number, a question or a bold claim in under 140 characters.",
    };
  },

  "whatsapp-telegram-link-generator": (p) => {
    const pyQuote = (s: string) =>
      encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    const phone = String(p.phone ?? "").trim().replace(/[\s\-().]/g, "");
    const msg = String(p.message ?? "").trim();
    const out: Record<string, unknown> = {};
    if (phone) {
      if (!/^\+?\d{7,15}$/.test(phone)) {
        throw xErr("INVALID_PHONE", "Use digits with the country code, for example +855 12 345 678 (7 to 15 digits).");
      }
      const digits = phone.startsWith("00") ? phone.slice(2) : phone.replace(/^\+/, "");
      out.whatsappLink = `https://wa.me/${digits}${msg ? `?text=${pyQuote(msg)}` : ""}`;
      out.whatsappApiLink = `https://api.whatsapp.com/send?phone=${digits}${msg ? `&text=${pyQuote(msg)}` : ""}`;
      out.phoneDigits = digits;
    }
    const u = String(p.username ?? "").trim().replace(/^@+/, "");
    if (u) {
      if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(u)) {
        throw xErr("INVALID_USERNAME", "Telegram usernames are 5 to 32 characters: letters, numbers and _, starting with a letter.");
      }
      out.telegramLink = `https://t.me/${u}${msg ? `?text=${pyQuote(msg)}` : ""}`;
    }
    const su = String(p.share_url ?? "").trim();
    if (su) {
      if (!/^https?:\/\/[^\s/]+/.test(su)) {
        throw xErr("INVALID_URL", "The page address must start with http:// or https://.");
      }
      out.telegramShareLink = `https://t.me/share/url?url=${pyQuote(su)}${msg ? `&text=${pyQuote(msg)}` : ""}`;
      out.whatsappShareLink = `https://wa.me/?text=${pyQuote(`${msg ? msg + " " : ""}${su}`)}`;
    }
    if (!Object.keys(out).length) throw xErr("EMPTY_INPUT", "Enter a phone number, a Telegram username or a page address.");
    out.answer = `${Object.keys(out).filter((k) => k.endsWith("Link")).length} link(s) created`;
    return out;
  },

  "social-content-calendar-csv-generator": (p) => {
    const d0 = parseIsoDate(String(p.start ?? "").trim());
    if (!d0) throw xErr("INVALID_DATE", "Write the start date as YYYY-MM-DD, for example 2027-01-04.");
    const tm = String(p.time ?? "").trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(tm)) {
      throw xErr("INVALID_TIME", "Write the time as HH:MM, for example 09:00.");
    }
    const plats = linesOf(p.platforms, 10);
    const themes = linesOf(p.themes, 20);
    if (!plats.length || !themes.length) throw xErr("EMPTY_INPUT", "Add at least one platform and one theme.");
    const allowedMap: Record<string, Set<number>> = {
      weekdays: new Set([0, 1, 2, 3, 4]),
      mwf: new Set([0, 2, 4]),
      daily: new Set([0, 1, 2, 3, 4, 5, 6]),
    };
    const allowed = allowedMap[String(p.days)];
    const weeks = Math.floor(Number(p.weeks));
    const rows = [["Date", "Weekday", "Time", "Platform", "Theme", "Caption draft", "Status"]];
    let n = 0;
    for (let i = 0; i < weeks * 7; i++) {
      const d = addDays(d0, i);
      const wd = weekday(d);
      if (allowed.has(wd)) {
        rows.push([iso(d), WEEKDAYS[wd], tm, plats[n % plats.length], themes[n % themes.length], "", "Planned"]);
        n++;
      }
    }
    const csvText = "\ufeff" + rows.map((r) => r.map(csvEsc).join(",")).join("\n") + "\n";
    return new TextOut(csvText, "content-calendar.csv", "text/csv", {
      posts: n,
      weeks,
      firstDate: iso(d0),
      lastDate: iso(addDays(d0, weeks * 7 - 1)),
      platforms: plats.length,
      themes: themes.length,
    });
  },
});
