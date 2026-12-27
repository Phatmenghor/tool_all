/* Git Installation and Platform Tools (agent D), part 2: first-time setup, corporate network, proxy and CA, editor and cross-platform configuration. */
import { gen } from "../core/d-install-kit";
import { ident, items, noCredUrl, oneLine } from "../core/d-kit";
import { bo, invalid, se, sq, tx, type GitOption, type GitTool, type Opts } from "../core/c-kit";

const OS3 = ["linux", "macos", "windows"] as const;
const osOpt = (): GitOption => se("os", OS3, "linux", "Operating system.", "ប្រព័ន្ធប្រតិបត្តិការ។");
const S = (v: string) => sq(v);

const firstTime = gen(
  "git-first-time-setup-generator",
  "កម្មវិធីបង្កើតការរៀបចំ Git លើកដំបូង",
  "the first-time Git configuration (identity, default branch, editor, pull, line endings, credential helper, signing)",
  "ការកំណត់ Git លើកដំបូង (អត្តសញ្ញាណ branch លំនាំដើម editor pull line ending credential helper ហត្ថលេខា)",
  [
    osOpt(),
    tx("name", "Your Name", "user.name.", "user.name។"),
    tx(
      "email",
      "you@example.com",
      "user.email (a noreply address keeps your email private).",
      "user.email (អាសយដ្ឋាន noreply រក្សាអ៊ីមែលរបស់អ្នកឯកជន)។",
    ),
    tx("defaultBranch", "main", "init.defaultBranch.", "init.defaultBranch។"),
    tx("editor", "nano", "core.editor (for example nano, vim, 'code --wait').", "core.editor (ឧទាហរណ៍ nano, vim, 'code --wait')។"),
    se(
      "pull",
      ["rebase", "merge", "ff-only"],
      "ff-only",
      "How `git pull` reconciles diverged branches.",
      "របៀបដែល `git pull` ផ្សះផ្សា branch ដែលដាច់គ្នា។",
    ),
    bo("autoSetupRemote", true, "push.autoSetupRemote (Git 2.37+).", "push.autoSetupRemote (Git 2.37+)។"),
    se("signing", ["none", "ssh"], "none", "Sign commits with an SSH key (Git 2.34+).", "ចុះហត្ថលេខា commit ដោយ SSH key (Git 2.34+)។"),
    tx(
      "signingKey",
      "~/.ssh/id_ed25519.pub",
      "Public key file for SSH signing (never a private key).",
      "ឯកសារកូនសោសាធារណៈសម្រាប់ចុះហត្ថលេខា SSH (មិនមែនកូនសោឯកជន)។",
    ),
  ],
  [{}, { os: "windows", pull: "rebase", signing: "ssh", editor: "code --wait" }],
  (o) => {
    const os = o.choice("os", OS3, "linux");
    const email = oneLine(o.str("email", "") ?? "", "email", 120);
    if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) invalid("email does not look like an address");
    const key = oneLine(o.str("signingKey", "") ?? "", "signingKey", 150);
    if (/PRIVATE|\.pem$|id_[a-z0-9]+$/.test(key) && !key.endsWith(".pub")) invalid("give the PUBLIC key file (.pub), never a private key");
    const L = [
      `# bash / PowerShell (${os}); each line only edits ~/.gitconfig`,
      `git config --global user.name ${S(oneLine(o.str("name", "") ?? "", "name", 80))}`,
      `git config --global user.email ${S(email)}`,
      `git config --global init.defaultBranch ${S(o.str("defaultBranch", "main") ?? "main")}`,
      `git config --global core.editor ${S(oneLine(o.str("editor", "nano") ?? "", "editor", 80))}`,
      `git config --global ${{ rebase: "pull.rebase true", merge: "pull.rebase false", "ff-only": "pull.ff only" }[o.choice("pull", ["rebase", "merge", "ff-only"] as const, "ff-only")]}`,
      `git config --global core.autocrlf ${os === "windows" ? "true" : "input"}`,
      `git config --global credential.helper ${os === "windows" ? "manager" : os === "macos" ? "osxkeychain" : "'cache --timeout=3600'"}`,
    ];
    if (o.bool("autoSetupRemote", true)) L.push("git config --global push.autoSetupRemote true");
    if (os === "windows") L.push("git config --global core.longpaths true");
    if (o.choice("signing", ["none", "ssh"] as const, "none") === "ssh")
      L.push(
        "git config --global gpg.format ssh",
        `git config --global user.signingkey ${S(key)}`,
        "git config --global commit.gpgsign true",
        "# Register the same public key as a *signing key* on your host, and add it to an allowed-signers file to verify locally:",
        "# git config --global gpg.ssh.allowedSignersFile ~/.config/git/allowed_signers",
      );
    L.push("", "git config --global --list --show-origin   # review the result");
    return L.join("\n");
  },
);

function proxyBlock(o: Opts): string[] {
  const proxy = noCredUrl(o.str("proxy", "") ?? "", "proxy");
  if (!/^(https?|socks5h?):\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/.test(proxy)) invalid("proxy must look like http://proxy.example.com:8080");
  const no = items(o.str("noProxy", "") ?? "").map((h) => ident(h, "noProxy", 100));
  const L = [`git config --global http.proxy ${proxy}`, `git config --global https.proxy ${proxy}`];
  const am = o.choice("auth", ["none", "basic", "ntlm", "negotiate", "anyauth"] as const, "none");
  if (am !== "none")
    L.push(
      `git config --global http.proxyAuthMethod ${am}   # Git asks for the proxy user and password interactively; they are not stored in the config`,
    );
  L.push(
    "",
    "# Environment variables used by Git and curl (add to your shell profile):",
    `export HTTPS_PROXY=${proxy} HTTP_PROXY=${proxy}`,
    ...(no.length ? [`export NO_PROXY=${S(no.join(","))}`] : []),
  );
  for (const h of no) L.push(`git config --global http.https://${h}/.proxy ""   # bypass the proxy for ${h}`);
  return L;
}
const proxyOpts = (): GitOption[] => [
  tx("proxy", "http://proxy.example.com:8080", "Proxy URL WITHOUT user and password.", "URL proxy ដោយគ្មានអ្នកប្រើ និងពាក្យសម្ងាត់។"),
  tx("noProxy", "git.internal.example.com, localhost", "Hosts that bypass the proxy, comma separated.", "host ដែលរំលង proxy ផ្តាច់ដោយក្បៀស។"),
  se("auth", ["none", "basic", "ntlm", "negotiate", "anyauth"], "none", "Proxy authentication method.", "វិធីផ្ទៀងផ្ទាត់ proxy។"),
];

const proxy = gen(
  "git-corporate-proxy-setup-generator",
  "កម្មវិធីបង្កើតការរៀបចំ proxy ក្រុមហ៊ុនសម្រាប់ Git",
  "Git settings for a corporate HTTP proxy (with bypass list) and an SSH ProxyCommand, never with a password in a URL",
  "ការកំណត់ Git សម្រាប់ proxy HTTP ក្រុមហ៊ុន (ជាមួយបញ្ជីរំលង) និង ProxyCommand របស់ SSH ដោយមិនដាក់ពាក្យសម្ងាត់ក្នុង URL",
  [...proxyOpts(), tx("sshHost", "github.com", "Host for the SSH proxy example.", "host សម្រាប់ឧទាហរណ៍ SSH proxy។"), osOpt()],
  [{}, { proxy: "http://10.0.0.5:3128", noProxy: "localhost", auth: "ntlm", os: "windows", sshHost: "gitlab.com" }],
  (o) => {
    const host = ident(o.str("sshHost", "github.com") ?? "", "sshHost", 100),
      p = new URL(noCredUrl(o.str("proxy", "") ?? "", "proxy")),
      hp = `${p.hostname}:${p.port || "8080"}`;
    const win = o.choice("os", OS3, "linux") === "windows";
    return [
      "# HTTP(S) remotes",
      ...proxyBlock(o),
      "",
      "# SSH remotes through an HTTP CONNECT proxy: add to ~/.ssh/config",
      `Host ${host}`,
      win
        ? `  ProxyCommand connect.exe -H ${hp} %h %p   # connect.exe ships with Git for Windows`
        : `  ProxyCommand nc -X connect -x ${hp} %h %p   # OpenBSD netcat`,
      "",
      "# If port 22 is blocked, GitHub also listens on ssh.github.com:443 (check your host's documentation for its equivalent).",
      "",
      "# Never write the proxy password in a URL or config file: it ends up in history and backups. Use the interactive prompt, Kerberos/NTLM single sign-on or a credential helper.",
    ].join("\n");
  },
);

const SYS: Record<string, string[]> = {
  linux: [
    "# Debian/Ubuntu",
    "sudo cp company-ca.crt /usr/local/share/ca-certificates/company-ca.crt && sudo update-ca-certificates",
    "# RHEL/Fedora",
    "sudo cp company-ca.crt /etc/pki/ca-trust/source/anchors/ && sudo update-ca-trust",
  ],
  macos: [
    "sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain company-ca.crt",
    "# Apple's git (Secure Transport) then uses the system keychain; Homebrew's git uses OpenSSL: use http.sslCAInfo for it.",
  ],
  windows: [
    "# Import into the Windows store (PowerShell, administrator): Import-Certificate -FilePath .\\company-ca.crt -CertStoreLocation Cert:\\LocalMachine\\Root",
    "git config --global http.sslBackend schannel   # Git for Windows then trusts the Windows store",
  ],
};
function caBlock(o: Opts): string[] {
  const os = o.choice("os", OS3, "linux");
  const path = oneLine(o.str("certPath", "") ?? "", "certPath", 200);
  if (/sslverify|\s/i.test(path) || /^-/.test(path)) invalid("certPath must be a plain file path without spaces");
  const host = (o.str("host", "") ?? "").trim();
  const L = [
    "# 1. Get the company root/intermediate CA in PEM format (.crt/.pem) from your IT team. Do not export it from a browser warning page.",
    "# 2. Check what you have (read-only):",
    "openssl x509 -in company-ca.crt -noout -subject -issuer -dates -fingerprint -sha256",
    "# Compare the fingerprint with the one IT publishes.",
    "",
    "# 3a. Tell Git to trust it (works on every OS)",
    host
      ? `git config --global http.https://${ident(host, "host", 100)}/.sslCAInfo ${S(path)}   # only for this host`
      : `git config --global http.sslCAInfo ${S(path)}   # a PEM file with all trusted CAs: append the company CA to your existing bundle`,
    "",
    "# 3b. or trust it system-wide",
    ...SYS[os],
    "",
    "# 4. Test",
    "git ls-remote https://" + (host || "<your-git-host>") + "/<owner>/<repo>.git",
    "",
    "# Do NOT set http.sslVerify=false or GIT_SSL_NO_VERIFY: it hides interception and man-in-the-middle attacks. If it is already set: git config --global --unset http.sslVerify",
  ];
  return L;
}
const caOpts = (): GitOption[] => [
  osOpt(),
  tx("certPath", "/etc/ssl/certs/company-bundle.pem", "Path of the CA bundle (PEM).", "ផ្លូវនៃ CA bundle (PEM)។"),
  tx("host", "", "Limit to one Git host (empty: all hosts).", "កំណត់ត្រឹម host Git មួយ (ទទេ៖ គ្រប់ host)។"),
];
const ca = gen(
  "git-corporate-ca-certificate-setup-generator",
  "កម្មវិធីបង្កើតការរៀបចំវិញ្ញាបនបត្រ CA ក្រុមហ៊ុនសម្រាប់ Git",
  "steps that make Git trust a corporate CA (http.sslCAInfo, system store, schannel) without disabling verification",
  "ជំហានដែលធ្វើឱ្យ Git ទុកចិត្ត CA ក្រុមហ៊ុន (http.sslCAInfo system store schannel) ដោយមិនបិទការផ្ទៀងផ្ទាត់",
  caOpts(),
  [{}, { os: "windows", certPath: "C:/certs/company-bundle.pem", host: "git.corp.example" }],
  (o) => caBlock(o).join("\n"),
);

const network = gen(
  "git-corporate-network-setup-generator",
  "កម្មវិធីបង្កើតការរៀបចំបណ្តាញក្រុមហ៊ុនសម្រាប់ Git",
  "a complete corporate-network setup: proxy, CA trust, credential helper and SSH fallback",
  "ការរៀបចំបណ្តាញក្រុមហ៊ុនពេញលេញ៖ proxy ការទុកចិត្ត CA credential helper និង SSH បម្រុង",
  [...proxyOpts(), ...caOpts()],
  [{}, { os: "macos", certPath: "/usr/local/etc/ca-bundle.pem", auth: "negotiate" }],
  (o) => {
    const os = o.choice("os", OS3, "linux");
    return [
      "# Part 1: proxy",
      ...proxyBlock(o),
      "",
      "# Part 2: certificate trust",
      ...caBlock(o),
      "",
      "# Part 3: credentials",
      `git config --global credential.helper ${os === "windows" ? "manager" : os === "macos" ? "osxkeychain" : "'cache --timeout=3600'"}`,
      "",
      "# Part 4: check",
      "git config --global --list --show-origin | grep -E 'proxy|ssl|credential'",
      "GIT_CURL_VERBOSE=1 git ls-remote https://<your-git-host>/<owner>/<repo>.git 2>&1 | head -30",
    ].join("\n");
  },
);

const vscode = gen(
  "git-vs-code-configuration-generator",
  "កម្មវិធីបង្កើតការកំណត់ VS Code សម្រាប់ Git",
  "VS Code settings.json entries for Git (autofetch, prune, rebase on sync, Git path, terminal)",
  "ធាតុ settings.json របស់ VS Code សម្រាប់ Git (autofetch prune rebase ពេល sync ផ្លូវ Git terminal)",
  [
    tx("gitPath", "", "Path to the git executable (empty: auto-detect).", "ផ្លូវទៅ git executable (ទទេ៖ រកដោយស្វ័យប្រវត្តិ)។"),
    bo("autofetch", true, "git.autofetch.", "git.autofetch។"),
    bo("pruneOnFetch", true, "git.pruneOnFetch.", "git.pruneOnFetch។"),
    bo("rebaseWhenSync", false, "git.rebaseWhenSync.", "git.rebaseWhenSync។"),
    bo("confirmSync", true, "git.confirmSync (ask before sync).", "git.confirmSync (សួរមុន sync)។"),
    bo("gitBash", false, "Use Git Bash as the default Windows terminal.", "ប្រើ Git Bash ជា terminal លំនាំដើមលើ Windows។"),
  ],
  [{}, { gitPath: "C:\\Program Files\\Git\\cmd\\git.exe", rebaseWhenSync: true, gitBash: true }],
  (o) => {
    const s: Record<string, unknown> = {
      "git.autofetch": o.bool("autofetch", true),
      "git.pruneOnFetch": o.bool("pruneOnFetch", true),
      "git.rebaseWhenSync": o.bool("rebaseWhenSync", false),
      "git.confirmSync": o.bool("confirmSync", true),
      "git.enableSmartCommit": false,
      "git.useEditorAsCommitInput": true,
      "diffEditor.ignoreTrimWhitespace": false,
    };
    const gp = (o.str("gitPath", "") ?? "").trim();
    if (gp) s["git.path"] = oneLine(gp, "gitPath", 260);
    if (o.bool("gitBash", false)) s["terminal.integrated.defaultProfile.windows"] = "Git Bash";
    return `// settings.json (user or workspace). Credentials are handled by Git Credential Manager, not by VS Code settings.\n${JSON.stringify(s, null, 2)}`;
  },
  "settings.json",
);

const idea = gen(
  "git-intellij-idea-configuration-generator",
  "កម្មវិធីបង្កើតការកំណត់ IntelliJ IDEA សម្រាប់ Git",
  "IntelliJ IDEA / JetBrains IDE Git settings steps and a .idea/vcs.xml for the project",
  "ជំហានកំណត់ Git របស់ IntelliJ IDEA / JetBrains IDE និង .idea/vcs.xml សម្រាប់គម្រោង",
  [
    tx("gitPath", "", "Path to git (empty: bundled detection).", "ផ្លូវទៅ git (ទទេ៖ រកដោយស្វ័យប្រវត្តិ)។"),
    se(
      "ssh",
      ["native", "builtin"],
      "native",
      "SSH executable: native (OpenSSH, uses your agent and config) or built-in.",
      "SSH executable៖ native (OpenSSH ប្រើ agent និង config របស់អ្នក) ឬ built-in។",
    ),
    bo("updateRebase", false, "Update method rebase instead of merge.", "វិធីធ្វើបច្ចុប្បន្នភាព rebase ជំនួស merge។"),
  ],
  [{}, { ssh: "builtin", updateRebase: true, gitPath: "/opt/homebrew/bin/git" }],
  (o) =>
    [
      "# IntelliJ IDEA / JetBrains IDE: Settings (Preferences on macOS)",
      "1. Version Control > Git > Path to Git executable: " +
        (oneLine(o.str("gitPath", "") ?? "", "gitPath", 260) || "(auto-detect; use Test to see the version)"),
      `2. Version Control > Git > SSH executable: ${o.choice("ssh", ["native", "builtin"] as const, "native") === "native" ? "Native (uses ssh-agent and ~/.ssh/config)" : "Built-in"}`,
      `3. Version Control > Git > Update method: ${o.bool("updateRebase", false) ? "Rebase" : "Merge"}`,
      "4. Version Control > Git: tick 'Auto-update if push of the current branch was rejected' only if you accept automatic rebases/merges.",
      "5. Version Control > Commit: keep 'Run Git hooks' on so pre-commit hooks run.",
      "6. Tools > Terminal: use the same shell as your command-line Git (Git Bash on Windows) for consistent configuration.",
      "",
      "# Share the VCS mapping with the team (commit .idea/vcs.xml only if the team uses the same IDE):",
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<project version="4">',
      '  <component name="VcsDirectoryMappings">',
      '    <mapping directory="$PROJECT_DIR$" vcs="Git" />',
      "  </component>",
      "</project>",
      "",
      "# Credentials: use the IDE's token sign-in or Git Credential Manager; never store tokens in project files.",
    ].join("\n"),
  "git-intellij.txt",
);

const cross = gen(
  "git-cross-platform-configuration-generator",
  "កម្មវិធីបង្កើតការកំណត់ Git ឆ្លងវេទិកា",
  "one team configuration for Linux, macOS and Windows: per-OS gitconfig lines and a .gitattributes that fixes line endings",
  "ការកំណត់ក្រុមតែមួយសម្រាប់ Linux macOS និង Windows៖ បន្ទាត់ gitconfig តាម OS និង .gitattributes ដែលកំណត់ line ending",
  [
    bo("scripts", true, "Pin shell scripts to LF.", "ចាក់សោ shell script ជា LF។"),
    bo("batch", true, "Pin .bat/.cmd files to CRLF.", "ចាក់សោឯកសារ .bat/.cmd ជា CRLF។"),
    bo("binary", true, "Mark common binary extensions as binary.", "សម្គាល់ extension ប្រព័ន្ធគោលពីរទូទៅ។"),
  ],
  [{}, { scripts: false, batch: false, binary: false }],
  (o) =>
    [
      "# .gitattributes (commit it: it makes line endings independent of each developer's machine)",
      "* text=auto",
      ...(o.bool("scripts", true) ? ["*.sh text eol=lf", "Makefile text eol=lf"] : []),
      ...(o.bool("batch", true) ? ["*.bat text eol=crlf", "*.cmd text eol=crlf"] : []),
      ...(o.bool("binary", true) ? ["*.png binary", "*.jpg binary", "*.pdf binary", "*.zip binary"] : []),
      "",
      "# Linux (~/.gitconfig)",
      "[core]",
      "\tautocrlf = input",
      "\tfilemode = true",
      "",
      "# macOS (~/.gitconfig)",
      "[core]",
      "\tautocrlf = input",
      "\tprecomposeunicode = true   # normalises file names from HFS+/APFS",
      "[credential]",
      "\thelper = osxkeychain",
      "",
      "# Windows (~/.gitconfig)",
      "[core]",
      "\tautocrlf = true",
      "\tlongpaths = true",
      "\tsymlinks = false   # needs Developer Mode or administrator rights to be true",
      "[credential]",
      "\thelper = manager",
      "",
      "# Case-insensitive file systems (Windows, macOS): avoid two files that differ only by case.",
      "# After adding .gitattributes to an existing repository run: git add --renormalize . and review the diff.",
    ].join("\n"),
  ".gitattributes",
);

export const installMoreTools: Record<string, GitTool> = {
  "git-first-time-setup-generator": firstTime,
  "git-corporate-network-setup-generator": network,
  "git-corporate-proxy-setup-generator": proxy,
  "git-corporate-ca-certificate-setup-generator": ca,
  "git-vs-code-configuration-generator": vscode,
  "git-intellij-idea-configuration-generator": idea,
  "git-cross-platform-configuration-generator": cross,
};
