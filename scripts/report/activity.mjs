#!/usr/bin/env node
/* An AI agent says which tool it is on; the Verification page lists it live.
   usage: node scripts/report/activity.mjs <agent> <Claude|Codex|Gemini> <slug|-> <step|blocked|done> ["note"] */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const STEPS = ["review", "test", "verify", "fix", "improve", "reuse", "preview", "themes", "languages", "responsive", "retest", "record", "approve"];
const [agent, ai, slug, step, note = ""] = process.argv.slice(2);
if (!/^[a-z0-9-]{1,40}$/.test(agent || "") || !["Claude", "Codex", "Gemini"].includes(ai) || ![...STEPS, "blocked", "done"].includes(step)) {
  console.error(`usage: activity.mjs <agent> <Claude|Codex|Gemini> <slug|-> <${STEPS.join("|")}|blocked|done> ["note"]`);
  process.exit(1);
}
const folder = join(dirname(fileURLToPath(import.meta.url)), "../../docs/report/control/agents");
const file = join(folder, `${agent}.json`);
if (step === "done") rmSync(file, { force: true });
else {
  mkdirSync(folder, { recursive: true });
  writeFileSync(file, JSON.stringify({ agent, ai, slug: slug === "-" ? "" : slug, step, note: note.slice(0, 200), at: new Date().toISOString() }));
}
