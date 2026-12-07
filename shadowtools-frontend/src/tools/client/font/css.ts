/* CSS & Web Font snippet tools (port of font_css.py). */
import { encodeImage, makeRgbaImage } from "../shared/img-canvas";
import { FileOut } from "../shared/report";
import { xErr } from "../shared/xkit";
import { familyName, hexOf, linesIn, MAX_PIXELS, parseColor, pretty, type RgbColor } from "./common";

const FORMATS: Record<string, [string, string, number]> = {
  ".woff2": ["woff2", "font/woff2", 0],
  ".woff": ["woff", "font/woff", 1],
  ".ttf": ["truetype", "font/ttf", 2],
  ".otf": ["opentype", "font/otf", 3],
};
const EMOJI = ['"Apple Color Emoji"', '"Segoe UI Emoji"', '"Noto Color Emoji"'];
const KHMER = ['"Noto Sans Khmer"', '"Khmer UI"', '"Leelawadee UI"', '"Khmer OS System"', '"Kantumruy Pro"'];
const STACKS: Record<string, [string, string[], string]> = {
  "system-ui": ["Modern system UI", ["system-ui", "-apple-system", '"Segoe UI"', "Roboto", '"Helvetica Neue"', "Arial", '"Noto Sans"', "sans-serif"], "San Francisco on Apple devices, Segoe UI on Windows, Roboto on Android and Chrome OS"],
  "sans-serif": ["Classic sans-serif", ['"Helvetica Neue"', "Helvetica", "Arial", '"Liberation Sans"', "sans-serif"], "Helvetica Neue on Apple devices, Arial on Windows, Liberation Sans on Linux"],
  serif: ["Transitional serif", ['"Iowan Old Style"', '"Apple Garamond"', "Baskerville", '"Times New Roman"', '"Droid Serif"', "Times", '"Source Serif Pro"', "serif"], "Iowan Old Style on Apple devices, Times New Roman on Windows"],
  monospace: ["Monospace (code)", ["ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", '"Liberation Mono"', '"Courier New"', "monospace"], "SF Mono / Menlo on Apple devices, Consolas on Windows"],
  rounded: ["Rounded sans", ["ui-rounded", '"Hiragino Maru Gothic ProN"', "Quicksand", "Comfortaa", "Manjari", '"Arial Rounded MT"', '"Arial Rounded MT Bold"', "Calibri", "sans-serif"], "SF Rounded on Apple devices, Arial Rounded on others"],
  humanist: ["Humanist sans", ["Seravek", '"Gill Sans Nova"', "Ubuntu", "Calibri", '"DejaVu Sans"', "sans-serif"], "Seravek on Apple devices, Calibri on Windows, Ubuntu on Ubuntu"],
  geometric: ["Geometric sans", ["Avenir", "Montserrat", "Corbel", '"URW Gothic"', "sans-serif"], "Avenir on Apple devices, Corbel on Windows"],
  khmer: ["Khmer (Cambodia)", [...KHMER, "system-ui", "sans-serif"], "Noto Sans Khmer, Khmer UI on Windows, Leelawadee UI on Windows 8 and later"],
  cjk: ["Chinese, Japanese, Korean", ['"Noto Sans CJK SC"', '"PingFang SC"', '"Hiragino Sans GB"', '"Microsoft YaHei"', '"Hiragino Kaku Gothic ProN"', "Meiryo", '"Malgun Gothic"', "system-ui", "sans-serif"], "PingFang on Apple devices, Microsoft YaHei, Meiryo and Malgun Gothic on Windows"],
};
const SUBSETS = ["latin", "latin-ext", "cyrillic", "cyrillic-ext", "greek", "greek-ext", "vietnamese", "khmer", "thai", "devanagari", "arabic", "hebrew", "japanese", "korean", "chinese-simplified"];
const SHADOW_PRESETS: Record<string, Array<[number, number, number, string]>> = {
  soft: [[0, 2, 6, "#00000066"]],
  hard: [[3, 3, 0, "#000000"]],
  long: Array.from({ length: 8 }, (_, i) => [i + 1, i + 1, 0, "#00000040"]),
  neon: [[0, 0, 4, "#FFFFFF"], [0, 0, 12, "#FF00DE"], [0, 0, 24, "#FF00DE"], [0, 0, 48, "#FF00DE"]],
  glow: [[0, 0, 8, "#FFD700"], [0, 0, 20, "#FFA500"]],
  emboss: [[1, 1, 0, "#FFFFFF99"], [-1, -1, 0, "#00000066"]],
  retro: [[1, 1, 0, "#FF6B6B"], [2, 2, 0, "#FFD93D"], [3, 3, 0, "#6BCB77"], [4, 4, 0, "#4D96FF"]],
  outline: [[-1, -1, 0, "#000000"], [1, -1, 0, "#000000"], [-1, 1, 0, "#000000"], [1, 1, 0, "#000000"]],
};
const TYPO_PRESETS: Record<string, [string, string[]]> = {
  none: ["No extra typography", []],
  "tight-headline": ["Tight headline", ["letter-spacing: -0.03em;", "line-height: 1.1;", "font-kerning: normal;", "text-wrap: balance;"]],
  "loose-caps": ["Spaced capitals", ["text-transform: uppercase;", "letter-spacing: 0.12em;", "font-variant-caps: normal;", "font-kerning: normal;"]],
  display: ["Display", ["letter-spacing: -0.02em;", "line-height: 1;", "font-weight: 800;", "text-rendering: optimizeLegibility;", "font-kerning: normal;"]],
  body: ["Comfortable body", ["letter-spacing: 0.005em;", "line-height: 1.6;", "font-kerning: normal;", "font-variant-ligatures: common-ligatures;", "text-rendering: optimizeLegibility;"]],
};
const OT_FEATURES: Record<string, [string, string | null, string | null, string | null]> = {
  liga: ["Standard ligatures", "font-variant-ligatures", "common-ligatures", "no-common-ligatures"],
  clig: ["Contextual ligatures", "font-variant-ligatures", "contextual", "no-contextual"],
  dlig: ["Discretionary ligatures", "font-variant-ligatures", "discretionary-ligatures", "no-discretionary-ligatures"],
  hlig: ["Historical ligatures", "font-variant-ligatures", "historical-ligatures", "no-historical-ligatures"],
  calt: ["Contextual alternates", "font-variant-ligatures", "contextual", "no-contextual"],
  kern: ["Kerning", "font-kerning", "normal", "none"],
  smcp: ["Small capitals", "font-variant-caps", "small-caps", null],
  c2sc: ["Capitals to small capitals", "font-variant-caps", "all-small-caps", null],
  pcap: ["Petite capitals", "font-variant-caps", "petite-caps", null],
  c2pc: ["Capitals to petite capitals", "font-variant-caps", "all-petite-caps", null],
  unic: ["Unicase", "font-variant-caps", "unicase", null],
  titl: ["Titling capitals", "font-variant-caps", "titling-caps", null],
  tnum: ["Tabular figures (same width)", "font-variant-numeric", "tabular-nums", null],
  pnum: ["Proportional figures", "font-variant-numeric", "proportional-nums", null],
  lnum: ["Lining figures", "font-variant-numeric", "lining-nums", null],
  onum: ["Old-style figures", "font-variant-numeric", "oldstyle-nums", null],
  frac: ["Diagonal fractions", "font-variant-numeric", "diagonal-fractions", null],
  afrc: ["Stacked fractions", "font-variant-numeric", "stacked-fractions", null],
  ordn: ["Ordinals (1st, 2nd)", "font-variant-numeric", "ordinal", null],
  zero: ["Slashed zero", "font-variant-numeric", "slashed-zero", null],
  sups: ["Superscript", "font-variant-position", "super", null],
  subs: ["Subscript", "font-variant-position", "sub", null],
  swsh: ["Swashes", null, null, null], cswh: ["Contextual swashes", null, null, null], salt: ["Stylistic alternates", null, null, null],
  case: ["Case-sensitive forms", null, null, null], cpsp: ["Capital spacing", null, null, null], hist: ["Historical forms", null, null, null],
  locl: ["Localized forms", null, null, null], ccmp: ["Glyph composition", null, null, null], mark: ["Mark positioning", null, null, null],
  mkmk: ["Mark-to-mark positioning", null, null, null], rlig: ["Required ligatures", null, null, null], sinf: ["Scientific inferiors", null, null, null],
  init: ["Initial forms (Arabic)", null, null, null], medi: ["Medial forms (Arabic)", null, null, null], fina: ["Final forms (Arabic)", null, null, null],
};
for (let i = 1; i <= 20; i++) OT_FEATURES[`ss${String(i).padStart(2, "0")}`] = [`Stylistic set ${i}`, null, null, null];

export const PRESET_RANGES: Record<string, string> = {
  latin: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
  "latin-ext": "U+0100-02AF, U+0304, U+0308, U+0329, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF",
  khmer: "U+1780-17FF, U+19E0-19FF, U+200C-200D, U+25CC",
  cyrillic: "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116",
  greek: "U+0370-03FF",
  vietnamese: "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+1EA0-1EF9, U+20AB",
  thai: "U+0E01-0E5B, U+200C-200D, U+25CC",
  digits: "U+0030-0039",
  "basic-ascii": "U+0020-007E",
};

function colorCss(c: RgbColor): string {
  return c.a >= 1 ? hexOf(c) : `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${pretty(c.a, 3)})`;
}

function checkFontUrl(u: string): [string, string] {
  if (!u || u.length > 500 || /[\s\x00-\x1f\x7f"'`()<>\\{};,]/.test(u)) {
    throw xErr("INVALID_URL", "A font URL cannot contain spaces, quotes, brackets, commas or semicolons.");
  }
  const low = u.toLowerCase();
  if (/^[a-z][a-z0-9+.-]*:/.test(low) && !low.startsWith("https://") && !low.startsWith("http://")) {
    throw xErr("INVALID_URL", "Only https:// (or http://) addresses and relative paths such as /fonts/Inter.woff2 are allowed in a font URL.");
  }
  if (low.startsWith("//")) throw xErr("INVALID_URL", "Start the URL with https:// or with a single / for a path on your own site.");
  const path = low.split("?", 1)[0].split("#", 1)[0];
  const ext = Object.keys(FORMATS).find((e) => path.endsWith(e));
  if (!ext) throw xErr("INVALID_URL", `'${u.slice(0, 60)}' must end with .woff2, .woff, .ttf or .otf so the format can be set correctly.`);
  return [u, ext];
}

function weightCss(w: string): string {
  const wl = w.toLowerCase();
  if (wl === "normal") return "400";
  if (wl === "bold") return "700";
  if (wl.includes("-") || wl.includes("..")) {
    const [a, b] = wl.split(/-|\.\./);
    const lo = Number(a), hi = Number(b);
    if (!(1 <= lo && lo <= hi && hi <= 1000)) throw xErr("INVALID_RANGE", `The weight range '${w}' must go up, from 1 to 1000.`);
    return `${lo} ${hi}`;
  }
  const v = Number(wl);
  if (!(v >= 1 && v <= 1000)) throw xErr("INVALID_RANGE", `The font weight ${v} must be between 1 and 1000.`);
  return String(v);
}

export function rangesFrom(cps: number[]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const uniq = Array.from(new Set(cps)).sort((a, b) => a - b);
  for (const c of uniq) {
    if (out.length && c === out[out.length - 1][1] + 1) out[out.length - 1][1] = c;
    else out.push([c, c]);
  }
  return out;
}

export const fmtRange = (a: number, b: number) => {
  const h = (n: number) => n.toString(16).toUpperCase().padStart(4, "0");
  return a === b ? `U+${h(a)}` : `U+${h(a)}-${h(b)}`;
};

export const FONT_CSS_HANDLERS: Record<
  string,
  (p: Record<string, any>) => Promise<Record<string, unknown> | FileOut> | Record<string, unknown>
> = {
  "css-font-face-rule-generator": (p) => {
    const family = familyName(p.family, "font family", "My Font");
    const display = String(p.display ?? "swap");
    const defW = String(p.default_weight ?? "400");
    const defS = String(p.default_style ?? "normal");
    const urange = String(p.unicode_range ?? "").trim();
    if (urange && !/^(?:[Uu]\+[0-9A-Fa-f?]{1,6}(?:-[0-9A-Fa-f]{1,6})?)(?:\s*,\s*[Uu]\+[0-9A-Fa-f?]{1,6}(?:-[0-9A-Fa-f]{1,6})?)*$/.test(urange)) {
      throw xErr("INVALID_RANGE", "The unicode range must look like U+0020-007E, U+00A0 (comma separated).");
    }
    const local = String(p.local_names ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    for (const s of local) {
      if (!/^[A-Za-z0-9][A-Za-z0-9 _-]{0,60}$/.test(s)) {
        throw xErr("INVALID_FONT_NAME", `The local font name '${s.slice(0, 30)}' can use letters, numbers, spaces and dashes only.`);
      }
    }
    const preload = Boolean(p.preload ?? true);
    const faces = new Map<string, { weight: string; style: string; srcs: Array<[string, string]> }>();
    for (const ln of linesIn(p.files, "font file", 1, 24)) {
      const toks = ln.split(/\s+/);
      const [url, ext] = checkFontUrl(toks[toks.length - 1]);
      let weight = weightCss(defW), style = defS;
      for (const t of toks.slice(0, -1)) {
        const tl = t.toLowerCase();
        if (tl === "italic" || tl === "oblique") style = "italic";
        else if (tl === "normal") continue;
        else if (/^(?:\d{1,4}(?:[-.]{1,2}\d{1,4})?|normal|bold)$/i.test(t)) weight = weightCss(t);
        else throw xErr("INVALID_OPTION", `'${t.slice(0, 20)}' is not a weight (400, 700, 100-900) or a style (normal, italic) in: ${ln.slice(0, 50)}`);
      }
      const key = `${weight}\0${style}`;
      if (!faces.has(key)) faces.set(key, { weight, style, srcs: [] });
      faces.get(key)!.srcs.push([url, ext]);
    }
    const blocks: string[] = [], links: string[] = [], rows: Array<Record<string, unknown>> = [];
    for (const { weight, style, srcs } of faces.values()) {
      const uniq = Array.from(new Map(srcs.map((s) => [`${s[0]}\0${s[1]}`, s])).values())
        .sort((a, b) => FORMATS[a[1]][2] - FORMATS[b[1]][2]);
      const parts = [
        ...local.map((n) => `local("${n}")`),
        ...uniq.map(([u, e]) => `url("${u}") format("${FORMATS[e][0]}")`),
      ];
      const body = [
        `  font-family: "${family}";`,
        `  font-style: ${style};`,
        `  font-weight: ${weight};`,
        `  font-display: ${display};`,
        `  src: ${parts.join(",\n       ")};`,
      ];
      if (urange) body.push(`  unicode-range: ${urange};`);
      blocks.push(`@font-face {\n${body.join("\n")}\n}`);
      const best = uniq[0];
      const usePreload = preload && (best[1] === ".woff2" || best[1] === ".woff");
      if (usePreload) links.push(`<link rel="preload" href="${best[0]}" as="font" type="${FORMATS[best[1]][1]}" crossorigin>`);
      rows.push({ weight, style, files: uniq.length, formats: uniq.map(([, e]) => FORMATS[e][0]).join(", "), preload: usePreload ? "Yes" : "No" });
    }
    return {
      answer: `${blocks.length} @font-face rule${blocks.length === 1 ? "" : "s"} for ${family}`,
      family,
      fontDisplay: display,
      rules: blocks.length,
      faces: rows,
      fontFaceCss: blocks.join("\n\n"),
      preloadTags: links.length ? links.join("\n") : "No preload tags (preload is off, or no WOFF2/WOFF file was given).",
      usageCss: `body {\n  font-family: "${family}", system-ui, sans-serif;\n}`,
      note: "font-display: swap shows text at once in a fallback font. Preload only the one or two fonts used above the fold, and keep crossorigin on the tag even for your own site, otherwise the font is downloaded twice.",
    };
  },

  "system-font-stack-generator": (p) => {
    const key = String(p.category ?? "system-ui");
    const first = String(p.custom_first ?? "").trim();
    if (first && !/^[A-Za-z0-9][A-Za-z0-9 _-]{0,60}$/.test(first)) {
      throw xErr("INVALID_FONT_NAME", "Your own font name can use letters, numbers, spaces and dashes only.");
    }
    const [label, fonts, note] = STACKS[key] ?? STACKS["system-ui"];
    const generic = fonts[fonts.length - 1];
    const body = [...fonts.slice(0, -1)];
    if (p.add_khmer && key !== "khmer") body.push(...KHMER.filter((k) => !body.includes(k)));
    if (p.emoji) body.push(...EMOJI);
    const stack = [...(first ? [`"${first}"`] : []), ...body, generic];
    const value = stack.join(", ");
    const vname = key.replace(/-/g, "");
    return {
      answer: value,
      category: label,
      fonts: stack.length,
      genericFamily: generic,
      platformNote: note,
      css: `font-family: ${value};`,
      cssVariable: `:root {\n  --font-${vname}: ${value};\n}\nbody { font-family: var(--font-${vname}); }`,
      tailwindConfig: `fontFamily: {\n  ${vname}: [${stack.map((s) => s.replace(/"/g, "'")).join(", ")}],\n}`,
      stackTable: stack.map((s, i) => ({
        order: i + 1,
        family: s.replace(/^"|"$/g, ""),
        type: i === stack.length - 1 ? "Generic fallback" : "Named font",
      })),
      advice: "The browser uses the first font in the list that is installed, so the order matters. System stacks need no download, load instantly and look native on every device.",
    };
  },

  "google-fonts-import-snippet-generator": (p) => {
    const display = String(p.display ?? "swap");
    const subsets = String(p.subsets ?? "latin").split(",").map((s) => s.trim()).filter(Boolean);
    const usedSubsets = subsets.length ? subsets : ["latin"];
    for (const s of usedSubsets) {
      if (!SUBSETS.includes(s)) throw xErr("INVALID_OPTION", `Unknown subset '${s.slice(0, 30)}'. Choose from: ${SUBSETS.join(", ")}.`);
    }
    const fams: Array<{ name: string; weights: Array<[number, number]>; rng: [number, number, number] | null }> = [];
    for (const ln of linesIn(p.fonts, "font", 1, 8)) {
      const idx = ln.indexOf(":");
      const name = (idx === -1 ? ln : ln.slice(0, idx)).trim();
      const spec = (idx === -1 ? "" : ln.slice(idx + 1)).trim();
      if (!/^[A-Za-z][A-Za-z0-9 ]{1,40}$/.test(name)) {
        throw xErr("INVALID_FONT_NAME", `'${name.slice(0, 40)}' is not a font family name. Use letters, numbers and spaces only, for example: Open Sans: 400,700`);
      }
      if (!spec) {
        fams.push({ name, weights: [[0, 400]], rng: null });
        continue;
      }
      const rm = /^(\d{3,4})\s*\.\.\s*(\d{3,4})(i?)$/.exec(spec);
      if (rm) {
        const lo = Number(rm[1]), hi = Number(rm[2]);
        if (!(1 <= lo && lo < hi && hi <= 1000)) throw xErr("INVALID_RANGE", `The weight range for ${name} must go up, within 1 to 1000.`);
        fams.push({ name, weights: [], rng: [lo, hi, rm[3] ? 1 : 0] });
        continue;
      }
      const ws = new Map<string, [number, number]>();
      for (const tok of spec.split(/[,\s]+/)) {
        const tm = /^(\d{3,4})(i?)$/.exec(tok);
        if (!tm || Number(tm[1]) < 1 || Number(tm[1]) > 1000) {
          throw xErr("INVALID_RANGE", `'${tok.slice(0, 20)}' is not a weight for ${name}. Use numbers like 400,700, add i for italic (400i), or a range like 100..900.`);
        }
        const pair: [number, number] = [tm[2] ? 1 : 0, Number(tm[1])];
        ws.set(`${pair[0]},${pair[1]}`, pair);
      }
      if (ws.size > 12) throw xErr("INVALID_RANGE", `${name} can have at most 12 weight and style combinations.`);
      fams.push({ name, weights: Array.from(ws.values()), rng: null });
    }
    const params: string[] = [], rows: Array<Record<string, unknown>> = [], nexts: Array<[string, string]> = [], uses: string[] = [];
    for (const { name, weights, rng } of fams) {
      const q = name.replace(/ /g, "+");
      const italics = Boolean((rng && rng[2]) || weights.some(([it]) => it));
      let axis: string, wtxt: string;
      if (rng) {
        const [lo, hi, it] = rng;
        axis = it ? `ital,wght@0,${lo}..${hi};1,${lo}..${hi}` : `wght@${lo}..${hi}`;
        wtxt = `${lo}..${hi} (variable)`;
      } else {
        const ordered = [...weights].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        axis = italics ? `ital,wght@${ordered.map(([i, w]) => `${i},${w}`).join(";")}` : `wght@${ordered.map(([, w]) => w).join(";")}`;
        wtxt = ordered.map(([i, w]) => `${w}${i ? "i" : ""}`).join(", ");
      }
      params.push(`family=${q}:${axis}`);
      const ident = name.replace(/ /g, "_");
      const opts = [`subsets: [${usedSubsets.map((s) => `'${s}'`).join(", ")}]`];
      if (!rng) {
        const uniqW = Array.from(new Set(weights.map(([, w]) => w))).sort((a, b) => a - b);
        opts.push(`weight: [${uniqW.map((w) => `'${w}'`).join(", ")}]`);
      }
      if (italics) opts.push("style: ['normal', 'italic']");
      opts.push(`display: '${display}'`);
      const cssVar = `--font-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
      opts.push(`variable: '${cssVar}'`);
      const camel = ident.split("_").join("");
      nexts.push([ident, `const ${camel[0].toLowerCase() + camel.slice(1)} = ${ident}({ ${opts.join(", ")} });`]);
      uses.push(`font-family: "${name}", system-ui, sans-serif;`);
      rows.push({ family: name, weights: wtxt, italic: italics ? "Yes" : "No", nextFontImport: ident });
    }
    const url = `https://fonts.googleapis.com/css2?${params.join("&")}&display=${display}`;
    const link = `<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="${url}" rel="stylesheet">`;
    const nextjs = `import { ${nexts.map(([i]) => i).join(", ")} } from 'next/font/google';\n\n${nexts.map(([, s]) => s).join("\n")}`;
    return {
      answer: url,
      families: fams.length,
      display,
      subsets: usedSubsets.join(", "),
      stylesheetUrl: url,
      linkTags: link,
      cssImport: `@import url('${url}');`,
      cssUsage: uses.join("\n"),
      nextFont: nextjs,
      familyTable: rows,
      note: "These are text snippets only: nothing was fetched from Google. Link tags are the fastest option. @import blocks rendering, so avoid it when you can. next/font downloads the fonts at build time and serves them from your own site, which is better for privacy and speed.",
    };
  },

  "css-text-shadow-stroke-generator": async (p) => {
    const preset = String(p.preset ?? "soft");
    const layers = preset !== "custom"
      ? (SHADOW_PRESETS[preset] ?? SHADOW_PRESETS.soft).map(([x, y, b, c]) => [x, y, b, parseColor(c, "shadow color")] as const)
      : linesIn(p.layers, "shadow layer", 1, 10).map((ln) => {
          const m = /^(-?\d+(?:\.\d+)?)(?:px)?\s+(-?\d+(?:\.\d+)?)(?:px)?(?:\s+(-?\d+(?:\.\d+)?)(?:px)?)?\s+(.+)$/.exec(ln);
          if (!m) throw xErr("INVALID_RANGE", `'${ln.slice(0, 40)}' is not a shadow line. Write: x y blur color, for example: 2 2 4 #00000080`);
          const x = Number(m[1]), y = Number(m[2]), b = Number(m[3] ?? 0);
          if (Math.abs(x) > 100 || Math.abs(y) > 100 || b < 0 || b > 200) {
            throw xErr("INVALID_RANGE", "A shadow offset must be within 100px and the blur between 0 and 200px.");
          }
          return [x, y, b, parseColor(m[4], "shadow color")] as const;
        });
    const fill = parseColor(p.text_color || "#1E90FF", "text color");
    const bg = parseColor(p.background || "#FFFFFF", "background color");
    const sw = Number(p.stroke_width ?? 0);
    const stroke = parseColor(p.stroke_color || "#000000", "stroke color");
    const fmt = String(p.format ?? "css");
    const ts = layers.map(([x, y, b, c]) => `${pretty(x)}px ${pretty(y)}px ${pretty(b)}px ${colorCss(c)}`).join(",\n    ");
    const css = [`color: ${colorCss(fill)};`, `text-shadow: ${ts};`];
    if (sw > 0) {
      css.push(`-webkit-text-stroke: ${pretty(sw)}px ${colorCss(stroke)};`, "paint-order: stroke fill; /* keeps the stroke outside, so thin letters stay readable */");
    }
    const cssText = `.headline {\n  ${css.join("\n  ")}\n}`;
    if (fmt === "png") {
      const sample = String(p.text || "Typography").slice(0, 40);
      const size = Math.floor(Number(p.font_size ?? 72));
      const w = Math.min(2000, Math.max(120, Math.round(sample.length * size * 0.62 + 80)));
      const h = Math.min(1200, Math.max(80, Math.round(size * 1.8 + 40)));
      if (w * h > MAX_PIXELS) throw xErr("INVALID_RANGE", "The preview would be too large.");
      const img = makeRgbaImage(w, h, [Math.round(bg.r), Math.round(bg.g), Math.round(bg.b), 255]);
      const enc = await encodeImage(img, "png");
      return new FileOut(new Blob([enc.bytes.slice().buffer], { type: "image/png" }), "text-shadow-preview.png", {
        widthPx: w, heightPx: h, css: cssText,
      });
    }
    const data: Record<string, unknown> = {
      answer: `text-shadow: ${ts.replace(/,\n    /g, ", ")}`,
      preset,
      layers: layers.length,
      css: cssText,
      textColor: hexOf(fill),
      layerTable: layers.map(([x, y, b, c], i) => ({
        layer: i + 1, x: `${pretty(x)}px`, y: `${pretty(y)}px`, blur: `${pretty(b)}px`, color: hexOf(c),
      })),
      note: "The first shadow is drawn on top. Many layers with large blurs are slow to paint, so keep them for headlines. The preview picture uses a built-in font and your own font will look different.",
    };
    if (sw > 0) data.strokeColor = hexOf(stroke);
    return data;
  },

  "css-gradient-text-effects-generator": (p) => {
    const cols = linesIn(p.colors, "color", 2, 6).map((ln) => parseColor(ln, "gradient color"));
    const angle = Math.floor(Number(p.angle ?? 90));
    const key = String(p.typography ?? "tight-headline");
    const animate = Boolean(p.animate);
    const sample = (String(p.text || "Gradient text").slice(0, 60) || "Gradient text")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const stops = cols.map(colorCss).join(", ");
    const body = animate
      ? [
          `color: ${colorCss(cols[0])}; /* fallback for old browsers */`,
          `background-image: linear-gradient(${angle}deg, ${stops}, ${colorCss(cols[0])});`,
          "background-size: 200% 100%;",
          "-webkit-background-clip: text;",
          "background-clip: text;",
          "-webkit-text-fill-color: transparent;",
          "color: transparent;",
          "animation: gradient-shift 6s linear infinite;",
        ]
      : [
          `color: ${colorCss(cols[0])}; /* fallback for old browsers */`,
          `background-image: linear-gradient(${angle}deg, ${stops});`,
          "-webkit-background-clip: text;",
          "background-clip: text;",
          "-webkit-text-fill-color: transparent;",
          "color: transparent;",
        ];
    let css = `.gradient-text {\n  ${[...body, ...TYPO_PRESETS[key][1]].join("\n  ")}\n}`;
    if (animate) {
      css += "\n@keyframes gradient-shift {\n  to { background-position: 200% 0; }\n}\n@media (prefers-reduced-motion: reduce) {\n  .gradient-text { animation: none; }\n}";
    }
    return {
      answer: `linear-gradient(${angle}deg, ${stops})`,
      colors: cols.length,
      firstColor: hexOf(cols[0]),
      lastColor: hexOf(cols[cols.length - 1]),
      typographyPreset: TYPO_PRESETS[key][0],
      css,
      html: `<h1 class="gradient-text">${sample}</h1>`,
      swatches: cols.map((c, i) => ({ no: i + 1, color: hexOf(c) })),
      note: "Gradient text must keep enough contrast with the page behind it. Test the lightest stop against your background. The animation switches off for visitors who ask for reduced motion.",
    };
  },

  "opentype-feature-settings-builder": (p) => {
    const raw = linesIn(p.features, "feature", 1, 40).join(" ").replace(/,/g, " ");
    const toks = raw.split(/\s+/).filter(Boolean);
    const parsed = new Map<string, number>();
    let i = 0;
    while (i < toks.length) {
      const t = toks[i++];
      const m = /^["']?([A-Za-z0-9]{4})["']?(?:=(\d{1,2}|on|off))?$/.exec(t);
      if (!m) throw xErr("INVALID_OPTION", `'${t.slice(0, 20)}' is not an OpenType feature tag. Tags have 4 letters or digits, for example liga, smcp or ss01.`);
      const tag = m[1];
      let val = m[2];
      if (!val && i < toks.length && /^(?:\d{1,2}|on|off)$/i.test(toks[i])) val = toks[i++];
      const v = (val ?? "").toLowerCase() === "off" ? 0 : !val || val.toLowerCase() === "on" ? 1 : Number(val);
      if (v > 99) throw xErr("INVALID_RANGE", "A feature value must be between 0 and 99.");
      const key = tag in OT_FEATURES || !(tag.toLowerCase() in OT_FEATURES) ? tag : tag.toLowerCase();
      parsed.set(key, v);
    }
    if (parsed.size > 30) throw xErr("INVALID_RANGE", "Please use at most 30 features.");
    const rows: Array<Record<string, unknown>> = [];
    const props = new Map<string, string[]>();
    for (const [tag, v] of parsed.entries()) {
      const spec = OT_FEATURES[tag];
      let name = spec?.[0];
      const prop = spec?.[1] ?? null, on = spec?.[2] ?? null, off = spec?.[3] ?? null;
      if (!name) {
        const cm = /^cv(\d\d)$/.exec(tag);
        name = cm ? `Character variant ${Number(cm[1])}` : "Not in the common list (the font must define it)";
      }
      rows.push({ tag, value: v, name, highLevelProperty: prop ?? "font-feature-settings only" });
      if (prop) {
        const pv = v ? on : off;
        if (pv) {
          if (!props.has(prop)) props.set(prop, []);
          const arr = props.get(prop)!;
          if (!arr.includes(pv)) arr.push(pv);
        }
      }
    }
    const low = Array.from(parsed.entries()).map(([t, v]) => `"${t}" ${v}`).join(", ");
    const high = props.size
      ? Array.from(props.entries()).map(([pr, vals]) => `${pr}: ${vals.join(" ")};`).join("\n")
      : "None of these features has a dedicated CSS property. Use font-feature-settings.";
    return {
      answer: `font-feature-settings: ${low};`,
      features: parsed.size,
      fontFeatureSettings: `font-feature-settings: ${low};`,
      highLevelCss: high,
      featureTable: rows,
      note: "The font must contain a feature for it to have an effect: ss01 to ss20, swashes and small capitals are only in some fonts. Prefer the font-variant-* properties when one exists, because they are easier to override than font-feature-settings.",
    };
  },

  "font-unicode-range-generator": (p) => {
    const sample = String(p.text ?? "");
    if (sample.length > 20000) throw xErr("INVALID_RANGE", "Please enter at most 20,000 characters.");
    const chosen = String(p.presets ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    for (const s of chosen) {
      if (!(s in PRESET_RANGES)) throw xErr("INVALID_OPTION", `Unknown preset '${s.slice(0, 30)}'. Choose from: ${Object.keys(PRESET_RANGES).join(", ")}.`);
    }
    const cps: number[] = [];
    for (const ch of sample) {
      if (ch === "\r" || ch === "\n" || ch === "\t") continue;
      const cp = ch.codePointAt(0)!;
      cps.push(cp);
    }
    if (!cps.length && !chosen.length) throw xErr("EMPTY_LIST", "Type some text, or name at least one preset such as latin or khmer.");
    const parts = chosen.map((s) => PRESET_RANGES[s]);
    const rng = rangesFrom(cps);
    if (rng.length) parts.push(rng.map(([a, b]) => fmtRange(a, b)).join(", "));
    const value = parts.join(", ");
    if (value.length > 4000) throw xErr("INVALID_RANGE", "That makes a very long unicode-range. Use fewer different characters or a preset.");
    const rows = rng.slice(0, 200).map(([a, b]) => {
      let sm = "";
      for (let c = a; c <= Math.min(b, a + 8); c++) {
        if (c >= 32 && c !== 127 && !(c >= 0x80 && c <= 0x9f)) sm += String.fromCodePoint(c);
      }
      return { range: fmtRange(a, b), characters: b - a + 1, sample: sm };
    });
    return {
      answer: `unicode-range: ${value};`,
      uniqueCharacters: new Set(cps).size,
      rangesFromText: rng.length,
      presetsUsed: chosen.join(", ") || "none",
      css: `unicode-range: ${value};`,
      fontFaceExample: `@font-face {\n  font-family: "My Font";\n  src: url("/fonts/my-font.woff") format("woff");\n  unicode-range: ${value};\n}`,
      rangeTable: rows,
      note: "The browser downloads a font file only when the page uses a character inside its unicode-range. Split a big font into several files (for example Latin and Khmer), give each its own range, and visitors download only what they need.",
    };
  },
};
