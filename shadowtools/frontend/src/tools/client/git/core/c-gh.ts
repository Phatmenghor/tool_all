/* Shared helpers for the GitHub tools (agent C): YAML rendering, pinned action references, identifier checks. */
import { stringify } from "yaml";
import { invalid } from "./c-kit";

/** Commit ids of releases used by the YAML family's GitHub generators (checkout, setup-node, setup-python); other actions use a version tag. */
export const ACT = {
  checkout: "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
  node: "actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce",
  python: "actions/setup-python@6d4fd22b20465ccc0f7354476588e8df7c9ca0e0",
} as const;
export const TAGGED = {
  cache: "actions/cache@v4",
  upload: "actions/upload-artifact@v4",
  download: "actions/download-artifact@v4",
  pagesConfig: "actions/configure-pages@v5",
  pagesUpload: "actions/upload-pages-artifact@v3",
  pagesDeploy: "actions/deploy-pages@v4",
  codeqlInit: "github/codeql-action/init@v3",
  codeqlAnalyze: "github/codeql-action/analyze@v3",
  java: "actions/setup-java@v4",
  go: "actions/setup-go@v5",
} as const;
export const PIN_NOTE =
  "# Actions marked 'pinned commit' use a full commit id. The others use a version tag: pin them to a commit id too (Dependabot can keep them current), and re-check the latest version.";

/** Renders YAML; every action pinned to a 40 character commit id gets a comment saying so. */
export function yml(doc: unknown): string {
  return stringify(doc, { lineWidth: 0 }).replace(/^(\s*-?\s*uses: \S+@[0-9a-f]{40})$/gm, "$1 # pinned commit");
}
export const uses = (ref: string): string => ref;
export const withNote = (yaml: string): string => `${PIN_NOTE}\n${yaml}`;

export const ident = (v: string, name: string, max = 60): string => {
  const s = v.trim();
  if (!new RegExp(`^[A-Za-z][A-Za-z0-9_-]{0,${max - 1}}$`).test(s))
    invalid(`${name} must start with a letter and use letters, digits, - and _`);
  return s;
};
export const owner = (v: string, name = "owner"): string => {
  const s = v.trim();
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(s)) invalid(`${name} may use letters, digits and - (up to 39 characters)`);
  return s;
};
export const repoName = (v: string, name = "repo"): string => {
  const s = v.trim();
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(s) || s === "." || s === "..") invalid(`${name} may use letters, digits and . _ -`);
  return s;
};
export const secretName = (v: string): string => {
  const s = v.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,99}$/.test(s) || /^GITHUB_/i.test(s))
    invalid("secret names use letters, digits and _, must not start with a digit or GITHUB_");
  return s;
};
export const csv = (v: string | null | undefined, max = 30): string[] =>
  (v ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, max);
/** A short plain-text value for YAML or Markdown (no control characters). */
export const oneLine = (v: string, name: string, max = 200): string => {
  const s = v.trim();
  if (/[\u0000-\u001f\u007f\u2028\u2029]/.test(s) || s.length > max) invalid(`${name} must be one short line`);
  return s;
};
