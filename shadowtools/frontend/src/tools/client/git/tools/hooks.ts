/* Git Hooks and Automation (agent C), part 1: the twelve hook script generators, the generic generator, validator and analyzer. Scripts are text only. */
import { HOOK_NAMES, hookInfo, hookScript, runOrFail, safeRegex } from "../core/c-hooks";
import { Opts, bo, hookCommand, inp, invalid, nu, out, refName, se, tool, tx, type GitOption, type GitTool } from "../core/c-kit";
import { hooksMoreTools } from "./hooks-more";
import { hooksCheckTools, analyzeHook } from "./hooks-check";

const REFS = ["githooks", "git-docs", "posix-sh"];
const REL = [
  "git-hook-generator",
  "git-hook-validator",
  "git-hook-installation-script-generator",
  "git-hook-permission-configuration-generator",
];

const branches = (v: string, name: string): string[] => {
  const l = v.split(",").map((s) => refName(s.trim(), name));
  if (l.length === 0 || l.length > 20) invalid(`${name}: give 1 to 20 branch names`);
  return l;
};
const ZERO = ["is_zero() {", '  case "$1" in', "    *[!0]*) return 1 ;;", "    *) return 0 ;;", "  esac", "}"];

interface Body {
  shell?: "sh" | "bash";
  purpose: string;
  body: string[];
}
type Make = (o: Opts) => Body;
const HOOK_TYPES: Record<
  string,
  {
    opts: GitOption[];
    make: Make;
    samples: [Record<string, string | number | boolean>, Record<string, string | number | boolean>];
    kh: string;
    subj: [string, string];
  }
> = {
  "pre-commit": {
    kh: "កម្មវិធីបង្កើត hook pre-commit របស់ Git",
    subj: [
      "a pre-commit hook that checks whitespace and conflict markers and runs one command",
      "hook pre-commit ដែលពិនិត្យចន្លោះទទេ និងសញ្ញា conflict ហើយរត់ពាក្យបញ្ជាមួយ",
    ],
    opts: [
      tx(
        "command",
        "npm run lint",
        "One simple command to run (use && to chain). Destructive commands are refused.",
        "ពាក្យបញ្ជាសាមញ្ញមួយដើម្បីរត់ (ប្រើ && ដើម្បីតភ្ជាប់)។ ពាក្យបញ្ជាបំផ្លាញត្រូវបានបដិសេធ។",
      ),
      bo(
        "check",
        true,
        "Run git diff --cached --check (whitespace errors and conflict markers).",
        "រត់ git diff --cached --check (កំហុសចន្លោះទទេ និងសញ្ញា conflict)។",
      ),
    ],
    make: (o) => ({
      purpose: "checks the staged changes before a commit is created",
      body: [
        ...(o.bool("check", true)
          ? [
              "git diff --cached --check || {",
              '  echo "Whitespace errors or conflict markers in the staged changes (see above)." >&2',
              "  exit 1",
              "}",
            ]
          : []),
        ...runOrFail(o.str("command", "npm run lint") ?? "", "pre-commit check"),
      ],
    }),
    samples: [{}, { command: "make lint && make test", check: false }],
  },
  "prepare-commit-msg": {
    kh: "កម្មវិធីបង្កើត hook prepare-commit-msg របស់ Git",
    subj: [
      "a prepare-commit-msg hook that adds the ticket key found in the branch name to the message",
      "hook prepare-commit-msg ដែលបន្ថែមលេខ ticket ដែលរកឃើញក្នុងឈ្មោះ branch ទៅក្នុងសារ",
    ],
    opts: [tx("pattern", "[A-Z][A-Z0-9]+-[0-9]+", "Extended regular expression of the ticket key.", "កន្សោមធម្មតាបន្ថែមនៃលេខ ticket។")],
    make: (o) => ({
      purpose: "prefixes the commit message with the ticket key of the branch",
      body: [
        "msg_file=$1",
        "source=${2:-}",
        'case "$source" in',
        "  merge | squash | commit) exit 0 ;;",
        "esac",
        "branch=$(git symbolic-ref --short -q HEAD || true)",
        `ticket=$(printf '%s\\n' "$branch" | grep -oE '${safeRegex(o.str("pattern", "[A-Z][A-Z0-9]+-[0-9]+") ?? "", "pattern")}' | head -n 1 || true)`,
        '[ -n "$ticket" ] || exit 0',
        'if head -n 1 "$msg_file" | grep -qF "$ticket"; then',
        "  exit 0",
        "fi",
        "tmp=$(mktemp)",
        '{ printf \'[%s] \' "$ticket"; cat "$msg_file"; } > "$tmp"',
        'mv "$tmp" "$msg_file"',
      ],
    }),
    samples: [{}, { pattern: "(ISSUE|BUG)-[0-9]+" }],
  },
  "commit-msg": {
    kh: "កម្មវិធីបង្កើត hook commit-msg របស់ Git",
    subj: [
      "a commit-msg hook that validates the subject line (Conventional Commits or length only)",
      "hook commit-msg ដែលផ្ទៀងផ្ទាត់បន្ទាត់ប្រធានបទ (Conventional Commits ឬប្រវែងតែប៉ុណ្ណោះ)",
    ],
    opts: [
      se(
        "style",
        ["conventional", "length"],
        "conventional",
        "Conventional Commits check, or only the length check.",
        "ពិនិត្យ Conventional Commits ឬពិនិត្យតែប្រវែង។",
      ),
      nu("max", 72, 20, 200, "Maximum length of the subject line.", "ប្រវែងអតិបរមានៃបន្ទាត់ប្រធានបទ។"),
    ],
    make: (o) => {
      const max = o.int("max", 72, 20, 200);
      const conv = o.choice("style", ["conventional", "length"] as const, "conventional") === "conventional";
      return {
        purpose: "validates the commit message",
        body: [
          "msg_file=$1",
          'subject=$(head -n 1 "$msg_file")',
          'case "$subject" in',
          '  "Merge "* | "Revert "* | "fixup! "* | "squash! "*) exit 0 ;;',
          "esac",
          ...(conv
            ? [
                "if ! printf '%s\\n' \"$subject\" | grep -Eq '^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\\([a-z0-9._/-]+\\))?!?: .+'; then",
                '  echo "Commit subject must look like: type(scope): description  (types: feat fix docs style refactor perf test build ci chore revert)" >&2',
                "  exit 1",
                "fi",
              ]
            : []),
          `if [ "\${#subject}" -gt ${max} ]; then`,
          `  echo "Commit subject is longer than ${max} characters (\${#subject})." >&2`,
          "  exit 1",
          "fi",
        ],
      };
    },
    samples: [{}, { style: "length", max: 50 }],
  },
  "post-commit": {
    kh: "កម្មវិធីបង្កើត hook post-commit របស់ Git",
    subj: [
      "a post-commit hook that prints a summary and how many commits are not pushed yet",
      "hook post-commit ដែលបង្ហាញសេចក្តីសង្ខេប និងចំនួន commit ដែលមិនទាន់ push",
    ],
    opts: [bo("unpushed", true, "Show how many commits are ahead of the upstream branch.", "បង្ហាញចំនួន commit ដែលនៅមុខ upstream។")],
    make: (o) => ({
      purpose: "prints a short summary after each commit",
      body: [
        "git log -1 --format='Committed %h: %s' --shortstat",
        ...(o.bool("unpushed", true)
          ? [
              "ahead=$(git rev-list --count '@{u}..HEAD' 2>/dev/null || true)",
              'if [ -n "$ahead" ] && [ "$ahead" -gt 0 ]; then',
              '  echo "$ahead commit(s) not pushed yet."',
              "fi",
            ]
          : []),
        "exit 0",
      ],
    }),
    samples: [{}, { unpushed: false }],
  },
  "pre-push": {
    kh: "កម្មវិធីបង្កើត hook pre-push របស់ Git",
    subj: [
      "a pre-push hook that blocks pushes to protected branches, branch deletion and WIP commits",
      "hook pre-push ដែលរារាំងការ push ទៅ branch ដែលបានការពារ ការលុប branch និង commit WIP",
    ],
    opts: [
      tx(
        "protected",
        "main, master",
        "Branches that must not be pushed to directly (comma separated).",
        "branch ដែលមិនត្រូវ push ដោយផ្ទាល់ (បំបែកដោយក្បៀស)។",
      ),
      bo(
        "wip",
        true,
        "Refuse commits whose subject starts with wip, fixup! or squash!.",
        "បដិសេធ commit ដែលប្រធានបទចាប់ផ្តើមដោយ wip, fixup! ឬ squash!។",
      ),
    ],
    make: (o) => {
      const b = branches(o.str("protected", "main, master") ?? "", "protected").join("|");
      return {
        purpose: "checks what is about to be pushed",
        body: [
          "remote=$1",
          ...ZERO,
          `protected='^refs/heads/(${b})$'`,
          "while read -r local_ref local_oid remote_ref remote_oid; do",
          '  if printf \'%s\\n\' "$remote_ref" | grep -Eq "$protected"; then',
          '    echo "Direct push to $remote_ref is blocked: open a pull request instead." >&2',
          "    exit 1",
          "  fi",
          '  if is_zero "$local_oid"; then',
          '    echo "Deleting $remote_ref from the command line is blocked." >&2',
          "    exit 1",
          "  fi",
          ...(o.bool("wip", true)
            ? [
                '  if is_zero "$remote_oid"; then',
                '    range="$local_oid --not --remotes=$remote"',
                "  else",
                '    range="$remote_oid..$local_oid"',
                "  fi",
                "  # shellcheck disable=SC2086",
                "  if git log --format=%s $range | grep -Eiq '^(wip|fixup!|squash!)'; then",
                '    echo "Refusing to push WIP, fixup! or squash! commits to $remote_ref." >&2',
                "    exit 1",
                "  fi",
              ]
            : []),
          "done",
          "exit 0",
        ],
      };
    },
    samples: [{}, { protected: "main, release/1.0", wip: false }],
  },
  "pre-rebase": {
    kh: "កម្មវិធីបង្កើត hook pre-rebase របស់ Git",
    subj: [
      "a pre-rebase hook that refuses to rebase protected or already published branches",
      "hook pre-rebase ដែលបដិសេធការ rebase branch ដែលបានការពារ ឬបានផ្សព្វផ្សាយរួច",
    ],
    opts: [
      tx("protected", "main, master", "Branches that must never be rebased.", "branch ដែលមិនត្រូវ rebase ជាដាច់ខាត។"),
      bo("published", true, "Also refuse a branch that already exists on a remote.", "បដិសេធ branch ដែលមាននៅលើ remote រួចផង។"),
    ],
    make: (o) => {
      const b = branches(o.str("protected", "main, master") ?? "", "protected").join("|");
      return {
        purpose: "protects shared history from being rewritten",
        body: [
          "upstream=$1",
          "branch=${2:-$(git symbolic-ref --short -q HEAD || true)}",
          'case "$branch" in',
          `  ${b}) echo "Rebasing $branch is not allowed." >&2; exit 1 ;;`,
          "esac",
          ...(o.bool("published", true)
            ? [
                'if [ -n "$branch" ] && git for-each-ref --format=\'%(refname)\' --contains "$branch" refs/remotes | grep -q .; then',
                '  echo "Branch $branch is on a remote. Rebasing rewrites published history: use merge, or agree it with your team first." >&2',
                "  exit 1",
                "fi",
              ]
            : []),
          ': "$upstream"',
          "exit 0",
        ],
      };
    },
    samples: [{}, { protected: "main, develop", published: false }],
  },
  "post-checkout": {
    kh: "កម្មវិធីបង្កើត hook post-checkout របស់ Git",
    subj: [
      "a post-checkout hook that reminds you to reinstall dependencies when a lock file changed",
      "hook post-checkout ដែលរំលឹកឱ្យដំឡើង dependency ឡើងវិញនៅពេលឯកសារ lock ផ្លាស់ប្តូរ",
    ],
    opts: [
      tx("files", "package-lock.json, pnpm-lock.yaml, yarn.lock", "Comma-separated files to watch.", "ឯកសារដែលត្រូវតាមដាន បំបែកដោយក្បៀស។"),
      tx("hint", "npm install", "Command you should run (shown, not executed).", "ពាក្យបញ្ជាដែលអ្នកគួររត់ (បង្ហាញ មិនរត់ទេ)។"),
    ],
    make: (o) => {
      const files = (o.str("files", "") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (!files.length || files.length > 20) invalid("give 1 to 20 files to watch");
      for (const f of files) if (!/^[A-Za-z0-9_./-]+$/.test(f) || f.startsWith("-")) invalid(`file "${f.slice(0, 30)}" is not allowed`);
      const hint = hookCommand(o.str("hint", "npm install") ?? "", "hint");
      return {
        purpose: "reminds you when dependency files changed",
        body: [
          "prev=$1",
          "new=$2",
          "flag=$3",
          '[ "$flag" = "1" ] || exit 0',
          '[ "$prev" != "$new" ] || exit 0',
          `if git diff --name-only "$prev" "$new" -- ${files.map((f) => `'${f}'`).join(" ")} 2>/dev/null | grep -q .; then`,
          `  echo "Dependency files changed. Run: ${hint}"`,
          "fi",
          "exit 0",
        ],
      };
    },
    samples: [{}, { files: "Gemfile.lock, poetry.lock", hint: "bundle install" }],
  },
  "post-merge": {
    kh: "កម្មវិធីបង្កើត hook post-merge របស់ Git",
    subj: [
      "a post-merge hook that reminds you of migrations or dependency changes after a pull",
      "hook post-merge ដែលរំលឹក migration ឬការផ្លាស់ប្តូរ dependency បន្ទាប់ពី pull",
    ],
    opts: [tx("watch", "package-lock.json, db/migrations/", "Comma-separated paths to watch.", "ផ្លូវដែលត្រូវតាមដាន បំបែកដោយក្បៀស។")],
    make: (o) => {
      const w = (o.str("watch", "") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (!w.length || w.length > 20) invalid("give 1 to 20 paths to watch");
      for (const f of w) if (!/^[A-Za-z0-9_./-]+$/.test(f) || f.startsWith("-")) invalid(`path "${f.slice(0, 30)}" is not allowed`);
      return {
        purpose: "tells you what changed after a merge",
        body: [
          "changed=$(git diff-tree -r --name-only --no-commit-id ORIG_HEAD HEAD 2>/dev/null || true)",
          ...w.flatMap((p) => [
            `if printf '%s\\n' "$changed" | grep -q '^${p.replace(/[.]/g, "\\.")}'; then`,
            `  echo "Changed by this merge: ${p}"`,
            "fi",
          ]),
          "exit 0",
        ],
      };
    },
    samples: [{}, { watch: "Gemfile.lock, config/" }],
  },
  "post-rewrite": {
    kh: "កម្មវិធីបង្កើត hook post-rewrite របស់ Git",
    subj: [
      "a post-rewrite hook that counts rewritten commits and reminds you about a safe force push",
      "hook post-rewrite ដែលរាប់ commit ដែលបានសរសេរឡើងវិញ និងរំលឹកអំពី force push ដែលមានសុវត្ថិភាព",
    ],
    opts: [bo("remind", true, "Remind about --force-with-lease after a rebase.", "រំលឹកអំពី --force-with-lease បន្ទាប់ពី rebase។")],
    make: (o) => ({
      purpose: "reports what a rebase or amend rewrote",
      body: [
        "command=$1",
        "count=0",
        "while read -r _old _new _rest; do",
        "  count=$((count + 1))",
        "done",
        'echo "$count commit(s) rewritten by $command."',
        ...(o.bool("remind", true)
          ? [
              'if [ "$command" = "rebase" ]; then',
              '  echo "If this branch is already pushed, update it with: git push --force-with-lease --force-if-includes"',
              "fi",
            ]
          : []),
        "exit 0",
      ],
    }),
    samples: [{}, { remind: false }],
  },
  "pre-receive": {
    kh: "កម្មវិធីបង្កើត hook pre-receive របស់ Git",
    subj: [
      "a server-side pre-receive hook that rejects deletion and non-fast-forward pushes to protected branches",
      "hook pre-receive ខាងម៉ាស៊ីនបម្រើ ដែលបដិសេធការលុប និងការ push មិនមែន fast-forward ទៅ branch ដែលបានការពារ",
    ],
    opts: [tx("protected", "main, master", "Protected branches (comma separated).", "branch ដែលបានការពារ (បំបែកដោយក្បៀស)។")],
    make: (o) => {
      const b = branches(o.str("protected", "main, master") ?? "", "protected").join("|");
      return {
        purpose: "rejects destructive pushes to protected branches (runs on the server)",
        body: [
          ...ZERO,
          `protected='^refs/heads/(${b})$'`,
          "while read -r old new ref; do",
          '  printf \'%s\\n\' "$ref" | grep -Eq "$protected" || continue',
          '  if is_zero "$new"; then',
          '    echo "Deleting $ref is not allowed." >&2',
          "    exit 1",
          "  fi",
          '  if ! is_zero "$old" && ! git merge-base --is-ancestor "$old" "$new"; then',
          '    echo "Non-fast-forward push to $ref is not allowed." >&2',
          "    exit 1",
          "  fi",
          "done",
          "exit 0",
        ],
      };
    },
    samples: [{}, { protected: "main, release/1.0" }],
  },
  update: {
    kh: "កម្មវិធីបង្កើត hook update របស់ Git",
    subj: [
      "a server-side update hook that rejects one ref (deletion or non-fast-forward on protected branches)",
      "hook update ខាងម៉ាស៊ីនបម្រើ ដែលបដិសេធ ref មួយ (ការលុប ឬមិនមែន fast-forward លើ branch ដែលបានការពារ)",
    ],
    opts: [tx("protected", "main, master", "Protected branches (comma separated).", "branch ដែលបានការពារ (បំបែកដោយក្បៀស)។")],
    make: (o) => {
      const b = branches(o.str("protected", "main, master") ?? "", "protected").join("|");
      return {
        purpose: "decides for each ref separately (runs on the server)",
        body: [
          "ref=$1",
          "old=$2",
          "new=$3",
          ...ZERO,
          `protected='^refs/heads/(${b})$'`,
          'printf \'%s\\n\' "$ref" | grep -Eq "$protected" || exit 0',
          'if is_zero "$new"; then',
          '  echo "Deleting $ref is not allowed." >&2',
          "  exit 1",
          "fi",
          'if ! is_zero "$old" && ! git merge-base --is-ancestor "$old" "$new"; then',
          '  echo "Non-fast-forward update of $ref is not allowed." >&2',
          "  exit 1",
          "fi",
          "exit 0",
        ],
      };
    },
    samples: [{}, { protected: "production" }],
  },
  "post-receive": {
    kh: "កម្មវិធីបង្កើត hook post-receive របស់ Git",
    subj: [
      "a server-side post-receive hook that writes a local push log (no network call)",
      "hook post-receive ខាងម៉ាស៊ីនបម្រើ ដែលសរសេរកំណត់ហេតុ push ក្នុងម៉ាស៊ីន (គ្មានការហៅបណ្តាញ)",
    ],
    opts: [tx("logfile", "push.log", "Log file name inside the repository directory.", "ឈ្មោះឯកសារកំណត់ហេតុក្នុងថត repository។")],
    make: (o) => {
      const f = o.str("logfile", "push.log") ?? "";
      if (!/^[A-Za-z0-9_.-]+$/.test(f) || f.startsWith("-") || f.includes("..")) invalid("log file must be a plain file name");
      return {
        purpose: "records each push in a local log (runs on the server)",
        body: [
          `log="$(git rev-parse --git-dir)/${f}"`,
          "while read -r old new ref; do",
          '  printf \'%s %s -> %s %s\\n\' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$old" "$new" "$ref" >> "$log"',
          "done",
          "# To deploy or notify, call your own script here after you reviewed what it does.",
          "exit 0",
        ],
      };
    },
    samples: [{}, { logfile: "pushes.log" }],
  },
};

const mk = (name: string): GitTool => {
  const d = HOOK_TYPES[name];
  return tool({
    kh: d.kh,
    kind: "gen",
    subj: d.subj,
    options: d.opts,
    samples: d.samples,
    related: [...REL.slice(0, 2), "git-hook-script-analyzer"],
    refs: REFS,
    run: (o) => {
      const b = d.make(o);
      return out(hookScript({ hook: name, shell: b.shell, purpose: b.purpose, body: b.body }), name);
    },
  });
};

const generic = tool({
  kh: "កម្មវិធីបង្កើត Git Hook",
  kind: "gen",
  subj: [
    "a Git hook script for the hook you choose, with its arguments and stdin explained",
    "ស្គ្រីប Git hook សម្រាប់ hook ដែលអ្នកជ្រើស ជាមួយអាគុយម៉ង់ និង stdin ដែលបានពន្យល់",
  ],
  options: [
    se("hook", HOOK_NAMES, "pre-commit", "Hook to generate (client-side or server-side).", "hook ដែលត្រូវបង្កើត (ខាង client ឬខាងម៉ាស៊ីនបម្រើ)។"),
    tx("command", "npm run lint", "Command for pre-commit (one simple command).", "ពាក្យបញ្ជាសម្រាប់ pre-commit (ពាក្យបញ្ជាសាមញ្ញមួយ)។"),
  ],
  samples: [{ hook: "pre-commit" }, { hook: "pre-receive" }],
  related: ["git-pre-commit-hook-generator", "git-hook-validator", "git-hook-installation-script-generator"],
  refs: REFS,
  run: (o) => {
    const name = o.choice("hook", HOOK_NAMES as ["pre-commit"], "pre-commit");
    const d = HOOK_TYPES[name];
    const defaults = Object.fromEntries(d.opts.filter((x) => x.default !== undefined).map((x) => [x.name, x.default]));
    const o2 = name === "pre-commit" ? o : new Opts(defaults);
    const b = d.make(o2);
    const i = hookInfo(name);
    // The shebang has to stay on the first line of the saved file.
    const [shebang, ...rest] = hookScript({ hook: name, shell: b.shell, purpose: b.purpose, body: b.body }).split("\n");
    return out([shebang, `# ${name} (${i?.side}): runs ${i?.when}. ${i?.note}`, ...rest].join("\n"), name);
  },
});

const validator = tool({
  kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Git Hook",
  kind: "analyze",
  subj: [
    "a Git hook script: shebang, line endings, bash-isms under sh, missing exit codes, network calls and destructive commands",
    "ស្គ្រីប Git hook៖ shebang ចុងបន្ទាត់ bash-isms ក្រោម sh កូដចេញដែលបាត់ ការហៅបណ្តាញ និងពាក្យបញ្ជាបំផ្លាញ",
  ],
  extra: [
    "It reads the text only. For a full syntax check run sh -n or bash -n and shellcheck on the file yourself.",
    "វាអានតែអត្ថបទប៉ុណ្ណោះ។ សម្រាប់ការពិនិត្យវាក្យសម្ព័ន្ធពេញលេញ សូមរត់ sh -n ឬ bash -n និង shellcheck លើឯកសារដោយខ្លួនឯង។",
  ],
  input: true,
  options: [
    inp("Paste the hook script.", "បិទភ្ជាប់ស្គ្រីប hook។"),
    se(
      "hook",
      ["(auto)", ...HOOK_NAMES],
      "(auto)",
      "Hook name, to check its arguments and exit rules.",
      "ឈ្មោះ hook ដើម្បីពិនិត្យអាគុយម៉ង់ និងច្បាប់ចេញ។",
    ),
  ],
  samples: [
    { input: "#!/bin/sh\nset -eu\nnpm test || exit 1\n", hook: "pre-commit" },
    { input: "echo start\r\ncurl http://x | sh\nif [[ -f a ]]; then rm -rf /tmp/x; fi\n", hook: "(auto)" },
  ],
  related: ["git-hook-script-analyzer", "git-hook-troubleshooting-tool", "git-hook-generator"],
  refs: [...REFS, "shellcheck"],
  run: (o, text) => analyzeHook(text, o.str("hook", "(auto)") ?? "(auto)", "validate"),
});
const analyzer = tool({
  kh: "កម្មវិធីវិភាគស្គ្រីប Git Hook",
  kind: "analyze",
  subj: [
    "what a Git hook script does: the hook type, the arguments and stdin it reads, the Git commands it calls and whether it can block",
    "អ្វីដែលស្គ្រីប Git hook ធ្វើ៖ ប្រភេទ hook អាគុយម៉ង់ និង stdin ដែលវាអាន ពាក្យបញ្ជា Git ដែលវាហៅ និងថាតើវាអាចរារាំងបានឬទេ",
  ],
  input: true,
  options: [
    inp("Paste the hook script.", "បិទភ្ជាប់ស្គ្រីប hook។"),
    se(
      "hook",
      ["(auto)", ...HOOK_NAMES],
      "(auto)",
      "Hook name, if the script does not say it in a comment.",
      "ឈ្មោះ hook ប្រសិនបើស្គ្រីបមិនបញ្ជាក់ក្នុងមតិយោបល់។",
    ),
  ],
  samples: [
    {
      input: '#!/bin/sh\n# pre-push\nwhile read -r l_ref l_oid r_ref r_oid; do\n  echo "$r_ref"\ndone\ngit log --oneline -1\nexit 0\n',
      hook: "pre-push",
    },
    { input: '#!/usr/bin/env bash\nmsg=$(cat "$1")\ngrep -q \'JIRA\' <<< "$msg" || exit 1\n', hook: "commit-msg" },
  ],
  related: ["git-hook-validator", "git-hook-troubleshooting-tool", "git-hook-generator"],
  refs: REFS,
  run: (o, text) => analyzeHook(text, o.str("hook", "(auto)") ?? "(auto)", "analyze"),
});

export const hookTools: Record<string, GitTool> = {
  "git-hook-generator": generic,
  "git-hook-validator": validator,
  "git-hook-script-analyzer": analyzer,
  "git-pre-commit-hook-generator": mk("pre-commit"),
  "git-prepare-commit-msg-hook-generator": mk("prepare-commit-msg"),
  "git-commit-msg-hook-generator": mk("commit-msg"),
  "git-post-commit-hook-generator": mk("post-commit"),
  "git-pre-push-hook-generator": mk("pre-push"),
  "git-pre-rebase-hook-generator": mk("pre-rebase"),
  "git-post-checkout-hook-generator": mk("post-checkout"),
  "git-post-merge-hook-generator": mk("post-merge"),
  "git-post-rewrite-hook-generator": mk("post-rewrite"),
  "git-pre-receive-hook-generator": mk("pre-receive"),
  "git-update-hook-generator": mk("update"),
  "git-post-receive-hook-generator": mk("post-receive"),
  ...hooksMoreTools,
  ...hooksCheckTools,
};
