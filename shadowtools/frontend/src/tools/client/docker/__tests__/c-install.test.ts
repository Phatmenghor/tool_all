/* Agent C: installation tools use the official repositories, verify keys and never pipe downloads into a shell. */
import { describe, expect, it, vi } from "vitest";
import { installTools } from "../tools/install";
import { run } from "./a-util";

const t = async (slug: string, o: Record<string, unknown> = {}, input = "") => (await run(installTools[slug], input, o)).text;

describe("installation tools", () => {
  it("has 25 tools", () => expect(Object.keys(installTools)).toHaveLength(25));
  it("localizes the macOS guide for both installer samples", async () => {
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    try {
      const slug = "docker-macos-setup-guide-generator";
      const homebrew = await t(slug);
      expect(homebrew).toContain("## 1. ដំឡើង");
      expect(homebrew).toContain("brew install --cask docker");
      expect(homebrew).toContain("## 3. ផ្ទៀងផ្ទាត់");
      expect(homebrew).toContain("docker run --rm --platform linux/amd64 alpine uname -m");
      const dmg = await t(slug, { chip: "intel", installer: "dmg" });
      expect(dmg).toContain("ទាញយកឯកសារ .dmg សម្រាប់ Intel");
      expect(dmg).toContain("## 2. ផ្ទៀងផ្ទាត់");
      expect(dmg).not.toContain("--install-rosetta");
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("never pipes a download into a shell or disables verification", async () => {
    for (const [slug, tool] of Object.entries(installTools)) {
      for (const s of tool.samples) {
        const { input = "", ...rest } = s as { input?: string };
        const out = (await run(tool, input, rest)).text;
        expect(out, slug).not.toMatch(/\|\s*(sudo\s+)?(ba)?sh\b/);
        expect(out, slug).not.toMatch(/--no-gpg-check|gpgcheck=0|--allow-unauthenticated|trusted=yes|--nogpgcheck/);
      }
    }
  });
  it("apt and dnf families use the official repository for their distribution", async () => {
    const ub = await t("docker-ubuntu-setup-generator");
    expect(ub).toContain("download.docker.com/linux/ubuntu");
    expect(ub).toContain("docker-ce");
    expect(ub).toContain("docker-compose-plugin");
    const rocky = await t("docker-rocky-linux-setup-generator");
    expect(rocky).toContain("download.docker.com/linux/centos");
    expect(rocky).toMatch(/dnf/);
    const fedora = await t("docker-fedora-setup-generator");
    expect(fedora).toContain("download.docker.com/linux/fedora");
  });
  it("rejects hostile versions and hosts", async () => {
    await expect(t("docker-compose-installation-command-generator", { method: "binary", version: "1.0; id" })).rejects.toThrow();
    await expect(t("docker-proxy-setup-generator", { httpProxy: "http://p;id" })).rejects.toThrow();
  });
});
