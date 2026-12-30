/* Git Repository Tools part 3 (agent A): sparse checkout, cleanup planner, object inspector and integrity check. */
import { gitLine, quoteArg, type Shell } from "../core/git-cli";
import { bo, c, destructive, fail, inp, line, mk, multi, need, out, readLines, se, tx, type GitTool } from "../core/git-common";
import {} from "../core/git-url";
import { sha1Hex, sha256Hex } from "../core/b-sha";

const R = ["git-init", "git-clone", "git-cli"];
const SH = (o: { choice: <T extends string>(n: string, c: readonly T[], d: T) => T }): Shell =>
  o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
const g = (sh: Shell, ...a: string[]): string => gitLine(a, sh);
const sparse = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Sparse Checkout",
  ov: [
    "Generates sparse checkout commands (cone mode) to work with only some directories of a large repository, plus how to add, list and disable it.",
    "បង្កើតពាក្យបញ្ជា sparse checkout (របៀប cone) ដើម្បីធ្វើការជាមួយតែថតមួយចំនួននៃ repository ធំ ជាមួយរបៀបបន្ថែម រាយ និងបិទវា។",
  ],
  opts: [
    tx("dirs", "services/api\ndocs", "Directories to keep, one per line.", "ថតដែលត្រូវរក្សា មួយក្នុងមួយបន្ទាត់។"),
    bo("cone", true, "Cone mode (directories only, fast; recommended).", "របៀប cone (ថតតែប៉ុណ្ណោះ លឿន ណែនាំ)។"),
  ],
  s: [{ dirs: "services/api\ndocs" }, { dirs: "src/ui", cone: false }],
  refs: [...R, "git-sparse-checkout"],
  run: (o) => {
    const d = multi(o, "dirs")
      .split("\n")
      .map((x) => x.trim().replace(/\/+$/, ""))
      .filter(Boolean);
    if (!d.length) fail("emptyInput", { name: "dirs" });
    for (const x of d)
      if (x.startsWith("-") || (x.startsWith("/") && o.bool("cone", true)) || x.includes("..")) fail("aBadValue", { name: "dirs" });
    const cone = o.bool("cone", true);
    return out(
      [
        gitLine(["sparse-checkout", "init", ...(cone ? ["--cone"] : ["--no-cone"])], "bash"),
        gitLine(["sparse-checkout", "set", ...d], "bash"),
        "",
        "git sparse-checkout list",
        gitLine(["sparse-checkout", "add", "another/dir"], "bash"),
        "",
        "# Back to everything",
        "git sparse-checkout disable",
        "",
        cone
          ? "# cone mode keeps the files at the root and the listed directories (and their subdirectories)."
          : "# non-cone patterns are slower and deprecated in newer Git; prefer cone mode.",
      ].join("\n"),
      "git-sparse.txt",
    );
  },
});

const cleanup = mk({
  kind: "gen",
  kh: "ឧបករណ៍រៀបចំផែនការសម្អាត Git Repository",
  ov: [
    "Plans a repository cleanup in safe steps: see what is there (count-objects, clean dry run), repack with gc, and only after confirmation expire the reflog and prune unreachable objects, which cannot be undone.",
    "រៀបចំផែនការសម្អាត repository ជាជំហានសុវត្ថិភាព៖ មើលអ្វីដែលមាន (count-objects, clean dry run) repack ដោយ gc ហើយតែបន្ទាប់ពីបញ្ជាក់ទើបផុតកំណត់ reflog និង prune object ដែលមិនអាចចូលដល់ ដែលមិនអាចត្រឡប់វិញបាន។",
  ],
  limPlus: [
    "Pruning removes the safety net of the reflog: lost commits can no longer be recovered.",
    "ការ prune លុបសំណាញ់សុវត្ថិភាពនៃ reflog៖ commit ដែលបាត់មិនអាចស្តារបានទៀតទេ។",
  ],
  opts: [
    bo("untracked", false, "Also plan removal of untracked files (dry run first).", "ក៏រៀបចំផែនការលុបឯកសារ untracked ផងដែរ (dry run មុន)។"),
    c("confirm"),
    c("shell"),
  ],
  s: [{}, { untracked: true, confirm: true }],
  refs: [...R, "git-gc", "git-clean"],
  run: (o) => {
    const sh = SH(o);
    const L = [
      "# 1. Look (read-only)",
      g(sh, "count-objects", "-vH"),
      g(sh, "status", "--short"),
      ...(o.bool("untracked") ? [g(sh, "clean", "--dry-run", "-d")] : []),
      "",
      "# 2. Safe maintenance (no history is lost)",
      g(sh, "gc"),
      g(sh, "remote", "prune", "origin"),
      g(sh, "worktree", "prune"),
      "",
    ];
    L.push(
      destructive({
        warn: "reflog expire plus gc --prune=now permanently deletes unreachable commits (dropped stashes, abandoned branches, amended commits). The reflog is the only way back and it is erased.",
        preview: [g(sh, "fsck", "--unreachable", "--no-reflogs"), g(sh, "reflog", "--date=iso")],
        backup: [g(sh, "bundle", "create", "before-prune.bundle", "--all")],
        command: [
          g(sh, "reflog", "expire", "--expire=now", "--all"),
          g(sh, "gc", "--prune=now", "--aggressive"),
          ...(o.bool("untracked") ? [g(sh, "clean", "--force", "-d")] : []),
        ],
        confirm: o.bool("confirm"),
        recover: "restore from before-prune.bundle (git clone before-prune.bundle)",
      }),
    );
    return out(L.join("\n"), "git-cleanup.txt");
  },
});

const objectInspector = mk({
  kind: "parse",
  kh: "ឧបករណ៍ពិនិត្យ Object របស់ Git",
  sensitive: true,
  ov: [
    "Computes the object id Git would give to pasted content (blob, SHA-1 or SHA-256) or reads git cat-file -p output of a tree (mode, type, hash, name) or a commit, and explains the fields.",
    "គណនា object id ដែល Git នឹងផ្តល់ឲ្យមាតិកាដែលបានបិទភ្ជាប់ (blob, SHA-1 ឬ SHA-256) ឬអានលទ្ធផល git cat-file -p នៃ tree (mode ប្រភេទ hash ឈ្មោះ) ឬ commit ហើយពន្យល់វាល។",
  ],
  limPlus: [
    "Content is hashed as UTF-8 text with LF line endings exactly as pasted; files with CRLF or binary data need git hash-object.",
    "មាតិកាត្រូវបាន hash ជាអត្ថបទ UTF-8 ដូចដែលបានបិទភ្ជាប់ ឯកសារ CRLF ឬទិន្នន័យ binary ត្រូវការ git hash-object។",
  ],
  opts: [
    { ...inp("Content to hash, or git cat-file -p output.", "មាតិកាដែលត្រូវ hash ឬលទ្ធផល git cat-file -p។"), required: false },
    se("mode", ["hash-blob", "read-tree", "read-commit"], "hash-blob", "What to do with the input.", "អ្វីដែលត្រូវធ្វើជាមួយធាតុចូល។"),
    se("algorithm", ["sha1", "sha256"], "sha1", "Object format of the repository.", "ទ្រង់ទ្រាយ object របស់ repository។"),
  ],
  input: true,
  s: [
    { input: "hello\n", mode: "hash-blob" },
    { input: `100644 blob ${"a".repeat(40)}\tREADME.md\n040000 tree ${"b".repeat(40)}\tsrc`, mode: "read-tree" },
  ],
  refs: [...R, "git-internals", "git-cat-file"],
  run: (o, text) => {
    const mode = o.str("mode", "hash-blob");
    const t = mode === "hash-blob" ? text : need(text);
    if (mode === "hash-blob") {
      if (t.length > 2_000_000) fail("inputTooLarge", { limit: 2_000_000 });
      const body = new TextEncoder().encode(t);
      const head = new TextEncoder().encode(`blob ${body.length}\0`);
      const all = new Uint8Array(head.length + body.length);
      all.set(head);
      all.set(body, head.length);
      const id = o.str("algorithm", "sha1") === "sha256" ? sha256Hex(all) : sha1Hex(all);
      return out(
        [
          `blob ${body.length} bytes`,
          `object id (${o.str("algorithm", "sha1")}): ${id}`,
          "",
          `Same as: printf %s ${quoteArg(t, "bash")} | git hash-object --stdin`,
          "Git hashes the header 'blob <size>' + NUL + the content.",
        ].join("\n"),
        "git-object.txt",
      );
    }
    if (mode === "read-tree") {
      const rows = readLines(t)
        .map((l) => /^(\d{6}) (\w+) ([0-9a-f]{40,64})\s+(?:\d+|-)?\t?(.+)$/.exec(l) ?? /^(\d{6}) (\w+) ([0-9a-f]{40,64})\t(.+)$/.exec(l))
        .filter((m): m is RegExpExecArray => m !== null);
      if (!rows.length) fail("aNothing", { expected: "git cat-file -p <tree> output" });
      const kind: Record<string, string> = {
        "100644": "file",
        "100755": "executable file",
        "120000": "symbolic link",
        "040000": "directory",
        "160000": "submodule (commit)",
      };
      return out(rows.map((m) => `${m[1]} ${kind[m[1]] ?? "?"}  ${m[2]}  ${m[3].slice(0, 12)}  ${m[4]}`).join("\n"), "git-object.txt");
    }
    const get = (k: string) => new RegExp(`^${k} (.*)$`, "m").exec(t)?.[1] ?? "";
    if (!get("tree")) fail("aNothing", { expected: "git cat-file -p <commit> output" });
    return out(
      [
        `tree       ${get("tree")}  (the snapshot of the whole project)`,
        `parent(s)  ${[...t.matchAll(/^parent (.*)$/gm)].map((m) => m[1].slice(0, 12)).join(", ") || "none (root commit)"}`,
        `author     ${get("author")}`,
        `committer  ${get("committer")}`,
        `message    ${t.split("\n\n").slice(1).join("\n\n").split("\n")[0]}`,
      ].join("\n"),
      "git-object.txt",
    );
  },
});

const integrity = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការត្រួតពិនិត្យភាពសុចរិតរបស់ Git",
  ov: [
    "Generates read-only integrity checks: git fsck (full and strict), connectivity, bundle and pack verification and a count-objects report, with how to read the result and what to do on errors.",
    "បង្កើតការត្រួតពិនិត្យភាពសុចរិតដែលអានតែប៉ុណ្ណោះ៖ git fsck (ពេញលេញ និងតឹងរ៉ឹង) ការតភ្ជាប់ ការផ្ទៀងផ្ទាត់ bundle និង pack និងរបាយការណ៍ count-objects ជាមួយរបៀបអានលទ្ធផល និងអ្វីដែលត្រូវធ្វើពេលមានកំហុស។",
  ],
  opts: [
    bo("strict", true, "Add --strict (stricter object format checks).", "បន្ថែម --strict (ការត្រួតពិនិត្យទ្រង់ទ្រាយ object តឹងរ៉ឹងជាង)។"),
    tx("bundle", "", "A bundle file to verify; empty = skip.", "ឯកសារ bundle ដែលត្រូវផ្ទៀងផ្ទាត់ ទទេ = រំលង។"),
    c("shell"),
  ],
  s: [{}, { strict: false, bundle: "app-backup.bundle" }],
  refs: [...R, "git-fsck"],
  run: (o) => {
    const sh = SH(o);
    const b = line(o, "bundle");
    if (b.startsWith("-")) fail("aOptionStart", { name: "bundle" });
    return out(
      [
        "# All of these only read",
        g(sh, "fsck", "--full", ...(o.bool("strict", true) ? ["--strict"] : [])),
        g(sh, "fsck", "--connectivity-only"),
        g(sh, "count-objects", "-vH"),
        "# every pack file",
        sh === "bash"
          ? 'for p in .git/objects/pack/*.idx; do git verify-pack -v "$p" | tail -n 5; done'
          : g(sh, "verify-pack", "-v", ".git/objects/pack/<name>.idx"),
        ...(b ? [g(sh, "bundle", "verify", b)] : []),
        "",
        "# Reading the result: no output (or only 'dangling ...') is fine. 'missing', 'broken link' or 'corrupt' means damaged objects:",
        "#  1. copy .git elsewhere first",
        "#  2. git fetch origin  (refetches missing objects from the remote)",
        "#  3. otherwise clone again and copy over unpushed work (git format-patch / git bundle).",
      ].join("\n"),
      "git-integrity.txt",
    );
  },
});

export const repositoryExtraTools: Record<string, GitTool> = {
  "git-sparse-checkout-generator": sparse,
  "git-repository-cleanup-planner": cleanup,
  "git-repository-object-inspector": objectInspector,
  "git-repository-integrity-check-generator": integrity,
};
