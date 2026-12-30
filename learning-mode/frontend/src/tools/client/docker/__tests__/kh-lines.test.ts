import { afterEach, describe, expect, it, vi } from "vitest";
import { DOCKER_TOOLS } from "../index";
import { toEngine } from "../core/spec";
import { khComments } from "../core/kh-lines";
import { TextOut } from "../../shared/report";

const KH = /[\u1780-\u17ff]/;
const run = async (slug: string, i: number): Promise<string> => {
  const t = DOCKER_TOOLS[slug];
  const s = t.samples[i] as Record<string, unknown>;
  const { input, ...rest } = s;
  const r = await toEngine(t)({
    text: input === undefined ? "" : String(input),
    options: { ...rest, input: input === undefined ? "" : String(input) },
  });
  return r instanceof TextOut ? r.text : JSON.stringify(r);
};

describe("Khmer explanatory lines of generated Docker output", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("translates shared script comments, checklist items and validator messages in km", async () => {
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    const cis = await run("docker-cis-benchmark-checklist", 0);
    expect(cis).toContain("- [ ] រក្សា");
    expect(cis).not.toContain("Keep the host OS and kernel patched");
    expect(cis).not.toContain("Compare with the official CIS");
    const env = await run("docker-env-file-validator", 0);
    expect(env).toContain("មានតម្លៃដែលមើលទៅដូចសម្ងាត់ពិត");
    expect(env).not.toContain("holds a real-looking secret");
    const daemon = await run("docker-daemon-json-validator", 0);
    expect(daemon).not.toContain("a TCP API socket without TLS");
    const swarm = await run("docker-swarm-stack-validator", 0);
    expect(swarm).not.toContain("is ignored: use deploy.restart_policy");
    expect(swarm).toContain("restart ត្រូវបានមិនអើពើ");
    const win = await run("docker-windows-setup-guide-generator", 0);
    expect(win).not.toContain("Restart Windows");
  });

  it("keeps commands, flags and image names while translating comment lines", () => {
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    const out = khComments(
      "# For: Linux, macOS. Generated text: review it before you run it.\n# 3. Check the result: docker system df\ndocker run -d --name web nginx:1.27",
    );
    expect(out).toContain("សម្រាប់៖ Linux, macOS។");
    expect(out).toContain("# 3. ពិនិត្យលទ្ធផល៖ docker system df");
    expect(out.split("\n")[2]).toBe("docker run -d --name web nginx:1.27");
    expect(out).not.toMatch(/Generated text|Check the result/);
  });

  it("translates Compose stack notes", async () => {
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    const t = await run("elasticsearch-stack-generator", 0);
    expect(t).toContain("# ចំណាំ: Elasticsearch ត្រូវការ vm.max_map_count=262144");
    expect(t).not.toContain("needs vm.max_map_count=262144 on the Docker host (sysctl");
    expect(KH.test(t)).toBe(true);
    vi.stubGlobal("document", { documentElement: { lang: "en" } });
    expect(await run("elasticsearch-stack-generator", 0)).toContain("# note: Elasticsearch needs vm.max_map_count=262144");
  });

  it("leaves English output unchanged", async () => {
    vi.stubGlobal("document", { documentElement: { lang: "en" } });
    const cis = await run("docker-cis-benchmark-checklist", 0);
    expect(cis).toContain("- [ ] Keep the host OS and kernel patched");
    expect(cis).toContain("Compare with the official CIS Docker Benchmark");
    const env = await run("docker-env-file-validator", 0);
    expect(env).toContain("holds a real-looking secret");
  });
});

it("translates headings and named comment lines, keeping commands and logs", () => {
  const out = khComments(
    "## Host configuration\n# Create network db-net\n#   (then start Docker Desktop or your distribution again)\ndocker network create db-net\nERROR db down",
  );
  expect(out.split("\n")).toEqual([
    "## ការកំណត់ម៉ាស៊ីនមេ",
    "# បង្កើតបណ្ដាញ db-net",
    "#   (រួចចាប់ផ្តើម Docker Desktop ឬ distribution របស់អ្នកម្ដងទៀត)",
    "docker network create db-net",
    "ERROR db down",
  ]);
});
