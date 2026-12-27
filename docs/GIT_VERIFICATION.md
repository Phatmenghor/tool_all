# Git Tools: verification

Run on the development Mac (Node, Java with Maven offline). Everything below was actually executed unless it is listed under "Not verified".

## Gates (shadowtools/frontend)

| Gate | Result |
|---|---|
| `npx tsc --noEmit` (whole project) | clean |
| `npx eslint src --max-warnings 0` | clean |
| `npx prettier --check src scripts` | clean |
| `npm run i18n:check` | passed, 4511 keys (en = kh) |
| `npx vitest run src/tools/client/git src/tools/docs --maxWorkers=2` | 35 files, 775 passed, 1 skipped, 0 failed |
| `git/__tests__/contract.test.ts` (no `GIT_ONLY` filter) | pass, none skipped: manifest = `groups.ts` = registered engines (870 tools, 31 groups, 10 links), bilingual specs, every `related` slug and `refs` key exists, exactly 2 samples per tool, both samples run and are deterministic, no slug in two client categories |
| `git/__tests__/docs.test.ts` | pass (with the contract test: 19 tests): 870 docs with all sections in EN and KH, unique texts, doc fields 1-to-1 with option specs, captured outputs equal the real engine, slug sets generated correctly |
| `export-git-specs.mjs --check` | consistent: 870 tools, 10 links, 31 groups |
| `capture-git-outputs.mjs` | 1740 outputs (870 tools x 2), each run twice under the frozen clock (2026-01-15T12:00:00Z), no difference |

Workspace slug sets (generated): 282 editor tools, 209 sensitive tools. The full frontend vitest run (all files) was not run for Git: available memory was about 3.4 GB, below the 4 GB threshold.

## Backend (shadowtools/backend, `mvn -q -B -o -Dtest=...`)

| Test | Result |
|---|---|
| `GitSeedApiTest` | 3 of 3 pass (870 tools seeded as `CLIENT_SIDE`/`READY`, 31 groups with EN and KH names, 10 link rows exactly once; the two cross-family links resolve because V74 and V75 run before V76) |
| `CategoryApiTest` | 19 of 19 pass |

## Phase 2 changes

- Added the reference keys the workers asked for: git-merge-file, git-merge-base, git-patch-id, git-update-index, git-rm, lefthook, lint-staged.
- Generated `V76__git_tools.sql` (870 tools, 10 links, 31 groups) and the slug sets.

## Not verified (said honestly in each tool's `limit`)

- **No real remote host was contacted**: no GitHub, GitLab, Bitbucket, Azure DevOps, Gitea or Forgejo run. GitHub and GitLab workflows were never run on the platforms; Bitbucket, Azure, Jenkins, Gitea and Forgejo YAML is parse-checked only.
- **PowerShell and cmd quoting is untested** (no Windows shell here); bash output is syntax-checked with `bash -n`.
- **apt, dnf, brew, winget and the Windows scripts were not run.**
- **The ASCII commit graph is an approximation** of `git log --graph`.
- **Simulator limits:** no rename detection, text files only, first merge base only, no `exec` lines in an interactive rebase todo, capped commits and files. Results are cross-checked against real Git only for the scenarios the tests cover.
- **Secret scanning and CODEOWNERS matching are approximations** of Gitleaks, TruffleHog, GitHub and GitLab behaviour; they report masked matches and never prove a repository clean.
- **Git version notes and official URLs** were written from documentation and memory and were not fetched.
- **No browser run yet:** `scripts/verify-git-ui.mjs` (4 variants per tool) was written and dry-checked but not executed against a running site.
- **V76 was generated and the H2 test database applies it, but it has not been applied to the Postgres dev database yet** (V74 and V75 must be applied before it).
- Khmer wording was not reviewed by a native speaker.

## Commands to repeat

```
cd shadowtools/frontend
node scripts/export-git-specs.mjs --check
npx vitest run --maxWorkers=2 src/tools/client/git
cd ../backend && mvn -q -B -o -Dtest='GitSeedApiTest,CategoryApiTest' test
cd ../frontend && node scripts/verify-git-ui.mjs --url http://localhost:3300
```
