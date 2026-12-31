/* Test helper: runs the real git binary in a throwaway temp directory (never in the project repository). */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";

export const gitAvailable = (() => {
  try {
    execFileSync("git", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

export class RealGit {
  readonly dir: string;
  private readonly home: string;
  constructor() {
    const root = mkdtempSync(join(tmpdir(), "bsim-oracle-"));
    this.dir = join(root, "repo");
    this.home = join(root, "home");
    mkdirSync(this.dir);
    mkdirSync(this.home);
    this.git("init", "-q", "-b", "main");
    this.git("config", "user.name", "Sim User");
    this.git("config", "user.email", "sim@example.com");
    this.git("config", "commit.gpgsign", "false");
    this.git("config", "core.autocrlf", "false");
  }
  env(time?: number): NodeJS.ProcessEnv {
    const t: Record<string, string> = time === undefined ? {} : { GIT_AUTHOR_DATE: `${time} +0000`, GIT_COMMITTER_DATE: `${time} +0000` };
    return {
      PATH: process.env.PATH ?? "",
      HOME: this.home,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_TERMINAL_PROMPT: "0",
      GIT_EDITOR: "true",
      GIT_MERGE_AUTOEDIT: "no",
      LC_ALL: "C",
      ...t,
    } as unknown as NodeJS.ProcessEnv;
  }
  git(...args: string[]): string {
    return this.gitAt(undefined, ...args);
  }
  gitAt(time: number | undefined, ...args: string[]): string {
    return execFileSync("git", args, { cwd: this.dir, env: this.env(time), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  }
  /** Like gitAt but returns the exit status and output instead of throwing. */
  tryGit(time: number | undefined, ...args: string[]): { status: number; out: string } {
    const r = spawnSync("git", args, { cwd: this.dir, env: this.env(time), encoding: "utf8" });
    return { status: r.status ?? -1, out: `${r.stdout}${r.stderr}` };
  }
  /** Runs git with the given stdin and returns stdout; a non-zero exit (for example "nothing matched") is not an error. */
  runWithInput(args: string[], input: string): string {
    const r = spawnSync("git", args, { cwd: this.dir, env: this.env(), encoding: "utf8", input });
    return r.stdout;
  }
  write(path: string, content: string): void {
    const full = join(this.dir, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
  remove(path: string): void {
    rmSync(join(this.dir, path), { force: true });
  }
  read(path: string): string {
    return readFileSync(join(this.dir, path), "utf8");
  }
  exists(path: string): boolean {
    return existsSync(join(this.dir, path));
  }
  /** Working tree files (relative paths), excluding .git. */
  files(): Map<string, string> {
    const out = new Map<string, string>();
    const walk = (rel: string) => {
      for (const n of readdirSync(join(this.dir, rel))) {
        if (n === ".git") continue;
        const r = rel ? `${rel}/${n}` : n;
        if (statSync(join(this.dir, r)).isDirectory()) walk(r);
        else out.set(r, readFileSync(join(this.dir, r), "utf8"));
      }
    };
    walk("");
    return out;
  }
  destroy(): void {
    rmSync(dirname(this.dir), { recursive: true, force: true });
  }
}
