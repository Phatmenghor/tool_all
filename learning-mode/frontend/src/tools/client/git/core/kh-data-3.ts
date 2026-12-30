/* Khmer for generated Git lines, part 3 (troubleshooting reports, generated project documents, command comments). */
export const KH_DATA_3 = String.raw`
Pull refused: local and remote branches have diverged¦Pull ត្រូវបានបដិសេធ៖ សាខាក្នុងម៉ាស៊ីន និង remote បានបែកគ្នា
Both sides have new commits; since Git 2.27 pull warns and since 2.33.1 it stops until you choose how to reconcile.¦ទាំងសងខាងមាន commit ថ្មី។ ចាប់ពី Git 2.27 pull ព្រមាន ហើយចាប់ពី 2.33.1 វាឈប់រហូតដល់អ្នកជ្រើសវិធីផ្សះផ្សា។
Rebase stopped at a conflict (or an unfinished rebase exists)¦Rebase ឈប់ត្រង់ជម្លោះ (ឬមាន rebase មិនទាន់ចប់)
Replaying your commit on the new base touched lines that changed upstream.¦ការអនុវត្ត commit របស់អ្នកលើ base ថ្មីប៉ះបន្ទាត់ដែលបានផ្លាស់ប្តូរនៅ upstream។
A previous rebase was interrupted and its state is still in .git/rebase-merge or .git/rebase-apply.¦rebase មុនត្រូវបានរំខាន ហើយស្ថានភាពនៅក្នុង .git/rebase-merge ឬ .git/rebase-apply។
If the branch was already published, agree with the team before force-pushing the result (use --force-with-lease).¦ប្រសិនបើសាខាបានផ្សាយរួច ព្រមព្រៀងជាមួយក្រុមមុន force push (ប្រើ --force-with-lease)។
Detached HEAD: you are on a commit, not on a branch¦Detached HEAD៖ អ្នកនៅលើ commit មិនមែនសាខា
You checked out a commit, tag or remote branch directly, or a rebase/bisect is in progress.¦អ្នកបាន checkout commit, tag ឬសាខា remote ផ្ទាល់ ឬ rebase/bisect កំពុងដំណើរការ។
New commits made here belong to no branch and become unreachable once you switch away.¦commit ថ្មីនៅទីនេះមិនជារបស់សាខាណា ហើយទៅមិនដល់ពេលអ្នកប្តូរចេញ។
SSH host key is unknown or has changed¦សោ SSH host មិនស្គាល់ ឬបានផ្លាស់ប្តូរ
First connection to this host in a non-interactive session: there was nobody to answer the fingerprint question.¦ការតភ្ជាប់លើកដំបូងទៅ host នេះក្នុង session មិនអន្តរកម្ម៖ គ្មាននរណាឆ្លើយសំណួរស្នាមម្រាមដៃ។
The host key changed: the server was reinstalled or its key was rotated, or (rarely) someone is intercepting the connection.¦សោ host បានប្តូរ៖ ម៉ាស៊ីនមេត្រូវបានដំឡើងថ្មី ឬប្តូរសោ ឬ (កម្រ) មាននរណាស្ទាក់ការតភ្ជាប់។
Do not just accept it. Compare the offered fingerprint with the one published by the host (GitHub, GitLab and others publish theirs on their docs pages).¦កុំទទួលភ្លាម។ ប្រៀបធៀបស្នាមម្រាមដៃជាមួយអ្វីដែល host បោះពុម្ព (GitHub, GitLab និងផ្សេងទៀតបោះពុម្ពក្នុងឯកសារ)។
The proxy blocks or changes the connection¦proxy រារាំង ឬកែការតភ្ជាប់
Git has no proxy configured but the network requires one, or a stale proxy setting remains after leaving the office network.¦Git គ្មាន proxy តែបណ្តាញត្រូវការ ឬការកំណត់ proxy ចាស់នៅសល់ក្រោយចាកចេញពីបណ្តាញការិយាល័យ។
The proxy rewrites TLS (see the certificate error).¦proxy សរសេរ TLS ឡើងវិញ (មើលកំហុសវិញ្ញាបនបត្រ)។
Connection timed out or was reset¦ការតភ្ជាប់អស់ពេល ឬត្រូវបានផ្តាច់
No network, a VPN/firewall dropping the connection, or DNS failing.¦គ្មានបណ្តាញ VPN/firewall ផ្តាច់ការតភ្ជាប់ ឬ DNS បរាជ័យ។
The host is down or rate limiting you.¦host ឈប់ដំណើរការ ឬកំពុងកំណត់អត្រាអ្នក។
A slow link drops long transfers (large clone/push).¦បណ្តាញយឺតធ្វើឱ្យការផ្ទេរយូរដាច់ (clone/push ធំ)។
Retry after checking the VPN, proxy and DNS.¦ព្យាយាមម្តងទៀតក្រោយពិនិត្យ VPN, proxy និង DNS។
A file or push is too large for the host¦ឯកសារ ឬ push ធំពេកសម្រាប់ host
The large file is already inside a commit, so removing it from the working tree is not enough.¦ឯកសារធំនៅក្នុង commit រួចហើយ ការលុបពី working tree មិនគ្រប់គ្រាន់ទេ។
Do not force-push a rewritten history to a shared branch without agreement.¦កុំ force push ប្រវត្តិសរសេរឡើងវិញទៅសាខារួមដោយគ្មានការព្រមព្រៀង។
The push contains a very large object.¦push មាន object ធំខ្លាំង។
RPC failed: the HTTP transfer broke off¦RPC បរាជ័យ៖ ការផ្ទេរ HTTP ដាច់
A large transfer was cut by a proxy, timeout or unstable network.¦proxy ពេលអស់ ឬបណ្តាញមិនស្ថិតស្ថេរ បានកាត់ការផ្ទេរធំ។
The server returned 5xx (overloaded or restarting).¦ម៉ាស៊ីនមេឆ្លើយ 5xx (បន្ទុកលើស ឬកំពុងចាប់ផ្តើមឡើងវិញ)។
HTTP/2 problems between client, proxy and server.¦បញ្ហា HTTP/2 រវាង client, proxy និងម៉ាស៊ីនមេ។
Retry once; if the host returns 5xx check its status page.¦ព្យាយាមម្តង។ បើ host ឆ្លើយ 5xx ពិនិត្យទំព័រស្ថានភាព។
A Git lock file exists (index.lock)¦មានឯកសារ lock របស់ Git (index.lock)
Another Git process (an IDE, a GUI client, a background fetch) is still running.¦ដំណើរការ Git ផ្សេង (IDE, GUI, fetch ផ្ទៃក្រោយ) នៅដំណើរការ។
A previous Git process crashed or was killed and left the lock file behind.¦ដំណើរការ Git មុនគាំង ឬត្រូវបញ្ឈប់ ហើយបន្សល់ឯកសារ lock។
First make sure no Git is running (close IDE/Git GUI tabs, check the process list).¦ជាមុនធានាថាគ្មាន Git ដំណើរការ (បិទ IDE/Git GUI ពិនិត្យបញ្ជី process)។
Only if none is running, the lock is stale: remove exactly the file named in the message.¦លុះត្រាតែគ្មានដំណើរការ ទើប lock ហួសសម័យ៖ លុបតែឯកសារដែលសារបញ្ជាក់។
The index (staging area) is corrupted¦index (កន្លែង stage) ខូច
A crash or full disk interrupted a write to .git/index.¦ការគាំង ឬថាសពេញ បានរំខានការសរសេរ .git/index។
Antivirus or sync tools (cloud drives) touched .git.¦antivirus ឬឧបករណ៍ sync (cloud drive) បានប៉ះ .git។
Back up the folder first (copy it).¦បម្រុងទុកថតជាមុន (ចម្លង)។
A Git object is missing or corrupted¦object Git បាត់ ឬខូច
Disk errors, a crash during write, or a damaged copy of the folder.¦កំហុសថាស ការគាំងពេលសរសេរ ឬច្បាប់ចម្លងថតខូច។
A shallow or partial clone is missing objects that were not fetched.¦shallow ឬ partial clone ខ្វះ object ដែលមិនបានទាញ។
Back up the whole folder before trying anything.¦បម្រុងទុកថតទាំងមូលមុនសាកអ្វីទាំងអស់។
Submodule problem (missing mapping, not initialised or commit not found)¦បញ្ហា submodule (ខ្វះ mapping មិនបាន initialise ឬរក commit មិនឃើញ)
The submodule was not initialised after clone.¦submodule មិនបាន initialise ក្រោយ clone។
The parent points to a commit that was never pushed in the submodule, or you cannot access the submodule URL.¦repository មេចង្អុល commit ដែលមិនដែល push ក្នុង submodule ឬអ្នកចូល URL របស់ submodule មិនបាន។
If the commit was never pushed, push it from inside the submodule first, then commit the pointer in the parent.¦ប្រសិនបើ commit មិនដែល push សូម push ពីក្នុង submodule ជាមុន រួច commit ទ្រនិចក្នុង repository មេ។
Git LFS problem (not installed, no access or quota)¦បញ្ហា Git LFS (មិនបានដំឡើង គ្មានសិទ្ធិ ឬ quota)
Git LFS is not installed or its hooks are not set up on this machine.¦Git LFS មិនបានដំឡើង ឬ hook មិនបានរៀបចំលើម៉ាស៊ីននេះ។
The LFS server rejected your credentials, or the account is over the storage/bandwidth quota.¦ម៉ាស៊ីនមេ LFS បដិសេធ credential ឬគណនីលើស quota ផ្ទុក/bandwidth។
Files that should be LFS pointers were committed as normal files (or the reverse).¦ឯកសារដែលគួរជាទ្រនិច LFS ត្រូវបាន commit ជាឯកសារធម្មតា (ឬបញ្ច្រាស)។
For quota errors ask the repository owner to raise the quota or remove unused LFS objects.¦សម្រាប់កំហុស quota ស្នើម្ចាស់ repository បង្កើន quota ឬលុប object LFS មិនប្រើ។
A local Git hook stopped the command¦hook Git ក្នុងម៉ាស៊ីនបានបញ្ឈប់ពាក្យបញ្ជា
A hook (pre-commit, commit-msg, pre-push; often installed by husky or pre-commit) found a problem or could not run.¦hook (pre-commit, commit-msg, pre-push៖ ជាញឹកញាប់ដំឡើងដោយ husky ឬ pre-commit) រកឃើញបញ្ហា ឬដំណើរការមិនបាន។
The hook needs a tool (node, python) that is missing from PATH in this shell or GUI.¦hook ត្រូវការឧបករណ៍ (node, python) ដែលមិនមានក្នុង PATH នៃ shell ឬ GUI នេះ។
The hook file is not executable or has Windows line endings.¦ឯកសារ hook មិនមាន executable ឬមានចុងបន្ទាត់ Windows។
Read the hook's own output above the error: it names the failing check; fix that (format, lint, message).¦អានលទ្ធផល hook ខាងលើកំហុស៖ វាបញ្ជាក់ការត្រួតពិនិត្យដែលបរាជ័យ។ ជួសជុលវា (format, lint, សារ)។
If the tool is missing, install it or start Git from a shell where it is on PATH.¦ប្រសិនបើឧបករណ៍បាត់ ដំឡើងវា ឬចាប់ផ្តើម Git ពី shell ដែលមានវាក្នុង PATH។
Line ending conversion (LF versus CRLF)¦ការបំប្លែងចុងបន្ទាត់ (LF ធៀប CRLF)
Files committed with different endings produce whole-file diffs.¦ឯកសារ commit ដោយចុងបន្ទាត់ខុសគ្នាបង្កើត diff ទាំងឯកសារ។
File permission or executable-bit problem¦បញ្ហាសិទ្ធិឯកសារ ឬ executable bit
The folder or file is owned by another user (often after sudo), or locked by another program.¦ថត ឬឯកសារជារបស់អ្នកប្រើផ្សេង (ជាញឹកញាប់ក្រោយ sudo) ឬត្រូវកម្មវិធីផ្សេងចាក់សោ។
On Windows close the program that holds the file (IDE, antivirus).¦នៅលើ Windows បិទកម្មវិធីដែលកាន់ឯកសារ (IDE, antivirus)។
File names differ only by letter case on a case-insensitive file system¦ឈ្មោះឯកសារខុសគ្នាតែអក្សរធំតូច លើ file system មិនប្រកាន់អក្សរធំតូច
A rename that changes only the case is not noticed by Git on these systems.¦Git មិនកត់សម្គាល់ការប្តូរឈ្មោះដែលប្តូរតែអក្សរធំតូចលើប្រព័ន្ធទាំងនេះ។
The repository is cloned into a long base path.¦repository ត្រូវបាន clone ទៅផ្លូវមូលដ្ឋានវែង។
Shallow clone limits (history is truncated)¦ដែនកំណត់ shallow clone (ប្រវត្តិត្រូវកាត់)
The clone was made with --depth, so older commits, tags and merge bases are not present.¦clone បានធ្វើដោយ --depth ដូច្នេះ commit ចាស់ tag និង merge base មិនមាន។
A CI checkout is shallow by default.¦checkout របស់ CI ជា shallow តាមលំនាំដើម។
In CI set the checkout depth to 0 (full history) for jobs that need blame, describe or merge-base.¦ក្នុង CI កំណត់ depth របស់ checkout ជា 0 (ប្រវត្តិពេញ) សម្រាប់ job ដែលត្រូវការ blame, describe ឬ merge-base។
Steps to reproduce¦ជំហានបង្កើតបញ្ហាឡើងវិញ
Actual output (secrets masked)¦លទ្ធផលពិត (អាថ៌កំបាំងត្រូវបិទបាំង)
Already tried¦អ្វីដែលបានសាករួច
A short description of what it does.¦ការពិពណ៌នាខ្លីអំពីអ្វីដែលវាធ្វើ។
Table of contents¦មាតិកា
Contributing to my-project¦ការចូលរួមចំណែកក្នុង my-project
Thank you for helping. This page explains how to propose a change.¦អរគុណដែលបានជួយ។ ទំព័រនេះពន្យល់ពីរបៀបស្នើការផ្លាស់ប្តូរ។
Getting started¦ការចាប់ផ្តើម
Create a branch from the latest default branch:¦បង្កើតសាខាពីសាខាលំនាំដើមចុងក្រោយ៖
All tests must pass before you open a pull request.¦test ទាំងអស់ត្រូវជោគជ័យមុនបើក pull request។
Pull requests¦សំណើបញ្ចូលកូដ
Keep one topic per pull request; link the issue it closes.¦មួយ pull request មួយប្រធានបទ។ ភ្ជាប់ issue ដែលវាបិទ។
Describe what changed and how you tested it.¦ពិពណ៌នាអ្វីដែលបានប្តូរ និងរបៀបសាកល្បង។
Open an issue.¦បើក issue។
Security policy¦គោលការណ៍សុវត្ថិភាព
Supported versions¦កំណែដែលគាំទ្រ
Reporting a vulnerability¦ការរាយការណ៍ចំណុចខ្សោយ
Please do not open a public issue for security problems.¦សូមកុំបើក issue សាធារណៈសម្រាប់បញ្ហាសុវត្ថិភាព។
What to expect¦អ្វីដែលត្រូវរំពឹង
We acknowledge your report within 3 days.¦យើងទទួលស្គាល់របាយការណ៍ក្នុងរយៈពេល ៣ ថ្ងៃ។
We aim to publish a fix within 90 days, depending on severity, and credit you if you wish.¦យើងមានគោលដៅចេញការកែក្នុង ៩០ ថ្ងៃ អាស្រ័យលើភាពធ្ងន់ធ្ងរ ហើយផ្តល់កិត្តិយសបើអ្នកចង់។
Please allow us time to fix the issue before disclosing it publicly.¦សូមទុកពេលឱ្យយើងកែបញ្ហាមុនផ្សាយជាសាធារណៈ។
Our standard¦ស្តង់ដាររបស់យើង
We want a project where everyone can take part without harassment. We expect people to be respectful, welcome different views and experience levels, give and accept constructive feedback, and focus on what is best for the community.¦យើងចង់បានគម្រោងដែលគ្រប់គ្នាចូលរួមដោយគ្មានការបៀតបៀន។ យើងរំពឹងការគោរព ការទទួលទស្សនៈ និងបទពិសោធន៍ផ្សេងៗ ការផ្តល់ និងទទួលមតិស្ថាបនា ហើយផ្តោតលើអ្វីដែលល្អបំផុតសម្រាប់សហគមន៍។
Unacceptable behaviour¦អាកប្បកិរិយាមិនអាចទទួលយកបាន
Harassment, insults, threats or discriminatory language¦ការបៀតបៀន ជេរប្រមាថ គំរាមកំហែង ឬពាក្យរើសអើង
Publishing other people's private information¦ការផ្សាយព័ត៌មានឯកជនរបស់អ្នកដទៃ
Sustained disruption of discussions¦ការរំខានការពិភាក្សាជាបន្ត
Anything that would be inappropriate in a professional setting¦អ្វីដែលមិនសមរម្យក្នុងបរិយាកាសវិជ្ជាជីវៈ
This applies to all project spaces and to people representing the project in public.¦នេះអនុវត្តគ្រប់កន្លែងរបស់គម្រោង និងអ្នកតំណាងគម្រោងជាសាធារណៈ។
Generated from the list you gave; to list everyone who committed:¦បង្កើតពីបញ្ជីដែលអ្នកផ្តល់។ ដើម្បីរាយអ្នកដែលបាន commit ទាំងអស់៖
Maintainers review changes in their area. To become one, contribute regularly and ask an existing maintainer.¦អ្នកថែទាំពិនិត្យការផ្លាស់ប្តូរក្នុងផ្នែករបស់គេ។ ដើម្បីក្លាយជាអ្នកថែទាំ ចូលរួមទៀងទាត់ ហើយសួរអ្នកថែទាំ។
Open an issue with: the version, what you did, what you expected and what happened (logs without secrets).¦បើក issue ដោយមាន៖ កំណែ អ្វីដែលអ្នកធ្វើ អ្វីដែលរំពឹង និងអ្វីដែលកើត (log គ្មានអាថ៌កំបាំង)។
Support is provided on a best-effort basis.¦ការគាំទ្រផ្តល់តាមលទ្ធភាព។
Git setup of my-project¦ការរៀបចំ Git របស់ my-project
Everyday commands¦ពាក្យបញ្ជាប្រចាំថ្ងៃ
Setting up my-project¦ការរៀបចំ my-project
Create the repository¦បង្កើត repository
First commit¦commit ដំបូង
Protect the default branch: require pull requests, approvals and status checks; disallow force pushes.¦ការពារសាខាលំនាំដើម៖ តម្រូវ pull request ការអនុម័ត និង status check។ ហាម force push។
Add CI that runs the tests on every pull request.¦បន្ថែម CI ដែលដំណើរការ test លើគ្រប់ pull request។
How our team uses Git¦របៀបដែលក្រុមយើងប្រើ Git
Review for correctness, tests, security and readability; small pull requests get reviewed faster.¦ពិនិត្យភាពត្រឹមត្រូវ test សុវត្ថិភាព និងភាពងាយអាន។ pull request តូចត្រូវពិនិត្យលឿន។
No secrets in commits; if one leaks, rotate it first, then clean history.¦គ្មានអាថ៌កំបាំងក្នុង commit។ បើលេចធ្លាយ ប្តូរជាមុន រួចសម្អាតប្រវត្តិ។
Commit messages: see the commit convention guide.¦សារ commit៖ មើលមគ្គុទ្ទេសក៍អនុសញ្ញា commit។
Branch naming¦ការដាក់ឈ្មោះសាខា
Commit message convention¦អនុសញ្ញាសារ commit
Code review guide¦មគ្គុទ្ទេសក៍ពិនិត្យកូដ
Describe the why, how it was tested and anything risky; self-review the diff first.¦ពិពណ៌នាហេតុផល របៀបសាកល្បង និងចំណុចប្រថុយ។ ពិនិត្យ diff ខ្លួនឯងជាមុន។
Critique the code, not the person; ask questions before assuming.¦រិះគន់កូដ មិនមែនមនុស្ស។ សួរមុនសន្មត។
All conversations resolved, checks green, required approvals present.¦ការសន្ទនាទាំងអស់ដោះស្រាយ ការត្រួតពិនិត្យជោគជ័យ មានការអនុម័តចាំបាច់។
The author merges, unless the team agreed otherwise.¦អ្នកនិពន្ធ merge លើកលែងតែក្រុមព្រមព្រៀងផ្សេង។
Release management¦ការគ្រប់គ្រងការចេញផ្សាយ
Make sure CI is green on the release commit and the changelog is updated.¦ធានាថា CI ជោគជ័យលើ commit ចេញផ្សាយ ហើយ changelog បានកែ។
Tag the release:¦ដាក់ tag ការចេញផ្សាយ៖
Publish release notes from the changelog; attach build artifacts with checksums.¦ផ្សាយកំណត់ចំណាំចេញផ្សាយពី changelog។ ភ្ជាប់ build artifact ជាមួយ checksum។
Branch from the release tag, fix, test, tag a new patch version, then merge the fix back into the default branch.¦បង្កើតសាខាពី tag ចេញផ្សាយ កែ សាកល្បង ដាក់ tag patch ថ្មី រួច merge ការកែត្រឡប់ទៅសាខាលំនាំដើម។
Redeploy the previous tag. Never delete or move a published tag; publish a new version instead.¦ដាក់ tag មុនឱ្យប្រើឡើងវិញ។ កុំលុប ឬផ្លាស់ tag ដែលផ្សាយរួច។ ចេញកំណែថ្មីជំនួស។
Clone and set up¦Clone និងរៀបចំ
First change¦ការផ្លាស់ប្តូរដំបូង
Open a pull request, link the issue, and respond to review comments.¦បើក pull request ភ្ជាប់ issue ហើយឆ្លើយមតិពិនិត្យ។
Where to look¦កន្លែងត្រូវមើល
README.md, CONTRIBUTING.md, SECURITY.md and docs/GIT.md.¦README.md, CONTRIBUTING.md, SECURITY.md និង docs/GIT.md។
Repository migration¦ការផ្លាស់ប្តូរ repository
Announce a freeze date; list integrations (CI, webhooks, deploy keys, protected branches, issues).¦ប្រកាសថ្ងៃបង្កក។ រាយការតភ្ជាប់ (CI, webhook, deploy key, សាខាការពារ, issue)។
Take a backup you can restore from.¦ធ្វើការបម្រុងទុកដែលស្តារបាន។
Copy the history¦ចម្លងប្រវត្តិ
Cut over¦ប្តូរទៅថ្មី
Make the old repository read-only.¦ធ្វើឱ្យ repository ចាស់អានបានតែប៉ុណ្ណោះ។
Re-create CI secrets and webhooks (they do not migrate).¦បង្កើតអាថ៌កំបាំង CI និង webhook ឡើងវិញ (វាមិនផ្លាស់ទេ)។
Keep the old repository archived for a few weeks.¦រក្សា repository ចាស់ក្នុង archive ពីរបីសប្តាហ៍។
push --force overwrites the remote branch even when it has commits you do not have. Use --force-with-lease (with --force-if-includes) so a surprise commit stops the push.¦push --force សរសេរជាន់សាខា remote ទោះវាមាន commit ដែលអ្នកគ្មាន។ ប្រើ --force-with-lease (ជាមួយ --force-if-includes) ដើម្បីឱ្យ commit មិនរំពឹងបញ្ឈប់ push។
A URL contains a password or token. It lands in shell history and .git/config. Use SSH or a credential helper.¦URL មានពាក្យសម្ងាត់ ឬ token។ វាចូលក្នុងប្រវត្តិ shell និង .git/config។ ប្រើ SSH ឬ credential helper។
Recovery: The stash lives in the shared repository: git stash list shows it.¦ការស្តារ៖ stash នៅក្នុង repository រួម៖ git stash list បង្ហាញវា។
Needs Git 2.31 or newer.¦ត្រូវការ Git 2.31 ឬថ្មីជាង។
Needs Git 2.29 or newer.¦ត្រូវការ Git 2.29 ឬថ្មីជាង។
Backup of . (bundle). Run it yourself; nothing here is executed.¦បម្រុងទុក . (bundle)។ ដំណើរការដោយខ្លួនឯង។ គ្មានអ្វីត្រូវបានប្រតិបត្តិនៅទីនេះ។
What is in the bundle? (read-only; git bundle verify needs a repository, so it runs after the clone)¦តើមានអ្វីក្នុង bundle? (សម្រាប់តែអាន។ git bundle verify ត្រូវការ repository ដូច្នេះដំណើរការក្រោយ clone)
Restore, then check¦ស្តារ រួចពិនិត្យ
Is the mirror healthy? (read-only)¦តើ mirror ល្អទេ? (សម្រាប់តែអាន)
Point origin back at the real server¦ចង្អុល origin ត្រឡប់ទៅម៉ាស៊ីនមេពិត
A branch name must not start with a dash: Git would read it as an option.¦ឈ្មោះសាខាមិនត្រូវចាប់ផ្តើមដោយសញ្ញា dash៖ Git នឹងយល់ថាជាជម្រើស។
HEAD is reserved and cannot be a branch name.¦HEAD ត្រូវបានកក់ទុក មិនអាចជាឈ្មោះសាខាបានទេ។
HEAD is reserved¦HEAD ត្រូវបានកក់ទុក
Create and switch¦បង្កើត ហើយប្តូរទៅ
A rebase rewrote the branch: the push needs the lease (never a plain --force)¦rebase បានសរសេរសាខាឡើងវិញ៖ push ត្រូវការ lease (កុំប្រើ --force ធម្មតា)
subject does not start with a capital letter¦ប្រធានបទមិនចាប់ផ្តើមដោយអក្សរធំ
use the imperative mood: Add, Fix, Update¦ប្រើទម្រង់បញ្ជា៖ Add, Fix, Update
subject exceeds 72 characters¦ប្រធានបទលើស 72 តួអក្សរ
the second line must be blank¦បន្ទាត់ទីពីរត្រូវទទេ
The description should not end with a period.¦ការពិពណ៌នាមិនគួរបញ្ចប់ដោយសញ្ញាចុច។
The type should be lower case.¦ប្រភេទគួរជាអក្សរតូច។
The stash entry was NOT dropped, so nothing is lost.¦ធាតុ stash មិនត្រូវបានលុប ដូច្នេះគ្មានអ្វីបាត់។
Commit or stash them first, then apply again.¦Commit ឬ stash វាជាមុន រួច apply ម្តងទៀត។
Move them away, or apply with: git stash apply --include-untracked is not needed; remove or rename the file.¦ផ្លាស់វាចេញ។ មិនចាំបាច់ប្រើ git stash apply --include-untracked ទេ។ លុប ឬប្តូរឈ្មោះឯកសារ។
Pick a hash, then run this tool again with it to get the restore command.¦ជ្រើស hash រួចដំណើរការឧបករណ៍នេះម្តងទៀតដើម្បីទទួលពាក្យបញ្ជាស្តារ។
Inspect the candidate (read-only)¦ពិនិត្យបេក្ខជន (សម្រាប់តែអាន)
Turn it into a branch¦ធ្វើវាជាសាខា
plain http: traffic is not encrypted; use https or ssh¦http ធម្មតា៖ ចរាចរណ៍មិនអ៊ិនគ្រីប។ ប្រើ https ឬ ssh
starts with a dash: Git would read it as an option¦ចាប់ផ្តើមដោយ dash៖ Git នឹងយល់ថាជាជម្រើស
Create a local branch that tracks origin/feature/login¦បង្កើតសាខាក្នុងម៉ាស៊ីនដែលតាមដាន origin/feature/login
Create a local branch that tracks upstream/main¦បង្កើតសាខាក្នុងម៉ាស៊ីនដែលតាមដាន upstream/main
Defaults (local)¦លំនាំដើម (local)
Defaults (global)¦លំនាំដើម (global)
Kind    : delete the destination (push only)¦ប្រភេទ   : លុបគោលដៅ (សម្រាប់ push ប៉ុណ្ណោះ)
Force   : no¦Force   : ទេ
Deleting a remote ref: preview first with git push --dry-run, then run it. Same as git push --delete.¦ការលុប ref លើ remote៖ មើលជាមុនដោយ git push --dry-run រួចដំណើរការ។ ដូច git push --delete។
A pattern needs one asterisk on both sides.¦លំនាំត្រូវការផ្កាយមួយនៅសងខាង។
A refspec must not contain whitespace.¦refspec មិនត្រូវមានចន្លោះ។
Separate push URL (fetch keeps using the normal URL)¦URL push ដាច់ដោយឡែក (fetch នៅប្រើ URL ធម្មតា)
Extra push refspec (a bare git push then pushes it too)¦refspec push បន្ថែម (git push ទទេក៏ push វាដែរ)
Synchronise main with origin/main¦ធ្វើសមកាលកម្ម main ជាមួយ origin/main
Synchronise feature/login with origin/feature/login¦ធ្វើសមកាលកម្ម feature/login ជាមួយ origin/feature/login
Always prune on fetch¦prune ជានិច្ចពេល fetch
HTTP layer¦ស្រទាប់ HTTP
Behind a proxy¦នៅក្រោយ proxy
SSH layer¦ស្រទាប់ SSH
Trace Git's own view¦តាមដានទស្សនៈរបស់ Git
You confirmed that the target is empty and that mirroring may delete refs there.¦អ្នកបានបញ្ជាក់ថាគោលដៅទទេ ហើយ mirror អាចលុប ref នៅទីនោះ។
Push one tag¦Push tag មួយ
Local tags the remote does not have yet¦tag ក្នុងម៉ាស៊ីនដែល remote មិនទាន់មាន
Push every local tag (including experimental or wrong ones: check the dry run first)¦Push tag ក្នុងម៉ាស៊ីនទាំងអស់ (រួមទាំង tag សាកល្បង ឬខុស៖ ពិនិត្យ dry run ជាមុន)
Stable  : yes¦Stable  : បាទ/ចាស
Stable  : no (pre-release: sorts before 2.0.0)¦Stable  : ទេ (pre-release៖ តម្រៀបមុន 2.0.0)
Create the annotated tag¦បង្កើត annotated tag
Create the signed tag¦បង្កើត tag ចុះហត្ថលេខា
Development activity¦សកម្មភាពអភិវឌ្ឍន៍
`;
