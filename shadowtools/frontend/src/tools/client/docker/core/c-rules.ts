/* Known Docker error patterns, part 1: daemon, build, Compose, startup, memory, permissions, network and DNS. */
import type { Pair } from "./c-kit";

export type Cat =
  | "daemon"
  | "build"
  | "compose"
  | "startup"
  | "oom"
  | "permission"
  | "network"
  | "dns"
  | "health"
  | "port"
  | "volume"
  | "pull"
  | "push"
  | "auth"
  | "tls"
  | "proxy"
  | "arch"
  | "disk"
  | "cache"
  | "env"
  | "selinux"
  | "dependency"
  | "restart"
  | "swarm";

export interface Rule {
  id: string;
  cat: readonly Cat[];
  re: RegExp;
  sev: "error" | "warning";
  /** Why it happens. */
  c: Pair;
  /** What to do, in order. */
  f: readonly Pair[];
  /** Read-only commands that help confirm. */
  cmd?: readonly string[];
}

export const RULES_A: readonly Rule[] = [
  {
    id: "daemon-not-running",
    cat: ["daemon"],
    re: /Cannot connect to the Docker daemon|Is the docker daemon running|error during connect:.*(docker_engine|docker\.sock|pipe)/i,
    sev: "error",
    c: [
      "The CLI cannot reach the Docker daemon: it is not running, or the CLI points at the wrong socket, context or DOCKER_HOST.",
      "CLI មិនអាចទៅដល់ Docker daemon៖ វាមិនដំណើរការ ឬ CLI ចង្អុលទៅ socket, context ឬ DOCKER_HOST ខុស។",
    ],
    f: [
      [
        "Linux: sudo systemctl status docker, then sudo systemctl start docker. macOS and Windows: start Docker Desktop and wait until it reports running.",
        "Linux៖ sudo systemctl status docker បន្ទាប់មក sudo systemctl start docker។ macOS និង Windows៖ ចាប់ផ្តើម Docker Desktop ហើយរង់ចាំរហូតរាយការណ៍ថាកំពុងដំណើរការ។",
      ],
      [
        "Check which endpoint the CLI uses: docker context ls and echo $DOCKER_HOST (an old DOCKER_HOST overrides the context).",
        "ពិនិត្យ endpoint ដែល CLI ប្រើ៖ docker context ls និង echo $DOCKER_HOST (DOCKER_HOST ចាស់បដិសេធ context)។",
      ],
    ],
    cmd: ["docker context ls", "systemctl status docker --no-pager"],
  },
  {
    id: "socket-permission",
    cat: ["daemon", "permission"],
    re: /permission denied while trying to connect to the (Docker|docker) daemon socket|dial unix \/var\/run\/docker\.sock: connect: permission denied/,
    sev: "error",
    c: [
      "Your user cannot read /var/run/docker.sock: it is not in the docker group.",
      "user របស់អ្នកមិនអាចអាន /var/run/docker.sock៖ វាមិនស្ថិតក្នុងក្រុម docker។",
    ],
    f: [
      [
        "Use the user permission tool: add the user to the docker group (root-equivalent) or switch to rootless mode, then log in again. Do not chmod 666 the socket.",
        "ប្រើឧបករណ៍សិទ្ធិ user៖ បន្ថែម user ទៅក្រុម docker (ស្មើ root) ឬប្តូរទៅ rootless mode បន្ទាប់មកចូលម្តងទៀត។ កុំ chmod 666 លើ socket។",
      ],
    ],
    cmd: ["id", "ls -l /var/run/docker.sock"],
  },
  {
    id: "daemon-json-invalid",
    cat: ["daemon"],
    re: /unable to configure the Docker daemon with file|daemon\.json|unknown (field|flag).*daemon|the following directives are specified both as a flag and in the configuration file/i,
    sev: "error",
    c: [
      "The daemon refuses to start because /etc/docker/daemon.json is invalid JSON, has an unknown key, or repeats a setting that also appears as a flag in the systemd unit.",
      "daemon មិនចាប់ផ្តើមព្រោះ /etc/docker/daemon.json ជា JSON មិនត្រឹមត្រូវ មានគន្លឹះមិនស្គាល់ ឬធ្វើម្តងទៀតនូវការកំណត់ដែលក៏មានជាទង់ក្នុង unit systemd។",
    ],
    f: [
      [
        "Validate before restarting: sudo dockerd --validate --config-file=/etc/docker/daemon.json. Read the reason with journalctl -u docker -n 50.",
        "ផ្ទៀងផ្ទាត់មុនចាប់ផ្តើមឡើងវិញ៖ sudo dockerd --validate --config-file=/etc/docker/daemon.json។ អានមូលហេតុដោយ journalctl -u docker -n 50។",
      ],
    ],
    cmd: ["journalctl -u docker -n 50 --no-pager"],
  },
  {
    id: "api-version",
    cat: ["daemon"],
    re: /client version [\d.]+ is too new|server API version|Maximum supported API version|API version .* is (too old|not supported)/i,
    sev: "error",
    c: ["The client and the daemon speak different API versions.", "client និង daemon និយាយកំណែ API ខុសគ្នា។"],
    f: [
      [
        "Upgrade the older side, or temporarily set DOCKER_API_VERSION to a version both support.",
        "ធ្វើបច្ចុប្បន្នភាពផ្នែកចាស់ ឬកំណត់ DOCKER_API_VERSION បណ្តោះអាសន្នទៅកំណែដែលទាំងពីរគាំទ្រ។",
      ],
    ],
    cmd: ["docker version"],
  },
  {
    id: "build-failed-solve",
    cat: ["build"],
    re: /failed to solve/i,
    sev: "error",
    c: [
      "BuildKit stopped the build. 'failed to solve' is only the wrapper: the real reason is on the line that follows or in the failing step output above.",
      "BuildKit បញ្ឈប់ build។ 'failed to solve' គ្រាន់តែជាស្រោប៖ មូលហេតុពិតនៅបន្ទាត់បន្ទាប់ ឬក្នុងលទ្ធផលជំហានដែលបរាជ័យខាងលើ។",
    ],
    f: [
      [
        "Re-run with plain output to see the whole log: docker build --progress=plain --no-cache .",
        "ដំណើរការម្តងទៀតជាមួយលទ្ធផលធម្មតាដើម្បីមើល log ទាំងមូល៖ docker build --progress=plain --no-cache .",
      ],
    ],
  },
  {
    id: "build-run-exit",
    cat: ["build"],
    re: /did not complete successfully: exit code: (\d+)/i,
    sev: "error",
    c: [
      "A RUN instruction exited with a non-zero code: the command inside the build failed.",
      "សេចក្តីណែនាំ RUN ចេញជាមួយកូដមិនសូន្យ៖ ពាក្យបញ្ជាក្នុង build បរាជ័យ។",
    ],
    f: [
      [
        "Read the output printed just above this line. Exit 127 means a command is missing in the base image; 100 or 1 from apt/pip/npm is usually a package or network problem.",
        "អានលទ្ធផលដែលបោះពុម្ពនៅខាងលើបន្ទាត់នេះ។ Exit 127 មានន័យថាពាក្យបញ្ជាបាត់ក្នុង base image៖ 100 ឬ 1 ពី apt/pip/npm ជាធម្មតាជាបញ្ហាកញ្ចប់ ឬបណ្តាញ។",
      ],
    ],
  },
  {
    id: "build-file-not-found",
    cat: ["build"],
    re: /failed to compute cache key.*not found|COPY failed: (file not found|no source files)|"\/[^"]+": not found/i,
    sev: "error",
    c: [
      "COPY or ADD names a path that is not in the build context: it is outside the context directory, misspelled, or excluded by .dockerignore.",
      "COPY ឬ ADD ដាក់ឈ្មោះផ្លូវដែលមិនមានក្នុង build context៖ វាស្ថិតនៅក្រៅថត context សរសេរខុស ឬត្រូវបានដកចេញដោយ .dockerignore។",
    ],
    f: [
      [
        "Paths are relative to the context (the last argument of docker build), not to the Dockerfile. Check .dockerignore for the file.",
        "ផ្លូវទាក់ទងនឹង context (អាគុយម៉ង់ចុងក្រោយនៃ docker build) មិនមែន Dockerfile ទេ។ ពិនិត្យ .dockerignore សម្រាប់ឯកសារ។",
      ],
    ],
    cmd: ["cat .dockerignore", "ls -la"],
  },
  {
    id: "build-dockerfile-missing",
    cat: ["build"],
    re: /failed to read dockerfile|open Dockerfile: no such file|unable to prepare context: unable to evaluate symlinks in Dockerfile path|cannot find (the )?Dockerfile/i,
    sev: "error",
    c: ["Docker did not find the Dockerfile at the expected path.", "Docker រកមិនឃើញ Dockerfile នៅផ្លូវដែលរំពឹងទុក។"],
    f: [
      [
        "Run the command in the directory that holds it, or pass -f path/to/Dockerfile and the context directory.",
        "ដំណើរការពាក្យបញ្ជាក្នុងថតដែលមានវា ឬបញ្ជូន -f path/to/Dockerfile និងថត context។",
      ],
    ],
  },
  {
    id: "build-apt-package",
    cat: ["build"],
    re: /E: Unable to locate package|has no installation candidate|E: Package '.*' has no installation candidate|Failed to fetch .* 404/i,
    sev: "error",
    c: [
      "apt could not find the package: the package index is missing or stale in this layer, the package name is wrong for this distribution release, or the release is end-of-life.",
      "apt រកមិនឃើញកញ្ចប់៖ index កញ្ចប់បាត់ ឬចាស់ក្នុង layer នេះ ឈ្មោះកញ្ចប់ខុសសម្រាប់កំណែការចែកចាយនេះ ឬកំណែផុតអាយុកាល។",
    ],
    f: [
      [
        "Run apt-get update in the same RUN as apt-get install (RUN apt-get update && apt-get install -y --no-install-recommends PKG && rm -rf /var/lib/apt/lists/*).",
        "ដំណើរការ apt-get update ក្នុង RUN ដូចគ្នានឹង apt-get install (RUN apt-get update && apt-get install -y --no-install-recommends PKG && rm -rf /var/lib/apt/lists/*)។",
      ],
      [
        "Check the base image tag: an old Debian or Ubuntu release may have moved to an archive mirror.",
        "ពិនិត្យ tag របស់ base image៖ កំណែ Debian ឬ Ubuntu ចាស់អាចបានផ្លាស់ទៅ mirror ប័ណ្ណសារ។",
      ],
    ],
  },
  {
    id: "build-apk-package",
    cat: ["build"],
    re: /ERROR: unable to select packages|apk add.*(not found|no such package)|ERROR: .*: No such package/i,
    sev: "error",
    c: [
      "apk cannot find a package: wrong name, wrong Alpine release, or the repository index is not available.",
      "apk រកមិនឃើញកញ្ចប់៖ ឈ្មោះខុស កំណែ Alpine ខុស ឬ index repository មិនមាន។",
    ],
    f: [
      [
        "Use apk add --no-cache PKG (it fetches a fresh index) and check the package name for your Alpine release on pkgs.alpinelinux.org.",
        "ប្រើ apk add --no-cache PKG (វាទាញ index ថ្មី) ហើយពិនិត្យឈ្មោះកញ្ចប់សម្រាប់កំណែ Alpine របស់អ្នកលើ pkgs.alpinelinux.org។",
      ],
    ],
  },
  {
    id: "build-npm",
    cat: ["build"],
    re: /npm (ERR!|error) (code )?(ERESOLVE|E404|ENOTFOUND|ETIMEDOUT|EINTEGRITY|ELIFECYCLE|EACCES)|npm ci can only install packages when your package\.json and package-lock\.json/i,
    sev: "error",
    c: [
      "npm failed during the build: dependency conflict (ERESOLVE), missing package (E404), network (ENOTFOUND, ETIMEDOUT), a lockfile out of sync with package.json (npm ci), or a script error (ELIFECYCLE).",
      "npm បរាជ័យពេល build៖ ជម្លោះ dependency (ERESOLVE) កញ្ចប់បាត់ (E404) បណ្តាញ (ENOTFOUND, ETIMEDOUT) lockfile មិនស៊ីគ្នានឹង package.json (npm ci) ឬកំហុសស្គ្រីប (ELIFECYCLE)។",
    ],
    f: [
      [
        "Reproduce locally with the same Node version; commit an up-to-date package-lock.json; for private packages pass the token with a BuildKit secret mount, not ARG.",
        "ផលិតឡើងវិញក្នុងម៉ាស៊ីនជាមួយកំណែ Node ដូចគ្នា commit package-lock.json ថ្មី៖ សម្រាប់កញ្ចប់ឯកជនបញ្ជូន token ដោយ BuildKit secret mount មិនមែន ARG។",
      ],
    ],
  },
  {
    id: "build-pip",
    cat: ["build"],
    re: /No matching distribution found|Could not find a version that satisfies the requirement|error: externally-managed-environment|Failed building wheel/i,
    sev: "error",
    c: [
      "pip cannot install a requirement: no wheel for this Python or platform (often Alpine/musl or arm64), a version that does not exist, or a package that needs a compiler.",
      "pip មិនអាចដំឡើង requirement៖ គ្មាន wheel សម្រាប់ Python ឬ platform នេះ (ញឹកញាប់ Alpine/musl ឬ arm64) កំណែដែលមិនមាន ឬកញ្ចប់ដែលត្រូវការ compiler។",
    ],
    f: [
      [
        "Use a -slim (Debian) Python base instead of Alpine, install build tools only in a builder stage, and pin versions that exist for your platform. externally-managed-environment: use a virtual environment.",
        "ប្រើ base Python -slim (Debian) ជំនួស Alpine ដំឡើងឧបករណ៍ build តែក្នុងដំណាក់កាល builder និងខ្ទាស់កំណែដែលមានសម្រាប់ platform របស់អ្នក។ externally-managed-environment៖ ប្រើ virtual environment។",
      ],
    ],
  },
  {
    id: "build-syntax",
    cat: ["build"],
    re: /unknown instruction|dockerfile parse error|failed to parse|Unknown flag|unexpected end of statement|FROM requires either one or three arguments|base name \(.*\) should not be blank/i,
    sev: "error",
    c: [
      "The Dockerfile has a syntax error: a typo in an instruction, a bad flag, a missing line continuation, or an empty ARG used in FROM.",
      "Dockerfile មានកំហុសវាក្យសម្ព័ន្ធ៖ ពាក្យសេចក្តីណែនាំសរសេរខុស ទង់ខុស ខ្វះការបន្តបន្ទាត់ ឬ ARG ទទេដែលប្រើក្នុង FROM។",
    ],
    f: [
      [
        "Open the line number in the message. Check backslash continuations (no trailing spaces after \\) and give every ARG used in FROM a default value.",
        "បើកលេខបន្ទាត់ក្នុងសារ។ ពិនិត្យការបន្តបន្ទាត់ backslash (គ្មានចន្លោះក្រោយ \\) ហើយផ្តល់តម្លៃលំនាំដើមដល់ ARG ទាំងអស់ដែលប្រើក្នុង FROM។",
      ],
    ],
  },
  {
    id: "build-mount-buildkit",
    cat: ["build"],
    re: /the --mount option requires BuildKit|--mount.*requires.*BuildKit|unknown flag: --mount/i,
    sev: "error",
    c: ["The Dockerfile uses RUN --mount, which only BuildKit understands.", "Dockerfile ប្រើ RUN --mount ដែលមានតែ BuildKit ប៉ុណ្ណោះយល់។"],
    f: [
      [
        "Use a current Docker (BuildKit is the default), or set DOCKER_BUILDKIT=1, and add # syntax=docker/dockerfile:1 as the first line.",
        "ប្រើ Docker បច្ចុប្បន្ន (BuildKit ជាលំនាំដើម) ឬកំណត់ DOCKER_BUILDKIT=1 ហើយបន្ថែម # syntax=docker/dockerfile:1 ជាបន្ទាត់ទីមួយ។",
      ],
    ],
  },
  {
    id: "compose-yaml",
    cat: ["compose"],
    re: /yaml: (line \d+|unmarshal|did not find)|did not find expected (key|node)|mapping values are not allowed|found character that cannot start any token|yaml: while parsing/i,
    sev: "error",
    c: [
      "The Compose file is not valid YAML: wrong indentation, a tab character, a missing colon space, or an unquoted special character.",
      "ឯកសារ Compose មិនមែន YAML ត្រឹមត្រូវ៖ ការចូលបន្ទាត់ខុស តួអក្សរ tab ខ្វះចន្លោះក្រោយសញ្ញាចុចពីរ ឬតួអក្សរពិសេសដែលមិនមានសញ្ញាអញ្ញប្រកាស។",
    ],
    f: [
      [
        'Use spaces only (never tabs), two spaces per level, and quote values with : # or { such as ports ("8080:80"). Run docker compose config -q to re-check.',
        'ប្រើតែចន្លោះ (កុំប្រើ tab) ពីរចន្លោះក្នុងមួយកម្រិត និងដាក់សញ្ញាអញ្ញប្រកាសតម្លៃដែលមាន : # ឬ { ដូចជា ports ("8080:80")។ ដំណើរការ docker compose config -q ដើម្បីពិនិត្យម្តងទៀត។',
      ],
    ],
    cmd: ["docker compose config -q"],
  },
  {
    id: "compose-unknown-key",
    cat: ["compose"],
    re: /additional propert(y|ies).*(is|are) not allowed|Additional property .* is not allowed|unknown (field|key)|services\..*\..*must be a/i,
    sev: "error",
    c: [
      "The Compose file uses a key that is not in the Compose Specification, or puts a valid key at the wrong level.",
      "ឯកសារ Compose ប្រើគន្លឹះដែលមិនមានក្នុង Compose Specification ឬដាក់គន្លឹះត្រឹមត្រូវនៅកម្រិតខុស។",
    ],
    f: [
      [
        "Check the spelling and the nesting against the Compose file reference (for example healthcheck belongs under a service, volumes at the top level).",
        "ពិនិត្យអក្ខរាវិរុទ្ធ និងការដាក់ជាថ្នាក់ធៀបនឹងឯកសារយោងឯកសារ Compose (ឧទាហរណ៍ healthcheck ជារបស់ service, volumes នៅកម្រិតកំពូល)។",
      ],
    ],
  },
  {
    id: "compose-undefined-ref",
    cat: ["compose", "dependency"],
    re: /depends on undefined service|refers to undefined (network|volume|service|config|secret)|service .* has neither an image nor a build context|undefined (network|volume)/i,
    sev: "error",
    c: [
      "A service refers to a service, network, volume, config or secret that is not defined, or has neither image nor build.",
      "service មួយយោងទៅ service, network, volume, config ឬ secret ដែលមិនបានកំណត់ ឬគ្មានទាំង image ទាំង build។",
    ],
    f: [
      [
        "Declare it in the matching top-level section (networks, volumes, configs, secrets) and check the name for typos; give every service an image or a build.",
        "ប្រកាសវាក្នុងផ្នែកកម្រិតកំពូលដែលត្រូវគ្នា (networks, volumes, configs, secrets) ហើយពិនិត្យឈ្មោះសម្រាប់ការសរសេរខុស៖ ផ្តល់ image ឬ build ដល់ service ទាំងអស់។",
      ],
    ],
  },
  {
    id: "compose-version-obsolete",
    cat: ["compose"],
    re: /attribute `?version`? is obsolete/i,
    sev: "warning",
    c: [
      "The top-level version: key is obsolete in the Compose Specification and ignored.",
      "គន្លឹះ version: កម្រិតកំពូលលែងប្រើក្នុង Compose Specification ហើយត្រូវបានមិនអើពើ។",
    ],
    f: [["Delete the version: line. Nothing else changes.", "លុបបន្ទាត់ version:។ គ្មានអ្វីផ្សេងផ្លាស់ប្តូរទេ។"]],
  },
  {
    id: "compose-no-file",
    cat: ["compose"],
    re: /no configuration file provided|can't find a suitable configuration file|compose\.ya?ml.*(no such file|not found)/i,
    sev: "error",
    c: [
      "Compose did not find compose.yaml (or docker-compose.yml) in the current directory.",
      "Compose រកមិនឃើញ compose.yaml (ឬ docker-compose.yml) ក្នុងថតបច្ចុប្បន្ន។",
    ],
    f: [
      [
        "cd into the project directory, or pass the file with docker compose -f path/compose.yaml up.",
        "cd ចូលថតគម្រោង ឬបញ្ជូនឯកសារដោយ docker compose -f path/compose.yaml up។",
      ],
    ],
  },
  {
    id: "compose-name-conflict",
    cat: ["compose", "startup"],
    re: /container name "?\/?[\w.-]+"? is already in use|Conflict\. The container name/i,
    sev: "error",
    c: [
      "Another container (maybe stopped) already has this name: from an earlier run, another project, or a hard-coded container_name.",
      "container ផ្សេង (ប្រហែលឈប់) មានឈ្មោះនេះរួចហើយ៖ ពីការដំណើរការមុន គម្រោងផ្សេង ឬ container_name ដែលកំណត់ថេរ។",
    ],
    f: [
      [
        "List it first: docker ps -a --filter name=NAME. If it is yours and unused, remove that one container with docker rm NAME. Prefer letting Compose generate names (drop container_name).",
        "រាយវាជាមុន៖ docker ps -a --filter name=NAME។ ប្រសិនបើជារបស់អ្នក និងមិនប្រើ លុប container នោះដោយ docker rm NAME។ ពេញចិត្តឱ្យ Compose បង្កើតឈ្មោះ (ដក container_name)។",
      ],
    ],
    cmd: ["docker ps -a --format '{{.Names}}\\t{{.Status}}'"],
  },
  {
    id: "compose-network-overlap",
    cat: ["compose", "network"],
    re: /Pool overlaps with other one on this address space|invalid pool request: Pool overlaps|all predefined address pools have been fully subnetted/i,
    sev: "error",
    c: [
      "A network's subnet overlaps an existing network or a host/VPN route, or Docker has run out of default address pools.",
      "subnet របស់ network ត្រួតគ្នានឹង network ដែលមាន ឬផ្លូវ host/VPN ឬ Docker អស់ address pool លំនាំដើម។",
    ],
    f: [
      [
        "List networks (docker network ls, docker network inspect) and remove unused ones you can name, or choose another subnet or set default-address-pools in daemon.json.",
        "រាយ network (docker network ls, docker network inspect) ហើយលុបអ្វីដែលមិនប្រើដែលអ្នកដាក់ឈ្មោះបាន ឬជ្រើស subnet ផ្សេង ឬកំណត់ default-address-pools ក្នុង daemon.json។",
      ],
    ],
    cmd: ["docker network ls", "ip route"],
  },
  {
    id: "startup-exec-missing",
    cat: ["startup"],
    re: /executable file not found in \$PATH|exec: .*: no such file or directory|exec: .*: not found|OCI runtime create failed.*(no such file|not found)/i,
    sev: "error",
    c: [
      "The command in CMD, ENTRYPOINT or docker run does not exist in the image: typo, wrong path, a script with a Windows line ending, or a tool that only exists in the build stage.",
      "ពាក្យបញ្ជាក្នុង CMD, ENTRYPOINT ឬ docker run មិនមានក្នុង image៖ សរសេរខុស ផ្លូវខុស ស្គ្រីបដែលមានចុងបន្ទាត់ Windows ឬឧបករណ៍ដែលមានតែក្នុងដំណាក់កាល build។",
    ],
    f: [
      [
        "Inspect the image: docker run --rm --entrypoint sh IMAGE -c 'ls -l /path; which cmd'. For multi-stage builds, COPY --from the binary into the final stage.",
        "ពិនិត្យ image៖ docker run --rm --entrypoint sh IMAGE -c 'ls -l /path; which cmd'។ សម្រាប់ multi-stage build COPY --from binary ចូលដំណាក់កាលចុងក្រោយ។",
      ],
      [
        "Scripts edited on Windows: convert to LF line endings (dos2unix, or a .gitattributes rule: *.sh text eol=lf).",
        "ស្គ្រីបដែលកែលើ Windows៖ បម្លែងទៅចុងបន្ទាត់ LF (dos2unix ឬច្បាប់ .gitattributes៖ *.sh text eol=lf)។",
      ],
    ],
  },
  {
    id: "startup-exec-permission",
    cat: ["startup", "permission"],
    re: /exec: .*permission denied|permission denied: unknown|exec .*: permission denied/i,
    sev: "error",
    c: [
      "The file exists but is not executable, or it is a directory, or the file system is mounted noexec.",
      "ឯកសារមាន ប៉ុន្តែមិនអាចប្រតិបត្តិ ឬជាថត ឬប្រព័ន្ធឯកសារ mount ជា noexec។",
    ],
    f: [
      [
        "Add RUN chmod +x /entrypoint.sh (or COPY --chmod=755), and check that ENTRYPOINT points to a file, not a directory.",
        "បន្ថែម RUN chmod +x /entrypoint.sh (ឬ COPY --chmod=755) ហើយពិនិត្យថា ENTRYPOINT ចង្អុលទៅឯកសារ មិនមែនថត។",
      ],
    ],
  },
  {
    id: "startup-crlf",
    cat: ["startup"],
    re: /bad interpreter|\r\n?: not found|\^M|env: ['"]?(bash|sh)\\r['"]?: No such file|\/bin\/sh\^M/i,
    sev: "error",
    c: [
      "A shell script has Windows (CRLF) line endings: the interpreter name ends with an invisible carriage return.",
      "ស្គ្រីប shell មានចុងបន្ទាត់ Windows (CRLF)៖ ឈ្មោះ interpreter បញ្ចប់ដោយ carriage return មើលមិនឃើញ។",
    ],
    f: [
      [
        "Convert to LF (dos2unix script.sh) and set *.sh text eol=lf in .gitattributes so Git stops converting them.",
        "បម្លែងទៅ LF (dos2unix script.sh) ហើយកំណត់ *.sh text eol=lf ក្នុង .gitattributes ដើម្បី Git ឈប់បម្លែង។",
      ],
    ],
  },
  {
    id: "oom-killed",
    cat: ["oom", "restart"],
    re: /"?OOMKilled"?\s*[:=]?\s*"?true|Out of memory: Kill(ed)? process|oom-kill|memory cgroup out of memory|Exited \(137\)/i,
    sev: "error",
    c: [
      "The kernel killed the container's process because it used more memory than its limit (or the host ran out of memory). Exit code 137 is 128 + SIGKILL(9).",
      "kernel សម្លាប់ដំណើរការរបស់ container ព្រោះវាប្រើអង្គចងចាំច្រើនជាងដែនកំណត់ (ឬ host អស់អង្គចងចាំ)។ Exit code 137 គឺ 128 + SIGKILL(9)។",
    ],
    f: [
      [
        "Confirm with docker inspect --format '{{.State.OOMKilled}}' NAME, then compare docker stats --no-stream NAME with the limit.",
        "បញ្ជាក់ដោយ docker inspect --format '{{.State.OOMKilled}}' NAME បន្ទាប់មកប្រៀបធៀប docker stats --no-stream NAME ជាមួយដែនកំណត់។",
      ],
      [
        "Raise --memory only after finding the cause (leak, big batch, runtime heap sizing). Without OOMKilled=true, 137 means docker stop timed out or docker kill was used.",
        "បង្កើន --memory តែក្រោយរកមូលហេតុ (លេចធ្លាយ batch ធំ ទំហំ heap របស់ runtime)។ ដោយគ្មាន OOMKilled=true, 137 មានន័យថា docker stop អស់ពេល ឬប្រើ docker kill។",
      ],
    ],
    cmd: ["docker inspect --format '{{.State.OOMKilled}} {{.HostConfig.Memory}}' NAME", "docker stats --no-stream NAME"],
  },
  {
    id: "oom-java",
    cat: ["oom"],
    re: /java\.lang\.OutOfMemoryError|GC overhead limit exceeded/i,
    sev: "error",
    c: [
      "The JVM ran out of heap (this is the JVM's own error, not the kernel OOM killer).",
      "JVM អស់ heap (នេះជាកំហុសរបស់ JVM ខ្លួនឯង មិនមែន OOM killer របស់ kernel ទេ)។",
    ],
    f: [
      [
        "Size the heap relative to the container: -XX:MaxRAMPercentage=75 (container-aware JVMs) instead of a fixed -Xmx larger than the limit.",
        "កំណត់ទំហំ heap ធៀបនឹង container៖ -XX:MaxRAMPercentage=75 (JVM ដែលស្គាល់ container) ជំនួស -Xmx ថេរធំជាងដែនកំណត់។",
      ],
    ],
  },
  {
    id: "oom-node",
    cat: ["oom"],
    re: /JavaScript heap out of memory|FATAL ERROR: .*(Allocation failed|heap)/i,
    sev: "error",
    c: ["Node.js reached its V8 heap limit.", "Node.js ដល់ដែនកំណត់ heap V8។"],
    f: [
      [
        "Set NODE_OPTIONS=--max-old-space-size=<MB> below the container memory limit, and look for leaks or large in-memory buffers.",
        "កំណត់ NODE_OPTIONS=--max-old-space-size=<MB> ក្រោមដែនកំណត់អង្គចងចាំរបស់ container ហើយរកការលេចធ្លាយ ឬ buffer ធំក្នុងអង្គចងចាំ។",
      ],
    ],
  },
  {
    id: "perm-eacces",
    cat: ["permission", "volume"],
    re: /EACCES|Permission denied|permission denied/,
    sev: "error",
    c: [
      "The process (often a non-root USER) is not allowed to read or write that path: wrong owner on a bind mount or volume, or a directory created by root in an earlier layer.",
      "ដំណើរការ (ញឹកញាប់ USER ដែលមិនមែន root) មិនត្រូវបានអនុញ្ញាតឱ្យអាន ឬសរសេរផ្លូវនោះ៖ ម្ចាស់ខុសលើ bind mount ឬ volume ឬថតដែលបង្កើតដោយ root ក្នុង layer មុន។",
    ],
    f: [
      [
        "Check who runs the process and who owns the path: docker exec NAME id; docker exec NAME ls -ld /path.",
        "ពិនិត្យអ្នកដែលដំណើរការ និងម្ចាស់ផ្លូវ៖ docker exec NAME id; docker exec NAME ls -ld /path។",
      ],
      [
        'Fix the owner with COPY --chown=app:app or RUN chown in the image; for a bind mount match the host UID (user: "1000:1000"). On SELinux hosts add :z.',
        'ជួសជុលម្ចាស់ដោយ COPY --chown=app:app ឬ RUN chown ក្នុង image៖ សម្រាប់ bind mount ផ្គូផ្គង UID របស់ host (user: "1000:1000")។ លើ host SELinux បន្ថែម :z។',
      ],
    ],
    cmd: ["docker exec NAME id", "docker exec NAME ls -ld /path"],
  },
  {
    id: "perm-readonly",
    cat: ["permission", "volume"],
    re: /Read-only file system|EROFS/,
    sev: "error",
    c: [
      "The path is read-only: a :ro mount, read_only: true on the service, or a read-only image layer.",
      "ផ្លូវជា read-only៖ mount :ro, read_only: true លើ service ឬ layer image អានតែប៉ុណ្ណោះ។",
    ],
    f: [
      [
        "Add a tmpfs or a volume for paths the program must write (for example /tmp, /var/run, a cache directory) instead of removing read_only.",
        "បន្ថែម tmpfs ឬ volume សម្រាប់ផ្លូវដែលកម្មវិធីត្រូវសរសេរ (ឧទាហរណ៍ /tmp, /var/run, ថត cache) ជំនួសការដក read_only។",
      ],
    ],
  },
  {
    id: "perm-eperm",
    cat: ["permission"],
    re: /Operation not permitted|EPERM|operation not permitted/,
    sev: "error",
    c: [
      "The kernel refused the operation: a missing Linux capability, a seccomp or AppArmor profile, or chown/chmod on a file system that does not support it (NFS, some bind mounts on Docker Desktop).",
      "kernel បដិសេធប្រតិបត្តិការ៖ ខ្វះ capability របស់ Linux, ទម្រង់ seccomp ឬ AppArmor ឬ chown/chmod លើប្រព័ន្ធឯកសារដែលមិនគាំទ្រ (NFS, bind mount ខ្លះលើ Docker Desktop)។",
    ],
    f: [
      [
        "Add only the capability you need (--cap-add), never --privileged. For chown on a bind mount, set the owner on the host instead.",
        "បន្ថែមតែ capability ដែលអ្នកត្រូវការ (--cap-add) កុំប្រើ --privileged។ សម្រាប់ chown លើ bind mount កំណត់ម្ចាស់លើ host ជំនួស។",
      ],
    ],
  },
  {
    id: "perm-low-port",
    cat: ["permission", "port"],
    re: /(listen|bind).*:(80|443|[1-9]\d{0,2}):? .*(permission denied|EACCES)|EACCES.*(:80\b|:443\b)|permission denied.*bind.*(:80\b|:443\b)/i,
    sev: "error",
    c: ["A non-root process tried to listen on a port below 1024.", "ដំណើរការ non-root ព្យាយាមស្តាប់លើច្រកក្រោម 1024។"],
    f: [
      [
        "Listen on a high port inside the container (8080) and publish it as -p 80:8080, or add --sysctl net.ipv4.ip_unprivileged_port_start=0.",
        "ស្តាប់លើច្រកខ្ពស់ក្នុង container (8080) ហើយ publish ជា -p 80:8080 ឬបន្ថែម --sysctl net.ipv4.ip_unprivileged_port_start=0។",
      ],
    ],
  },
  {
    id: "net-refused",
    cat: ["network"],
    re: /connection refused|ECONNREFUSED|Connection refused/i,
    sev: "error",
    c: [
      "Nothing accepts connections at that address and port. Typical causes: the target is not started yet, it listens on 127.0.0.1 instead of 0.0.0.0, the port is wrong, or the code uses localhost, which inside a container is the container itself.",
      "គ្មានអ្វីទទួលការតភ្ជាប់នៅអាសយដ្ឋាន និងច្រកនោះ។ មូលហេតុធម្មតា៖ គោលដៅមិនទាន់ចាប់ផ្តើម វាស្តាប់លើ 127.0.0.1 ជំនួស 0.0.0.0 ច្រកខុស ឬកូដប្រើ localhost ដែលក្នុង container គឺ container ខ្លួនឯង។",
    ],
    f: [
      [
        "Use the service name (db:5432) on a shared Compose network, not localhost. Make the server bind 0.0.0.0.",
        "ប្រើឈ្មោះ service (db:5432) លើ network Compose ចែករំលែក មិនមែន localhost។ ធ្វើឱ្យ server ចងលើ 0.0.0.0។",
      ],
      [
        "Wait for readiness: depends_on with condition: service_healthy and a healthcheck.",
        "រង់ចាំភាពរួចរាល់៖ depends_on ជាមួយ condition: service_healthy និង healthcheck។",
      ],
    ],
    cmd: ["docker exec NAME ss -tlnp", "docker network inspect NETWORK"],
  },
  {
    id: "net-not-found",
    cat: ["network", "compose"],
    re: /network [\w.-]+ (not found|declared as external, but could not be found)|No such network/i,
    sev: "error",
    c: [
      "The named network does not exist (never created, already removed, or a different Compose project name).",
      "network ដែលមានឈ្មោះមិនមាន (មិនដែលបង្កើត ត្រូវបានលុបរួច ឬឈ្មោះគម្រោង Compose ផ្សេង)។",
    ],
    f: [
      [
        "For external: true networks create it first (docker network create NAME). Otherwise let Compose create it by removing external.",
        "សម្រាប់ network external: true បង្កើតវាជាមុន (docker network create NAME)។ បើមិនដូច្នោះទេ ឱ្យ Compose បង្កើតដោយដក external។",
      ],
    ],
    cmd: ["docker network ls"],
  },
  {
    id: "net-unreachable",
    cat: ["network"],
    re: /No route to host|Network is unreachable|ENETUNREACH|EHOSTUNREACH/i,
    sev: "error",
    c: [
      "The packet has no route: containers on different networks, a firewall dropping traffic, or a VPN/subnet overlap with Docker's bridge range.",
      "កញ្ចប់ទិន្នន័យគ្មានផ្លូវ៖ container នៅលើ network ផ្សេងគ្នា firewall ទម្លាក់ traffic ឬ VPN/subnet ត្រួតនឹងជួរ bridge របស់ Docker។",
    ],
    f: [
      [
        "Put both containers on one user-defined network. Check the host firewall and any VPN subnet against docker network inspect bridge.",
        "ដាក់ container ទាំងពីរលើ network ដែលកំណត់ដោយអ្នកប្រើតែមួយ។ ពិនិត្យ firewall របស់ host និង subnet VPN ធៀបនឹង docker network inspect bridge។",
      ],
    ],
  },
  {
    id: "net-timeout",
    cat: ["network", "pull"],
    re: /i\/o timeout|context deadline exceeded|ETIMEDOUT|connection timed out|Client\.Timeout exceeded|TLS handshake timeout/i,
    sev: "error",
    c: [
      "The connection hangs until the timeout: blocked by a firewall or proxy, a wrong MTU (VPNs), no default route, or a slow or overloaded remote.",
      "ការតភ្ជាប់គាំងរហូតដល់អស់ពេល៖ ត្រូវបានរារាំងដោយ firewall ឬ proxy MTU ខុស (VPN) គ្មានផ្លូវលំនាំដើម ឬម៉ាស៊ីនពីចម្ងាយយឺត ឬផ្ទុកលើស។",
    ],
    f: [
      [
        'Test from the host with curl -v to the same address; if the host works and containers do not, check proxy settings for the daemon and the MTU (daemon.json: "mtu": 1400).',
        'សាកល្បងពី host ជាមួយ curl -v ទៅអាសយដ្ឋានដូចគ្នា៖ ប្រសិនបើ host ដំណើរការ ហើយ container មិនដំណើរការ ពិនិត្យការកំណត់ proxy របស់ daemon និង MTU (daemon.json៖ "mtu": 1400)។',
      ],
    ],
  },
  {
    id: "dns-no-such-host",
    cat: ["dns", "network"],
    re: /no such host|Name or service not known|EAI_AGAIN|ENOTFOUND|Temporary failure in name resolution|Could not resolve host|server misbehaving|bad address/i,
    sev: "error",
    c: [
      "The name cannot be resolved: a typo, the container is not on the same user-defined network (the default bridge has no name resolution), the other service has not started, or the DNS server is unreachable.",
      "មិនអាចដោះស្រាយឈ្មោះ៖ សរសេរខុស container មិននៅលើ network ដែលកំណត់ដោយអ្នកប្រើតែមួយ (bridge លំនាំដើមគ្មានការដោះស្រាយឈ្មោះ) service ផ្សេងមិនទាន់ចាប់ផ្តើម ឬ server DNS មិនអាចទៅដល់។",
    ],
    f: [
      [
        "Check the name with docker exec NAME getent hosts TARGET and that both containers share a network (docker network inspect).",
        "ពិនិត្យឈ្មោះដោយ docker exec NAME getent hosts TARGET និងថា container ទាំងពីរចែករំលែក network (docker network inspect)។",
      ],
      [
        'For internet names set DNS explicitly if the host\'s resolver is local: daemon.json {"dns": ["10.0.0.2"]} or dns: in Compose.',
        'សម្រាប់ឈ្មោះអ៊ីនធឺណិត កំណត់ DNS ឱ្យច្បាស់ ប្រសិនបើ resolver របស់ host ជាក្នុងម៉ាស៊ីន៖ daemon.json {"dns": ["10.0.0.2"]} ឬ dns: ក្នុង Compose។',
      ],
    ],
    cmd: ["docker exec NAME getent hosts TARGET", "docker network inspect NETWORK"],
  },
  {
    id: "dns-lookup-server",
    cat: ["dns"],
    re: /lookup [\w.-]+ on (127\.0\.0\.11|127\.0\.0\.53|\d+\.\d+\.\d+\.\d+):53/i,
    sev: "warning",
    c: [
      "The message names the DNS server that failed. 127.0.0.11 is Docker's embedded DNS (user-defined networks); 127.0.0.53 is systemd-resolved on the host, which containers cannot reach.",
      "សារនោះដាក់ឈ្មោះ server DNS ដែលបរាជ័យ។ 127.0.0.11 គឺ DNS ដែលភ្ជាប់ជាមួយរបស់ Docker (network ដែលកំណត់ដោយអ្នកប្រើ)៖ 127.0.0.53 គឺ systemd-resolved លើ host ដែល container មិនអាចទៅដល់។",
    ],
    f: [
      [
        "On hosts that use systemd-resolved, Docker normally forwards to the real upstream servers; if it does not, set dns in daemon.json to your resolver.",
        "លើ host ដែលប្រើ systemd-resolved, Docker ជាធម្មតាបញ្ជូនបន្តទៅ server upstream ពិត៖ ប្រសិនបើមិនធ្វើ កំណត់ dns ក្នុង daemon.json ទៅ resolver របស់អ្នក។",
      ],
    ],
  },
];
