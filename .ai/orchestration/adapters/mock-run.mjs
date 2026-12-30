/* Simulated worker for orchestration tests (never used for real work). Behaviour comes from the task description: [mock: ok | fail | limit | auth | hang | slow=MS | edit=PATH]. */
import { readFileSync, writeFileSync, mkdirSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { reportFile, workDir } from "../db.mjs";

const id = process.argv[2];
const spec = process.env.AI_MOCK_SPEC || "ok";
const dir = join(workDir(), "reports");
mkdirSync(dir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slow = +(spec.match(/slow=(\d+)/)?.[1] ?? 0);
if (slow) await sleep(slow);
const edit = spec.match(/edit=(\S+)/)?.[1];
if (edit) appendFileSync(edit, `edited by ${process.env.AI_MOCK_WORKER} for ${id}\n`);
if (/hang/.test(spec)) await sleep(10 * 60_000);
if (/limit/.test(spec)) (console.error("You have hit your usage limit. Try again later."), process.exit(1));
if (/auth/.test(spec)) (console.error("Not logged in. Please sign in."), process.exit(1));
if (/fail/.test(spec)) (console.error("tests failed: expected 3 got 4"), process.exit(2));
writeFileSync(reportFile(id), `# ${id}\nmock worker ${process.env.AI_MOCK_WORKER} finished\nRESULT: done\nEVIDENCE: simulated run, nothing real was verified\n`);
