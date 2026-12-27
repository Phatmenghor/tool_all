#!/usr/bin/env node
/* Shared fixing queue for Claude, Codex and Antigravity: browser failures grouped by the same message.
 *   node scripts/fix.mjs list
 *   node scripts/fix.mjs claim <claude|codex|antigravity>     (atomic; one owner per group)
 *   node scripts/fix.mjs done <id> "<what was fixed>"         (then rebuild, and: node scripts/fix.mjs retest <id>)
 *   node scripts/fix.mjs release <id> "<how far>" | retest <id> */
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const store = join(root, "docs/report/fixes.json");
const control = join(root, "docs/report/control");
const [action = "list", arg, note = ""] = process.argv.slice(2);
mkdirSync(control, { recursive: true });

const signature = (n) => n.split("; ")[0].replace(/https?:\/\/\S+|wss?:\/\/\S+|'[^']*'|\d+/g, "*").slice(0, 100);
function groups() {
  const out = new Map();
  for (const v of ["phone-kh-light", "desktop-en-light", "desktop-kh-dark", "phone-en-dark", "tablet-en-light", "tablet-kh-dark"]) {
    const file = join(root, `docs/report/results/ui-${v}.jsonl`);
    if (!existsSync(file)) continue;
    const latest = new Map(readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => [JSON.parse(l).slug, JSON.parse(l)]));
    for (const row of latest.values()) {
      if (row.status !== "FAIL") continue;
      const key = signature(row.note);
      if (!out.has(key)) out.set(key, new Set());
      out.get(key).add(row.slug);
    }
  }
  return [...out].sort((a, b) => b[1].size - a[1].size);
}
const lock = join(control, "fix.lock");
for (let i = 0; ; i++) {
  try {
    mkdirSync(lock);
    break;
  } catch {
    if (i > 200) throw new Error("fix queue is locked");
    await new Promise((r) => setTimeout(r, 50));
  }
}
try {
  const fixes = existsSync(store) ? JSON.parse(readFileSync(store, "utf8")) : [];
  const save = (type, fix) => {
    fix.updated = new Date().toISOString();
    writeFileSync(store, `${JSON.stringify(fixes, null, 1)}\n`);
    appendFileSync(join(control, "events.jsonl"), `${JSON.stringify({ at: fix.updated, type, worker: fix.owner, note: `${fix.id} ${fix.note || fix.signature}`.slice(0, 160) })}\n`);
    console.log(`${fix.id} ${fix.status} ${fix.owner}: ${fix.signature}\n  tools (${fix.slugs.length}): ${fix.slugs.slice(0, 15).join(" ")}`);
  };
  const current = groups();
  if (action === "list") {
    for (const f of fixes) console.log(`${f.id} ${f.status.padEnd(7)} ${f.owner} ${f.slugs.length} tools: ${f.signature}`);
    for (const [key, slugs] of current) if (!fixes.some((f) => f.signature === key && f.status === "active")) console.log(`open    ${slugs.size} tools: ${key}`);
  } else if (action === "claim") {
    const open = current.find(([key]) => !fixes.some((f) => f.signature === key && f.status === "active"));
    if (!open) console.log("nothing to claim");
    else {
      const fix = { id: `F${String(fixes.length + 1).padStart(3, "0")}`, signature: open[0], slugs: [...open[1]], owner: arg, status: "active", note: "" };
      fixes.push(fix);
      save("fix-started", fix);
    }
  } else {
    const fix = fixes.find((f) => f.id === arg);
    if (!fix) throw new Error(`no fix ${arg}`);
    if (action === "retest") {
      appendFileSync(join(control, "queue.txt"), `${fix.slugs.join("\n")}\n`);
      save("retesting", fix);
    } else {
      fix.status = action === "done" ? "done" : "open";
      fix.note = note;
      save(action === "done" ? "fix-completed" : "fix-released", fix);
    }
  }
} finally {
  rmdirSync(lock);
}
