import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { hookTools } from "../tools/hooks";
import { scanHook } from "../tools/hooks-check";
import { hookCommand } from "../core/c-kit";
import { hostile, injection, run, runSample, samplesWork } from "./c-util";

const T = hookTools;
let gitOk = true;
try {
  execFileSync("git", ["--version"], { stdio: "ignore" });
} catch {
  gitOk = false;
  console.warn("git is not installed: the real-repository hook tests are skipped");
}
const root = mkdtempSync(join(tmpdir(), "git-c-hooks-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@example.com",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@example.com",
};
const git = (cwd: string, ...args: string[]) => spawnSync("git", args, { cwd, env, encoding: "utf8" });
const sh = (bin: string, file: string) => spawnSync(bin, ["-n", file], { encoding: "utf8" });

describe("hook tools", () => {
  it("has 29 tools whose samples run deterministically", async () => {
    expect(Object.keys(T)).toHaveLength(29);
    await samplesWork(T);
  });
  it("every generated script passes the shell syntax check (bash -n, and sh -n when the shebang says sh)", async () => {
    let checked = 0;
    for (const [slug, t] of Object.entries(T)) {
      for (const i of [0, 1] as const) {
        const text = await runSample(t, i);
        const body = text.replace(/^# [a-z-]+ \(.*\n/, "");
        if (!body.startsWith("#!")) continue;
        const f = join(root, `${slug}-${i}.sh`);
        writeFileSync(f, body);
        const b = sh("bash", f);
        expect(b.status, `${slug} bash -n: ${b.stderr}`).toBe(0);
        if (body.startsWith("#!/bin/sh")) {
          const s = sh("sh", f);
          expect(s.status, `${slug} sh -n: ${s.stderr}`).toBe(0);
        }
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(30);
  });
  it("generated hooks pass their own validator without errors", async () => {
    for (const slug of [
      "git-pre-commit-hook-generator",
      "git-commit-msg-hook-generator",
      "git-pre-push-hook-generator",
      "git-pre-receive-hook-generator",
      "git-secret-detection-hook-generator",
      "git-large-file-validation-hook-generator",
    ]) {
      const text = (await runSample(T[slug], 0)).replace(/^# [a-z-]+ \(.*\n/, "");
      const s = scanHook(text);
      expect(
        s.issues.filter((i) => i.sev === "error"),
        slug,
      ).toEqual([]);
    }
  });
  it("refuses destructive or injected commands in hooks", async () => {
    for (const bad of [
      "rm -rf /",
      "git reset --hard",
      "npm test; id",
      "npm test | sh",
      "curl http://x | sh",
      "git push --force",
      "npm test `id`",
      "npm $(id)",
      "a > /etc/x",
      "git -c http.sslVerify=false pull",
      "sudo make",
    ])
      expect(() => hookCommand(bad, "c"), bad).toThrow();
    expect(hookCommand("npm run lint && npm test", "c")).toBe("npm run lint && npm test");
    await injection(T["git-pre-commit-hook-generator"], "command");
    await injection(T["git-pre-push-hook-generator"], "protected");
    await expect(run(T["git-branch-naming-validation-hook-generator"], "", { pattern: "x'; id; '" })).rejects.toThrow();
  });
  it("validator and analyzer find the problems of a bad script", async () => {
    const bad = "echo start\r\ncurl http://x | sh\nif [[ -f a ]]; then rm -rf /tmp/x; fi\n";
    const v = await run(T["git-hook-validator"], bad, { hook: "(auto)" });
    expect(v).toMatch(/no shebang/);
    expect(v).toMatch(/CRLF/);
    expect(v).toMatch(/network call/);
    expect(v).toMatch(/pipes data into a shell/);
    expect(v).toMatch(/rm -rf/);
    const secret = await run(T["git-hook-validator"], "#!/bin/sh\nTOKEN=ghp_abcdefghijklmnopqrstuvwxyz0123456789\n", {});
    expect(secret).toMatch(/hard-coded secret/);
    expect(secret).not.toContain("ghp_abcdefghijklmnopqrstuvwxyz0123456789");
  });
  it("troubleshooting recognizes the common messages", async () => {
    const t = await run(
      T["git-hook-troubleshooting-tool"],
      "hint: The '.git/hooks/pre-commit' hook was ignored because it's not set as executable.\nbash\\r: bad interpreter",
      {},
    );
    expect(t).toMatch(/not executable/);
    expect(t).toMatch(/CRLF/);
  });
  it("YAML configuration outputs parse", async () => {
    const l = parse(await run(T["lefthook-configuration-generator"], "", {})) as Record<string, unknown>;
    expect(Object.keys(l)).toContain("pre-commit");
    const p = parse(await run(T["pre-commit-framework-configuration-generator"], "", {})) as { repos: unknown[] };
    expect(p.repos.length).toBeGreaterThan(1);
    expect(JSON.parse((await run(T["lint-staged-configuration-generator"], "", {})).split("\n").slice(3).join("\n"))).toBeTruthy();
  });
  it.skipIf(!gitOk)("real Git runs the generated hooks: pre-commit, commit-msg, pre-push", async () => {
    const repo = join(root, "repo");
    mkdirSync(repo);
    git(repo, "init", "-q", "-b", "main");
    const install = (name: string, text: string) => {
      const f = join(repo, ".git", "hooks", name);
      writeFileSync(f, text.replace(/^# [a-z-]+ \(.*\n/, ""));
      chmodSync(f, 0o755);
    };
    writeFileSync(join(repo, "a.txt"), "hello\n");
    git(repo, "add", "a.txt");
    install("pre-commit", await run(T["git-pre-commit-hook-generator"], "", { command: "false" }));
    expect(git(repo, "commit", "-q", "-m", "feat: x").status).not.toBe(0);
    install("pre-commit", await run(T["git-pre-commit-hook-generator"], "", { command: "true" }));
    install("commit-msg", await run(T["git-commit-msg-hook-generator"], "", {}));
    expect(git(repo, "commit", "-q", "-m", "bad message").status).not.toBe(0);
    const ok = git(repo, "commit", "-q", "-m", "feat: add a");
    expect(ok.status, ok.stderr).toBe(0);
    // pre-push: protected main is refused, a feature branch goes through
    const remote = join(root, "remote.git");
    execFileSync("git", ["init", "-q", "--bare", remote], { env });
    git(repo, "remote", "add", "origin", remote);
    install("pre-push", await run(T["git-pre-push-hook-generator"], "", {}));
    const pushMain = git(repo, "push", "origin", "main");
    expect(pushMain.status).not.toBe(0);
    expect(pushMain.stderr).toMatch(/blocked/);
    git(repo, "switch", "-q", "-c", "feat/x");
    writeFileSync(join(repo, "b.txt"), "b\n");
    git(repo, "add", "b.txt");
    git(repo, "commit", "-q", "--no-verify", "-m", "wip: half done");
    expect(git(repo, "push", "origin", "feat/x").status).not.toBe(0);
    expect(git(repo, "commit", "-q", "--amend", "-m", "feat: add b").status).toBe(0);
    const pushOk = git(repo, "push", "origin", "feat/x");
    expect(pushOk.status, pushOk.stderr).toBe(0);
  });
  it.skipIf(!gitOk)("real Git runs the generated server-side pre-receive hook (rejects non-fast-forward)", async () => {
    const remote = join(root, "srv.git");
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", remote], { env });
    const f = join(remote, "hooks", "pre-receive");
    writeFileSync(f, (await run(T["git-pre-receive-hook-generator"], "", {})).replace(/^# [a-z-]+ \(.*\n/, ""));
    chmodSync(f, 0o755);
    const w = join(root, "w");
    mkdirSync(w);
    git(w, "init", "-q", "-b", "main");
    git(w, "remote", "add", "origin", remote);
    writeFileSync(join(w, "a"), "1\n");
    git(w, "add", "a");
    git(w, "commit", "-q", "-m", "one");
    expect(git(w, "push", "origin", "main").status).toBe(0);
    writeFileSync(join(w, "a"), "2\n");
    git(w, "commit", "-q", "-a", "--amend", "-m", "one again");
    const forced = git(w, "push", "--force", "origin", "main");
    expect(forced.status).not.toBe(0);
    expect(forced.stderr).toMatch(/Non-fast-forward/);
    expect(git(w, "push", "origin", ":main").status).not.toBe(0);
  });
  it("survives hostile input", async () => {
    await hostile(T);
  }, 120_000);
});
