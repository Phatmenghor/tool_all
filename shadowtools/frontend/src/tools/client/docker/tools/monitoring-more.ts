/* Docker Tools: stats, events and health check tools (agent B). They read pasted `docker stats`, `docker events` and `docker inspect` output. */
import {
  O,
  arr,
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
  parseDuration,
  parseJson,
  pct,
  plain,
  round,
  se,
  shellOf,
  str,
  tx,
  block,
  type DockerTool,
} from "../core/b-kit";
import { countBy, iso, parseStats, parseTs, type StatRow } from "../core/b-logs";
import { parseCompose, servicesOf } from "../core/compose";
import { parseDockerfile } from "../core/dockerfile";

const REFS = ["cli-reference", "resource-constraints"];
const ANA = (en: string, kh: string) => lim("ana", en, kh);
const STATS =
  "CONTAINER ID   NAME     CPU %     MEM USAGE / LIMIT     MEM %     NET I/O           BLOCK I/O        PIDS\n1a2b3c4d5e6f   web      0.07%     25.5MiB / 512MiB      4.98%     1.2MB / 3.4MB     0B / 0B          5\n2b3c4d5e6f7a   db       182.40%   1.9GiB / 2GiB         95.01%    900kB / 1.1MB     820MB / 4.5GB    38\n3c4d5e6f7a8b   cache    0.40%     12MiB / 7.67GiB       0.15%     4kB / 2kB         0B / 0B          4";
const STATS_OK =
  "CONTAINER ID   NAME   CPU %   MEM USAGE / LIMIT   MEM %   NET I/O   BLOCK I/O   PIDS\n1a2b3c4d5e6f   api    3.20%   120MiB / 1GiB       11.72%  5MB / 8MB   0B / 0B     12";
const NOTE =
  "One 'docker stats --no-stream' sample is a single moment, not a trend; CPU % can exceed 100 on multi-core hosts (100% = one core). Memory shows the host total as the limit when no limit is set.";
const NOTE_KH =
  "គំរូ 'docker stats --no-stream' មួយគឺជាពេលតែមួយ មិនមែននិន្នាការទេ៖ CPU % អាចលើស 100 លើ host ច្រើន core (100% = មួយ core)។ ការចងចាំបង្ហាញសរុប host ជាដែនកំណត់ពេលមិនបានកំណត់ដែនកំណត់។";
const sum = (r: StatRow[], f: (x: StatRow) => number): number => r.reduce((s, x) => s + f(x), 0);
const view = (x: StatRow) => ({
  name: x.name || x.id,
  cpu: `${x.cpu}%`,
  memory: `${fmtBytes(x.memUsed)} / ${x.memLimit ? fmtBytes(x.memLimit) : "-"}`,
  memPct: `${x.memPct}%`,
  net: `${fmtBytes(x.netIn, 1000)} in / ${fmtBytes(x.netOut, 1000)} out`,
  block: `${fmtBytes(x.blkIn, 1000)} read / ${fmtBytes(x.blkOut, 1000)} written`,
  pids: x.pids,
});
const th = (n: string, d: number, en: string, kh: string) => nu(n, d, 1, 100000, en, kh);

export const monitoringMoreTools: Record<string, DockerTool> = {
  "docker-stats-output-parser": mk({
    kh: "កម្មវិធីញែកលទ្ធផល docker stats",
    ov: [
      "Turns 'docker stats --no-stream' (table or --format json) into clean numbers: CPU %, memory bytes and limit, memory %, network and block I/O bytes, processes.",
      "បម្លែង 'docker stats --no-stream' (តារាង ឬ --format json) ទៅជាលេខស្អាត៖ CPU % បៃការចងចាំ និងដែនកំណត់ ការចងចាំ % បៃបណ្តាញ និង block I/O ដំណើរការ។",
    ],
    use: ["Use it to feed a snapshot into a spreadsheet or a script.", "ប្រើវាដើម្បីបញ្ជូនរូបថតទៅសៀវភៅបញ្ជី ឬស្គ្រីប។"],
    lim: ANA(NOTE, NOTE_KH),
    s: [
      { input: STATS },
      {
        input:
          '{"BlockIO":"0B / 0B","CPUPerc":"0.07%","Container":"1a2b3c4d5e6f","ID":"1a2b3c4d5e6f","MemPerc":"4.98%","MemUsage":"25.5MiB / 512MiB","Name":"web","NetIO":"1.2MB / 3.4MB","PIDs":"5"}',
      },
    ],
    rel: ["docker-stats-analyzer", "docker-cpu-usage-analyzer", "docker-memory-usage-analyzer"],
    refs: REFS,
    run: (_o, text) =>
      out(
        JSON.stringify(
          parseStats(text).map((x) => ({
            name: x.name,
            id: x.id,
            cpuPercent: x.cpu,
            memoryBytes: x.memUsed,
            memoryLimitBytes: x.memLimit,
            memoryPercent: x.memPct,
            netRxBytes: x.netIn,
            netTxBytes: x.netOut,
            blockReadBytes: x.blkIn,
            blockWriteBytes: x.blkOut,
            pids: x.pids,
          })),
          null,
          2,
        ),
        "docker-stats.json",
        {},
        "application/json",
      ),
  }),

  "docker-stats-analyzer": mk({
    kh: "កម្មវិធីវិភាគ docker stats",
    ov: [
      "Finds the top consumers of CPU, memory, network and disk in a stats snapshot and flags containers above the CPU and memory thresholds you set.",
      "រកអ្នកប្រើប្រាស់ CPU ការចងចាំ បណ្តាញ និងថាសខ្ពស់បំផុតក្នុងរូបថត stats ហើយសម្គាល់ container ដែលលើសកម្រិត CPU និងការចងចាំដែលអ្នកកំណត់។",
    ],
    use: ["Use it as a quick triage of a busy host.", "ប្រើវាជាការចាត់ថ្នាក់រហ័សនៃ host ដែលរវល់។"],
    lim: ANA(NOTE, NOTE_KH),
    opts: [
      th("cpuWarn", 80, "CPU % warning threshold.", "កម្រិតព្រមាន CPU %។"),
      th("memWarn", 80, "Memory % warning threshold.", "កម្រិតព្រមាន ការចងចាំ %។"),
    ],
    s: [{ input: STATS }, { input: STATS_OK, cpuWarn: 50, memWarn: 50 }],
    rel: ["docker-cpu-usage-analyzer", "docker-memory-usage-analyzer", "docker-resource-usage-calculator"],
    refs: REFS,
    run: (o, text) => {
      const r = parseStats(text);
      const cw = o.int("cpuWarn", 80, 1, 100000);
      const mw = o.int("memWarn", 80, 1, 100000);
      const t = (f: (x: StatRow) => number) =>
        [...r]
          .sort((a, b) => f(b) - f(a))
          .slice(0, 3)
          .map((x) => x.name || x.id);
      return {
        containers: r.length,
        topCpu: t((x) => x.cpu),
        topMemory: t((x) => x.memUsed),
        topNetwork: t((x) => x.netIn + x.netOut),
        topDisk: t((x) => x.blkIn + x.blkOut),
        warnings: r.flatMap((x) => [
          ...(x.cpu >= cw ? [`${x.name || x.id}: CPU ${x.cpu}% >= ${cw}%`] : []),
          ...(x.memPct >= mw ? [`${x.name || x.id}: memory ${x.memPct}% >= ${mw}%`] : []),
        ]),
        totalCpu: `${round(
          sum(r, (x) => x.cpu),
          2,
        )}%`,
        totalMemory: fmtBytes(sum(r, (x) => x.memUsed)),
        rows: r.map(view),
      };
    },
  }),

  "docker-cpu-usage-analyzer": mk({
    kh: "កម្មវិធីវិភាគការប្រើ CPU របស់ Docker",
    ov: [
      "Reads CPU % of each container, converts it to cores (100% = 1 core), compares with a host core count and flags containers near a limit you provide.",
      "អាន CPU % នៃ container នីមួយៗ បម្លែងទៅជា core (100% = 1 core) ប្រៀបធៀបជាមួយចំនួន core របស់ host ហើយសម្គាល់ container ជិតដែនកំណត់ដែលអ្នកផ្តល់។",
    ],
    use: ["Use it to size --cpus limits from observed use.", "ប្រើវាដើម្បីកំណត់ទំហំដែនកំណត់ --cpus ពីការប្រើដែលបានសង្កេត។"],
    lim: ANA(NOTE, NOTE_KH),
    opts: [
      th("hostCores", 4, "CPU cores of the host.", "ចំនួន core របស់ host។"),
      nu("cpusLimit", 0, 0, 1024, "The --cpus limit your containers have (0 = none).", "ដែនកំណត់ --cpus ដែល container មាន (0 = គ្មាន)។"),
    ],
    s: [
      { input: STATS, hostCores: 4 },
      { input: STATS_OK, hostCores: 2, cpusLimit: 1 },
    ],
    rel: ["docker-stats-analyzer", "docker-cpu-resource-calculator", "docker-resource-limit-advisor"],
    refs: REFS,
    run: (o, text) => {
      const r = parseStats(text);
      const cores = o.int("hostCores", 4, 1, 100000);
      const lim2 = o.int("cpusLimit", 0, 0, 1024);
      return {
        hostCores: cores,
        totalCores: round(sum(r, (x) => x.cpu) / 100, 2),
        hostLoadPercent: pct(sum(r, (x) => x.cpu) / 100, cores),
        containers: [...r]
          .sort((a, b) => b.cpu - a.cpu)
          .map((x) => ({
            name: x.name || x.id,
            cpu: `${x.cpu}%`,
            cores: round(x.cpu / 100, 2),
            ...(lim2
              ? { ofLimit: `${pct(x.cpu / 100, lim2)}%`, status: x.cpu / 100 >= lim2 * 0.9 ? "at the limit: throttled" : "ok" }
              : {}),
          })),
        note: "A snapshot: sample several times under load before you set a limit.",
      };
    },
  }),

  "docker-memory-usage-analyzer": mk({
    kh: "កម្មវិធីវិភាគការប្រើការចងចាំរបស់ Docker",
    ov: [
      "Reads memory use and limit per container, shows how close each is to its limit, and flags containers without a limit (the limit shown equals the host memory) and those above a threshold.",
      "អានការប្រើ និងដែនកំណត់ការចងចាំក្នុង container នីមួយៗ បង្ហាញថាជិតដែនកំណត់ប៉ុណ្ណា ហើយសម្គាល់ container ដែលគ្មានដែនកំណត់ (ដែនកំណត់បង្ហាញស្មើការចងចាំ host) និងលើសកម្រិត។",
    ],
    use: [
      "Use it to find out-of-memory risks and containers that need --memory.",
      "ប្រើវាដើម្បីរកហានិភ័យអស់ការចងចាំ និង container ដែលត្រូវការ --memory។",
    ],
    lim: ANA(NOTE, NOTE_KH),
    opts: [
      th("hostMemoryGb", 8, "Host memory in GB (to spot containers without a limit).", "ការចងចាំ host ជា GB (ដើម្បីរក container គ្មានដែនកំណត់)។"),
      th("warn", 85, "Warning threshold (%).", "កម្រិតព្រមាន (%)។"),
    ],
    s: [
      { input: STATS, hostMemoryGb: 8 },
      { input: STATS_OK, hostMemoryGb: 8, warn: 10 },
    ],
    rel: ["docker-stats-analyzer", "docker-memory-resource-calculator", "docker-resource-limit-advisor"],
    refs: REFS,
    run: (o, text) => {
      const r = parseStats(text);
      const host = o.int("hostMemoryGb", 8, 1, 100000) * 1024 ** 3;
      const w = o.int("warn", 85, 1, 100000);
      const noLimit = (x: StatRow) => x.memLimit > 0 && x.memLimit >= host * 0.9;
      return {
        totalUsed: fmtBytes(sum(r, (x) => x.memUsed)),
        withoutLimit: r.filter(noLimit).map((x) => x.name || x.id),
        nearLimit: r.filter((x) => !noLimit(x) && x.memPct >= w).map((x) => `${x.name || x.id} (${x.memPct}%)`),
        containers: [...r]
          .sort((a, b) => b.memUsed - a.memUsed)
          .map((x) => ({
            name: x.name || x.id,
            used: fmtBytes(x.memUsed),
            limit: noLimit(x) ? "none (host memory)" : fmtBytes(x.memLimit),
            percent: `${x.memPct}%`,
          })),
        advice:
          "Containers near their limit are killed by the kernel (exit code 137, OOMKilled in docker inspect). Set --memory and a --memory-reservation.",
      };
    },
  }),

  "docker-network-usage-analyzer": mk({
    kh: "កម្មវិធីវិភាគការប្រើបណ្តាញរបស់ Docker",
    ov: [
      "Reads NET I/O of each container (bytes received and sent since the container started), ranks them and shows the share of the total.",
      "អាន NET I/O នៃ container នីមួយៗ (បៃដែលបានទទួល និងផ្ញើចាប់តាំងពី container ចាប់ផ្តើម) ចាត់ថ្នាក់ និងបង្ហាញចំណែកនៃសរុប។",
    ],
    use: [
      "Use it to find the chatty container. Pair it with the bandwidth calculator for capacity planning.",
      "ប្រើវាដើម្បីរក container ដែលនិយាយច្រើន។ ផ្គូផ្គងជាមួយកម្មវិធីគណនា bandwidth សម្រាប់ផែនការសមត្ថភាព។",
    ],
    lim: ANA(
      "The counters are totals since the container started, not rates: divide by the uptime to get a rate. Traffic through the host network mode is not separated.",
      "ម៉ែត្រជាសរុបចាប់តាំងពី container ចាប់ផ្តើម មិនមែនអត្រាទេ៖ ចែកនឹងរយៈពេលដំណើរការដើម្បីបានអត្រា។ ចរាចរតាមរបៀបបណ្តាញ host មិនត្រូវបានញែកទេ។",
    ),
    s: [{ input: STATS }, { input: STATS_OK }],
    rel: ["docker-network-bandwidth-calculator", "docker-stats-analyzer", "docker-disk-i-o-analyzer"],
    refs: REFS,
    run: (_o, text) => {
      const r = parseStats(text);
      const tot = sum(r, (x) => x.netIn + x.netOut);
      return {
        totalReceived: fmtBytes(
          sum(r, (x) => x.netIn),
          1000,
        ),
        totalSent: fmtBytes(
          sum(r, (x) => x.netOut),
          1000,
        ),
        containers: [...r]
          .sort((a, b) => b.netIn + b.netOut - (a.netIn + a.netOut))
          .map((x) => ({
            name: x.name || x.id,
            received: fmtBytes(x.netIn, 1000),
            sent: fmtBytes(x.netOut, 1000),
            share: `${pct(x.netIn + x.netOut, tot)}%`,
          })),
      };
    },
  }),

  "docker-disk-i-o-analyzer": mk({
    kh: "កម្មវិធីវិភាគ disk I/O របស់ Docker",
    ov: [
      "Reads BLOCK I/O (bytes read and written since the container started), ranks containers and flags heavy writers.",
      "អាន BLOCK I/O (បៃដែលបានអាន និងសរសេរចាប់តាំងពី container ចាប់ផ្តើម) ចាត់ថ្នាក់ container និងសម្គាល់អ្នកសរសេរធ្ងន់។",
    ],
    use: ["Use it to find containers that wear out an SSD or saturate a disk.", "ប្រើវាដើម្បីរក container ដែលស៊ី SSD ឬធ្វើឲ្យថាពេញ។"],
    lim: ANA(
      "Totals since the container started, not IOPS or latency: use iostat on the host for those. Data written to volumes and to the writable layer are both counted.",
      "សរុបចាប់តាំងពី container ចាប់ផ្តើម មិនមែន IOPS ឬ latency ទេ៖ ប្រើ iostat លើ host សម្រាប់ទាំងនោះ។ ទិន្នន័យសរសេរទៅ volume និង layer សរសេរបានត្រូវបានរាប់ទាំងពីរ។",
    ),
    opts: [th("heavyGb", 10, "Flag containers that wrote more than this many GB.", "សម្គាល់ container ដែលសរសេរលើសពី GB នេះ។")],
    s: [{ input: STATS }, { input: STATS_OK, heavyGb: 1 }],
    rel: ["docker-stats-analyzer", "docker-network-usage-analyzer", "docker-storage-usage-analyzer"],
    refs: REFS,
    run: (o, text) => {
      const r = parseStats(text);
      const heavy = o.int("heavyGb", 10, 1, 100000) * 1000 ** 3;
      return {
        totalRead: fmtBytes(
          sum(r, (x) => x.blkIn),
          1000,
        ),
        totalWritten: fmtBytes(
          sum(r, (x) => x.blkOut),
          1000,
        ),
        heavyWriters: r.filter((x) => x.blkOut >= heavy).map((x) => x.name || x.id),
        containers: [...r]
          .sort((a, b) => b.blkIn + b.blkOut - (a.blkIn + a.blkOut))
          .map((x) => ({ name: x.name || x.id, read: fmtBytes(x.blkIn, 1000), written: fmtBytes(x.blkOut, 1000) })),
      };
    },
  }),

  "docker-resource-usage-calculator": mk({
    kh: "កម្មវិធីគណនាការប្រើធនធានរបស់ Docker",
    ov: [
      "Adds up CPU and memory of all containers in a stats snapshot, compares with the host size you give, and shows the headroom and how many more containers of the average size fit.",
      "បូកសរុប CPU និងការចងចាំនៃ container ទាំងអស់ក្នុងរូបថត stats ប្រៀបធៀបជាមួយទំហំ host ដែលអ្នកផ្តល់ ហើយបង្ហាញចន្លោះដែលនៅសល់ និងចំនួន container ទំហំមធ្យមដែលអាចដាក់បន្ថែម។",
    ],
    use: ["Use it before adding a service to a host.", "ប្រើវាមុនបន្ថែមសេវាទៅ host។"],
    lim: ANA(NOTE, NOTE_KH),
    opts: [
      th("hostCores", 4, "Host CPU cores.", "core CPU របស់ host។"),
      th("hostMemoryGb", 8, "Host memory (GB).", "ការចងចាំ host (GB)។"),
      nu("reservePct", 20, 0, 90, "Headroom to keep free (%).", "ចន្លោះដែលត្រូវទុកទំនេរ (%)។"),
    ],
    s: [
      { input: STATS, hostCores: 4, hostMemoryGb: 8 },
      { input: STATS_OK, hostCores: 2, hostMemoryGb: 4, reservePct: 30 },
    ],
    rel: ["docker-stats-analyzer", "docker-resource-capacity-planner", "docker-container-density-calculator"],
    refs: REFS,
    run: (o, text) => {
      const r = parseStats(text);
      const cores = o.int("hostCores", 4, 1, 100000);
      const mem = o.int("hostMemoryGb", 8, 1, 100000) * 1024 ** 3;
      const keep = 1 - o.int("reservePct", 20, 0, 90) / 100;
      const cpu = sum(r, (x) => x.cpu) / 100;
      const used = sum(r, (x) => x.memUsed);
      const avgC = cpu / r.length;
      const avgM = used / r.length;
      return {
        containers: r.length,
        cpuUsed: `${round(cpu, 2)} of ${cores} cores (${pct(cpu, cores)}%)`,
        memoryUsed: `${fmtBytes(used)} of ${fmtBytes(mem)} (${pct(used, mem)}%)`,
        cpuHeadroomCores: round(Math.max(0, cores * keep - cpu), 2),
        memoryHeadroom: fmtBytes(Math.max(0, mem * keep - used)),
        moreContainersLikeTheAverage: Math.max(
          0,
          Math.floor(Math.min(avgC > 0 ? (cores * keep - cpu) / avgC : Infinity, avgM > 0 ? (mem * keep - used) / avgM : Infinity)),
        ),
        note: "Based on this one snapshot: peak use is higher than a quiet moment.",
      };
    },
  }),

  "docker-events-parser": mk({
    kh: "កម្មវិធីញែកព្រឹត្តិការណ៍ Docker",
    ov: [
      "Turns 'docker events' output (text lines or --format '{{json .}}') into JSON records: time, type, action, id, name, image, exit code and other attributes.",
      "បម្លែងលទ្ធផល 'docker events' (បន្ទាត់អត្ថបទ ឬ --format '{{json .}}') ទៅជាកំណត់ត្រា JSON៖ ពេល ប្រភេទ សកម្មភាព id ឈ្មោះ រូបភាព exit code និងគុណលក្ខណៈផ្សេង។",
    ],
    use: ["Use it to turn a captured event stream into data.", "ប្រើវាដើម្បីបម្លែងស្ទ្រីមព្រឹត្តិការណ៍ដែលបានចាប់ជាទិន្នន័យ។"],
    lim: ANA(
      "Text lines are read with a fixed pattern (time, type, action, id, attributes in parentheses); other shapes are skipped and counted.",
      "បន្ទាត់អត្ថបទត្រូវបានអានដោយគំរូថេរ (ពេល ប្រភេទ សកម្មភាព id គុណលក្ខណៈក្នុងវង់ក្រចក)៖ ទម្រង់ផ្សេងត្រូវបានរំលង និងរាប់។",
    ),
    s: [
      {
        input:
          "2026-01-02T03:04:05.123456789Z container start 1a2b3c4d5e6f (image=nginx:1.27, name=web)\n2026-01-02T03:10:00.000000000Z container die 1a2b3c4d5e6f (exitCode=137, image=nginx:1.27, name=web)\n2026-01-02T03:10:01.000000000Z container oom 1a2b3c4d5e6f (image=nginx:1.27, name=web)",
      },
      {
        input:
          '{"status":"die","id":"abc","Type":"container","Action":"die","Actor":{"ID":"abc","Attributes":{"exitCode":"1","image":"app:1","name":"api"}},"time":1767323045,"timeNano":1767323045000000000}',
      },
    ],
    rel: ["docker-events-analyzer", "docker-logs-parser", "docker-health-check-status-analyzer"],
    refs: ["cli-reference"],
    run: (_o, text) =>
      out(
        JSON.stringify(readEvents(text).events, null, 2),
        "docker-events.json",
        { skipped: readEvents(text).skipped },
        "application/json",
      ),
  }),

  "docker-events-analyzer": mk({
    kh: "កម្មវិធីវិភាគព្រឹត្តិការណ៍ Docker",
    ov: [
      "Analyzes 'docker events': counts per type and action, containers that died or restarted repeatedly, OOM kills, exit codes explained (137, 139, 143...) and unhealthy transitions.",
      "វិភាគ 'docker events'៖ ចំនួនតាមប្រភេទ និងសកម្មភាព container ដែលស្លាប់ ឬចាប់ផ្តើមឡើងវិញច្រើនដង OOM kill ការពន្យល់ exit code (137, 139, 143...) និងការផ្លាស់ប្តូរមិនមានសុខភាព។",
    ],
    use: ["Use it to see why a container keeps restarting.", "ប្រើវាដើម្បីមើលថាហេតុអ្វី container ចាប់ផ្តើមឡើងវិញជាប់ជានិច្ច។"],
    lim: ANA(
      "Only the events you captured: 'docker events --since 1h --until now' gives a bounded history. An exit code table explains common values; the app's own logs give the real reason.",
      "តែព្រឹត្តិការណ៍ដែលអ្នកបានចាប់៖ 'docker events --since 1h --until now' ផ្តល់ប្រវត្តិមានកំណត់។ តារាង exit code ពន្យល់តម្លៃទូទៅ៖ log របស់កម្មវិធីផ្តល់មូលហេតុពិត។",
    ),
    opts: [
      nu(
        "flapAfter",
        3,
        2,
        1000,
        "Flag a container with at least this many 'die' events.",
        "សម្គាល់ container ដែលមានយ៉ាងហោចណាស់ព្រឹត្តិការណ៍ 'die' ចំនួននេះ។",
      ),
    ],
    s: [
      {
        input:
          "2026-01-02T03:04:05Z container die aaa (exitCode=137, image=db:1, name=db)\n2026-01-02T03:05:05Z container oom aaa (image=db:1, name=db)\n2026-01-02T03:06:05Z container die aaa (exitCode=137, image=db:1, name=db)\n2026-01-02T03:07:05Z container die aaa (exitCode=1, image=db:1, name=db)\n2026-01-02T03:07:06Z container health_status: unhealthy aaa (image=db:1, name=db)",
      },
      { input: "2026-01-02T03:04:05Z container start bbb (image=web:1, name=web)", flapAfter: 2 },
    ],
    rel: ["docker-events-parser", "docker-health-check-status-analyzer", "docker-logs-analyzer"],
    refs: ["cli-reference"],
    run: (o, text) => {
      const { events } = readEvents(text);
      if (events.length === 0) fail("bNoData", { what: "docker event" });
      const CODES: Record<string, string> = {
        "0": "exited normally",
        "1": "application error",
        "2": "misuse of a shell command",
        "125": "docker run itself failed",
        "126": "command cannot be run (permission)",
        "127": "command not found",
        "130": "interrupted (SIGINT)",
        "137": "killed (SIGKILL): often out of memory or docker kill",
        "139": "segmentation fault (SIGSEGV)",
        "143": "terminated (SIGTERM): normal stop",
      };
      const dies = events.filter((e) => e.type === "container" && e.action === "die");
      const byName = countBy(dies, (e) => e.name || e.id);
      return {
        events: events.length,
        byAction: Object.fromEntries(countBy(events, (e) => `${e.type} ${e.action}`).slice(0, 20)),
        oomKills: events.filter((e) => e.action === "oom").map((e) => e.name || e.id),
        restartingOften: byName
          .filter(([, n]) => n >= o.int("flapAfter", 3, 2, 1000))
          .map(([name, n]) => ({ container: name, dieEvents: n })),
        exitCodes: countBy(dies, (e) => e.exitCode || "?").map(([c, n]) => ({
          code: c,
          count: n,
          meaning: CODES[c] ?? "see the application's documentation",
        })),
        unhealthy: events.filter((e) => /unhealthy/.test(e.action)).map((e) => ({ container: e.name || e.id, time: e.time })),
      };
    },
  }),

  "docker-health-check-generator": mk({
    kh: "កម្មវិធីបង្កើតការពិនិត្យសុខភាពរបស់ Docker",
    ov: [
      "Writes a HEALTHCHECK for a Dockerfile, a Compose healthcheck and docker run flags, for HTTP (curl or wget), TCP, PostgreSQL, MySQL, Redis or a custom command, with interval, timeout, retries, start period and start interval.",
      "សរសេរ HEALTHCHECK សម្រាប់ Dockerfile, healthcheck របស់ Compose និងទង់ docker run សម្រាប់ HTTP (curl ឬ wget) TCP PostgreSQL MySQL Redis ឬពាក្យបញ្ជាផ្ទាល់ខ្លួន ជាមួយ interval timeout retries start period និង start interval។",
    ],
    use: [
      "Use it so that 'depends_on: condition: service_healthy' and orchestrators know when a service is really ready.",
      "ប្រើវាដើម្បីឲ្យ 'depends_on: condition: service_healthy' និង orchestrator ដឹងថាសេវាពិតជាត្រៀមរួច។",
    ],
    lim: lim(
      "gen",
      "The command runs INSIDE the container: curl or wget must exist in the image (minimal and distroless images often have neither). A health check that only tests the process, not the dependency, can say healthy while the app is broken.",
      "ពាក្យបញ្ជាដំណើរការនៅ ក្នុង container៖ curl ឬ wget ត្រូវតែមានក្នុងរូបភាព (រូបភាពតូច និង distroless ជារឿយៗគ្មានទាំងពីរ)។ ការពិនិត្យសុខភាពដែលសាកល្បងតែដំណើរការ មិនមែនភាពពឹងផ្អែក អាចនិយាយថាមានសុខភាពពេលកម្មវិធីខូច។",
    ),
    input: false,
    opts: [
      se("kind", ["http-curl", "http-wget", "tcp", "postgres", "mysql", "redis", "custom"], "http-curl", "Check type.", "ប្រភេទការពិនិត្យ។"),
      tx("url", "http://localhost:8080/health", "URL for http checks.", "URL សម្រាប់ការពិនិត្យ http។"),
      nu("port", 8080, 1, 65535, "Port for the tcp check.", "ច្រកសម្រាប់ការពិនិត្យ tcp។"),
      tx("command", "", "Custom command (shell form).", "ពាក្យបញ្ជាផ្ទាល់ខ្លួន (ទម្រង់ shell)។"),
      tx("interval", "30s", "Time between checks (interval).", "ពេលវេលារវាងការពិនិត្យ (interval)។"),
      tx("timeout", "5s", "Time after which one check fails (timeout).", "ពេលវេលាដែលការពិនិត្យមួយបរាជ័យ (timeout)។"),
      nu("retries", 3, 1, 100, "Consecutive failures before unhealthy (retries).", "ចំនួនបរាជ័យជាប់គ្នាមុនមិនមានសុខភាព (retries)។"),
      tx("startPeriod", "20s", "Grace period at start (start_period).", "រយៈពេលអនុគ្រោះពេលចាប់ផ្តើម (start_period)។"),
      tx("startInterval", "", "start_interval (Docker 25+; empty = not set).", "start_interval (Docker 25+៖ ទទេ = មិនកំណត់)។"),
      O.shell,
    ],
    s: [{}, { kind: "postgres", interval: "10s", timeout: "3s", retries: 5, startPeriod: "30s", shell: "powershell" }],
    rel: ["docker-health-check-validator", "docker-health-check-status-analyzer", "docker-compose-generator"],
    refs: ["dockerfile-reference", "compose-spec"],
    run: (o) => {
      const shell = shellOf(o);
      const k = o.choice("kind", ["http-curl", "http-wget", "tcp", "postgres", "mysql", "redis", "custom"] as const, "http-curl");
      const url = plain("url", o.str("url", "http://localhost:8080/health") ?? "");
      if ((k === "http-curl" || k === "http-wget") && !/^https?:\/\/[^\s'"`$;&|<>\\]+$/.test(url))
        fail("bBadValue", { name: "url", detail: "http(s) URL without spaces or shell characters" });
      const port = o.int("port", 8080, 1, 65535);
      const d: Record<string, string> = {};
      for (const n of ["interval", "timeout", "startPeriod"] as const) {
        const v = (o.str(n, "") ?? "").trim();
        if (v && parseDuration(v) === null) fail("bBadValue", { name: n, detail: "duration like 30s or 1m" });
        d[n] = v;
      }
      const si = (o.str("startInterval", "") ?? "").trim();
      if (si && parseDuration(si) === null) fail("bBadValue", { name: "startInterval", detail: "duration like 5s" });
      const cmds: Record<string, string> = {
        "http-curl": `curl -fsS ${url} || exit 1`,
        "http-wget": `wget -qO- ${url} > /dev/null || exit 1`,
        tcp: `nc -z localhost ${port} || exit 1`,
        postgres: 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
        mysql: "mysqladmin ping -h localhost --silent",
        redis: "redis-cli ping | grep -q PONG",
        custom: (o.str("command", "") ?? "").trim(),
      };
      const cmd = cmds[k];
      if (!cmd) fail("emptyInput", { name: "command" });
      if (/[\u0000-\u001f]/.test(cmd)) fail("bBadValue", { name: "command", detail: "control character" });
      const retries = o.int("retries", 3, 1, 100);
      const fl = (a: string, b: string) => (b ? ` --${a}=${b}` : "");
      const df = `HEALTHCHECK${fl("interval", d.interval)}${fl("timeout", d.timeout)}${fl("start-period", d.startPeriod)}${fl("start-interval", si)} --retries=${retries} \\\n  CMD ${cmd}`;
      const comp = [
        "healthcheck:",
        `  test: ["CMD-SHELL", ${JSON.stringify(cmd)}]`,
        ...(d.interval ? [`  interval: ${d.interval}`] : []),
        ...(d.timeout ? [`  timeout: ${d.timeout}`] : []),
        `  retries: ${retries}`,
        ...(d.startPeriod ? [`  start_period: ${d.startPeriod}`] : []),
        ...(si ? [`  start_interval: ${si}`] : []),
      ]
        .join("\n    ")
        .replace(/^/, "    ");
      const run = block(
        shell,
        ["docker", "run", "-d"],
        [
          ["--health-cmd", cmd],
          d.interval && ["--health-interval", d.interval],
          d.timeout && ["--health-timeout", d.timeout],
          ["--health-retries", String(retries)],
          d.startPeriod && ["--health-start-period", d.startPeriod],
          si && ["--health-start-interval", si],
        ],
        ["IMAGE"],
      );
      return out(
        join(
          doc(shell, "Health check", "Linux containers (Windows containers use CMD with PowerShell commands)"),
          cmt("Dockerfile:"),
          df,
          cmt("Compose Specification (under a service):"),
          comp,
          cmt("docker run:"),
          run,
          cmt("Read the result: docker inspect --format '{{json .State.Health}}' NAME   and   docker ps (STATUS shows healthy/unhealthy)"),
        ),
        "healthcheck.txt",
      );
    },
  }),

  "docker-health-check-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ការពិនិត្យសុខភាពរបស់ Docker",
    ov: [
      "Checks a HEALTHCHECK instruction or a Compose healthcheck: form of the test, durations, timeout versus interval, retries, start period, and whether the command needs curl or wget that the image may lack.",
      "ពិនិត្យការណែនាំ HEALTHCHECK ឬ healthcheck របស់ Compose៖ ទម្រង់នៃ test រយៈពេល timeout ធៀបនឹង interval retries start period និងថាពាក្យបញ្ជាត្រូវការ curl ឬ wget ដែលរូបភាពអាចខ្វះឬអត់។",
    ],
    use: [
      "Paste a Dockerfile (or just the HEALTHCHECK line) or a Compose file.",
      "បិទភ្ជាប់ Dockerfile (ឬតែបន្ទាត់ HEALTHCHECK) ឬឯកសារ Compose។",
    ],
    lim: ANA(
      "It cannot run the command or look inside the image: whether curl exists is a warning, not a fact.",
      "វាមិនអាចដំណើរការពាក្យបញ្ជា ឬមើលក្នុងរូបភាពទេ៖ ថា curl មានឬអត់ជាការព្រមាន មិនមែនការពិតទេ។",
    ),
    s: [
      {
        input:
          "FROM nginx:1.27\nHEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \\\n  CMD curl -fsS http://localhost/ || exit 1",
      },
      {
        input:
          'services:\n  db:\n    image: postgres:16\n    healthcheck:\n      test: ["CMD", "pg_isready"]\n      interval: 5s\n      timeout: 10s\n      retries: 0',
      },
    ],
    rel: ["docker-health-check-generator", "docker-health-check-status-analyzer", "docker-compose-validator"],
    refs: ["dockerfile-reference", "compose-spec"],
    run: (_o, text) => {
      const items: { where: string; test: string; interval?: string; timeout?: string; retries?: string; startPeriod?: string }[] = [];
      if (/^\s*HEALTHCHECK\s/m.test(text)) {
        const df = parseDockerfile(text);
        for (const ins of df.instructions.filter((i) => i.cmd === "HEALTHCHECK")) {
          const f = (n: string) => ins.flags.find((x) => x.name === n)?.value;
          items.push({
            where: `line ${ins.line}`,
            test: ins.args.trim() === "NONE" ? "NONE" : ins.args.replace(/^CMD\s+/, ""),
            interval: f("interval"),
            timeout: f("timeout"),
            retries: f("retries"),
            startPeriod: f("start-period"),
          });
        }
      } else {
        for (const [name, s] of Object.entries(servicesOf(parseCompose(text)))) {
          const h = obj(s.healthcheck);
          if (!Object.keys(h).length) continue;
          const t = h.test;
          items.push({
            where: `service ${name}`,
            test: Array.isArray(t) ? t.map((x) => str(x)).join(" ") : str(t),
            interval: h.interval === undefined ? undefined : str(h.interval),
            timeout: h.timeout === undefined ? undefined : str(h.timeout),
            retries: h.retries === undefined ? undefined : str(h.retries),
            startPeriod: h.start_period === undefined ? undefined : str(h.start_period),
          });
        }
      }
      if (items.length === 0) fail("bNoData", { what: "HEALTHCHECK or healthcheck" });
      return {
        checks: items.map((c) => {
          const f: string[] = [];
          const dd = (n: string, v?: string) => (v === undefined ? null : parseDuration(v));
          for (const [n, v] of [
            ["interval", c.interval],
            ["timeout", c.timeout],
            ["start_period", c.startPeriod],
          ] as const)
            if (v !== undefined && dd(n, v) === null) f.push(`error: ${n} '${clip(v, 15)}' is not a duration (30s, 1m30s)`);
          const iv = dd("i", c.interval);
          const to = dd("t", c.timeout);
          if (iv !== null && to !== null && to >= iv) f.push("warning: timeout is not shorter than interval: checks overlap");
          if (c.retries !== undefined && !(Number(c.retries) >= 1)) f.push("error: retries must be 1 or more");
          if (c.test === "NONE" || c.test === "[NONE]") f.push("info: health check disabled (NONE)");
          else if (!c.test.trim()) f.push("error: no test command");
          if (/\bcurl\b/.test(c.test)) f.push("warning: needs curl inside the image (alpine/slim/distroless images often lack it)");
          if (/\bwget\b/.test(c.test)) f.push("warning: needs wget inside the image (busybox has it, many slim images do not)");
          if (!/(exit 1|-f|--fail|pg_isready|redis-cli|ping|\|\|)/.test(c.test) && /curl/.test(c.test))
            f.push("warning: curl without -f exits 0 on HTTP errors, so the check stays healthy");
          if (c.interval === undefined) f.push("info: interval defaults to 30s");
          return { where: c.where, test: clip(c.test, 150), findings: f.length ? f : ["ok"] };
        }),
      };
    },
  }),

  "docker-health-check-status-analyzer": mk({
    kh: "កម្មវិធីវិភាគស្ថានភាពការពិនិត្យសុខភាពរបស់ Docker",
    ov: [
      "Reads docker inspect JSON (or just its State.Health part) and shows status, failing streak, the last check results with exit code, duration and a short output, and the configured health check.",
      "អាន JSON docker inspect (ឬតែផ្នែក State.Health) ហើយបង្ហាញស្ថានភាព ខ្សែបរាជ័យ លទ្ធផលពិនិត្យចុងក្រោយជាមួយ exit code រយៈពេល និងលទ្ធផលខ្លី និងការពិនិត្យសុខភាពដែលបានកំណត់។",
    ],
    use: [
      "Paste 'docker inspect NAME' of a container that is starting, unhealthy or flapping.",
      "បិទភ្ជាប់ 'docker inspect NAME' នៃ container ដែលកំពុងចាប់ផ្តើម មិនមានសុខភាព ឬផ្លាស់ប្តូរ។",
    ],
    lim: ANA(
      "Docker keeps only the last 5 results. Output text of checks is shortened and may contain data from your app: do not share it blindly.",
      "Docker រក្សាតែលទ្ធផល ៥ ចុងក្រោយ។ អត្ថបទលទ្ធផលនៃការពិនិត្យត្រូវបានកាត់ខ្លី ហើយអាចមានទិន្នន័យពីកម្មវិធីរបស់អ្នក៖ កុំចែករំលែកដោយមិនពិនិត្យ។",
    ),
    s: [
      {
        input:
          '[{"Name":"/db","State":{"Status":"running","Health":{"Status":"unhealthy","FailingStreak":3,"Log":[{"Start":"2026-01-02T03:04:05Z","End":"2026-01-02T03:04:06Z","ExitCode":1,"Output":"connection refused"},{"Start":"2026-01-02T03:04:35Z","End":"2026-01-02T03:04:36Z","ExitCode":1,"Output":"connection refused"}]}},"Config":{"Healthcheck":{"Test":["CMD-SHELL","pg_isready"],"Interval":30000000000,"Timeout":5000000000,"Retries":3}}}]',
      },
      {
        input:
          '{"Status":"healthy","FailingStreak":0,"Log":[{"Start":"2026-01-02T03:04:05Z","End":"2026-01-02T03:04:05.2Z","ExitCode":0,"Output":"ok"}]}',
      },
    ],
    rel: ["docker-health-check-validator", "docker-health-check-generator", "docker-events-analyzer"],
    refs: ["cli-reference"],
    run: (_o, text) => {
      const j = parseJson(text);
      const c = obj(Array.isArray(j) ? j[0] : j);
      const h = Object.keys(obj(c.State)).length ? obj(obj(c.State).Health) : obj(c.Health ?? c);
      if (!h.Status) fail("bNoData", { what: "Health status (State.Health)" });
      const cfg = obj(obj(c.Config).Healthcheck);
      const ns = (v: unknown) => (typeof v === "number" ? `${round(v / 1e9, 1)}s` : "default");
      const log = arr(h.Log).map(obj);
      return {
        container: str(c.Name).replace(/^\//, "") || "(not stated)",
        status: str(h.Status),
        failingStreak: num(h.FailingStreak),
        configured: Object.keys(cfg).length
          ? {
              test: arr(cfg.Test)
                .map((x) => str(x))
                .join(" "),
              interval: ns(cfg.Interval),
              timeout: ns(cfg.Timeout),
              retries: cfg.Retries ?? "default",
              startPeriod: ns(cfg.StartPeriod),
            }
          : "(not in the pasted JSON)",
        lastChecks: log.slice(-5).map((l) => {
          const s = parseTs(str(l.Start));
          const e = parseTs(str(l.End));
          return {
            start: str(l.Start),
            exitCode: num(l.ExitCode),
            durationMs: s !== null && e !== null ? e - s : undefined,
            output: clip(str(l.Output).replace(/\s+/g, " "), 150),
          };
        }),
        meaning:
          str(h.Status) === "starting"
            ? "Still inside start_period or no check has passed yet."
            : str(h.Status) === "unhealthy"
              ? "Retries consecutive checks failed: read the output above, then docker logs."
              : "Checks pass.",
      };
    },
  }),
};

interface Ev {
  time: string;
  type: string;
  action: string;
  id: string;
  name: string;
  image: string;
  exitCode: string;
}
function readEvents(text: string): { events: Ev[]; skipped: number } {
  const events: Ev[] = [];
  let skipped = 0;
  for (const l of text.split(/\r?\n/).slice(0, 100_000)) {
    const t = l.trim();
    if (!t) continue;
    if (t.startsWith("{")) {
      try {
        const j = obj(JSON.parse(t));
        const a = obj(obj(j.Actor).Attributes);
        const ts = typeof j.timeNano === "number" ? Math.round(j.timeNano / 1e6) : typeof j.time === "number" ? j.time * 1000 : null;
        events.push({
          time: ts !== null ? iso(ts) : "",
          type: str(j.Type ?? j.type),
          action: str(j.Action ?? j.status),
          id: str(obj(j.Actor).ID ?? j.id).slice(0, 12),
          name: str(a.name),
          image: str(a.image),
          exitCode: str(a.exitCode),
        });
        continue;
      } catch {
        skipped++;
        continue;
      }
    }
    const m = /^(\S+)\s+(\w+)\s+([\w:. -]+?)\s+([0-9a-z][\w.-]*)(?:\s+\((.*)\))?$/.exec(t);
    if (!m) {
      skipped++;
      continue;
    }
    const at: Record<string, string> = {};
    for (const p of (m[5] ?? "").split(/,\s*/)) {
      const i = p.indexOf("=");
      if (i > 0) at[p.slice(0, i)] = p.slice(i + 1);
    }
    const ts = parseTs(m[1]);
    events.push({
      time: ts !== null ? iso(ts) : m[1],
      type: m[2],
      action: m[3].trim(),
      id: m[4].slice(0, 12),
      name: at.name ?? "",
      image: at.image ?? "",
      exitCode: at.exitCode ?? "",
    });
  }
  return { events, skipped };
}
