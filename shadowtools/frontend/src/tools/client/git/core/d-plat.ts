/* Bitbucket Pipelines structure check and reference keys of the platform tools (agent D). */
import { maskSecrets } from "./d-kit";

export const PLATFORM_REFS = ["github-docs", "gitlab-docs", "bitbucket-docs", "azure-repos", "gitea-docs", "forgejo-docs", "gerrit-docs"];
export interface BbFinding {
  level: "error" | "warning" | "info";
  msg: string;
}

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function bitbucketCheck(root: unknown, text: string): BbFinding[] {
  const f: BbFinding[] = [];
  const add = (level: BbFinding["level"], msg: string) => f.push({ level, msg });
  if (!isMap(root)) return [{ level: "error", msg: "The file must be a YAML mapping with a `pipelines` key." }];
  if (!isMap(root.pipelines)) return [{ level: "error", msg: "Missing `pipelines:` mapping." }];
  const kinds = ["default", "branches", "tags", "pull-requests", "custom", "bookmarks"];
  for (const k of Object.keys(root.pipelines))
    if (!kinds.includes(k)) add("error", `Unknown pipeline type "${k}" (allowed: ${kinds.join(", ")}).`);
  if (!root.image) add("info", "No top-level `image`: steps run in the default Atlassian image. Pin an image for reproducible builds.");
  else if (typeof root.image === "string" && !/[:@]/.test(root.image)) add("warning", `image "${root.image}" has no version tag.`);
  else if (typeof root.image === "string" && /:latest$/.test(root.image)) add("warning", "image uses :latest.");
  let steps = 0;
  const walk = (v: unknown, path: string): void => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (isMap(v)) {
      if ("step" in v && isMap(v.step)) {
        steps++;
        const s = v.step;
        if (!Array.isArray(s.script) || !s.script.length) add("error", `${path}: a step needs a non-empty \`script\` list.`);
        if (s.trigger && !["manual", "automatic"].includes(String(s.trigger)))
          add("error", `${path}: trigger must be manual or automatic.`);
        if (s.deployment && !["test", "staging", "production"].includes(String(s.deployment)))
          add(
            "warning",
            `${path}: deployment "${String(s.deployment)}" is not test, staging or production (custom environments must be defined in settings).`,
          );
        if (s["max-time"] && Number(s["max-time"]) > 120) add("warning", `${path}: max-time above 120 minutes.`);
      }
      if ("parallel" in v) walk(v.parallel, `${path}.parallel`);
      for (const [k, x] of Object.entries(v)) if (k !== "step") walk(x, `${path}.${k}`);
    }
  };
  walk(root.pipelines, "pipelines");
  if (steps === 0) add("error", "No steps found.");
  if (steps > 100) add("error", "A pipeline may have at most 100 steps.");
  text.split("\n").forEach((l, i) => {
    if (/(password|token|secret|api[_-]?key)\w*\s*[=:]\s*['"]?[A-Za-z0-9/+_=.-]{10,}/i.test(l) && !/\$\{?[A-Z_]{3,}/.test(l))
      add("error", `line ${i + 1}: literal secret value (${maskSecrets(l.trim()).slice(0, 60)}). Use a secured repository variable.`);
    if (/curl[^|\n]*\|\s*(ba)?sh/.test(l)) add("warning", `line ${i + 1}: pipes a download into a shell.`);
    if (/--insecure|sslVerify|GIT_SSL_NO_VERIFY/.test(l)) add("warning", `line ${i + 1}: TLS verification is disabled.`);
  });
  return f;
}
