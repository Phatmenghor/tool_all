// Learning Mode UI Sync: plugin main thread. Receives captures from the UI iframe and builds editable layers.
const SECTION_NAMES = ["01 Design Foundations", "02 Shared Components", "03 Navigation", "04 Homepage", "05 Authentication", "06 Tool Catalog", "07 Categories", "08 Developer Tools", "09 Calculators", "10 Documents", "11 Images", "12 Audio and Video", "13 User Account", "14 Administration", "15 Testing Management", "16 Responsive Layouts", "17 Application States"];
const GAP = 120, ROW_WIDTH = 7000;

figma.showUI(__html__, { width: 440, height: 680 });

function findSection(name: string): any {
  for (const c of figma.currentPage.children) if (c.type === "SECTION" && c.name === name) return c;
  const s = figma.createSection(); s.name = name;
  let y = 0; for (const c of figma.currentPage.children) y = Math.max(y, c.y + c.height + GAP);
  s.x = 0; s.y = y; s.resizeWithoutConstraints(400, 400);
  return s;
}
function findExisting(id: string): any {
  const look = (list: any[]): any => { for (const c of list) { if (c.type === "FRAME" && c.getPluginData("lmSyncId") === id) return c; } return null; };
  const top = look(figma.currentPage.children); if (top) return top;
  for (const c of figma.currentPage.children) if (c.type === "SECTION") { const f = look(c.children); if (f) return f; }
  return null;
}
function countDescendants(n: any): number { let k = 0; if (n.children) for (const c of n.children) k += 1 + countDescendants(c); return k; }
function placeInSection(section: any, frame: any) {
  let cx = 60, cy = 60, h = 0;
  for (const c of section.children) {
    if (c === frame) continue;
    if (cx + c.width > ROW_WIDTH) { cx = 60; cy += h + GAP; h = 0; }
    cx += c.width + GAP; h = Math.max(h, c.height);
  }
  if (cx + frame.width > ROW_WIDTH) { cx = 60; cy += h + GAP; }
  section.appendChild(frame); frame.x = cx; frame.y = cy;
}
function fitSection(section: any) {
  let w = 0, h = 0; for (const c of section.children) { w = Math.max(w, c.x + c.width); h = Math.max(h, c.y + c.height); }
  section.resizeWithoutConstraints(Math.max(400, w + 60), Math.max(400, h + 60));
}
const post = (m: any) => figma.ui.postMessage(m);
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

async function importCapture(cap: Capture, overwrite: boolean): Promise<void> {
  const section = findSection(cap.module || "17 Application States");
  let frame = findExisting(cap.id);
  const existed = !!frame;
  if (frame) {
    const generated = Number(frame.getPluginData("lmSyncCount") || "0");
    if (!overwrite && countDescendants(frame) !== generated) {
      post({ type: "conflict", id: cap.id, message: "This frame was edited in Figma since the last import. Tick 'Overwrite edited frames' to replace it." });
      return;
    }
    for (const c of frame.children.slice()) c.remove();
  } else {
    frame = figma.createFrame(); placeInSection(section, frame);
  }
  frame.name = cap.name;
  const stats: Stats = await buildCapture(cap, frame, tick);
  frame.setPluginData("lmSyncId", cap.id);
  frame.setPluginData("lmSyncCount", String(countDescendants(frame)));
  frame.setPluginData("lmSyncAt", new Date().toISOString());
  fitSection(section);
  post({ type: "done", id: cap.id, name: cap.name, nodeId: frame.id, stats, updated: existed });
}

let cancelled = false;
figma.ui.onmessage = async (msg: any) => {
  if (msg.type === "cancel") { cancelled = true; return; }
  if (msg.type === "import") {
    cancelled = false;
    try { await importCapture(msg.capture, !!msg.overwrite); }
    catch (e: any) { post({ type: "failed", id: msg.capture ? msg.capture.id : "?", message: String(e && e.message ? e.message : e) }); }
    return;
  }
  if (msg.type === "sections") { post({ type: "sections", names: SECTION_NAMES }); }
};
