/* Reference pages, part 2: tools around history and configuration (agent D). */
import { t, type Page } from "./d-learn-kit";

const SETUP = "git init -q -b main demo && cd demo\ngit config user.name Demo && git config user.email demo@example.com";
const BASE = `${SETUP}\necho one > a.txt && git add a.txt && git commit -q -m one`;

export const PAGES_2: Page[] = [
  {
    slug: "git-stash-reference",
    kh: "ឯកសារយោង stash Git",
    name: t("Git stash reference", "ឯកសារយោង stash Git"),
    refs: ["git-stash", "git-docs"],
    sum: t(
      "`git stash` shelves uncommitted changes so you can switch tasks, then brings them back with `git stash pop`.",
      "`git stash` ទុកការផ្លាស់ប្តូរដែលមិនទាន់ commit ដាក់ក្នុងកន្លែងមួយ ដើម្បីអ្នកប្តូរកិច្ចការ រួចយកវាមកវិញដោយ `git stash pop`។",
    ),
    pts: [
      ["`-u` includes untracked files; ignored files need `-a`.", "`-u` រួមបញ្ចូលឯកសារ untracked ឯឯកសារ ignored ត្រូវការ `-a`។"],
      [
        "`git stash list` shows entries; `git stash show -p stash@{0}` shows the content.",
        "`git stash list` បង្ហាញធាតុ ហើយ `git stash show -p stash@{0}` បង្ហាញមាតិកា។",
      ],
      ["`pop` removes the entry on success; `apply` keeps it.", "`pop` លុបធាតុពេលជោគជ័យ ចំណែក `apply` រក្សាវា។"],
      ["A conflict on pop keeps the stash so nothing is lost.", "ជម្លោះពេល pop រក្សា stash ដូច្នេះមិនបាត់អ្វីទេ។"],
    ],
    ex: `${BASE}\necho two >> a.txt\ngit stash push -m "wip"\ngit status -s; git stash list\ngit stash pop\ncat a.txt`,
    exNote: t("Shelves a change, the tree is clean, then the change returns.", "ទុកការផ្លាស់ប្តូរ tree ស្អាត រួចការផ្លាស់ប្តូរត្រឡប់មកវិញ។"),
  },
  {
    slug: "git-reflog-reference",
    kh: "ឯកសារយោង reflog Git",
    name: t("Git reflog reference", "ឯកសារយោង reflog Git"),
    refs: ["git-reflog", "git-reset-demystified"],
    sum: t(
      "The reflog is a local journal of where HEAD and each branch pointed. It is the main way to recover lost commits.",
      "Reflog គឺជាកំណត់ហេតុក្នុងម៉ាស៊ីននៃកន្លែងដែល HEAD និង branch នីមួយៗបានចង្អុល។ វាជាវិធីចម្បងដើម្បីស្តារ commit ដែលបាត់។",
    ),
    pts: [
      ["Entries expire after 90 days (30 for unreachable ones) by default.", "ធាតុផុតកំណត់បន្ទាប់ពី 90 ថ្ងៃ (30 សម្រាប់ធាតុដែលចូលមិនដល់) តាមលំនាំដើម។"],
      ["It is local: it is not pushed and not cloned.", "វាជាក្នុងម៉ាស៊ីន៖ មិនត្រូវបាន push ឬ clone ទេ។"],
      [
        "Recover with `git branch rescue <hash>` or `git reset --hard HEAD@{1}`.",
        "ស្តារដោយ `git branch rescue <hash>` ឬ `git reset --hard HEAD@{1}`។",
      ],
    ],
    ex: `${BASE}\necho two > b && git add b && git commit -q -m two\ngit reset -q --hard HEAD~1\ngit reflog | head -3\ngit branch rescue 'HEAD@{1}'\ngit log --oneline rescue`,
    exNote: t(
      "A hard reset drops a commit; the reflog finds it and a branch saves it.",
      "hard reset ទម្លាក់ commit មួយ reflog រកវាឃើញ ហើយ branch រក្សាវា។",
    ),
  },
  {
    slug: "git-bisect-reference",
    kh: "ឯកសារយោង bisect Git",
    name: t("Git bisect reference", "ឯកសារយោង bisect Git"),
    refs: ["git-bisect", "git-docs"],
    sum: t(
      "`git bisect` finds the commit that introduced a bug by binary search: about log2(n) tests for n commits.",
      "`git bisect` រក commit ដែលនាំកំហុសចូលដោយការស្វែងរកគោលពីរ៖ ប្រហែល log2(n) តេស្តសម្រាប់ commit n។",
    ),
    pts: [
      ["Mark one good and one bad commit, then test each suggested commit.", "កំណត់ commit ល្អមួយ និងអាក្រក់មួយ រួចសាកល្បង commit ដែលបានណែនាំនីមួយៗ។"],
      [
        "`git bisect run <script>` automates it: exit 0 = good, 1-127 (not 125) = bad, 125 = skip.",
        "`git bisect run <script>` ធ្វើវាដោយស្វ័យប្រវត្តិ៖ exit 0 = ល្អ 1-127 (មិនមែន 125) = អាក្រក់ 125 = រំលង។",
      ],
      ["`git bisect reset` returns to your branch.", "`git bisect reset` ត្រឡប់ទៅ branch របស់អ្នក។"],
    ],
    ex: `${SETUP}\nfor i in 1 2 3 4 5 6; do echo $i > v; [ $i -ge 4 ] && echo bug > bug; git add -A; git commit -q -m "c$i"; done\ngit bisect start HEAD HEAD~5\ngit bisect run sh -c '! test -f bug'\ngit bisect reset`,
    exNote: t(
      "The script reports a commit as bad when the file bug exists; bisect names the first such commit (c4).",
      "script រាយការណ៍ commit ជាអាក្រក់ពេលឯកសារ bug មាន bisect ប្រាប់ commit ដំបូងបែបនេះ (c4)។",
    ),
  },
  {
    slug: "git-diff-reference",
    kh: "ឯកសារយោង diff Git",
    name: t("Git diff reference", "ឯកសារយោង diff Git"),
    refs: ["git-diff", "git-diff-format", "git-range-diff"],
    sum: t(
      "`git diff` shows changes between the working tree, the index and commits.",
      "`git diff` បង្ហាញការផ្លាស់ប្តូររវាង working tree, index និង commit។",
    ),
    pts: [
      [
        "`git diff` (tree vs index), `--staged` (index vs HEAD), `A..B` (two commits), `A...B` (since the common ancestor).",
        "`git diff` (tree ទល់ index) `--staged` (index ទល់ HEAD) `A..B` (commit ពីរ) `A...B` (ចាប់ពីបុព្វបុរសរួម)។",
      ],
      [
        "`--stat` summarises, `--word-diff` compares words, `-w` ignores whitespace.",
        "`--stat` សង្ខេប `--word-diff` ប្រៀបធៀបពាក្យ `-w` មិនអើពើចន្លោះ។",
      ],
      ["`--check` finds whitespace errors.", "`--check` រកកំហុសចន្លោះ។"],
    ],
    ex: `${BASE}\necho two >> a.txt\ngit diff --stat\ngit add a.txt && git commit -q -m two\ngit diff HEAD~1 HEAD\ngit diff --word-diff HEAD~1 HEAD`,
    exNote: t("Compares the working tree, then two commits, also word by word.", "ប្រៀបធៀប working tree បន្ទាប់មក commit ពីរ ហើយតាមពាក្យ។"),
  },
  {
    slug: "git-patch-reference",
    kh: "ឯកសារយោង patch Git",
    name: t("Git patch reference", "ឯកសារយោង patch Git"),
    refs: ["git-format-patch", "git-am", "git-apply"],
    sum: t(
      "Patches move changes without a shared remote: `format-patch` writes one file per commit, `am` applies them with their messages.",
      "Patch ផ្លាស់ទីការផ្លាស់ប្តូរដោយគ្មាន remote រួម៖ `format-patch` សរសេរឯកសារមួយក្នុងមួយ commit ហើយ `am` អនុវត្តពួកវាជាមួយសារ។",
    ),
    pts: [
      ["`git apply --check` tests a patch without changing files.", "`git apply --check` សាកល្បង patch ដោយមិនផ្លាស់ប្តូរឯកសារ។"],
      ["`git am --abort` cancels a failed series.", "`git am --abort` បោះបង់ស៊េរីដែលបរាជ័យ។"],
      ["Never apply a patch from an untrusted source without reading it.", "កុំអនុវត្ត patch ពីប្រភពដែលមិនទុកចិត្តដោយមិនអានវា។"],
    ],
    ex: `${BASE}\necho two >> a.txt && git commit -qam two\ngit format-patch -1 -o ../out\ncd .. && git init -q -b main copy && cd copy\ngit config user.name D && git config user.email d@e.x\ngit -C ../demo show HEAD~1:a.txt > a.txt && git add a.txt && git commit -q -m one\ngit apply --check ../out/*.patch && git am -q ../out/*.patch\ngit log --oneline`,
    exNote: t(
      "Exports the last commit as a patch and applies it in a second repository.",
      "នាំចេញ commit ចុងក្រោយជា patch ហើយអនុវត្តក្នុង repository ទីពីរ។",
    ),
  },
  {
    slug: "git-blame-reference",
    kh: "ឯកសារយោង blame Git",
    name: t("Git blame reference", "ឯកសារយោង blame Git"),
    refs: ["git-blame", "git-docs"],
    sum: t(
      "`git blame` shows who last changed each line and in which commit.",
      "`git blame` បង្ហាញអ្នកដែលបានកែបន្ទាត់នីមួយៗចុងក្រោយ និងក្នុង commit ណា។",
    ),
    pts: [
      [
        "`-L 5,10` limits the lines; `-w` ignores whitespace; `-C` follows moved code.",
        "`-L 5,10` កំណត់បន្ទាត់ `-w` មិនអើពើចន្លោះ `-C` តាមកូដដែលបានផ្លាស់ទី។",
      ],
      [
        "Skip formatting commits with `--ignore-rev <sha>` or a `.git-blame-ignore-revs` file.",
        "រំលង commit ទម្រង់ដោយ `--ignore-rev <sha>` ឬឯកសារ `.git-blame-ignore-revs`។",
      ],
      ["Use it to find context, not to assign fault.", "ប្រើវាដើម្បីរកបរិបទ មិនមែនដើម្បីស្វែងរកអ្នកខុសទេ។"],
    ],
    ex: `${BASE}\necho two >> a.txt && git commit -qam "add line two"\ngit blame a.txt\ngit blame -L 2,2 --porcelain a.txt | head -3`,
    exNote: t("Each line is attributed to the commit that last changed it.", "បន្ទាត់នីមួយៗត្រូវបានភ្ជាប់ទៅ commit ដែលកែវាចុងក្រោយ។"),
  },
  {
    slug: "gitignore-reference",
    kh: "ឯកសារយោង .gitignore",
    name: t(".gitignore reference", "ឯកសារយោង .gitignore"),
    refs: ["git-check-ignore", "git-docs"],
    sum: t(
      "`.gitignore` lists patterns of untracked files Git should not offer to add. It does not affect files already tracked.",
      "`.gitignore` រាយលំនាំនៃឯកសារ untracked ដែល Git មិនគួរផ្តល់ជូនឱ្យ add។ វាមិនប៉ះពាល់ឯកសារដែល track រួចទេ។",
    ),
    pts: [
      [
        "Patterns: `*.log`, `build/`, `!keep.log` (negate), `/root-only`, `**/cache`.",
        "លំនាំ៖ `*.log`, `build/`, `!keep.log` (បដិសេធ) `/root-only`, `**/cache`។",
      ],
      ["To stop tracking a file: `git rm --cached <file>` and commit.", "ដើម្បីឈប់ track ឯកសារ៖ `git rm --cached <file>` ហើយ commit។"],
      ["`git check-ignore -v <path>` tells which rule matches.", "`git check-ignore -v <path>` ប្រាប់ថាច្បាប់ណាត្រូវគ្នា។"],
      ["Personal rules go in `.git/info/exclude` or `core.excludesFile`.", "ច្បាប់ផ្ទាល់ខ្លួនដាក់ក្នុង `.git/info/exclude` ឬ `core.excludesFile`។"],
    ],
    ex: `${SETUP}\nprintf 'build/\\n*.log\\n!keep.log\\n' > .gitignore\nmkdir build && touch build/x.o a.log keep.log\ngit status -s\ngit check-ignore -v build/x.o a.log`,
    exNote: t("build/ and a.log are ignored, keep.log is not.", "build/ និង a.log ត្រូវបាន ignore ចំណែក keep.log មិនត្រូវទេ។"),
  },
  {
    slug: "git-attributes-reference",
    kh: "ឯកសារយោង .gitattributes",
    name: t(".gitattributes reference", "ឯកសារយោង .gitattributes"),
    refs: ["git-docs", "git-lfs"],
    sum: t(
      "`.gitattributes` sets per-path behaviour: line endings, diff and merge drivers, LFS and export rules.",
      "`.gitattributes` កំណត់ឥរិយាបថតាមផ្លូវ៖ line ending, diff និង merge driver, LFS និងច្បាប់ export។",
    ),
    pts: [
      [
        "`* text=auto` normalises text files; `*.sh text eol=lf` forces LF.",
        "`* text=auto` ធ្វើឱ្យឯកសារអត្ថបទមានលំនាំដើម ហើយ `*.sh text eol=lf` បង្ខំ LF។",
      ],
      ["`*.png binary` stops text diffs and merges.", "`*.png binary` បញ្ឈប់ diff និង merge អត្ថបទ។"],
      ["`git add --renormalize .` applies new rules to tracked files.", "`git add --renormalize .` អនុវត្តច្បាប់ថ្មីលើឯកសារដែល track។"],
      ["`git check-attr -a <file>` shows what applies.", "`git check-attr -a <file>` បង្ហាញអ្វីដែលអនុវត្ត។"],
    ],
    ex: `${SETUP}\nprintf '* text=auto\\n*.sh text eol=lf\\n*.png binary\\n' > .gitattributes\ngit check-attr -a run.sh logo.png notes.txt`,
    exNote: t("Shows the attributes the three paths receive.", "បង្ហាញ attribute ដែលផ្លូវទាំងបីទទួលបាន។"),
  },
  {
    slug: "git-config-reference",
    kh: "ឯកសារយោង config Git",
    name: t("Git config reference", "ឯកសារយោង config Git"),
    refs: ["git-config", "git-docs"],
    sum: t(
      "Git reads settings from system, global (~/.gitconfig), local (.git/config) and worktree files; the most specific wins.",
      "Git អានការកំណត់ពីឯកសារ system, global (~/.gitconfig), local (.git/config) និង worktree ដែលជាក់លាក់បំផុតឈ្នះ។",
    ),
    pts: [
      [
        "`git config --list --show-origin` shows every value and its file.",
        "`git config --list --show-origin` បង្ហាញតម្លៃនីមួយៗ និងឯកសាររបស់វា។",
      ],
      [
        "`includeIf` applies settings by directory, for example a work email under ~/work/.",
        "`includeIf` អនុវត្តការកំណត់តាមថត ឧទាហរណ៍ អ៊ីមែលការងារក្រោម ~/work/។",
      ],
      ["Aliases: `git config alias.st 'status -sb'`.", "Alias៖ `git config alias.st 'status -sb'`។"],
      ["Never store tokens in config files.", "កុំរក្សា token ក្នុងឯកសារ config។"],
    ],
    ex: `${SETUP}\ngit config alias.st 'status -sb'\ngit config --local --get-regexp '^(user|alias)'\ngit st\ngit config --show-origin --get user.name`,
    exNote: t("Sets an alias and shows where each value comes from.", "កំណត់ alias និងបង្ហាញកន្លែងដែលតម្លៃនីមួយៗមកពី។"),
  },
  {
    slug: "git-hooks-reference",
    kh: "ឯកសារយោង hook Git",
    name: t("Git hooks reference", "ឯកសារយោង hook Git"),
    refs: ["git-docs", "pre-commit"],
    sum: t(
      "Hooks are scripts in .git/hooks (or core.hooksPath) that Git runs at events such as pre-commit, commit-msg and pre-push.",
      "Hook គឺជា script ក្នុង .git/hooks (ឬ core.hooksPath) ដែល Git រត់នៅព្រឹត្តិការណ៍ដូចជា pre-commit, commit-msg និង pre-push។",
    ),
    pts: [
      [
        "A non-zero exit of a pre-* hook stops the action; `--no-verify` skips pre-commit and commit-msg.",
        "exit មិនមែនសូន្យនៃ hook pre-* បញ្ឈប់សកម្មភាព ហើយ `--no-verify` រំលង pre-commit និង commit-msg។",
      ],
      [
        "Hooks are not cloned: share them with `core.hooksPath` pointing to a tracked folder.",
        "Hook មិនត្រូវបាន clone ទេ៖ ចែករំលែកដោយ `core.hooksPath` ចង្អុលទៅថតដែល track។",
      ],
      ["Server-side hooks (pre-receive) enforce rules for everyone.", "Hook ខាងម៉ាស៊ីនបម្រើ (pre-receive) បង្ខំច្បាប់សម្រាប់មនុស្សគ្រប់គ្នា។"],
    ],
    ex: `${SETUP}\nmkdir .githooks && printf '#!/bin/sh\\ngrep -q TODO "$1" && { echo "no TODO in messages"; exit 1; }\\nexit 0\\n' > .githooks/commit-msg\nchmod +x .githooks/commit-msg && git config core.hooksPath .githooks\necho a > a && git add a\ngit commit -m "TODO later" || echo "blocked by hook"\ngit commit -q -m "real message" && git log --oneline`,
    exNote: t("A shared commit-msg hook rejects one message and accepts another.", "commit-msg hook ដែលចែករំលែកបដិសេធសារមួយ និងទទួលយកសារមួយទៀត។"),
  },
  {
    slug: "git-lfs-reference",
    kh: "ឯកសារយោង Git LFS",
    name: t("Git LFS reference", "ឯកសារយោង Git LFS"),
    refs: ["git-lfs", "git-lfs-spec", "git-lfs-tutorial"],
    sum: t(
      "Git LFS replaces large files with small pointer files in Git and stores the real content on an LFS server.",
      "Git LFS ជំនួសឯកសារធំៗដោយឯកសារ pointer តូចក្នុង Git ហើយរក្សាមាតិកាពិតនៅលើម៉ាស៊ីនបម្រើ LFS។",
    ),
    pts: [
      [
        'Track patterns with `git lfs track "*.psd"`; this edits .gitattributes, which you must commit.',
        'តាមដានលំនាំដោយ `git lfs track "*.psd"` ដែលកែ .gitattributes ហើយអ្នកត្រូវ commit។',
      ],
      [
        "Files added before tracking stay normal blobs: `git lfs migrate import` rewrites history to convert them.",
        "ឯកសារដែលបន្ថែមមុនតាមដាននៅតែជា blob ធម្មតា៖ `git lfs migrate import` សរសេរប្រវត្តិឡើងវិញដើម្បីបំប្លែង។",
      ],
      ["Hosts limit LFS storage and bandwidth.", "Host កំណត់ទំហំផ្ទុក និង bandwidth របស់ LFS។"],
    ],
    ex: `# needs the git-lfs package (git lfs version)\ngit init -q -b main demo && cd demo\ngit lfs install --local\ngit lfs track "*.psd"\ngit add .gitattributes && git status -s\ngit lfs track`,
    exNote: t(
      "Starts tracking *.psd and shows the rule stored in .gitattributes.",
      "ចាប់ផ្តើមតាមដាន *.psd និងបង្ហាញច្បាប់ដែលរក្សាក្នុង .gitattributes។",
    ),
  },
  {
    slug: "git-submodule-reference",
    kh: "ឯកសារយោង submodule Git",
    name: t("Git submodule reference", "ឯកសារយោង submodule Git"),
    refs: ["git-submodule", "pro-git"],
    sum: t(
      "A submodule embeds another repository at a fixed commit inside yours.",
      "Submodule បង្កប់ repository មួយទៀតនៅ commit ថេរមួយក្នុង repository របស់អ្នក។",
    ),
    pts: [
      [
        "Clone with `--recurse-submodules`, or run `git submodule update --init --recursive` afterwards.",
        "Clone ដោយ `--recurse-submodules` ឬរត់ `git submodule update --init --recursive` បន្ទាប់។",
      ],
      [
        "The parent records a commit id, not a branch: updating the submodule is a new commit in the parent.",
        "Parent កត់ត្រា commit id មិនមែន branch ទេ៖ ការធ្វើបច្ចុប្បន្នភាព submodule គឺជា commit ថ្មីក្នុង parent។",
      ],
      [
        "Only use URLs you trust: a submodule URL runs through Git's transport.",
        "ប្រើតែ URL ដែលអ្នកទុកចិត្ត៖ URL submodule ដំណើរការតាមការដឹកជញ្ជូនរបស់ Git។",
      ],
    ],
    ex: `git init -q -b main lib && cd lib && git config user.name D && git config user.email d@e.x\necho lib > l && git add l && git commit -q -m lib && cd ..\ngit init -q -b main app && cd app && git config user.name D && git config user.email d@e.x\ngit -c protocol.file.allow=always submodule add -q ../lib vendor/lib\ngit commit -q -m "add submodule"\ngit submodule status\ncat .gitmodules`,
    exNote: t(
      "Adds a local repository as a submodule (the file protocol is enabled for this one command only).",
      "បន្ថែម repository ក្នុងម៉ាស៊ីនជា submodule (ពិធីការ file ត្រូវបានបើកសម្រាប់ពាក្យបញ្ជានេះតែមួយ)។",
    ),
  },
  {
    slug: "git-subtree-reference",
    kh: "ឯកសារយោង subtree Git",
    name: t("Git subtree reference", "ឯកសារយោង subtree Git"),
    refs: ["git-subtree", "pro-git"],
    sum: t(
      "`git subtree` copies another repository into a subdirectory of yours, with its history, and can push changes back.",
      "`git subtree` ចម្លង repository មួយទៀតចូលថតរងរបស់អ្នកជាមួយប្រវត្តិ ហើយអាច push ការផ្លាស់ប្តូរត្រឡប់ក្រោយ។",
    ),
    pts: [
      [
        "Contributors need no special commands to clone: the code is simply there.",
        "អ្នកចូលរួមមិនត្រូវការពាក្យបញ្ជាពិសេសដើម្បី clone ទេ៖ កូដនៅទីនោះតែម្តង។",
      ],
      ["`git subtree add --prefix=vendor/lib <url> main --squash`.", "`git subtree add --prefix=vendor/lib <url> main --squash`។"],
      [
        "`git subtree pull` and `push` sync later; it can be slow on long histories.",
        "`git subtree pull` និង `push` ធ្វើសមកាលកម្មជាក្រោយ ហើយអាចយឺតលើប្រវត្តិវែង។",
      ],
    ],
    ex: `git init -q -b main lib && cd lib && git config user.name D && git config user.email d@e.x\necho lib > l && git add l && git commit -q -m lib && cd ..\ngit init -q -b main app && cd app && git config user.name D && git config user.email d@e.x\necho app > a && git add a && git commit -q -m app\ngit subtree add -q --prefix=vendor/lib ../lib main --squash\nls vendor/lib && git log --oneline | head -3`,
    exNote: t("Imports lib into vendor/lib as ordinary files.", "នាំចូល lib ទៅ vendor/lib ជាឯកសារធម្មតា។"),
  },
  {
    slug: "git-worktree-reference",
    kh: "ឯកសារយោង worktree Git",
    name: t("Git worktree reference", "ឯកសារយោង worktree Git"),
    refs: ["git-worktree", "git-docs"],
    sum: t(
      "`git worktree` checks out another branch into a separate folder that shares the same repository.",
      "`git worktree` checkout branch មួយទៀតទៅក្នុងថតដាច់ដោយឡែក ដែលចែករំលែក repository តែមួយ។",
    ),
    pts: [
      ["A branch can be checked out in only one worktree at a time.", "branch មួយអាច checkout ក្នុង worktree តែមួយក្នុងពេលតែមួយ។"],
      [
        "Remove with `git worktree remove <path>`; `git worktree prune` cleans entries whose folder is gone.",
        "លុបដោយ `git worktree remove <path>` ហើយ `git worktree prune` សម្អាតធាតុដែលថតបាត់។",
      ],
      ["Handy for reviewing a pull request without stashing.", "ងាយស្រួលសម្រាប់ review pull request ដោយមិនចាំបាច់ stash។"],
    ],
    ex: `${BASE}\ngit worktree add -q ../demo-hotfix -b hotfix\ngit worktree list\ngit worktree remove ../demo-hotfix\ngit worktree list`,
    exNote: t("Creates and removes a second working folder on a new branch.", "បង្កើត និងលុបថតការងារទីពីរលើ branch ថ្មី។"),
  },
];
