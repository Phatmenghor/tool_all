/* Docker Tools: container startup and shutdown scripts, graceful shutdown settings, backup, restore and migration command generators. */
import { comment } from "../core/cmdgen";
import { inspectToRun, parseContainers } from "../core/containerdata";
import { fail } from "../core/errors";
import { joinCommand, quote, requireText, type Shell } from "../core/docker-common";
import { runWords } from "../core/dockerrun";
import { bo, limit, mk, nu, O, se, ta, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { CONTAINER_SAMPLE } from "./container-more";

const SHELL = ["bash", "powershell", "cmd"] as const;
const NAME = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
const HOSTS = /^[A-Za-z0-9._@-]+$/;
const lines = (t: string): string[] =>
  t
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("#"));
const nl = (s: Shell): string => (s === "cmd" ? "\r\n" : "\n");
const ext = (s: Shell): string => (s === "bash" ? "sh" : s === "powershell" ? "ps1" : "cmd");
const nm = (v: string, what: string): string => {
  const x = v.trim();
  if (!NAME.test(x)) fail("badInput", { message: `${what}: letters, digits, _ . - only` });
  return x;
};
const KINDS = ["volume", "postgres", "mysql", "mongo", "filesystem"] as const;
const DOCKER_REFS = ["volumes", "cli-reference"];

export const containerScripts: Record<string, DockerTool> = {
  "docker-container-startup-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបចាប់ផ្តើម Container Docker",
    ov: [
      "Generates an entrypoint script for the image: it checks that required environment variables are set, waits for dependencies (host:port) with a timeout, runs an optional preparation command, then replaces itself with the main process using exec so signals reach it. A PowerShell version is given for Windows containers.",
      "បង្កើតស្គ្រីប entrypoint សម្រាប់រូបភាព៖ វាពិនិត្យថាអថេរបរិស្ថានដែលត្រូវការត្រូវបានកំណត់ រង់ចាំ dependency (host:port) ជាមួយពេលអស់ ដំណើរការពាក្យបញ្ជារៀបចំជាជម្រើស បន្ទាប់មកជំនួសខ្លួនវាដោយដំណើរការមេដោយប្រើ exec ដូច្នេះសញ្ញាទៅដល់វា។ មានកំណែ PowerShell សម្រាប់ Windows container។",
    ],
    use: [
      "Use it instead of sleeping or retrying inside the app when a database may start later.",
      "ប្រើជំនួសការ sleep ឬព្យាយាមម្តងទៀតក្នុងកម្មវិធី ពេលមូលដ្ឋានទិន្នន័យអាចចាប់ផ្តើមក្រោយ។",
    ],
    lim: limit(
      "The wait only tests that a TCP port accepts connections (needs nc in the image); it does not know whether the service is ready for queries. Prefer Compose healthchecks with depends_on conditions where you can.",
      "ការរង់ចាំសាកល្បងតែថាច្រក TCP ទទួលការតភ្ជាប់ (ត្រូវការ nc ក្នុងរូបភាព)៖ វាមិនដឹងថាសេវាត្រៀមខ្លួនសម្រាប់សំណួរឬអត់ទេ។ ចូលចិត្ត healthcheck របស់ Compose ជាមួយលក្ខខណ្ឌ depends_on កន្លែងដែលអាចធ្វើបាន។",
      ["generated"],
    ),
    input: false,
    opts: [
      se(
        "flavor",
        ["sh", "powershell"],
        "sh",
        "POSIX sh script, or a PowerShell script for Windows containers.",
        "ស្គ្រីប POSIX sh ឬស្គ្រីប PowerShell សម្រាប់ Windows container។",
      ),
      ta("required", "Required environment variable names, one per line.", "ឈ្មោះអថេរបរិស្ថានដែលត្រូវការ មួយក្នុងមួយបន្ទាត់។", "DATABASE_URL"),
      ta("waitFor", "Dependencies, one host:port per line.", "dependency មួយ host:port ក្នុងមួយបន្ទាត់។", "db:5432"),
      nu("timeout", 60, 1, 3600, "Seconds to wait for each dependency.", "វិនាទីរង់ចាំ dependency នីមួយៗ។"),
      tx("prepare", "", "Command to run before the app (for example migrations).", "ពាក្យបញ្ជាដែលត្រូវរត់មុនកម្មវិធី (ឧទាហរណ៍ migrations)។"),
    ],
    s: [
      { flavor: "sh", required: "DATABASE_URL", waitFor: "db:5432\ncache:6379", timeout: 60, prepare: "./migrate up" },
      { flavor: "powershell", required: "APP_ENV", waitFor: "db:1433", timeout: 30, prepare: "" },
    ],
    rel: ["docker-container-shutdown-script-generator", "dockerfile-entrypoint-generator", "docker-compose-health-check-generator"],
    refs: ["dockerfile-reference", "compose-spec"],
    run: (o) => {
      const req = lines(o.str("required", "") ?? "");
      for (const r of req) if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(r)) fail("badInput", { message: `bad variable name ${r.slice(0, 30)}` });
      const waits = lines(o.str("waitFor", "") ?? "").map((w) => {
        const m = /^([A-Za-z0-9._-]+):(\d{1,5})$/.exec(w);
        if (!m || Number(m[2]) > 65535) fail("badInput", { message: `bad dependency ${w.slice(0, 30)} (host:port)` });
        return [m[1], m[2]];
      });
      const to = o.int("timeout", 60, 1, 3600);
      const prep = (o.str("prepare", "") ?? "").trim();
      if (o.choice("flavor", ["sh", "powershell"] as const, "sh") === "sh") {
        const L = [
          "#!/bin/sh",
          "set -eu",
          "",
          ...req.map((r) => `: "\${${r}:?${r} must be set}"`),
          "",
          "wait_for() {",
          "  host=$1; port=$2; waited=0",
          `  until nc -z "$host" "$port" 2>/dev/null; do`,
          "    waited=$((waited + 1))",
          `    if [ "$waited" -ge ${to} ]; then echo "timeout waiting for $host:$port" >&2; exit 1; fi`,
          "    sleep 1",
          "  done",
          "}",
          ...waits.map(([h, p]) => `wait_for ${h} ${p}`),
          ...(prep ? ["", prep] : []),
          "",
          "# exec replaces this shell so the application is PID 1 and receives SIGTERM",
          'exec "$@"',
          "",
          "# Dockerfile:",
          "#   COPY entrypoint.sh /entrypoint.sh",
          "#   RUN chmod +x /entrypoint.sh",
          '#   ENTRYPOINT ["/entrypoint.sh"]',
          '#   CMD ["your-app"]',
        ];
        return out(L.join("\n"), "entrypoint.sh");
      }
      const L = [
        "$ErrorActionPreference = 'Stop'",
        ...req.map((r) => `if (-not $env:${r}) { throw '${r} must be set' }`),
        "",
        "function Wait-For($h, $p) {",
        "  $deadline = (Get-Date).AddSeconds(" + to + ")",
        "  while (-not (Test-NetConnection -ComputerName $h -Port $p -InformationLevel Quiet)) {",
        '    if ((Get-Date) -gt $deadline) { throw "timeout waiting for ${h}:${p}" }',
        "    Start-Sleep -Seconds 1",
        "  }",
        "}",
        ...waits.map(([h, p]) => `Wait-For '${h}' ${p}`),
        ...(prep ? ["", prep] : []),
        "",
        "if ($args.Count -gt 0) { & $args[0] $args[1..($args.Count - 1)] }",
      ];
      return out(L.join("\n"), "entrypoint.ps1");
    },
  }),
  "docker-container-shutdown-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបបិទ Container Docker",
    ov: [
      "Generates an entrypoint wrapper that forwards SIGTERM and SIGINT to the application, runs an optional drain or cleanup command, waits for the process to end and exits with its status, for applications that cannot handle signals themselves. A PowerShell version is given for Windows containers.",
      "បង្កើត wrapper entrypoint ដែលបញ្ជូន SIGTERM និង SIGINT ទៅកម្មវិធី ដំណើរការពាក្យបញ្ជា drain ឬសម្អាតជាជម្រើស រង់ចាំដំណើរការបញ្ចប់ ហើយចេញជាមួយស្ថានភាពរបស់វា សម្រាប់កម្មវិធីដែលមិនអាចគ្រប់គ្រងសញ្ញាដោយខ្លួនឯង។ មានកំណែ PowerShell សម្រាប់ Windows container។",
    ],
    use: [
      "Use it when docker stop always waits for the full timeout and then kills the container.",
      "ប្រើពេល docker stop រង់ចាំពេលអស់ទាំងមូលជានិច្ច រួចសម្លាប់ container។",
    ],
    lim: limit(
      "A wrapper only helps when the application exits on SIGTERM; a better fix is exec-form CMD, docker run --init, or signal handling in the application. docker stop waits its own timeout (--time) before SIGKILL.",
      "wrapper ជួយតែពេលកម្មវិធីចេញនៅពេល SIGTERM៖ ដំណោះស្រាយល្អជាងគឺ CMD ទម្រង់ exec docker run --init ឬការគ្រប់គ្រងសញ្ញាក្នុងកម្មវិធី។ docker stop រង់ចាំពេលអស់ផ្ទាល់ខ្លួន (--time) មុន SIGKILL។",
      ["generated"],
    ),
    input: false,
    opts: [
      se(
        "flavor",
        ["sh", "powershell"],
        "sh",
        "POSIX sh script, or PowerShell for Windows containers.",
        "ស្គ្រីប POSIX sh ឬ PowerShell សម្រាប់ Windows container។",
      ),
      tx(
        "drain",
        "",
        "Command to run on shutdown before the app is stopped (optional).",
        "ពាក្យបញ្ជាដែលរត់ពេលបិទ មុនកម្មវិធីត្រូវបានបញ្ឈប់ (ជាជម្រើស)។",
      ),
      nu("grace", 20, 1, 3600, "Seconds the wrapper waits for the app after the signal.", "វិនាទីដែល wrapper រង់ចាំកម្មវិធីបន្ទាប់ពីសញ្ញា។"),
    ],
    s: [
      { flavor: "sh", drain: "./drain-connections", grace: 20 },
      { flavor: "powershell", drain: "", grace: 30 },
    ],
    rel: [
      "docker-container-graceful-shutdown-configuration-generator",
      "docker-container-startup-script-generator",
      "docker-stop-command-generator",
    ],
    refs: ["dockerfile-reference", "cli-reference"],
    run: (o) => {
      const g = o.int("grace", 20, 1, 3600);
      const d = (o.str("drain", "") ?? "").trim();
      if (o.choice("flavor", ["sh", "powershell"] as const, "sh") === "sh")
        return out(
          [
            "#!/bin/sh",
            "set -u",
            "",
            '"$@" &',
            "child=$!",
            "",
            "term() {",
            ...(d ? [`  ${d} || true`] : []),
            '  kill -TERM "$child" 2>/dev/null',
            "  i=0",
            `  while kill -0 "$child" 2>/dev/null && [ "$i" -lt ${g} ]; do sleep 1; i=$((i + 1)); done`,
            '  kill -0 "$child" 2>/dev/null && kill -KILL "$child" 2>/dev/null',
            "}",
            "trap term TERM INT",
            "",
            "# wait returns early when a trapped signal arrives, so wait again for the real status",
            'wait "$child"',
            "status=$?",
            'wait "$child" 2>/dev/null || true',
            "exit $status",
          ].join("\n"),
          "shutdown-wrapper.sh",
        );
      return out(
        [
          "$ErrorActionPreference = 'Stop'",
          "$p = Start-Process -FilePath $args[0] -ArgumentList $args[1..($args.Count - 1)] -PassThru -NoNewWindow",
          "try {",
          "  $p.WaitForExit()",
          "} finally {",
          ...(d ? [`  ${d}`] : []),
          `  if (-not $p.HasExited) { $p.CloseMainWindow() | Out-Null; if (-not $p.WaitForExit(${g * 1000})) { $p.Kill() } }`,
          "}",
          "exit $p.ExitCode",
        ].join("\n"),
        "shutdown-wrapper.ps1",
      );
    },
  }),
  "docker-container-graceful-shutdown-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់បិទដោយសុភាព Container Docker",
    ov: [
      "Generates graceful shutdown settings for a runtime: STOPSIGNAL for the Dockerfile, --stop-signal and --stop-timeout for docker run, stop_signal and stop_grace_period for Compose, and the application-side handling each runtime needs (nginx, Node.js, Java, Python, Go, PostgreSQL, generic).",
      "បង្កើតការកំណត់បិទដោយសុភាពសម្រាប់ runtime៖ STOPSIGNAL សម្រាប់ Dockerfile --stop-signal និង --stop-timeout សម្រាប់ docker run stop_signal និង stop_grace_period សម្រាប់ Compose និងការគ្រប់គ្រងខាងកម្មវិធីដែល runtime នីមួយៗត្រូវការ (nginx Node.js Java Python Go PostgreSQL ទូទៅ)។",
    ],
    use: [
      "Use it to avoid dropped requests and corrupted data on deploys and restarts.",
      "ប្រើដើម្បីជៀសវាងសំណើដែលបាត់ និងទិន្នន័យខូចពេលដាក់ពង្រាយ និងចាប់ផ្តើមឡើងវិញ។",
    ],
    lim: limit(
      "The signals listed are the ones the projects document for graceful or fast shutdown; confirm against the version you run. The timeout must be longer than your slowest request or transaction.",
      "សញ្ញាដែលបានរាយគឺជាសញ្ញាដែលគម្រោងកត់ត្រាសម្រាប់ការបិទដោយសុភាព ឬលឿន៖ សូមបញ្ជាក់នឹងកំណែដែលអ្នករត់។ ពេលអស់ត្រូវតែវែងជាងសំណើ ឬ transaction យឺតបំផុតរបស់អ្នក។",
      ["generated"],
    ),
    input: false,
    opts: [
      se(
        "runtime",
        ["generic", "nginx", "node", "java", "python", "go", "postgres"],
        "generic",
        "Runtime of the application.",
        "runtime នៃកម្មវិធី។",
      ),
      nu("timeout", 30, 1, 3600, "Seconds to wait before SIGKILL.", "វិនាទីរង់ចាំមុន SIGKILL។"),
      tx("service", "app", "Compose service name.", "ឈ្មោះសេវា Compose។"),
    ],
    s: [
      { runtime: "nginx", timeout: 30, service: "web" },
      { runtime: "postgres", timeout: 60, service: "db" },
    ],
    rel: ["docker-container-shutdown-script-generator", "docker-stop-command-generator", "docker-compose-restart-policy-generator"],
    refs: ["dockerfile-reference", "compose-spec", "run-reference"],
    run: (o) => {
      const rt = o.choice("runtime", ["generic", "nginx", "node", "java", "python", "go", "postgres"] as const, "generic");
      const T = o.int("timeout", 30, 1, 3600);
      const svc = nm(o.str("service", "app") ?? "app", "service");
      const SIG: Record<string, string> = {
        generic: "SIGTERM",
        nginx: "SIGQUIT",
        node: "SIGTERM",
        java: "SIGTERM",
        python: "SIGTERM",
        go: "SIGTERM",
        postgres: "SIGINT",
      };
      const HINT: Record<string, string> = {
        generic: "make sure the process is PID 1 or use --init, and use exec-form CMD so the signal reaches it",
        nginx: "SIGQUIT finishes in-flight requests; SIGTERM stops quickly",
        node: "handle SIGTERM: stop accepting connections with server.close(), finish work, then process.exit(0); use exec-form CMD (not npm start in a shell) or --init",
        java: "SIGTERM runs shutdown hooks; Spring Boot: server.shutdown=graceful and spring.lifecycle.timeout-per-shutdown-phase below the stop timeout",
        python: "handle SIGTERM with signal.signal; gunicorn drains workers on SIGTERM (--graceful-timeout below the stop timeout)",
        go: "use signal.NotifyContext(ctx, syscall.SIGTERM) and http.Server.Shutdown(ctx)",
        postgres:
          "SIGTERM is smart shutdown (waits for clients to disconnect); SIGINT is fast shutdown (rolls back and disconnects clients), which is why it is used here",
      };
      const sig = SIG[rt];
      return out(
        [
          `# Dockerfile`,
          `STOPSIGNAL ${sig}`,
          "",
          "# docker run",
          `docker run --stop-signal ${sig} --stop-timeout ${T} IMAGE`,
          "",
          "# docker stop (override per call)",
          `docker stop --time ${T} NAME`,
          "",
          "# Compose",
          `services:\n  ${svc}:\n    stop_signal: ${sig}\n    stop_grace_period: ${T}s`,
          "",
          `# application side (${rt}): ${HINT[rt]}`,
        ].join("\n"),
        "graceful-shutdown.txt",
      );
    },
  }),
  "docker-container-backup-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាបម្រុងទុក Container Docker",
    ov: [
      "Generates backup commands for a container's data: a named volume archived with a throw-away helper container, PostgreSQL (pg_dump), MySQL/MariaDB (mysqldump), MongoDB (mongodump) using the credentials already in the container's environment, or the container filesystem with docker export. Output goes to a file you name; no password is ever written.",
      "បង្កើតពាក្យបញ្ជាបម្រុងទុកទិន្នន័យរបស់ container៖ volume មានឈ្មោះដែលរក្សាទុកជាបណ្ណសារដោយ container ជំនួយបោះចោល PostgreSQL (pg_dump) MySQL/MariaDB (mysqldump) MongoDB (mongodump) ដោយប្រើព័ត៌មានសម្គាល់ដែលមានក្នុងបរិស្ថានរបស់ container ឬប្រព័ន្ធឯកសារ container ដោយ docker export។ លទ្ធផលទៅឯកសារដែលអ្នកដាក់ឈ្មោះ គ្មានពាក្យសម្ងាត់ត្រូវបានសរសេរទេ។",
    ],
    use: ["Use it for scheduled backups and before upgrades.", "ប្រើសម្រាប់ការបម្រុងទុកតាមកាលកំណត់ និងមុនធ្វើបច្ចុប្បន្នភាព។"],
    lim: limit(
      "A volume copied while a database is writing can be inconsistent: use the database dump for databases, or stop the container first. The restore must be tested; an untested backup is not a backup. Dumps contain your data: protect and encrypt them.",
      "volume ដែលបានចម្លងពេលមូលដ្ឋានទិន្នន័យកំពុងសរសេរអាចមិនស្របគ្នា៖ ប្រើ dump របស់មូលដ្ឋានទិន្នន័យសម្រាប់មូលដ្ឋានទិន្នន័យ ឬបញ្ឈប់ container ជាមុន។ ការស្ដារត្រូវតែសាកល្បង៖ ការបម្រុងទុកដែលមិនបានសាកល្បងមិនមែនជាការបម្រុងទុកទេ។ dump មានទិន្នន័យរបស់អ្នក៖ សូមការពារ និងអ៊ិនគ្រីបវា។",
      ["generated", "secrets"],
    ),
    input: false,
    sensitive: true,
    opts: [
      O.shell,
      se("kind", [...KINDS], "volume", "What to back up.", "អ្វីដែលត្រូវបម្រុងទុក។"),
      tx("target", "web-data", "Volume name (volume) or container name (others).", "ឈ្មោះ volume (volume) ឬឈ្មោះ container (ផ្សេងទៀត)។"),
      tx("output", "backup", "File name without extension.", "ឈ្មោះឯកសារគ្មានកន្ទុយ។"),
      bo("checksum", true, "Write a SHA-256 checksum next to the backup (bash).", "សរសេរ checksum SHA-256 ក្បែរការបម្រុងទុក (bash)។"),
    ],
    s: [
      { kind: "volume", target: "web-data", output: "web-data-backup", checksum: true },
      { kind: "postgres", target: "db", output: "db-backup", checksum: false, shell: "powershell" },
    ],
    rel: [
      "docker-container-restore-command-generator",
      "docker-image-backup-command-generator",
      "docker-container-migration-script-generator",
    ],
    refs: DOCKER_REFS,
    run: (o) => {
      const shell = o.choice("shell", SHELL, "bash");
      const kind = o.choice("kind", KINDS, "volume");
      const t = nm(o.str("target", "") ?? "", "target");
      const f = nm(o.str("output", "backup") ?? "", "output");
      const cwd = shell === "bash" ? '"$(pwd)"' : shell === "powershell" ? '"${PWD}"' : '"%cd%"';
      const h = (a: string): string => `docker ${a}`;
      const L: string[] = [];
      if (kind === "volume")
        L.push(
          comment(shell, "read-only mount of the volume; the archive is written to the current folder"),
          `${h("run")} --rm -v ${quote(t)}:/data:ro -v ${cwd}:/backup alpine tar czf /backup/${f}.tar.gz -C /data .`,
        );
      else if (kind === "filesystem")
        L.push(
          comment(shell, "exports the container filesystem (not volumes) as a tar archive"),
          joinCommand(["docker", "export", "--output", `${f}.tar`, t], shell, false),
        );
      else {
        const dump =
          kind === "postgres"
            ? `pg_dump --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --format custom --file /tmp/${f}.dump`
            : kind === "mysql"
              ? `MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump --user root --single-transaction --all-databases --result-file /tmp/${f}.sql`
              : `mongodump --archive=/tmp/${f}.archive --gzip`;
        const file = kind === "postgres" ? `${f}.dump` : kind === "mysql" ? `${f}.sql` : `${f}.archive`;
        L.push(
          comment(shell, "credentials come from the container's own environment variables; nothing is typed here"),
          `${h("exec")} ${quote(t, shell)} sh -c ${quote(dump, shell)}`,
          joinCommand(["docker", "cp", `${t}:/tmp/${file}`, file], shell, false),
          joinCommand(["docker", "exec", t, "rm", `/tmp/${file}`], shell, false),
        );
        if (kind === "mongo")
          L.push(comment(shell, "add --username/--password via the MONGO_INITDB_ROOT_* variables if authentication is enabled"));
        L.splice(1, 0, "");
        L.splice(1, 1);
      }
      if (o.bool("checksum", true) && shell === "bash")
        L.push(
          `sha256sum ${quote(kind === "volume" ? `${f}.tar.gz` : kind === "filesystem" ? `${f}.tar` : kind === "postgres" ? `${f}.dump` : kind === "mysql" ? `${f}.sql` : `${f}.archive`)} > ${quote(`${f}.sha256`)}`,
        );
      L.push(comment(shell, "store the backup off this host and test a restore regularly"));
      return out(L.join(nl(shell)), `backup.${ext(shell)}`);
    },
  }),
  "docker-container-restore-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាស្ដារ Container Docker",
    ov: [
      "Generates restore commands matching the backup tool: list the archive first (read-only), then extract into a volume, or load a PostgreSQL, MySQL/MariaDB or MongoDB dump into a running container. Options that overwrite existing data (pg_restore --clean, mongorestore --drop) are only added when you tick 'I understand'.",
      "បង្កើតពាក្យបញ្ជាស្ដារដែលត្រូវនឹងឧបករណ៍បម្រុងទុក៖ រាយបណ្ណសារជាមុន (តែអាន) បន្ទាប់មកពន្លាចូល volume ឬផ្ទុក dump PostgreSQL MySQL/MariaDB ឬ MongoDB ទៅក្នុង container ដែលកំពុងរត់។ ជម្រើសដែលសរសេរជាន់ទិន្នន័យដែលមាន (pg_restore --clean mongorestore --drop) ត្រូវបានបន្ថែមតែនៅពេលអ្នកធីក 'ខ្ញុំយល់'។",
    ],
    use: [
      "Use it on a new host or after data loss, and rehearse it on a copy first.",
      "ប្រើលើម៉ាស៊ីនថ្មី ឬបន្ទាប់ពីបាត់ទិន្នន័យ ហើយហ្វឹកហាត់លើច្បាប់ចម្លងជាមុន។",
    ],
    lim: limit(
      "Extracting an archive overwrites files with the same name inside the volume, so stop the containers that use it first. Restores replace data: check the target name twice.",
      "ការពន្លាបណ្ណសារសរសេរជាន់ឯកសារដែលមានឈ្មោះដូចគ្នាក្នុង volume ដូច្នេះសូមបញ្ឈប់ container ដែលប្រើវាជាមុន។ ការស្ដារជំនួសទិន្នន័យ៖ សូមពិនិត្យឈ្មោះគោលដៅពីរដង។",
      ["generated", "secrets"],
    ),
    input: false,
    sensitive: true,
    opts: [
      O.shell,
      O.confirm,
      se("kind", ["volume", "postgres", "mysql", "mongo"], "volume", "What to restore.", "អ្វីដែលត្រូវស្ដារ។"),
      tx("target", "web-data", "Volume name (volume) or container name (others).", "ឈ្មោះ volume (volume) ឬឈ្មោះ container (ផ្សេងទៀត)។"),
      tx("file", "web-data-backup.tar.gz", "Backup file.", "ឯកសារបម្រុងទុក។"),
    ],
    s: [
      { kind: "volume", target: "web-data", file: "web-data-backup.tar.gz", confirm: false },
      { kind: "postgres", target: "db", file: "db-backup.dump", confirm: false, shell: "powershell" },
    ],
    rel: [
      "docker-container-backup-command-generator",
      "docker-image-restore-command-generator",
      "docker-container-migration-script-generator",
    ],
    refs: DOCKER_REFS,
    run: (o) => {
      const shell = o.choice("shell", SHELL, "bash");
      const kind = o.choice("kind", ["volume", "postgres", "mysql", "mongo"] as const, "volume");
      const t = nm(o.str("target", "") ?? "", "target");
      const file = (o.str("file", "") ?? "").trim();
      if (!/^[A-Za-z0-9_.-]+$/.test(file)) fail("badInput", { message: "the file name may contain letters, digits, _ . - only" });
      const yes = o.bool("confirm", false);
      const cwd = shell === "bash" ? '"$(pwd)"' : shell === "powershell" ? '"${PWD}"' : '"%cd%"';
      const c = (x: string): string => comment(shell, x);
      const L: string[] = [c("WARNING: restoring replaces or overwrites data. Stop the applications that use it, and rehearse on a copy.")];
      if (kind === "volume")
        L.push(
          c("1) read-only: list what the archive contains"),
          `docker run --rm -v ${cwd}:/backup:ro alpine tar tzf /backup/${file}`,
          c("2) extract into the volume (existing files with the same name are overwritten)"),
          `docker run --rm -v ${quote(t)}:/data -v ${cwd}:/backup:ro alpine tar xzf /backup/${file} -C /data`,
        );
      else {
        const tmp = `/tmp/${file}`;
        L.push(joinCommand(["docker", "cp", file, `${t}:${tmp}`], shell, false));
        const cmd =
          kind === "postgres"
            ? `pg_restore --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" ${yes ? "--clean --if-exists " : ""}${tmp}`
            : kind === "mysql"
              ? `MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --user root < ${tmp}`
              : `mongorestore --archive=${tmp} --gzip ${yes ? "--drop" : ""}`;
        L.push(`docker exec ${quote(t, shell)} sh -c ${quote(cmd.trim(), shell)}`);
        if (!yes)
          L.push(
            c(
              kind === "postgres"
                ? "without --clean, existing objects cause errors instead of being replaced; tick 'I understand' to add --clean --if-exists"
                : kind === "mongo"
                  ? "without --drop existing documents are kept; tick 'I understand' to add --drop"
                  : "a SQL dump may drop and recreate tables it contains",
            ),
          );
      }
      return out(L.join(nl(shell)), `restore.${ext(shell)}`);
    },
  }),
  "docker-container-migration-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបផ្លាស់ទី Container Docker",
    ov: [
      "Generates a step by step script to move a container to another host over SSH: the image (docker save piped to docker load), named volumes (tar streamed over SSH) and the docker run command rebuilt from pasted docker inspect JSON, with the application stopped first and the source kept untouched. SSH host key checking is never disabled.",
      "បង្កើតស្គ្រីបជាជំហានៗដើម្បីផ្លាស់ទី container ទៅម៉ាស៊ីនផ្សេងតាម SSH៖ រូបភាព (docker save បញ្ជូនទៅ docker load) volume មានឈ្មោះ (tar ស្ទ្រីមតាម SSH) និងពាក្យបញ្ជា docker run ដែលបង្កើតឡើងវិញពី JSON docker inspect ដែលបានបិទភ្ជាប់ ដោយបញ្ឈប់កម្មវិធីជាមុន ហើយទុកប្រភពមិនប៉ះពាល់។ ការពិនិត្យ host key របស់ SSH មិនដែលត្រូវបានបិទទេ។",
    ],
    use: [
      "Use it for a planned move of a stateful container with a short downtime.",
      "ប្រើសម្រាប់ការផ្លាស់ទីតាមផែនការនៃ container មាន state ដែលមានពេលឈប់ខ្លី។",
    ],
    lim: limit(
      "Environment values are not copied from the inspect output (they are passed by name, so provide them on the target). Bind mounts, secrets, networks and registry credentials are not moved. Binary streaming over SSH is generated for bash only; PowerShell uses files and scp.",
      "តម្លៃបរិស្ថានមិនត្រូវបានចម្លងពីលទ្ធផល inspect ទេ (ពួកវាត្រូវបានបញ្ជូនតាមឈ្មោះ ដូច្នេះសូមផ្តល់វាលើគោលដៅ)។ bind mount secrets បណ្តាញ និងព័ត៌មានសម្គាល់ registry មិនត្រូវបានផ្លាស់ទីទេ។ ការស្ទ្រីមគោលពីរតាម SSH ត្រូវបានបង្កើតសម្រាប់ bash តែប៉ុណ្ណោះ៖ PowerShell ប្រើឯកសារ និង scp។",
      ["generated", "secrets"],
    ),
    sensitive: true,
    opts: [
      se("shell", ["bash", "powershell"], "bash", "Script language.", "ភាសាស្គ្រីប។"),
      tx("target", "deploy@new-host.example.com", "SSH destination (user@host).", "គោលដៅ SSH (user@host)។"),
      ta("volumes", "Named volumes to copy, one per line.", "volume មានឈ្មោះដែលត្រូវចម្លង មួយក្នុងមួយបន្ទាត់។", "web-data"),
    ],
    s: [
      { input: CONTAINER_SAMPLE, shell: "bash", target: "deploy@new-host.example.com", volumes: "web-data" },
      { input: CONTAINER_SAMPLE, shell: "powershell", target: "deploy@10.0.0.7", volumes: "" },
    ],
    rel: [
      "docker-container-backup-command-generator",
      "docker-container-restore-command-generator",
      "docker-image-backup-command-generator",
    ],
    refs: DOCKER_REFS,
    run: (o, t) => {
      const shell = o.choice("shell", ["bash", "powershell"] as const, "bash");
      const target = (o.str("target", "") ?? "").trim();
      if (!HOSTS.test(target)) fail("badInput", { message: "the SSH destination may contain letters, digits and . _ @ - only" });
      const c = parseContainers(requireText(t, "docker inspect JSON"))[0];
      if (!NAME.test(c.name)) fail("badInput", { message: "the container has no usable name" });
      const vols = lines(o.str("volumes", "") ?? "").map((v) => nm(v, "volume"));
      const run = inspectToRun(c);
      const cm = "#";
      const L: string[] =
        shell === "bash"
          ? [
              "#!/usr/bin/env bash",
              "set -euo pipefail",
              `# Move container ${c.name} to ${target}. The source container and data are NOT deleted.`,
              "",
            ]
          : [
              `# Move container ${c.name} to ${target}. The source container and data are NOT deleted.`,
              "$ErrorActionPreference = 'Stop'",
              "",
            ];
      L.push(
        `${cm} 1) WARNING: stop the application so data is consistent (it stays stopped until you start it again)`,
        `docker stop ${quote(c.name, shell)}`,
        "",
        `${cm} 2) image`,
      );
      if (shell === "bash") L.push(`docker save ${quote(c.image)} | ssh ${target} docker load`);
      else
        L.push(
          `docker save --output image.tar ${quote(c.image, shell)}`,
          `scp image.tar ${target}:image.tar`,
          `ssh ${target} docker load --input image.tar`,
        );
      for (const v of vols) {
        L.push("", `${cm} 3) volume ${v}`);
        if (shell === "bash")
          L.push(
            `docker run --rm -v ${quote(v)}:/data:ro alpine tar czf - -C /data . | ssh ${target} "docker volume create ${v} >/dev/null && docker run --rm -i -v ${v}:/data alpine tar xzf - -C /data"`,
          );
        else
          L.push(
            `docker run --rm -v ${quote(v, shell)}:/data:ro -v "\${PWD}:/backup" alpine tar czf /backup/${v}.tar.gz -C /data .`,
            `scp ${v}.tar.gz ${target}:${v}.tar.gz`,
            `ssh ${target} "docker volume create ${v}"`,
            `ssh ${target} 'docker run --rm -v ${v}:/data -v "$PWD:/backup:ro" alpine tar xzf /backup/${v}.tar.gz -C /data'`,
          );
      }
      L.push(
        "",
        `${cm} 4) recreate on the target (environment variables are passed by name: export or --env-file them there first)`,
        `ssh ${target} ${quote(joinCommand(runWords(run, "run"), "bash", false), shell)}`,
        "",
        `${cm} 5) verify on the target before switching traffic`,
        `ssh ${target} docker ps --filter name=${c.name}`,
        `ssh ${target} docker logs --tail 50 ${c.name}`,
      );
      return out(L.join("\n"), shell === "bash" ? "migrate.sh" : "migrate.ps1");
    },
  }),
};
