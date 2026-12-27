/* Reference pages, part 3: authentication, versioning, workflows and delivery (agent D). */
import { t, type Page } from "./d-learn-kit";

const SETUP = "git init -q -b main demo && cd demo\ngit config user.name Demo && git config user.email demo@example.com";

export const PAGES_3: Page[] = [
  {
    slug: "git-ssh-authentication-reference",
    kh: "ឯកសារយោងការផ្ទៀងផ្ទាត់ SSH របស់ Git",
    name: t("Git SSH authentication reference", "ឯកសារយោងការផ្ទៀងផ្ទាត់ SSH របស់ Git"),
    refs: ["openssh-ssh-keygen", "openssh-ssh-config", "openssh-ssh-agent", "github-ssh", "gitlab-ssh"],
    sum: t(
      "SSH authentication proves who you are with a key pair: the private key stays on your machine, the public key goes to the Git host.",
      "ការផ្ទៀងផ្ទាត់ SSH បញ្ជាក់អត្តសញ្ញាណរបស់អ្នកដោយគូកូនសោ៖ កូនសោឯកជននៅលើម៉ាស៊ីនរបស់អ្នក កូនសោសាធារណៈទៅ Git host។",
    ),
    pts: [
      [
        'Generate with `ssh-keygen -t ed25519 -C "you@example.com"` and protect it with a passphrase.',
        'បង្កើតដោយ `ssh-keygen -t ed25519 -C "you@example.com"` ហើយការពារដោយ passphrase។',
      ],
      ["Upload only the `.pub` file; never share or paste the private key.", "ផ្ទុកឡើងតែឯកសារ `.pub` កុំចែករំលែក ឬបិទភ្ជាប់កូនសោឯកជន។"],
      ["Test with `ssh -T git@github.com`; debug with `ssh -vT`.", "សាកល្បងដោយ `ssh -T git@github.com` ហើយដោះស្រាយដោយ `ssh -vT`។"],
      ["Verify the host key fingerprint the first time you connect.", "ផ្ទៀងផ្ទាត់ fingerprint របស់ host key នៅពេលភ្ជាប់លើកដំបូង។"],
      [
        "`Permission denied (publickey)` usually means the key is not loaded or not registered.",
        "`Permission denied (publickey)` ជាធម្មតាមានន័យថាកូនសោមិនត្រូវបានផ្ទុក ឬមិនបានចុះឈ្មោះ។",
      ],
    ],
    ex: `d=$(mktemp -d)\nssh-keygen -q -t ed25519 -N '' -C demo -f "$d/id_demo"\nssh-keygen -l -f "$d/id_demo.pub"\ncut -c1-40 "$d/id_demo.pub"\nrm -r "$d"`,
    exNote: t(
      "Creates a throw-away key in a temporary folder, prints its fingerprint and deletes it. For a real key use a passphrase.",
      "បង្កើតកូនសោបណ្តោះអាសន្នក្នុងថតបណ្តោះអាសន្ន បង្ហាញ fingerprint ហើយលុបវា។ សម្រាប់កូនសោពិតត្រូវប្រើ passphrase។",
    ),
    tbl: {
      head: [t("Key type", "ប្រភេទកូនសោ"), t("Status", "ស្ថានភាព"), t("Advice", "ដំបូន្មាន")],
      rows: [
        [t("ed25519", "ed25519"), t("modern, small", "ទំនើប តូច"), t("default choice", "ជម្រើសលំនាំដើម")],
        [t("rsa 3072+", "rsa 3072+"), t("widely supported", "គាំទ្រទូលំទូលាយ"), t("use for old systems", "ប្រើសម្រាប់ប្រព័ន្ធចាស់")],
        [t("dsa", "dsa"), t("obsolete", "ហួសសម័យ"), t("do not use", "កុំប្រើ")],
      ],
    },
  },
  {
    slug: "git-commit-signing-reference",
    kh: "ឯកសារយោងការចុះហត្ថលេខា commit",
    name: t("Git commit signing reference", "ឯកសារយោងការចុះហត្ថលេខា commit"),
    refs: ["git-signing", "gpg-docs", "github-signing"],
    sum: t(
      "Signing a commit or tag proves it came from the holder of a key. Git supports OpenPGP, X.509 and (since 2.34) SSH keys.",
      "ការចុះហត្ថលេខា commit ឬ tag បញ្ជាក់ថាវាមកពីម្ចាស់កូនសោ។ Git គាំទ្រ OpenPGP, X.509 និង (ចាប់ពី 2.34) កូនសោ SSH។",
    ),
    pts: [
      [
        "SSH signing: `gpg.format ssh`, `user.signingkey <public key file>`, `commit.gpgsign true`.",
        "ចុះហត្ថលេខា SSH៖ `gpg.format ssh`, `user.signingkey <ឯកសារកូនសោសាធារណៈ>`, `commit.gpgsign true`។",
      ],
      [
        "Register the same public key on your host as a signing key to get a Verified badge.",
        "ចុះឈ្មោះកូនសោសាធារណៈដូចគ្នានៅលើ host ជាកូនសោចុះហត្ថលេខា ដើម្បីទទួលបាន Verified badge។",
      ],
      [
        "Check locally with `git log --show-signature` (SSH needs `gpg.ssh.allowedSignersFile`).",
        "ពិនិត្យក្នុងម៉ាស៊ីនដោយ `git log --show-signature` (SSH ត្រូវការ `gpg.ssh.allowedSignersFile`)។",
      ],
      ["A signature proves the key, not that the code is safe.", "ហត្ថលេខាបញ្ជាក់កូនសោ មិនមែនថាកូដមានសុវត្ថិភាពទេ។"],
    ],
    ex: `${SETUP}\nd=$(mktemp -d); ssh-keygen -q -t ed25519 -N '' -f "$d/k"\ngit config gpg.format ssh && git config user.signingkey "$d/k.pub"\necho "demo@example.com $(cat $d/k.pub)" > "$d/allowed" && git config gpg.ssh.allowedSignersFile "$d/allowed"\necho a > a && git add a && git commit -q -S -m signed\ngit log --show-signature -1 | head -4\nrm -r "$d"`,
    exNote: t(
      "Signs a commit with a throw-away SSH key and verifies it locally.",
      "ចុះហត្ថលេខា commit ដោយកូនសោ SSH បណ្តោះអាសន្ន ហើយផ្ទៀងផ្ទាត់ក្នុងម៉ាស៊ីន។",
    ),
  },
  {
    slug: "git-conventional-commits-reference",
    kh: "ឯកសារយោង Conventional Commits",
    name: t("Conventional Commits reference", "ឯកសារយោង Conventional Commits"),
    refs: ["conventional-commits", "keep-a-changelog"],
    sum: t(
      "Conventional Commits is a message format, `type(scope): description`, that tools can read to build changelogs and decide version bumps.",
      "Conventional Commits គឺជាទម្រង់សារ `type(scope): description` ដែលឧបករណ៍អាចអានដើម្បីបង្កើត changelog និងសម្រេចការបង្កើនជំនាន់។",
    ),
    pts: [
      [
        "`feat` bumps MINOR, `fix` bumps PATCH, `!` or `BREAKING CHANGE:` bumps MAJOR.",
        "`feat` បង្កើន MINOR, `fix` បង្កើន PATCH, `!` ឬ `BREAKING CHANGE:` បង្កើន MAJOR។",
      ],
      [
        "Other common types: docs, style, refactor, perf, test, build, ci, chore, revert.",
        "ប្រភេទទូទៅផ្សេងទៀត៖ docs, style, refactor, perf, test, build, ci, chore, revert។",
      ],
      ["The scope is optional and names the area, such as `api` or `ui`.", "scope ជាជម្រើស ហើយដាក់ឈ្មោះផ្នែក ដូចជា `api` ឬ `ui`។"],
    ],
    ex: `${SETUP}\necho a > a && git add a && git commit -q -m "feat(api): add listing endpoint"\necho b > b && git add b && git commit -q -m "fix(api)!: rename id to uuid" -m "BREAKING CHANGE: clients must read uuid."\ngit log --format='%s' | grep -E '^(feat|fix)(\\([a-z]+\\))?!?: '`,
    exNote: t(
      "Two conforming commits; the second one is a breaking change (major bump).",
      "commit ដែលត្រឹមត្រូវពីរ ហើយទីពីរជាការផ្លាស់ប្តូរដែលបំបែក (បង្កើន major)។",
    ),
  },
  {
    slug: "semantic-versioning-reference",
    kh: "ឯកសារយោង Semantic Versioning",
    name: t("Semantic Versioning reference", "ឯកសារយោង Semantic Versioning"),
    refs: ["conventional-commits", "keep-a-changelog"],
    sum: t(
      "Semantic Versioning 2.0.0 numbers releases MAJOR.MINOR.PATCH: incompatible change, compatible feature, compatible fix.",
      "Semantic Versioning 2.0.0 ដាក់លេខការចេញផ្សាយជា MAJOR.MINOR.PATCH៖ ការផ្លាស់ប្តូរមិនឆបគ្នា មុខងារឆបគ្នា ការជួសជុលឆបគ្នា។",
    ),
    pts: [
      [
        "Pre-releases: `1.0.0-rc.1` sorts before `1.0.0`; build metadata `+sha` is ignored for precedence.",
        "ការចេញផ្សាយមុន៖ `1.0.0-rc.1` តម្រៀបមុន `1.0.0` ហើយ metadata build `+sha` មិនត្រូវបានគិតក្នុងអាទិភាព។",
      ],
      ["Version 0.y.z means anything may change.", "ជំនាន់ 0.y.z មានន័យថាអ្វីៗអាចផ្លាស់ប្តូរ។"],
      ["Never change a released version: publish a new one.", "កុំផ្លាស់ប្តូរជំនាន់ដែលបានចេញផ្សាយ ចេញជំនាន់ថ្មី។"],
    ],
    ex: `${SETUP}\necho a > a && git add a && git commit -q -m "feat: first"\ngit tag -a v1.0.0 -m "1.0.0"\necho b > b && git add b && git commit -q -m "fix: bug"\ngit tag -a v1.0.1 -m "1.0.1"\ngit tag -l 'v*' --sort=-v:refname`,
    exNote: t(
      "A feature release and a patch release; `--sort=-v:refname` orders by version number.",
      "ការចេញផ្សាយមុខងារ និង patch ហើយ `--sort=-v:refname` តម្រៀបតាមលេខជំនាន់។",
    ),
    tbl: {
      head: [t("Change", "ការផ្លាស់ប្តូរ"), t("Bump", "បង្កើន"), t("Example", "ឧទាហរណ៍")],
      rows: [
        [t("Incompatible API change", "ការផ្លាស់ប្តូរ API មិនឆបគ្នា"), t("MAJOR", "MAJOR"), t("1.4.2 -> 2.0.0", "1.4.2 -> 2.0.0")],
        [t("New compatible feature", "មុខងារថ្មីឆបគ្នា"), t("MINOR", "MINOR"), t("1.4.2 -> 1.5.0", "1.4.2 -> 1.5.0")],
        [t("Compatible bug fix", "ការជួសជុលឆបគ្នា"), t("PATCH", "PATCH"), t("1.4.2 -> 1.4.3", "1.4.2 -> 1.4.3")],
      ],
    },
  },
  {
    slug: "git-flow-reference",
    kh: "ឯកសារយោង Git Flow",
    name: t("Git Flow reference", "ឯកសារយោង Git Flow"),
    refs: ["git-workflows", "pro-git"],
    sum: t(
      "Git Flow uses long-lived `main` and `develop` branches plus feature, release and hotfix branches. It suits scheduled, versioned releases.",
      "Git Flow ប្រើ branch រស់រានយូរ `main` និង `develop` បូកនឹង branch feature, release និង hotfix។ វាសមស្របសម្រាប់ការចេញផ្សាយតាមកាលវិភាគមានជំនាន់។",
    ),
    pts: [
      [
        "feature/* branch from develop and merge back; release/* stabilises; hotfix/* branches from main.",
        "feature/* បំបែកពី develop ហើយ merge ត្រឡប់ release/* ធ្វើឱ្យស្ថិរភាព hotfix/* បំបែកពី main។",
      ],
      ["Releases are tagged on main and merged back to develop.", "ការចេញផ្សាយត្រូវបាន tag លើ main ហើយ merge ត្រឡប់ទៅ develop។"],
      [
        "Heavier than continuous delivery needs; its author notes this for web apps.",
        "ធ្ងន់ជាងអ្វីដែល continuous delivery ត្រូវការ ហើយអ្នកនិពន្ធរបស់វាកត់សម្គាល់ចំណុចនេះសម្រាប់ web app។",
      ],
    ],
    ex: `${SETUP}\necho a > a && git add a && git commit -q -m init && git branch develop\ngit switch -q develop && git switch -q -c feature/login && echo l > login && git add login && git commit -q -m "feat: login"\ngit switch -q develop && git merge -q --no-ff --no-edit feature/login\ngit switch -q -c release/1.0 && git switch -q main && git merge -q --no-ff --no-edit release/1.0 && git tag v1.0.0\ngit log --oneline --graph --all`,
    exNote: t(
      "One feature goes through develop and a release branch to a tagged main.",
      "មុខងារមួយឆ្លងកាត់ develop និង branch release ទៅ main ដែលមាន tag។",
    ),
  },
  {
    slug: "github-flow-reference",
    kh: "ឯកសារយោង GitHub Flow",
    name: t("GitHub Flow reference", "ឯកសារយោង GitHub Flow"),
    refs: ["github-pull-requests", "github-protected-branches", "git-workflows"],
    sum: t(
      "GitHub Flow: `main` is always deployable; work on a short branch, open a pull request, review, merge, deploy.",
      "GitHub Flow៖ `main` អាចដាក់ឱ្យប្រើបានជានិច្ច ធ្វើការលើ branch ខ្លី បើក pull request review merge និង deploy។",
    ),
    pts: [
      ["One long-lived branch only.", "មាន branch រស់រានយូរតែមួយប៉ុណ្ណោះ។"],
      [
        "Branch names describe the work; commits are pushed early so others can see them.",
        "ឈ្មោះ branch ពិពណ៌នាការងារ ហើយ commit ត្រូវបាន push ឆាប់ ដើម្បីឱ្យអ្នកដទៃឃើញ។",
      ],
      ["Protect `main` with required reviews and checks.", "ការពារ `main` ដោយតម្រូវការ review និង check។"],
    ],
    ex: `git init -q --bare s.git && git init -q -b main w && cd w\ngit config user.name D && git config user.email d@e.x\necho a > a && git add a && git commit -q -m init && git remote add origin ../s.git && git push -q -u origin main\ngit switch -q -c fix/typo && echo b >> a && git commit -qam "fix: typo" && git push -q -u origin fix/typo\ngit switch -q main && git merge -q --no-ff --no-edit fix/typo && git push -q origin main\ngit branch -r`,
    exNote: t(
      "Branch, push, merge into main. On a real host the merge happens in the pull request.",
      "branch push merge ចូល main។ នៅលើ host ពិត merge កើតឡើងក្នុង pull request។",
    ),
  },
  {
    slug: "gitlab-flow-reference",
    kh: "ឯកសារយោង GitLab Flow",
    name: t("GitLab Flow reference", "ឯកសារយោង GitLab Flow"),
    refs: ["gitlab-docs", "gitlab-merge-requests", "git-workflows"],
    sum: t(
      "GitLab Flow keeps `main` as the integration branch and adds environment branches (pre-production, production) or release branches.",
      "GitLab Flow រក្សា `main` ជា branch រួមបញ្ចូល ហើយបន្ថែម branch បរិស្ថាន (pre-production, production) ឬ branch ចេញផ្សាយ។",
    ),
    pts: [
      ["Changes flow one way: feature -> main -> staging -> production.", "ការផ្លាស់ប្តូរហូរតែមួយទិស៖ feature -> main -> staging -> production។"],
      ["Merge requests link to issues and run CI before merge.", "Merge request ភ្ជាប់ទៅ issue និងរត់ CI មុន merge។"],
      ["Release branches (`2-3-stable`) receive only cherry-picked fixes.", "Branch ចេញផ្សាយ (`2-3-stable`) ទទួលតែការជួសជុលដែល cherry-pick។"],
    ],
    ex: `${SETUP}\necho a > a && git add a && git commit -q -m init\ngit branch staging && git branch production\ngit switch -q -c feature/x && echo x > x && git add x && git commit -q -m "feat: x"\ngit switch -q main && git merge -q --no-ff --no-edit feature/x\ngit switch -q staging && git merge -q --ff-only main\ngit switch -q production && git merge -q --ff-only staging\ngit branch -v`,
    exNote: t(
      "A change reaches production only by fast-forwarding through staging.",
      "ការផ្លាស់ប្តូរទៅដល់ production ដោយ fast-forward តាម staging ប៉ុណ្ណោះ។",
    ),
  },
  {
    slug: "trunk-based-development-reference",
    kh: "ឯកសារយោង Trunk-Based Development",
    name: t("Trunk-based development reference", "ឯកសារយោង Trunk-Based Development"),
    refs: ["git-workflows", "pro-git"],
    sum: t(
      "Everyone integrates into one trunk (`main`) at least daily, using very short branches and feature flags for unfinished work.",
      "មនុស្សគ្រប់គ្នារួមបញ្ចូលទៅ trunk តែមួយ (`main`) យ៉ាងហោចណាស់រាល់ថ្ងៃ ដោយប្រើ branch ខ្លីខ្លាំង និង feature flag សម្រាប់ការងារមិនទាន់ចប់។",
    ),
    pts: [
      ["Needs fast automated tests and small changes.", "ត្រូវការតេស្តស្វ័យប្រវត្តិលឿន និងការផ្លាស់ប្តូរតូចៗ។"],
      ["Release from trunk or from short-lived release branches.", "ចេញផ្សាយពី trunk ឬពី branch ចេញផ្សាយអាយុខ្លី។"],
      ["Merge conflicts shrink because branches live hours, not weeks.", "ជម្លោះ merge ថយចុះព្រោះ branch រស់រានម៉ោង មិនមែនសប្តាហ៍។"],
    ],
    ex: `${SETUP}\necho a > a && git add a && git commit -q -m init\nfor i in 1 2 3; do git switch -q -c t$i; echo $i > f$i; git add f$i; git commit -q -m "feat: part $i (flag off)"; git switch -q main; git merge -q --ff-only t$i; git branch -q -d t$i; done\ngit log --oneline`,
    exNote: t(
      "Three tiny branches live for seconds and fast-forward into main; the history stays linear.",
      "branch តូចៗបីរស់រានប៉ុន្មានវិនាទី ហើយ fast-forward ចូល main ប្រវត្តិនៅត្រង់។",
    ),
  },
  {
    slug: "github-actions-reference",
    kh: "ឯកសារយោង GitHub Actions",
    name: t("GitHub Actions reference", "ឯកសារយោង GitHub Actions"),
    refs: ["github-actions", "github-actions-workflow-syntax", "github-actions-security"],
    sum: t(
      "GitHub Actions runs workflows defined in `.github/workflows/*.yml` on events such as push and pull_request.",
      "GitHub Actions រត់ workflow ដែលកំណត់ក្នុង `.github/workflows/*.yml` លើព្រឹត្តិការណ៍ដូចជា push និង pull_request។",
    ),
    pts: [
      [
        "Set `permissions:` to the least needed; the default token can be broader than you want.",
        "កំណត់ `permissions:` តិចបំផុតដែលត្រូវការ token លំនាំដើមអាចទូលំទូលាយជាងអ្វីដែលអ្នកចង់បាន។",
      ],
      ["Pin third-party actions to a commit SHA for supply-chain safety.", "ខ្ទាស់ action ភាគីទីបីទៅ commit SHA ដើម្បីសុវត្ថិភាពខ្សែសង្វាក់ផ្គត់ផ្គង់។"],
      [
        "Store credentials in secrets; avoid `pull_request_target` with untrusted code.",
        "រក្សាទុក credential ក្នុង secrets ជៀសវាង `pull_request_target` ជាមួយកូដមិនទុកចិត្ត។",
      ],
      ["Use `concurrency:` to stop duplicate deploys.", "ប្រើ `concurrency:` ដើម្បីបញ្ឈប់ការ deploy ស្ទួន។"],
    ],
    ex: `mkdir -p w/.github/workflows && cd w\ncat > .github/workflows/ci.yml <<'EOF'\nname: ci\non: { push: { branches: [main] }, pull_request: {} }\npermissions: { contents: read }\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: echo "tests here"\nEOF\ngrep -c uses .github/workflows/ci.yml`,
    exNote: t(
      "A minimal workflow with read-only permissions (validate YAML with the YAML tools).",
      "workflow តិចបំផុតដែលមានសិទ្ធិអានតែប៉ុណ្ណោះ (ផ្ទៀងផ្ទាត់ YAML ដោយឧបករណ៍ YAML)។",
    ),
  },
  {
    slug: "gitlab-ci-cd-reference",
    kh: "ឯកសារយោង GitLab CI/CD",
    name: t("GitLab CI/CD reference", "ឯកសារយោង GitLab CI/CD"),
    refs: ["gitlab-ci", "gitlab-ci-yaml", "gitlab-container-registry"],
    sum: t(
      "GitLab CI/CD reads `.gitlab-ci.yml`: stages run in order, jobs inside a stage run in parallel.",
      "GitLab CI/CD អាន `.gitlab-ci.yml`៖ stage រត់តាមលំដាប់ job ក្នុង stage តែមួយរត់ស្របគ្នា។",
    ),
    pts: [
      ["`needs:` lets a job start before its whole stage finishes.", "`needs:` អនុញ្ញាតឱ្យ job ចាប់ផ្តើមមុន stage ទាំងមូលបញ្ចប់។"],
      ["`rules:` replaces `only/except` to decide when a job runs.", "`rules:` ជំនួស `only/except` ដើម្បីសម្រេចថាពេលណា job រត់។"],
      [
        "Masked and protected variables keep secrets out of logs and unprotected branches.",
        "អថេរ masked និង protected រក្សាសម្ងាត់ឱ្យឆ្ងាយពី log និង branch ដែលមិនបានការពារ។",
      ],
      ["Validate with the CI Lint tool before pushing.", "ផ្ទៀងផ្ទាត់ដោយឧបករណ៍ CI Lint មុន push។"],
    ],
    ex: `cat > .gitlab-ci.yml <<'EOF'\nstages: [test, deploy]\ntest:\n  stage: test\n  script: [echo "run tests"]\ndeploy:\n  stage: deploy\n  script: [echo "deploy"]\n  rules:\n    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH\nEOF\ngrep -n stage .gitlab-ci.yml`,
    exNote: t("Test on every pipeline; deploy only on the default branch.", "តេស្តក្នុងគ្រប់ pipeline deploy តែលើ branch លំនាំដើម។"),
  },
  {
    slug: "jenkins-pipeline-reference",
    kh: "ឯកសារយោង Jenkins Pipeline",
    name: t("Jenkins Pipeline reference", "ឯកសារយោង Jenkins Pipeline"),
    refs: ["jenkins-docs", "git-docs"],
    sum: t(
      "A Jenkinsfile describes a pipeline in Groovy: declarative syntax has `pipeline { agent, stages, steps, post }`.",
      "Jenkinsfile ពិពណ៌នា pipeline ជា Groovy៖ វាក្យសម្ព័ន្ធ declarative មាន `pipeline { agent, stages, steps, post }`។",
    ),
    pts: [
      ["Keep the Jenkinsfile in the repository (pipeline as code).", "រក្សា Jenkinsfile ក្នុង repository (pipeline as code)។"],
      [
        "Use `withCredentials` and single-quoted `sh` so secrets are not interpolated into the command line.",
        "ប្រើ `withCredentials` និង `sh` ដែលមានសញ្ញាបន្ទោលតែមួយ ដើម្បីកុំឱ្យសម្ងាត់ត្រូវបានបញ្ចូលក្នុងបន្ទាត់ពាក្យបញ្ជា។",
      ],
      ["Multibranch pipelines create a job per branch and pull request.", "Multibranch pipeline បង្កើត job មួយក្នុងមួយ branch និង pull request។"],
    ],
    ex: `cat > Jenkinsfile <<'EOF'\npipeline {\n  agent any\n  stages {\n    stage('Test') { steps { sh 'echo run tests' } }\n  }\n  post { always { echo 'done' } }\n}\nEOF\ngrep -c stage Jenkinsfile`,
    exNote: t("A minimal declarative pipeline with one stage.", "pipeline declarative តិចបំផុតមាន stage មួយ។"),
  },
  {
    slug: "gitops-reference",
    kh: "ឯកសារយោង GitOps",
    name: t("GitOps reference", "ឯកសារយោង GitOps"),
    refs: ["argo-cd-docs", "flux-docs", "git-docs"],
    sum: t(
      "GitOps keeps the desired state of infrastructure in Git; an agent such as Argo CD or Flux continuously makes the cluster match it.",
      "GitOps រក្សាស្ថានភាពដែលចង់បាននៃហេដ្ឋារចនាសម្ព័ន្ធក្នុង Git ហើយភ្នាក់ងារដូចជា Argo CD ឬ Flux ធ្វើឱ្យ cluster ត្រូវនឹងវាជាបន្តបន្ទាប់។",
    ),
    pts: [
      [
        "Changes are pull requests: reviewed, auditable, revertible with `git revert`.",
        "ការផ្លាស់ប្តូរគឺ pull request៖ ត្រូវបាន review អាចសវនកម្ម និងអាចដកថយដោយ `git revert`។",
      ],
      ["The cluster pulls from Git; CI does not need cluster credentials.", "Cluster ទាញពី Git ហើយ CI មិនត្រូវការ credential របស់ cluster ទេ។"],
      ["Keep secrets out of Git (sealed secrets, external secret stores).", "រក្សាសម្ងាត់ឱ្យឆ្ងាយពី Git (sealed secrets, ឃ្លាំងសម្ងាត់ខាងក្រៅ)។"],
    ],
    ex: `mkdir -p cfg/apps/web && cd cfg\ncat > apps/web/deployment.yaml <<'EOF'\napiVersion: apps/v1\nkind: Deployment\nmetadata: { name: web }\nspec:\n  replicas: 2\n  selector: { matchLabels: { app: web } }\n  template:\n    metadata: { labels: { app: web } }\n    spec: { containers: [{ name: web, image: "registry.example.com/web:1.4.2" }] }\nEOF\ngrep image apps/web/deployment.yaml`,
    exNote: t(
      "The desired state is a file; changing the image tag in a pull request is the deployment.",
      "ស្ថានភាពដែលចង់បានគឺជាឯកសារ ការផ្លាស់ប្តូរ image tag ក្នុង pull request គឺជាការ deploy។",
    ),
  },
  {
    slug: "git-repository-security-reference",
    kh: "ឯកសារយោងសុវត្ថិភាព repository Git",
    name: t("Git repository security reference", "ឯកសារយោងសុវត្ថិភាព repository Git"),
    refs: ["github-secret-scanning", "git-secrets", "github-protected-branches", "git-signing"],
    sum: t(
      "Protect a repository by keeping secrets out, controlling who can change protected branches and verifying what you build.",
      "ការពារ repository ដោយរក្សាសម្ងាត់ឱ្យនៅក្រៅ គ្រប់គ្រងអ្នកដែលអាចផ្លាស់ប្តូរ branch ដែលបានការពារ និងផ្ទៀងផ្ទាត់អ្វីដែលអ្នក build។",
    ),
    pts: [
      [
        "A secret that was ever committed is compromised: revoke and rotate it first, then clean history.",
        "សម្ងាត់ដែលធ្លាប់ត្រូវបាន commit ត្រូវបានលេចធ្លាយ៖ ដកហូត និងប្តូរវាមុន រួចសម្អាតប្រវត្តិ។",
      ],
      [
        "Enable secret scanning and push protection; add a pre-commit scanner.",
        "បើក secret scanning និង push protection បន្ថែមកម្មវិធីស្កេន pre-commit។",
      ],
      [
        "Protect the default branch: reviews, status checks, no force pushes.",
        "ការពារ branch លំនាំដើម៖ review, status check, គ្មាន force push។",
      ],
      ["Use SSH or credential helpers; never put tokens in remote URLs.", "ប្រើ SSH ឬ credential helper កុំដាក់ token ក្នុង URL remote។"],
      ["Keep `safe.directory` narrow; do not set it to `*` on shared machines.", "រក្សា `safe.directory` តូច កុំកំណត់វាជា `*` លើម៉ាស៊ីនចែករំលែក។"],
    ],
    ex: `${SETUP}\nprintf 'API_KEY=%s\\n' "$(echo demo_not_a_real_key)" > .env\nprintf '.env\\n' > .gitignore\ngit add -A && git status -s\ngit ls-files | grep -c '^.env$' || echo ".env is not tracked"`,
    exNote: t(
      "The .gitignore keeps the secret file out of the commit (the value here is fake).",
      ".gitignore រក្សាឯកសារសម្ងាត់ឱ្យនៅក្រៅ commit (តម្លៃនៅទីនេះជាតម្លៃក្លែង)។",
    ),
  },
  {
    slug: "git-repository-maintenance-reference",
    kh: "ឯកសារយោងការថែទាំ repository Git",
    name: t("Git repository maintenance reference", "ឯកសារយោងការថែទាំ repository Git"),
    refs: ["git-maintenance", "git-gc", "git-fsck", "git-count-objects"],
    sum: t(
      "Git keeps itself tidy with `git gc --auto`; `git maintenance` (2.31+) schedules finer background tasks.",
      "Git រក្សាខ្លួនឱ្យស្អាតដោយ `git gc --auto` ហើយ `git maintenance` (2.31+) កំណត់កាលវិភាគកិច្ចការផ្ទៃខាងក្រោយលម្អិតជាង។",
    ),
    pts: [
      [
        "`git count-objects -vH` shows size and loose objects; `git fsck` checks integrity.",
        "`git count-objects -vH` បង្ហាញទំហំ និងវត្ថុរលុង ហើយ `git fsck` ពិនិត្យភាពសុចរិត។",
      ],
      ["`git gc --prune=now` deletes unreachable objects at once: back up first.", "`git gc --prune=now` លុបវត្ថុដែលចូលមិនដល់ភ្លាមៗ៖ បម្រុងទុកមុន។"],
      [
        "`git fetch --prune` removes remote-tracking branches deleted on the server.",
        "`git fetch --prune` លុប remote-tracking branch ដែលត្រូវបានលុបនៅម៉ាស៊ីនបម្រើ។",
      ],
    ],
    ex: `${SETUP}\nfor i in 1 2 3; do echo $i > f; git add f; git commit -q -m c$i; done\ngit count-objects -vH\ngit gc -q\ngit count-objects -vH\ngit fsck --full && echo ok`,
    exNote: t("Packs loose objects and verifies the repository.", "ខ្ចប់វត្ថុរលុង ហើយផ្ទៀងផ្ទាត់ repository។"),
  },
  {
    slug: "git-recovery-reference",
    kh: "ឯកសារយោងការស្តារឡើងវិញក្នុង Git",
    name: t("Git recovery reference", "ឯកសារយោងការស្តារឡើងវិញក្នុង Git"),
    refs: ["git-reflog", "git-fsck", "git-reset-demystified"],
    sum: t(
      "Committed work is very hard to lose in Git: reflog, fsck and ORIG_HEAD usually find it. Uncommitted edits are not recoverable.",
      "ការងារដែល commit រួចពិបាកបាត់ណាស់ក្នុង Git៖ reflog, fsck និង ORIG_HEAD ជាធម្មតារកវាឃើញ។ ការកែដែលមិនទាន់ commit មិនអាចស្តារវិញបានទេ។",
    ),
    pts: [
      [
        "Wrong reset or rebase: `git reflog`, then `git reset --hard <hash>` or `git branch rescue <hash>`.",
        "reset ឬ rebase ខុស៖ `git reflog` ហើយ `git reset --hard <hash>` ឬ `git branch rescue <hash>`។",
      ],
      ["Deleted branch: find its tip in the reflog and re-create the branch.", "branch ដែលលុប៖ រកចុងរបស់វាក្នុង reflog ហើយបង្កើត branch ឡើងវិញ។"],
      [
        "Dropped stash: `git fsck --unreachable | grep commit` can still find it for a while.",
        "stash ដែលទម្លាក់៖ `git fsck --unreachable | grep commit` នៅតែអាចរកវាឃើញមួយរយៈ។",
      ],
      [
        "Before any risky command, make a backup: `git branch backup` costs nothing.",
        "មុនពាក្យបញ្ជាគ្រោះថ្នាក់ណាមួយ ធ្វើការបម្រុងទុក៖ `git branch backup` មិនចំណាយអ្វីទេ។",
      ],
    ],
    ex: `${SETUP}\nfor i in 1 2 3; do echo $i > f; git add f; git commit -q -m c$i; done\ngit switch -q -c risky && git switch -q main && git branch -D risky -q\nsha=$(git reflog | grep -m1 'checkout: moving from risky' | cut -d' ' -f1)\ngit branch risky "$sha" && git branch`,
    exNote: t("Deletes a branch with -D, then re-creates it from the reflog.", "លុប branch ដោយ -D រួចបង្កើតវាឡើងវិញពី reflog។"),
  },
];
