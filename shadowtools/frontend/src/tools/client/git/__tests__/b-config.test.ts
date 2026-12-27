/* Engine tests for the git config parser: compared with `git config --list` on the same file. */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { listLines, maskValue, parseConfig, serializeConfig, setKey, splitKey, unsetKey } from "../core/b-config";
import { RealGit, gitAvailable } from "./b-oracle";

const SAMPLES = [
  `[core]\n\tautocrlf = input\n\teditor = "code --wait"\n\tbare\n[user]\n\tname = Sok Dara\n\temail = dara@example.com\n`,
  `# comment\n; other\n[alias]\n\tlg = log --oneline --graph # trailing comment\n\tst = status -sb\n\tq = "!f() { echo \\"hi\\"; }; f"\n`,
  `[remote "origin"]\n\turl = git@github.com:org/repo.git\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n[branch "feature/x"]\n\tremote = origin\n\tmerge = refs/heads/feature/x\n`,
  `[Core]\n\tIgnoreCase = TRUE\n[url "ssh://git@host/"]\n\tinsteadOf = https://host/\n[includeIf "gitdir:~/work/"]\n\tpath = ~/.gitconfig-work\n`,
  `[core]\n\tquote = "a;b#c"\n\tmulti = one \\\n\ttwo\n\ttabs = "x\\ty"\n\tspaces = "  keep  "\n`,
  `[section.old]\n\tkey = v\n[section "Mixed Case"]\n\tKey = v2\n\tkey = v3\n`,
];

describe.skipIf(!gitAvailable)("config parser vs git config --list", () => {
  const repos: RealGit[] = [];
  afterAll(() => repos.forEach((r) => r.destroy()));
  SAMPLES.forEach((text, i) => {
    it(`sample ${i + 1}`, () => {
      const g = new RealGit();
      repos.push(g);
      writeFileSync(join(g.dir, "test.cfg"), text);
      const real = g.runWithInput(["config", "-f", "test.cfg", "--list"], "").split("\n").filter(Boolean);
      expect(listLines(parseConfig(text).entries)).toEqual(real);
      // the canonical form must mean the same thing
      const canon = serializeConfig(parseConfig(text).entries);
      writeFileSync(join(g.dir, "canon.cfg"), canon);
      const again = g.runWithInput(["config", "-f", "canon.cfg", "--list"], "").split("\n").filter(Boolean);
      expect(again).toEqual(real);
    });
  });
});

describe("config helpers", () => {
  it("splits keys like git", () => {
    expect(splitKey("user.name")).toEqual({ section: "user", sub: null, key: "name" });
    expect(splitKey("Remote.Origin.URL")).toEqual({ section: "remote", sub: "Origin", key: "url" });
    expect(splitKey("a.b.c.d")).toEqual({ section: "a", sub: "b.c", key: "d" });
    expect(splitKey("nodot")).toBeNull();
    expect(splitKey("a..b")).toEqual({ section: "a", sub: "", key: "b" });
  });
  it("sets and unsets", () => {
    let e = parseConfig("[user]\n\tname = A\n").entries;
    e = setKey(e, "user.email", "a@b.c");
    e = setKey(e, "user.name", "B");
    expect(serializeConfig(e)).toBe("[user]\n\tname = B\n\temail = a@b.c\n");
    expect(serializeConfig(unsetKey(e, "user.name"))).toBe("[user]\n\temail = a@b.c\n");
  });
  it("masks credentials", () => {
    expect(maskValue("remote.origin.url", "https://u:secret@host/x.git")).toBe("https://u:***@host/x.git");
    expect(maskValue("github.token", "abc")).toBe("***");
  });
  it("reports syntax problems and survives hostile input", () => {
    expect(parseConfig("name = x\n[core\n[a]\nb c\n").problems.length).toBeGreaterThan(2);
    expect(() => parseConfig('[a]\nb = "\\q"\nc = "unterminated\n')).not.toThrow();
    const t = Date.now();
    parseConfig(`[a]\n${"k = v \\\n".repeat(5000)}end\n`);
    parseConfig(`[a]\n${"x".repeat(500000)}\n`);
    expect(Date.now() - t).toBeLessThan(3000);
    expect(() => parseConfig("a".repeat(2_000_000))).toThrow();
  });
});
