/* Git Troubleshooting Tools (agent D): analyzers of pasted error text, a read-only diagnostic script and a masked report template.
 * Analyzers list the evidence that matched and the safe fix first; they never claim certainty and never recommend disabling SSL verification. */
import { RULES, rulesFor } from "../core/d-rules";
import { diagnose, renderDiagnosis, type Vars } from "../core/d-diag";
import { ident, maskSecrets, oneLine, rel, textLines } from "../core/d-kit";
import { O, inp, invalid, out, refName, se, sq, tool, tx, ta, type GitOption, type GitTool, type Opts } from "../core/c-kit";
import { troubleshootingMoreTools } from "./troubleshooting-more";

export const TROUBLE_SLUGS = [
  "git-error-analyzer",
  "git-authentication-error-analyzer",
  "git-permission-denied-error-analyzer",
  "git-repository-not-found-error-analyzer",
  "git-remote-origin-error-analyzer",
  "git-push-rejected-error-analyzer",
  "git-non-fast-forward-error-analyzer",
  "git-pull-conflict-analyzer",
  "git-merge-conflict-error-analyzer",
  "git-rebase-conflict-error-analyzer",
  "git-detached-head-analyzer",
  "git-unrelated-histories-error-analyzer",
  "git-dubious-ownership-error-analyzer",
  "git-ssl-certificate-error-analyzer",
  "git-self-signed-certificate-error-analyzer",
  "git-ssh-connection-error-analyzer",
  "git-host-key-verification-error-analyzer",
  "git-proxy-connection-error-analyzer",
  "git-connection-timeout-error-analyzer",
  "git-large-file-push-error-analyzer",
  "git-http-413-error-analyzer",
  "git-rpc-failed-error-analyzer",
  "git-index-lock-error-analyzer",
  "git-corrupted-index-error-analyzer",
  "git-corrupted-object-error-analyzer",
  "git-submodule-error-analyzer",
  "git-lfs-error-analyzer",
  "git-hook-error-analyzer",
  "git-line-ending-error-analyzer",
  "git-file-permission-error-analyzer",
  "git-case-sensitive-file-conflict-analyzer",
  "git-long-file-path-error-analyzer",
  "git-shallow-clone-error-analyzer",
  "git-diagnostic-script-generator",
  "git-troubleshooting-report-generator",
];
export const TROUBLE_REFS = ["git-docs", "pro-git", "git-config", "git-http-ssl"];

/** Realistic error texts per rule id: the samples of the analyzers. */
export const ERR: Record<string, string> = {
  "ssh-publickey":
    "git@github.com: Permission denied (publickey).\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.",
  "auth-failed":
    "remote: Support for password authentication was removed on August 13, 2021.\nfatal: Authentication failed for 'https://github.com/acme/app.git/'",
  "no-write-access":
    "remote: Permission to acme/app.git denied to mallory.\nfatal: unable to access 'https://github.com/acme/app.git/': The requested URL returned error: 403",
  "repo-not-found": "remote: Repository not found.\nfatal: repository 'https://github.com/acme/ap.git/' not found",
  "remote-missing": "fatal: 'origin' does not appear to be a git repository\nfatal: Could not read from remote repository.",
  "no-commits-refspec": "error: src refspec main does not match any\nerror: failed to push some refs to 'git@github.com:acme/app.git'",
  "non-fast-forward":
    "To github.com:acme/app.git\n ! [rejected]        main -> main (fetch first)\nerror: failed to push some refs to 'github.com:acme/app.git'\nhint: Updates were rejected because the remote contains work that you do\nhint: not have locally.",
  "push-hook-declined":
    "remote: error: GH006: Protected branch update failed for refs/heads/main.\nremote: error: Changes must be made through a pull request.\n ! [remote rejected] main -> main (protected branch hook declined)",
  divergent:
    "hint: You have divergent branches and need to specify how to reconcile them.\nfatal: Need to specify how to reconcile divergent branches.",
  "pull-overwrite":
    "error: Your local changes to the following files would be overwritten by merge:\n\tsrc/app.ts\nPlease commit your changes or stash them before you merge.\nAborting",
  "merge-conflict":
    "Auto-merging src/app.ts\nCONFLICT (content): Merge conflict in src/app.ts\nAutomatic merge failed; fix conflicts and then commit the result.",
  "rebase-conflict":
    'error: could not apply 3f2a1b0... Add retry logic\nhint: Resolve all conflicts manually, mark them as resolved with\nhint: "git add/rm <conflicted_files>", then run "git rebase --continue".',
  "detached-head":
    "Note: switching to 'v1.2.0'.\n\nYou are in 'detached HEAD' state. You can look around, make experimental\nchanges and commit them.",
  "unrelated-histories": "fatal: refusing to merge unrelated histories",
  "dubious-ownership":
    "fatal: detected dubious ownership in repository at '/srv/app'\nTo add an exception for this directory, call:\n\n\tgit config --global --add safe.directory /srv/app",
  "ssl-cert":
    "fatal: unable to access 'https://git.corp.example/team/app.git/': SSL certificate problem: unable to get local issuer certificate",
  "ssh-network": "ssh: connect to host github.com port 22: Connection timed out\nfatal: Could not read from remote repository.",
  "ssh-key-file":
    "@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @\nPermissions 0644 for '/home/dev/.ssh/id_ed25519' are too open.",
  "host-key":
    "@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @\nOffending ECDSA key in /home/dev/.ssh/known_hosts:12\nHost key verification failed.",
  proxy: "fatal: unable to access 'https://github.com/acme/app.git/': Received HTTP code 407 from proxy after CONNECT",
  timeout:
    "fatal: unable to access 'https://github.com/acme/app.git/': Failed to connect to github.com port 443 after 21034 ms: Couldn't connect to server",
  "large-file":
    "remote: error: File assets/video.mp4 is 187.40 MB; this exceeds GitHub's file size limit of 100.00 MB\nremote: error: GH001: Large files detected. You may want to try Git Large File Storage.",
  "http-413": "error: RPC failed; HTTP 413 curl 22 The requested URL returned error: 413\nfatal: the remote end hung up unexpectedly",
  "rpc-failed":
    "error: RPC failed; curl 55 OpenSSL SSL_write: Connection reset by peer\nfatal: the remote end hung up unexpectedly\nEverything up-to-date",
  "index-lock":
    "fatal: Unable to create '/home/dev/app/.git/index.lock': File exists.\n\nAnother git process seems to be running in this repository, e.g.\nan editor opened by 'git commit'.",
  "corrupt-index": "error: bad index file sha1 signature\nfatal: index file corrupt",
  "corrupt-object":
    "error: object file .git/objects/3f/2a1b0c9d is empty\nfatal: loose object 3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a (stored in .git/objects/3f/2a1b0c9d) is corrupt",
  submodule:
    "fatal: No url found for submodule path 'libs/core' in .gitmodules\nfatal: Unable to find current revision in submodule path 'libs/core'",
  lfs: "Error downloading object: assets/logo.psd (a1b2c3d): Smudge error: Error downloading assets/logo.psd\nbatch response: This repository is over its data quota.",
  "hook-failed":
    "husky - pre-commit hook exited with code 1 (error)\nhusky - command not found in PATH=/usr/bin:/bin\nerror: failed to push some refs",
  "line-endings":
    "warning: in the working copy of 'src/app.js', LF will be replaced by CRLF the next time Git touches it\n./deploy.sh: line 2: $'\\r': command not found",
  "file-mode": "diff --git a/run.sh b/run.sh\nold mode 100755\nnew mode 100644",
  "case-collision":
    "warning: the following paths have collided (e.g. case-sensitive paths\non a case-insensitive filesystem) and only one from the same\ncolliding group is in the working tree:\n  'docs/Readme.md'\n  'docs/README.md'",
  "long-path":
    "error: unable to create file src/main/java/com/example/very/deep/package/name/Handler.java: Filename too long\nwarning: Clone succeeded, but checkout failed.",
  shallow:
    "fatal: --unshallow on a complete repository does not make sense\nfatal: bad revision 'v1.0.0..HEAD'\nfatal: no merge base found",
  "not-a-repo": "fatal: not a git repository (or any of the parent directories): .git",
  identity: "Author identity unknown\n\n*** Please tell me who you are.\n\nfatal: unable to auto-detect email address",
  pathspec: "error: pathspec 'feature/login' did not match any file(s) known to git",
  "branch-exists": "fatal: A branch named 'feature/login' already exists.",
};

export interface TroubleDef {
  slug: string;
  kh: string;
  subj: [string, string];
  tags: string[];
  samples: [string, string];
  /** Extra read-only commands shown after the diagnosis. */
  also?: string[];
}

const OS_VALUES = ["linux", "macos", "windows"] as const;
export const diagOptions = (): GitOption[] => [
  inp(
    "Paste the error output of the Git command (several lines are fine). Secrets in URLs are masked in the result.",
    "បិទភ្ជាប់លទ្ធផលកំហុសរបស់ពាក្យបញ្ជា Git (អាចច្រើនបន្ទាត់)។ សម្ងាត់ក្នុង URL ត្រូវបានបិទបាំងក្នុងលទ្ធផល។",
  ),
  se("os", OS_VALUES, "linux", "Your operating system, to show matching commands.", "ប្រព័ន្ធប្រតិបត្តិការរបស់អ្នក ដើម្បីបង្ហាញពាក្យបញ្ជាត្រឹមត្រូវ។"),
  O.remote(),
  tx("branch", "main", "Branch name used in the example commands.", "ឈ្មោះ branch ដែលប្រើក្នុងពាក្យបញ្ជាគំរូ។"),
  tx("host", "github.com", "Git host name used in the example commands.", "ឈ្មោះ host Git ដែលប្រើក្នុងពាក្យបញ្ជាគំរូ។"),
  tx("path", "/srv/app", "Repository path used in the example commands.", "ផ្លូវ repository ដែលប្រើក្នុងពាក្យបញ្ជាគំរូ។"),
];

export function readVars(o: Opts): Vars {
  const remote = ident(o.str("remote", "origin") ?? "origin", "remote", 60);
  const host = ident((o.str("host", "github.com") ?? "github.com").toLowerCase(), "host", 100);
  const path = oneLine(o.str("path", "/srv/app") ?? "/srv/app", "path", 200);
  return {
    remote,
    branch: refName(o.str("branch", "main") ?? "main", "branch"),
    host,
    path: sq(path),
    os: o.choice("os", OS_VALUES, "linux"),
  };
}

const ANALYZER_EXTRA: Pair2 = [
  "The analysis is pattern matching on the text you paste. It lists likely causes, not a certainty, and it cannot see your configuration; run the read-only commands it suggests.",
  "ការវិភាគគឺផ្គូផ្គងលំនាំលើអត្ថបទដែលអ្នកបិទភ្ជាប់។ វាបង្ហាញមូលហេតុដែលអាចមាន មិនមែនការបញ្ជាក់ទេ ហើយមើលមិនឃើញការកំណត់របស់អ្នក ដូច្នេះសូមរត់ពាក្យបញ្ជាអានតែប៉ុណ្ណោះដែលវាណែនាំ។",
];
type Pair2 = readonly [string, string];

function analyzer(d: TroubleDef): GitTool {
  const mine = d.tags.includes("*") ? RULES : rulesFor(d.tags);
  return tool({
    kh: d.kh,
    kind: "analyze",
    subj: d.subj,
    extra: ANALYZER_EXTRA as unknown as [string, string],
    input: true,
    sensitive: true,
    options: diagOptions(),
    samples: [
      { input: d.samples[0], os: "linux" },
      { input: d.samples[1], os: "windows", remote: "upstream", branch: "develop", host: "gitlab.com" },
    ],
    related: rel(d.slug, TROUBLE_SLUGS, 3).concat(["git-troubleshooting-report-generator"]).slice(0, 4),
    refs: TROUBLE_REFS,
    run: (o, text) => {
      if (!text.trim()) invalid("paste the error output first");
      const v = readVars(o);
      const matches = diagnose(text, mine);
      const others = matches.length ? [] : diagnose(text, RULES);
      const body = renderDiagnosis(`${d.slug.replace(/^git-/, "").replace(/-/g, " ")}`, matches, others, v);
      const extra = d.also?.length
        ? ["", "Also useful (read-only):", ...d.also.map((c) => `  ${c.replace(/\{host\}/g, v.host).replace(/\{remote\}/g, v.remote)}`)]
        : [];
      return out([body, ...extra].join("\n"), "git-diagnosis.txt", { matched: matches.length });
    },
  });
}

const DEFS: TroubleDef[] = [
  {
    slug: "git-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស Git",
    subj: ["any Git error output against about 40 known patterns", "លទ្ធផលកំហុស Git ណាមួយ ប្រៀបធៀបនឹងលំនាំដែលស្គាល់ប្រហែល ៤០"],
    tags: ["*"],
    samples: [ERR["non-fast-forward"], ERR["dubious-ownership"]],
  },
  {
    slug: "git-authentication-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុសការផ្ទៀងផ្ទាត់ Git",
    subj: [
      "Git authentication errors (HTTPS tokens, passwords and credential helpers)",
      "កំហុសការផ្ទៀងផ្ទាត់ Git (token HTTPS ពាក្យសម្ងាត់ និង credential helper)",
    ],
    tags: ["auth"],
    samples: [ERR["auth-failed"], ERR["ssh-publickey"]],
  },
  {
    slug: "git-permission-denied-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស Permission denied របស់ Git",
    subj: ["Permission denied, 403 and protected-branch errors", "កំហុស Permission denied, 403 និង protected branch"],
    tags: ["permission"],
    samples: [ERR["ssh-publickey"], ERR["no-write-access"]],
  },
  {
    slug: "git-repository-not-found-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស Repository not found",
    subj: ["'Repository not found' and 404 errors", "កំហុស 'Repository not found' និង 404"],
    tags: ["notfound"],
    samples: [ERR["repo-not-found"], ERR["remote-missing"]],
  },
  {
    slug: "git-remote-origin-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស remote origin របស់ Git",
    subj: ["missing, duplicate or upstream-less remote errors", "កំហុស remote ដែលបាត់ ស្ទួន ឬគ្មាន upstream"],
    tags: ["origin"],
    samples: [ERR["remote-missing"], ERR["no-commits-refspec"]],
  },
  {
    slug: "git-push-rejected-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស push ត្រូវបានបដិសេធ",
    subj: [
      "rejected pushes (non-fast-forward, hooks, protected branches)",
      "push ដែលត្រូវបានបដិសេធ (non-fast-forward, hook, protected branch)",
    ],
    tags: ["push"],
    samples: [ERR["non-fast-forward"], ERR["push-hook-declined"]],
  },
  {
    slug: "git-non-fast-forward-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស non-fast-forward",
    subj: ["non-fast-forward and 'fetch first' push errors", "កំហុស push non-fast-forward និង 'fetch first'"],
    tags: ["nff"],
    samples: [ERR["non-fast-forward"], ERR.divergent],
  },
  {
    slug: "git-pull-conflict-analyzer",
    kh: "កម្មវិធីវិភាគ conflict ពេល pull",
    subj: [
      "pull failures: divergent branches, overwritten changes and conflicts",
      "pull បរាជ័យ៖ branch ដាច់គ្នា ការផ្លាស់ប្តូរត្រូវសរសេរជាន់ និង conflict",
    ],
    tags: ["pull"],
    samples: [ERR.divergent, ERR["pull-overwrite"]],
  },
  {
    slug: "git-merge-conflict-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស merge conflict",
    subj: ["merge conflict messages and an unfinished merge", "សារ merge conflict និង merge ដែលមិនទាន់បញ្ចប់"],
    tags: ["merge"],
    samples: [ERR["merge-conflict"], ERR["unrelated-histories"]],
    also: ["git diff --name-only --diff-filter=U"],
  },
  {
    slug: "git-rebase-conflict-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស rebase conflict",
    subj: ["rebase stopped at a conflict or an unfinished rebase", "rebase ឈប់នៅ conflict ឬ rebase ដែលមិនទាន់បញ្ចប់"],
    tags: ["rebase"],
    samples: [
      ERR["rebase-conflict"],
      "You are currently rebasing branch 'feature' on '3f2a1b0'.\n  (fix conflicts and then run \"git rebase --continue\")",
    ],
  },
  {
    slug: "git-detached-head-analyzer",
    kh: "កម្មវិធីវិភាគ detached HEAD",
    subj: ["a detached HEAD state and how to keep or leave it", "ស្ថានភាព detached HEAD និងរបៀបរក្សា ឬចាកចេញ"],
    tags: ["detached"],
    samples: [ERR["detached-head"], "HEAD detached at 3f2a1b0\nnothing to commit, working tree clean"],
  },
  {
    slug: "git-unrelated-histories-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស unrelated histories",
    subj: ["'refusing to merge unrelated histories'", "'refusing to merge unrelated histories'"],
    tags: ["unrelated"],
    samples: [
      ERR["unrelated-histories"],
      "From github.com:acme/app\n * branch            main       -> FETCH_HEAD\nfatal: refusing to merge unrelated histories",
    ],
  },
  {
    slug: "git-dubious-ownership-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស dubious ownership",
    subj: ["'detected dubious ownership in repository' (safe.directory)", "'detected dubious ownership in repository' (safe.directory)"],
    tags: ["dubious"],
    samples: [
      ERR["dubious-ownership"],
      "fatal: detected dubious ownership in repository at 'C:/work/app'\n'C:/work/app' is owned by:\n\t'S-1-5-21-111-222-333-1001'",
    ],
  },
  {
    slug: "git-ssl-certificate-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុសវិញ្ញាបនបត្រ SSL របស់ Git",
    subj: ["TLS/SSL certificate errors, with a safe fix (CA bundle) first", "កំហុសវិញ្ញាបនបត្រ TLS/SSL ជាមួយដំណោះស្រាយសុវត្ថិភាព (CA bundle) មុន"],
    tags: ["ssl"],
    samples: [
      ERR["ssl-cert"],
      "fatal: unable to access 'https://git.example.com/a.git/': server certificate verification failed. CAfile: none CRLfile: none",
    ],
    also: ["git config --show-origin --get-regexp '^http\\..*ssl'"],
  },
  {
    slug: "git-self-signed-certificate-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុសវិញ្ញាបនបត្រ self-signed",
    subj: ["self-signed or private-CA certificate errors", "កំហុសវិញ្ញាបនបត្រ self-signed ឬ private CA"],
    tags: ["selfsigned"],
    samples: [
      "fatal: unable to access 'https://git.lab.local/a.git/': SSL certificate problem: self signed certificate",
      "fatal: unable to access 'https://git.corp/a.git/': SSL certificate problem: self-signed certificate in certificate chain",
    ],
    also: [
      "openssl s_client -connect {host}:443 -showcerts </dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates   # inspect the certificate the server presents",
    ],
  },
  {
    slug: "git-ssh-connection-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុសការតភ្ជាប់ SSH",
    subj: ["SSH connection and key-file errors", "កំហុសការតភ្ជាប់ SSH និងឯកសារ key"],
    tags: ["ssh"],
    samples: [ERR["ssh-network"], ERR["ssh-key-file"]],
    also: ["ssh -vT git@{host}"],
  },
  {
    slug: "git-host-key-verification-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស host key verification",
    subj: ["'Host key verification failed' and changed host key warnings", "'Host key verification failed' និងការព្រមាន host key ផ្លាស់ប្តូរ"],
    tags: ["hostkey"],
    samples: [
      ERR["host-key"],
      "The authenticity of host 'git.example.com (203.0.113.5)' can't be established.\nED25519 key fingerprint is SHA256:abc.\nHost key verification failed.",
    ],
  },
  {
    slug: "git-proxy-connection-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស proxy របស់ Git",
    subj: ["proxy connection errors (407, CONNECT, unresolved proxy)", "កំហុស proxy (407, CONNECT, proxy មិនអាចដោះស្រាយ)"],
    tags: ["proxy"],
    samples: [ERR.proxy, "fatal: unable to access 'https://github.com/acme/app.git/': Could not resolve proxy: proxy.old-office.example"],
  },
  {
    slug: "git-connection-timeout-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស connection timeout",
    subj: ["connection timeouts, DNS failures and resets", "ការតភ្ជាប់អស់ពេល ការបរាជ័យ DNS និងការ reset"],
    tags: ["timeout"],
    samples: [ERR.timeout, "fatal: unable to access 'https://gitlab.com/acme/app.git/': Could not resolve host: gitlab.com"],
  },
  {
    slug: "git-large-file-push-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស push ឯកសារធំ",
    subj: ["pushes rejected for large files (100 MB limit, pack size)", "push ត្រូវបានបដិសេធដោយសារឯកសារធំ (កំណត់ ១០០ MB ទំហំ pack)"],
    tags: ["largefile"],
    samples: [
      ERR["large-file"],
      "remote: fatal: pack exceeds maximum allowed size (2.00 GiB)\nerror: remote unpack failed: index-pack abnormal exit",
    ],
  },
  {
    slug: "git-http-413-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស HTTP 413",
    subj: ["HTTP 413 Request Entity Too Large on push", "HTTP 413 Request Entity Too Large ពេល push"],
    tags: ["413"],
    samples: [ERR["http-413"], "error: RPC failed; HTTP 413 curl 22 The requested URL returned error: 413 Request Entity Too Large"],
  },
  {
    slug: "git-rpc-failed-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស RPC failed",
    subj: ["'RPC failed', early EOF and hung-up remote errors", "កំហុស 'RPC failed', early EOF និង remote ដាច់"],
    tags: ["rpc"],
    samples: [
      ERR["rpc-failed"],
      "error: RPC failed; curl 92 HTTP/2 stream 5 was not closed cleanly: CANCEL (err 8)\nfatal: early EOF\nfatal: fetch-pack: invalid index-pack output",
    ],
  },
  {
    slug: "git-index-lock-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស index.lock",
    subj: ["'Unable to create index.lock: File exists'", "'Unable to create index.lock: File exists'"],
    tags: ["indexlock"],
    samples: [ERR["index-lock"], "fatal: Unable to create 'C:/work/app/.git/refs/heads/main.lock': File exists."],
  },
  {
    slug: "git-corrupted-index-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស index ខូច",
    subj: ["a corrupted index file (staging area)", "ឯកសារ index ដែលខូច (staging area)"],
    tags: ["corruptindex"],
    samples: [ERR["corrupt-index"], "fatal: index file smaller than expected"],
  },
  {
    slug: "git-corrupted-object-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស object ខូច",
    subj: ["missing or corrupted objects reported by fsck or fetch", "object ដែលបាត់ ឬខូច ដែលរាយការណ៍ដោយ fsck ឬ fetch"],
    tags: ["corruptobject"],
    samples: [
      ERR["corrupt-object"],
      "error: refs/heads/main does not point to a valid object!\nfatal: bad object HEAD\nbroken link from tree 3f2a1b to blob a1b2c3",
    ],
  },
  {
    slug: "git-submodule-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស submodule",
    subj: ["submodule mapping, initialisation and missing-commit errors", "កំហុសការផ្គូផ្គង ការចាប់ផ្តើម និង commit បាត់របស់ submodule"],
    tags: ["submodule"],
    samples: [
      ERR.submodule,
      "fatal: transport 'file' not allowed\nfatal: clone of '../lib' into submodule path 'lib' failed\nfatal: Server does not allow request for unadvertised object 3f2a1b0",
    ],
  },
  {
    slug: "git-lfs-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស Git LFS",
    subj: ["Git LFS install, authorisation, quota and pointer errors", "កំហុស Git LFS ពាក់ព័ន្ធការដំឡើង ការអនុញ្ញាត quota និង pointer"],
    tags: ["lfs"],
    samples: [
      ERR.lfs,
      "git: 'lfs' is not a git command. See 'git --help'.\nThis repository is configured for Git LFS but 'git-lfs' was not found on your path.",
    ],
  },
  {
    slug: "git-hook-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស hook របស់ Git",
    subj: ["failing or non-runnable Git hooks (husky, pre-commit)", "hook Git ដែលបរាជ័យ ឬមិនអាចរត់ (husky, pre-commit)"],
    tags: ["hook"],
    samples: [
      ERR["hook-failed"],
      ".git/hooks/pre-commit: line 1: #!/bin/bash^M: bad interpreter: No such file or directory\nerror: cannot run .git/hooks/pre-commit: No such file or directory",
    ],
  },
  {
    slug: "git-line-ending-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស line ending",
    subj: ["LF/CRLF warnings and scripts broken by CRLF", "ការព្រមាន LF/CRLF និង script ដែលខូចដោយ CRLF"],
    tags: ["lineending"],
    samples: [ERR["line-endings"], "fatal: CRLF would be replaced by LF in src/app.js."],
  },
  {
    slug: "git-file-permission-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុសសិទ្ធិឯកសារ",
    subj: [
      "file mode and permission errors (executable bit, read-only, ownership)",
      "កំហុស mode និងសិទ្ធិឯកសារ (executable bit, read-only, ម្ចាស់)",
    ],
    tags: ["filemode"],
    samples: [
      ERR["file-mode"],
      "error: unable to create file build/out.js: Permission denied\nfatal: cannot create directory at 'build': Permission denied",
    ],
  },
  {
    slug: "git-case-sensitive-file-conflict-analyzer",
    kh: "កម្មវិធីវិភាគ conflict អក្សរធំតូចក្នុងឈ្មោះឯកសារ",
    subj: ["case-only file name collisions on Windows and macOS", "ឈ្មោះឯកសារជាន់គ្នាដោយសារតែអក្សរធំតូចលើ Windows និង macOS"],
    tags: ["case"],
    samples: [
      ERR["case-collision"],
      "error: The following untracked working tree files would be overwritten by checkout:\n\tdocs/readme.md\nfatal: destination exists, source=Docs, destination=docs",
    ],
  },
  {
    slug: "git-long-file-path-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុសផ្លូវឯកសារវែង",
    subj: ["'Filename too long' errors on Windows", "កំហុស 'Filename too long' លើ Windows"],
    tags: ["longpath"],
    samples: [
      ERR["long-path"],
      "error: unable to create file node_modules/.pnpm/very-long/node_modules/pkg/dist/index.js: Filename too long",
    ],
  },
  {
    slug: "git-shallow-clone-error-analyzer",
    kh: "កម្មវិធីវិភាគកំហុស shallow clone",
    subj: [
      "errors caused by a shallow clone (missing history, tags or merge base)",
      "កំហុសដែលបង្កដោយ shallow clone (ប្រវត្តិ tag ឬ merge base បាត់)",
    ],
    tags: ["shallow"],
    samples: [ERR.shallow, "fatal: shallow file has changed since we read it"],
  },
];

const analyzers: Record<string, GitTool> = Object.fromEntries(DEFS.map((d) => [d.slug, analyzer(d)]));

export { DEFS as TROUBLE_DEFS };
export const troubleshootingTools: Record<string, GitTool> = { ...analyzers, ...troubleshootingMoreTools };
void ta;
void textLines;
void maskSecrets;
