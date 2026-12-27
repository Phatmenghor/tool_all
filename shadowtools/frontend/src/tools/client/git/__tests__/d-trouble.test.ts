import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { RULES } from "../core/d-rules";
import { maskSecrets } from "../core/d-kit";
import { ERR, TROUBLE_DEFS, troubleshootingTools } from "../tools/troubleshooting";
import { hostile, run, samplesWork } from "./d-util";

describe("troubleshooting tools", () => {
  it("has 35 tools whose samples run deterministically", async () => {
    expect(Object.keys(troubleshootingTools)).toHaveLength(35);
    await samplesWork(troubleshootingTools);
  });
  it("every analyzer matches its own samples (no 'nothing recognised')", async () => {
    for (const d of TROUBLE_DEFS)
      for (const i of [0, 1] as const) {
        const t = await run(troubleshootingTools[d.slug], d.samples[i], {});
        expect(t, `${d.slug} sample ${i}`).toContain("Evidence that matched");
        expect(t).not.toContain("No known pattern of this tool matched");
      }
  });
  it("every rule is hit by at least one sample text", () => {
    const all = Object.values(ERR).join("\n");
    for (const r of RULES)
      expect(
        r.test.some((re) => all.split("\n").some((l) => re.test(l))),
        r.id,
      ).toBe(true);
  });
  it("safe fix comes first and SSL verification is only an explicit labelled last resort", async () => {
    const t = await run(troubleshootingTools["git-ssl-certificate-error-analyzer"], ERR["ssl-cert"], { host: "git.corp.example" });
    expect(t).toContain("http.sslCAInfo");
    const unsafe = t.indexOf("UNSAFE");
    expect(unsafe).toBeGreaterThan(t.indexOf("Safe fix"));
    expect(t.slice(0, unsafe)).not.toMatch(/sslVerify/);
    for (const [slug, tool] of Object.entries(troubleshootingTools)) {
      if (slug === "git-ssl-certificate-error-analyzer" || slug === "git-self-signed-certificate-error-analyzer") continue;
      const out = await run(tool, tool.input ? ERR["ssl-cert"] : "", {});
      expect(out, slug).not.toMatch(/GIT_SSL_NO_VERIFY/);
    }
  });
  it("masks credentials echoed from the pasted text", async () => {
    const t = await run(
      troubleshootingTools["git-error-analyzer"],
      "fatal: unable to access 'https://bob:ghp_abcdefghijklmnop1234567890@github.com/a/b.git/': The requested URL returned error: 403",
    );
    expect(t).not.toContain("ghp_abcdefghijklmnop1234567890");
    expect(t).not.toContain("bob:");
    expect(maskSecrets("password=hunter2hunter2")).not.toContain("hunter2");
  });
  it("the general analyzer says so honestly when nothing matches", async () => {
    const t = await run(troubleshootingTools["git-error-analyzer"], "everything is fine");
    expect(t).toContain("Nothing recognised");
  });
  it("diagnostic scripts pass bash -n and only read", async () => {
    for (const problem of ["general", "network", "auth", "ssl", "performance", "corruption", "windows"]) {
      const s = await run(troubleshootingTools["git-diagnostic-script-generator"], "", { shell: "bash", problem });
      const r = spawnSync("bash", ["-n"], { input: s });
      expect(r.status, `${problem}: ${r.stderr}`).toBe(0);
      expect(s).not.toMatch(/\bgit (push|commit|reset|clean|gc|config --global|config [a-z.]+ [^-])/);
    }
    await expect(run(troubleshootingTools["git-diagnostic-script-generator"], "", { host: "a;rm -rf /" })).rejects.toThrow();
  });
  it("hostile inputs stay within the error contract", async () => {
    await hostile(troubleshootingTools);
  }, 120_000);
});
