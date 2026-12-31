/* hooks-extra.ts (agent C): continuation of hooks-more.ts. */
import {} from "yaml";
import { FORMATTERS, HOOK_SECRET_PATTERNS, LINTERS, hookScript, runOrFail, safeRegex } from "../core/c-hooks";
import { bo, invalid, nu, out, se, tool, tx, type GitTool } from "../core/c-kit";

const REFS = ["githooks", "git-docs", "posix-sh"];

const stagedBlock = (globs: string[]): string[] => [
  `staged=$(git diff --cached --name-only --diff-filter=ACM -- ${globs.map((g) => `'${g}'`).join(" ")})`,
  '[ -n "$staged" ] || exit 0',
];
const formatting = tool({
  kh: "កម្មវិធីបង្កើត hook ធ្វើទម្រង់កូដរបស់ Git",
  kind: "gen",
  subj: [
    "a pre-commit hook that checks (or fixes) code formatting of the staged files",
    "hook pre-commit ដែលពិនិត្យ (ឬជួសជុល) ទម្រង់កូដនៃឯកសារ staged",
  ],
  options: [
    se("formatter", Object.keys(FORMATTERS), "prettier", "Formatter.", "កម្មវិធីធ្វើទម្រង់។"),
    se(
      "mode",
      ["check", "fix"],
      "check",
      "check only reports; fix rewrites files and stages them again.",
      "check រាយការណ៍តែប៉ុណ្ណោះ៖ fix សរសេរឯកសារឡើងវិញ ហើយដាក់ stage ម្តងទៀត។",
    ),
  ],
  samples: [{}, { formatter: "gofmt", mode: "fix" }],
  related: ["git-linting-hook-generator", "lint-staged-configuration-generator", "git-pre-commit-hook-generator"],
  refs: REFS,
  run: (o) => {
    const name = o.choice("formatter", Object.keys(FORMATTERS), "prettier");
    const f = FORMATTERS[name];
    const fix = o.choice("mode", ["check", "fix"] as const, "check") === "fix";
    const list = name === "gofmt" && !fix;
    return out(
      hookScript({
        hook: "pre-commit",
        shell: "bash",
        purpose: `${fix ? "formats" : "checks the formatting of"} staged files with ${name}`,
        body: [
          `# install the formatter first: ${f.install}`,
          "# Note: this works on the working-tree copy; with partially staged files use lint-staged instead.",
          ...stagedBlock(f.globs),
          ...(list
            ? [
                `bad=$(printf '%s\\n' "$staged" | tr '\\n' '\\0' | xargs -0 ${f.check})`,
                'if [ -n "$bad" ]; then',
                '  echo "Not formatted:" >&2',
                "  printf '%s\\n' \"$bad\" >&2",
                "  exit 1",
                "fi",
              ]
            : fix
              ? [
                  `printf '%s\\n' "$staged" | tr '\\n' '\\0' | xargs -0 ${f.fix}`,
                  `printf '%s\\n' "$staged" | tr '\\n' '\\0' | xargs -0 git add --`,
                ]
              : [
                  `if ! printf '%s\\n' "$staged" | tr '\\n' '\\0' | xargs -0 ${f.check}; then`,
                  `  echo "Formatting check failed. Fix with: ${f.fix} <files>" >&2`,
                  "  exit 1",
                  "fi",
                ]),
          "exit 0",
        ],
      }),
      "pre-commit",
    );
  },
});

const linting = tool({
  kh: "កម្មវិធីបង្កើត hook lint របស់ Git",
  kind: "gen",
  subj: ["a pre-commit hook that lints the staged files of one language", "hook pre-commit ដែល lint ឯកសារ staged នៃភាសាមួយ"],
  options: [se("linter", Object.keys(LINTERS), "eslint", "Linter.", "កម្មវិធី lint។")],
  samples: [{}, { linter: "shellcheck" }],
  related: ["git-formatting-hook-generator", "lint-staged-configuration-generator", "git-pre-commit-hook-generator"],
  refs: [...REFS, "shellcheck"],
  run: (o) => {
    const name = o.choice("linter", Object.keys(LINTERS), "eslint");
    const l = LINTERS[name];
    return out(
      hookScript({
        hook: "pre-commit",
        shell: "bash",
        purpose: `lints staged files with ${name}`,
        body: [
          `# install the linter first: ${l.install}`,
          ...stagedBlock(l.globs),
          `if ! printf '%s\\n' "$staged" | tr '\\n' '\\0' | xargs -0 ${l.cmd}; then`,
          `  echo "${name} reported problems (see above)." >&2`,
          "  exit 1",
          "fi",
          "exit 0",
        ],
      }),
      "pre-commit",
    );
  },
});

const unitTest = tool({
  kh: "កម្មវិធីបង្កើត hook unit test របស់ Git",
  kind: "gen",
  subj: ["a hook that runs the unit tests before a commit or a push", "hook ដែលរត់ unit test មុន commit ឬ push"],
  options: [
    se(
      "hook",
      ["pre-push", "pre-commit"],
      "pre-push",
      "pre-push is recommended: tests rarely fit the time budget of a commit.",
      "ណែនាំ pre-push៖ test កម្រសមនឹងពេលវេលារបស់ commit។",
    ),
    tx("command", "npm test", "Test command (one simple command).", "ពាក្យបញ្ជា test (ពាក្យបញ្ជាសាមញ្ញមួយ)។"),
  ],
  samples: [{}, { hook: "pre-commit", command: "pytest -q -x" }],
  related: ["git-pre-push-hook-generator", "git-linting-hook-generator", "git-pre-commit-hook-generator"],
  refs: REFS,
  run: (o) => {
    const hook = o.choice("hook", ["pre-push", "pre-commit"] as const, "pre-push");
    return out(
      hookScript({
        hook,
        purpose: "runs the unit tests",
        body: [
          ...(hook === "pre-push"
            ? ["# pre-push receives the remote name and URL as arguments and the refs on stdin; this hook ignores both.", "cat > /dev/null"]
            : []),
          ...runOrFail(o.str("command", "npm test") ?? "", "The tests"),
          "exit 0",
        ],
      }),
      hook,
    );
  },
});

const secretHook = tool({
  kh: "កម្មវិធីបង្កើត hook រកអាថ៌កំបាំងរបស់ Git",
  kind: "gen",
  subj: [
    "a pre-commit hook that scans the staged additions for common secret formats and reports only the type and the file",
    "hook pre-commit ដែលស្កេនការបន្ថែម staged ដើម្បីរកទម្រង់អាថ៌កំបាំងទូទៅ ហើយរាយការណ៍តែប្រភេទ និងឯកសារ",
  ],
  extra: [
    "The built-in patterns are few and heuristic; the optional Gitleaks call is stronger. Neither proves that a commit is clean.",
    "លំនាំក្នុងខ្លួនមានតិច ហើយជា heuristic៖ ការហៅ Gitleaks ស្រេចចិត្តរឹងមាំជាង។ គ្មានអ្វីបញ្ជាក់ថា commit ស្អាតទេ។",
  ],
  options: [
    bo(
      "gitleaks",
      true,
      "Also run Gitleaks when it is installed (local, offline).",
      "រត់ Gitleaks ផងដែរនៅពេលវាបានដំឡើង (ក្នុងម៉ាស៊ីន គ្មានអ៊ីនធឺណិត)។",
    ),
    tx(
      "skip",
      "",
      "Optional extra regular expression of file paths to skip (for example ^tests/fixtures/).",
      "កន្សោមធម្មតាបន្ថែមស្រេចចិត្តនៃផ្លូវឯកសារដែលត្រូវរំលង។",
    ),
  ],
  samples: [{}, { gitleaks: false, skip: "^(tests|docs)/" }],
  related: ["git-diff-secret-detector", "pre-commit-framework-configuration-generator", "gitleaks-configuration-generator"],
  refs: ["githooks", "gitleaks", "github-secret-scanning"],
  run: (o) => {
    const skip = (o.str("skip", "") ?? "").trim();
    const skipRe = skip ? safeRegex(skip, "skip") : "";
    return out(
      hookScript({
        hook: "pre-commit",
        shell: "bash",
        purpose: "blocks commits that add something that looks like a secret",
        body: [
          "status=0",
          "files=$(git diff --cached --name-only --diff-filter=ACM)",
          '[ -n "$files" ] || exit 0',
          ...(o.bool("gitleaks", true)
            ? [
                "if command -v gitleaks > /dev/null 2>&1; then",
                "  # Gitleaks 8.19+; older versions: gitleaks protect --staged --redact",
                "  gitleaks git --pre-commit --staged --redact || status=1",
                "fi",
              ]
            : []),
          "check() {",
          "  name=$1; regex=$2",
          "  while IFS= read -r f; do",
          ...(skipRe ? [`    if printf '%s\\n' "$f" | grep -Eq '${skipRe}'; then continue; fi`] : []),
          '    if git diff --cached -U0 --no-color -- "$f" | grep -E \'^\\+[^+]\' | grep -Eq "$regex"; then',
          '      echo "Possible $name in $f (value not shown)" >&2',
          "      status=1",
          "    fi",
          "  done <<EOF",
          "$files",
          "EOF",
          "}",
          ...HOOK_SECRET_PATTERNS.map(([n, r]) => `check ${n} '${r}'`),
          'if [ "$status" -ne 0 ]; then',
          '  echo "Remove the secret, rotate it if it was ever pushed, and read it from the environment instead." >&2',
          "fi",
          'exit "$status"',
        ],
      }),
      "pre-commit",
    );
  },
});

const branchName = tool({
  kh: "កម្មវិធីបង្កើត hook ផ្ទៀងផ្ទាត់ឈ្មោះ branch របស់ Git",
  kind: "gen",
  subj: ["a hook that checks the current branch name against a pattern", "hook ដែលពិនិត្យឈ្មោះ branch បច្ចុប្បន្នធៀបនឹងលំនាំ"],
  options: [
    tx(
      "pattern",
      "^(feat|fix|docs|chore|refactor|test|hotfix|release)/[a-z0-9._-]+$",
      "Extended regular expression (no quotes or backslashes; use [0-9] instead of \\d).",
      "កន្សោមធម្មតាបន្ថែម (គ្មានសញ្ញាសម្រង់ ឬ backslash៖ ប្រើ [0-9] ជំនួស \\d)។",
    ),
    tx("exempt", "main, master, develop", "Branches that are always allowed.", "branch ដែលអនុញ្ញាតជានិច្ច។"),
    se("hook", ["pre-commit", "pre-push"], "pre-push", "When to check.", "ពេលណាត្រូវពិនិត្យ។"),
  ],
  samples: [{}, { pattern: "^(feature|bugfix)/[A-Z]+-[0-9]+-[a-z0-9-]+$", exempt: "main", hook: "pre-commit" }],
  related: ["git-branch-name-validator", "git-workflow-best-practices-checker", "git-pre-push-hook-generator"],
  refs: ["githooks", "git-check-ref-format", "git-branch"],
  run: (o) => {
    const pat = safeRegex(o.str("pattern", "") ?? "", "pattern");
    const ex = (o.str("exempt", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const e of ex) if (!/^[A-Za-z0-9._/-]+$/.test(e) || e.startsWith("-")) invalid(`exempt branch "${e.slice(0, 30)}" is not allowed`);
    const hook = o.choice("hook", ["pre-commit", "pre-push"] as const, "pre-push");
    return out(
      hookScript({
        hook,
        purpose: "checks the branch name",
        body: [
          "branch=$(git symbolic-ref --short -q HEAD || true)",
          '[ -n "$branch" ] || exit 0   # detached HEAD',
          ...(ex.length ? ['case "$branch" in', `  ${ex.join(" | ")}) exit 0 ;;`, "esac"] : []),
          `if ! printf '%s\\n' "$branch" | grep -Eq '${pat}'; then`,
          '  echo "Branch name \\"$branch\\" does not match the required pattern:" >&2',
          `  echo "  ${pat}" >&2`,
          '  echo "Rename it with: git branch -m <new-name>" >&2',
          "  exit 1",
          "fi",
          "exit 0",
        ],
      }),
      hook,
    );
  },
});

const largeFile = tool({
  kh: "កម្មវិធីបង្កើត hook ផ្ទៀងផ្ទាត់ឯកសារធំរបស់ Git",
  kind: "gen",
  subj: [
    "a pre-commit hook that rejects staged files above a size limit and points to Git LFS",
    "hook pre-commit ដែលបដិសេធឯកសារ staged ដែលធំជាងដែនកំណត់ និងចង្អុលទៅ Git LFS",
  ],
  options: [
    nu("maxMb", 5, 1, 1000, "Largest allowed staged file in MiB.", "ឯកសារ staged ធំបំផុតដែលអនុញ្ញាតជា MiB។"),
    bo("lfsHint", true, "Mention Git LFS in the message.", "និយាយអំពី Git LFS ក្នុងសារ។"),
  ],
  samples: [{}, { maxMb: 50, lfsHint: false }],
  related: ["git-lfs-configuration-generator", "git-lfs-file-size-analyzer", "git-pre-commit-hook-generator"],
  refs: ["githooks", "git-lfs", "git-cat-file"],
  run: (o) => {
    const mb = o.int("maxMb", 5, 1, 1000);
    return out(
      hookScript({
        hook: "pre-commit",
        shell: "bash",
        purpose: `rejects staged files larger than ${mb} MiB`,
        body: [
          `limit=$((${mb} * 1024 * 1024))`,
          "bad=0",
          "while IFS= read -r f; do",
          '  size=$(git cat-file -s ":$f" 2> /dev/null || echo 0)',
          '  if [ "$size" -gt "$limit" ]; then',
          `    echo "$f is $((size / 1024 / 1024)) MiB (limit ${mb} MiB)" >&2`,
          "    bad=1",
          "  fi",
          "done < <(git diff --cached --name-only --diff-filter=ACM)",
          'if [ "$bad" -ne 0 ]; then',
          ...(o.bool("lfsHint", true)
            ? ["  echo \"Large binary files belong in Git LFS: git lfs track '*.ext' (see the Git LFS tools).\" >&2"]
            : []),
          "  exit 1",
          "fi",
          "exit 0",
        ],
      }),
      "pre-commit",
    );
  },
});

export const hooksExtraTools: Record<string, GitTool> = {
  "git-formatting-hook-generator": formatting,
  "git-linting-hook-generator": linting,
  "git-unit-test-hook-generator": unitTest,
  "git-secret-detection-hook-generator": secretHook,
  "git-branch-naming-validation-hook-generator": branchName,
  "git-large-file-validation-hook-generator": largeFile,
};
