/* Docker Tools: resource calculators, planners and advisors (agent B). Arithmetic on numbers you type or on pasted docker output only. */
import {
  O,
  arr,
  bo,
  clip,
  cmt,
  doc,
  fail,
  fmtBytes,
  join,
  lim,
  mk,
  nu,
  num,
  obj,
  out,
  parseBytes,
  parseJson,
  pct,
  plain,
  round,
  shellOf,
  str,
  tx,
  block,
  type DockerTool,
} from "../core/b-kit";
import { parseStats } from "../core/b-logs";
import { composeTips, dockerfileTips, readDockerfile, tipSummary } from "../core/b-perf";
import { parseCompose } from "../core/compose";

const REFS = ["resource-constraints", "cli-reference"];
const CALC = (en: string, kh: string) => lim("gen", en, kh);
const NOTE = "A calculation from the numbers you give: it does not measure your workload. Load-test before you rely on it.";
const NOTE_KH = "ការគណនាពីលេខដែលអ្នកផ្តល់៖ វាមិនវាស់បន្ទុកការងាររបស់អ្នកទេ។ សាកល្បងបន្ទុកមុនពឹងផ្អែក។";
const f = (n: string, d: number, min: number, max: number, en: string, kh: string) => nu(n, d, min, max, en, kh);
const STATS =
  "CONTAINER ID   NAME   CPU %     MEM USAGE / LIMIT   MEM %    NET I/O         BLOCK I/O    PIDS\n1a2b3c4d5e6f   api    35.00%    300MiB / 7.67GiB    3.82%    5MB / 8MB       0B / 0B      12\n2b3c4d5e6f7a   db     120.00%   1.5GiB / 7.67GiB    19.55%   2MB / 3MB       1GB / 4GB    40";

export const performanceMoreTools: Record<string, DockerTool> = {
  "docker-base-image-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀបរូបភាព base របស់ Docker",
    ov: [
      "Compares common base image families qualitatively (libc, shell, package manager, debugging, attack surface, compatibility) and recommends one for your needs. No image sizes are given: they change with every release.",
      "ប្រៀបធៀបគ្រួសាររូបភាព base ទូទៅតាមគុណភាព (libc, shell, កម្មវិធីគ្រប់គ្រងកញ្ចប់ ការបំបាត់កំហុស ផ្ទៃវាយប្រហារ ភាពត្រូវគ្នា) ហើយណែនាំមួយសម្រាប់តម្រូវការរបស់អ្នក។ មិនផ្តល់ទំហំរូបភាពទេ៖ វាប្រែប្រួលតាមការចេញផ្សាយនីមួយៗ។",
    ],
    use: [
      "Tick what you need and read the recommendation; then measure the real size with docker image ls.",
      "ធីកអ្វីដែលអ្នកត្រូវការ ហើយអានការណែនាំ បន្ទាប់មកវាស់ទំហំពិតដោយ docker image ls។",
    ],
    lim: CALC(
      "Qualitative and general: the exact tag names, sizes and CVE counts of an image change every week, so none are listed. Check the registry.",
      "ជាគុណភាព និងទូទៅ៖ ឈ្មោះ tag ពិតប្រាកដ ទំហំ និងចំនួន CVE នៃរូបភាពប្រែប្រួលរាល់សប្តាហ៍ ដូច្នេះមិនបានរាយទេ។ ពិនិត្យ registry។",
    ),
    input: false,
    opts: [
      bo("needShell", true, "I need a shell in the container.", "ខ្ញុំត្រូវការ shell ក្នុង container។"),
      bo("needGlibc", false, "My binaries or wheels need glibc.", "binary ឬ wheel របស់ខ្ញុំត្រូវការ glibc។"),
      bo("needPackages", true, "I install packages at build time in the final image.", "ខ្ញុំដំឡើងកញ្ចប់ពេល build ក្នុងរូបភាពចុងក្រោយ។"),
      bo("minimal", false, "Smallest attack surface matters most.", "ផ្ទៃវាយប្រហារតូចបំផុតសំខាន់បំផុត។"),
    ],
    s: [{}, { needShell: false, needGlibc: false, needPackages: false, minimal: true }],
    rel: [
      "docker-alpine-image-compatibility-checker",
      "docker-distroless-image-configuration-generator",
      "docker-image-size-optimization-advisor",
    ],
    refs: ["dockerfile-best-practices", "multi-stage"],
    run: (o) => {
      const sh = o.bool("needShell", true);
      const gl = o.bool("needGlibc", false);
      const pk = o.bool("needPackages", true);
      const mi = o.bool("minimal", false);
      const T = [
        {
          family: "scratch",
          libc: "none",
          shell: "no",
          packages: "none",
          debug: "very hard",
          surface: "smallest",
          fit: "static binaries only (Go, Rust musl)",
        },
        {
          family: "distroless (static / base / cc / language)",
          libc: "glibc (base, cc, language) or none (static)",
          shell: "no (a :debug tag adds busybox)",
          packages: "none",
          debug: "hard",
          surface: "very small, no shell",
          fit: "compiled apps and runtimes with a build stage",
        },
        {
          family: "alpine",
          libc: "musl",
          shell: "ash (busybox)",
          packages: "apk",
          debug: "easy",
          surface: "small",
          fit: "static or musl-compatible software; watch native modules and wheels",
        },
        {
          family: "debian slim (-slim)",
          libc: "glibc",
          shell: "bash/dash",
          packages: "apt",
          debug: "easy",
          surface: "medium",
          fit: "most apps: best compatibility with a modest size",
        },
        {
          family: "debian / ubuntu (full)",
          libc: "glibc",
          shell: "bash",
          packages: "apt",
          debug: "easiest",
          surface: "largest",
          fit: "build stages, legacy software, many system packages",
        },
      ];
      const pick =
        mi && !sh
          ? gl
            ? "distroless (base / cc / language)"
            : "distroless static or scratch"
          : gl || pk
            ? "debian slim (-slim)"
            : sh
              ? "alpine, if your dependencies support musl"
              : "distroless";
      return {
        recommendation: pick,
        why: [
          gl ? "glibc is required: avoid alpine/musl." : "No glibc requirement: alpine or distroless are possible.",
          pk
            ? "Installing packages in the final image needs apt or apk: distroless/scratch cannot."
            : "Nothing is installed in the final image: a multi-stage build can copy the result into a minimal base.",
          sh ? "A shell is available in alpine and debian images." : "No shell needed: distroless/scratch are possible.",
        ],
        comparison: T,
        note: "Always pin a version tag or digest, and rebuild regularly to get security updates.",
      };
    },
  }),

  "docker-cpu-resource-calculator": mk({
    kh: "កម្មវិធីគណនាធនធាន CPU របស់ Docker",
    ov: [
      "Converts a CPU budget into Docker settings: --cpus, --cpu-period/--cpu-quota, --cpu-shares, --cpuset-cpus and the Compose deploy.resources form, and shows what share of the host it is.",
      "បម្លែងថវិកា CPU ទៅការកំណត់ Docker៖ --cpus, --cpu-period/--cpu-quota, --cpu-shares, --cpuset-cpus និងទម្រង់ deploy.resources របស់ Compose ហើយបង្ហាញថាវាជាចំណែកប៉ុន្មានរបស់ host។",
    ],
    use: [
      "Enter the cores you want to give a container and the host core count.",
      "បញ្ចូល core ដែលអ្នកចង់ផ្តល់ដល់ container និងចំនួន core របស់ host។",
    ],
    lim: CALC(NOTE, NOTE_KH),
    input: false,
    opts: [
      tx("cpus", "1.5", "Cores for the container (decimals allowed, for example 0.5).", "core សម្រាប់ container (អនុញ្ញាតទសភាគ ឧទាហរណ៍ 0.5)។"),
      f("hostCores", 8, 1, 1024, "Host cores.", "core របស់ host។"),
      f("containers", 4, 1, 10000, "Containers sharing the host.", "container ដែលចែករំលែក host។"),
      O.shell,
    ],
    s: [{}, { cpus: "0.5", hostCores: 4, containers: 8, shell: "powershell" }],
    rel: ["docker-cpu-usage-analyzer", "docker-resource-limit-advisor", "docker-memory-resource-calculator"],
    refs: REFS,
    run: (o) => {
      const shell = shellOf(o);
      const c = Number(o.str("cpus", "1.5"));
      const host = o.int("hostCores", 8, 1, 1024);
      const n = o.int("containers", 4, 1, 10000);
      if (!Number.isFinite(c) || c <= 0 || c > 1024) fail("bBadValue", { name: "cpus", detail: "a number above 0" });
      const period = 100000;
      const quota = Math.round(c * period);
      const shares = Math.max(2, Math.round(c * 1024));
      const set = `0-${Math.max(0, Math.min(host, Math.ceil(c)) - 1)}`;
      return out(
        join(
          doc(shell, "CPU settings", "Linux, Docker Desktop"),
          `Budget: ${c} core(s) = ${round((c / host) * 100, 1)}% of ${host} cores. ${n} containers like this ask for ${round(c * n, 2)} cores in total (${round(((c * n) / host) * 100, 0)}% of the host)${c * n > host ? ": more than the host has, so they will compete" : ""}.`.replace(
            /^/,
            "# ",
          ),
          cmt("Hard limit (CFS quota):"),
          block(shell, ["docker", "run"], [["--cpus", String(c)]], ["IMAGE"]),
          cmt(
            `Same thing with period and quota: --cpu-period=${period} --cpu-quota=${quota}`,
            `Relative weight under contention (no hard limit): --cpu-shares=${shares} (default 1024)`,
            `Pin to cores: --cpuset-cpus=${set}`,
          ),
          cmt("Compose Specification:"),
          `services:\n  app:\n    deploy:\n      resources:\n        limits:\n          cpus: "${c}"\n        reservations:\n          cpus: "${round(c / 2, 2)}"`,
        ),
        "cpu-limits.txt",
      );
    },
  }),

  "docker-memory-resource-calculator": mk({
    kh: "កម្មវិធីគណនាធនធានការចងចាំរបស់ Docker",
    ov: [
      "Converts a memory budget into --memory, --memory-reservation and --memory-swap, the Compose form, and runtime heap settings for the JVM (MaxRAMPercentage), Node.js (--max-old-space-size) and Go (GOMEMLIMIT).",
      "បម្លែងថវិកាការចងចាំទៅ --memory, --memory-reservation និង --memory-swap ទម្រង់ Compose និងការកំណត់ heap runtime សម្រាប់ JVM (MaxRAMPercentage), Node.js (--max-old-space-size) និង Go (GOMEMLIMIT)។",
    ],
    use: [
      "Set the container limit, then give the runtime a smaller heap so the kernel does not kill it.",
      "កំណត់ដែនកំណត់ container ហើយផ្តល់ heap តូចជាងដល់ runtime ដើម្បីកុំឲ្យ kernel សម្លាប់វា។",
    ],
    lim: CALC(
      `${NOTE} Heap percentages are common starting points (about 75%), not tuned values.`,
      `${NOTE_KH} ភាគរយ heap ជាចំណុចចាប់ផ្តើមទូទៅ (ប្រហែល ៧៥%) មិនមែនតម្លៃដែលបានកែសម្រួលទេ។`,
    ),
    input: false,
    opts: [
      tx("memory", "512m", "Memory limit (for example 512m, 2g).", "ដែនកំណត់ការចងចាំ (ឧទាហរណ៍ 512m, 2g)។"),
      nu("reservationPct", 75, 10, 100, "Soft reservation as % of the limit.", "ការបម្រុងទុកទន់ជា % នៃដែនកំណត់។"),
      bo("noSwap", true, "Disable swap for the container (memory-swap = memory).", "បិទ swap សម្រាប់ container (memory-swap = memory)។"),
      O.shell,
    ],
    s: [{}, { memory: "2g", reservationPct: 50, noSwap: false, shell: "powershell" }],
    rel: ["docker-memory-usage-analyzer", "docker-resource-limit-advisor", "docker-cpu-resource-calculator"],
    refs: REFS,
    run: (o) => {
      const shell = shellOf(o);
      const m = parseBytes(o.str("memory", "") ?? "");
      if (!m || m < 6 * 1024 ** 2) fail("bBadValue", { name: "memory", detail: "at least 6m, for example 512m or 2g" });
      const mb = Math.floor(m / 1024 ** 2);
      const res = Math.floor((m * o.int("reservationPct", 75, 10, 100)) / 100 / 1024 ** 2);
      const lm = o.str("memory", "512m") ?? "";
      const flags = [["--memory", lm], ["--memory-reservation", `${res}m`], ...(o.bool("noSwap", true) ? [["--memory-swap", lm]] : [])];
      return out(
        join(
          doc(shell, "Memory settings", "Linux, Docker Desktop"),
          block(shell, ["docker", "run"], flags, ["IMAGE"]),
          cmt("Compose Specification:"),
          `services:\n  app:\n    deploy:\n      resources:\n        limits:\n          memory: ${lm}\n        reservations:\n          memory: ${res}M`,
          cmt(
            `Runtime heap (about 75% of ${mb} MB, leaving room for the stack, native memory and the OS):`,
            "JVM:    JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75.0",
            `Node.js: NODE_OPTIONS=--max-old-space-size=${Math.floor(mb * 0.75)}`,
            `Go:      GOMEMLIMIT=${Math.floor(mb * 0.9)}MiB`,
            "When the limit is exceeded the kernel kills the container (exit 137, OOMKilled=true in docker inspect).",
          ),
        ),
        "memory-limits.txt",
      );
    },
  }),

  "docker-resource-capacity-planner": mk({
    kh: "កម្មវិធីរៀបចំផែនការសមត្ថភាពធនធានរបស់ Docker",
    ov: [
      "Adds up the CPU and memory your services need (per replica x replicas), keeps a headroom, and tells how many hosts of a given size you need and which resource decides it.",
      "បូកសរុប CPU និងការចងចាំដែលសេវារបស់អ្នកត្រូវការ (ក្នុងមួយ replica x replicas) រក្សាចន្លោះ ហើយប្រាប់ថាត្រូវការ host ទំហំដែលបានផ្តល់ប៉ុន្មាន និងធនធានណាជាអ្នកសម្រេច។",
    ],
    use: [
      "One service per line: name cpu memory replicas, for example 'api 0.5 512m 3'.",
      "មួយសេវាក្នុងមួយបន្ទាត់៖ name cpu memory replicas ឧទាហរណ៍ 'api 0.5 512m 3'។",
    ],
    lim: lim("ana", NOTE, NOTE_KH),
    opts: [
      f("hostCores", 8, 1, 4096, "Cores per host.", "core ក្នុងមួយ host។"),
      nu("hostMemoryGb", 32, 1, 100000, "Memory per host (GB).", "ការចងចាំក្នុងមួយ host (GB)។"),
      nu("headroomPct", 25, 0, 90, "Headroom to keep free (%).", "ចន្លោះដែលត្រូវទុកទំនេរ (%)។"),
      nu("overheadMb", 1024, 0, 100000, "OS and Docker overhead per host (MB).", "ថ្លៃដើម OS និង Docker ក្នុងមួយ host (MB)។"),
    ],
    s: [
      { input: "api 0.5 512m 3\nworker 1 1g 2\ndb 2 4g 1", hostCores: 8, hostMemoryGb: 16 },
      { input: "web 0.25 128m 2", hostCores: 2, hostMemoryGb: 4, headroomPct: 10 },
    ],
    rel: ["docker-container-density-calculator", "docker-resource-usage-calculator", "docker-storage-capacity-calculator"],
    refs: REFS,
    run: (o, text) => {
      const rows = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("#"))
        .slice(0, 5000)
        .map((l) => {
          const p = l.split(/\s+/);
          const cpu = Number(p[1]);
          const mem = parseBytes(p[2] ?? "");
          const rep = Number(p[3] ?? "1");
          if (!p[0] || !(cpu > 0) || !mem || !(rep >= 1))
            fail("bBadValue", { name: "services", detail: `${clip(l, 40)}: name cpu memory replicas` });
          return { name: p[0], cpu, mem, rep };
        });
      if (rows.length === 0) fail("bNoData", { what: "service line" });
      const cpu = rows.reduce((s, r) => s + r.cpu * r.rep, 0);
      const mem = rows.reduce((s, r) => s + r.mem * r.rep, 0);
      const keep = 1 - o.int("headroomPct", 25, 0, 90) / 100;
      const hc = o.int("hostCores", 8, 1, 4096) * keep;
      const hm = o.int("hostMemoryGb", 32, 1, 100000) * 1024 ** 3 * keep - o.int("overheadMb", 1024, 0, 100000) * 1024 ** 2;
      if (hm <= 0) fail("bBadValue", { name: "hostMemoryGb", detail: "no memory left after overhead" });
      const byCpu = Math.ceil(cpu / hc);
      const byMem = Math.ceil(mem / hm);
      return {
        services: rows.length,
        replicas: rows.reduce((s, r) => s + r.rep, 0),
        totalCpu: round(cpu, 2),
        totalMemory: fmtBytes(mem),
        usablePerHost: `${round(hc, 2)} cores, ${fmtBytes(hm)}`,
        hostsNeededByCpu: byCpu,
        hostsNeededByMemory: byMem,
        hostsNeeded: Math.max(byCpu, byMem),
        decidedBy: byCpu === byMem ? "both" : byCpu > byMem ? "CPU" : "memory",
        note: "Real placement also depends on the largest single service fitting on one host and on spreading replicas for availability: add one extra host for failures.",
      };
    },
  }),

  "docker-container-density-calculator": mk({
    kh: "កម្មវិធីគណនាដង់ស៊ីតេ container របស់ Docker",
    ov: [
      "Computes how many identical containers fit on a host by CPU, by memory and by an optional per-container overhead, and which limit you hit first.",
      "គណនាថា container ដូចគ្នាប៉ុន្មានអាចដាក់លើ host តាម CPU តាមការចងចាំ និងតាមថ្លៃដើមក្នុងមួយ container ជាជម្រើស និងដែនកំណត់ណាដែលអ្នកប៉ះមុន។",
    ],
    use: ["Enter the real per-container values you measured with docker stats.", "បញ្ចូលតម្លៃពិតក្នុងមួយ container ដែលអ្នកបានវាស់ដោយ docker stats។"],
    lim: CALC(NOTE, NOTE_KH),
    input: false,
    opts: [
      f("hostCores", 8, 1, 4096, "Host cores.", "core របស់ host។"),
      nu("hostMemoryGb", 16, 1, 100000, "Host memory (GB).", "ការចងចាំ host (GB)។"),
      tx("cpuPer", "0.5", "Cores per container (decimals allowed, for example 0.5).", "core ក្នុងមួយ container (អនុញ្ញាតទសភាគ ឧទាហរណ៍ 0.5)។"),
      nu("memPerMb", 256, 1, 10000000, "Memory per container (MB).", "ការចងចាំក្នុងមួយ container (MB)។"),
      nu(
        "overheadMb",
        10,
        0,
        10000,
        "Extra memory per container for Docker/containerd (MB), measure it.",
        "ការចងចាំបន្ថែមក្នុងមួយ container សម្រាប់ Docker/containerd (MB) វាស់វា។",
      ),
      nu("reservePct", 20, 0, 90, "Headroom (%).", "ចន្លោះ (%)។"),
    ],
    s: [{}, { hostCores: 4, hostMemoryGb: 8, cpuPer: "0.25", memPerMb: 128, reservePct: 10 }],
    rel: ["docker-resource-capacity-planner", "docker-cpu-resource-calculator", "docker-memory-resource-calculator"],
    refs: REFS,
    run: (o) => {
      const keep = 1 - o.int("reservePct", 20, 0, 90) / 100;
      const cpuPer = Number(o.str("cpuPer", "0.5"));
      if (!(cpuPer > 0)) fail("bBadValue", { name: "cpuPer", detail: "a number above 0" });
      const byCpu = Math.floor((o.int("hostCores", 8, 1, 4096) * keep) / cpuPer);
      const byMem = Math.floor(
        (o.int("hostMemoryGb", 16, 1, 100000) * 1024 * keep) / (o.int("memPerMb", 256, 1, 10000000) + o.int("overheadMb", 10, 0, 10000)),
      );
      return {
        byCpu,
        byMemory: byMem,
        fits: Math.min(byCpu, byMem),
        limitedBy: byCpu === byMem ? "both equally" : byCpu < byMem ? "CPU" : "memory",
        note: "CPU can be oversubscribed (containers share time), memory cannot: when memory is the limit, the kernel kills containers.",
      };
    },
  }),

  "docker-storage-capacity-calculator": mk({
    kh: "កម្មវិធីគណនាសមត្ថភាពផ្ទុករបស់ Docker",
    ov: [
      "Estimates the disk a Docker host needs: images (with versions kept and a sharing factor), volumes with growth, logs per container and build cache, plus a safety margin.",
      "ប៉ាន់ស្មានថាសដែល host Docker ត្រូវការ៖ រូបភាព (ជាមួយកំណែដែលរក្សា និងកត្តាចែករំលែក) volume ជាមួយកំណើន log ក្នុងមួយ container និង build cache បូកចន្លោះសុវត្ថិភាព។",
    ],
    use: ["Use real sizes from docker system df and docker image ls.", "ប្រើទំហំពិតពី docker system df និង docker image ls។"],
    lim: CALC(
      `${NOTE} The sharing factor is a guess: layers shared between versions are stored once.`,
      `${NOTE_KH} កត្តាចែករំលែកជាការទស្សន៍ទាយ៖ layer ដែលចែករំលែករវាងកំណែត្រូវបានរក្សាម្តង។`,
    ),
    input: false,
    opts: [
      nu("images", 10, 0, 100000, "Distinct images.", "រូបភាពផ្សេងគ្នា។"),
      tx("imageSize", "300MB", "Average image size (as shown by docker image ls).", "ទំហំរូបភាពជាមធ្យម (ដូចដែល docker image ls បង្ហាញ)។"),
      nu("versionsKept", 3, 1, 1000, "Versions kept per image.", "កំណែដែលរក្សាក្នុងមួយរូបភាព។"),
      nu("sharePct", 60, 0, 95, "Share of each extra version that is the same layers (%).", "ចំណែកនៃកំណែបន្ថែមនីមួយៗដែលជា layer ដូចគ្នា (%)។"),
      tx("volumes", "20GB", "Volume data now.", "ទិន្នន័យ volume ឥឡូវនេះ។"),
      nu("growthPctYear", 50, 0, 10000, "Volume growth per year (%).", "កំណើន volume ក្នុងមួយឆ្នាំ (%)។"),
      nu("containers", 10, 0, 100000, "Containers with json-file logs.", "container ដែលមាន log json-file។"),
      tx("logPer", "30MB", "Max log per container (max-size x max-file).", "log អតិបរមាក្នុងមួយ container (max-size x max-file)។"),
      tx("buildCache", "10GB", "Build cache kept.", "build cache ដែលរក្សា។"),
      nu("marginPct", 25, 0, 500, "Safety margin (%).", "ចន្លោះសុវត្ថិភាព (%)។"),
    ],
    s: [
      {},
      {
        images: 3,
        imageSize: "1GB",
        versionsKept: 5,
        sharePct: 80,
        volumes: "100GB",
        growthPctYear: 100,
        containers: 3,
        logPer: "100MB",
        buildCache: "0B",
        marginPct: 10,
      },
    ],
    rel: ["docker-disk-space-recovery-calculator", "docker-log-size-calculator", "docker-resource-capacity-planner"],
    refs: ["volumes", ...REFS],
    run: (o) => {
      const sz = (n: string) => {
        const v = parseBytes(o.str(n, "") ?? "");
        if (v === null) fail("bBadValue", { name: n, detail: "a size like 300MB or 20GB" });
        return v;
      };
      const img = o.int("images", 10, 0, 100000);
      const per = sz("imageSize");
      const ver = o.int("versionsKept", 3, 1, 1000);
      const share = o.int("sharePct", 60, 0, 95) / 100;
      const images = img * per * (1 + (ver - 1) * (1 - share));
      const vols = sz("volumes");
      const volY = vols * (1 + o.int("growthPctYear", 50, 0, 10000) / 100);
      const logs = o.int("containers", 10, 0, 100000) * sz("logPer");
      const cache = sz("buildCache");
      const base = images + volY + logs + cache;
      const total = base * (1 + o.int("marginPct", 25, 0, 500) / 100);
      return {
        images: fmtBytes(images),
        volumesInOneYear: fmtBytes(volY),
        logs: fmtBytes(logs),
        buildCache: fmtBytes(cache),
        subtotal: fmtBytes(base),
        recommendedDisk: fmtBytes(total),
        note: "Put /var/lib/docker on its own volume so a full Docker disk does not take the OS down.",
      };
    },
  }),

  "docker-network-bandwidth-calculator": mk({
    kh: "កម្មវិធីគណនា bandwidth បណ្តាញរបស់ Docker",
    ov: [
      "Converts requests per second and payload size into Mbit/s (with protocol overhead and replicas), compares it with a link capacity, and estimates the time to pull an image over a link.",
      "បម្លែងសំណើក្នុងមួយវិនាទី និងទំហំ payload ទៅ Mbit/s (ជាមួយថ្លៃដើម protocol និង replicas) ប្រៀបធៀបជាមួយសមត្ថភាពតំណ និងប៉ាន់ស្មានពេលទាញរូបភាពតាមតំណ។",
    ],
    use: ["Use it to size the NIC or the registry link for a cluster.", "ប្រើវាដើម្បីកំណត់ទំហំ NIC ឬតំណ registry សម្រាប់ចង្កោម។"],
    lim: CALC(
      `${NOTE} Real traffic is bursty: plan for the peak, not the average.`,
      `${NOTE_KH} ចរាចរពិតមានការផ្ទុះ៖ រៀបចំសម្រាប់កំពូល មិនមែនមធ្យមទេ។`,
    ),
    input: false,
    opts: [
      nu("rps", 500, 1, 10000000, "Requests per second (peak).", "សំណើក្នុងមួយវិនាទី (កំពូល)។"),
      tx("request", "2KB", "Request size.", "ទំហំសំណើ។"),
      tx("response", "50KB", "Response size.", "ទំហំការឆ្លើយតប។"),
      nu("overheadPct", 10, 0, 200, "Protocol overhead (TCP/IP/TLS) %.", "ថ្លៃដើម protocol (TCP/IP/TLS) %។"),
      nu("linkMbps", 1000, 1, 10000000, "Link capacity (Mbit/s).", "សមត្ថភាពតំណ (Mbit/s)។"),
      tx("imageSize", "500MB", "Image size for the pull time estimate.", "ទំហំរូបភាពសម្រាប់ការប៉ាន់ស្មានពេលទាញ។"),
      nu("pullers", 1, 1, 100000, "Hosts pulling at the same time.", "host ដែលទាញក្នុងពេលតែមួយ។"),
    ],
    s: [{}, { rps: 5000, response: "200KB", linkMbps: 100, imageSize: "1GB", pullers: 10 }],
    rel: ["docker-network-usage-analyzer", "docker-resource-capacity-planner", "docker-container-density-calculator"],
    refs: ["networking", ...REFS],
    run: (o) => {
      const sz = (n: string) => {
        const v = parseBytes(o.str(n, "") ?? "");
        if (v === null) fail("bBadValue", { name: n, detail: "a size like 2KB" });
        return v;
      };
      const rps = o.int("rps", 500, 1, 10_000_000);
      const ov = 1 + o.int("overheadPct", 10, 0, 200) / 100;
      const inM = (rps * sz("request") * 8 * ov) / 1e6;
      const outM = (rps * sz("response") * 8 * ov) / 1e6;
      const link = o.int("linkMbps", 1000, 1, 10_000_000);
      const pull = (sz("imageSize") * 8) / 1e6 / (link / o.int("pullers", 1, 1, 100000));
      return {
        incomingMbps: round(inM, 2),
        outgoingMbps: round(outM, 2),
        outgoingOfLink: `${pct(outM, link)}%`,
        status: outM / link > 0.7 ? "above 70% of the link: little room for bursts" : "within the link",
        imagePullSeconds: round(pull, 1),
        imagePullNote: `${o.int("pullers", 1, 1, 100000)} host(s) share the ${link} Mbit/s link; the registry and disk speed also matter.`,
      };
    },
  }),

  "docker-container-startup-time-analyzer": mk({
    kh: "កម្មវិធីវិភាគពេលចាប់ផ្តើម container របស់ Docker",
    ov: [
      "Reads docker inspect JSON and shows created-to-started time, how long the container has run or when it stopped, restart count, and the time from start to the first successful health check (from the health log).",
      "អាន JSON docker inspect ហើយបង្ហាញពេលពីបង្កើតដល់ចាប់ផ្តើម រយៈពេលដែល container ដំណើរការ ឬពេលវាឈប់ ចំនួនចាប់ផ្តើមឡើងវិញ និងពេលពីចាប់ផ្តើមដល់ការពិនិត្យសុខភាពជោគជ័យដំបូង (ពី health log)។",
    ],
    use: [
      "Use it to see whether slow readiness comes from container start or from the application.",
      "ប្រើវាដើម្បីមើលថាការត្រៀមខ្លួនយឺតមកពីការចាប់ផ្តើម container ឬកម្មវិធី។",
    ],
    lim: lim(
      "ana",
      "Docker keeps only the last 5 health results, so the first success may not be in the log of a long-running container. Times are those recorded by Docker, with its clock; image pull time is not included.",
      "Docker រក្សាតែលទ្ធផលសុខភាព ៥ ចុងក្រោយ ដូច្នេះភាពជោគជ័យដំបូងអាចមិនមានក្នុង log របស់ container ដែលដំណើរការយូរ។ ពេលគឺដូចដែល Docker កត់ត្រា ជាមួយនាឡិការបស់វា៖ ពេលទាញរូបភាពមិនរួមបញ្ចូលទេ។",
    ),
    s: [
      {
        input:
          '[{"Name":"/api","Created":"2026-01-02T03:04:00.000000000Z","RestartCount":1,"State":{"Status":"running","StartedAt":"2026-01-02T03:04:02.000000000Z","FinishedAt":"0001-01-01T00:00:00Z","Health":{"Status":"healthy","Log":[{"Start":"2026-01-02T03:04:12Z","End":"2026-01-02T03:04:13Z","ExitCode":1},{"Start":"2026-01-02T03:04:42Z","End":"2026-01-02T03:04:43Z","ExitCode":0}]}}}]',
      },
      {
        input:
          '{"Name":"/job","Created":"2026-01-02T03:00:00Z","RestartCount":0,"State":{"Status":"exited","StartedAt":"2026-01-02T03:00:01Z","FinishedAt":"2026-01-02T03:00:09Z","ExitCode":0}}',
      },
    ],
    rel: ["docker-health-check-status-analyzer", "docker-events-analyzer", "docker-health-check-generator"],
    refs: ["cli-reference"],
    run: (_o, text) => {
      const j = parseJson(text);
      const rows = (Array.isArray(j) ? j : [j]).map(obj).slice(0, 200);
      const t = (s: unknown): number | null => {
        const v = Date.parse(str(s));
        return Number.isNaN(v) || str(s).startsWith("0001") ? null : v;
      };
      return {
        containers: rows.map((c) => {
          const st = obj(c.State);
          const cr = t(c.Created);
          const sa = t(st.StartedAt);
          const fa = t(st.FinishedAt);
          const log = arr(obj(st.Health).Log).map(obj);
          const ok = log.find((l) => num(l.ExitCode, 1) === 0);
          const okAt = ok ? t(ok.End) : null;
          const sec = (a: number | null, b: number | null) => (a !== null && b !== null ? round((b - a) / 1000, 2) : "(not available)");
          return {
            name: str(c.Name).replace(/^\//, ""),
            status: str(st.Status),
            createdToStartedSeconds: sec(cr, sa),
            startedToFirstHealthyCheckSeconds: ok ? sec(sa, okAt) : "(no successful check in the stored log)",
            ranSeconds: fa !== null && sa !== null ? sec(sa, fa) : "(still running or unknown)",
            restartCount: num(c.RestartCount),
            note: num(c.RestartCount) > 0 ? "The container restarted: StartedAt is the latest start." : undefined,
          };
        }),
      };
    },
  }),

  "docker-resource-limit-advisor": mk({
    kh: "កម្មវិធីណែនាំដែនកំណត់ធនធានរបស់ Docker",
    ov: [
      "Suggests --memory and --cpus per container from a 'docker stats' snapshot plus a headroom factor, rounds them to friendly values and writes the Compose limits.",
      "ផ្តល់យោបល់ --memory និង --cpus ក្នុងមួយ container ពីរូបថត 'docker stats' បូកកត្តាចន្លោះ បង្គត់ទៅតម្លៃងាយចាំ ហើយសរសេរដែនកំណត់ Compose។",
    ],
    use: ["Take snapshots during the busiest hour and paste the highest values.", "យករូបថតក្នុងម៉ោងរវល់បំផុត ហើយបិទភ្ជាប់តម្លៃខ្ពស់បំផុត។"],
    lim: lim(
      "ana",
      "One snapshot is not a peak: limits set from a quiet moment get the container killed (OOM) or throttled. Treat the result as a first guess and watch the OOMKilled flag.",
      "រូបថតមួយមិនមែនជាកំពូលទេ៖ ដែនកំណត់ដែលកំណត់ពីពេលស្ងាត់ធ្វើឲ្យ container ត្រូវបានសម្លាប់ (OOM) ឬកំណត់ល្បឿន។ ចាត់ទុកលទ្ធផលជាការទស្សន៍ទាយដំបូង ហើយមើលទង់ OOMKilled។",
    ),
    opts: [nu("headroomPct", 50, 0, 500, "Headroom above the observed value (%).", "ចន្លោះលើសតម្លៃដែលបានសង្កេត (%)។")],
    s: [{ input: STATS }, { input: STATS, headroomPct: 100 }],
    rel: ["docker-cpu-resource-calculator", "docker-memory-resource-calculator", "docker-stats-analyzer"],
    refs: REFS,
    run: (o, text) => {
      const r = parseStats(text);
      const k = 1 + o.int("headroomPct", 50, 0, 500) / 100;
      const steps = [64, 128, 256, 384, 512, 768, 1024, 1536, 2048, 3072, 4096, 6144, 8192, 12288, 16384, 32768];
      const rows = r.map((x) => {
        const memMb = (x.memUsed * k) / 1024 ** 2;
        const mem = steps.find((s) => s >= memMb) ?? Math.ceil(memMb / 1024) * 1024;
        const cpu = Math.max(0.25, Math.ceil(((x.cpu / 100) * k) / 0.25) * 0.25);
        return {
          container: x.name || x.id,
          observedCpu: `${x.cpu}%`,
          observedMemory: fmtBytes(x.memUsed),
          suggestedMemory: mem >= 1024 && mem % 1024 === 0 ? `${mem / 1024}g` : `${mem}m`,
          suggestedCpus: cpu,
        };
      });
      return {
        containers: rows,
        composeLimits: rows
          .map(
            (x) =>
              `${x.container}:\n  deploy:\n    resources:\n      limits:\n        cpus: "${x.suggestedCpus}"\n        memory: ${x.suggestedMemory.toUpperCase().replace(/M$/, "M").replace(/G$/, "G")}`,
          )
          .join("\n"),
        note: "Databases and JVMs often use all the memory they are given: check their own settings (shared_buffers, heap) before you set a limit.",
      };
    },
  }),

  "docker-performance-report-generator": mk({
    kh: "កម្មវិធីបង្កើតរបាយការណ៍ប្រសិទ្ធភាពរបស់ Docker",
    ov: [
      "Builds a Markdown performance report from a Dockerfile or a Compose file (auto-detected): the findings ordered by severity with the fix for each, and a short action list.",
      "បង្កើតរបាយការណ៍ប្រសិទ្ធភាព Markdown ពី Dockerfile ឬឯកសារ Compose (រកឃើញដោយស្វ័យប្រវត្តិ)៖ លទ្ធផលតាមលំដាប់ធ្ងន់ធ្ងរជាមួយដំណោះស្រាយនីមួយៗ និងបញ្ជីសកម្មភាពខ្លី។",
    ],
    use: ["Use it for a review ticket or a pull request description.", "ប្រើវាសម្រាប់ ticket ពិនិត្យ ឬការពិពណ៌នា pull request។"],
    lim: lim(
      "ana",
      "Static reading only: nothing is built, timed or measured, and no saving is promised. Measure before and after with docker build and docker image ls.",
      "ការអានបែបស្ថិតប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបាន build វាស់ពេល ឬវាស់ទេ ហើយគ្មានការសន្សំត្រូវបានសន្យាទេ។ វាស់មុន និងក្រោយដោយ docker build និង docker image ls។",
    ),
    opts: [tx("title", "Docker performance review", "Report title.", "ចំណងជើងរបាយការណ៍។")],
    s: [
      { input: 'FROM node:22\nWORKDIR /app\nCOPY . .\nRUN npm install\nRUN npm run build\nCMD ["node","dist/server.js"]' },
      { input: "services:\n  web:\n    image: nginx:1.27\n    volumes:\n      - ./site:/usr/share/nginx/html" },
    ],
    rel: ["docker-build-optimization-analyzer", "docker-compose-performance-analyzer", "docker-monitoring-report-generator"],
    refs: ["dockerfile-best-practices", "compose-spec"],
    run: (o, text) => {
      const isCompose = /^\s*services:/m.test(text) && !/^\s*FROM\s/im.test(text);
      const tips = isCompose ? composeTips(parseCompose(text)) : dockerfileTips(readDockerfile(text));
      const sum = tipSummary(tips) as { findings: typeof tips; bySeverity: Record<string, number> };
      const title = plain("title", o.str("title", "Docker performance review") ?? "").replace(/[\r\n#]/g, " ");
      const L = [
        `# ${title}`,
        "",
        `Input: ${isCompose ? "Compose file" : "Dockerfile"} (static analysis, nothing was built or measured).`,
        "",
        "## Summary",
        ...Object.entries(sum.bySeverity).map(([k, v]) => `- ${k}: ${v}`),
        "",
        "## Findings",
      ];
      if (sum.findings.length === 0) L.push("- No known pattern was found.");
      for (const t of sum.findings)
        L.push(`- [${t.severity}] ${t.line ? `line ${t.line}: ` : ""}${t.rule}: ${t.message}`, `  - Fix: ${t.fix}`);
      L.push(
        "",
        "## Next steps",
        "- Apply the high and medium items first.",
        "- Measure build time and image size before and after (docker build --progress=plain, docker image ls).",
        "- Re-run this review after the change.",
      );
      return out(`${L.join("\n")}\n`, "docker-performance-report.md", {}, "text/markdown");
    },
  }),
};
