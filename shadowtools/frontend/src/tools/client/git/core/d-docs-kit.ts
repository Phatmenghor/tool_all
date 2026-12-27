/* Shared kit of the documentation tools (agent D). Output is Markdown text only. */
import { rel } from "./d-kit";
import { out, tool, type GitOption, type GitTool, type Opts } from "./c-kit";

export const DOC_SLUGS = [
  "readme-generator",
  "readme-template-generator",
  "readme-markdown-preview",
  "contributing-md-generator",
  "changelog-md-generator",
  "security-md-generator",
  "code-of-conduct-md-generator",
  "license-file-generator",
  "authors-file-generator",
  "maintainers-file-generator",
  "support-md-generator",
  "git-repository-documentation-generator",
  "git-project-setup-guide-generator",
  "git-team-development-guide-generator",
  "git-branch-naming-guide-generator",
  "git-commit-convention-guide-generator",
  "git-code-review-guide-generator",
  "git-release-management-guide-generator",
  "git-repository-onboarding-guide-generator",
  "git-repository-migration-guide-generator",
];
export const DOC_REFS = ["git-docs", "pro-git", "conventional-commits", "keep-a-changelog"];
const NOTE: [string, string] = [
  "The Markdown is a starting point written from your answers: review it, and replace anything that does not match your project. Nothing is sent anywhere.",
  "Markdown ជាចំណុចចាប់ផ្តើមដែលសរសេរពីចម្លើយរបស់អ្នក៖ ពិនិត្យ ហើយជំនួសអ្វីដែលមិនត្រូវនឹងគម្រោងរបស់អ្នក។ គ្មានអ្វីត្រូវបានផ្ញើទៅកន្លែងណាទេ។",
];
export const gen = (
  self: string,
  kh: string,
  en: string,
  khs: string,
  options: GitOption[],
  samples: GitTool["samples"],
  run: (o: Opts) => string,
  file = "README.md",
  refs = DOC_REFS,
): GitTool =>
  tool({
    kh,
    kind: "gen",
    subj: [en, khs],
    extra: NOTE,
    options,
    samples,
    related: rel(self, DOC_SLUGS, 4),
    refs,
    run: (o) => out(run(o), file, {}, "text/markdown"),
  });
/** Escapes characters that would change Markdown structure inside a heading or paragraph. */
export const md = (v: string): string => v.replace(/[\\`*_{}[\]<>#|]/g, "\\$&");
