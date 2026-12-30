/* Reference pages, part 1: Docker basics, CLI, Dockerfile, Compose, images, containers, registries, networks and storage. */
import { same, sec, type RefDef } from "../core/c-learn";

/** Normalises an image name the way the Docker CLI does (default registry and namespace). */
function normalizeImage(ref: string): string {
  const [name, tag] = ref.split(":");
  const parts = name.split("/");
  const first = parts[0];
  const hasRegistry = parts.length > 1 && (first.includes(".") || first.includes(":") || first === "localhost");
  const path = hasRegistry ? parts.slice(1) : parts.length === 1 ? ["library", ...parts] : parts;
  return `${hasRegistry ? first : "docker.io"}/${path.join("/")}:${tag ?? "latest"}`;
}

export const REFS_A: Record<string, RefDef> = {
  "docker-reference": {
    en: "Docker Reference",
    kh: "ឯកសារយោង Docker",
    ov: [
      "Docker packages an application and everything it needs into an image, and runs that image as an isolated process called a container.",
      "Docker វេចខ្ចប់កម្មវិធី និងអ្វីៗដែលវាត្រូវការទៅជា image ហើយដំណើរការ image នោះជាដំណើរការដាច់ដោយឡែកហៅថា container។",
    ],
    use: [
      "Start here to learn the words used by every other Docker page: image, container, registry, daemon, volume and network.",
      "ចាប់ផ្តើមនៅទីនេះដើម្បីរៀនពាក្យដែលប្រើក្នុងគ្រប់ទំព័រ Docker ផ្សេងទៀត៖ image, container, registry, daemon, volume និង network។",
    ],
    limit: [
      "A short orientation, not the full documentation; the linked pages are the source of truth.",
      "ការណែនាំខ្លី មិនមែនឯកសារពេញលេញទេ ទំព័រដែលភ្ជាប់ជាប្រភពត្រឹមត្រូវ។",
    ],
    secs: [
      sec(
        "The pieces",
        "ផ្នែកនីមួយៗ",
        "The Docker client (docker) sends commands to the Docker daemon (dockerd), which builds images, runs containers and manages networks and volumes. Images are pulled from and pushed to a registry such as Docker Hub.",
        "Docker client (docker) ផ្ញើពាក្យបញ្ជាទៅ Docker daemon (dockerd) ដែល build image ដំណើរការ container និងគ្រប់គ្រង network និង volume។ Image ត្រូវបានទាញពី និងរុញទៅ registry ដូចជា Docker Hub។",
      ),
      sec(
        "Image and container",
        "Image និង container",
        "An image is a read-only template made of layers. A container is a running (or stopped) instance of an image with a thin writable layer on top; deleting the container deletes that layer unless the data lives in a volume.",
        "Image គឺជាគំរូអានតែប៉ុណ្ណោះដែលធ្វើពី layer។ Container គឺជាជាតិមួយដែលកំពុងដំណើរការ (ឬឈប់) នៃ image ដែលមាន layer ដែលសរសេរបានស្តើងនៅលើ ការលុប container លុប layer នោះ លុះត្រាតែទិន្នន័យនៅក្នុង volume។",
      ),
      sec(
        "Not a virtual machine",
        "មិនមែនម៉ាស៊ីននិម្មិតទេ",
        "Containers share the host kernel and use Linux namespaces and cgroups for isolation. On macOS and Windows, Docker Desktop runs a small Linux virtual machine so that Linux containers can run.",
        "Container ចែករំលែក kernel របស់ host ហើយប្រើ Linux namespace និង cgroup សម្រាប់ភាពដាច់ដោយឡែក។ នៅលើ macOS និង Windows, Docker Desktop ដំណើរការម៉ាស៊ីននិម្មិត Linux តូចមួយ ដើម្បីឱ្យ Linux container ដំណើរការបាន។",
      ),
    ],
    ex: {
      code: "docker run --rm hello-world\n# client -> daemon: image not found locally\n# daemon pulls hello-world from Docker Hub\n# daemon creates and starts a container, prints the message, the container exits and --rm removes it",
      note: [
        "One command touches the client, the daemon, a registry, an image and a container.",
        "ពាក្យបញ្ជាមួយប៉ះ client, daemon, registry, image និង container។",
      ],
    },
    refs: ["cli-reference", "docker-hub"],
    urls: [["Docker overview", "https://docs.docker.com/get-started/docker-overview/"]],
    related: ["docker-engine-reference", "docker-image-reference", "docker-container-reference"],
    kw: "daemon",
  },
  "docker-engine-reference": {
    en: "Docker Engine Reference",
    kh: "ឯកសារយោង Docker Engine",
    ov: [
      "Docker Engine is the client-server application: the dockerd daemon, a REST API and the docker command line. dockerd delegates container execution to containerd and runc.",
      "Docker Engine គឺជាកម្មវិធី client-server៖ daemon dockerd, REST API និងបន្ទាត់ពាក្យបញ្ជា docker។ dockerd ប្រគល់ការដំណើរការ container ទៅ containerd និង runc។",
    ],
    use: [
      "Use it to find where the daemon keeps its data and configuration and which settings are common.",
      "ប្រើវាដើម្បីរកកន្លែងដែល daemon រក្សាទិន្នន័យ និងការកំណត់ និងការកំណត់ទូទៅ។",
    ],
    limit: [
      "Paths are the Linux defaults. Docker Desktop keeps its data inside a virtual machine and edits daemon settings in its own window.",
      "ផ្លូវជាលំនាំដើមរបស់ Linux។ Docker Desktop រក្សាទិន្នន័យក្នុងម៉ាស៊ីននិម្មិត ហើយកែការកំណត់ daemon ក្នុងផ្ទាំងរបស់វាផ្ទាល់។",
    ],
    secs: [
      sec(
        "Daemon configuration",
        "ការកំណត់ daemon",
        "On Linux the daemon reads /etc/docker/daemon.json (JSON, one object). On Windows Server it is C:\\ProgramData\\docker\\config\\daemon.json. Restart the daemon after a change; live-restore keeps containers running while the daemon restarts.",
        "នៅលើ Linux daemon អាន /etc/docker/daemon.json (JSON វត្ថុមួយ)។ នៅលើ Windows Server គឺ C:\\ProgramData\\docker\\config\\daemon.json។ ចាប់ផ្តើម daemon ឡើងវិញបន្ទាប់ពីផ្លាស់ប្តូរ៖ live-restore រក្សា container ឱ្យដំណើរការពេល daemon ចាប់ផ្តើមឡើងវិញ។",
      ),
      sec(
        "Data location",
        "ទីតាំងទិន្នន័យ",
        "Images, containers and volumes live under data-root, /var/lib/docker by default. Changing data-root does not move existing data by itself.",
        "Image, container និង volume នៅក្រោម data-root ជាលំនាំដើម /var/lib/docker។ ការផ្លាស់ប្តូរ data-root មិនផ្លាស់ទីទិន្នន័យដែលមានស្រាប់ដោយខ្លួនឯងទេ។",
      ),
      sec(
        "The socket",
        "Socket",
        "The CLI talks to /var/run/docker.sock by default. Whoever can write to that socket controls the daemon, which is equivalent to root on the host: never mount it into a container casually.",
        "CLI និយាយជាមួយ /var/run/docker.sock ជាលំនាំដើម។ អ្នកដែលសរសេរទៅ socket នោះគ្រប់គ្រង daemon ដែលស្មើនឹង root លើ host៖ កុំ mount វាចូល container ដោយធ្វេសប្រហែស។",
      ),
      sec(
        "Inspecting the engine",
        "ពិនិត្យ engine",
        "docker version shows client and server versions; docker info shows storage driver, cgroup version, runtimes and the root directory.",
        "docker version បង្ហាញកំណែ client និង server៖ docker info បង្ហាញ storage driver, cgroup version, runtime និង root directory។",
      ),
    ],
    ex: {
      code: '{\n  "log-driver": "json-file",\n  "log-opts": { "max-size": "10m", "max-file": "3" },\n  "live-restore": true\n}',
      note: [
        "A minimal /etc/docker/daemon.json that caps each container log at 3 files of 10 MB and keeps containers up during a daemon restart.",
        "/etc/docker/daemon.json តិចតួចបំផុតដែលកំណត់ log ក្នុងមួយ container ត្រឹម ៣ ឯកសារ ១០ MB និងរក្សា container ឱ្យដំណើរការពេល daemon ចាប់ផ្តើមឡើងវិញ។",
      ],
    },
    refs: ["engine-security", "logging", "install"],
    urls: [
      ["Docker Engine overview", "https://docs.docker.com/engine/"],
      ["Daemon configuration", "https://docs.docker.com/engine/daemon/"],
    ],
    related: ["docker-reference", "docker-logging-driver-reference", "docker-service-configuration-generator"],
    kw: "socket",
    check: () => {
      const o = JSON.parse('{"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"3"},"live-restore":true}') as Record<
        string,
        unknown
      >;
      return o["live-restore"] === true && o["log-driver"] === "json-file";
    },
  },
  "docker-cli-command-reference": {
    en: "Docker CLI Command Reference",
    kh: "ឯកសារយោងពាក្យបញ្ជា Docker CLI",
    ov: [
      "The docker command groups its commands by object (container, image, volume, network, system). Most daily commands also have a short form such as docker run.",
      "ពាក្យបញ្ជា docker ដាក់ពាក្យបញ្ជាជាក្រុមតាមវត្ថុ (container, image, volume, network, system)។ ពាក្យបញ្ជាប្រចាំថ្ងៃភាគច្រើនមានទម្រង់ខ្លីដូចជា docker run។",
    ],
    use: [
      "Use it to find the right command and its safe, read-only counterpart.",
      "ប្រើវាដើម្បីរកពាក្យបញ្ជាត្រឹមត្រូវ និងគូរបស់វាដែលអានតែប៉ុណ្ណោះដែលមានសុវត្ថិភាព។",
    ],
    limit: [
      "A selection of the most used commands; run docker <command> --help for the exact flags of your version.",
      "ជម្រើសនៃពាក្យបញ្ជាដែលប្រើច្រើនបំផុត៖ ដំណើរការ docker <command> --help សម្រាប់ទង់ពិតប្រាកដនៃកំណែរបស់អ្នក។",
    ],
    secs: [
      sec(
        "Two forms",
        "ទម្រង់ពីរ",
        "docker container ls and docker ps are the same command. The long form (docker <object> <verb>) is the documented one and is easier to discover with --help.",
        "docker container ls និង docker ps គឺជាពាក្យបញ្ជាតែមួយ។ ទម្រង់វែង (docker <object> <verb>) ជាទម្រង់ដែលមានឯកសារ ហើយងាយរកជាមួយ --help។",
      ),
      sec(
        "Read first, remove second",
        "មើលមុន លុបក្រោយ",
        "Every removing command has a listing command that shows the same objects: docker ps -a before docker rm, docker image ls before docker rmi, docker volume ls before docker volume rm. Look before you delete.",
        "ពាក្យបញ្ជាលុបនីមួយៗមានពាក្យបញ្ជាបង្ហាញបញ្ជីដែលបង្ហាញវត្ថុដូចគ្នា៖ docker ps -a មុន docker rm, docker image ls មុន docker rmi, docker volume ls មុន docker volume rm។ មើលមុនលុប។",
      ),
      sec(
        "Output control",
        "ការគ្រប់គ្រងលទ្ធផល",
        "--format takes a Go template (docker ps --format '{{.Names}}\\t{{.Status}}'), and --filter narrows a listing (docker ps --filter status=exited).",
        "--format ទទួល Go template (docker ps --format '{{.Names}}\\t{{.Status}}') ហើយ --filter បង្រួមបញ្ជី (docker ps --filter status=exited)។",
      ),
    ],
    ex: {
      code: "docker ps -a --filter status=exited      # look\ndocker rm web-old                        # then remove one named container",
      note: [
        "List first with a filter, then remove by name instead of removing everything.",
        "បង្ហាញបញ្ជីជាមុនដោយតម្រង បន្ទាប់មកលុបតាមឈ្មោះ ជំនួសឱ្យលុបទាំងអស់។",
      ],
    },
    table: {
      title: ["Common commands", "ពាក្យបញ្ជាទូទៅ"],
      head: [
        ["Command", "ពាក្យបញ្ជា"],
        ["Purpose", "គោលបំណង"],
        ["Changes state", "ផ្លាស់ប្តូរស្ថានភាព"],
      ],
      rows: [
        [same("docker run"), ["Create and start a container", "បង្កើត និងចាប់ផ្តើម container"], ["yes", "បាទ/ចាស"]],
        [same("docker ps -a"), ["List containers", "បង្ហាញ container"], ["no", "ទេ"]],
        [same("docker logs"), ["Show container output", "បង្ហាញលទ្ធផល container"], ["no", "ទេ"]],
        [same("docker exec"), ["Run a command in a running container", "ដំណើរការពាក្យបញ្ជាក្នុង container ដែលកំពុងរត់"], ["yes", "បាទ/ចាស"]],
        [same("docker inspect"), ["Show low-level JSON", "បង្ហាញ JSON កម្រិតទាប"], ["no", "ទេ"]],
        [same("docker build"), ["Build an image from a Dockerfile", "build image ពី Dockerfile"], ["yes", "បាទ/ចាស"]],
        [same("docker pull / push"), ["Transfer an image", "ផ្ទេរ image"], ["yes", "បាទ/ចាស"]],
        [same("docker system df"), ["Show disk usage", "បង្ហាញការប្រើថាសផ្ទុក"], ["no", "ទេ"]],
        [same("docker system prune"), ["Remove unused objects", "លុបវត្ថុមិនប្រើ"], ["yes (destructive)", "បាទ/ចាស (បំផ្លាញ)"]],
      ],
    },
    refs: ["cli-reference", "run-reference", "prune"],
    related: ["docker-reference", "docker-container-reference", "docker-image-reference"],
    kw: "format",
  },
  "dockerfile-instruction-reference": {
    en: "Dockerfile Instruction Reference",
    kh: "ឯកសារយោងសេចក្តីណែនាំ Dockerfile",
    ov: [
      "A Dockerfile is a text file of instructions that docker build runs top to bottom to produce an image; each instruction that changes the file system adds a layer.",
      "Dockerfile គឺជាឯកសារអត្ថបទនៃសេចក្តីណែនាំដែល docker build ដំណើរការពីលើទៅក្រោមដើម្បីបង្កើត image៖ សេចក្តីណែនាំដែលផ្លាស់ប្តូរប្រព័ន្ធឯកសារបន្ថែម layer។",
    ],
    use: [
      "Use it to pick the right instruction and avoid the usual mistakes (shell form CMD, ADD instead of COPY, root user).",
      "ប្រើវាដើម្បីជ្រើសសេចក្តីណែនាំត្រឹមត្រូវ និងចៀសវាងកំហុសធម្មតា (CMD shell form, ADD ជំនួស COPY, user root)។",
    ],
    limit: [
      "Summary of the Dockerfile reference; the linked page lists every flag of every instruction.",
      "សេចក្តីសង្ខេបនៃ Dockerfile reference៖ ទំព័រដែលភ្ជាប់រាយទង់ទាំងអស់នៃសេចក្តីណែនាំនីមួយៗ។",
    ],
    secs: [
      sec(
        "Order and cache",
        "លំដាប់ និង cache",
        "Put instructions that change rarely (base image, dependency install) before those that change often (COPY of source code) so the build cache is reused.",
        "ដាក់សេចក្តីណែនាំដែលផ្លាស់ប្តូរកម្រ (base image, ដំឡើង dependency) មុនសេចក្តីណែនាំដែលផ្លាស់ប្តូរញឹកញាប់ (COPY កូដប្រភព) ដើម្បីប្រើ build cache ឡើងវិញ។",
      ),
      sec(
        "Exec form and shell form",
        "Exec form និង shell form",
        'CMD ["node", "app.js"] (exec form) runs the program as PID 1 and receives signals. CMD node app.js (shell form) runs through /bin/sh -c and the shell, not your program, receives SIGTERM.',
        'CMD ["node", "app.js"] (exec form) ដំណើរការកម្មវិធីជា PID 1 ហើយទទួល signal។ CMD node app.js (shell form) ដំណើរការតាម /bin/sh -c ហើយ shell មិនមែនកម្មវិធីរបស់អ្នកទេ ដែលទទួល SIGTERM។',
      ),
      sec(
        "Metadata only",
        "មេតាដាតាតែប៉ុណ្ណោះ",
        "EXPOSE only documents a port; it does not publish it (use -p). USER, WORKDIR, ENV, LABEL, CMD and ENTRYPOINT record settings and add no file system content.",
        "EXPOSE គ្រាន់តែកត់ត្រាច្រក មិន publish វាទេ (ប្រើ -p)។ USER, WORKDIR, ENV, LABEL, CMD និង ENTRYPOINT កត់ត្រាការកំណត់ ហើយមិនបន្ថែមមាតិកាប្រព័ន្ធឯកសារទេ។",
      ),
    ],
    ex: {
      code: '# syntax=docker/dockerfile:1\nFROM node:22-alpine\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci --omit=dev\nCOPY . .\nUSER node\nEXPOSE 3000\nCMD ["node", "server.js"]',
      note: [
        "Dependencies are installed before the source is copied, the process runs as the non-root node user, and CMD uses exec form.",
        "Dependency ត្រូវបានដំឡើងមុនចម្លងកូដប្រភព ដំណើរការដោយ user node ដែលមិនមែន root ហើយ CMD ប្រើ exec form។",
      ],
    },
    table: {
      title: ["Instructions", "សេចក្តីណែនាំ"],
      head: [
        ["Instruction", "សេចក្តីណែនាំ"],
        ["What it does", "អ្វីដែលវាធ្វើ"],
      ],
      rows: [
        [same("FROM"), ["Starts a build stage from a base image", "ចាប់ផ្តើមដំណាក់កាល build ពី base image"]],
        [same("RUN"), ["Runs a command and commits the result as a layer", "ដំណើរការពាក្យបញ្ជា ហើយរក្សាលទ្ធផលជា layer"]],
        [same("COPY"), ["Copies files from the build context or another stage", "ចម្លងឯកសារពី build context ឬដំណាក់កាលផ្សេង"]],
        [same("ADD"), ["Like COPY, plus URLs and tar auto-extract", "ដូច COPY បូក URL និងពន្លា tar ស្វ័យប្រវត្តិ"]],
        [same("ENV / ARG"), ["Runtime variable / build-time variable", "អថេរពេលរត់ / អថេរពេល build"]],
        [same("WORKDIR / USER"), ["Working directory / user for later instructions", "ថតការងារ / user សម្រាប់សេចក្តីណែនាំបន្ទាប់"]],
        [same("EXPOSE"), ["Documents a listening port", "កត់ត្រាច្រកដែលស្តាប់"]],
        [same("CMD / ENTRYPOINT"), ["Default command / fixed executable", "ពាក្យបញ្ជាលំនាំដើម / executable ថេរ"]],
        [same("HEALTHCHECK"), ["Command that tests container health", "ពាក្យបញ្ជាសាកល្បងសុខភាព container"]],
        [same("VOLUME"), ["Declares a mount point", "ប្រកាសចំណុច mount"]],
      ],
    },
    refs: ["dockerfile-reference", "dockerfile-best-practices", "build-cache"],
    related: ["docker-cmd-vs-entrypoint", "docker-copy-vs-add", "docker-multi-stage-build-reference"],
    kw: "exec form",
  },
  "docker-compose-specification-reference": {
    en: "Docker Compose Specification Reference",
    kh: "ឯកសារយោង Docker Compose Specification",
    ov: [
      "The Compose Specification defines the compose.yaml file that describes a multi-container application: services, networks, volumes, configs and secrets.",
      "Compose Specification កំណត់ឯកសារ compose.yaml ដែលពិពណ៌នាកម្មវិធីច្រើន container៖ service, network, volume, config និង secret។",
    ],
    use: [
      "Use it to check which top-level keys exist and which service keys you need.",
      "ប្រើវាដើម្បីពិនិត្យថាមានគន្លឹះកម្រិតកំពូលអ្វីខ្លះ និងត្រូវការគន្លឹះ service អ្វីខ្លះ។",
    ],
    limit: [
      "Covers the common keys only. The top-level version key is obsolete: Compose ignores it and warns.",
      "គ្របដណ្តប់តែគន្លឹះទូទៅ។ គន្លឹះ version កម្រិតកំពូលលែងប្រើ៖ Compose មិនអើពើ ហើយព្រមាន។",
    ],
    secs: [
      sec(
        "Top-level elements",
        "ធាតុកម្រិតកំពូល",
        "name (project name), services (required), networks, volumes, configs and secrets. include pulls in other Compose files. There is no version: key in the current specification.",
        "name (ឈ្មោះគម្រោង), services (ចាំបាច់), networks, volumes, configs និង secrets។ include ទាញយកឯកសារ Compose ផ្សេង។ មិនមានគន្លឹះ version: ក្នុងលក្ខណៈបច្ចេកទេសបច្ចុប្បន្នទេ។",
      ),
      sec(
        "A service",
        "Service មួយ",
        "A service has an image or a build section plus ports, environment, volumes, depends_on, healthcheck, restart, deploy.resources and more. Service names become DNS names on the project network.",
        "Service មាន image ឬផ្នែក build បូក ports, environment, volumes, depends_on, healthcheck, restart, deploy.resources និងច្រើនទៀត។ ឈ្មោះ service ក្លាយជាឈ្មោះ DNS លើ network របស់គម្រោង។",
      ),
      sec(
        "Start order",
        "លំដាប់ចាប់ផ្តើម",
        "depends_on with condition: service_healthy waits for the dependency health check; the short form only waits for the container to start, not for the application inside to be ready.",
        "depends_on ជាមួយ condition: service_healthy រង់ចាំ health check នៃ dependency៖ ទម្រង់ខ្លីរង់ចាំតែ container ចាប់ផ្តើម មិនមែនកម្មវិធីខាងក្នុងរួចរាល់ទេ។",
      ),
    ],
    ex: {
      code: 'services:\n  web:\n    image: nginx:1.27-alpine\n    ports:\n      - "8080:80"\n    depends_on:\n      api:\n        condition: service_healthy\n  api:\n    image: ghcr.io/example/api:1.4.2\n    healthcheck:\n      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]\n      interval: 10s\nvolumes: {}',
      note: [
        "web starts only after api reports healthy. There is no version: line.",
        "web ចាប់ផ្តើមបន្ទាប់ពី api រាយការណ៍ថា healthy ប៉ុណ្ណោះ។ គ្មានបន្ទាត់ version: ទេ។",
      ],
    },
    refs: ["compose-spec", "compose-file", "compose-profiles", "compose-env"],
    related: ["docker-compose-command-reference", "docker-health-check-reference", "docker-environment-variable-reference"],
    kw: "depends_on",
  },
  "docker-compose-command-reference": {
    en: "Docker Compose Command Reference",
    kh: "ឯកសារយោងពាក្យបញ្ជា Docker Compose",
    ov: [
      "docker compose (Compose v2, a Docker CLI plugin) creates and manages the containers, networks and volumes of one project from a compose.yaml file.",
      "docker compose (Compose v2 ជា plugin របស់ Docker CLI) បង្កើត និងគ្រប់គ្រង container, network និង volume នៃគម្រោងមួយពីឯកសារ compose.yaml។",
    ],
    use: [
      "Use it to choose between up, down, stop, restart and run, and to know what each one removes.",
      "ប្រើវាដើម្បីជ្រើសរវាង up, down, stop, restart និង run និងដឹងថានីមួយៗលុបអ្វី។",
    ],
    limit: [
      "docker-compose (with a hyphen, Compose v1) is end of life; this page describes docker compose.",
      "docker-compose (មានសញ្ញាដក Compose v1) បានផុតអាយុកាល៖ ទំព័រនេះពិពណ៌នា docker compose។",
    ],
    secs: [
      sec(
        "Lifecycle",
        "វដ្តជីវិត",
        "up -d creates and starts; stop stops but keeps containers; down stops and removes containers and networks. down does not remove named volumes unless you add -v: that flag deletes data.",
        "up -d បង្កើត និងចាប់ផ្តើម៖ stop បញ្ឈប់ ប៉ុន្តែរក្សា container៖ down បញ្ឈប់ ហើយលុប container និង network។ down មិនលុប named volume លុះត្រាតែអ្នកបន្ថែម -v៖ ទង់នោះលុបទិន្នន័យ។",
      ),
      sec(
        "Check before you run",
        "ពិនិត្យមុនដំណើរការ",
        "docker compose config -q validates the file and exits non-zero on errors; docker compose config prints the fully resolved file after interpolation and merging.",
        "docker compose config -q ផ្ទៀងផ្ទាត់ឯកសារ ហើយចេញជាមិនសូន្យពេលមានកំហុស៖ docker compose config បោះពុម្ពឯកសារដែលដោះស្រាយពេញលេញបន្ទាប់ពី interpolation និងការបញ្ចូល។",
      ),
      sec(
        "Files and projects",
        "ឯកសារ និងគម្រោង",
        "-f can be repeated to merge files (later files win); -p or the name: key sets the project name; --profile enables services that carry that profile.",
        "-f អាចធ្វើម្តងទៀតដើម្បីបញ្ចូលឯកសារ (ឯកសារក្រោយឈ្នះ)៖ -p ឬគន្លឹះ name: កំណត់ឈ្មោះគម្រោង៖ --profile បើក service ដែលមាន profile នោះ។",
      ),
    ],
    ex: {
      code: "docker compose config -q && echo valid\ndocker compose up -d --wait\ndocker compose ps\ndocker compose down        # keeps named volumes",
      note: [
        "Validate, start and wait for health checks, inspect, then stop without deleting volumes.",
        "ផ្ទៀងផ្ទាត់ ចាប់ផ្តើម ហើយរង់ចាំ health check ពិនិត្យ បន្ទាប់មកបញ្ឈប់ដោយមិនលុប volume។",
      ],
    },
    table: {
      title: ["Commands", "ពាក្យបញ្ជា"],
      head: [
        ["Command", "ពាក្យបញ្ជា"],
        ["Removes containers", "លុប container"],
        ["Removes volumes", "លុប volume"],
      ],
      rows: [
        [same("docker compose stop"), ["no", "ទេ"], ["no", "ទេ"]],
        [same("docker compose down"), ["yes", "បាទ/ចាស"], ["no", "ទេ"]],
        [same("docker compose down -v"), ["yes", "បាទ/ចាស"], ["yes (data loss)", "បាទ/ចាស (បាត់ទិន្នន័យ)"]],
        [same("docker compose rm"), ["stopped ones", "ដែលឈប់"], ["no", "ទេ"]],
      ],
    },
    refs: ["compose-cli", "compose-spec", "compose-profiles"],
    related: ["docker-compose-specification-reference", "docker-compose-deployment-script-generator", "docker-troubleshooting-reference"],
    kw: "down",
  },
  "docker-image-reference": {
    en: "Docker Image Reference",
    kh: "ឯកសារយោង Docker Image",
    ov: [
      "An image is an ordered set of layers plus a configuration (command, environment, user, exposed ports) identified by a name, a tag and a content digest.",
      "Image គឺជាសំណុំ layer តាមលំដាប់បូកការកំណត់ (ពាក្យបញ្ជា បរិស្ថាន user ច្រកដែលបង្ហាញ) ដែលកំណត់អត្តសញ្ញាណដោយឈ្មោះ tag និង content digest។",
    ],
    use: [
      "Use it to read an image name correctly and to choose between a tag and a digest.",
      "ប្រើវាដើម្បីអានឈ្មោះ image ឱ្យត្រឹមត្រូវ និងជ្រើសរវាង tag និង digest។",
    ],
    limit: [
      "Tags are movable labels: the same tag can point to different content tomorrow. Only a digest is immutable.",
      "Tag គឺជាស្លាកដែលផ្លាស់ទីបាន៖ tag ដូចគ្នាអាចចង្អុលទៅមាតិកាផ្សេងនៅថ្ងៃស្អែក។ មានតែ digest ទេដែលមិនផ្លាស់ប្តូរ។",
    ],
    secs: [
      sec(
        "Name format",
        "ទម្រង់ឈ្មោះ",
        "[registry/][namespace/]repository[:tag][@sha256:digest]. Without a registry Docker uses docker.io; without a namespace on Docker Hub it uses library/; without a tag it uses latest.",
        "[registry/][namespace/]repository[:tag][@sha256:digest]។ ដោយគ្មាន registry Docker ប្រើ docker.io៖ ដោយគ្មាន namespace លើ Docker Hub វាប្រើ library/៖ ដោយគ្មាន tag វាប្រើ latest។",
      ),
      sec(
        "Tag or digest",
        "Tag ឬ digest",
        "Pin a version tag (nginx:1.27-alpine) for readability; add @sha256:... when you need byte-for-byte reproducibility. latest is only the default tag, not necessarily the newest.",
        "ខ្ទាស់ tag កំណែ (nginx:1.27-alpine) ដើម្បីងាយអាន៖ បន្ថែម @sha256:... ពេលត្រូវការការផលិតឡើងវិញដូចគ្នាបេះបិទ។ latest គ្រាន់តែជា tag លំនាំដើម មិនចាំបាច់ថ្មីបំផុតទេ។",
      ),
      sec(
        "Layers",
        "Layer",
        "Layers are shared between images and cached by content, so a changed early layer invalidates every layer after it. docker history <image> lists them and docker image inspect shows the config.",
        "Layer ត្រូវបានចែករំលែករវាង image និង cache តាមមាតិកា ដូច្នេះ layer ដំបូងដែលផ្លាស់ប្តូរធ្វើឱ្យ layer ទាំងអស់បន្ទាប់ពីវាមិនមានសុពលភាព។ docker history <image> រាយវា ហើយ docker image inspect បង្ហាញ config។",
      ),
    ],
    ex: {
      code: "nginx:1.27  ->  docker.io/library/nginx:1.27\nghcr.io/acme/api  ->  ghcr.io/acme/api:latest\nmyuser/tool:2  ->  docker.io/myuser/tool:2",
      note: [
        "How the CLI fills in the registry, the library namespace and the latest tag.",
        "របៀបដែល CLI បំពេញ registry, namespace library និង tag latest។",
      ],
    },
    refs: ["oci-image-spec", "docker-hub", "cli-reference"],
    related: ["docker-oci-image-reference", "docker-registry-reference", "docker-image-optimization-reference"],
    kw: "digest",
    check: () =>
      normalizeImage("nginx:1.27") === "docker.io/library/nginx:1.27" &&
      normalizeImage("ghcr.io/acme/api") === "ghcr.io/acme/api:latest" &&
      normalizeImage("myuser/tool:2") === "docker.io/myuser/tool:2",
  },
  "docker-container-reference": {
    en: "Docker Container Reference",
    kh: "ឯកសារយោង Docker Container",
    ov: [
      "A container is an isolated process (or process tree) started from an image, with its own file system view, network namespace, process tree and resource limits.",
      "Container គឺជាដំណើរការដាច់ដោយឡែក (ឬដើមឈើដំណើរការ) ដែលចាប់ផ្តើមពី image ដោយមានទិដ្ឋភាពប្រព័ន្ធឯកសារ network namespace ដើមឈើដំណើរការ និងដែនកំណត់ធនធានផ្ទាល់ខ្លួន។",
    ],
    use: [
      "Use it to understand container states, PID 1 and the flags you use most with docker run.",
      "ប្រើវាដើម្បីយល់ពីស្ថានភាព container, PID 1 និងទង់ដែលអ្នកប្រើច្រើនបំផុតជាមួយ docker run។",
    ],
    limit: [
      "Containers are not a security boundary as strong as a virtual machine; see the security reference.",
      "Container មិនមែនជាព្រំដែនសុវត្ថិភាពរឹងមាំដូចម៉ាស៊ីននិម្មិតទេ៖ មើលឯកសារយោងសុវត្ថិភាព។",
    ],
    secs: [
      sec(
        "States",
        "ស្ថានភាព",
        "created, running, paused, restarting, exited and dead. A container runs while its main process (PID 1) runs; when that process exits the container stops and keeps its writable layer until it is removed.",
        "created, running, paused, restarting, exited និង dead។ Container ដំណើរការពេលដំណើរការមេ (PID 1) ដំណើរការ៖ ពេលដំណើរការនោះចេញ container ឈប់ ហើយរក្សា layer ដែលសរសេរបានរហូតដល់ត្រូវបានលុប។",
      ),
      sec(
        "Everyday flags",
        "ទង់ប្រចាំថ្ងៃ",
        "-d runs detached, -it attaches a terminal, --rm removes the container on exit, --name sets the name, -p host:container publishes a port, -v mounts storage, -e sets a variable, --restart sets a restart policy.",
        "-d ដំណើរការ detached, -it ភ្ជាប់ terminal, --rm លុប container ពេលចេញ, --name កំណត់ឈ្មោះ, -p host:container publish ច្រក, -v mount ការផ្ទុក, -e កំណត់អថេរ, --restart កំណត់គោលនយោបាយចាប់ផ្តើមឡើងវិញ។",
      ),
      sec(
        "Stopping",
        "ការបញ្ឈប់",
        "docker stop sends SIGTERM, waits 10 seconds (--time), then sends SIGKILL. A program that ignores SIGTERM, or sits behind a shell, is killed after the timeout (exit code 137).",
        "docker stop ផ្ញើ SIGTERM រង់ចាំ ១០ វិនាទី (--time) បន្ទាប់មកផ្ញើ SIGKILL។ កម្មវិធីដែលមិនអើពើ SIGTERM ឬនៅក្រោយ shell ត្រូវបានសម្លាប់ក្រោយ timeout (exit code 137)។",
      ),
    ],
    ex: {
      code: "docker run -d --name web --restart unless-stopped -p 8080:80 nginx:1.27-alpine\ndocker ps --filter name=web\ndocker stop web && docker rm web",
      note: [
        "Start, check and stop a container by name; docker rm removes only the stopped one named web.",
        "ចាប់ផ្តើម ពិនិត្យ និងបញ្ឈប់ container តាមឈ្មោះ៖ docker rm លុបតែមួយដែលឈប់ឈ្មោះ web។",
      ],
    },
    refs: ["run-reference", "resource-constraints", "engine-security"],
    related: ["docker-exit-code-reference", "docker-restart-policy-reference", "docker-resource-limit-reference"],
    kw: "SIGTERM",
  },
  "docker-registry-reference": {
    en: "Docker Registry Reference",
    kh: "ឯកសារយោង Docker Registry",
    ov: [
      "A registry stores and serves images by repository and tag or digest over the OCI Distribution API. Docker Hub is the default; GHCR, Quay, ECR, GCR/Artifact Registry and ACR are common alternatives.",
      "Registry រក្សាទុក និងបម្រើ image តាម repository និង tag ឬ digest តាម OCI Distribution API។ Docker Hub ជាលំនាំដើម៖ GHCR, Quay, ECR, GCR/Artifact Registry និង ACR ជាជម្រើសទូទៅ។",
    ],
    use: [
      "Use it to log in safely, name images for another registry and understand private registries.",
      "ប្រើវាដើម្បីចូលប្រព័ន្ធដោយសុវត្ថិភាព ដាក់ឈ្មោះ image សម្រាប់ registry ផ្សេង និងយល់ពី registry ឯកជន។",
    ],
    limit: [
      "Pull rate limits and quotas differ per provider and change; read the provider's current page.",
      "ដែនកំណត់ទាញ និងកូតាខុសគ្នាតាមអ្នកផ្តល់សេវា ហើយផ្លាស់ប្តូរ៖ អានទំព័របច្ចុប្បន្នរបស់អ្នកផ្តល់សេវា។",
    ],
    secs: [
      sec(
        "Logging in",
        "ការចូលប្រព័ន្ធ",
        'Use an access token and pipe it: echo "$TOKEN" | docker login -u USER --password-stdin REGISTRY. A password on the command line ends up in shell history and the process list.',
        'ប្រើ access token ហើយបញ្ជូនតាម pipe៖ echo "$TOKEN" | docker login -u USER --password-stdin REGISTRY។ ពាក្យសម្ងាត់លើបន្ទាត់ពាក្យបញ្ជាទៅដល់ប្រវត្តិ shell និងបញ្ជីដំណើរការ។',
      ),
      sec(
        "Where credentials go",
        "កន្លែងដែលព័ត៌មានសម្ងាត់ទៅ",
        "docker login stores credentials in ~/.docker/config.json, in clear base64 unless a credential helper (osxkeychain, wincred, pass, secretservice) is configured. Configure a helper on shared machines.",
        "docker login រក្សាទុកព័ត៌មានសម្ងាត់ក្នុង ~/.docker/config.json ជា base64 ធម្មតា លុះត្រាតែកំណត់ credential helper (osxkeychain, wincred, pass, secretservice)។ កំណត់ helper លើម៉ាស៊ីនចែករំលែក។",
      ),
      sec(
        "Retag and push",
        "Retag និង push",
        "docker tag SOURCE ghcr.io/owner/app:1.0 adds a new name to the same image; docker push uploads the layers the registry does not have yet.",
        "docker tag SOURCE ghcr.io/owner/app:1.0 បន្ថែមឈ្មោះថ្មីទៅ image ដដែល៖ docker push ផ្ទុកឡើង layer ដែល registry មិនទាន់មាន។",
      ),
      sec(
        "Private and self-hosted",
        "ឯកជន និងបង្ហោះដោយខ្លួនឯង",
        "The registry:2 image runs a basic registry. Serve it over TLS; a plain-HTTP registry needs insecure-registries and should stay on a trusted network, never be exposed to the internet.",
        "image registry:2 ដំណើរការ registry មូលដ្ឋាន។ បម្រើវាតាម TLS៖ registry HTTP ធម្មតាត្រូវការ insecure-registries ហើយគួរនៅក្នុង network ដែលទុកចិត្ត មិនត្រូវបង្ហាញលើអ៊ីនធឺណិតទេ។",
      ),
    ],
    ex: {
      code: 'echo "$GHCR_TOKEN" | docker login ghcr.io -u octocat --password-stdin\ndocker tag app:1.0 ghcr.io/octocat/app:1.0\ndocker push ghcr.io/octocat/app:1.0',
      note: [
        "Log in without putting the token on the command line, retag and push.",
        "ចូលប្រព័ន្ធដោយមិនដាក់ token លើបន្ទាត់ពាក្យបញ្ជា retag និង push។",
      ],
    },
    refs: ["login-reference", "docker-hub", "oci-distribution-spec"],
    related: ["docker-registry-login-script-generator", "docker-image-reference", "docker-registry-authentication-error-analyzer"],
    kw: "credential",
  },
  "docker-network-reference": {
    en: "Docker Network Reference",
    kh: "ឯកសារយោង Docker Network",
    ov: [
      "Docker networking connects containers to each other and to the outside through network drivers; a container joins one or more networks and gets an IP address on each.",
      "បណ្តាញ Docker ភ្ជាប់ container ទៅគ្នា និងទៅខាងក្រៅតាម network driver៖ container ចូលរួម network មួយ ឬច្រើន ហើយទទួលអាសយដ្ឋាន IP លើនីមួយៗ។",
    ],
    use: [
      "Use it to understand name resolution between containers and what -p really publishes.",
      "ប្រើវាដើម្បីយល់ពីការដោះស្រាយឈ្មោះរវាង container និងអ្វីដែល -p publish ពិតប្រាកដ។",
    ],
    limit: [
      "Firewall interaction (iptables, firewalld, ufw) differs between hosts; published ports can bypass some host firewall rules.",
      "អន្តរកម្ម firewall (iptables, firewalld, ufw) ខុសគ្នារវាង host៖ ច្រកដែល publish អាចរំលងច្បាប់ firewall របស់ host ខ្លះ។",
    ],
    secs: [
      sec(
        "Default and user-defined bridge",
        "Bridge លំនាំដើម និងដែលកំណត់ដោយអ្នកប្រើ",
        "The default bridge network does not resolve container names. A user-defined bridge (docker network create app-net) gives automatic DNS by container or service name and better isolation. Compose creates one per project.",
        "bridge លំនាំដើមមិនដោះស្រាយឈ្មោះ container ទេ។ bridge ដែលកំណត់ដោយអ្នកប្រើ (docker network create app-net) ផ្តល់ DNS ស្វ័យប្រវត្តិតាមឈ្មោះ container ឬ service និងភាពដាច់ដោយឡែកល្អជាង។ Compose បង្កើតមួយក្នុងមួយគម្រោង។",
      ),
      sec(
        "Publishing ports",
        "ការ publish ច្រក",
        "-p 8080:80 maps host port 8080 to container port 80 on all interfaces. Bind to loopback with -p 127.0.0.1:8080:80 when only the host should reach it. EXPOSE alone publishes nothing.",
        "-p 8080:80 ផ្គូផ្គងច្រក host 8080 ទៅច្រក container 80 លើ interface ទាំងអស់។ ចងទៅ loopback ជាមួយ -p 127.0.0.1:8080:80 ពេលតែ host ប៉ុណ្ណោះគួរចូលដល់។ EXPOSE តែម្នាក់ឯងមិន publish អ្វីទេ។",
      ),
      sec(
        "Reaching the host",
        "ការចូលដល់ host",
        "From a container, host.docker.internal resolves to the host on Docker Desktop. On Linux add --add-host=host.docker.internal:host-gateway. localhost inside a container is the container itself.",
        "ពី container, host.docker.internal ដោះស្រាយទៅ host លើ Docker Desktop។ លើ Linux បន្ថែម --add-host=host.docker.internal:host-gateway។ localhost នៅក្នុង container គឺ container ខ្លួនឯង។",
      ),
    ],
    ex: {
      code: "docker network create app-net\ndocker run -d --name db --network app-net postgres:17-alpine\ndocker run --rm --network app-net alpine ping -c1 db",
      note: ["The second container reaches the first by the name db.", "container ទីពីរចូលដល់ទីមួយតាមឈ្មោះ db។"],
    },
    refs: ["networking", "compose-spec"],
    related: ["docker-network-driver-reference", "docker-bridge-vs-host-network", "docker-container-network-error-analyzer"],
    kw: "publish",
  },
  "docker-network-driver-reference": {
    en: "Docker Network Driver Reference",
    kh: "ឯកសារយោង Docker Network Driver",
    ov: [
      "A network driver decides how a Docker network is implemented: bridge, host, overlay, macvlan, ipvlan or none.",
      "Network driver សម្រេចថា network របស់ Docker ត្រូវបានអនុវត្តយ៉ាងដូចម្តេច៖ bridge, host, overlay, macvlan, ipvlan ឬ none។",
    ],
    use: [
      "Use it to pick a driver for a single host, a cluster or a legacy VLAN setup.",
      "ប្រើវាដើម្បីជ្រើស driver សម្រាប់ host តែមួយ ចង្កោម ឬការរៀបចំ VLAN បែបបុរាណ។",
    ],
    limit: [
      "host networking works differently on Docker Desktop, where the Linux VM, not your computer, is the host.",
      "host networking ដំណើរការខុសគ្នាលើ Docker Desktop ដែលម៉ាស៊ីននិម្មិត Linux មិនមែនកុំព្យូទ័ររបស់អ្នកជា host ទេ។",
    ],
    secs: [
      sec(
        "Choosing",
        "ការជ្រើសរើស",
        "Use bridge for one host, overlay for Swarm services across hosts, host when a container needs the host network stack and no isolation, macvlan or ipvlan when a container must appear as its own device on the physical LAN, and none for no networking.",
        "ប្រើ bridge សម្រាប់ host តែមួយ, overlay សម្រាប់ service Swarm ឆ្លង host, host ពេល container ត្រូវការ network stack របស់ host ដោយគ្មានភាពដាច់ដោយឡែក, macvlan ឬ ipvlan ពេល container ត្រូវបង្ហាញជាឧបករណ៍ផ្ទាល់ខ្លួនលើ LAN រូបវន្ត និង none សម្រាប់គ្មានបណ្តាញ។",
      ),
      sec(
        "Overlay needs ports",
        "Overlay ត្រូវការច្រក",
        "Swarm overlay networks need TCP 2377 (management), TCP and UDP 7946 (node discovery) and UDP 4789 (VXLAN data) open between the nodes.",
        "overlay network របស់ Swarm ត្រូវការ TCP 2377 (គ្រប់គ្រង), TCP និង UDP 7946 (រកឃើញ node) និង UDP 4789 (ទិន្នន័យ VXLAN) បើករវាង node។",
      ),
    ],
    ex: {
      code: "docker network create -d bridge app-net\ndocker network create -d overlay --attachable swarm-net   # needs swarm mode\ndocker run --rm --network none alpine ip addr",
      note: ["The none network leaves only the loopback interface.", "network none ទុកតែ interface loopback ប៉ុណ្ណោះ។"],
    },
    table: {
      title: ["Drivers", "Driver"],
      head: [
        ["Driver", "Driver"],
        ["Scope", "វិសាលភាព"],
        ["Use", "ការប្រើ"],
      ],
      rows: [
        [same("bridge"), ["one host", "host មួយ"], ["default, isolated, port publishing", "លំនាំដើម ដាច់ដោយឡែក publish ច្រក"]],
        [same("host"), ["one host", "host មួយ"], ["no isolation, no -p needed", "គ្មានភាពដាច់ដោយឡែក មិនត្រូវការ -p"]],
        [same("overlay"), ["Swarm cluster", "ចង្កោម Swarm"], ["multi-host service networking", "បណ្តាញ service ច្រើន host"]],
        [same("macvlan / ipvlan"), ["one host", "host មួយ"], ["container with its own LAN address", "container មានអាសយដ្ឋាន LAN ផ្ទាល់ខ្លួន"]],
        [same("none"), ["one host", "host មួយ"], ["no network", "គ្មានបណ្តាញ"]],
      ],
    },
    refs: ["networking", "swarm"],
    urls: [["Network drivers", "https://docs.docker.com/engine/network/drivers/"]],
    related: ["docker-network-reference", "docker-bridge-vs-host-network", "docker-swarm-overlay-network-generator"],
    kw: "overlay",
  },
  "docker-volume-reference": {
    en: "Docker Volume Reference",
    kh: "ឯកសារយោង Docker Volume",
    ov: [
      "Volumes and bind mounts keep data outside the container's writable layer so it survives the container. tmpfs mounts keep data in memory only.",
      "Volume និង bind mount រក្សាទិន្នន័យនៅក្រៅ layer ដែលសរសេរបានរបស់ container ដូច្នេះវារស់រានពី container។ tmpfs mount រក្សាទិន្នន័យក្នុងអង្គចងចាំតែប៉ុណ្ណោះ។",
    ],
    use: ["Use it to choose a mount type and to remove volumes only when you mean to.", "ប្រើវាដើម្បីជ្រើសប្រភេទ mount និងលុប volume តែពេលអ្នកចង់។"],
    limit: [
      "Deleting a volume deletes its data with no undo; back it up first. Bind mount paths differ on Windows (C:\\ or /c/) and macOS file sharing is slower.",
      "ការលុប volume លុបទិន្នន័យរបស់វាដោយគ្មានការមិនធ្វើវិញ៖ បម្រុងទុកជាមុន។ ផ្លូវ bind mount ខុសគ្នាលើ Windows (C:\\ ឬ /c/) ហើយការចែករំលែកឯកសារលើ macOS យឺតជាង។",
    ],
    secs: [
      sec(
        "Three mount types",
        "ប្រភេទ mount បី",
        "A named volume is managed by Docker (default /var/lib/docker/volumes). A bind mount maps a host path you choose. tmpfs lives in RAM and disappears when the container stops.",
        "named volume ត្រូវបានគ្រប់គ្រងដោយ Docker (លំនាំដើម /var/lib/docker/volumes)។ bind mount ផ្គូផ្គងផ្លូវ host ដែលអ្នកជ្រើស។ tmpfs នៅក្នុង RAM ហើយបាត់ពេល container ឈប់។",
      ),
      sec(
        "-v and --mount",
        "-v និង --mount",
        "--mount type=volume,src=data,dst=/var/lib/app is explicit and errors if a bind-mount source is missing; -v data:/var/lib/app is shorter and silently creates a missing host directory.",
        "--mount type=volume,src=data,dst=/var/lib/app ច្បាស់លាស់ ហើយបង្ហាញកំហុសពេលប្រភព bind-mount បាត់៖ -v data:/var/lib/app ខ្លីជាង ហើយបង្កើតថត host ដែលបាត់ដោយស្ងាត់។",
      ),
      sec(
        "Lifecycle",
        "វដ្តជីវិត",
        "Named volumes are not removed with the container. docker volume ls lists them, docker volume inspect shows the mountpoint, docker volume rm removes one, and docker volume prune removes every volume not used by a container.",
        "named volume មិនត្រូវបានលុបជាមួយ container ទេ។ docker volume ls រាយវា, docker volume inspect បង្ហាញ mountpoint, docker volume rm លុបមួយ ហើយ docker volume prune លុបគ្រប់ volume ដែល container មិនប្រើ។",
      ),
    ],
    ex: {
      code: "docker volume create pgdata\ndocker run -d --name db -v pgdata:/var/lib/postgresql/data postgres:17-alpine\ndocker volume inspect pgdata",
      note: [
        "The database files live in pgdata; removing the container keeps them.",
        "ឯកសារមូលដ្ឋានទិន្នន័យនៅក្នុង pgdata៖ ការលុប container រក្សាវា។",
      ],
    },
    refs: ["volumes", "bind-mounts", "tmpfs", "prune"],
    related: ["docker-named-volume-vs-bind-mount", "docker-backup-and-restore-reference", "docker-volume-mount-error-analyzer"],
    kw: "tmpfs",
  },
  "docker-storage-driver-reference": {
    en: "Docker Storage Driver Reference",
    kh: "ឯកសារយោង Docker Storage Driver",
    ov: [
      "The storage driver (or image store) decides how image layers and the container writable layer are stored and merged on disk. overlay2 is the standard driver on current Linux.",
      "Storage driver (ឬ image store) សម្រេចថា layer របស់ image និង layer ដែលសរសេរបានរបស់ container ត្រូវបានរក្សាទុក និងបញ្ចូលគ្នាលើថាសដូចម្តេច។ overlay2 ជា driver ស្តង់ដារលើ Linux បច្ចុប្បន្ន។",
    ],
    use: [
      "Use it to read docker info and to understand why a file system or kernel can limit you.",
      "ប្រើវាដើម្បីអាន docker info និងយល់ពីមូលហេតុដែលប្រព័ន្ធឯកសារ ឬ kernel អាចកំណត់អ្នក។",
    ],
    limit: [
      "Newer installations can use the containerd image store (snapshotters) instead; run docker info to see what your engine uses.",
      "ការដំឡើងថ្មីអាចប្រើ containerd image store (snapshotter) ជំនួស៖ ដំណើរការ docker info ដើម្បីមើលអ្វីដែល engine របស់អ្នកប្រើ។",
    ],
    secs: [
      sec(
        "Which driver",
        "driver មួយណា",
        "overlay2 (recommended), btrfs and zfs (when /var/lib/docker is on that file system), fuse-overlayfs (rootless without kernel support) and vfs (no copy-on-write, very slow, for testing).",
        "overlay2 (ណែនាំ), btrfs និង zfs (ពេល /var/lib/docker នៅលើប្រព័ន្ធឯកសារនោះ), fuse-overlayfs (rootless ដោយគ្មានការគាំទ្រ kernel) និង vfs (គ្មាន copy-on-write យឺតខ្លាំង សម្រាប់សាកល្បង)។",
      ),
      sec(
        "Performance rule",
        "ច្បាប់ប្រតិបត្តិការ",
        "Writes to the container layer are copy-on-write and slower than a volume. Put write-heavy data (databases, logs, caches) on a volume.",
        "ការសរសេរទៅ layer របស់ container ជា copy-on-write និងយឺតជាង volume។ ដាក់ទិន្នន័យសរសេរច្រើន (មូលដ្ឋានទិន្នន័យ log cache) លើ volume។",
      ),
      sec(
        "Check yours",
        "ពិនិត្យរបស់អ្នក",
        "docker info --format '{{.Driver}}' prints the driver name; docker system df shows how much space images, containers, volumes and build cache use.",
        "docker info --format '{{.Driver}}' បោះពុម្ពឈ្មោះ driver៖ docker system df បង្ហាញទំហំដែល image, container, volume និង build cache ប្រើ។",
      ),
    ],
    ex: {
      code: "$ docker info --format '{{.Driver}}'\noverlay2",
      note: [
        "The same command shows overlayfs when the containerd image store is active.",
        "ពាក្យបញ្ជាដូចគ្នាបង្ហាញ overlayfs ពេល containerd image store សកម្ម។",
      ],
    },
    refs: ["volumes", "prune"],
    urls: [["Storage drivers", "https://docs.docker.com/engine/storage/drivers/"]],
    related: ["docker-volume-reference", "docker-engine-reference", "docker-disk-space-error-analyzer"],
    kw: "overlay2",
  },
};
