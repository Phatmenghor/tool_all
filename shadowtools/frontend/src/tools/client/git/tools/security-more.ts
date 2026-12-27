/* Git Security Tools, part 2: removal planning, rotation, filter-repo, commit and tag signing, and the verification and policy generators. */
import { O, bo, destructive, invalid, nu, out, pathArg, q, refName, revArg, se, sq, tool, tx, type GitTool } from "../core/c-kit";
import { securityReportTools } from "./security-reports";

const REFS = ["github-secret-scanning", "git-filter-repo", "git-rewriting-history"];

const fileRemoval = tool({
  kh: "កម្មវិធីរៀបចំផែនការលុបឯកសាររសើបពី Git",
  kind: "gen",
  subj: [
    "the safe steps to stop tracking a sensitive file (rotate, untrack, ignore, check history)",
    "ជំហានសុវត្ថិភាពដើម្បីឈប់តាមដានឯកសាររសើប (rotate untrack ignore ពិនិត្យប្រវត្តិ)",
  ],
  extra: [
    "These steps do not rewrite history. If the file was ever pushed, its content is still in old commits: use the history removal planner.",
    "ជំហានទាំងនេះមិនសរសេរប្រវត្តិឡើងវិញទេ។ បើឯកសារធ្លាប់ត្រូវបាន push មាតិការបស់វានៅក្នុង commit ចាស់៖ ប្រើកម្មវិធីរៀបចំផែនការលុបប្រវត្តិ។",
  ],
  options: [
    tx("path", ".env", "Path of the file.", "ផ្លូវឯកសារ។"),
    bo("pushed", true, "The file was already pushed to a remote.", "ឯកសារត្រូវបាន push ទៅ remote រួច។"),
    O.shell(),
  ],
  samples: [{}, { path: "config/credentials.json", pushed: false, shell: "powershell" }],
  related: ["git-history-secret-removal-planner", "git-credential-rotation-checklist-generator", "git-sensitive-file-detector"],
  refs: ["git-rm", "gitignore", "github-secret-scanning"].filter((r) => r !== "git-rm"),
  run: (o) => {
    const qq = q(o.choice("shell", ["bash", "powershell"] as const, "bash"));
    const p = pathArg(o.str("path", ".env") ?? "");
    const pushed = o.bool("pushed", true);
    return out(
      [
        "1. Rotate first (if the file held real secrets)",
        "   Revoke the keys, tokens and passwords in it and issue new ones. Do this before anything else: a leaked secret stays leaked.",
        "",
        "2. Stop tracking the file but keep your local copy",
        `   git rm --cached -- ${qq(p)}`,
        "",
        "3. Ignore it so it is not added again",
        `   echo ${qq(`/${p}`)} >> .gitignore`,
        "   git add .gitignore",
        `   git commit -m "chore: stop tracking ${p.replace(/["\\$`]/g, "")}"`,
        "",
        "4. Provide a template without secrets",
        `   copy the file to ${qq(`${p}.example`)} with placeholder values and commit it`,
        "",
        pushed
          ? "5. History: the file is still in earlier commits and on the remote. Plan the history cleanup (git-history-secret-removal-planner); until then treat the secrets as public."
          : "5. The file was never pushed: the old commits are local only. Still check with git log --all -- " +
            qq(p) +
            " before you push.",
      ].join("\n"),
      "remove-sensitive-file.txt",
    );
  },
});

const histRemoval = tool({
  kh: "កម្មវិធីរៀបចំផែនការលុបអាថ៌កំបាំងពីប្រវត្តិ Git",
  kind: "guard",
  subj: [
    "removing a leaked secret from the Git history (rotate, inventory, backup, rewrite, force-push, clean up the host)",
    "ការលុបអាថ៌កំបាំងដែលលេចធ្លាយពីប្រវត្តិ Git (rotate បញ្ជី បម្រុងទុក សរសេរឡើងវិញ force-push សម្អាត host)",
  ],
  extra: [
    "The rewrite itself is produced by the filter-repo command generator behind a confirm option; this plan only lists read-only commands.",
    "ការសរសេរឡើងវិញត្រូវបានបង្កើតដោយកម្មវិធីបង្កើតពាក្យបញ្ជា filter-repo នៅពីក្រោយជម្រើសបញ្ជាក់៖ ផែនការនេះបង្ហាញតែពាក្យបញ្ជាអានតែប៉ុណ្ណោះ។",
  ],
  options: [
    se("host", ["github", "gitlab", "other"], "github", "Where the repository is hosted.", "កន្លែងដែល repository ត្រូវបានដាក់។"),
    nu("collaborators", 3, 1, 10000, "People or machines with a clone.", "មនុស្ស ឬម៉ាស៊ីនដែលមាន clone។"),
    bo("public", false, "The repository is public or was public at some time.", "repository ជាសាធារណៈ ឬធ្លាប់ជាសាធារណៈ។"),
  ],
  samples: [{}, { host: "gitlab", collaborators: 40, public: true }],
  related: [
    "git-filter-repo-command-generator",
    "git-credential-rotation-checklist-generator",
    "git-history-secret-scan-command-generator",
  ],
  refs: REFS,
  run: (o) => {
    const host = o.choice("host", ["github", "gitlab", "other"] as const, "github");
    const n = o.int("collaborators", 3, 1, 10000);
    const pub = o.bool("public", false);
    return out(
      [
        "Removing a secret from history",
        "==============================",
        "Step 1 is always the same: ROTATE THE SECRET. Rewriting history does not undo a leak: anyone who cloned, forked or cached it still has it" +
          (pub ? ", and this repository is or was public, so assume it was copied" : "") +
          ".",
        "",
        "1. Rotate (revoke and replace) the secret, update the places that use it, and check the provider's access log for use you do not recognize.",
        "",
        "2. Inventory (read-only)",
        "   git log --all --oneline -S'<a part of the secret>'   # commits that added or removed it",
        "   git for-each-ref --format='%(refname)' | head          # refs that may contain it (branches, tags, notes)",
        "",
        "3. Backup",
        "   git clone --mirror <url> secret-cleanup-backup.git",
        "",
        "4. Rewrite in a fresh clone with git filter-repo (use the filter-repo command generator; it has a preview, a backup and a confirm gate)",
        "",
        "5. Verify: search again with step 2 and a scanner (Gitleaks or TruffleHog) over all refs.",
        "",
        `6. Publish: force-push all refs with a lease (coordinate first; protected branches need a temporary rule change). ${n} clone(s) must be re-cloned: a pull would merge the old history back in.`,
        "",
        `7. Clean the host: ${host === "github" ? "GitHub keeps pull request refs (refs/pull/*) and cached views that a push cannot remove: contact GitHub Support to purge them and ask for a garbage collection. Check forks." : host === "gitlab" ? "GitLab keeps merge request refs and may cache objects: ask the administrator to run housekeeping, and check forks and CI job logs and artifacts." : "ask the host to run garbage collection and to remove cached refs and forks."}`,
        "",
        "8. Prevent: install a pre-commit secret scan, enable push protection or secret scanning on the host, and keep secrets in a secret manager.",
        "",
        "Alternative for a short list of files: BFG Repo-Cleaner. It has the same consequences (rewritten history, force push).",
      ].join("\n"),
      "history-secret-removal.md",
      {},
      "text/markdown",
    );
  },
});

const KINDS: Record<string, string[]> = {
  aws: [
    "IAM console or aws iam create-access-key / delete-access-key: create the new key, switch applications, then delete the old key",
    "Check CloudTrail for calls made with the leaked key (look for unknown regions and services)",
  ],
  github: [
    "Settings > Developer settings: delete the token, create a new one with the least scope and an expiry",
    "Review the security log of the account and the repositories the token could reach",
  ],
  gitlab: [
    "User settings > Access tokens: revoke the token and create a replacement with a short expiry",
    "Check the audit events of the group and the CI variables that used it",
  ],
  slack: ["Revoke the token in the app settings (or regenerate it) and reinstall if needed", "Check the audit logs for unknown API calls"],
  stripe: [
    "Roll the key in the dashboard (it supports an expiry for the old key)",
    "Check recent API requests and webhooks for activity you do not recognize",
  ],
  google: [
    "Delete or regenerate the API key and add application and API restrictions to the new one",
    "Check usage and billing for spikes",
  ],
  database: [
    "Change the password of the database user and restrict the user to the host and database it needs",
    "Look at the connection log for unknown clients; consider rotating dependent secrets",
  ],
  ssh: [
    "Remove the public key from every host and service where it was authorized (authorized_keys, deploy keys, host settings)",
    "Generate a new key pair (ssh-keygen -t ed25519) and keep the private key out of the repository",
  ],
  npm: ["npm token revoke <id> and create a new granular token", "Check the package versions published since the leak"],
  generic: ["Revoke or disable the secret at its provider", "Create a replacement with the least privilege and an expiry"],
};
const rotation = tool({
  kh: "កម្មវិធីបង្កើតបញ្ជីត្រួតពិនិត្យការប្តូរព័ត៌មានសម្ងាត់",
  kind: "gen",
  subj: [
    "a credential rotation checklist for a leaked secret (revoke, replace, redeploy, audit)",
    "បញ្ជីត្រួតពិនិត្យការប្តូរព័ត៌មានសម្ងាត់សម្រាប់អាថ៌កំបាំងដែលលេចធ្លាយ (revoke ជំនួស deploy ឡើងវិញ audit)",
  ],
  options: [
    se("kind", Object.keys(KINDS), "aws", "Kind of secret.", "ប្រភេទអាថ៌កំបាំង។"),
    bo("pushed", true, "The secret reached a remote.", "អាថ៌កំបាំងបានដល់ remote។"),
  ],
  samples: [{}, { kind: "database", pushed: false }],
  related: ["git-history-secret-removal-planner", "git-sensitive-file-removal-planner", "git-security-checklist-generator"],
  refs: ["github-secret-scanning", "github-pat", "gitleaks"],
  run: (o) => {
    const k = o.choice("kind", Object.keys(KINDS), "aws");
    return out(
      [
        "# Credential rotation checklist",
        "",
        "Step 1 is to rotate. Do not wait for the history cleanup.",
        "",
        `- [ ] ${KINDS[k][0]}`,
        `- [ ] ${KINDS[k][1]}`,
        "- [ ] Store the new secret in a secret manager or the CI secret store, never in the repository",
        "- [ ] Update every consumer (services, CI, scheduled jobs, teammates) and redeploy",
        "- [ ] Confirm the old secret no longer works",
        o.bool("pushed", true)
          ? "- [ ] Treat the old value as public: it was pushed. Plan the history cleanup afterwards"
          : "- [ ] The secret never left your machine: still remove it from the commit before you push",
        "- [ ] Write down what happened, when, and what was checked",
        "- [ ] Add a scan to pre-commit or CI so it cannot happen silently again",
      ].join("\n"),
      "rotation-checklist.md",
      {},
      "text/markdown",
    );
  },
});

const filterRepo = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា git filter-repo",
  kind: "guard",
  subj: [
    "a git filter-repo command that removes a path or replaces text in the whole history",
    "ពាក្យបញ្ជា git filter-repo ដែលលុបផ្លូវមួយ ឬជំនួសអត្ថបទក្នុងប្រវត្តិទាំងមូល",
  ],
  options: [
    se("mode", ["remove-path", "replace-text", "big-blobs"], "remove-path", "What to rewrite.", "អ្វីដែលត្រូវសរសេរឡើងវិញ។"),
    tx("path", ".env", "Path to remove from every commit (remove-path).", "ផ្លូវដែលត្រូវលុបពីគ្រប់ commit (remove-path)។"),
    tx(
      "expressions",
      "expressions.txt",
      "File with replace rules (replace-text). Create it yourself, never type a secret on the command line.",
      "ឯកសារដែលមានច្បាប់ជំនួស (replace-text)។ បង្កើតវាដោយខ្លួនឯង កុំវាយអាថ៌កំបាំងលើបន្ទាត់ពាក្យបញ្ជា។",
    ),
    nu("sizeMb", 50, 1, 100000, "Remove blobs larger than this many MB (big-blobs).", "លុប blob ធំជាងចំនួន MB នេះ (big-blobs)។"),
    O.remote(),
    O.confirm(),
  ],
  samples: [
    { mode: "remove-path", path: ".env" },
    { mode: "replace-text", expressions: "expressions.txt", confirm: true },
  ],
  related: [
    "git-history-secret-removal-planner",
    "git-credential-rotation-checklist-generator",
    "git-history-secret-scan-command-generator",
  ],
  refs: ["git-filter-repo", "git-rewriting-history", "github-secret-scanning"],
  run: (o) => {
    const mode = o.choice("mode", ["remove-path", "replace-text", "big-blobs"] as const, "remove-path");
    const remote = refName(o.str("remote", "origin") ?? "origin", "remote");
    let cmd: string;
    if (mode === "remove-path") cmd = `git filter-repo --invert-paths --path ${sq(pathArg(o.str("path", ".env") ?? ""))}`;
    else if (mode === "replace-text")
      cmd = `git filter-repo --replace-text ${sq(pathArg(o.str("expressions", "expressions.txt") ?? "", "expressions"))}`;
    else cmd = `git filter-repo --strip-blobs-bigger-than ${o.int("sizeMb", 50, 1, 100000)}M`;
    return out(
      destructive({
        title: "git filter-repo rewrites every commit that is affected and removes the origin remote",
        lost: "the old commit ids, all signatures, and the link to open pull requests; every clone made before the rewrite becomes incompatible",
        recover: "from the mirror backup you make in step 2 (the reflog of the rewritten clone does not keep the old history)",
        preview: [
          "git filter-repo --analyze   # writes a report to .git/filter-repo/analysis, changes no history",
          "git status --short && git stash list   # the clone must be fresh and clean",
          "# replace-text: expressions.txt holds lines like  literal:<the secret>==>***REMOVED***  (keep the file private and delete it afterwards)",
        ],
        backup: [
          `git clone --mirror "$(git remote get-url ${remote})" ../cleanup-backup.git`,
          "# run the rewrite in a separate fresh clone, not in your working repository",
        ],
        command: [
          cmd,
          "",
          `# filter-repo removes the remote on purpose; add it back and publish with a lease (coordinate first):`,
          `git remote add ${remote} <url>`,
          `git push --force-with-lease --all ${remote}`,
          `git push --force-with-lease --tags ${remote}`,
          "# every collaborator must re-clone; rotate the secret before all of this",
        ],
        confirm: o.bool("confirm", false),
      }),
      "filter-repo.sh",
    );
  },
});

const keyId = (v: string): string => {
  const s = v.trim();
  if (!/^(?:[0-9A-Fa-f]{8,40}|[^\s@'"`$;|&<>\\]+@[^\s@'"`$;|&<>\\]+\.[A-Za-z]{2,})$/.test(s))
    invalid("key must be a key id (8 to 40 hex characters) or an e-mail address");
  return s;
};
const gpg = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ចុះហត្ថលេខា GPG",
  kind: "cmd",
  subj: [
    "the Git configuration and commands for GPG signing of commits and tags",
    "ការកំណត់ Git និងពាក្យបញ្ជាសម្រាប់ចុះហត្ថលេខា GPG លើ commit និង tag",
  ],
  options: [
    tx("key", "3AA5C34371567BD2", "GPG key id (long form) or e-mail.", "លេខសម្គាល់ key GPG (ទម្រង់វែង) ឬអ៊ីមែល។"),
    se("scope", ["global", "local"], "global", "Where to store the settings.", "កន្លែងរក្សាទុកការកំណត់។"),
    bo("signAll", true, "Sign every commit (commit.gpgsign).", "ចុះហត្ថលេខាគ្រប់ commit (commit.gpgsign)។"),
    bo("signTags", true, "Sign every annotated tag (tag.gpgSign, Git 2.23+).", "ចុះហត្ថលេខាគ្រប់ tag (tag.gpgSign, Git 2.23+)។"),
    tx("program", "", "Path of the gpg program if it is not the default (empty for none).", "ផ្លូវកម្មវិធី gpg ប្រសិនបើមិនមែនលំនាំដើម (ទទេគឺគ្មាន)។"),
  ],
  samples: [{}, { key: "dev@example.com", scope: "local", signAll: false, signTags: false, program: "/opt/homebrew/bin/gpg" }],
  related: [
    "git-ssh-commit-signing-configuration-generator",
    "git-commit-signature-verification-generator",
    "git-signed-commit-policy-generator",
  ],
  refs: ["git-signing", "gpg-docs", "github-signing"],
  run: (o) => {
    const key = keyId(o.str("key", "3AA5C34371567BD2") ?? "");
    const sc = o.choice("scope", ["global", "local"] as const, "global");
    const prog = (o.str("program", "") ?? "").trim();
    return out(
      [
        "# 1. find your key id (the part after the slash on the sec line)",
        "gpg --list-secret-keys --keyid-format=long",
        "",
        `# 2. tell Git`,
        `git config --${sc} user.signingkey ${key}`,
        ...(o.bool("signAll", true) ? [`git config --${sc} commit.gpgsign true`] : []),
        ...(o.bool("signTags", true) ? [`git config --${sc} tag.gpgSign true`] : []),
        ...(prog ? [`git config --${sc} gpg.program ${sq(pathArg(prog, "program"))}`] : []),
        "",
        "# 3. let gpg ask for the passphrase in the terminal (add to ~/.bashrc or ~/.zshrc)",
        "export GPG_TTY=$(tty)",
        "",
        "# 4. give the PUBLIC key to the host (Settings > SSH and GPG keys)",
        `gpg --armor --export ${key}`,
        "",
        "# 5. test",
        'git commit --allow-empty -S -m "test: signed commit" && git log --show-signature -1',
      ].join("\n"),
      "gpg-signing.sh",
    );
  },
});

const sshSign = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ចុះហត្ថលេខា SSH សម្រាប់ Commit",
  kind: "cmd",
  subj: [
    "the Git configuration for signing commits with an SSH key (Git 2.34+), including the allowed signers file",
    "ការកំណត់ Git សម្រាប់ចុះហត្ថលេខា commit ដោយ SSH key (Git 2.34+) រួមទាំងឯកសារអ្នកចុះហត្ថលេខាដែលអនុញ្ញាត",
  ],
  options: [
    tx("keyFile", "~/.ssh/id_ed25519.pub", "Path of the PUBLIC key file.", "ផ្លូវឯកសារ key សាធារណៈ។"),
    tx("email", "dev@example.com", "E-mail used in the allowed signers file.", "អ៊ីមែលដែលប្រើក្នុងឯកសារអ្នកចុះហត្ថលេខាដែលអនុញ្ញាត។"),
    se("scope", ["global", "local"], "global", "Where to store the settings.", "កន្លែងរក្សាទុកការកំណត់។"),
    tx("allowed", "~/.config/git/allowed_signers", "Allowed signers file path.", "ផ្លូវឯកសារអ្នកចុះហត្ថលេខាដែលអនុញ្ញាត។"),
  ],
  samples: [{}, { keyFile: "~/.ssh/id_ecdsa.pub", email: "ada@example.org", scope: "local", allowed: "~/.ssh/allowed_signers" }],
  related: ["git-commit-signature-verification-generator", "git-gpg-signing-configuration-generator", "ssh-public-key-viewer"],
  refs: ["git-signing", "openssh-ssh-keygen", "github-signing"],
  run: (o) => {
    const p = (v: string, n: string) => {
      const s = pathArg(v, n);
      if (!/^[A-Za-z0-9._/~-]+$/.test(s)) invalid(`${n} may use letters, digits and . _ - / ~`);
      return s;
    };
    const key = p(o.str("keyFile", "~/.ssh/id_ed25519.pub") ?? "", "keyFile");
    if (!key.endsWith(".pub")) invalid("use the public key file (ending in .pub), never the private key");
    const email = (o.str("email", "") ?? "").trim();
    if (!/^[^\s@'"`$;|&<>\\]+@[^\s@'"`$;|&<>\\]+\.[A-Za-z]{2,}$/.test(email)) invalid("enter a plain e-mail address");
    const sc = o.choice("scope", ["global", "local"] as const, "global");
    const allowed = p(o.str("allowed", "~/.config/git/allowed_signers") ?? "", "allowed");
    return out(
      [
        "# Needs Git 2.34 or newer and OpenSSH 8.0 or newer",
        `git config --${sc} gpg.format ssh`,
        `git config --${sc} user.signingkey ${key}`,
        `git config --${sc} commit.gpgsign true`,
        `git config --${sc} gpg.ssh.allowedSignersFile ${allowed}`,
        "",
        "# allowed signers: who may be trusted when git verifies a signature",
        `mkdir -p "$(dirname ${allowed.replace(/^~/, "$HOME")})"`,
        `echo "${email} $(cat ${key.replace(/^~/, "$HOME")})" >> ${allowed.replace(/^~/, "$HOME")}`,
        "",
        "# upload the public key to the host as a SIGNING key (separate from the authentication key)",
        "# then test:",
        'git commit --allow-empty -S -m "test: ssh-signed commit" && git log --show-signature -1',
      ].join("\n"),
      "ssh-signing.sh",
    );
  },
});

const verifyCommit = tool({
  kh: "កម្មវិធីបង្កើតការផ្ទៀងផ្ទាត់ហត្ថលេខា Commit",
  kind: "cmd",
  subj: ["read-only commands that show and verify commit signatures", "ពាក្យបញ្ជាអានតែប៉ុណ្ណោះដែលបង្ហាញ និងផ្ទៀងផ្ទាត់ហត្ថលេខា commit"],
  options: [
    tx(
      "range",
      "HEAD",
      "Revision or range (for example HEAD, v1.0..HEAD, origin/main..HEAD).",
      "revision ឬជួរ (ឧទាហរណ៍ HEAD, v1.0..HEAD, origin/main..HEAD)។",
    ),
    nu("count", 20, 1, 100000, "How many commits to list.", "ចំនួន commit ដែលត្រូវរាយ។"),
  ],
  samples: [{}, { range: "origin/main..HEAD", count: 100 }],
  related: [
    "git-tag-signature-verification-generator",
    "git-signed-commit-policy-generator",
    "git-ssh-commit-signing-configuration-generator",
  ],
  refs: ["git-signing", "git-log", "github-signing"],
  run: (o) => {
    const r = o.str("range", "HEAD") ?? "";
    const ok = r.includes("..")
      ? r
          .split("..")
          .map((x) => revArg(x || "HEAD"))
          .join("..")
      : revArg(r);
    const n = o.int("count", 20, 1, 100000);
    return out(
      [
        `git log -n ${n} --format='%h %G? %GS %s' ${ok}`,
        "# %G?: G good, B bad, U good but untrusted, X expired, Y expired key, R revoked key, E cannot check (missing key), N no signature",
        "",
        "# one commit with the full verification text",
        `git verify-commit ${r.includes("..") ? "<commit>" : ok}`,
        `git log --show-signature -n 1 ${r.includes("..") ? "<commit>" : ok}`,
        "",
        "# ssh signatures need: git config gpg.ssh.allowedSignersFile <file>; gpg signatures need the public key in your keyring",
      ].join("\n"),
      "verify-commits.sh",
    );
  },
});

const verifyTag = tool({
  kh: "កម្មវិធីបង្កើតការផ្ទៀងផ្ទាត់ហត្ថលេខា Tag",
  kind: "cmd",
  subj: [
    "read-only commands that verify one tag or list which tags are signed",
    "ពាក្យបញ្ជាអានតែប៉ុណ្ណោះដែលផ្ទៀងផ្ទាត់ tag មួយ ឬរាយ tag ណាដែលបានចុះហត្ថលេខា",
  ],
  options: [tx("tag", "v1.0.0", "Tag name.", "ឈ្មោះ tag។"), tx("pattern", "v*", "Pattern of tags to list.", "លំនាំនៃ tag ដែលត្រូវរាយ។")],
  samples: [{}, { tag: "release-2026.1", pattern: "release-*" }],
  related: ["git-commit-signature-verification-generator", "git-protected-tag-configuration-generator", "git-tag-command-generator"],
  refs: ["git-signing", "git-tag", "github-signing"],
  run: (o) => {
    const tag = refName(o.str("tag", "v1.0.0") ?? "", "tag");
    const pat = pathArg(o.str("pattern", "v*") ?? "", "pattern");
    if (!/^[A-Za-z0-9._*?/-]+$/.test(pat)) invalid("pattern may use letters, digits and . _ - / * ?");
    return out(
      [
        `git verify-tag ${tag}`,
        `git tag -v ${tag}   # same, plus the tag message`,
        "",
        "# which tags carry a signature (Git 2.x; lightweight tags have none)",
        `git tag -l ${sq(pat)} --format='%(refname:short) %(if)%(contents:signature)%(then)signed%(else)UNSIGNED%(end)'`,
        "",
        "# a signed tag proves who created the tag, not that the code is safe",
      ].join("\n"),
      "verify-tags.sh",
    );
  },
});

const policy = tool({
  kh: "កម្មវិធីបង្កើតគោលនយោបាយ Commit ដែលបានចុះហត្ថលេខា",
  kind: "gen",
  subj: [
    "a signed commit policy: host settings and a CI script that fails on unsigned commits",
    "គោលនយោបាយ commit ដែលបានចុះហត្ថលេខា៖ ការកំណត់ host និងស្គ្រីប CI ដែលបរាជ័យនៅពេលមាន commit មិនបានចុះហត្ថលេខា",
  ],
  extra: [
    "The CI script needs the signers' public keys (keyring or allowed signers file) on the runner; otherwise every signature shows as E.",
    "ស្គ្រីប CI ត្រូវការ key សាធារណៈរបស់អ្នកចុះហត្ថលេខា (keyring ឬឯកសារអ្នកចុះហត្ថលេខា) នៅលើ runner បើមិនដូច្នោះទេគ្រប់ហត្ថលេខាបង្ហាញជា E។",
  ],
  options: [
    O.main(),
    O.remote(),
    se(
      "strictness",
      ["signed", "trusted"],
      "signed",
      "signed accepts any good or untrusted signature; trusted needs G only.",
      "signed ទទួលយកហត្ថលេខាល្អ ឬមិនទុកចិត្តណាមួយ៖ trusted ត្រូវការ G តែប៉ុណ្ណោះ។",
    ),
  ],
  samples: [{}, { main: "master", remote: "upstream", strictness: "trusted" }],
  related: [
    "git-commit-signature-verification-generator",
    "git-gpg-signing-configuration-generator",
    "github-branch-protection-rule-generator",
  ],
  refs: ["git-signing", "github-signing", "github-protected-branches"],
  run: (o) => {
    const main = refName(o.str("main", "main") ?? "main", "main");
    const remote = refName(o.str("remote", "origin") ?? "origin", "remote");
    const good = o.choice("strictness", ["signed", "trusted"] as const, "signed") === "trusted" ? "G" : "GU";
    return out(
      [
        "Signed commit policy",
        "====================",
        "Host settings",
        `- GitHub: branch protection or ruleset for ${main}: "Require signed commits" (note: squash and rebase merges made on the web are signed by GitHub).`,
        '- GitLab: Settings > Repository > Push rules: "Reject unsigned commits" (Premium).',
        "",
        "Developers: sign with GPG or an SSH key (see the signing configuration tools) and upload the public key to the host.",
        "",
        "CI check (bash; fails when a commit in the range is not signed)",
        "```bash",
        "#!/usr/bin/env bash",
        "set -eu",
        `base=\${1:-${remote}/${main}}`,
        "bad=0",
        'for c in $(git rev-list "$base..HEAD"); do',
        '  status=$(git log -1 --format=%G? "$c")',
        '  case "$status" in',
        `    ${good.length === 1 ? "G" : "G | U"}) ;;`,
        '    *) echo "unsigned or unverifiable commit $c (status $status)" >&2; bad=1 ;;',
        "  esac",
        "done",
        'exit "$bad"',
        "```",
      ].join("\n"),
      "signed-commit-policy.md",
      {},
      "text/markdown",
    );
  },
});

export const securityMoreTools: Record<string, GitTool> = {
  "git-sensitive-file-removal-planner": fileRemoval,
  "git-history-secret-removal-planner": histRemoval,
  "git-credential-rotation-checklist-generator": rotation,
  "git-filter-repo-command-generator": filterRepo,
  "git-gpg-signing-configuration-generator": gpg,
  "git-ssh-commit-signing-configuration-generator": sshSign,
  "git-commit-signature-verification-generator": verifyCommit,
  "git-tag-signature-verification-generator": verifyTag,
  "git-signed-commit-policy-generator": policy,
  ...securityReportTools,
};
void q;
