/* The command option shared by the wrapper generators. */
import { oneLine, txt } from "./c-kit";

export const CMD = txt("command", "/usr/local/bin/nightly-sync.sh", [
  "The command to protect (one line, run with bash -c).",
  "ពាក្យបញ្ជាដែលត្រូវការពារ (មួយបន្ទាត់ ដំណើរការដោយ bash -c)។",
]);
export const cmdOf = (v: string): string => oneLine(v, "command", 1000);
