/* Docker Tools: one generator per Docker CLI subcommand, defined as data (see core/cmdgen.ts). Destructive ones carry a read-only preview and never add a force flag. (part 1 of 2) */
import { NAME_RE } from "./commands-p1";
import { type CmdDef } from "../core/cmdgen";

export const CLI = ["cli-reference"];
export const W = (en: string, kh: string) => [en, kh] as const;

export const DPart1: Record<string, CmdDef> = {
  "docker-start-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Start",
    sub: ["start"],
    what: W("starts one or more stopped containers", "ចាប់ផ្តើម container ដែលបានឈប់មួយ ឬច្រើន"),
    use: W(
      "Use it to bring stopped containers back, optionally attached to their output.",
      "ប្រើដើម្បីនាំ container ដែលបានឈប់ត្រឡប់មកវិញ ដោយអាចភ្ជាប់ទៅលទ្ធផលរបស់វា។",
    ),
    opts: ["containers", "interactive"],
    over: { interactive: { flag: "--interactive" } },
    extra: {
      attach: {
        kind: "b",
        flag: "--attach",
        def: false,
        en: "Attach STDOUT/STDERR and forward signals.",
        kh: "ភ្ជាប់ STDOUT/STDERR ហើយបញ្ជូនសញ្ញា។",
      },
    },
    samples: [
      { containers: "web", interactive: false },
      { containers: "web db", interactive: true },
    ],
    rel: ["docker-stop-command-generator", "docker-restart-command-generator", "docker-ps-command-generator"],
    refs: CLI,
  },
  "docker-stop-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Stop",
    sub: ["stop"],
    what: W("stops containers with SIGTERM, then SIGKILL after the timeout", "បញ្ឈប់ container ដោយ SIGTERM បន្ទាប់មក SIGKILL បន្ទាប់ពីអស់ពេល"),
    use: W(
      "Use it for a clean shutdown; raise the timeout for applications that flush data on exit.",
      "ប្រើសម្រាប់ការបិទដោយស្អាត បង្កើនពេលសម្រាប់កម្មវិធីដែលសរសេរទិន្នន័យពេលចេញ។",
    ),
    opts: ["containers", "time", "signal"],
    over: { time: { def: "10" }, signal: { def: "" } },
    preview: (v) => [`docker ps --filter name=${String(v.containers).split(/[\s,]+/)[0] || "NAME"}`],
    danger: true,
    samples: [
      { containers: "web", time: "30", signal: "" },
      { containers: "web db", time: "60", signal: "SIGINT" },
    ],
    rel: ["docker-start-command-generator", "docker-container-graceful-shutdown-configuration-generator", "docker-kill-command-generator"],
    refs: CLI,
  },
  "docker-restart-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Restart",
    sub: ["restart"],
    what: W("restarts containers (stop, then start)", "ចាប់ផ្តើម container ឡើងវិញ (បញ្ឈប់ បន្ទាប់មកចាប់ផ្តើម)"),
    use: W(
      "Use it after a configuration or image change that needs a fresh process.",
      "ប្រើបន្ទាប់ពីការផ្លាស់ប្តូរការកំណត់ ឬរូបភាពដែលត្រូវការដំណើរការថ្មី។",
    ),
    opts: ["containers", "time", "signal"],
    over: { time: { def: "10" }, signal: { def: "" } },
    preview: (v) => [`docker ps --filter name=${String(v.containers).split(/[\s,]+/)[0] || "NAME"}`],
    danger: true,
    samples: [
      { containers: "web", time: "10", signal: "" },
      { containers: "api worker", time: "30", signal: "SIGTERM" },
    ],
    rel: ["docker-stop-command-generator", "docker-compose-restart-policy-generator", "docker-container-restart-policy-analyzer"],
    refs: CLI,
  },
  "docker-kill-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Kill",
    sub: ["kill"],
    what: W("sends a signal (SIGKILL by default) to the main process at once", "ផ្ញើសញ្ញា (លំនាំដើម SIGKILL) ទៅដំណើរការមេភ្លាមៗ"),
    use: W(
      "Use it only when docker stop does not end a stuck container; data in memory is lost.",
      "ប្រើតែនៅពេល docker stop មិនបញ្ចប់ container ដែលជាប់គាំង៖ ទិន្នន័យក្នុងមេម៉ូរីនឹងបាត់។",
    ),
    opts: ["containers", "signal"],
    over: { signal: { def: "SIGKILL", flag: "--signal" } },
    preview: (v) => [
      `docker ps --filter name=${String(v.containers).split(/[\s,]+/)[0] || "NAME"}`,
      `docker inspect --format '{{.State.Status}} {{.State.Pid}}' ${String(v.containers).split(/[\s,]+/)[0] || "NAME"}`,
    ],
    danger: true,
    samples: [
      { containers: "stuck-job", signal: "SIGKILL" },
      { containers: "web", signal: "SIGHUP" },
    ],
    rel: ["docker-stop-command-generator", "docker-container-exit-code-analyzer", "docker-wait-command-generator"],
    refs: CLI,
  },
  "docker-pause-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Pause",
    sub: ["pause"],
    what: W("freezes all processes in the containers with the cgroup freezer", "បង្កក់ដំណើរការទាំងអស់ក្នុង container ដោយ cgroup freezer"),
    use: W(
      "Use it to take a consistent snapshot or to stop CPU use briefly without stopping the container.",
      "ប្រើដើម្បីថតរូបភាពស្របគ្នា ឬបញ្ឈប់ការប្រើ CPU ជាបណ្តោះអាសន្នដោយមិនបញ្ឈប់ container។",
    ),
    opts: ["containers"],
    samples: [{ containers: "db" }, { containers: "web api" }],
    rel: ["docker-unpause-command-generator", "docker-commit-command-generator", "docker-export-command-generator"],
    refs: CLI,
  },
  "docker-unpause-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Unpause",
    sub: ["unpause"],
    what: W("resumes the processes of paused containers", "បន្តដំណើរការនៃ container ដែលបានផ្អាក"),
    use: W("Use it after docker pause.", "ប្រើបន្ទាប់ពី docker pause។"),
    opts: ["containers"],
    samples: [{ containers: "db" }, { containers: "web api" }],
    rel: ["docker-pause-command-generator", "docker-start-command-generator", "docker-ps-command-generator"],
    refs: CLI,
  },
  "docker-exec-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Exec",
    sub: ["exec"],
    what: W("runs a command inside a running container", "ដំណើរការពាក្យបញ្ជាក្នុង container ដែលកំពុងរត់"),
    use: W(
      "Use it for a shell, a one-off task or a database client inside a container.",
      "ប្រើសម្រាប់ shell ការងារម្តង ឬកម្មវិធីភ្ជាប់មូលដ្ឋានទិន្នន័យក្នុង container។",
    ),
    opts: ["interactive", "tty", "detach", "user", "workdir", "env", "privileged", "container", "command"],
    over: { interactive: { def: true }, tty: { def: true }, command: { def: "sh" } },
    notes: (v) => (v.privileged === true ? ["WARNING: --privileged gives the command nearly full access to the host"] : []),
    samples: [
      { container: "web", command: "sh", interactive: true, tty: true },
      { container: "db", command: "psql -U postgres", user: "postgres", env: "PGDATABASE=app", interactive: true, tty: true },
    ],
    rel: ["docker-attach-command-generator", "docker-logs-command-generator", "docker-cp-command-generator"],
    refs: CLI,
  },
  "docker-attach-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Attach",
    sub: ["attach"],
    what: W("attaches your terminal to the main process of a running container", "ភ្ជាប់ស្ថានីយរបស់អ្នកទៅដំណើរការមេនៃ container ដែលកំពុងរត់"),
    use: W(
      "Use it to watch the main process; prefer docker exec for a shell, because Ctrl-C can stop the container.",
      "ប្រើដើម្បីមើលដំណើរការមេ ចូលចិត្ត docker exec សម្រាប់ shell ព្រោះ Ctrl-C អាចបញ្ឈប់ container។",
    ),
    opts: ["noStdin", "sigProxyOff", "detachKeys", "container"],
    notes: (v) =>
      v.sigProxyOff === true
        ? []
        : ["Ctrl-C is proxied to the container and may stop it; detach with Ctrl-p Ctrl-q (or set the detach keys)"],
    samples: [
      { container: "web", noStdin: true },
      { container: "app", detachKeys: "ctrl-x", sigProxyOff: true },
    ],
    rel: ["docker-exec-command-generator", "docker-logs-command-generator", "docker-stop-command-generator"],
    refs: CLI,
  },
  "docker-inspect-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Inspect",
    sub: ["inspect"],
    what: W(
      "prints the low-level JSON of containers, images, networks and other objects",
      "បោះពុម្ព JSON កម្រិតទាបនៃ container រូបភាព បណ្តាញ និងវត្ថុផ្សេងៗ",
    ),
    use: W(
      "Use it with a Go template to read one field, or save the JSON and paste it into the Container Inspect tools.",
      "ប្រើជាមួយ Go template ដើម្បីអានវាលមួយ ឬរក្សាទុក JSON ហើយបិទភ្ជាប់ក្នុងឧបករណ៍ Container Inspect។",
    ),
    opts: ["format", "size", "type", "containers"],
    over: { containers: { en: "Names or ids of the objects to inspect.", kh: "ឈ្មោះ ឬលេខសម្គាល់នៃវត្ថុដែលត្រូវ inspect។" } },
    samples: [
      { containers: "web", format: "{{.State.Status}}", size: false, type: "container" },
      { containers: "web", format: "", size: true, type: "" },
    ],
    rel: ["docker-container-inspect-json-viewer", "docker-container-inspect-json-analyzer", "docker-image-metadata-viewer"],
    refs: CLI,
  },
  "docker-logs-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Logs",
    sub: ["logs"],
    what: W("fetches the logs of a container", "ទាញយកកំណត់ហេតុរបស់ container"),
    use: W(
      "Use it to follow output, limit it to recent lines or a time window, and add timestamps.",
      "ប្រើដើម្បីតាមដានលទ្ធផល កំណត់ទៅបន្ទាត់ថ្មីៗ ឬចន្លោះពេល និងបន្ថែមត្រាពេលវេលា។",
    ),
    opts: ["follow", "tail", "since", "until", "timestamps", "details", "container"],
    over: { follow: { def: false } },
    lim: W(
      "Logs are available only for the json-file, local and journald drivers; a container that was removed has no logs.",
      "កំណត់ហេតុអាចមានតែសម្រាប់ driver json-file local និង journald ប៉ុណ្ណោះ container ដែលបានលុបគ្មានកំណត់ហេតុទេ។",
    ),
    samples: [
      { container: "web", follow: true, tail: "100", since: "", until: "", timestamps: true, details: false },
      { container: "api", follow: false, tail: "all", since: "30m", until: "", timestamps: false, details: false },
    ],
    rel: ["docker-compose-command-generator", "docker-stats-command-generator", "docker-container-exit-code-analyzer"],
    refs: ["logging", ...CLI],
  },
  "docker-stats-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Stats",
    sub: ["stats"],
    what: W("shows a live stream of CPU, memory, network and block I/O use", "បង្ហាញស្ទ្រីមផ្ទាល់នៃការប្រើ CPU មេម៉ូរី បណ្តាញ និង block I/O"),
    use: W("Use it to measure real use before you set limits.", "ប្រើដើម្បីវាស់ការប្រើពិតប្រាកដមុនកំណត់ដែនកំណត់។"),
    opts: ["noStream", "all", "noTrunc", "format", "containers"],
    over: {
      containers: {
        def: "",
        en: "Containers to show (empty: every running container).",
        kh: "container ដែលត្រូវបង្ហាញ (ទទេ៖ គ្រប់ container ដែលកំពុងរត់)។",
      },
    },
    samples: [
      { containers: "", noStream: true, all: false, noTrunc: false, format: "table {{.Name}}\\t{{.CPUPerc}}\\t{{.MemUsage}}" },
      { containers: "web api", noStream: false, all: false, noTrunc: false, format: "" },
    ],
    rel: ["docker-container-memory-limit-calculator", "docker-container-cpu-limit-calculator", "docker-compose-resource-limit-generator"],
    refs: ["resource-constraints", ...CLI],
  },
  "docker-top-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Top",
    sub: ["top"],
    what: W("lists the processes running in a container", "រាយដំណើរការដែលកំពុងរត់ក្នុង container"),
    use: W(
      "Use it to see what runs inside without opening a shell; ps options such as aux are allowed.",
      "ប្រើដើម្បីមើលអ្វីដែលរត់ខាងក្នុងដោយមិនបើក shell អនុញ្ញាតជម្រើស ps ដូចជា aux។",
    ),
    opts: ["container", "command"],
    over: { command: { en: "ps options (for example aux or -ef).", kh: "ជម្រើស ps (ឧទាហរណ៍ aux ឬ -ef)។", def: "" } },
    samples: [
      { container: "web", command: "" },
      { container: "web", command: "aux" },
    ],
    rel: ["docker-stats-command-generator", "docker-exec-command-generator", "docker-container-pid-limit-generator"],
    refs: CLI,
  },
  "docker-ps-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker PS",
    sub: ["ps"],
    what: W("lists containers with filters, formats and sizes", "រាយ container ជាមួយតម្រង ទម្រង់ និងទំហំ"),
    use: W(
      "Use it to find containers by status, name or label, or to print only ids for scripts.",
      "ប្រើដើម្បីរក container តាមស្ថានភាព ឈ្មោះ ឬស្លាក ឬបោះពុម្ពតែលេខសម្គាល់សម្រាប់ស្គ្រីប។",
    ),
    opts: ["all", "filter", "format", "last", "size", "noTrunc", "quiet"],
    samples: [
      {
        all: true,
        filter: "status=exited\nlabel=app=api",
        format: "table {{.Names}}\\t{{.Status}}",
        last: "",
        size: false,
        noTrunc: false,
        quiet: false,
      },
      { all: false, filter: "", format: "", last: "5", size: true, noTrunc: false, quiet: false },
    ],
    rel: ["docker-inspect-command-generator", "docker-stats-command-generator", "docker-container-status-analyzer"],
    refs: CLI,
  },
  "docker-cp-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker CP",
    sub: ["cp"],
    what: W("copies files between a container and the host", "ចម្លងឯកសាររវាង container និងម៉ាស៊ីន"),
    use: W(
      "Use it to pull a log or config out of a container or push a file in; one side must be container:path.",
      "ប្រើដើម្បីទាញកំណត់ហេតុ ឬ config ចេញពី container ឬរុញឯកសារចូល ម្ខាងត្រូវតែជា container:path។",
    ),
    opts: ["archive", "followLink", "source", "destination"],
    extra: {
      source: {
        kind: "p",
        type: "text",
        def: "web:/var/log/app.log",
        en: "Source: a host path or container:path.",
        kh: "ប្រភព៖ ផ្លូវម៉ាស៊ីន ឬ container:path។",
        check: (x) => (x === "" ? "required" : null),
      },
      destination: {
        kind: "p",
        type: "text",
        def: "./app.log",
        en: "Destination: a host path or container:path.",
        kh: "គោលដៅ៖ ផ្លូវម៉ាស៊ីន ឬ container:path។",
        check: (x) => (x === "" ? "required" : null),
      },
    },
    notes: (v) =>
      String(v.source).includes(":") === String(v.destination).includes(":")
        ? ["WARNING: exactly one side should be container:path (docker cp does not copy host to host or container to container)"]
        : [],
    lim: W(
      "On Windows a host path with a drive letter such as C:\\data looks like container:path to docker cp: use a relative path or the WSL form /mnt/c/data.",
      "លើ Windows ផ្លូវម៉ាស៊ីនដែលមានអក្សរដ្រាយដូចជា C:\\data មើលទៅដូច container:path សម្រាប់ docker cp៖ ប្រើផ្លូវទាក់ទង ឬទម្រង់ WSL /mnt/c/data។",
    ),
    samples: [
      { source: "web:/var/log/nginx/error.log", destination: "./error.log", archive: false, followLink: false },
      { source: "./app.conf", destination: "web:/etc/app/app.conf", archive: true, followLink: false },
    ],
    rel: ["docker-exec-command-generator", "docker-diff-command-generator", "docker-container-backup-command-generator"],
    refs: CLI,
  },
  "docker-diff-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Diff",
    sub: ["diff"],
    what: W(
      "lists files added (A), changed (C) or deleted (D) in a container filesystem since it started",
      "រាយឯកសារដែលបានបន្ថែម (A) ផ្លាស់ប្តូរ (C) ឬលុប (D) ក្នុងប្រព័ន្ធឯកសារ container ចាប់តាំងពីវាចាប់ផ្តើម",
    ),
    use: W("Use it to find out what a container writes outside its volumes.", "ប្រើដើម្បីរកមើលអ្វីដែល container សរសេរក្រៅ volume របស់វា។"),
    opts: ["container"],
    samples: [{ container: "web" }, { container: "db" }],
    rel: ["docker-commit-command-generator", "docker-cp-command-generator", "docker-compose-volume-generator"],
    refs: CLI,
  },
  "docker-wait-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Wait",
    sub: ["wait"],
    what: W("blocks until containers stop, then prints their exit codes", "រង់ចាំរហូតដល់ container ឈប់ បន្ទាប់មកបោះពុម្ពកូដចេញរបស់វា"),
    use: W(
      "Use it in scripts that must continue only after a job container finishes.",
      "ប្រើក្នុងស្គ្រីបដែលត្រូវបន្តតែបន្ទាប់ពី container ការងារបញ្ចប់។",
    ),
    opts: ["containers"],
    samples: [{ containers: "migrate" }, { containers: "job-a job-b" }],
    rel: ["docker-container-exit-code-analyzer", "docker-kill-command-generator", "docker-logs-command-generator"],
    refs: CLI,
  },
  "docker-commit-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Commit",
    sub: ["commit"],
    what: W("creates an image from a container's current state", "បង្កើតរូបភាពពីស្ថានភាពបច្ចុប្បន្នរបស់ container"),
    use: W(
      "Use it for a quick debugging snapshot; build images with a Dockerfile for anything you will keep.",
      "ប្រើសម្រាប់រូបថតបំបាត់កំហុសរហ័ស បង្កើតរូបភាពដោយ Dockerfile សម្រាប់អ្វីដែលអ្នកនឹងរក្សា។",
    ),
    opts: ["message", "author", "change", "pauseOff", "container", "repository"],
    extra: {
      repository: {
        kind: "p",
        type: "text",
        def: "myapp:debug-snapshot",
        en: "New image name and tag.",
        kh: "ឈ្មោះរូបភាពថ្មី និង tag។",
        check: (x) => (x === "" ? "required" : null),
      },
    },
    notes: () => [
      "a committed image is not reproducible and may contain secrets that were in the container: do not push it to a public registry",
    ],
    samples: [
      { container: "web", repository: "myapp:debug-snapshot", message: "debug state", author: "", change: "ENV DEBUG=1", pauseOff: false },
      {
        container: "db",
        repository: "registry.example.com/team/db:snap",
        message: "",
        author: "Dev <dev@example.com>",
        change: "",
        pauseOff: true,
      },
    ],
    rel: ["docker-export-command-generator", "docker-image-tag-generator", "docker-image-backup-command-generator"],
    refs: CLI,
  },
  "docker-rename-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Rename",
    sub: ["rename"],
    what: W("renames a container", "ប្តូរឈ្មោះ container"),
    use: W(
      "Use it to fix a name without recreating the container; Compose service names keep working only through their own labels.",
      "ប្រើដើម្បីកែឈ្មោះដោយមិនបង្កើត container ឡើងវិញ៖ ឈ្មោះសេវា Compose ដំណើរការបានតែតាមរយៈស្លាករបស់វាប៉ុណ្ណោះ។",
    ),
    opts: ["container", "newName"],
    extra: {
      newName: {
        kind: "p",
        type: "text",
        def: "web-old",
        en: "The new name.",
        kh: "ឈ្មោះថ្មី។",
        check: (x) => (x !== "" && NAME_RE.test(x) ? null : "names may contain letters, digits, _ . - only"),
      },
    },
    samples: [
      { container: "web", newName: "web-old" },
      { container: "e1f2a3b4c5d6", newName: "api-v2" },
    ],
    rel: ["docker-container-name-generator", "docker-ps-command-generator", "docker-inspect-command-generator"],
    refs: CLI,
  },
  "docker-update-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Update",
    sub: ["update"],
    what: W(
      "changes resource limits and the restart policy of running containers without recreating them",
      "ប្តូរដែនកំណត់ធនធាន និងគោលនយោបាយចាប់ផ្តើមឡើងវិញនៃ container ដែលកំពុងរត់ ដោយមិនបង្កើតឡើងវិញ",
    ),
    use: W(
      "Use it to raise a memory limit or change a restart policy on a live container.",
      "ប្រើដើម្បីបង្កើនដែនកំណត់មេម៉ូរី ឬប្តូរគោលនយោបាយចាប់ផ្តើមឡើងវិញលើ container ផ្ទាល់។",
    ),
    opts: ["cpus", "memory", "memoryReservation", "memorySwap", "pidsLimit", "cpuShares", "restartPolicy", "containers"],
    lim: W(
      "Setting memory below current use can get the process killed; --memory-swap must be set with or after --memory. The change is lost when the container is recreated from Compose.",
      "ការកំណត់មេម៉ូរីទាបជាងការប្រើបច្ចុប្បន្នអាចធ្វើឲ្យដំណើរការត្រូវបានសម្លាប់។ --memory-swap ត្រូវកំណត់ជាមួយ ឬក្រោយ --memory ។ ការផ្លាស់ប្តូរបាត់ពេល container ត្រូវបានបង្កើតឡើងវិញពី Compose។",
    ),
    notes: (v) =>
      v.cpus === "" &&
      v.memory === "" &&
      v.memoryReservation === "" &&
      v.memorySwap === "" &&
      v.pidsLimit === "" &&
      v.cpuShares === "" &&
      v.restartPolicy === ""
        ? ["WARNING: no option is set; docker update needs at least one"]
        : [],
    samples: [
      {
        containers: "web",
        memory: "1g",
        memorySwap: "1g",
        cpus: "1.5",
        memoryReservation: "",
        pidsLimit: "",
        cpuShares: "",
        restartPolicy: "",
      },
      {
        containers: "api worker",
        restartPolicy: "unless-stopped",
        cpus: "",
        memory: "",
        memoryReservation: "",
        memorySwap: "",
        pidsLimit: "200",
        cpuShares: "",
      },
    ],
    rel: [
      "docker-container-resource-limit-generator",
      "docker-compose-resource-limit-generator",
      "docker-container-memory-limit-calculator",
    ],
    refs: ["resource-constraints", ...CLI],
  },
  "docker-export-command-generator": {
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Export",
    sub: ["export"],
    what: W("exports a container filesystem as a tar archive", "នាំចេញប្រព័ន្ធឯកសាររបស់ container ជាបណ្ណសារ tar"),
    use: W(
      "Use it to flatten a container into one archive; volumes and metadata are not included.",
      "ប្រើដើម្បីបង្រួម container ជាបណ្ណសារតែមួយ volume និងទិន្នន័យ meta មិនត្រូវបានរួមបញ្ចូលទេ។",
    ),
    opts: ["output", "container"],
    over: { output: { def: "container.tar" } },
    samples: [
      { container: "web", output: "web-fs.tar" },
      { container: "db", output: "" },
    ],
    rel: ["docker-import-command-generator", "docker-save-command-generator", "docker-container-backup-command-generator"],
    refs: CLI,
  },
};
