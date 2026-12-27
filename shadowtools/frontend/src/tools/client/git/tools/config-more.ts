/* Git Tools module config (agent B): identity, includes, aliases, tools and credentials. Part 2 of 3. */
import { parseConfig } from "../core/b-config";
import { SCOPE_OPT, configBlock, val, type Pair } from "../core/b-config-kit";
import { bo, clean, fail, G, inp, listOpt, mk, need, note, out, refOpt, S, se, table, ta, tx, type GitTool } from "../core/b-kit";
import { configNet } from "./config-net";

const CR = ["git-config"] as const;
const SH = se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the commands are quoted for.", "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។");
const BUILTIN = new Set(
  "add am archive bisect blame branch bundle checkout cherry-pick clean clone commit config describe diff fetch format-patch gc grep init log merge mv notes pull push rebase reflog remote reset restore revert rm shortlog show stash status submodule switch tag worktree help version".split(
    " ",
  ),
);

export const configMore: Record<string, GitTool> = {
  "git-user-configuration-generator": mk({
    kind: "gen",
    refs: CR,
    kh: "កម្មវិធីបង្កើតការកំណត់អ្នកប្រើ Git",
    ov: [
      "Sets who you are in commits (user.name, user.email) and, optionally, commit signing with an SSH or GPG key. Shows how to use a private no-reply address.",
      "កំណត់ថាអ្នកជានរណាក្នុង commit (user.name, user.email) និងការចុះហត្ថលេខា commit ដោយគន្លឹះ SSH ឬ GPG តាមជម្រើស។ បង្ហាញរបៀបប្រើអាសយដ្ឋាន no-reply ឯកជន។",
    ],
    opts: [
      tx("name", "Sok Dara", "user.name: the name stored in every commit.", "user.name៖ ឈ្មោះដែលរក្សាទុកក្នុងរាល់ commit។"),
      tx(
        "email",
        "dara@example.com",
        "user.email (GitHub: ID+name@users.noreply.github.com keeps your address private).",
        "user.email (GitHub៖ ID+name@users.noreply.github.com រក្សាអាសយដ្ឋានឯកជន)។",
      ),
      se(
        "signing",
        ["none", "ssh", "gpg"],
        "none",
        "Sign commits with an SSH key (Git 2.34+) or a GPG key.",
        "ចុះហត្ថលេខា commit ដោយគន្លឹះ SSH (Git 2.34+) ឬគន្លឹះ GPG។",
      ),
      tx(
        "signingKey",
        "~/.ssh/id_ed25519.pub",
        "Public key file (ssh) or key id (gpg). Never a private key.",
        "ឯកសារគន្លឹះសាធារណៈ (ssh) ឬ key id (gpg)។ មិនមែនគន្លឹះឯកជនទេ។",
      ),
      SCOPE_OPT,
      SH,
    ],
    s: [{}, { signing: "ssh", scope: "local" }],
    run: (o) => {
      const sg = S(o, "signing", "none");
      const key = val(o, "signingKey");
      if (sg !== "none" && /PRIVATE KEY/.test(key)) fail("bPrivateKey");
      const e: Pair[] = [
        ["user.name", val(o, "name")],
        ["user.email", val(o, "email")],
        ...(sg === "none"
          ? []
          : ([
              ["gpg.format", sg === "ssh" ? "ssh" : "openpgp"],
              ["user.signingKey", key],
              ["commit.gpgSign", "true"],
            ] as Pair[])),
      ];
      return out(configBlock(o, e), "user-config.sh", {});
    },
  }),

  "git-multiple-account-configuration-generator": mk({
    kind: "gen",
    refs: ["git-config", "github-ssh"],
    kh: "កម្មវិធីបង្កើតការកំណត់គណនីច្រើន Git",
    ov: [
      "Different identity per folder: a main .gitconfig with includeIf gitdir rules and one small config file per account (work, personal ...).",
      "អត្តសញ្ញាណផ្សេងគ្នាក្នុងមួយថត៖ .gitconfig មេជាមួយច្បាប់ includeIf gitdir និងឯកសារ config តូចមួយក្នុងមួយគណនី (ការងារ ផ្ទាល់ខ្លួន ...)។",
    ],
    opts: [
      ta(
        "accounts",
        "One account per line: name|email|directory   (directory like ~/work/)",
        "មួយគណនីក្នុងមួយបន្ទាត់៖ name|email|directory (ថតដូច ~/work/)",
        "Sok Dara|dara@corp.example|~/work/\nSok Dara|dara@home.example|~/personal/",
      ),
      tx("defaultName", "Sok Dara", "Name for everything else.", "ឈ្មោះសម្រាប់អ្វីៗផ្សេងទៀត។"),
      tx("defaultEmail", "dara@home.example", "E-mail for everything else.", "អ៊ីមែលសម្រាប់អ្វីៗផ្សេងទៀត។"),
      SH,
    ],
    s: [{}, { accounts: "A B|a@x.org|~/a/", defaultName: "A B", defaultEmail: "a@x.org" }],
    run: (o) => {
      const rows = listOpt(o, "accounts").map((l) => l.split("|").map((x) => x.trim()));
      if (!rows.length) fail("emptyInput", { name: "accounts" });
      const main = ["[user]", `\tname = ${val(o, "defaultName")}`, `\temail = ${val(o, "defaultEmail")}`];
      const files: string[] = [];
      rows.forEach(([name, email, dir], i) => {
        if (!name || !email || !dir) fail("bParse", { what: "accounts", detail: `line ${i + 1} needs name|email|directory` });
        if (!/^[\p{L}\p{N}_@%+=:,./~\\ -]+$/u.test(dir)) fail("bBadPath", { value: dir.slice(0, 60) });
        const d = dir.endsWith("/") ? dir : `${dir}/`;
        const f = `~/.gitconfig-${d.replace(/^[~/.]+|\/$/g, "").replace(/[^A-Za-z0-9]+/g, "-") || `account${i + 1}`}`;
        main.push(`[includeIf "gitdir:${d}"]`, `\tpath = ${f}`);
        files.push(`# ${f}`, "[user]", `\tname = ${name}`, `\temail = ${email}`, "");
      });
      return out(
        [
          note(o, "~/.gitconfig"),
          ...main,
          "",
          ...files,
          note(o, "Check inside a repository of each folder"),
          G(o, "config", "user.email"),
          note(
            o,
            "gitdir: matches repositories below the folder, needs the trailing slash; use gitdir/i for case-insensitive paths. Git 2.36+ can also use hasconfig:remote.*.url:git@github.com:work/**",
          ),
        ].join("\n"),
        "multi-account.sh",
        {},
      );
    },
  }),

  "git-conditional-include-configuration-generator": mk({
    kind: "gen",
    refs: ["git-config"],
    kh: "កម្មវិធីបង្កើត Conditional Include របស់ Git",
    ov: [
      "Generates an [includeIf] block: by directory (gitdir), by branch (onbranch) or by remote URL (hasconfig), pointing to another config file.",
      "បង្កើតប្លុក [includeIf]៖ តាមថត (gitdir) តាម branch (onbranch) ឬតាម URL remote (hasconfig) ចង្អុលទៅឯកសារ config ផ្សេង។",
    ],
    opts: [
      se("condition", ["gitdir", "gitdir/i", "onbranch", "hasconfig:remote.*.url"], "gitdir", "Kind of condition.", "ប្រភេទលក្ខខណ្ឌ។"),
      tx(
        "pattern",
        "~/work/",
        "The pattern: a directory ending with /, a branch glob, or a URL glob.",
        "លំនាំ៖ ថតដែលបញ្ចប់ដោយ / glob branch ឬ glob URL។",
      ),
      tx("path", "~/.gitconfig-work", "Config file to include.", "ឯកសារ config ដែលត្រូវបញ្ចូល។"),
      SH,
    ],
    s: [{}, { condition: "onbranch", pattern: "release/**", path: "~/.gitconfig-release" }],
    run: (o) => {
      const c = S(o, "condition", "gitdir");
      const p = val(o, "pattern", "~/work/");
      const warn =
        c.startsWith("gitdir") && !p.endsWith("/") && !p.includes("*")
          ? [
              "",
              note(
                o,
                "NOTE: a gitdir pattern without a trailing / is matched as given; end it with / to include everything below the directory",
              ),
            ]
          : [];
      return out(
        [
          `[includeIf "${c}:${p.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"]`,
          `\tpath = ${val(o, "path")}`,
          ...warn,
          "",
          note(o, "Test: run this in a repository the condition should match and look for the origin"),
          G(o, "config", "--show-origin", "--list"),
        ].join("\n"),
        "include-if.cfg",
        {},
      );
    },
  }),

  "git-alias-generator": mk({
    kind: "gen",
    refs: ["git-config", "pro-git"],
    kh: "កម្មវិធីបង្កើត Git Alias",
    ov: [
      "Generates useful aliases (st, lg, last, undo, amend, unstage ...) from presets plus your own, with the config text and the commands. Shell aliases (starting with !) are marked.",
      "បង្កើត alias មានប្រយោជន៍ (st, lg, last, undo, amend, unstage ...) ពីការកំណត់ជាមុន និងរបស់អ្នក ជាមួយអត្ថបទ config និងពាក្យបញ្ជា។ alias សែល (ចាប់ផ្តើមដោយ !) ត្រូវបានសម្គាល់។",
    ],
    opts: [
      se("preset", ["basic", "log", "undo", "all"], "basic", "Which preset to include.", "ការកំណត់ជាមុនដែលត្រូវរួមបញ្ចូល។"),
      ta(
        "custom",
        "Your own aliases, one per line: name=command (for example co=checkout)",
        "alias របស់អ្នក មួយក្នុងមួយបន្ទាត់៖ name=command (ឧទាហរណ៍ co=checkout)",
      ),
      SCOPE_OPT,
      SH,
    ],
    s: [{ preset: "basic" }, { preset: "all", custom: "co=checkout\nwip=commit -am WIP" }],
    run: (o) => {
      const P: Record<string, [string, string][]> = {
        basic: [
          ["st", "status -sb"],
          ["co", "checkout"],
          ["br", "branch -vv"],
          ["ci", "commit"],
          ["sw", "switch"],
        ],
        log: [
          ["lg", "log --oneline --graph --decorate --all"],
          ["last", "log -1 HEAD --stat"],
          ["hist", "log --pretty=format:'%h %ad | %s%d [%an]' --graph --date=short"],
        ],
        undo: [
          ["unstage", "restore --staged --"],
          ["undo", "reset --soft HEAD~1"],
          ["amend", "commit --amend --no-edit"],
          ["discard", "restore --"],
        ],
      };
      const sel = S(o, "preset", "basic") === "all" ? [...P.basic, ...P.log, ...P.undo] : P[S(o, "preset", "basic")];
      const custom = listOpt(o, "custom").map((l) => {
        const i = l.indexOf("=");
        if (i < 1) fail("bParse", { what: "custom", detail: `"${l.slice(0, 40)}" is not name=command` });
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()] as [string, string];
      });
      const all = [...sel, ...custom];
      for (const [n] of all)
        if (!/^[A-Za-z][A-Za-z0-9-]*$/.test(n)) fail("bParse", { what: "alias name", detail: `"${n}" is not a valid alias name` });
      const shadow = all.filter(([n]) => BUILTIN.has(n)).map(([n]) => n);
      const e: Pair[] = all.map(([n, c]) => [`alias.${n}`, c]);
      return out(
        [
          configBlock(o, e),
          ...(shadow.length
            ? ["", note(o, `NOTE: git ignores aliases that have the name of a built-in command: ${shadow.join(", ")}`)]
            : []),
          ...(all.some(([, c]) => c.startsWith("!"))
            ? [note(o, "aliases starting with ! run a shell command: only add ones you understand")]
            : []),
        ].join("\n"),
        "aliases.sh",
        {},
      );
    },
  }),

  "git-alias-manager": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ["git-config"],
    kh: "កម្មវិធីគ្រប់គ្រង Git Alias",
    ov: [
      "Lists the aliases in a pasted config, finds problems (shadowing built-ins, recursion, duplicates, shell aliases) and applies add/remove.",
      "រាយ alias ក្នុង config ដែលបានបិទភ្ជាប់ រកបញ្ហា (បាំងពាក្យបញ្ជាភ្ជាប់មកជាមួយ recursion ស្ទួន alias សែល) ហើយអនុវត្ត add/remove។",
    ],
    opts: [
      inp("Paste a git config (the [alias] section is used).", "បិទភ្ជាប់ git config (ប្រើផ្នែក [alias])។"),
      ta("add", "Aliases to add: name=command, one per line.", "alias ដែលត្រូវបន្ថែម៖ name=command មួយក្នុងមួយបន្ទាត់។"),
      ta("remove", "Alias names to remove, one per line.", "ឈ្មោះ alias ដែលត្រូវលុប មួយក្នុងមួយបន្ទាត់។"),
    ],
    s: [
      { input: "[alias]\n\tst = status -sb\n\tcommit = commit -v\n\tls = !ls -la\n\tloop = loop2\n\tloop2 = loop\n", remove: "st" },
      { input: "[alias]\n\tst = status -sb\n", add: "co=checkout" },
    ],
    run: (o, text) => {
      const e = parseConfig(clean(need(text))).entries.filter((x) => x.section === "alias" && x.value !== null);
      const map = new Map(e.map((x) => [x.key, x.value as string]));
      for (const l of listOpt(o, "add")) {
        const i = l.indexOf("=");
        if (i < 1) fail("bParse", { what: "add", detail: `"${l.slice(0, 40)}" is not name=command` });
        map.set(l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim());
      }
      for (const r of listOpt(o, "remove")) map.delete(r.toLowerCase());
      const rows = [...map].map(([n, c]) => {
        const first = c.replace(/^!/, "").trim().split(/\s+/)[0];
        const probs = [
          BUILTIN.has(n) ? "shadows a built-in command (ignored by git)" : "",
          c.startsWith("!") ? "shell command" : "",
          map.has(first) && map.get(first) !== c && !c.startsWith("!")
            ? `calls alias ${first}${map.get(first)!.split(/\s+/)[0] === n ? " (loop)" : ""}`
            : "",
        ]
          .filter(Boolean)
          .join("; ");
        return [n, c, probs || "ok"];
      });
      return out(
        [table(["Alias", "Command", "Notes"], rows), "", "[alias]", ...[...map].map(([n, c]) => `\t${n} = ${c}`)].join("\n"),
        "aliases.txt",
        { aliases: map.size },
      );
    },
  }),

  "git-default-branch-configuration-generator": mk({
    kind: "gen",
    refs: ["git-config", "git-branch"],
    kh: "កម្មវិធីបង្កើតការកំណត់ Branch លំនាំដើម Git",
    ov: [
      "Sets init.defaultBranch for new repositories and shows the steps to rename an existing master branch to main safely.",
      "កំណត់ init.defaultBranch សម្រាប់ repository ថ្មី ហើយបង្ហាញជំហានប្តូរឈ្មោះ branch master ដែលមានស្រាប់ទៅ main ដោយសុវត្ថិភាព។",
    ],
    opts: [
      tx("name", "main", "Default branch name.", "ឈ្មោះ branch លំនាំដើម។"),
      bo("rename", false, "Also show how to rename the existing master branch.", "បង្ហាញរបៀបប្តូរឈ្មោះ branch master ដែលមានស្រាប់ផងដែរ។"),
      tx("old", "master", "Current branch name.", "ឈ្មោះ branch បច្ចុប្បន្ន។"),
      SH,
    ],
    s: [{}, { rename: true, name: "main", old: "master" }],
    run: (o) => {
      const n = refOpt(o, "name", "main");
      const old = refOpt(o, "old", "master");
      const base = configBlock(o, [["init.defaultBranch", n]], { scope: "global" });
      if (!o.bool("rename")) return out(base, "default-branch.sh", {});
      return out(
        [
          base,
          "",
          note(o, `Rename ${old} to ${n} in an existing repository`),
          G(o, "branch", "-m", old, n),
          G(o, "push", "-u", "origin", n),
          note(o, `Change the default branch in the hosting settings, then remove the old one`),
          G(o, "push", "origin", "--delete", old),
          note(o, "Everyone else:"),
          G(o, "fetch", "origin"),
          G(o, "branch", "-m", old, n),
          G(o, "branch", "-u", `origin/${n}`, n),
          G(o, "remote", "set-head", "origin", "-a"),
          note(o, "Update CI files, badges, branch protection rules and documentation that mention the old name"),
        ].join("\n"),
        "default-branch.sh",
        {},
      );
    },
  }),

  "git-default-editor-configuration-generator": mk({
    kind: "gen",
    refs: ["git-config"],
    kh: "កម្មវិធីបង្កើតការកំណត់កម្មវិធីកែលំនាំដើម Git",
    ov: [
      "Sets core.editor for commit messages and interactive rebase: VS Code, Vim, Nano, Emacs, Sublime, Notepad++ and others, with the right wait flag.",
      "កំណត់ core.editor សម្រាប់សារ commit និង interactive rebase៖ VS Code, Vim, Nano, Emacs, Sublime, Notepad++ និងផ្សេងទៀត ជាមួយទង់រង់ចាំត្រឹមត្រូវ។",
    ],
    opts: [
      se("editor", ["vscode", "vim", "nano", "emacs", "sublime", "notepad++", "idea", "textmate"], "vscode", "Editor.", "កម្មវិធីកែ។"),
      SCOPE_OPT,
      SH,
    ],
    s: [{}, { editor: "notepad++", shell: "powershell" }],
    run: (o) => {
      const E: Record<string, string> = {
        vscode: "code --wait",
        vim: "vim",
        nano: "nano",
        emacs: "emacs -nw",
        sublime: "subl -n -w",
        "notepad++": "'C:/Program Files/Notepad++/notepad++.exe' -multiInst -notabbar -nosession -noPlugin",
        idea: "idea --wait",
        textmate: "mate -w",
      };
      const ed = S(o, "editor", "vscode");
      return out(
        [
          configBlock(o, [["core.editor", E[ed]]]),
          "",
          note(o, "The editor must block until you close the file (the wait flag). Test: git commit --allow-empty, then close the editor"),
        ].join("\n"),
        "editor.sh",
        {},
      );
    },
  }),

  "git-diff-tool-configuration-generator": mk({
    kind: "gen",
    refs: ["git-config"],
    kh: "កម្មវិធីបង្កើតការកំណត់ Diff Tool Git",
    ov: [
      "Configures git difftool with a visual tool (VS Code, Meld, KDiff3, Beyond Compare, P4Merge, vimdiff) and the matching command line.",
      "កំណត់ git difftool ជាមួយឧបករណ៍មើលឃើញ (VS Code, Meld, KDiff3, Beyond Compare, P4Merge, vimdiff) និងបន្ទាត់ពាក្យបញ្ជាដែលត្រូវគ្នា។",
    ],
    opts: [
      se("tool", ["vscode", "meld", "kdiff3", "bc", "p4merge", "vimdiff"], "vscode", "Diff tool.", "ឧបករណ៍ diff។"),
      bo("noPrompt", true, "difftool.prompt=false: do not ask before every file.", "difftool.prompt=false៖ កុំសួរមុនឯកសារនីមួយៗ។"),
      SCOPE_OPT,
      SH,
    ],
    s: [{}, { tool: "meld", noPrompt: false }],
    run: (o) => {
      const t = S(o, "tool", "vscode");
      const e: Pair[] = [
        ["diff.tool", t],
        ...(t === "vscode" ? ([["difftool.vscode.cmd", "code --wait --diff $LOCAL $REMOTE"]] as Pair[]) : []),
        ["difftool.prompt", o.bool("noPrompt", true) ? "false" : "true"],
      ];
      return out(
        [configBlock(o, e), "", note(o, "Use"), G(o, "difftool", "HEAD~1", "HEAD"), G(o, "difftool", "--dir-diff")].join("\n"),
        "difftool.sh",
        {},
      );
    },
  }),

  "git-merge-tool-configuration-generator": mk({
    kind: "gen",
    refs: ["git-mergetool", "git-config"],
    kh: "កម្មវិធីបង្កើតការកំណត់ Merge Tool Git",
    ov: [
      "Configures git mergetool with a visual tool and sensible defaults (no .orig backup files, diff3/zdiff3 conflict style so the base is visible).",
      "កំណត់ git mergetool ជាមួយឧបករណ៍មើលឃើញ និងលំនាំដើមសមហេតុផល (គ្មានឯកសារបម្រុង .orig រចនាប័ទ្មជម្លោះ diff3/zdiff3 ដើម្បីឃើញមូលដ្ឋាន)។",
    ],
    opts: [
      se("tool", ["vscode", "meld", "kdiff3", "bc", "p4merge", "vimdiff"], "vscode", "Merge tool.", "ឧបករណ៍ merge។"),
      se(
        "conflictStyle",
        ["merge", "diff3", "zdiff3"],
        "zdiff3",
        "merge.conflictStyle: how conflict markers look (zdiff3 shows the base).",
        "merge.conflictStyle៖ រូបរាងសញ្ញាជម្លោះ (zdiff3 បង្ហាញ base)។",
      ),
      bo("keepBackup", false, "Keep .orig backup files.", "រក្សាឯកសារបម្រុង .orig។"),
      SCOPE_OPT,
      SH,
    ],
    s: [{}, { tool: "meld", keepBackup: true, conflictStyle: "diff3" }],
    run: (o) => {
      const t = S(o, "tool", "vscode");
      const e: Pair[] = [
        ["merge.tool", t],
        ...(t === "vscode" ? ([["mergetool.vscode.cmd", "code --wait --merge $REMOTE $LOCAL $BASE $MERGED"]] as Pair[]) : []),
        ["mergetool.keepBackup", o.bool("keepBackup") ? "true" : "false"],
        ["merge.conflictStyle", S(o, "conflictStyle", "zdiff3")],
      ];
      return out([configBlock(o, e), "", note(o, "Use during a conflict"), G(o, "mergetool")].join("\n"), "mergetool.sh", {});
    },
  }),

  "git-credential-helper-configuration-generator": mk({
    kind: "gen",
    sensitive: true,
    refs: ["git-credential", "git-config"],
    kh: "កម្មវិធីបង្កើតការកំណត់ Credential Helper Git",
    ov: [
      "Configures where Git keeps HTTPS credentials: Git Credential Manager, macOS keychain, libsecret, a timed cache, or (not recommended) plain-text store. Never takes a password.",
      "កំណត់កន្លែងដែល Git រក្សា credential HTTPS៖ Git Credential Manager macOS keychain libsecret cache មានពេលកំណត់ ឬ (មិនណែនាំ) store អត្ថបទធម្មតា។ មិនទទួលពាក្យសម្ងាត់ទេ។",
    ],
    opts: [
      se("helper", ["manager", "osxkeychain", "libsecret", "cache", "store"], "manager", "Credential helper.", "credential helper។"),
      tx(
        "host",
        "",
        "Limit to one host, for example https://github.com (empty = all hosts).",
        "កំណត់ត្រឹមម៉ាស៊ីនមួយ ឧទាហរណ៍ https://github.com (ទទេ = ទាំងអស់)។",
      ),
      tx("cacheSeconds", "3600", "Seconds for the cache helper.", "វិនាទីសម្រាប់ cache helper។"),
      bo(
        "useHttpPath",
        false,
        "credential.useHttpPath: separate credentials per repository path.",
        "credential.useHttpPath៖ credential ដាច់ដោយឡែកតាមផ្លូវ repository។",
      ),
      SCOPE_OPT,
      SH,
    ],
    s: [{}, { helper: "cache", cacheSeconds: "900", host: "https://git.example.com", scope: "local" }],
    run: (o) => {
      const h = S(o, "helper", "manager");
      const host = val(o, "host");
      if (host && !/^(https?:\/\/)?[A-Za-z0-9.-]+(:\d+)?(\/[A-Za-z0-9._/-]*)?$/.test(host))
        fail("bParse", { what: "host", detail: "expected a host such as https://git.example.com (no credentials, spaces or quotes)" });
      if (/\/\/[^/@]*@/.test(host)) fail("bParse", { what: "host", detail: "do not put credentials in the URL" });
      const value = h === "cache" ? `cache --timeout=${Math.max(1, Math.min(31536000, Number(S(o, "cacheSeconds", "3600")) || 3600))}` : h;
      const key = host ? `credential.${host}.helper` : "credential.helper";
      const e: Pair[] = [
        [key, value],
        ["credential.useHttpPath", o.bool("useHttpPath") ? "true" : ""],
      ];
      return out(
        [
          ...(h === "store"
            ? [note(o, "WARNING: store writes passwords UNENCRYPTED to ~/.git-credentials. Prefer manager, osxkeychain or libsecret."), ""]
            : []),
          configBlock(o, e),
          "",
          note(o, "Forget a saved credential (for example after rotating a token)"),
          `printf 'protocol=https\\nhost=${(host || "https://github.com").replace(/^https?:\/\//, "")}\\n\\n' | git credential reject`,
          note(o, "Use a personal access token as the password; never put it in the remote URL"),
        ].join("\n"),
        "credential-helper.sh",
        {},
      );
    },
  }),

  ...configNet,
};
