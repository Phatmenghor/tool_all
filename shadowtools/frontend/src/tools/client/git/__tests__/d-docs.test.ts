import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { LICENSES } from "../core/d-licenses";
import { docsTools } from "../tools/docs";
import { hostile, run, samplesWork } from "./d-util";

describe("documentation tools", () => {
  it("has 20 tools whose samples run deterministically", async () => {
    expect(Object.keys(docsTools)).toHaveLength(20);
    await samplesWork(docsTools);
  });
  it("license texts: MIT contains its grant; long licenses point to the official text", async () => {
    const mit = await run(docsTools["license-file-generator"], "", { license: "MIT", holder: "Ada", year: "2026" });
    expect(mit).toContain("Copyright (c) 2026 Ada");
    expect(mit).toContain("Permission is hereby granted, free of charge");
    for (const k of Object.keys(LICENSES))
      expect((await run(docsTools["license-file-generator"], "", { license: k })).length).toBeGreaterThan(300);
    const gpl = await run(docsTools["license-file-generator"], "", { license: "GPL-3.0-or-later" });
    expect(gpl).toContain("SPDX-License-Identifier: GPL-3.0-or-later");
    expect(gpl).toContain("NOT reproduced");
    await expect(run(docsTools["license-file-generator"], "", { year: "20x6" })).rejects.toThrow();
  });
  it("changelog validates its inputs and groups categories", async () => {
    const t = await run(docsTools["changelog-md-generator"], "", { changes: "added: A\nfixed: B\nadded: C" });
    expect(t.indexOf("### Added")).toBeLessThan(t.indexOf("### Fixed"));
    await expect(run(docsTools["changelog-md-generator"], "", { version: "one" })).rejects.toThrow();
    await expect(run(docsTools["changelog-md-generator"], "", { changes: "oops: x" })).rejects.toThrow();
    await expect(run(docsTools["changelog-md-generator"], "", { date: "2026-13-45" })).rejects.toThrow();
  });
  it("security and conduct require a real contact and sensible numbers", async () => {
    await expect(run(docsTools["security-md-generator"], "", { contact: "call me" })).rejects.toThrow();
    await expect(run(docsTools["security-md-generator"], "", { ackDays: "0" })).rejects.toThrow();
    await expect(run(docsTools["code-of-conduct-md-generator"], "", { contact: "http://x.y" })).rejects.toThrow();
  });
  it("markdown-special characters in names are escaped, and the preview finds problems", async () => {
    const t = await run(docsTools["readme-generator"], "", { name: "a*b_c<x>", tagline: "x" });
    expect(t).toContain("# a\\*b\\_c\\<x\\>");
    const p = await run(docsTools["readme-markdown-preview"], "# A\n```\ncode\n[x]()\n![](a.png)\n");
    expect(p).toMatch(/not closed/);
    expect(p).toMatch(/empty target/);
    expect(p).toMatch(/alt text/);
  });
  it("the commit hook example in the convention guide is valid bash and enforces the pattern", async () => {
    const t = await run(docsTools["git-commit-convention-guide-generator"], "", {});
    const hook = /```bash\n([\s\S]*?)```/.exec(t)![1];
    expect(spawnSync("bash", ["-n"], { input: hook }).status).toBe(0);
    const good = spawnSync("bash", [
      "-c",
      `f=$(mktemp); echo 'feat(api): add x' > $f; ${hook.replace("#!/usr/bin/env bash", "")}`
        .replace('"$1"', '"$f"')
        .replace(/"\$1"/g, '"$f"'),
    ]);
    expect(good.status).toBe(0);
    const bad = spawnSync("bash", [
      "-c",
      `f=$(mktemp); echo 'added stuff' > $f; ${hook.replace("#!/usr/bin/env bash", "").replace(/"\$1"/g, '"$f"')}`,
    ]);
    expect(bad.status).toBe(1);
  });
  it("branch naming regex accepts the shown example", async () => {
    const t = await run(docsTools["git-branch-naming-guide-generator"], "", {});
    const re = /grep -Eq '([^']+)'/.exec(t)![1];
    const ex = /- `([^`]+add-login-form)`/.exec(t)![1];
    expect(spawnSync("bash", ["-c", `echo '${ex}' | grep -Eq '${re}'`]).status).toBe(0);
    expect(spawnSync("bash", ["-c", `echo 'Bad Name' | grep -Eq '${re}'`]).status).toBe(1);
  });
  it("onboarding refuses credentials in the clone URL", async () => {
    await expect(
      run(docsTools["git-repository-onboarding-guide-generator"], "", { repo: "https://user:tok@github.com/a/b.git" }),
    ).rejects.toThrow();
  });
  it("hostile text input stays within the error contract", async () => {
    await hostile(docsTools);
  });
});
