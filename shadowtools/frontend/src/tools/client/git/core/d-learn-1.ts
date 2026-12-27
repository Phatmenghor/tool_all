/* Reference pages, part 1: repository, objects and everyday history commands (agent D). */
import { t, type Page } from "./d-learn-kit";

const SETUP = "git init -q -b main demo && cd demo\ngit config user.name Demo && git config user.email demo@example.com";

export const PAGES_1: Page[] = [
  {
    slug: "git-reference",
    kh: "ឯកសារយោង Git",
    name: t("Git reference", "ឯកសារយោង Git"),
    refs: ["git-docs", "pro-git", "git-cli"],
    sum: t(
      "Git is a distributed version control system: every clone holds the complete history, and almost every command works offline.",
      "Git គឺជាប្រព័ន្ធគ្រប់គ្រងកំណែចែកចាយ៖ រាល់ clone មានប្រវត្តិពេញលេញ ហើយពាក្យបញ្ជាស្ទើរតែទាំងអស់ដំណើរការដោយគ្មានអ៊ីនធឺណិត។",
    ),
    pts: [
      [
        "Three areas: working directory, staging area (index) and repository.",
        "តំបន់បី៖ working directory, staging area (index) និង repository។",
      ],
      [
        "History is a graph of immutable commits; branches and tags are movable or fixed names for commits.",
        "ប្រវត្តិគឺជាក្រាហ្វនៃ commit ដែលមិនផ្លាស់ប្តូរ ឯ branch និង tag គឺជាឈ្មោះសម្រាប់ commit។",
      ],
      [
        "Nothing is shared until you push; nothing arrives until you fetch.",
        "គ្មានអ្វីត្រូវបានចែករំលែកទេ រហូតដល់អ្នក push ហើយគ្មានអ្វីមកដល់ទេ រហូតដល់អ្នក fetch។",
      ],
      ["Most mistakes before a push can be undone through the reflog.", "កំហុសភាគច្រើនមុនពេល push អាចត្រូវបានដកថយវិញតាម reflog។"],
    ],
    ex: `${SETUP}\necho hello > a.txt\ngit add a.txt\ngit commit -q -m "first commit"\ngit log --oneline`,
    exNote: t(
      "Creates a repository, stages a file, commits it and shows the history.",
      "បង្កើត repository ដាក់ឯកសារចូល staging commit វា ហើយបង្ហាញប្រវត្តិ។",
    ),
  },
  {
    slug: "git-cli-command-reference",
    kh: "ឯកសារយោងពាក្យបញ្ជា Git",
    name: t("Git command-line reference", "ឯកសារយោងពាក្យបញ្ជា Git"),
    refs: ["git-cli", "git-docs"],
    sum: t(
      "The most used commands grouped by task: start, change, inspect, branch, share and undo.",
      "ពាក្យបញ្ជាដែលប្រើច្រើនបំផុត បែងចែកតាមកិច្ចការ៖ ចាប់ផ្តើម កែប្រែ ពិនិត្យ branch ចែករំលែក និងដកថយ។",
    ),
    pts: [
      ["Start: init, clone. Change: add, commit, restore, mv, rm.", "ចាប់ផ្តើម៖ init, clone។ កែប្រែ៖ add, commit, restore, mv, rm។"],
      ["Inspect: status, log, diff, show, blame.", "ពិនិត្យ៖ status, log, diff, show, blame។"],
      ["Branch: branch, switch, merge, rebase, cherry-pick, tag.", "Branch៖ branch, switch, merge, rebase, cherry-pick, tag។"],
      [
        "Share: remote, fetch, pull, push. Undo: reset, revert, reflog, stash.",
        "ចែករំលែក៖ remote, fetch, pull, push។ ដកថយ៖ reset, revert, reflog, stash។",
      ],
      [
        "`git <command> -h` prints short help; `git help <command>` opens the manual.",
        "`git <command> -h` បង្ហាញជំនួយខ្លី ហើយ `git help <command>` បើកសៀវភៅណែនាំ។",
      ],
    ],
    ex: `${SETUP}\ngit status -sb\ngit help -a | head -5\ngit commit -h | head -3`,
    exNote: t("Short status, the command list and the built-in help.", "ស្ថានភាពខ្លី បញ្ជីពាក្យបញ្ជា និងជំនួយក្នុងខ្លួន។"),
  },
  {
    slug: "git-repository-reference",
    kh: "ឯកសារយោង repository Git",
    name: t("Git repository reference", "ឯកសារយោង repository Git"),
    refs: ["git-init", "git-clone", "git-internals"],
    sum: t(
      "A repository is the .git directory (objects, refs, config, hooks) plus the working tree it manages.",
      "Repository គឺជាថត .git (objects, refs, config, hooks) រួមជាមួយ working tree ដែលវាគ្រប់គ្រង។",
    ),
    pts: [
      [
        "`git init` creates it; `git clone` copies a remote one with its history.",
        "`git init` បង្កើតវា ហើយ `git clone` ចម្លង repository ពី remote ជាមួយប្រវត្តិ។",
      ],
      [
        "A bare repository (no working tree) is what servers keep: `git init --bare`.",
        "Bare repository (គ្មាន working tree) គឺជាអ្វីដែលម៉ាស៊ីនបម្រើរក្សា៖ `git init --bare`។",
      ],
      ["Deleting the .git directory deletes the history, not your files.", "ការលុបថត .git លុបប្រវត្តិ មិនមែនឯកសាររបស់អ្នកទេ។"],
      [
        "Repository-level settings live in .git/config; they override global ones.",
        "ការកំណត់ក្នុង repository នៅក្នុង .git/config ហើយវាបដិសេធការកំណត់សកល។",
      ],
    ],
    ex: `git init -q -b main demo && cd demo\nls .git\ngit rev-parse --git-dir --is-bare-repository\ncd .. && git init -q --bare server.git && git -C server.git rev-parse --is-bare-repository`,
    exNote: t(
      "Lists the .git folder and shows a normal repository next to a bare one.",
      "បង្ហាញថត .git និងប្រៀបធៀប repository ធម្មតាជាមួយ bare repository។",
    ),
  },
  {
    slug: "git-working-directory-reference",
    kh: "ឯកសារយោង working directory Git",
    name: t("Git working directory reference", "ឯកសារយោង working directory Git"),
    refs: ["git-status", "git-restore", "git-clean"],
    sum: t(
      "The working directory is the checked-out files you edit. Git compares it with the index and with HEAD.",
      "Working directory គឺជាឯកសារដែល checkout ដែលអ្នកកែ។ Git ប្រៀបធៀបវាជាមួយ index និង HEAD។",
    ),
    pts: [
      ["Files are untracked, modified or unchanged.", "ឯកសារអាចជា untracked, modified ឬមិនផ្លាស់ប្តូរ។"],
      [
        "`git restore <file>` discards edits of a tracked file: they cannot be recovered.",
        "`git restore <file>` បោះបង់ការកែនៃឯកសារដែល track៖ មិនអាចស្តារវិញបានទេ។",
      ],
      [
        "`git clean -n` previews untracked files that `git clean -f` would delete.",
        "`git clean -n` បង្ហាញជាមុននូវឯកសារ untracked ដែល `git clean -f` នឹងលុប។",
      ],
      ["`git status` shows what differs.", "`git status` បង្ហាញអ្វីដែលខុសគ្នា។"],
    ],
    ex: `${SETUP}\necho v1 > a.txt && git add a.txt && git commit -q -m one\necho v2 > a.txt\ngit status -s\ngit restore a.txt\ncat a.txt`,
    exNote: t(
      "Edits a file, sees it as modified, then restores the committed version.",
      "កែឯកសារ ឃើញវាជា modified បន្ទាប់មកស្តារកំណែដែល commit។",
    ),
  },
  {
    slug: "git-staging-area-reference",
    kh: "ឯកសារយោង staging area Git",
    name: t("Git staging area reference", "ឯកសារយោង staging area Git"),
    refs: ["git-add", "git-status", "git-restore"],
    sum: t(
      "The staging area (index) holds the exact snapshot the next commit will record.",
      "Staging area (index) រក្សាកំណែថតពិតប្រាកដដែល commit បន្ទាប់នឹងកត់ត្រា។",
    ),
    pts: [
      [
        "`git add -p` stages selected hunks, so one commit can contain one idea.",
        "`git add -p` ដាក់ចូល staging តែផ្នែកដែលបានជ្រើស ដូច្នេះ commit មួយអាចមានគំនិតតែមួយ។",
      ],
      ["`git restore --staged <file>` unstages without touching the file.", "`git restore --staged <file>` ដកចេញពី staging ដោយមិនប៉ះឯកសារ។"],
      [
        "`git diff` compares working tree to index; `git diff --staged` compares index to HEAD.",
        "`git diff` ប្រៀបធៀប working tree ទៅ index ហើយ `git diff --staged` ប្រៀបធៀប index ទៅ HEAD។",
      ],
    ],
    ex: `${SETUP}\ngit commit -q --allow-empty -m init\necho a > a.txt && echo b > b.txt\ngit add a.txt\ngit status -s\ngit diff --staged --stat\ngit restore --staged a.txt\ngit status -s`,
    exNote: t("Stages one of two files, inspects it, then unstages it.", "ដាក់ឯកសារមួយក្នុងចំណោមពីរចូល staging ពិនិត្យ រួចដកវាចេញ។"),
  },
  {
    slug: "git-object-model-reference",
    kh: "ឯកសារយោង object model របស់ Git",
    name: t("Git object model reference", "ឯកសារយោង object model របស់ Git"),
    refs: ["git-internals", "git-cat-file", "pro-git"],
    sum: t(
      "Git stores four kinds of objects, each named by the hash of its content: blob, tree, commit and annotated tag.",
      "Git រក្សាទុកវត្ថុបួនប្រភេទ ដែលនីមួយៗមានឈ្មោះជា hash នៃមាតិការបស់វា៖ blob, tree, commit និង annotated tag។",
    ),
    pts: [
      [
        "A blob is file content, a tree is a directory listing, a commit points to one tree and its parents.",
        "Blob គឺមាតិកាឯកសារ tree គឺបញ្ជីថត ហើយ commit ចង្អុលទៅ tree មួយ និង parent របស់វា។",
      ],
      ["Same content gives the same hash, so identical files are stored once.", "មាតិកាដូចគ្នាផ្តល់ hash ដូចគ្នា ដូច្នេះឯកសារដូចគ្នាត្រូវបានរក្សាតែម្តង។"],
      [
        "SHA-1 is the default; SHA-256 repositories exist (`git init --object-format=sha256`).",
        "SHA-1 ជាលំនាំដើម ហើយមាន repository SHA-256 (`git init --object-format=sha256`)។",
      ],
      ["Objects are immutable: changing anything makes a new object.", "វត្ថុមិនផ្លាស់ប្តូរទេ៖ ការកែអ្វីមួយបង្កើតវត្ថុថ្មី។"],
    ],
    ex: `${SETUP}\necho hi > a.txt && git add a.txt && git commit -q -m one\ngit cat-file -t HEAD\ngit cat-file -p HEAD\ngit cat-file -p 'HEAD^{tree}'`,
    exNote: t("Prints the type of HEAD, the commit object and its tree.", "បង្ហាញប្រភេទរបស់ HEAD វត្ថុ commit និង tree របស់វា។"),
  },
  {
    slug: "git-commit-reference",
    kh: "ឯកសារយោង commit Git",
    name: t("Git commit reference", "ឯកសារយោង commit Git"),
    refs: ["git-commit", "conventional-commits", "git-pretty-formats"],
    sum: t(
      "A commit is a snapshot with an author, a time, a message and its parent commits.",
      "Commit គឺជារូបថតមួយដែលមានអ្នកនិពន្ធ ពេលវេលា សារ និង commit មេរបស់វា។",
    ),
    pts: [
      [
        "`git commit --amend` replaces the last commit: do not amend after pushing a shared branch.",
        "`git commit --amend` ជំនួស commit ចុងក្រោយ៖ កុំ amend បន្ទាប់ពី push branch ដែលចែករំលែក។",
      ],
      [
        "Write the subject in the imperative, under about 72 characters, and explain why in the body.",
        "សរសេរប្រធានបទជាទម្រង់បញ្ជា ក្រោមប្រហែល 72 តួអក្សរ ហើយពន្យល់មូលហេតុក្នុងតួ។",
      ],
      ["`git commit -v` shows the diff while you write the message.", "`git commit -v` បង្ហាញ diff ពេលអ្នកសរសេរសារ។"],
      ["Empty commits need `--allow-empty`.", "commit ទទេត្រូវការ `--allow-empty`។"],
    ],
    ex: `${SETUP}\necho a > a.txt && git add a.txt\ngit commit -q -m "Add a.txt" -m "Why: demo"\ngit log -1 --format='%h %an %s%n%b'\ngit commit -q --amend -m "Add a.txt file"\ngit log --oneline`,
    exNote: t("Commits with a subject and body, then amends the subject.", "commit ជាមួយប្រធានបទ និងតួ បន្ទាប់មកកែប្រធានបទ។"),
  },
  {
    slug: "git-branch-reference",
    kh: "ឯកសារយោង branch Git",
    name: t("Git branch reference", "ឯកសារយោង branch Git"),
    refs: ["git-branch", "git-switch", "git-branching"],
    sum: t(
      "A branch is a movable name that points to a commit and advances with each new commit on it.",
      "Branch គឺជាឈ្មោះដែលអាចផ្លាស់ទីបាន ចង្អុលទៅ commit ហើយរីកចម្រើនជាមួយ commit ថ្មីនីមួយៗលើវា។",
    ),
    pts: [
      ["Create and switch with `git switch -c <name>`.", "បង្កើត និងប្តូរដោយ `git switch -c <name>`។"],
      [
        "`git branch -d` deletes only merged branches; `-D` forces and can lose commits.",
        "`git branch -d` លុបតែ branch ដែល merge រួច ហើយ `-D` បង្ខំ ដែលអាចបាត់ commit។",
      ],
      ["Branches are cheap: 41 bytes of file content each.", "Branch មានតម្លៃថោក៖ ឯកសារតែ 41 បៃសម្រាប់មួយ។"],
      ["`git branch -vv` shows upstream tracking.", "`git branch -vv` បង្ហាញការតាមដាន upstream។"],
    ],
    ex: `${SETUP}\necho a > a.txt && git add a.txt && git commit -q -m one\ngit switch -q -c feature/x\necho b > b.txt && git add b.txt && git commit -q -m two\ngit branch -vv\ngit switch -q main && git branch -d feature/x || echo "not merged: -d refused"`,
    exNote: t(
      "Creates a branch with one extra commit; -d refuses to delete it because it is not merged.",
      "បង្កើត branch មួយដែលមាន commit បន្ថែម -d បដិសេធការលុបព្រោះមិនទាន់ merge។",
    ),
  },
  {
    slug: "git-head-reference",
    kh: "ឯកសារយោង HEAD Git",
    name: t("Git HEAD reference", "ឯកសារយោង HEAD Git"),
    refs: ["git-revisions", "git-switch", "git-reflog"],
    sum: t(
      "HEAD is the pointer to what you have checked out: normally a branch, which points to a commit.",
      "HEAD គឺជាសញ្ញាចង្អុលទៅអ្វីដែលអ្នក checkout៖ ជាធម្មតា branch ដែលចង្អុលទៅ commit។",
    ),
    pts: [
      [
        "Detached HEAD means HEAD points straight at a commit; new commits are not on any branch.",
        "Detached HEAD មានន័យថា HEAD ចង្អុលត្រង់ទៅ commit៖ commit ថ្មីមិននៅលើ branch ណាទេ។",
      ],
      ["Save detached work with `git switch -c <name>`.", "រក្សាការងារ detached ដោយ `git switch -c <name>`។"],
      [
        "`HEAD~1` is the parent, `HEAD^2` the second parent of a merge, `@` is a shortcut for HEAD.",
        "`HEAD~1` គឺ parent, `HEAD^2` គឺ parent ទីពីរនៃ merge, `@` គឺជាផ្លូវកាត់របស់ HEAD។",
      ],
    ],
    ex: `${SETUP}\nfor i in 1 2 3; do echo $i > f; git add f; git commit -q -m "c$i"; done\ngit symbolic-ref HEAD\ngit switch -q --detach HEAD~1\ngit status -sb | head -1\ngit switch -q -c rescue\ngit branch`,
    exNote: t(
      "Detaches HEAD at the previous commit, then saves that position as a branch.",
      "ផ្តាច់ HEAD នៅ commit មុន រួចរក្សាទីតាំងនោះជា branch។",
    ),
  },
  {
    slug: "git-tag-reference",
    kh: "ឯកសារយោង tag Git",
    name: t("Git tag reference", "ឯកសារយោង tag Git"),
    refs: ["git-tag", "git-signing", "git-describe"],
    sum: t(
      "A tag names one commit permanently, usually a release. Annotated tags store a message, author and optional signature.",
      "Tag ដាក់ឈ្មោះ commit មួយជាអចិន្ត្រៃយ៍ ជាធម្មតាជាការចេញផ្សាយ។ Annotated tag រក្សាសារ អ្នកនិពន្ធ និងហត្ថលេខាជាជម្រើស។",
    ),
    pts: [
      [
        'Use annotated tags for releases: `git tag -a v1.0.0 -m "Release 1.0.0"`.',
        'ប្រើ annotated tag សម្រាប់ការចេញផ្សាយ៖ `git tag -a v1.0.0 -m "Release 1.0.0"`។',
      ],
      ["Tags are not pushed by default: `git push origin v1.0.0`.", "Tag មិនត្រូវបាន push តាមលំនាំដើមទេ៖ `git push origin v1.0.0`។"],
      ["Never move a published tag; publish a new version instead.", "កុំផ្លាស់ទី tag ដែលបានផ្សព្វផ្សាយ ចេញជំនាន់ថ្មីជំនួស។"],
    ],
    ex: `${SETUP}\necho a > a && git add a && git commit -q -m one\ngit tag -a v1.0.0 -m "Release 1.0.0"\ngit tag -l 'v*'\ngit show --stat v1.0.0 | head -5\ngit describe`,
    exNote: t("Creates an annotated tag, lists tags and describes HEAD from it.", "បង្កើត annotated tag រាយ tag និងពិពណ៌នា HEAD ពីវា។"),
  },
  {
    slug: "git-remote-reference",
    kh: "ឯកសារយោង remote Git",
    name: t("Git remote reference", "ឯកសារយោង remote Git"),
    refs: ["git-remote", "git-fetch", "git-push"],
    sum: t(
      "A remote is a named URL of another repository. `origin` is the name given to the one you cloned from.",
      "Remote គឺជា URL មានឈ្មោះនៃ repository មួយទៀត។ `origin` គឺជាឈ្មោះដែលផ្តល់ឱ្យ repository ដែលអ្នក clone មក។",
    ),
    pts: [
      ["`git remote -v` lists them; `git remote set-url` changes one.", "`git remote -v` រាយវា ហើយ `git remote set-url` ផ្លាស់ប្តូរមួយ។"],
      [
        "Remote-tracking branches (`origin/main`) are your last known copy of the remote's branches.",
        "Remote-tracking branch (`origin/main`) គឺជាច្បាប់ចម្លងចុងក្រោយដែលអ្នកស្គាល់នៃ branch របស់ remote។",
      ],
      [
        "Never put a password or token in the URL; use SSH or a credential helper.",
        "កុំដាក់ពាក្យសម្ងាត់ ឬ token ក្នុង URL ប្រើ SSH ឬ credential helper។",
      ],
    ],
    ex: `git init -q --bare server.git\ngit init -q -b main work && cd work\ngit config user.name D && git config user.email d@e.x\necho a > a && git add a && git commit -q -m one\ngit remote add origin ../server.git\ngit push -q -u origin main\ngit remote -v\ngit branch -vv`,
    exNote: t(
      "Uses a local bare repository as the remote, pushes and shows tracking.",
      "ប្រើ bare repository ក្នុងម៉ាស៊ីនជា remote push និងបង្ហាញការតាមដាន។",
    ),
  },
  {
    slug: "git-refspec-reference",
    kh: "ឯកសារយោង refspec Git",
    name: t("Git refspec reference", "ឯកសារយោង refspec Git"),
    refs: ["git-refspec", "git-fetch", "git-push"],
    sum: t(
      "A refspec `+<src>:<dst>` maps references between repositories. The leading + allows non-fast-forward updates.",
      "Refspec `+<src>:<dst>` ផ្គូផ្គងឯកសារយោងរវាង repository។ សញ្ញា + នៅខាងមុខអនុញ្ញាតការធ្វើបច្ចុប្បន្នភាពមិនមែន fast-forward។",
    ),
    pts: [
      ["Default fetch refspec: `+refs/heads/*:refs/remotes/origin/*`.", "Refspec fetch លំនាំដើម៖ `+refs/heads/*:refs/remotes/origin/*`។"],
      [
        "`git push origin HEAD:refs/heads/new` pushes the current commit to a new remote branch.",
        "`git push origin HEAD:refs/heads/new` push commit បច្ចុប្បន្នទៅ branch remote ថ្មី។",
      ],
      ["`git push origin :old` (empty source) deletes the remote branch.", "`git push origin :old` (source ទទេ) លុប branch remote។"],
    ],
    ex: `git init -q --bare s.git && git init -q -b main w && cd w\ngit config user.name D && git config user.email d@e.x\necho a > a && git add a && git commit -q -m one\ngit remote add origin ../s.git\ngit push -q origin HEAD:refs/heads/release/1\ngit ls-remote origin\ngit config --get-all remote.origin.fetch`,
    exNote: t(
      "Pushes HEAD to a differently named remote branch and shows the default fetch refspec.",
      "push HEAD ទៅ branch remote ដែលមានឈ្មោះផ្សេង និងបង្ហាញ refspec fetch លំនាំដើម។",
    ),
  },
  {
    slug: "git-merge-reference",
    kh: "ឯកសារយោង merge Git",
    name: t("Git merge reference", "ឯកសារយោង merge Git"),
    refs: ["git-merge", "git-mergetool", "git-branching"],
    sum: t(
      "`git merge` joins another branch into the current one: a fast-forward when possible, otherwise a merge commit.",
      "`git merge` ភ្ជាប់ branch មួយទៀតចូល branch បច្ចុប្បន្ន៖ fast-forward នៅពេលអាចធ្វើបាន បើមិនដូច្នោះ merge commit។",
    ),
    pts: [
      [
        "`--no-ff` always makes a merge commit; `--ff-only` refuses anything else.",
        "`--no-ff` បង្កើត merge commit ជានិច្ច ហើយ `--ff-only` បដិសេធអ្វីផ្សេងទៀត។",
      ],
      [
        "On a conflict, edit the marked files, `git add` them and `git commit`; `git merge --abort` goes back.",
        "ពេលមានជម្លោះ កែឯកសារដែលមានសញ្ញា `git add` ពួកវា ហើយ `git commit` ចំណែក `git merge --abort` ត្រឡប់ក្រោយ។",
      ],
      ["`--squash` stages the combined changes without recording a merge.", "`--squash` ដាក់ការផ្លាស់ប្តូររួមចូល staging ដោយមិនកត់ត្រា merge។"],
    ],
    ex: `${SETUP}\necho a > a && git add a && git commit -q -m one\ngit switch -q -c topic && echo b > b && git add b && git commit -q -m two\ngit switch -q main && echo c > c && git add c && git commit -q -m three\ngit merge --no-edit topic\ngit log --oneline --graph`,
    exNote: t("Both branches moved, so Git creates a merge commit.", "branch ទាំងពីរបានផ្លាស់ទី ដូច្នេះ Git បង្កើត merge commit។"),
  },
  {
    slug: "git-rebase-reference",
    kh: "ឯកសារយោង rebase Git",
    name: t("Git rebase reference", "ឯកសារយោង rebase Git"),
    refs: ["git-rebase", "git-rewriting-history", "git-reflog"],
    sum: t(
      "`git rebase` replays your commits on top of another base, giving a linear history with new commit ids.",
      "`git rebase` ចាក់ commit របស់អ្នកឡើងវិញលើមូលដ្ឋានមួយទៀត ផ្តល់ប្រវត្តិត្រង់ជាមួយ commit id ថ្មី។",
    ),
    pts: [
      [
        "Rewrite only commits nobody else has: never rebase a shared branch.",
        "សរសេរឡើងវិញតែ commit ដែលគ្មានអ្នកផ្សេងមាន៖ កុំ rebase branch ដែលចែករំលែក។",
      ],
      ["`git rebase -i HEAD~3` reorders, squashes, rewords or drops commits.", "`git rebase -i HEAD~3` តម្រៀប បញ្ចូល កែសារ ឬលុប commit។"],
      ["After a rebase push with `--force-with-lease`.", "បន្ទាប់ពី rebase ត្រូវ push ដោយ `--force-with-lease`។"],
      ["`git rebase --abort` returns to the state before.", "`git rebase --abort` ត្រឡប់ទៅស្ថានភាពមុន។"],
    ],
    ex: `${SETUP}\necho a > a && git add a && git commit -q -m one\ngit switch -q -c topic && echo b > b && git add b && git commit -q -m two\ngit switch -q main && echo c > c && git add c && git commit -q -m three\ngit switch -q topic && git rebase main\ngit log --oneline --graph`,
    exNote: t(
      "Moves the topic commit after main's new commit: the history is a straight line.",
      "ផ្លាស់ commit របស់ topic ទៅបន្ទាប់ពី commit ថ្មីរបស់ main៖ ប្រវត្តិជាបន្ទាត់ត្រង់។",
    ),
  },
  {
    slug: "git-reset-reference",
    kh: "ឯកសារយោង reset Git",
    name: t("Git reset reference", "ឯកសារយោង reset Git"),
    refs: ["git-reset", "git-reset-demystified", "git-reflog"],
    sum: t(
      "`git reset` moves the current branch to another commit and optionally updates the index and the files.",
      "`git reset` ផ្លាស់ branch បច្ចុប្បន្នទៅ commit មួយទៀត ហើយធ្វើបច្ចុប្បន្នភាព index និងឯកសារតាមជម្រើស។",
    ),
    pts: [
      [
        "--soft keeps index and files, --mixed (default) resets the index, --hard resets the files too and discards uncommitted work.",
        "--soft រក្សា index និងឯកសារ --mixed (លំនាំដើម) កំណត់ index ឡើងវិញ --hard កំណត់ឯកសារឡើងវិញដែរ ហើយបោះបង់ការងារដែលមិនទាន់ commit។",
      ],
      ["Reset rewrites history: do not reset published commits.", "Reset សរសេរប្រវត្តិឡើងវិញ៖ កុំ reset commit ដែលបានផ្សព្វផ្សាយ។"],
      ["A lost commit can usually be found with `git reflog`.", "commit ដែលបាត់ជាធម្មតារកឃើញតាម `git reflog`។"],
    ],
    ex: `${SETUP}\nfor i in 1 2 3; do echo $i > f; git add f; git commit -q -m "c$i"; done\ngit reset --soft HEAD~1\ngit status -s\ngit commit -q -m "c3 again"\ngit reset --hard HEAD~1\ngit log --oneline\ngit reflog | head -4`,
    exNote: t(
      "--soft keeps the change staged; --hard drops it, but the reflog still lists the old commit.",
      "--soft រក្សាការផ្លាស់ប្តូរក្នុង staging ហើយ --hard បោះវាចោល ប៉ុន្តែ reflog នៅតែរាយ commit ចាស់។",
    ),
  },
  {
    slug: "git-revert-reference",
    kh: "ឯកសារយោង revert Git",
    name: t("Git revert reference", "ឯកសារយោង revert Git"),
    refs: ["git-revert", "git-reset", "git-rewriting-history"],
    sum: t(
      "`git revert` adds a new commit that undoes an earlier one, leaving history intact, so it is safe on shared branches.",
      "`git revert` បន្ថែម commit ថ្មីដែលបដិសេធ commit មុន ដោយទុកប្រវត្តិមិនប៉ះពាល់ ដូច្នេះវាមានសុវត្ថិភាពលើ branch ដែលចែករំលែក។",
    ),
    pts: [
      ["Reverting a merge needs `-m 1` to choose the mainline parent.", "ការ revert merge ត្រូវការ `-m 1` ដើម្បីជ្រើស parent ចម្បង។"],
      ["`git revert -n` applies the undo without committing.", "`git revert -n` អនុវត្តការបដិសេធដោយមិន commit។"],
      ["Reverting a revert re-applies the change.", "ការ revert នៃ revert អនុវត្តការផ្លាស់ប្តូរឡើងវិញ។"],
    ],
    ex: `${SETUP}\necho a > f && git add f && git commit -q -m good\necho bad >> f && git commit -qam bad\ngit revert --no-edit HEAD\ngit log --oneline\ncat f`,
    exNote: t("The bad commit stays in history; a new commit removes its effect.", "commit ដែលមានបញ្ហានៅក្នុងប្រវត្តិ ហើយ commit ថ្មីលុបផលរបស់វា។"),
  },
  {
    slug: "git-cherry-pick-reference",
    kh: "ឯកសារយោង cherry-pick Git",
    name: t("Git cherry-pick reference", "ឯកសារយោង cherry-pick Git"),
    refs: ["git-cherry-pick", "git-rerere", "git-rewriting-history"],
    sum: t(
      "`git cherry-pick <commit>` copies the change of one commit onto the current branch as a new commit.",
      "`git cherry-pick <commit>` ចម្លងការផ្លាស់ប្តូរនៃ commit មួយមកលើ branch បច្ចុប្បន្នជា commit ថ្មី។",
    ),
    pts: [
      [
        "The copy has a different id; use `-x` to record the original id in the message.",
        "ច្បាប់ចម្លងមាន id ផ្សេង ប្រើ `-x` ដើម្បីកត់ត្រា id ដើមក្នុងសារ។",
      ],
      ["Typical use: a hotfix on a release branch.", "ការប្រើប្រាស់ធម្មតា៖ hotfix លើ branch ចេញផ្សាយ។"],
      ["Ranges: `git cherry-pick A..B` (excludes A).", "ចន្លោះ៖ `git cherry-pick A..B` (មិនរួមបញ្ចូល A)។"],
    ],
    ex: `${SETUP}\necho a > a && git add a && git commit -q -m base\ngit switch -q -c release && git switch -q main\necho fix > fix && git add fix && git commit -q -m "fix bug"\ngit switch -q release && git cherry-pick -x main\ngit log --oneline`,
    exNote: t(
      "Copies the fix from main to the release branch and records the source id.",
      "ចម្លងការជួសជុលពី main ទៅ branch ចេញផ្សាយ ហើយកត់ត្រា id ប្រភព។",
    ),
  },
];
