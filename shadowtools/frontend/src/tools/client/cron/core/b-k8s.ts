/* Kubernetes CronJob manifest builder (batch/v1) shared by the Kubernetes CronJob tools. Documents are built as objects and written with the yaml library, so values can never break the YAML. */
import { stringify } from "yaml";
import { line, lim, tx, bo, se, nu, ta, type CronOption, type Opts } from "./b-kit";
import { checkFieldsVixie, MACROS } from "./b-sched";
import { validZone } from "./b-oncalendar";
import { fail } from "./errors";

export const K8S_REFS = ["k8s-cronjob", "k8s-cronjob-task"];
export const KLIM = lim(
  "Targets the Kubernetes batch/v1 CronJob API (spec.timeZone needs Kubernetes 1.27 or later, podFailurePolicy 1.31 or later). The schedule is the 5-field cron format of the controller (no seconds, no years). Nothing is applied to a cluster; review the YAML and use kubectl apply --dry-run=server first.",
  "ផ្តោតលើ API CronJob batch/v1 របស់ Kubernetes (spec.timeZone ត្រូវការ Kubernetes 1.27 ឬថ្មីជាង podFailurePolicy 1.31 ឬថ្មីជាង)។ កាលវិភាគជាទម្រង់ cron 5 វាលរបស់ controller (គ្មានវិនាទី គ្មានឆ្នាំ)។ គ្មានអ្វីត្រូវបានអនុវត្តលើ cluster ទេ សូមពិនិត្យ YAML ហើយប្រើ kubectl apply --dry-run=server ជាមុន។",
);

const DNS_LABEL = /^[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?$/;

export const K = {
  name: tx(
    "name",
    "nightly-report",
    "CronJob name: lower-case letters, digits and dashes, at most 52 characters (the Job name adds a suffix).",
    "ឈ្មោះ CronJob៖ អក្សរតូច ខ្ទង់ និងសញ្ញាដក យ៉ាងច្រើន 52 តួអក្សរ (ឈ្មោះ Job បន្ថែមបច្ច័យ)។",
  ),
  namespace: tx("namespace", "default", "Namespace.", "Namespace។"),
  schedule: tx(
    "schedule",
    "0 2 * * *",
    "Five-field schedule (minute hour day-of-month month day-of-week) or an @macro.",
    "កាលវិភាគ 5 វាល (នាទី ម៉ោង ថ្ងៃនៃខែ ខែ ថ្ងៃក្នុងសប្តាហ៍) ឬ @macro។",
  ),
  timeZone: tx(
    "timeZone",
    "",
    "spec.timeZone as an IANA name (Kubernetes 1.27+). Empty = the time zone of kube-controller-manager (usually UTC).",
    "spec.timeZone ជាឈ្មោះ IANA (Kubernetes 1.27+)។ ទទេ = ល្វែងម៉ោងរបស់ kube-controller-manager (ជាធម្មតា UTC)។",
  ),
  image: tx(
    "image",
    "registry.example.com/team/report:1.4.2",
    "Container image (pin a tag or digest, avoid :latest).",
    "រូបភាព container (ជួសជាប់ tag ឬ digest ជៀសវាង :latest)។",
  ),
  command: ta(
    "command",
    "Container command, one argument per line (leave empty to use the image entrypoint).",
    "ពាក្យបញ្ជា container មួយអាគុយម៉ង់ក្នុងមួយបន្ទាត់ (ទុកទទេដើម្បីប្រើ entrypoint របស់រូបភាព)។",
    "/app/report\n--daily",
  ),
  concurrency: se(
    "concurrencyPolicy",
    ["Allow", "Forbid", "Replace"],
    "Forbid",
    "What happens when the next run is due while the previous Job still runs.",
    "អ្វីដែលកើតឡើងពេលការរត់បន្ទាប់ដល់កំណត់ ខណៈ Job មុនកំពុងរត់។",
  ),
  deadline: nu(
    "startingDeadlineSeconds",
    300,
    0,
    31_536_000,
    "How late a missed run may still start, in seconds (0 = not set). Below 10 may never start.",
    "ចំនួនវិនាទីដែលការរត់ខកខានអាចចាប់ផ្តើមយឺត (0 = មិនកំណត់)។ តិចជាង 10 អាចមិនចាប់ផ្តើម។",
  ),
  success: nu("successfulJobsHistoryLimit", 3, 0, 1000, "Finished Jobs kept (default 3).", "ចំនួន Job ដែលបានបញ្ចប់ដែលត្រូវរក្សា (លំនាំដើម 3)។"),
  failed: nu("failedJobsHistoryLimit", 1, 0, 1000, "Failed Jobs kept (default 1).", "ចំនួន Job បរាជ័យដែលត្រូវរក្សា (លំនាំដើម 1)។"),
  backoff: nu(
    "backoffLimit",
    2,
    0,
    1000,
    "Retries before the Job is marked failed (default 6).",
    "ចំនួនព្យាយាមឡើងវិញមុន Job ត្រូវបានសម្គាល់ថាបរាជ័យ (លំនាំដើម 6)។",
  ),
  activeDeadline: nu(
    "activeDeadlineSeconds",
    3600,
    0,
    31_536_000,
    "A Job is stopped after this many seconds (0 = not set).",
    "Job ត្រូវបានបញ្ឈប់បន្ទាប់ពីវិនាទីទាំងនេះ (0 = មិនកំណត់)។",
  ),
  ttl: nu(
    "ttlSecondsAfterFinished",
    86400,
    0,
    31_536_000,
    "Delete a finished Job after this many seconds (0 = not set).",
    "លុប Job ដែលបានបញ្ចប់បន្ទាប់ពីវិនាទីទាំងនេះ (0 = មិនកំណត់)។",
  ),
  restart: se(
    "restartPolicy",
    ["OnFailure", "Never"],
    "OnFailure",
    "Pod restart policy (Always is not allowed in a Job).",
    "គោលការណ៍ចាប់ផ្តើម Pod ឡើងវិញ (Always មិនអនុញ្ញាតក្នុង Job)។",
  ),
  suspend: bo("suspend", false, "spec.suspend: pause new runs.", "spec.suspend៖ ផ្អាកការរត់ថ្មី។"),
  secure: bo(
    "secure",
    true,
    "Add a restrictive securityContext (non-root, no privilege escalation, read-only root, drop ALL, RuntimeDefault seccomp).",
    "បន្ថែម securityContext តឹងរ៉ឹង (មិនមែន root គ្មានការកើនសិទ្ធិ root បិទអាន-តែប៉ុណ្ណោះ drop ALL RuntimeDefault seccomp)។",
  ),
  reqCpu: tx("requestsCpu", "100m", "CPU request.", "ការស្នើ CPU។"),
  reqMem: tx("requestsMemory", "128Mi", "Memory request.", "ការស្នើអង្គចងចាំ។"),
  limCpu: tx("limitsCpu", "", "CPU limit (empty = none; many teams set no CPU limit to avoid throttling).", "ដែនកំណត់ CPU (ទទេ = គ្មាន)។"),
  limMem: tx("limitsMemory", "256Mi", "Memory limit.", "ដែនកំណត់អង្គចងចាំ។"),
  sa: tx("serviceAccountName", "", "serviceAccountName (empty = default).", "serviceAccountName (ទទេ = default)។"),
} as const;

export const BASE_OPTS: CronOption[] = [K.name, K.namespace, K.schedule, K.timeZone, K.image, K.command];

export function k8sName(o: Opts, key: string, def: string, max = 52): string {
  const v = line(o, key, def, true);
  if (v.length > max || !DNS_LABEL.test(v)) fail("bK8sName", { name: key, max });
  return v;
}

/** Checks a Kubernetes CronJob schedule (5 fields or macro); returns it unchanged. */
export function k8sSchedule(o: Opts, key = "schedule", def = "0 2 * * *"): string {
  const v = line(o, key, def, true).replace(/\s+/g, " ");
  if (/^(CRON_TZ|TZ)=/.test(v)) fail("bBadSchedule", { detail: "CRON_TZ/TZ inside the schedule is not supported; use spec.timeZone" });
  if (v.startsWith("@")) {
    const macros = [...MACROS.filter((m) => m !== "@reboot"), "@every"];
    if (!macros.includes(v.split(" ")[0].toLowerCase())) fail("bBadSchedule", { detail: `unknown macro ${v.slice(0, 30)}` });
    return v;
  }
  const f = v.split(" ");
  if (f.length !== 5) fail("bBadSchedule", { detail: `Kubernetes needs 5 fields, found ${f.length}` });
  const p = checkFieldsVixie(f.map((x) => x.replace(/\?/g, "*")));
  if (p.length) fail("bBadSchedule", { detail: p[0] });
  return v;
}

export function argv(o: Opts, key: string, def = ""): string[] {
  const t = o.str(key, def, false, null, 20_000) ?? def;
  const rows = t
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  if (rows.length > 100) fail("tooManyLines", { max: 100 });
  return rows;
}

const nonZero = (o: Opts, key: string, def: number): number | undefined => {
  const v = o.int(key, def, 0, 31_536_000);
  return v > 0 ? v : undefined;
};

export interface CronJobParts {
  /** Extra objects placed before the CronJob (ConfigMap, PVC...), separated by --- */
  before?: Record<string, unknown>[];
}

/** Builds the CronJob object from the shared options (every option is optional). */
export function cronJobObject(o: Opts): Record<string, unknown> {
  const name = k8sName(o, "name", "nightly-report");
  const image = line(o, "image", "registry.example.com/team/report:1.4.2", true);
  if (!/^[A-Za-z0-9][A-Za-z0-9._\-/:@]{0,255}$/.test(image)) fail("bBadName", { name: "image" });
  const command = argv(o, "command", "/app/report\n--daily");
  const tz = line(o, "timeZone", "");
  if (tz && !validZone(tz)) fail("bBadZone", { value: tz.slice(0, 40) });
  const ns = k8sName(o, "namespace", "default", 63);
  const container: Record<string, unknown> = { name: name.slice(0, 40), image, imagePullPolicy: "IfNotPresent" };
  if (command.length) container.command = command;
  if (o.bool("secure", true))
    container.securityContext = {
      allowPrivilegeEscalation: false,
      readOnlyRootFilesystem: true,
      runAsNonRoot: true,
      runAsUser: 10001,
      capabilities: { drop: ["ALL"] },
      seccompProfile: { type: "RuntimeDefault" },
    };
  const requests: Record<string, string> = {};
  const limits: Record<string, string> = {};
  const q = (k: string, d: string) => {
    const v = line(o, k, d);
    if (v && !/^\d+(\.\d+)?(m|Ki|Mi|Gi|Ti|k|M|G|T)?$/.test(v)) fail("bBadQuantity", { name: k, value: v.slice(0, 20) });
    return v;
  };
  if (q("requestsCpu", "100m")) requests.cpu = q("requestsCpu", "100m");
  if (q("requestsMemory", "128Mi")) requests.memory = q("requestsMemory", "128Mi");
  if (q("limitsCpu", "")) limits.cpu = q("limitsCpu", "");
  if (q("limitsMemory", "256Mi")) limits.memory = q("limitsMemory", "256Mi");
  const resources: Record<string, unknown> = {};
  if (Object.keys(requests).length) resources.requests = requests;
  if (Object.keys(limits).length) resources.limits = limits;
  if (Object.keys(resources).length) container.resources = resources;
  const podSpec: Record<string, unknown> = {
    restartPolicy: o.choice("restartPolicy", ["OnFailure", "Never"], "OnFailure"),
    containers: [container],
  };
  const sa = line(o, "serviceAccountName", "");
  if (sa) podSpec.serviceAccountName = k8sName(o, "serviceAccountName", sa, 253);
  const jobSpec: Record<string, unknown> = {};
  const bo = o.int("backoffLimit", 2, 0, 1000);
  jobSpec.backoffLimit = bo;
  const ad = nonZero(o, "activeDeadlineSeconds", 3600);
  if (ad) jobSpec.activeDeadlineSeconds = ad;
  const ttl = nonZero(o, "ttlSecondsAfterFinished", 86400);
  if (ttl) jobSpec.ttlSecondsAfterFinished = ttl;
  jobSpec.template = { metadata: { labels: { app: name } }, spec: podSpec };
  const spec: Record<string, unknown> = { schedule: k8sSchedule(o) };
  if (tz) spec.timeZone = tz;
  spec.concurrencyPolicy = o.choice("concurrencyPolicy", ["Allow", "Forbid", "Replace"], "Forbid");
  const sd = nonZero(o, "startingDeadlineSeconds", 300);
  if (sd) spec.startingDeadlineSeconds = sd;
  spec.successfulJobsHistoryLimit = o.int("successfulJobsHistoryLimit", 3, 0, 1000);
  spec.failedJobsHistoryLimit = o.int("failedJobsHistoryLimit", 1, 0, 1000);
  if (o.bool("suspend", false)) spec.suspend = true;
  spec.jobTemplate = { spec: jobSpec };
  return { apiVersion: "batch/v1", kind: "CronJob", metadata: { name, namespace: ns, labels: { app: name } }, spec };
}

export const yamlOf = (docs: Record<string, unknown>[], header = ""): string =>
  `${header ? `${header}\n` : ""}${docs.map((d) => stringify(d, { lineWidth: 0 }).trimEnd()).join("\n---\n")}\n`;

/** Shortcuts for editing the generated object. */
export const jobSpecOf = (cj: Record<string, unknown>): Record<string, unknown> =>
  ((cj.spec as Record<string, unknown>).jobTemplate as Record<string, Record<string, unknown>>).spec;
export const podSpecOf = (cj: Record<string, unknown>): Record<string, unknown> =>
  (jobSpecOf(cj).template as Record<string, unknown>).spec as Record<string, unknown>;
export const containerOf = (cj: Record<string, unknown>): Record<string, unknown> =>
  (podSpecOf(cj).containers as Record<string, unknown>[])[0];
