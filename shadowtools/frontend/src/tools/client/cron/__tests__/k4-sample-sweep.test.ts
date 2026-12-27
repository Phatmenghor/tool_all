import { expect, it } from "vitest";
import { CRON_TOOLS } from "..";
import { COLOR_TOOLS } from "../../color";
import { JWT_TOOLS } from "../../jwt";
import { runSample as cronSample } from "@/tools/docs/cron/samples";
import { runSample as jwtSample } from "@/tools/docs/jwt/example-output";


for (const slug of Object.keys(CRON_TOOLS)) {
  it(`smoke|${slug}`, async () => {
    const tool = CRON_TOOLS[slug];
    expect(await cronSample(tool, tool.samples[0])).toBeTruthy();
  });
}
for (const slug of Object.keys(COLOR_TOOLS)) {
  it(`smoke|${slug}`, async () => {
    const tool = COLOR_TOOLS[slug];
    expect(await tool.run({ options: tool.examples[0], text: "", files: [] })).toBeTruthy();
  });
}
for (const slug of Object.keys(JWT_TOOLS)) {
  const tool = JWT_TOOLS[slug];
  if (["security", "testing"].includes(tool.family) || slug.includes("simulator")) continue;
  it(`smoke|${slug}`, async () => {
    expect(await jwtSample(tool, tool.samples[0])).toBeTruthy();
  });
}
