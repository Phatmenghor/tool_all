/* Docker Tools: Dockerfile generators and the editor. Every output is a complete, valid Dockerfile (or instruction) that the shared parser re-reads in the tests. (part 1 of 3) */
import { requireText } from "../core/docker-common";
import { parseDockerfile } from "../core/dockerfile";
import { DEFAULT_PORT, genDockerfile, LANGS, type Lang } from "../core/dockerfile-gen";
import { bo, limit, nu, se, tx } from "../core/kit";

export const REFS = ["dockerfile-reference", "dockerfile-best-practices"];
export const GEN_LIMIT = limit(
  "Templates follow common project layouts (a package.json, requirements.txt, pom.xml, go.mod and so on). Adjust paths, build commands and the start command to your project; the file is generated, never built or run here.",
  "ពុម្ពអនុវត្តតាមប្លង់គម្រោងទូទៅ (package.json requirements.txt pom.xml go.mod ជាដើម)។ សូមកែផ្លូវ ពាក្យបញ្ជា build និងពាក្យបញ្ជាចាប់ផ្តើមតាមគម្រោងរបស់អ្នក។ ឯកសារត្រូវបានបង្កើត មិនត្រូវបាន build ឬដំណើរការទីនេះទេ។",
  ["generated"],
);
export const langOpt = se("language", LANGS, "node", "Language or runtime of the application.", "ភាសា ឬ runtime នៃកម្មវិធី។");
export const verOpt = tx(
  "version",
  "",
  "Language version for the base image tag (empty: a current default such as node 22, python 3.12, java 21).",
  "កំណែភាសាសម្រាប់ tag រូបភាពមូលដ្ឋាន (ទទេ៖ លំនាំដើមបច្ចុប្បន្នដូចជា node 22 python 3.12 java 21)។",
);
export const portOpt = nu(
  "port",
  0,
  0,
  65535,
  "Port the application listens on (0: the language default).",
  "ច្រកដែលកម្មវិធីស្តាប់ (0៖ លំនាំដើមនៃភាសា)។",
);
export const startOpt = tx("start", "", "Start command (empty: the language default).", "ពាក្យបញ្ជាចាប់ផ្តើម (ទទេ៖ លំនាំដើមនៃភាសា)។");
export const ms = (def: boolean) =>
  bo(
    "multistage",
    def,
    "Use a multi-stage build: compile in a build stage, run in a smaller final stage.",
    "ប្រើ multi-stage build៖ compile ក្នុងដំណាក់កាល build ហើយរត់ក្នុងដំណាក់កាលចុងក្រោយតូចជាង។",
  );
export const nr = bo(
  "nonRoot",
  true,
  "Create and switch to an unprivileged user (USER app, uid 10001).",
  "បង្កើត និងប្តូរទៅអ្នកប្រើគ្មានឯកសិទ្ធិ (USER app uid 10001)។",
);
export const hcO = bo(
  "healthcheck",
  true,
  "Add a HEALTHCHECK where the image has a tool for it.",
  "បន្ថែម HEALTHCHECK កន្លែងដែលរូបភាពមានឧបករណ៍សម្រាប់វា។",
);
export const parse = (t: string) => parseDockerfile(requireText(t, "Dockerfile"));
export const gen = (
  o: {
    str: (n: string, d?: string | null) => string | null;
    int: (n: string, d: number) => number;
    bool: (n: string, d?: boolean) => boolean;
  },
  multistage: boolean,
): string => {
  const lang = (o.str("language", "node") ?? "node") as Lang;
  return genDockerfile({
    lang,
    version: o.str("version", "") ?? "",
    port: o.int("port", 0) || DEFAULT_PORT[lang],
    multistage,
    nonRoot: o.bool("nonRoot", true),
    healthcheck: o.bool("healthcheck", true),
    workdir: "/app",
    start: o.str("start", "") ?? "",
  });
};
