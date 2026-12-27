/* Shared kit of the cleanup and maintenance tools (agent D). */
import { rel, textLines } from "./d-kit";
import { bo, destructive, out, tool, type GitOption, type GitTool, type Kind, type Opts, type Pair } from "./c-kit";

export const CLEAN_SLUGS = [
  "git-repository-cleanup-analyzer",
  "git-garbage-collection-command-generator",
  "git-maintenance-configuration-generator",
  "git-repack-command-generator",
  "git-prune-command-generator",
  "git-clean-dry-run-generator",
  "git-untracked-file-cleanup-planner",
  "git-ignored-file-cleanup-planner",
  "git-stale-branch-cleanup-planner",
  "git-remote-reference-cleanup-generator",
  "git-large-file-cleanup-planner",
  "git-duplicate-tag-analyzer",
  "git-old-tag-cleanup-planner",
  "git-unused-worktree-cleanup-generator",
  "git-object-storage-analyzer",
  "git-packfile-inspector",
  "git-repository-size-optimization-advisor",
  "git-repository-performance-analyzer",
  "git-commit-graph-maintenance-generator",
  "git-multi-pack-index-maintenance-generator",
  "git-repository-backup-verification-generator",
  "git-repository-maintenance-script-generator",
  "git-scheduled-maintenance-generator",
  "git-cleanup-impact-analyzer",
];
export const C_REFS = ["git-gc", "git-maintenance", "git-clean", "git-prune"];
export const confirmBox = (): GitOption =>
  bo(
    "confirm",
    false,
    "I understand: show the destructive command too (after the preview and the backup).",
    "ខ្ញុំយល់ហើយ៖ បង្ហាញពាក្យបញ្ជាបំផ្លាញផងដែរ (បន្ទាប់ពីការមើលជាមុន និងការបម្រុងទុក)។",
  );

export interface Def {
  self: string;
  kh: string;
  kind: Kind;
  subj: Pair;
  options: GitOption[];
  samples: GitTool["samples"];
  refs?: string[];
  input?: boolean;
  extra?: Pair;
  run: (o: Opts, text: string) => string;
  file?: string;
  sensitive?: boolean;
}
export function mk(d: Def): GitTool {
  return tool({
    kh: d.kh,
    kind: d.kind,
    subj: d.subj,
    extra: d.extra,
    options: d.options,
    samples: d.samples,
    input: d.input,
    sensitive: d.sensitive,
    related: rel(d.self, CLEAN_SLUGS, 4),
    refs: d.refs ?? C_REFS,
    run: (o, text) => out(d.run(o, text), d.file ?? (d.kind === "analyze" ? "report.txt" : "cleanup.sh")),
  });
}
export const needLines = (text: string): string[] => textLines(text).filter((l) => l.trim());
export { destructive };
