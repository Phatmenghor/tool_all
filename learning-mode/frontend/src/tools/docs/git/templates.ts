/* Documentation templates for Git Tools (EN + KH): one shared base plus per-group overrides. `{name}` and `{opts}` are replaced per tool. */
import type { Pair } from "@/tools/client/git/core/spec";

export interface GroupTemplate {
  run: Pair;
  bestPractice: Pair;
  errorProblem: Pair;
  errorCause: Pair;
  errorFix: Pair;
  security: Pair;
  compat: readonly (readonly [name: string, support: Pair])[];
  verifyLabel: Pair;
  verifyCommand: string;
}

const WEB: readonly [string, Pair] = [
  "Modern browsers",
  ["Runs fully in the browser, nothing is uploaded.", "ដំណើរការទាំងស្រុងក្នុងកម្មវិធីរុករក គ្មានអ្វីត្រូវបានផ្ទុកឡើងទេ។"],
];

const PLATFORMS: readonly [string, Pair] = [
  "Linux, macOS and Windows",
  [
    "Generated commands and scripts say which shell they target (bash, PowerShell or cmd) and which Git version a feature needs, and give the older equivalent when it differs.",
    "ពាក្យបញ្ជា និង script ដែលបានបង្កើតប្រាប់ shell ដែលវាគោលដៅ (bash, PowerShell ឬ cmd) និងកំណែ Git ដែលលក្ខណៈពិសេសត្រូវការ ហើយផ្តល់ទម្រង់ចាស់ស្មើគ្នាពេលវាខុសគ្នា។",
  ],
];

export const BASE: GroupTemplate = {
  run: [
    "Press Run: the result is built in your browser from the text you enter. The tool never runs Git, never reads a real repository and never contacts a Git host.",
    "ចុច Run៖ លទ្ធផលត្រូវបានបង្កើតក្នុងកម្មវិធីរុករកពីអត្ថបទដែលអ្នកបញ្ចូល។ ឧបករណ៍មិនដំណើរការ Git មិនអាន repository ពិត និងមិនទាក់ទង Git host ទេ។",
  ],
  bestPractice: [
    "Read the generated command or script before you run it on your own machine, try the read-only preview first, and keep a backup branch or bundle before anything that rewrites history.",
    "អានពាក្យបញ្ជា ឬ script ដែលបានបង្កើតមុនដំណើរការលើម៉ាស៊ីនរបស់អ្នក សាកល្បងការមើលជាមុនដែលអានតែប៉ុណ្ណោះជាមុន និងរក្សា branch ឬ bundle បម្រុងទុកមុនអ្វីដែលសរសេរប្រវត្តិឡើងវិញ។",
  ],
  errorProblem: ["The run stops with an error message.", "ការដំណើរការឈប់ជាមួយសារកំហុស។"],
  errorCause: [
    "The pasted text is not in the format the tool expects (for example not real git log output), a name breaks the git check-ref-format rules, or the input is larger than 100,000 lines or 5 million characters.",
    "អត្ថបទដែលបានបិទភ្ជាប់មិនមែនជាទម្រង់ដែលឧបករណ៍រំពឹង (ឧទាហរណ៍មិនមែនលទ្ធផល git log ពិត) ឈ្មោះបំពានច្បាប់ git check-ref-format ឬធាតុចូលធំជាង ១០០,០០០ បន្ទាត់ ឬ ៥ លានតួអក្សរ។",
  ],
  errorFix: [
    "Read the line named in the message, paste the exact output of the Git command the tool describes, or split the input and run again.",
    "អានបន្ទាត់ដែលបានរៀបរាប់ក្នុងសារ បិទភ្ជាប់លទ្ធផលពិតប្រាកដនៃពាក្យបញ្ជា Git ដែលឧបករណ៍ពណ៌នា ឬបំបែកធាតុចូល រួចដំណើរការម្តងទៀត។",
  ],
  security: [
    "Nothing is executed or uploaded. Remote URLs with embedded credentials are flagged and stripped, tokens and keys are masked, and generated scripts read secrets from the environment or a credential helper, never inline.",
    "គ្មានអ្វីត្រូវបានប្រតិបត្តិ ឬផ្ទុកឡើងទេ។ URL remote ដែលមានព័ត៌មានសម្ងាត់ក្នុងខ្លួនត្រូវបានសម្គាល់ និងដកចេញ ថូខឹន និងកូនសោត្រូវបានបិទបាំង ហើយ script ដែលបានបង្កើតអានអាថ៌កំបាំងពីបរិស្ថាន ឬ credential helper មិនមែននៅក្នុងអត្ថបទទេ។",
  ],
  compat: [WEB, PLATFORMS],
  verifyLabel: ["Compare with Git itself in a throwaway repository", "ប្រៀបធៀបជាមួយ Git ខ្លួនឯងក្នុង repository បណ្តោះអាសន្ន"],
  verifyCommand: "git --version && git help -a | head -n 20",
};

const DESTRUCTIVE: Pair = [
  "Destructive operations (reset --hard, clean, force push, branch and tag delete, history rewrite, gc --prune) start with a warning block that says what is lost and whether the reflog can recover it, then a read-only preview, a backup command, and only then the command. --force is replaced by --force-with-lease.",
  "ប្រតិបត្តិការបំផ្លាញ (reset --hard, clean, force push, លុប branch និង tag, សរសេរប្រវត្តិឡើងវិញ, gc --prune) ចាប់ផ្តើមដោយប្លុកព្រមានដែលប្រាប់អ្វីដែលបាត់ និងថា reflog អាចស្ដារបានឬអត់ បន្ទាប់មកការមើលជាមុនដែលអានតែប៉ុណ្ណោះ ពាក្យបញ្ជាបម្រុងទុក ហើយទើបពាក្យបញ្ជា។ --force ត្រូវបានជំនួសដោយ --force-with-lease។",
];

const SECRETS: Pair = [
  "Diffs, logs, configuration and tokens pasted here stay in this tab and are never kept in history or share links. Detected secrets are reported by rule, file and line with a masked match, never in full.",
  "diff កំណត់ហេតុ ការកំណត់ និងថូខឹនដែលបានបិទភ្ជាប់នៅក្នុងផ្ទាំងនេះ ហើយមិនត្រូវបានរក្សាទុកក្នុងប្រវត្តិ ឬតំណចែករំលែកទេ។ អាថ៌កំបាំងដែលរកឃើញត្រូវបានរាយការណ៍តាមច្បាប់ ឯកសារ និងបន្ទាត់ ជាមួយលទ្ធផលដែលបិទបាំង មិនមែនពេញលេញទេ។",
];

const CI: Pair = [
  "Generated pipelines use least-privilege permissions, pinned versions with a note, concurrency for deploy jobs and never inline secrets (use the platform secret store). No pull_request_target with an untrusted checkout.",
  "pipeline ដែលបានបង្កើតប្រើសិទ្ធិតិចបំផុត កំណែដែលបានចាក់សោជាមួយចំណាំ concurrency សម្រាប់ការងារដាក់ពង្រាយ និងមិនដាក់អាថ៌កំបាំងក្នុងអត្ថបទទេ (ប្រើកន្លែងរក្សាអាថ៌កំបាំងរបស់ platform)។ គ្មាន pull_request_target ជាមួយ checkout ដែលមិនទុកចិត្តទេ។",
];

export const OVERRIDES: Record<string, Partial<GroupTemplate>> = {
  "git-reset-revert-and-recovery": {
    security: DESTRUCTIVE,
    verifyLabel: ["Preview what would change before you run it", "មើលជាមុនអ្វីដែលនឹងផ្លាស់ប្តូរមុនដំណើរការ"],
    verifyCommand: "git status && git log --oneline --decorate -n 10 && git reflog -n 10",
  },
  "git-rebase-and-history-tools": {
    security: DESTRUCTIVE,
    verifyLabel: ["Make a backup branch and compare after the rebase", "បង្កើត branch បម្រុងទុក ហើយប្រៀបធៀបបន្ទាប់ពី rebase"],
    verifyCommand: "git branch backup/before-rebase && git range-diff backup/before-rebase...HEAD",
  },
  "git-cleanup-and-maintenance": {
    security: DESTRUCTIVE,
    verifyLabel: ["Run the dry-run form first", "ដំណើរការទម្រង់ dry-run ជាមុន"],
    verifyCommand: "git clean -nd && git count-objects -vH",
  },
  "git-stash-tools": {
    security: DESTRUCTIVE,
    verifyLabel: ["List the stashes before dropping anything", "រាយ stash មុនលុបអ្វីមួយ"],
    verifyCommand: "git stash list --stat",
  },
  "git-branch-tools": {
    security: DESTRUCTIVE,
    verifyLabel: ["List what is merged before you delete a branch", "រាយអ្វីដែលបាន merge មុនលុប branch"],
    verifyCommand: "git branch --merged && git branch -vv",
  },
  "git-tags-and-release-tools": {
    security: DESTRUCTIVE,
    verifyLabel: ["List tags and check the target commit", "រាយ tag និងពិនិត្យ commit គោលដៅ"],
    verifyCommand: "git tag --list --sort=-v:refname | head && git show --no-patch v1.0.0",
  },
  "git-remote-and-synchronization-tools": {
    security: DESTRUCTIVE,
    verifyLabel: ["Dry-run the push first", "ដំណើរការ push ជា dry-run ជាមុន"],
    verifyCommand: "git push --dry-run origin HEAD && git remote -v",
  },
  "git-command-generators": {
    security: DESTRUCTIVE,
    verifyLabel: ["Read the manual page of the command", "អានទំព័រណែនាំនៃពាក្យបញ្ជា"],
    verifyCommand: "git help status",
  },
  "gitignore-and-file-tracking-tools": {
    verifyLabel: ["Check one path against the rules with Git itself", "ពិនិត្យផ្លូវមួយប្រឆាំងនឹងច្បាប់ដោយ Git ខ្លួនឯង"],
    verifyCommand: "git check-ignore -v path/to/file",
  },
  "git-authentication-and-ssh-tools": {
    security: SECRETS,
    verifyLabel: ["Test the SSH connection without changing anything", "សាកល្បងការតភ្ជាប់ SSH ដោយមិនផ្លាស់ប្តូរអ្វី"],
    verifyCommand: "ssh -T git@github.com",
  },
  "git-security-tools": {
    security: SECRETS,
    verifyLabel: ["Cross-check with a scanner on your own machine", "ពិនិត្យឆ្លងជាមួយឧបករណ៍ស្កេនលើម៉ាស៊ីនរបស់អ្នក"],
    verifyCommand: "gitleaks detect --redact --no-banner",
  },
  "git-configuration-tools": {
    security: SECRETS,
    verifyLabel: ["Show where each setting comes from", "បង្ហាញកន្លែងដែលការកំណត់នីមួយៗមកពី"],
    verifyCommand: "git config --list --show-origin",
  },
  "git-commit-tools": {
    security: SECRETS,
    verifyLabel: ["Check a message against the log format", "ពិនិត្យសារប្រឆាំងនឹងទម្រង់កំណត់ហេតុ"],
    verifyCommand: "git log -n 5 --pretty=format:'%h %s'",
  },
  "git-diff-and-patch-tools": {
    security: SECRETS,
    verifyLabel: ["Check a patch applies without changing files", "ពិនិត្យថា patch អាចអនុវត្តបានដោយមិនផ្លាស់ប្តូរឯកសារ"],
    verifyCommand: "git apply --check change.patch",
  },
  "git-hooks-and-automation": {
    verifyLabel: ["Check the hook script syntax", "ពិនិត្យវាក្យសម្ព័ន្ធ hook script"],
    verifyCommand: "sh -n .git/hooks/pre-commit && shellcheck .git/hooks/pre-commit",
  },
  "git-ci-cd-and-deployment-tools": {
    security: CI,
    verifyLabel: ["Validate the generated YAML", "ផ្ទៀងផ្ទាត់ YAML ដែលបានបង្កើត"],
    verifyCommand: "python3 -c \"import sys,yaml; yaml.safe_load(open('pipeline.yml'))\"",
  },
  "github-tools": {
    security: CI,
    verifyLabel: ["Lint the workflow with actionlint", "ពិនិត្យ workflow ដោយ actionlint"],
    verifyCommand: "actionlint .github/workflows/*.yml",
  },
  "gitlab-tools": {
    security: CI,
    verifyLabel: ["Lint the pipeline with the GitLab CI lint API or glab", "ពិនិត្យ pipeline ដោយ GitLab CI lint API ឬ glab"],
    verifyCommand: "glab ci lint .gitlab-ci.yml",
  },
  "git-lfs-tools": {
    verifyLabel: ["Check what Git LFS tracks", "ពិនិត្យអ្វីដែល Git LFS តាមដាន"],
    verifyCommand: "git lfs track && git lfs ls-files",
  },
  "git-submodule-subtree-and-worktree-tools": {
    security: DESTRUCTIVE,
    verifyLabel: ["Show the submodule and worktree state", "បង្ហាញស្ថានភាព submodule និង worktree"],
    verifyCommand: "git submodule status && git worktree list",
  },
  "git-visualization-and-simulation": {
    run: [
      "Press Run: the simulation runs on an isolated in-memory repository in your browser. It never touches a real repository and nothing is executed.",
      "ចុច Run៖ ការក្លែងធ្វើដំណើរការលើ repository ដាច់ដោយឡែកក្នុងអង្គចងចាំនៅក្នុងកម្មវិធីរុករក។ វាមិនប៉ះ repository ពិត ហើយគ្មានអ្វីត្រូវបានប្រតិបត្តិទេ។",
    ],
    verifyLabel: ["Repeat the steps in a throwaway repository", "ធ្វើជំហានម្តងទៀតក្នុង repository បណ្តោះអាសន្ន"],
    verifyCommand: "git init /tmp/demo && cd /tmp/demo && git commit --allow-empty -m first && git log --graph --oneline --all",
  },
  "git-troubleshooting-tools": {
    security: [
      "The analysis lists the evidence that matched known causes and the safe fix first. It never disables SSL verification as a default; a per-command diagnostic is clearly labelled, shown after the safe fix and never to be committed.",
      "ការវិភាគរាយភស្តុតាងដែលត្រូវនឹងមូលហេតុដែលស្គាល់ និងដំណោះស្រាយសុវត្ថិភាពជាមុន។ វាមិនបិទការផ្ទៀងផ្ទាត់ SSL ជាលំនាំដើមទេ៖ ការវិនិច្ឆ័យក្នុងមួយពាក្យបញ្ជាត្រូវបានដាក់ស្លាកច្បាស់លាស់ បង្ហាញក្រោយដំណោះស្រាយសុវត្ថិភាព ហើយមិនត្រូវ commit ឡើយ។",
    ],
    verifyLabel: ["Trace what Git is doing", "តាមដានអ្វីដែល Git កំពុងធ្វើ"],
    verifyCommand: "GIT_TRACE=1 GIT_CURL_VERBOSE=1 git fetch --dry-run 2>&1 | head -n 40",
  },
  "git-installation-and-platform-tools": {
    verifyLabel: ["Check the installed version", "ពិនិត្យកំណែដែលបានដំឡើង"],
    verifyCommand: "git --version && git config --list --show-origin | head -n 20",
  },
  "git-learning-and-references": {
    run: [
      "Press Run to show the reference in English or Khmer, then copy it or download it.",
      "ចុច Run ដើម្បីបង្ហាញឯកសារយោងជាភាសាអង់គ្លេស ឬខ្មែរ រួចចម្លង ឬទាញយក។",
    ],
    verifyLabel: ["Open the official documentation", "បើកឯកសារផ្លូវការ"],
    verifyCommand: "# read the linked documentation under Links (git-scm.com, Pro Git)",
  },
};

export const templateFor = (group: string): GroupTemplate => ({ ...BASE, ...(OVERRIDES[group] ?? {}) });
