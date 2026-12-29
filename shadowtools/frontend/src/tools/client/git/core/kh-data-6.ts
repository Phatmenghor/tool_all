/* Khmer for generated Git lines, part 6 (learning pages). */
export const KH_DATA_6 = String.raw`
Git is a distributed version control system: every clone holds the complete history, and almost every command works offline.¦Git ជាប្រព័ន្ធគ្រប់គ្រងកំណែចែកចាយ៖ clone នីមួយៗមានប្រវត្តិពេញ ហើយពាក្យបញ្ជាស្ទើរទាំងអស់ដំណើរការ offline។
Three areas: working directory, staging area (index) and repository.¦តំបន់បី៖ ថតធ្វើការ កន្លែង stage (index) និង repository។
History is a graph of immutable commits; branches and tags are movable or fixed names for commits.¦ប្រវត្តិជាក្រាហ្វនៃ commit មិនផ្លាស់ប្តូរ។ សាខា និង tag ជាឈ្មោះផ្លាស់ទី ឬថេរសម្រាប់ commit។
Nothing is shared until you push; nothing arrives until you fetch.¦គ្មានអ្វីចែករំលែកមុន push។ គ្មានអ្វីមកដល់មុន fetch។
Most mistakes before a push can be undone through the reflog.¦កំហុសភាគច្រើនមុន push អាចត្រឡប់វិញតាម reflog។
Creates a repository, stages a file, commits it and shows the history.¦បង្កើត repository, stage ឯកសារ commit ហើយបង្ហាញប្រវត្តិ។
The most used commands grouped by task: start, change, inspect, branch, share and undo.¦ពាក្យបញ្ជាប្រើញឹកបំផុតចាត់តាមការងារ៖ ចាប់ផ្តើម កែ ពិនិត្យ សាខា ចែករំលែក និងត្រឡប់វិញ។
Short status, the command list and the built-in help.¦ស្ថានភាពខ្លី បញ្ជីពាក្យបញ្ជា និងជំនួយដែលមានស្រាប់។
A repository is the .git directory (objects, refs, config, hooks) plus the working tree it manages.¦repository គឺថត .git (object, ref, config, hook) បូក working tree ដែលវាគ្រប់គ្រង។
Deleting the .git directory deletes the history, not your files.¦ការលុបថត .git លុបប្រវត្តិ មិនមែនឯកសាររបស់អ្នក។
Repository-level settings live in .git/config; they override global ones.¦ការកំណត់កម្រិត repository នៅ .git/config។ វាបដិសេធការកំណត់ global។
Lists the .git folder and shows a normal repository next to a bare one.¦រាយថត .git ហើយបង្ហាញ repository ធម្មតាក្បែរ bare។
The working directory is the checked-out files you edit. Git compares it with the index and with HEAD.¦ថតធ្វើការគឺឯកសារ checkout ដែលអ្នកកែ។ Git ប្រៀបធៀបវាជាមួយ index និង HEAD។
Files are untracked, modified or unchanged.¦ឯកសារជា untracked, modified ឬ unchanged។
Edits a file, sees it as modified, then restores the committed version.¦កែឯកសារ ឃើញជា modified រួចស្តារកំណែដែល commit។
The staging area (index) holds the exact snapshot the next commit will record.¦កន្លែង stage (index) ផ្ទុក snapshot ច្បាស់លាស់ដែល commit បន្ទាប់នឹងកត់ត្រា។
Stages one of two files, inspects it, then unstages it.¦Stage ឯកសារមួយក្នុងពីរ ពិនិត្យ រួច unstage។
Git stores four kinds of objects, each named by the hash of its content: blob, tree, commit and annotated tag.¦Git រក្សា object បួនប្រភេទ ដាក់ឈ្មោះតាម hash មាតិកា៖ blob, tree, commit និង annotated tag។
A blob is file content, a tree is a directory listing, a commit points to one tree and its parents.¦blob ជាមាតិកាឯកសារ tree ជាបញ្ជីថត commit ចង្អុល tree មួយ និងមេរបស់វា។
Same content gives the same hash, so identical files are stored once.¦មាតិកាដូចគ្នាឱ្យ hash ដូចគ្នា ដូច្នេះឯកសារដូចគ្នារក្សាតែម្តង។
Objects are immutable: changing anything makes a new object.¦object មិនអាចកែ៖ ការផ្លាស់ប្តូរបង្កើត object ថ្មី។
Prints the type of HEAD, the commit object and its tree.¦បោះពុម្ពប្រភេទ HEAD, object commit និង tree របស់វា។
A commit is a snapshot with an author, a time, a message and its parent commits.¦commit ជា snapshot មានអ្នកនិពន្ធ ពេលវេលា សារ និង commit មេ។
Write the subject in the imperative, under about 72 characters, and explain why in the body.¦សរសេរប្រធានបទជាទម្រង់បញ្ជា ក្រោមប្រហែល 72 តួ ហើយពន្យល់ហេតុផលក្នុង body។
Commits with a subject and body, then amends the subject.¦commit មានប្រធានបទ និង body រួច amend ប្រធានបទ។
A branch is a movable name that points to a commit and advances with each new commit on it.¦សាខាជាឈ្មោះផ្លាស់ទីបាន ចង្អុល commit ហើយទៅមុខតាម commit ថ្មី។
Branches are cheap: 41 bytes of file content each.¦សាខាថោក៖ មាតិកាឯកសារតែ 41 byte។
Creates a branch with one extra commit; -d refuses to delete it because it is not merged.¦បង្កើតសាខាមាន commit បន្ថែមមួយ។ -d បដិសេធលុបព្រោះមិនទាន់ merge។
HEAD is the pointer to what you have checked out: normally a branch, which points to a commit.¦HEAD ជាទ្រនិចទៅអ្វីដែលអ្នក checkout៖ ជាធម្មតាសាខា ដែលចង្អុល commit។
Detached HEAD means HEAD points straight at a commit; new commits are not on any branch.¦Detached HEAD មានន័យថា HEAD ចង្អុល commit ផ្ទាល់។ commit ថ្មីមិននៅលើសាខាណា។
Detaches HEAD at the previous commit, then saves that position as a branch.¦Detach HEAD នៅ commit មុន រួចរក្សាទីតាំងនោះជាសាខា។
A tag names one commit permanently, usually a release. Annotated tags store a message, author and optional signature.¦tag ដាក់ឈ្មោះ commit មួយជាអចិន្ត្រៃយ៍ ជាធម្មតាការចេញផ្សាយ។ annotated tag រក្សាសារ អ្នកនិពន្ធ និងហត្ថលេខា (ស្រេចចិត្ត)។
Never move a published tag; publish a new version instead.¦កុំផ្លាស់ tag ដែលផ្សាយរួច។ ចេញកំណែថ្មីជំនួស។
Creates an annotated tag, lists tags and describes HEAD from it.¦បង្កើត annotated tag រាយ tag ហើយ describe HEAD ពីវា។
Never put a password or token in the URL; use SSH or a credential helper.¦កុំដាក់ពាក្យសម្ងាត់ ឬ token ក្នុង URL។ ប្រើ SSH ឬ credential helper។
Uses a local bare repository as the remote, pushes and shows tracking.¦ប្រើ bare repository ក្នុងម៉ាស៊ីនជា remote, push ហើយបង្ហាញ tracking។
Pushes HEAD to a differently named remote branch and shows the default fetch refspec.¦Push HEAD ទៅសាខា remote ឈ្មោះផ្សេង ហើយបង្ហាញ refspec fetch លំនាំដើម។
Both branches moved, so Git creates a merge commit.¦សាខាទាំងពីរបានផ្លាស់ ដូច្នេះ Git បង្កើត merge commit។
Rewrite only commits nobody else has: never rebase a shared branch.¦សរសេរឡើងវិញតែ commit ដែលគ្មាននរណាមាន៖ កុំ rebase សាខារួម។
Moves the topic commit after main's new commit: the history is a straight line.¦ផ្លាស់ commit របស់ topic ទៅក្រោយ commit ថ្មីរបស់ main៖ ប្រវត្តិជាបន្ទាត់ត្រង់។
Reset rewrites history: do not reset published commits.¦Reset សរសេរប្រវត្តិឡើងវិញ៖ កុំ reset commit ដែលផ្សាយរួច។
Reverting a revert re-applies the change.¦revert លើ revert អនុវត្តការផ្លាស់ប្តូរឡើងវិញ។
The bad commit stays in history; a new commit removes its effect.¦commit អាក្រក់នៅក្នុងប្រវត្តិ។ commit ថ្មីដកផលរបស់វា។
Typical use: a hotfix on a release branch.¦ការប្រើទូទៅ៖ hotfix លើសាខា release។
Copies the fix from main to the release branch and records the source id.¦ចម្លងការកែពី main ទៅសាខា release ហើយកត់លេខប្រភព។
A conflict on pop keeps the stash so nothing is lost.¦ជម្លោះពេល pop រក្សា stash ដូច្នេះគ្មានអ្វីបាត់។
Shelves a change, the tree is clean, then the change returns.¦ទុកការផ្លាស់ប្តូរមួយអន្លើ tree ស្អាត រួចការផ្លាស់ប្តូរត្រឡប់មកវិញ។
The reflog is a local journal of where HEAD and each branch pointed. It is the main way to recover lost commits.¦reflog ជាកំណត់ហេតុក្នុងម៉ាស៊ីនថា HEAD និងសាខាចង្អុលទៅណា។ វាជាវិធីចម្បងស្តារ commit ដែលបាត់។
Entries expire after 90 days (30 for unreachable ones) by default.¦ធាតុផុតកំណត់ក្រោយ ៩០ ថ្ងៃ (៣០ សម្រាប់ទៅមិនដល់) តាមលំនាំដើម។
It is local: it is not pushed and not cloned.¦វាមានតែក្នុងម៉ាស៊ីន៖ មិន push មិន clone។
A hard reset drops a commit; the reflog finds it and a branch saves it.¦hard reset បោះ commit។ reflog រកវាឃើញ ហើយសាខារក្សាវា។
Mark one good and one bad commit, then test each suggested commit.¦សម្គាល់ commit ល្អមួយ និងអាក្រក់មួយ រួចសាកល្បង commit ដែលស្នើ។
The script reports a commit as bad when the file bug exists; bisect names the first such commit (c4).¦script រាយការណ៍ commit អាក្រក់ពេលមានឯកសារ bug។ bisect ប្រាប់ commit ដំបូងបែបនោះ (c4)។
Compares the working tree, then two commits, also word by word.¦ប្រៀបធៀប working tree រួច commit ពីរ ទាំងតាមពាក្យផង។
Never apply a patch from an untrusted source without reading it.¦កុំអនុវត្ត patch ពីប្រភពមិនទុកចិត្តដោយមិនអាន។
Exports the last commit as a patch and applies it in a second repository.¦នាំចេញ commit ចុងក្រោយជា patch ហើយអនុវត្តក្នុង repository ទីពីរ។
Use it to find context, not to assign fault.¦ប្រើដើម្បីរកបរិបទ មិនមែនបន្ទោស។
Each line is attributed to the commit that last changed it.¦បន្ទាត់នីមួយៗភ្ជាប់ទៅ commit ដែលកែចុងក្រោយ។
Shows the attributes the three paths receive.¦បង្ហាញ attribute ដែលផ្លូវបីទទួល។
Never store tokens in config files.¦កុំរក្សា token ក្នុងឯកសារ config។
Sets an alias and shows where each value comes from.¦កំណត់ alias ហើយបង្ហាញប្រភពតម្លៃនីមួយៗ។
Server-side hooks (pre-receive) enforce rules for everyone.¦hook លើម៉ាស៊ីនមេ (pre-receive) អនុវត្តច្បាប់ចំពោះគ្រប់គ្នា។
A shared commit-msg hook rejects one message and accepts another.¦hook commit-msg រួមបដិសេធសារមួយ ហើយទទួលសារមួយទៀត។
Git LFS replaces large files with small pointer files in Git and stores the real content on an LFS server.¦Git LFS ជំនួសឯកសារធំដោយឯកសារទ្រនិចតូច ហើយរក្សាមាតិកាពិតលើម៉ាស៊ីនមេ LFS។
Hosts limit LFS storage and bandwidth.¦host កំណត់ទំហំផ្ទុក និង bandwidth របស់ LFS។
A submodule embeds another repository at a fixed commit inside yours.¦submodule បង្កប់ repository ផ្សេងនៅ commit ថេរក្នុង repository អ្នក។
The parent records a commit id, not a branch: updating the submodule is a new commit in the parent.¦repository មេកត់លេខ commit មិនមែនសាខា៖ ការកែ submodule ជា commit ថ្មីក្នុងមេ។
Only use URLs you trust: a submodule URL runs through Git's transport.¦ប្រើតែ URL ដែលទុកចិត្ត៖ URL របស់ submodule ដំណើរការតាម transport របស់ Git។
Adds a local repository as a submodule (the file protocol is enabled for this one command only).¦បន្ថែម repository ក្នុងម៉ាស៊ីនជា submodule (បើក protocol file សម្រាប់ពាក្យបញ្ជានេះប៉ុណ្ណោះ)។
Contributors need no special commands to clone: the code is simply there.¦អ្នកចូលរួមមិនត្រូវការពាក្យបញ្ជាពិសេសពេល clone៖ កូដមាននៅទីនោះស្រាប់។
Imports lib into vendor/lib as ordinary files.¦នាំ lib ចូល vendor/lib ជាឯកសារធម្មតា។
A branch can be checked out in only one worktree at a time.¦សាខាមួយ checkout បានតែក្នុង worktree មួយម្តង។
Handy for reviewing a pull request without stashing.¦ងាយស្រួលពិនិត្យ pull request ដោយមិន stash។
Creates and removes a second working folder on a new branch.¦បង្កើត ហើយលុបថតធ្វើការទីពីរលើសាខាថ្មី។
SSH authentication proves who you are with a key pair: the private key stays on your machine, the public key goes to the Git host.¦SSH បញ្ជាក់អត្តសញ្ញាណដោយគូសោ៖ សោឯកជននៅលើម៉ាស៊ីន សោសាធារណៈទៅ Git host។
Verify the host key fingerprint the first time you connect.¦ផ្ទៀងផ្ទាត់ស្នាមម្រាមដៃសោ host ពេលភ្ជាប់លើកដំបូង។
Creates a throw-away key in a temporary folder, prints its fingerprint and deletes it. For a real key use a passphrase.¦បង្កើតសោបណ្តោះអាសន្ន បោះពុម្ពស្នាមម្រាមដៃ រួចលុប។ សោពិតប្រើ passphrase។
Register the same public key on your host as a signing key to get a Verified badge.¦ចុះឈ្មោះសោសាធារណៈដដែលលើ host ជា signing key ដើម្បីទទួលស្លាក Verified។
A signature proves the key, not that the code is safe.¦ហត្ថលេខាបញ្ជាក់សោ មិនបញ្ជាក់ថាកូដមានសុវត្ថិភាពទេ។
Signs a commit with a throw-away SSH key and verifies it locally.¦ចុះហត្ថលេខា commit ដោយសោ SSH បណ្តោះអាសន្ន ហើយផ្ទៀងផ្ទាត់ក្នុងម៉ាស៊ីន។
Other common types: docs, style, refactor, perf, test, build, ci, chore, revert.¦ប្រភេទទូទៅផ្សេង៖ docs, style, refactor, perf, test, build, ci, chore, revert។
Two conforming commits; the second one is a breaking change (major bump).¦commit ត្រឹមត្រូវពីរ។ ទីពីរជា breaking change (major bump)។
Semantic Versioning 2.0.0 numbers releases MAJOR.MINOR.PATCH: incompatible change, compatible feature, compatible fix.¦Semantic Versioning 2.0.0 ដាក់លេខ MAJOR.MINOR.PATCH៖ ការផ្លាស់ប្តូរមិនត្រូវគ្នា មុខងារត្រូវគ្នា ការកែត្រូវគ្នា។
Version 0.y.z means anything may change.¦កំណែ 0.y.z មានន័យថាអ្វីៗអាចផ្លាស់ប្តូរ។
Never change a released version: publish a new one.¦កុំកែកំណែដែលចេញរួច៖ ចេញថ្មី។
Releases are tagged on main and merged back to develop.¦ការចេញផ្សាយដាក់ tag លើ main ហើយ merge ត្រឡប់ទៅ develop។
Heavier than continuous delivery needs; its author notes this for web apps.¦ធ្ងន់ជាងអ្វីដែល continuous delivery ត្រូវការ។ អ្នកនិពន្ធបានកត់សម្រាប់ web app។
One feature goes through develop and a release branch to a tagged main.¦មុខងារមួយឆ្លង develop និងសាខា release ទៅ main មាន tag។
One long-lived branch only.¦សាខាអាយុវែងតែមួយ។
Branch names describe the work; commits are pushed early so others can see them.¦ឈ្មោះសាខាពិពណ៌នាការងារ។ push commit ឆាប់ឱ្យអ្នកដទៃឃើញ។
Branch, push, merge into main. On a real host the merge happens in the pull request.¦បង្កើតសាខា push ហើយ merge ទៅ main។ លើ host ពិត merge ធ្វើក្នុង pull request។
Merge requests link to issues and run CI before merge.¦merge request ភ្ជាប់ issue ហើយដំណើរការ CI មុន merge។
A change reaches production only by fast-forwarding through staging.¦ការផ្លាស់ប្តូរដល់ production តែតាម fast-forward ឆ្លង staging។
Needs fast automated tests and small changes.¦ត្រូវការ test ស្វ័យប្រវត្តិលឿន និងការផ្លាស់ប្តូរតូច។
Release from trunk or from short-lived release branches.¦ចេញផ្សាយពី trunk ឬសាខា release អាយុខ្លី។
Merge conflicts shrink because branches live hours, not weeks.¦ជម្លោះថយ ព្រោះសាខារស់ជាម៉ោង មិនមែនសប្តាហ៍។
Three tiny branches live for seconds and fast-forward into main; the history stays linear.¦សាខាតូចបីរស់ពីរបីវិនាទី ហើយ fast-forward ទៅ main។ ប្រវត្តិនៅត្រង់។
Pin third-party actions to a commit SHA for supply-chain safety.¦ខ្ទាស់ action ភាគីទីបីទៅ commit SHA ដើម្បីសុវត្ថិភាព supply-chain។
A minimal workflow with read-only permissions (validate YAML with the YAML tools).¦workflow អប្បបរមាមានសិទ្ធិអានប៉ុណ្ណោះ (ផ្ទៀងផ្ទាត់ YAML ដោយឧបករណ៍ YAML)។
Masked and protected variables keep secrets out of logs and unprotected branches.¦អថេរបិទបាំង និងការពារ រក្សាអាថ៌កំបាំងឱ្យឆ្ងាយពី log និងសាខាមិនការពារ។
Validate with the CI Lint tool before pushing.¦ផ្ទៀងផ្ទាត់ដោយ CI Lint មុន push។
Test on every pipeline; deploy only on the default branch.¦សាកល្បងគ្រប់ pipeline។ deploy តែលើសាខាលំនាំដើម។
Keep the Jenkinsfile in the repository (pipeline as code).¦រក្សា Jenkinsfile ក្នុង repository (pipeline ជាកូដ)។
Multibranch pipelines create a job per branch and pull request.¦Multibranch pipeline បង្កើត job ក្នុងមួយសាខា និង pull request។
A minimal declarative pipeline with one stage.¦declarative pipeline អប្បបរមាមួយ stage។
GitOps keeps the desired state of infrastructure in Git; an agent such as Argo CD or Flux continuously makes the cluster match it.¦GitOps រក្សាស្ថានភាពដែលចង់បាននៃ infrastructure ក្នុង Git។ agent ដូច Argo CD ឬ Flux ធ្វើឱ្យ cluster ត្រូវតាមជាបន្ត។
The cluster pulls from Git; CI does not need cluster credentials.¦cluster ទាញពី Git។ CI មិនត្រូវការ credential របស់ cluster។
Keep secrets out of Git (sealed secrets, external secret stores).¦រក្សាអាថ៌កំបាំងក្រៅ Git (sealed secrets, ឃ្លាំងអាថ៌កំបាំងខាងក្រៅ)។
The desired state is a file; changing the image tag in a pull request is the deployment.¦ស្ថានភាពចង់បានជាឯកសារ។ ការប្តូរ image tag ក្នុង pull request ជាការ deploy។
Protect a repository by keeping secrets out, controlling who can change protected branches and verifying what you build.¦ការពារ repository ដោយរក្សាអាថ៌កំបាំងក្រៅ គ្រប់គ្រងអ្នកកែសាខាការពារ និងផ្ទៀងផ្ទាត់អ្វីដែល build។
A secret that was ever committed is compromised: revoke and rotate it first, then clean history.¦អាថ៌កំបាំងដែលធ្លាប់ commit គឺលេចធ្លាយ៖ ដកហូត ហើយប្តូរជាមុន រួចសម្អាតប្រវត្តិ។
Enable secret scanning and push protection; add a pre-commit scanner.¦បើក secret scanning និង push protection។ បន្ថែម scanner ពេល pre-commit។
Protect the default branch: reviews, status checks, no force pushes.¦ការពារសាខាលំនាំដើម៖ ការពិនិត្យ status check គ្មាន force push។
Use SSH or credential helpers; never put tokens in remote URLs.¦ប្រើ SSH ឬ credential helper។ កុំដាក់ token ក្នុង URL របស់ remote។
The .gitignore keeps the secret file out of the commit (the value here is fake).¦.gitignore រក្សាឯកសារអាថ៌កំបាំងក្រៅ commit (តម្លៃនេះជាតម្លៃក្លែង)។
Packs loose objects and verifies the repository.¦វេចខ្ចប់ loose object ហើយផ្ទៀងផ្ទាត់ repository។
Deleted branch: find its tip in the reflog and re-create the branch.¦សាខាដែលលុប៖ រក tip ក្នុង reflog ហើយបង្កើតសាខាឡើងវិញ។
Deletes a branch with -D, then re-creates it from the reflog.¦លុបសាខាដោយ -D រួចបង្កើតឡើងវិញពី reflog។
Git is distributed (full history in every clone); Subversion is centralised (history lives on the server).¦Git ចែកចាយ (clone នីមួយៗមានប្រវត្តិពេញ)។ Subversion ប្រមូលផ្តុំ (ប្រវត្តិនៅម៉ាស៊ីនមេ)។
Git commits and branches work offline; SVN needs the server for most actions.¦commit និងសាខា Git ដំណើរការ offline។ SVN ត្រូវការម៉ាស៊ីនមេស្ទើរគ្រប់សកម្មភាព។
SVN fits very large binary assets and path-based permissions; Git needs LFS or partial clones for that.¦SVN សមនឹងឯកសារ binary ធំ និងសិទ្ធិតាមផ្លូវ។ Git ត្រូវការ LFS ឬ partial clone។
A clone carries the full history: the second log equals the first, with no server involved.¦clone មានប្រវត្តិពេញ៖ log ទីពីរដូចទីមួយ ដោយគ្មានម៉ាស៊ីនមេ។
Git is the open-source version control tool; GitHub is a hosting service built around Git that adds pull requests, issues, Actions and access control.¦Git ជាឧបករណ៍គ្រប់គ្រងកំណែ open-source។ GitHub ជាសេវា host ជុំវិញ Git ដែលបន្ថែម pull request, issue, Actions និងការគ្រប់គ្រងសិទ្ធិ។
You can use Git with no host at all, or with GitLab, Bitbucket, Gitea or your own server.¦អ្នកអាចប្រើ Git ដោយគ្មាន host ឬជាមួយ GitLab, Bitbucket, Gitea ឬម៉ាស៊ីនមេផ្ទាល់ខ្លួន។
Pull requests, issues and Actions are GitHub features, not Git features.¦pull request, issue និង Actions ជាមុខងាររបស់ GitHub មិនមែនរបស់ Git។
A repository works fully with no remote: Git does not need GitHub.¦repository ដំណើរការពេញលេញដោយគ្មាន remote៖ Git មិនត្រូវការ GitHub។
Both host Git repositories with code review and CI/CD. GitHub is larger for open source; GitLab ships one integrated DevOps platform and is easy to self-host.¦ទាំងពីរ host repository Git មានការពិនិត្យកូដ និង CI/CD។ GitHub ធំជាងសម្រាប់ open source។ GitLab ជាវេទិកា DevOps រួម ហើយងាយ self-host។
Terms differ: pull request vs merge request, Actions vs GitLab CI, Gists vs Snippets.¦ពាក្យខុសគ្នា៖ pull request និង merge request, Actions និង GitLab CI, Gists និង Snippets។
Check current pricing, limits and licences on each site: they change.¦ពិនិត្យតម្លៃ ដែនកំណត់ និងអាជ្ញាបណ្ណបច្ចុប្បន្នលើគេហទំព័រនីមួយៗ៖ វាផ្លាស់ប្តូរ។
The files each platform looks for; both read CODEOWNERS.¦ឯកសារដែលវេទិកានីមួយៗស្វែងរក។ ទាំងពីរអាន CODEOWNERS។
GitHub is the largest open-source community; Bitbucket integrates tightly with Jira and Atlassian tools.¦GitHub ជាសហគមន៍ open-source ធំបំផុត។ Bitbucket ភ្ជាប់ជិតស្និទ្ធជាមួយ Jira និង Atlassian។
The Bitbucket CI file name next to the GitHub one shown in the GitHub vs GitLab page.¦ឈ្មោះឯកសារ CI របស់ Bitbucket ក្បែររបស់ GitHub ក្នុងទំព័រ GitHub ធៀប GitLab។
Merge joins histories and keeps them as they happened; rebase rewrites your commits on a new base for a linear history.¦Merge ភ្ជាប់ប្រវត្តិ ហើយរក្សាតាមដែលកើត។ rebase សរសេរ commit ឡើងវិញលើ base ថ្មីឱ្យប្រវត្តិត្រង់។
Golden rule: never rebase commits others already have.¦ច្បាប់មាស៖ កុំ rebase commit ដែលអ្នកដទៃមានរួច។
Rebase your own branch onto main before opening a pull request; merge into shared branches.¦Rebase សាខាខ្លួនលើ main មុនបើក pull request។ ប្រើ merge ចូលសាខារួម។
The same work shown both ways: a merge commit versus a straight line.¦ការងារដដែលបង្ហាញពីរបែប៖ merge commit ធៀបបន្ទាត់ត្រង់។
Reset moves a branch back, erasing commits from it; revert adds a new commit that cancels an old one.¦Reset ផ្លាស់សាខាថយក្រោយ លុប commit ចេញ។ revert បន្ថែម commit ថ្មីលុបចោលផលចាស់។
Published history: revert. Private, local mistakes: reset.¦ប្រវត្តិផ្សាយរួច៖ revert។ កំហុសឯកជនក្នុងម៉ាស៊ីន៖ reset។
Revert adds a commit (3 total); reset removes two commits from the branch.¦revert បន្ថែម commit (សរុប 3)។ reset ដក commit ពីរចេញពីសាខា។
Fetch is always safe: it never touches your work.¦Fetch សុវត្ថិភាពជានិច្ច៖ មិនប៉ះការងាររបស់អ្នក។
Clone b fetches first (its main is unchanged), then merges what it saw.¦Clone b fetch ជាមុន (main មិនផ្លាស់) រួច merge អ្វីដែលឃើញ។
Both commands change branches; switch cannot overwrite files by accident.¦ពាក្យបញ្ជាទាំងពីរប្តូរសាខា។ switch មិនសរសេរជាន់ឯកសារដោយចៃដន្យ។
Both discard uncommitted edits of that file for good.¦ទាំងពីរបោះបង់ការកែមិនទាន់ commit នៃឯកសារនោះជាអចិន្ត្រៃយ៍។
Unstages the edit, then discards it.¦Unstage ការកែ រួចបោះបង់។
A commit is permanent, named and shareable; a stash is a private, temporary shelf for unfinished work.¦commit អចិន្ត្រៃយ៍ មានឈ្មោះ និងចែករំលែកបាន។ stash ជាកន្លែងទុកឯកជនបណ្តោះអាសន្នសម្រាប់ការងារមិនចប់។
For anything you want to keep, make a WIP commit on a branch; stashes are easy to forget.¦អ្វីដែលចង់រក្សា ធ្វើ WIP commit លើសាខា។ stash ងាយភ្លេច។
The same unfinished change shelved with stash, then saved on a branch.¦ការផ្លាស់ប្តូរមិនចប់ដដែលទុកដោយ stash រួចរក្សាលើសាខា។
Both fold a commit into an earlier one during an interactive rebase. squash keeps and lets you edit both messages; fixup discards the folded message.¦ទាំងពីរបញ្ចូល commit ទៅ commit មុនក្នុង interactive rebase។ squash រក្សា និងឱ្យកែសារទាំងពីរ។ fixup បោះបង់សារ។
Do this only on commits you have not shared.¦ធ្វើនេះតែលើ commit ដែលមិនទាន់ចែករំលែក។
The fixup commit is folded into 'add b' automatically.¦commit fixup បញ្ចូលទៅ 'add b' ស្វ័យប្រវត្តិ។
Merge brings a whole line of history; cherry-pick copies selected commits as new commits.¦Merge នាំខ្សែប្រវត្តិទាំងមូល។ cherry-pick ចម្លង commit ដែលជ្រើសជា commit ថ្មី។
Cherry-picked commits have new ids; a later merge can show them twice or conflict.¦commit cherry-pick មានលេខថ្មី។ merge ក្រោយអាចបង្ហាញពីរដង ឬជម្លោះ។
Only the first feature commit reaches main.¦មានតែ commit feature ទីមួយដល់ main។
A background fetch can move the lease forward: fetch explicitly and look before forcing.¦fetch ផ្ទៃក្រោយអាចរំកិល lease៖ fetch ដោយផ្ទាល់ ហើយមើលមុន force។
Never force push to protected shared branches.¦កុំ force push ទៅសាខារួមការពារ។
Clone b pushes first, so the lease check protects its commit from a's amended history.¦Clone b push ជាមុន ដូច្នេះ lease ការពារ commit របស់វាពីប្រវត្តិ amend របស់ a។
HTTPS works through almost any firewall and uses tokens; SSH uses a key pair and is convenient once set up.¦HTTPS ឆ្លង firewall ស្ទើរទាំងអស់ ហើយប្រើ token។ SSH ប្រើគូសោ ហើយងាយស្រួលក្រោយរៀបចំ។
Passwords are no longer accepted for Git over HTTPS on major hosts: use a token or Git Credential Manager.¦host ធំៗលែងទទួលពាក្យសម្ងាត់សម្រាប់ Git តាម HTTPS៖ ប្រើ token ឬ Git Credential Manager។
Switches a remote from HTTPS to SSH (no network is used).¦ប្តូរ remote ពី HTTPS ទៅ SSH (មិនប្រើបណ្តាញ)។
A submodule links to another repository at a commit; a subtree copies that repository's files into yours.¦submodule ភ្ជាប់ repository ផ្សេងនៅ commit មួយ។ subtree ចម្លងឯកសាររបស់វាចូល repository អ្នក។
Submodules keep histories separate but need extra commands for every contributor.¦submodule រក្សាប្រវត្តិដាច់គ្នា តែអ្នកចូលរួមត្រូវការពាក្យបញ្ជាបន្ថែម។
Subtrees are transparent to contributors but make your history larger.¦subtree មិនប៉ះពាល់អ្នកចូលរួម តែធ្វើឱ្យប្រវត្តិធំជាង។
A monorepo keeps many projects in one repository; multi-repo gives each project its own. Neither is universally better.¦monorepo រក្សាគម្រោងច្រើនក្នុង repository មួយ។ multi-repo ឱ្យគម្រោងនីមួយៗមានផ្ទាល់ខ្លួន។ គ្មានមួយល្អជាងគ្រប់ករណី។
Sparse checkout shows only services/api from a larger repository.¦Sparse checkout បង្ហាញតែ services/api ពី repository ធំ។
Git Flow organises work in long-lived branches for scheduled releases; trunk-based development integrates into one branch continuously.¦Git Flow រៀបការងារក្នុងសាខាអាយុវែងសម្រាប់ការចេញផ្សាយតាមកាលវិភាគ។ trunk-based បញ្ចូលទៅសាខាតែមួយជាបន្ត។
Choose Git Flow when you ship numbered versions and support several at once.¦ជ្រើស Git Flow ពេលចេញកំណែមានលេខ ហើយគាំទ្រច្រើនក្នុងពេលតែមួយ។
Choose trunk-based when you deploy continuously and have strong automated tests.¦ជ្រើស trunk-based ពេល deploy ជាបន្ត ហើយមាន test ស្វ័យប្រវត្តិរឹងមាំ។
Git Flow starts with two permanent branches; trunk-based keeps one.¦Git Flow ចាប់ផ្តើមដោយសាខាអចិន្ត្រៃយ៍ពីរ។ trunk-based រក្សាមួយ។
Small, focused commits with clear messages, frequent integration and a clean working tree make history useful.¦commit តូចចំគោលដៅ សារច្បាស់ ការបញ្ចូលញឹក និង working tree ស្អាត ធ្វើឱ្យប្រវត្តិមានប្រយោជន៍។
Never commit generated files, dependencies or secrets: use .gitignore.¦កុំ commit ឯកសារបង្កើត dependency ឬអាថ៌កំបាំង៖ ប្រើ .gitignore។
Run tests before you push.¦ដំណើរការ test មុន push។
Inspect the change before staging and committing it.¦ពិនិត្យការផ្លាស់ប្តូរមុន stage និង commit។
Agree on a branching model, a merge strategy and a review process, and enforce them with branch protection.¦ព្រមព្រៀងលើគំរូសាខា យុទ្ធសាស្ត្រ merge និងដំណើរការពិនិត្យ ហើយអនុវត្តដោយការការពារសាខា។
Short-lived branches and small pull requests get reviewed faster and conflict less.¦សាខាអាយុខ្លី និង pull request តូច ពិនិត្យលឿន និងជម្លោះតិច។
CODEOWNERS routes reviews to the right people automatically.¦CODEOWNERS បញ្ជូនការពិនិត្យទៅមនុស្សត្រឹមត្រូវស្វ័យប្រវត្តិ។
Write the rules down (CONTRIBUTING.md) and keep them short.¦សរសេរច្បាប់ (CONTRIBUTING.md) ហើយរក្សាឱ្យខ្លី។
A minimal CODEOWNERS file: the last matching rule wins.¦ឯកសារ CODEOWNERS អប្បបរមា៖ ច្បាប់ត្រូវគ្នាចុងក្រោយឈ្នះ។
Keep credentials out of repositories, authenticate with keys or short-lived tokens, verify certificates and sign what you release.¦រក្សា credential ក្រៅ repository ផ្ទៀងផ្ទាត់ដោយសោ ឬ token អាយុខ្លី ពិនិត្យវិញ្ញាបនបត្រ ហើយចុះហត្ថលេខាអ្វីដែលចេញផ្សាយ។
Scan before commit and in CI; a leaked secret must be revoked, not just deleted.¦ស្កេនមុន commit និងក្នុង CI។ អាថ៌កំបាំងលេចធ្លាយត្រូវដកហូត មិនមែនគ្រាន់តែលុប។
Review hooks and submodule URLs of repositories you clone before running their scripts.¦ពិនិត្យ hook និង URL submodule នៃ repository ដែល clone មុនដំណើរការ script។
Use signed tags for releases and protect the default branch.¦ប្រើ tag ចុះហត្ថលេខាសម្រាប់ការចេញផ្សាយ ហើយការពារសាខាលំនាំដើម។
Quick read-only audit of three risky settings.¦ត្រួតពិនិត្យរហ័ស (អានប៉ុណ្ណោះ) ការកំណត់ប្រថុយបី។
Deploy immutable, tagged builds from a protected branch, keep rollbacks one command away and never edit production by hand.¦Deploy build មិនកែបាន មាន tag ពីសាខាការពារ ត្រៀម rollback ក្នុងពាក្យបញ្ជាមួយ ហើយកុំកែ production ដោយដៃ។
Deploy a tag or commit id, not a moving branch name.¦Deploy tag ឬលេខ commit មិនមែនឈ្មោះសាខាផ្លាស់ទី។
Give deploy jobs the least privilege and a single concurrent run.¦ផ្តល់ job deploy សិទ្ធិតិចបំផុត និងដំណើរការតែមួយម្តង។
Use a read-only deploy key; pin the server's host key.¦ប្រើ deploy key អានប៉ុណ្ណោះ។ ខ្ទាស់សោ host របស់ម៉ាស៊ីនមេ។
Each release is an immutable tag; rolling back means deploying the previous one.¦ការចេញផ្សាយនីមួយៗជា tag មិនកែ។ rollback គឺ deploy មួយមុន។
`;
