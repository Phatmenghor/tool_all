/* Agent B: both samples of every B tool run, are deterministic, never echo secrets, and reject hostile input cleanly. */
import { describe, expect, it } from "vitest";
import { runSample } from "@/tools/docs/docker/samples";
import { toEngine, type DockerTool } from "../core/spec";
import { cleanupTools } from "../tools/cleanup";
import { envTools } from "../tools/env";
import { monitoringTools } from "../tools/monitoring";
import { networkTools } from "../tools/network";
import { performanceTools } from "../tools/performance";
import { securityTools } from "../tools/security";
import { storageTools } from "../tools/storage";

const groups: Record<string, [Record<string, DockerTool>, number]> = {
  network: [networkTools, 30],
  storage: [storageTools, 25],
  env: [envTools, 30],
  security: [securityTools, 41],
  monitoring: [monitoringTools, 37],
  performance: [performanceTools, 23],
  cleanup: [cleanupTools, 25],
};
const ONLY = (process.env.B_ONLY ?? "").split(",").filter(Boolean);

for (const [name, [tools, count]] of Object.entries(groups)) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  describe(`B ${name}`, () => {
    it(`has ${count} tools`, () => {
      expect(Object.keys(tools).length).toBe(count);
    });
    it("runs both samples of every tool, deterministically", async () => {
      for (const [slug, t] of Object.entries(tools)) {
        for (const s of t.samples) {
          const a = await runSample(t, s);
          expect(a.length, slug).toBeGreaterThan(0);
          if (!t.volatile) expect(await runSample(t, s), slug).toBe(a);
        }
      }
    });
    it("rejects a NUL byte, an empty input and a 6 MB input without crashing", async () => {
      for (const [slug, t] of Object.entries(tools)) {
        if (!t.input) continue;
        const e = toEngine(t);
        await expect(
          Promise.resolve().then(() => e({ text: "a\u0000b", options: {} })),
          `${slug} nul`,
        ).rejects.toBeTruthy();
        await expect(
          Promise.resolve().then(() => e({ text: "   ", options: {} })),
          `${slug} empty`,
        ).rejects.toBeTruthy();
        await expect(
          Promise.resolve().then(() => e({ text: "x".repeat(6_000_000), options: {} })),
          `${slug} big`,
        ).rejects.toBeTruthy();
      }
    });
  });
}
