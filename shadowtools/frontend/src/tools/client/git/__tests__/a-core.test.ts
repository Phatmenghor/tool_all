/* Agent A shared parsers: semver 2.0.0, ref names against real `git check-ref-format`, conventional commits, remote URLs, quoting against real bash, log parsers against real git output. */
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { buildConventional, parseConventional, validateConventional } from "../core/conventional";
import { assess, parseCommand, quoteArg, tokenize } from "../core/git-cli";
import { allLines, clean } from "../core/git-common";
import {
  parseBlame,
  parseBranchVv,
  parseCountObjects,
  parseDiffStat,
  parseGitDate,
  parseLog,
  parseShortlog,
  parseStashList,
  parseStatus,
} from "../core/git-log";
import { checkRefName, parseRefspec, slugify, validateRefspec } from "../core/git-refs";
import { maskUrl, parseGitUrl, stripCredentials, toHttps, toSsh } from "../core/git-url";
import { compareSemver, incSemver, parseRange, parseSemver, satisfies } from "../core/semver";
import { GIT_OK, HAS_PWSH, bash, gitVersion, makeRepo } from "./a-helpers";

const d = describe.skipIf(!GIT_OK);

describe("semver 2.0.0", () => {
  const valid = [
    "0.0.4",
    "1.2.3",
    "10.20.30",
    "1.1.2-prerelease+meta",
    "1.0.0-alpha",
    "1.0.0-alpha.beta",
    "1.0.0-0.3.7",
    "1.0.0-x.7.z.92",
    "1.0.0-x-y-z.--",
    "1.0.0+20130313144700",
    "1.0.0-beta+exp.sha.5114f85",
    "1.0.0+21AF26D3----117B344092BD",
  ];
  const invalid = [
    "1",
    "1.2",
    "1.2.3-0123",
    "1.2.3-0123.0123",
    "1.1.2+.123",
    "+invalid",
    "-invalid",
    "-invalid+invalid",
    "alpha",
    "1.2.3.DEV",
    "1.2-SNAPSHOT",
    "1.2.31.2.3----RC-SNAPSHOT.12.09.1--..12+788",
    "01.1.1",
    "1.01.1",
    "1.1.01",
    "1.2.3-",
    "1.2.3+",
    "99999999999999999999999.0.0",
  ];
  it("accepts the official valid list and rejects the invalid list", () => {
    for (const v of valid) expect(parseSemver(v), v).not.toBeNull();
    for (const v of invalid) expect(parseSemver(v), v).toBeNull();
  });
  it("orders pre-releases as in section 11", () => {
    const chain = [
      "1.0.0-alpha",
      "1.0.0-alpha.1",
      "1.0.0-alpha.beta",
      "1.0.0-beta",
      "1.0.0-beta.2",
      "1.0.0-beta.11",
      "1.0.0-rc.1",
      "1.0.0",
      "2.0.0",
      "2.1.0",
      "2.1.1",
    ];
    for (let i = 0; i + 1 < chain.length; i += 1) {
      expect(compareSemver(parseSemver(chain[i])!, parseSemver(chain[i + 1])!), chain[i]).toBe(-1);
      expect(compareSemver(parseSemver(chain[i + 1])!, parseSemver(chain[i])!)).toBe(1);
    }
    expect(compareSemver(parseSemver("1.0.0+a")!, parseSemver("1.0.0+b")!)).toBe(0);
  });
  it("increments like npm version", () => {
    const f = (v: string, b: Parameters<typeof incSemver>[1], id = "rc") => {
      const r = incSemver(parseSemver(v)!, b, id);
      return `${r.major}.${r.minor}.${r.patch}${r.pre.length ? `-${r.pre.join(".")}` : ""}`;
    };
    expect(f("1.2.3", "patch")).toBe("1.2.4");
    expect(f("1.2.3", "minor")).toBe("1.3.0");
    expect(f("1.2.3", "major")).toBe("2.0.0");
    expect(f("1.2.3-rc.0", "patch")).toBe("1.2.3");
    expect(f("1.2.3-rc.0", "minor")).toBe("1.3.0");
    expect(f("1.0.0-rc.0", "major")).toBe("1.0.0");
    expect(f("1.2.3", "prerelease")).toBe("1.2.4-rc.0");
    expect(f("1.2.4-rc.0", "prerelease")).toBe("1.2.4-rc.1");
    expect(f("1.2.3", "premajor", "beta")).toBe("2.0.0-beta.0");
    expect(f("1.2.3", "preminor")).toBe("1.3.0-rc.0");
    expect(f("1.2.3", "prepatch")).toBe("1.2.4-rc.0");
  });
  it("evaluates npm ranges", () => {
    const t = (range: string, v: string) => satisfies(parseSemver(v)!, parseRange(range).sets);
    expect(t("^1.2.3", "1.9.0")).toBe(true);
    expect(t("^1.2.3", "2.0.0")).toBe(false);
    expect(t("^0.2.3", "0.2.9")).toBe(true);
    expect(t("^0.2.3", "0.3.0")).toBe(false);
    expect(t("^0.0.3", "0.0.4")).toBe(false);
    expect(t("~1.2.3", "1.2.9")).toBe(true);
    expect(t("~1.2.3", "1.3.0")).toBe(false);
    expect(t("1.2.x", "1.2.7")).toBe(true);
    expect(t("1.x", "1.9.9")).toBe(true);
    expect(t("*", "5.0.0")).toBe(true);
    expect(t("1.2.3 - 2.3.4", "2.3.4")).toBe(true);
    expect(t("1.2.3 - 2.3", "2.3.9")).toBe(true);
    expect(t(">=1.2.0 <2.0.0", "1.5.0")).toBe(true);
    expect(t(">=1.2.0 <2.0.0 || >=3.0.0", "3.1.0")).toBe(true);
    expect(t(">=1.2.0 <2.0.0 || >=3.0.0", "2.5.0")).toBe(false);
    expect(t("^1.2.3", "1.3.0-beta.1")).toBe(false);
    expect(t("^1.2.3-beta.1", "1.2.3-beta.2")).toBe(true);
    expect(parseRange("^^1").error).toBeTruthy();
    expect(parseRange("foo").error).toBeTruthy();
  });
});

d("reference names against real git check-ref-format", () => {
  const names = [
    "main",
    "feature/login",
    "release/1.2.3",
    "a/b/c",
    "a..b",
    "a b",
    "a~b",
    "a^b",
    "a:b",
    "a?b",
    "a*b",
    "a[b",
    "a\\b",
    ".hidden",
    "a/.hidden",
    "a.lock",
    "a.lock/b",
    "a/",
    "/a",
    "a//b",
    "@",
    "a@{b",
    "end.",
    "ünï/cödé",
    "feat/ok-name_1",
    "HEAD",
    "a/b.",
    "x@y",
    "tab\tname",
    "v1.0.0",
    "bug#12",
  ];
  it(`agrees with ${gitVersion()} for every candidate`, () => {
    const repo = makeRepo();
    try {
      for (const n of names) {
        const real = spawnSync("git", ["check-ref-format", "--allow-onelevel", n], { cwd: repo.dir }).status === 0;
        expect(checkRefName(n, { allowOneLevel: true }).ok, JSON.stringify(n)).toBe(real);
      }
      for (const n of ["main", "-bad", "HEAD", "feature/x", "a b", "x/y"]) {
        const real = spawnSync("git", ["check-ref-format", "--branch", n], { cwd: repo.dir }).status === 0;
        expect(checkRefName(n, { branch: true }).ok, `branch ${n}`).toBe(real);
      }
      for (const n of ["refs/heads/main", "refs/tags/v1", "main"]) {
        const real = spawnSync("git", ["check-ref-format", n], { cwd: repo.dir }).status === 0;
        expect(checkRefName(n).ok, n).toBe(real);
      }
    } finally {
      repo.cleanup();
    }
  });
  it("slugifies to a name Git accepts", () => {
    const repo = makeRepo();
    try {
      for (const s of ["Fix the Login Bug!!", "  ünïcode  títle ", "a/b c", "--upload-pack=evil", "..", "@{", "x".repeat(300), "日本語"]) {
        const slug = slugify(s);
        if (slug)
          expect(spawnSync("git", ["check-ref-format", "--allow-onelevel", `feature/${slug}`], { cwd: repo.dir }).status, s).toBe(0);
        expect(slug.startsWith("-")).toBe(false);
      }
    } finally {
      repo.cleanup();
    }
  });
});

describe("refspecs", () => {
  it("parses and validates", () => {
    expect(parseRefspec("+refs/heads/*:refs/remotes/origin/*")).toMatchObject({ force: true, kind: "pattern" });
    expect(parseRefspec(":old-branch").kind).toBe("delete");
    expect(validateRefspec("+refs/heads/*:refs/remotes/origin/*")).toEqual([]);
    expect(validateRefspec("main:main")).toEqual([]);
    expect(validateRefspec("HEAD:refs/heads/x")).toEqual([]);
    expect(validateRefspec("a b:c").length).toBeGreaterThan(0);
    expect(validateRefspec("refs/heads/*:refs/remotes/origin/x").length).toBeGreaterThan(0);
    expect(validateRefspec("").length).toBe(1);
  });
});

describe("conventional commits", () => {
  it("parses the specification examples", () => {
    const a = parseConventional("feat(lang): add Polish language").commit!;
    expect(a).toMatchObject({ type: "feat", scope: "lang", description: "add Polish language", breaking: false });
    const b = parseConventional("feat!: send an email to the customer when a product is shipped").commit!;
    expect(b.breaking).toBe(true);
    const c = parseConventional("feat(api)!: send an email\n\nBREAKING CHANGE: environment variables now take precedence").commit!;
    expect(c).toMatchObject({ breaking: true, breakingText: "environment variables now take precedence" });
    const d2 = parseConventional(
      "fix: prevent racing of requests\n\nIntroduce a request id and a reference to latest request.\n\nReviewed-by: Z\nRefs: #123",
    ).commit!;
    expect(d2.footers.map((f) => f.token)).toEqual(["Reviewed-by", "Refs"]);
    expect(d2.body).toContain("Introduce a request id");
    expect(parseConventional("docs: correct spelling of CHANGELOG").problems).toEqual([]);
  });
  it("reports header problems", () => {
    expect(parseConventional("fix:no space").problems.join()).toMatch(/space/);
    expect(parseConventional("hello world").commit).toBeNull();
    expect(validateConventional("Fix: Something.", { imperative: true }).length).toBeGreaterThan(0);
    expect(validateConventional("feat: ok")).toEqual([]);
    expect(validateConventional("wibble: ok").join()).toMatch(/allowed/);
    expect(validateConventional(`feat: ${"x".repeat(100)}`).join()).toMatch(/limit/);
  });
  it("round trips build and parse", () => {
    const msg = buildConventional({
      type: "fix",
      scope: "core",
      breaking: true,
      description: "drop legacy flag",
      body: "Longer text.",
      breakingText: "flag removed",
      footers: [{ token: "Refs", value: "42", sep: ":" }],
    });
    const p = parseConventional(msg).commit!;
    expect(p).toMatchObject({
      type: "fix",
      scope: "core",
      breaking: true,
      description: "drop legacy flag",
      body: "Longer text.",
      breakingText: "flag removed",
    });
    expect(p.footers.map((f) => f.token)).toContain("Refs");
  });
});

describe("remote URLs", () => {
  it("parses every form Git accepts", () => {
    expect(parseGitUrl("https://github.com/o/r.git")).toMatchObject({
      form: "https",
      host: "github.com",
      repoPath: "o/r",
      hasCredentials: false,
    });
    expect(parseGitUrl("git@github.com:o/r.git")).toMatchObject({ form: "scp", user: "git", host: "github.com", repoPath: "o/r" });
    expect(parseGitUrl("ssh://git@host.example:2222/srv/r.git")).toMatchObject({ form: "ssh", port: "2222", repoPath: "srv/r" });
    expect(parseGitUrl("git://host/r.git").form).toBe("git");
    expect(parseGitUrl("file:///srv/r.git").form).toBe("file");
    expect(parseGitUrl("/srv/r.git").form).toBe("local");
    expect(parseGitUrl("C:\\repos\\x").form).toBe("local");
    expect(parseGitUrl("not a url").error).toBeTruthy();
    expect(parseGitUrl("https://").error).toBeTruthy();
  });
  it("masks and strips credentials and converts forms", () => {
    expect(maskUrl("https://user:s3cr3t@github.com/o/r.git")).toBe("https://user:***@github.com/o/r.git");
    expect(maskUrl("https://ghp_abcdefghijklmnopqrstuvwxyz0123456789@github.com/o/r.git")).toBe("https://***@github.com/o/r.git");
    expect(stripCredentials("https://user:s3cr3t@github.com/o/r.git")).toBe("https://github.com/o/r.git");
    expect(stripCredentials("git@github.com:o/r.git")).toBe("git@github.com:o/r.git");
    expect(toHttps(parseGitUrl("git@github.com:o/r.git"))).toBe("https://github.com/o/r.git");
    expect(toSsh(parseGitUrl("https://github.com/o/r"))).toBe("git@github.com:o/r.git");
    expect(parseGitUrl("https://user:pw@h/r").hasCredentials).toBe(true);
    expect(parseGitUrl("ssh://git@h/r").hasCredentials).toBe(false);
  });
});

describe("shell quoting and tokenizer", () => {
  const nasty = [
    "plain",
    "with space",
    "it's",
    'say "hi"',
    "$(echo pwned)",
    "`id`",
    "a;b",
    "a&&b",
    "a|b",
    "*",
    "~/x",
    "--upload-pack=echo x",
    "",
    "ünï",
    "a\nb",
    "$HOME",
    "\\",
    "!hist",
    "{a,b}",
    "a=b",
    "#c",
  ];
  d("bash: round trip with the real shell", () => {
    it("keeps every argument intact", () => {
      for (const s of nasty) {
        const r = bash(process.cwd(), `printf '%s' ${quoteArg(s, "bash")}`);
        expect(r.out, JSON.stringify(s)).toBe(s);
      }
    });
  });
  it.skipIf(!HAS_PWSH)("PowerShell: round trip with the real shell", () => {
    for (const s of nasty.filter((x) => !x.includes("\n"))) {
      const r = spawnSync("pwsh", ["-NoProfile", "-Command", `[Console]::Out.Write(${quoteArg(s, "powershell")})`], { encoding: "utf8" });
      expect(r.stdout, JSON.stringify(s)).toBe(s);
    }
  });
  it("tokenizes what it quotes and rejects control characters", () => {
    for (const shell of ["bash", "powershell"] as const)
      for (const s of nasty)
        expect(tokenize(`x ${quoteArg(s, shell)} y`, shell).tokens, `${shell} ${JSON.stringify(s)}`).toEqual(["x", s, "y"]);
    expect(() => quoteArg("a\u0000b", "bash")).toThrow();
    expect(() => quoteArg("a\nb", "cmd")).toThrow();
    expect(() => quoteArg("a\rb", "bash")).toThrow();
  });
  it("parses commands and finds risks", () => {
    const p = parseCommand("git -C repo push --force origin main");
    expect(p).toMatchObject({ ok: true, sub: "push", globals: ["-C", "repo"] });
    expect(assess(p).map((f) => f.id)).toContain("push-force");
    expect(assess(parseCommand("git push --force-with-lease origin main")).map((f) => f.id)).toEqual(["push-lease"]);
    expect(assess(parseCommand("git reset --hard HEAD~3")).map((f) => f.id)).toContain("reset-hard");
    expect(assess(parseCommand("git clean -fdx")).map((f) => f.id)).toContain("clean");
    expect(assess(parseCommand("git clean -nfd")).map((f) => f.id)).not.toContain("clean");
    expect(assess(parseCommand("git branch -D old")).map((f) => f.id)).toContain("branch-D");
    expect(assess(parseCommand("git -c http.sslVerify=false clone https://h/r")).map((f) => f.id)).toContain("ssl-off");
    expect(assess(parseCommand("GIT_SSL_NO_VERIFY=1 git fetch")).map((f) => f.id)).toContain("ssl-off");
    expect(assess(parseCommand("git clone https://user:tok@h/r.git")).map((f) => f.id)).toContain("url-secret");
    expect(assess(parseCommand("git stash drop")).map((f) => f.id)).toContain("stash-drop");
    expect(assess(parseCommand("git push origin :old")).map((f) => f.id)).toContain("push-delete");
    expect(parseCommand("git commit -am 'x y'").flags.map((f) => f.name)).toEqual(["--all", "--message"]);
    expect(parseCommand("git commit -m 'x y'").flags[0].value).toBe("x y");
    expect(parseCommand("ls -l").ok).toBe(false);
    expect(parseCommand("git log && echo done").operators).toContain("&&");
    expect(parseCommand("git commit -m 'oops").error).toMatch(/quote/);
  });
});

describe("text readers", () => {
  it("handles hostile text", () => {
    expect(() => clean("a\0b")).toThrow();
    expect(clean("a\uD800b")).toBe("a\uFFFDb");
    expect(clean("ok \u{1F600}")).toBe("ok \u{1F600}");
    expect(() => allLines("   \n  ")).toThrow();
    expect(() => allLines("x".repeat(30000))).toThrow();
    expect(() => allLines("line\n".repeat(100_001))).toThrow();
    const t0 = Date.now();
    expect(allLines("a\n".repeat(90_000)).length).toBe(90_001);
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});

d("log, status and friends parse real git output", () => {
  it(`parses default, oneline and tab separated log of ${gitVersion()}`, () => {
    const repo = makeRepo();
    try {
      repo.write("a.txt", "one\ntwo\n");
      repo.write("src/b.ts", "x\n");
      const c1 = repo.commit("feat: first\n\nBody line.", "2026-01-10T09:00:00+02:00");
      repo.write("a.txt", "one\ntwo\nthree\n");
      repo.write("bin.dat", "\u0000\u0001\u0002");
      const c2 = repo.commit("fix: second", "2026-01-11T23:30:00-05:00", ["Grace Hopper", "grace@example.com"]);
      repo.git("switch", "-c", "feature");
      repo.write("c.txt", "c\n");
      const c3 = repo.commit("feat: on feature", "2026-01-12T10:00:00+00:00");
      repo.git("switch", "main");
      repo.write("d.txt", "d\n");
      repo.commit("chore: on main", "2026-01-13T10:00:00+00:00");
      repo.git("merge", "--no-ff", "-m", "Merge branch 'feature'", "feature");
      const hashes = repo.git("rev-list", "HEAD").trim().split("\n");
      const dflt = parseLog(repo.git("log", "--numstat").split("\n"));
      expect(dflt.format).toBe("default");
      expect(dflt.commits.map((c) => c.hash).sort()).toEqual([...hashes].sort());
      const merge = dflt.commits.find((c) => c.merge)!;
      expect(merge.parents).toHaveLength(2);
      expect(merge.subject).toBe("Merge branch 'feature'");
      const first = dflt.commits.find((c) => c.hash === c1)!;
      expect(first).toMatchObject({ subject: "feat: first", body: "Body line.", author: "Ada Lovelace", email: "ada@example.com" });
      expect(first.files.map((f) => f.path).sort()).toEqual(["a.txt", "src/b.ts"]);
      expect(first.added).toBe(3);
      const second = dflt.commits.find((c) => c.hash === c2)!;
      expect(second.author).toBe("Grace Hopper");
      expect(second.files.find((f) => f.path === "bin.dat")?.binary).toBe(true);
      expect(second.date).toMatchObject({ y: 2026, mo: 1, d: 11, h: 23, mi: 30, offset: -300 });
      expect(second.date!.ms).toBe(Date.UTC(2026, 0, 12, 4, 30, 0));
      const tsv = parseLog(repo.git("log", "--numstat", "--date=iso-strict", "--format=%H%x09%an%x09%ae%x09%aI%x09%s").split("\n"));
      expect(tsv.format).toBe("tsv");
      expect(tsv.commits.map((c) => c.hash).sort()).toEqual([...hashes].sort());
      expect(tsv.commits.find((c) => c.hash === c2)!.files).toHaveLength(2);
      expect(tsv.commits.find((c) => c.hash === c3)!.date!.ms).toBe(Date.UTC(2026, 0, 12, 10, 0, 0));
      const one = parseLog(repo.git("log", "--oneline", "--graph", "--decorate").split("\n"));
      expect(one.format).toBe("oneline");
      expect(one.commits).toHaveLength(hashes.length);
      expect(one.commits[0].refs.join()).toMatch(/HEAD -> main/);
      const stat = parseLog(repo.git("log", "--shortstat", "-3").split("\n"));
      expect(stat.commits.some((c) => c.fileCount > 0 && c.added > 0)).toBe(true);
      const sl = parseShortlog(repo.git("shortlog", "-sne", "HEAD").split("\n"));
      expect(sl.reduce((a, s) => a + s.count, 0)).toBe(hashes.length);
      expect(sl.find((s) => s.author === "Grace Hopper")).toMatchObject({ count: 1, email: "grace@example.com" });
      const plain = parseShortlog(repo.git("shortlog", "HEAD").split("\n"));
      expect(plain.find((s) => s.author === "Grace Hopper")!.subjects).toEqual(["fix: second"]);
      const bl = parseBlame(repo.git("blame", "--porcelain", "a.txt").split("\n"));
      expect(bl.map((b) => b.content)).toEqual(["one", "two", "three"]);
      expect(bl[2].author).toBe("Grace Hopper");
      const bl2 = parseBlame(repo.git("blame", "a.txt").split("\n"));
      expect(bl2.map((b) => b.content)).toEqual(["one", "two", "three"]);
      expect(bl2[2].author).toBe("Grace Hopper");
      const ds = parseDiffStat(repo.git("diff", "--stat", c1, c2).split("\n"));
      expect(ds.summary).toMatchObject({ files: 2, added: 1 });
      expect(ds.files.map((f) => f.path).sort()).toEqual(["a.txt", "bin.dat"]);
      const dn = parseDiffStat(repo.git("diff", "--numstat", c1, c2).split("\n"));
      expect(dn.files.find((f) => f.path === "bin.dat")?.binary).toBe(true);
      repo.write("a.txt", "changed\n");
      repo.write("new.txt", "n\n");
      repo.git("add", "src/b.ts");
      const st = parseStatus(repo.git("status", "-sb").split("\n"));
      expect(st).toMatchObject({ branch: "main", clean: false, untracked: 1, unstaged: 1 });
      const st2 = parseStatus(repo.git("status", "--porcelain=v1", "-b").split("\n"));
      expect(st2.entries.length).toBe(st.entries.length);
      const st3 = parseStatus(repo.git("status").split("\n"));
      expect(st3.branch).toBe("main");
      expect(st3.entries.map((e) => e.path).sort()).toEqual(st.entries.map((e) => e.path).sort());
      const bv = parseBranchVv(repo.git("branch", "-vv").split("\n"));
      expect(bv.map((b) => b.name).sort()).toEqual(["feature", "main"]);
      expect(bv.find((b) => b.current)!.name).toBe("main");
      repo.git("stash", "push", "--include-untracked", "-m", "my work");
      const sh = parseStashList(repo.git("stash", "list").split("\n"));
      expect(sh[0]).toMatchObject({ index: 0, kind: "On", branch: "main", message: "my work" });
      repo.write("a.txt", "wip\n");
      repo.git("stash", "push");
      expect(parseStashList(repo.git("stash", "list").split("\n"))[0]).toMatchObject({ kind: "WIP", branch: "main" });
      const co = parseCountObjects(repo.git("count-objects", "-v").split("\n"));
      expect(co.count).toBeGreaterThanOrEqual(0);
      expect(co["size-pack"]).toBeGreaterThanOrEqual(0);
      const coH = parseCountObjects(repo.git("count-objects", "-vH").split("\n"));
      expect(Math.abs(coH.size - co.size)).toBeLessThanOrEqual(1024);
    } finally {
      repo.cleanup();
    }
  });
  it("parses git dates", () => {
    expect(parseGitDate("Thu Jan 15 10:00:00 2026 +0200")).toMatchObject({ y: 2026, mo: 1, d: 15, h: 10, offset: 120, wday: 4 });
    expect(parseGitDate("2026-01-15 10:00:00 -0500")!.ms).toBe(Date.UTC(2026, 0, 15, 15, 0, 0));
    expect(parseGitDate("2026-01-15T10:00:00Z")!.ms).toBe(Date.UTC(2026, 0, 15, 10, 0, 0));
    expect(parseGitDate("1768471200 +0000")!.ms).toBe(1768471200000);
    expect(parseGitDate("2026-02-30T00:00:00Z")).toBeNull();
    expect(parseGitDate("garbage")).toBeNull();
  });
  it("survives garbage and huge input", () => {
    expect(parseLog(["hello", "world"]).format).toBe("none");
    expect(parseLog([]).commits).toEqual([]);
    const many = Array.from(
      { length: 50_000 },
      (_, i) => `${(i + 0x1000000).toString(16).padStart(40, "0")}\tA\ta@x\t2026-01-01T00:00:00Z\ts${i}`,
    );
    const t0 = Date.now();
    expect(parseLog(many).commits).toHaveLength(50_000);
    expect(Date.now() - t0).toBeLessThan(3000);
  });
});
