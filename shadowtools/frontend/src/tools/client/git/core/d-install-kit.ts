/* Shared kit of the installation tools (agent D). */
import { rel } from "./d-kit";
import { out, tool, type GitOption, type GitTool, type Opts } from "./c-kit";

export const INSTALL_SLUGS = [
  "git-installation-command-generator",
  "git-ubuntu-installation-generator",
  "git-debian-installation-generator",
  "git-rhel-installation-generator",
  "git-rocky-linux-installation-generator",
  "git-almalinux-installation-generator",
  "git-fedora-installation-generator",
  "git-windows-installation-generator",
  "git-macos-installation-generator",
  "git-wsl-installation-generator",
  "git-offline-installation-guide-generator",
  "git-version-compatibility-checker",
  "git-upgrade-command-generator",
  "git-installation-verification-generator",
  "git-first-time-setup-generator",
  "git-corporate-network-setup-generator",
  "git-corporate-proxy-setup-generator",
  "git-corporate-ca-certificate-setup-generator",
  "git-vs-code-configuration-generator",
  "git-intellij-idea-configuration-generator",
  "git-cross-platform-configuration-generator",
];
export const I_REFS = ["git-download", "git-for-windows", "homebrew-git", "wsl-docs", "pro-git"];
const NOTE: [string, string] = [
  "Commands are text for you to review. Package versions depend on your distribution release; check `git --version` afterwards. Checked against Git 2.50 (2026).",
  "ពាក្យបញ្ជាជាអត្ថបទសម្រាប់អ្នកពិនិត្យ។ ជំនាន់កញ្ចប់អាស្រ័យលើការចេញផ្សាយ distribution របស់អ្នក ពិនិត្យ `git --version` បន្ទាប់ពីនោះ។ ពិនិត្យជាមួយ Git 2.50 (2026)។",
];
export const rl = (self: string, n = 3): string[] => rel(self, INSTALL_SLUGS, n);
export const gen = (
  self: string,
  kh: string,
  en: string,
  khs: string,
  options: GitOption[],
  samples: GitTool["samples"],
  run: (o: Opts) => string,
  file = "install.sh",
  refs = I_REFS,
): GitTool =>
  tool({ kh, kind: "gen", subj: [en, khs], extra: NOTE, options, samples, related: rl(self), refs, run: (o) => out(run(o), file) });
