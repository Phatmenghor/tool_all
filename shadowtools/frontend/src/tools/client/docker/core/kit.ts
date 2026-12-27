/* Authoring kit for the Docker Tools modules of agent A: compact option builders (each with its own EN + KH description) and the `mk` spec shorthand. */
import { Opts } from "../../shared/opts";
import { defineTool, type DockerOption, type DockerTool, type Pair, type Sample } from "./spec";

export { Opts };
export type { DockerOption, DockerTool, Pair, Sample };

export const tx = (name: string, def: string, en: string, kh: string): DockerOption => ({
  name,
  type: "text",
  default: def,
  desc: [en, kh],
});
export const ta = (name: string, en: string, kh: string, def = ""): DockerOption => ({
  name,
  type: "textarea",
  default: def,
  desc: [en, kh],
});
export const bo = (name: string, def: boolean, en: string, kh: string): DockerOption => ({
  name,
  type: "boolean",
  default: def,
  desc: [en, kh],
});
export const nu = (name: string, def: number, min: number, max: number, en: string, kh: string): DockerOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
  desc: [en, kh],
});
export const se = (name: string, values: readonly string[], def: string, en: string, kh: string): DockerOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  desc: [en, kh],
});
export const pw = (name: string, en: string, kh: string): DockerOption => ({ name, type: "password", default: "", desc: [en, kh] });

export const INPUT: DockerOption = { name: "input", type: "textarea", required: true };

/** Shared option builders used by many tools. */
export const O = {
  shell: se(
    "shell",
    ["bash", "powershell", "cmd"],
    "bash",
    "Shell the command or script is written for: bash (Linux, macOS, WSL, Git Bash), PowerShell or Windows cmd.",
    "សែលដែលបញ្ជា ឬស្គ្រីបត្រូវបានសរសេរសម្រាប់៖ bash (Linux macOS WSL Git Bash) PowerShell ឬ Windows cmd។",
  ),
  multiline: bo(
    "multiline",
    true,
    "Split a long command over several lines with continuation characters.",
    "បំបែកពាក្យបញ្ជាវែងជាច្រើនបន្ទាត់ដោយតួអក្សរបន្ត។",
  ),
  confirm: bo(
    "confirm",
    false,
    "I understand this removes data: add the force flag. Off by default, so Docker asks before it removes anything.",
    "ខ្ញុំយល់ថាវាលុបទិន្នន័យ៖ បន្ថែមទង់បង្ខំ។ បិទជាលំនាំដើម ដូច្នេះ Docker សួរមុនលុបអ្វីមួយ។",
  ),
  project: tx(
    "project",
    "myapp",
    "Project name used for service, container and volume names.",
    "ឈ្មោះគម្រោងដែលប្រើសម្រាប់ឈ្មោះសេវា container និង volume។",
  ),
  image: tx(
    "image",
    "nginx:1.27-alpine",
    "Image reference (name, optional registry, tag or digest).",
    "ឯកសារយោងរូបភាព (ឈ្មោះ registry ស្រេចចិត្ត tag ឬ digest)។",
  ),
  name: tx("name", "web", "Name of the container, service or object.", "ឈ្មោះ container សេវា ឬវត្ថុ។"),
  platformOs: se(
    "os",
    ["linux", "macos", "windows"],
    "linux",
    "Operating system the generated paths and commands target: Linux, macOS or Windows (Docker Desktop, WSL2).",
    "ប្រព័ន្ធប្រតិបត្តិការដែលផ្លូវ និងពាក្យបញ្ជាដែលបានបង្កើតផ្តោតលើ៖ Linux macOS ឬ Windows (Docker Desktop WSL2)។",
  ),
} as const;

/** Honest-limit sentences shared by many tools. */
export const L = {
  static:
    "This is static analysis of the pasted text only: nothing is built, pulled or run, so it cannot prove that the result works at runtime.",
  staticKh: "នេះជាការវិភាគឋិតិវន្តនៃអត្ថបទដែលបានបិទភ្ជាប់តែប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបាន build ទាញ ឬដំណើរការទេ ដូច្នេះវាមិនអាចបញ្ជាក់ថាលទ្ធផលដំណើរការពេលរត់បានទេ។",
  generated:
    "The output is generated from your options and is never run by this page: review it, then run it yourself on your own machine.",
  generatedKh: "លទ្ធផលត្រូវបានបង្កើតពីជម្រើសរបស់អ្នក ហើយទំព័រនេះមិនដំណើរការវាទេ៖ សូមពិនិត្យវា បន្ទាប់មកដំណើរការដោយខ្លួនឯងលើម៉ាស៊ីនរបស់អ្នក។",
  pasted:
    "Only the pasted output is analysed, in this browser tab: no Docker daemon, registry or host is contacted, and nothing is sent anywhere. Numbers come from your paste, never from estimates.",
  pastedKh:
    "មានតែលទ្ធផលដែលបានបិទភ្ជាប់ប៉ុណ្ណោះត្រូវបានវិភាគក្នុងផ្ទាំងកម្មវិធីរុករកនេះ៖ គ្មាន Docker daemon registry ឬម៉ាស៊ីនណាត្រូវបានទាក់ទងទេ ហើយគ្មានអ្វីត្រូវបានផ្ញើទៅកន្លែងណាទេ។ លេខមកពីអ្វីដែលអ្នកបិទភ្ជាប់ មិនមែនការប៉ាន់ស្មានទេ។",
  secrets:
    "Secret values are masked in the report and never stored in history; still, do not paste production credentials into any web page.",
  secretsKh: "តម្លៃសម្ងាត់ត្រូវបានបិទបាំងក្នុងរបាយការណ៍ ហើយមិនត្រូវបានរក្សាទុកក្នុងប្រវត្តិទេ ប៉ុន្តែកុំបិទភ្ជាប់ព័ត៌មានសម្ងាត់ផលិតកម្មទៅក្នុងទំព័របណ្តាញណាមួយ។",
} as const;

/** Builds a limit pair from the tool sentence and shared notes. */
export function limit(en: string, kh: string, notes: ("static" | "generated" | "pasted" | "secrets")[] = []): Pair {
  const e = [en];
  const k = [kh];
  for (const n of notes) {
    e.push(L[n]);
    k.push(L[`${n}Kh` as const]);
  }
  return [e.join(" "), k.join(" ")];
}

/** Compact tool description. */
export interface Spec {
  kh: string;
  ov: Pair;
  use: Pair;
  lim: Pair;
  opts?: readonly DockerOption[];
  input?: boolean;
  s: readonly [Sample, Sample];
  rel: readonly string[];
  refs: readonly string[];
  sensitive?: boolean;
  volatile?: boolean;
  run: DockerTool["run"];
}

export function mk(d: Spec): DockerTool {
  const input = d.input ?? true;
  return defineTool({
    nameKh: d.kh,
    overview: d.ov,
    use: d.use,
    limit: d.lim,
    options: input ? [INPUT, ...(d.opts ?? [])] : (d.opts ?? []),
    input,
    samples: [d.s[0], d.s[1]],
    related: d.rel,
    refs: d.refs,
    ...(d.sensitive ? { sensitive: true } : {}),
    ...(d.volatile ? { volatile: true } : {}),
    // Samples and API callers may omit options: fill them with the declared defaults, as the form does.
    run: (o, t) => {
      const defaults: Record<string, unknown> = {};
      for (const opt of d.opts ?? []) if (opt.default !== undefined && opt.default !== "") defaults[opt.name] = opt.default;
      return d.run(new Opts({ ...defaults, ...o.raw }), t);
    },
  });
}
