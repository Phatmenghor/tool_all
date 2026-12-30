import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { parseGitmodules, parseSubStatus, parseWorktrees } from "../core/c-submod";
import { submoduleTools } from "../tools/submodules";
import { hostile, injection, run, samplesWork } from "./c-util";

const T = submoduleTools;
let gitOk = true;
try {
  execFileSync("git", ["--version"], { stdio: "ignore" });
} catch {
  gitOk = false;
  console.warn("git not installed: real-repository submodule/worktree checks skipped");
}
const root = mkdtempSync(join(tmpdir(), "git-c-sub-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@e.com",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@e.com",
};
const git = (cwd: string, ...a: string[]) => spawnSync("git", ["-c", "protocol.file.allow=always", ...a], { cwd, env, encoding: "utf8" });

describe("submodule, subtree and worktree tools", () => {
  it("has 24 tools whose samples run deterministically", async () => {
    expect(Object.keys(T)).toHaveLength(24);
    await samplesWork(T);
  });
  it("rejects credentials, odd transports and option-like values", async () => {
    await expect(run(T["git-submodule-add-command-generator"], "", { url: "https://u:p@h/x.git" })).rejects.toThrow();
    await expect(run(T["git-submodule-add-command-generator"], "", { url: "ext::sh -c id" })).rejects.toThrow();
    await expect(run(T["git-submodule-add-command-generator"], "", { path: "../out" })).rejects.toThrow();
    await injection(T["git-submodule-add-command-generator"], "url");
    await injection(T["git-submodule-add-command-generator"], "path");
    await injection(T["git-subtree-add-command-generator"], "ref");
    await injection(T["git-worktree-add-command-generator"], "path");
  });
  it("removal and worktree removal are gated by confirm", async () => {
    const r = T["git-submodule-remove-guide-generator"];
    expect(await run(r, "", {})).not.toMatch(/^git submodule deinit/m);
    const full = await run(r, "", { confirm: true });
    expect(full).toMatch(/^git submodule deinit -f -- libs\/shared$/m);
    expect(full.indexOf("STEP 1")).toBeLessThan(full.search(/^git submodule deinit/m));
    expect(await run(T["git-worktree-remove-command-generator"], "", { force: true })).not.toMatch(/^git worktree remove/m);
    expect(await run(T["git-worktree-prune-command-generator"], "", {})).not.toMatch(/^git worktree prune --verbose/m);
  });
  it("validator finds credentials, duplicates and update=!cmd without echoing the credential", async () => {
    const o = await run(
      T["gitmodules-file-validator"],
      '[submodule "a"]\n\tpath = x\n\turl = https://user:tok3nvalue@host/a.git\n\tupdate = !rm -rf /\n[submodule "b"]\n\tpath = x\n',
    );
    expect(o).toMatch(/credentials/);
    expect(o).toMatch(/not allowed in .gitmodules/);
    expect(o).toMatch(/also used by/);
    expect(o).not.toContain("tok3nvalue");
  });
  it.skipIf(!gitOk)("generated .gitmodules is read by real git, and real status/worktree output parses", async () => {
    const gm = await run(
      T["gitmodules-file-generator"],
      "libs/shared libs/shared https://github.com/acme/shared.git main\nui vendor/ui git@github.com:acme/ui.git",
    );
    const f = join(root, ".gitmodules");
    writeFileSync(f, gm);
    const list = spawnSync("git", ["config", "-f", f, "--list"], { env, encoding: "utf8" });
    expect(list.status, list.stderr).toBe(0);
    expect(list.stdout).toContain("submodule.libs/shared.url=https://github.com/acme/shared.git");
    expect(parseGitmodules(gm).subs.map((s) => s.path)).toEqual(["libs/shared", "vendor/ui"]);
    // real repositories
    const lib = join(root, "lib");
    const app = join(root, "app");
    mkdirSync(lib);
    mkdirSync(app);
    git(lib, "init", "-q", "-b", "main");
    writeFileSync(join(lib, "a"), "1");
    git(lib, "add", "a");
    git(lib, "commit", "-q", "-m", "one");
    git(app, "init", "-q", "-b", "main");
    expect(git(app, "submodule", "add", "-q", "--", lib, "libs/lib").status).toBe(0);
    git(app, "commit", "-q", "-m", "add");
    const st = git(app, "submodule", "status").stdout;
    const parsed = parseSubStatus(st.split("\n"));
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ state: "ok", path: "libs/lib" });
    const out1 = await run(T["git-submodule-status-analyzer"], st);
    expect(out1).toMatch(/1 submodules: 1 ok/);
    git(app, "worktree", "add", "-q", "-b", "hot", join(root, "wt"));
    git(app, "worktree", "add", "-q", "--detach", join(root, "wt2"));
    const wl = git(app, "worktree", "list", "--porcelain").stdout;
    const ws = parseWorktrees(wl);
    expect(ws).toHaveLength(3);
    expect(ws.filter((w) => w.detached)).toHaveLength(1);
    expect(
      ws
        .map((w) => w.branch)
        .filter(Boolean)
        .sort(),
    ).toEqual(["hot", "main"]);
    expect(await run(T["git-worktree-configuration-analyzer"], wl)).toMatch(/detached HEAD/);
  });
  it("viz draws nested submodules", async () => {
    const o = await run(
      T["git-submodule-dependency-visualizer"],
      '[submodule "a"]\n\tpath = a\n\turl = https://h/a.git\n## a\n[submodule "b"]\n\tpath = b\n\turl = https://h/b.git',
    );
    expect(o).toContain("2 submodule(s)");
    expect(o).toContain('["a"] --> ');
    expect(o).toMatch(/flowchart TD/);
  });
  it("survives hostile input", async () => {
    await hostile(T);
  }, 120_000);
});
