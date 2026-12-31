/* Git remote URL parser for the forms Git accepts: https, http, ssh://, git://, ftp(s)://, file://, scp-like user@host:path and local paths. */

export interface GitUrl {
  raw: string;
  form: "https" | "http" | "ssh" | "scp" | "git" | "file" | "local" | "other";
  scheme: string;
  user: string;
  password: string;
  host: string;
  port: string;
  path: string;
  /** Repository path with the leading slash and a trailing ".git" removed ("owner/repo"). */
  repoPath: string;
  hasCredentials: boolean;
  error?: string;
}

const SCHEME = /^([a-z][a-z0-9+.-]*):\/\/(.*)$/i;
const SCP = /^(?:([^@/\s:]+)@)?(\[[0-9a-f:.]+\]|[^@/\s:\\]+):(?!\/\/)(.*)$/i;

const strip = (p: string) =>
  p
    .replace(/^\/+/, "")
    .replace(/\.git\/?$/i, "")
    .replace(/\/+$/, "");

export function parseGitUrl(input: string): GitUrl {
  const raw = input.trim();
  const base: GitUrl = {
    raw,
    form: "other",
    scheme: "",
    user: "",
    password: "",
    host: "",
    port: "",
    path: "",
    repoPath: "",
    hasCredentials: false,
  };
  if (!raw) return { ...base, error: "empty" };
  if (/[\u0000-\u001f\u007f\s]/.test(raw)) return { ...base, error: "whitespace or control character" };
  const m = SCHEME.exec(raw);
  if (m) {
    const scheme = m[1].toLowerCase();
    const rest = m[2];
    if (scheme === "file") return { ...base, form: "file", scheme, path: rest, repoPath: strip(rest) };
    const slash = rest.indexOf("/");
    const authority = slash < 0 ? rest : rest.slice(0, slash);
    const path = slash < 0 ? "" : rest.slice(slash);
    const at = authority.lastIndexOf("@");
    const cred = at < 0 ? "" : authority.slice(0, at);
    const hostPort = at < 0 ? authority : authority.slice(at + 1);
    const ci = cred.indexOf(":");
    const user = ci < 0 ? cred : cred.slice(0, ci);
    const password = ci < 0 ? "" : cred.slice(ci + 1);
    const hp = /^(\[[^\]]+\]|[^:]*)(?::(\d*))?$/.exec(hostPort);
    if (!hp || hp[1] === "") return { ...base, scheme, error: "missing host" };
    const form = (["https", "http", "ssh", "git"].includes(scheme) ? scheme : "other") as GitUrl["form"];
    // A plain user name in an https URL (no password) can still be a token used as user name: flagged by the caller via looksLikeSecret.
    return {
      ...base,
      form,
      scheme,
      user,
      password,
      host: hp[1],
      port: hp[2] ?? "",
      path,
      repoPath: strip(path),
      hasCredentials: password !== "" || (form !== "ssh" && form !== "git" && user !== ""),
    };
  }
  if (/^(?:\/|\.\.?\/|~\/|[a-z]:[\\/])/i.test(raw) && !/^[a-z]:[^\\/]/i.test(raw))
    return { ...base, form: "local", path: raw, repoPath: strip(raw.replace(/\\/g, "/")) };
  const s = SCP.exec(raw);
  if (s) return { ...base, form: "scp", scheme: "ssh", user: s[1] ?? "", host: s[2], path: s[3], repoPath: strip(s[3]) };
  return { ...base, error: "not a Git remote URL" };
}

/** Replaces the password (or token used as a user name) of a URL with `***`; other text is returned unchanged. */
export function maskUrl(raw: string): string {
  const u = parseGitUrl(raw);
  if (!u.hasCredentials || (u.form !== "https" && u.form !== "http" && u.form !== "other")) return raw;
  const m = SCHEME.exec(raw.trim());
  if (!m) return raw;
  const rest = m[2];
  const slash = rest.indexOf("/");
  const authority = slash < 0 ? rest : rest.slice(0, slash);
  const at = authority.lastIndexOf("@");
  if (at < 0) return raw;
  const user = authority.slice(0, at).split(":")[0];
  const shownUser = u.password ? user : "***";
  return `${m[1]}://${shownUser}${u.password ? ":***" : ""}@${authority.slice(at + 1)}${slash < 0 ? "" : rest.slice(slash)}`;
}

/** The URL without user information (for https and http); ssh keeps the user name (git@). */
export function stripCredentials(raw: string): string {
  const u = parseGitUrl(raw);
  if (u.error) return raw.trim();
  if (u.form === "https" || u.form === "http" || u.form === "other") {
    const m = SCHEME.exec(raw.trim());
    if (!m) return raw.trim();
    const rest = m[2];
    const at = rest.indexOf("@");
    const slash = rest.indexOf("/");
    return at >= 0 && (slash < 0 || at < slash) ? `${m[1]}://${rest.slice(at + 1)}` : raw.trim();
  }
  return raw.trim();
}

export function toHttps(u: GitUrl): string {
  const host = u.port && u.form !== "ssh" && u.form !== "scp" ? `${u.host}:${u.port}` : u.host;
  return `https://${host}/${u.repoPath}.git`;
}

export function toSsh(u: GitUrl, user = "git"): string {
  return `${user}@${u.host}:${u.repoPath}.git`;
}

export function toSshUrl(u: GitUrl, user = "git"): string {
  return `ssh://${user}@${u.host}${u.port && u.form === "ssh" ? `:${u.port}` : ""}/${u.repoPath}.git`;
}

/** Human web address of the repository (https://host/owner/repo). */
export function toWeb(u: GitUrl): string {
  return `https://${u.host}/${u.repoPath}`;
}

const KNOWN: Record<string, string> = {
  "github.com": "GitHub",
  "gitlab.com": "GitLab",
  "bitbucket.org": "Bitbucket",
  "dev.azure.com": "Azure DevOps",
  "ssh.dev.azure.com": "Azure DevOps",
  "codeberg.org": "Codeberg (Forgejo)",
  "sr.ht": "SourceHut",
  "git.sr.ht": "SourceHut",
};
export const hostName = (host: string): string => KNOWN[host.toLowerCase()] ?? "";

/** True when a string looks like a token or key rather than a user name. */
export const looksLikeSecret = (s: string): boolean =>
  /^(ghp_|gho_|ghu_|ghs_|ghr_|github_pat_|glpat-|xox[abprs]-|AKIA)/.test(s) || (s.length >= 32 && /^[A-Za-z0-9_-]+$/.test(s));
