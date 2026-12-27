/* Docker Tools: learn module. 50 bilingual reference pages built from data (learn-a/b/c/d) and one renderer. */
import { refTool, type RefDef } from "../core/c-learn";
import type { DockerTool } from "../core/spec";
import { REFS_A } from "./learn-a";
import { REFS_B } from "./learn-b";
import { REFS_C } from "./learn-c";
import { REFS_D } from "./learn-d";

export const REFS: Record<string, RefDef> = { ...REFS_A, ...REFS_B, ...REFS_C, ...REFS_D };
export const learnTools: Record<string, DockerTool> = Object.fromEntries(Object.entries(REFS).map(([slug, d]) => [slug, refTool(d)]));
