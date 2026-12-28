/* Git LFS Tools, part 2: size analysis, storage and bandwidth maths, migration, configuration analysis, pattern tester and troubleshooting. */
import { lfsStateOf, parseAttributes, parseSizes, patterns } from "../core/c-lfs";
import { O, destructive, inp, invalid, lines, nu, out, refName, se, tool, tx, type GitTool } from "../core/c-kit";
import { humanBytes } from "../core/git-log";
import { maskUrl } from "../core/git-url";

const MB = 1_000_000;

const sizeAnalyzer = tool({
  kh: "កម្មវិធីវិភាគទំហំឯកសារ Git LFS",
  kind: "analyze",
  subj: [
    "file sizes from git ls-tree -r -l HEAD, git lfs ls-files -s or plain `bytes path` lines, and suggests what belongs in Git LFS",
    "ទំហំឯកសារពី git ls-tree -r -l HEAD, git lfs ls-files -s ឬបន្ទាត់ `bytes path` ធម្មតា ហើយណែនាំអ្វីដែលគួរស្ថិតក្នុង Git LFS",
  ],
  input: true,
  options: [
    inp(
      "Paste git ls-tree -r -l HEAD (best), git lfs ls-files -s, or lines like `1048576 assets/a.psd`.",
      "បិទភ្ជាប់ git ls-tree -r -l HEAD (ល្អបំផុត) git lfs ls-files -s ឬបន្ទាត់ដូច `1048576 assets/a.psd`។",
    ),
    nu("thresholdMb", 1, 0.1, 10000, "Files above this size (MB) are LFS candidates.", "ឯកសារធំជាងទំហំនេះ (MB) ជាបេក្ខជន LFS។"),
    nu("top", 10, 1, 200, "Rows in the largest-files list.", "ចំនួនជួរក្នុងបញ្ជីឯកសារធំបំផុត។"),
  ],
  samples: [
    {
      input:
        "100644 blob 1111111111111111111111111111111111111111  52428800\tassets/hero.psd\n100644 blob 2222222222222222222222222222222222222222    2048\tsrc/app.ts\n100644 blob 3333333333333333333333333333333333333333  8388608\tassets/intro.mp4\n100644 blob 4444444444444444444444444444444444444444  3145728\tdata/seed.sqlite",
    },
    { input: "734003200 build/installer.zip\n1200 README.md\n2097152 docs/diagram.png", thresholdMb: 2, top: 2 },
  ],
  related: ["git-lfs-configuration-generator", "git-lfs-storage-usage-calculator", "git-large-file-validation-hook-generator"],
  refs: ["git-ls-files", "git-lfs", "git-count-objects"],
  run: (o, text) => {
    const files = parseSizes(lines(text));
    if (!files.length) invalid("no file sizes found");
    const th = o.num("thresholdMb", 1, 0.1, 10000) * MB;
    const total = files.reduce((a, f) => a + f.size, 0);
    const big = files.filter((f) => f.size >= th).sort((a, b) => b.size - a.size);
    const ext = new Map<string, number>();
    for (const f of big) {
      const m = /\.[A-Za-z0-9]+$/.exec(f.path);
      const k = m ? `*${m[0].toLowerCase()}` : f.path;
      ext.set(k, (ext.get(k) ?? 0) + f.size);
    }
    const top = [...files].sort((a, b) => b.size - a.size).slice(0, o.int("top", 10, 1, 200));
    return out(
      [
        `${files.length} files, ${humanBytes(total)} in total`,
        `${big.length} files above ${humanBytes(th)} (${humanBytes(big.reduce((a, f) => a + f.size, 0))})`,
        "",
        "Largest files",
        ...top.map((f) => `${humanBytes(f.size).padStart(10)}  ${f.path}`),
        "",
        "Suggested LFS patterns (by extension, largest first)",
        ...[...ext]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10)
          .map(([k, s]) => `git lfs track '${k}'   # ${humanBytes(s)}`),
        "",
        "Only new commits benefit. Files already in history stay there until you migrate (that rewrites commits).",
      ].join("\n"),
      "lfs-sizes.txt",
      { files: files.length },
    );
  },
});

const storage = tool({
  kh: "កម្មវិធីគណនាការប្រើប្រាស់ទំហំផ្ទុក Git LFS",
  kind: "gen",
  subj: [
    "Git LFS storage growth from file count, size and how often files change",
    "កំណើនទំហំផ្ទុក Git LFS ពីចំនួនឯកសារ ទំហំ និងភាពញឹកញាប់នៃការផ្លាស់ប្តូរ",
  ],
  extra: [
    "It multiplies your own figures. Compression, deduplication and the quota rules of your host are not modelled.",
    "វាគុណតួលេខរបស់អ្នកផ្ទាល់។ ការបង្ហាប់ ការលុបស្ទួន និងច្បាប់កូតារបស់ host មិនត្រូវបានគណនាទេ។",
  ],
  options: [
    nu("files", 200, 1, 10_000_000, "Number of large files.", "ចំនួនឯកសារធំ។"),
    nu("sizeMb", 25, 0.001, 1_000_000, "Average size of one file in MB.", "ទំហំមធ្យមនៃឯកសារមួយជា MB។"),
    nu("versions", 6, 1, 10000, "Stored versions of each file per year.", "ចំនួនកំណែដែលរក្សាទុកនៃឯកសារនីមួយៗក្នុងមួយឆ្នាំ។"),
    nu("years", 3, 1, 50, "Years to project.", "ឆ្នាំដែលត្រូវព្យាករណ៍។"),
    nu("quotaGb", 10, 0, 1_000_000, "Your storage quota in GB (0 for none).", "កូតាទំហំផ្ទុករបស់អ្នកជា GB (0 គឺគ្មាន)។"),
  ],
  samples: [{}, { files: 5000, sizeMb: 120, versions: 2, years: 5, quotaGb: 1000 }],
  related: ["git-lfs-bandwidth-calculator", "git-lfs-file-size-analyzer", "git-lfs-prune-command-generator"],
  refs: ["git-lfs", "git-lfs-tutorial"],
  run: (o) => {
    const files = o.num("files", 200, 1, 10_000_000);
    const mb = o.num("sizeMb", 25, 0.001, 1_000_000);
    const v = o.num("versions", 6, 1, 10000);
    const y = o.int("years", 3, 1, 50);
    const quota = o.num("quotaGb", 10, 0, 1_000_000);
    const perYear = files * mb * (v - 1);
    const rows = Array.from({ length: y }, (_, i) => `year ${i + 1}: ${humanBytes(files * mb * (1 + (v - 1) * (i + 1)) * MB)}`);
    const end = files * mb * (1 + (v - 1) * y) * MB;
    return out(
      [
        "Assumption: each file starts as one copy and gets (versions - 1) new copies every year; old copies stay on the server.",
        `Per year of new versions: ${humanBytes(perYear * MB)}`,
        ...rows,
        `After ${y} years: ${humanBytes(end)}`,
        quota > 0
          ? `Quota ${quota} GB: ${end / 1e9 > quota ? `exceeded by ${humanBytes(end - quota * 1e9)}` : `${((end / 1e9 / quota) * 100).toFixed(1)}% used`}`
          : "",
        "",
        "To reduce it: track only files that cannot be diffed, delete old branches, and prune (server side cleanup depends on your host).",
      ]
        .filter(Boolean)
        .join("\n"),
      "lfs-storage.txt",
    );
  },
});

const bandwidth = tool({
  kh: "កម្មវិធីគណនា bandwidth Git LFS",
  kind: "gen",
  subj: [
    "monthly Git LFS download bandwidth from developers, CI runs and cache hits",
    "bandwidth ទាញយក Git LFS ប្រចាំខែពីអ្នកអភិវឌ្ឍ ការរត់ CI និងការប៉ះ cache",
  ],
  extra: [
    "It estimates from your figures; hosts count bandwidth in their own way (pushes, retries, forks).",
    "វាប៉ាន់ស្មានពីតួលេខរបស់អ្នក៖ host រាប់ bandwidth តាមវិធីរបស់ខ្លួន (push ការព្យាយាមម្តងទៀត fork)។",
  ],
  options: [
    nu("devs", 10, 0, 100000, "Developers who fetch LFS files.", "អ្នកអភិវឌ្ឍដែលទាញយកឯកសារ LFS។"),
    nu("fetchesPerDev", 20, 0, 10000, "Full LFS downloads per developer per month.", "ការទាញយក LFS ពេញលេញក្នុងមួយអ្នកអភិវឌ្ឍក្នុងមួយខែ។"),
    nu("ciRuns", 600, 0, 10_000_000, "CI runs per month that check out LFS files.", "ចំនួនរត់ CI ក្នុងមួយខែដែល checkout ឯកសារ LFS។"),
    nu("cacheHit", 80, 0, 100, "Percent of CI runs served from a cache.", "ភាគរយនៃការរត់ CI ដែលបម្រើពី cache។"),
    nu("checkoutGb", 1.5, 0.001, 100000, "Size of the LFS files one checkout downloads (GB).", "ទំហំឯកសារ LFS ដែល checkout មួយទាញយក (GB)។"),
    nu("quotaGb", 10, 0, 10_000_000, "Monthly bandwidth quota in GB (0 for none).", "កូតា bandwidth ប្រចាំខែជា GB (0 គឺគ្មាន)។"),
  ],
  samples: [{}, { devs: 40, fetchesPerDev: 30, ciRuns: 5000, cacheHit: 0, checkoutGb: 4, quotaGb: 1000 }],
  related: ["git-lfs-storage-usage-calculator", "git-lfs-fetch-command-generator", "git-lfs-pull-command-generator"],
  refs: ["git-lfs", "git-lfs-tutorial"],
  run: (o) => {
    const co = o.num("checkoutGb", 1.5, 0.001, 100000);
    const dev = o.num("devs", 10, 0, 100000) * o.num("fetchesPerDev", 20, 0, 10000) * co;
    const ci = o.num("ciRuns", 600, 0, 10_000_000) * (1 - o.num("cacheHit", 80, 0, 100) / 100) * co;
    const total = dev + ci;
    const quota = o.num("quotaGb", 10, 0, 10_000_000);
    return out(
      [
        `Developers: ${dev.toFixed(1)} GB per month`,
        `CI (after cache): ${ci.toFixed(1)} GB per month`,
        `Total: ${total.toFixed(1)} GB per month`,
        quota > 0
          ? `Quota ${quota} GB: ${total > quota ? `exceeded by ${(total - quota).toFixed(1)} GB` : `${((total / quota) * 100).toFixed(1)}% used`}`
          : "",
        "",
        "Ways to lower it",
        "- cache .git/lfs in CI (key on the hash of .gitattributes and the LFS pointer files)",
        "- fetch only what a job needs: git lfs pull --include=<paths>",
        "- GIT_LFS_SKIP_SMUDGE=1 for jobs that do not need the files",
      ]
        .filter(Boolean)
        .join("\n"),
      "lfs-bandwidth.txt",
    );
  },
});

const planner = tool({
  kh: "កម្មវិធីរៀបចំផែនការធ្វើចំណាកស្រុកទៅ Git LFS",
  kind: "guard",
  subj: [
    "a plan to move large files into Git LFS (audit, backup, decide, rewrite, verify, coordinate)",
    "ផែនការផ្លាស់ទីឯកសារធំចូល Git LFS (ត្រួតពិនិត្យ បម្រុងទុក សម្រេចចិត្ត សរសេរឡើងវិញ ផ្ទៀងផ្ទាត់ សម្របសម្រួល)",
  ],
  extra: [
    "This planner only lists read-only steps and describes the rewrite; the rewrite command itself comes from the migration command generator behind a confirm option.",
    "កម្មវិធីរៀបចំផែនការបង្ហាញតែជំហានអានតែប៉ុណ្ណោះ ហើយពិពណ៌នាការសរសេរឡើងវិញ៖ ពាក្យបញ្ជាសរសេរឡើងវិញមកពីកម្មវិធីបង្កើតពាក្យបញ្ជាធ្វើចំណាកស្រុកនៅពីក្រោយជម្រើសបញ្ជាក់។",
  ],
  options: [
    tx("patterns", "*.psd, *.zip", "Patterns to move, comma separated.", "លំនាំដែលត្រូវផ្លាស់ទី បំបែកដោយក្បៀស។"),
    se(
      "scope",
      ["new-files", "history"],
      "new-files",
      "new-files: only track from now on. history: rewrite old commits too.",
      "new-files៖ តាមដានចាប់ពីពេលនេះតែប៉ុណ្ណោះ។ history៖ សរសេរ commit ចាស់ឡើងវិញផង។",
    ),
    nu("people", 5, 1, 10000, "People who have clones.", "មនុស្សដែលមាន clone។"),
  ],
  samples: [{}, { patterns: "*.mp4", scope: "history", people: 40 }],
  related: ["git-lfs-migration-command-generator", "git-lfs-file-size-analyzer", "git-filter-repo-command-generator"],
  refs: ["git-lfs", "git-lfs-tutorial", "git-rewriting-history"],
  run: (o) => {
    const ps = patterns(o.str("patterns", "*.psd, *.zip") ?? "");
    const inc = ps.join(",");
    const hist = o.choice("scope", ["new-files", "history"] as const, "new-files") === "history";
    const people = o.int("people", 5, 1, 10000);
    const t = [
      "Migration plan to Git LFS",
      "",
      "1. Audit (read-only)",
      `   git lfs migrate info --everything --include='${inc}'`,
      "   git count-objects -vH",
      "",
      "2. Decide",
      hist
        ? "   You chose to rewrite history: every commit that touches these files gets a new id; all open branches and pull requests need rework."
        : "   You chose new files only: no history rewrite, old versions stay in normal Git objects.",
      "",
      "3. Backup (read-only on the repository)",
      "   git clone --mirror <url> repo-backup.git",
      ...(hist
        ? [
            "",
            "4. Rewrite (destructive): use the Git LFS migration command generator with the confirm option. It rewrites commits and needs a force push.",
            "",
            "5. Verify",
            "   git lfs ls-files --all | head",
            "   git log --oneline -n 5   (compare with the backup)",
            "",
            `6. Coordinate: ${people} clone(s) must be re-cloned or reset. Announce a freeze, push once, and tell everyone to re-clone.`,
            "   Protected branches need a temporary rule change; disable it again after the push.",
          ]
        : [
            "",
            "4. Track from now on",
            `   git lfs track ${ps.map((p) => `'${p}'`).join(" ")}`,
            "   git add .gitattributes && git commit",
            "   git add --renormalize . && git commit",
            "",
            `5. Tell the ${people} contributor(s) to install Git LFS (git lfs install) before they pull.`,
          ]),
      "",
      "Risks: LFS needs server support and quota, CI must run git lfs install and pull, and forks need LFS enabled.",
    ];
    return out(t.join("\n"), "lfs-migration-plan.md", {}, "text/markdown");
  },
});

const migrate = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាធ្វើចំណាកស្រុក Git LFS",
  kind: "guard",
  subj: [
    "a git lfs migrate command (info is read-only; import and export rewrite history)",
    "ពាក្យបញ្ជា git lfs migrate (info អានតែប៉ុណ្ណោះ៖ import និង export សរសេរប្រវត្តិឡើងវិញ)",
  ],
  options: [
    se(
      "mode",
      ["info", "import", "export"],
      "info",
      "info reports sizes (safe); import moves files into LFS; export moves them back. import and export rewrite commits.",
      "info រាយការណ៍ទំហំ (សុវត្ថិភាព)៖ import ផ្លាស់ចូល LFS៖ export ផ្លាស់ត្រឡប់មកវិញ។ import និង export សរសេរ commit ឡើងវិញ។",
    ),
    tx("include", "*.psd, *.zip", "Patterns to include, comma separated.", "លំនាំដែលត្រូវរួមបញ្ចូល បំបែកដោយក្បៀស។"),
    se(
      "scope",
      ["everything", "branch"],
      "branch",
      "everything rewrites all local and remote refs; branch rewrites one branch.",
      "everything សរសេរគ្រប់ ref ក្នុងម៉ាស៊ីន និង remote៖ branch សរសេរ branch មួយ។",
    ),
    tx("branch", "main", "Branch for scope=branch.", "branch សម្រាប់ scope=branch។"),
    O.remote(),
    O.confirm(),
  ],
  samples: [{ mode: "info" }, { mode: "import", scope: "everything", include: "*.mp4", confirm: true }],
  related: ["git-lfs-migration-planner", "git-lfs-file-size-analyzer", "git-filter-repo-command-generator"],
  refs: ["git-lfs", "git-lfs-tutorial", "git-rewriting-history"],
  run: (o) => {
    const mode = o.choice("mode", ["info", "import", "export"] as const, "info");
    const inc = patterns(o.str("include", "*.psd, *.zip") ?? "", "include").join(",");
    const every = o.choice("scope", ["everything", "branch"] as const, "branch") === "everything";
    const br = refName(o.str("branch", "main") ?? "main", "branch");
    const remote = refName(o.str("remote", "origin") ?? "origin", "remote");
    const scope = every ? "--everything" : `--include-ref=refs/heads/${br}`;
    const info = `git lfs migrate info ${scope} --include='${inc}'`;
    if (mode === "info") return out(["# read-only report: which files would move and how big they are", info].join("\n"), "lfs-migrate.sh");
    return out(
      destructive({
        title: `git lfs migrate ${mode} rewrites commits ${every ? "on every ref" : `of ${br}`}`,
        lost: "the old commit ids: every commit that touches the files gets a new id, signatures are lost, open pull requests and other clones no longer match",
        recover: "from the mirror backup you make in step 2; the reflog keeps old commits locally for about 90 days",
        preview: [info, "git status --short   # the work tree must be clean"],
        backup: [
          `git clone --mirror "$(git remote get-url ${remote})" ../repo-backup.git`,
          "git bundle create ../repo-backup.bundle --all",
        ],
        command: [
          `git lfs migrate ${mode} ${scope} --include='${inc}'`,
          "",
          "# after checking the result, publish with a lease (coordinate first; protected branches need a temporary rule change):",
          `git push --force-with-lease ${remote} ${every ? "--all" : br}`,
          "# every collaborator must then re-clone or reset their branches",
        ],
        confirm: o.bool("confirm", false),
      }),
      "lfs-migrate.sh",
    );
  },
});

const cfgAnalyzer = tool({
  kh: "កម្មវិធីវិភាគការកំណត់ Git LFS",
  kind: "analyze",
  subj: [
    "a .gitattributes file (and optional .lfsconfig) for incomplete LFS lines, overly broad patterns and unsafe URLs",
    "ឯកសារ .gitattributes (និង .lfsconfig ស្រេចចិត្ត) ដើម្បីរកបន្ទាត់ LFS មិនពេញលេញ លំនាំទូលំទូលាយពេក និង URL មិនសុវត្ថិភាព",
  ],
  input: true,
  sensitive: true,
  options: [
    inp("Paste .gitattributes, optionally followed by the .lfsconfig text.", "បិទភ្ជាប់ .gitattributes ហើយបន្ទាប់មក .lfsconfig ស្រេចចិត្ត។"),
  ],
  samples: [
    {
      input:
        "*.psd filter=lfs diff=lfs merge=lfs -text\n*.zip filter=lfs\n* filter=lfs diff=lfs merge=lfs -text\n[lfs]\n\turl = https://user:s3cretpass@lfs.example.com/repo\n",
    },
    { input: "*.mp4 filter=lfs diff=lfs merge=lfs -text lockable\nassets/**/*.png filter=lfs diff=lfs merge=lfs -text\n" },
  ],
  related: ["git-lfs-configuration-generator", "git-lfs-tracking-pattern-tester", "git-lfs-troubleshooting-tool"],
  refs: ["gitattributes", "git-lfs", "git-lfs-spec"],
  run: (_o, text) => {
    const attrs = parseAttributes(text.split(/\n(?=\[lfs\])/)[0]).filter((a) => !a.pattern.startsWith("["));
    const f: string[] = [];
    const lfs = attrs.filter((a) => a.lfs);
    for (const a of lfs) {
      for (const need of ["diff=lfs", "merge=lfs", "-text"])
        if (!a.attrs.includes(need))
          f.push(`line ${a.line}: ${a.pattern} lacks ${need} (git lfs track writes filter=lfs diff=lfs merge=lfs -text)`);
      if (/^\*$|^\*\*$/.test(a.pattern)) f.push(`line ${a.line}: pattern ${a.pattern} puts every file into LFS, including source code`);
      if (/\.(?:js|ts|py|java|go|rs|c|cpp|css|html|md|json|ya?ml|txt)$/i.test(a.pattern))
        f.push(`line ${a.line}: ${a.pattern} are text files: LFS removes their diffs`);
    }
    const seen = new Map<string, number>();
    for (const a of lfs) {
      if (seen.has(a.pattern)) f.push(`line ${a.line}: ${a.pattern} repeats line ${seen.get(a.pattern)}`);
      seen.set(a.pattern, a.line);
    }
    const cfg = /\[lfs\][\s\S]*/.exec(text)?.[0] ?? "";
    for (const m of cfg.matchAll(/^\s*url\s*=\s*(\S+)/gm)) {
      if (/\/\/[^/@\s]+@/.test(m[1]))
        f.push(`.lfsconfig: URL contains credentials (${maskUrl(m[1])}); remove them and use a credential helper`);
      if (/^http:\/\//.test(m[1])) f.push(".lfsconfig: URL uses plain http");
    }
    return out(
      [
        `${lfs.length} LFS pattern(s) found`,
        ...lfs.map((a) => `- ${a.pattern}${a.lockable ? " (lockable)" : ""}`),
        "",
        f.length ? `${f.length} finding(s)` : "No problems found.",
        ...f.map((x) => `- ${x}`),
      ].join("\n"),
      "lfs-config-check.txt",
      { findings: f.length },
    );
  },
});

const tester = tool({
  kh: "កម្មវិធីសាកល្បងលំនាំតាមដាន Git LFS",
  kind: "analyze",
  subj: [
    "which of your file paths are tracked by Git LFS under a set of .gitattributes lines (the last matching line wins)",
    "ផ្លូវឯកសារណាដែល Git LFS តាមដានក្រោមបន្ទាត់ .gitattributes មួយសំណុំ (បន្ទាត់ត្រូវគ្នាចុងក្រោយឈ្នះ)",
  ],
  input: true,
  options: [
    inp(
      "Paste .gitattributes lines, or just patterns such as *.psd (one per line).",
      "បិទភ្ជាប់បន្ទាត់ .gitattributes ឬគ្រាន់តែលំនាំដូចជា *.psd (មួយក្នុងមួយបន្ទាត់)។",
    ),
    tx(
      "paths",
      "assets/hero.psd\nsrc/app.ts\ndocs/img/a.png",
      "Paths to test, separated by new lines or commas.",
      "ផ្លូវដែលត្រូវសាកល្បង បំបែកដោយបន្ទាត់ថ្មី ឬក្បៀស។",
    ),
  ],
  samples: [
    {
      input: "*.psd filter=lfs diff=lfs merge=lfs -text\ndocs/img/** filter=lfs diff=lfs merge=lfs -text",
      paths: "assets/hero.psd\nsrc/app.ts\ndocs/img/a.png",
    },
    { input: "*.png\n*.zip", paths: "a.png, b/c.zip, d.txt" },
  ],
  related: ["git-lfs-configuration-analyzer", "git-lfs-track-command-generator", "git-lfs-file-list-command-generator"],
  refs: ["gitattributes", "git-lfs"],
  run: (o, text) => {
    const raw = lines(text).map((l) =>
      /\s/.test(l.trim()) || l.trim().startsWith("#") ? l : `${l.trim()} filter=lfs diff=lfs merge=lfs -text`,
    );
    const rules = parseAttributes(raw.join("\n"));
    const paths = (o.str("paths", "") ?? "")
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!paths.length || paths.length > 5000) invalid("give 1 to 5000 paths");
    return out(
      paths
        .map((p) => {
          const s = lfsStateOf(rules, p);
          return `${s.lfs ? "LFS  " : "plain"}  ${p}${s.rule ? `   [line ${s.rule.line}: ${s.rule.pattern}]` : ""}`;
        })
        .join("\n"),
      "lfs-pattern-test.txt",
    );
  },
});

const TROUBLE: { re: RegExp; title: string; cause: string; fix: string }[] = [
  {
    re: /over its data quota|exceeded.*(?:bandwidth|storage)|quota/i,
    title: "LFS quota exceeded",
    cause: "The host refuses uploads or downloads because storage or bandwidth is used up.",
    fix: "Check the usage page of the host, remove old objects or buy more quota; cache LFS in CI.",
  },
  {
    re: /Smudge error|Error downloading object|batch response|Object does not exist on the server|404/i,
    title: "An object cannot be downloaded",
    cause: "The object was never pushed, is in another remote or fork, or you lack access.",
    fix: "git lfs push --all origin from a clone that has it; check git lfs env for the endpoint; confirm you can read the repository.",
  },
  {
    re: /pointer file|version https:\/\/git-lfs|Encountered \d+ file\(s\) that should have been pointers/i,
    title: "Pointer files instead of real files, or files that should be pointers",
    cause: "Files were checked out without LFS, or committed before they were tracked.",
    fix: "Run git lfs install then git lfs pull. For files committed before tracking: git add --renormalize . and commit (or migrate to rewrite history).",
  },
  {
    re: /git: 'lfs' is not a git command|git-lfs: command not found|git lfs: command not found/i,
    title: "Git LFS is not installed",
    cause: "The git-lfs program is missing from PATH.",
    fix: "Install it (brew install git-lfs, apt install git-lfs, or Git for Windows) and run git lfs install.",
  },
  {
    re: /401|403|Authorization|authentication required|credentials|Bad credentials/i,
    title: "Authentication failed",
    cause: "The LFS endpoint did not accept your credentials (expired token, wrong scope, missing SSH LFS auth).",
    fix: "Refresh the token or SSH key, use a credential helper, and check git lfs env for the URL. Never put the token into the URL.",
  },
  {
    re: /x509|certificate|SSL/i,
    title: "TLS certificate problem",
    cause: "The LFS server certificate is not trusted (often a corporate proxy).",
    fix: "Point Git to the CA bundle: git config http.sslCAInfo /path/to/ca.pem (or lfs.<url>.sslverify only after you understand the risk). Do not disable verification globally.",
  },
  {
    re: /Locking is disabled|lock.*(?:fail|denied)|locksverify/i,
    title: "File locking problem",
    cause: "The server has no lock API enabled, or the file is locked by someone else.",
    fix: "git lfs locks to see owners; git lfs unlock <path> (add --force only for your own stale locks); git config lfs.<url>.locksverify false when the server has no lock API.",
  },
  {
    re: /pre-push|failed to push some refs.*lfs|Failed to upload|LFS: .*push/i,
    title: "LFS upload failed during push",
    cause: "The pre-push hook could not upload objects before the push.",
    fix: "Run git lfs push --dry-run origin <branch>, then git lfs push origin <branch>; check quota and network, then push again.",
  },
  {
    re: /missing|not found in .git\/lfs|Unable to find object|could not find/i,
    title: "Local LFS object is missing",
    cause: "The local cache lacks the object (pruned or never fetched).",
    fix: "git lfs fetch --all origin && git lfs checkout",
  },
];
const trouble = tool({
  kh: "ឧបករណ៍ដោះស្រាយបញ្ហា Git LFS",
  kind: "analyze",
  subj: ["a Git LFS error message and explains the likely cause and the fix", "សារកំហុស Git LFS ហើយពន្យល់ពីមូលហេតុដែលអាចកើតមាន និងការជួសជុល"],
  extra: [
    "Causes are matched by keywords. It never suggests turning off TLS verification as a fix.",
    "មូលហេតុត្រូវបានផ្គូផ្គងដោយពាក្យគន្លឹះ។ វាមិនណែនាំបិទការផ្ទៀងផ្ទាត់ TLS ជាដំណោះស្រាយទេ។",
  ],
  input: true,
  sensitive: true,
  options: [inp("Paste the error output.", "បិទភ្ជាប់លទ្ធផលកំហុស។")],
  samples: [
    {
      input:
        "Downloading assets/hero.psd (52 MB)\nError downloading object: assets/hero.psd (4d7a214): Smudge error: Error downloading assets/hero.psd: [404] Object does not exist on the server",
    },
    {
      input:
        "batch response: This repository is over its data quota. Account responsible for LFS bandwidth should purchase more data packs to restore access.",
    },
  ],
  related: ["git-lfs-pointer-file-validator", "git-lfs-configuration-analyzer", "git-lfs-pull-command-generator"],
  refs: ["git-lfs", "git-lfs-tutorial", "git-http-ssl"],
  run: (_o, text) => {
    lines(text);
    const masked = maskUrlsIn(text);
    const hits = TROUBLE.filter((t) => t.re.test(masked));
    if (!hits.length)
      return out(
        "No known pattern matched.\nChecks: git lfs env, git lfs logs last, GIT_TRACE=1 GIT_TRANSFER_TRACE=1 git lfs pull (the trace can contain URLs: remove tokens before sharing).",
        "lfs-troubleshooting.txt",
        { matches: 0 },
      );
    return out(
      hits.map((h, i) => `${i + 1}. ${h.title}\n   Cause: ${h.cause}\n   Fix:   ${h.fix}`).join("\n\n"),
      "lfs-troubleshooting.txt",
      { matches: hits.length },
    );
  },
});
const maskUrlsIn = (t: string) => t.replace(/[a-z]+:\/\/\S+/gi, (u) => maskUrl(u));

export const lfsMoreTools: Record<string, GitTool> = {
  "git-lfs-file-size-analyzer": sizeAnalyzer,
  "git-lfs-storage-usage-calculator": storage,
  "git-lfs-bandwidth-calculator": bandwidth,
  "git-lfs-migration-planner": planner,
  "git-lfs-migration-command-generator": migrate,
  "git-lfs-configuration-analyzer": cfgAnalyzer,
  "git-lfs-tracking-pattern-tester": tester,
  "git-lfs-troubleshooting-tool": trouble,
};
