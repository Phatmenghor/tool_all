/* Documentation of the Security group (24 tools), split in two files to keep each one reviewable. */
import type { ToolDoc } from "../types";
import { SECURITY_A_DOCS } from "./security-a";
import { SECURITY_B_DOCS } from "./security-b";

export const SECURITY_DOCS: ToolDoc[] = [...SECURITY_A_DOCS, ...SECURITY_B_DOCS];
