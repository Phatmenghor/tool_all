/* Test helpers of agent A: a throwaway Git repository outside the project (the project repository is never touched). */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const GIT_OK = spawnSync("git", ["--version"]).status === 0;
export const gitVersion = (): string => (GIT_OK ? spawnSync("git", ["--version"], { encoding: "utf8" }).stdout.trim() : "git missing");

const ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Ada Lovelace",
  GIT_AUTHOR_EMAIL: "ada@example.com",
  GIT_COMMITTER_NAME: "Ada Lovelace",
  GIT_COMMITTER_EMAIL: "ada@example.com",
  GIT_TERMINAL_PROMPT: "0",
  LC_ALL: "C",
};

export interface Repo {
  dir: string;
  git: (...args: string[]) => string;
  tryGit: (...args: string[]) => { status: number; out: string; err: string };
  write: (file: string, content: string) => void;
  commit: (msg: string, date: string, author?: [string, string]) => string;
  cleanup: () => void;
}

/** Creates a temp repository in the OS temp directory. Remove it with `cleanup()`. */
export function makeRepo(): Repo {
  const dir = mkdtempSync(join(tmpdir(), "agy-git-a-"));
  const run = (args: string[], env: Record<string, string> = {}) =>
    spawnSync("git", args, { cwd: dir, encoding: "utf8", env: { ...ENV, ...env }, maxBuffer: 64 * 1024 * 1024 });
  const git = (...args: string[]) => {
    const r = run(args);
    if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
    return r.stdout;
  };
  git("init", "--quiet", "--initial-branch=main");
  const repo: Repo = {
    dir,
    git,
    tryGit: (...args) => {
      const r = run(args);
      return { status: r.status ?? -1, out: r.stdout, err: r.stderr };
    },
    write: (file, content) => {
      const full = join(dir, file);
      mkdirSync(join(full, ".."), { recursive: true });
      writeFileSync(full, content);
    },
    commit: (msg, date, author) => {
      git("add", "-A");
      const env: Record<string, string> = { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date };
      if (author) Object.assign(env, { GIT_AUTHOR_NAME: author[0], GIT_AUTHOR_EMAIL: author[1] });
      const r = run(["commit", "--quiet", "--allow-empty", "-m", msg], env);
      if (r.status !== 0) throw new Error(`commit failed: ${r.stderr}`);
      return git("rev-parse", "HEAD").trim();
    },
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
  return repo;
}

/** Runs a shell snippet in `dir` (bash) with the isolated Git environment; used to execute generated commands against the throwaway repository only. */
export function bash(dir: string, script: string): { status: number; out: string; err: string } {
  const r = spawnSync("bash", ["-c", script], { cwd: dir, encoding: "utf8", env: ENV, maxBuffer: 64 * 1024 * 1024 });
  return { status: r.status ?? -1, out: r.stdout, err: r.stderr };
}

export const HAS_PWSH = spawnSync("pwsh", ["-NoProfile", "-Command", "1"]).status === 0;
