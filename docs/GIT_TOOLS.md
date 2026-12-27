# Git Tools (Developer Tools -> Git Tools)

Subcategory `git-tools` under `developer-tools`: **870 new tools** in 31 groups, plus 10 link entries (existing tools, or tools created by the Docker and Cron families, that are only linked, never rebuilt or moved). The owner's list is `GIT_TOOLS_SPEC.md`; the machine-readable plan is `git-tools-manifest.json`; the build brief is `GIT_TOOLS_BRIEF.md`; test evidence is in `GIT_VERIFICATION.md`.

## Groups

| Group                                   | Slug                                       | New tools | Linked | Listed  |
| --------------------------------------- | ------------------------------------------ | --------- | ------ | ------- |
| Git Command Generators                  | `git-command-generators`                   | 43        | 0      | 43      |
| Git Repository Tools                    | `git-repository-tools`                     | 23        | 0      | 23      |
| Git Branch Tools                        | `git-branch-tools`                         | 26        | 0      | 26      |
| Git Commit Tools                        | `git-commit-tools`                         | 33        | 0      | 33      |
| Git Diff & Patch Tools                  | `git-diff-and-patch-tools`                 | 32        | 0      | 32      |
| Git Merge & Conflict Tools              | `git-merge-and-conflict-tools`             | 21        | 0      | 21      |
| Git Rebase & History Tools              | `git-rebase-and-history-tools`             | 27        | 0      | 27      |
| Git Reset, Revert & Recovery            | `git-reset-revert-and-recovery`            | 24        | 0      | 24      |
| Git Stash Tools                         | `git-stash-tools`                          | 17        | 0      | 17      |
| Git Remote & Synchronization Tools      | `git-remote-and-synchronization-tools`     | 24        | 2      | 26      |
| Gitignore & File Tracking Tools         | `gitignore-and-file-tracking-tools`        | 40        | 0      | 40      |
| Git Configuration Tools                 | `git-configuration-tools`                  | 30        | 0      | 30      |
| Git Authentication & SSH Tools          | `git-authentication-and-ssh-tools`         | 21        | 1      | 22      |
| Git Tags & Release Tools                | `git-tags-and-release-tools`               | 26        | 0      | 26      |
| Git Workflow Tools                      | `git-workflow-tools`                       | 24        | 0      | 24      |
| Pull Request & Merge Request Tools      | `git-pull-request-and-merge-request-tools` | 27        | 0      | 27      |
| Git Hooks & Automation                  | `git-hooks-and-automation`                 | 29        | 0      | 29      |
| Git LFS Tools                           | `git-lfs-tools`                            | 19        | 0      | 19      |
| Git Submodule, Subtree & Worktree Tools | `git-submodule-subtree-and-worktree-tools` | 24        | 0      | 24      |
| Git Security Tools                      | `git-security-tools`                       | 32        | 0      | 32      |
| GitHub Tools                            | `github-tools`                             | 23        | 3      | 26      |
| GitLab Tools                            | `gitlab-tools`                             | 33        | 3      | 36      |
| Other Git Platform Tools                | `git-other-git-platform-tools`             | 16        | 1      | 17      |
| Git CI/CD & Deployment Tools            | `git-ci-cd-and-deployment-tools`           | 31        | 0      | 31      |
| Git Statistics & Reporting              | `git-statistics-and-reporting`             | 33        | 0      | 33      |
| Git Cleanup & Maintenance               | `git-cleanup-and-maintenance`              | 24        | 0      | 24      |
| Git Installation & Platform Tools       | `git-installation-and-platform-tools`      | 21        | 0      | 21      |
| Git Troubleshooting Tools               | `git-troubleshooting-tools`                | 35        | 0      | 35      |
| Git Visualization & Simulation          | `git-visualization-and-simulation`         | 24        | 0      | 24      |
| Git Documentation & Project Templates   | `git-documentation-and-project-templates`  | 20        | 0      | 20      |
| Learning & References                   | `git-learning-and-references`              | 68        | 0      | 68      |
| **Total**                               |                                            | **870**   | **10** | **880** |

Linked tools: `git-ssh-to-https-url-converter`, `git-https-to-ssh-url-converter`, `ssh-public-key-viewer`, `github-actions-workflow-generator`, `github-actions-workflow-validator`, `gitlab-ci-cd-generator`, `gitlab-ci-cd-validator`, `git-repository-url-converter`, `gitlab-container-registry-configuration-generator`, `github-actions-scheduled-workflow-generator`. `gitlab-container-registry-configuration-generator` is created by Docker (V74) and `github-actions-scheduled-workflow-generator` by Cron (V75); V76 links them by slug, so V74 and V75 must run first (Flyway version order guarantees it).

Four tools are named in two groups in the owner's list; the manifest keeps each once (Git Release Branch Generator and Git Branch Graph Visualizer in Branch Tools, Git Release Workflow Generator and GitLab Release Configuration Generator in Tags & Release).

## Modes

All 870 tools are `client` mode: they run entirely in the browser. **Nothing runs Git, reads a real repository or contacts a Git host.** Real operations are commands and scripts the user reviews and runs on their own machine; tools that analyze a repository work on pasted output; simulation tools run an isolated in-memory repository (agent B's simulator, `core/b-sim.ts`). Documentation samples run with the clock frozen at 2026-01-15T12:00:00Z (`core/clock.ts`).

## Where things live

| Part                             | Path (under `shadowtools/`)                                                                                                                    |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Typed specs, one module per area | `frontend/src/tools/client/git/tools/*.ts`, helpers in `git/core/*` (`git-*` A, `b-*` simulator, diff, conflict, ignore, config, `c-*`, `d-*`) |
| Groups (EN + KH)                 | `frontend/src/tools/client/git/groups.ts`                                                                                                      |
| Official references              | `frontend/src/tools/client/git/core/links.ts`                                                                                                  |
| Docs (14 sections, EN + KH)      | `frontend/src/tools/docs/git/{index,samples,templates}.ts`, `expected-outputs.json`                                                            |
| Workspace screens                | `frontend/src/workspace/screens/git/` (`slug-sets.ts` is generated: 282 editor tools, 209 sensitive tools)                                     |
| Registries                       | `client/slugs.ts`, `client/index.ts`, `docs/registry.ts`, `workspace/lib/family-samples.ts`, `workspace/lib/sensitive.ts`                      |
| i18n error keys                  | `frontend/src/i18n/messages/parts/git-tools-{a,b,c,d}.{en,kh}.json`                                                                            |
| Seed                             | `backend/src/main/resources/db/migration/V76__git_tools.sql` (generated)                                                                       |

## Regenerating

From `shadowtools/frontend`:

1. `node scripts/export-git-specs.mjs` checks manifest = `groups.ts` = engines, rewrites `slug-sets.ts` and `V76__git_tools.sql` (`--check` only verifies).
2. `node scripts/capture-git-outputs.mjs` rewrites `src/tools/docs/git/expected-outputs.json` (every sample runs twice and must give identical output).
3. `node scripts/generate-client-manifest.mjs` (also runs in `prebuild`).
4. `npx prettier --write` on the generated files.

## Standards and safety rules

- Destructive operations (reset --hard, clean, force push, branch and tag delete, history rewrite, gc --prune, stash drop, worktree remove) are generated with a warning block, a read-only preview, a backup command and only then the command; `--force` is replaced by `--force-with-lease`.
- SSL verification is never disabled as a default; a per-command diagnostic appears only in troubleshooting, labelled, after the safe fix.
- Tools that take credentials, tokens, keys, diffs, logs, patches or config files are `sensitive: true` (kept out of history and share links); detected secrets are reported masked; generated scripts read tokens from the environment or a credential helper.
- CI generators use least-privilege permissions, no inline secrets and no `pull_request_target` with an untrusted checkout; hooks are POSIX sh or bash.
- Parsers follow git check-ref-format, gitignore rules, Conventional Commits 1.0, semver 2.0, unified diff and format-patch, LFS pointer files.
- Hard caps: 100,000 lines and 5 MB of text, chunked work; the simulator is capped.
