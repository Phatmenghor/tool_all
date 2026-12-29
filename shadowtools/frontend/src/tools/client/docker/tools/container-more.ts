/* Docker Tools: container generators and calculators (configuration, names, limits, ulimits, scripts, graceful shutdown, backup, restore, migration). */
import { quote, joinCommand, parseSize, formatBytes, parseImageRef, isSecretName, memoryFlag } from "../core/docker-common";
import { comment } from "../core/cmdgen";
import { emptyRun, runToService, runWords } from "../core/dockerrun";
import { stringifyCompose } from "../core/compose";
import { fail } from "../core/errors";
import { bo, limit, nu, O, se, ta, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { SHELL, RES, nl, nm, lines, mkc } from "./container-more-p1";
export * from "./container-more-p1";

export const containerMore: Record<string, DockerTool> = Object.fromEntries([
  mkc("docker-container-configuration-generator", {
    kh: "កម្មវិធីបង្កើតការកំណត់ Container Docker",
    ov: [
      "Builds a hardened container configuration from a few fields and prints it both as a docker run command and as a Compose service: loopback ports, secrets passed by name, read-only root filesystem, dropped capabilities, no-new-privileges, limits, healthcheck and restart policy.",
      "បង្កើតការកំណត់ container ដែលរឹងមាំពីវាលពីរបីហើយបោះពុម្ពទាំងជាពាក្យបញ្ជា docker run និងជាសេវា Compose៖ ច្រក loopback ពាក្យសម្ងាត់ដែលបញ្ជូនតាមឈ្មោះ ប្រព័ន្ធឯកសារ root read-only សមត្ថភាពដែលលុប no-new-privileges ដែនកំណត់ healthcheck និងគោលនយោបាយចាប់ផ្តើមឡើងវិញ។",
    ],
    use: ["Use it as a safe starting point for a new service.", "ប្រើជាចំណុចចាប់ផ្តើមសុវត្ថិភាពសម្រាប់សេវាថ្មី។"],
    lim: limit(
      "A read-only root filesystem and dropped capabilities can break applications that write to disk or bind low ports: test and add tmpfs or --cap-add as needed.",
      "ប្រព័ន្ធឯកសារ root read-only និងសមត្ថភាពដែលលុបអាចធ្វើឲ្យកម្មវិធីដែលសរសេរលើថាស ឬចងច្រកទាបខូច៖ សាកល្បង ហើយបន្ថែម tmpfs ឬ --cap-add តាមត្រូវការ។",
      ["generated", "secrets"],
    ),
    sensitive: true,
    input: false,
    opts: [
      O.shell,
      O.multiline,
      tx("image", "nginx:1.27-alpine", "Image.", "រូបភាព។"),
      tx("name", "web", "Container name.", "ឈ្មោះ container។"),
      ta("ports", "Ports, one per line (host:container); bound to 127.0.0.1.", "ច្រក មួយក្នុងមួយបន្ទាត់ (host:container) ចងទៅ 127.0.0.1។"),
      ta(
        "env",
        "Environment, one per line (KEY=value). Secret-looking values are passed by name.",
        "បរិស្ថាន មួយក្នុងមួយបន្ទាត់ (KEY=value)។ តម្លៃដែលមើលទៅដូចសម្ងាត់ត្រូវបានបញ្ជូនតាមឈ្មោះ។",
      ),
      ta("volumes", "Volumes, one per line.", "volume មួយក្នុងមួយបន្ទាត់។"),
      tx("memory", "512m", "Memory limit (empty: none).", "ដែនកំណត់មេម៉ូរី (ទទេ៖ គ្មាន)។"),
      tx("cpus", "1", "CPU limit (empty: none).", "ដែនកំណត់ CPU (ទទេ៖ គ្មាន)។"),
      bo("hardened", true, "Read-only root, drop all capabilities, no-new-privileges.", "root read-only លុបសមត្ថភាពទាំងអស់ no-new-privileges។"),
      tx("healthCmd", "", "Health command run inside the container (empty: none).", "ពាក្យបញ្ជា health ដែលរត់ក្នុង container (ទទេ៖ គ្មាន)។"),
    ],
    s: [
      {
        image: "nginx:1.27-alpine",
        name: "web",
        ports: "8080:80",
        env: "MODE=prod",
        volumes: "",
        memory: "256m",
        cpus: "0.5",
        hardened: true,
        healthCmd: "wget -q --spider http://127.0.0.1/ || exit 1",
      },
      {
        image: "ghcr.io/example/api:1.0",
        name: "api",
        ports: "3000:3000",
        env: "DB_PASSWORD=hunter2\nLOG_LEVEL=info",
        volumes: "api-data:/data",
        memory: "1g",
        cpus: "2",
        hardened: false,
        healthCmd: "",
        shell: "powershell",
      },
    ],
    rel: ["docker-run-command-generator", "docker-compose-service-generator", "docker-container-resource-limit-generator"],
    refs: ["engine-security", "run-reference"],
    run: (o) => {
      const shell = o.choice("shell", SHELL, "bash");
      const r = emptyRun();
      r.image = (o.str("image", "") ?? "").trim();
      const ir = parseImageRef(r.image);
      if (ir.issues.length) fail("badInput", { message: ir.issues[0] });
      r.name = nm(o.str("name", "web") ?? "web");
      r.detach = true;
      r.restart = "unless-stopped";
      r.publish = lines(o.str("ports", "") ?? "").map((p) =>
        /^\d/.test(p) && p.includes(":") && !/^\d+\.\d+/.test(p) ? `127.0.0.1:${p}` : p,
      );
      for (const p of r.publish)
        if (!/^(?:[\d.]+:)?\d+(?:-\d+)?:\d+(?:-\d+)?(?:\/\w+)?$/.test(p)) fail("badInput", { message: `bad port ${p.slice(0, 30)}` });
      const notes: string[] = [];
      r.env = lines(o.str("env", "") ?? "").map((e) => {
        const [k, ...v] = e.split("=");
        if (isSecretName(k) && v.length) {
          notes.push(`${k}: passed by name; export it or use --env-file`);
          return k;
        }
        return e;
      });
      r.volume = lines(o.str("volumes", "") ?? "");
      const mem = (o.str("memory", "") ?? "").trim();
      if (mem && parseSize(mem) === null) fail("badInput", { message: "bad memory size" });
      r.memory = mem;
      const cpus = (o.str("cpus", "") ?? "").trim();
      if (cpus && !(Number(cpus) > 0)) fail("badInput", { message: "cpus must be a positive number" });
      r.cpus = cpus;
      if (o.bool("hardened", true)) {
        r.readOnly = true;
        r.capDrop = ["ALL"];
        r.securityOpt = ["no-new-privileges:true"];
        r.tmpfs = ["/tmp"];
        notes.push("read-only root with a tmpfs on /tmp; add --cap-add for the capabilities the application really needs");
      }
      const hc = (o.str("healthCmd", "") ?? "").trim();
      if (hc) {
        r.healthCmd = hc;
        r.healthInterval = "30s";
        r.healthTimeout = "3s";
        r.healthRetries = "3";
      }
      const svc = runToService(r).service;
      return out(
        `${joinCommand(runWords(r, "run"), shell, o.bool("multiline", true))}\n\n${comment(shell, "Compose equivalent:")}\n${stringifyCompose(
          { services: { [r.name]: svc } },
        )
          .split("\n")
          .map((l) => (l ? `${shell === "cmd" ? "REM" : "#"} ${l}` : l))
          .join("\n")}\n${notes.map((n) => comment(shell, `note: ${n}`)).join("\n")}`,
        "container-config.txt",
      );
    },
  }),
  mkc("docker-container-name-generator", {
    kh: "កម្មវិធីបង្កើតឈ្មោះ Container Docker",
    ov: [
      "Generates valid container names from a pattern: project, role, environment and an index (project-role-1, shop-api-prod-2), and checks Docker's naming rules. The result is deterministic: there are no random names.",
      "បង្កើតឈ្មោះ container ត្រឹមត្រូវពីគំរូ៖ គម្រោង តួនាទី បរិស្ថាន និងលេខរៀង (project-role-1 shop-api-prod-2) ហើយពិនិត្យច្បាប់ដាក់ឈ្មោះរបស់ Docker។ លទ្ធផលជាកំណត់ៗ៖ គ្មានឈ្មោះចៃដន្យទេ។",
    ],
    use: ["Use it for predictable names in scripts, logs and monitoring.", "ប្រើសម្រាប់ឈ្មោះដែលអាចទាយបានក្នុងស្គ្រីប កំណត់ហេតុ និងការត្រួតពិនិត្យ។"],
    lim: limit(
      "Names are unique only on one host: two hosts can create the same name. Compose adds its own project-service-N names when you do not set container_name.",
      "ឈ្មោះមានតែមួយគត់លើម៉ាស៊ីនតែមួយ៖ ម៉ាស៊ីនពីរអាចបង្កើតឈ្មោះដូចគ្នា។ Compose បន្ថែមឈ្មោះ project-service-N ផ្ទាល់ខ្លួនពេលអ្នកមិនកំណត់ container_name។",
      ["generated"],
    ),
    input: false,
    opts: [
      tx("project", "shop", "Project.", "គម្រោង។"),
      ta("roles", "Roles, one per line.", "តួនាទី មួយក្នុងមួយបន្ទាត់។", "web\napi\ndb"),
      tx("environment", "", "Environment (prod, staging; empty: none).", "បរិស្ថាន (prod staging ទទេ៖ គ្មាន)។"),
      nu("count", 1, 1, 50, "Instances per role.", "ចំនួនក្នុងមួយតួនាទី។"),
      se("separator", ["-", "_", "."], "-", "Separator.", "សញ្ញាបំបែក។"),
    ],
    s: [
      { project: "shop", roles: "web\napi\ndb", environment: "", count: 1, separator: "-" },
      { project: "shop", roles: "worker", environment: "prod", count: 3, separator: "_" },
    ],
    rel: ["docker-rename-command-generator", "docker-compose-service-generator", "docker-container-configuration-generator"],
    refs: ["cli-reference", "compose-spec"],
    run: (o) => {
      const sep = o.choice("separator", ["-", "_", "."] as const, "-");
      const project = nm(o.str("project", "") ?? "", "project");
      const env = (o.str("environment", "") ?? "").trim();
      const names: string[] = [];
      for (const role of lines(o.str("roles", "") ?? ""))
        for (let i = 1; i <= o.int("count", 1, 1, 50); i += 1)
          names.push([project, nm(role, "role"), ...(env ? [nm(env, "environment")] : []), String(i)].join(sep));
      if (names.length === 0) fail("emptyInput", { name: "role" });
      for (const n of names)
        if (n.length > 63)
          fail("badInput", { message: `${n.slice(0, 30)}... is longer than 63 characters (DNS labels are limited to 63)` });
      return out(names.join("\n"), "container-names.txt", { names: names.length });
    },
  }),
  mkc("docker-container-resource-limit-generator", {
    kh: "កម្មវិធីបង្កើតដែនកំណត់ធនធាន Container Docker",
    ov: [
      "Generates CPU, memory, swap, pids and CPU share limits for a container in three forms: docker run flags, a docker update command for a running container, and a Compose service fragment. Checks that the reservation does not exceed the limit and that swap makes sense.",
      "បង្កើតដែនកំណត់ CPU មេម៉ូរី swap pids និងចំណែក CPU សម្រាប់ container ជាបីទម្រង់៖ ទង់ docker run ពាក្យបញ្ជា docker update សម្រាប់ container ដែលកំពុងរត់ និងបំណែកសេវា Compose។ ពិនិត្យថា reservation មិនលើសដែនកំណត់ ហើយ swap សមហេតុផល។",
    ],
    use: ["Use it to cap a service before it can starve the host.", "ប្រើដើម្បីកំណត់ដែនកំណត់សេវាមុនពេលវាអាចធ្វើឲ្យម៉ាស៊ីនខ្វះធនធាន។"],
    lim: limit(
      "Suitable values depend on your workload, which this page cannot measure (use docker stats). Too small a memory limit gets the process OOM-killed.",
      "តម្លៃសមស្របអាស្រ័យលើបន្ទុកការងាររបស់អ្នក ដែលទំព័រនេះមិនអាចវាស់បាន (ប្រើ docker stats)។ ដែនកំណត់មេម៉ូរីតូចពេកធ្វើឲ្យដំណើរការត្រូវបានសម្លាប់ដោយ OOM។",
      ["generated"],
    ),
    input: false,
    opts: [
      O.shell,
      tx("name", "web", "Container or service name.", "ឈ្មោះ container ឬសេវា។"),
      tx("cpus", "1.5", "CPUs.", "CPU។"),
      tx("memory", "512m", "Memory limit.", "ដែនកំណត់មេម៉ូរី។"),
      tx("memoryReservation", "256m", "Soft memory reservation (empty: none).", "ការកក់មេម៉ូរីទន់ (ទទេ៖ គ្មាន)។"),
      tx(
        "swap",
        "",
        "Memory plus swap (empty: Docker default, -1: unlimited, same as memory: no swap).",
        "មេម៉ូរីបូក swap (ទទេ៖ លំនាំដើមរបស់ Docker -1៖ គ្មានកំណត់ ស្មើមេម៉ូរី៖ គ្មាន swap)។",
      ),
      nu("pids", 200, 0, 1000000, "Process limit (0: none).", "ដែនកំណត់ដំណើរការ (0៖ គ្មាន)។"),
      nu("cpuShares", 0, 0, 262144, "Relative CPU weight (0: default 1024).", "ទម្ងន់ CPU ទាក់ទង (0៖ លំនាំដើម 1024)។"),
    ],
    s: [
      { name: "web", cpus: "1.5", memory: "512m", memoryReservation: "256m", swap: "512m", pids: 200, cpuShares: 0 },
      { name: "batch", cpus: "4", memory: "8g", memoryReservation: "", swap: "", pids: 0, cpuShares: 512, shell: "powershell" },
    ],
    rel: ["docker-update-command-generator", "docker-compose-resource-limit-generator", "docker-container-cpu-limit-calculator"],
    refs: RES,
    run: (o) => {
      const shell = o.choice("shell", SHELL, "bash");
      const name = nm(o.str("name", "web") ?? "web");
      const cpus = Number(o.str("cpus", "1"));
      const mem = parseSize(o.str("memory", "") ?? "");
      const resv = (o.str("memoryReservation", "") ?? "").trim();
      const swap = (o.str("swap", "") ?? "").trim();
      if (!(cpus > 0) || cpus > 1024) fail("badInput", { message: "cpus must be a positive number" });
      if (mem === null || mem < 6 * 1024 ** 2) fail("badInput", { message: "memory must be at least 6m" });
      if (resv && (parseSize(resv) === null || (parseSize(resv) as number) > mem))
        fail("badInput", { message: "the reservation must be a size not larger than the memory limit" });
      if (swap && swap !== "-1" && (parseSize(swap) === null || (parseSize(swap) as number) < mem))
        fail("badInput", { message: "memory plus swap must be at least the memory limit (equal means no swap)" });
      const pids = o.int("pids", 200, 0, 1_000_000);
      const shares = o.int("cpuShares", 0, 0, 262144);
      const flags = [
        "--cpus",
        String(cpus),
        "--memory",
        (o.str("memory", "") ?? "").trim(),
        ...(resv ? ["--memory-reservation", resv] : []),
        ...(swap ? ["--memory-swap", swap] : []),
        ...(pids ? ["--pids-limit", String(pids)] : []),
        ...(shares ? ["--cpu-shares", String(shares)] : []),
      ];
      const svc = {
        image: "IMAGE",
        cpus: cpus,
        mem_limit: (o.str("memory", "") ?? "").trim(),
        ...(resv ? { mem_reservation: resv } : {}),
        ...(swap ? { memswap_limit: swap } : {}),
        ...(pids ? { pids_limit: pids } : {}),
        ...(shares ? { cpu_shares: shares } : {}),
      };
      const c = shell === "cmd" ? "REM" : "#";
      return out(
        [
          `${c} at start`,
          joinCommand(["docker", "run", ...flags, "IMAGE"], shell, false),
          "",
          `${c} on a running container`,
          joinCommand(["docker", "update", ...flags.filter((x) => x !== "--cpu-shares" || true), name], shell, false),
          "",
          `${c} Compose`,
          ...stringifyCompose({ services: { [name]: svc } })
            .split("\n")
            .map((l) => (l ? `${c} ${l}` : l)),
        ].join(nl(shell)),
        "limits.txt",
      );
    },
  }),
  mkc("docker-container-cpu-limit-calculator", {
    kh: "កម្មវិធីគណនាដែនកំណត់ CPU Container Docker",
    ov: [
      "Converts a CPU budget (cores or percent of the host) into --cpus, the CFS quota and period, a --cpuset-cpus list and the Compose and Kubernetes forms, and turns relative weights (name weight per line) into --cpu-shares values with the share each gets under contention.",
      "បម្លែងថវិកា CPU (ស្នូល ឬភាគរយនៃម៉ាស៊ីន) ទៅជា --cpus កូតា និងរយៈពេល CFS បញ្ជី --cpuset-cpus និងទម្រង់ Compose និង Kubernetes ហើយបម្លែងទម្ងន់ទាក់ទង (ឈ្មោះ ទម្ងន់ មួយក្នុងមួយបន្ទាត់) ទៅជាតម្លៃ --cpu-shares ជាមួយចំណែកដែលនីមួយៗទទួលពេលមានការប្រកួតប្រជែង។",
    ],
    use: ["Use it to reason about CPU limits before you set them.", "ប្រើដើម្បីវែកញែកអំពីដែនកំណត់ CPU មុនកំណត់។"],
    lim: limit(
      "Pure arithmetic on the numbers you enter. --cpus is a hard cap; shares only matter when containers compete for CPU. Your host's real core count is yours to supply.",
      "ការគណនាសុទ្ធលើលេខដែលអ្នកបញ្ចូល។ --cpus ជាដែនកំណត់រឹង៖ shares សំខាន់តែពេល container ប្រកួតប្រជែងគ្នាលើ CPU។ ចំនួនស្នូលពិតរបស់ម៉ាស៊ីនអ្នកជារបស់អ្នកដែលត្រូវផ្តល់។",
      ["generated"],
    ),
    input: false,
    opts: [
      nu("hostCpus", 8, 1, 4096, "CPU cores of the host.", "ស្នូល CPU របស់ម៉ាស៊ីន។"),
      tx("cores", "1.5", "Cores wanted (empty: use percent).", "ស្នូលដែលចង់បាន (ទទេ៖ ប្រើភាគរយ)។"),
      tx("percent", "", "Percent of the whole host (used when cores is empty).", "ភាគរយនៃម៉ាស៊ីនទាំងមូល (ប្រើពេល cores ទទេ)។"),
      ta("weights", "Relative weights, one 'name weight' per line (optional).", "ទម្ងន់ទាក់ទង មួយ 'ឈ្មោះ ទម្ងន់' ក្នុងមួយបន្ទាត់ (ជាជម្រើស)។"),
    ],
    s: [
      { hostCpus: 8, cores: "1.5", percent: "", weights: "api 2\nworker 1\ncron 1" },
      { hostCpus: 16, cores: "", percent: "25", weights: "" },
    ],
    rel: [
      "docker-container-resource-limit-generator",
      "docker-compose-resource-limit-generator",
      "docker-container-memory-limit-calculator",
    ],
    refs: RES,
    run: (o) => {
      const host = o.int("hostCpus", 8, 1, 4096);
      const coresText = (o.str("cores", "") ?? "").trim();
      const pct = Number((o.str("percent", "") ?? "").trim());
      const cores = coresText ? Number(coresText) : (pct / 100) * host;
      if (!(cores > 0)) fail("badInput", { message: "enter the cores or the percent" });
      if (cores > host) fail("badInput", { message: `${cores} cores is more than the host has (${host})` });
      const period = 100_000;
      const rw = lines(o.str("weights", "") ?? "").map((l) => {
        const [n, w] = l.split(/\s+/);
        const x = Number(w);
        if (!n || !(x > 0)) fail("badInput", { message: `bad weight line "${l.slice(0, 40)}"` });
        return { name: n, weight: x };
      });
      const tw = rw.reduce((a, b) => a + b.weight, 0);
      const whole = Math.ceil(cores);
      return {
        hostCpus: host,
        cores: Math.round(cores * 1000) / 1000,
        percentOfHost: Math.round((cores / host) * 1000) / 10,
        dockerFlags: `--cpus ${Math.round(cores * 1000) / 1000}`,
        cfs: {
          periodMicroseconds: period,
          quotaMicroseconds: Math.round(cores * period),
          flags: `--cpu-period ${period} --cpu-quota ${Math.round(cores * period)}`,
        },
        cpuset: `--cpuset-cpus 0-${Math.max(0, whole - 1)}  (pins to ${whole} specific cores; --cpus only limits time)`,
        compose: `cpus: ${Math.round(cores * 1000) / 1000}`,
        kubernetes: `cpu: ${Math.round(cores * 1000)}m`,
        shares: rw.map((x) => ({
          name: x.name,
          flags: `--cpu-shares ${Math.round(1024 * x.weight)}`,
          shareUnderContention: `${Math.round((x.weight / tw) * 1000) / 10}%`,
        })),
      };
    },
  }),
  mkc("docker-container-memory-limit-calculator", {
    kh: "កម្មវិធីគណនាដែនកំណត់មេម៉ូរី Container Docker",
    ov: [
      "Adds up the memory a service needs from the numbers you know (heap, metaspace, thread stacks, native memory) plus a safety margin, and prints --memory, a JVM MaxRAMPercentage, a Node --max-old-space-size and the Compose and Kubernetes forms. The formula and each part are shown.",
      "បូកសរុបមេម៉ូរីដែលសេវាត្រូវការពីលេខដែលអ្នកដឹង (heap metaspace thread stack មេម៉ូរីដើម) បូកទុនសុវត្ថិភាព ហើយបោះពុម្ព --memory MaxRAMPercentage របស់ JVM --max-old-space-size របស់ Node និងទម្រង់ Compose និង Kubernetes។ រូបមន្ត និងផ្នែកនីមួយៗត្រូវបានបង្ហាញ។",
    ],
    use: [
      "Use it to turn a heap size into a container limit that will not OOM-kill the process.",
      "ប្រើដើម្បីបម្លែងទំហំ heap ទៅជាដែនកំណត់ container ដែលមិនធ្វើឲ្យដំណើរការត្រូវបានសម្លាប់ដោយ OOM។",
    ],
    lim: limit(
      "Only your numbers are summed: real memory use must be measured with docker stats under load. The margin is a rule of thumb you can change.",
      "មានតែលេខរបស់អ្នកប៉ុណ្ណោះត្រូវបានបូក៖ ការប្រើមេម៉ូរីពិតត្រូវវាស់ដោយ docker stats ក្រោមបន្ទុក។ ទុនជាក្បួនគិតដែលអ្នកអាចផ្លាស់ប្តូរ។",
      ["generated"],
    ),
    input: false,
    opts: [
      nu("heapMb", 512, 1, 10_000_000, "Heap or main working set (MiB).", "heap ឬសំណុំការងារមេ (MiB)។"),
      nu(
        "metaspaceMb",
        128,
        0,
        10_000_000,
        "Metaspace / code cache / interpreter memory (MiB).",
        "metaspace / code cache / មេម៉ូរីអ្នកបកប្រែ (MiB)។",
      ),
      nu("threads", 50, 0, 100000, "Number of threads.", "ចំនួន thread។"),
      nu("stackKb", 1024, 64, 65536, "Stack size per thread (KiB).", "ទំហំ stack ក្នុងមួយ thread (KiB)។"),
      nu("nativeMb", 64, 0, 10_000_000, "Native and direct buffers (MiB).", "មេម៉ូរីដើម និង direct buffer (MiB)។"),
      nu("marginPercent", 20, 0, 300, "Safety margin (percent).", "ទុនសុវត្ថិភាព (ភាគរយ)។"),
    ],
    s: [
      { heapMb: 512, metaspaceMb: 128, threads: 50, stackKb: 1024, nativeMb: 64, marginPercent: 20 },
      { heapMb: 1536, metaspaceMb: 0, threads: 20, stackKb: 1024, nativeMb: 128, marginPercent: 15 },
    ],
    rel: [
      "docker-container-memory-reservation-calculator",
      "docker-container-resource-limit-generator",
      "docker-container-exit-code-analyzer",
    ],
    refs: RES,
    run: (o) => {
      const heap = o.int("heapMb", 512, 1, 10_000_000),
        meta = o.int("metaspaceMb", 128, 0, 10_000_000),
        th = o.int("threads", 50, 0, 100000),
        st = o.int("stackKb", 1024, 64, 65536),
        nat = o.int("nativeMb", 64, 0, 10_000_000),
        mg = o.int("marginPercent", 20, 0, 300);
      const stacks = Math.ceil((th * st) / 1024);
      const base = heap + meta + stacks + nat;
      // integer arithmetic: 1400 * 1.1 is 1540.0000000000002 in floating point and would round up to 1541
      const total = Math.ceil((base * (100 + mg)) / 100);
      const rounded = Math.ceil(total / 64) * 64;
      return {
        parts: { heapMb: heap, metaspaceMb: meta, threadStacksMb: stacks, nativeMb: nat },
        subtotalMb: base,
        marginPercent: mg,
        formula: "limit = ceil((heap + metaspace + threads x stack + native) x (1 + margin))",
        requiredMb: total,
        suggestedLimitMb: rounded,
        dockerFlag: `--memory ${memoryFlag(rounded * 1024 ** 2)}`,
        compose: `mem_limit: ${memoryFlag(rounded * 1024 ** 2)}`,
        kubernetes: `memory: ${rounded}Mi`,
        jvm: `-XX:MaxRAMPercentage=${Math.round((heap / rounded) * 1000) / 10}  (heap is about ${Math.round((heap / rounded) * 100)}% of the limit)  or -Xmx${heap}m`,
        node: `--max-old-space-size=${heap}`,
        readable: formatBytes(rounded * 1024 ** 2),
      };
    },
  }),
  mkc("docker-container-memory-reservation-calculator", {
    kh: "កម្មវិធីគណនាការកក់មេម៉ូរី Container Docker",
    ov: [
      "Calculates a soft memory reservation (--memory-reservation) from the hard limit and a percentage, checks it against the limit, offers the matching --memory-swap values (no swap, double, unlimited), and totals the reservations of several containers against the memory of the host.",
      "គណនាការកក់មេម៉ូរីទន់ (--memory-reservation) ពីដែនកំណត់រឹង និងភាគរយ ពិនិត្យនឹងដែនកំណត់ ផ្តល់តម្លៃ --memory-swap ដែលត្រូវគ្នា (គ្មាន swap ទ្វេដង គ្មានកំណត់) ហើយបូកការកក់របស់ container ច្រើននឹងមេម៉ូរីរបស់ម៉ាស៊ីន។",
    ],
    use: [
      "Use it to plan how many containers fit on a host without overcommitting.",
      "ប្រើដើម្បីរៀបចំផែនការថា container ប៉ុន្មានអាចដាក់លើម៉ាស៊ីនដោយមិនលើសចំណុះ។",
    ],
    lim: limit(
      "A reservation is only honoured when the host is short of memory; it is not a guarantee. Sums use your numbers and no measurement.",
      "ការកក់ត្រូវបានគោរពតែពេលម៉ាស៊ីនខ្វះមេម៉ូរី៖ វាមិនមែនជាការធានាទេ។ ផលបូកប្រើលេខរបស់អ្នក ហើយគ្មានការវាស់។",
      ["generated"],
    ),
    input: false,
    opts: [
      tx("limit", "1g", "Hard memory limit.", "ដែនកំណត់មេម៉ូរីរឹង។"),
      nu("percent", 50, 1, 100, "Reservation as a percent of the limit.", "ការកក់ជាភាគរយនៃដែនកំណត់។"),
      tx("hostMemory", "16g", "Memory of the host (empty: skip the total).", "មេម៉ូរីរបស់ម៉ាស៊ីន (ទទេ៖ រំលងផលបូក)។"),
      ta(
        "others",
        "Other containers, one 'name limit reservation' per line (optional).",
        "container ផ្សេងទៀត មួយ 'ឈ្មោះ limit reservation' ក្នុងមួយបន្ទាត់ (ជាជម្រើស)។",
      ),
    ],
    s: [
      { limit: "1g", percent: 50, hostMemory: "16g", others: "db 2g 1g\ncache 512m 256m" },
      { limit: "256m", percent: 75, hostMemory: "", others: "" },
    ],
    rel: [
      "docker-container-memory-limit-calculator",
      "docker-container-resource-limit-generator",
      "docker-compose-resource-limit-generator",
    ],
    refs: RES,
    run: (o) => {
      const lim = parseSize(o.str("limit", "") ?? "");
      if (lim === null || lim < 6 * 1024 ** 2) fail("badInput", { message: "the limit must be a size of at least 6m" });
      const resv = Math.round((lim * o.int("percent", 50, 1, 100)) / 100);
      const rows = [
        { name: "this container", limit: lim, reservation: resv },
        ...lines(o.str("others", "") ?? "").map((l) => {
          const [n, a, b] = l.split(/\s+/);
          const x = parseSize(a ?? ""),
            y = parseSize(b ?? "");
          if (!n || x === null || y === null || y > x)
            fail("badInput", { message: `bad line "${l.slice(0, 40)}" (name limit reservation, reservation <= limit)` });
          return { name: n, limit: x, reservation: y };
        }),
      ];
      const host = (o.str("hostMemory", "") ?? "").trim() ? parseSize(o.str("hostMemory", "") ?? "") : null;
      if ((o.str("hostMemory", "") ?? "").trim() && host === null) fail("badInput", { message: "bad host memory" });
      const sumR = rows.reduce((a, b) => a + b.reservation, 0),
        sumL = rows.reduce((a, b) => a + b.limit, 0);
      return {
        reservation: memoryFlag(resv),
        flags: `--memory ${memoryFlag(lim)} --memory-reservation ${memoryFlag(resv)}`,
        swap: {
          noSwap: `--memory-swap ${memoryFlag(lim)}`,
          doubleMemory: `--memory-swap ${memoryFlag(lim * 2)}`,
          unlimited: "--memory-swap -1",
        },
        totals: {
          reservations: formatBytes(sumR),
          limits: formatBytes(sumL),
          ...(host
            ? {
                hostMemory: formatBytes(host),
                reservationsFitHost: sumR <= host,
                limitsOvercommit: sumL > host,
                reservationPercentOfHost: Math.round((sumR / host) * 1000) / 10,
              }
            : {}),
        },
      };
    },
  }),
  mkc("docker-container-pid-limit-generator", {
    kh: "កម្មវិធីបង្កើតដែនកំណត់ PID Container Docker",
    ov: [
      "Calculates a --pids-limit from the number of worker processes, threads per worker and a headroom, so a fork bomb or runaway thread leak cannot exhaust the host, and prints the docker run, docker update and Compose forms.",
      "គណនា --pids-limit ពីចំនួនដំណើរការ worker thread ក្នុងមួយ worker និងចន្លោះទុក ដើម្បីកុំឲ្យ fork bomb ឬការលេចធ្លាយ thread ធ្វើឲ្យម៉ាស៊ីនអស់ធនធាន ហើយបោះពុម្ពទម្រង់ docker run docker update និង Compose។",
    ],
    use: [
      "Use it for services that spawn workers (nginx, gunicorn, JVM) to cap process counts.",
      "ប្រើសម្រាប់សេវាដែលបង្កើត worker (nginx gunicorn JVM) ដើម្បីកំណត់ចំនួនដំណើរការ។",
    ],
    lim: limit(
      "Threads count as processes for this limit. The value is a starting point: a limit that is too low makes fork or thread creation fail with 'resource temporarily unavailable'.",
      "thread ត្រូវបានរាប់ជាដំណើរការសម្រាប់ដែនកំណត់នេះ។ តម្លៃជាចំណុចចាប់ផ្តើម៖ ដែនកំណត់ទាបពេកធ្វើឲ្យការបង្កើត fork ឬ thread បរាជ័យ។",
      ["generated"],
    ),
    input: false,
    opts: [
      tx("name", "web", "Container name.", "ឈ្មោះ container។"),
      nu("workers", 4, 1, 10000, "Worker processes.", "ដំណើរការ worker។"),
      nu("threads", 8, 1, 10000, "Threads per worker.", "thread ក្នុងមួយ worker។"),
      nu(
        "extra",
        20,
        0,
        10000,
        "Extra processes for shells, healthchecks and exec sessions.",
        "ដំណើរការបន្ថែមសម្រាប់ shell healthcheck និង exec។",
      ),
      nu("headroom", 50, 0, 500, "Headroom (percent).", "ចន្លោះទុក (ភាគរយ)។"),
    ],
    s: [
      { name: "web", workers: 4, threads: 8, extra: 20, headroom: 50 },
      { name: "api", workers: 1, threads: 200, extra: 10, headroom: 25 },
    ],
    rel: ["docker-container-ulimit-generator", "docker-container-resource-limit-generator", "docker-compose-resource-limit-generator"],
    refs: RES,
    run: (o) => {
      const name = nm(o.str("name", "web") ?? "web");
      const base = o.int("workers", 4, 1, 10000) * o.int("threads", 8, 1, 10000) + o.int("extra", 20, 0, 10000);
      const v = Math.ceil(base * (1 + o.int("headroom", 50, 0, 500) / 100));
      return out(
        `# pids = ceil((workers x threads + extra) x (1 + headroom)) = ${v}\ndocker run --pids-limit ${v} IMAGE\ndocker update --pids-limit ${v} ${quote(name)}\n# Compose: pids_limit: ${v}\n`,
        "pids.txt",
        { pids: v },
      );
    },
  }),
  mkc("docker-container-ulimit-generator", {
    kh: "កម្មវិធីបង្កើត Ulimit Container Docker",
    ov: [
      "Generates --ulimit flags and the Compose ulimits section from a preset (web server, database, Elasticsearch) or your own lines such as nofile=65536:65536, validating the resource names and that soft is not above hard. Also shows the daemon-wide default-ulimits form.",
      "បង្កើតទង់ --ulimit និងផ្នែក ulimits របស់ Compose ពី preset (ម៉ាស៊ីនបម្រើគេហទំព័រ មូលដ្ឋានទិន្នន័យ Elasticsearch) ឬបន្ទាត់របស់អ្នកដូចជា nofile=65536:65536 ផ្ទៀងផ្ទាត់ឈ្មោះធនធាន និងថា soft មិនលើស hard។ ក៏បង្ហាញទម្រង់ default-ulimits ទូទាំង daemon។",
    ],
    use: [
      "Use it for 'too many open files' errors and for databases that need locked memory.",
      "ប្រើសម្រាប់កំហុស 'too many open files' និងមូលដ្ឋានទិន្នន័យដែលត្រូវការមេម៉ូរីចាក់សោ។",
    ],
    lim: limit(
      "Limits above the host's own hard limits are not honoured by the kernel for unprivileged hosts; check ulimit -n on the host.",
      "ដែនកំណត់ខ្ពស់ជាងដែនកំណត់រឹងរបស់ម៉ាស៊ីនមិនត្រូវបានគោរពដោយ kernel សម្រាប់ម៉ាស៊ីនគ្មានឯកសិទ្ធិ៖ សូមពិនិត្យ ulimit -n លើម៉ាស៊ីន។",
      ["generated"],
    ),
    opts: [se("preset", ["none", "web", "database", "elasticsearch"], "none", "Starting values.", "តម្លៃចាប់ផ្តើម។"), O.shell],
    s: [
      { input: "nofile=65536:65536\nnproc=4096", preset: "none" },
      { input: "core=0", preset: "database" },
    ],
    rel: ["docker-container-pid-limit-generator", "docker-container-resource-limit-generator", "docker-run-command-generator"],
    refs: RES,
    run: (o, t) => {
      const NAMES = [
        "core",
        "cpu",
        "data",
        "fsize",
        "locks",
        "memlock",
        "msgqueue",
        "nice",
        "nofile",
        "nproc",
        "rss",
        "rtprio",
        "rttime",
        "sigpending",
        "stack",
      ];
      const PRE: Record<string, string[]> = {
        none: [],
        web: ["nofile=65536:65536"],
        database: ["nofile=65536:65536", "memlock=-1:-1"],
        elasticsearch: ["nofile=65535:65535", "memlock=-1:-1", "nproc=4096:4096"],
      };
      const items = new Map<string, [number, number]>();
      for (const l of [...(PRE[o.str("preset", "none") ?? "none"] ?? []), ...lines(t)]) {
        const m = /^([a-z]+)\s*[=\s]\s*(-?\d+)(?::(-?\d+))?$/.exec(l);
        if (!m || !NAMES.includes(m[1]))
          fail("badInput", { message: `bad ulimit "${l.slice(0, 40)}" (name=soft[:hard]; names: ${NAMES.join(", ")})` });
        const soft = Number(m[2]),
          hard = m[3] === undefined ? soft : Number(m[3]);
        if (soft !== -1 && hard !== -1 && soft > hard)
          fail("badInput", { message: `${m[1]}: soft limit ${soft} is above hard limit ${hard}` });
        if (hard !== -1 && soft === -1) fail("badInput", { message: `${m[1]}: soft is unlimited but hard is not` });
        items.set(m[1], [soft, hard]);
      }
      if (items.size === 0) fail("emptyInput", { name: "ulimit" });
      const shell = o.choice("shell", SHELL, "bash");
      const c = shell === "cmd" ? "REM" : "#";
      const flags = [...items].flatMap(([k, [s, h]]) => ["--ulimit", `${k}=${s}:${h}`]);
      return out(
        [
          joinCommand(["docker", "run", ...flags, "IMAGE"], shell, false),
          "",
          `${c} Compose`,
          ...[
            "ulimits:",
            ...[...items].flatMap(([k, [s, h]]) => (s === h ? [`  ${k}: ${s}`] : [`  ${k}:`, `    soft: ${s}`, `    hard: ${h}`])),
          ].map((l) => `${c} ${l}`),
          "",
          `${c} daemon.json (all containers): { "default-ulimits": { ${[...items].map(([k, [s, h]]) => `"${k}": { "Name": "${k}", "Soft": ${s}, "Hard": ${h} }`).join(", ")} } }`,
        ].join(nl(shell)),
        "ulimits.txt",
      );
    },
  }),
]);
