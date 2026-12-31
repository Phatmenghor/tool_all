/* Shared builders for history-rewriting command text (agent B): backup branch, safe force push, shell option. */
import { bo, destructive, G, se, tx, type Opts } from "./b-kit";

export const SHELL_OPT = se(
  "shell",
  ["bash", "powershell", "cmd"],
  "bash",
  "Shell the commands are quoted for.",
  "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។",
);
export const BASE_OPT = tx(
  "base",
  "main",
  "Branch (or commit) the work is rebased onto; the upstream.",
  "branch (ឬ commit) ដែលការងារត្រូវ rebase លើ ពោលគឺ upstream។",
);
export const BRANCH_OPT = tx("branch", "feature/login", "The branch whose commits are rewritten.", "branch ដែល commit របស់វាត្រូវសរសេរឡើងវិញ។");
export const CONFIRM_PUSH = bo(
  "confirm",
  false,
  "I understand: show the force push (--force-with-lease) that replaces the remote branch.",
  "ខ្ញុំយល់ហើយ៖ បង្ហាញ force push (--force-with-lease) ដែលជំនួស branch នៅ remote។",
);

export const backupName = (branch: string): string => `backup/${branch.replace(/[^\w./-]/g, "-")}-before-rewrite`;

/** Backup branch command: a plain ref, costs nothing, and makes every rewrite trivially undoable. */
export const backupLine = (o: Opts, branch: string): string => G(o, "branch", backupName(branch), branch);

/** Force push of a rewritten branch: preview and backup first, --force-with-lease only, withheld until confirmed. */
export function safePush(o: Opts, branch: string, confirm: boolean, remote = "origin"): string {
  return destructive({
    warn: `Rewritten commits have new ids: pushing them replaces ${remote}/${branch} and breaks everyone who based work on the old commits.`,
    recover: `your local backup branch ${backupName(branch)} and the remote backup branch created below (a local ref, not a copy on the server)`,
    preview: [
      G(o, "fetch", remote),
      G(o, "log", "--oneline", `${remote}/${branch}..${branch}`),
      G(o, "range-diff", `${remote}/${branch}...${branch}`),
    ],
    backup: [G(o, "branch", `backup/${branch.replace(/[^\w./-]/g, "-")}-remote`, `${remote}/${branch}`)],
    command: [G(o, "push", "--force-with-lease", remote, branch)],
    confirm,
  });
}
