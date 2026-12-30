/* Khmer for generated Git lines, part 2 (workflows, reviews, CI, platforms, install, troubleshooting). */
export const KH_DATA_2 = String.raw`
Every rewritten commit has a NEW id; the old ones stay in the reflog for a while (see the reflog tools). Only rewrite commits you have not shared, or push with --force-with-lease.¦commit ដែលសរសេរឡើងវិញមានលេខសម្គាល់ថ្មី។ commit ចាស់នៅក្នុង reflog មួយរយៈ (មើលឧបករណ៍ reflog)។ សរសេរឡើងវិញតែ commit ដែលមិនទាន់ចែករំលែក ឬ push ដោយ --force-with-lease។
A commit never stores a diff: it points at a whole tree. Identical file contents are stored once (same blob id). Real git gives the same ids for the same content, author and times.¦commit មិនដែលរក្សា diff ទេ៖ វាចង្អុលទៅ tree ទាំងមូល។ មាតិកាឯកសារដូចគ្នារក្សាតែម្តង (លេខ blob ដូចគ្នា)។ git ពិតផ្តល់លេខដូចគ្នាសម្រាប់មាតិកា អ្នកនិពន្ធ និងពេលវេលាដូចគ្នា។
Simulation only. Same starting point, four ways to integrate feature into main.¦ការក្លែងធ្វើប៉ុណ្ណោះ។ ចំណុចចាប់ផ្តើមដូចគ្នា បួនវិធីបញ្ចូល feature ទៅ main។
Merge keeps the true history; --no-ff always records a merge commit; squash makes one new commit and loses the branch shape; rebase gives a straight line but rewrites the feature commits (new ids).¦Merge រក្សាប្រវត្តិពិត។ --no-ff តែងកត់ត្រា merge commit។ squash បង្កើត commit ថ្មីមួយ ហើយបាត់រូបរាងសាខា។ rebase ផ្តល់បន្ទាត់ត្រង់ ប៉ុន្តែសរសេរ commit របស់ feature ឡើងវិញ (លេខថ្មី)។
Merge only downstream: main to pre-production to production, never the other way.¦បញ្ចូលតែចុះក្រោម៖ main ទៅ pre-production ទៅ production មិនបញ្ច្រាសឡើយ។
Keep changes small; hide unfinished work behind feature flags.¦រក្សាការផ្លាស់ប្តូរឱ្យតូច។ លាក់ការងារមិនទាន់ចប់ក្រោយ feature flag។
A broken trunk is fixed or reverted first, before any other work.¦trunk ដែលខូចត្រូវកែ ឬ revert ជាមុន មុនការងារផ្សេង។
Pre-merge CI must be fast (minutes).¦CI មុន merge ត្រូវលឿន (គិតជានាទី)។
One feature, one branch, one pull request.¦មុខងារមួយ សាខាមួយ pull request មួយ។
Contributors work in their own server-side fork and send pull requests to the upstream repository. Maintainers never give write access.¦អ្នកចូលរួមធ្វើការក្នុង fork ផ្ទាល់ខ្លួនលើម៉ាស៊ីនមេ ហើយផ្ញើ pull request ទៅ upstream។ អ្នកថែទាំមិនផ្តល់សិទ្ធិសរសេរទេ។
Development happens on main. Each release gets a long-lived release/x.y branch that receives only cherry-picked fixes.¦ការអភិវឌ្ឍកើតនៅ main។ ការចេញផ្សាយនីមួយៗមានសាខា release/x.y អាយុវែង ដែលទទួលតែការកែ cherry-pick។
Release branches never merge back into main.¦សាខា release មិនបញ្ចូលត្រឡប់ទៅ main ទេ។
Retire a release branch when the version is out of support.¦បញ្ឈប់សាខា release ពេលកំណែនោះអស់ការគាំទ្រ។
One branch per environment (dev, staging, production). A merge into an environment branch deploys to it.¦សាខាមួយក្នុងមួយបរិស្ថាន (dev, staging, production)។ ការ merge ចូលសាខាបរិស្ថាននឹងដាក់ឱ្យប្រើទៅវា។
Promote in one direction: dev, then staging, then production.¦លើកកម្ពស់ក្នុងទិសតែមួយ៖ dev បន្ទាប់ staging បន្ទាប់ production។
Never fix on an environment branch directly; fix upstream and promote.¦កុំកែផ្ទាល់លើសាខាបរិស្ថាន។ កែនៅខាងដើម រួចលើកកម្ពស់។
Every environment branch maps to exactly one deployment target.¦សាខាបរិស្ថាននីមួយៗត្រូវនឹងគោលដៅដាក់ឱ្យប្រើតែមួយ។
Avoid it when: Drift between environment branches causes surprises; prefer one build promoted through environments when you can.¦ចៀសវាងពេល៖ ភាពខុសគ្នារវាងសាខាបរិស្ថានបង្កការភ្ញាក់ផ្អើល។ ប្រសិនបើអាច ប្រើ build តែមួយលើកកម្ពស់តាមបរិស្ថាន។
Development, UAT and production¦អភិវឌ្ឍន៍ UAT និង production
UAT sign-off is recorded in the pull request.¦ការយល់ព្រម UAT ត្រូវកត់ត្រាក្នុង pull request។
Work happens on short-lived branches named type/short-description (feat/, fix/, docs/, chore/).¦ការងារធ្វើលើសាខាអាយុខ្លី ដាក់ឈ្មោះ type/short-description (feat/, fix/, docs/, chore/)។
All required CI checks must pass; a red default branch is fixed or reverted first.¦ការត្រួតពិនិត្យ CI ចាំបាច់ទាំងអស់ត្រូវជោគជ័យ។ សាខាលំនាំដើមពណ៌ក្រហមត្រូវកែ ឬ revert ជាមុន។
Resolve every review thread before merging.¦ដោះស្រាយខ្សែពិនិត្យទាំងអស់មុន merge។
Definition of done¦និយមន័យនៃការរួចរាល់
Tests added or updated, documentation updated, no new secrets, changelog entry when user-visible.¦បានបន្ថែម ឬកែ test កែឯកសារ គ្មានអាថ៌កំបាំងថ្មី មានធាតុ changelog ពេលអ្នកប្រើមើលឃើញ។
Pull request workflow (commands for you to review and run)¦លំហូរ pull request (ពាក្យបញ្ជាសម្រាប់អ្នកពិនិត្យ និងដំណើរការ)
Merge request workflow (commands for you to review and run)¦លំហូរ merge request (ពាក្យបញ្ជាសម្រាប់អ្នកពិនិត្យ និងដំណើរការ)
Write what changed and why, how it was tested and what to look at first.¦សរសេរថាបានប្តូរអ្វី ហេតុអ្វី សាកល្បងដូចម្តេច និងត្រូវមើលអ្វីមុន។
Review your own diff before asking others.¦ពិនិត្យ diff ខ្លួនឯងមុនសួរអ្នកដទៃ។
Review in this order: design and risk, correctness and tests, readability, style (leave style to linters).¦ពិនិត្យតាមលំដាប់៖ ការរចនា និងហានិភ័យ ភាពត្រឹមត្រូវ និង test ភាពងាយអាន រចនាប័ទ្ម (ទុករចនាប័ទ្មឱ្យ linter)។
Label comments: blocking: must change; suggestion: optional; question: needs an answer; nit: trivial, no need to reply.¦ដាក់ស្លាកមតិ៖ blocking៖ ត្រូវកែ។ suggestion៖ ស្រេចចិត្ត។ question៖ ត្រូវការចម្លើយ។ nit៖ តូចតាច មិនចាំបាច់ឆ្លើយ។
The author answers every thread; the thread opener resolves it.¦អ្នកនិពន្ធឆ្លើយគ្រប់ខ្សែ។ អ្នកបើកខ្សែជាអ្នកបិទ។
Approve only what you would be willing to maintain. Re-review after substantial changes.¦អនុម័តតែអ្វីដែលអ្នកស្ម័គ្រចិត្តថែទាំ។ ពិនិត្យម្តងទៀតបន្ទាប់ពីកែធំ។
Merge when approvals are in, checks are green and no blocking thread is open.¦Merge ពេលមានការអនុម័ត ការត្រួតពិនិត្យជោគជ័យ ហើយគ្មានខ្សែ blocking បើក។
A change that spans repositories gets one tracking issue linking every pull request.¦ការផ្លាស់ប្តូរឆ្លង repository មាន issue តាមដានមួយ ភ្ជាប់ pull request ទាំងអស់។
Each repository keeps its own CI; add a smoke test that checks the combined set.¦repository នីមួយៗរក្សា CI ផ្ទាល់។ បន្ថែម smoke test ពិនិត្យការរួមបញ្ចូល។
Protect the default branch of every repository the same way.¦ការពារសាខាលំនាំដើមរបស់ repository ទាំងអស់ដូចគ្នា។
What breaks:¦អ្វីដែលខូច៖
Migration path:¦ផ្លូវផ្លាស់ប្តូរ៖
What does this change do, and why?¦ការផ្លាស់ប្តូរនេះធ្វើអ្វី ហើយហេតុអ្វី?
Before / after, if the UI changed.¦មុន / ក្រោយ ប្រសិនបើ UI ផ្លាស់ប្តូរ។
None. (Describe the impact and the migration if there are any.)¦គ្មាន។ (បើមាន សូមពិពណ៌នាផលប៉ះពាល់ និង migration។)
What was broken, and what is the root cause?¦មានអ្វីខូច ហើយមូលហេតុដើមជាអ្វី?
Added a test that fails without the fix¦បានបន្ថែម test ដែលបរាជ័យបើគ្មានការកែ
Feature flag or safe default considered¦បានពិចារណា feature flag ឬលំនាំដើមសុវត្ថិភាព
Error and empty states handled¦បានដោះស្រាយស្ថានភាពកំហុស និងទទេ
No secrets, tokens or personal data in the diff¦គ្មានអាថ៌កំបាំង token ឬទិន្នន័យផ្ទាល់ខ្លួនក្នុង diff
Inputs validated; no new injection paths¦បានផ្ទៀងផ្ទាត់ input។ គ្មានផ្លូវ injection ថ្មី
New dependencies reviewed (license, maintenance)¦បានពិនិត្យ dependency ថ្មី (អាជ្ញាបណ្ណ ការថែទាំ)
A regression test fails without the fix¦regression test បរាជ័យបើគ្មានការកែ
Root cause is explained¦បានពន្យល់មូលហេតុដើម
Migration is reversible or backed up¦migration អាចត្រឡប់ក្រោយបាន ឬមានបម្រុងទុក
Migration runs on a copy of production data size¦migration ដំណើរការលើច្បាប់ចម្លងទំហំទិន្នន័យ production
Old and new code work during the rollout¦កូដចាស់ និងថ្មីដំណើរការក្នុងពេល rollout
Keyboard and screen reader checked¦បានពិនិត្យក្តារចុច និងកម្មវិធីអានអេក្រង់
Works on small screens and dark mode¦ដំណើរការលើអេក្រង់តូច និងរបៀបងងឹត
Reviewer checklist¦បញ្ជីពិនិត្យរបស់អ្នកពិនិត្យ
Input validated and output encoded?¦បានផ្ទៀងផ្ទាត់ input និង encode output ទេ?
Authorization checked on every new endpoint?¦បានពិនិត្យសិទ្ធិលើ endpoint ថ្មីទាំងអស់ទេ?
No secrets, no sensitive data in logs?¦គ្មានអាថ៌កំបាំង ឬទិន្នន័យរសើបក្នុង log ទេ?
By directory¦តាមថត
By kind¦តាមប្រភេទ
A size that reviewers can read carefully.¦ទំហំដែលអ្នកពិនិត្យអាចអានដោយយកចិត្តទុកដាក់។
The last matching pattern wins, so put general rules first and specific ones later.¦លំនាំត្រូវគ្នាចុងក្រោយឈ្នះ ដូច្នេះដាក់ច្បាប់ទូទៅមុន ច្បាប់ជាក់លាក់ក្រោយ។
Feature request¦សំណើមុខងារ
What problem does this solve? (required)¦វាដោះស្រាយបញ្ហាអ្វី? (ចាំបាច់)
What would you like to happen? (required)¦តើអ្នកចង់ឱ្យកើតអ្វី? (ចាំបាច់)
Alternatives you considered¦ជម្រើសផ្សេងដែលអ្នកបានពិចារណា
Install the dependencies described in the README.¦ដំឡើង dependency ដែលពិពណ៌នាក្នុង README។
Make small, focused commits.¦ធ្វើ commit តូច និងផ្តោតចំគោលដៅ។
Keep the branch up to date and answer review comments.¦រក្សាសាខាឱ្យទាន់សម័យ ហើយឆ្លើយមតិពិនិត្យ។
An approval rule¦ច្បាប់អនុម័ត
CODEOWNERS (GitLab section syntax, add to .gitlab/CODEOWNERS)¦CODEOWNERS (វាក្យសម្ព័ន្ធផ្នែក GitLab បន្ថែមទៅ .gitlab/CODEOWNERS)
Also run: sh -n hook   (or bash -n hook), and shellcheck hook when installed.¦ដំណើរការបន្ថែម៖ sh -n hook   (ឬ bash -n hook) និង shellcheck hook បើបានដំឡើង។
Other tools: none¦ឧបករណ៍ផ្សេង៖ គ្មាន
To deploy or notify, call your own script here after you reviewed what it does.¦ដើម្បីដាក់ឱ្យប្រើ ឬជូនដំណឹង ហៅ script របស់អ្នកនៅទីនេះ បន្ទាប់ពីពិនិត្យអ្វីដែលវាធ្វើ។
Any platform (also Windows): record the executable bit in the index so every clone gets it¦គ្រប់ប្រព័ន្ធ (Windows ដែរ)៖ កត់ត្រា executable bit ក្នុង index ដើម្បីឱ្យ clone ទាំងអស់ទទួលបាន
Keep LF line endings (a CRLF shebang fails). Add to .gitattributes:¦រក្សាចុងបន្ទាត់ LF (shebang CRLF បរាជ័យ)។ បន្ថែមទៅ .gitattributes៖
CI guard: fail when a hook is not executable in the index¦ការការពារ CI៖ បរាជ័យពេល hook មិនមាន executable ក្នុង index
Files that are already committed stay normal blobs. To move them into LFS without rewriting history:¦ឯកសារដែលបាន commit រួចនៅជា blob ធម្មតា។ ដើម្បីផ្លាស់ទៅ LFS ដោយមិនសរសេរប្រវត្តិឡើងវិញ៖
(to also convert old history, use the migration tools: that rewrites commits)¦(ដើម្បីបំប្លែងប្រវត្តិចាស់ដែរ ប្រើឧបករណ៍ migration៖ វាសរសេរ commit ឡើងវិញ)
Existing pointer files become normal files again, in a new commit (history is not rewritten):¦ឯកសារទ្រនិចដែលមានត្រឡប់ជាឯកសារធម្មតាវិញ ក្នុង commit ថ្មី (ប្រវត្តិមិនត្រូវបានសរសេរឡើងវិញ)៖
The old versions stay in LFS storage and in history. Removing them from history needs git lfs migrate export, which rewrites commits.¦កំណែចាស់នៅក្នុងឃ្លាំង LFS និងប្រវត្តិ។ ការលុបចេញពីប្រវត្តិត្រូវការ git lfs migrate export ដែលសរសេរ commit ឡើងវិញ។
A normal git push uploads LFS objects too (pre-push hook); this is for uploading without pushing commits.¦git push ធម្មតាផ្ទុក object LFS ឡើងដែរ (pre-push hook)។ នេះសម្រាប់ផ្ទុកឡើងដោយមិន push commit។
What is lost: local copies of old LFS objects that are not needed by recent commits (the default keeps the current checkout, unpushed commits and recent refs)¦អ្វីដែលបាត់៖ ច្បាប់ចម្លងក្នុងម៉ាស៊ីននៃ object LFS ចាស់ដែល commit ថ្មីៗមិនត្រូវការ (លំនាំដើមរក្សា checkout បច្ចុប្បន្ន commit មិនទាន់ push និង ref ថ្មីៗ)
Looks like a valid pointer file.¦មើលទៅជាឯកសារទ្រនិចត្រឹមត្រូវ។
Only new commits benefit. Files already in history stay there until you migrate (that rewrites commits).¦មានតែ commit ថ្មីទទួលផល។ ឯកសារក្នុងប្រវត្តិនៅដដែលរហូតដល់អ្នក migrate (វាសរសេរ commit ឡើងវិញ)។
To reduce it: track only files that cannot be diffed, delete old branches, and prune (server side cleanup depends on your host).¦ដើម្បីកាត់បន្ថយ៖ តាមដានតែឯកសារដែល diff មិនបាន លុបសាខាចាស់ ហើយ prune (ការសម្អាតលើម៉ាស៊ីនមេអាស្រ័យលើ host)។
Ways to lower it¦វិធីកាត់បន្ថយ
Audit (read-only)¦សវនកម្ម (សម្រាប់តែអាន)
Backup (read-only on the repository)¦បម្រុងទុក (អានតែ repository)
Risks: LFS needs server support and quota, CI must run git lfs install and pull, and forks need LFS enabled.¦ហានិភ័យ៖ LFS ត្រូវការការគាំទ្រ និង quota ពីម៉ាស៊ីនមេ CI ត្រូវដំណើរការ git lfs install និង pull ហើយ fork ត្រូវបើក LFS។
Cause: The object was never pushed, is in another remote or fork, or you lack access.¦មូលហេតុ៖ object មិនដែលបាន push នៅក្នុង remote ឬ fork ផ្សេង ឬអ្នកគ្មានសិទ្ធិ។
The commit records the exact commit of the submodule. Collaborators then run:¦commit កត់ត្រា commit ច្បាស់លាស់របស់ submodule។ អ្នករួមការងារដំណើរការ៖
What is lost: uncommitted and unpushed work inside the submodule, and the local clone under .git/modules¦អ្វីដែលបាត់៖ ការងារមិនទាន់ commit ឬ push ក្នុង submodule និង clone ក្នុងម៉ាស៊ីននៅ .git/modules
(this repository)¦(repository នេះ)
Work on a branch and make a backup¦ធ្វើការលើសាខា ហើយបម្រុងទុក
Record what is used now¦កត់ត្រាអ្វីដែលកំពុងប្រើ
Add the replacement¦បន្ថែមការជំនួស
Tell the team¦ប្រាប់ក្រុម
No rewrite of shared history is involved in either direction.¦គ្មានការសរសេរប្រវត្តិរួមឡើងវិញក្នុងទិសណាទេ។
What is lost: the administrative records in .git/worktrees (their branches and commits are kept)¦អ្វីដែលបាត់៖ កំណត់ត្រាគ្រប់គ្រងក្នុង .git/worktrees (សាខា និង commit ត្រូវបានរក្សា)
Rotate first (if the file held real secrets)¦ប្តូរអាថ៌កំបាំងជាមុន (ប្រសិនបើឯកសារមានអាថ៌កំបាំងពិត)
Stop tracking the file but keep your local copy¦ឈប់តាមដានឯកសារ តែរក្សាច្បាប់ចម្លងក្នុងម៉ាស៊ីន
Ignore it so it is not added again¦មិនអើពើវា ដើម្បីកុំឱ្យបន្ថែមម្តងទៀត
Provide a template without secrets¦ផ្តល់គំរូដែលគ្មានអាថ៌កំបាំង
Rotate (revoke and replace) the secret, update the places that use it, and check the provider's access log for use you do not recognize.¦ប្តូរអាថ៌កំបាំង (ដកហូត និងជំនួស) កែកន្លែងដែលប្រើវា ហើយពិនិត្យ access log របស់អ្នកផ្តល់សេវា រកការប្រើដែលអ្នកមិនស្គាល់។
Inventory (read-only)¦សារពើភ័ណ្ឌ (សម្រាប់តែអាន)
Rewrite in a fresh clone with git filter-repo (use the filter-repo command generator; it has a preview, a backup and a confirm gate)¦សរសេរឡើងវិញក្នុង clone ថ្មីដោយ git filter-repo (ប្រើឧបករណ៍បង្កើតពាក្យបញ្ជា filter-repo៖ មានការមើលមុន បម្រុងទុក និងការបញ្ជាក់)
Alternative for a short list of files: BFG Repo-Cleaner. It has the same consequences (rewritten history, force push).¦ជម្រើសសម្រាប់ឯកសារតិច៖ BFG Repo-Cleaner។ ផលវិបាកដូចគ្នា (ប្រវត្តិសរសេរឡើងវិញ force push)។
Credential rotation checklist¦បញ្ជីពិនិត្យការប្តូរ credential
Store the new secret in a secret manager or the CI secret store, never in the repository¦រក្សាអាថ៌កំបាំងថ្មីក្នុងកម្មវិធីគ្រប់គ្រងអាថ៌កំបាំង ឬឃ្លាំងរបស់ CI មិនក្នុង repository
Update every consumer (services, CI, scheduled jobs, teammates) and redeploy¦កែអ្នកប្រើទាំងអស់ (សេវា CI ការងារតាមកាលវិភាគ សមាជិកក្រុម) ហើយ redeploy
Confirm the old secret no longer works¦បញ្ជាក់ថាអាថ៌កំបាំងចាស់លែងដំណើរការ
Write down what happened, when, and what was checked¦កត់ត្រាអ្វីដែលកើត ពេលណា និងអ្វីដែលបានពិនិត្យ
Add a scan to pre-commit or CI so it cannot happen silently again¦បន្ថែម scan ក្នុង pre-commit ឬ CI ដើម្បីកុំឱ្យកើតឡើងស្ងាត់ៗម្តងទៀត
What is lost: the old commit ids, all signatures, and the link to open pull requests; every clone made before the rewrite becomes incompatible¦អ្វីដែលបាត់៖ លេខ commit ចាស់ ហត្ថលេខាទាំងអស់ និងតំណទៅ pull request បើក។ clone មុនការសរសេរឡើងវិញមិនត្រូវគ្នាទៀតទេ
Needs Git 2.34 or newer and OpenSSH 8.0 or newer¦ត្រូវការ Git 2.34 ឬថ្មីជាង និង OpenSSH 8.0 ឬថ្មីជាង
CI check (bash; fails when a commit in the range is not signed)¦ការត្រួតពិនិត្យ CI (bash៖ បរាជ័យពេល commit ក្នុងចន្លោះមិនបានចុះហត្ថលេខា)
Rulesets and organization rules are separate from this API: check them as well.¦Ruleset និងច្បាប់អង្គការដាច់ពី API នេះ៖ សូមពិនិត្យផងដែរ។
Repository access review¦ការពិនិត្យសិទ្ធិចូលប្រើ repository
Prefer groups or teams over single users¦ប្រើក្រុមជាជាងអ្នកប្រើម្នាក់ៗ
Personal tokens: use fine-grained tokens with an expiry; no tokens in CI variables that are not needed¦token ផ្ទាល់ខ្លួន៖ ប្រើ token ម៉ត់ចត់មានថ្ងៃផុតកំណត់។ គ្មាន token មិនចាំបាច់ក្នុងអថេរ CI
Two-factor authentication required for everyone¦តម្រូវការផ្ទៀងផ្ទាត់ពីរកត្តាសម្រាប់គ្រប់គ្នា
Branch and tag rules: pull requests, reviews, no force push (see the branch protection analyzer)¦ច្បាប់សាខា និង tag៖ pull request ការពិនិត្យ គ្មាន force push (មើលឧបករណ៍វិភាគការការពារសាខា)
Secret scanning and push protection enabled¦បានបើក secret scanning និង push protection
Outside collaborators and forks: who can see private code¦អ្នករួមការងារខាងក្រៅ និង fork៖ នរណាអាចមើលកូដឯកជន
Write down the date and who reviewed; repeat every quarter¦កត់ថ្ងៃ និងអ្នកពិនិត្យ។ ធ្វើម្តងទៀតរៀងរាល់ត្រីមាស
By rule¦តាមច្បាប់
By file¦តាមឯកសារ
By detector¦តាមឧបករណ៍រក
If a secret leaks¦ប្រសិនបើអាថ៌កំបាំងលេចធ្លាយ
Rotate (revoke and replace) the leaked secret first¦ប្តូរ (ដកហូត និងជំនួស) អាថ៌កំបាំងដែលលេចធ្លាយជាមុន
Check the provider logs for use you do not recognize¦ពិនិត្យ log អ្នកផ្តល់សេវា រកការប្រើដែលមិនស្គាល់
Remove the file from the tree and add it to .gitignore¦ដកឯកសារចេញពី tree ហើយបន្ថែមទៅ .gitignore
Plan the history rewrite: backup, filter-repo, verify, force push with lease, re-clone¦រៀបផែនការសរសេរប្រវត្តិឡើងវិញ៖ បម្រុងទុក filter-repo ផ្ទៀងផ្ទាត់ force push with lease ហើយ clone ឡើងវិញ
Ask the host to purge cached views and pull request refs; check forks¦ស្នើ host សម្អាត cache និង ref របស់ pull request។ ពិនិត្យ fork
Write down what happened and add a control that would have caught it¦កត់ត្រាអ្វីដែលកើត ហើយបន្ថែមការត្រួតពិនិត្យដែលអាចចាប់បាន
Manual test (steps):¦ការសាកល្បងដោយដៃ (ជំហាន)៖
The title follows the commit convention¦ចំណងជើងគោរពតាមអនុសញ្ញា commit
Documentation is updated¦ឯកសារបានធ្វើបច្ចុប្បន្នភាព
No breaking change, or it is described above¦គ្មាន breaking change ឬបានពិពណ៌នាខាងលើ
Pages sites are public on the internet even for private repositories on some plans: check before you publish.¦គេហទំព័រ Pages បើកសាធារណៈលើអ៊ីនធឺណិត ទោះ repository ឯកជនក្នុងគម្រោងខ្លះ៖ ពិនិត្យមុនបោះពុម្ព។
Open an issue first for large changes. Pull requests should follow the template and pass CI. See CONTRIBUTING.md and SECURITY.md (report vulnerabilities privately).¦សម្រាប់ការផ្លាស់ប្តូរធំ បើក issue ជាមុន។ pull request ត្រូវគោរពគំរូ និងជោគជ័យ CI។ មើល CONTRIBUTING.md និង SECURITY.md (រាយការណ៍ចំណុចខ្សោយជាឯកជន)។
Set (gh asks for the value; nothing is stored in shell history)¦កំណត់ (gh សួរតម្លៃ។ គ្មានអ្វីរក្សាក្នុងប្រវត្តិ shell)
A cache can be written by any workflow run on that ref, including pull requests from the same repository: never cache secrets or build outputs you deploy.¦workflow run ណាក៏អាចសរសេរ cache លើ ref នោះ រួមទាំង pull request ពី repository ដដែល៖ កុំ cache អាថ៌កំបាំង ឬលទ្ធផល build ដែលអ្នកដាក់ឱ្យប្រើ។
Caches not used for 7 days are removed; the repository limit is 10 GB.¦cache មិនប្រើ ៧ ថ្ងៃត្រូវបានលុប។ កម្រិត repository គឺ 10 GB។
Artifacts are visible to everyone who can read the repository and may contain files from the workspace: exclude .env, keys and .git.¦អ្នកអាន repository ទាំងអស់មើល artifact បាន ហើយវាអាចមានឯកសារពី workspace៖ ដក .env សោ និង .git ចេញ។
Full path:  acme/web¦ផ្លូវពេញ៖  acme/web
Install and sign in once: glab auth login   (stores the token in your OS credential store; do not paste tokens into commands)¦ដំឡើង ហើយចូលម្តង៖ glab auth login   (រក្សា token ក្នុងឃ្លាំងប្រព័ន្ធ។ កុំបិទភ្ជាប់ token ក្នុងពាក្យបញ្ជា)
Stages run in order; jobs of one stage run in parallel. Use needs: for a DAG. .pre runs before the first stage, .post after the last.¦stage ដំណើរការតាមលំដាប់។ job ក្នុង stage ដំណើរការស្របគ្នា។ ប្រើ needs: សម្រាប់ DAG។ .pre ដំណើរការមុន stage ទីមួយ .post ក្រោយចុងក្រោយ។
A push to a branch with an open merge request runs the merge request pipeline only.¦push ទៅសាខាមាន merge request បើក ដំណើរការតែ pipeline របស់ merge request។
Non-secret values only. Secrets belong in masked/protected CI/CD variables or an external secrets manager.¦សម្រាប់តែតម្លៃមិនសម្ងាត់។ អាថ៌កំបាំងត្រូវនៅក្នុងអថេរ CI/CD ដែលបិទបាំង/ការពារ ឬកម្មវិធីគ្រប់គ្រងអាថ៌កំបាំងខាងក្រៅ។
The cache is best effort and not guaranteed; use artifacts for files that later jobs must have.¦cache មិនធានាទេ។ ប្រើ artifact សម្រាប់ឯកសារដែល job ក្រោយត្រូវមាន។
Job that runs only for schedules (add to .gitlab-ci.yml)¦job ដែលដំណើរការតែតាមកាលវិភាគ (បន្ថែមទៅ .gitlab-ci.yml)
GitLab runs schedules at the cron time in the chosen time zone, with a delay depending on runner load. The owner of the schedule must have permission to run the pipeline.¦GitLab ដំណើរការកាលវិភាគតាមម៉ោង cron ក្នុងតំបន់ម៉ោងដែលជ្រើស ដោយអាចយឺតតាមបន្ទុក runner។ ម្ចាស់កាលវិភាគត្រូវមានសិទ្ធិដំណើរការ pipeline។
The downstream project must allow the triggering user to run pipelines. Forwarding variables sends them to another project: do it only for trusted projects.¦គម្រោង downstream ត្រូវអនុញ្ញាតអ្នក trigger ដំណើរការ pipeline។ ការបញ្ជូនអថេរផ្ញើវាទៅគម្រោងផ្សេង៖ ធ្វើតែជាមួយគម្រោងទុកចិត្ត។
The older registration token flow is deprecated. Put the token in the environment, not in this command:¦វិធី registration token ចាស់ត្រូវបានបោះបង់។ ដាក់ token ក្នុង environment មិនមែនក្នុងពាក្យបញ្ជានេះ៖
Use it only for trusted code, keep the machine dedicated, and mark the runner protected/locked to its projects.¦ប្រើតែសម្រាប់កូដទុកចិត្ត ទុកម៉ាស៊ីនដាច់ដោយឡែក ហើយសម្គាល់ runner ជា protected/locked ចំពោះគម្រោងរបស់វា។
Do not add gitlab-runner to the docker or sudo group.¦កុំបន្ថែម gitlab-runner ទៅក្រុម docker ឬ sudo។
What does this change do?¦ការផ្លាស់ប្តូរនេះធ្វើអ្វី?
Approval rules need GitLab Premium or Ultimate (Free has only CODEOWNERS and 'approvals required' on Premium).¦ច្បាប់អនុម័តត្រូវការ GitLab Premium ឬ Ultimate (Free មានតែ CODEOWNERS ហើយ 'approvals required' មាននៅ Premium)។
CODEOWNERS (GitLab): the last matching pattern in a section wins; each section is evaluated separately.¦CODEOWNERS (GitLab)៖ លំនាំត្រូវគ្នាចុងក្រោយក្នុងផ្នែកឈ្នះ។ ផ្នែកនីមួយៗវាយតម្លៃដាច់ដោយឡែក។
TLS verification stays enabled. The receiver must verify the token and respond quickly (GitLab times out after 10 seconds).¦ការផ្ទៀងផ្ទាត់ TLS នៅបើក។ អ្នកទទួលត្រូវផ្ទៀងផ្ទាត់ token ហើយឆ្លើយឆាប់ (GitLab អស់ពេលក្រោយ 10 វិនាទី)។
Read-only checks before the copy¦ការពិនិត្យសម្រាប់តែអានមុនចម្លង
What is lost: everything already in the target project that is not in the source¦អ្វីដែលបាត់៖ អ្វីៗក្នុងគម្រោងគោលដៅដែលមិនមានក្នុងប្រភព
GitLab backup (writes to the configured backup path, default /var/opt/gitlab/backups). Restores need the SAME GitLab version.¦ការបម្រុងទុក GitLab (សរសេរទៅផ្លូវបម្រុងទុកដែលកំណត់ លំនាំដើម /var/opt/gitlab/backups)។ ការស្តារត្រូវការកំណែ GitLab ដូចគ្នា។
Always back up gitlab-secrets.json and gitlab.rb (/etc/gitlab): without gitlab-secrets.json encrypted data (CI variables, 2FA) cannot be restored.¦បម្រុងទុក gitlab-secrets.json និង gitlab.rb (/etc/gitlab) ជានិច្ច៖ បើគ្មាន gitlab-secrets.json ទិន្នន័យអ៊ិនគ្រីប (អថេរ CI, 2FA) ស្តារមិនបានទេ។
Copy the archive off the machine and test a restore on a spare server.¦ចម្លង archive ចេញពីម៉ាស៊ីន ហើយសាកល្បងស្តារលើម៉ាស៊ីនបម្រុង។
What is lost: all data created after the backup was made¦អ្វីដែលបាត់៖ ទិន្នន័យទាំងអស់ដែលបង្កើតក្រោយការបម្រុងទុក
Repository or workspace access token with the repository:admin scope.¦token ចូលប្រើ repository ឬ workspace ដែលមាន scope repository:admin។
CI (Bitbucket Pipelines): save as bitbucket-pipelines.yml¦CI (Bitbucket Pipelines)៖ រក្សាទុកជា bitbucket-pipelines.yml
Tests pass¦test ជោគជ័យ
Feature flag added¦បានបន្ថែម feature flag
Sign in once: az login   (and: az extension add --name azure-devops)¦ចូលម្តង៖ az login   (និង៖ az extension add --name azure-devops)
Remote to add locally:¦remote ដែលត្រូវបន្ថែមក្នុងម៉ាស៊ីន៖
CI (Azure Pipelines): save as azure-pipelines.yml¦CI (Azure Pipelines)៖ រក្សាទុកជា azure-pipelines.yml
Gitea API token with repository write scope; the same API shape works on Gitea and Forgejo.¦Gitea API token មាន scope សរសេរ repository។ API ទម្រង់ដូចគ្នាប្រើបានលើ Gitea និង Forgejo។
CI (Gitea Actions): save as .gitea/workflows/ci.yml¦CI (Gitea Actions)៖ រក្សាទុកជា .gitea/workflows/ci.yml
Forgejo API token with repository write scope; the same API shape works on Gitea and Forgejo.¦Forgejo API token មាន scope សរសេរ repository។ API ទម្រង់ដូចគ្នាប្រើបានលើ Gitea និង Forgejo។
CI (Forgejo Actions): save as .forgejo/workflows/ci.yml¦CI (Forgejo Actions)៖ រក្សាទុកជា .forgejo/workflows/ci.yml
One-time setup (Gerrit uses a commit-msg hook that adds a Change-Id footer)¦ការរៀបចំម្តងគត់ (Gerrit ប្រើ commit-msg hook ដែលបន្ថែម footer Change-Id)
Address review comments: amend the SAME commit (keep the Change-Id line) and push again¦ដោះស្រាយមតិពិនិត្យ៖ amend commit ដដែល (រក្សាបន្ទាត់ Change-Id) ហើយ push ម្តងទៀត
Terms: Gerrit calls a pull request a 'change'; each push to a change is a 'patch set'; votes are Code-Review and Verified labels; submit merges according to the project's submit type.¦ពាក្យ៖ Gerrit ហៅ pull request ថា 'change'។ push នីមួយៗជា 'patch set'។ ការបោះឆ្នោតគឺស្លាក Code-Review និង Verified។ submit បញ្ចូលតាម submit type របស់គម្រោង។
Project ACL fragment (refs/meta/config, project.config) giving reviewers the Code-Review label:¦បំណែក ACL គម្រោង (refs/meta/config, project.config) ផ្តល់ស្លាក Code-Review ដល់អ្នកពិនិត្យ៖
Mirror clone (all branches and tags)¦Mirror clone (សាខា និង tag ទាំងអស់)
What is lost: anything in the target that is not in the source¦អ្វីដែលបាត់៖ អ្វីក្នុងគោលដៅដែលមិនមានក្នុងប្រភព
What does NOT move with the Git data (recreate or use the platform importer):¦អ្វីដែលមិនផ្លាស់ជាមួយទិន្នន័យ Git (បង្កើតឡើងវិញ ឬប្រើ importer)៖
Pull/merge requests, review comments and approvals (importers keep some; terms differ: PR vs MR vs change)¦pull/merge request មតិពិនិត្យ និងការអនុម័ត (importer រក្សាខ្លះ។ ពាក្យខុសគ្នា៖ PR, MR, change)
Issues, wikis, releases and release assets, packages, container images¦issue wiki release និង asset, package, container image
CI configuration: a different language per platform (convert with the pipeline generators of this family)¦ការកំណត់ CI៖ ភាសាខុសគ្នាតាមប្រព័ន្ធ (បំប្លែងដោយឧបករណ៍បង្កើត pipeline ក្នុងក្រុមនេះ)
Branch protection, CODEOWNERS semantics, webhooks, deploy keys, secrets and CI variables (never exported by design)¦ការការពារសាខា អត្ថន័យ CODEOWNERS, webhook, deploy key, អាថ៌កំបាំង និងអថេរ CI (មិនដែលនាំចេញតាមការរចនា)
Users and permissions: map accounts first so authorship links to real users (.mailmap if emails differ)¦អ្នកប្រើ និងសិទ្ធិ៖ ផ្គូផ្គងគណនីជាមុន ដើម្បីភ្ជាប់អ្នកនិពន្ធទៅអ្នកប្រើពិត (.mailmap បើ email ខុសគ្នា)
Protect the tag pattern (GitLab: protected tags, GitHub: tag rulesets) so that only maintainers can create release tags.¦ការពារលំនាំ tag (GitLab៖ protected tags, GitHub៖ tag rulesets) ដើម្បីឱ្យតែអ្នកថែទាំបង្កើត release tag បាន។
Production deploy is manual: it waits for a person to start it (GitLab: manual job, Azure/GitHub: required reviewers on the environment).¦ការដាក់ production ដោយដៃ៖ រង់ចាំមនុស្សចាប់ផ្តើម (GitLab៖ manual job, Azure/GitHub៖ អ្នកពិនិត្យចាំបាច់លើ environment)។
StrictHostKeyChecking stays on: the pipeline refuses to connect to a host whose key does not match the pinned one.¦StrictHostKeyChecking នៅបើក៖ pipeline បដិសេធភ្ជាប់ទៅ host ដែលសោមិនត្រូវនឹងសោដែលខ្ទាស់។
Jenkins CI (Jenkins declarative pipeline): save as Jenkinsfile¦Jenkins CI (declarative pipeline)៖ រក្សាទុកជា Jenkinsfile
Jenkinsfile (Jenkins declarative pipeline): save as Jenkinsfile¦Jenkinsfile (declarative pipeline)៖ រក្សាទុកជា Jenkinsfile
Full history is requested (shallow clones give wrong blame and new-code detection).¦ស្នើប្រវត្តិពេញ (shallow clone ផ្តល់ blame និងការរកកូដថ្មីខុស)។
Gitleaks runs with --redact so a found secret is never printed in the log. If one is found: rotate it first, then remove it from history.¦Gitleaks ដំណើរការដោយ --redact ដូច្នេះអាថ៌កំបាំងមិនបោះពុម្ពក្នុង log។ បើរកឃើញ៖ ប្តូរជាមុន រួចលុបពីប្រវត្តិ។
The release job is the only job with write permission. Protect the tag pattern so only maintainers can trigger it.¦job release ជា job តែមួយមានសិទ្ធិសរសេរ។ ការពារលំនាំ tag ដើម្បីឱ្យតែអ្នកថែទាំ trigger បាន។
Run it manually with the version to restore. The version is validated before it reaches the shell. A rollback of code does not undo database migrations: check that the previous version works with the current schema.¦ដំណើរការដោយដៃជាមួយកំណែដែលចង់ស្តារ។ កំណែត្រូវផ្ទៀងផ្ទាត់មុនដល់ shell។ ការ rollback កូដមិនត្រឡប់ database migration ទេ៖ ពិនិត្យថាកំណែមុនដំណើរការជាមួយ schema បច្ចុប្បន្ន។
The cluster pulls the change (Argo CD or Flux). CI never needs cluster credentials.¦cluster ទាញការផ្លាស់ប្តូរ (Argo CD ឬ Flux)។ CI មិនត្រូវការ credential របស់ cluster ទេ។
Argo CD Application: apply with: kubectl apply -f application.yaml  (review first; prune deletes resources removed from Git)¦Argo CD Application៖ អនុវត្តដោយ៖ kubectl apply -f application.yaml  (ពិនិត្យមុន។ prune លុប resource ដែលដកចេញពី Git)
Flux manifests: commit them to the repository Flux watches (review first; prune deletes resources removed from Git)¦Flux manifest៖ commit ទៅ repository ដែល Flux តាមដាន (ពិនិត្យមុន។ prune លុប resource ដែលដកចេញពី Git)
Bootstrap (run once, from a machine with cluster access; authentication is handled by flux, no token is written here)¦Bootstrap (ដំណើរការម្តង ពីម៉ាស៊ីនមានសិទ្ធិចូល cluster។ flux គ្រប់គ្រង authentication មិនសរសេរ token នៅទីនេះ)
Source and triggers¦ប្រភព និង trigger
Pipeline file is reviewed like code (CODEOWNERS on the pipeline directory)¦ឯកសារ pipeline ត្រូវពិនិត្យដូចកូដ (CODEOWNERS លើថត pipeline)
Triggers are limited to the branches and tags you intend; pull requests from forks get no secrets¦trigger កំណត់តែសាខា និង tag ដែលចង់បាន។ pull request ពី fork មិនទទួលអាថ៌កំបាំង
Branch protection: required status checks, no force push to the default branch¦ការការពារសាខា៖ តម្រូវ status check គ្មាន force push ទៅសាខាលំនាំដើម
Build and test¦Build និងសាកល្បង
Dependencies are installed from a lock file (npm ci, pip with hashes, mvn with a wrapper)¦dependency ដំឡើងពី lock file (npm ci, pip ជាមួយ hash, mvn ជាមួយ wrapper)
Tests, lint and a build run on every pull request; failures block merging¦test, lint និង build ដំណើរការលើគ្រប់ pull request។ បរាជ័យរារាំង merge
Caches are keyed on the lock file; artifacts have an expiry¦cache ប្រើសោតាម lock file។ artifact មានថ្ងៃផុតកំណត់
Third-party actions/images/plugins are pinned (commit SHA or digest) and updated by a bot¦action/image/plugin ភាគីទីបីត្រូវខ្ទាស់ (commit SHA ឬ digest) ហើយ bot ធ្វើបច្ចុប្បន្នភាព
Secrets and permissions¦អាថ៌កំបាំង និងសិទ្ធិ
The pipeline token has least privilege (read-only by default, write only in the job that needs it)¦token របស់ pipeline មានសិទ្ធិតិចបំផុត (លំនាំដើមអានតែប៉ុណ្ណោះ សរសេរតែក្នុង job ដែលត្រូវការ)
A secret scanner runs on pushes (Gitleaks/TruffleHog) and secret leaks have a rotation procedure¦secret scanner ដំណើរការលើ push (Gitleaks/TruffleHog) ហើយការលេចធ្លាយមាននីតិវិធីប្តូរ
Failed pipelines notify the owning team; runner logs do not keep secrets¦pipeline បរាជ័យជូនដំណឹងក្រុមម្ចាស់។ log របស់ runner មិនរក្សាអាថ៌កំបាំង
Runner/agent images are updated regularly; self-hosted runners are not shared across trust levels¦image របស់ runner/agent ធ្វើបច្ចុប្បន្នភាពទៀងទាត់។ runner ផ្ទាល់ខ្លួនមិនចែករំលែកឆ្លងកម្រិតទុកចិត្ត
Needs Git 2.31 or newer (check: git --version)¦ត្រូវការ Git 2.31 ឬថ្មីជាង (ពិនិត្យ៖ git --version)
Stop and unregister later: git maintenance unregister  (and git maintenance stop to remove the scheduler entries)¦ឈប់ និងដកការចុះឈ្មោះពេលក្រោយ៖ git maintenance unregister  (និង git maintenance stop ដើម្បីលុបធាតុកាលវិភាគ)
What is lost: loose objects that no ref, reflog or index entry reaches (abandoned commits, old amend/rebase results)¦អ្វីដែលបាត់៖ loose object ដែលគ្មាន ref, reflog ឬ index ទៅដល់ (commit ដែលបោះបង់ លទ្ធផល amend/rebase ចាស់)
Untracked entries: 4¦ធាតុមិនតាមដាន៖ 4
What is lost: the files listed above (they are in no commit)¦អ្វីដែលបាត់៖ ឯកសាររាយខាងលើ (មិនមាននៅក្នុង commit ណា)
KEEP (local settings or secrets that are not in Git and cannot be recreated from it):¦រក្សាទុក (ការកំណត់ ឬអាថ៌កំបាំងក្នុងម៉ាស៊ីនដែលមិនមានក្នុង Git ហើយបង្កើតពី Git មិនបាន)៖
What is lost: the build output/dependencies above (reinstall or rebuild) and anything else that matches .gitignore¦អ្វីដែលបាត់៖ លទ្ធផល build/dependency ខាងលើ (ដំឡើង ឬ build ឡើងវិញ) និងអ្វីផ្សេងដែលត្រូវនឹង .gitignore
What is lost: commits that exist only on these branches (merged ones stay in history)¦អ្វីដែលបាត់៖ commit ដែលមានតែលើសាខាទាំងនេះ (commit ដែលបាន merge នៅក្នុងប្រវត្តិ)
(delete the backup tags later)¦(លុប tag បម្រុងទុកពេលក្រោយ)
What is lost: nothing if the backup is kept, but all clones, open pull requests and tags that point to old commits become invalid; everyone must re-clone¦អ្វីដែលបាត់៖ គ្មានទេបើរក្សាការបម្រុងទុក ប៉ុន្តែ clone, pull request បើក និង tag ដែលចង្អុល commit ចាស់ទាំងអស់លែងត្រឹមត្រូវ។ គ្រប់គ្នាត្រូវ clone ឡើងវិញ
What is lost: the tag names (commits stay while a branch reaches them; tags that were the only reference to a commit make it unreachable)¦អ្វីដែលបាត់៖ ឈ្មោះ tag (commit នៅដដែលបើសាខាទៅដល់។ tag ដែលជា ref តែមួយធ្វើឱ្យ commit ទៅមិនដល់)
What is lost: uncommitted and untracked files inside the removed worktree directories (commits and branches are not removed)¦អ្វីដែលបាត់៖ ឯកសារមិនទាន់ commit ឬមិនតាមដានក្នុងថត worktree ដែលលុប (commit និងសាខាមិនត្រូវលុប)
Advice (safest first; steps 4 and above change workflows or history):¦ដំបូន្មាន (សុវត្ថិភាពបំផុតមុន។ ជំហាន ៤ ឡើងទៅប្តូរលំហូរការងារ ឬប្រវត្តិ)៖
(safe) git gc          packs loose objects and drops garbage; keeps everything reachable¦(សុវត្ថិភាព) git gc          វេចខ្ចប់ loose object ហើយបោះសំរាម។ រក្សាអ្វីដែលទៅដល់ទាំងអស់
(hosting) very large repositories: split by component, or use a monorepo tool with a partial clone and fsmonitor¦(hosting) repository ធំខ្លាំង៖ បំបែកតាមសមាសភាគ ឬប្រើឧបករណ៍ monorepo ជាមួយ partial clone និង fsmonitor
Try, one at a time, and time it before and after (time git status):¦សាកម្តងមួយ ហើយវាស់ពេលមុន និងក្រោយ (time git status)៖
Also check: antivirus scanning the .git folder (add an exclusion), a network drive (move the repository to local disk), and a huge .gitignore-less build folder.¦ពិនិត្យផងដែរ៖ antivirus ស្កេនថត .git (បន្ថែមការលើកលែង) network drive (ផ្លាស់ repository មកថាសក្នុងម៉ាស៊ីន) និងថត build ធំដែលគ្មានក្នុង .gitignore។
The MIDX is a cache over existing packs; removing .git/objects/pack/multi-pack-index loses nothing.¦MIDX ជា cache លើ pack ដែលមាន។ ការលុប .git/objects/pack/multi-pack-index មិនបាត់អ្វីទេ។
Install Git on Ubuntu¦ដំឡើង Git លើ Ubuntu
Install Git on Debian¦ដំឡើង Git លើ Debian
Debian stable keeps an older, security-patched git. Newer builds may exist in bookworm-backports (official). Replace the codename with your release.¦Debian stable រក្សា git ចាស់ដែលបានកែសុវត្ថិភាព។ bookworm-backports (ផ្លូវការ) អាចមានកំណែថ្មី។ ជំនួសឈ្មោះកូដដោយការចេញផ្សាយរបស់អ្នក។
Install Git on RHEL¦ដំឡើង Git លើ RHEL
RHEL 9: git comes from AppStream with a subscription (or a compatible mirror). RHEL 7 is end of life and uses yum.¦RHEL 9៖ git មកពី AppStream ដោយមាន subscription (ឬ mirror ត្រូវគ្នា)។ RHEL 7 អស់ការគាំទ្រ ហើយប្រើ yum។
A newer git needs a source build or a repository you trust (EPEL does not replace the base git).¦git ថ្មីជាងត្រូវ build ពី source ឬ repository ដែលទុកចិត្ត (EPEL មិនជំនួស git មូលដ្ឋាន)។
Install Git on Rocky Linux¦ដំឡើង Git លើ Rocky Linux
Rocky Linux ships the git version of its release; a newer one needs a source build or a vendor/third-party repository you trust.¦Rocky Linux មានកំណែ git តាមការចេញផ្សាយរបស់វា។ កំណែថ្មីជាងត្រូវ build ពី source ឬ repository ភាគីទីបីដែលទុកចិត្ត។
Install Git on AlmaLinux¦ដំឡើង Git លើ AlmaLinux
AlmaLinux ships the git version of its release; a newer one needs a source build or a vendor/third-party repository you trust.¦AlmaLinux មានកំណែ git តាមការចេញផ្សាយរបស់វា។ កំណែថ្មីជាងត្រូវ build ពី source ឬ repository ភាគីទីបីដែលទុកចិត្ត។
Install Git on Fedora¦ដំឡើង Git លើ Fedora
Open a NEW terminal, then:¦បើក terminal ថ្មី រួច៖
Git Credential Manager signs you in to GitHub/GitLab/Azure DevOps in the browser and stores tokens in the Windows Credential Manager.¦Git Credential Manager ឱ្យអ្នកចូល GitHub/GitLab/Azure DevOps ក្នុងកម្មវិធីរុករក ហើយរក្សា token ក្នុង Windows Credential Manager។
Apple's git lags behind upstream; Homebrew's tracks it. If both are installed, the one first in PATH wins.¦git របស់ Apple យឺតជាង upstream។ របស់ Homebrew តាមទាន់។ បើដំឡើងទាំងពីរ មួយដែលនៅមុនក្នុង PATH ត្រូវប្រើ។
On a machine WITH internet (same OS and release as the target)¦លើម៉ាស៊ីនមានអ៊ីនធឺណិត (OS និងការចេញផ្សាយដូចគោលដៅ)
Always verify checksums or signatures after transfer; an offline machine cannot check certificates online.¦ផ្ទៀងផ្ទាត់ checksum ឬហត្ថលេខាជានិច្ចបន្ទាប់ពីផ្ទេរ។ ម៉ាស៊ីន offline ពិនិត្យវិញ្ញាបនបត្រតាមអ៊ីនធឺណិតមិនបាន។
needs 1.8.5   git push --force-with-lease¦ត្រូវការ 1.8.5   git push --force-with-lease
needs 2.23    git switch and git restore¦ត្រូវការ 2.23    git switch និង git restore
needs 2.22    git branch --show-current¦ត្រូវការ 2.22    git branch --show-current
needs 2.25    git sparse-checkout¦ត្រូវការ 2.25    git sparse-checkout
needs 2.30    --force-if-includes¦ត្រូវការ 2.30    --force-if-includes
needs 2.31    git maintenance start¦ត្រូវការ 2.31    git maintenance start
needs 2.33.1  pull stops when branches diverged and pull.rebase is unset¦ត្រូវការ 2.33.1  pull ឈប់ពេលសាខាបែកគ្នា ហើយ pull.rebase មិនបានកំណត់
needs 2.34    merge ort strategy as default¦ត្រូវការ 2.34    merge ប្រើយុទ្ធសាស្ត្រ ort ជាលំនាំដើម
needs 2.18    commit-graph file¦ត្រូវការ 2.18    ឯកសារ commit-graph
needs 2.19    git range-diff¦ត្រូវការ 2.19    git range-diff
needs 2.5     git worktree¦ត្រូវការ 2.5     git worktree
Distribution packages can backport fixes, so a lower number is not always unpatched.¦package របស់ distribution អាច backport ការកែ ដូច្នេះលេខទាបមិនមែនតែងតែគ្មានការកែ។
Part 1: proxy¦ផ្នែក ១៖ proxy
Part 2: certificate trust¦ផ្នែក ២៖ ការទុកចិត្តវិញ្ញាបនបត្រ
Part 3: credentials¦ផ្នែក ៣៖ credential
Part 4: check¦ផ្នែក ៤៖ ពិនិត្យ
HTTP(S) remotes¦remote HTTP(S)
Never write the proxy password in a URL or config file: it ends up in history and backups. Use the interactive prompt, Kerberos/NTLM single sign-on or a credential helper.¦កុំសរសេរពាក្យសម្ងាត់ proxy ក្នុង URL ឬឯកសារ config៖ វាចូលក្នុងប្រវត្តិ និងការបម្រុងទុក។ ប្រើប្រអប់សួរ Kerberos/NTLM ឬ credential helper។
Share the VCS mapping with the team (commit .idea/vcs.xml only if the team uses the same IDE):¦ចែករំលែក VCS mapping ជាមួយក្រុម (commit .idea/vcs.xml តែបើក្រុមប្រើ IDE ដូចគ្នា)៖
After adding .gitattributes to an existing repository run: git add --renormalize . and review the diff.¦បន្ទាប់ពីបន្ថែម .gitattributes ទៅ repository ដែលមានស្រាប់ ដំណើរការ៖ git add --renormalize . ហើយពិនិត្យ diff។
SSH key was not accepted (Permission denied (publickey))¦សោ SSH មិនត្រូវបានទទួល (Permission denied (publickey))
The key file is unreadable (permissions too open) or uses an algorithm the server no longer accepts.¦ឯកសារសោអានមិនបាន (សិទ្ធិបើកពេក) ឬប្រើ algorithm ដែលម៉ាស៊ីនមេលែងទទួល។
Your account (or token) has read access only, or the token lacks the write scope for this repository.¦គណនី (ឬ token) មានសិទ្ធិអានតែប៉ុណ្ណោះ ឬ token ខ្វះ scope សរសេរសម្រាប់ repository នេះ។
The branch is protected: direct pushes are blocked and a pull/merge request is required.¦សាខាត្រូវបានការពារ៖ push ផ្ទាល់ត្រូវបានរារាំង ត្រូវការ pull/merge request។
You are signed in as a different account than the one that has access (the message names the user).¦អ្នកចូលដោយគណនីផ្សេងពីគណនីដែលមានសិទ្ធិ (សារបញ្ជាក់ឈ្មោះអ្នកប្រើ)។
Fine-grained token not granted this repository, or SSO authorisation is missing for the organisation.¦token ម៉ត់ចត់មិនបានផ្តល់ repository នេះ ឬខ្វះការអនុញ្ញាត SSO សម្រាប់អង្គការ។
Push to a new branch and open a pull/merge request instead of pushing to the protected branch.¦Push ទៅសាខាថ្មី ហើយបើក pull/merge request ជំនួស push ទៅសាខាការពារ។
Ask a maintainer for write access, or fork the repository and push to the fork.¦ស្នើសិទ្ធិសរសេរពីអ្នកថែទាំ ឬ fork repository ហើយ push ទៅ fork។
For tokens: grant the repository and the write/contents scope, and authorise the token for the organisation (SSO).¦សម្រាប់ token៖ ផ្តល់ repository និង scope write/contents ហើយអនុញ្ញាត token សម្រាប់អង្គការ (SSO)។
`;
