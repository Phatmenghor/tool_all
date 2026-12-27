/* Cron Tools, Docker Cron Tools part 1: cron in containers (Dockerfile, Compose, Ofelia, supercronic) and scheduled container start/stop/restart/rebuild/health. Part 2 is in docker-more.ts. */
import { bo, cronEscape, destructiveWarning, line, mk, out, se, ta, tx, nu, shq, type CronTool, type Opts } from "../core/b-kit";
import { vixieSchedule } from "../core/b-sched";
import { fail } from "../core/errors";
import { DLIM, DOCKER_REFS, O2, cronLine, dname, hostTool, imageRef } from "../core/b-docker";
import { dockerMore } from "./docker-more";

void destructiveWarning;

/** Ofelia and robfig/cron read a 6-field schedule with seconds, or @every/@hourly style descriptors. A five-field Vixie schedule gets "0 " (second zero) in front. */
export function ofeliaSchedule(s: string): string {
  const t = s.trim().replace(/\s+/g, " ");
  if (/^@every\s+\S+$/.test(t)) return t;
  const v = vixieSchedule(t, false);
  return v.macro ? v.macro : `0 ${v.text}`;
}

const modes = ["supercronic", "debian-cron", "alpine-crond"] as const;
const dockerfile = (o: Opts): string => {
  const mode = o.choice("runtime", modes, "supercronic");
  const sc = vixieSchedule(line(o, "schedule", "*/5 * * * *", true), false);
  const cmd = line(o, "command", "/app/job.sh", true);
  const base = line(o, "base", mode === "debian-cron" ? "debian:12-slim" : "alpine:3.20", true);
  imageRef(o, "base", "alpine:3.20");
  const job = `${sc.text} ${mode === "debian-cron" ? "root " : ""}${cronEscape(cmd)}`;
  if (mode === "supercronic")
    return `# syntax=docker/dockerfile:1
FROM ${base}
# supercronic: a cron for containers. It runs in the foreground, logs to stdout and keeps the container environment.
ARG SUPERCRONIC_VERSION=v0.2.33
ARG SUPERCRONIC_URL=https://github.com/aptible/supercronic/releases/download/\${SUPERCRONIC_VERSION}/supercronic-linux-amd64
# Fill in the SHA1 shown on the release page for that file; the build fails when it does not match.
ARG SUPERCRONIC_SHA1SUM
RUN test -n "$SUPERCRONIC_SHA1SUM" \\
 && apk add --no-cache curl \\
 && curl -fsSLo /usr/local/bin/supercronic "$SUPERCRONIC_URL" \\
 && echo "$SUPERCRONIC_SHA1SUM  /usr/local/bin/supercronic" | sha1sum -c - \\
 && chmod +x /usr/local/bin/supercronic
COPY crontab /etc/crontab
# Validate the schedule at build time
RUN supercronic -test /etc/crontab
USER 1000:1000
CMD ["supercronic", "/etc/crontab"]

# --- crontab (next to the Dockerfile) ---
# ${job}
`;
  if (mode === "debian-cron")
    return `# syntax=docker/dockerfile:1
FROM ${base}
RUN apt-get update && apt-get install -y --no-install-recommends cron && rm -rf /var/lib/apt/lists/*
# /etc/cron.d files: owned by root, mode 0644, a user column, a final newline, and a name without dots.
COPY crontab /etc/cron.d/app-cron
RUN chmod 0644 /etc/cron.d/app-cron
# cron jobs do not inherit the container environment: write it to a file the jobs source (see the crontab).
# Job output goes to the container log through PID 1's file descriptors.
CMD ["sh", "-c", "printenv | grep -v no_proxy > /etc/environment && exec cron -f"]

# --- crontab (next to the Dockerfile; must end with a newline) ---
# ${job} >> /proc/1/fd/1 2>> /proc/1/fd/2
`;
  return `# syntax=docker/dockerfile:1
FROM ${base}
# BusyBox crond reads /etc/crontabs/<user>; it has no user column.
COPY crontab /etc/crontabs/root
RUN chmod 0600 /etc/crontabs/root
# -f foreground, -l 8 log level (default), -L /dev/stdout writes the log to the container log
CMD ["crond", "-f", "-l", "8", "-L", "/dev/stdout"]

# --- crontab (next to the Dockerfile; no seconds field, no user column) ---
# ${job}
`;
};

const dockerfileGen = mk({
  kh: "កម្មវិធីបង្កើត Dockerfile សម្រាប់ Cron",
  subj: [
    "a Dockerfile that runs cron, BusyBox crond or supercronic in a container",
    "Dockerfile ដែលរត់ cron, BusyBox crond ឬ supercronic ក្នុង container",
  ],
  lim: DLIM,
  opts: [
    se(
      "runtime",
      [...modes],
      "supercronic",
      "Scheduler inside the image: supercronic (best for containers), Debian cron or Alpine BusyBox crond.",
      "កម្មវិធីកំណត់កាលវិភាគក្នុងរូបភាព៖ supercronic (ល្អបំផុតសម្រាប់ container) Debian cron ឬ Alpine BusyBox crond។",
    ),
    O2.schedule,
    tx("command", "/app/job.sh", "Command the job runs inside the container.", "ពាក្យបញ្ជាដែលការងាររត់ក្នុង container។"),
    tx(
      "base",
      "alpine:3.20",
      "Base image (alpine for supercronic and crond, debian:12-slim for cron).",
      "រូបភាពមូលដ្ឋាន (alpine សម្រាប់ supercronic និង crond debian:12-slim សម្រាប់ cron)។",
    ),
  ],
  s: [{ schedule: "*/5 * * * *" }, { runtime: "debian-cron", base: "debian:12-slim", schedule: "30 2 * * *", command: "/app/backup.sh" }],
  rel: ["docker-cron-container-generator", "docker-compose-cron-service-generator", "docker-cron-environment-configuration-generator"],
  refs: DOCKER_REFS,
  run: (o) => out(dockerfile(o), "Dockerfile"),
});

const containerGen = mk({
  kh: "កម្មវិធីបង្កើត Cron Container",
  subj: [
    "a cron-in-Docker setup using the pattern you choose (host cron, Ofelia labels or cron inside the image)",
    "ការរៀបចំ cron ក្នុង Docker ដោយប្រើលំនាំដែលអ្នកជ្រើស (cron ម៉ាស៊ីន ស្លាក Ofelia ឬ cron ក្នុងរូបភាព)",
  ],
  lim: DLIM,
  opts: [
    O2.mode,
    O2.schedule,
    O2.container,
    tx("command", "/app/job.sh", "Command the job runs in the container.", "ពាក្យបញ្ជាដែលការងាររត់ក្នុង container។"),
    tx("image", "alpine:3.20", "Image used for docker run based jobs.", "រូបភាពដែលប្រើសម្រាប់ការងារដោយ docker run។"),
  ],
  s: [{}, { mode: "ofelia", schedule: "*/10 * * * *", container: "app", command: "/app/job.sh" }],
  rel: ["docker-cron-dockerfile-generator", "docker-compose-cron-service-generator", "docker-cron-troubleshooting-tool"],
  refs: DOCKER_REFS,
  run: (o) => {
    const mode = o.choice("mode", ["host-cron", "ofelia", "in-container"], "host-cron");
    const c = dname(o, "container", "web");
    const cmd = line(o, "command", "/app/job.sh", true);
    if (mode === "host-cron") {
      const sc = vixieSchedule(line(o, "schedule", "0 3 * * *", true), false);
      return out(
        `# Pattern 1: the HOST cron runs docker exec into an existing container.
# -T is not a docker exec flag: docker exec only allocates a TTY with -t, so leave -t out in cron.
PATH=/usr/local/bin:/usr/bin:/bin
${sc.text} docker exec ${c} ${cmd
          .split(" ")
          .map((x) => (/^[A-Za-z0-9_./=:-]+$/.test(x) ? x : shq(x)))
          .join(" ")} >> /var/log/${c}-cron.log 2>&1

# For a one-off container instead: docker run --rm --name ${c}-job IMAGE ${cmd}
# Use flock if a run can take longer than the interval: flock -n /var/lock/${c}.lock docker exec ...
`,
        "docker-cron.txt",
      );
    }
    if (mode === "ofelia")
      return out(
        `# Pattern 2: Ofelia reads job labels from your containers. Schedule uses SECONDS first (6 fields): ${ofeliaSchedule(line(o, "schedule", "0 3 * * *"))}
services:
  ofelia:
    image: mcuadros/ofelia:latest
    command: daemon --docker
    volumes:
      # SECURITY: access to the Docker socket is root-equivalent on the host.
      - /var/run/docker.sock:/var/run/docker.sock:ro
    depends_on:
      - ${c}
  ${c}:
    image: ${imageRef(o, "image", "alpine:3.20")}
    command: ["sleep", "infinity"]
    labels:
      ofelia.enabled: "true"
      ofelia.job-exec.${c.replace(/[^A-Za-z0-9_-]/g, "-")}-job.schedule: ${JSON.stringify(ofeliaSchedule(line(o, "schedule", "0 3 * * *")))}
      ofelia.job-exec.${c.replace(/[^A-Za-z0-9_-]/g, "-")}-job.command: ${JSON.stringify(cmd)}
`,
        "compose.yaml",
      );
    return out(
      `# Pattern 3: cron inside the image. Use the Dockerfile generator for the runtime you prefer:\n# supercronic (recommended: stdout logging, container environment kept), Debian cron or Alpine crond.\n# One container, one process is the Docker convention, so run the scheduler in its own container\n# and let it start the work with docker exec / docker run (host cron or Ofelia), or keep the job inside the same image.\n`,
      "docker-cron.txt",
    );
  },
});

const composeGen = mk({
  kh: "កម្មវិធីបង្កើតសេវា Cron សម្រាប់ Docker Compose",
  subj: [
    "a Compose file with a scheduler service (supercronic image build, or Ofelia plus a labeled service)",
    "ឯកសារ Compose ដែលមានសេវាកំណត់កាលវិភាគ (បង្កើតរូបភាព supercronic ឬ Ofelia ជាមួយសេវាមានស្លាក)",
  ],
  lim: DLIM,
  opts: [
    se(
      "scheduler",
      ["ofelia", "supercronic"],
      "ofelia",
      "ofelia (runs jobs in other containers) or supercronic (a cron container you build).",
      "ofelia (រត់ការងារក្នុង container ផ្សេង) ឬ supercronic (container cron ដែលអ្នកបង្កើត)។",
    ),
    tx("service", "worker", "Service name of the job target.", "ឈ្មោះសេវានៃគោលដៅការងារ។"),
    O2.schedule,
    tx("command", "/app/job.sh", "Command to run.", "ពាក្យបញ្ជាដែលត្រូវរត់។"),
    tx("image", "myapp:1.0", "Image of the job service.", "រូបភាពនៃសេវាការងារ។"),
    tx("timezone", "UTC", "TZ environment variable for the scheduler.", "អថេរបរិស្ថាន TZ សម្រាប់កម្មវិធីកំណត់កាលវិភាគ។"),
  ],
  s: [
    {},
    {
      scheduler: "supercronic",
      service: "cron",
      schedule: "0 */6 * * *",
      command: "/app/sync.sh",
      image: "myapp:2.1",
      timezone: "Asia/Phnom_Penh",
    },
  ],
  rel: ["docker-cron-container-generator", "docker-cron-dockerfile-generator", "docker-cron-logging-configuration-generator"],
  refs: DOCKER_REFS,
  run: (o) => {
    const sv = dname(o, "service", "worker");
    const img = imageRef(o, "image", "myapp:1.0");
    const cmd = line(o, "command", "/app/job.sh", true);
    const tz = line(o, "timezone", "UTC");
    if (!/^[A-Za-z0-9_+\-/]+$/.test(tz)) fail("bBadZone", { value: tz.slice(0, 40) });
    if (o.choice("scheduler", ["ofelia", "supercronic"], "ofelia") === "ofelia") {
      const sc = ofeliaSchedule(line(o, "schedule", "0 3 * * *"));
      return out(
        `services:
  ${sv}:
    image: ${img}
    command: ["sleep", "infinity"]
    labels:
      ofelia.enabled: "true"
      ofelia.job-exec.${sv}-job.schedule: ${JSON.stringify(sc)}
      ofelia.job-exec.${sv}-job.command: ${JSON.stringify(cmd)}
    restart: unless-stopped
  ofelia:
    image: mcuadros/ofelia:latest
    command: daemon --docker
    environment:
      TZ: ${JSON.stringify(tz)}
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
    depends_on:
      - ${sv}
    restart: unless-stopped
# Ofelia schedule is "${sc}" (seconds first). The Docker socket gives root-level control of the host.
`,
        "compose.yaml",
      );
    }
    const sc = vixieSchedule(line(o, "schedule", "0 3 * * *"), false);
    return out(
      `services:
  ${sv}:
    build:
      context: .
      dockerfile: Dockerfile.cron
    environment:
      TZ: ${JSON.stringify(tz)}
    restart: unless-stopped
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"
# Dockerfile.cron: see the Docker Cron Dockerfile Generator (supercronic).
# crontab for that image:
# ${sc.text} ${cronEscape(cmd)}
`,
      "compose.yaml",
    );
  },
});

const startStop = (what: "start" | "stop" | "restart") =>
  hostTool({
    slug: `docker-scheduled-container-${what}-generator`,
    file: `docker-${what}`,
    desc: `Scheduled docker ${what} of one container`,
    kh: {
      start: "កម្មវិធីបង្កើតការចាប់ផ្តើម Container តាមកាលវិភាគ",
      stop: "កម្មវិធីបង្កើតការបញ្ឈប់ Container តាមកាលវិភាគ",
      restart: "កម្មវិធីបង្កើតការចាប់ផ្តើម Container ឡើងវិញតាមកាលវិភាគ",
    }[what],
    subj: [`a script and crontab line that run docker ${what} on a schedule`, `ស្គ្រីប និងបន្ទាត់ crontab ដែលរត់ docker ${what} តាមកាលវិភាគ`],
    extra:
      what === "stop" || what === "restart"
        ? [
            nu(
              "timeout",
              30,
              1,
              3600,
              "Seconds docker waits before it kills the container (-t).",
              "វិនាទីដែល docker រង់ចាំមុនសម្លាប់ container (-t)។",
            ),
          ]
        : [],
    samples: [
      { container: "web", schedule: what === "start" ? "0 7 * * 1-5" : "0 20 * * 1-5" },
      {
        container: "worker-1",
        schedule: "30 4 * * *",
        ...(what === "start" ? {} : { timeout: 60 }),
        user: "deploy",
        log: "/var/log/worker.log",
      },
    ],
    rel: [
      "docker-scheduled-container-health-check-generator",
      "docker-scheduled-container-restart-generator",
      "docker-cron-environment-configuration-generator",
    ],
    body: (o, c) => {
      const t = o.int("timeout", 30, 1, 3600);
      const common = [
        `NAME=${shq(c)}`,
        `docker inspect --type container -- "$NAME" > /dev/null || { log "container $NAME not found"; exit 1; }`,
      ];
      if (what === "start") return [...common, `log "starting $NAME"`, `docker start -- "$NAME"`];
      if (what === "stop") return [...common, `log "stopping $NAME (waits ${t}s)"`, `docker stop -t ${t} -- "$NAME"`];
      return [
        ...common,
        `log "restarting $NAME (waits ${t}s)"`,
        `docker restart -t ${t} -- "$NAME"`,
        `log "state: $(docker inspect -f '{{.State.Status}}' -- "$NAME")"`,
      ];
    },
  });

const rebuild = hostTool({
  slug: "docker-scheduled-container-rebuild-generator",
  file: "docker-rebuild",
  desc: "Scheduled rebuild or pull and recreate of a Compose project",
  kh: "កម្មវិធីបង្កើតការបង្កើតឡើងវិញនៃ Container តាមកាលវិភាគ",
  subj: [
    "a script that pulls or rebuilds a Compose project and recreates only the changed containers",
    "ស្គ្រីបដែលទាញ ឬបង្កើតឡើងវិញគម្រោង Compose ហើយបង្កើត container ឡើងវិញតែអ្វីដែលបានផ្លាស់ប្តូរ",
  ],
  noContainer: true,
  extra: [
    tx("projectDir", "/opt/app", "Directory with docker-compose.yml.", "ថតដែលមាន docker-compose.yml។"),
    se("method", ["pull", "build"], "pull", "pull new images, or build from local sources.", "ទាញរូបភាពថ្មី ឬបង្កើតពីប្រភពមូលដ្ឋាន។"),
  ],
  samples: [{ projectDir: "/opt/app" }, { projectDir: "/srv/shop", method: "build", schedule: "0 4 * * 0" }],
  rel: [
    "docker-scheduled-container-restart-generator",
    "docker-scheduled-image-prune-generator",
    "docker-scheduled-service-verification-generator",
  ],
  body: (o) => {
    const d = line(o, "projectDir", "/opt/app");
    if (!/^\/[A-Za-z0-9._/-]*$/.test(d)) fail("bBadDir", { value: d.slice(0, 60) });
    const m = o.choice("method", ["pull", "build"], "pull");
    return [
      `cd -- ${shq(d)}`,
      `log "updating $(pwd)"`,
      m === "pull" ? "docker compose pull" : "docker compose build --pull",
      "# up -d recreates only services whose image or configuration changed",
      "docker compose up -d --remove-orphans",
      "docker compose ps",
      "# Old images stay on disk until you prune them (see the image prune generator).",
    ];
  },
});

const health = hostTool({
  slug: "docker-scheduled-container-health-check-generator",
  file: "docker-health",
  desc: "Scheduled container health check with optional restart",
  kh: "កម្មវិធីបង្កើតការត្រួតពិនិត្យសុខភាព Container តាមកាលវិភាគ",
  subj: [
    "a script that checks a container's state and health and can restart it when unhealthy",
    "ស្គ្រីបដែលពិនិត្យស្ថានភាព និងសុខភាពរបស់ container ហើយអាចចាប់ផ្តើមវាឡើងវិញពេលមិនមានសុខភាពល្អ",
  ],
  extra: [
    bo(
      "restart",
      false,
      "Restart the container when it is not running or reports unhealthy.",
      "ចាប់ផ្តើម container ឡើងវិញពេលវាមិនកំពុងរត់ ឬរាយការណ៍ថាមិនមានសុខភាពល្អ។",
    ),
  ],
  samples: [
    { container: "web", schedule: "*/5 * * * *" },
    { container: "api", restart: true, schedule: "*/2 * * * *" },
  ],
  rel: [
    "docker-scheduled-service-verification-generator",
    "docker-scheduled-container-restart-generator",
    "docker-cron-troubleshooting-tool",
  ],
  body: (o, c) => [
    `NAME=${shq(c)}`,
    `STATE="$(docker inspect -f '{{.State.Status}}' -- "$NAME" 2>/dev/null || echo missing)"`,
    `HEALTH="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' -- "$NAME" 2>/dev/null || echo none)"`,
    `log "$NAME state=$STATE health=$HEALTH"`,
    `if [ "$STATE" = "running" ] && [ "$HEALTH" != "unhealthy" ]; then exit 0; fi`,
    ...(o.bool("restart", false)
      ? [`[ "$STATE" = "missing" ] && { log "container does not exist"; exit 1; }`, `log "restarting $NAME"`, `docker restart -- "$NAME"`]
      : [`log "PROBLEM: $NAME needs attention"`, "exit 1"]),
  ],
});

export const dockerCronTools: Record<string, CronTool> = {
  "docker-cron-container-generator": containerGen,
  "docker-cron-dockerfile-generator": dockerfileGen,
  "docker-compose-cron-service-generator": composeGen,
  "docker-scheduled-container-start-generator": startStop("start"),
  "docker-scheduled-container-stop-generator": startStop("stop"),
  "docker-scheduled-container-restart-generator": startStop("restart"),
  "docker-scheduled-container-rebuild-generator": rebuild,
  "docker-scheduled-container-health-check-generator": health,
  ...dockerMore,
};

void cronLine;
void ta;
