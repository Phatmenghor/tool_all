/* Docker Tools: application Dockerfile generators. Each tool is an AppDef rendered by core/c-apps.ts: multi-stage where it pays off, non-root, fixed base versions. Output only: no image is built here. */
import { commonOptions, render, type AppDef } from "../core/c-apps";
import { lim, tool, type DockerTool } from "../core/c-kit";
import { out } from "../core/spec";
import { JVM_APPS } from "./apps-jvm";
import { NODE_APPS } from "./apps-node";
import { OTHER_APPS } from "./apps-other";

const BASE: [string, string] = [
  "Base images are pinned to a version tag, not to a digest: pin the digest (image@sha256:...) in production and let a tool such as Renovate update it. The Dockerfile was not built here: run docker build and a scanner yourself, and check that the paths and commands match your project.",
  "base image ត្រូវបានចាក់សោទៅ tag កំណែ មិនមែន digest ទេ៖ ចាក់សោ digest (image@sha256:...) ក្នុង production ហើយឱ្យឧបករណ៍ដូចជា Renovate ធ្វើបច្ចុប្បន្នភាពវា។ Dockerfile មិនត្រូវបាន build នៅទីនេះទេ៖ ដំណើរការ docker build និងឧបករណ៍ស្កេនដោយខ្លួនឯង ហើយពិនិត្យថាផ្លូវ និងពាក្យបញ្ជាត្រូវនឹងគម្រោងរបស់អ្នក។",
];
const JAVA_NOTE: [string, string] = [
  "A jar glob must match exactly one file: Spring Boot 2.5+ with Gradle also writes a -plain.jar, so name the jar or disable the plain jar.",
  "glob jar ត្រូវផ្គូផ្គងឯកសារតែមួយ៖ Spring Boot 2.5+ ជាមួយ Gradle ក៏សរសេរ -plain.jar ដូច្នេះដាក់ឈ្មោះ jar ឬបិទ plain jar។",
];

function make(d: AppDef): DockerTool {
  const java = /java|spring|gradle|kotlin|micronaut|maven/.test(d.slug);
  const extra = [d.note, java ? JAVA_NOTE : null].filter(Boolean) as [string, string][];
  return tool({
    kh: d.kh,
    ov: [`Generates a Dockerfile for ${d.what[0]}.`, `បង្កើត Dockerfile សម្រាប់ ${d.what[1]}។`],
    use: [
      `Use it as the starting Dockerfile of a ${d.label} project; adjust paths and commands to your layout.`,
      `ប្រើវាជា Dockerfile ចាប់ផ្តើមនៃគម្រោង ${d.khLabel}៖ កែតម្រូវផ្លូវ និងពាក្យបញ្ជាតាមប្លង់របស់អ្នក។`,
    ],
    limit: lim(`${BASE[0]}${extra.map((n) => ` ${n[0]}`).join("")}`, `${BASE[1]}${extra.map((n) => ` ${n[1]}`).join("")}`, "generated"),
    options: commonOptions(d),
    samples: d.samples,
    related: ["dockerfile-generator", "docker-multi-stage-build-reference", ...d.related],
    refs: ["dockerfile-reference", "dockerfile-best-practices", "multi-stage", "build-cache"],
    run: (o) => out(render(d, o), "Dockerfile", {}, "text/plain"),
  });
}

export const APP_DEFS: AppDef[] = [...JVM_APPS, ...NODE_APPS, ...OTHER_APPS];
export const appDockerfileTools: Record<string, DockerTool> = Object.fromEntries(APP_DEFS.map((d) => [d.slug, make(d)]));
