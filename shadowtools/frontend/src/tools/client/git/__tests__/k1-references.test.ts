import { expect, it } from "vitest";
import { GIT_ENGINES } from "..";
import { TextOut } from "../../shared/report";

// A distinct factual marker for each page, from Git command semantics and workflow conventions.
const topics: Record<string, RegExp> = {
  "git-reference": /distributed/i,
  "git-cli-command-reference": /git status/i,
  "git-repository-reference": /\.git\b/,
  "git-working-directory-reference": /checked-out files.*index.*HEAD/is,
  "git-staging-area-reference": /git diff --(?:cached|staged)/,
  "git-object-model-reference": /blob.*tree|tree.*blob/is,
  "git-commit-reference": /parent/i,
  "git-branch-reference": /points to a commit/i,
  "git-head-reference": /detached/i,
  "git-tag-reference": /annotated/i,
  "git-remote-reference": /origin/,
  "git-refspec-reference": /refs\/heads\//,
  "git-merge-reference": /fast-forward/i,
  "git-rebase-reference": /replay/i,
  "git-reset-reference": /--soft.*--mixed.*--hard/is,
  "git-revert-reference": /new commit/i,
  "git-cherry-pick-reference": /-x\b/,
  "git-stash-reference": /git stash pop/,
  "git-reflog-reference": /HEAD@\{\d+\}/,
  "git-bisect-reference": /binary search/i,
  "git-diff-reference": /--word-diff/,
  "git-patch-reference": /git format-patch/,
  "git-blame-reference": /--porcelain/,
  "gitignore-reference": /git check-ignore/,
  "git-attributes-reference": /eol=lf/,
  "git-config-reference": /--show-origin/,
  "git-hooks-reference": /core\.hooksPath/,
  "git-lfs-reference": /small pointer files in Git/,
  "git-submodule-reference": /\.gitmodules/,
  "git-subtree-reference": /--prefix/,
  "git-worktree-reference": /git worktree add/,
  "git-ssh-authentication-reference": /ed25519/i,
  "git-commit-signing-reference": /allowedSignersFile/,
  "git-conventional-commits-reference": /BREAKING CHANGE/,
  "semantic-versioning-reference": /major.*minor.*patch/is,
  "git-flow-reference": /develop.*release/is,
  "github-flow-reference": /pull request/i,
  "gitlab-flow-reference": /staging.*production/is,
  "trunk-based-development-reference": /feature flags?/i,
  "github-actions-reference": /\.github\/workflows/,
  "gitlab-ci-cd-reference": /\.gitlab-ci\.yml/,
  "jenkins-pipeline-reference": /Jenkinsfile/,
  "gitops-reference": /desired state.*continuously makes the cluster match/is,
  "git-repository-security-reference": /secret/i,
  "git-repository-maintenance-reference": /git (?:gc|maintenance)/,
  "git-recovery-reference": /git reflog/,
  "git-vs-svn": /centrali[sz]/i,
  "git-vs-github": /hosting/i,
  "github-vs-gitlab": /merge request/i,
  "github-vs-bitbucket": /Jira/i,
  "git-merge-vs-rebase": /rewrit/i,
  "git-reset-vs-revert": /new commit/i,
  "git-fetch-vs-pull": /fetch plus a merge or rebase/i,
  "git-checkout-vs-switch": /git switch -c/,
  "git-checkout-vs-restore": /--staged/,
  "git-clone-vs-fork": /upstream/i,
  "git-stash-vs-commit": /git stash pop/,
  "git-squash-vs-fixup": /--autosquash/,
  "git-merge-vs-cherry-pick": /cherry-pick -x/,
  "git-force-push-vs-force-with-lease": /--force-with-lease/,
  "git-https-vs-ssh": /git@github\.com:/,
  "git-submodule-vs-subtree": /gitlink/i,
  "git-monorepo-vs-multi-repository": /sparse-checkout/,
  "git-flow-vs-trunk-based-development": /develop.*main/is,
  "git-development-best-practices": /git diff --staged/,
  "git-team-collaboration-best-practices": /CODEOWNERS/,
  "git-security-best-practices": /http\.sslVerify/,
  "git-production-deployment-best-practices": /git describe --tags/,
};

it.each(Object.entries(topics))("%s", async (slug, fact) => {
  const full = await GIT_ENGINES[slug]({ text: "", options: { lang: "en", example: true } });
  const concise = await GIT_ENGINES[slug]({ text: "", options: { lang: "en", example: false } });
  if (!(full instanceof TextOut) || !(concise instanceof TextOut)) throw new Error("Expected references as text");
  expect(full.text).toMatch(fact);
  expect(full.text).toMatch(/^Worked example$/m);
  expect(concise.text).not.toMatch(/^Worked example$/m);
  expect(concise.text).not.toMatch(/[\u1780-\u17ff]/);
});
