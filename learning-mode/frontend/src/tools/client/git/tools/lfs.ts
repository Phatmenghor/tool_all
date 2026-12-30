/* Git LFS Tools (agent C), part 1: configuration, command generators, pointer viewer/validator. Text only; nothing contacts an LFS server. */
import { POINTER_VERSION, lfsPattern, objectPath, parsePointer, patterns } from "../core/c-lfs";
import { O, bo, destructive, inp, invalid, out, pathArg, q, refName, se, tool, tx, type GitTool } from "../core/c-kit";
import { humanBytes } from "../core/git-log";
import { lfsMoreTools } from "./lfs-more";

const REFS = ["git-lfs", "git-lfs-tutorial", "git-lfs-spec", "gitattributes"];
const PRESETS: Record<string, string[]> = {
  design: ["*.psd", "*.ai", "*.sketch", "*.fig", "*.xd"],
  media: ["*.mp4", "*.mov", "*.mp3", "*.wav", "*.png", "*.jpg"],
  archives: ["*.zip", "*.tar.gz", "*.7z", "*.jar"],
  data: ["*.parquet", "*.h5", "*.sqlite", "*.db", "*.bin"],
  "3d": ["*.fbx", "*.blend", "*.obj", "*.glb"],
  custom: [],
};
const urlOk = (v: string): string => {
  const s = v.trim();
  if (!s) return s;
  if (/\/\/[^/@\s]*:[^/@\s]*@|\/\/[^/@\s]+@/.test(s)) invalid("the LFS URL must not contain credentials; use a credential helper or SSH");
  if (!/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/[A-Za-z0-9._~%/-]*)?$/.test(s))
    invalid("the LFS URL must be an https URL without credentials, query or fragment");
  return s;
};

const config = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ Git LFS",
  kind: "gen",
  subj: [
    "a Git LFS setup: the .gitattributes tracking lines and an optional .lfsconfig",
    "ការដំឡើង Git LFS៖ បន្ទាត់តាមដាន .gitattributes និង .lfsconfig ស្រេចចិត្ត",
  ],
  options: [
    se("preset", Object.keys(PRESETS), "design", "File types to start from.", "ប្រភេទឯកសារសម្រាប់ចាប់ផ្តើម។"),
    tx(
      "extra",
      "",
      "Extra patterns, comma separated (for example *.iso, assets/raw/**).",
      "លំនាំបន្ថែម បំបែកដោយក្បៀស (ឧទាហរណ៍ *.iso, assets/raw/**)។",
    ),
    bo(
      "lockable",
      false,
      "Mark files lockable (binary files that cannot be merged).",
      "សម្គាល់ឯកសារថាអាចចាក់សោបាន (ឯកសារគោលពីរដែល merge មិនបាន)។",
    ),
    tx(
      "url",
      "",
      "Optional LFS server URL for .lfsconfig (https, no credentials).",
      "URL ម៉ាស៊ីនបម្រើ LFS ស្រេចចិត្តសម្រាប់ .lfsconfig (https គ្មានព័ត៌មានសម្ងាត់)។",
    ),
  ],
  samples: [{}, { preset: "custom", extra: "*.iso, assets/raw/**", lockable: true, url: "https://lfs.example.com/acme/repo" }],
  related: ["git-lfs-track-command-generator", "git-lfs-configuration-analyzer", "git-lfs-installation-command-generator"],
  refs: REFS,
  run: (o) => {
    const preset = o.choice("preset", Object.keys(PRESETS), "design");
    const extra = (o.str("extra", "") ?? "")
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((p) => lfsPattern(p, "extra"));
    const all = [...new Set([...PRESETS[preset], ...extra])];
    if (!all.length) invalid("choose a preset or add patterns");
    const lock = o.bool("lockable", false) ? " lockable" : "";
    const url = urlOk(o.str("url", "") ?? "");
    const t = [
      "# .gitattributes (commit this file before the large files)",
      ...all.map((p) => `${p} filter=lfs diff=lfs merge=lfs -text${lock}`),
    ];
    if (url) t.push("", "# .lfsconfig (committed, shared with the team; never put credentials in it)", "[lfs]", `\turl = ${url}`);
    t.push("", "# then", "git lfs install", "git add .gitattributes", 'git commit -m "chore: track large files with Git LFS"');
    return out(t.join("\n"), "lfs-config.txt");
  },
});

const install = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាដំឡើង Git LFS",
  kind: "cmd",
  subj: [
    "the commands that install Git LFS on your system and enable it for your user or one repository",
    "ពាក្យបញ្ជាដែលដំឡើង Git LFS លើប្រព័ន្ធរបស់អ្នក និងបើកវាសម្រាប់អ្នកប្រើ ឬ repository មួយ",
  ],
  options: [
    se("os", ["macos", "debian", "fedora", "arch", "windows", "alpine"], "macos", "Operating system.", "ប្រព័ន្ធប្រតិបត្តិការ។"),
    se(
      "scope",
      ["user", "repository"],
      "user",
      "Enable for your user (hooks in your global config) or for the current repository only.",
      "បើកសម្រាប់អ្នកប្រើ (hook ក្នុង config សកល) ឬសម្រាប់ repository បច្ចុប្បន្នតែប៉ុណ្ណោះ។",
    ),
    bo(
      "skipSmudge",
      false,
      "Do not download LFS files on checkout (useful in CI; fetch them later).",
      "កុំទាញយកឯកសារ LFS ពេល checkout (មានប្រយោជន៍ក្នុង CI៖ ទាញយកក្រោយ)។",
    ),
  ],
  samples: [{}, { os: "debian", scope: "repository", skipSmudge: true }],
  related: ["git-lfs-configuration-generator", "git-lfs-track-command-generator", "git-installation-command-generator"],
  refs: ["git-lfs", "git-lfs-tutorial", "git-download"],
  run: (o) => {
    const os = o.choice("os", ["macos", "debian", "fedora", "arch", "windows", "alpine"] as const, "macos");
    const pm = {
      macos: "brew install git-lfs",
      debian: "sudo apt-get update && sudo apt-get install git-lfs",
      fedora: "sudo dnf install git-lfs",
      arch: "sudo pacman -S git-lfs",
      windows: "winget install GitHub.GitLFS   # Git for Windows already includes Git LFS",
      alpine: "apk add git-lfs",
    }[os];
    const repo = o.choice("scope", ["user", "repository"] as const, "user") === "repository";
    const skip = o.bool("skipSmudge", false);
    return out(
      [
        "# 1. install the program (needs Git 1.8.2 or newer)",
        pm,
        "",
        `# 2. enable the Git hooks and filters${repo ? " for this repository only" : " for your user"}`,
        `git lfs install${repo ? " --local" : ""}${skip ? " --skip-smudge" : ""}`,
        "",
        "# 3. check",
        "git lfs version",
        "git lfs env | head -n 5",
        ...(skip ? ["", "# files stay as small pointer files until you run:", "git lfs pull"] : []),
      ].join("\n"),
      "lfs-install.sh",
    );
  },
});

const track = (kind: "track" | "untrack"): GitTool =>
  tool({
    kh: kind === "track" ? "កម្មវិធីបង្កើតពាក្យបញ្ជា git lfs track" : "កម្មវិធីបង្កើតពាក្យបញ្ជា git lfs untrack",
    kind: "cmd",
    subj:
      kind === "track"
        ? [
            "git lfs track commands for file patterns, and the commit that records them",
            "ពាក្យបញ្ជា git lfs track សម្រាប់លំនាំឯកសារ និង commit ដែលកត់ត្រាវា",
          ]
        : [
            "git lfs untrack commands and the safe way to turn existing files back into normal blobs",
            "ពាក្យបញ្ជា git lfs untrack និងវិធីសុវត្ថិភាពដើម្បីប្រែឯកសារដែលមានស្រាប់ត្រឡប់ជា blob ធម្មតា",
          ],
    options: [
      tx("patterns", "*.psd, *.zip", "Patterns, comma separated.", "លំនាំ បំបែកដោយក្បៀស។"),
      ...(kind === "track"
        ? [
            bo("lockable", false, "Add --lockable.", "បន្ថែម --lockable។"),
            bo("literal", false, "Treat each value as a literal file name (--filename).", "ចាត់ទុកតម្លៃនីមួយៗជាឈ្មោះឯកសារពិត (--filename)។"),
          ]
        : []),
      O.shell(),
    ],
    samples: [
      {},
      kind === "track" ? { patterns: "assets/**/*.png", lockable: true, shell: "powershell" } : { patterns: "*.zip", shell: "bash" },
    ],
    related: [
      "git-lfs-configuration-generator",
      kind === "track" ? "git-lfs-untrack-command-generator" : "git-lfs-track-command-generator",
      "git-lfs-tracking-pattern-tester",
    ],
    refs: REFS,
    run: (o) => {
      const qq = q(o.choice("shell", ["bash", "powershell"] as const, "bash"));
      const ps = patterns(o.str("patterns", "*.psd, *.zip") ?? "");
      const flags =
        kind === "track" ? `${o.bool("lockable", false) ? " --lockable" : ""}${o.bool("literal", false) ? " --filename" : ""}` : "";
      const t = ps.map((p) => `git lfs ${kind}${flags} ${qq(p)}`);
      if (kind === "track")
        return out(
          [
            ...t,
            "git add .gitattributes",
            'git commit -m "chore: track files with Git LFS"',
            "",
            "# Files that are already committed stay normal blobs. To move them into LFS without rewriting history:",
            "git add --renormalize .",
            'git commit -m "chore: convert tracked files to Git LFS pointers"',
            "# (to also convert old history, use the migration tools: that rewrites commits)",
          ].join("\n"),
          "lfs-track.sh",
        );
      return out(
        [
          ...t,
          "git add .gitattributes",
          'git commit -m "chore: stop tracking with Git LFS"',
          "",
          "# Existing pointer files become normal files again, in a new commit (history is not rewritten):",
          "git add --renormalize .",
          'git commit -m "chore: store former LFS files as normal blobs"',
          "",
          "# The old versions stay in LFS storage and in history. Removing them from history needs git lfs migrate export, which rewrites commits.",
        ].join("\n"),
        "lfs-untrack.sh",
      );
    },
  });

const listCmd = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git lfs ls-files",
  kind: "cmd",
  subj: [
    "a git lfs ls-files command to list tracked files with sizes or as JSON",
    "ពាក្យបញ្ជា git lfs ls-files ដើម្បីរាយឯកសារដែលបានតាមដានជាមួយទំហំ ឬជា JSON",
  ],
  options: [
    tx("ref", "", "Optional revision (branch, tag or commit) to list.", "revision ស្រេចចិត្ត (branch, tag ឬ commit) ដែលត្រូវរាយ។"),
    bo("size", true, "Show sizes (-s).", "បង្ហាញទំហំ (-s)។"),
    bo("long", false, "Show the full oid (-l).", "បង្ហាញ oid ពេញ (-l)។"),
    bo("nameOnly", false, "Names only (-n).", "ឈ្មោះតែប៉ុណ្ណោះ (-n)។"),
    bo("all", false, "All references (--all).", "គ្រប់ reference (--all)។"),
    bo("json", false, "JSON output (--json).", "លទ្ធផល JSON (--json)។"),
  ],
  samples: [{}, { ref: "origin/main", size: false, nameOnly: true, json: false }],
  related: ["git-lfs-file-size-analyzer", "git-lfs-fetch-command-generator", "git-lfs-pointer-file-viewer"],
  refs: REFS,
  run: (o) => {
    const ref = (o.str("ref", "") ?? "").trim();
    const f = [
      o.bool("size", true) ? "-s" : "",
      o.bool("long", false) ? "-l" : "",
      o.bool("nameOnly", false) ? "-n" : "",
      o.bool("all", false) ? "--all" : "",
      o.bool("json", false) ? "--json" : "",
    ].filter(Boolean);
    return out(`git lfs ls-files ${f.join(" ")}${ref ? ` ${refName(ref, "ref")}` : ""}`.replace(/\s+/g, " ").trim(), "lfs-ls-files.sh");
  },
});

const fetchCmd = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git lfs fetch",
  kind: "cmd",
  subj: [
    "a git lfs fetch command (download objects into the local LFS cache without changing the working tree)",
    "ពាក្យបញ្ជា git lfs fetch (ទាញយកវត្ថុចូល cache LFS ក្នុងម៉ាស៊ីនដោយមិនផ្លាស់ប្តូរ working tree)",
  ],
  options: [
    O.remote(),
    tx("refs", "main", "Branches or tags to fetch, comma separated.", "branch ឬ tag ដែលត្រូវទាញយក បំបែកដោយក្បៀស។"),
    bo("all", false, "Fetch every reference (--all): can be very large.", "ទាញយកគ្រប់ reference (--all)៖ អាចធំខ្លាំង។"),
    bo("recent", false, "Also fetch recent branches and tags (--recent).", "ទាញយក branch និង tag ថ្មីៗផងដែរ (--recent)។"),
    tx("include", "", "Include paths (-I), comma separated.", "ផ្លូវដែលរួមបញ្ចូល (-I) បំបែកដោយក្បៀស។"),
    tx("exclude", "", "Exclude paths (-X), comma separated.", "ផ្លូវដែលមិនរួមបញ្ចូល (-X) បំបែកដោយក្បៀស។"),
  ],
  samples: [{}, { remote: "upstream", refs: "main, v2.0", recent: true, include: "assets/**", exclude: "assets/raw/**" }],
  related: ["git-lfs-pull-command-generator", "git-lfs-push-command-generator", "git-lfs-bandwidth-calculator"],
  refs: REFS,
  run: (o) => {
    const remote = refName(o.str("remote", "origin") ?? "origin", "remote");
    const all = o.bool("all", false);
    const refs = all ? [] : (o.str("refs", "main") ?? "").split(",").map((s) => refName(s.trim(), "ref"));
    const inc = (o.str("include", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((p) => pathArg(p, "include"));
    const exc = (o.str("exclude", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((p) => pathArg(p, "exclude"));
    return out(
      [
        "git lfs fetch" +
          (all ? " --all" : "") +
          (o.bool("recent", false) ? " --recent" : "") +
          (inc.length ? ` --include=${q("bash")(inc.join(","))}` : "") +
          (exc.length ? ` --exclude=${q("bash")(exc.join(","))}` : "") +
          ` ${remote}${refs.length ? ` ${refs.join(" ")}` : ""}`,
        "# to also update the files in your working tree:",
        "git lfs checkout",
      ].join("\n"),
      "lfs-fetch.sh",
    );
  },
});

const pullCmd = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git lfs pull",
  kind: "cmd",
  subj: [
    "a git lfs pull command (fetch and check out the real files, optionally only some paths)",
    "ពាក្យបញ្ជា git lfs pull (ទាញយក និង checkout ឯកសារពិត ជាជម្រើសតែមួយចំនួនផ្លូវ)",
  ],
  options: [
    O.remote(),
    tx("include", "", "Include paths (-I), comma separated.", "ផ្លូវដែលរួមបញ្ចូល (-I) បំបែកដោយក្បៀស។"),
    tx("exclude", "", "Exclude paths (-X), comma separated.", "ផ្លូវដែលមិនរួមបញ្ចូល (-X) បំបែកដោយក្បៀស។"),
  ],
  samples: [{}, { remote: "origin", include: "assets/hero/**", exclude: "**/*.psd" }],
  related: ["git-lfs-fetch-command-generator", "git-lfs-push-command-generator", "git-lfs-troubleshooting-tool"],
  refs: REFS,
  run: (o) => {
    const split = (n: string) =>
      (o.str(n, "") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((p) => pathArg(p, n));
    const inc = split("include");
    const exc = split("exclude");
    return out(
      [
        "git lfs pull" +
          (inc.length ? ` --include=${q("bash")(inc.join(","))}` : "") +
          (exc.length ? ` --exclude=${q("bash")(exc.join(","))}` : "") +
          ` ${refName(o.str("remote", "origin") ?? "origin", "remote")}`,
        "# equivalent to: git lfs fetch + git lfs checkout",
      ].join("\n"),
      "lfs-pull.sh",
    );
  },
});

const pushCmd = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git lfs push",
  kind: "cmd",
  subj: ["a git lfs push command (upload LFS objects, dry run first)", "ពាក្យបញ្ជា git lfs push (ផ្ទុកឡើងវត្ថុ LFS ដំបូងដោយ dry run)"],
  options: [
    O.remote(),
    tx("branch", "main", "Branch whose objects to upload.", "branch ដែលវត្ថុរបស់វាត្រូវផ្ទុកឡើង។"),
    bo("all", false, "Upload the objects of every reference (--all).", "ផ្ទុកឡើងវត្ថុនៃគ្រប់ reference (--all)។"),
  ],
  samples: [{}, { remote: "backup", branch: "release/1.0", all: true }],
  related: ["git-lfs-fetch-command-generator", "git-lfs-pull-command-generator", "git-lfs-troubleshooting-tool"],
  refs: REFS,
  run: (o) => {
    const remote = refName(o.str("remote", "origin") ?? "origin", "remote");
    const all = o.bool("all", false);
    const br = refName(o.str("branch", "main") ?? "main", "branch");
    const target = all ? `--all ${remote}` : `${remote} ${br}`;
    return out(
      [
        `# 1. dry run: lists what would be uploaded`,
        `git lfs push --dry-run ${target}`,
        "",
        "# 2. upload",
        `git lfs push ${target}`,
        "",
        "# A normal git push uploads LFS objects too (pre-push hook); this is for uploading without pushing commits.",
      ].join("\n"),
      "lfs-push.sh",
    );
  },
});

const prune = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git lfs prune",
  kind: "guard",
  subj: ["a git lfs prune (delete old LFS objects from your local cache)", "git lfs prune (លុបវត្ថុ LFS ចាស់ពី cache ក្នុងម៉ាស៊ីនរបស់អ្នក)"],
  options: [
    O.remote(),
    bo(
      "verifyRemote",
      true,
      "Only delete objects that exist on the remote (--verify-remote).",
      "លុបតែវត្ថុដែលមាននៅលើ remote (--verify-remote)។",
    ),
    O.confirm(),
  ],
  samples: [{}, { remote: "upstream", verifyRemote: false, confirm: true }],
  related: ["git-lfs-storage-usage-calculator", "git-lfs-fetch-command-generator", "git-garbage-collection-command-generator"],
  refs: REFS,
  run: (o) => {
    const remote = refName(o.str("remote", "origin") ?? "origin", "remote");
    const v = o.bool("verifyRemote", true) ? " --verify-remote" : "";
    return out(
      destructive({
        title: "git lfs prune deletes LFS objects from the local cache (.git/lfs/objects)",
        lost: "local copies of old LFS objects that are not needed by recent commits (the default keeps the current checkout, unpushed commits and recent refs)",
        recover: `re-download with git lfs fetch ${remote} when the remote still has them; objects that exist only locally (never pushed) are gone for good`,
        preview: [
          `git ${v && remote !== "origin" ? `-c lfs.pruneremotetocheck=${remote} ` : ""}lfs prune --dry-run --verbose${v}`,
          `git lfs push --dry-run --all ${remote}   # anything listed here is not on the remote yet`,
          "du -sh .git/lfs",
        ],
        backup: [`git lfs push --all ${remote}   # make sure the remote has every object first`],
        // --verify-remote checks "origin" unless lfs.pruneremotetocheck names another remote.
        command: [...(v && remote !== "origin" ? [`git config lfs.pruneremotetocheck ${remote}`] : []), `git lfs prune${v}`],
        confirm: o.bool("confirm", false),
      }),
      "lfs-prune.sh",
    );
  },
});

const pointerView = tool({
  kh: "កម្មវិធីមើលឯកសារ pointer របស់ Git LFS",
  kind: "analyze",
  subj: [
    "a Git LFS pointer file: version, hash algorithm, oid, size and where the real object lives",
    "ឯកសារ pointer របស់ Git LFS៖ ជំនាន់ ក្បួនដោះស្រាយ hash oid ទំហំ និងកន្លែងដែលវត្ថុពិតនៅ",
  ],
  input: true,
  options: [
    inp(
      "Paste the content of a pointer file (the few lines Git stores instead of the large file).",
      "បិទភ្ជាប់មាតិកានៃឯកសារ pointer (ពីរបីបន្ទាត់ដែល Git រក្សាទុកជំនួសឯកសារធំ)។",
    ),
  ],
  samples: [
    { input: `version ${POINTER_VERSION}\noid sha256:4d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393\nsize 12345\n` },
    {
      input:
        `version ${POINTER_VERSION}\next-0-foo sha256:d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e23930\noid sha256:4d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393\nsize 7340032\n`.replace(
          "ext-0-foo sha256:d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e23930",
          "ext-0-foo 0:sha256:d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393",
        ),
    },
  ],
  related: ["git-lfs-pointer-file-validator", "git-lfs-file-size-analyzer", "git-lfs-troubleshooting-tool"],
  refs: ["git-lfs-spec", "git-lfs"],
  run: (_o, text) => {
    const p = parsePointer(text);
    return out(
      [
        `Version: ${p.version || "(missing)"}`,
        `Hash: ${p.algo || "?"}`,
        `Object id: ${p.oid || "(missing)"}`,
        `Size: ${p.size === null ? "(missing)" : `${p.size} bytes (${humanBytes(p.size)})`}`,
        ...p.extensions.map((e) => `Extension ${e.n}: ${e.name} (priority ${e.priority}, oid ${e.oid})`),
        p.oid.length === 64 ? `Local object: ${objectPath(p.oid)}` : "",
        "",
        p.problems.length ? `Problems: ${p.problems.length} (see the validator)` : "Looks like a valid pointer file.",
      ]
        .filter(Boolean)
        .join("\n"),
      "lfs-pointer.txt",
      { problems: p.problems.length },
    );
  },
});
const pointerValidate = tool({
  kh: "កម្មវិធីផ្ទៀងផ្ទាត់ឯកសារ pointer របស់ Git LFS",
  kind: "analyze",
  subj: [
    "a Git LFS pointer file against the v1 spec (key order, oid format, size, line endings)",
    "ឯកសារ pointer របស់ Git LFS ធៀបនឹងលក្ខណៈ v1 (លំដាប់ key ទម្រង់ oid ទំហំ ចុងបន្ទាត់)",
  ],
  input: true,
  options: [inp("Paste the pointer file exactly as stored.", "បិទភ្ជាប់ឯកសារ pointer ដូចដែលបានរក្សាទុក។")],
  samples: [
    { input: `version ${POINTER_VERSION}\noid sha256:4d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393\nsize 12345\n` },
    { input: `oid sha256:ABC\nsize twelve\nversion ${POINTER_VERSION}` },
  ],
  related: ["git-lfs-pointer-file-viewer", "git-lfs-troubleshooting-tool", "git-lfs-configuration-analyzer"],
  refs: ["git-lfs-spec", "git-lfs"],
  run: (_o, text) => {
    const p = parsePointer(text);
    return out(
      p.problems.length
        ? [`INVALID: ${p.problems.length} problem(s)`, ...p.problems.map((x) => `- ${x}`)].join("\n")
        : "VALID: the text follows the Git LFS pointer file spec v1.",
      "lfs-pointer-check.txt",
      { problems: p.problems.length },
    );
  },
});
export const lfsTools: Record<string, GitTool> = {
  "git-lfs-configuration-generator": config,
  "git-lfs-installation-command-generator": install,
  "git-lfs-track-command-generator": track("track"),
  "git-lfs-untrack-command-generator": track("untrack"),
  "git-lfs-file-list-command-generator": listCmd,
  "git-lfs-fetch-command-generator": fetchCmd,
  "git-lfs-pull-command-generator": pullCmd,
  "git-lfs-push-command-generator": pushCmd,
  "git-lfs-prune-command-generator": prune,
  "git-lfs-pointer-file-viewer": pointerView,
  "git-lfs-pointer-file-validator": pointerValidate,
  ...lfsMoreTools,
};
