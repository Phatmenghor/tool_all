/* Detects an in-progress operation (rebase, merge, cherry-pick, revert, am, bisect) in pasted `git status` text (agent B). Entries come from A's parseStatus. */
import { parseStatus, type StatusEntry } from "./git-log";

export interface OpState {
  operation: "rebase" | "merge" | "cherry-pick" | "revert" | "am" | "bisect" | "none";
  interactive: boolean;
  branch: string;
  onto: string;
  done: string;
  next: string;
  conflicts: StatusEntry[];
  others: StatusEntry[];
}

export const CONFLICT_MEANING: Record<string, string> = {
  UU: "both modified: edit the file, keep the right lines",
  AA: "both added: two different new files with the same name",
  DU: "deleted by us, modified by them: keep the file (git add) or accept the deletion (git rm)",
  UD: "deleted by them, modified by us: keep the file (git add) or accept the deletion (git rm)",
  AU: "added by us only on one side of the conflict: decide which version of the file to keep",
  UA: "added by them: decide which version of the file to keep",
  DD: "deleted on both sides: git rm the file",
};

export function readOpState(text: string): OpState {
  const lines = text.split(/\r?\n/);
  const st = parseStatus(lines);
  const all = text;
  let operation: OpState["operation"] = "none";
  if (/(?:interactive )?rebase in progress|You are currently (?:rebasing|editing a commit while rebasing)|git rebase --continue/i.test(all))
    operation = "rebase";
  else if (/You are currently cherry-picking|git cherry-pick --continue|CHERRY_PICK_HEAD/i.test(all)) operation = "cherry-pick";
  else if (/You are currently reverting|git revert --continue/i.test(all)) operation = "revert";
  else if (/You are in the middle of an am session|git am --continue/i.test(all)) operation = "am";
  else if (/You are currently bisecting/i.test(all)) operation = "bisect";
  else if (
    /All conflicts fixed but you are still merging|You have unmerged paths|Automatic merge failed|git merge --abort|git merge --continue/i.test(
      all,
    )
  )
    operation = "merge";
  const onto = /(?:rebasing branch '([^']+)' on '([^']+)')/.exec(all);
  const done = /Last commands? done \((\d+) commands? done\)/.exec(all);
  const next = /Next commands? to do \((\d+) remaining commands?\)/.exec(all);
  const isConflict = (e: StatusEntry) => ["DD", "AU", "UD", "UA", "DU", "AA", "UU"].includes(e.x + e.y);
  return {
    operation,
    interactive: /interactive rebase in progress/i.test(all),
    branch: onto?.[1] ?? st.branch,
    onto: onto?.[2] ?? "",
    done: done?.[1] ?? "",
    next: next?.[1] ?? "",
    conflicts: st.entries.filter(isConflict),
    others: st.entries.filter((e) => !isConflict(e) && !e.path.startsWith("(") && e.x + e.y !== "  "),
  };
}

/** In a rebase or cherry-pick the roles of ours/theirs are swapped compared with a merge. */
export function sideNote(op: OpState["operation"]): string {
  if (op === "rebase")
    return "During a rebase 'ours' (HEAD, <<<<<<<) is the branch you rebase ONTO plus commits already replayed, and 'theirs' (>>>>>>>) is YOUR commit being replayed. This is the reverse of a merge.";
  if (op === "cherry-pick" || op === "revert")
    return "During a cherry-pick/revert 'ours' (HEAD) is your current branch and 'theirs' is the commit being applied.";
  return "During a merge 'ours' (HEAD) is your branch and 'theirs' is the branch being merged in.";
}
