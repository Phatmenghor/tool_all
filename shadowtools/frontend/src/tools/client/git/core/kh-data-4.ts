/* Khmer for generated Git lines, part 4 (merge, rebase, history, diff guidance, workflows, reviews, hooks). */
export const KH_DATA_4 = String.raw`
The two diffs make the same change.¦diff ទាំងពីរធ្វើការផ្លាស់ប្តូរដូចគ្នា។
The two diffs differ.¦diff ទាំងពីរខុសគ្នា។
(binary file)¦(ឯកសារ binary)
Same change: the added and removed lines and the files are identical (line numbers and index hashes ignored).¦ការផ្លាស់ប្តូរដូចគ្នា៖ បន្ទាត់បន្ថែម លុប និងឯកសារដូចគ្នា (មិនគិតលេខបន្ទាត់ និង hash index)។
Different change.¦ការផ្លាស់ប្តូរខុសគ្នា។
Apply as commits:¦អនុវត្តជា commit៖
If it stops on a conflict: fix the files, git add them, then:¦ប្រសិនបើឈប់ដោយជម្លោះ៖ កែឯកសារ git add រួច៖
Or give up and return to the start:¦ឬបោះបង់ ហើយត្រឡប់ទៅចំណុចចាប់ផ្តើម៖
The patch would apply cleanly to the pasted contents.¦patch នឹងអនុវត្តបានស្អាតលើមាតិកាដែលបានបិទភ្ជាប់។
If a real secret was committed or mailed: revoke it first, then remove it from history (the patch itself is a copy). Never share this patch publicly.¦ប្រសិនបើអាថ៌កំបាំងពិតត្រូវបាន commit ឬផ្ញើ៖ ដកហូតជាមុន រួចលុបពីប្រវត្តិ (patch ក៏ជាច្បាប់ចម្លង)។ កុំចែក patch នេះជាសាធារណៈ។
No secrets or sensitive file names found by the built-in rules.¦ច្បាប់ដែលមានស្រាប់មិនរកឃើញអាថ៌កំបាំង ឬឈ្មោះឯកសាររសើបទេ។
One clean commit per feature on the target.¦មួយ commit ស្អាតក្នុងមួយមុខងារលើគោលដៅ។
The branch's own commits are not in the target history: delete the branch afterwards with -D (git cannot see it as merged).¦commit របស់សាខាមិននៅក្នុងប្រវត្តិគោលដៅ៖ លុបសាខាក្រោយមកដោយ -D (git មើលមិនឃើញថាបាន merge)។
A merge commit keeps the integration point visible and easy to revert (git revert -m 1).¦merge commit រក្សាចំណុចបញ្ចូលគ្នាឱ្យមើលឃើញ និងងាយ revert (git revert -m 1)។
Merge long-lived branches in both directions regularly to keep conflicts small.¦merge សាខាអាយុវែងទាំងពីរទិសទៀងទាត់ ដើម្បីឱ្យជម្លោះតូច។
option A: bring the branch up to date, then fast-forward¦ជម្រើស A៖ ធ្វើឱ្យសាខាទាន់សម័យ រួច fast-forward
option B: accept a merge commit instead¦ជម្រើស B៖ ទទួល merge commit ជំនួស
Make --no-ff the default for merges into develop¦កំណត់ --no-ff ជាលំនាំដើមសម្រាប់ merge ទៅ develop
If --abort is not available (merge was not started by git merge)¦ប្រសិនបើគ្មាន --abort (merge មិនបានចាប់ផ្តើមដោយ git merge)
The merge exists only on your machine: move the branch back¦merge មានតែលើម៉ាស៊ីនអ្នក៖ ផ្លាស់សាខាត្រឡប់ក្រោយ
Already pushed: never rewrite shared history, add a revert commit instead¦បាន push រួច៖ កុំសរសេរប្រវត្តិរួមឡើងវិញ បន្ថែម revert commit ជំនួស
Merge styles¦រចនាបថ merge
Version, changelog and migration notes updated¦កំណែ changelog និងកំណត់ចំណាំ migration បានកែ
Rollback plan written down¦បានសរសេរផែនការ rollback
Run the tests before committing the merge¦ដំណើរការ test មុន commit ការ merge
Make it the default (only applies to interactive rebases)¦កំណត់ជាលំនាំដើម (អនុវត្តតែ interactive rebase)
Reword the latest commit¦សរសេរសារ commit ចុងក្រោយឡើងវិញ
Operation in progress: rebase (interactive)¦ប្រតិបត្តិការកំពុងដំណើរការ៖ rebase (interactive)
Operation in progress: merge¦ប្រតិបត្តិការកំពុងដំណើរការ៖ merge
During a merge 'ours' (HEAD) is your branch and 'theirs' is the branch being merged in.¦ក្នុង merge 'ours' (HEAD) ជាសាខាអ្នក ហើយ 'theirs' ជាសាខាដែលកំពុងបញ្ចូល។
README.md  UU     both modified: edit the file, keep the right lines¦README.md  UU     កែទាំងសងខាង៖ កែឯកសារ រក្សាបន្ទាត់ត្រឹមត្រូវ
UU src/pay.js: both modified: edit the file, keep the right lines¦UU src/pay.js: កែទាំងសងខាង៖ កែឯកសារ រក្សាបន្ទាត់ត្រឹមត្រូវ
Keep the new result and look at the old one¦រក្សាលទ្ធផលថ្មី ហើយមើលលទ្ធផលចាស់
Already pushed: other people may have the old commits¦បាន push រួច៖ អ្នកដទៃអាចមាន commit ចាស់
Option A, safest for shared branches: put the old tip back as a new commit on top¦ជម្រើស A សុវត្ថិភាពបំផុតសម្រាប់សាខារួម៖ ដាក់ tip ចាស់ត្រឡប់ជា commit ថ្មីខាងលើ
Option B, only if nobody else uses the branch: restore the old tip and push with lease¦ជម្រើស B លុះត្រាគ្មាននរណាប្រើសាខា៖ ស្តារ tip ចាស់ ហើយ push with lease
FIRST revoke / rotate every credential that was ever in the history: rewriting does not un-leak it (forks, clones, caches and CI logs keep copies)¦ជាមុន ដកហូត/ប្តូរ credential ទាំងអស់ដែលធ្លាប់នៅក្នុងប្រវត្តិ៖ ការសរសេរឡើងវិញមិនបំបាត់ការលេចធ្លាយ (fork, clone, cache និង log CI រក្សាច្បាប់ចម្លង)
To look first (safe):¦ដើម្បីមើលជាមុន (សុវត្ថិភាព)៖
To keep the old state under a new branch (safe):¦ដើម្បីរក្សាស្ថានភាពចាស់ក្រោមសាខាថ្មី (សុវត្ថិភាព)៖
To move the current branch back (discards uncommitted work, make a backup branch first):¦ដើម្បីផ្លាស់សាខាបច្ចុប្បន្នត្រឡប់ក្រោយ (បោះបង់ការងារមិនទាន់ commit ដូច្នេះបង្កើតសាខាបម្រុងជាមុន)៖
No reset, rebase finish or amend entries: nothing looks like a history rewrite.¦គ្មានធាតុ reset, rebase finish ឬ amend៖ គ្មានអ្វីដូចការសរសេរប្រវត្តិឡើងវិញ។
During a cherry-pick/revert 'ours' (HEAD) is your current branch and 'theirs' is the commit being applied.¦ក្នុង cherry-pick/revert 'ours' (HEAD) ជាសាខាបច្ចុប្បន្ន ហើយ 'theirs' ជា commit ដែលកំពុងអនុវត្ត។
The commit became empty: its change already exists on this branch.¦commit ក្លាយជាទទេ៖ ការផ្លាស់ប្តូររបស់វាមានក្នុងសាខានេះរួចហើយ។
No final result yet: the session is still narrowing down.¦មិនទាន់មានលទ្ធផលចុងក្រោយ៖ session កំពុងបង្រួម។
Skipped commits widen the range: if many are skipped git may only name a range of suspects.¦commit ដែលរំលងពង្រីកចន្លោះ៖ បើរំលងច្រើន git អាចប្រាប់តែចន្លោះបេក្ខជន។
Revert each commit (newest first, git does this order)¦Revert commit នីមួយៗ (ថ្មីបំផុតមុន git ធ្វើតាមលំដាប់នេះ)
One combined revert¦revert រួមមួយ
Restore the index (your file is untouched)¦ស្តារ index (ឯកសាររបស់អ្នកមិនត្រូវបានប៉ះ)
Undo the commit, keep changes staged¦មិនធ្វើ commit រក្សាការផ្លាស់ប្តូរក្នុង stage
Merge stopped on conflicts¦Merge ឈប់ត្រង់ជម្លោះ
Stopped by a conflict¦ឈប់ដោយជម្លោះ
Keep them: put a branch on the current commit¦រក្សាវា៖ ដាក់សាខាលើ commit បច្ចុប្បន្ន
Leave without keeping the detached commits¦ចាកចេញដោយមិនរក្សា commit detached
Find the last commit of the branch¦រក commit ចុងក្រោយរបស់សាខា
List candidate stash commits (read-only)¦រាយ commit stash ដែលអាចជា (សម្រាប់តែអាន)
Inspect and restore a commit¦ពិនិត្យ ហើយស្តារ commit
Inspect and restore a blob¦ពិនិត្យ ហើយស្តារ blob
Changes: Branch pointer and index; with --hard also tracked files in the working tree.¦ផ្លាស់ប្តូរ៖ ទ្រនិចសាខា និង index។ ជាមួយ --hard ឯកសារតាមដានក្នុង working tree ដែរ។
Changes: Deletes untracked files (and with -x ignored files).¦ផ្លាស់ប្តូរ៖ លុបឯកសារមិនតាមដាន (ជាមួយ -x ឯកសារមិនអើពើដែរ)។
Recoverable: No: the files were never in git.¦ស្តារបាន៖ ទេ៖ ឯកសារមិនដែលនៅក្នុង git។
Preview first: git clean -nd¦មើលជាមុន៖ git clean -nd
Use reset when¦ប្រើ reset ពេល
Use revert when¦ប្រើ revert ពេល
Never use reset --hard on a shared branch followed by a force push without --force-with-lease and a heads-up to the team.¦កុំប្រើ reset --hard លើសាខារួម រួច force push ដោយគ្មាន --force-with-lease និងការជូនដំណឹងក្រុម។
Directories skipped entirely: build¦ថតដែលរំលងទាំងស្រុង៖ build
Nothing suspicious found.¦រកមិនឃើញអ្វីគួរឱ្យសង្ស័យ។
Git LFS (run: git lfs install)¦Git LFS (ដំណើរការ៖ git lfs install)
Lock files: do not show diffs, mark generated¦lock file៖ មិនបង្ហាញ diff សម្គាល់ជា generated
Left out of git archive¦មិនដាក់ក្នុង git archive
Renormalise an existing repository (do it alone, in its own commit)¦Renormalise repository ដែលមានស្រាប់ (ធ្វើដាច់ដោយឡែក ក្នុង commit ផ្ទាល់)
The two configs are equivalent.¦config ទាំងពីរស្មើគ្នា។
Rename master to main in an existing repository¦ប្តូរឈ្មោះ master ជា main ក្នុង repository ដែលមានស្រាប់
Change the default branch in the hosting settings, then remove the old one¦ប្តូរសាខាលំនាំដើមក្នុងការកំណត់ host រួចលុបសាខាចាស់
Everyone else:¦អ្នកដទៃទៀត៖
Update CI files, badges, branch protection rules and documentation that mention the old name¦កែឯកសារ CI, badge, ច្បាប់ការពារសាខា និងឯកសារដែលមានឈ្មោះចាស់
Run PowerShell as Administrator once¦ដំណើរការ PowerShell ជា Administrator ម្តង
Then, as your user¦បន្ទាប់មក ជាអ្នកប្រើរបស់អ្នក
Several helpers: git asks them in order (system, global, local; within a file top to bottom) until one answers; the first one that has no entry is skipped and every one is told to store/erase.¦helper ច្រើន៖ git សួរតាមលំដាប់ (system, global, local។ ក្នុងឯកសារពីលើចុះក្រោម) រហូតមានមួយឆ្លើយ។ មួយគ្មានធាតុត្រូវរំលង ហើយទាំងអស់ត្រូវប្រាប់ឱ្យ store/erase។
SSH key not accepted¦សោ SSH មិនត្រូវបានទទួល
Certificate not trusted¦វិញ្ញាបនបត្រមិនត្រូវបានទុកចិត្ត
SSH keys¦សោ SSH
One key per device, never copied between machines¦សោមួយក្នុងមួយឧបករណ៍ មិនចម្លងរវាងម៉ាស៊ីន
Keys loaded through ssh-agent with a lifetime (ssh-add -t)¦ផ្ទុកសោតាម ssh-agent ដោយមានអាយុកាល (ssh-add -t)
Old and unused keys removed from your accounts¦សោចាស់ ឬមិនប្រើត្រូវដកចេញពីគណនី
CI and servers¦CI និងម៉ាស៊ីនមេ
Deploy keys or short-lived job tokens, one per repository, read-only unless needed¦deploy key ឬ job token អាយុខ្លី មួយក្នុងមួយ repository អានតែប៉ុណ្ណោះលើកលែងត្រូវការ
Different credentials for CI and humans; rotate on staff change¦credential CI និងមនុស្សដាច់គ្នា។ ប្តូរពេលបុគ្គលិកផ្លាស់ប្តូរ
Commit signing¦ការចុះហត្ថលេខា commit
Signing key (SSH or GPG) is separate from the login key where possible¦សោចុះហត្ថលេខា (SSH ឬ GPG) ដាច់ពីសោចូលប្រើបើអាច
Public signing key uploaded; commits show Verified¦បានផ្ទុកសោសាធារណៈ។ commit បង្ហាញ Verified
HEAD is attached to a branch: new commits move that branch.¦HEAD ភ្ជាប់នឹងសាខា៖ commit ថ្មីផ្លាស់សាខានោះ។
(no commands)¦(គ្មានពាក្យបញ្ជា)
Lesson: Your first commit (step 2 of 5)¦មេរៀន៖ commit ដំបូងរបស់អ្នក (ជំហាន 2 ក្នុង 5)
Step 1: Create a repository.¦ជំហាន 1៖ បង្កើត repository។
Step 2: Create a file in the working tree (a plain write, not a git command).¦ជំហាន 2៖ បង្កើតឯកសារក្នុង working tree (ការសរសេរធម្មតា មិនមែនពាក្យបញ្ជា git)។
Next (step 3): Stage it: copy the file into the index.¦បន្ទាប់ (ជំហាន 3)៖ Stage វា៖ ចម្លងឯកសារទៅ index។
Lesson: Merging (step 3 of 3)¦មេរៀន៖ Merge (ជំហាន 3 ក្នុង 3)
Step 1: The two branches have diverged.¦ជំហាន 1៖ សាខាទាំងពីរបានបែកគ្នា។
Step 2: Merge feature into main: a merge commit with two parents.¦ជំហាន 2៖ Merge feature ទៅ main៖ merge commit មានមេពីរ។
Step 3: The merged history.¦ជំហាន 3៖ ប្រវត្តិដែលបាន merge។
Lesson finished. Try the same commands in the command playground, then in a throw-away folder.¦មេរៀនចប់។ សាកពាក្យបញ្ជាដដែលក្នុងកន្លែងសាកល្បងពាក្យបញ្ជា រួចក្នុងថតបណ្តោះអាសន្ន។
(nothing risky found)¦(រកមិនឃើញអ្វីប្រថុយ)
Recommended: GitHub Flow¦ណែនាំ៖ GitHub Flow
Alternatives: Trunk-based development, Feature branch workflow¦ជម្រើសផ្សេង៖ ការអភិវឌ្ឍផ្អែកលើ trunk, លំហូរសាខាមុខងារ
Recommended: GitLab Flow (environment branches)¦ណែនាំ៖ GitLab Flow (សាខាតាមបរិស្ថាន)
Alternatives: Release branch workflow, Development, UAT and production¦ជម្រើសផ្សេង៖ លំហូរសាខាចេញផ្សាយ, អភិវឌ្ឍន៍ UAT និង production
Keep branches under a few days old; rebase or merge the default branch when it moves.¦រក្សាសាខាអាយុតិចជាងពីរបីថ្ងៃ។ rebase ឬ merge សាខាលំនាំដើមពេលវាផ្លាស់។
Merge method: squash. The squash title must follow the commit convention.¦វិធី merge៖ squash។ ចំណងជើង squash ត្រូវគោរពអនុសញ្ញា commit។
Merge method: merge.¦វិធី merge៖ merge។
With a team this size prefer a merge queue and CODEOWNERS so reviews do not queue on one person.¦ក្រុមទំហំនេះគួរប្រើ merge queue និង CODEOWNERS ដើម្បីកុំឱ្យការពិនិត្យតម្រង់ជួរលើមនុស្សម្នាក់។
Each repository publishes versioned packages (semver) to a registry; consumers pin a version range and update through automated pull requests (Dependabot or Renovate).¦repository នីមួយៗផ្សាយ package មានកំណែ (semver) ទៅ registry។ អ្នកប្រើខ្ទាស់ចន្លោះកំណែ ហើយធ្វើបច្ចុប្បន្នភាពតាម pull request ស្វ័យប្រវត្តិ (Dependabot ឬ Renovate)។
Breaking changes bump the major version and ship with a migration note.¦breaking change បង្កើនកំណែ major ហើយមានកំណត់ចំណាំ migration។
Consumers pin an exact commit of each dependency with git submodule; updates are explicit pull requests that move the pointer.¦អ្នកប្រើខ្ទាស់ commit ច្បាស់លាស់នៃ dependency ដោយ git submodule។ ការកែជា pull request ដែលផ្លាស់ទ្រនិច។
Always clone with --recurse-submodules and run git submodule update --init --recursive after switching branches.¦clone ដោយ --recurse-submodules ជានិច្ច ហើយដំណើរការ git submodule update --init --recursive ក្រោយប្តូរសាខា។
default branch found (main)¦រកឃើញសាខាលំនាំដើម (main)
most branches use a type prefix¦សាខាភាគច្រើនប្រើបុព្វបទប្រភេទ
names are lower case and not too long¦ឈ្មោះជាអក្សរតូច ហើយមិនវែងពេក
No naming problems found by these heuristics.¦ការពិនិត្យនេះរកមិនឃើញបញ្ហាឈ្មោះ។
both main and master exist: keep one default branch¦មានទាំង main និង master៖ រក្សាសាខាលំនាំដើមតែមួយ
fewer than half of the branches use a type prefix (feat/, fix/, docs/)¦សាខាតិចជាងពាក់កណ្តាលប្រើបុព្វបទប្រភេទ (feat/, fix/, docs/)
looks temporary or stale: wip-test, old-backup; delete merged branches¦មើលទៅបណ្តោះអាសន្ន ឬហួសសម័យ៖ wip-test, old-backup។ លុបសាខាដែលបាន merge
Pull request checklist (feature)¦បញ្ជីពិនិត្យ pull request (feature)
Pull request checklist (bugfix)¦បញ្ជីពិនិត្យ pull request (bugfix)
Merge request checklist (feature)¦បញ្ជីពិនិត្យ merge request (feature)
Merge request checklist (bugfix)¦បញ្ជីពិនិត្យ merge request (bugfix)
Does the change fit the existing architecture?¦ការផ្លាស់ប្តូរសមនឹងស្ថាបត្យកម្មដែលមានទេ?
Is the scope right: nothing missing, nothing unrelated?¦វិសាលភាពត្រឹមត្រូវទេ៖ មិនខ្វះ មិនមានអ្វីមិនពាក់ព័ន្ធ?
Edge cases and error paths handled?¦បានដោះស្រាយករណីគែម និងផ្លូវកំហុសទេ?
Concurrency, null and empty inputs, time zones, encoding?¦concurrency, input null/ទទេ, តំបន់ម៉ោង, encoding?
Do tests cover the new behavior and the failure case?¦test គ្របដណ្តប់ឥរិយាបថថ្មី និងករណីបរាជ័យទេ?
Are tests deterministic and readable?¦test ឱ្យលទ្ធផលថេរ និងងាយអានទេ?
Names say what things are?¦ឈ្មោះប្រាប់ថាវាជាអ្វីទេ?
Could a new teammate follow this in six months?¦សមាជិកថ្មីអាចយល់ក្នុងរយៈ ៦ ខែទៀតទេ?
Large inputs or loops handled?¦បានដោះស្រាយ input ធំ ឬ loop ទេ?
Config, flags and migrations safe to roll out and roll back?¦config, flag និង migration មានសុវត្ថិភាពក្នុងការ rollout និង rollback ទេ?
Metrics, logs and alerts for the new path?¦មាន metric, log និង alert សម្រាប់ផ្លូវថ្មីទេ?
Touches many areas: consider splitting the change or asking several owners.¦ប៉ះផ្នែកច្រើន៖ ពិចារណាបំបែក ឬសួរម្ចាស់ច្រើននាក់។
Touches a small number of areas.¦ប៉ះផ្នែកតិច។
If these are intended: mark the commit with ! or a BREAKING CHANGE footer and bump the major version (semver).¦ប្រសិនបើមានចេតនា៖ សម្គាល់ commit ដោយ ! ឬ footer BREAKING CHANGE ហើយបង្កើនកំណែ major (semver)។
No likely breaking changes found by these patterns.¦លំនាំទាំងនេះរកមិនឃើញ breaking change ទេ។
This does not prove the change is compatible: behavior changes are invisible to a text scan.¦នេះមិនបញ្ជាក់ថាការផ្លាស់ប្តូរត្រូវគ្នាទេ៖ ការស្កេនអត្ថបទមើលមិនឃើញការប្តូរឥរិយាបថ។
It makes the import slow for large inputs.¦វាធ្វើឱ្យ import យឺតសម្រាប់ input ធំ។
That is an SQL injection risk.¦នោះជាហានិភ័យ SQL injection។
Happy to talk it through if the constraints are different from what I assumed.¦រីករាយពិភាក្សា ប្រសិនបើលក្ខខណ្ឌខុសពីអ្វីដែលខ្ញុំសន្មត។
CODEOWNERS for .github/CODEOWNERS¦CODEOWNERS សម្រាប់ .github/CODEOWNERS
CODEOWNERS for .gitlab/CODEOWNERS¦CODEOWNERS សម្រាប់ .gitlab/CODEOWNERS
Bug report¦របាយការណ៍កំហុស
What happened? (required)¦តើមានអ្វីកើតឡើង? (ចាំបាច់)
Describe the problem and what you expected instead.¦ពិពណ៌នាបញ្ហា និងអ្វីដែលអ្នករំពឹង។
Steps to reproduce (required)¦ជំហានបង្កើតបញ្ហា (ចាំបាច់)
Version (required)¦កំណែ (ចាំបាច់)
Operating system¦ប្រព័ន្ធប្រតិបត្តិការ
Logs or screenshots¦log ឬរូបថតអេក្រង់
Remove secrets and personal data first.¦លុបអាថ៌កំបាំង និងទិន្នន័យផ្ទាល់ខ្លួនជាមុន។
Contributing to My Project¦ការចូលរួមចំណែកក្នុង My Project
Thank you for helping. This guide explains how to propose a change.¦អរគុណដែលបានជួយ។ មគ្គុទ្ទេសក៍នេះពន្យល់ពីរបៀបស្នើការផ្លាស់ប្តូរ។
A maintainer reviews every pull request. Expect questions; they are about the change, not about you.¦អ្នកថែទាំពិនិត្យ pull request ទាំងអស់។ នឹងមានសំណួរ ដែលនិយាយពីការផ្លាស់ប្តូរ មិនមែនពីអ្នក។
Please keep pull requests small and describe how you tested them.¦សូមរក្សា pull request ឱ្យតូច ហើយពិពណ៌នារបៀបសាកល្បង។
Never commit secrets, tokens or personal data.¦កុំ commit អាថ៌កំបាំង token ឬទិន្នន័យផ្ទាល់ខ្លួន។
Code of conduct¦ក្រមសីលធម៌
Be respectful and constructive. Harassment is not tolerated.¦ចូរគោរព និងស្ថាបនា។ មិនអត់ឱនចំពោះការបៀតបៀន។
Needs the GitHub CLI (gh) signed in with a token that can administer OWNER/REPO. No token is written here.¦ត្រូវការ GitHub CLI (gh) ចូលដោយ token ដែលគ្រប់គ្រង OWNER/REPO បាន។ គ្មាន token សរសេរនៅទីនេះ។
Review first: this changes branch protection of main.¦ពិនិត្យជាមុន៖ នេះប្តូរការការពារសាខា main។
Recommended merge method: squash¦វិធី merge ដែលណែនាំ៖ squash
Recommended merge method: merge¦វិធី merge ដែលណែនាំ៖ merge
line 2: pipes data into a shell: never execute downloaded or generated text¦បន្ទាត់ 2៖ បញ្ជូនទិន្នន័យទៅ shell៖ កុំប្រតិបត្តិអត្ថបទដែលទាញយក ឬបង្កើត
line 2: network call: it slows every Git operation and fails offline; prefer local checks and run network steps in CI¦បន្ទាត់ 2៖ ការហៅបណ្តាញ៖ វាធ្វើឱ្យ Git យឺត ហើយបរាជ័យពេល offline។ ពិនិត្យក្នុងម៉ាស៊ីន ហើយដំណើរការជំហានបណ្តាញក្នុង CI
line 3: rm -rf in a hook can delete the wrong directory if a variable is empty: hooks must not run destructive commands¦បន្ទាត់ 3៖ rm -rf ក្នុង hook អាចលុបថតខុសបើអថេរទទេ៖ hook មិនត្រូវដំណើរការពាក្យបញ្ជាបំផ្លាញ
Can block (non-zero exit possible): no; this hook can block¦អាចរារាំង (អាច exit មិនសូន្យ)៖ ទេ។ hook នេះអាចរារាំងបាន
Can block (non-zero exit possible): yes; this hook can block¦អាចរារាំង (អាច exit មិនសូន្យ)៖ បាទ/ចាស។ hook នេះអាចរារាំងបាន
Reads stdin: yes¦អាន stdin៖ បាទ/ចាស
Reads stdin: no¦អាន stdin៖ ទេ
Run from anywhere inside the repository (Windows PowerShell or PowerShell 7).¦ដំណើរការពីកន្លែងណាក៏បានក្នុង repository (Windows PowerShell ឬ PowerShell 7)។
Git for Windows runs hooks with its own sh; the executable bit comes from the index:¦Git for Windows ដំណើរការ hook ដោយ sh ផ្ទាល់ខ្លួន។ executable bit មកពី index៖
The hook is not executable¦hook មិនអាចប្រតិបត្តិបាន
Cause: The file has no executable bit, so Git skips it (or fails with Permission denied).¦មូលហេតុ៖ ឯកសារគ្មាន executable bit ដូច្នេះ Git រំលង (ឬបរាជ័យ Permission denied)។
CRLF line endings or a missing interpreter¦ចុងបន្ទាត់ CRLF ឬខ្វះ interpreter
Cause: The script was saved with Windows line endings, so the shebang names /bin/sh followed by a carriage return.¦មូលហេតុ៖ script រក្សាទុកដោយចុងបន្ទាត់ Windows ដូច្នេះ shebang មានឈ្មោះ /bin/sh បន្តដោយ carriage return។
`;
