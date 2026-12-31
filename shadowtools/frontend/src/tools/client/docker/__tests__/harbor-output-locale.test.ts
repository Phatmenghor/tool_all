import { afterEach, expect, it, vi } from "vitest";
import { registryMorePart1 } from "../tools/registry-more-p1";
import { stackSpecial } from "../tools/stacks-special";
import { run, yv } from "./a-util";

afterEach(() => vi.unstubAllGlobals());

it.each([registryMorePart1["harbor-configuration-generator"], stackSpecial["harbor-stack-generator"]])(
  "translates Harbor password guidance in $slug",
  async (tool) => {
    const options = { hostname: "registry.example.com", https: true };
    const english = (await run(tool, "", options)).text;
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    const khmer = (await run(tool, "", options)).text;

    expect(english).toContain("CHANGE BOTH PASSWORDS BEFORE RUNNING THE INSTALLER");
    expect(khmer).toContain("ប្តូរពាក្យសម្ងាត់ទាំងពីរមុនដំណើរការកម្មវិធីដំឡើង");
    expect(yv(khmer)).toEqual(yv(english));
    expect(yv(khmer)).toMatchObject({
      hostname: "registry.example.com",
      harbor_admin_password: "CHANGE_ME_ADMIN_PASSWORD",
      database: { password: "CHANGE_ME_DATABASE_PASSWORD" },
    });
  },
);

it("translates Harbor Project guidance and keeps the JSON and HTTPS command intact", async () => {
  const tool = registryMorePart1["harbor-project-configuration-generator"];
  const options = { harbor: "registry.example.com", project: "team-a", quotaGb: 50 };
  const english = (await run(tool, "", options)).text;
  vi.stubGlobal("document", { documentElement: { lang: "km" } });
  const khmer = (await run(tool, "", options)).text;
  const [payload, guidance] = khmer.split("\n\n");

  expect(JSON.parse(payload)).toMatchObject({ project_name: "team-a", storage_limit: 53_687_091_200 });
  expect(guidance).toContain("រក្សាទុក JSON ខាងលើជា project.json");
  expect(guidance.split("\n").at(-1)).toBe(english.split("\n").at(-1));
  expect(guidance).toContain("https://registry.example.com/api/v2.0/projects");
});
