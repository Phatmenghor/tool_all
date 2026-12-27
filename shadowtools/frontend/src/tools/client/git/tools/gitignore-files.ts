/* Git Tools module gitignore (agent B): exclude file, check-ignore, stop tracking, file inspectors and gitattributes. Part 3 of 3. */
import { evalAttributes, parseAttributes, showState } from "../core/b-attrs";
import { checkIgnore } from "../core/b-ignore";
import { rulesOf } from "../core/b-ignore-kit";
import { SAMPLE_ATTRS, SAMPLE_IGNORE, SAMPLE_LSFILES } from "../core/b-samples";
import { SENSITIVE_FILES } from "../core/c-secrets";
import {
  allLines,
  bo,
  clean,
  destructive,
  G,
  inp,
  listOpt,
  mk,
  need,
  note,
  out,
  pathList,
  S,
  se,
  shellOf,
  splitSections,
  table,
  ta,
  tx,
  type GitTool,
} from "../core/b-kit";

const SHELL = se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the commands are quoted for.", "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។");
const ATTR = ["gitattributes"];
const classify = (p: string): string => {
  if (/(^|\/)(node_modules|vendor|bower_components)\//.test(p)) return "dependencies";
  if (/(^|\/)(dist|build|out|target|bin|obj|\.next|\.nuxt|coverage|__pycache__)\//.test(p) || /\.(class|o|obj|pyc|min\.js|map)$/.test(p))
    return "build output";
  if (/\.(log|tmp|temp|swp|bak)$|(^|\/)(logs|tmp)\//.test(p)) return "logs and temporary";
  if (SENSITIVE_FILES.some((s) => s.re.test(p))) return "secret or credential";
  if (/(^|\/)(\.idea|\.vscode|\.DS_Store|Thumbs\.db)/.test(p)) return "editor or OS";
  return "source or other";
};
const suggestion = (p: string, cls: string): string => {
  const top = p.split("/")[0];
  if (cls === "dependencies" || cls === "build output") return p.includes("/") ? `${top}/` : p;
  if (cls === "secret or credential") return p.split("/").pop() ?? p;
  if (cls === "logs and temporary") return `*.${p.split(".").pop()}`;
  if (cls === "editor or OS") return top.startsWith(".") ? `${top}${p.includes("/") ? "/" : ""}` : top;
  return "";
};

export const gitignoreFiles: Record<string, GitTool> = {
  "git-exclude-file-generator": mk({
    kind: "gen",
    refs: ["gitignore", "git-check-ignore"],
    kh: "កម្មវិធីបង្កើតឯកសារ Git Exclude",
    ov: [
      "Writes personal ignore rules to .git/info/exclude: same syntax as .gitignore but never committed or shared, so it suits your own scratch files.",
      "សរសេរច្បាប់មិនអើពើផ្ទាល់ខ្លួនទៅ .git/info/exclude៖ វាក្យសម្ព័ន្ធដូច .gitignore ប៉ុន្តែមិនត្រូវបាន commit ឬចែករំលែក ដូច្នេះសមសម្រាប់ឯកសារសាកល្បងរបស់អ្នក។",
    ],
    opts: [ta("patterns", "Patterns, one per line.", "លំនាំ មួយក្នុងមួយបន្ទាត់។", "notes.txt\nscratch/\n*.local"), SHELL],
    s: [{}, { patterns: "/todo.md\n.env.local", shell: "powershell" }],
    run: (o) => {
      const pats = listOpt(o, "patterns");
      return out(
        [
          note(o, "Append to .git/info/exclude (the file is local to this clone)"),
          ...(S(o, "shell", "bash") === "bash"
            ? ["cat >> .git/info/exclude <<'EOF'", ...pats, "EOF"]
            : [note(o, "add these lines to .git/info/exclude with your editor:"), ...pats]),
          "",
          note(o, "Check which rule applies"),
          G(o, "check-ignore", "-v", "--", pats[0] ?? "notes.txt"),
          "",
          note(
            o,
            "Limits: exclude does not untrack a file that is already committed (see git rm --cached), and it is not copied by git clone",
          ),
        ].join("\n"),
        "exclude.sh",
        {},
      );
    },
  }),

  "git-check-ignore-command-generator": mk({
    kind: "gen",
    refs: ["git-check-ignore", "gitignore"],
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Git Check-ignore",
    ov: [
      "Builds git check-ignore commands that tell you which rule ignores a path: verbose, also non-matching, without the index, from stdin.",
      "បង្កើតពាក្យបញ្ជា git check-ignore ដែលប្រាប់ថាច្បាប់ណាមិនអើពើផ្លូវមួយ៖ verbose ក៏ដូចជាមិនផ្គូផ្គង គ្មាន index ពី stdin។",
    ],
    opts: [
      ta("paths", "Paths to check, one per line.", "ផ្លូវដែលត្រូវពិនិត្យ មួយក្នុងមួយបន្ទាត់។", "build/out.js\n.env\nsrc/app.js"),
      bo("verbose", true, "Show the file, line and pattern (-v).", "បង្ហាញឯកសារ បន្ទាត់ និងលំនាំ (-v)។"),
      bo("nonMatching", true, "Also list paths that match nothing (-n, needs -v).", "រាយផ្លូវដែលមិនផ្គូផ្គងអ្វីផងដែរ (-n ត្រូវការ -v)។"),
      bo(
        "noIndex",
        true,
        "Ignore the index: also answer for already tracked files (--no-index).",
        "មិនអើពើ index៖ ឆ្លើយសម្រាប់ឯកសារដែលបានតាមដានរួចផងដែរ (--no-index)។",
      ),
      SHELL,
    ],
    s: [{}, { paths: "a.log", verbose: false, nonMatching: false, noIndex: false, shell: "powershell" }],
    run: (o) => {
      const ps = pathList(o, "paths");
      const flags = [
        ...(o.bool("verbose", true) ? ["-v"] : []),
        ...(o.bool("nonMatching", true) && o.bool("verbose", true) ? ["-n"] : []),
        ...(o.bool("noIndex", true) ? ["--no-index"] : []),
      ];
      return out(
        [
          note(o, "Which rule ignores these paths?"),
          G(o, "check-ignore", ...flags, "--", ...ps),
          "",
          note(o, "From a list on stdin"),
          shellOf(o) === "bash"
            ? `git ls-files -o | git check-ignore ${flags.join(" ")} --stdin`
            : G(o, "check-ignore", ...flags, "--stdin"),
          "",
          note(
            o,
            "Exit code: 0 = at least one path is ignored, 1 = none, 128 = error. Output format with -v: <source>:<line>:<pattern><TAB><path>",
          ),
          note(o, "All files git ignores right now:"),
          G(o, "status", "--ignored", "--short"),
          G(o, "ls-files", "-o", "-i", "--exclude-standard"),
        ].join("\n"),
        "check-ignore.sh",
        {},
      );
    },
  }),

  "git-stop-tracking-file-generator": mk({
    kind: "gen",
    refs: ["gitignore", "git-restore"],
    kh: "កម្មវិធីបង្កើតការឈប់តាមដានឯកសារ Git",
    ov: [
      "Stops tracking a file that was committed by mistake while keeping it on disk (git rm --cached), adds the ignore rule and warns that the history and other clones still have it.",
      "ឈប់តាមដានឯកសារដែលបាន commit ដោយខុស ខណៈរក្សាវានៅលើថាស (git rm --cached) បន្ថែមច្បាប់មិនអើពើ និងព្រមានថាប្រវត្តិ និង clone ផ្សេងនៅតែមានវា។",
    ],
    limPlus: [
      "If the file held a secret, removing it from the index does not remove it from history: revoke the secret, then rewrite history.",
      "ប្រសិនបើឯកសារមានអាថ៌កំបាំង ការដកវាចេញពី index មិនដកវាចេញពីប្រវត្តិទេ៖ ដកហូតអាថ៌កំបាំង បន្ទាប់មកសរសេរប្រវត្តិឡើងវិញ។",
    ],
    opts: [
      tx("path", ".env", "File or directory to stop tracking.", "ឯកសារ ឬថតដែលត្រូវឈប់តាមដាន។"),
      bo("directory", false, "It is a directory (adds -r).", "វាជាថត (បន្ថែម -r)។"),
      bo("secret", false, "The file contains a secret or credential.", "ឯកសារមានអាថ៌កំបាំង ឬ credential។"),
      SHELL,
    ],
    s: [
      { path: ".env", secret: true },
      { path: "dist", directory: true },
    ],
    run: (o) => {
      const p = pathList(o, "path")[0] ?? ".env";
      const r = o.bool("directory") ? ["-r"] : [];
      return out(
        [
          ...(o.bool("secret")
            ? [
                note(
                  o,
                  "SECRET: revoke / rotate it FIRST. Untracking does not remove it from earlier commits, other clones or the remote.",
                ),
                "",
              ]
            : []),
          note(o, "1. Read-only: is it tracked, and what would be removed?"),
          G(o, "ls-files", "--", p),
          G(o, "rm", "--cached", "-n", ...r, "--", p),
          note(o, "2. Untrack (the file stays on your disk)"),
          G(o, "rm", "--cached", ...r, "--", p),
          note(o, "3. Ignore it from now on, then commit"),
          `${shellOf(o) === "bash" ? `echo '${o.bool("directory") ? `${p.replace(/\/$/, "")}/` : p}' >> .gitignore` : note(o, `add ${p} to .gitignore`)}`,
          G(o, "add", ".gitignore"),
          G(o, "commit", "-m", `Stop tracking ${p}`),
          "",
          note(o, "WARNING: when others pull this commit, git deletes the file from THEIR working tree (they must keep a copy)."),
          note(o, "Alternative that keeps it tracked but hides local edits (fragile, per clone): git update-index --skip-worktree <file>"),
          note(o, "Undo before committing: git restore --staged " + p),
        ].join("\n"),
        "untrack.sh",
        {},
      );
    },
  }),

  "git-tracked-file-inspector": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ["gitignore", "git-check-ignore"],
    kh: "កម្មវិធីត្រួតពិនិត្យឯកសារដែលបានតាមដាន Git",
    ov: [
      "Reads git ls-files output: counts by directory and extension, and flags tracked files that should not be (dependencies, build output, secrets, or paths your .gitignore already lists).",
      "អានលទ្ធផល git ls-files៖ រាប់តាមថត និងផ្នែកបន្ថែម ហើយដាក់ទង់ឯកសារដែលបានតាមដានដែលមិនគួរមាន (dependencies លទ្ធផល build អាថ៌កំបាំង ឬផ្លូវដែល .gitignore របស់អ្នករាយរួចហើយ)។",
    ],
    opts: [
      inp("Output of git ls-files.", "លទ្ធផលនៃ git ls-files។"),
      ta(
        "ignore",
        "Optional: your .gitignore, to find tracked files that match it.",
        "ជម្រើស៖ .gitignore របស់អ្នក ដើម្បីរកឯកសារដែលបានតាមដានដែលត្រូវនឹងវា។",
      ),
    ],
    s: [{ input: SAMPLE_LSFILES, ignore: SAMPLE_IGNORE }, { input: "a.js\nb.js\nlib/c.py\n" }],
    run: (o, text) => {
      const files = allLines(need(text))
        .map((l) => l.trim().replace(/^"|"$/g, ""))
        .filter(Boolean);
      const rules = S(o, "ignore", "").trim() ? rulesOf(S(o, "ignore", "")) : [];
      const byTop = new Map<string, number>();
      const byExt = new Map<string, number>();
      const flags: string[][] = [];
      for (const f of files) {
        byTop.set(f.includes("/") ? f.split("/")[0] : "(root)", (byTop.get(f.includes("/") ? f.split("/")[0] : "(root)") ?? 0) + 1);
        const e = /\.[^./]+$/.exec(f)?.[0] ?? "(none)";
        byExt.set(e, (byExt.get(e) ?? 0) + 1);
        const cls = classify(f);
        const hit = rules.length ? checkIgnore(rules, f) : null;
        if (cls !== "source or other") flags.push([f, cls, "should probably not be tracked"]);
        else if (hit?.ignored) flags.push([f, "matches .gitignore", `line ${hit.rule?.line}: ${hit.rule?.raw.trim()}`]);
      }
      const top = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10);
      return out(
        [
          `${files.length} tracked files`,
          "",
          "By top directory",
          table(["Directory", "Files"], top(byTop)),
          "",
          "By extension",
          table(["Extension", "Files"], top(byExt)),
          "",
          flags.length
            ? `Suspicious (${flags.length})\n${table(["File", "Why", "Detail"], flags)}\n\nUntrack with: git rm --cached <file>  (see the stop-tracking tool)`
            : "Nothing suspicious found.",
        ].join("\n"),
        "tracked.txt",
        { files: files.length, suspicious: flags.length },
      );
    },
  }),

  "git-untracked-file-inspector": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ["gitignore", "git-check-ignore"],
    kh: "កម្មវិធីត្រួតពិនិត្យឯកសារមិនបានតាមដាន Git",
    ov: [
      "Reads git status --porcelain (or git ls-files -o) and sorts untracked files into source you probably want to add and files you probably want to ignore, with suggested .gitignore lines.",
      "អាន git status --porcelain (ឬ git ls-files -o) ហើយតម្រៀបឯកសារមិនបានតាមដានជាកូដដែលអ្នកប្រហែលចង់បន្ថែម និងឯកសារដែលអ្នកប្រហែលចង់មិនអើពើ ជាមួយបន្ទាត់ .gitignore ដែលណែនាំ។",
    ],
    opts: [
      inp(
        "Output of git status --porcelain or git ls-files -o --exclude-standard.",
        "លទ្ធផលនៃ git status --porcelain ឬ git ls-files -o --exclude-standard។",
      ),
    ],
    s: [
      { input: "?? src/new.js\n?? node_modules/\n?? .env\n?? dist/bundle.js\n?? notes.tmp\n M src/old.js\n" },
      { input: "docs/guide.md\nbuild/out.o\n" },
    ],
    run: (_o, text) => {
      const files = allLines(need(text))
        .map((l) => (/^\?\? /.test(l) ? l.slice(3) : /^[ MADRCU!?]{2} /.test(l) ? "" : l.trim()))
        .map((l) => l.replace(/^"|"$/g, ""))
        .filter(Boolean);
      const groups = new Map<string, string[]>();
      for (const f of files) groups.set(classify(f), [...(groups.get(classify(f)) ?? []), f]);
      const sug = new Set<string>();
      const L: string[] = [`${files.length} untracked path(s)`];
      for (const [g, items] of [...groups].sort()) {
        L.push("", `${g} (${items.length})`, ...items.slice(0, 15).map((x) => `  ${x}`));
        if (g !== "source or other") items.forEach((x) => sug.add(suggestion(x, g)));
      }
      if (sug.size)
        L.push(
          "",
          "Suggested .gitignore lines",
          ...[...sug]
            .filter(Boolean)
            .sort()
            .map((x) => `  ${x}`),
          "",
          "Secrets: if one of these files is a credential, never add it; ignore it first.",
        );
      if (groups.has("source or other")) L.push("", "Add the source files you want with: git add <path> (check git status first)");
      return out(L.join("\n"), "untracked.txt", { untracked: files.length });
    },
  }),

  "git-ignored-file-inspector": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ["git-check-ignore", "gitignore", "git-clean"],
    kh: "កម្មវិធីត្រួតពិនិត្យឯកសារដែលមិនអើពើ Git",
    ov: [
      "Reads git status --ignored --porcelain (!! lines) or git ls-files -o -i and shows what is ignored, flags ignored secrets you must not delete by accident, and what git clean -X would remove.",
      "អាន git status --ignored --porcelain (បន្ទាត់ !!) ឬ git ls-files -o -i ហើយបង្ហាញអ្វីដែលមិនអើពើ ដាក់ទង់អាថ៌កំបាំងដែលមិនអើពើដែលអ្នកមិនត្រូវលុបដោយចៃដន្យ និងអ្វីដែល git clean -X នឹងលុប។",
    ],
    opts: [
      inp(
        "Output of git status --ignored --porcelain or git ls-files -o -i --exclude-standard.",
        "លទ្ធផលនៃ git status --ignored --porcelain ឬ git ls-files -o -i --exclude-standard។",
      ),
      bo(
        "confirm",
        false,
        "I understand: show git clean -fdX (permanently deletes ignored files).",
        "ខ្ញុំយល់ហើយ៖ បង្ហាញ git clean -fdX (លុបឯកសារដែលមិនអើពើជាអចិន្ត្រៃយ៍)។",
      ),
    ],
    s: [{ input: "!! node_modules/\n!! dist/\n!! .env\n!! logs/app.log\n" }, { input: "dist/a.js\n.env.local\n", confirm: true }],
    run: (o, text) => {
      const files = allLines(need(text))
        .map((l) => (l.startsWith("!! ") ? l.slice(3) : /^[ MADRCU?]{2} /.test(l) ? "" : l.trim()))
        .filter(Boolean);
      const sens = files.filter((f) => SENSITIVE_FILES.some((s) => s.re.test(f)));
      const rows = files.map((f) => [f, classify(f), sens.includes(f) ? "KEEP: holds secrets or local config" : "safe to rebuild"]);
      return out(
        [
          `${files.length} ignored path(s)`,
          table(["Path", "Kind", "Note"], rows),
          "",
          sens.length
            ? `WARNING: ${sens.length} ignored file(s) look like secrets or local config (${sens.slice(0, 3).join(", ")}). git clean -X would delete them for good.`
            : "No secret-looking files among them.",
          "",
          destructive({
            warn: "git clean -X deletes every ignored file permanently, including .env and local config.",
            preview: ["git clean -ndX"],
            backup: ["tar -czf ignored-backup.tgz $(git ls-files -o -i --exclude-standard)"],
            command: ["git clean -fdX"],
            confirm: o.bool("confirm"),
          }),
        ].join("\n"),
        "ignored.txt",
        { ignored: files.length, secrets: sens.length },
      );
    },
  }),

  "git-attributes-generator": mk({
    kind: "gen",
    refs: ATTR,
    kh: "កម្មវិធីបង្កើត Git Attributes",
    ov: [
      "Builds a .gitattributes: line ending normalisation, binary files, Git LFS patterns, GitHub linguist hints, export-ignore and merge/diff settings for lock files.",
      "បង្កើត .gitattributes៖ ធ្វើឱ្យចុងបន្ទាត់ធម្មតា ឯកសារ binary លំនាំ Git LFS ការណែនាំ GitHub linguist export-ignore និងការកំណត់ merge/diff សម្រាប់ lock file។",
    ],
    opts: [
      bo("eol", true, "Normalise text line endings (* text=auto).", "ធ្វើឱ្យចុងបន្ទាត់អត្ថបទធម្មតា (* text=auto)។"),
      bo("scripts", true, "Force LF for shell scripts and CRLF for .bat/.cmd.", "បង្ខំ LF សម្រាប់ shell script និង CRLF សម្រាប់ .bat/.cmd។"),
      bo("binary", true, "Mark common images and archives as binary.", "សម្គាល់រូបភាព និងប័ណ្ណសារទូទៅជា binary។"),
      tx(
        "lfs",
        "",
        "Comma separated extensions for Git LFS, for example psd,zip,mp4.",
        "ផ្នែកបន្ថែមសម្រាប់ Git LFS បំបែកដោយក្បៀស ឧទាហរណ៍ psd,zip,mp4។",
      ),
      bo("locks", false, "Lock files: -diff and merge=binary hints.", "lock file៖ ជំនួយ -diff និង merge=binary។"),
      bo(
        "exportIgnore",
        false,
        "Keep tests and CI files out of git archive (export-ignore).",
        "រក្សាតេស្ត និងឯកសារ CI ចេញពី git archive (export-ignore)។",
      ),
    ],
    s: [{}, { lfs: "psd,zip", locks: true, exportIgnore: true }],
    run: (o) => {
      const L: string[] = ["# Generated .gitattributes"];
      if (o.bool("eol", true)) L.push("* text=auto");
      if (o.bool("scripts", true)) L.push("*.sh text eol=lf", "*.bat text eol=crlf", "*.cmd text eol=crlf", "*.ps1 text eol=crlf");
      if (o.bool("binary", true))
        L.push(...["png", "jpg", "jpeg", "gif", "ico", "pdf", "zip", "gz", "jar", "woff2"].map((e) => `*.${e} binary`));
      const lfs = listOpt(o, "lfs")
        .map((e) => e.replace(/^\*?\./, "").replace(/[^A-Za-z0-9_+-]/g, ""))
        .filter(Boolean);
      if (lfs.length) L.push("", "# Git LFS (run: git lfs install)", ...lfs.map((e) => `*.${e} filter=lfs diff=lfs merge=lfs -text`));
      if (o.bool("locks"))
        L.push(
          "",
          "# Lock files: do not show diffs, mark generated",
          "package-lock.json -diff linguist-generated",
          "yarn.lock -diff linguist-generated",
          "pnpm-lock.yaml -diff linguist-generated",
        );
      if (o.bool("exportIgnore"))
        L.push(
          "",
          "# Left out of git archive",
          "/tests export-ignore",
          "/.github export-ignore",
          ".gitattributes export-ignore",
          ".gitignore export-ignore",
        );
      return out(`${L.join("\n")}\n`, ".gitattributes", {});
    },
  }),

  "git-attributes-validator": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ATTR,
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Git Attributes",
    ov: [
      "Checks a .gitattributes for mistakes: negative or directory patterns, bad eol or text values, obsolete crlf, contradictory binary + text, duplicates.",
      "ពិនិត្យ .gitattributes រកកំហុស៖ លំនាំអវិជ្ជមាន ឬថត តម្លៃ eol ឬ text ខុស crlf ហួសសម័យ binary + text ផ្ទុយគ្នា ស្ទួន។",
    ],
    opts: [inp("Paste the contents of a .gitattributes file.", "បិទភ្ជាប់មាតិកាឯកសារ .gitattributes។")],
    s: [{ input: SAMPLE_ATTRS }, { input: "!*.png binary\nbuild/ -diff\n*.sh eol=unix\n*.txt text binary\n*.md crlf\n" }],
    run: (_o, text) => {
      const { lines, problems } = parseAttributes(clean(need(text)));
      return out(
        [
          problems.length ? `${problems.length} finding(s)` : `OK: ${lines.length} attribute line(s), no problems.`,
          ...problems.map((p) => `  line ${p.line} [${p.level}] ${p.message}`),
        ].join("\n"),
        "attributes-check.txt",
        { lines: lines.length, findings: problems.length },
      );
    },
  }),

  "git-attributes-pattern-tester": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ATTR,
    kh: "កម្មវិធីសាកល្បងលំនាំ Git Attributes",
    ov: [
      "Shows the attributes git assigns to each path from a .gitattributes (later lines win, binary expands to -diff -merge -text) and the line that set each.",
      "បង្ហាញលក្ខណៈដែល git ផ្តល់ទៅផ្លូវនីមួយៗពី .gitattributes (បន្ទាត់ក្រោយឈ្នះ binary ពង្រីកទៅ -diff -merge -text) និងបន្ទាត់ដែលកំណត់នីមួយៗ។",
    ],
    limPlus: [
      "User defined [attr] macros are not expanded; the built-in binary macro is.",
      "[attr] macro ដែលអ្នកប្រើកំណត់មិនត្រូវបានពង្រីកទេ មានតែ macro binary ដែលភ្ជាប់មកជាមួយ។",
    ],
    opts: [inp("Sections: === ATTRIBUTES === and === PATHS ===.", "ផ្នែក៖ === ATTRIBUTES === និង === PATHS ===។")],
    s: [
      { input: `=== ATTRIBUTES ===\n${SAMPLE_ATTRS}=== PATHS ===\nscripts/run.sh\nimg/logo.png\nsrc/app.js\npackage-lock.json\n` },
      { input: "=== ATTRIBUTES ===\n*.txt text eol=crlf\n*.txt -text\n=== PATHS ===\na.txt\n" },
    ],
    run: (_o, text) => {
      const s = splitSections(need(text), ["ATTRIBUTES", "PATHS"]);
      const { lines } = parseAttributes(clean(s.ATTRIBUTES));
      const paths = allLines(s.PATHS || " x", "paths")
        .map((p) => p.trim())
        .filter(Boolean);
      const L: string[] = [];
      for (const p of paths) {
        const a = evalAttributes(lines, p);
        L.push(
          `${p}`,
          ...(a.size ? [...a].map(([n, v]) => `    ${n}: ${showState(v.state)}   (line ${v.line})`) : ["    (no attributes)"]),
        );
      }
      return out(L.join("\n"), "attributes.txt", { paths: paths.length });
    },
  }),

  "git-line-ending-configuration-generator": mk({
    kind: "gen",
    refs: ["gitattributes", "git-config"],
    kh: "កម្មវិធីបង្កើតការកំណត់ចុងបន្ទាត់ Git",
    ov: [
      "Line ending setup for a team: a .gitattributes policy (enforced for everyone) and the per-user core.autocrlf / core.eol setting, with the safe steps to renormalise an existing repository.",
      "ការរៀបចំចុងបន្ទាត់សម្រាប់ក្រុម៖ គោលនយោបាយ .gitattributes (បង្ខំសម្រាប់អ្នកគ្រប់គ្នា) និងការកំណត់ core.autocrlf / core.eol ក្នុងមួយអ្នកប្រើ ជាមួយជំហានសុវត្ថិភាពដើម្បី renormalise repository ដែលមានស្រាប់។",
    ],
    opts: [
      se(
        "policy",
        ["lf-everywhere", "native", "crlf-windows-checkout"],
        "lf-everywhere",
        "lf-everywhere: LF in the working tree for all; native: each OS its own; crlf-windows-checkout: CRLF on Windows checkout only.",
        "lf-everywhere៖ LF សម្រាប់អ្នកគ្រប់គ្នា native៖ OS នីមួយៗ crlf-windows-checkout៖ CRLF តែពេល checkout លើ Windows។",
      ),
      se(
        "os",
        ["windows", "macos", "linux"],
        "windows",
        "Your operating system (for the per-user setting).",
        "ប្រព័ន្ធប្រតិបត្តិការរបស់អ្នក (សម្រាប់ការកំណត់ក្នុងមួយអ្នកប្រើ)។",
      ),
      bo(
        "renormalize",
        false,
        "Show the renormalise steps for an existing repository.",
        "បង្ហាញជំហាន renormalise សម្រាប់ repository ដែលមានស្រាប់។",
      ),
      SHELL,
    ],
    s: [
      { policy: "lf-everywhere", os: "windows" },
      { policy: "native", os: "linux", renormalize: true },
    ],
    run: (o) => {
      const pol = S(o, "policy", "lf-everywhere");
      const os = S(o, "os", "windows");
      const attrs =
        pol === "lf-everywhere"
          ? ["* text=auto eol=lf", "*.bat text eol=crlf", "*.png binary"]
          : pol === "native"
            ? ["* text=auto", "*.sh text eol=lf", "*.bat text eol=crlf", "*.png binary"]
            : ["* text=auto", "*.sh text eol=lf", "*.png binary"];
      const user =
        os === "windows"
          ? pol === "lf-everywhere"
            ? [G(o, "config", "--global", "core.autocrlf", "false"), note(o, "with eol=lf in .gitattributes the setting is not needed")]
            : [G(o, "config", "--global", "core.autocrlf", "true")]
          : [G(o, "config", "--global", "core.autocrlf", "input")];
      const renorm = o.bool("renormalize")
        ? [
            section2(o, "Renormalise an existing repository (do it alone, in its own commit)"),
            G(o, "status", "--short"),
            G(o, "add", "--renormalize", "."),
            G(o, "diff", "--cached", "--stat"),
            G(o, "commit", "-m", "Normalize line endings"),
            note(o, "add the commit to .git-blame-ignore-revs and: git config blame.ignoreRevsFile .git-blame-ignore-revs"),
          ]
        : [];
      return out(
        [
          note(o, "1. .gitattributes (commit it: it applies to everybody)"),
          ...attrs,
          "",
          note(o, "2. Per user"),
          ...user,
          "",
          note(o, "3. Check files"),
          G(o, "ls-files", "--eol"),
          ...renorm,
        ].join("\n"),
        "line-endings.sh",
        {},
      );
    },
  }),
};

const section2 = (o: Parameters<typeof note>[0], t: string): string => `\n${note(o, t)}`;
