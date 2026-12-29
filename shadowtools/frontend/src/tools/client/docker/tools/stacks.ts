/* Docker Tools: the 54 Compose stack generators. Most are data-driven from stacks-data.ts and core/stacks.ts; Ollama + Qwen, Harbor, microservices and the custom stack have their own logic. */

import { mk, type DockerTool } from "../core/kit";
import { pick } from "../core/c-kit";
import { out } from "../core/spec";
import { buildStack, stackCompose } from "../core/stacks";
import { STACKS, type StackDef } from "./stacks-data";
import { stackSpecial } from "./stacks-special";

import { LIM, SAMPLE_B, readStack, refsFor, stackOptions } from "./stacks-base";

function fromDef(d: StackDef): [string, DockerTool] {
  const parts = d.parts;
  const kinds = parts.map((p) => (p === "generic" ? "application" : p)).join(", ");
  return [
    d.slug,
    mk({
      kh: `កម្មវិធីបង្កើត Stack ${d.label} សម្រាប់ Docker Compose`,
      ov: [
        `Generates a Docker Compose file for ${d.label} (${kinds}) with pinned image tags, named volumes, healthchecks with service_healthy dependencies, ports on 127.0.0.1 by default, passwords as required variables or secrets files, and a .env.example block.`,
        `បង្កើតឯកសារ Docker Compose សម្រាប់ ${d.label} (${kinds}) ជាមួយ tag រូបភាពដែលខ្ទាស់ volume មានឈ្មោះ healthcheck ជាមួយ dependency service_healthy ច្រកលើ 127.0.0.1 ជាលំនាំដើម ពាក្យសម្ងាត់ជាអថេរដែលត្រូវការ ឬឯកសារ secrets និងប្លុក .env.example។`,
      ],
      use: [
        `Use it to start a ${d.label} environment for development or as a base to harden for production.`,
        `ប្រើដើម្បីចាប់ផ្តើមបរិស្ថាន ${d.label} សម្រាប់ការអភិវឌ្ឍ ឬជាមូលដ្ឋានដើម្បីពង្រឹងសម្រាប់ផលិតកម្ម។`,
      ],
      lim: LIM,
      input: false,
      opts: [...stackOptions],
      s: [{ project: "demo" }, SAMPLE_B],
      rel: [
        "docker-compose-generator",
        "docker-compose-validator",
        "docker-compose-production-configuration-generator",
        "docker-compose-analyzer",
      ],
      refs: refsFor(parts),
      run: (o) => {
        const so = readStack(o);
        const b = buildStack(parts, so);
        const text = stackCompose(pick([`${d.label} stack`, `Stack សម្រាប់ ${d.label}`]), b, so);
        return out(text, "compose.yaml", { services: Object.keys(b.services).length });
      },
    }),
  ];
}

export const stackTools: Record<string, DockerTool> = {
  ...Object.fromEntries(STACKS.map(fromDef)),
  ...stackSpecial,
};
