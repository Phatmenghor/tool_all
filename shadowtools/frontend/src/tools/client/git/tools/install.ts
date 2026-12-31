/* Git Installation and Platform Tools (agent D): install, upgrade and verify Git on Linux, macOS, Windows and WSL, plus first-time and corporate network setup.
 * Scripts are text for you to review and run. TLS verification is never disabled here. */
import { FEATURES, OSES, cmpVersion, parseGitVersion, planFor, type Os } from "../core/d-install";
import { ident, oneLine } from "../core/d-kit";
import { bo, inp, invalid, out, refName, se, tool, tx, type GitOption, type GitTool } from "../core/c-kit";
import { gen, rl } from "../core/d-install-kit";
import { installMoreTools } from "./install-more";

const methodOpt = (): GitOption =>
  se(
    "method",
    ["package", "newer", "source"],
    "package",
    "package: the distribution's git. newer: a newer build from an official/trusted source. source: build from the kernel.org tarball with signature check.",
    "package៖ git របស់ distribution។ newer៖ ជំនាន់ថ្មីពីប្រភពផ្លូវការ។ source៖ build ពី tarball kernel.org ជាមួយការពិនិត្យហត្ថលេខា។",
  );
const verOpt = (): GitOption => tx("version", "2.50.1", "Git version for a source build (x.y.z).", "ជំនាន់ Git សម្រាប់ build ពីប្រភព (x.y.z)។");

export function sourceBuild(os: Os, ver: string): string[] {
  if (!/^\d+\.\d+\.\d+$/.test(ver)) invalid("version must look like 2.50.1");
  const deps =
    os === "ubuntu" || os === "debian" || os === "wsl"
      ? "sudo apt install -y build-essential libssl-dev libcurl4-openssl-dev libexpat1-dev gettext zlib1g-dev"
      : os === "macos"
        ? "xcode-select --install   # compiler and headers"
        : "sudo dnf install -y gcc make openssl-devel libcurl-devel expat-devel gettext zlib-devel perl-ExtUtils-MakeMaker";
  const base = "https://mirrors.edge.kernel.org/pub/software/scm/git";
  return [
    deps,
    `curl -fLO ${base}/git-${ver}.tar.xz`,
    `curl -fLO ${base}/git-${ver}.tar.sign`,
    `xz -dk git-${ver}.tar.xz`,
    "# Verify the signature of the UNCOMPRESSED tar. Import the maintainer key from kernel.org and check its fingerprint on kernel.org first:",
    `gpg --verify git-${ver}.tar.sign git-${ver}.tar`,
    `tar xf git-${ver}.tar && cd git-${ver}`,
    "make prefix=/usr/local all",
    "sudo make prefix=/usr/local install",
    "hash -r && git --version",
  ];
}

function distro(self: string, os: Os, kh: string, en: string, khs: string): GitTool {
  return gen(
    self,
    kh,
    en,
    khs,
    [
      methodOpt(),
      verOpt(),
      ...(os === "debian" ? [tx("codename", "bookworm", "Debian release codename.", "ឈ្មោះកូដនៃការចេញផ្សាយ Debian។")] : []),
      ...(os === "rhel" ? [se("release", ["8", "9", "10"], "9", "RHEL major release.", "ការចេញផ្សាយ RHEL សំខាន់។")] : []),
    ],
    [{}, { method: "source", version: "2.50.1" }],
    (o) => {
      const cn = os === "debian" ? ident(o.str("codename", "bookworm") ?? "", "codename", 30) : undefined;
      const p = planFor(os, { codename: cn, release: o.str("release", "9") ?? "9" });
      const m = o.choice("method", ["package", "newer", "source"] as const, "package");
      const body =
        m === "package"
          ? p.install
          : m === "newer"
            ? (p.newer ?? invalidNewer(p.title))
            : sourceBuild(os, o.str("version", "2.50.1") ?? "");
      return [
        `# Install Git on ${p.title}`,
        ...body,
        "",
        "# Verify",
        "git --version",
        "which git",
        "",
        ...p.notes.map((n) => `# ${n}`),
      ].join("\n");
    },
  );
}
function invalidNewer(t: string): never {
  return invalid(`${t} has no official newer-package route: choose package or source`);
}

const generic = gen(
  "git-installation-command-generator",
  "កម្មវិធីបង្កើតពាក្យបញ្ជាដំឡើង Git",
  "Git install commands for the operating system you choose (apt, dnf, pacman, apk, brew, winget)",
  "ពាក្យបញ្ជាដំឡើង Git សម្រាប់ប្រព័ន្ធប្រតិបត្តិការដែលអ្នកជ្រើស (apt, dnf, pacman, apk, brew, winget)",
  [se("os", OSES, "ubuntu", "Operating system.", "ប្រព័ន្ធប្រតិបត្តិការ។"), methodOpt(), verOpt()],
  [{ os: "ubuntu" }, { os: "windows" }],
  (o) => {
    const os = o.choice("os", OSES, "ubuntu");
    const p = planFor(os);
    const m = o.choice("method", ["package", "newer", "source"] as const, "package");
    const body =
      m === "package" || os === "windows"
        ? p.install
        : m === "newer"
          ? (p.newer ?? p.install)
          : sourceBuild(os, o.str("version", "2.50.1") ?? "");
    return [p.shell === "powershell" ? "# PowerShell" : "# bash", ...body, "", "git --version", "", ...p.notes.map((n) => `# ${n}`)].join(
      "\n",
    );
  },
);

const windows = gen(
  "git-windows-installation-generator",
  "កម្មវិធីបង្កើតការដំឡើង Git លើ Windows",
  "Git for Windows install commands (winget, Chocolatey, Scoop or a silent installer) with recommended settings",
  "ពាក្យបញ្ជាដំឡើង Git for Windows (winget, Chocolatey, Scoop ឬ installer ស្ងាត់) ជាមួយការកំណត់ដែលណែនាំ",
  [
    se("method", ["winget", "chocolatey", "scoop", "installer"], "winget", "How to install.", "របៀបដំឡើង។"),
    tx("editor", "code --wait", "core.editor to set (empty to skip).", "core.editor ដែលត្រូវកំណត់ (ទទេ៖ រំលង)។"),
    bo("longpaths", true, "Enable core.longpaths.", "បើក core.longpaths។"),
  ],
  [{}, { method: "installer", editor: "", longpaths: false }],
  (o) => {
    const m = o.choice("method", ["winget", "chocolatey", "scoop", "installer"] as const, "winget");
    const ed = (o.str("editor", "") ?? "").trim();
    return [
      "# PowerShell",
      ...(m === "winget"
        ? ["winget install --id Git.Git -e --source winget"]
        : m === "chocolatey"
          ? ["choco install git -y   # Chocolatey must be installed; run PowerShell as administrator"]
          : m === "scoop"
            ? ["scoop install git"]
            : [
                "# Download Git-<version>-64-bit.exe from https://git-scm.com/download/win and compare its SHA-256 with the value on the release page:",
                "Get-FileHash .\\Git-*-64-bit.exe -Algorithm SHA256",
                "# Silent install (review the options in the installer's documentation):",
                ".\\Git-*-64-bit.exe /VERYSILENT /NORESTART /NOCANCEL /SP- /CLOSEAPPLICATIONS",
              ]),
      "",
      "# Open a NEW terminal, then:",
      "git --version",
      "git config --global core.autocrlf true",
      ...(o.bool("longpaths", true) ? ["git config --global core.longpaths true"] : []),
      ...(ed ? [`git config --global core.editor ${JSON.stringify(oneLine(ed, "editor", 80))}`] : []),
      "git config --global credential.helper manager",
      "",
      "# Git Credential Manager signs you in to GitHub/GitLab/Azure DevOps in the browser and stores tokens in the Windows Credential Manager.",
    ].join("\n");
  },
  "install-git.ps1",
);

const macos = gen(
  "git-macos-installation-generator",
  "កម្មវិធីបង្កើតការដំឡើង Git លើ macOS",
  "macOS Git install commands (Xcode command line tools or Homebrew) with the credential helper",
  "ពាក្យបញ្ជាដំឡើង Git លើ macOS (Xcode command line tools ឬ Homebrew) ជាមួយ credential helper",
  [se("method", ["xcode", "homebrew"], "homebrew", "Source of git.", "ប្រភពរបស់ git។")],
  [{}, { method: "xcode" }],
  (o) => {
    const brew = o.choice("method", ["xcode", "homebrew"] as const, "homebrew") === "homebrew";
    return [
      "# macOS (zsh)",
      ...(brew
        ? [
            "# Homebrew itself: see https://brew.sh (review the install script before running it).",
            "brew install git",
            'echo "$(brew --prefix)/bin first in PATH?"; which -a git',
          ]
        : ["xcode-select --install   # a dialog installs Apple's git with the command line tools"]),
      "git --version",
      "git config --global credential.helper osxkeychain",
      "git config --global core.autocrlf input",
      "",
      "# Apple's git lags behind upstream; Homebrew's tracks it. If both are installed, the one first in PATH wins.",
    ].join("\n");
  },
);

const wsl = gen(
  "git-wsl-installation-generator",
  "កម្មវិធីបង្កើតការដំឡើង Git លើ WSL",
  "Git setup inside WSL with line endings, credential sharing and file-system advice",
  "ការរៀបចំ Git ក្នុង WSL ជាមួយ line ending ការចែករំលែក credential និងដំបូន្មានប្រព័ន្ធឯកសារ",
  [bo("shareCredentials", true, "Use Git Credential Manager of Windows from WSL.", "ប្រើ Git Credential Manager របស់ Windows ពី WSL។")],
  [{}, { shareCredentials: false }],
  (o) => {
    const p = planFor("wsl");
    return [
      ...p.install.filter((l) => o.bool("shareCredentials", true) || !/credential/.test(l)),
      "git --version",
      "",
      ...p.notes.map((n) => `# ${n}`),
    ].join("\n");
  },
);

const offline = gen(
  "git-offline-installation-guide-generator",
  "កម្មវិធីបង្កើតការណែនាំដំឡើង Git ក្រៅបណ្តាញ",
  "an offline Git install guide: download on a connected machine, verify, transfer and install",
  "ការណែនាំដំឡើង Git ក្រៅបណ្តាញ៖ ទាញយកលើម៉ាស៊ីនដែលមានអ៊ីនធឺណិត ផ្ទៀងផ្ទាត់ ផ្ទេរ និងដំឡើង",
  [se("target", ["debian-family", "rhel-family", "windows", "source"], "debian-family", "Target system.", "ប្រព័ន្ធគោលដៅ។"), verOpt()],
  [{}, { target: "windows" }],
  (o) => {
    const t = o.choice("target", ["debian-family", "rhel-family", "windows", "source"] as const, "debian-family");
    const L = ["# On a machine WITH internet (same OS and release as the target)"];
    if (t === "debian-family")
      L.push(
        "mkdir git-offline && cd git-offline",
        "sudo apt install --download-only -y git   # packages land in /var/cache/apt/archives",
        "cp /var/cache/apt/archives/*.deb .",
        "sha256sum *.deb > SHA256SUMS",
        "# Copy the folder to the target by approved media, then ON THE TARGET:",
        "sha256sum -c SHA256SUMS",
        "sudo dpkg -i *.deb",
        "git --version",
      );
    else if (t === "rhel-family")
      L.push(
        "mkdir git-offline && cd git-offline",
        "sudo dnf install -y dnf-plugins-core",
        "dnf download --resolve --alldeps git",
        "sha256sum *.rpm > SHA256SUMS",
        "# On the target:",
        "sha256sum -c SHA256SUMS",
        "sudo dnf install -y ./*.rpm   # or: sudo rpm -Uvh *.rpm",
        "git --version",
      );
    else if (t === "windows")
      L.push(
        "# Download Git-<version>-64-bit.exe from https://git-scm.com/download/win; note the SHA-256 on the release page.",
        "Get-FileHash .\\Git-*-64-bit.exe -Algorithm SHA256   # compare with the published value",
        "# On the target:",
        ".\\Git-*-64-bit.exe /VERYSILENT /NORESTART",
        "git --version",
      );
    else
      L.push(
        ...sourceBuild("ubuntu", o.str("version", "2.50.1") ?? "").slice(1, 6),
        "# Copy the tarball to the target; there install build dependencies from your internal mirror, then:",
        "tar xf git-<version>.tar && cd git-<version> && make prefix=/usr/local all && sudo make prefix=/usr/local install",
      );
    L.push("", "# Always verify checksums or signatures after transfer; an offline machine cannot check certificates online.");
    return L.join("\n");
  },
);

const compat = tool({
  kh: "កម្មវិធីពិនិត្យភាពឆបគ្នានៃជំនាន់ Git",
  kind: "analyze",
  subj: ["your Git version against the features this site's tools use", "ជំនាន់ Git របស់អ្នកធៀបនឹងមុខងារដែលឧបករណ៍នៅទីនេះប្រើ"],
  extra: [
    "The table lists the version in which each feature appeared (from the Git release notes). Distribution builds may backport fixes.",
    "តារាងបង្ហាញជំនាន់ដែលមុខងារនីមួយៗបានលេចឡើង (ពីកំណត់ចំណាំការចេញផ្សាយ Git)។ build របស់ distribution អាចមានការ backport។",
  ],
  input: true,
  options: [inp("Paste the output of `git --version` (or just 2.43.0).", "បិទភ្ជាប់លទ្ធផល `git --version` (ឬ 2.43.0)។")],
  samples: [{ input: "git version 2.34.1" }, { input: "git version 2.50.1 (Apple Git-155)" }],
  related: rl("git-version-compatibility-checker").concat(["git-upgrade-command-generator"]),
  refs: ["git-download", "git-docs"],
  run: (_o, text) => {
    const found = parseGitVersion(text);
    if (!found) invalid("could not find a version: paste the output of git --version");
    const v = found as string;
    const rows = FEATURES.map(
      (f) =>
        `${cmpVersion(v, f.min) >= 0 ? "OK     " : "MISSING"}  needs ${f.min.padEnd(7)} ${f.what}${cmpVersion(v, f.min) < 0 ? `   (instead: ${f.old})` : ""}`,
    );
    const miss = rows.filter((r) => r.startsWith("MISSING")).length;
    return out(
      [
        `Detected Git ${v}`,
        `${FEATURES.length - miss} of ${FEATURES.length} listed features are available.`,
        "",
        ...rows,
        "",
        cmpVersion(v, "2.35.2") < 0
          ? "SECURITY: versions before 2.35.2 lack the ownership check (CVE-2022-24765) and later fixes; upgrade."
          : "Checked against the Git 2.50 documentation.",
        "Distribution packages can backport fixes, so a lower number is not always unpatched.",
      ].join("\n"),
      "git-compat.txt",
    );
  },
});

const upgrade = gen(
  "git-upgrade-command-generator",
  "កម្មវិធីបង្កើតពាក្យបញ្ជាដំឡើងកំណែ Git",
  "commands that upgrade Git on your operating system and confirm the new version",
  "ពាក្យបញ្ជាដែលដំឡើងកំណែ Git លើប្រព័ន្ធប្រតិបត្តិការរបស់អ្នក និងបញ្ជាក់ជំនាន់ថ្មី",
  [se("os", OSES, "ubuntu", "Operating system.", "ប្រព័ន្ធប្រតិបត្តិការ។")],
  [{}, { os: "macos" }],
  (o) => {
    const p = planFor(o.choice("os", OSES, "ubuntu"));
    return [
      p.shell === "powershell" ? "# PowerShell" : "# bash",
      "git --version   # before",
      ...p.upgrade,
      "git --version   # after",
      "",
      "# Your repositories and ~/.gitconfig are not touched by an upgrade. Read the release notes for removed options when you jump several versions.",
    ].join("\n");
  },
);

const verify = gen(
  "git-installation-verification-generator",
  "កម្មវិធីបង្កើតការផ្ទៀងផ្ទាត់ការដំឡើង Git",
  "a read-only script that checks the Git install, identity, credential helper, SSH and TLS tooling",
  "script អានតែប៉ុណ្ណោះ ដែលពិនិត្យការដំឡើង Git អត្តសញ្ញាណ credential helper SSH និងឧបករណ៍ TLS",
  [se("shell", ["bash", "powershell"], "bash", "Script language.", "ភាសា script។")],
  [{}, { shell: "powershell" }],
  (o) =>
    o.choice("shell", ["bash", "powershell"] as const, "bash") === "bash"
      ? [
          "#!/usr/bin/env bash",
          "# Read-only: prints facts, changes nothing.",
          "git --version || { echo 'git not found in PATH'; exit 1; }",
          'echo "path: $(command -v git)"',
          'echo "name:  $(git config --get user.name || echo MISSING)"',
          'echo "email: $(git config --get user.email || echo MISSING)"',
          'echo "default branch: $(git config --get init.defaultBranch || echo unset)"',
          'echo "credential.helper: $(git config --get-all credential.helper || echo none)"',
          "git config --show-origin --get-regexp '^(core.autocrlf|core.longpaths|http.sslbackend|http.sslcainfo|http.proxy)$' || true",
          "ssh -V",
          "curl --version | head -1",
          "git lfs version 2>/dev/null || echo 'git-lfs: not installed (optional)'",
          "echo done",
        ].join("\n")
      : [
          "# Read-only: prints facts, changes nothing.",
          "git --version",
          "(Get-Command git).Source",
          '"name:  " + (git config --get user.name)',
          '"email: " + (git config --get user.email)',
          '"credential.helper: " + ((git config --get-all credential.helper) -join ", ")',
          "git config --show-origin --get-regexp '^(core.autocrlf|core.longpaths|http.sslbackend|http.sslcainfo|http.proxy)$'",
          "ssh -V",
          "git lfs version",
        ].join("\n"),
  "verify-git.sh",
);

export const installTools: Record<string, GitTool> = {
  "git-installation-command-generator": generic,
  "git-ubuntu-installation-generator": distro(
    "git-ubuntu-installation-generator",
    "ubuntu",
    "កម្មវិធីបង្កើតការដំឡើង Git លើ Ubuntu",
    "Git install commands for Ubuntu (default repository, git-core PPA or source build)",
    "ពាក្យបញ្ជាដំឡើង Git សម្រាប់ Ubuntu (repository លំនាំដើម git-core PPA ឬ build ពីប្រភព)",
  ),
  "git-debian-installation-generator": distro(
    "git-debian-installation-generator",
    "debian",
    "កម្មវិធីបង្កើតការដំឡើង Git លើ Debian",
    "Git install commands for Debian (stable, backports or source build)",
    "ពាក្យបញ្ជាដំឡើង Git សម្រាប់ Debian (stable backports ឬ build ពីប្រភព)",
  ),
  "git-rhel-installation-generator": distro(
    "git-rhel-installation-generator",
    "rhel",
    "កម្មវិធីបង្កើតការដំឡើង Git លើ RHEL",
    "Git install commands for Red Hat Enterprise Linux (dnf or source build)",
    "ពាក្យបញ្ជាដំឡើង Git សម្រាប់ Red Hat Enterprise Linux (dnf ឬ build ពីប្រភព)",
  ),
  "git-rocky-linux-installation-generator": distro(
    "git-rocky-linux-installation-generator",
    "rocky",
    "កម្មវិធីបង្កើតការដំឡើង Git លើ Rocky Linux",
    "Git install commands for Rocky Linux (dnf or source build)",
    "ពាក្យបញ្ជាដំឡើង Git សម្រាប់ Rocky Linux (dnf ឬ build ពីប្រភព)",
  ),
  "git-almalinux-installation-generator": distro(
    "git-almalinux-installation-generator",
    "almalinux",
    "កម្មវិធីបង្កើតការដំឡើង Git លើ AlmaLinux",
    "Git install commands for AlmaLinux (dnf or source build)",
    "ពាក្យបញ្ជាដំឡើង Git សម្រាប់ AlmaLinux (dnf ឬ build ពីប្រភព)",
  ),
  "git-fedora-installation-generator": distro(
    "git-fedora-installation-generator",
    "fedora",
    "កម្មវិធីបង្កើតការដំឡើង Git លើ Fedora",
    "Git install commands for Fedora (dnf, git-all or source build)",
    "ពាក្យបញ្ជាដំឡើង Git សម្រាប់ Fedora (dnf git-all ឬ build ពីប្រភព)",
  ),
  "git-windows-installation-generator": windows,
  "git-macos-installation-generator": macos,
  "git-wsl-installation-generator": wsl,
  "git-offline-installation-guide-generator": offline,
  "git-version-compatibility-checker": compat,
  "git-upgrade-command-generator": upgrade,
  "git-installation-verification-generator": verify,
  ...installMoreTools,
};
void refName;
