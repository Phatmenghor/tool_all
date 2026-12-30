/* Shared helpers of the F00x cron known-answer tests. */
import { spawnSync } from "node:child_process";
import { describe } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

export const T = async (slug: string, o: Record<string, unknown> = {}) => {
  const r = await run("cron-tools", slug, o);
  return typeof r === "string" ? r : JSON.stringify(r);
};
export const code = (md: string, lang: string) => new RegExp("```" + lang + "\\n([\\s\\S]*?)\\n```").exec(md)![1];
export const rows = (md: string) => md.split("\n").filter((l) => l.startsWith("| "));

const IMAGE = "tool_all-backend:latest";
const hasBox = spawnSync("docker", ["image", "inspect", IMAGE]).status === 0;
/** Runs a bash program inside the container. `files` are written first; executable ones land in the PATH. */
export function box(program: string, files: Record<string, string> = {}): { out: string; status: number | null } {
  const setup = Object.entries(files)
    .map(([p, c]) => `mkdir -p "$(dirname ${p})"; echo ${Buffer.from(c).toString("base64")} | base64 -d > ${p}; chmod 755 ${p}`)
    .join("\n");
  const r = spawnSync("docker", ["run", "--rm", "-i", "--network", "none", "--user", "0", "--entrypoint", "bash", IMAGE, "-s"], {
    input: `${setup}\nexec 2>&1\n${program}\n`,
    encoding: "utf8",
    timeout: 90000,
  });
  return { out: r.stdout + r.stderr, status: r.status };
}
export const stub = (body: string) => `#!/bin/bash\n${body}\n`;
export const boxed = (slug: string, oracle: string, fn: () => Promise<void>) =>
  describe.skipIf(!hasBox)(slug, () => kat("cron-tools", slug, oracle, fn, 120000));
export const log = (hm: string, pid: number, word: string, cmd: string) => `Jan 15 ${hm} web1 CRON[${pid}]: (root) ${word} (${cmd})`;
