import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { moduleForRoute } from "../shared/modules.mjs";

const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../plugin/dist/code.js"), "utf8");

class Node {
  constructor(type) { this.type = type; this.children = []; this.data = {}; this.x = 0; this.y = 0; this.width = 100; this.height = 100; }
  appendChild(c) { if (c.parent) c.parent.children = c.parent.children.filter((k) => k !== c); c.parent = this; this.children.push(c); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((k) => k !== this); }
  resize(w, h) { this.width = w; this.height = h; }
  resizeWithoutConstraints(w, h) { this.width = w; this.height = h; }
  setPluginData(k, v) { this.data[k] = v; }
  getPluginData(k) { return this.data[k] || ""; }
}
function harness(failFonts = []) {
  const page = new Node("PAGE"); const posted = []; let ui = {};
  let id = 0;
  const make = (t) => { const n = new Node(t); n.id = `n${++id}`; page.children.indexOf(n); return n; };
  const figma = {
    currentPage: page,
    showUI() {}, ui: { postMessage: (m) => posted.push(m), set onmessage(fn) { ui.fn = fn; } },
    createFrame() { const n = make("FRAME"); page.children.push(n); n.parent = page; return n; },
    createRectangle() { return make("RECTANGLE"); }, createText() { const n = make("TEXT"); n.characters = ""; return n; },
    createSection() { const n = make("SECTION"); page.appendChild(n); return n; },
    createNodeFromSvg(s) { if (s.includes("bad")) throw new Error("bad svg"); return make("FRAME"); },
    createImage() { return { hash: "h" }; }, base64Decode: () => new Uint8Array(1),
    async loadFontAsync(f) { if (failFonts.includes(f.family)) throw new Error("no font"); },
  };
  new vm.Script(code).runInContext(vm.createContext({ figma, __html__: "", setTimeout, console }));
  return { page, posted, send: (m) => ui.fn(m) };
}
const cap = (over = {}) => ({
  id: "home__desktop__light__en", route: "/", module: "04 Homepage", name: "/ / desktop / light / en", viewport: { name: "desktop", w: 1440, h: 900 },
  theme: "light", lang: "en", width: 1440, height: 900, bg: [247, 249, 252, 1], unsupported: ["page cut"],
  root: { t: "el", tag: "body", x: 0, y: 0, w: 1440, h: 900, children: [
    { t: "el", tag: "header", x: 20, y: 10, w: 1400, h: 80, s: { bg: [255, 255, 255, 1], br: [20, 20, 20, 20], bw: [1, 1, 1, 1], bc: [[223, 229, 238, 1], [223, 229, 238, 1], [223, 229, 238, 1], [223, 229, 238, 1]], bs: "solid", shadow: [{ x: 0, y: 4, blur: 24, spread: 0, color: [15, 23, 42, 0.06], inset: false }], bdBlur: 22 }, children: [
      { t: "text", tag: "#text", x: 40, y: 30, w: 120, h: 20, text: "Learning Mode", s: { color: [16, 24, 40, 1], fs: 18, fw: 700, lh: 22, ls: 0, ta: "left", mono: false, deco: "NONE" } },
      { t: "svg", tag: "svg", x: 1300, y: 30, w: 24, h: 24, svg: "<svg/>" },
    ] },
    { t: "el", tag: "div", x: 0, y: 100, w: 400, h: 50, s: { grad: "linear-gradient(90deg, rgba(40, 85, 232, 1) 0%, rgba(145, 174, 255, 1) 100%)", br: [0, 0, 0, 0] }, children: [] },
    { t: "img", tag: "img", x: 0, y: 200, w: 100, h: 100, src: "data:image/webp;base64,AAAA", s: { br: [8, 8, 8, 8] } },
    { t: "text", tag: "#text", x: 0, y: 320, w: 200, h: 24, text: "ឧបករណ៍ទាំងអស់", s: { color: [0, 0, 0, 1], fs: 16, fw: 600, lh: null, ls: 0, ta: "center", mono: false, deco: "NONE" } },
    { t: "text", tag: "#text", x: 0, y: 360, w: 200, h: 20, text: "{ }", s: { color: [0, 0, 0, 1], fs: 14, fw: 400, lh: 20, ls: 0, ta: "left", mono: true, deco: "NONE" } },
  ] }, ...over,
});
const settle = () => new Promise((r) => setTimeout(r, 20));

test("route to section mapping", () => {
  assert.equal(moduleForRoute("/"), "04 Homepage");
  assert.equal(moduleForRoute("/login"), "05 Authentication");
  assert.equal(moduleForRoute("/admin/users"), "14 Administration");
  assert.equal(moduleForRoute("/admin/tools/x/edit"), "15 Testing Management");
  assert.equal(moduleForRoute("/tools/json/json-formatter"), "08 Developer Tools");
});

test("import builds editable layers inside the right section", async () => {
  const h = harness(); h.send({ type: "import", capture: cap() }); await settle();
  const done = h.posted.find((m) => m.type === "done"); assert.ok(done, JSON.stringify(h.posted));
  assert.deepEqual([done.stats.frames, done.stats.texts, done.stats.vectors, done.stats.images, done.stats.rects], [1, 3, 1, 1, 1]);
  const section = h.page.children.find((c) => c.type === "SECTION"); assert.equal(section.name, "04 Homepage");
  const frame = section.children[0]; assert.equal(frame.name, "/ / desktop / light / en"); assert.equal(frame.width, 1440);
  assert.equal(frame.getPluginData("lmSyncId"), "home__desktop__light__en");
  const header = frame.children.find((c) => c.name === "header"); assert.ok(header);
  assert.equal(header.effects.length, 2); assert.equal(header.effects[1].type, "BACKGROUND_BLUR");
  const texts = []; const walk = (n) => { if (n.type === "TEXT") texts.push(n); n.children.forEach(walk); }; walk(frame);
  const kh = texts.find((t) => t.characters === "ឧបករណ៍ទាំងអស់"); assert.deepEqual(JSON.parse(JSON.stringify(kh.fontName)), { family: "Noto Sans Khmer", style: "SemiBold" });
  assert.deepEqual(JSON.parse(JSON.stringify(texts.find((t) => t.characters === "{ }").fontName)), { family: "Geist Mono", style: "Regular" });
  assert.deepEqual(JSON.parse(JSON.stringify(texts.find((t) => t.characters === "Learning Mode").fontName)), { family: "Inter", style: "Bold" });
  assert.equal(header.children.find((c) => c.type === "TEXT").x, 20, "child offsets are relative to the parent frame");
});

test("gradient is converted to a Figma gradient fill", async () => {
  const h = harness(); h.send({ type: "import", capture: cap() }); await settle();
  const frame = h.page.children[0].children[0]; const r = frame.children.find((c) => c.type === "RECTANGLE" && c.fills.some((f) => f.type === "GRADIENT_LINEAR"));
  assert.ok(r); assert.equal(r.fills[0].gradientStops.length, 2);
});

test("re-import updates in place; edited frames conflict unless overwrite", async () => {
  const h = harness(); h.send({ type: "import", capture: cap() }); await settle();
  h.send({ type: "import", capture: cap() }); await settle();
  const section = h.page.children.find((c) => c.type === "SECTION"); assert.equal(section.children.length, 1, "no duplicate frame");
  assert.equal(h.posted.filter((m) => m.type === "done").length, 2); assert.equal(h.posted.filter((m) => m.type === "done")[1].updated, true);
  const edit = new Node("RECTANGLE"); section.children[0].appendChild(edit);
  h.send({ type: "import", capture: cap() }); await settle();
  assert.ok(h.posted.some((m) => m.type === "conflict"), "manual edit is detected");
  assert.ok(section.children[0].children.includes(edit), "edited content kept");
  h.send({ type: "import", capture: cap(), overwrite: true }); await settle();
  assert.ok(!section.children[0].children.includes(edit), "overwrite replaces");
});

test("missing fonts and unsupported svgs are reported, never silent", async () => {
  const h = harness(["Noto Sans Khmer"]); const c = cap(); c.root.children[0].children[1].svg = "<bad/>";
  h.send({ type: "import", capture: c }); await settle();
  const done = h.posted.find((m) => m.type === "done");
  assert.ok(done.stats.unsupported.some((u) => u.includes("font missing in Figma: Noto Sans Khmer")));
  assert.ok(done.stats.unsupported.includes("svg could not be imported"));
  assert.ok(done.stats.unsupported.includes("page cut"), "capture warnings are carried through");
});
