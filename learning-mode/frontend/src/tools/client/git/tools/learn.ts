/* Git Learning and References (agent D): 68 bilingual reference pages built from data in core/d-learn-*.ts. */
import { pageTool } from "../core/d-learn-kit";
import { PAGES_1 } from "../core/d-learn-1";
import { PAGES_2 } from "../core/d-learn-2";
import { PAGES_3 } from "../core/d-learn-3";
import { PAGES_4 } from "../core/d-learn-4";
import type { GitTool } from "../core/spec";

export const ALL_PAGES = [...PAGES_1, ...PAGES_2, ...PAGES_3, ...PAGES_4];
const slugs = ALL_PAGES.map((p) => p.slug);
export const learnTools: Record<string, GitTool> = Object.fromEntries(ALL_PAGES.map((p) => [p.slug, pageTool(p, slugs)]));
