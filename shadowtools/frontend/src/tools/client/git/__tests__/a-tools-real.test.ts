/* Generated commands and computed values of agent A tools checked against the real git binary in throwaway repositories outside the project. Skipped when git is missing. */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { toEngine, type GitTool } from "../core/spec";
import { TextOut } from "../../shared/report";
import { branchTools } from "../tools/branch";
import { commitTools } from "../tools/commit";
import { remoteTools } from "../tools/remote";
import { repositoryTools } from "../tools/repository";
import { stashTools } from "../tools/stash";
import { tagTools } from "../tools/tags";
import { GIT_OK, bash, gitVersion, makeRepo } from "./a-helpers";

const run = async (t: GitTool, options: Record<string, unknown>, text = ""): Promise<string> => {
  const r = await toEngine(t)({ options: { ...options, ...(text ? { input: text } : {}) }, text } as never);
  if (!(r instanceof TextOut)) throw new Error("text result expected");
  return r.text;
};
/** The executable lines of a generated text: no comments, no blank lines. */
const cmds = (s: string): string[] => s.split("\n").filter((l) => l.trim() && !l.trim().startsWith("#"));

describe.skipIf(!GIT_OK)(`generated commands against ${gitVersion()}`, () => {
  const repos: { cleanup: () => void }[] = [];
  const fresh = () => {
    const r = makeRepo();
    repos.push(r);
    r.write("a.txt", "one\n");
    r.commit("first", "2026-01-01T10:00:00+00:00");
    return r;
  };
  afterAll(() => repos.forEach((r) => r.cleanup()));

  it("stash push, list, show, pop, apply, branch and drop (confirmed) work in order", async () => {
    const r = fresh();
    r.write("a.txt", "two\n");
    r.write("new.txt", "n\n");
    const seq = [
      await run(stashTools["git-stash-push-command-generator"], { message: "WIP login", includeUntracked: true }),
      await run(stashTools["git-stash-list-command-generator"], {}),
    ];
    for (const s of seq) expect(bash(r.dir, cmds(s).join("\n")).status, s).toBe(0);
    expect(r.git("stash", "list")).toContain("WIP login");
    expect(
      bash(
        r.dir,
        cmds(await run(stashTools["git-stash-show-command-generator"], { stash: "stash@{0}", stat: true, noPager: true })).join("\n"),
      ).status,
    ).toBe(0);
    expect(bash(r.dir, cmds(await run(stashTools["git-stash-apply-command-generator"], {})).join("\n")).status).toBe(0);
    r.git("checkout", "--", ".");
    r.git("clean", "-fdq");
    const drop = await run(stashTools["git-stash-drop-command-generator"], { stash: "stash@{0}", confirm: true });
    expect(drop).toContain("drop");
    bash(
      r.dir,
      cmds(drop)
        .filter((l) => !l.includes("stash show"))
        .join("\n"),
    );
    expect(r.git("stash", "list")).toBe("");
  });

  it("stash drop and clear without confirmation never emit the destructive command", async () => {
    for (const k of ["git-stash-drop-command-generator", "git-stash-clear-command-generator"]) {
      const t = await run(stashTools[k], {});
      expect(
        cmds(t).some((l) => /stash (drop|clear)/.test(l)),
        k,
      ).toBe(false);
    }
  });

  it("branch create, rename and delete commands run", async () => {
    const r = fresh();
    expect(
      bash(
        r.dir,
        cmds(await run(branchTools["git-branch-creation-command-generator"], { branch: "feature/x", startPoint: "main" })).join("\n"),
      ).status,
    ).toBe(0);
    expect(r.git("branch", "--list", "feature/x")).toContain("feature/x");
    const ren = await run(branchTools["git-branch-rename-command-generator"], { old: "feature/x", new: "feature/y", remoteToo: false });
    expect(bash(r.dir, cmds(ren).join("\n")).status).toBe(0);
    expect(r.git("branch", "--list", "feature/y")).toContain("feature/y");
    const del = await run(branchTools["git-branch-deletion-command-generator"], { branch: "feature/y" });
    expect(bash(r.dir, cmds(del).join("\n")).status).toBe(0);
    expect(r.git("branch", "--list", "feature/y")).toBe("");
  });

  it("generated branch names pass git check-ref-format --branch", async () => {
    const r = fresh();
    for (const d of [
      "Add login form!",
      "fix: crash (iOS) / android",
      "a".repeat(200),
      "  spaced   out  ",
      "ünïcödé Ñame",
      "--upload-pack=x",
    ]) {
      const text = await run(branchTools["git-branch-name-generator"], { type: "feature", description: d, ticket: "PROJ-1" }).catch(
        () => "",
      );
      const name = text.split("\n")[0];
      if (name) expect(r.tryGit("check-ref-format", "--branch", name).status, name).toBe(0);
    }
  });

  it("tag generators create tags git accepts and deletion is gated", async () => {
    const r = fresh();
    for (const [k, o] of [
      ["git-lightweight-tag-generator", { tagName: "light-1" }],
      ["git-annotated-tag-generator", { tagName: "v1.0.0", message: "Release 1.0.0\n\nNotes" }],
    ] as const) {
      expect(bash(r.dir, cmds(await run(tagTools[k], o)).join("\n")).status, k).toBe(0);
    }
    expect(r.git("tag", "--list")).toContain("v1.0.0");
    expect(r.git("cat-file", "-t", "v1.0.0").trim()).toBe("tag");
    expect(r.git("cat-file", "-t", "light-1").trim()).toBe("commit");
    const del = await run(tagTools["git-tag-delete-command-generator"], { tag: "light-1", where: "local" });
    expect(cmds(del).some((l) => l.includes("--delete"))).toBe(false);
    const delc = await run(tagTools["git-tag-delete-command-generator"], { tag: "light-1", where: "local", confirm: true });
    expect(
      bash(
        r.dir,
        cmds(delc)
          .filter((l) => l.includes("tag --delete"))
          .join("\n"),
      ).status,
    ).toBe(0);
    expect(r.git("tag", "--list", "light-1")).toBe("");
  });

  it("remote add, set-url, rename and remove commands run and credentials are stripped", async () => {
    const r = fresh();
    const add = await run(remoteTools["git-remote-add-command-generator"], {
      name: "origin",
      url: "https://user:s3cret@example.com/team/app.git",
    });
    expect(add).not.toContain("s3cret");
    expect(bash(r.dir, cmds(add).join("\n")).status).toBe(0);
    expect(r.git("remote", "get-url", "origin").trim()).toBe("https://example.com/team/app.git");
    expect(
      bash(
        r.dir,
        cmds(await run(remoteTools["git-remote-set-url-command-generator"], { name: "origin", url: "git@example.com:team/app.git" })).join(
          "\n",
        ),
      ).status,
    ).toBe(0);
    expect(
      bash(r.dir, cmds(await run(remoteTools["git-remote-rename-command-generator"], { name: "origin", newName: "upstream" })).join("\n"))
        .status,
    ).toBe(0);
    expect(r.git("remote").trim()).toBe("upstream");
  });

  it("commit message generators produce messages Git stores unchanged", async () => {
    const r = fresh();
    r.write("b.txt", "b\n");
    r.git("add", "-A");
    const text = await run(commitTools["conventional-commit-generator"], {
      type: "feat",
      scope: "api",
      description: "add export",
      body: "Why: users asked.\n\nSecond paragraph.",
      breaking: "v1 removed",
      footers: "Closes #42",
    });
    const message = text.split("\n\n# ")[0].split("\n# ")[0].trimEnd();
    const all = text.split("\n");
    const cmd = all
      .slice(all.findIndex((l) => l.startsWith("# git commit")))
      .map((l) => l.replace(/^# /, ""))
      .join("\n");
    expect(bash(r.dir, cmd).status, cmd).toBe(0);
    expect(r.git("log", "-1", "--format=%B").trim()).toBe(message.trim());
  });

  it("squash (reset --soft form) and amend commands work", async () => {
    const r = fresh();
    for (let i = 0; i < 3; i += 1) {
      r.write(`f${i}.txt`, `${i}\n`);
      r.commit(`c${i}`, `2026-01-0${i + 2}T10:00:00+00:00`);
    }
    const sq = await run(commitTools["git-commit-squash-command-generator"], { count: 3, message: "feat: all in one" });
    const lines = cmds(sq);
    const i = lines.findIndex((l) => l.includes("reset --soft"));
    expect(bash(r.dir, lines.slice(i, i + 2).join("\n")).status).toBe(0);
    expect(r.git("log", "--format=%s").trim().split("\n")).toEqual(["feat: all in one", "first"]);
    const am = await run(commitTools["git-commit-amendment-command-generator"], { what: "message", message: "better" });
    expect(
      bash(
        r.dir,
        cmds(am)
          .filter((l) => l.includes("--amend"))
          .join("\n"),
      ).status,
    ).toBe(0);
    expect(r.git("log", "-1", "--format=%s").trim()).toBe("better");
  });

  it("object inspector hashes match git hash-object", async () => {
    const r = fresh();
    for (const content of ["hello\n", "", "ünïcödé ✓\n", "no newline", "line1\nline2\n".repeat(500)]) {
      writeFileSync(join(r.dir, "h.txt"), content);
      const want = r.git("hash-object", "h.txt").trim();
      const t = await run(repositoryTools["git-repository-object-inspector"], { mode: "hash-blob", algorithm: "sha1" }, content).catch(
        () => "",
      );
      if (content === "") continue;
      expect(t, JSON.stringify(content.slice(0, 20))).toContain(want);
    }
    const e = spawnSync("git", ["init", "--object-format=sha256", "--quiet", mkdtempSync(join(tmpdir(), "agy-git-a256-"))]);
    if (e.status === 0) {
      const d = mkdtempSync(join(tmpdir(), "agy-git-a256-"));
      spawnSync("git", ["init", "--object-format=sha256", "--quiet", d]);
      writeFileSync(join(d, "x"), "hello\n");
      const want = spawnSync("git", ["hash-object", "x"], { cwd: d, encoding: "utf8" }).stdout.trim();
      expect(
        await run(repositoryTools["git-repository-object-inspector"], { mode: "hash-blob", algorithm: "sha256" }, "hello\n"),
      ).toContain(want);
      rmSync(d, { recursive: true, force: true });
    }
  });

  it("backup, restore, shallow, sparse, archive and integrity commands run", async () => {
    const r = fresh();
    const base = mkdtempSync(join(tmpdir(), "agy-git-a-out-"));
    const b = join(base, "app");
    const bk = await run(repositoryTools["git-repository-backup-generator"], { method: "bundle", repoPath: r.dir, target: b });
    expect(
      bash(
        base,
        cmds(bk)
          .filter((l) => l.startsWith("git"))
          .join("\n"),
      ).status,
      bk,
    ).toBe(0);
    const rs = await run(repositoryTools["git-repository-restore-generator"], {
      from: "bundle",
      source: `${b}.bundle`,
      dest: join(base, "restored"),
    });
    expect(
      bash(
        base,
        cmds(rs)
          .filter((l) => l.startsWith("git"))
          .join("\n"),
      ).status,
      rs,
    ).toBe(0);
    const ar = await run(repositoryTools["git-repository-archive-generator"], {
      format: "tar.gz",
      revision: "HEAD",
      prefix: "app/",
      output: join(base, "arc"),
    });
    expect(
      bash(
        r.dir,
        cmds(ar)
          .filter((l) => l.startsWith("git archive"))
          .join("\n"),
      ).status,
      ar,
    ).toBe(0);
    const ig = await run(repositoryTools["git-repository-integrity-check-generator"], { strict: true });
    expect(
      bash(
        r.dir,
        cmds(ig)
          .filter((l) => l.startsWith("git fsck") || l.startsWith("git count-objects"))
          .join("\n"),
      ).status,
    ).toBe(0);
    const sp = await run(repositoryTools["git-sparse-checkout-generator"], { dirs: "sub", cone: true });
    expect(
      bash(
        r.dir,
        cmds(sp)
          .filter((l) => /sparse-checkout (init|set)/.test(l))
          .join("\n"),
      ).status,
      sp,
    ).toBe(0);
    rmSync(base, { recursive: true, force: true });
  });

  it("generated shell scripts are valid bash (bash -n)", async () => {
    const r = fresh();
    const scripts = [
      await run(repositoryTools["git-repository-initialization-script-generator"], {
        name: "my-project",
        ignore: "node",
        license: true,
        remote: "git@example.com:team/api.git",
      }),
      await run(
        repositoryTools["git-repository-clone-script-generator"],
        {},
        "https://github.com/example/app.git\ngit@github.com:example/lib.git",
      ),
      await run(repositoryTools["git-repository-migration-generator"], {
        source: "https://old.example.com/a.git",
        target: "https://new.example.com/a.git",
        renameMaster: true,
        lfs: true,
        confirm: true,
      }),
      await run(remoteTools["git-remote-migration-script-generator"], {
        source: "git@a.example.com:t/a.git",
        target: "git@b.example.com:t/a.git",
        confirm: true,
      }),
    ];
    for (const s of scripts) {
      const f = join(r.dir, "s.sh");
      writeFileSync(f, s);
      expect(bash(r.dir, "bash -n s.sh").status, s.slice(0, 80)).toBe(0);
    }
  });

  it("the init script really creates a repository with one commit", async () => {
    const base = mkdtempSync(join(tmpdir(), "agy-git-a-init-"));
    const s = await run(repositoryTools["git-repository-initialization-script-generator"], { name: "proj", ignore: "node", license: true });
    writeFileSync(join(base, "init.sh"), s);
    const res = bash(base, "bash init.sh");
    expect(res.status, res.err).toBe(0);
    const log = spawnSync("git", ["log", "--format=%s"], { cwd: join(base, "proj"), encoding: "utf8" }).stdout.trim();
    expect(log).toBe("chore: initial commit");
    rmSync(base, { recursive: true, force: true });
  });

  it("push dry-run and force-with-lease generators contain no plain --force", async () => {
    const lease = await run(remoteTools["git-push-force-with-lease-generator"], { remote: "origin", branch: "feature/x", confirm: true });
    expect(lease).toContain("--force-with-lease");
    expect(lease).not.toMatch(/--force(?!-with-lease|-if-includes)\b/);
    const dry = await run(remoteTools["git-push-dry-run-command-generator"], { remote: "origin", branch: "main" });
    expect(dry).toContain("--dry-run");
  });
});
