/* Khmer for generated Git lines, part 1: "English¦Khmer" per row (body after list/comment/status markers; see kh-more.ts). */
export const KH_DATA_1 = String.raw`
How to test¦របៀបសាកល្បង
No secrets in the diff¦គ្មានអាថ៌កំបាំងនៅក្នុង diff
Read-only¦សម្រាប់តែអាន
Docs updated¦បានធ្វើបច្ចុប្បន្នភាពឯកសារ
Tests added or updated¦បានបន្ថែម ឬកែ test
By extension:¦តាមនាមខ្ទង់៖
By extension¦តាមនាមខ្ទង់
Look (read-only)¦មើល (សម្រាប់តែអាន)
By author:¦តាមអ្នកនិពន្ធ៖
By type:¦តាមប្រភេទ៖
By month:¦តាមខែ៖
Changes by type¦ការផ្លាស់ប្តូរតាមប្រភេទ
By month¦តាមខែ
If it conflicts¦ប្រសិនបើមានជម្លោះ
Branch names describe the work (fix/login-timeout).¦ឈ្មោះសាខាពិពណ៌នាការងារ (fix/login-timeout)។
Open a pull request early, merge only after review and green checks.¦បើក pull request ឱ្យបានឆាប់ ហើយបញ្ចូលតែបន្ទាប់ពីពិនិត្យ និងការត្រួតពិនិត្យជោគជ័យ។
Deploy right after the merge, or deploy the branch before merging.¦ដាក់ឱ្យប្រើភ្លាមបន្ទាប់ពី merge ឬដាក់សាខាឱ្យប្រើមុន merge។
No secrets or credentials in the diff¦គ្មានអាថ៌កំបាំង ឬ credential នៅក្នុង diff
Unit tests¦ការសាកល្បង unit
Manual steps:¦ជំហានដោយដៃ៖
I have read the contributing guide¦ខ្ញុំបានអានមគ្គុទ្ទេសក៍ចូលរួមចំណែក
Tests pass locally¦test ជោគជ័យនៅលើម៉ាស៊ីន
Docs are updated¦ឯកសារបានធ្វើបច្ចុប្បន្នភាព
The change is small and focused; unrelated changes are split out¦ការផ្លាស់ប្តូរតូច និងផ្តោតចំគោលដៅ។ ការផ្លាស់ប្តូរមិនពាក់ព័ន្ធត្រូវបានបំបែកចេញ
Title and description explain what and why¦ចំណងជើង និងការពិពណ៌នាពន្យល់ពីអ្វី និងហេតុអ្វី
Tests added or updated and passing¦បានបន្ថែម ឬកែ test ហើយជោគជ័យ
Documentation or changelog updated if users notice¦បានកែឯកសារ ឬ changelog ប្រសិនបើអ្នកប្រើសង្កេតឃើញ
How was it tested?¦តើបានសាកល្បងដោយរបៀបណា?
A corporate proxy inspects HTTPS and re-signs it with a company CA that Git does not trust (the most common cause).¦proxy របស់ក្រុមហ៊ុនពិនិត្យ HTTPS ហើយចុះហត្ថលេខាឡើងវិញដោយ CA របស់ក្រុមហ៊ុនដែល Git មិនទុកចិត្ត (មូលហេតុញឹកញាប់បំផុត)។
A self-signed or private-CA server certificate that is not in Git's CA bundle.¦វិញ្ញាបនបត្រម៉ាស៊ីនមេដែលចុះហត្ថលេខាដោយខ្លួនឯង ឬ CA ឯកជន ដែលមិនមាននៅក្នុងបណ្តុំ CA របស់ Git។
The clock of this machine is wrong (certificate 'not yet valid' or 'expired').¦នាឡិការបស់ម៉ាស៊ីននេះខុស (វិញ្ញាបនបត្រ 'not yet valid' ឬ 'expired')។
The server certificate really expired, or the hostname does not match.¦វិញ្ញាបនបត្រម៉ាស៊ីនមេផុតកំណត់ពិតប្រាកដ ឬឈ្មោះ host មិនត្រូវគ្នា។
Git uses its own CA bundle (Git for Windows with OpenSSL) while the company CA is installed only in the Windows store.¦Git ប្រើបណ្តុំ CA ផ្ទាល់ខ្លួន (Git for Windows ជាមួយ OpenSSL) ខណៈ CA របស់ក្រុមហ៊ុនបានតំឡើងតែក្នុងឃ្លាំងរបស់ Windows។
no owner/repository path¦គ្មានផ្លូវ owner/repository
Bug fixes¦ការកែកំហុស
Only bug fixes and release notes go into a release branch.¦មានតែការកែកំហុស និងកំណត់ចំណាំចេញផ្សាយប៉ុណ្ណោះដែលចូលទៅសាខា release។
Fixes always land in main first, then are promoted (or cherry-picked to a release branch).¦ការកែតែងតែចូល main ជាមុន រួចទើបលើកកម្ពស់ (ឬ cherry-pick ទៅសាខា release)។
Use merge requests for every promotion so approvals and pipelines run.¦ប្រើ merge request សម្រាប់ការលើកកម្ពស់នីមួយៗ ដើម្បីឱ្យការអនុម័ត និង pipeline ដំណើរការ។
Migration included¦មាន migration រួមបញ្ចូល
Someone pushed to origin/main after your last fetch, so your push would drop their commits.¦មាននរណាម្នាក់បាន push ទៅ origin/main បន្ទាប់ពី fetch ចុងក្រោយរបស់អ្នក ដូច្នេះ push របស់អ្នកនឹងលុប commit របស់គេ។
You rewrote history locally (rebase, amend, reset) of a branch that was already pushed.¦អ្នកបានសរសេរប្រវត្តិឡើងវិញក្នុងម៉ាស៊ីន (rebase, amend, reset) លើសាខាដែលបាន push រួចហើយ។
Typical on a shared drive, a Docker volume, WSL access to a Windows folder, or after copying a repository as root.¦កើតញឹកញាប់លើ drive រួម Docker volume ការចូលថត Windows ពី WSL ឬបន្ទាប់ពីចម្លង repository ជា root។
A typo in the owner, repository name or host; the repository was renamed, moved or deleted.¦សរសេរខុស owner ឈ្មោះ repository ឬ host។ repository ត្រូវបានប្តូរឈ្មោះ ផ្លាស់ទី ឬលុប។
Private repositories answer 'not found' (not 'forbidden') to accounts without access, so this can be a permission problem.¦repository ឯកជនឆ្លើយ 'not found' (មិនមែន 'forbidden') ទៅគណនីគ្មានសិទ្ធិ ដូច្នេះនេះអាចជាបញ្ហាសិទ្ធិ។
The saved credential belongs to an account that cannot see the repository.¦credential ដែលបានរក្សាទុកជារបស់គណនីដែលមើល repository មិនឃើញ។
The remote points to the wrong repository.¦remote ចង្អុលទៅ repository ខុស។
On a workstation¦នៅលើម៉ាស៊ីនធ្វើការ
Feature branch: new work, merged back by pull request¦សាខា feature៖ ការងារថ្មី បញ្ចូលត្រឡប់វិញតាម pull request
Bugfix branch: a fix that is not urgent for production¦សាខា bugfix៖ ការកែដែលមិនបន្ទាន់សម្រាប់ production
Hotfix branch: urgent production fix; merge to main and to develop, then tag¦សាខា hotfix៖ ការកែ production បន្ទាន់។ បញ្ចូលទៅ main និង develop រួចដាក់ tag
Release branch: stabilise, only fixes; merge to main and develop, then tag¦សាខា release៖ ធ្វើឱ្យមានស្ថិរភាព មានតែការកែ។ បញ្ចូលទៅ main និង develop រួចដាក់ tag
Development branch: integration line for the next release¦សាខាអភិវឌ្ឍន៍៖ ខ្សែបញ្ចូលគ្នាសម្រាប់ការចេញផ្សាយបន្ទាប់
If Git refuses because local changes would be overwritten: keep them aside, switch, bring them back¦ប្រសិនបើ Git បដិសេធព្រោះការកែក្នុងម៉ាស៊ីននឹងត្រូវសរសេរជាន់៖ ទុកវាមួយអន្លើ ប្តូរសាខា រួចយកវាត្រឡប់មកវិញ
Where was it? (read-only)¦វានៅឯណាពីមុន? (សម្រាប់តែអាន)
Look at the candidate¦មើលបេក្ខជន
Bring the branch back¦នាំសាខាត្រឡប់មកវិញ
subject ends with a period¦ប្រធានបទបញ្ចប់ដោយសញ្ញាចុច
A scope is required.¦ត្រូវការ scope។
reset --soft (simple, keeps all changes staged)¦reset --soft (សាមញ្ញ រក្សាការផ្លាស់ប្តូរទាំងអស់ក្នុង stage)
interactive: mark all but the first commit as fixup (f)¦interactive៖ សម្គាល់ commit ទាំងអស់លើកលែងតែទីមួយជា fixup (f)
a whole branch into the current one¦សាខាទាំងមូលចូលទៅសាខាបច្ចុប្បន្ន
Safety copy¦ច្បាប់ចម្លងសុវត្ថិភាព
Stop at the commit¦ឈប់ត្រង់ commit
Undo the commit but keep the changes¦មិនធ្វើ commit ប៉ុន្តែរក្សាការផ្លាស់ប្តូរ
Part 1: choose hunks¦ផ្នែក ១៖ ជ្រើស hunk
Part 2: choose hunks¦ផ្នែក ២៖ ជ្រើស hunk
What would be removed (nothing changes)¦អ្វីដែលនឹងត្រូវលុប (គ្មានអ្វីផ្លាស់ប្តូរ)
Remove the stale remote-tracking branches (local refs only; the remote is untouched)¦លុបសាខាតាមដានពីចម្ងាយដែលហួសសម័យ (ref ក្នុងម៉ាស៊ីនប៉ុណ្ណោះ remote មិនត្រូវបានប៉ះ)
A dry run still contacts the remote (authentication and hooks may run); it never updates refs.¦dry run នៅតែទាក់ទង remote (authentication និង hook អាចដំណើរការ) តែមិនដែលកែ ref ទេ។
Can Git reach it? (read-only, lists branches)¦តើ Git ទៅដល់វាបានទេ? (សម្រាប់តែអាន រាយសាខា)
On the right branch and up to date¦នៅលើសាខាត្រឹមត្រូវ និងទាន់សម័យ
CI is green on this commit and the tests pass locally¦CI ជោគជ័យលើ commit នេះ ហើយ test ជោគជ័យនៅលើម៉ាស៊ីន
Version bumped in the project files, changelog updated¦បានបង្កើនកំណែក្នុងឯកសារគម្រោង និងកែ changelog
Push the branch and the tag (dry run first)¦Push សាខា និង tag (dry run ជាមុន)
Create the release page¦បង្កើតទំព័រចេញផ្សាយ
Packages or images published and install tested¦បានបោះពុម្ព package ឬ image ហើយសាកល្បងដំឡើង
Announce, and open the next milestone¦ប្រកាស ហើយបើក milestone បន្ទាប់
Storage looks tidy.¦ការផ្ទុកមើលទៅស្អាតល្អ។
No test files changed together with code files.¦គ្មានឯកសារ test ផ្លាស់ប្តូរជាមួយឯកសារកូដទេ។
Read-only checks:¦ការពិនិត្យសម្រាប់តែអាន៖
Read-only checks (nothing changes)¦ការពិនិត្យសម្រាប់តែអាន (គ្មានអ្វីផ្លាស់ប្តូរ)
Preview what will be squashed¦មើលជាមុននូវអ្វីដែលនឹងត្រូវ squash
Squash merge (stages the changes, creates no commit)¦Squash merge (ដាក់ការផ្លាស់ប្តូរចូល stage មិនបង្កើត commit)
Confirm what is in progress¦បញ្ជាក់អ្វីដែលកំពុងដំណើរការ
No secrets, large files or debug code in the diff¦គ្មានអាថ៌កំបាំង ឯកសារធំ ឬកូដ debug នៅក្នុង diff
Run tests and a smoke test on the merged result¦ដំណើរការ test និង smoke test លើលទ្ធផលដែលបានបញ្ចូល
Tell the team; close the issue or ticket¦ប្រាប់ក្រុម ហើយបិទ issue ឬ ticket
Where are we?¦តើយើងនៅត្រង់ណា?
No conflict markers may be left¦មិនត្រូវមានសញ្ញាជម្លោះសល់ទេ
Stage every resolved file¦Stage ឯកសារដែលបានដោះស្រាយទាំងអស់
Look first (read-only)¦មើលជាមុន (សម្រាប់តែអាន)
If --abort refuses (rare): the state files belong to git¦ប្រសិនបើ --abort បដិសេធ (កម្រ)៖ ឯកសារស្ថានភាពជារបស់ git
After pushing: ask everyone to re-clone (not pull); contact the host to purge cached views if a secret was exposed¦បន្ទាប់ពី push៖ ឱ្យគ្រប់គ្នា clone ឡើងវិញ (មិនមែន pull)។ ទាក់ទង host ឱ្យសម្អាត cache ប្រសិនបើអាថ៌កំបាំងត្រូវបានលាតត្រដាង
Not in the reflog? Search unreferenced commits¦មិនមាននៅក្នុង reflog? ស្វែងរក commit ដែលគ្មាន ref
Pin what you found to a branch (this makes it safe from gc)¦ភ្ជាប់អ្វីដែលរកឃើញទៅសាខា (ការពារវាពី gc)
Read the result and always finish¦អានលទ្ធផល ហើយបញ្ចប់ជានិច្ច
Deleted but not committed¦បានលុបតែមិនទាន់ commit
Deleted in an earlier commit¦បានលុបក្នុង commit មុន
Keep a pointer to the old state¦រក្សាទ្រនិចទៅស្ថានភាពចាស់
Staged-but-lost files (after reset --hard)¦ឯកសារដែលបាន stage តែបាត់ (បន្ទាប់ពី reset --hard)
Recreate it¦បង្កើតវាឡើងវិញ
If it also existed on the remote¦ប្រសិនបើវាមាននៅលើ remote ដែរ
Bring it back¦នាំវាត្រឡប់មកវិញ
List (read-only, nothing is deleted)¦រាយ (សម្រាប់តែអាន គ្មានអ្វីត្រូវលុប)
Protect everything until you are done¦ការពារអ្វីៗទាំងអស់រហូតដល់អ្នកបញ្ចប់
Look first¦មើលជាមុន
Tell git where it is¦ប្រាប់ git ថាវានៅឯណា
Project rules belong in the repository .gitignore; this file is only for your own tools¦ច្បាប់គម្រោងត្រូវនៅក្នុង .gitignore របស់ repository។ ឯកសារនេះសម្រាប់តែឧបករណ៍ផ្ទាល់ខ្លួន
Append to .git/info/exclude (the file is local to this clone)¦បន្ថែមទៅ .git/info/exclude (ឯកសារនេះមានតែក្នុង clone នេះ)
Check which rule applies¦ពិនិត្យថាច្បាប់ណាអនុវត្ត
Which rule ignores these paths?¦ច្បាប់ណាមិនអើពើផ្លូវទាំងនេះ?
From a list on stdin¦ពីបញ្ជីនៅលើ stdin
All files git ignores right now:¦ឯកសារទាំងអស់ដែល git មិនអើពើឥឡូវនេះ៖
Untrack (the file stays on your disk)¦ឈប់តាមដាន (ឯកសារនៅតែលើថាសរបស់អ្នក)
Ignore it from now on, then commit¦មិនអើពើវាចាប់ពីពេលនេះ រួច commit
By top directory¦តាមថតកំពូល
Generated .gitattributes¦.gitattributes ដែលបានបង្កើត
Per user¦សម្រាប់អ្នកប្រើម្នាក់ៗ
Check files¦ពិនិត្យឯកសារ
Create the worktree¦បង្កើត worktree
Check inside a repository of each folder¦ពិនិត្យនៅក្នុង repository នៃថតនីមួយៗ
The editor must block until you close the file (the wait flag). Test: git commit --allow-empty, then close the editor¦editor ត្រូវរង់ចាំរហូតអ្នកបិទឯកសារ (wait flag)។ សាកល្បង៖ git commit --allow-empty រួចបិទ editor
Use during a conflict¦ប្រើពេលមានជម្លោះ
Forget a saved credential (for example after rotating a token)¦បំភ្លេច credential ដែលបានរក្សាទុក (ឧទាហរណ៍ បន្ទាប់ពីប្តូរ token)
Use a personal access token as the password; never put it in the remote URL¦ប្រើ personal access token ជាពាក្យសម្ងាត់។ កុំដាក់វាក្នុង URL របស់ remote
If the proxy needs a login git prompts for it; to store it use a credential helper, not the URL¦ប្រសិនបើ proxy ត្រូវការចូល git នឹងសួរ។ ដើម្បីរក្សាទុក ប្រើ credential helper មិនមែន URL
Remove the proxy¦ដក proxy ចេញ
Test the connection¦សាកល្បងការតភ្ជាប់
See who signs the certificate you actually receive (read-only)¦មើលថានរណាចុះហត្ថលេខាលើវិញ្ញាបនបត្រដែលអ្នកទទួលបានពិត (សម្រាប់តែអាន)
Export the company ROOT certificate from your IT portal, the browser or the OS store, as PEM (Base64 text starting with -----BEGIN CERTIFICATE-----)¦នាំចេញវិញ្ញាបនបត្រ ROOT របស់ក្រុមហ៊ុនពី IT portal កម្មវិធីរុករក ឬឃ្លាំងប្រព័ន្ធ ជា PEM (អត្ថបទ Base64 ចាប់ផ្តើមដោយ -----BEGIN CERTIFICATE-----)
Add it to a bundle that also keeps the public CAs¦បន្ថែមវាទៅបណ្តុំដែលរក្សា CA សាធារណៈផង
Point git at the bundle (OpenSSL backend)¦ចង្អុល git ទៅបណ្តុំ (OpenSSL backend)
One-off, without changing config¦ម្តងគត់ ដោយមិនកែ config
See the mode changes git thinks happened (read-only)¦មើលការប្តូរ mode ដែល git គិតថាបានកើតឡើង (សម្រាប់តែអាន)
Only trust directories whose contents you control.¦ទុកចិត្តតែថតដែលអ្នកគ្រប់គ្រងមាតិកា។
Background maintenance for this repository¦ការថែទាំនៅផ្ទៃខាងក្រោយសម្រាប់ repository នេះ
Create the key (run on YOUR machine; it asks for a passphrase)¦បង្កើតសោ (ដំណើរការលើម៉ាស៊ីនរបស់អ្នក វានឹងសួរ passphrase)
Permissions (ssh refuses keys that others can read)¦សិទ្ធិ (ssh បដិសេធសោដែលអ្នកដទៃអានបាន)
Show what to upload (the PUBLIC key only)¦បង្ហាញអ្វីដែលត្រូវផ្ទុកឡើង (តែសោសាធារណៈ)
Check the effective settings¦ពិនិត្យការកំណត់ដែលមានប្រសិទ្ធភាព
Clone / switch a remote with the alias as the host¦Clone ឬប្តូរ remote ដោយប្រើ alias ជា host
Per repository identity of the commits (not the same as the SSH key):¦អត្តសញ្ញាណ commit តាម repository (មិនដូចសោ SSH ទេ)៖
List the loaded keys (fingerprints only)¦រាយសោដែលបានផ្ទុក (តែស្នាមម្រាមដៃ)
Remove one key / all keys¦ដកសោមួយ / សោទាំងអស់
The passphrase is asked by ssh-add; this tool never sees it or the key.¦ssh-add ជាអ្នកសួរ passphrase។ ឧបករណ៍នេះមិនដែលឃើញវា ឬសោទេ។
Which settings will ssh really use?¦តើ ssh ពិតជានឹងប្រើការកំណត់អ្វី?
Authenticate (no shell is opened)¦ផ្ទៀងផ្ទាត់អត្តសញ្ញាណ (មិនបើក shell)
If it fails: show every step (look for 'Offering public key' and 'Authentication succeeded')¦ប្រសិនបើបរាជ័យ៖ បង្ហាញគ្រប់ជំហាន (រក 'Offering public key' និង 'Authentication succeeded')
First connection: compare the host key fingerprint it prints with the one in your host's documentation BEFORE typing yes¦ការតភ្ជាប់លើកដំបូង៖ ប្រៀបធៀបស្នាមម្រាមដៃសោ host ជាមួយឯកសាររបស់ host មុនវាយ yes
Use the alias¦ប្រើ alias
Or rewrite every https URL of that host to the alias¦ឬសរសេរ URL https ទាំងអស់របស់ host នោះទៅ alias
Clean URL (no user:password in it: it would end up in .git/config and shell history)¦URL ស្អាត (គ្មាន user:password៖ វានឹងចូលក្នុង .git/config និងប្រវត្តិ shell)
Remember the credential in a safe store¦ចងចាំ credential ក្នុងឃ្លាំងសុវត្ថិភាព
First push or fetch asks for a password: paste a personal access token (not your account password, hosts removed password logins)¦push ឬ fetch លើកដំបូងសួរពាក្យសម្ងាត់៖ បិទភ្ជាប់ personal access token (មិនមែនពាក្យសម្ងាត់គណនី host បានដកការចូលដោយពាក្យសម្ងាត់)
Create the token with the minimum scope and an expiry date; see the personal access token guide tool.¦បង្កើត token ដោយ scope តិចបំផុត និងមានថ្ងៃផុតកំណត់។ មើលឧបករណ៍មគ្គុទ្ទេសក៍ personal access token។
A token is a password: never put it in a URL, a script, a screenshot or a chat.¦token គឺជាពាក្យសម្ងាត់៖ កុំដាក់វាក្នុង URL script រូបថតអេក្រង់ ឬការជជែក។
Copy it once (it is shown only once) and paste it only into the Git password prompt or your secret manager¦ចម្លងវាម្តង (បង្ហាញតែម្តង) ហើយបិទភ្ជាប់តែក្នុងប្រអប់ពាក្យសម្ងាត់ Git ឬកម្មវិធីគ្រប់គ្រងអាថ៌កំបាំង
Store it¦រក្សាទុកវា
Git Credential Manager / keychain / libsecret via credential.helper (see the HTTPS authentication tool)¦Git Credential Manager / keychain / libsecret តាម credential.helper (មើលឧបករណ៍ HTTPS authentication)
If it leaked¦ប្រសិនបើវាលេចធ្លាយ
Check what it uses¦ពិនិត្យអ្វីដែលវាប្រើ
Sign out of a host¦ចាកចេញពី host
If the token may have leaked: revoke it on the host FIRST.¦ប្រសិនបើ token អាចលេចធ្លាយ៖ ដកហូតវានៅ host ជាមុនសិន។
Ask git to forget it through the configured helper (works for every helper)¦ប្រាប់ git ឱ្យបំភ្លេចវាតាម helper ដែលបានកំណត់ (ប្រើបានគ្រប់ helper)
OS specific store¦ឃ្លាំងតាមប្រព័ន្ធប្រតិបត្តិការ
Next fetch/push asks for the new token¦fetch/push បន្ទាប់នឹងសួររក token ថ្មី
Create a dedicated key (no passphrase is typical for unattended use: keep the file private and read-only)¦បង្កើតសោដាច់ដោយឡែក (ជាធម្មតាគ្មាន passphrase សម្រាប់ប្រើដោយស្វ័យប្រវត្តិ៖ រក្សាឯកសារជាឯកជន និងអានបានតែប៉ុណ្ណោះ)
In CI, store the private key as a masked secret; never commit it. Rotate it by deleting the deploy key and creating a new one.¦ក្នុង CI រក្សាសោឯកជនជាអាថ៌កំបាំងដែលបិទបាំង កុំ commit។ ប្តូរវាដោយលុប deploy key ហើយបង្កើតថ្មី។
Create a key for github.com (on your machine)¦បង្កើតសោសម្រាប់ github.com (លើម៉ាស៊ីនរបស់អ្នក)
Create a key for gitlab.com (on your machine)¦បង្កើតសោសម្រាប់ gitlab.com (លើម៉ាស៊ីនរបស់អ្នក)
Self-managed GitLab: replace gitlab.com with your host.¦GitLab ដែលគ្រប់គ្រងដោយខ្លួនឯង៖ ជំនួស gitlab.com ដោយ host របស់អ្នក។
Create a key for bitbucket.org (on your machine)¦បង្កើតសោសម្រាប់ bitbucket.org (លើម៉ាស៊ីនរបស់អ្នក)
Workspace access keys can be added per repository (read only).¦សោចូលប្រើ workspace អាចបន្ថែមតាម repository (អានបានតែប៉ុណ្ណោះ)។
Create a key for ssh.dev.azure.com (on your machine)¦បង្កើតសោសម្រាប់ ssh.dev.azure.com (លើម៉ាស៊ីនរបស់អ្នក)
Git authentication security checklist¦បញ្ជីពិនិត្យសុវត្ថិភាព authentication របស់ Git
HTTPS and tokens¦HTTPS និង token
Fine-grained tokens with the least scope and an expiry date¦token ម៉ត់ចត់ ដែលមាន scope តិចបំផុត និងថ្ងៃផុតកំណត់
Stored in a credential helper (manager / keychain / libsecret), not in plain text¦រក្សាទុកក្នុង credential helper (manager / keychain / libsecret) មិនមែនអត្ថបទធម្មតា
No token or password in any remote URL (git remote -v shows none)¦គ្មាន token ឬពាក្យសម្ងាត់ក្នុង URL របស់ remote (git remote -v មិនបង្ហាញ)
Two-factor authentication enabled on the account¦បានបើកការផ្ទៀងផ្ទាត់ពីរកត្តាលើគណនី
No secrets in the repository or its history (run a secret scan)¦គ្មានអាថ៌កំបាំងក្នុង repository ឬប្រវត្តិ (ដំណើរការ secret scan)
Know the steps if a key or token leaks (below)¦ដឹងពីជំហានបើសោ ឬ token លេចធ្លាយ (ខាងក្រោម)
If a key or token leaks¦ប្រសិនបើសោ ឬ token លេចធ្លាយ
Revoke it on the host immediately¦ដកហូតវានៅ host ភ្លាម
Create a new one with a smaller scope¦បង្កើតថ្មីដោយ scope តូចជាង
Check the audit / security log for use¦ពិនិត្យ audit / security log ថាវាត្រូវបានប្រើឬទេ
If it was committed: rotate first, then remove from history¦ប្រសិនបើវាត្រូវបាន commit៖ ប្តូរថ្មីជាមុន រួចលុបចេញពីប្រវត្តិ
Tell the team and record what happened¦ប្រាប់ក្រុម ហើយកត់ត្រាអ្វីដែលបានកើតឡើង
`;
