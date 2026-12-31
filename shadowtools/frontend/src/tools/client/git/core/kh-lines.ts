/* Khmer rendering of the shared explanatory lines that Git tools write around their commands (report headings, step labels,
 * warnings, footers, comment lines of generated scripts and CI files). One post-processing step in toEngine (core/spec.ts)
 * instead of a patch per tool (same pattern as docker/core/kh-lines.ts): a line is translated only when its text is in the
 * dictionary, after removing a leading comment marker ("# ", "// ", "## ", "### ") and a "N. " / "N) " number, so commands,
 * refs, ids, file names and unknown lines stay as written. English output is never touched. */

import { khMore } from "./kh-more";

const DICT: Record<string, string> = {
  // ---- danger-command scaffold (safe order: preview, backup, command)
  "Read-only preview (run this first, nothing changes)": "មើលជាមុនសម្រាប់តែអាន (ដំណើរការវាមុន គ្មានអ្វីផ្លាស់ប្តូរទេ)",
  "Backup (run this before the destructive step)": "បម្រុងទុក (ដំណើរការវាមុនជំហានដែលបំផ្លាញ)",
  "Destructive command (you confirmed that you understand)": "ពាក្យបញ្ជាដែលបំផ្លាញ (អ្នកបានបញ្ជាក់ថាអ្នកយល់)",
  "Destructive command withheld: tick the confirmation option to show it.": "ពាក្យបញ្ជាដែលបំផ្លាញត្រូវបានលាក់ទុក៖ សូមធីកជម្រើសបញ្ជាក់ដើម្បីបង្ហាញវា។",
  "Backup (a branch pointer, free and instant)": "បម្រុងទុក (ទ្រនិចសាខា ឥតគិតថ្លៃ និងលឿនបំផុត)",
  "Check the result, then go back if it is wrong": "ពិនិត្យលទ្ធផល រួចត្រឡប់ក្រោយប្រសិនបើខុស",
  "Read-only: see what will be rewritten": "សម្រាប់តែអាន៖ មើលអ្វីដែលនឹងត្រូវសរសេរឡើងវិញ",
  "STEP 1: read-only preview (changes nothing)": "ជំហាន ១៖ មើលជាមុនសម្រាប់តែអាន (មិនផ្លាស់ប្តូរអ្វីទេ)",
  "STEP 2: backup (run this before the destructive step)": "ជំហាន ២៖ បម្រុងទុក (ដំណើរការវាមុនជំហានដែលបំផ្លាញ)",
  "STEP 3: destructive command (you confirmed that you understand the loss above)":
    "ជំហាន ៣៖ ពាក្យបញ្ជាដែលបំផ្លាញ (អ្នកបានបញ្ជាក់ថាអ្នកយល់ពីការបាត់បង់ខាងលើ)",
  "STEP 3: the destructive command is NOT shown yet.": "ជំហាន ៣៖ ពាក្យបញ្ជាដែលបំផ្លាញមិនទាន់ត្រូវបានបង្ហាញទេ។",
  'Tick "I understand" (confirm) after you have run steps 1 and 2 to emit it.':
    'សូមធីក "ខ្ញុំយល់" (បញ្ជាក់) បន្ទាប់ពីអ្នកបានដំណើរការជំហាន ១ និង ២ ដើម្បីបង្ហាញវា។',
  "Nothing below runs by itself. Read each step, run the preview first.":
    "គ្មានអ្វីខាងក្រោមដំណើរការដោយខ្លួនឯងទេ។ សូមអានគ្រប់ជំហាន ហើយដំណើរការការមើលជាមុនសិន។",
  "Skipping a hook with --no-verify bypasses the checks; fix the cause instead, and keep the same checks in CI.":
    "ការរំលង hook ដោយ --no-verify គឺរំលងការត្រួតពិនិត្យ។ សូមជួសជុលមូលហេតុវិញ ហើយរក្សាការត្រួតពិនិត្យដដែលនៅក្នុង CI។",
  "Preview (changes nothing):": "មើលជាមុន (មិនផ្លាស់ប្តូរអ្វីទេ)៖",
  "Or write this into the file": "ឬសរសេរនេះចូលក្នុងឯកសារ",
  "In the editor that opens": "នៅក្នុងកម្មវិធីកែដែលបើក",
  "Also useful (read-only):": "ក៏មានប្រយោជន៍ដែរ (សម្រាប់តែអាន)៖",
  "Check what you have (read-only):": "ពិនិត្យអ្វីដែលអ្នកមាន (សម្រាប់តែអាន)៖",
  "Load it into the agent": "ផ្ទុកវាចូលក្នុង agent",
  "First connection: compare the fingerprint it shows with the one in the official documentation before typing yes":
    "ការតភ្ជាប់លើកដំបូង៖ ប្រៀបធៀបស្នាមម្រាមដៃដែលវាបង្ហាញជាមួយឯកសារផ្លូវការ មុនវាយ yes",
  "Note: --include-untracked also stashes new files; --all adds ignored files.":
    "ចំណាំ៖ --include-untracked ក៏ stash ឯកសារថ្មីដែរ។ --all បន្ថែមឯកសារដែលត្រូវបានមិនអើពើ។",
  "Needs Git 2.13 or newer.": "ត្រូវការ Git 2.13 ឬថ្មីជាង។",
  "Needs Git 2.23 or newer.": "ត្រូវការ Git 2.23 ឬថ្មីជាង។",
  "Git older than 2.23": "Git ចាស់ជាង 2.23",
  "first push, sets the upstream": "push លើកដំបូង កំណត់ upstream",
  "build output": "លទ្ធផល build",
  "Project specific": "ជាក់លាក់សម្រាប់គម្រោង",
  "Compare the fingerprint with the one IT publishes.": "ប្រៀបធៀបស្នាមម្រាមដៃជាមួយអ្វីដែលផ្នែក IT បោះពុម្ព។",
  "Note: Release tags should be annotated: they carry author, date and message.":
    "ចំណាំ៖ tag ចេញផ្សាយគួរមានកំណត់ចំណាំ៖ ពួកវាមានអ្នកនិពន្ធ កាលបរិច្ឆេទ និងសារ។",
  "Note: Without --force Git deletes only fully merged branches (like -d). A remote branch needs git push <remote> --delete <branch>.":
    "ចំណាំ៖ បើគ្មាន --force Git លុបតែសាខាដែលបានបញ្ចូលគ្នាទាំងស្រុង (ដូច -d)។ សាខាពីចម្ងាយត្រូវការ git push <remote> --delete <branch>។",
  "Recovery: git stash store -m recovered <hash printed by rev-parse>, or git fsck --unreachable | grep commit.":
    "ការស្តារ៖ git stash store -m recovered <hash ដែល rev-parse បោះពុម្ព> ឬ git fsck --unreachable | grep commit។",
  // ---- CI / deploy file comments
  "Secrets are referenced by name only. Create them in the repository or environment settings; no secret value is written here.":
    "អាថ៌កំបាំងត្រូវបានយោងតាមឈ្មោះតែប៉ុណ្ណោះ។ សូមបង្កើតវានៅក្នុងការកំណត់ repository ឬ environment។ គ្មានតម្លៃអាថ៌កំបាំងត្រូវបានសរសេរនៅទីនេះទេ។",
  "Actions are referenced by major version for readability. For production, pin each `uses:` to a full commit SHA (Dependabot can keep them current).":
    "Action ត្រូវបានយោងតាមកំណែធំដើម្បីងាយអាន។ សម្រាប់ production សូមខ្ទាស់ `uses:` នីមួយៗទៅ commit SHA ពេញលេញ (Dependabot អាចរក្សាវាឱ្យទាន់សម័យ)។",
  "Actions marked 'pinned commit' use a full commit id. The others use a version tag: pin them to a commit id too (Dependabot can keep them current), and re-check the latest version.":
    "Action ដែលសម្គាល់ 'pinned commit' ប្រើលេខ commit ពេញលេញ។ ផ្សេងទៀតប្រើ tag កំណែ៖ សូមខ្ទាស់វាទៅលេខ commit ដែរ (Dependabot អាចរក្សាវាឱ្យទាន់សម័យ) ហើយពិនិត្យកំណែចុងក្រោយម្តងទៀត។",
  "Define secrets as masked (and, for deploys, protected) CI/CD variables under Settings > CI/CD > Variables. Only the names appear below.":
    "សូមកំណត់អាថ៌កំបាំងជាអថេរ CI/CD ដែលបានបិទបាំង (ហើយសម្រាប់ការដាក់ឱ្យប្រើ ត្រូវការពារ) នៅក្រោម Settings > CI/CD > Variables។ មានតែឈ្មោះប៉ុណ្ណោះដែលបង្ហាញខាងក្រោម។",
  "Use a project/personal access token with the least scope needed (api for writes).":
    "សូមប្រើ project/personal access token ដែលមានវិសាលភាពតិចបំផុតដែលត្រូវការ (api សម្រាប់ការសរសេរ)។",
  "Set the token in your shell first (not in this file): read -rs GITLAB_TOKEN && export GITLAB_TOKEN":
    "សូមកំណត់ token នៅក្នុង shell របស់អ្នកជាមុន (មិនមែននៅក្នុងឯកសារនេះទេ)៖ read -rs GITLAB_TOKEN && export GITLAB_TOKEN",
  "Set the token in your session first (not in this file): $env:GITLAB_TOKEN = Read-Host -AsSecureString | ConvertFrom-SecureString -AsPlainText":
    "សូមកំណត់ token នៅក្នុង session របស់អ្នកជាមុន (មិនមែននៅក្នុងឯកសារនេះទេ)៖ $env:GITLAB_TOKEN = Read-Host -AsSecureString | ConvertFrom-SecureString -AsPlainText",
  "Secret variables are not passed to scripts automatically: they are mapped through `env:` below by name. Define them in a variable group or the pipeline UI and mark them secret.":
    "អថេរអាថ៌កំបាំងមិនត្រូវបានបញ្ជូនទៅ script ដោយស្វ័យប្រវត្តិទេ៖ ពួកវាត្រូវបានផ្គូផ្គងតាមឈ្មោះតាម `env:` ខាងក្រោម។ សូមកំណត់វានៅក្នុងក្រុមអថេរ ឬ UI របស់ pipeline ហើយសម្គាល់ជាអាថ៌កំបាំង។",
  "Add secrets as secured repository or deployment variables (Repository settings > Pipelines). Only the names appear below.":
    "សូមបន្ថែមអាថ៌កំបាំងជាអថេរ repository ឬ deployment ដែលមានសុវត្ថិភាព (Repository settings > Pipelines)។ មានតែឈ្មោះប៉ុណ្ណោះដែលបង្ហាញខាងក្រោម។",
  "Approvals and checks for an environment are configured on the environment (Pipelines > Environments), not in this file.":
    "ការអនុម័ត និងការត្រួតពិនិត្យសម្រាប់ environment ត្រូវបានកំណត់នៅលើ environment (Pipelines > Environments) មិនមែននៅក្នុងឯកសារនេះទេ។",
  'Authentication token (glrt-...) is written by "gitlab-runner register". Never commit this file with the token in it.':
    'Authentication token (glrt-...) ត្រូវបានសរសេរដោយ "gitlab-runner register"។ កុំ commit ឯកសារនេះដែលមាន token នៅក្នុងវាដាច់ខាត។',
  "// `when { branch }` and `when { tag }` need a Multibranch Pipeline job.":
    "// `when { branch }` និង `when { tag }` ត្រូវការការងារ Multibranch Pipeline។",
  "Credentials are referenced by id only; create them in Manage Jenkins > Credentials.":
    "Credentials ត្រូវបានយោងតាមលេខសម្គាល់ប៉ុណ្ណោះ។ សូមបង្កើតវានៅក្នុង Manage Jenkins > Credentials។",
  "Verify the signature of the UNCOMPRESSED tar. Import the maintainer key from kernel.org and check its fingerprint on kernel.org first:":
    "ផ្ទៀងផ្ទាត់ហត្ថលេខានៃ tar ដែលមិនបានបង្ហាប់។ នាំចូលសោអ្នកថែទាំពី kernel.org ហើយពិនិត្យស្នាមម្រាមដៃរបស់វានៅ kernel.org ជាមុន៖",
  "The default repository has the version of your Ubuntu release. The git-core PPA (maintained by the Git packagers for Ubuntu) provides newer builds; a PPA is third-party trust, so add it only if you need a newer version.":
    "repository លំនាំដើមមានកំណែនៃការចេញផ្សាយ Ubuntu របស់អ្នក។ git-core PPA (ថែទាំដោយអ្នកវេចខ្ចប់ Git សម្រាប់ Ubuntu) ផ្តល់កំណែថ្មីជាង។ PPA ជាការទុកចិត្តភាគីទីបី ដូច្នេះបន្ថែមវាតែនៅពេលអ្នកត្រូវការកំណែថ្មីជាង។",
  "Do NOT set http.sslVerify=false or GIT_SSL_NO_VERIFY: it hides interception and man-in-the-middle attacks. If it is already set: git config --global --unset http.sslVerify":
    "កុំកំណត់ http.sslVerify=false ឬ GIT_SSL_NO_VERIFY៖ វាលាក់ការស្ទាក់ចាប់ និងការវាយប្រហារ man-in-the-middle។ ប្រសិនបើវាត្រូវបានកំណត់រួចហើយ៖ git config --global --unset http.sslVerify",
  "Environment variables used by Git and curl (add to your shell profile):":
    "អថេរបរិស្ថានដែល Git និង curl ប្រើ (បន្ថែមទៅ shell profile របស់អ្នក)៖",
  "Get the company root/intermediate CA in PEM format (.crt/.pem) from your IT team. Do not export it from a browser warning page.":
    "សូមយក CA root/intermediate របស់ក្រុមហ៊ុនជាទម្រង់ PEM (.crt/.pem) ពីក្រុម IT របស់អ្នក។ កុំនាំចេញវាពីទំព័រព្រមានរបស់កម្មវិធីរុករក។",
  "Tell Git to trust it (works on every OS)": "ប្រាប់ Git ឱ្យទុកចិត្តវា (ដំណើរការលើគ្រប់ប្រព័ន្ធប្រតិបត្តិការ)",
  "Spring Boot": "Spring Boot",
  "Visual Studio Code": "Visual Studio Code",
  // ---- diagnostics (troubleshooting reports)
  "Safe fix, in this order:": "ការជួសជុលដែលមានសុវត្ថិភាព តាមលំដាប់នេះ៖",
  "Likely causes (not certain; check each):": "មូលហេតុដែលអាចកើតមាន (មិនប្រាកដ សូមពិនិត្យម្តងមួយៗ)៖",
  "Evidence that matched:": "ភស្តុតាងដែលត្រូវគ្នា៖",
  "These are likely explanations from the text you pasted, not a diagnosis of your machine. Run read-only commands first and keep a backup before anything that changes history or files.":
    "ទាំងនេះជាការពន្យល់ដែលអាចកើតមានពីអត្ថបទដែលអ្នកបានបិទភ្ជាប់ មិនមែនជាការធ្វើរោគវិនិច្ឆ័យម៉ាស៊ីនរបស់អ្នកទេ។ សូមដំណើរការពាក្យបញ្ជាសម្រាប់តែអានជាមុន ហើយរក្សាការបម្រុងទុកមុនអ្វីៗដែលផ្លាស់ប្តូរប្រវត្តិ ឬឯកសារ។",
  "Checked against Git 2.50 (December 2026). Behaviour of older versions can differ; run `git --version` to see yours.":
    "បានផ្ទៀងផ្ទាត់ជាមួយ Git 2.50 (ធ្នូ 2026)។ ឥរិយាបថនៃកំណែចាស់ជាងអាចខុសគ្នា។ ដំណើរការ `git --version` ដើម្បីមើលកំណែរបស់អ្នក។",
  "UNSAFE last resort (diagnostic only, never commit it):": "ជម្រើសចុងក្រោយដែលគ្មានសុវត្ថិភាព (សម្រាប់ធ្វើរោគវិនិច្ឆ័យតែប៉ុណ្ណោះ កុំ commit វាដាច់ខាត)៖",
  "TLS certificate could not be verified": "មិនអាចផ្ទៀងផ្ទាត់វិញ្ញាបនបត្រ TLS បានទេ",
  "Repository not found (wrong URL, no access or deleted)": "រកមិនឃើញ repository (URL ខុស គ្មានសិទ្ធិចូលប្រើ ឬត្រូវបានលុប)",
  "Refusing to merge unrelated histories": "បដិសេធការបញ្ចូលប្រវត្តិដែលមិនទាក់ទងគ្នា",
  "Push rejected: the remote branch has commits you do not have (non-fast-forward)":
    "Push ត្រូវបានបដិសេធ៖ សាខាពីចម្ងាយមាន commit ដែលអ្នកមិនមាន (non-fast-forward)",
  "Dubious ownership: the repository folder belongs to another user": "ភាពជាម្ចាស់គួរឱ្យសង្ស័យ៖ ថត repository ជារបស់អ្នកប្រើផ្សេង",
  "Check the date and time of this machine first.": "សូមពិនិត្យកាលបរិច្ឆេទ និងម៉ោងរបស់ម៉ាស៊ីននេះជាមុនសិន។",
  "Fix the server certificate if you operate it (full chain, correct hostname, not expired).":
    "ជួសជុលវិញ្ញាបនបត្រម៉ាស៊ីនមេ ប្រសិនបើអ្នកជាអ្នកគ្រប់គ្រងវា (ខ្សែសង្វាក់ពេញលេញ ឈ្មោះម៉ាស៊ីនត្រឹមត្រូវ មិនទាន់ផុតកំណត់)។",
  "On Linux, install the CA into the system store (update-ca-certificates / update-ca-trust) so Git and curl both use it.":
    "នៅលើ Linux សូមតំឡើង CA ចូលក្នុងឃ្លាំងប្រព័ន្ធ (update-ca-certificates / update-ca-trust) ដើម្បីឱ្យ Git និង curl ប្រើវាទាំងពីរ។",
  "On Windows, use the Windows certificate store: `git config --global http.sslBackend schannel`.":
    "នៅលើ Windows សូមប្រើឃ្លាំងវិញ្ញាបនបត្រ Windows៖ `git config --global http.sslBackend schannel`។",
  "Fork the repository and clone your fork.": "Fork repository ហើយ clone fork របស់អ្នក។",
  "Print the remote URL and compare it with the address in the browser.": "បោះពុម្ព URL ពីចម្ងាយ ហើយប្រៀបធៀបជាមួយអាសយដ្ឋាននៅក្នុងកម្មវិធីរុករក។",
  "Best: make the folder yours (change the owner) so the check passes.": "ល្អបំផុត៖ ធ្វើឱ្យថតជារបស់អ្នក (ប្តូរម្ចាស់) ដើម្បីឱ្យការត្រួតពិនិត្យជាប់។",
  "Avoid `safe.directory '*'`: it turns the protection off for every repository.":
    "ចៀសវាង `safe.directory '*'`៖ វាបិទការការពារសម្រាប់គ្រប់ repository។",
  "Open the URL in the browser while signed in: if it does not load there, ask the owner for access.":
    "បើក URL នៅក្នុងកម្មវិធីរុករកពេលកំពុងចូលគណនី៖ ប្រសិនបើវាមិនបើកនៅទីនោះ សូមសុំសិទ្ធិពីម្ចាស់។",
  "Otherwise trust exactly this path: `git config --global --add safe.directory /srv/app`.":
    "បើមិនដូច្នោះទេ សូមទុកចិត្តតែផ្លូវនេះ៖ `git config --global --add safe.directory /srv/app`។",
  "Automatic merge failed; fix conflicts and then commit the result.": "ការបញ្ចូលស្វ័យប្រវត្តិបរាជ័យ៖ សូមដោះស្រាយជម្លោះ រួច commit លទ្ធផល។",
  "start from an up-to-date base": "ចាប់ផ្តើមពីមូលដ្ឋានដែលទាន់សម័យ",
  "commit small, reviewable steps": "commit ជាជំហានតូចៗដែលអាចពិនិត្យបាន",
  "follow the checks and address review comments": "តាមដានការត្រួតពិនិត្យ ហើយឆ្លើយតបមតិពិនិត្យ",
  "keep the branch current if the base moved": "រក្សាសាខាឱ្យទាន់សម័យ ប្រសិនបើមូលដ្ឋានបានផ្លាស់ទី",
  "mark ready and merge after approval and green checks": "សម្គាល់ថាបានរួចរាល់ ហើយបញ្ចូលគ្នាបន្ទាប់ពីការអនុម័ត និងការត្រួតពិនិត្យបានជាប់",
  "Arguments: none; stdin lines: <old oid> <new oid> <ref name>": "អាគុយម៉ង់៖ គ្មាន។ បន្ទាត់ stdin៖ <old oid> <new oid> <ref name>",
  "Arguments: $1 remote name, $2 remote URL; stdin lines: <local ref> <local oid> <remote ref> <remote oid>":
    "អាគុយម៉ង់៖ $1 ឈ្មោះ remote, $2 URL របស់ remote។ បន្ទាត់ stdin៖ <local ref> <local oid> <remote ref> <remote oid>",
  // ---- reports and sections
  "Daily commands (review, then run in your own terminal)": "ពាក្យបញ្ជាប្រចាំថ្ងៃ (ពិនិត្យ រួចដំណើរការនៅក្នុង terminal របស់អ្នក)",
  "Commands and their output": "ពាក្យបញ្ជា និងលទ្ធផលរបស់វា",
  "HEAD / index / working tree": "HEAD / index / ថតធ្វើការ",
  "In a real repository": "នៅក្នុង repository ពិតប្រាកដ",
  "Simulator output": "លទ្ធផលកម្មវិធីក្លែងធ្វើ",
  "Danger analysis": "ការវិភាគគ្រោះថ្នាក់",
  "Todo list you wrote": "បញ្ជីការងារដែលអ្នកបានសរសេរ",
  "Timeline (oldest first)": "ពេលវេលា (ចាស់បំផុតមុន)",
  "The next commit will contain": "commit បន្ទាប់នឹងមាន",
  "Refs at the same commit": "Ref នៅ commit តែមួយ",
  "References that move": "ការយោងដែលផ្លាស់ទី",
  "HEAD reflog (newest first)": "reflog របស់ HEAD (ថ្មីបំផុតមុន)",
  "Conflicted files": "ឯកសារដែលមានជម្លោះ",
  "Add, commit and result": "បន្ថែម commit និងលទ្ធផល",
  "Diagram (Mermaid, paste into any Mermaid renderer)": "ដ្យាក្រាម (Mermaid បិទភ្ជាប់ចូលក្នុងកម្មវិធីបង្ហាញ Mermaid ណាមួយ)",
  "Branch protection": "ការការពារសាខា",
  "Largest files": "ឯកសារធំបំផុត",
  "Largest commits": "commit ធំបំផុត",
  "Biggest commits": "commit ធំបំផុត",
  "Busiest files": "ឯកសារដែលផ្លាស់ប្តូរញឹកបំផុត",
  "Busiest top-level paths": "ផ្លូវកម្រិតកំពូលដែលមានសកម្មភាពបំផុត",
  "Deepest paths": "ផ្លូវជ្រៅបំផុត",
  "Most changed files": "ឯកសារដែលផ្លាស់ប្តូរច្រើនបំផុត",
  "Lowest scores": "ពិន្ទុទាបបំផុត",
  "By top-level directory": "តាមថតកម្រិតកំពូល",
  "Languages (changed lines)": "ភាសា (បន្ទាត់ដែលបានផ្លាស់ប្តូរ)",
  "Review hints": "ជំនួយសម្រាប់ពិនិត្យ",
  "Review and merge": "ពិនិត្យ និងបញ្ចូលគ្នា",
  "Release and hotfix": "ការចេញផ្សាយ និង hotfix",
  "Where a change lives": "កន្លែងដែលការផ្លាស់ប្តូររស់នៅ",
  "Suggested steps, safest first": "ជំហានដែលបានណែនាំ ដែលមានសុវត្ថិភាពបំផុតមុន",
  "Suggested .gitignore lines": "បន្ទាត់ .gitignore ដែលបានណែនាំ",
  "Suggested LFS patterns (by extension, largest first)": "លំនាំ LFS ដែលបានណែនាំ (តាមនាមខ្ទង់ ធំបំផុតមុន)",
  "Migration plan to Git LFS": "ផែនការផ្លាស់ប្តូរទៅ Git LFS",
  "Removing a secret from history": "ការលុបអាថ៌កំបាំងចេញពីប្រវត្តិ",
  "Findings (secret masked)": "លទ្ធផលរកឃើញ (អាថ៌កំបាំងត្រូវបានបិទបាំង)",
  "First findings (secret masked)": "លទ្ធផលរកឃើញដំបូង (អាថ៌កំបាំងត្រូវបានបិទបាំង)",
  "Assessment of risky parts": "ការវាយតម្លៃផ្នែកដែលមានហានិភ័យ",
  "Risk and rollback": "ហានិភ័យ និងការត្រឡប់ក្រោយ",
  "How was this tested?": "តើបានសាកល្បងដោយរបៀបណា?",
  "Breaking changes": "ការផ្លាស់ប្តូរដែលបំបែកភាពឆបគ្នា",
  "Other changes": "ការផ្លាស់ប្តូរផ្សេងទៀត",
  "Commit messages": "សារ commit",
  "GitLab pipeline troubleshooting": "ការដោះស្រាយបញ្ហា pipeline របស់ GitLab",
  "Merges and tags (newest first)": "ការបញ្ចូលគ្នា និង tag (ថ្មីបំផុតមុន)",
  "Signed commit policy": "គោលការណ៍ commit ដែលមានហត្ថលេខា",
  "Team Git workflow agreement": "កិច្ចព្រមព្រៀងលំហូរការងារ Git របស់ក្រុម",
  // ---- workflow guides
  "GitHub Flow": "GitHub Flow",
  "Trunk-based development": "ការអភិវឌ្ឍផ្អែកលើ trunk",
  "Release branch workflow": "លំហូរការងារសាខាចេញផ្សាយ",
  "Feature branch workflow": "លំហូរការងារសាខាមុខងារ",
  "Forking workflow": "លំហូរការងារ Fork",
  "Code review workflow": "លំហូរការងារពិនិត្យកូដ",
  "Environment-based branches": "សាខាតាមបរិស្ថាន",
  "Multi-repository workflow": "លំហូរការងារច្រើន repository",
  "GitLab Flow (environment branches)": "GitLab Flow (សាខាតាមបរិស្ថាន)",
  "One long-lived branch. Every change is a short-lived branch, a pull request, a review, a merge and a deploy.":
    "សាខាអាយុវែងតែមួយ។ រាល់ការផ្លាស់ប្តូរគឺជាសាខាអាយុខ្លី pull request ការពិនិត្យ ការបញ្ចូលគ្នា និងការដាក់ឱ្យប្រើ។",
  "Two long-lived branches (main for releases, develop for integration) with feature, release and hotfix branches around them.":
    "សាខាអាយុវែងពីរ (main សម្រាប់ការចេញផ្សាយ develop សម្រាប់ការរួមបញ្ចូល) ជាមួយសាខា feature, release និង hotfix នៅជុំវិញ។",
  "Feature branches go into main, and main is promoted through environment branches (pre-production, production) by merge requests.":
    "សាខា feature ចូលទៅ main ហើយ main ត្រូវបានលើកកម្រិតតាមរយៈសាខាបរិស្ថាន (pre-production, production) ដោយ merge request។",
  "Everyone integrates into one trunk at least daily. Branches live for hours, unfinished work hides behind feature flags.":
    "អ្នករួមចំណែកទាំងអស់បញ្ចូលទៅ trunk តែមួយយ៉ាងហោចណាស់រាល់ថ្ងៃ។ សាខារស់បានតែប៉ុន្មានម៉ោង ការងារមិនទាន់ចប់លាក់ក្រោយ feature flag។",
  "Use it when: Web services and teams that deploy several times a day.": "ប្រើនៅពេល៖ សេវាកម្មវេប និងក្រុមដែលដាក់ឱ្យប្រើច្រើនដងក្នុងមួយថ្ងៃ។",
  "Avoid it when: Products that must ship several versions in parallel.": "ចៀសវាងនៅពេល៖ ផលិតផលដែលត្រូវចេញផ្សាយច្រើនកំណែស្របគ្នា។",
  "Use it when: Versioned products with scheduled releases and several supported versions (libraries, desktop and mobile apps).":
    "ប្រើនៅពេល៖ ផលិតផលមានកំណែដែលមានកាលវិភាគចេញផ្សាយ និងគាំទ្រច្រើនកំណែ (បណ្ណាល័យ កម្មវិធីកុំព្យូទ័រ និងទូរស័ព្ទ)។",
  "Use it when: Teams that cannot deploy on every merge and need staged environments.":
    "ប្រើនៅពេល៖ ក្រុមដែលមិនអាចដាក់ឱ្យប្រើគ្រប់ការបញ្ចូលគ្នា ហើយត្រូវការបរិស្ថានជាដំណាក់កាល។",
  "Use it when: Teams with strong automated tests and continuous delivery.": "ប្រើនៅពេល៖ ក្រុមដែលមានតេស្តស្វ័យប្រវត្តិរឹងមាំ និងការចែកចាយជាបន្តបន្ទាប់។",
  "Use it when: Teams that map branches to environments and want auditable promotions.":
    "ប្រើនៅពេល៖ ក្រុមដែលផ្គូផ្គងសាខាទៅបរិស្ថាន ហើយចង់បានការលើកកម្រិតដែលអាចសវនកម្មបាន។",
  "Use it when: Small and medium teams that want reviews without a heavy process.":
    "ប្រើនៅពេល៖ ក្រុមតូច និងមធ្យមដែលចង់បានការពិនិត្យដោយគ្មានដំណើរការធ្ងន់។",
  "Use it when: Products with several supported versions (frameworks, server software).":
    "ប្រើនៅពេល៖ ផលិតផលដែលគាំទ្រច្រើនកំណែ (ក្របខ័ណ្ឌ កម្មវិធីម៉ាស៊ីនមេ)។",
  "Use it when: Open source projects and any project with many outside contributors.":
    "ប្រើនៅពេល៖ គម្រោងបើកចំហ និងគម្រោងណាដែលមានអ្នករួមចំណែកខាងក្រៅច្រើន។",
  "Use it when: Enterprise teams where a business user must accept each release.":
    "ប្រើនៅពេល៖ ក្រុមសហគ្រាសដែលអ្នកប្រើអាជីវកម្មត្រូវទទួលយកការចេញផ្សាយនីមួយៗ។",
  "Avoid it when: Teams with a single environment: the extra branches add no value.":
    "ចៀសវាងនៅពេល៖ ក្រុមដែលមានបរិស្ថានតែមួយ៖ សាខាបន្ថែមមិនផ្តល់តម្លៃទេ។",
  "Avoid it when: Continuous deployment of a web service: develop and release branches add delay and merge work.":
    "ចៀសវាងនៅពេល៖ ការដាក់ឱ្យប្រើជាបន្តបន្ទាប់នៃសេវាកម្មវេប៖ សាខា develop និង release បន្ថែមការពន្យារពេល និងការងារបញ្ចូលគ្នា។",
  "Avoid it when: Very long-running features: split them or use feature flags.":
    "ចៀសវាងនៅពេល៖ មុខងារដែលចំណាយពេលយូរណាស់៖ សូមបំបែកវា ឬប្រើ feature flag។",
  "Avoid it when: Teams without fast CI or feature flags: the trunk will break often.":
    "ចៀសវាងនៅពេល៖ ក្រុមដែលគ្មាន CI លឿន ឬ feature flag៖ trunk នឹងខូចញឹកញាប់។",
  "Avoid it when: Small teams that deploy continuously.": "ចៀសវាងនៅពេល៖ ក្រុមតូចដែលដាក់ឱ្យប្រើជាបន្តបន្ទាប់។",
  "Avoid it when: Small closed teams: shared branches are simpler.": "ចៀសវាងនៅពេល៖ ក្រុមតូចបិទជិត៖ សាខាដែលចែករំលែកគឺសាមញ្ញជាង។",
  "Avoid it when: Single-version web services.": "ចៀសវាងនៅពេល៖ សេវាកម្មវេបដែលមានកំណែតែមួយ។",
  // ---- security / repository summaries
  "If a real secret is found, rotate (revoke and replace) it first. Removing it from the code or history does not make a leaked secret safe again.":
    "ប្រសិនបើរកឃើញអាថ៌កំបាំងពិតប្រាកដ សូមផ្លាស់ប្តូរវា (ដកហូត និងជំនួស) ជាមុនសិន។ ការលុបវាចេញពីកូដ ឬប្រវត្តិមិនធ្វើឱ្យអាថ៌កំបាំងដែលបានលេចធ្លាយមានសុវត្ថិភាពវិញទេ។",
  "This is a heuristic scan: custom, encoded or split secrets are not found. Also run Gitleaks or TruffleHog over the full history.":
    "នេះជាការស្កេនតាមការប៉ាន់ស្មាន៖ អាថ៌កំបាំងផ្ទាល់ខ្លួន ដែលបានអ៊ិនកូដ ឬបំបែកមិនត្រូវបានរកឃើញទេ។ សូមដំណើរការ Gitleaks ឬ TruffleHog លើប្រវត្តិទាំងមូលផងដែរ។",
  "Secret-looking values are masked above. Static rules cannot prove the pipeline runs.":
    "តម្លៃដែលមើលទៅដូចអាថ៌កំបាំងត្រូវបានបិទបាំងខាងលើ។ ច្បាប់ឋិតិវន្តមិនអាចបញ្ជាក់ថា pipeline ដំណើរការបានទេ។",
  "Step 1 is to rotate. Do not wait for the history cleanup.": "ជំហានទី ១ គឺផ្លាស់ប្តូរសោ។ កុំរង់ចាំការសម្អាតប្រវត្តិ។",
  "The report holds the raw secrets: restrict or delete the file.": "របាយការណ៍មានអាថ៌កំបាំងដើម៖ សូមកំណត់ការចូលប្រើ ឬលុបឯកសារ។",
  "Revoke the keys, tokens and passwords in it and issue new ones. Do this before anything else: a leaked secret stays leaked.":
    "សូមដកហូតសោ token និងពាក្យសម្ងាត់នៅក្នុងវា ហើយចេញថ្មី។ សូមធ្វើវាមុនអ្វីៗទាំងអស់៖ អាថ៌កំបាំងដែលបានលេចធ្លាយនៅតែលេចធ្លាយ។",
  "Also check the host settings: branch protection, secret scanning and push protection, 2FA, and who has access.":
    "សូមពិនិត្យការកំណត់របស់ host ផងដែរ៖ ការការពារសាខា ការស្កេនអាថ៌កំបាំង និងការការពារ push 2FA និងអ្នកដែលមានសិទ្ធិចូលប្រើ។",
  "Secrets: if one of these files is a credential, never add it; ignore it first.":
    "អាថ៌កំបាំង៖ ប្រសិនបើឯកសារទាំងនេះជាព័ត៌មានបញ្ជាក់អត្តសញ្ញាណ កុំបន្ថែមវាដាច់ខាត សូមមិនអើពើវាជាមុន។",
  "Safe to regenerate (build output and dependencies):": "ងាយស្រួលបង្កើតឡើងវិញ (លទ្ធផល build និង dependency)៖",
  "Nothing to do: the object store looks tidy.": "គ្មានអ្វីត្រូវធ្វើទេ៖ ឃ្លាំងវត្ថុមើលទៅស្អាតបាត។",
  "Sizes are of the object database only (not the working tree).": "ទំហំគឺនៃមូលដ្ឋានទិន្នន័យវត្ថុប៉ុណ្ណោះ (មិនមែនថតធ្វើការទេ)។",
  "Measure again with `git count-objects -vH` after each step.": "វាស់ម្តងទៀតដោយ `git count-objects -vH` បន្ទាប់ពីជំហាននីមួយៗ។",
  "No problems found.": "រកមិនឃើញបញ្ហាទេ។",
  "None of these steps removes reachable history. `gc --prune=now` and `git prune` can remove unreachable objects (recoverable only until then)":
    "គ្មានជំហានទាំងនេះណាមួយលុបប្រវត្តិដែលអាចចូលដំណើរការបានទេ។ `gc --prune=now` និង `git prune` អាចលុបវត្ថុដែលមិនអាចចូលដំណើរការបាន (ស្តារបានតែមុនពេលនោះ)",
  "Binary changes cannot be reviewed line by line; compare the files with an external tool.":
    "ការផ្លាស់ប្តូរគោលពីរមិនអាចពិនិត្យតាមបន្ទាត់បានទេ៖ សូមប្រៀបធៀបឯកសារដោយឧបករណ៍ខាងក្រៅ។",
  'Reset a helper chain for one host: git config credential.<host-url>.helper "" (an empty value clears the earlier ones).':
    'កំណត់ខ្សែសង្វាក់ helper ឡើងវិញសម្រាប់ host មួយ៖ git config credential.<host-url>.helper "" (តម្លៃទទេលុបអ្វីដែលមានពីមុន)។',
  "Never put credentials in the URLs: use SSH or a credential helper.":
    "កុំដាក់ព័ត៌មានបញ្ជាក់អត្តសញ្ញាណក្នុង URL ដាច់ខាត៖ សូមប្រើ SSH ឬ credential helper។",
  "Use HTTPS with a credential helper (git config --global credential.helper) or SSH with a key; never put a password or token into the URL.":
    "សូមប្រើ HTTPS ជាមួយ credential helper (git config --global credential.helper) ឬ SSH ជាមួយសោ។ កុំដាក់ពាក្យសម្ងាត់ ឬ token ក្នុង URL ដាច់ខាត។",
  "Ask for access to the repository and the CI. Add your SSH public key to the host (never share the private key).":
    "សូមសុំសិទ្ធិចូលប្រើ repository និង CI។ បន្ថែមសោសាធារណៈ SSH របស់អ្នកទៅ host (កុំចែករំលែកសោឯកជនដាច់ខាត)។",
  "Compare with ssh-keygen -lf <file>.pub or with the fingerprint shown in your Git host's key settings.":
    "ប្រៀបធៀបជាមួយ ssh-keygen -lf <file>.pub ឬជាមួយស្នាមម្រាមដៃដែលបង្ហាញនៅក្នុងការកំណត់សោរបស់ Git host របស់អ្នក។",
  "Before a risky command in a real repository: git status, a backup branch (git branch backup-<name>) and, where git offers it, --dry-run.":
    "មុនពាក្យបញ្ជាដែលមានហានិភ័យនៅក្នុង repository ពិតប្រាកដ៖ git status សាខាបម្រុងទុក (git branch backup-<name>) ហើយបើ git មាន --dry-run។",
  "Backup first: git bundle create ../backup.bundle --all": "បម្រុងទុកជាមុន៖ git bundle create ../backup.bundle --all",
  "Final check on your machine: git apply --check <file> (or git am --3way <file>)":
    "ការត្រួតពិនិត្យចុងក្រោយនៅលើម៉ាស៊ីនរបស់អ្នក៖ git apply --check <file> (ឬ git am --3way <file>)",
  "Summary of common features as of 2026; products change. Check each platform's documentation before deciding.":
    "សង្ខេបមុខងារទូទៅគិតត្រឹមឆ្នាំ 2026។ ផលិតផលផ្លាស់ប្តូរ។ សូមពិនិត្យឯកសាររបស់វេទិកានីមួយៗមុនសម្រេចចិត្ត។",
  "This reads pasted text only; it cannot prove the repository is intact. Run git fsck --full yourself.":
    "នេះអានតែអត្ថបទដែលបានបិទភ្ជាប់ប៉ុណ្ណោះ វាមិនអាចបញ្ជាក់ថា repository គ្មានកំហុសទេ។ សូមដំណើរការ git fsck --full ដោយខ្លួនឯង។",
};

/* T24: most frequent remaining prose lines (audit over sample 1 and 2 of every tool), plus the "git <cmd> (<sub>): <description>" pattern. */
const GIT_DESC: Record<string, string> = {
  "save uncommitted changes aside": "រក្សាទុកការផ្លាស់ប្តូរដែលមិនទាន់ commit ទុកមួយឡែក",
  "list, create, verify or delete tags": "បង្ហាញ បង្កើត ផ្ទៀងផ្ទាត់ ឬលុប tag",
  "manage the set of tracked remote repositories": "គ្រប់គ្រងសំណុំ repository ពីចម្ងាយដែលបានតាមដាន",
  "list, create, rename or delete branches": "បង្ហាញ បង្កើត ប្តូរឈ្មោះ ឬលុបសាខា",
  "create new commits that undo earlier commits": "បង្កើត commit ថ្មីដែលបកក្រោយ commit មុនៗ",
  "move HEAD and optionally the index and working tree": "ផ្លាស់ទី HEAD និងជាជម្រើស index និង working tree",
  "reapply commits on top of another base": "អនុវត្ត commit ឡើងវិញលើមូលដ្ឋានផ្សេង",
  "join one or more histories together": "បញ្ចូលប្រវត្តិមួយ ឬច្រើនចូលគ្នា",
  "apply the changes of existing commits": "អនុវត្តការផ្លាស់ប្តូរនៃ commit ដែលមានស្រាប់",
  "move a repository or part of it in a single file": "ផ្លាស់ទី repository ឬផ្នែកមួយនៃវាក្នុងឯកសារតែមួយ",
  "manage several working trees of one repository": "គ្រប់គ្រង working tree ច្រើនរបស់ repository តែមួយ",
  "switch branches": "ប្តូរសាខា",
  "initialize, update and inspect submodules": "ចាប់ផ្តើម ធ្វើបច្ចុប្បន្នភាព និងពិនិត្យ submodule",
  "show or prune the history of where HEAD and branches pointed": "បង្ហាញ ឬកាត់ប្រវត្តិនៃកន្លែងដែល HEAD និងសាខាបានចង្អុល",
  "schedule or run repository maintenance tasks": "កំណត់ពេល ឬដំណើរការការងារថែទាំ repository",
  "get and set repository or user configuration": "អាន និងកំណត់ការកំណត់របស់ repository ឬអ្នកប្រើ",
  "switch branches or restore files (older all-in-one command)": "ប្តូរសាខា ឬស្តារឯកសារ (ពាក្យបញ្ជាចាស់ដែលធ្វើគ្រប់យ៉ាង)",
  "binary search the history for the commit that introduced a bug": "ស្វែងរកគោលពីរក្នុងប្រវត្តិ ដើម្បីរក commit ដែលបង្កើតកំហុស",
  "stage files for the next commit": "រៀបចំឯកសារសម្រាប់ commit បន្ទាប់",
  "apply a patch to files and the index": "អនុវត្ត patch លើឯកសារ និង index",
  "create a zip or tar archive of files from a revision": "បង្កើតបណ្ណសារ zip ឬ tar នៃឯកសារពី revision",
  "show who last changed each line of a file": "បង្ហាញអ្នកដែលបានកែបន្ទាត់នីមួយៗនៃឯកសារចុងក្រោយ",
  "remove untracked files from the working tree": "លុបឯកសារដែលមិនទាន់តាមដានចេញពី working tree",
  "copy a repository into a new directory": "ចម្លង repository ទៅក្នុងថតថ្មី",
  "record staged changes as a new commit": "កត់ត្រាការផ្លាស់ប្តូរដែលបានរៀបចំជា commit ថ្មី",
  "name a commit after the nearest tag": "ដាក់ឈ្មោះ commit តាម tag ដែលនៅជិតបំផុត",
  "show changes between commits, the index and the working tree": "បង្ហាញការផ្លាស់ប្តូររវាង commit, index និង working tree",
  "download objects and refs from a remote": "ទាញយក object និង ref ពី remote",
  "write commits as e-mail style patch files": "សរសេរ commit ជាឯកសារ patch ទម្រង់អ៊ីមែល",
  "search tracked files for a pattern": "ស្វែងរកគំរូក្នុងឯកសារដែលបានតាមដាន",
  "create an empty repository (or reinitialize one)": "បង្កើត repository ទទេ (ឬចាប់ផ្តើមឡើងវិញ)",
  "show the commit history": "បង្ហាញប្រវត្តិ commit",
  "fetch from a remote and integrate the changes": "ទាញពី remote ហើយបញ្ចូលការផ្លាស់ប្តូរ",
  "update a remote branch with your commits": "ធ្វើបច្ចុប្បន្នភាពសាខាពីចម្ងាយដោយ commit របស់អ្នក",
  "restore working tree files or unstage changes": "ស្តារឯកសារ working tree ឬដកការរៀបចំចេញ",
  "print revision hashes and repository paths": "បោះពុម្ព hash revision និងផ្លូវ repository",
  "summarize the history by author": "សង្ខេបប្រវត្តិតាមអ្នកនិពន្ធ",
  "show a commit, tag or file at a revision": "បង្ហាញ commit, tag ឬឯកសារនៅ revision មួយ",
  "show the working tree state": "បង្ហាញស្ថានភាព working tree",
};
const GIT_CMD_RE = /^(git [a-z-]+(?: \([^)]*\))?): (.+)$/;

const DICT2: Record<string, string> = {
  "WARNING: these commits are not in the new order and would be LOST:": "ការព្រមាន៖ commit ទាំងនេះមិនស្ថិតក្នុងលំដាប់ថ្មីទេ ហើយនឹងត្រូវបាត់បង់៖",
  "WARNING: store writes passwords UNENCRYPTED to ~/.git-credentials. Prefer manager, osxkeychain or libsecret.":
    "ការព្រមាន៖ store រក្សាទុកពាក្យសម្ងាត់ក្នុង ~/.git-credentials ដោយគ្មានការអ៊ិនគ្រីប។ គួរប្រើ manager, osxkeychain ឬ libsecret។",
  "WARNING: no passphrase. Keep the file readable only by you, and prefer a passphrase + ssh-agent.":
    "ការព្រមាន៖ គ្មានឃ្លាសម្ងាត់។ កំណត់សិទ្ធិឱ្យតែអ្នកអាចអានឯកសារនេះបាន ហើយគួរប្រើឃ្លាសម្ងាត់ជាមួយ ssh-agent។",
  "WARNING: -s ours records the merge but throws away ALL changes of the other branch. It is not the same as -X ours.":
    "ការព្រមាន៖ -s ours កត់ត្រាការបញ្ចូលសាខា ប៉ុន្តែបោះបង់រាល់ការផ្លាស់ប្ដូររបស់សាខាម្ខាងទៀត។ វាខុសពី -X ours។",
  "WARNING: when others pull this commit, git deletes the file from THEIR working tree (they must keep a copy).":
    "ការព្រមាន៖ ពេលអ្នកផ្សេងទាញយក commit នេះ Git នឹងលុបឯកសារពីថតការងាររបស់ពួកគេ (ពួកគេត្រូវរក្សាច្បាប់ចម្លងទុក)។",
  "WARNING: Moving the branch back and force-pushing rewrites the remote branch again.":
    "ការព្រមាន៖ ការផ្លាស់ទីសាខាថយក្រោយ និងការ push ដោយបង្ខំ នឹងសរសេរសាខាពីចម្ងាយឡើងវិញម្ដងទៀត។",
  "WARNING: reset --hard throws away the rebased result and any uncommitted changes.":
    "ការព្រមាន៖ reset --hard លុបលទ្ធផល rebase និងការកែប្រែដែលមិនទាន់ commit ទាំងអស់។",
  "Recovery: the rebased result stays in the reflog": "ការស្ដារ៖ លទ្ធផល rebase នៅក្នុង reflog",
  "WARNING: History rewriting changes EVERY commit id after the first changed commit: all clones, forks, open pull requests and tags diverge.":
    "ការព្រមាន៖ ការសរសេរប្រវត្តិឡើងវិញប្ដូរលេខសម្គាល់ commit ទាំងអស់បន្ទាប់ពី commit ដំបូងដែលបានកែ។ ដូច្នេះ clone, fork, pull request ដែលនៅបើក និង tag ទាំងអស់នឹងខុសគ្នា។",
  "Recovery: the mirror backup.git; the old objects stay in the remote until its garbage collection":
    "ការស្ដារ៖ ច្បាប់ចម្លង backup.git។ វត្ថុចាស់នៅលើម៉ាស៊ីនមេរហូតដល់ការសម្អាតសំណល់",
  "Recovery: not from Git; rebuildable items come back with the build, local files only from a backup":
    "ការស្ដារ៖ Git មិនអាចស្ដារបានទេ។ អាចបង្កើតធាតុដែលបានសាងសង់ឡើងវិញ និងស្ដារឯកសារក្នុងម៉ាស៊ីនតែពីច្បាប់បម្រុងទុក",
  "Recovery: via the reflog (about 90 days) or the backup branch names below": "ការស្ដារ៖ តាម reflog (ប្រហែល ៩០ ថ្ងៃ) ឬឈ្មោះសាខាបម្រុងទុកខាងក្រោម",
  "Recovery: from the mirror backup below; the old commits also stay in the host until it garbage-collects them":
    "ការស្ដារ៖ ពីច្បាប់ចម្លងខាងក្រោម។ commit ចាស់ក៏នៅលើម៉ាស៊ីនមេរហូតដល់ការសម្អាតសំណល់",
  "Recovery: re-create a tag with `git tag <name> <sha>`; save the list below first":
    "ការស្ដារ៖ បង្កើត tag ឡើងវិញដោយប្រើ `git tag <name> <sha>`។ រក្សាទុកបញ្ជីខាងក្រោមជាមុន",
  "Recovery: committed work stays on its branch; uncommitted files only from a backup":
    "ការស្ដារ៖ ការងារដែលបាន commit នៅលើសាខារបស់វា។ ឯកសារដែលមិនទាន់ commit អាចស្ដារបានតែពីច្បាប់បម្រុងទុក",
  "WARNING: git clean -X deletes every ignored file permanently, including .env and local config.":
    "ការព្រមាន៖ git clean -X លុបឯកសារដែល Git មិនអើពើទាំងអស់ជាអចិន្ត្រៃយ៍ រួមទាំង .env និងការកំណត់ក្នុងម៉ាស៊ីន។",
  "WARNING: reset --hard overwrites tracked files in the working tree and moves the branch. Uncommitted work cannot be recovered; committed work stays in the reflog.":
    "ការព្រមាន៖ reset --hard សរសេរជំនួសឯកសារដែល Git តាមដាន និងផ្លាស់ទីសាខា។ មិនអាចស្ដារការងារដែលមិនទាន់ commit បានទេ។ ការងារដែលបាន commit នៅក្នុង reflog។",
  "Recovery: git reflog, then git reset --hard <sha> (committed work only)":
    "ការស្ដារ៖ git reflog រួច git reset --hard <sha> (តែការងារដែលបាន commit)",
  "Recovery: none for uncommitted edits (a stash copy is made below)":
    "ការស្ដារ៖ មិនអាចស្ដារកំណែដែលមិនទាន់ commit បានទេ (មានការរក្សាច្បាប់ចម្លងក្នុង stash ខាងក្រោម)",
  "WARNING: reset --hard deletes the commit's changes from your files.": "ការព្រមាន៖ reset --hard លុបការផ្លាស់ប្ដូររបស់ commit ចេញពីឯកសាររបស់អ្នក។",
  "Recovery: git reflog (the commit stays for ~90 days)": "ការស្ដារ៖ git reflog (commit នៅសល់ប្រហែល ៩០ ថ្ងៃ)",
  "Recovery: stash backup below (tracked and untracked files)": "ការស្ដារ៖ ច្បាប់ចម្លងក្នុង stash ខាងក្រោម (ឯកសារដែល Git តាមដាន និងមិនតាមដាន)",
  "Recovery: not recoverable once pruned, except from a backup": "ការស្ដារ៖ ក្រោយពេលសម្អាត អាចស្ដារបានតែពីច្បាប់បម្រុងទុក",
  "Recovery: not recoverable after pruning, except from a backup; within the grace period `git fsck --lost-found` can still find them":
    "ការស្ដារ៖ ក្រោយពេលសម្អាត អាចស្ដារបានតែពីច្បាប់បម្រុងទុក។ ក្នុងរយៈពេលអនុគ្រោះ អាចប្រើ `git fsck --lost-found` ដើម្បីរកវា",
  "Recovery: not recoverable from Git; only from a file backup or your editor's local history":
    "ការស្ដារ៖ Git មិនអាចស្ដារបានទេ។ ប្រើច្បាប់បម្រុងទុកឯកសារ ឬប្រវត្តិក្នុងកម្មវិធីកែសម្រួល",
  "Recovery: only from a backup": "ការស្ដារ៖ តែពីច្បាប់បម្រុងទុក",
  "WARNING: reflog expire plus gc --prune=now permanently deletes unreachable commits (dropped stashes, abandoned branches, amended commits). The reflog is the only way back and it is erased.":
    "ការព្រមាន៖ reflog expire រួមជាមួយ gc --prune=now លុប commit ដែលមិនអាចទៅដល់ជាអចិន្ត្រៃយ៍ (stash ដែលបានលុប សាខាដែលបោះបង់ និង commit ដែលបានកែ)។ reflog ជាមធ្យោបាយស្ដារតែមួយ ហើយវាក៏ត្រូវបានលុបដែរ។",
  "Recovery: restore from before-prune.bundle (git clone before-prune.bundle)":
    "ការស្ដារ៖ ស្ដារពី before-prune.bundle (git clone before-prune.bundle)",
  // ---- notes under generated commands
  "Note: --amend rewrites the last commit; do not amend a commit that is already pushed to a shared branch.":
    "ចំណាំ៖ --amend សរសេរ commit ចុងក្រោយឡើងវិញ។ កុំ amend commit ដែលបាន push ទៅសាខាចែករំលែករួចហើយ។",
  "Note: --filter needs a server with partial clone support.": "ចំណាំ៖ --filter ត្រូវការម៉ាស៊ីនមេដែលគាំទ្រ partial clone។",
  "Note: --follow works for a single file path only.": "ចំណាំ៖ --follow ដំណើរការសម្រាប់ផ្លូវឯកសារតែមួយប៉ុណ្ណោះ។",
  "Note: --force also adds files that .gitignore excludes: check them with git status first.":
    "ចំណាំ៖ --force ក៏បន្ថែមឯកសារដែល .gitignore ដកចេញដែរ៖ សូមពិនិត្យវាដោយ git status ជាមុន។",
  "Note: --initial-branch needs Git 2.28+.": "ចំណាំ៖ --initial-branch ត្រូវការ Git 2.28+។",
  "Note: --update-refs needs Git 2.38+.": "ចំណាំ៖ --update-refs ត្រូវការ Git 2.38+។",
  "Note: -X theirs / -X ours silently prefers one side on conflicts; review the result.":
    "ចំណាំ៖ -X theirs / -X ours ជ្រើសរើសផ្នែកម្ខាងដោយស្ងាត់ៗពេលមានជម្លោះ។ សូមពិនិត្យលទ្ធផល។",
  "Note: -i opens your editor with the todo list.": "ចំណាំ៖ -i បើកកម្មវិធីកែរបស់អ្នកជាមួយបញ្ជីការងារ។",
  "Note: -x records the source hash in the message; leave it out for private branches only.":
    "ចំណាំ៖ -x កត់ត្រា hash ប្រភពក្នុងសារ។ ទុកវាចោលសម្រាប់តែសាខាឯកជនប៉ុណ្ណោះ។",
  "Note: Blank lines in the message become separate -m paragraphs (subject, then body).":
    "ចំណាំ៖ បន្ទាត់ទទេក្នុងសារក្លាយជាកថាខណ្ឌ -m ដាច់ដោយឡែក (ចំណងជើង រួចតួសារ)។",
  "Note: Dry run is on by default: it only lists what would be deleted.":
    "ចំណាំ៖ ការសាកល្បងស្ងួតត្រូវបានបើកតាមលំនាំដើម៖ វាគ្រាន់តែរាយបញ្ជីអ្វីដែលនឹងត្រូវលុប។",
  "Note: For a merge commit pass --mainline=1 (usually) to pick the parent to keep.":
    "ចំណាំ៖ សម្រាប់ merge commit សូមបញ្ជូន --mainline=1 (ជាទូទៅ) ដើម្បីជ្រើសមេដែលត្រូវរក្សា។",
  "Note: Needs a configured GPG or SSH signing key (user.signingkey).": "ចំណាំ៖ ត្រូវការសោចុះហត្ថលេខា GPG ឬ SSH ដែលបានកំណត់ (user.signingkey)។",
  "Note: Only tracked files at that revision are archived (no .git directory, no untracked files).":
    "ចំណាំ៖ មានតែឯកសារដែលបានតាមដាននៅ revision នោះប៉ុណ្ណោះត្រូវបានដាក់ក្នុងបណ្ណសារ (គ្មានថត .git គ្មានឯកសារដែលមិនទាន់តាមដាន)។",
  "Note: Plain --force is intentionally not generated; never force-push a protected branch.":
    "ចំណាំ៖ --force ធម្មតាមិនត្រូវបានបង្កើតដោយចេតនា។ កុំ force-push ទៅសាខាដែលត្រូវបានការពារដាច់ខាត។",
  "Note: Prefer git restore --source <rev> -- <paths> on Git 2.23+.": "ចំណាំ៖ ចូលចិត្ត git restore --source <rev> -- <paths> លើ Git 2.23+។",
  "Note: Prefer git switch --create on Git 2.23+.": "ចំណាំ៖ ចូលចិត្ត git switch --create លើ Git 2.23+។",
  "Note: Preview with --no-commit --no-ff, inspect git status, then undo with git merge --abort.":
    "ចំណាំ៖ មើលជាមុនដោយ --no-commit --no-ff ពិនិត្យ git status រួចបកក្រោយដោយ git merge --abort។",
  "Note: Registers the repository and schedules hourly, daily and weekly background tasks.":
    "ចំណាំ៖ ចុះឈ្មោះ repository ហើយកំណត់ពេលការងារផ្ទៃខាងក្រោយរាល់ម៉ោង រាល់ថ្ងៃ និងរាល់សប្តាហ៍។",
  "Note: Run with --check first: it tests whether the patch applies without touching files.":
    "ចំណាំ៖ ដំណើរការជាមួយ --check ជាមុន៖ វាសាកល្បងថា patch អាចអនុវត្តបានដោយមិនប៉ះពាល់ឯកសារ។",
  "Note: The directory must be outside the current working tree.": "ចំណាំ៖ ថតត្រូវតែនៅខាងក្រៅ working tree បច្ចុប្បន្ន។",
  "Note: The script runs on every step: exit 0 means good, 1 to 127 (except 125) bad, 125 skip. Read it before you run it.":
    "ចំណាំ៖ script ដំណើរការរាល់ជំហាន៖ exit 0 មានន័យថាល្អ 1 ដល់ 127 (លើកលែង 125) មានន័យថាអាក្រក់ 125 រំលង។ សូមអានវាមុនដំណើរការ។",
  "Note: The submodule is pinned to a commit; commit .gitmodules and the new path.":
    "ចំណាំ៖ submodule ត្រូវបានខ្ទាស់ទៅ commit មួយ។ សូម commit .gitmodules និងផ្លូវថ្មី។",
  "Note: Values that start a program (core.sshCommand, core.pager, alias.x=!cmd) run with your rights; only set values you wrote.":
    "ចំណាំ៖ តម្លៃដែលចាប់ផ្តើមកម្មវិធី (core.sshCommand, core.pager, alias.x=!cmd) ដំណើរការដោយសិទ្ធិរបស់អ្នក។ កំណត់តែតម្លៃដែលអ្នកបានសរសេរប៉ុណ្ណោះ។",
  "Note: Without a revision, shortlog reads standard input when it is not a terminal; HEAD is added automatically.":
    "ចំណាំ៖ បើគ្មាន revision shortlog អាន standard input នៅពេលវាមិនមែនជា terminal។ HEAD ត្រូវបានបន្ថែមដោយស្វ័យប្រវត្តិ។",
  "Note: bisect check out older commits; commit or stash your work first and finish with git bisect reset.":
    "ចំណាំ៖ bisect checkout commit ចាស់ជាង។ សូម commit ឬ stash ការងាររបស់អ្នកជាមុន ហើយបញ្ចប់ដោយ git bisect reset។",
  "Note: main...feature (three dots) compares the feature branch with its merge base; main..feature compares tips.":
    "ចំណាំ៖ main...feature (ចុចបី) ប្រៀបធៀបសាខា feature ជាមួយ merge base របស់វា។ main..feature ប្រៀបធៀបចុងទាំងពីរ។",
  "Note: pull --rebase rewrites your unpushed local commits; --ff-only refuses anything that is not a fast-forward.":
    "ចំណាំ៖ pull --rebase សរសេរ commit ក្នុងម៉ាស៊ីនដែលមិនទាន់ push ឡើងវិញ។ --ff-only បដិសេធអ្វីដែលមិនមែនជា fast-forward។",
  "Note: this works on the working-tree copy; with partially staged files use lint-staged instead.":
    "ចំណាំ៖ វាដំណើរការលើច្បាប់ចម្លង working tree។ សម្រាប់ឯកសារដែលរៀបចំមួយផ្នែក សូមប្រើ lint-staged វិញ។",
  // ---- section comments in generated scripts
  "Show it": "បង្ហាញវា",
  "Register it": "ចុះឈ្មោះវា",
  "Every time": "រាល់ពេល",
  "One time": "ម្តងប៉ុណ្ណោះ",
  "On the server": "នៅលើម៉ាស៊ីនមេ",
  "Back to everything": "ត្រឡប់ទៅអ្វីៗទាំងអស់",
  "Remove it": "លុបវា",
  "Check the result": "ពិនិត្យលទ្ធផល",
  "Cheat sheet": "សន្លឹកកំណត់ត្រាខ្លី",
  "Mixed reset": "កំណត់ឡើងវិញបែបលាយ",
  "Unstage (content stays)": "ដកការរៀបចំចេញ (ខ្លឹមសារនៅដដែល)",
  "While stopped": "ពេលបានឈប់",
  "If it stops on a conflict": "ប្រសិនបើវាឈប់នៅជម្លោះ",
  "If the merge stops on conflicts": "ប្រសិនបើការបញ្ចូលឈប់នៅជម្លោះ",
  "Needs a clean working tree": "ត្រូវការ working tree ស្អាត",
  "Repository statistics": "ស្ថិតិ repository",
  "Install and run (npm)": "ដំឡើង និងដំណើរការ (npm)",
  "Backup and preview": "បម្រុងទុក និងមើលជាមុន",
  "Amend (replaces the last commit with a new one)": "កែ commit (ជំនួស commit ចុងក្រោយដោយមួយថ្មី)",
  "Is this clone shallow?": "តើ clone នេះជា shallow ឬទេ?",
  "Upstream of one branch": "upstream នៃសាខាមួយ",
  "Set the upstream": "កំណត់ upstream",
  "Older Git (before 2.23)": "Git ចាស់ជាង (មុន 2.23)",
  "Local rename (safe; the commits are untouched)": "ប្តូរឈ្មោះក្នុងម៉ាស៊ីន (សុវត្ថិភាព៖ commit មិនត្រូវបានប៉ះពាល់)",
  "1. Anything uncommitted? (read-only)": "មានអ្វីមិនទាន់ commit ទេ? (សម្រាប់តែអាន)",
  "Anything uncommitted? (read-only)": "មានអ្វីមិនទាន់ commit ទេ? (សម្រាប់តែអាន)",
  "equals these configuration keys": "ស្មើនឹងកូនសោការកំណត់ទាំងនេះ",
  "Or make an existing local branch track it": "ឬឱ្យសាខាក្នុងម៉ាស៊ីនដែលមានស្រាប់តាមដានវា",
  "Commits that would be sent": "commit ដែលនឹងត្រូវបានផ្ញើ",
  "Tags that exist locally but not on the remote": "tag ដែលមានក្នុងម៉ាស៊ីន ប៉ុន្តែគ្មានលើ remote",
  "Make Git print longer abbreviations everywhere": "ឱ្យ Git បោះពុម្ពអក្សរកាត់វែងជាងនៅគ្រប់ទីកន្លែង",
  "Moving commits can cause conflicts: git rebase --abort restores everything.":
    "ការផ្លាស់ទី commit អាចបង្កជម្លោះ៖ git rebase --abort ស្តារអ្វីៗទាំងអស់។",
  "Only for commits that are not pushed yet.": "សម្រាប់តែ commit ដែលមិនទាន់ push ប៉ុណ្ណោះ។",
  "Never split commits that others already pulled.": "កុំបំបែក commit ដែលអ្នកដទៃបានទាញរួចហើយដាច់ខាត។",
  "Changed your mind? the commit is still in the reflog:": "ប្តូរចិត្ត? commit នៅតែមាននៅក្នុង reflog៖",
  "Find the pre-rebase state (read-only)": "រកស្ថានភាពមុន rebase (សម្រាប់តែអាន)",
  "Find the state before the rebase (read-only)": "រកស្ថានភាពមុន rebase (សម្រាប់តែអាន)",
  "Revert the merge": "បកក្រោយការបញ្ចូល",
  "Check the result, then go back if it is wrong": "ពិនិត្យលទ្ធផល រួចត្រឡប់ក្រោយប្រសិនបើខុស",
  "Which parent is the mainline? (read-only)": "តើមេមួយណាជា mainline? (សម្រាប់តែអាន)",
  "Compare before you move": "ប្រៀបធៀបមុនពេលអ្នកផ្លាស់ទី",
  "Soft reset: history moves, files and index stay": "Soft reset៖ ប្រវត្តិផ្លាស់ទី ឯកសារ និង index នៅដដែល",
  "Last part: everything left": "ផ្នែកចុងក្រោយ៖ អ្វីដែលនៅសល់ទាំងអស់",
  "Open a pull request": "បើក pull request",
  "Signing setup (once). GPG:": "ការរៀបចំចុះហត្ថលេខា (ម្តង)។ GPG៖",
  "Apply with a clean working tree, after checking:": "អនុវត្តជាមួយ working tree ស្អាត បន្ទាប់ពីពិនិត្យ៖",
  "Run from the repository root with a clean working tree (git status).": "ដំណើរការពីឫស repository ជាមួយ working tree ស្អាត (git status)។",
  "Merge with a merge commit, even when a fast-forward would be possible": "បញ្ចូលដោយ merge commit ទោះបីជា fast-forward អាចធ្វើបានក៏ដោយ",
  "Undo it later as one unit (new commit, safe on shared branches)": "បកក្រោយវាពេលក្រោយជាឯកតាតែមួយ (commit ថ្មី សុវត្ថិភាពលើសាខាចែករំលែក)",
  "Skip = this commit is NOT applied and its change is lost from the rewritten branch":
    "រំលង = commit នេះមិនត្រូវបានអនុវត្តទេ ហើយការផ្លាស់ប្តូររបស់វាបាត់ពីសាខាដែលសរសេរឡើងវិញ",
  "Is the same change already upstream? (empty result = yes, skipping is safe)":
    "តើការផ្លាស់ប្តូរដូចគ្នានៅ upstream រួចហើយឬនៅ? (លទ្ធផលទទេ = បាទ/ចាស ការរំលងមានសុវត្ថិភាព)",
  "Which commit is being applied right now?": "តើ commit មួយណាកំពុងត្រូវបានអនុវត្តឥឡូវនេះ?",
  "If this step became empty (the change already exists upstream)": "ប្រសិនបើជំហាននេះក្លាយជាទទេ (ការផ្លាស់ប្តូរមាននៅ upstream រួចហើយ)",
  "If you remove a line here THAT COMMIT WILL BE LOST.": "ប្រសិនបើអ្នកលុបបន្ទាត់នៅទីនេះ COMMIT នោះនឹងបាត់។",
  "These lines can be re-ordered; they are executed from top to bottom.": "បន្ទាត់ទាំងនេះអាចរៀបឡើងវិញ។ ពួកវាត្រូវបានដំណើរការពីលើចុះក្រោម។",
  "Lines starting with # are removed by Git when you save the message (default cleanup).":
    "បន្ទាត់ដែលចាប់ផ្តើមដោយ # ត្រូវបាន Git លុបនៅពេលអ្នករក្សាទុកសារ (ការសម្អាតលំនាំដើម)។",
  "Replace the todo list of git rebase --interactive <base> with:": "ជំនួសបញ្ជីការងារនៃ git rebase --interactive <base> ដោយ៖",
  "Or apply the original patch backwards: git apply -R change.patch": "ឬអនុវត្ត patch ដើមថយក្រោយ៖ git apply -R change.patch",
  "Keep files out of the archive (.gitattributes)": "រក្សាឯកសារឱ្យនៅក្រៅបណ្ណសារ (.gitattributes)",
  "The archive contains the committed files of the revision only: no .git, no untracked files.":
    "បណ្ណសារមានតែឯកសារដែលបាន commit នៃ revision ប៉ុណ្ណោះ៖ គ្មាន .git គ្មានឯកសារដែលមិនទាន់តាមដាន។",
  "A bare repository has no working tree: you cannot run git status or edit files in it.":
    "repository ទទេ (bare) គ្មាន working tree ទេ៖ អ្នកមិនអាចដំណើរការ git status ឬកែឯកសារនៅក្នុងវាបានទេ។",
  "Use SSH keys for access; never share one account's password.": "ប្រើសោ SSH សម្រាប់ការចូលប្រើ។ កុំចែករំលែកពាក្យសម្ងាត់គណនីតែមួយដាច់ខាត។",
  "or push an existing project": "ឬ push គម្រោងដែលមានស្រាប់",
  "Missing objects are fetched on demand from the promisor remote:": "object ដែលបាត់ត្រូវបានទាញតាមតម្រូវការពី promisor remote៖",
  "All of these only read": "ទាំងអស់នេះគ្រាន់តែអាន",
  "Safe maintenance (no history is lost)": "ការថែទាំដែលមានសុវត្ថិភាព (គ្មានប្រវត្តិបាត់)",
  "Reading the result: no output (or only 'dangling ...') is fine. 'missing', 'broken link' or 'corrupt' means damaged objects:":
    "ការអានលទ្ធផល៖ គ្មានលទ្ធផល (ឬមានតែ 'dangling ...') គឺល្អ។ 'missing', 'broken link' ឬ 'corrupt' មានន័យថា object ខូច៖",
  "copy .git elsewhere first": "ចម្លង .git ទៅកន្លែងផ្សេងជាមុន",
  "otherwise clone again and copy over unpushed work (git format-patch / git bundle).":
    "បើមិនដូច្នោះ clone ម្តងទៀត ហើយចម្លងការងារដែលមិនទាន់ push (git format-patch / git bundle)។",
  "git fetch origin  (refetches missing objects from the remote)": "git fetch origin  (ទាញ object ដែលបាត់ឡើងវិញពី remote)",
  "A clone from a bundle only has the branches stored in it; other local branches: git branch <name> origin/<name>":
    "clone ពី bundle មានតែសាខាដែលរក្សាទុកក្នុងវាប៉ុណ្ណោះ។ សាខាក្នុងម៉ាស៊ីនផ្សេងទៀត៖ git branch <name> origin/<name>",
  "The real push is withheld: tick the confirmation option to add it.": "push ពិតត្រូវបានលាក់ទុក៖ សូមធីកជម្រើសបញ្ជាក់ដើម្បីបន្ថែមវា។",
  "Each update (fetch from the source, push everything to the mirror)": "រាល់ការធ្វើបច្ចុប្បន្នភាព (ទាញពីប្រភព push អ្វីៗទាំងអស់ទៅកញ្ចក់)",
  "WARNING: --mirror deletes branches and tags on the target that no longer exist on the source, and overwrites diverged ones.":
    "ការព្រមាន៖ --mirror លុបសាខា និង tag នៅលើគោលដៅដែលលែងមាននៅលើប្រភព ហើយសរសេរជាន់លើសាខាដែលបែកគ្នា។",
  "Authenticate with SSH keys or a credential helper; no token belongs in these URLs.":
    "ផ្ទៀងផ្ទាត់ដោយសោ SSH ឬ credential helper។ គ្មាន token ត្រូវដាក់ក្នុង URL ទាំងនេះទេ។",
  "Repository migration (bash). Read it, then run it yourself. Authenticate with SSH keys or a credential helper.":
    "ការផ្លាស់ប្តូរ repository (bash)។ សូមអានវា រួចដំណើរការដោយខ្លួនឯង។ ផ្ទៀងផ្ទាត់ដោយសោ SSH ឬ credential helper។",
  "Migrate a repository with all branches and tags (bash; run it yourself after reading it).":
    "ផ្លាស់ប្តូរ repository ជាមួយសាខា និង tag ទាំងអស់ (bash៖ ដំណើរការដោយខ្លួនឯងបន្ទាប់ពីអានវា)។",
  "Then publish a fixed version (for example a patch bump) instead of reusing the tag name.":
    "បន្ទាប់មកបោះពុម្ពកំណែដែលបានជួសជុល (ឧទាហរណ៍ patch bump) ជំនួសឱ្យការប្រើឈ្មោះ tag ឡើងវិញ។",
  "Option 1 (recommended): undo with new commits; history is not rewritten": "ជម្រើស ១ (ណែនាំ)៖ បកក្រោយដោយ commit ថ្មី។ ប្រវត្តិមិនត្រូវបានសរសេរឡើងវិញ",
  "Option 2: withdraw the bad tag and release page": "ជម្រើស ២៖ ដកយក tag អាក្រក់ និងទំព័រចេញផ្សាយ",
  "Create the release (notes are generated from the pull requests)": "បង្កើតការចេញផ្សាយ (កំណត់ចំណាំត្រូវបានបង្កើតពី pull request)",
  "Dropped stashes stay in the object store until git gc prunes them (default two weeks for unreachable objects).":
    "stash ដែលបានទម្លាក់នៅក្នុងឃ្លាំង object រហូតដល់ git gc កាត់វា (លំនាំដើមពីរសប្តាហ៍សម្រាប់ object ដែលមិនអាចទៅដល់)។",
  "Candidates (upstream deleted on the remote): old/experiment": "បេក្ខជន (upstream ត្រូវបានលុបនៅលើ remote)៖ old/experiment",
  "On conflicts: fix the files, git add them, then": "ពេលមានជម្លោះ៖ ជួសជុលឯកសារ git add វា រួច",
  "Also consider a ruleset (newer): Settings > Rules > Rulesets; it can protect many branches by pattern.":
    "ពិចារណា ruleset ផងដែរ (ថ្មីជាង)៖ Settings > Rules > Rulesets។ វាអាចការពារសាខាច្រើនតាមគំរូ។",
  "One time: add the original repository as 'upstream'": "ម្តងប៉ុណ្ណោះ៖ បន្ថែម repository ដើមជា 'upstream'",
  "Plain Git hook: .git/hooks/commit-msg (chmod +x)": "Git hook ធម្មតា៖ .git/hooks/commit-msg (chmod +x)",
  "With husky 9: npx husky init, then put the same command in .husky/commit-msg":
    "ជាមួយ husky 9៖ npx husky init រួចដាក់ពាក្យបញ្ជាដូចគ្នានៅក្នុង .husky/commit-msg",
  "How far apart? (left = only local, right = only remote)": "ឆ្ងាយប៉ុនណា? (ឆ្វេង = មានតែក្នុងម៉ាស៊ីន ស្តាំ = មានតែ remote)",
  // ---- report lines (analyzers)
  "Top authors:": "អ្នកនិពន្ធកំពូល៖",
  "Top months:": "ខែកំពូល៖",
  "Per weekday:": "តាមថ្ងៃក្នុងសប្តាហ៍៖",
  "Per month:": "តាមខែ៖",
  "Top level:": "កម្រិតកំពូល៖",
  "Files by churn:": "ឯកសារតាមការផ្លាស់ប្តូរ៖",
  "All bumps:": "ការបង្កើនទាំងអស់៖",
  "Steps between consecutive versions:": "ជំហានរវាងកំណែជាប់គ្នា៖",
  "Working tree: has changes": "Working tree៖ មានការផ្លាស់ប្តូរ",
  "Merge or delete bottom-up: a branch listed on the right goes first.": "បញ្ចូល ឬលុបពីក្រោមឡើងលើ៖ សាខាដែលរាយនៅខាងស្តាំទៅមុន។",
  "Build metadata is ignored when versions are compared (semver 2.0.0, rule 10).":
    "ទិន្នន័យ build ត្រូវបានមិនអើពើពេលប្រៀបធៀបកំណែ (semver 2.0.0 ច្បាប់ 10)។",
  "Always preview first: git merge-tree --write-tree <target> <source>  (Git 2.38+)":
    "មើលជាមុនជានិច្ច៖ git merge-tree --write-tree <target> <source>  (Git 2.38+)",
  "To hide whitespace changes while reviewing: git diff -w   (ignore all)  or  git diff --ignore-space-change   or  git diff --ignore-blank-lines":
    "ដើម្បីលាក់ការផ្លាស់ប្តូរចន្លោះពេលពិនិត្យ៖ git diff -w   (មិនអើពើទាំងអស់)  ឬ  git diff --ignore-space-change   ឬ  git diff --ignore-blank-lines",
  "To find whitespace errors before committing: git diff --check": "ដើម្បីរកកំហុសចន្លោះមុន commit៖ git diff --check",
  "Rename detection is not applied here; check git merge-tree --write-tree for the real answer.":
    "ការរកឃើញការប្តូរឈ្មោះមិនត្រូវបានអនុវត្តនៅទីនេះទេ។ សូមពិនិត្យ git merge-tree --write-tree សម្រាប់ចម្លើយពិត។",
  "Proposed todo (oldest first). Review every line: this is a suggestion, not a verdict.":
    "បញ្ជីការងារដែលស្នើ (ចាស់បំផុតមុន)។ សូមពិនិត្យគ្រប់បន្ទាត់៖ នេះជាសំណើ មិនមែនជាសាលក្រមទេ។",
  "Keep the first line as pick; change pick to squash (keep all messages) or fixup (discard the message) on the others.":
    "រក្សាបន្ទាត់ដំបូងជា pick។ ប្តូរ pick ទៅ squash (រក្សាសារទាំងអស់) ឬ fixup (បោះបង់សារ) លើបន្ទាត់ផ្សេងទៀត។",
  "Accept the todo as it is: the fixup! commit is already placed under its target.":
    "ទទួលយកបញ្ជីការងារដូចដែលមាន៖ commit fixup! ត្រូវបានដាក់នៅក្រោមគោលដៅរបស់វារួចហើយ។",
  "End the session and return to your branch: git bisect reset": "បញ្ចប់វគ្គ ហើយត្រឡប់ទៅសាខារបស់អ្នក៖ git bisect reset",
  "Total conflicts: 0": "ជម្លោះសរុប៖ 0",
};

const SCENARIO_KH: Record<string, string> = {
  "diverged, main and feature each have one new commit (can merge cleanly)":
    "បែកគ្នា main និង feature នីមួយៗមាន commit ថ្មីមួយ (អាចបញ្ចូលគ្នាបានស្អាត)",
  "dirty, 3 commits plus uncommitted edits and an untracked file": "កខ្វក់ មាន commit ៣ ព្រមទាំងការកែដែលមិនទាន់ commit និងឯកសារមួយដែលមិនទាន់តាមដាន",
  "linear, 3 commits on main": "ត្រង់ មាន commit ៣ នៅលើ main",
  "remote, origin plus a clone named local; both have new commits (diverged)":
    "ពីចម្ងាយ origin បូក clone ឈ្មោះ local ទាំងពីរមាន commit ថ្មី (បែកគ្នា)",
  "rebase, feature has 3 commits (one is fixup!) and main moved on": "rebase feature មាន commit ៣ (មួយជា fixup!) ហើយ main បានទៅមុខ",
  "conflict, main and feature edit the same line (merging conflicts)": "ជម្លោះ main និង feature កែបន្ទាត់តែមួយ (ការបញ្ចូលគ្នាមានជម្លោះ)",
  "empty, an empty repository": "ទទេ repository ទទេ",
};

const REWRITE_WARN_RE =
  /^WARNING: Rewritten commits have new ids: pushing them replaces (\S+) and breaks everyone who based work on the old commits\.$/;
const REWRITE_REC_RE =
  /^Recovery: your local backup branch (\S+) and the remote backup branch created below \(a local ref, not a copy on the server\)/;
const SIM_RE = /^Simulation only: an in-memory repository \(scenario: (.+)\)\. Nothing on your disk is touched and nothing is executed\.$/;
const MARK_RE = /^(\s*)(#{1,3} |\/\/ ?|# )?(\d+[a-z]?[.)] )?(.*?)(\s*)$/;
const EQ_RE = /^(\s*)== (.+) ==(\s*)$/;
const SCOPE_RE = /^Scope: (\w+)\s+file: (.+)$/;
const VARS_RE = /^Variables expected: (.+)$/;

const lookup = (s: string): string | undefined => (Object.hasOwn(DICT, s) ? DICT[s] : Object.hasOwn(DICT2, s) ? DICT2[s] : undefined);

const discardScopes: Record<string, string> = {
  file: "ក្នុងឯកសារ",
  tracked: "ក្នុងឯកសារដែល Git តាមដាន",
  untracked: "ក្នុងឯកសារដែល Git មិនតាមដាន",
  everything: "ទាំងអស់",
};

function reportOrWarning(body: string): string | undefined {
  const total = /^Total lines (added|deleted): (\d+)$/.exec(body);
  if (total) return `ចំនួនបន្ទាត់ដែលបាន${total[1] === "added" ? "បន្ថែម" : "លុប"}សរុប៖ ${total[2]}`;
  const authors = /^Total (\d+) commits, (\d+) authors\. Bus factor \(people for 50%\): (\d+)\.$/.exec(body);
  if (authors) return `សរុប ${authors[1]} commit ពីអ្នកនិពន្ធ ${authors[2]} នាក់។ ចំនួនអ្នកនិពន្ធដែលរួមចំណែក 50%៖ ${authors[3]} នាក់។`;
  const share = /^Commits: (\d+) of (\d+) \(([\d.]+%)\)$/.exec(body);
  if (share) return `ចំនួន commit៖ ${share[1]} ក្នុងចំណោម ${share[2]} (${share[3]})`;
  const span = /^Commits: (\d+) over (\d+) days \((\S+) to (\S+)\)$/.exec(body);
  if (span) return `ចំនួន commit៖ ${span[1]} ក្នុងរយៈពេល ${span[2]} ថ្ងៃ (ពី ${span[3]} ដល់ ${span[4]})`;
  const requests = /^(Pull|Merge) requests: (\d+)  merged (\d+)  closed unmerged (\d+)  open (\d+)$/.exec(body);
  if (requests) return `សំណើ ${requests[1]}៖ ${requests[2]}  បានបញ្ចូល ${requests[3]}  បានបិទដោយមិនបញ្ចូល ${requests[4]}  នៅបើក ${requests[5]}`;
  const size = /^Size \((lines|files) changed\): median ([\d.,]+), largest (\d+)$/.exec(body);
  if (size) return `ទំហំ (ចំនួន${size[1] === "lines" ? "បន្ទាត់" : "ឯកសារ"}ដែលបានកែ)៖ មេដ្យាន ${size[2]} ធំបំផុត ${size[3]}`;
  const restore = /^WARNING: restore overwrites (.+) in the working tree: edits that are not committed are lost\.$/.exec(body);
  if (restore) return `ការព្រមាន៖ restore សរសេរជំនួស ${restore[1]} ក្នុងថតការងារ។ ការកែប្រែដែលមិនទាន់ commit នឹងបាត់បង់។`;
  const discard =
    /^WARNING: Discarding (file|tracked|untracked|everything) changes is permanent for anything not committed\.( -x also removes ignored files such as \.env and local config\.)?$/.exec(
      body,
    );
  if (discard)
    return `ការព្រមាន៖ ការបោះបង់ការកែប្រែ${discardScopes[discard[1]]} នឹងលុបការងារដែលមិនទាន់ commit ជាអចិន្ត្រៃយ៍។${discard[2] ? " -x ក៏លុបឯកសារដែល Git មិនអើពើ ដូចជា .env និងឯកសារកំណត់រចនាសម្ព័ន្ធក្នុងម៉ាស៊ីនដែរ។" : ""}`;
  const push =
    /^WARNING: A forced push replaces (\S+) with your local (\S+)\. Commits that exist only on the remote are removed, and teammates who pulled them must reset\.(?: (\S+) usually is a protected branch: do not do this\.)?$/.exec(
      body,
    );
  if (push)
    return `ការព្រមាន៖ ការ push ដោយបង្ខំជំនួស ${push[1]} ដោយ ${push[2]} ក្នុងម៉ាស៊ីន។ commit ដែលមានតែនៅលើម៉ាស៊ីនមេនឹងត្រូវលុប ហើយសមាជិកក្រុមដែលបានទាញវាត្រូវធ្វើ reset។${push[3] ? ` ជាទូទៅ ${push[3]} ជាសាខាដែលបានការពារ។ កុំធ្វើបែបនេះ។` : ""}`;
  const backup = /^Recovery: backup branch (\S+)$/.exec(body);
  if (backup) return `ការស្ដារ៖ សាខាបម្រុងទុក ${backup[1]}`;
  const recovery = /^Recovery: (git push \S+ backup\/\S+ --force-with-lease), or git reset to the backup branch$/.exec(body);
  if (recovery) return `ការស្ដារ៖ ${recovery[1]} ឬប្រើ git reset ទៅសាខាបម្រុងទុក`;
}

function khLine(line: string): string {
  if (line.length < 4 || line.length > 600) return line;
  const eq = EQ_RE.exec(line);
  if (eq) {
    const k = lookup(eq[2]);
    return k ? `${eq[1]}== ${k} ==${eq[3]}` : line;
  }
  const m = MARK_RE.exec(line);
  if (!m) return line;
  const [, lead, mark = "", num = "", body, tail] = m;
  const field = /^(Environment |Global opts |Subcommand  |Arguments   |Paths \(--\)  ): (.+)$/.exec(body);
  if (field) {
    const names: Record<string, string> = {
      Environment: "បរិស្ថាន",
      "Global opts": "ជម្រើសទូទៅ",
      Subcommand: "ពាក្យបញ្ជារង",
      Arguments: "អាគុយម៉ង់",
      "Paths (--)": "ផ្លូវ (--)",
    };
    return lead + mark + num + names[field[1].trim()] + "៖ " + (field[2] === "(none)" ? "(គ្មាន)" : field[2]) + tail;
  }
  const sim = SIM_RE.exec(body);
  if (sim) {
    const sc = SCENARIO_KH[sim[1]];
    if (!sc) return line;
    return `${lead}${mark}${num}ការក្លែងធ្វើប៉ុណ្ណោះ៖ repository ក្នុងអង្គចងចាំ (សេណារីយ៉ូ៖ ${sc})។ គ្មានអ្វីលើថាសរបស់អ្នកត្រូវបានប៉ះពាល់ ហើយគ្មានអ្វីត្រូវបានដំណើរការទេ។${tail}`;
  }
  const rw = REWRITE_WARN_RE.exec(body);
  if (rw)
    return `${lead}${mark}${num}ការព្រមាន៖ commit ដែលសរសេរឡើងវិញមានលេខសម្គាល់ថ្មី៖ ការ push ជំនួស ${rw[1]} ហើយប៉ះពាល់ដល់អ្នកគ្រប់គ្នាដែលផ្អែកការងារលើ commit ចាស់។${tail}`;
  const rr = REWRITE_REC_RE.exec(body);
  if (rr)
    return `${lead}${mark}${num}ការស្តារ៖ សាខាបម្រុងទុកក្នុងម៉ាស៊ីនរបស់អ្នក ${rr[1]} និងសាខាបម្រុងទុកពីចម្ងាយដែលបានបង្កើតខាងក្រោម (ជា ref ក្នុងម៉ាស៊ីន មិនមែនជាច្បាប់ចម្លងនៅលើម៉ាស៊ីនមេទេ)${body.slice(rr[0].length)}${tail}`;
  const gc = GIT_CMD_RE.exec(body);
  if (gc && Object.hasOwn(GIT_DESC, gc[2])) return `${lead}${mark}${num}${gc[1]}: ${GIT_DESC[gc[2]]}${tail}`;
  const scope = SCOPE_RE.exec(body);
  if (scope) return `${lead}${mark}${num}វិសាលភាព៖ ${scope[1]}   ឯកសារ៖ ${scope[2]}${tail}`;
  const vars = VARS_RE.exec(body);
  if (vars) return `${lead}${mark}${num}អថេរដែលរំពឹងទុក៖ ${vars[1]}${tail}`;
  const hit = reportOrWarning(body) ?? lookup(body) ?? lookup(body.replace(/:$/, ""));
  if (hit !== undefined) {
    const colon = !lookup(body) && lookup(body.replace(/:$/, "")) ? "៖" : "";
    return `${lead}${mark}${num}${hit}${colon}${tail}`;
  }
  return line;
}

/** Khmer pages: translate the known explanatory lines of a generated text (English text is returned unchanged). */
export function khLines(text: string): string {
  let changed = false;
  const out = text.split("\n").map((l) => {
    const first = khLine(l);
    const t = first === l ? khMore(l) : first;
    if (t !== l) changed = true;
    return t;
  });
  return changed ? out.join("\n") : text;
}
