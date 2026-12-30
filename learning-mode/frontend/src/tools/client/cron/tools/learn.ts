/* Cron Tools: learning and references. 45 bilingual reference pages built from data (learn-a/b/c) and one renderer. */
import { refTool, type RefDef } from "../core/c-learn";
import type { CronTool } from "../core/spec";
import { REFS_A } from "./learn-a";
import { REFS_B } from "./learn-b";
import { REFS_C } from "./learn-c";

export const REFS: Record<string, RefDef> = { ...REFS_A, ...REFS_B, ...REFS_C };
export const learnTools: Record<string, CronTool> = Object.fromEntries(Object.entries(REFS).map(([slug, d]) => [slug, refTool(d)]));
