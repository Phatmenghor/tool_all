/* Agent C: installation tools use the official repositories, verify keys and never pipe downloads into a shell. */
import { describe, expect, it } from "vitest";
import { installTools } from "../tools/install";
import { run } from "./a-util";

const t = async (slug: string, o: Record<string, unknown> = {}, input = "") => (await run(installTools[slug], input, o)).text;

describe("installation tools", () => {
  it("has 25 tools", () => expect(Object.keys(installTools)).toHaveLength(25));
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
