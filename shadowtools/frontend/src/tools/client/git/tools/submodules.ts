/* Git Submodule, Subtree and Worktree Tools (agent C), part 1: submodules and .gitmodules. Text only. */
import { O, bo, destructive, inp, invalid, lines, nu, out, q, refName, se, tool, tx, type GitTool } from "../core/c-kit";
import { modName, parseGitmodules, parseSubStatus, repoUrl, subPath } from "../core/c-submod";
import { maskUrl } from "../core/git-url";
import { subtreeTools } from "./submodules-more";

const REFS = ["git-submodule", "gitmodules", "pro-git"];
const REL = ["git-submodule-add-command-generator", "git-submodule-update-command-generator", "gitmodules-file-validator"];
const branchOpt = () =>
  tx("branch", "", "Branch the submodule tracks with --remote (optional).", "branch ដែល submodule តាមដានជាមួយ --remote (ស្រេចចិត្ត)។");
const optBranch = (v: string) => (v.trim() ? refName(v, "branch") : "");

const config = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ Git Submodule",
  kind: "gen",
  subj: ["a .gitmodules entry and the git config commands for one submodule", "ធាតុ .gitmodules និងពាក្យបញ្ជា git config សម្រាប់ submodule មួយ"],
  options: [
    tx("name", "libs/shared", "Submodule name (normally the path).", "ឈ្មោះ submodule (ជាធម្មតាជាផ្លូវ)។"),
    tx("path", "libs/shared", "Path inside the repository.", "ផ្លូវក្នុង repository។"),
    tx(
      "url",
      "https://github.com/acme/shared.git",
      "Repository URL without credentials (or ../shared.git for a relative URL).",
      "URL repository ដោយគ្មានព័ត៌មានសម្ងាត់ (ឬ ../shared.git សម្រាប់ URL ទាក់ទង)។",
    ),
    branchOpt(),
    se(
      "update",
      ["checkout", "rebase", "merge", "none"],
      "checkout",
      "How git submodule update treats the checkout.",
      "របៀបដែល git submodule update ដោះស្រាយ checkout។",
    ),
    se(
      "ignore",
      ["none", "untracked", "dirty", "all"],
      "none",
      "What git status ignores inside the submodule.",
      "អ្វីដែល git status មិនអើពើក្នុង submodule។",
    ),
    bo("shallow", false, "Clone with depth 1 (shallow = true).", "clone ជម្រៅ 1 (shallow = true)។"),
  ],
  samples: [
    {},
    {
      name: "vendor/ui",
      path: "vendor/ui",
      url: "git@github.com:acme/ui.git",
      branch: "stable",
      update: "rebase",
      ignore: "dirty",
      shallow: true,
    },
  ],
  related: ["gitmodules-file-generator", ...REL.slice(0, 2)],
  refs: REFS,
  run: (o) => {
    const name = modName(o.str("name", "libs/shared") ?? "");
    const path = subPath(o.str("path", "libs/shared") ?? "");
    const url = repoUrl(o.str("url", "") ?? "");
    const br = optBranch(o.str("branch", "") ?? "");
    const upd = o.choice("update", ["checkout", "rebase", "merge", "none"] as const, "checkout");
    const ig = o.choice("ignore", ["none", "untracked", "dirty", "all"] as const, "none");
    const sh = o.bool("shallow", false);
    const lines2 = [
      `[submodule "${name}"]`,
      `\tpath = ${path}`,
      `\turl = ${url}`,
      ...(br ? [`\tbranch = ${br}`] : []),
      ...(upd !== "checkout" ? [`\tupdate = ${upd}`] : []),
      ...(ig !== "none" ? [`\tignore = ${ig}`] : []),
      ...(sh ? ["\tshallow = true"] : []),
    ];
    const cfg = [
      `git config -f .gitmodules submodule.${name}.url ${q("bash")(url)}`,
      ...(br ? [`git config -f .gitmodules submodule.${name}.branch ${br}`] : []),
      "git submodule sync -- " + q("bash")(path),
    ];
    return out(
      [
        "# .gitmodules (commit it)",
        ...lines2,
        "",
        "# the same through git config",
        ...cfg,
        "",
        "# recommended once: make pull/checkout follow submodules",
        "git config --global submodule.recurse true",
      ].join("\n"),
      "gitmodules.txt",
    );
  },
});

const add = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git submodule add",
  kind: "cmd",
  subj: [
    "a git submodule add command with a pinned path and optional branch and depth",
    "ពាក្យបញ្ជា git submodule add ជាមួយផ្លូវដែលចាក់សោ និង branch និងជម្រៅស្រេចចិត្ត",
  ],
  options: [
    tx("url", "https://github.com/acme/shared.git", "Repository URL without credentials.", "URL repository ដោយគ្មានព័ត៌មានសម្ងាត់។"),
    tx("path", "libs/shared", "Where to place it.", "កន្លែងដាក់វា។"),
    branchOpt(),
    nu("depth", 0, 0, 100000, "Shallow clone depth (0 for full).", "ជម្រៅ clone រាក់ (0 សម្រាប់ពេញ)។"),
    tx("name", "", "Logical name (empty: the path).", "ឈ្មោះតក្កវិជ្ជា (ទទេ៖ ផ្លូវ)។"),
    O.shell(),
  ],
  samples: [{}, { url: "git@github.com:acme/ui.git", path: "vendor/ui", branch: "stable", depth: 1, name: "ui", shell: "powershell" }],
  related: ["git-submodule-init-command-generator", "git-submodule-configuration-generator", "git-submodule-vs-subtree-comparison"],
  refs: REFS,
  run: (o) => {
    const qq = q(o.choice("shell", ["bash", "powershell"] as const, "bash"));
    const br = optBranch(o.str("branch", "") ?? "");
    const depth = o.int("depth", 0, 0, 100000);
    const name = (o.str("name", "") ?? "").trim();
    const path = subPath(o.str("path", "libs/shared") ?? "");
    return out(
      [
        `git submodule add${br ? ` -b ${br}` : ""}${depth ? ` --depth ${depth}` : ""}${name ? ` --name ${qq(modName(name))}` : ""} -- ${qq(repoUrl(o.str("url", "https://github.com/acme/shared.git") ?? ""))} ${qq(path)}`,
        `git add .gitmodules ${qq(path)}`,
        'git commit -m "chore: add submodule"',
        "",
        "# The commit records the exact commit of the submodule. Collaborators then run:",
        "git submodule update --init --recursive",
      ].join("\n"),
      "submodule-add.sh",
    );
  },
});

const init = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git submodule init",
  kind: "cmd",
  subj: [
    "the commands that initialize and fetch submodules after a clone or a pull",
    "ពាក្យបញ្ជាដែលចាប់ផ្តើម និងទាញយក submodule បន្ទាប់ពី clone ឬ pull",
  ],
  options: [
    se(
      "situation",
      ["fresh-clone", "existing-clone"],
      "fresh-clone",
      "Cloning now, or you already have the clone.",
      "កំពុង clone ឥឡូវ ឬអ្នកមាន clone រួចហើយ។",
    ),
    tx("url", "https://github.com/acme/app.git", "Repository URL (fresh clone).", "URL repository (clone ថ្មី)។"),
    tx("path", "", "Only this submodule path (optional).", "តែផ្លូវ submodule នេះ (ស្រេចចិត្ត)។"),
    nu("jobs", 4, 1, 64, "Parallel jobs.", "ការងារស្របគ្នា។"),
  ],
  samples: [{}, { situation: "existing-clone", path: "libs/shared", jobs: 8 }],
  related: ["git-submodule-update-command-generator", "git-submodule-sync-command-generator", "git-submodule-status-analyzer"],
  refs: REFS,
  run: (o) => {
    const p = (o.str("path", "") ?? "").trim();
    const path = p ? ` -- ${q("bash")(subPath(p))}` : "";
    const j = o.int("jobs", 4, 1, 64);
    if (o.choice("situation", ["fresh-clone", "existing-clone"] as const, "fresh-clone") === "fresh-clone")
      return out(
        [
          `git clone --recurse-submodules -j${j} ${q("bash")(repoUrl(o.str("url", "https://github.com/acme/app.git") ?? "", "url", false))}`,
          "# already cloned without it:",
          "git submodule update --init --recursive",
        ].join("\n"),
        "submodule-init.sh",
      );
    return out(
      [
        `git submodule init${path}`,
        `git submodule update --jobs ${j}${path}`,
        "# or in one step, including nested submodules:",
        `git submodule update --init --recursive --jobs ${j}${path}`,
      ].join("\n"),
      "submodule-init.sh",
    );
  },
});

const update = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git submodule update",
  kind: "cmd",
  subj: [
    "a git submodule update command (to the recorded commit, or to the newest commit of the tracked branch)",
    "ពាក្យបញ្ជា git submodule update (ទៅ commit ដែលបានកត់ត្រា ឬ commit ថ្មីបំផុតនៃ branch ដែលបានតាមដាន)",
  ],
  options: [
    bo(
      "remote",
      false,
      "Move to the newest commit of the tracked branch (--remote) instead of the recorded commit.",
      "ផ្លាស់ទៅ commit ថ្មីបំផុតនៃ branch ដែលបានតាមដាន (--remote) ជំនួស commit ដែលបានកត់ត្រា។",
    ),
    bo("init", true, "Initialize new submodules (--init).", "ចាប់ផ្តើម submodule ថ្មី (--init)។"),
    bo("recursive", true, "Include nested submodules.", "រួមទាំង submodule ដែលជាប់គ្នា។"),
    se("mode", ["checkout", "rebase", "merge"], "checkout", "How to apply the new commit.", "របៀបអនុវត្ត commit ថ្មី។"),
    nu("depth", 0, 0, 100000, "Shallow depth (0 for none).", "ជម្រៅរាក់ (0 គឺគ្មាន)។"),
    tx("path", "", "Only this path (optional).", "តែផ្លូវនេះ (ស្រេចចិត្ត)។"),
  ],
  samples: [{}, { remote: true, mode: "rebase", depth: 1, path: "libs/shared" }],
  related: ["git-submodule-sync-command-generator", "git-submodule-status-analyzer", "git-submodule-init-command-generator"],
  refs: REFS,
  run: (o) => {
    const mode = o.choice("mode", ["checkout", "rebase", "merge"] as const, "checkout");
    const d = o.int("depth", 0, 0, 100000);
    const p = (o.str("path", "") ?? "").trim();
    const cmd = `git submodule update${o.bool("init", true) ? " --init" : ""}${o.bool("recursive", true) ? " --recursive" : ""}${o.bool("remote", false) ? " --remote" : ""}${mode !== "checkout" ? ` --${mode}` : ""}${d ? ` --depth ${d}` : ""}${p ? ` -- ${q("bash")(subPath(p))}` : ""}`;
    return out(
      [
        cmd,
        ...(o.bool("remote", false)
          ? ["# --remote changes the recorded commit: review and commit the new pointer", "git status --short", "git diff --submodule=log"]
          : ["# the superproject is not changed: the recorded commit is checked out"]),
        ...(mode === "rebase" ? ["# --rebase rewrites local commits made inside the submodule"] : []),
      ].join("\n"),
      "submodule-update.sh",
    );
  },
});

const sync = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git submodule sync",
  kind: "cmd",
  subj: [
    "the commands that apply a changed submodule URL from .gitmodules to your clone",
    "ពាក្យបញ្ជាដែលអនុវត្ត URL submodule ដែលផ្លាស់ប្តូរពី .gitmodules ទៅ clone របស់អ្នក",
  ],
  options: [
    bo("recursive", true, "Include nested submodules.", "រួមទាំង submodule ដែលជាប់គ្នា។"),
    tx("path", "", "Only this path (optional).", "តែផ្លូវនេះ (ស្រេចចិត្ត)។"),
  ],
  samples: [{}, { recursive: false, path: "libs/shared" }],
  related: ["git-submodule-update-command-generator", "gitmodules-file-validator", "git-submodule-init-command-generator"],
  refs: REFS,
  run: (o) => {
    const p = (o.str("path", "") ?? "").trim();
    const path = p ? ` -- ${q("bash")(subPath(p))}` : "";
    return out(
      [
        `git submodule sync${o.bool("recursive", true) ? " --recursive" : ""}${path}`,
        `git submodule update --init${o.bool("recursive", true) ? " --recursive" : ""}${path}`,
        "# check the URL each submodule uses now:",
        "git config --get-regexp '^submodule\\..*\\.url$'",
      ].join("\n"),
      "submodule-sync.sh",
    );
  },
});

const remove = tool({
  kh: "កម្មវិធីបង្កើតមគ្គុទ្ទេសក៍លុប Git Submodule",
  kind: "guard",
  subj: [
    "removing a Git submodule completely (deinit, remove from the index, delete its Git directory)",
    "ការលុប Git submodule ទាំងស្រុង (deinit លុបពី index លុបថត Git របស់វា)",
  ],
  options: [
    tx("path", "libs/shared", "Submodule path.", "ផ្លូវ submodule។"),
    tx("name", "", "Submodule name if it differs from the path.", "ឈ្មោះ submodule ប្រសិនបើខុសពីផ្លូវ។"),
    O.confirm(),
  ],
  samples: [{}, { path: "vendor/ui", name: "ui", confirm: true }],
  related: ["git-submodule-vs-subtree-comparison", "git-submodule-status-analyzer", "git-subtree-migration-planner"],
  refs: REFS,
  run: (o) => {
    const path = subPath(o.str("path", "libs/shared") ?? "");
    const name = (o.str("name", "") ?? "").trim() ? modName(o.str("name", "") ?? "") : path;
    const qp = q("bash")(path);
    return out(
      destructive({
        title: `removing the submodule ${path} deletes its working copy and its Git directory`,
        lost: "uncommitted and unpushed work inside the submodule, and the local clone under .git/modules",
        recover:
          "anything that exists on the submodule's remote can be cloned again; unpushed commits and uncommitted files are lost for good",
        preview: [
          `git submodule status -- ${qp}`,
          `git -C ${qp} status --short`,
          `git -C ${qp} log --oneline @{u}..   # commits not pushed yet`,
        ],
        backup: [`git -C ${qp} bundle create ../submodule-backup.bundle --all`, `cp -a ${qp} ../submodule-backup-dir`],
        command: [
          `git submodule deinit -f -- ${qp}`,
          `git rm -f -- ${qp}`,
          `rm -rf ".git/modules/${name}"`,
          'git commit -m "chore: remove submodule"',
        ],
        confirm: o.bool("confirm", false),
      }),
      "submodule-remove.sh",
    );
  },
});

const statusAn = tool({
  kh: "កម្មវិធីវិភាគស្ថានភាព Git Submodule",
  kind: "analyze",
  subj: [
    "the output of git submodule status (not initialized, different commit, conflicts) and what to run next",
    "លទ្ធផលនៃ git submodule status (មិនទាន់ចាប់ផ្តើម commit ខុស ជម្លោះ) និងអ្វីដែលត្រូវរត់បន្ទាប់",
  ],
  input: true,
  options: [inp("Paste git submodule status (optionally with --recursive).", "បិទភ្ជាប់ git submodule status (ជាជម្រើស --recursive)។")],
  samples: [
    {
      input:
        " 1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b libs/shared (v1.4.0)\n-2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c vendor/ui\n+3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d tools/gen (heads/main)\nU4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e docs/theme",
    },
    { input: " 1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b libs/shared (heads/main)" },
  ],
  related: ["git-submodule-update-command-generator", "git-submodule-init-command-generator", "git-submodule-dependency-visualizer"],
  refs: REFS,
  run: (_o, text) => {
    const s = parseSubStatus(lines(text));
    if (!s.length) invalid("no submodule status lines found");
    const advice = {
      ok: "up to date with the recorded commit",
      uninitialized: "not initialized: git submodule update --init",
      modified:
        "a different commit is checked out than the superproject records: commit the new pointer (git add <path>) or reset it with git submodule update",
      conflict: "merge conflict in the pointer: choose a commit, then git add <path>",
    } as const;
    const n = (k: string) => s.filter((x) => x.state === k).length;
    return out(
      [
        `${s.length} submodules: ${n("ok")} ok, ${n("uninitialized")} not initialized, ${n("modified")} modified, ${n("conflict")} conflicts`,
        "",
        ...s.map(
          (x) =>
            `${x.state.padEnd(13)} ${x.path}  ${x.sha.slice(0, 10)}${x.describe ? ` (${x.describe})` : ""}\n              ${advice[x.state]}`,
        ),
      ].join("\n"),
      "submodule-status.txt",
      { submodules: s.length },
    );
  },
});

const gmGen = tool({
  kh: "កម្មវិធីបង្កើតឯកសារ .gitmodules",
  kind: "gen",
  subj: ["a .gitmodules file from lines `name path url [branch]`", "ឯកសារ .gitmodules ពីបន្ទាត់ `name path url [branch]`"],
  input: true,
  options: [
    inp(
      "One submodule per line: name path url [branch]. Lines starting with # are ignored.",
      "មួយ submodule ក្នុងមួយបន្ទាត់៖ name path url [branch]។ បន្ទាត់ចាប់ផ្តើមដោយ # ត្រូវបានមិនអើពើ។",
    ),
  ],
  samples: [
    { input: "libs/shared libs/shared https://github.com/acme/shared.git\nui vendor/ui git@github.com:acme/ui.git stable" },
    { input: "docs docs ../docs.git main" },
  ],
  related: ["gitmodules-file-validator", "git-submodule-configuration-generator", "git-submodule-add-command-generator"],
  refs: REFS,
  run: (_o, text) => {
    const names = new Set<string>();
    const paths = new Set<string>();
    const res: string[] = [];
    for (const l of lines(text).filter((x) => !x.trim().startsWith("#"))) {
      const [name, path, url, branch] = l.trim().split(/\s+/);
      if (!path || !url) invalid(`line "${l.slice(0, 60)}" needs name, path and url`);
      const n = modName(name);
      const p = subPath(path);
      if (names.has(n) || paths.has(p)) invalid(`duplicate name or path "${n}"`);
      names.add(n);
      paths.add(p);
      res.push(
        `[submodule "${n}"]`,
        `\tpath = ${p}`,
        `\turl = ${repoUrl(url)}`,
        ...(branch ? [`\tbranch = ${refName(branch, "branch")}`] : []),
      );
    }
    return out(res.join("\n"), ".gitmodules");
  },
});

export function checkGitmodules(text: string): string[] {
  const { subs, errors } = parseGitmodules(text);
  const f = [...errors.map((e) => `error: ${e}`)];
  if (!subs.length && !errors.length) f.push("error: no [submodule] section found");
  const paths = new Map<string, string>();
  for (const s of subs) {
    const at = `line ${s.line} (${s.name})`;
    if (!s.path) f.push(`error: ${at}: missing path`);
    if (!s.url) f.push(`error: ${at}: missing url`);
    if (s.path && paths.has(s.path)) f.push(`error: ${at}: path ${s.path} is also used by ${paths.get(s.path)}`);
    paths.set(s.path, s.name);
    if (s.path && (s.path.startsWith("/") || s.path.includes("..")))
      f.push(`error: ${at}: path must be relative and inside the repository`);
    if (/\/\/[^/@\s]*:[^/@\s]*@|\/\/[A-Za-z0-9_-]{20,}@/.test(s.url)) f.push(`error: ${at}: URL contains credentials (${maskUrl(s.url)})`);
    if (/^http:\/\//.test(s.url)) f.push(`warning: ${at}: plain http URL`);
    if (/^ext::|^file:/.test(s.url))
      f.push(`error: ${at}: ${s.url.split(":")[0]} transport is blocked by default and unsafe in a shared file`);
    if (s.update.startsWith("!")) f.push(`error: ${at}: update = !command is not allowed in .gitmodules (Git ignores it for safety)`);
    if (s.update && !["checkout", "rebase", "merge", "none"].includes(s.update) && !s.update.startsWith("!"))
      f.push(`error: ${at}: unknown update mode "${s.update}"`);
    if (s.branch && /\s|\.\./.test(s.branch)) f.push(`error: ${at}: branch "${s.branch}" is not a valid name`);
    if (s.url.endsWith("/")) f.push(`warning: ${at}: trailing slash in the URL`);
    for (const k of Object.keys(s.other))
      if (!["ignore", "shallow", "fetchrecursesubmodules"].includes(k)) f.push(`warning: ${at}: unknown setting ${k}`);
  }
  return f;
}
const gmValidate = tool({
  kh: "កម្មវិធីផ្ទៀងផ្ទាត់ឯកសារ .gitmodules",
  kind: "analyze",
  subj: [
    "a .gitmodules file: sections, required keys, duplicate paths, credentials in URLs and unsafe settings",
    "ឯកសារ .gitmodules៖ ផ្នែក key ដែលត្រូវការ ផ្លូវស្ទួន ព័ត៌មានសម្ងាត់ក្នុង URL និងការកំណត់មិនសុវត្ថិភាព",
  ],
  input: true,
  sensitive: true,
  options: [inp("Paste the .gitmodules file.", "បិទភ្ជាប់ឯកសារ .gitmodules។")],
  samples: [
    { input: '[submodule "libs/shared"]\n\tpath = libs/shared\n\turl = https://github.com/acme/shared.git\n\tbranch = main\n' },
    { input: '[submodule "a"]\n\tpath = x\n\turl = https://user:tok3n@host/a.git\n\tupdate = !rm -rf /\n[submodule "b"]\n\tpath = x\n' },
  ],
  related: ["gitmodules-file-generator", "git-submodule-sync-command-generator", "git-submodule-dependency-visualizer"],
  refs: ["gitmodules", "git-submodule"],
  run: (_o, text) => {
    const f = checkGitmodules(text);
    return out(
      f.length ? [`${f.length} finding(s)`, ...f].join("\n") : "Valid: every submodule has a path and a url and nothing unsafe was found.",
      "gitmodules-check.txt",
      { findings: f.length },
    );
  },
});

const viz = tool({
  kh: "កម្មវិធីបង្ហាញភាពអាស្រ័យនៃ Git Submodule",
  kind: "analyze",
  subj: [
    "the submodule dependencies of a repository as a tree and a Mermaid graph (several .gitmodules can be pasted for nested submodules)",
    "ភាពអាស្រ័យ submodule របស់ repository ជាដើមឈើ និងក្រាហ្វ Mermaid (អាចបិទភ្ជាប់ .gitmodules ច្រើនសម្រាប់ submodule ជាប់គ្នា)",
  ],
  input: true,
  sensitive: true,
  options: [
    inp(
      "Paste .gitmodules. For nested ones, start each file with a line `## path/of/the/submodule` (the root file needs no header).",
      "បិទភ្ជាប់ .gitmodules។ សម្រាប់ដែលជាប់គ្នា ចាប់ផ្តើមឯកសារនីមួយៗដោយបន្ទាត់ `## path/of/the/submodule` (ឯកសារឫសមិនត្រូវការក្បាលទេ)។",
    ),
  ],
  samples: [
    {
      input:
        '[submodule "shared"]\n\tpath = libs/shared\n\turl = https://github.com/acme/shared.git\n[submodule "ui"]\n\tpath = vendor/ui\n\turl = git@github.com:acme/ui.git\n## vendor/ui\n[submodule "icons"]\n\tpath = third_party/icons\n\turl = https://github.com/acme/icons.git',
    },
    { input: '[submodule "docs"]\n\tpath = docs\n\turl = ../docs.git' },
  ],
  related: ["git-submodule-status-analyzer", "gitmodules-file-validator", "git-branch-graph-visualizer"],
  refs: ["gitmodules", "git-submodule"],
  run: (_o, text) => {
    const parts = text.split(/^##\s*/m);
    const files: { at: string; text: string }[] = [{ at: "", text: parts[0] }];
    for (const p of parts.slice(1)) {
      const nl = p.indexOf("\n");
      files.push({ at: (nl < 0 ? p : p.slice(0, nl)).trim().replace(/\/$/, ""), text: nl < 0 ? "" : p.slice(nl + 1) });
    }
    if (files.length > 100) invalid("more than 100 nested files");
    const rows: string[] = ["(this repository)"];
    const edges: string[] = [];
    let count = 0;
    const ids = new Map<string, string>([["", "root"]]);
    const idOf = (p: string) => ids.get(p) ?? (ids.set(p, `s${ids.size}`), ids.get(p) as string);
    const walk = (at: string, depth: number) => {
      const f = files.find((x) => x.at === at);
      if (!f) return;
      const { subs } = parseGitmodules(f.text);
      subs.forEach((s, i) => {
        count += 1;
        const full = at ? `${at}/${s.path}` : s.path;
        rows.push(
          `${"    ".repeat(depth)}${i === subs.length - 1 ? "`-- " : "|-- "}${s.path}  ${maskUrl(s.url)}${s.branch ? ` @${s.branch}` : ""}`,
        );
        edges.push(`  ${idOf(at)}["${at || "this repo"}"] --> ${idOf(full)}["${s.path.replace(/"/g, "'")}"]`);
        if (count > 2000) invalid("more than 2000 submodules");
        walk(full, depth + 1);
      });
    };
    walk("", 0);
    if (!count) invalid("no submodules found");
    return out(
      [`${count} submodule(s)`, "", ...rows, "", "Mermaid", "```mermaid", "flowchart TD", ...edges, "```"].join("\n"),
      "submodule-graph.md",
      { submodules: count },
      "text/markdown",
    );
  },
});

export const submoduleTools: Record<string, GitTool> = {
  "git-submodule-configuration-generator": config,
  "git-submodule-add-command-generator": add,
  "git-submodule-init-command-generator": init,
  "git-submodule-update-command-generator": update,
  "git-submodule-sync-command-generator": sync,
  "git-submodule-remove-guide-generator": remove,
  "git-submodule-status-analyzer": statusAn,
  "gitmodules-file-generator": gmGen,
  "gitmodules-file-validator": gmValidate,
  "git-submodule-dependency-visualizer": viz,
  ...subtreeTools,
};
