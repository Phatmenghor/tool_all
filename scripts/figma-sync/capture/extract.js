async (opts) => {
  const MAX_NODES = opts.maxNodes || 6000, MAX_H = opts.maxHeight || 4000, MAX_IMG = 1500000;
  const unsupported = new Set();
  let count = 0;
  const cx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const colorCache = new Map();
  const norm = (c) => {
    if (!c || c === "transparent") return null;
    if (colorCache.has(c)) return colorCache.get(c);
    let out = null;
    const m = c.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const p = m[1].split(/[\s,/]+/).filter(Boolean).map((v) => (v.endsWith("%") ? parseFloat(v) / 100 : parseFloat(v)));
      out = [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    } else {
      cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data; out = [d[0], d[1], d[2], d[3] / 255];
    }
    if (out[3] === 0) out = null;
    colorCache.set(c, out);
    return out;
  };
  const COLOR_FN = /(oklab|oklch|color|rgba?|hsla?|lab|lch)\([^)]*\)/g;
  const normGradient = (g) => g.replace(COLOR_FN, (tok) => { const c = norm(tok); return c ? `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${+c[3].toFixed(3)})` : "rgba(0, 0, 0, 0)"; });
  const splitTop = (s) => { const out = []; let d = 0, cur = ""; for (const ch of s) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && d === 0) { out.push(cur.trim()); cur = ""; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; };
  const shadows = (v) => {
    if (!v || v === "none") return [];
    return splitTop(v).map((part) => {
      const col = part.match(COLOR_FN); const c = col ? norm(col[0]) : null;
      const nums = part.replace(COLOR_FN, "").replace("inset", "").trim().split(/\s+/).map(parseFloat).filter((n) => !isNaN(n));
      return c && nums.length >= 2 ? { x: nums[0], y: nums[1], blur: nums[2] || 0, spread: nums[3] || 0, color: c, inset: part.includes("inset") } : null;
    }).filter(Boolean);
  };
  const toData = async (url) => {
    try {
      const res = await fetch(url, { credentials: "omit" }); const b = await res.blob();
      if (b.size > MAX_IMG) { unsupported.add("image over 1.5 MB skipped: " + url.slice(0, 80)); return null; }
      return await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
    } catch { unsupported.add("image could not be read: " + url.slice(0, 80)); return null; }
  };
  const px = (v) => parseFloat(v) || 0;
  const ox = scrollX, oy = scrollY;
  const rectOf = (r) => ({ x: r.left + ox, y: r.top + oy, w: r.width, h: r.height });

  async function walk(el) {
    if (count > MAX_NODES) { unsupported.add("node limit reached; page truncated"); return null; }
    const cs = getComputedStyle(el);
    if (cs.display === "none") return null;
    const tag = el.tagName.toLowerCase();
    if (["script", "style", "noscript", "link", "meta", "head", "template"].includes(tag)) return null;
    const r = rectOf(el.getBoundingClientRect());
    if (cs.display === "contents") return { t: "el", tag, x: r.x, y: r.y, w: 0, h: 0, s: {}, children: await kids(el) };
    if (cs.visibility === "hidden" || parseFloat(cs.opacity) === 0 || r.w <= 1 || r.h <= 1) return null;
    if (r.y > MAX_H) return null;
    count++;
    const base = { tag, id: el.id || undefined, cls: typeof el.className === "string" ? el.className.slice(0, 60) : undefined, x: r.x, y: r.y, w: r.w, h: r.h };
    if (tag === "svg") {
      const clone = el.cloneNode(true); clone.setAttribute("width", Math.round(r.w)); clone.setAttribute("height", Math.round(r.h));
      if (!clone.getAttribute("xmlns")) clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      let s = clone.outerHTML.replace(/currentColor/g, cs.color);
      return { t: "svg", ...base, svg: s, s: { op: +cs.opacity } };
    }
    if (tag === "img") {
      const src = el.currentSrc || el.src; const data = src ? await toData(src) : null;
      if (!data) return { t: "el", ...base, s: { bg: [200, 200, 200, 1], br: [0, 0, 0, 0] }, children: [] };
      return { t: "img", ...base, src: data, s: { fit: cs.objectFit, br: [px(cs.borderTopLeftRadius), px(cs.borderTopRightRadius), px(cs.borderBottomRightRadius), px(cs.borderBottomLeftRadius)], op: +cs.opacity } };
    }
    if (tag === "canvas" || tag === "video" || tag === "iframe") unsupported.add(`<${tag}> shown as an empty box`);
    const s = {
      bg: norm(cs.backgroundColor), op: +cs.opacity,
      br: [px(cs.borderTopLeftRadius), px(cs.borderTopRightRadius), px(cs.borderBottomRightRadius), px(cs.borderBottomLeftRadius)],
      bw: [px(cs.borderTopWidth), px(cs.borderRightWidth), px(cs.borderBottomWidth), px(cs.borderLeftWidth)],
      bc: [norm(cs.borderTopColor), norm(cs.borderRightColor), norm(cs.borderBottomColor), norm(cs.borderLeftColor)],
      bs: cs.borderTopStyle,
      shadow: shadows(cs.boxShadow),
      clip: ["hidden", "clip", "auto", "scroll"].includes(cs.overflowX) || ["hidden", "clip", "auto", "scroll"].includes(cs.overflowY),
      bdBlur: (cs.backdropFilter || cs.webkitBackdropFilter || "").match(/blur\(([\d.]+)px\)/)?.[1] ? +(cs.backdropFilter || cs.webkitBackdropFilter).match(/blur\(([\d.]+)px\)/)[1] : 0,
    };
    const bi = cs.backgroundImage;
    if (bi && bi !== "none") {
      if (bi.startsWith("linear-gradient")) s.grad = normGradient(bi);
      else if (bi.startsWith("url(")) {
        const u = bi.match(/url\(["']?(.*?)["']?\)/)?.[1];
        const d = u ? await toData(new URL(u, location.href).href) : null;
        if (d) { s.bgImg = d; s.bgSize = cs.backgroundSize; }
      } else unsupported.add("unsupported background-image: " + bi.slice(0, 40));
    }
    if (cs.transform && cs.transform !== "none") unsupported.add("CSS transform approximated by its bounding box");
    if (/(filter|mix-blend)/.test(cs.filter + cs.mixBlendMode) && (cs.filter !== "none" || cs.mixBlendMode !== "normal")) unsupported.add("CSS filter or blend mode ignored");
    const node = { t: "el", ...base, s };
    if (["input", "textarea"].includes(tag)) {
      const txt = el.value || el.placeholder || "";
      node.children = txt ? [textNode(txt, rectOf(el.getBoundingClientRect()), el.value ? cs : getComputedStyle(el, "::placeholder"), cs, true, el)] : [];
      return node;
    }
    node.children = await kids(el);
    return node;
  }
  function textNode(text, r, cs, base, isInput, el) {
    const tt = base.textTransform; let t = text;
    if (tt === "uppercase") t = t.toUpperCase(); else if (tt === "lowercase") t = t.toLowerCase();
    const ff = base.fontFamily;
    return { t: "text", tag: "#text", x: r.x, y: r.y, w: r.w, h: r.h, text: t, s: {
      color: norm(cs.color) || norm(base.color) || [0, 0, 0, 1], fs: px(base.fontSize), fw: parseInt(base.fontWeight) || 400,
      lh: base.lineHeight === "normal" ? null : px(base.lineHeight), ls: base.letterSpacing === "normal" ? 0 : px(base.letterSpacing),
      ta: base.textAlign, mono: /mono|courier/i.test(ff), deco: base.textDecorationLine.includes("underline") ? "UNDERLINE" : base.textDecorationLine.includes("line-through") ? "STRIKETHROUGH" : "NONE",
      op: 1, single: isInput ? true : undefined,
    } };
  }
  async function kids(el) {
    const out = [];
    const cs = getComputedStyle(el); const pre = cs.whiteSpace.startsWith("pre");
    for (const n of el.childNodes) {
      if (n.nodeType === 3) {
        let v = n.nodeValue; if (!pre) v = v.replace(/\s+/g, " ").trim(); if (!v) continue;
        const range = document.createRange(); range.selectNodeContents(n);
        const rr = range.getBoundingClientRect(); if (rr.width <= 0 || rr.height <= 0) continue;
        const r = rectOf(rr); if (r.y > MAX_H) continue; count++;
        out.push(textNode(v, r, cs, cs, false, el));
      } else if (n.nodeType === 1) { const c = await walk(n); if (c) out.push(c); }
    }
    return out;
  }
  await document.fonts.ready;
  const body = document.body, bcs = getComputedStyle(body);
  const root = await walk(body);
  const docBg = norm(bcs.backgroundColor) || norm(getComputedStyle(document.documentElement).backgroundColor) || [255, 255, 255, 1];
  const height = Math.min(Math.max(document.documentElement.scrollHeight, innerHeight), MAX_H);
  if (document.documentElement.scrollHeight > MAX_H) unsupported.add(`page cut at ${MAX_H}px (page is ${document.documentElement.scrollHeight}px tall)`);
  return { title: document.title, finalUrl: location.href, width: innerWidth, height, bg: docBg, root, nodes: count, unsupported: [...unsupported], lang: document.documentElement.lang };
}
