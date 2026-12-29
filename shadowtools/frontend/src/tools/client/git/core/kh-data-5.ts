/* Khmer for generated Git lines, part 5 (LFS, submodules, security, CI, maintenance, troubleshooting). */
export const KH_DATA_5 = String.raw`
A tool is not on the hook's PATH¦ឧបករណ៍មិននៅក្នុង PATH របស់ hook
Cause: Hooks started from a GUI client or an IDE get a minimal PATH, and version managers (nvm, asdf, pyenv) are not loaded.¦មូលហេតុ៖ hook ដែលចាប់ផ្តើមពី GUI ឬ IDE ទទួល PATH តិចបំផុត ហើយកម្មវិធីគ្រប់គ្រងកំណែ (nvm, asdf, pyenv) មិនត្រូវផ្ទុក។
You chose new files only: no history rewrite, old versions stay in normal Git objects.¦អ្នកជ្រើសតែឯកសារថ្មី៖ មិនសរសេរប្រវត្តិឡើងវិញ កំណែចាស់នៅជា object Git ធម្មតា។
Track from now on¦តាមដានចាប់ពីពេលនេះ
You chose to rewrite history: every commit that touches these files gets a new id; all open branches and pull requests need rework.¦អ្នកជ្រើសសរសេរប្រវត្តិឡើងវិញ៖ commit ទាំងអស់ដែលប៉ះឯកសារទាំងនេះទទួលលេខថ្មី។ សាខា និង pull request បើកត្រូវធ្វើឡើងវិញ។
Rewrite (destructive): use the Git LFS migration command generator with the confirm option. It rewrites commits and needs a force push.¦ការសរសេរឡើងវិញ (បំផ្លាញ)៖ ប្រើឧបករណ៍បង្កើតពាក្យបញ្ជា Git LFS migration ជាមួយជម្រើសបញ្ជាក់។ វាសរសេរ commit ឡើងវិញ ហើយត្រូវការ force push។
Protected branches need a temporary rule change; disable it again after the push.¦សាខាការពារត្រូវការប្តូរច្បាប់បណ្តោះអាសន្ន។ បិទវាវិញក្រោយ push។
What is lost: the old commit ids: every commit that touches the files gets a new id, signatures are lost, open pull requests and other clones no longer match¦អ្វីដែលបាត់៖ លេខ commit ចាស់៖ commit ដែលប៉ះឯកសារទទួលលេខថ្មី ហត្ថលេខាបាត់ pull request បើក និង clone ផ្សេងលែងត្រូវគ្នា
An object cannot be downloaded¦មិនអាចទាញយក object បាន
LFS quota exceeded¦លើស quota LFS
Cause: The host refuses uploads or downloads because storage or bandwidth is used up.¦មូលហេតុ៖ host បដិសេធការផ្ទុកឡើង ឬទាញយក ព្រោះអស់ទំហំផ្ទុក ឬ bandwidth។
Fix:   Check the usage page of the host, remove old objects or buy more quota; cache LFS in CI.¦ការកែ៖ ពិនិត្យទំព័រការប្រើប្រាស់របស់ host លុប object ចាស់ ឬទិញ quota បន្ថែម។ cache LFS ក្នុង CI។
Remove the submodule (destructive: use the submodule removal guide, run its preview and backup first)¦ដក submodule (បំផ្លាញ៖ ប្រើមគ្គុទ្ទេសក៍ដក submodule ដំណើរការមើលមុន និងបម្រុងទុកជាមុន)
Submodule pointers disappear: everyone runs git submodule deinit for the old path after pulling.¦ទ្រនិច submodule បាត់៖ គ្រប់គ្នាដំណើរការ git submodule deinit សម្រាប់ផ្លូវចាស់ក្រោយ pull។
Remove the directory from the index and commit¦ដកថតចេញពី index ហើយ commit
Everyone must run git submodule update --init after pulling.¦គ្រប់គ្នាត្រូវដំណើរការ git submodule update --init ក្រោយ pull។
What is lost: nothing if the worktree is clean (Git refuses to remove a dirty one)¦អ្វីដែលបាត់៖ គ្មានទេ បើ worktree ស្អាត (Git បដិសេធលុប worktree មានការកែ)
What is lost: uncommitted changes and untracked files in that worktree¦អ្វីដែលបាត់៖ ការកែមិនទាន់ commit និងឯកសារមិនតាមដានក្នុង worktree នោះ
You are in the middle of a feature and a hotfix arrives: do not stash, add a worktree¦អ្នកកំពុងធ្វើ feature ហើយមាន hotfix៖ កុំ stash បន្ថែម worktree
Review a pull request without touching your own work¦ពិនិត្យ pull request ដោយមិនប៉ះការងារខ្លួន
No findings from file names.¦ឈ្មោះឯកសារមិនបង្ហាញបញ្ហា។
HIGH   .env: environment file, usually holds secrets¦HIGH   .env: ឯកសារបរិស្ថាន ជាធម្មតាមានអាថ៌កំបាំង
HIGH   config/credentials.json: cloud credentials¦HIGH   config/credentials.json: credential របស់ cloud
MEDIUM terraform.tfstate: Terraform state or variables (may hold secrets)¦MEDIUM terraform.tfstate: state ឬអថេរ Terraform (អាចមានអាថ៌កំបាំង)
The file was never pushed: the old commits are local only. Still check with git log --all -- config/credentials.json before you push.¦ឯកសារមិនដែល push៖ commit ចាស់មានតែក្នុងម៉ាស៊ីន។ នៅតែពិនិត្យដោយ git log --all -- config/credentials.json មុន push។
Step 1 is always the same: ROTATE THE SECRET. Rewriting history does not undo a leak: anyone who cloned, forked or cached it still has it.¦ជំហាន 1 តែងដូចគ្នា៖ ប្តូរអាថ៌កំបាំង។ ការសរសេរប្រវត្តិឡើងវិញមិនបំបាត់ការលេចធ្លាយ៖ អ្នកដែល clone, fork ឬ cache នៅតែមានវា។
Step 1 is always the same: ROTATE THE SECRET. Rewriting history does not undo a leak: anyone who cloned, forked or cached it still has it, and this repository is or was public, so assume it was copied.¦ជំហាន 1 តែងដូចគ្នា៖ ប្តូរអាថ៌កំបាំង។ ការសរសេរប្រវត្តិឡើងវិញមិនបំបាត់ការលេចធ្លាយ ហើយ repository នេះជា ឬធ្លាប់ជាសាធារណៈ ដូច្នេះសន្មតថាវាត្រូវបានចម្លង។
Clean the host: GitLab keeps merge request refs and may cache objects: ask the administrator to run housekeeping, and check forks and CI job logs and artifacts.¦សម្អាត host៖ GitLab រក្សា ref របស់ merge request ហើយអាច cache object៖ ស្នើអ្នកគ្រប់គ្រងដំណើរការ housekeeping ហើយពិនិត្យ fork, log CI និង artifact។
IAM console or aws iam create-access-key / delete-access-key: create the new key, switch applications, then delete the old key¦IAM console ឬ aws iam create-access-key / delete-access-key៖ បង្កើតសោថ្មី ប្តូរកម្មវិធី រួចលុបសោចាស់
Check CloudTrail for calls made with the leaked key (look for unknown regions and services)¦ពិនិត្យ CloudTrail រកការហៅដោយសោលេចធ្លាយ (រក region និងសេវាមិនស្គាល់)
Treat the old value as public: it was pushed. Plan the history cleanup afterwards¦ចាត់ទុកតម្លៃចាស់ជាសាធារណៈ៖ វាបាន push។ រៀបផែនការសម្អាតប្រវត្តិក្រោយមក
Change the password of the database user and restrict the user to the host and database it needs¦ប្តូរពាក្យសម្ងាត់អ្នកប្រើ database ហើយកំណត់ត្រឹម host និង database ដែលត្រូវការ
Look at the connection log for unknown clients; consider rotating dependent secrets¦មើល log ការតភ្ជាប់រក client មិនស្គាល់។ ពិចារណាប្តូរអាថ៌កំបាំងពាក់ព័ន្ធ
The secret never left your machine: still remove it from the commit before you push¦អាថ៌កំបាំងមិនដែលចេញពីម៉ាស៊ីន៖ នៅតែដកវាពី commit មុន push
No gaps found in the fields checked.¦រកមិនឃើញចន្លោះខ្វះក្នុងវាលដែលបានពិនិត្យ។
SSO / SAML enforced and SCIM or an offboarding checklist in place¦បានអនុវត្ត SSO / SAML និងមាន SCIM ឬបញ្ជី offboarding
Audit log reviewed (look for new keys, new members, permission changes)¦បានពិនិត្យ audit log (រកសោថ្មី សមាជិកថ្មី ការប្តូរសិទ្ធិ)
Rotate every real secret first, then plan the history cleanup. Decide which findings are false positives before you allowlist them.¦ប្តូរអាថ៌កំបាំងពិតទាំងអស់ជាមុន រួចរៀបផែនការសម្អាតប្រវត្តិ។ សម្រេចថាលទ្ធផលណាជា false positive មុន allowlist។
No findings in this report. That does not prove the repository is clean.¦របាយការណ៍នេះគ្មានលទ្ធផល។ វាមិនបញ្ជាក់ថា repository ស្អាតទេ។
Verified secrets are active right now: rotate them first.¦អាថ៌កំបាំងដែលផ្ទៀងផ្ទាត់ហើយកំពុងសកម្ម៖ ប្តូរវាជាមុន។
Unverified does not mean harmless: the secret may be live but unchecked, or in a format the detector cannot verify.¦មិនបានផ្ទៀងផ្ទាត់មិនមែនគ្មានគ្រោះថ្នាក់៖ អាថ៌កំបាំងអាចនៅសកម្ម ឬជាទម្រង់ដែលផ្ទៀងផ្ទាត់មិនបាន។
Setting up¦ការរៀបចំ
Add a .gitignore for env files, keys, build output and local config before the first commit¦បន្ថែម .gitignore សម្រាប់ env, សោ លទ្ធផល build និង config ក្នុងម៉ាស៊ីន មុន commit ដំបូង
Never commit secrets: use a secret manager or CI secrets; commit .env.example only¦កុំ commit អាថ៌កំបាំង៖ ប្រើ secret manager ឬ CI secrets។ commit តែ .env.example
Install a pre-commit secret scan (Gitleaks or similar) and run it in CI¦ដំឡើង secret scan ពេល pre-commit (Gitleaks ឬស្រដៀង) ហើយដំណើរការក្នុង CI
Turn on secret scanning and push protection on the host¦បើក secret scanning និង push protection លើ host
Require pull requests, reviews and status checks on the default branch¦តម្រូវ pull request ការពិនិត្យ និង status check លើសាខាលំនាំដើម
Disable force push and branch deletion on protected branches¦បិទ force push និងការលុបសាខាលើសាខាការពារ
Require two-factor authentication¦តម្រូវការផ្ទៀងផ្ទាត់ពីរកត្តា
Sign commits and tags (GPG or SSH) and verify them in CI¦ចុះហត្ថលេខា commit និង tag (GPG ឬ SSH) ហើយផ្ទៀងផ្ទាត់ក្នុង CI
Use SSH or a credential helper; never put credentials in remote URLs¦ប្រើ SSH ឬ credential helper។ កុំដាក់ credential ក្នុង URL របស់ remote
Add SECURITY.md and CODEOWNERS¦បន្ថែម SECURITY.md និង CODEOWNERS
Enable Dependabot or Renovate and a code scanning workflow¦បើក Dependabot ឬ Renovate និង workflow ស្កេនកូដ
Review members, deploy keys, tokens and apps every quarter¦ពិនិត្យសមាជិក deploy key, token និង app រៀងរាល់ត្រីមាស
Rotate long-lived tokens; prefer short-lived and fine-grained ones¦ប្តូរ token អាយុវែង។ ប្រើ token អាយុខ្លី និងម៉ត់ចត់
Scan the full history periodically with Gitleaks and TruffleHog¦ស្កេនប្រវត្តិពេញជាទៀងទាត់ដោយ Gitleaks និង TruffleHog
Pin CI actions to a commit and give workflows least-privilege permissions¦ខ្ទាស់ CI action ទៅ commit ហើយផ្តល់សិទ្ធិតិចបំផុតដល់ workflow
Review third-party hooks and submodule URLs before running them¦ពិនិត្យ hook ភាគីទីបី និង URL របស់ submodule មុនដំណើរការ
Audit .gitattributes and LFS files for sensitive content¦ត្រួតពិនិត្យ .gitattributes និងឯកសារ LFS រកមាតិការសើប
Input form:  scp¦ទម្រង់ input៖  scp
Input form:  https¦ទម្រង់ input៖  https
Create a pull request¦បង្កើត pull request
Create a release with generated notes¦បង្កើត release ជាមួយកំណត់ចំណាំស្វ័យប្រវត្តិ
No findings from these checks. This does not replace a review of the actions you use.¦ការពិនិត្យទាំងនេះគ្មានលទ្ធផល។ វាមិនជំនួសការពិនិត្យ action ដែលអ្នកប្រើទេ។
No secrets, tokens or personal data in the diff or the logs¦គ្មានអាថ៌កំបាំង token ឬទិន្នន័យផ្ទាល់ខ្លួនក្នុង diff ឬ log
Input is validated and output is encoded¦input ត្រូវផ្ទៀងផ្ទាត់ ហើយ output ត្រូវ encode
New dependencies were reviewed¦dependency ថ្មីបានពិនិត្យ
Permissions and access checks are unchanged or reviewed¦សិទ្ធិ និងការពិនិត្យចូលប្រើមិនផ្លាស់ប្តូរ ឬបានពិនិត្យ
MIT. See the LICENSE file.¦MIT។ មើលឯកសារ LICENSE។
Apache-2.0. See the LICENSE file.¦Apache-2.0។ មើលឯកសារ LICENSE។
Create the empty repository on GitHub (no README)¦បង្កើត repository ទទេលើ GitHub (គ្មាន README)
Move issues and merge requests with the GitHub Importer or gh-based scripts; they do not move with git¦ផ្លាស់ issue និង merge request ដោយ GitHub Importer ឬ script gh។ វាមិនផ្លាស់ជាមួយ git ទេ
Convert .gitlab-ci.yml to workflows (see the YAML family converter) and re-create variables as secrets¦បំប្លែង .gitlab-ci.yml ជា workflow (មើលឧបករណ៍បំប្លែង YAML) ហើយបង្កើតអថេរឡើងវិញជា secrets
Set the default branch, branch protection or rulesets, CODEOWNERS and required checks¦កំណត់សាខាលំនាំដើម ការការពារសាខា ឬ ruleset, CODEOWNERS និង check ចាំបាច់
Add people and teams with the lowest role that works; re-create deploy keys and webhooks (they do not move)¦បន្ថែមមនុស្ស និងក្រុមដោយតួនាទីទាបបំផុតដែលប្រើបាន។ បង្កើត deploy key និង webhook ឡើងវិញ (វាមិនផ្លាស់ទេ)
Rotate tokens that lived in the old CI variables¦ប្តូរ token ដែលធ្លាប់នៅក្នុងអថេរ CI ចាស់
Create the empty repository on GitHub¦បង្កើត repository ទទេលើ GitHub
Re-create pull request history by hand or with a migration tool: it is not part of git¦បង្កើតប្រវត្តិ pull request ឡើងវិញដោយដៃ ឬឧបករណ៍ migration៖ វាមិនមែនផ្នែកនៃ git ទេ
Convert bitbucket-pipelines.yml to workflows and re-create repository variables as secrets¦បំប្លែង bitbucket-pipelines.yml ជា workflow ហើយបង្កើតអថេរ repository ឡើងវិញជា secrets
Documentation updated¦បានធ្វើបច្ចុប្បន្នភាពឯកសារ
Rollback plan written¦បានសរសេរផែនការ rollback
Mirror clone (every branch and tag)¦Mirror clone (សាខា និង tag ទាំងអស់)
LFS objects¦object LFS
Job is pending: no runner can take it¦job កំពុងរង់ចាំ៖ គ្មាន runner ទទួលបាន
No online runner has the tags the job asks for.¦គ្មាន runner online មាន tag ដែល job ស្នើ។
The runner is protected and the branch is not, or the runner is locked to another project.¦runner ជា protected តែសាខាមិនមែន ឬ runner ចាក់សោទៅគម្រោងផ្សេង។
All runners are busy (concurrent limit).¦runner ទាំងអស់រវល់ (កម្រិត concurrent)។
Remove tags the job does not need, or start/register a runner with them.¦ដក tag ដែល job មិនត្រូវការ ឬចាប់ផ្តើម/ចុះឈ្មោះ runner ដែលមាន tag ទាំងនោះ។
Check that runners are online and not restricted to protected branches.¦ពិនិត្យថា runner online ហើយមិនកំណត់ត្រឹមសាខាការពារ។
Docker daemon not reachable in the job¦job ទាក់ទង Docker daemon មិនបាន
The job has no Docker-in-Docker service or socket mount.¦job គ្មានសេវា Docker-in-Docker ឬ socket mount។
The runner must be privileged for dind (trusted projects only), or use a rootless builder such as Kaniko or Buildah.¦runner ត្រូវ privileged សម្រាប់ dind (គម្រោងទុកចិត្តប៉ុណ្ណោះ) ឬប្រើ builder rootless ដូច Kaniko ឬ Buildah។
A script command returned a non-zero exit code¦ពាក្យបញ្ជាក្នុង script ត្រឡប់ exit code មិនសូន្យ
Read the lines before the error, not the error line itself.¦អានបន្ទាត់មុនកំហុស មិនមែនតែបន្ទាត់កំហុស។
No findings.¦គ្មានលទ្ធផលរកឃើញ។
No problems found by the static rules.¦ច្បាប់ static រកមិនឃើញបញ្ហា។
One repository, one directory per environment (Kustomize overlays)¦repository មួយ ថតមួយក្នុងមួយបរិស្ថាន (Kustomize overlays)
One repository, one long-lived branch per environment¦repository មួយ សាខាអាយុវែងមួយក្នុងមួយបរិស្ថាន
Create it¦បង្កើតវា
Secrets live in repository or environment secrets; none are in the repository, logs or URLs¦អាថ៌កំបាំងនៅក្នុង secrets របស់ repository ឬ environment។ គ្មានក្នុង repository, log ឬ URL
Base images are pinned and scanned (Trivy/Grype); images are tagged with the commit SHA¦base image ត្រូវខ្ទាស់ និងស្កេន (Trivy/Grype)។ image ដាក់ tag ដោយ commit SHA
Registry credentials are scoped to push for this repository only¦credential របស់ registry អាច push តែសម្រាប់ repository នេះ
Deploy and rollback¦ដាក់ឱ្យប្រើ និង rollback
Environments are separate (development, staging, production) with their own secrets¦បរិស្ថានដាច់គ្នា (development, staging, production) មានអាថ៌កំបាំងផ្ទាល់
Production needs an approval and runs one deployment at a time (concurrency / resource group)¦production ត្រូវការអនុម័ត ហើយដាក់ម្តងមួយ (concurrency / resource group)
A rollback path is documented and has been tried (previous version, database migration compatibility)¦ផ្លូវ rollback បានចងក្រង និងសាកល្បង (កំណែមុន ភាពត្រូវគ្នានៃ database migration)
Deploys use pinned SSH host keys or a pull-based tool (Argo CD, Flux); SSL verification is never disabled¦ការដាក់ប្រើសោ SSH host ខ្ទាស់ ឬឧបករណ៍ pull-based (Argo CD, Flux)។ មិនបិទការផ្ទៀងផ្ទាត់ SSL ឡើយ
Secrets live in masked and protected CI/CD variables; none are in the repository, logs or URLs¦អាថ៌កំបាំងនៅក្នុងអថេរ CI/CD បិទបាំង និងការពារ។ គ្មានក្នុង repository, log ឬ URL
Safe form: unreachable objects stay for the default grace period (2 weeks), so the reflog and recent work remain recoverable.¦ទម្រង់សុវត្ថិភាព៖ object ទៅមិនដល់នៅរក្សាតាមរយៈពេលអនុគ្រោះ (២ សប្តាហ៍) ដូច្នេះ reflog និងការងារថ្មីស្តារបាន។
What is lost: commits, stashes and blobs that no branch, tag, reflog or stash reaches (reflog entries are expired by gc first)¦អ្វីដែលបាត់៖ commit, stash និង blob ដែលគ្មានសាខា tag, reflog ឬ stash ទៅដល់ (gc ធ្វើឱ្យ reflog ផុតកំណត់ជាមុន)
What is lost: untracked files: they are not in any commit¦អ្វីដែលបាត់៖ ឯកសារមិនតាមដាន៖ វាមិននៅក្នុង commit ណាទេ
What is lost: untracked and ignored files (for example .env, local settings, build output): they are not in any commit¦អ្វីដែលបាត់៖ ឯកសារមិនតាមដាន និងមិនអើពើ (ឧ. .env, ការកំណត់ក្នុងម៉ាស៊ីន លទ្ធផល build)៖ មិននៅក្នុង commit ណាទេ
Local clean-up only: nothing on the server changes.¦សម្អាតតែក្នុងម៉ាស៊ីន៖ ម៉ាស៊ីនមេមិនផ្លាស់ប្តូរ។
What is lost: the branch name on the server; unmerged commits stay only in other clones and the server's own reflog/gc window¦អ្វីដែលបាត់៖ ឈ្មោះសាខាលើម៉ាស៊ីនមេ។ commit មិនទាន់ merge នៅតែក្នុង clone ផ្សេង និង reflog/gc របស់ម៉ាស៊ីនមេ
Several names on the same commit:¦ឈ្មោះច្រើនលើ commit ដដែល៖
Names that differ only by case (clash on case-insensitive file systems):¦ឈ្មោះខុសគ្នាតែអក្សរធំតូច (ប៉ះគ្នាលើ file system មិនប្រកាន់អក្សរ)៖
Same version with and without the v prefix or a missing .0:¦កំណែដដែល មាន និងគ្មានបុព្វបទ v ឬខ្វះ .0៖
No duplicates found.¦រកមិនឃើញស្ទួន។
(safe) git repack -a -d -b   merge the packs and write a bitmap¦(សុវត្ថិភាព) git repack -a -d -b   បញ្ចូល pack ហើយសរសេរ bitmap
(history) find the largest blobs (large file planner); move binaries to Git LFS. Rewrites history: needs the whole team and a backup¦(ប្រវត្តិ) រក blob ធំបំផុត (ឧបករណ៍រៀបផែនការឯកសារធំ)។ ផ្លាស់ binary ទៅ Git LFS។ សរសេរប្រវត្តិឡើងវិញ៖ ត្រូវការក្រុមទាំងមូល និងការបម្រុងទុក
Prove the restore works in a scratch folder:¦បញ្ជាក់ថាការស្តារដំណើរការក្នុងថតសាកល្បង៖
A mirror holds refs, not hooks, LFS objects or host settings (issues, pull requests): back those up separately.¦mirror មាន ref មិនមាន hook, object LFS ឬការកំណត់ host (issue, pull request)៖ បម្រុងទុកវាដាច់ដោយឡែក។
Git can install its own schedule instead: git maintenance start¦Git អាចដំឡើងកាលវិភាគផ្ទាល់ជំនួស៖ git maintenance start
Deletes UNTRACKED files for good (not in any commit).¦លុបឯកសារមិនតាមដានជាអចិន្ត្រៃយ៍ (មិននៅក្នុង commit ណា)។
Safer first step: the same command with -n.¦ជំហានដំបូងសុវត្ថិភាពជាង៖ ពាក្យបញ្ជាដដែលជាមួយ -n។
Git for Windows includes Git Bash and Git Credential Manager. Open a NEW terminal after installing so PATH updates apply.¦Git for Windows មាន Git Bash និង Git Credential Manager។ បើក terminal ថ្មីក្រោយដំឡើង ដើម្បីឱ្យ PATH ធ្វើបច្ចុប្បន្នភាព។
Recommended settings: git config --global core.autocrlf true; git config --global core.longpaths true¦ការកំណត់ដែលណែនាំ៖ git config --global core.autocrlf true; git config --global core.longpaths true
Silent install (review the options in the installer's documentation):¦ដំឡើងស្ងាត់ (ពិនិត្យជម្រើសក្នុងឯកសារ installer)៖
Copy the folder to the target by approved media, then ON THE TARGET:¦ចម្លងថតទៅម៉ាស៊ីនគោលដៅដោយ media ដែលអនុញ្ញាត រួចនៅលើគោលដៅ៖
On the target:¦នៅលើគោលដៅ៖
Checked against the Git 2.50 documentation.¦បានផ្ទៀងផ្ទាត់ជាមួយឯកសារ Git 2.50។
needs 2.35.2  safe.directory ownership check (security fix)¦ត្រូវការ 2.35.2  ការពិនិត្យភាពជាម្ចាស់ safe.directory (ការកែសុវត្ថិភាព)
MISSING  needs 2.35.2  safe.directory ownership check (security fix)   (instead: none (upgrade: the check protects you))¦ខ្វះ  ត្រូវការ 2.35.2  ការពិនិត្យភាពជាម្ចាស់ safe.directory (ការកែសុវត្ថិភាព)   (ជំនួស៖ គ្មាន (ដំឡើងកំណែ៖ ការពិនិត្យការពារអ្នក))
needs 2.38    git rebase --update-refs¦ត្រូវការ 2.38    git rebase --update-refs
HTTPS authentication failed¦ការផ្ទៀងផ្ទាត់ HTTPS បរាជ័យ
Hosts no longer accept account passwords over HTTPS: a personal access token (or OAuth through a credential manager) is required.¦host លែងទទួលពាក្យសម្ងាត់គណនីតាម HTTPS៖ ត្រូវការ personal access token (ឬ OAuth តាម credential manager)។
The saved credential is expired, revoked or for another account, and the credential helper keeps offering it.¦credential ដែលរក្សាទុកផុតកំណត់ ត្រូវដកហូត ឬជារបស់គណនីផ្សេង ហើយ credential helper បន្តផ្តល់វា។
Two-factor authentication is on and a password was used instead of a token.¦បានបើកការផ្ទៀងផ្ទាត់ពីរកត្តា តែប្រើពាក្យសម្ងាត់ជំនួស token។
In a script or CI there is no terminal to prompt (terminal prompts disabled): no credential was supplied.¦ក្នុង script ឬ CI គ្មាន terminal សួរ (បានបិទ prompt)៖ គ្មាន credential ត្រូវបានផ្តល់។
Create a token with the least scopes needed and sign in through a credential helper (Git Credential Manager) instead of typing it into the URL.¦បង្កើត token ដោយ scope តិចបំផុត ហើយចូលតាម credential helper (Git Credential Manager) ជំនួសវាយក្នុង URL។
Remove the stale entry from the credential store, then retry so the helper asks again.¦លុបធាតុចាស់ពីឃ្លាំង credential រួចព្យាយាមម្តងទៀតឱ្យ helper សួរថ្មី។
Never put the token in the remote URL (it is stored in .git/config and shell history).¦កុំដាក់ token ក្នុង URL របស់ remote (វារក្សាក្នុង .git/config និងប្រវត្តិ shell)។
Remote is missing, duplicated or has no upstream¦remote បាត់ ស្ទួន ឬគ្មាន upstream
The current branch was never pushed with -u, so it has no upstream to pull from or push to.¦សាខាបច្ចុប្បន្នមិនដែល push ដោយ -u ដូច្នេះគ្មាន upstream សម្រាប់ pull ឬ push។
Nothing to push: the branch has no commits or has another name¦គ្មានអ្វី push៖ សាខាគ្មាន commit ឬមានឈ្មោះផ្សេង
The repository has no commit yet (an empty history cannot be pushed).¦repository មិនទាន់មាន commit (ប្រវត្តិទទេ push មិនបាន)។
The local branch name differs from the one given to push (master versus main).¦ឈ្មោះសាខាក្នុងម៉ាស៊ីនខុសពីឈ្មោះដែលឱ្យ push (master ធៀប main)។
The server rejected the push (hook or policy)¦ម៉ាស៊ីនមេបដិសេធ push (hook ឬគោលការណ៍)
A server-side check refused it: protected branch, signed-commit requirement, commit message rule, secret scanning, file size or path policy.¦ការត្រួតពិនិត្យលើម៉ាស៊ីនមេបដិសេធ៖ សាខាការពារ តម្រូវ commit ចុះហត្ថលេខា ច្បាប់សារ commit, secret scanning, ទំហំ ឬផ្លូវឯកសារ។
Fix the commit (message, signature, secret, file) and push again; for a protected branch use a pull/merge request.¦កែ commit (សារ ហត្ថលេខា អាថ៌កំបាំង ឯកសារ) ហើយ push ម្តងទៀត។ សាខាការពារប្រើ pull/merge request។
Pull or checkout stopped: local changes would be overwritten¦Pull ឬ checkout ឈប់៖ ការកែក្នុងម៉ាស៊ីននឹងត្រូវសរសេរជាន់
You have uncommitted changes in files that the incoming change also modifies.¦អ្នកមានការកែមិនទាន់ commit ក្នុងឯកសារដែលការផ្លាស់ប្តូរចូលមកក៏កែ។
Merge conflict: Git could not combine both changes automatically¦ជម្លោះ merge៖ Git បញ្ចូលការផ្លាស់ប្តូរទាំងពីរដោយស្វ័យប្រវត្តិមិនបាន
The same lines (or a file that was renamed or deleted on one side) changed on both branches.¦បន្ទាត់ដដែល (ឬឯកសារដែលប្តូរឈ្មោះ/លុបម្ខាង) បានផ្លាស់ប្តូរទាំងពីរសាខា។
SSH cannot reach the server¦SSH ទៅមិនដល់ម៉ាស៊ីនមេ
DNS cannot resolve the host (VPN off, typo, offline).¦DNS រក host មិនឃើញ (VPN បិទ វាយខុស គ្មានអ៊ីនធឺណិត)។
The server closed the connection early (rate limit, IP block, key exchange problem).¦ម៉ាស៊ីនមេបិទការតភ្ជាប់មុនពេល (rate limit, ទប់ IP, បញ្ហាផ្លាស់ប្តូរសោ)។
SSH client problem with the key file or algorithms¦បញ្ហា SSH client ជាមួយឯកសារសោ ឬ algorithm
The private key file permissions are too open, or the file is damaged / in a format this client cannot read.¦សិទ្ធិឯកសារសោឯកជនបើកពេក ឬឯកសារខូច / ជាទម្រង់ដែល client អានមិនបាន។
An old server only offers algorithms the modern client disabled (for example ssh-rsa/SHA-1).¦ម៉ាស៊ីនមេចាស់ផ្តល់តែ algorithm ដែល client ថ្មីបិទ (ឧ. ssh-rsa/SHA-1)។
The agent offers many keys and the server cuts the attempt off (Too many authentication failures).¦agent ផ្តល់សោច្រើន ហើយម៉ាស៊ីនមេផ្តាច់ (Too many authentication failures)។
Read-only Git diagnostics. Writes git-diagnostics.txt. Nothing is modified.¦ការធ្វើរោគវិនិច្ឆ័យ Git សម្រាប់តែអាន។ សរសេរ git-diagnostics.txt។ គ្មានអ្វីត្រូវកែ។
Read-only Git diagnostics (PowerShell). Writes diag.txt. Nothing is modified.¦ការធ្វើរោគវិនិច្ឆ័យ Git សម្រាប់តែអាន (PowerShell)។ សរសេរ diag.txt។ គ្មានអ្វីត្រូវកែ។
Run 'git --version'¦ដំណើរការ 'git --version'
Run 'git rev-parse --show-toplevel'¦ដំណើរការ 'git rev-parse --show-toplevel'
Run 'git status --short --branch'¦ដំណើរការ 'git status --short --branch'
Run 'git remote -v'¦ដំណើរការ 'git remote -v'
Run 'git branch -vv'¦ដំណើរការ 'git branch -vv'
Run 'git config --list --show-origin'¦ដំណើរការ 'git config --list --show-origin'
Clone the repository¦Clone repository
The push succeeds.¦push ជោគជ័យ។
Quick start¦ចាប់ផ្តើមរហ័ស
Semantic Versioning; see CHANGELOG.md.¦Semantic Versioning។ មើល CHANGELOG.md។
Base URL¦URL មូលដ្ឋាន
Rate limits¦ដែនកំណត់អត្រា
Line 14: link with an empty target.¦បន្ទាត់ 14៖ តំណមានគោលដៅទទេ។
Write a short imperative summary (under 72 characters) and explain why in the body.¦សរសេរសង្ខេបខ្លីជាទម្រង់បញ្ជា (ក្រោម 72 តួ) ហើយពន្យល់ហេតុផលក្នុង body។
First release¦ការចេញផ្សាយដំបូង
Faster start¦ចាប់ផ្តើមលឿនជាង
Private matters¦រឿងឯកជន
Create an empty repository on github (no README there), then connect it:¦បង្កើត repository ទទេលើ github (គ្មាន README) រួចភ្ជាប់វា៖
Create an empty repository on gitlab (no README there), then connect it:¦បង្កើត repository ទទេលើ gitlab (គ្មាន README) រួចភ្ជាប់វា៖
Pull requests are squash-merged: one commit per change on the default branch; write the final message carefully.¦pull request ត្រូវ squash-merge៖ មួយ commit ក្នុងមួយការផ្លាស់ប្តូរ។ សរសេរសារចុងក្រោយដោយប្រុងប្រយ័ត្ន។
Pull requests are rebased and fast-forwarded: linear history, so every commit must build.¦pull request ត្រូវ rebase និង fast-forward៖ ប្រវត្តិត្រង់ ដូច្នេះ commit ទាំងអស់ត្រូវ build បាន។
Enforce with a hook (.git/hooks/commit-msg, executable)¦អនុវត្តដោយ hook (.git/hooks/commit-msg, executable)
Blank line, then a body that explains why, wrapped at about 72 characters.¦បន្ទាត់ទទេ រួច body ពន្យល់ហេតុផល កាត់ត្រង់ប្រហែល 72 តួ។
Give a first response within 24 hours.¦ឆ្លើយតបដំបូងក្នុង ២៤ ម៉ោង។
Give a first response within 8 hours.¦ឆ្លើយតបដំបូងក្នុង ៨ ម៉ោង។
Versioning: Semantic Versioning (MAJOR.MINOR.PATCH).¦ការដាក់កំណែ៖ Semantic Versioning (MAJOR.MINOR.PATCH)។
Versioning: Calendar versioning (YYYY.MM.PATCH).¦ការដាក់កំណែ៖ តាមប្រតិទិន (YYYY.MM.PATCH)។
`;
