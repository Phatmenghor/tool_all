/* A03: simulators and visualizers. Expectations are what real git does in the same starting state (messages, which commit moves, file states). */
import { describe, it } from "vitest";
import { check, type Row } from "./a03-util";

const h = (s: string) => ({ has: s });
const n = (s: string) => ({ no: s });

const rows: Row[] = [
  // a fresh repo: the blob of "hello\n" is ce01362 (git hash-object)
  [
    "git-command-playground",
    { scenario: "empty", script: "git init\nwrite hello.txt hello\ngit add hello.txt\ngit commit -m one" },
    "",
    [
      h("Initialized empty Git repository"),
      h("create mode 100644 hello.txt"),
      h("(HEAD -> main) one"),
      h("nothing to commit, working tree clean"),
      "1 file changed, 1 insertion(+)",
      h("create mode 100644 hello.txt"),
    ],
  ],
  [
    "git-repository-simulator",
    {
      scenario: "empty",
      script:
        "git init\nwrite a.txt hi\ngit add a.txt\ngit commit -m one\ngit switch -c f\nwrite b.txt yo\ngit add b.txt\ngit commit -m two\ngit switch main",
    },
    "",
    [h("Switched to a new branch 'f'"), h("(HEAD -> main) one"), h("(f) two"), h("nothing to commit, working tree clean"), h("45b983b")],
  ],
  [
    "git-commit-simulator",
    { scenario: "linear", file: "n.txt", content: "hello", message: "Add n" },
    "",
    [h("(HEAD -> main) Add n"), h("index 0000000..ce01362"), "+hello"],
  ],
  [
    "git-branch-simulator",
    { scenario: "diverged", action: "rename", name: "t1", to: "renamed-f" },
    "",
    [h("git branch -m t1 renamed-f"), h("refs/heads/renamed-f"), n("refs/heads/t1 ")],
  ],
  [
    "git-merge-simulator",
    { scenario: "diverged", strategy: "ff-only", branch: "feature" },
    "",
    [h("fatal: Not possible to fast-forward, aborting.")],
  ],
  [
    "git-rebase-simulator",
    { scenario: "rebase", upstream: "main", autosquash: true },
    "",
    [h("Successfully rebased and updated refs/heads/feature."), h("(HEAD -> feature) add f2"), h("git rebase --autosquash main")],
  ],
  [
    "git-reset-simulator",
    { scenario: "dirty", mode: "hard", target: "HEAD~1" },
    "",
    [h("HEAD is now at"), h("Add app"), h("notes.txt"), h("untracked")],
  ],
  // reverting a middle commit that added a file changed later is a modify/delete conflict in git
  [
    "git-revert-simulator",
    { scenario: "linear", target: "HEAD~1" },
    "",
    [h("CONFLICT (modify/delete): app.js"), h("error: could not revert")],
  ],
  [
    "git-cherry-pick-simulator",
    { scenario: "diverged", commit: "feature", noCommit: true },
    "",
    [h("git cherry-pick"), h("main work"), h("staged"), n("(HEAD -> main) feature work")],
  ],
  [
    "git-stash-simulator",
    { scenario: "dirty", action: "push-and-list", untracked: true, message: "w1" },
    "",
    [h("Saved working directory and index state On main: w1"), h("stash@{0}: On main: w1"), h("nothing to commit, working tree clean")],
  ],
  [
    "git-remote-synchronization-simulator",
    { scenario: "remote", action: "pull-ff-only" },
    "",
    [h("fatal: Not possible to fast-forward, aborting.")],
  ],
  [
    "git-push-and-pull-simulator",
    { flow: "rejected-then-rebase" },
    "",
    [
      h("! [rejected]        main -> main"),
      h("Successfully rebased and updated refs/heads/main."),
      h("(HEAD -> main, origin/main) My app change"),
      n("refusing to update"),
    ],
  ],
  [
    "git-conflict-resolution-simulator",
    { choice: "theirs" },
    "",
    [
      h("CONFLICT (content): Merge conflict in a.txt"),
      "<<<<<<< HEAD",
      "=======",
      ">>>>>>> feature",
      h("--- a.txt (resolved: theirs) ---"),
      h("Merge feature (resolved)"),
    ],
  ],
  [
    "git-interactive-rebase-simulator",
    { upstream: "main" },
    "pick add f1\nfixup fixup! add f1\nreword add f2 => add f2 (reviewed)",
    [h("(HEAD -> feature) add f2 (reviewed)"), h("git rebase -i main")],
  ],
  [
    "git-working-directory-visualizer",
    { scenario: "dirty", script: "git add app.js\nwrite notes.txt more" },
    "",
    [h("1f00ef2  1f00ef2  staged"), h("untracked"), h("Changes to be committed:")],
  ],
  [
    "git-staging-area-visualizer",
    { scenario: "dirty", script: "git add app.js\nwrite app.js again" },
    "",
    [h("app.js changed again after git add"), h("Index (like git ls-files -s"), "M  app.js", "notes.txt"],
  ],
  [
    "git-head-reference-visualizer",
    { scenario: "diverged", script: "git switch --detach HEAD~1\ngit switch main" },
    "",
    [h("HEAD is now at"), h("checkout: moving from main to HEAD~1"), h("Switched to branch 'main'")],
  ],
  [
    "git-reference-graph-visualizer",
    { scenario: "linear", script: "git tag v1.0\ngit switch -c topic" },
    "",
    [h("ref: refs/heads/topic"), h("refs/tags/v1.0"), h("main, topic, tag: v1.0")],
  ],
  [
    "git-object-model-visualizer",
    { scenario: "linear", script: "write src/lib.js x\ngit add .\ngit commit -m lib", rev: "HEAD" },
    "",
    [h("tree "), h("parent "), h("src/"), h("blob ce01362  README.md")],
  ],
  [
    "git-merge-strategy-visualizer",
    {},
    "",
    [
      h("== git merge --no-ff feature =="),
      h("== git merge --squash feature + git commit =="),
      h("Squashed feature"),
      h("(HEAD -> main, feature) feature work"),
    ],
  ],
  [
    "git-repository-history-timeline",
    { scenario: "diverged", script: "git merge feature\ngit tag v1.0" },
    "",
    [h("root"), h("merge  HEAD -> main, tag: v1.0"), h("2026-01-15 12:01:00")],
  ],
  [
    "git-workflow-interactive-learning-tool",
    { lesson: "first-commit", step: 3 },
    "",
    [h("(step 3 of 5)"), h("$ git add hello.txt"), h("Changes to be committed:")],
  ],
  [
    "git-command-impact-preview-tool",
    { scenario: "dirty" },
    "git reset --hard HEAD~1",
    [h("DANGER: reset --hard discards uncommitted changes"), h("~ refs/heads/main:")],
  ],
];

describe("A03 git simulators", () => {
  it.each(rows)("%s", (...row) => check(row as Row));
});
