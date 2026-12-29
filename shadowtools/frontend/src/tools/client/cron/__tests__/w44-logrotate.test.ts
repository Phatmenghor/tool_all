import { expect, it } from "vitest";
import { runSample } from "@/tools/docs/cron/samples";
import { CRON_TOOLS } from "..";

it("uses the chosen logrotate file for display, debug, scheduling and installation", async () => {
  const tool = CRON_TOOLS["scheduled-log-rotation-generator"];
  const output = await runSample(tool, { ...tool.samples[0], jobName: "billing" });
  expect(output).toContain("File: `/etc/logrotate.d/billing`");
  expect(output).toContain("logrotate --debug /etc/logrotate.d/billing");
  expect(output).toContain("--state /var/lib/logrotate/billing.status /etc/logrotate.d/billing --debug");
  expect(output).toContain("Save the configuration as /etc/logrotate.d/billing");
  expect(output).not.toMatch(/<job(Name)?>/);
});
