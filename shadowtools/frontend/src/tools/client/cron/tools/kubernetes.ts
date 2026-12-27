/* Cron Tools, Kubernetes CronJob Tools (18 tools): manifest generators for each CronJob setting, editor, validator, analyzer, monitoring and troubleshooting. */
import { Document, isMap, parseAllDocuments, parse as yamlParse, stringify } from "yaml";
import { SECRET_NAME, bo, line, mk, nu, out, se, shq, ta, textOf, tx, type CronTool, type Opts } from "../core/b-kit";
import {
  BASE_OPTS,
  K,
  K8S_REFS,
  KLIM,
  argv,
  containerOf,
  cronJobObject,
  jobSpecOf,
  k8sName,
  k8sSchedule,
  podSpecOf,
  yamlOf,
} from "../core/b-k8s";
import { expandVixieField } from "../core/b-sched";
import { validZone } from "../core/b-oncalendar";
import { analyzeText, troubleReport, type Rule } from "../core/b-trouble";
import { fail } from "../core/errors";

const REL = ["kubernetes-cronjob-yaml-generator", "kubernetes-cronjob-validator", "kubernetes-cronjob-troubleshooting-tool"];
const SAMPLE_CJ = `apiVersion: batch/v1
kind: CronJob
metadata:
  name: nightly-report
spec:
  schedule: "0 2 * * *"
  concurrencyPolicy: Forbid
  jobTemplate:
    spec:
      backoffLimit: 2
      template:
        spec:
          restartPolicy: OnFailure
          containers:
            - name: report
              image: registry.example.com/team/report:1.4.2
`;
const BAD_CJ = `apiVersion: batch/v1beta1
kind: CronJob
metadata:
  name: Bad_Name
spec:
  schedule: "*/0 25 * * *"
  concurrencyPolicy: Sometimes
  startingDeadlineSeconds: 5
  jobTemplate:
    spec:
      template:
        spec:
          restartPolicy: Always
          containers:
            - name: x
`;

// ------------------------------------------------------------------------------------------------- generators
const generator = mk({
  kh: "កម្មវិធីបង្កើត YAML របស់ Kubernetes CronJob",
  subj: ["a complete batch/v1 CronJob manifest with safe defaults", "ឯកសារ CronJob batch/v1 ពេញលេញជាមួយតម្លៃលំនាំដើមសុវត្ថិភាព"],
  lim: KLIM,
  opts: [
    ...BASE_OPTS,
    K.concurrency,
    K.deadline,
    K.success,
    K.failed,
    K.backoff,
    K.activeDeadline,
    K.ttl,
    K.restart,
    K.suspend,
    K.secure,
    K.reqCpu,
    K.reqMem,
    K.limCpu,
    K.limMem,
    K.sa,
  ],
  s: [
    {},
    {
      name: "cleanup",
      namespace: "ops",
      schedule: "30 3 * * 0",
      timeZone: "Asia/Phnom_Penh",
      image: "alpine:3.20",
      command: "/bin/sh\n-c\necho cleanup",
      concurrencyPolicy: "Replace",
      restartPolicy: "Never",
      limitsCpu: "500m",
    },
  ],
  rel: ["kubernetes-cronjob-editor", "kubernetes-cronjob-validator", "kubernetes-cronjob-resource-limit-generator"],
  refs: K8S_REFS,
  run: (o) => out(yamlOf([cronJobObject(o)]), "cronjob.yaml"),
});

const qosOf = (req: Record<string, string>, lim: Record<string, string>): string => {
  if (!Object.keys(req).length && !Object.keys(lim).length) return "BestEffort";
  return req.cpu && req.memory && req.cpu === lim.cpu && req.memory === lim.memory ? "Guaranteed" : "Burstable";
};
const resources = mk({
  kh: "កម្មវិធីបង្កើតដែនកំណត់ធនធាននៃ Kubernetes CronJob",
  subj: [
    "a CronJob with CPU and memory requests/limits and the resulting QoS class",
    "CronJob ដែលមានការស្នើ/ដែនកំណត់ CPU និងអង្គចងចាំ និងថ្នាក់ QoS ជាលទ្ធផល",
  ],
  lim: KLIM,
  opts: [K.name, K.namespace, K.schedule, K.image, K.reqCpu, K.reqMem, K.limCpu, K.limMem],
  s: [{}, { requestsCpu: "250m", requestsMemory: "512Mi", limitsCpu: "250m", limitsMemory: "512Mi" }],
  rel: ["kubernetes-cronjob-yaml-generator", "kubernetes-cronjob-analyzer", "kubernetes-cronjob-troubleshooting-tool"],
  refs: K8S_REFS,
  run: (o) => {
    const cj = cronJobObject(o);
    const r = (containerOf(cj).resources ?? {}) as { requests?: Record<string, string>; limits?: Record<string, string> };
    const qos = qosOf(r.requests ?? {}, r.limits ?? {});
    return out(
      yamlOf(
        [cj],
        `# QoS class: ${qos}. Guaranteed = requests equal limits for CPU and memory; BestEffort pods are evicted first.\n# A memory limit kills the container (OOMKilled, exit 137) when exceeded; a CPU limit only throttles.`,
      ),
      "cronjob.yaml",
      { qos },
    );
  },
});

const parseEnv = (o: Opts): { name: string; value: string }[] => {
  const rows = argv(o, "env", "TZ=UTC\nLOG_LEVEL=info");
  return rows.map((l) => {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(l);
    if (!m) fail("bBadAssignment", { line: l.slice(0, 40) });
    return { name: m[1], value: m[2] };
  });
};
const environment = mk({
  kh: "កម្មវិធីបង្កើតអថេរបរិស្ថាននៃ Kubernetes CronJob",
  subj: [
    "a CronJob with environment variables, downward API fields and secret references",
    "CronJob ដែលមានអថេរបរិស្ថាន វាល downward API និងឯកសារយោងអាថ៌កំបាំង",
  ],
  sensitive: true,
  lim: lim3(
    "Variables whose name looks secret (PASSWORD, TOKEN, KEY...) are NEVER written with their value: they become secretKeyRef entries that point at a Secret you create separately.",
  ),
  opts: [
    K.name,
    K.namespace,
    K.schedule,
    K.image,
    ta("env", "One NAME=value per line.", "មួយ NAME=value ក្នុងមួយបន្ទាត់។", "TZ=UTC\nLOG_LEVEL=info\nDB_PASSWORD=do-not-put-real-secrets-here"),
    tx("secretName", "report-secrets", "Secret that holds the secret-looking variables.", "Secret ដែលផ្ទុកអថេរដែលមើលទៅសម្ងាត់។"),
    bo(
      "downward",
      true,
      "Add POD_NAME, POD_NAMESPACE and NODE_NAME from the downward API.",
      "បន្ថែម POD_NAME, POD_NAMESPACE និង NODE_NAME ពី downward API។",
    ),
  ],
  s: [{}, { env: "REGION=eu\nAPI_TOKEN=abc123", secretName: "api-secrets", downward: false }],
  rel: ["kubernetes-cronjob-secret-configuration-generator", "kubernetes-cronjob-configmap-generator", "kubernetes-cronjob-yaml-generator"],
  refs: K8S_REFS,
  run: (o) => {
    const cj = cronJobObject(o);
    const sec = k8sName(o, "secretName", "report-secrets", 253);
    const env: Record<string, unknown>[] = parseEnv(o).map((e) =>
      SECRET_NAME.test(e.name) || /:\/\/[^\s:/@]*:[^\s@/]+@/.test(e.value)
        ? { name: e.name, valueFrom: { secretKeyRef: { name: sec, key: e.name } } }
        : { name: e.name, value: e.value },
    );
    if (o.bool("downward", true))
      env.push(
        { name: "POD_NAME", valueFrom: { fieldRef: { fieldPath: "metadata.name" } } },
        { name: "POD_NAMESPACE", valueFrom: { fieldRef: { fieldPath: "metadata.namespace" } } },
        { name: "NODE_NAME", valueFrom: { fieldRef: { fieldPath: "spec.nodeName" } } },
      );
    containerOf(cj).env = env;
    const masked = env.filter((e) => "valueFrom" in e && (e.valueFrom as Record<string, unknown>).secretKeyRef).length;
    return out(
      yamlOf([cj], `# ${masked} secret-looking variable(s) reference Secret "${sec}" instead of carrying a value.`),
      "cronjob.yaml",
      { secretReferences: masked },
    );
  },
});
function lim3(extra: string): import("../core/b-kit").Pair {
  return [`${KLIM[0]} ${extra}`, `${KLIM[1]} ${extra}`];
}

const secretCfg = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់ Secret នៃ Kubernetes CronJob",
  subj: [
    "a Secret manifest with placeholders, the kubectl command that creates it from a file, and the CronJob that consumes it",
    "ឯកសារ Secret ដែលមាន placeholder ពាក្យបញ្ជា kubectl ដែលបង្កើតវាពីឯកសារ និង CronJob ដែលប្រើវា",
  ],
  sensitive: true,
  lim: lim3(
    "Values are never printed: the manifest uses REPLACE_ME placeholders and the command reads a file you protect. A Secret is only base64-encoded, not encrypted, unless the cluster encrypts etcd; do not commit it to git.",
  ),
  opts: [
    K.name,
    K.namespace,
    K.schedule,
    K.image,
    tx("secretName", "report-secrets", "Secret name.", "ឈ្មោះ Secret។"),
    ta(
      "keys",
      "Secret keys, one per line (names only, no values).",
      "key របស់ Secret មួយក្នុងមួយបន្ទាត់ (ឈ្មោះតែប៉ុណ្ណោះ គ្មានតម្លៃ)។",
      "DB_PASSWORD\nAPI_TOKEN",
    ),
    se(
      "consume",
      ["env", "volume"],
      "env",
      "Consume the Secret as environment variables (envFrom) or as files in a read-only volume.",
      "ប្រើ Secret ជាអថេរបរិស្ថាន (envFrom) ឬជាឯកសារក្នុង volume អានតែប៉ុណ្ណោះ។",
    ),
  ],
  s: [{}, { keys: "tls.crt\ntls.key", consume: "volume", secretName: "tls-material" }],
  rel: [
    "kubernetes-cronjob-environment-generator",
    "kubernetes-cronjob-volume-configuration-generator",
    "kubernetes-cronjob-yaml-generator",
  ],
  refs: K8S_REFS,
  run: (o) => {
    const sec = k8sName(o, "secretName", "report-secrets", 253);
    const keys = argv(o, "keys", "DB_PASSWORD");
    for (const k of keys) if (!/^[A-Za-z0-9._-]{1,253}$/.test(k)) fail("bBadName", { name: "keys" });
    const cj = cronJobObject(o);
    const c = containerOf(cj);
    if (o.choice("consume", ["env", "volume"], "env") === "env") c.envFrom = [{ secretRef: { name: sec } }];
    else {
      c.volumeMounts = [{ name: "secret", mountPath: "/etc/secret", readOnly: true }];
      podSpecOf(cj).volumes = [{ name: "secret", secret: { secretName: sec, defaultMode: 0o400 } }];
    }
    const secret = {
      apiVersion: "v1",
      kind: "Secret",
      metadata: { name: sec, namespace: line(o, "namespace", "default") },
      type: "Opaque",
      stringData: Object.fromEntries(keys.map((k) => [k, "REPLACE_ME"])),
    };
    const file = keys.map((k) => `${k}=...`).join("\n");
    const cmd = `kubectl create secret generic ${shq(sec)} -n ${shq(line(o, "namespace", "default"))} --from-env-file=./secret.env --dry-run=client -o yaml | kubectl apply -f -`;
    return out(
      `# Preferred: create the Secret from a protected file instead of putting values in YAML.\n#   secret.env (chmod 600, never in git):\n${file
        .split("\n")
        .map((l) => `#     ${l}`)
        .join("\n")}\n#   ${cmd}\n${yamlOf([secret, cj])}`,
      "secret-cronjob.yaml",
      { keys: keys.length },
    );
  },
});

const configmap = mk({
  kh: "កម្មវិធីបង្កើត ConfigMap នៃ Kubernetes CronJob",
  subj: ["a ConfigMap and a CronJob that reads it as environment variables or files", "ConfigMap និង CronJob ដែលអានវាជាអថេរបរិស្ថាន ឬឯកសារ"],
  lim: lim3("A ConfigMap is not for secrets: names that look secret are rejected. Values are limited to 1 MiB in total by Kubernetes."),
  opts: [
    K.name,
    K.namespace,
    K.schedule,
    K.image,
    tx("configName", "report-config", "ConfigMap name.", "ឈ្មោះ ConfigMap។"),
    ta("data", "One key=value per line.", "មួយ key=value ក្នុងមួយបន្ទាត់។", "LOG_LEVEL=info\nREGION=eu"),
    se(
      "consume",
      ["env", "volume"],
      "env",
      "Use as environment variables (envFrom) or mount as files.",
      "ប្រើជាអថេរបរិស្ថាន (envFrom) ឬ mount ជាឯកសារ។",
    ),
    tx("mountPath", "/etc/report", "Mount path for volume mode.", "ផ្លូវ mount សម្រាប់ម៉ូដ volume។"),
  ],
  s: [{}, { data: "settings.ini=[main]\\nmode=fast", consume: "volume", mountPath: "/etc/app" }],
  rel: [
    "kubernetes-cronjob-secret-configuration-generator",
    "kubernetes-cronjob-volume-configuration-generator",
    "kubernetes-cronjob-environment-generator",
  ],
  refs: K8S_REFS,
  run: (o) => {
    const cn = k8sName(o, "configName", "report-config", 253);
    const data: Record<string, string> = {};
    for (const l of argv(o, "data", "LOG_LEVEL=info")) {
      const i = l.indexOf("=");
      if (i < 1) fail("bBadAssignment", { line: l.slice(0, 40) });
      const k = l.slice(0, i).trim();
      if (!/^[A-Za-z0-9._-]{1,253}$/.test(k)) fail("bBadName", { name: "data" });
      if (SECRET_NAME.test(k)) fail("bSecretInConfigMap", { name: k.slice(0, 40) });
      data[k] = l.slice(i + 1).replace(/\\n/g, "\n");
    }
    const cj = cronJobObject(o);
    const c = containerOf(cj);
    if (o.choice("consume", ["env", "volume"], "env") === "env") c.envFrom = [{ configMapRef: { name: cn } }];
    else {
      const mp = line(o, "mountPath", "/etc/report");
      if (!/^\/[A-Za-z0-9._/-]*$/.test(mp)) fail("bBadDir", { value: mp.slice(0, 60) });
      c.volumeMounts = [{ name: "config", mountPath: mp, readOnly: true }];
      podSpecOf(cj).volumes = [{ name: "config", configMap: { name: cn } }];
    }
    return out(
      yamlOf([{ apiVersion: "v1", kind: "ConfigMap", metadata: { name: cn, namespace: line(o, "namespace", "default") }, data }, cj]),
      "configmap-cronjob.yaml",
      { keys: Object.keys(data).length },
    );
  },
});

const volume = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់ Volume នៃ Kubernetes CronJob",
  subj: [
    "a CronJob with a volume and volumeMount (emptyDir, PVC, ConfigMap, Secret or hostPath)",
    "CronJob ដែលមាន volume និង volumeMount (emptyDir, PVC, ConfigMap, Secret ឬ hostPath)",
  ],
  lim: lim3(
    "hostPath ties the Job to one node and exposes the node file system: it is written only with a warning. ReadWriteOnce claims cannot be shared by Pods on different nodes.",
  ),
  opts: [
    K.name,
    K.namespace,
    K.schedule,
    K.image,
    se("kind", ["emptyDir", "pvc", "configMap", "secret", "hostPath"], "emptyDir", "Volume type.", "ប្រភេទ volume។"),
    tx("volumeName", "data", "Volume name.", "ឈ្មោះ volume។"),
    tx("source", "", "PVC claim name, ConfigMap or Secret name, or the hostPath directory.", "ឈ្មោះ PVC, ConfigMap, Secret ឬថត hostPath។"),
    tx("mountPath", "/data", "Mount path in the container.", "ផ្លូវ mount ក្នុង container។"),
    bo("readOnly", false, "Mount read-only.", "mount អានតែប៉ុណ្ណោះ។"),
  ],
  s: [{}, { kind: "pvc", volumeName: "reports", source: "reports-pvc", mountPath: "/reports" }],
  rel: ["kubernetes-cronjob-configmap-generator", "kubernetes-cronjob-secret-configuration-generator", "kubernetes-cronjob-yaml-generator"],
  refs: K8S_REFS,
  run: (o) => {
    const kind = o.choice("kind", ["emptyDir", "pvc", "configMap", "secret", "hostPath"], "emptyDir");
    const vn = k8sName(o, "volumeName", "data", 63);
    const src = line(o, "source", "");
    const mp = line(o, "mountPath", "/data");
    if (!/^\/[A-Za-z0-9._/-]*$/.test(mp)) fail("bBadDir", { value: mp.slice(0, 60) });
    if (kind !== "emptyDir" && !src) fail("bNeedSource");
    const vol: Record<string, unknown> =
      kind === "emptyDir"
        ? { name: vn, emptyDir: {} }
        : kind === "pvc"
          ? { name: vn, persistentVolumeClaim: { claimName: k8sName(o, "source", src, 253) } }
          : kind === "configMap"
            ? { name: vn, configMap: { name: k8sName(o, "source", src, 253) } }
            : kind === "secret"
              ? { name: vn, secret: { secretName: k8sName(o, "source", src, 253), defaultMode: 0o400 } }
              : { name: vn, hostPath: { path: src, type: "Directory" } };
    if (kind === "hostPath" && (!/^\/[A-Za-z0-9._/-]*$/.test(src) || src.includes(".."))) fail("bBadDir", { value: src.slice(0, 60) });
    const cj = cronJobObject(o);
    podSpecOf(cj).volumes = [vol];
    containerOf(cj).volumeMounts = [{ name: vn, mountPath: mp, ...(o.bool("readOnly", false) ? { readOnly: true } : {}) }];
    const warn =
      kind === "hostPath"
        ? "# WARNING: hostPath exposes the node file system and pins the Job to one node. Prefer a PersistentVolumeClaim.\n"
        : kind === "emptyDir"
          ? "# emptyDir is deleted when the Pod ends: copy results out before the job finishes.\n"
          : "";
    return out(yamlOf([cj], warn.trimEnd()), "cronjob.yaml");
  },
});

// ------------------------------------------------------------------------------------------------- single-setting generators
const focus = (title: string, notes: string[]) => `# ${title}\n${notes.map((n) => `# - ${n}`).join("\n")}`;
const concurrency = mk({
  kh: "កម្មវិធីបង្កើត Concurrency Policy នៃ Kubernetes CronJob",
  subj: [
    "a CronJob with concurrencyPolicy Allow, Forbid or Replace and what each does",
    "CronJob ដែលមាន concurrencyPolicy Allow, Forbid ឬ Replace និងអ្វីដែលនីមួយៗធ្វើ",
  ],
  lim: KLIM,
  opts: [K.name, K.namespace, K.schedule, K.image, K.concurrency],
  s: [{}, { concurrencyPolicy: "Replace" }],
  rel: [
    "kubernetes-cronjob-starting-deadline-generator",
    "kubernetes-cronjob-retry-configuration-generator",
    "kubernetes-cronjob-analyzer",
  ],
  refs: K8S_REFS,
  run: (o) => {
    const p = o.choice("concurrencyPolicy", ["Allow", "Forbid", "Replace"], "Forbid");
    const text = {
      Allow: "Runs may overlap: a new Job starts even if the previous one is still running.",
      Forbid: "A due run is SKIPPED while the previous Job runs (counted as a missed run).",
      Replace: "The running Job is deleted and replaced by the new one.",
    }[p];
    return out(
      yamlOf(
        [cronJobObject(o)],
        focus(`concurrencyPolicy: ${p}`, [
          text,
          "Default is Allow. Forbid is the safest for jobs that must not overlap (backups, migrations).",
          "The policy applies per CronJob only; it does not lock work across different CronJobs.",
        ]),
      ),
      "cronjob.yaml",
    );
  },
});
const deadline = mk({
  kh: "កម្មវិធីបង្កើត Starting Deadline នៃ Kubernetes CronJob",
  subj: ["a CronJob with startingDeadlineSeconds and the missed-run rules", "CronJob ដែលមាន startingDeadlineSeconds និងច្បាប់ការរត់ដែលខកខាន"],
  lim: KLIM,
  opts: [K.name, K.namespace, K.schedule, K.image, K.deadline],
  s: [{}, { startingDeadlineSeconds: 60 }],
  rel: [
    "kubernetes-cronjob-concurrency-policy-generator",
    "kubernetes-cronjob-suspend-configuration-generator",
    "kubernetes-cronjob-troubleshooting-tool",
  ],
  refs: K8S_REFS,
  run: (o) => {
    const d = o.int("startingDeadlineSeconds", 300, 0, 31_536_000);
    const notes = [
      "A run that could not start within this many seconds after its scheduled time counts as missed and is skipped.",
      "If more than 100 runs are missed (controller down, suspended) and no deadline is set, the CronJob stops scheduling with the error 'too many missed start times'; with a deadline the controller counts only misses inside the window.",
      "Values below 10 seconds can mean the Job never starts, because the controller checks about every 10 seconds.",
    ];
    if (d > 0 && d < 10) notes.push(`WARNING: ${d}s is below 10 seconds.`);
    return out(
      yamlOf([cronJobObject(o)], focus(d ? `startingDeadlineSeconds: ${d}` : "startingDeadlineSeconds: not set", notes)),
      "cronjob.yaml",
    );
  },
});
const history = mk({
  kh: "កម្មវិធីបង្កើតដែនកំណត់ប្រវត្តិនៃ Kubernetes CronJob",
  subj: ["a CronJob with job history limits and ttlSecondsAfterFinished", "CronJob ដែលមានដែនកំណត់ប្រវត្តិការងារ និង ttlSecondsAfterFinished"],
  lim: KLIM,
  opts: [K.name, K.namespace, K.schedule, K.image, K.success, K.failed, K.ttl],
  s: [{}, { successfulJobsHistoryLimit: 1, failedJobsHistoryLimit: 5, ttlSecondsAfterFinished: 3600 }],
  rel: [
    "kubernetes-cronjob-monitoring-configuration-generator",
    "kubernetes-cronjob-yaml-generator",
    "kubernetes-cronjob-troubleshooting-tool",
  ],
  refs: K8S_REFS,
  run: (o) =>
    out(
      yamlOf(
        [cronJobObject(o)],
        focus("History limits", [
          "successfulJobsHistoryLimit and failedJobsHistoryLimit keep that many finished Jobs (and their Pods and logs) for inspection.",
          "Setting a limit to 0 deletes finished Jobs at once: you lose the logs, so ship logs elsewhere first.",
          "ttlSecondsAfterFinished deletes a finished Job after the time; use it with a history limit that is not 0.",
        ]),
      ),
      "cronjob.yaml",
    ),
});
const restart = mk({
  kh: "កម្មវិធីបង្កើត Restart Policy នៃ Kubernetes CronJob",
  subj: ["a CronJob with restartPolicy OnFailure or Never", "CronJob ដែលមាន restartPolicy OnFailure ឬ Never"],
  lim: KLIM,
  opts: [K.name, K.namespace, K.schedule, K.image, K.restart, K.backoff],
  s: [{}, { restartPolicy: "Never", backoffLimit: 4 }],
  rel: [
    "kubernetes-cronjob-retry-configuration-generator",
    "kubernetes-cronjob-concurrency-policy-generator",
    "kubernetes-cronjob-troubleshooting-tool",
  ],
  refs: K8S_REFS,
  run: (o) =>
    out(
      yamlOf(
        [cronJobObject(o)],
        focus(`restartPolicy: ${o.choice("restartPolicy", ["OnFailure", "Never"], "OnFailure")}`, [
          "OnFailure restarts the failing container inside the same Pod (logs of earlier attempts are lost, fewer Pods).",
          "Never creates a new Pod for every retry, which keeps one log per attempt but can leave many Pods behind (limited by backoffLimit).",
          "Always is not allowed for a Job and is rejected by the API server.",
        ]),
      ),
      "cronjob.yaml",
    ),
});
const suspend = mk({
  kh: "កម្មវិធីបង្កើតការផ្អាក Kubernetes CronJob",
  subj: [
    "the suspend setting and kubectl commands to pause and resume a CronJob",
    "ការកំណត់ suspend និងពាក្យបញ្ជា kubectl ដើម្បីផ្អាក និងបន្ត CronJob",
  ],
  lim: KLIM,
  opts: [K.name, K.namespace, K.schedule, K.image, K.suspend],
  s: [{}, { suspend: true, name: "billing-sync", namespace: "billing" }],
  rel: [
    "kubernetes-cronjob-starting-deadline-generator",
    "kubernetes-cronjob-manual-execution-command-generator",
    "kubernetes-cronjob-yaml-generator",
  ],
  refs: K8S_REFS,
  run: (o) => {
    const n = k8sName(o, "name", "nightly-report");
    const ns = k8sName(o, "namespace", "default", 63);
    return out(
      `${yamlOf([cronJobObject(o)], "# spec.suspend: true stops NEW Jobs from being created; Jobs already running are not affected.")}\n# Pause:\n#   kubectl patch cronjob ${shq(n)} -n ${shq(ns)} -p '{"spec":{"suspend":true}}'\n# Resume:\n#   kubectl patch cronjob ${shq(n)} -n ${shq(ns)} -p '{"spec":{"suspend":false}}'\n# Runs missed while suspended are counted when you resume; see startingDeadlineSeconds.\n`,
      "cronjob-suspend.yaml",
    );
  },
});
const retry = mk({
  kh: "កម្មវិធីបង្កើតការព្យាយាមឡើងវិញនៃ Kubernetes CronJob",
  subj: [
    "a CronJob with backoffLimit, activeDeadlineSeconds and an optional podFailurePolicy",
    "CronJob ដែលមាន backoffLimit, activeDeadlineSeconds និង podFailurePolicy ស្រេចចិត្ត",
  ],
  lim: KLIM,
  opts: [
    K.name,
    K.namespace,
    K.schedule,
    K.image,
    K.backoff,
    K.activeDeadline,
    tx(
      "ignoreExitCodes",
      "",
      "podFailurePolicy: exit codes that count as success-like and are not retried or counted (comma separated, Kubernetes 1.31+, needs restartPolicy Never).",
      "podFailurePolicy៖ កូដចេញដែលមិនត្រូវព្យាយាមឡើងវិញ (ខណ្ឌដោយក្បៀស Kubernetes 1.31+ ត្រូវការ restartPolicy Never)។",
    ),
  ],
  s: [{}, { backoffLimit: 0, activeDeadlineSeconds: 600, ignoreExitCodes: "42" }],
  rel: [
    "kubernetes-cronjob-restart-policy-generator",
    "kubernetes-cronjob-concurrency-policy-generator",
    "kubernetes-cronjob-troubleshooting-tool",
  ],
  refs: K8S_REFS,
  run: (o) => {
    const codes = line(o, "ignoreExitCodes", "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    for (const c of codes) if (!/^\d{1,3}$/.test(c) || Number(c) < 1 || Number(c) > 255) fail("bBadName", { name: "ignoreExitCodes" });
    const cj = cronJobObject(o);
    if (codes.length) {
      podSpecOf(cj).restartPolicy = "Never";
      const c0 = containerOf(cj);
      jobSpecOf(cj).podFailurePolicy = {
        rules: [{ action: "Ignore", onExitCodes: { containerName: c0.name, operator: "In", values: codes.map(Number) } }],
      };
    }
    return out(
      yamlOf(
        [cj],
        focus("Retries", [
          "backoffLimit is the number of retries before the Job fails (default 6, exponential delay up to 6 minutes).",
          "activeDeadlineSeconds caps the total time of a Job including retries; after it the Job is failed and its Pods are terminated.",
          "Make the work idempotent: a retry can repeat a half-finished run.",
        ]),
      ),
      "cronjob.yaml",
    );
  },
});

const manual = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជារត់ Kubernetes CronJob ដោយដៃ",
  subj: [
    "kubectl commands to run a CronJob once now, follow it and clean up",
    "ពាក្យបញ្ជា kubectl ដើម្បីរត់ CronJob មួយដងឥឡូវនេះ តាមដានវា និងសម្អាត",
  ],
  lim: KLIM,
  opts: [
    K.name,
    K.namespace,
    tx("jobName", "", "Name of the manual Job (empty = NAME-manual-<timestamp>).", "ឈ្មោះ Job ដោយដៃ (ទទេ = NAME-manual-<timestamp>)។"),
  ],
  s: [{}, { name: "billing-sync", namespace: "billing", jobName: "billing-sync-test" }],
  rel: [
    "kubernetes-cronjob-suspend-configuration-generator",
    "kubernetes-cronjob-troubleshooting-tool",
    "kubernetes-cronjob-monitoring-configuration-generator",
  ],
  refs: K8S_REFS,
  run: (o) => {
    const n = k8sName(o, "name", "nightly-report", 52);
    const ns = k8sName(o, "namespace", "default", 63);
    const jn = line(o, "jobName", "") ? k8sName(o, "jobName", "x", 63) : `${n}-manual-$(date +%s)`;
    return out(
      `# Run once now (a copy of the CronJob's jobTemplate; it does not change the schedule)
JOB=${jn.includes("$(") ? `"${jn}"` : shq(jn)}
kubectl create job --from=cronjob/${shq(n)} "$JOB" -n ${shq(ns)}

# Follow it
kubectl wait --for=condition=complete "job/$JOB" -n ${shq(ns)} --timeout=600s
kubectl logs -n ${shq(ns)} "job/$JOB" --all-containers

# Clean up the manual Job (this deletes it and its Pods)
kubectl delete job "$JOB" -n ${shq(ns)}

# Note: a manual run ignores concurrencyPolicy, so it can overlap a scheduled run.
`,
      "cronjob-run-now.sh",
    );
  },
});

const monitoring = mk({
  kh: "កម្មវិធីបង្កើតការកំណត់ត្រួតពិនិត្យ Kubernetes CronJob",
  subj: [
    "Prometheus alert rules (kube-state-metrics) and kubectl checks for a CronJob",
    "ច្បាប់ព្រមាន Prometheus (kube-state-metrics) និងការពិនិត្យ kubectl សម្រាប់ CronJob",
  ],
  lim: lim3(
    "The rules use kube-state-metrics series (kube_cronjob_*, kube_job_*); metric names and labels depend on its version. PrometheusRule is a CRD of the Prometheus Operator.",
  ),
  opts: [
    K.name,
    K.namespace,
    tx(
      "maxAgeHours",
      "26",
      "Alert when the last successful run is older than this many hours.",
      "ជូនដំណឹងពេលការរត់ជោគជ័យចុងក្រោយចាស់ជាងចំនួនម៉ោងនេះ។",
    ),
    tx("forMinutes", "10", "Alert condition must hold this many minutes.", "លក្ខខណ្ឌព្រមានត្រូវតែនៅរយៈពេលប៉ុន្មាននាទីនេះ។"),
  ],
  s: [{}, { name: "billing-sync", namespace: "billing", maxAgeHours: "2", forMinutes: "5" }],
  rel: [
    "kubernetes-cronjob-history-limit-generator",
    "kubernetes-cronjob-manual-execution-command-generator",
    "kubernetes-cronjob-troubleshooting-tool",
  ],
  refs: K8S_REFS,
  run: (o) => {
    const n = k8sName(o, "name", "nightly-report");
    const ns = k8sName(o, "namespace", "default", 63);
    const h = Number(line(o, "maxAgeHours", "26"));
    const f = Number(line(o, "forMinutes", "10"));
    if (!Number.isFinite(h) || h <= 0 || h > 8760 || !Number.isInteger(f) || f < 0 || f > 1440) fail("bBadNumber", { name: "maxAgeHours" });
    const sel = `namespace="${ns}", cronjob="${n}"`;
    const rule = {
      apiVersion: "monitoring.coreos.com/v1",
      kind: "PrometheusRule",
      metadata: { name: `${n}-cronjob`, namespace: ns },
      spec: {
        groups: [
          {
            name: `${n}.cronjob`,
            rules: [
              {
                alert: "CronJobFailed",
                expr: `kube_job_status_failed{namespace="${ns}", job_name=~"${n}-.*"} > 0`,
                for: `${f}m`,
                labels: { severity: "warning" },
                annotations: { summary: `A Job of CronJob ${n} failed` },
              },
              {
                alert: "CronJobNotSucceeding",
                expr: `time() - kube_cronjob_status_last_successful_time{${sel}} > ${Math.round(h * 3600)}`,
                for: `${f}m`,
                labels: { severity: "critical" },
                annotations: { summary: `CronJob ${n} has not succeeded for ${h}h` },
              },
              {
                alert: "CronJobSuspended",
                expr: `kube_cronjob_spec_suspend{${sel}} == 1`,
                for: "1h",
                labels: { severity: "info" },
                annotations: { summary: `CronJob ${n} is suspended` },
              },
            ],
          },
        ],
      },
    };
    return out(
      `${yamlOf([rule])}\n# Quick checks with kubectl\n#   kubectl get cronjob ${shq(n)} -n ${shq(ns)}\n#   kubectl get jobs -n ${shq(ns)} -l app=${shq(n)} --sort-by=.metadata.creationTimestamp\n#   kubectl describe cronjob ${shq(n)} -n ${shq(ns)}\n#   kubectl get events -n ${shq(ns)} --field-selector involvedObject.name=${shq(n)}\n`,
      "cronjob-monitoring.yaml",
    );
  },
});

// ------------------------------------------------------------------------------------------------- editor, validator, analyzer, troubleshooting
const editor = mk({
  kh: "កម្មវិធីកែសម្រួល Kubernetes CronJob",
  subj: ["an edited copy of a CronJob manifest (comments and order are kept)", "ច្បាប់ចម្លងដែលបានកែនៃឯកសារ CronJob (រក្សាមតិយោបល់ និងលំដាប់)"],
  input: true,
  lim: KLIM,
  opts: [
    se("action", ["set", "delete"], "set", "Set a field to a value or delete it.", "កំណត់វាលទៅតម្លៃ ឬលុបវា។"),
    tx(
      "path",
      "spec.schedule",
      "Dot path, for example spec.schedule or spec.jobTemplate.spec.backoffLimit. Use [0] for list items: spec.jobTemplate.spec.template.spec.containers[0].image.",
      "ផ្លូវដោយចុច ឧទាហរណ៍ spec.schedule។ ប្រើ [0] សម្រាប់ធាតុបញ្ជី។",
    ),
    tx("value", "30 4 * * *", "New value as YAML (a number, true, or text).", "តម្លៃថ្មីជា YAML (លេខ true ឬអត្ថបទ)។"),
  ],
  s: [
    { input: SAMPLE_CJ, path: "spec.schedule", value: "30 4 * * *" },
    { input: SAMPLE_CJ, path: "spec.suspend", value: "true" },
  ],
  rel: ["kubernetes-cronjob-validator", "kubernetes-cronjob-yaml-generator", "kubernetes-cronjob-analyzer"],
  refs: K8S_REFS,
  run: (o, text) => {
    const t = textOf(text, "CronJob YAML");
    const docs = parseAllDocuments(t);
    const doc = docs.find((d) => isMap(d.contents) && d.get("kind") === "CronJob") ?? docs[0];
    if (!doc || doc.errors.length) fail("bBadYaml", { detail: doc?.errors[0]?.message.slice(0, 120) ?? "empty" });
    const pathText = line(o, "path", "spec.schedule", true);
    const parts: (string | number)[] = [];
    for (const seg of pathText.split(".")) {
      const m = /^([A-Za-z0-9_-]+)((?:\[\d+\])*)$/.exec(seg);
      if (!m) fail("bBadPath", { value: pathText.slice(0, 60) });
      parts.push(m[1]);
      for (const idx of m[2].matchAll(/\[(\d+)\]/g)) parts.push(Number(idx[1]));
    }
    if (["__proto__", "constructor", "prototype"].some((x) => parts.includes(x))) fail("bBadPath", { value: pathText.slice(0, 60) });
    if (o.choice("action", ["set", "delete"], "set") === "delete") doc.deleteIn(parts);
    else {
      let v: unknown;
      try {
        v = yamlParse(line(o, "value", "", true), { maxAliasCount: 0 });
      } catch {
        fail("bBadYaml", { detail: "value" });
      }
      doc.setIn(parts, v);
    }
    const res = docs.map((d) => (d === doc ? String(doc) : String(d))).join("---\n");
    return out(res, "cronjob.yaml");
  },
});

interface Issue {
  severity: "error" | "warning" | "info";
  path: string;
  message: string;
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
function scheduleProblems(s: unknown): string[] {
  if (typeof s !== "string" || s.trim() === "") return ["spec.schedule is required and must be a string"];
  if (/^(CRON_TZ|TZ)=/.test(s)) return ["CRON_TZ/TZ inside the schedule is not supported (use spec.timeZone)"];
  const t = s.trim().replace(/\s+/g, " ");
  if (t.startsWith("@"))
    return /^@(yearly|annually|monthly|weekly|daily|midnight|hourly|every\s+\S+)$/i.test(t) ? [] : [`unknown macro ${t.slice(0, 30)}`];
  const f = t.split(" ");
  if (f.length !== 5) return [`needs 5 fields, found ${f.length} (Kubernetes has no seconds or years field)`];
  return expandAll(f.map((x) => x.replace(/\?/g, "*")));
}
function expandAll(f: string[]): string[] {
  const res: string[] = [];
  f.forEach((x, i) => {
    const r = expandVixieField(x, i);
    if (typeof r === "string") res.push(r);
  });
  return res;
}
export function validateCronJob(text: string): { issues: Issue[]; cj?: Record<string, unknown> } {
  const docs = parseAllDocuments(text);
  const issues: Issue[] = [];
  const add = (severity: Issue["severity"], path: string, message: string) => issues.push({ severity, path, message });
  for (const d of docs) for (const e of d.errors) add("error", "yaml", e.message.split("\n")[0].slice(0, 160));
  const found = docs.map((d) => d.toJS({ maxAliasCount: 50 }) as unknown).find((v) => isObj(v) && v.kind === "CronJob");
  if (!isObj(found)) {
    if (!issues.length) add("error", "kind", "No document with kind: CronJob found.");
    return { issues };
  }
  const cj = found;
  if (cj.apiVersion !== "batch/v1")
    add("error", "apiVersion", `apiVersion is ${String(cj.apiVersion)}; use batch/v1 (batch/v1beta1 was removed in Kubernetes 1.25).`);
  const meta = isObj(cj.metadata) ? cj.metadata : {};
  const name = meta.name;
  if (typeof name !== "string" || name === "") add("error", "metadata.name", "metadata.name is required.");
  else if (name.length > 52) add("error", "metadata.name", "CronJob names are limited to 52 characters (the controller appends 11).");
  else if (!/^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/.test(name))
    add("error", "metadata.name", "Name must be lower-case letters, digits, '-' and '.' and start and end with a letter or digit.");
  const spec = isObj(cj.spec) ? cj.spec : {};
  for (const p of scheduleProblems(spec.schedule)) add("error", "spec.schedule", p);
  if (spec.timeZone !== undefined) {
    if (typeof spec.timeZone !== "string" || !validZone(spec.timeZone)) add("error", "spec.timeZone", "Not a valid IANA time zone name.");
    else if (spec.timeZone === "") add("error", "spec.timeZone", "Empty timeZone is invalid.");
  }
  if (spec.concurrencyPolicy !== undefined && !["Allow", "Forbid", "Replace"].includes(String(spec.concurrencyPolicy)))
    add("error", "spec.concurrencyPolicy", "Must be Allow, Forbid or Replace.");
  const sd = spec.startingDeadlineSeconds;
  if (sd !== undefined) {
    if (typeof sd !== "number" || !Number.isInteger(sd) || sd < 0)
      add("error", "spec.startingDeadlineSeconds", "Must be a non-negative integer.");
    else if (sd < 10) add("warning", "spec.startingDeadlineSeconds", "Below 10 seconds the Job may never start (controller sync period).");
  }
  for (const k of ["successfulJobsHistoryLimit", "failedJobsHistoryLimit"])
    if (spec[k] !== undefined && (typeof spec[k] !== "number" || (spec[k] as number) < 0))
      add("error", `spec.${k}`, "Must be a non-negative integer.");
  if (spec.suspend !== undefined && typeof spec.suspend !== "boolean") add("error", "spec.suspend", "Must be true or false.");
  const jt = isObj(spec.jobTemplate) && isObj(spec.jobTemplate.spec) ? spec.jobTemplate.spec : undefined;
  if (!jt) add("error", "spec.jobTemplate.spec", "jobTemplate.spec is required.");
  else {
    if (jt.backoffLimit !== undefined && (typeof jt.backoffLimit !== "number" || jt.backoffLimit < 0))
      add("error", "backoffLimit", "Must be a non-negative integer.");
    if (jt.activeDeadlineSeconds !== undefined && (typeof jt.activeDeadlineSeconds !== "number" || jt.activeDeadlineSeconds < 1))
      add("error", "activeDeadlineSeconds", "Must be a positive integer.");
    const pod = isObj(jt.template) && isObj(jt.template.spec) ? jt.template.spec : undefined;
    if (!pod) add("error", "spec.jobTemplate.spec.template.spec", "Pod template spec is required.");
    else {
      if (!["OnFailure", "Never"].includes(String(pod.restartPolicy)))
        add("error", "restartPolicy", "restartPolicy must be OnFailure or Never in a Job (it is required and Always is invalid).");
      const cs = Array.isArray(pod.containers) ? pod.containers : [];
      if (cs.length === 0) add("error", "containers", "At least one container is required.");
      cs.forEach((c, i) => {
        if (!isObj(c)) return;
        if (typeof c.name !== "string" || !c.name) add("error", `containers[${i}].name`, "Container name is required.");
        if (typeof c.image !== "string" || !c.image) add("error", `containers[${i}].image`, "Container image is required.");
        else if (/:latest$/.test(c.image) || !/[:@]/.test(c.image.split("/").pop() ?? ""))
          add("warning", `containers[${i}].image`, "Image has no pinned tag or digest (or uses :latest).");
        if (!isObj(c.resources)) add("info", `containers[${i}].resources`, "No resources: the Pod is BestEffort and may be evicted first.");
        if (!isObj(c.securityContext))
          add("info", `containers[${i}].securityContext`, "No securityContext: consider runAsNonRoot and allowPrivilegeEscalation: false.");
      });
    }
  }
  if (spec.concurrencyPolicy === undefined) add("info", "spec.concurrencyPolicy", "Not set: the default is Allow (runs may overlap).");
  if (spec.timeZone === undefined)
    add("info", "spec.timeZone", "Not set: the schedule uses the kube-controller-manager time zone (usually UTC).");
  return { issues, cj };
}
const validator = mk({
  kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Kubernetes CronJob",
  subj: ["a validation report for a CronJob manifest", "របាយការណ៍ផ្ទៀងផ្ទាត់សម្រាប់ឯកសារ CronJob"],
  input: true,
  lim: lim3(
    "It checks the fields documented for batch/v1 CronJob; the API server may reject more (admission webhooks, quotas). Confirm with kubectl apply --dry-run=server.",
  ),
  s: [{ input: SAMPLE_CJ }, { input: BAD_CJ }],
  rel: ["kubernetes-cronjob-analyzer", "kubernetes-cronjob-yaml-generator", "kubernetes-cronjob-troubleshooting-tool"],
  refs: K8S_REFS,
  run: (_o, text) => {
    const r = validateCronJob(textOf(text, "CronJob YAML"));
    return {
      valid: r.issues.every((i) => i.severity !== "error"),
      errors: r.issues.filter((i) => i.severity === "error").length,
      warnings: r.issues.filter((i) => i.severity === "warning").length,
      issues: r.issues,
    };
  },
});

const analyzer = mk({
  kh: "កម្មវិធីវិភាគ Kubernetes CronJob",
  subj: [
    "an analysis of a CronJob: effective behaviour of schedule, overlap, missed runs, retries and cleanup",
    "ការវិភាគ CronJob៖ ឥរិយាបថជាក់ស្តែងនៃកាលវិភាគ ការត្រួតគ្នា ការរត់ដែលខកខាន ការព្យាយាមឡើងវិញ និងការសម្អាត",
  ],
  input: true,
  lim: lim3(
    "Runs per day and the shortest gap come from the minute and hour fields only; the day, month and weekday fields are not combined. Use the Cron Execution Calculators for exact times.",
  ),
  s: [
    { input: SAMPLE_CJ },
    {
      input: SAMPLE_CJ.replace('"0 2 * * *"', '"*/5 * * * *"')
        .replace("concurrencyPolicy: Forbid", "concurrencyPolicy: Allow\n  startingDeadlineSeconds: 30")
        .replace("backoffLimit: 2", "backoffLimit: 6\n      activeDeadlineSeconds: 900"),
    },
  ],
  rel: ["kubernetes-cronjob-validator", "kubernetes-cronjob-concurrency-policy-generator", "kubernetes-cronjob-troubleshooting-tool"],
  refs: K8S_REFS,
  run: (_o, text) => {
    const r = validateCronJob(textOf(text, "CronJob YAML"));
    if (!r.cj) return { analyzed: false, issues: r.issues };
    const spec = r.cj.spec as Record<string, unknown>;
    const sched = String(spec.schedule ?? "")
      .trim()
      .replace(/\s+/g, " ");
    const f = sched.split(" ");
    let runs: number | null = null;
    let gap: number | null = null;
    if (f.length === 5) {
      const m = expandVixieField(f[0].replace(/\?/g, "*"), 0);
      const h = expandVixieField(f[1].replace(/\?/g, "*"), 1);
      if (typeof m !== "string" && typeof h !== "string") {
        runs = m.length * h.length;
        const times = h.flatMap((hh) => m.map((mm) => hh * 60 + mm)).sort((a, b) => a - b);
        gap = times.length > 1 ? Math.min(...times.slice(1).map((t, i) => t - times[i]), 1440 - times[times.length - 1] + times[0]) : 1440;
      }
    }
    const jt = (spec.jobTemplate as Record<string, Record<string, unknown>>).spec ?? {};
    const ad = jt.activeDeadlineSeconds as number | undefined;
    const policy = String(spec.concurrencyPolicy ?? "Allow");
    const notes: string[] = [];
    if (gap !== null && ad !== undefined && ad > gap * 60)
      notes.push(
        `activeDeadlineSeconds (${ad}s) is longer than the shortest gap between runs (${gap} min): with ${policy} runs can overlap or be skipped.`,
      );
    if (gap !== null && gap < 5 && policy === "Allow")
      notes.push("Frequent schedule with Allow: a slow Job lets runs pile up; consider Forbid.");
    if (spec.startingDeadlineSeconds === undefined)
      notes.push(
        "No startingDeadlineSeconds: after more than 100 missed runs the CronJob stops scheduling ('too many missed start times').",
      );
    if (spec.successfulJobsHistoryLimit === 0 && spec.failedJobsHistoryLimit === 0)
      notes.push("Both history limits are 0: finished Jobs and their logs vanish at once.");
    return {
      schedule: sched,
      timeZone: spec.timeZone ?? "controller time zone (usually UTC)",
      runsPerMatchingDay: runs,
      shortestGapMinutes: gap,
      concurrencyPolicy: policy,
      overlapBehaviour:
        { Allow: "runs may overlap", Forbid: "a due run is skipped while the previous runs", Replace: "the running Job is replaced" }[
          policy
        ] ?? "unknown",
      retries: { backoffLimit: jt.backoffLimit ?? "6 (default)", activeDeadlineSeconds: ad ?? "none" },
      cleanup: {
        successfulJobsHistoryLimit: spec.successfulJobsHistoryLimit ?? "3 (default)",
        failedJobsHistoryLimit: spec.failedJobsHistoryLimit ?? "1 (default)",
        ttlSecondsAfterFinished: jt.ttlSecondsAfterFinished ?? "none",
      },
      suspended: spec.suspend === true,
      notes,
      validation: r.issues.filter((i) => i.severity !== "info"),
    };
  },
});

const RULES: Rule[] = [
  {
    id: "missed",
    re: /Cannot determine if job needs to be started: too many missed start time|too many missed start times/i,
    cause:
      "More than 100 runs were missed, so the controller stopped scheduling this CronJob (controller down, cluster paused or schedule too frequent with suspend).",
    fix: "Set startingDeadlineSeconds so only recent misses count, then delete/recreate or patch the CronJob.",
  },
  {
    id: "forbid",
    re: /(Skipped|skipping) (run|job).*(concurrency|Forbid|still active)|JobAlreadyActive|Not starting job .* because prior execution is still running/i,
    cause: "concurrencyPolicy is Forbid and the previous Job is still running, so this run was skipped.",
    fix: "Make the Job faster, lengthen the interval, or use Replace if replacing is safe.",
  },
  {
    id: "image-pull",
    re: /(ErrImagePull|ImagePullBackOff|Failed to pull image|manifest unknown)/i,
    cause: "The image cannot be pulled (name, tag, registry credentials).",
    fix: "Check the image reference and imagePullSecrets.",
  },
  {
    id: "oom",
    re: /(OOMKilled|Exit Code:\s*137)/i,
    cause: "The container was killed for exceeding its memory limit (or by a SIGKILL).",
    fix: "Raise the memory limit or reduce memory use.",
  },
  {
    id: "backoff",
    re: /(BackoffLimitExceeded|Job has reached the specified backoff limit)/i,
    cause: "The Job failed more times than backoffLimit allows.",
    fix: "Read the logs of the failed Pods: kubectl logs job/NAME; fix the command.",
  },
  {
    id: "deadline",
    re: /DeadlineExceeded|Job was active longer than specified deadline/i,
    cause: "activeDeadlineSeconds expired and the Job was stopped.",
    fix: "Raise activeDeadlineSeconds or speed up the work.",
  },
  {
    id: "quota",
    re: /(exceeded quota|forbidden: exceeded quota)/i,
    cause: "A ResourceQuota blocks new Pods.",
    fix: "Free resources or raise the quota; add requests/limits that the quota requires.",
  },
  {
    id: "unschedulable",
    re: /(FailedScheduling|Insufficient (cpu|memory)|0\/\d+ nodes are available)/i,
    cause: "No node can run the Pod (resources, taints, affinity).",
    fix: "Lower requests, add capacity or fix tolerations/nodeSelector.",
  },
  {
    id: "suspended",
    re: /Suspend:\s+True|suspend: true/i,
    cause: "The CronJob is suspended: no new Jobs are created.",
    fix: 'kubectl patch cronjob NAME -p \'{"spec":{"suspend":false}}\'.',
  },
  {
    id: "forbidden",
    re: /(cannot create resource "jobs"|forbidden: User .* cannot|serviceaccount .* not found)/i,
    cause: "RBAC or service account problem.",
    fix: "Check the service account and Role bindings.",
  },
  {
    id: "config",
    re: /(CreateContainerConfigError|secret .* not found|configmap .* not found)/i,
    cause: "A referenced Secret or ConfigMap is missing.",
    fix: "Create it in the same namespace before the run.",
  },
  {
    id: "tz",
    re: /(unknown time zone|invalid timeZone|timeZone .* invalid)/i,
    cause: "spec.timeZone is not a valid IANA name or the cluster is older than 1.27.",
    fix: "Use a name such as Asia/Phnom_Penh; upgrade or use UTC schedules.",
  },
  {
    id: "never-ran",
    re: /Last Schedule Time:\s+<none>|Last Schedule:\s+<unset>/i,
    cause: "The CronJob has never been scheduled.",
    fix: "Check the schedule, the time zone, suspend and the controller.",
  },
  {
    id: "schema",
    re: /(unknown field|strict decoding error|error validating)/i,
    cause: "The manifest contains a field the API does not know (typo or wrong apiVersion).",
    fix: "Fix the field name; run kubectl explain cronjob.spec.",
  },
];
const trouble = mk({
  kh: "ឧបករណ៍ដោះស្រាយបញ្ហា Kubernetes CronJob",
  subj: [
    "likely causes found in pasted kubectl describe cronjob, events or Pod text",
    "មូលហេតុដែលអាចកើតមានដែលរកឃើញក្នុងអត្ថបទ kubectl describe cronjob ព្រឹត្តិការណ៍ ឬ Pod ដែលបានបិទភ្ជាប់",
  ],
  input: true,
  lim: lim3(
    "It matches known message patterns and shows the line it matched. It cannot see your cluster, so it can miss a cause and never proves one.",
  ),
  s: [
    {
      input:
        "Name: nightly-report\nSuspend: False\nConcurrency Policy: Forbid\nLast Schedule Time: <none>\nEvents:\n  Warning FailedNeedsStart Cannot determine if job needs to be started: too many missed start time (> 100). Set or decrease .spec.startingDeadlineSeconds or check clock skew\n",
    },
    {
      input:
        'Warning Failed pod/x-123 Failed to pull image "registry/x:1": ErrImagePull\nState: Terminated Reason: OOMKilled Exit Code: 137\n',
    },
  ],
  rel: [
    "kubernetes-cronjob-validator",
    "kubernetes-cronjob-starting-deadline-generator",
    "kubernetes-cronjob-manual-execution-command-generator",
  ],
  refs: K8S_REFS,
  run: (_o, text) => troubleReport(textOf(text, "kubectl output"), RULES, "Kubernetes CronJob"),
});

void analyzeText;
void Document;
void stringify;
void nu;
void k8sSchedule;
void REL;

export const kubernetesTools: Record<string, CronTool> = {
  "kubernetes-cronjob-editor": editor,
  "kubernetes-cronjob-validator": validator,
  "kubernetes-cronjob-analyzer": analyzer,
  "kubernetes-cronjob-yaml-generator": generator,
  "kubernetes-cronjob-resource-limit-generator": resources,
  "kubernetes-cronjob-environment-generator": environment,
  "kubernetes-cronjob-secret-configuration-generator": secretCfg,
  "kubernetes-cronjob-configmap-generator": configmap,
  "kubernetes-cronjob-volume-configuration-generator": volume,
  "kubernetes-cronjob-concurrency-policy-generator": concurrency,
  "kubernetes-cronjob-starting-deadline-generator": deadline,
  "kubernetes-cronjob-history-limit-generator": history,
  "kubernetes-cronjob-restart-policy-generator": restart,
  "kubernetes-cronjob-suspend-configuration-generator": suspend,
  "kubernetes-cronjob-retry-configuration-generator": retry,
  "kubernetes-cronjob-manual-execution-command-generator": manual,
  "kubernetes-cronjob-monitoring-configuration-generator": monitoring,
  "kubernetes-cronjob-troubleshooting-tool": trouble,
};
