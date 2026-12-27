/* Installation data of agent D: per-platform install, upgrade and verification commands, and the feature/version table. */
export const OSES = [
  "ubuntu",
  "debian",
  "rhel",
  "rocky",
  "almalinux",
  "fedora",
  "arch",
  "alpine",
  "opensuse",
  "freebsd",
  "macos",
  "windows",
  "wsl",
] as const;
export type Os = (typeof OSES)[number];

export interface Plan {
  title: string;
  shell: "bash" | "powershell";
  install: string[];
  newer?: string[];
  upgrade: string[];
  notes: string[];
}

export function planFor(os: Os, opts: { codename?: string; release?: string } = {}): Plan {
  const cn = opts.codename || "bookworm";
  const apt: Plan = {
    title: "",
    shell: "bash",
    install: ["sudo apt update", "sudo apt install -y git"],
    upgrade: ["sudo apt update", "sudo apt install --only-upgrade -y git"],
    notes: ["Verify: git --version"],
  };
  const dnf = (n: string): Plan => ({
    title: n,
    shell: "bash",
    install: ["sudo dnf install -y git"],
    upgrade: ["sudo dnf upgrade -y git"],
    notes: [`${n} ships the git version of its release; a newer one needs a source build or a vendor/third-party repository you trust.`],
  });
  switch (os) {
    case "ubuntu":
      return {
        ...apt,
        title: "Ubuntu",
        newer: [
          "sudo apt install -y software-properties-common",
          "sudo add-apt-repository -y ppa:git-core/ppa",
          "sudo apt update",
          "sudo apt install -y git",
        ],
        notes: [
          "The default repository has the version of your Ubuntu release. The git-core PPA (maintained by the Git packagers for Ubuntu) provides newer builds; a PPA is third-party trust, so add it only if you need a newer version.",
        ],
      };
    case "debian":
      return {
        ...apt,
        title: "Debian",
        newer: [
          `echo "deb http://deb.debian.org/debian ${cn}-backports main" | sudo tee /etc/apt/sources.list.d/backports.list`,
          "sudo apt update",
          `sudo apt install -y -t ${cn}-backports git`,
        ],
        notes: [
          `Debian stable keeps an older, security-patched git. Newer builds may exist in ${cn}-backports (official). Replace the codename with your release.`,
        ],
      };
    case "rhel":
      return {
        ...dnf("RHEL"),
        notes: [
          `RHEL ${opts.release || "9"}: git comes from AppStream with a subscription (or a compatible mirror). RHEL 7 is end of life and uses yum.`,
          "A newer git needs a source build or a repository you trust (EPEL does not replace the base git).",
        ],
        upgrade: ["sudo dnf upgrade -y git"],
      };
    case "rocky":
      return dnf("Rocky Linux");
    case "almalinux":
      return dnf("AlmaLinux");
    case "fedora":
      return {
        ...dnf("Fedora"),
        notes: [
          "Fedora tracks recent git releases; `git-all` adds extras (gitk, git-svn, email tools). Add them with: sudo dnf install -y git-all",
        ],
      };
    case "arch":
      return {
        title: "Arch Linux",
        shell: "bash",
        install: ["sudo pacman -Syu --needed git"],
        upgrade: ["sudo pacman -Syu git"],
        notes: ["Arch is rolling: always update the whole system (-Syu), not a single package."],
      };
    case "alpine":
      return {
        title: "Alpine Linux",
        shell: "bash",
        install: ["apk add --no-cache git"],
        upgrade: ["apk upgrade git"],
        notes: ["For ssh remotes also install openssh-client; for gitk/git-gui: git-gitk."],
      };
    case "opensuse":
      return {
        title: "openSUSE",
        shell: "bash",
        install: ["sudo zypper refresh", "sudo zypper install git"],
        upgrade: ["sudo zypper update git"],
        notes: [],
      };
    case "freebsd":
      return { title: "FreeBSD", shell: "bash", install: ["sudo pkg install git"], upgrade: ["sudo pkg upgrade git"], notes: [] };
    case "macos":
      return {
        title: "macOS",
        shell: "bash",
        install: [
          "xcode-select --install   # Apple's git with the command line tools",
          "# or the current upstream release with Homebrew (https://brew.sh):",
          "brew install git",
        ],
        upgrade: ["brew update", "brew upgrade git", "hash -r   # make the shell see the new binary"],
        notes: [
          "Homebrew's git is installed in /opt/homebrew/bin (Apple Silicon) or /usr/local/bin (Intel); make sure it comes first in PATH, then `which -a git` shows both.",
          "Credential helper: git config --global credential.helper osxkeychain",
        ],
      };
    case "windows":
      return {
        title: "Windows (Git for Windows)",
        shell: "powershell",
        install: ["winget install --id Git.Git -e --source winget", "# alternatives:", "#   choco install git -y", "#   scoop install git"],
        upgrade: ["winget upgrade --id Git.Git -e", "# or from Git Bash: git update-git-for-windows"],
        notes: [
          "Git for Windows includes Git Bash and Git Credential Manager. Open a NEW terminal after installing so PATH updates apply.",
          "Recommended settings: git config --global core.autocrlf true; git config --global core.longpaths true",
        ],
      };
    default:
      return {
        title: "WSL (Ubuntu or Debian inside Windows)",
        shell: "bash",
        install: [
          "# run inside the WSL distribution:",
          "sudo apt update",
          "sudo apt install -y git",
          "# keep repositories inside the Linux file system (~/src), not /mnt/c: it is much faster and keeps permissions",
          "git config --global core.autocrlf input",
          "# share Windows credentials (Git for Windows installed on Windows):",
          'git config --global credential.helper "/mnt/c/Program\\ Files/Git/mingw64/bin/git-credential-manager.exe"',
        ],
        upgrade: ["sudo apt update", "sudo apt install --only-upgrade -y git"],
        notes: [
          "Use the Linux git in WSL for repositories in the Linux file system, and Git for Windows for repositories on C:\\. Mixing them on the same working tree causes line-ending and permission noise.",
        ],
      };
  }
}

/** Feature table: Git version that introduced it. */
export const FEATURES: readonly { id: string; min: string; what: string; old: string }[] = [
  { id: "force-with-lease", min: "1.8.5", what: "git push --force-with-lease", old: "use plain --force only on a private branch" },
  { id: "switch-restore", min: "2.23", what: "git switch and git restore", old: "git checkout <branch> / git checkout -- <file>" },
  { id: "show-current", min: "2.22", what: "git branch --show-current", old: "git rev-parse --abbrev-ref HEAD" },
  { id: "sparse-checkout", min: "2.25", what: "git sparse-checkout", old: "core.sparseCheckout + .git/info/sparse-checkout" },
  { id: "default-branch", min: "2.28", what: "init.defaultBranch", old: "rename after init: git branch -M main" },
  { id: "force-if-includes", min: "2.30", what: "--force-if-includes", old: "--force-with-lease alone" },
  { id: "maintenance", min: "2.31", what: "git maintenance start", old: "schedule git gc / git fetch yourself (cron)" },
  {
    id: "pull-reconcile",
    min: "2.33.1",
    what: "pull stops when branches diverged and pull.rebase is unset",
    old: "older versions merge silently (2.27+ warn)",
  },
  { id: "ort", min: "2.34", what: "merge ort strategy as default", old: "recursive strategy" },
  { id: "ssh-signing", min: "2.34", what: "gpg.format=ssh commit signing", old: "GPG signing" },
  {
    id: "safe-directory",
    min: "2.35.2",
    what: "safe.directory ownership check (security fix)",
    old: "none (upgrade: the check protects you)",
  },
  { id: "auto-setup-remote", min: "2.37", what: "push.autoSetupRemote", old: "git push -u origin <branch>" },
  { id: "builtin-fsmonitor", min: "2.37", what: "built-in core.fsmonitor (Windows, macOS)", old: "Watchman hook" },
  { id: "update-refs", min: "2.38", what: "git rebase --update-refs", old: "rebase each stacked branch by hand" },
  { id: "partial-clone", min: "2.19", what: "git clone --filter=blob:none", old: "shallow clone --depth" },
  { id: "commit-graph", min: "2.18", what: "commit-graph file", old: "none" },
  { id: "range-diff", min: "2.19", what: "git range-diff", old: "compare patches by eye" },
  { id: "worktree", min: "2.5", what: "git worktree", old: "second clone" },
];

/** Compares dotted numeric versions; returns <0, 0, >0. */
export function cmpVersion(a: string, b: string): number {
  const pa = a.split(".").map((x) => parseInt(x, 10) || 0),
    pb = b.split(".").map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length, 3); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
/** Extracts the version from `git --version` output ("git version 2.43.0.windows.1", "git version 2.39.5 (Apple Git-154)"). */
export function parseGitVersion(text: string): string | null {
  const m = /git version (\d+\.\d+(?:\.\d+)?)/i.exec(text) ?? /^\s*v?(\d+\.\d+(?:\.\d+)?)\s*$/m.exec(text);
  return m ? m[1] : null;
}
