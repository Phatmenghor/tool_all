/* Reference pages, part 4: comparisons ("X vs Y") and best practices (agent D). Product facts checked December 2026; hosts change plans and limits, so confirm on their pages. */
import { t, type P, type Page } from "./d-learn-kit";

const SETUP = "git init -q -b main demo && cd demo\ngit config user.name Demo && git config user.email demo@example.com";
const BASE = `${SETUP}\necho one > a.txt && git add a.txt && git commit -q -m one`;
type Row = [P, P, P];
const R = (a: string, ak: string, x: string, xk: string, y: string, yk: string): Row => [t(a, ak), t(x, xk), t(y, yk)];
const H = (a: [string, string], x: [string, string], y: [string, string]): [P, P, P] => [t(...a), t(...x), t(...y)];

export const PAGES_4: Page[] = [
  {
    slug: "git-vs-svn",
    kh: "Git ទល់ SVN",
    name: t("Git vs SVN", "Git ទល់ SVN"),
    refs: ["git-docs", "pro-git"],
    sum: t(
      "Git is distributed (full history in every clone); Subversion is centralised (history lives on the server).",
      "Git ជាប្រព័ន្ធចែកចាយ (ប្រវត្តិពេញលេញក្នុងរាល់ clone) ចំណែក Subversion ជាប្រព័ន្ធកណ្តាល (ប្រវត្តិនៅលើម៉ាស៊ីនបម្រើ)។",
    ),
    pts: [
      [
        "Git commits and branches work offline; SVN needs the server for most actions.",
        "Git commit និង branch ដំណើរការក្រៅបណ្តាញ ចំណែក SVN ត្រូវការម៉ាស៊ីនបម្រើសម្រាប់សកម្មភាពភាគច្រើន។",
      ],
      [
        "SVN fits very large binary assets and path-based permissions; Git needs LFS or partial clones for that.",
        "SVN សមស្របនឹងទ្រព្យសម្បត្តិប្រព័ន្ធគោលពីរធំៗ និងសិទ្ធិតាមផ្លូវ ចំណែក Git ត្រូវការ LFS ឬ partial clone សម្រាប់ការនោះ។",
      ],
      ["Migrating: `git svn clone` keeps history; map authors first.", "ការផ្លាស់ប្តូរ៖ `git svn clone` រក្សាប្រវត្តិ ត្រូវផ្គូផ្គងអ្នកនិពន្ធមុន។"],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["Git", "Git"], ["SVN", "SVN"]),
      rows: [
        R("Model", "គំរូ", "distributed", "ចែកចាយ", "centralised", "កណ្តាល"),
        R("Offline work", "ធ្វើការក្រៅបណ្តាញ", "almost everything", "ស្ទើរតែគ្រប់យ៉ាង", "view and edit only", "មើល និងកែតែប៉ុណ្ណោះ"),
        R("Branches", "Branch", "cheap pointers", "ទ្រនិចថោក", "directory copies", "ច្បាប់ចម្លងថត"),
        R("Version number", "លេខកំណែ", "commit hash", "commit hash", "global revision number", "លេខ revision សកល"),
        R("Partial checkout", "checkout មួយផ្នែក", "sparse-checkout", "sparse-checkout", "native (any subdirectory)", "ធម្មជាតិ (ថតរងណាមួយ)"),
      ],
    },
    ex: `${BASE}\ngit log --oneline\ngit clone -q . ../clone && git -C ../clone log --oneline`,
    exNote: t(
      "A clone carries the full history: the second log equals the first, with no server involved.",
      "clone មានប្រវត្តិពេញលេញ៖ log ទីពីរស្មើទីមួយ ដោយមិនពាក់ព័ន្ធនឹងម៉ាស៊ីនបម្រើ។",
    ),
  },
  {
    slug: "git-vs-github",
    kh: "Git ទល់ GitHub",
    name: t("Git vs GitHub", "Git ទល់ GitHub"),
    refs: ["git-docs", "github-docs"],
    sum: t(
      "Git is the open-source version control tool; GitHub is a hosting service built around Git that adds pull requests, issues, Actions and access control.",
      "Git ជាឧបករណ៍គ្រប់គ្រងកំណែប្រភពបើកចំហ ហើយ GitHub ជាសេវាកម្មបង្ហោះដែលសាងសង់លើ Git បន្ថែម pull request, issue, Actions និងការគ្រប់គ្រងការចូលប្រើ។",
    ),
    pts: [
      [
        "You can use Git with no host at all, or with GitLab, Bitbucket, Gitea or your own server.",
        "អ្នកអាចប្រើ Git ដោយគ្មាន host ទាល់តែសោះ ឬជាមួយ GitLab, Bitbucket, Gitea ឬម៉ាស៊ីនបម្រើរបស់អ្នក។",
      ],
      [
        "Pull requests, issues and Actions are GitHub features, not Git features.",
        "Pull request, issue និង Actions គឺជាមុខងាររបស់ GitHub មិនមែន Git ទេ។",
      ],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["Git", "Git"], ["GitHub", "GitHub"]),
      rows: [
        R("What it is", "អ្វីវាជា", "command-line tool and file format", "ឧបករណ៍ពាក្យបញ្ជា និងទម្រង់ឯកសារ", "web service", "សេវាកម្មវេប"),
        R(
          "Runs",
          "ដំណើរការ",
          "on your machine",
          "លើម៉ាស៊ីនរបស់អ្នក",
          "in the cloud (or GitHub Enterprise Server)",
          "លើពពក (ឬ GitHub Enterprise Server)",
        ),
        R(
          "Collaboration",
          "ការសហការ",
          "push, pull, patches",
          "push, pull, patch",
          "pull requests, reviews, issues",
          "pull request, review, issue",
        ),
        R("Cost", "តម្លៃ", "free", "ឥតគិតថ្លៃ", "free and paid plans", "ផែនការឥតគិតថ្លៃ និងមានតម្លៃ"),
      ],
    },
    ex: `${BASE}\ngit remote -v | wc -l\ngit log --oneline`,
    exNote: t(
      "A repository works fully with no remote: Git does not need GitHub.",
      "repository ដំណើរការពេញលេញដោយគ្មាន remote៖ Git មិនត្រូវការ GitHub ទេ។",
    ),
  },
  {
    slug: "github-vs-gitlab",
    kh: "GitHub ទល់ GitLab",
    name: t("GitHub vs GitLab", "GitHub ទល់ GitLab"),
    refs: ["github-docs", "gitlab-docs"],
    sum: t(
      "Both host Git repositories with code review and CI/CD. GitHub is larger for open source; GitLab ships one integrated DevOps platform and is easy to self-host.",
      "ទាំងពីរបង្ហោះ repository Git ជាមួយ code review និង CI/CD។ GitHub ធំជាងសម្រាប់ប្រភពបើកចំហ ហើយ GitLab ផ្តល់វេទិកា DevOps រួមបញ្ចូលគ្នា និងងាយ self-host។",
    ),
    pts: [
      [
        "Terms differ: pull request vs merge request, Actions vs GitLab CI, Gists vs Snippets.",
        "ពាក្យខុសគ្នា៖ pull request ទល់ merge request, Actions ទល់ GitLab CI, Gists ទល់ Snippets។",
      ],
      [
        "Check current pricing, limits and licences on each site: they change.",
        "ពិនិត្យតម្លៃ ដែនកំណត់ និងអាជ្ញាប័ណ្ណបច្ចុប្បន្នលើគេហទំព័រនីមួយៗ៖ ពួកវាផ្លាស់ប្តូរ។",
      ],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["GitHub", "GitHub"], ["GitLab", "GitLab"]),
      rows: [
        R("Review unit", "ឯកតា review", "pull request", "pull request", "merge request", "merge request"),
        R(
          "CI/CD",
          "CI/CD",
          ".github/workflows (Actions)",
          ".github/workflows (Actions)",
          ".gitlab-ci.yml (built in)",
          ".gitlab-ci.yml (ក្នុងខ្លួន)",
        ),
        R(
          "Self-hosting",
          "Self-host",
          "GitHub Enterprise Server (paid)",
          "GitHub Enterprise Server (បង់ប្រាក់)",
          "GitLab self-managed (free and paid editions)",
          "GitLab self-managed (មានកំណែឥតគិតថ្លៃ និងបង់ប្រាក់)",
        ),
        R("Code owners", "ម្ចាស់កូដ", "CODEOWNERS", "CODEOWNERS", "CODEOWNERS with sections", "CODEOWNERS មានផ្នែក"),
        R(
          "Container registry",
          "Container registry",
          "GitHub Packages (ghcr.io)",
          "GitHub Packages (ghcr.io)",
          "built-in registry",
          "registry ក្នុងខ្លួន",
        ),
      ],
    },
    ex: `mkdir -p w/.github/workflows && cd w && touch .github/workflows/ci.yml .gitlab-ci.yml CODEOWNERS\nls -a . .github/workflows`,
    exNote: t("The files each platform looks for; both read CODEOWNERS.", "ឯកសារដែលវេទិកានីមួយៗរក ហើយទាំងពីរអាន CODEOWNERS។"),
  },
  {
    slug: "github-vs-bitbucket",
    kh: "GitHub ទល់ Bitbucket",
    name: t("GitHub vs Bitbucket", "GitHub ទល់ Bitbucket"),
    refs: ["github-docs", "bitbucket-docs"],
    sum: t(
      "GitHub is the largest open-source community; Bitbucket integrates tightly with Jira and Atlassian tools.",
      "GitHub គឺជាសហគមន៍ប្រភពបើកចំហធំបំផុត ហើយ Bitbucket ភ្ជាប់យ៉ាងជិតស្និទ្ធជាមួយ Jira និងឧបករណ៍ Atlassian។",
    ),
    pts: [
      [
        "Pipelines is configured in `bitbucket-pipelines.yml`; Actions in `.github/workflows`.",
        "Pipelines កំណត់ក្នុង `bitbucket-pipelines.yml` ហើយ Actions ក្នុង `.github/workflows`។",
      ],
      [
        "Bitbucket Cloud supports Git only (Mercurial support ended in 2020).",
        "Bitbucket Cloud គាំទ្រតែ Git (ការគាំទ្រ Mercurial បានបញ្ចប់ក្នុងឆ្នាំ 2020)។",
      ],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["GitHub", "GitHub"], ["Bitbucket", "Bitbucket"]),
      rows: [
        R(
          "Best fit",
          "សមបំផុត",
          "open source and general teams",
          "ប្រភពបើកចំហ និងក្រុមទូទៅ",
          "teams on Jira/Confluence",
          "ក្រុមដែលប្រើ Jira/Confluence",
        ),
        R("CI", "CI", "Actions", "Actions", "Pipelines", "Pipelines"),
        R(
          "Branch rules",
          "ច្បាប់ branch",
          "rulesets, branch protection",
          "rulesets, branch protection",
          "branch permissions, merge checks",
          "branch permissions, merge checks",
        ),
        R("Issue tracker", "ប្រព័ន្ធតាមដាន issue", "GitHub Issues", "GitHub Issues", "Bitbucket issues or Jira", "Bitbucket issues ឬ Jira"),
      ],
    },
    ex: `mkdir w && cd w && touch bitbucket-pipelines.yml\nls`,
    exNote: t(
      "The Bitbucket CI file name next to the GitHub one shown in the GitHub vs GitLab page.",
      "ឈ្មោះឯកសារ CI របស់ Bitbucket ក្បែរឯកសាររបស់ GitHub ដែលបង្ហាញក្នុងទំព័រ GitHub ទល់ GitLab។",
    ),
  },
  {
    slug: "git-merge-vs-rebase",
    kh: "merge ទល់ rebase",
    name: t("Git merge vs rebase", "Git merge ទល់ rebase"),
    refs: ["git-merge", "git-rebase", "git-rewriting-history"],
    sum: t(
      "Merge joins histories and keeps them as they happened; rebase rewrites your commits on a new base for a linear history.",
      "Merge ភ្ជាប់ប្រវត្តិ ហើយរក្សាវាដូចដែលបានកើតឡើង ចំណែក rebase សរសេរ commit របស់អ្នកឡើងវិញលើមូលដ្ឋានថ្មីដើម្បីឱ្យប្រវត្តិត្រង់។",
    ),
    pts: [
      ["Golden rule: never rebase commits others already have.", "ច្បាប់មាស៖ កុំ rebase commit ដែលអ្នកដទៃមានរួចហើយ។"],
      [
        "Rebase your own branch onto main before opening a pull request; merge into shared branches.",
        "rebase branch របស់អ្នកលើ main មុនបើក pull request ហើយ merge ចូល branch ដែលចែករំលែក។",
      ],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["merge", "merge"], ["rebase", "rebase"]),
      rows: [
        R("History", "ប្រវត្តិ", "branching graph with merge commits", "ក្រាហ្វមានមែក និង merge commit", "linear", "ត្រង់"),
        R("Commit ids", "commit id", "unchanged", "មិនប្តូរ", "new ids for replayed commits", "id ថ្មីសម្រាប់ commit ដែលចាក់ឡើងវិញ"),
        R("Conflicts", "ជម្លោះ", "resolved once", "ដោះស្រាយម្តង", "possibly once per commit", "អាចម្តងក្នុងមួយ commit"),
        R("Safe on shared branch", "សុវត្ថិភាពលើ branch ចែករំលែក", "yes", "បាទ/ចាស", "no", "ទេ"),
        R("Undo", "ដកថយ", "git revert -m 1", "git revert -m 1", "git reflog + reset", "git reflog + reset"),
      ],
    },
    ex: `${BASE}\ngit switch -q -c topic && echo t > t && git add t && git commit -q -m topic\ngit switch -q main && echo m > m && git add m && git commit -q -m main2\ngit switch -q -c merged topic && git merge -q --no-edit main && git log --oneline --graph | cat\ngit switch -q -c rebased topic && git rebase -q main && git log --oneline --graph | cat`,
    exNote: t("The same work shown both ways: a merge commit versus a straight line.", "ការងារដូចគ្នាបង្ហាញពីរបៀប៖ merge commit ទល់នឹងបន្ទាត់ត្រង់។"),
  },
  {
    slug: "git-reset-vs-revert",
    kh: "reset ទល់ revert",
    name: t("Git reset vs revert", "Git reset ទល់ revert"),
    refs: ["git-reset", "git-revert"],
    sum: t(
      "Reset moves a branch back, erasing commits from it; revert adds a new commit that cancels an old one.",
      "Reset ផ្លាស់ branch ត្រឡប់ក្រោយ ដោយលុប commit ចេញពីវា ចំណែក revert បន្ថែម commit ថ្មីដែលបដិសេធ commit ចាស់។",
    ),
    pts: [["Published history: revert. Private, local mistakes: reset.", "ប្រវត្តិដែលបានផ្សព្វផ្សាយ៖ revert។ កំហុសឯកជនក្នុងម៉ាស៊ីន៖ reset។"]],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["reset", "reset"], ["revert", "revert"]),
      rows: [
        R("History", "ប្រវត្តិ", "rewritten", "សរសេរឡើងវិញ", "preserved, one commit added", "រក្សា បន្ថែម commit មួយ"),
        R("Shared branch", "branch ចែករំលែក", "avoid (needs force push)", "ជៀសវាង (ត្រូវការ force push)", "safe", "សុវត្ថិភាព"),
        R(
          "Working files",
          "ឯកសារការងារ",
          "--hard discards edits",
          "--hard បោះបង់ការកែ",
          "unchanged until the new commit",
          "មិនប្តូរ រហូតដល់ commit ថ្មី",
        ),
        R("Recovery", "ការស្តារ", "reflog", "reflog", "revert the revert", "revert នៃ revert"),
      ],
    },
    ex: `${BASE}\necho two >> a.txt && git commit -qam two\ngit revert --no-edit HEAD && git log --oneline\ngit reset --hard HEAD~2 && git log --oneline`,
    exNote: t(
      "Revert adds a commit (3 total); reset removes two commits from the branch.",
      "Revert បន្ថែម commit (សរុប 3) ហើយ reset លុប commit ពីរចេញពី branch។",
    ),
  },
  {
    slug: "git-fetch-vs-pull",
    kh: "fetch ទល់ pull",
    name: t("Git fetch vs pull", "Git fetch ទល់ pull"),
    refs: ["git-fetch", "git-pull"],
    sum: t(
      "`fetch` downloads new commits and updates remote-tracking branches only. `pull` is fetch plus a merge or rebase into your current branch.",
      "`fetch` ទាញយក commit ថ្មី ហើយធ្វើបច្ចុប្បន្នភាពតែ remote-tracking branch។ `pull` គឺ fetch បូក merge ឬ rebase ចូល branch បច្ចុប្បន្នរបស់អ្នក។",
    ),
    pts: [
      ["Fetch is always safe: it never touches your work.", "Fetch មានសុវត្ថិភាពជានិច្ច៖ វាមិនប៉ះការងាររបស់អ្នកទេ។"],
      [
        "`git config pull.ff only` makes pull refuse anything that is not a fast-forward.",
        "`git config pull.ff only` ធ្វើឱ្យ pull បដិសេធអ្វីដែលមិនមែន fast-forward។",
      ],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["fetch", "fetch"], ["pull", "pull"]),
      rows: [
        R("Changes your branch", "ប្តូរ branch របស់អ្នក", "no", "ទេ", "yes", "បាទ/ចាស"),
        R("Can cause conflicts", "អាចបង្កជម្លោះ", "no", "ទេ", "yes", "បាទ/ចាស"),
        R("Equivalent", "សមមូល", "-", "-", "fetch + merge (or rebase)", "fetch + merge (ឬ rebase)"),
      ],
    },
    ex: `git init -q --bare s.git && git clone -q s.git a 2>/dev/null && git clone -q s.git b 2>/dev/null\ncd a && git config user.name D && git config user.email d@e.x && git switch -q -c main 2>/dev/null; echo 1 > f && git add f && git commit -q -m one && git push -q -u origin main\ncd ../b && git fetch -q && git log --oneline origin/main\ngit status -sb | head -1\ngit merge -q origin/main && git log --oneline`,
    exNote: t(
      "Clone b fetches first (its main is unchanged), then merges what it saw.",
      "clone b fetch មុន (main របស់វាមិនប្តូរ) រួច merge អ្វីដែលវាឃើញ។",
    ),
  },
  {
    slug: "git-checkout-vs-switch",
    kh: "checkout ទល់ switch",
    name: t("Git checkout vs switch", "Git checkout ទល់ switch"),
    refs: ["git-checkout", "git-switch"],
    sum: t(
      "`switch` (Git 2.23+) only changes branches; the old `checkout` also restores files, which made it easy to misuse.",
      "`switch` (Git 2.23+) ប្តូរតែ branch ចំណែក `checkout` ចាស់ក៏ស្តារឯកសារដែរ ដែលធ្វើឱ្យប្រើខុសងាយ។",
    ),
    pts: [
      ["`git switch -c new` equals `git checkout -b new`.", "`git switch -c new` ស្មើនឹង `git checkout -b new`។"],
      ["`git switch --detach <commit>` makes a detached HEAD explicit.", "`git switch --detach <commit>` ធ្វើឱ្យ detached HEAD ច្បាស់លាស់។"],
    ],
    tbl: {
      head: H(["Task", "កិច្ចការ"], ["Older", "ចាស់"], ["Newer", "ថ្មី"]),
      rows: [
        R("Change branch", "ប្តូរ branch", "git checkout dev", "git checkout dev", "git switch dev", "git switch dev"),
        R("Create branch", "បង្កើត branch", "git checkout -b dev", "git checkout -b dev", "git switch -c dev", "git switch -c dev"),
        R("Detach", "ផ្តាច់", "git checkout <sha>", "git checkout <sha>", "git switch --detach <sha>", "git switch --detach <sha>"),
      ],
    },
    ex: `${BASE}\ngit switch -q -c dev\ngit checkout -q main\ngit switch -q dev && git branch --show-current`,
    exNote: t(
      "Both commands change branches; switch cannot overwrite files by accident.",
      "ពាក្យបញ្ជាទាំងពីរប្តូរ branch ហើយ switch មិនអាចសរសេរទាប់ឯកសារដោយចៃដន្យទេ។",
    ),
  },
  {
    slug: "git-checkout-vs-restore",
    kh: "checkout ទល់ restore",
    name: t("Git checkout vs restore", "Git checkout ទល់ restore"),
    refs: ["git-checkout", "git-restore"],
    sum: t(
      "`restore` (Git 2.23+) puts file content back from the index or a commit; `checkout -- <file>` did the same with a confusing name.",
      "`restore` (Git 2.23+) ដាក់មាតិកាឯកសារត្រឡប់មកវិញពី index ឬ commit ចំណែក `checkout -- <file>` ធ្វើដូចគ្នាជាមួយឈ្មោះដែលច្រលំ។",
    ),
    pts: [["Both discard uncommitted edits of that file for good.", "ទាំងពីរបោះបង់ការកែដែលមិនទាន់ commit នៃឯកសារនោះជារៀងរហូត។"]],
    tbl: {
      head: H(["Task", "កិច្ចការ"], ["checkout", "checkout"], ["restore", "restore"]),
      rows: [
        R("Discard edits", "បោះបង់ការកែ", "git checkout -- f", "git checkout -- f", "git restore f", "git restore f"),
        R("Unstage", "ដកចេញពី staging", "git reset HEAD f", "git reset HEAD f", "git restore --staged f", "git restore --staged f"),
        R("From a commit", "ពី commit", "git checkout abc -- f", "git checkout abc -- f", "git restore -s abc f", "git restore -s abc f"),
      ],
    },
    ex: `${BASE}\necho edit >> a.txt && git add a.txt\ngit restore --staged a.txt && git status -s\ngit restore a.txt && git status -s | wc -l`,
    exNote: t("Unstages the edit, then discards it.", "ដកការកែចេញពី staging រួចបោះបង់វា។"),
  },
  {
    slug: "git-clone-vs-fork",
    kh: "clone ទល់ fork",
    name: t("Git clone vs fork", "Git clone ទល់ fork"),
    refs: ["git-clone", "github-pull-requests"],
    sum: t(
      "`clone` is a Git command that copies a repository to your machine; a fork is a host feature that copies a repository to your own account on the server.",
      "`clone` គឺជាពាក្យបញ្ជា Git ដែលចម្លង repository មកម៉ាស៊ីនរបស់អ្នក ហើយ fork គឺជាមុខងាររបស់ host ដែលចម្លង repository ទៅគណនីរបស់អ្នកលើម៉ាស៊ីនបម្រើ។",
    ),
    pts: [
      [
        "Contributing to a project you cannot push to: fork, clone your fork, add `upstream`, open a pull request.",
        "ចូលរួមក្នុងគម្រោងដែលអ្នក push មិនបាន៖ fork, clone fork របស់អ្នក, បន្ថែម `upstream`, បើក pull request។",
      ],
      [
        "Keep the fork current: `git fetch upstream && git merge --ff-only upstream/main`.",
        "រក្សា fork ឱ្យទាន់សម័យ៖ `git fetch upstream && git merge --ff-only upstream/main`។",
      ],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["clone", "clone"], ["fork", "fork"]),
      rows: [
        R("Where", "កន្លែង", "your computer", "កុំព្យូទ័ររបស់អ្នក", "your account on the host", "គណនីរបស់អ្នកលើ host"),
        R("Part of Git", "ជាផ្នែករបស់ Git", "yes", "បាទ/ចាស", "no, a host feature", "ទេ មុខងាររបស់ host"),
        R("Needs write access", "ត្រូវការសិទ្ធិសរសេរ", "no (read is enough)", "ទេ (អានគ្រប់គ្រាន់)", "no", "ទេ"),
      ],
    },
    ex: `git init -q -b main origin-repo && cd origin-repo && git config user.name D && git config user.email d@e.x && echo a > a && git add a && git commit -q -m one && cd ..\ngit clone -q origin-repo my-clone && git -C my-clone remote -v`,
    exNote: t("A clone remembers where it came from as `origin`.", "clone ចងចាំកន្លែងដែលវាមកពីជា `origin`។"),
  },
  {
    slug: "git-stash-vs-commit",
    kh: "stash ទល់ commit",
    name: t("Git stash vs commit", "Git stash ទល់ commit"),
    refs: ["git-stash", "git-commit"],
    sum: t(
      "A commit is permanent, named and shareable; a stash is a private, temporary shelf for unfinished work.",
      "Commit មានភាពអចិន្ត្រៃយ៍ មានឈ្មោះ និងអាចចែករំលែកបាន ចំណែក stash គឺជាធ្នើឯកជនបណ្តោះអាសន្នសម្រាប់ការងារមិនទាន់ចប់។",
    ),
    pts: [
      [
        "For anything you want to keep, make a WIP commit on a branch; stashes are easy to forget.",
        "សម្រាប់អ្វីដែលអ្នកចង់រក្សា ធ្វើ WIP commit លើ branch ព្រោះ stash ងាយភ្លេច។",
      ],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["stash", "stash"], ["commit", "commit"]),
      rows: [
        R("Visible to others", "អ្នកដទៃឃើញ", "no (local only)", "ទេ (ក្នុងម៉ាស៊ីនប៉ុណ្ណោះ)", "yes after push", "បាទ/ចាស បន្ទាប់ពី push"),
        R("Lives on", "រស់នៅលើ", "refs/stash", "refs/stash", "a branch", "branch មួយ"),
        R("Best for", "ល្អបំផុតសម្រាប់", "a quick context switch", "ប្តូរបរិបទរហ័ស", "work you want to keep", "ការងារដែលចង់រក្សា"),
      ],
    },
    ex: `${BASE}\necho wip >> a.txt\ngit stash push -q -m wip && git stash list\ngit stash pop -q\ngit switch -q -c wip && git commit -qam "WIP: draft" && git log --oneline`,
    exNote: t(
      "The same unfinished change shelved with stash, then saved on a branch.",
      "ការផ្លាស់ប្តូរមិនទាន់ចប់ដូចគ្នាត្រូវបានទុកដោយ stash រួចរក្សាលើ branch។",
    ),
  },
  {
    slug: "git-squash-vs-fixup",
    kh: "squash ទល់ fixup",
    name: t("Git squash vs fixup", "Git squash ទល់ fixup"),
    refs: ["git-rebase", "git-rewriting-history"],
    sum: t(
      "Both fold a commit into an earlier one during an interactive rebase. squash keeps and lets you edit both messages; fixup discards the folded message.",
      "ទាំងពីរបញ្ចូល commit ទៅ commit មុនក្នុងអំឡុង interactive rebase។ squash រក្សា និងអនុញ្ញាតឱ្យកែសារទាំងពីរ ចំណែក fixup បោះសារដែលបានបញ្ចូលចោល។",
    ),
    pts: [
      [
        "`git commit --fixup <sha>` plus `git rebase -i --autosquash` arranges fixups automatically.",
        "`git commit --fixup <sha>` បូក `git rebase -i --autosquash` រៀបចំ fixup ដោយស្វ័យប្រវត្តិ។",
      ],
      ["Do this only on commits you have not shared.", "ធ្វើវាលើតែ commit ដែលអ្នកមិនទាន់ចែករំលែក។"],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["squash", "squash"], ["fixup", "fixup"]),
      rows: [
        R("Message", "សារ", "combined, editable", "បូកបញ្ចូល អាចកែ", "the earlier message only", "តែសារមុន"),
        R(
          "Typical use",
          "ការប្រើទូទៅ",
          "merge related commits",
          "បញ្ចូល commit ពាក់ព័ន្ធ",
          "patch up a typo or review fix",
          "កែកំហុសវាយ ឬការជួសជុល review",
        ),
      ],
    },
    ex: `${BASE}\necho b > b && git add b && git commit -q -m "add b"\necho bb >> b && git commit -qa --fixup HEAD\nGIT_SEQUENCE_EDITOR=true git rebase -q -i --autosquash --root\ngit log --oneline`,
    exNote: t("The fixup commit is folded into 'add b' automatically.", "commit fixup ត្រូវបានបញ្ចូលក្នុង 'add b' ដោយស្វ័យប្រវត្តិ។"),
  },
  {
    slug: "git-merge-vs-cherry-pick",
    kh: "merge ទល់ cherry-pick",
    name: t("Git merge vs cherry-pick", "Git merge ទល់ cherry-pick"),
    refs: ["git-merge", "git-cherry-pick"],
    sum: t(
      "Merge brings a whole line of history; cherry-pick copies selected commits as new commits.",
      "Merge នាំប្រវត្តិទាំងបន្ទាត់ ចំណែក cherry-pick ចម្លង commit ដែលបានជ្រើសជា commit ថ្មី។",
    ),
    pts: [
      [
        "Cherry-picked commits have new ids; a later merge can show them twice or conflict.",
        "commit ដែល cherry-pick មាន id ថ្មី ហើយ merge ក្រោយអាចបង្ហាញវាពីរដង ឬបង្កជម្លោះ។",
      ],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["merge", "merge"], ["cherry-pick", "cherry-pick"]),
      rows: [
        R("Unit", "ឯកតា", "branch", "branch", "single commits", "commit ម្តងមួយ"),
        R("Links history", "ភ្ជាប់ប្រវត្តិ", "yes", "បាទ/ចាស", "no", "ទេ"),
        R("Typical use", "ការប្រើទូទៅ", "finish a feature", "បញ្ចប់មុខងារ", "backport a fix", "backport ការជួសជុល"),
      ],
    },
    ex: `${BASE}\ngit switch -q -c feat && echo 1 > one && git add one && git commit -q -m "feat 1" && echo 2 > two && git add two && git commit -q -m "feat 2"\ngit switch -q main && git cherry-pick -x feat~1 >/dev/null && ls`,
    exNote: t("Only the first feature commit reaches main.", "មានតែ commit មុខងារទីមួយទេដែលទៅដល់ main។"),
  },
  {
    slug: "git-force-push-vs-force-with-lease",
    kh: "force push ទល់ force-with-lease",
    name: t("Git force push vs force-with-lease", "Git force push ទល់ force-with-lease"),
    refs: ["git-push", "git-rewriting-history"],
    sum: t(
      "`--force` overwrites the remote branch no matter what. `--force-with-lease` refuses if someone pushed since you last fetched.",
      "`--force` សរសេរទាប់ remote branch មិនថាអ្វីក៏ដោយ។ `--force-with-lease` បដិសេធប្រសិនបើមាននរណាម្នាក់ push ចាប់តាំងពីអ្នក fetch ចុងក្រោយ។",
    ),
    pts: [
      [
        "Prefer `--force-with-lease=<branch>:<expected-sha>` for the strictest check.",
        "ពេញចិត្ត `--force-with-lease=<branch>:<expected-sha>` សម្រាប់ការពិនិត្យតឹងបំផុត។",
      ],
      [
        "A background fetch can move the lease forward: fetch explicitly and look before forcing.",
        "fetch ផ្ទៃខាងក្រោយអាចផ្លាស់ lease ទៅមុខ៖ fetch ដោយខ្លួនឯង ហើយមើលមុនបង្ខំ។",
      ],
      ["Never force push to protected shared branches.", "កុំ force push ទៅ branch ចែករំលែកដែលបានការពារ។"],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["--force", "--force"], ["--force-with-lease", "--force-with-lease"]),
      rows: [
        R("Checks the remote", "ពិនិត្យ remote", "no", "ទេ", "yes, against what you last saw", "បាទ/ចាស ធៀបនឹងអ្វីដែលអ្នកឃើញចុងក្រោយ"),
        R("Can erase others' commits", "អាចលុប commit អ្នកដទៃ", "yes", "បាទ/ចាស", "only if you fetched them", "តែពេលអ្នក fetch ពួកវា"),
        R("Recommended", "ណែនាំ", "no", "ទេ", "yes", "បាទ/ចាស"),
      ],
    },
    ex: `git init -q --bare s.git && git init -q -b main a && cd a && git config user.name D && git config user.email d@e.x\necho 1 > f && git add f && git commit -q -m one && git remote add origin ../s.git && git push -q -u origin main\ngit clone -q ../s.git ../b && git -C ../b config user.name E && git -C ../b config user.email e@e.x\necho 2 >> ../b/f && git -C ../b commit -qam "from b" && git -C ../b push -q\ngit commit -q --amend -m "one (amended)"\ngit push --force-with-lease origin main || echo "refused: someone else pushed first"`,
    exNote: t(
      "Clone b pushes first, so the lease check protects its commit from a's amended history.",
      "clone b push មុន ដូច្នេះការពិនិត្យ lease ការពារ commit របស់វាពីប្រវត្តិ amend របស់ a។",
    ),
  },
  {
    slug: "git-https-vs-ssh",
    kh: "HTTPS ទល់ SSH",
    name: t("Git HTTPS vs SSH", "Git HTTPS ទល់ SSH"),
    refs: ["github-ssh", "git-credential", "openssh-ssh-keygen"],
    sum: t(
      "HTTPS works through almost any firewall and uses tokens; SSH uses a key pair and is convenient once set up.",
      "HTTPS ដំណើរការតាមជញ្ជាំងភ្លើងស្ទើរតែទាំងអស់ ហើយប្រើ token ចំណែក SSH ប្រើគូកូនសោ និងងាយស្រួលពេលរៀបចំរួច។",
    ),
    pts: [
      [
        "Passwords are no longer accepted for Git over HTTPS on major hosts: use a token or Git Credential Manager.",
        "ពាក្យសម្ងាត់មិនត្រូវបានទទួលយកសម្រាប់ Git តាម HTTPS លើ host ធំៗទៀតទេ៖ ប្រើ token ឬ Git Credential Manager។",
      ],
      [
        "Never embed a token in a URL: it ends up in `.git/config` and shell history.",
        "កុំបង្កប់ token ក្នុង URL៖ វានឹងនៅក្នុង `.git/config` និងប្រវត្តិ shell។",
      ],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["HTTPS", "HTTPS"], ["SSH", "SSH"]),
      rows: [
        R("URL", "URL", "https://host/owner/repo.git", "https://host/owner/repo.git", "git@host:owner/repo.git", "git@host:owner/repo.git"),
        R(
          "Credentials",
          "Credential",
          "token via a credential helper",
          "token តាម credential helper",
          "private key (use a passphrase)",
          "កូនសោឯកជន (ប្រើ passphrase)",
        ),
        R("Firewalls", "ជញ្ជាំងភ្លើង", "port 443 usually open", "ច្រក 443 ជាធម្មតាបើក", "port 22 sometimes blocked", "ច្រក 22 ពេលខ្លះត្រូវបានរារាំង"),
        R(
          "Switch",
          "ប្តូរ",
          "git remote set-url origin <ssh-url>",
          "git remote set-url origin <ssh-url>",
          "git remote set-url origin <https-url>",
          "git remote set-url origin <https-url>",
        ),
      ],
    },
    ex: `${BASE}\ngit remote add origin https://github.com/owner/repo.git\ngit remote set-url origin git@github.com:owner/repo.git\ngit remote -v | head -1`,
    exNote: t("Switches a remote from HTTPS to SSH (no network is used).", "ប្តូរ remote ពី HTTPS ទៅ SSH (មិនប្រើបណ្តាញ)។"),
  },
  {
    slug: "git-submodule-vs-subtree",
    kh: "submodule ទល់ subtree",
    name: t("Git submodule vs subtree", "Git submodule ទល់ subtree"),
    refs: ["git-submodule", "git-subtree"],
    sum: t(
      "A submodule links to another repository at a commit; a subtree copies that repository's files into yours.",
      "Submodule ភ្ជាប់ទៅ repository មួយទៀតនៅ commit មួយ ចំណែក subtree ចម្លងឯកសាររបស់ repository នោះចូលរបស់អ្នក។",
    ),
    pts: [
      [
        "Submodules keep histories separate but need extra commands for every contributor.",
        "Submodule រក្សាប្រវត្តិដាច់ដោយឡែក ប៉ុន្តែត្រូវការពាក្យបញ្ជាបន្ថែមសម្រាប់អ្នកចូលរួមគ្រប់គ្នា។",
      ],
      ["Subtrees are transparent to contributors but make your history larger.", "Subtree ច្បាស់លាស់សម្រាប់អ្នកចូលរួម ប៉ុន្តែធ្វើឱ្យប្រវត្តិរបស់អ្នកធំជាង។"],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["submodule", "submodule"], ["subtree", "subtree"]),
      rows: [
        R(
          "Stored as",
          "រក្សាទុកជា",
          "pointer to a commit + .gitmodules",
          "ទ្រនិចទៅ commit + .gitmodules",
          "ordinary files and history",
          "ឯកសារ និងប្រវត្តិធម្មតា",
        ),
        R("Clone", "Clone", "needs --recurse-submodules", "ត្រូវការ --recurse-submodules", "plain clone", "clone ធម្មតា"),
        R(
          "Contribute upstream",
          "ចូលរួមទៅ upstream",
          "commit inside the submodule",
          "commit ក្នុង submodule",
          "git subtree push",
          "git subtree push",
        ),
        R(
          "Best for",
          "ល្អបំផុតសម្រាប់",
          "pinned third-party code you rarely edit",
          "កូដភាគីទីបីដែលខ្ទាស់ ដែលអ្នកកម្រកែ",
          "shared code you edit often",
          "កូដរួមដែលអ្នកកែញឹកញាប់",
        ),
      ],
    },
    ex: `git init -q -b main lib && cd lib && git config user.name D && git config user.email d@e.x && echo l > l && git add l && git commit -q -m lib && cd ..\ngit init -q -b main app && cd app && git config user.name D && git config user.email d@e.x && echo a > a && git add a && git commit -q -m app\ngit -c protocol.file.allow=always submodule add -q ../lib sm && git commit -q -m sm\ngit subtree add -q --prefix=st ../lib main --squash\ngit ls-files | head -10`,
    exNote: t("sm is a gitlink to a commit; st holds the actual files.", "sm គឺជា gitlink ទៅ commit ហើយ st មានឯកសារពិត។"),
  },
  {
    slug: "git-monorepo-vs-multi-repository",
    kh: "monorepo ទល់ multi-repo",
    name: t("Monorepo vs multi-repository", "Monorepo ទល់ multi-repository"),
    refs: ["git-sparse-checkout", "git-docs"],
    sum: t(
      "A monorepo keeps many projects in one repository; multi-repo gives each project its own. Neither is universally better.",
      "Monorepo រក្សាគម្រោងច្រើនក្នុង repository មួយ ចំណែក multi-repo ផ្តល់ repository ផ្ទាល់ខ្លួនដល់គម្រោងនីមួយៗ។ គ្មានមួយណាល្អជាងជាសកលទេ។",
    ),
    pts: [
      [
        "Monorepo: atomic cross-project changes and shared tooling, but needs build caching, CODEOWNERS and sparse or partial clones as it grows.",
        "Monorepo៖ ការផ្លាស់ប្តូរឆ្លងគម្រោងជាអាតូម និងឧបករណ៍រួម ប៉ុន្តែត្រូវការ build cache, CODEOWNERS និង sparse ឬ partial clone ពេលវាធំឡើង។",
      ],
      [
        "Multi-repo: clear ownership and independent releases, but cross-repo changes need coordination and versioned dependencies.",
        "Multi-repo៖ ភាពជាម្ចាស់ច្បាស់លាស់ និងការចេញផ្សាយឯករាជ្យ ប៉ុន្តែការផ្លាស់ប្តូរឆ្លង repository ត្រូវការការសម្របសម្រួល និងភាពអាស្រ័យមានជំនាន់។",
      ],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["Monorepo", "Monorepo"], ["Multi-repo", "Multi-repo"]),
      rows: [
        R("Cross-project change", "ការផ្លាស់ប្តូរឆ្លងគម្រោង", "one commit", "commit មួយ", "several pull requests", "pull request ច្រើន"),
        R("Access control", "ការគ្រប់គ្រងការចូលប្រើ", "per path (CODEOWNERS)", "តាមផ្លូវ (CODEOWNERS)", "per repository", "តាម repository"),
        R(
          "CI",
          "CI",
          "needs path filters / affected builds",
          "ត្រូវការ path filter / affected build",
          "simple per repository",
          "សាមញ្ញតាម repository",
        ),
        R("Clone size", "ទំហំ clone", "large (use sparse-checkout)", "ធំ (ប្រើ sparse-checkout)", "small", "តូច"),
      ],
    },
    ex: `${SETUP}\nmkdir -p services/api services/web && echo a > services/api/a && echo w > services/web/w && git add -A && git commit -q -m mono\ngit sparse-checkout init --cone && git sparse-checkout set services/api\nls services`,
    exNote: t(
      "Sparse checkout shows only services/api from a larger repository.",
      "sparse checkout បង្ហាញតែ services/api ពី repository ធំជាង។",
    ),
  },
  {
    slug: "git-flow-vs-trunk-based-development",
    kh: "Git Flow ទល់ trunk-based",
    name: t("Git Flow vs trunk-based development", "Git Flow ទល់ trunk-based development"),
    refs: ["git-workflows", "pro-git"],
    sum: t(
      "Git Flow organises work in long-lived branches for scheduled releases; trunk-based development integrates into one branch continuously.",
      "Git Flow រៀបចំការងារក្នុង branch រស់រានយូរសម្រាប់ការចេញផ្សាយតាមកាលវិភាគ ចំណែក trunk-based development រួមបញ្ចូលក្នុង branch តែមួយជាបន្តបន្ទាប់។",
    ),
    pts: [
      [
        "Choose Git Flow when you ship numbered versions and support several at once.",
        "ជ្រើស Git Flow នៅពេលអ្នកចេញជំនាន់មានលេខ ហើយគាំទ្រច្រើនក្នុងពេលតែមួយ។",
      ],
      [
        "Choose trunk-based when you deploy continuously and have strong automated tests.",
        "ជ្រើស trunk-based នៅពេលអ្នក deploy ជាបន្តបន្ទាប់ ហើយមានតេស្តស្វ័យប្រវត្តិរឹងមាំ។",
      ],
    ],
    tbl: {
      head: H(["Aspect", "ទិដ្ឋភាព"], ["Git Flow", "Git Flow"], ["Trunk-based", "Trunk-based"]),
      rows: [
        R("Long-lived branches", "branch រស់រានយូរ", "main, develop (+ release)", "main, develop (+ release)", "main only", "main តែមួយ"),
        R("Branch lifetime", "អាយុ branch", "days to weeks", "ថ្ងៃទៅសប្តាហ៍", "hours to 2 days", "ម៉ោងទៅ 2 ថ្ងៃ"),
        R(
          "Unfinished work",
          "ការងារមិនទាន់ចប់",
          "kept on feature branches",
          "រក្សាលើ branch feature",
          "hidden by feature flags",
          "លាក់ដោយ feature flag",
        ),
        R("Release", "ចេញផ្សាយ", "release branch + tag", "release branch + tag", "tag on trunk", "tag លើ trunk"),
        R("Merge pain", "ការឈឺចាប់ merge", "higher", "ខ្ពស់ជាង", "lower", "ទាបជាង"),
      ],
    },
    ex: `${SETUP}\necho a > a && git add a && git commit -q -m init && git branch develop\ngit branch -a\ngit for-each-ref --format='%(refname:short)' refs/heads`,
    exNote: t(
      "Git Flow starts with two permanent branches; trunk-based keeps one.",
      "Git Flow ចាប់ផ្តើមជាមួយ branch អចិន្ត្រៃយ៍ពីរ ចំណែក trunk-based រក្សាមួយ។",
    ),
  },
  {
    slug: "git-development-best-practices",
    kh: "ការអនុវត្តល្អបំផុតក្នុងការអភិវឌ្ឍជាមួយ Git",
    name: t("Git development best practices", "ការអនុវត្តល្អបំផុតក្នុងការអភិវឌ្ឍជាមួយ Git"),
    refs: ["git-docs", "pro-git", "conventional-commits"],
    sum: t(
      "Small, focused commits with clear messages, frequent integration and a clean working tree make history useful.",
      "commit តូចៗដែលផ្តោតជាមួយសារច្បាស់លាស់ ការរួមបញ្ចូលញឹកញាប់ និង working tree ស្អាត ធ្វើឱ្យប្រវត្តិមានប្រយោជន៍។",
    ),
    pts: [
      [
        "One logical change per commit; review with `git add -p` and `git diff --staged` before committing.",
        "ការផ្លាស់ប្តូរឡូជីខលមួយក្នុងមួយ commit ពិនិត្យដោយ `git add -p` និង `git diff --staged` មុន commit។",
      ],
      ["Commit early locally; tidy with `git rebase -i` before sharing.", "commit ឆាប់ក្នុងម៉ាស៊ីន សម្អាតដោយ `git rebase -i` មុនចែករំលែក។"],
      ["Never commit generated files, dependencies or secrets: use .gitignore.", "កុំ commit ឯកសារដែលបង្កើត ភាពអាស្រ័យ ឬសម្ងាត់៖ ប្រើ .gitignore។"],
      [
        "Pull with `--ff-only` or `--rebase` to avoid accidental merge commits.",
        "pull ដោយ `--ff-only` ឬ `--rebase` ដើម្បីជៀសវាង merge commit ដោយចៃដន្យ។",
      ],
      ["Run tests before you push.", "រត់តេស្តមុន push។"],
    ],
    ex: `${SETUP}\nprintf 'a\\nb\\n' > f && git add f && git commit -q -m "feat: add f"\nprintf 'a\\nB\\nc\\n' > f\ngit diff\ngit add f && git diff --staged --stat\ngit commit -q -m "fix: change b, add c" && git log --oneline`,
    exNote: t("Inspect the change before staging and committing it.", "ពិនិត្យការផ្លាស់ប្តូរមុនដាក់ចូល staging និង commit។"),
  },
  {
    slug: "git-team-collaboration-best-practices",
    kh: "ការអនុវត្តល្អបំផុតក្នុងការសហការជាក្រុមជាមួយ Git",
    name: t("Git team collaboration best practices", "ការអនុវត្តល្អបំផុតក្នុងការសហការជាក្រុមជាមួយ Git"),
    refs: ["github-pull-requests", "github-codeowners", "github-protected-branches"],
    sum: t(
      "Agree on a branching model, a merge strategy and a review process, and enforce them with branch protection.",
      "ព្រមព្រៀងលើគំរូ branch យុទ្ធសាស្ត្រ merge និងដំណើរការ review ហើយបង្ខំវាដោយការការពារ branch។",
    ),
    pts: [
      [
        "Short-lived branches and small pull requests get reviewed faster and conflict less.",
        "branch អាយុខ្លី និង pull request តូចៗត្រូវបាន review លឿនជាង និងមានជម្លោះតិចជាង។",
      ],
      ["CODEOWNERS routes reviews to the right people automatically.", "CODEOWNERS ដឹកនាំ review ទៅមនុស្សត្រឹមត្រូវដោយស្វ័យប្រវត្តិ។"],
      ["Write the rules down (CONTRIBUTING.md) and keep them short.", "សរសេរច្បាប់ចុះ (CONTRIBUTING.md) ហើយរក្សាវាខ្លី។"],
      [
        "Use `--force-with-lease`, never `--force`, and only on your own branches.",
        "ប្រើ `--force-with-lease` មិនមែន `--force` ទេ ហើយលើតែ branch របស់អ្នក។",
      ],
    ],
    ex: `${SETUP}\nmkdir -p .github && printf '* @team-lead\\n/docs/ @writers\\n' > .github/CODEOWNERS\ngit add -A && git commit -q -m "chore: add CODEOWNERS" && cat .github/CODEOWNERS`,
    exNote: t("A minimal CODEOWNERS file: the last matching rule wins.", "ឯកសារ CODEOWNERS តិចបំផុត៖ ច្បាប់ត្រូវគ្នាចុងក្រោយឈ្នះ។"),
  },
  {
    slug: "git-security-best-practices",
    kh: "ការអនុវត្តល្អបំផុតសុវត្ថិភាព Git",
    name: t("Git security best practices", "ការអនុវត្តល្អបំផុតសុវត្ថិភាព Git"),
    refs: ["github-secret-scanning", "git-secrets", "git-signing", "git-http-ssl"],
    sum: t(
      "Keep credentials out of repositories, authenticate with keys or short-lived tokens, verify certificates and sign what you release.",
      "រក្សា credential ឱ្យនៅក្រៅ repository ផ្ទៀងផ្ទាត់ដោយកូនសោ ឬ token អាយុខ្លី ផ្ទៀងផ្ទាត់វិញ្ញាបនបត្រ និងចុះហត្ថលេខាអ្វីដែលអ្នកចេញផ្សាយ។",
    ),
    pts: [
      [
        "Scan before commit and in CI; a leaked secret must be revoked, not just deleted.",
        "ស្កេនមុន commit និងក្នុង CI សម្ងាត់ដែលលេចធ្លាយត្រូវដកហូត មិនមែនគ្រាន់តែលុបទេ។",
      ],
      [
        "Never disable certificate verification (`http.sslVerify false`): fix the CA bundle instead.",
        "កុំបិទការផ្ទៀងផ្ទាត់វិញ្ញាបនបត្រ (`http.sslVerify false`)៖ កែ CA bundle ជំនួស។",
      ],
      [
        "Review hooks and submodule URLs of repositories you clone before running their scripts.",
        "ពិនិត្យ hook និង URL submodule នៃ repository ដែលអ្នក clone មុនរត់ script របស់វា។",
      ],
      ["Use signed tags for releases and protect the default branch.", "ប្រើ signed tag សម្រាប់ការចេញផ្សាយ ហើយការពារ branch លំនាំដើម។"],
    ],
    ex: `${SETUP}\ngit config --get http.sslVerify || echo "http.sslVerify not set (default: true, good)"\ngit config --get-regexp 'credential' || echo "no credential helper configured here"\ngit config core.hooksPath || echo "no custom hooks path"`,
    exNote: t("Quick read-only audit of three risky settings.", "ការត្រួតពិនិត្យអានតែប៉ុណ្ណោះរហ័សនៃការកំណត់ដែលមានហានិភ័យបី។"),
  },
  {
    slug: "git-production-deployment-best-practices",
    kh: "ការអនុវត្តល្អបំផុតក្នុងការ deploy production ជាមួយ Git",
    name: t("Git production deployment best practices", "ការអនុវត្តល្អបំផុតក្នុងការ deploy production ជាមួយ Git"),
    refs: ["github-actions-security", "argo-cd-docs", "git-docs"],
    sum: t(
      "Deploy immutable, tagged builds from a protected branch, keep rollbacks one command away and never edit production by hand.",
      "deploy build ដែលមាន tag និងមិនផ្លាស់ប្តូរ ពី branch ដែលបានការពារ រក្សាការ rollback ឱ្យនៅក្នុងពាក្យបញ្ជាតែមួយ និងកុំកែ production ដោយដៃ។",
    ),
    pts: [
      ["Deploy a tag or commit id, not a moving branch name.", "deploy tag ឬ commit id មិនមែនឈ្មោះ branch ដែលផ្លាស់ប្តូរទេ។"],
      [
        "Roll back by deploying the previous tag or `git revert`; never move a published tag.",
        "rollback ដោយ deploy tag មុន ឬ `git revert` កុំផ្លាស់ទី tag ដែលបានផ្សព្វផ្សាយ។",
      ],
      ["Give deploy jobs the least privilege and a single concurrent run.", "ផ្តល់ job deploy នូវសិទ្ធិតិចបំផុត និងការរត់ស្របគ្នាតែមួយ។"],
      ["Use a read-only deploy key; pin the server's host key.", "ប្រើ deploy key អានតែប៉ុណ្ណោះ ហើយខ្ទាស់ host key របស់ម៉ាស៊ីនបម្រើ។"],
    ],
    ex: `${SETUP}\necho v1 > app && git add app && git commit -q -m "release 1" && git tag -a v1.0.0 -m 1.0.0\necho v2 > app && git commit -qam "release 2" && git tag -a v1.1.0 -m 1.1.0\ngit describe --tags --exact-match HEAD\ngit show v1.0.0:app   # rollback target`,
    exNote: t(
      "Each release is an immutable tag; rolling back means deploying the previous one.",
      "ការចេញផ្សាយនីមួយៗជា tag ដែលមិនផ្លាស់ប្តូរ ការ rollback មានន័យថា deploy ដែលមុន។",
    ),
  },
];
