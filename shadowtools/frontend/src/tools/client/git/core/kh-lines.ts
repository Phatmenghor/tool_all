/* Khmer rendering of the shared explanatory lines that Git tools write around their commands (report headings, step labels,
 * warnings, footers, comment lines of generated scripts and CI files). One post-processing step in toEngine (core/spec.ts)
 * instead of a patch per tool (same pattern as docker/core/kh-lines.ts): a line is translated only when its text is in the
 * dictionary, after removing a leading comment marker ("# ", "// ", "## ", "### ") and a "N. " / "N) " number, so commands,
 * refs, ids, file names and unknown lines stay as written. English output is never touched. */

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
  "STEP 3: destructive command (you confirmed that you understand the loss above)": "ជំហាន ៣៖ ពាក្យបញ្ជាដែលបំផ្លាញ (អ្នកបានបញ្ជាក់ថាអ្នកយល់ពីការបាត់បង់ខាងលើ)",
  "STEP 3: the destructive command is NOT shown yet.": "ជំហាន ៣៖ ពាក្យបញ្ជាដែលបំផ្លាញមិនទាន់ត្រូវបានបង្ហាញទេ។",
  'Tick "I understand" (confirm) after you have run steps 1 and 2 to emit it.': 'សូមធីក "ខ្ញុំយល់" (បញ្ជាក់) បន្ទាប់ពីអ្នកបានដំណើរការជំហាន ១ និង ២ ដើម្បីបង្ហាញវា។',
  "Nothing below runs by itself. Read each step, run the preview first.": "គ្មានអ្វីខាងក្រោមដំណើរការដោយខ្លួនឯងទេ។ សូមអានគ្រប់ជំហាន ហើយដំណើរការការមើលជាមុនសិន។",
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
  "Note: --include-untracked also stashes new files; --all adds ignored files.": "ចំណាំ៖ --include-untracked ក៏ stash ឯកសារថ្មីដែរ។ --all បន្ថែមឯកសារដែលត្រូវបានមិនអើពើ។",
  "Needs Git 2.13 or newer.": "ត្រូវការ Git 2.13 ឬថ្មីជាង។",
  "Needs Git 2.23 or newer.": "ត្រូវការ Git 2.23 ឬថ្មីជាង។",
  "Git older than 2.23": "Git ចាស់ជាង 2.23",
  "first push, sets the upstream": "push លើកដំបូង កំណត់ upstream",
  "build output": "លទ្ធផល build",
  "Project specific": "ជាក់លាក់សម្រាប់គម្រោង",
  "Compare the fingerprint with the one IT publishes.": "ប្រៀបធៀបស្នាមម្រាមដៃជាមួយអ្វីដែលផ្នែក IT បោះពុម្ព។",
  "Note: Release tags should be annotated: they carry author, date and message.": "ចំណាំ៖ tag ចេញផ្សាយគួរមានកំណត់ចំណាំ៖ ពួកវាមានអ្នកនិពន្ធ កាលបរិច្ឆេទ និងសារ។",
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
  "Use a project/personal access token with the least scope needed (api for writes).": "សូមប្រើ project/personal access token ដែលមានវិសាលភាពតិចបំផុតដែលត្រូវការ (api សម្រាប់ការសរសេរ)។",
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
  "Authentication token (glrt-...) is written by \"gitlab-runner register\". Never commit this file with the token in it.":
    "Authentication token (glrt-...) ត្រូវបានសរសេរដោយ \"gitlab-runner register\"។ កុំ commit ឯកសារនេះដែលមាន token នៅក្នុងវាដាច់ខាត។",
  "// `when { branch }` and `when { tag }` need a Multibranch Pipeline job.": "// `when { branch }` និង `when { tag }` ត្រូវការការងារ Multibranch Pipeline។",
  "Credentials are referenced by id only; create them in Manage Jenkins > Credentials.": "Credentials ត្រូវបានយោងតាមលេខសម្គាល់ប៉ុណ្ណោះ។ សូមបង្កើតវានៅក្នុង Manage Jenkins > Credentials។",
  "Verify the signature of the UNCOMPRESSED tar. Import the maintainer key from kernel.org and check its fingerprint on kernel.org first:":
    "ផ្ទៀងផ្ទាត់ហត្ថលេខានៃ tar ដែលមិនបានបង្ហាប់។ នាំចូលសោអ្នកថែទាំពី kernel.org ហើយពិនិត្យស្នាមម្រាមដៃរបស់វានៅ kernel.org ជាមុន៖",
  "The default repository has the version of your Ubuntu release. The git-core PPA (maintained by the Git packagers for Ubuntu) provides newer builds; a PPA is third-party trust, so add it only if you need a newer version.":
    "repository លំនាំដើមមានកំណែនៃការចេញផ្សាយ Ubuntu របស់អ្នក។ git-core PPA (ថែទាំដោយអ្នកវេចខ្ចប់ Git សម្រាប់ Ubuntu) ផ្តល់កំណែថ្មីជាង។ PPA ជាការទុកចិត្តភាគីទីបី ដូច្នេះបន្ថែមវាតែនៅពេលអ្នកត្រូវការកំណែថ្មីជាង។",
  "Do NOT set http.sslVerify=false or GIT_SSL_NO_VERIFY: it hides interception and man-in-the-middle attacks. If it is already set: git config --global --unset http.sslVerify":
    "កុំកំណត់ http.sslVerify=false ឬ GIT_SSL_NO_VERIFY៖ វាលាក់ការស្ទាក់ចាប់ និងការវាយប្រហារ man-in-the-middle។ ប្រសិនបើវាត្រូវបានកំណត់រួចហើយ៖ git config --global --unset http.sslVerify",
  "Environment variables used by Git and curl (add to your shell profile):": "អថេរបរិស្ថានដែល Git និង curl ប្រើ (បន្ថែមទៅ shell profile របស់អ្នក)៖",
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
  "Push rejected: the remote branch has commits you do not have (non-fast-forward)": "Push ត្រូវបានបដិសេធ៖ សាខាពីចម្ងាយមាន commit ដែលអ្នកមិនមាន (non-fast-forward)",
  "Dubious ownership: the repository folder belongs to another user": "ភាពជាម្ចាស់គួរឱ្យសង្ស័យ៖ ថត repository ជារបស់អ្នកប្រើផ្សេង",
  "Check the date and time of this machine first.": "សូមពិនិត្យកាលបរិច្ឆេទ និងម៉ោងរបស់ម៉ាស៊ីននេះជាមុនសិន។",
  "Fix the server certificate if you operate it (full chain, correct hostname, not expired).": "ជួសជុលវិញ្ញាបនបត្រម៉ាស៊ីនមេ ប្រសិនបើអ្នកជាអ្នកគ្រប់គ្រងវា (ខ្សែសង្វាក់ពេញលេញ ឈ្មោះម៉ាស៊ីនត្រឹមត្រូវ មិនទាន់ផុតកំណត់)។",
  "On Linux, install the CA into the system store (update-ca-certificates / update-ca-trust) so Git and curl both use it.":
    "នៅលើ Linux សូមតំឡើង CA ចូលក្នុងឃ្លាំងប្រព័ន្ធ (update-ca-certificates / update-ca-trust) ដើម្បីឱ្យ Git និង curl ប្រើវាទាំងពីរ។",
  "On Windows, use the Windows certificate store: `git config --global http.sslBackend schannel`.": "នៅលើ Windows សូមប្រើឃ្លាំងវិញ្ញាបនបត្រ Windows៖ `git config --global http.sslBackend schannel`។",
  "Fork the repository and clone your fork.": "Fork repository ហើយ clone fork របស់អ្នក។",
  "Print the remote URL and compare it with the address in the browser.": "បោះពុម្ព URL ពីចម្ងាយ ហើយប្រៀបធៀបជាមួយអាសយដ្ឋាននៅក្នុងកម្មវិធីរុករក។",
  "Best: make the folder yours (change the owner) so the check passes.": "ល្អបំផុត៖ ធ្វើឱ្យថតជារបស់អ្នក (ប្តូរម្ចាស់) ដើម្បីឱ្យការត្រួតពិនិត្យជាប់។",
  "Avoid `safe.directory '*'`: it turns the protection off for every repository.": "ចៀសវាង `safe.directory '*'`៖ វាបិទការការពារសម្រាប់គ្រប់ repository។",
  "Open the URL in the browser while signed in: if it does not load there, ask the owner for access.": "បើក URL នៅក្នុងកម្មវិធីរុករកពេលកំពុងចូលគណនី៖ ប្រសិនបើវាមិនបើកនៅទីនោះ សូមសុំសិទ្ធិពីម្ចាស់។",
  "Otherwise trust exactly this path: `git config --global --add safe.directory /srv/app`.": "បើមិនដូច្នោះទេ សូមទុកចិត្តតែផ្លូវនេះ៖ `git config --global --add safe.directory /srv/app`។",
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
  "Use it when: Teams that cannot deploy on every merge and need staged environments.": "ប្រើនៅពេល៖ ក្រុមដែលមិនអាចដាក់ឱ្យប្រើគ្រប់ការបញ្ចូលគ្នា ហើយត្រូវការបរិស្ថានជាដំណាក់កាល។",
  "Use it when: Teams with strong automated tests and continuous delivery.": "ប្រើនៅពេល៖ ក្រុមដែលមានតេស្តស្វ័យប្រវត្តិរឹងមាំ និងការចែកចាយជាបន្តបន្ទាប់។",
  "Use it when: Teams that map branches to environments and want auditable promotions.": "ប្រើនៅពេល៖ ក្រុមដែលផ្គូផ្គងសាខាទៅបរិស្ថាន ហើយចង់បានការលើកកម្រិតដែលអាចសវនកម្មបាន។",
  "Use it when: Small and medium teams that want reviews without a heavy process.": "ប្រើនៅពេល៖ ក្រុមតូច និងមធ្យមដែលចង់បានការពិនិត្យដោយគ្មានដំណើរការធ្ងន់។",
  "Use it when: Products with several supported versions (frameworks, server software).": "ប្រើនៅពេល៖ ផលិតផលដែលគាំទ្រច្រើនកំណែ (ក្របខ័ណ្ឌ កម្មវិធីម៉ាស៊ីនមេ)។",
  "Use it when: Open source projects and any project with many outside contributors.": "ប្រើនៅពេល៖ គម្រោងបើកចំហ និងគម្រោងណាដែលមានអ្នករួមចំណែកខាងក្រៅច្រើន។",
  "Use it when: Enterprise teams where a business user must accept each release.": "ប្រើនៅពេល៖ ក្រុមសហគ្រាសដែលអ្នកប្រើអាជីវកម្មត្រូវទទួលយកការចេញផ្សាយនីមួយៗ។",
  "Avoid it when: Teams with a single environment: the extra branches add no value.": "ចៀសវាងនៅពេល៖ ក្រុមដែលមានបរិស្ថានតែមួយ៖ សាខាបន្ថែមមិនផ្តល់តម្លៃទេ។",
  "Avoid it when: Continuous deployment of a web service: develop and release branches add delay and merge work.":
    "ចៀសវាងនៅពេល៖ ការដាក់ឱ្យប្រើជាបន្តបន្ទាប់នៃសេវាកម្មវេប៖ សាខា develop និង release បន្ថែមការពន្យារពេល និងការងារបញ្ចូលគ្នា។",
  "Avoid it when: Very long-running features: split them or use feature flags.": "ចៀសវាងនៅពេល៖ មុខងារដែលចំណាយពេលយូរណាស់៖ សូមបំបែកវា ឬប្រើ feature flag។",
  "Avoid it when: Teams without fast CI or feature flags: the trunk will break often.": "ចៀសវាងនៅពេល៖ ក្រុមដែលគ្មាន CI លឿន ឬ feature flag៖ trunk នឹងខូចញឹកញាប់។",
  "Avoid it when: Small teams that deploy continuously.": "ចៀសវាងនៅពេល៖ ក្រុមតូចដែលដាក់ឱ្យប្រើជាបន្តបន្ទាប់។",
  "Avoid it when: Small closed teams: shared branches are simpler.": "ចៀសវាងនៅពេល៖ ក្រុមតូចបិទជិត៖ សាខាដែលចែករំលែកគឺសាមញ្ញជាង។",
  "Avoid it when: Single-version web services.": "ចៀសវាងនៅពេល៖ សេវាកម្មវេបដែលមានកំណែតែមួយ។",
  // ---- security / repository summaries
  "If a real secret is found, rotate (revoke and replace) it first. Removing it from the code or history does not make a leaked secret safe again.":
    "ប្រសិនបើរកឃើញអាថ៌កំបាំងពិតប្រាកដ សូមផ្លាស់ប្តូរវា (ដកហូត និងជំនួស) ជាមុនសិន។ ការលុបវាចេញពីកូដ ឬប្រវត្តិមិនធ្វើឱ្យអាថ៌កំបាំងដែលបានលេចធ្លាយមានសុវត្ថិភាពវិញទេ។",
  "This is a heuristic scan: custom, encoded or split secrets are not found. Also run Gitleaks or TruffleHog over the full history.":
    "នេះជាការស្កេនតាមការប៉ាន់ស្មាន៖ អាថ៌កំបាំងផ្ទាល់ខ្លួន ដែលបានអ៊ិនកូដ ឬបំបែកមិនត្រូវបានរកឃើញទេ។ សូមដំណើរការ Gitleaks ឬ TruffleHog លើប្រវត្តិទាំងមូលផងដែរ។",
  "Secret-looking values are masked above. Static rules cannot prove the pipeline runs.": "តម្លៃដែលមើលទៅដូចអាថ៌កំបាំងត្រូវបានបិទបាំងខាងលើ។ ច្បាប់ឋិតិវន្តមិនអាចបញ្ជាក់ថា pipeline ដំណើរការបានទេ។",
  "Step 1 is to rotate. Do not wait for the history cleanup.": "ជំហានទី ១ គឺផ្លាស់ប្តូរសោ។ កុំរង់ចាំការសម្អាតប្រវត្តិ។",
  "The report holds the raw secrets: restrict or delete the file.": "របាយការណ៍មានអាថ៌កំបាំងដើម៖ សូមកំណត់ការចូលប្រើ ឬលុបឯកសារ។",
  "Revoke the keys, tokens and passwords in it and issue new ones. Do this before anything else: a leaked secret stays leaked.":
    "សូមដកហូតសោ token និងពាក្យសម្ងាត់នៅក្នុងវា ហើយចេញថ្មី។ សូមធ្វើវាមុនអ្វីៗទាំងអស់៖ អាថ៌កំបាំងដែលបានលេចធ្លាយនៅតែលេចធ្លាយ។",
  "Also check the host settings: branch protection, secret scanning and push protection, 2FA, and who has access.":
    "សូមពិនិត្យការកំណត់របស់ host ផងដែរ៖ ការការពារសាខា ការស្កេនអាថ៌កំបាំង និងការការពារ push 2FA និងអ្នកដែលមានសិទ្ធិចូលប្រើ។",
  "Secrets: if one of these files is a credential, never add it; ignore it first.": "អាថ៌កំបាំង៖ ប្រសិនបើឯកសារទាំងនេះជាព័ត៌មានបញ្ជាក់អត្តសញ្ញាណ កុំបន្ថែមវាដាច់ខាត សូមមិនអើពើវាជាមុន។",
  "Safe to regenerate (build output and dependencies):": "ងាយស្រួលបង្កើតឡើងវិញ (លទ្ធផល build និង dependency)៖",
  "Nothing to do: the object store looks tidy.": "គ្មានអ្វីត្រូវធ្វើទេ៖ ឃ្លាំងវត្ថុមើលទៅស្អាតបាត។",
  "Sizes are of the object database only (not the working tree).": "ទំហំគឺនៃមូលដ្ឋានទិន្នន័យវត្ថុប៉ុណ្ណោះ (មិនមែនថតធ្វើការទេ)។",
  "Measure again with `git count-objects -vH` after each step.": "វាស់ម្តងទៀតដោយ `git count-objects -vH` បន្ទាប់ពីជំហាននីមួយៗ។",
  "No problems found.": "រកមិនឃើញបញ្ហាទេ។",
  "None of these steps removes reachable history. `gc --prune=now` and `git prune` can remove unreachable objects (recoverable only until then)":
    "គ្មានជំហានទាំងនេះណាមួយលុបប្រវត្តិដែលអាចចូលដំណើរការបានទេ។ `gc --prune=now` និង `git prune` អាចលុបវត្ថុដែលមិនអាចចូលដំណើរការបាន (ស្តារបានតែមុនពេលនោះ)",
  "Binary changes cannot be reviewed line by line; compare the files with an external tool.": "ការផ្លាស់ប្តូរគោលពីរមិនអាចពិនិត្យតាមបន្ទាត់បានទេ៖ សូមប្រៀបធៀបឯកសារដោយឧបករណ៍ខាងក្រៅ។",
  "Reset a helper chain for one host: git config credential.<host-url>.helper \"\" (an empty value clears the earlier ones).":
    "កំណត់ខ្សែសង្វាក់ helper ឡើងវិញសម្រាប់ host មួយ៖ git config credential.<host-url>.helper \"\" (តម្លៃទទេលុបអ្វីដែលមានពីមុន)។",
  "Never put credentials in the URLs: use SSH or a credential helper.": "កុំដាក់ព័ត៌មានបញ្ជាក់អត្តសញ្ញាណក្នុង URL ដាច់ខាត៖ សូមប្រើ SSH ឬ credential helper។",
  "Use HTTPS with a credential helper (git config --global credential.helper) or SSH with a key; never put a password or token into the URL.":
    "សូមប្រើ HTTPS ជាមួយ credential helper (git config --global credential.helper) ឬ SSH ជាមួយសោ។ កុំដាក់ពាក្យសម្ងាត់ ឬ token ក្នុង URL ដាច់ខាត។",
  "Ask for access to the repository and the CI. Add your SSH public key to the host (never share the private key).":
    "សូមសុំសិទ្ធិចូលប្រើ repository និង CI។ បន្ថែមសោសាធារណៈ SSH របស់អ្នកទៅ host (កុំចែករំលែកសោឯកជនដាច់ខាត)។",
  "Compare with ssh-keygen -lf <file>.pub or with the fingerprint shown in your Git host's key settings.":
    "ប្រៀបធៀបជាមួយ ssh-keygen -lf <file>.pub ឬជាមួយស្នាមម្រាមដៃដែលបង្ហាញនៅក្នុងការកំណត់សោរបស់ Git host របស់អ្នក។",
  "Before a risky command in a real repository: git status, a backup branch (git branch backup-<name>) and, where git offers it, --dry-run.":
    "មុនពាក្យបញ្ជាដែលមានហានិភ័យនៅក្នុង repository ពិតប្រាកដ៖ git status សាខាបម្រុងទុក (git branch backup-<name>) ហើយបើ git មាន --dry-run។",
  "Backup first: git bundle create ../backup.bundle --all": "បម្រុងទុកជាមុន៖ git bundle create ../backup.bundle --all",
  "Final check on your machine: git apply --check <file> (or git am --3way <file>)": "ការត្រួតពិនិត្យចុងក្រោយនៅលើម៉ាស៊ីនរបស់អ្នក៖ git apply --check <file> (ឬ git am --3way <file>)",
  "Summary of common features as of 2026; products change. Check each platform's documentation before deciding.":
    "សង្ខេបមុខងារទូទៅគិតត្រឹមឆ្នាំ 2026។ ផលិតផលផ្លាស់ប្តូរ។ សូមពិនិត្យឯកសាររបស់វេទិកានីមួយៗមុនសម្រេចចិត្ត។",
  "This reads pasted text only; it cannot prove the repository is intact. Run git fsck --full yourself.":
    "នេះអានតែអត្ថបទដែលបានបិទភ្ជាប់ប៉ុណ្ណោះ វាមិនអាចបញ្ជាក់ថា repository គ្មានកំហុសទេ។ សូមដំណើរការ git fsck --full ដោយខ្លួនឯង។",
};

const SCENARIO_KH: Record<string, string> = {
  "diverged, main and feature each have one new commit (can merge cleanly)": "បែកគ្នា main និង feature នីមួយៗមាន commit ថ្មីមួយ (អាចបញ្ចូលគ្នាបានស្អាត)",
  "dirty, 3 commits plus uncommitted edits and an untracked file": "កខ្វក់ មាន commit ៣ ព្រមទាំងការកែដែលមិនទាន់ commit និងឯកសារមួយដែលមិនទាន់តាមដាន",
  "linear, 3 commits on main": "ត្រង់ មាន commit ៣ នៅលើ main",
  "remote, origin plus a clone named local; both have new commits (diverged)": "ពីចម្ងាយ origin បូក clone ឈ្មោះ local ទាំងពីរមាន commit ថ្មី (បែកគ្នា)",
  "rebase, feature has 3 commits (one is fixup!) and main moved on": "rebase feature មាន commit ៣ (មួយជា fixup!) ហើយ main បានទៅមុខ",
  "conflict, main and feature edit the same line (merging conflicts)": "ជម្លោះ main និង feature កែបន្ទាត់តែមួយ (ការបញ្ចូលគ្នាមានជម្លោះ)",
  "empty, an empty repository": "ទទេ repository ទទេ",
};

const REWRITE_WARN_RE = /^WARNING: Rewritten commits have new ids: pushing them replaces (\S+) and breaks everyone who based work on the old commits\.$/;
const REWRITE_REC_RE = /^Recovery: your local backup branch (\S+) and the remote backup branch created below \(a local ref, not a copy on the server\)/;
const SIM_RE = /^Simulation only: an in-memory repository \(scenario: (.+)\)\. Nothing on your disk is touched and nothing is executed\.$/;
const MARK_RE = /^(\s*)(#{1,3} |\/\/ ?|# )?(\d+[a-z]?[.)] )?(.*?)(\s*)$/;
const EQ_RE = /^(\s*)== (.+) ==(\s*)$/;
const SCOPE_RE = /^Scope: (\w+)\s+file: (.+)$/;
const VARS_RE = /^Variables expected: (.+)$/;

const lookup = (s: string): string | undefined => DICT[s];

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
  const sim = SIM_RE.exec(body);
  if (sim) {
    const sc = SCENARIO_KH[sim[1]];
    if (!sc) return line;
    return `${lead}${mark}${num}ការក្លែងធ្វើប៉ុណ្ណោះ៖ repository ក្នុងអង្គចងចាំ (សេណារីយ៉ូ៖ ${sc})។ គ្មានអ្វីលើថាសរបស់អ្នកត្រូវបានប៉ះពាល់ ហើយគ្មានអ្វីត្រូវបានដំណើរការទេ។${tail}`;
  }
  const rw = REWRITE_WARN_RE.exec(body);
  if (rw) return `${lead}${mark}${num}ការព្រមាន៖ commit ដែលសរសេរឡើងវិញមានលេខសម្គាល់ថ្មី៖ ការ push ជំនួស ${rw[1]} ហើយប៉ះពាល់ដល់អ្នកគ្រប់គ្នាដែលផ្អែកការងារលើ commit ចាស់។${tail}`;
  const rr = REWRITE_REC_RE.exec(body);
  if (rr) return `${lead}${mark}${num}ការស្តារ៖ សាខាបម្រុងទុកក្នុងម៉ាស៊ីនរបស់អ្នក ${rr[1]} និងសាខាបម្រុងទុកពីចម្ងាយដែលបានបង្កើតខាងក្រោម (ជា ref ក្នុងម៉ាស៊ីន មិនមែនជាច្បាប់ចម្លងនៅលើម៉ាស៊ីនមេទេ)${body.slice(rr[0].length)}${tail}`;
  const scope = SCOPE_RE.exec(body);
  if (scope) return `${lead}${mark}${num}វិសាលភាព៖ ${scope[1]}   ឯកសារ៖ ${scope[2]}${tail}`;
  const vars = VARS_RE.exec(body);
  if (vars) return `${lead}${mark}${num}អថេរដែលរំពឹងទុក៖ ${vars[1]}${tail}`;
  const hit = lookup(body) ?? lookup(body.replace(/:$/, ""));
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
    const t = khLine(l);
    if (t !== l) changed = true;
    return t;
  });
  return changed ? out.join("\n") : text;
}
