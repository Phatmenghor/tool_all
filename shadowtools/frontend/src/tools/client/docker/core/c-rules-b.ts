/* Known Docker error patterns, part 2: health, ports, volumes, registries, TLS, proxy, architecture, disk, cache, variables, SELinux, dependencies, restarts. */
import type { Rule } from "./c-rules";

export const RULES_B: readonly Rule[] = [
  {
    id: "health-unhealthy",
    cat: ["health", "dependency"],
    re: /\(unhealthy\)|"Status"\s*:\s*"unhealthy"|Status:\s*unhealthy|dependency failed to start: container [\w.-]+ is unhealthy|health check failed/i,
    sev: "error",
    c: [
      "The health check command failed more times than its retries allow, so Docker marks the container unhealthy.",
      "ពាក្យបញ្ជា health check បរាជ័យច្រើនជាង retries ដែលអនុញ្ញាត ដូច្នេះ Docker សម្គាល់ container ថា unhealthy។",
    ],
    f: [
      [
        "Read the last probe output: docker inspect --format '{{json .State.Health}}' NAME. Run the same command by hand: docker exec NAME <test command>.",
        "អានលទ្ធផលនៃ probe ចុងក្រោយ៖ docker inspect --format '{{json .State.Health}}' NAME។ ដំណើរការពាក្យបញ្ជាដូចគ្នាដោយដៃ៖ docker exec NAME <ពាក្យបញ្ជាសាកល្បង>។",
      ],
      [
        "Check that the endpoint exists, the port is the container port, and start_period covers the application's start time.",
        "ពិនិត្យថា endpoint មាន ច្រកជាច្រក container និង start_period គ្របដណ្តប់ពេលចាប់ផ្តើមរបស់កម្មវិធី។",
      ],
    ],
    cmd: ["docker inspect --format '{{json .State.Health}}' NAME"],
  },
  {
    id: "health-tool-missing",
    cat: ["health"],
    re: /(curl|wget|nc|pg_isready|redis-cli): (not found|executable file not found)|"(curl|wget)": executable file not found/i,
    sev: "error",
    c: [
      "The health check uses a tool that is not installed in the image (slim, Alpine and distroless images often lack curl).",
      "health check ប្រើឧបករណ៍ដែលមិនបានដំឡើងក្នុង image (image slim, Alpine និង distroless ជាញឹកញាប់ខ្វះ curl)។",
    ],
    f: [
      [
        "Use a tool the image has (wget -qO- on Alpine/BusyBox), install curl in the image, or build a tiny health binary into the app. Do not rely on a tool you have not checked.",
        "ប្រើឧបករណ៍ដែល image មាន (wget -qO- លើ Alpine/BusyBox) ដំឡើង curl ក្នុង image ឬបង្កើត binary សុខភាពតូចក្នុងកម្មវិធី។ កុំពឹងលើឧបករណ៍ដែលអ្នកមិនទាន់ពិនិត្យ។",
      ],
    ],
  },
  {
    id: "health-starting",
    cat: ["health"],
    re: /\(health: starting\)|Status"\s*:\s*"starting"/i,
    sev: "warning",
    c: [
      "The container is still inside its start period or has not yet passed its first check; dependants wait for it.",
      "container នៅក្នុងរយៈពេលចាប់ផ្តើម ឬមិនទាន់ជាប់ការត្រួតពិនិត្យដំបូង៖ អ្នកពឹងផ្អែករង់ចាំវា។",
    ],
    f: [
      [
        "If it stays 'starting' too long, lower interval or raise start_period and check the application's start time in the logs.",
        "ប្រសិនបើវានៅ 'starting' យូរពេក បន្ថយ interval ឬបង្កើន start_period ហើយពិនិត្យពេលចាប់ផ្តើមរបស់កម្មវិធីក្នុង log។",
      ],
    ],
  },
  {
    id: "port-allocated",
    cat: ["port"],
    re: /port is already allocated|Bind for [\d.:\[\]a-f]+:\d+ failed|address already in use|bind: address already in use|EADDRINUSE/i,
    sev: "error",
    c: [
      "The host port is already used by another container or a process on the host (or, inside a container, two processes use one port).",
      "ច្រករបស់ host ត្រូវបាន container ផ្សេង ឬដំណើរការលើ host ប្រើរួចហើយ (ឬក្នុង container ដំណើរការពីរប្រើច្រកតែមួយ)។",
    ],
    f: [
      [
        "Find the user: docker ps --filter publish=PORT, and ss -ltnp | grep :PORT (Linux), lsof -i :PORT (macOS), netstat -ano | findstr :PORT (Windows).",
        "រកអ្នកប្រើ៖ docker ps --filter publish=PORT និង ss -ltnp | grep :PORT (Linux), lsof -i :PORT (macOS), netstat -ano | findstr :PORT (Windows)។",
      ],
      [
        "Publish a different host port (-p 8081:80) or stop the process you can name. The container port can stay the same.",
        "publish ច្រក host ផ្សេង (-p 8081:80) ឬបញ្ឈប់ដំណើរការដែលអ្នកដាក់ឈ្មោះបាន។ ច្រក container អាចនៅដដែល។",
      ],
    ],
    cmd: ["docker ps --format '{{.Names}}\\t{{.Ports}}'"],
  },
  {
    id: "port-windows-excluded",
    cat: ["port"],
    re: /ports are not available.*(forbidden by its access permissions|exposing port TCP)|An attempt was made to access a socket in a way forbidden/i,
    sev: "error",
    c: [
      "On Windows the port is inside a range reserved by Hyper-V, WSL or the system (excluded port range), even though nothing listens on it.",
      "លើ Windows ច្រកនៅក្នុងជួរដែលបម្រុងទុកដោយ Hyper-V, WSL ឬប្រព័ន្ធ (excluded port range) ទោះបីគ្មានអ្វីស្តាប់លើវា។",
    ],
    f: [
      [
        "List the ranges: netsh interface ipv4 show excludedportrange protocol=tcp, then publish a port outside every range.",
        "រាយជួរ៖ netsh interface ipv4 show excludedportrange protocol=tcp បន្ទាប់មក publish ច្រកក្រៅគ្រប់ជួរ។",
      ],
    ],
    cmd: ["netsh interface ipv4 show excludedportrange protocol=tcp"],
  },
  {
    id: "port-invalid",
    cat: ["port", "compose"],
    re: /invalid (containerPort|hostPort|port specification|published port)|invalid ip address|Invalid port/i,
    sev: "error",
    c: [
      "A port mapping is malformed: wrong order, a missing number, a range that does not match, or an unquoted value that YAML read as a number.",
      "ការផ្គូផ្គងច្រកមិនត្រឹមត្រូវ៖ លំដាប់ខុស ខ្វះលេខ ជួរមិនត្រូវគ្នា ឬតម្លៃដែលគ្មានសញ្ញាអញ្ញប្រកាសដែល YAML អានជាលេខ។",
    ],
    f: [
      [
        'Use the form [HOST_IP:]HOST_PORT:CONTAINER_PORT[/tcp|udp] and quote it in YAML: "127.0.0.1:8080:80". Ports below 60 written as XX:YY can be read as base-60 numbers by YAML 1.1 parsers, so always quote them.',
        'ប្រើទម្រង់ [HOST_IP:]HOST_PORT:CONTAINER_PORT[/tcp|udp] ហើយដាក់សញ្ញាអញ្ញប្រកាសក្នុង YAML៖ "127.0.0.1:8080:80"។ ច្រកក្រោម 60 ដែលសរសេរជា XX:YY អាចត្រូវបានអានជាលេខមូលដ្ឋាន 60 ដោយ parser YAML 1.1 ដូច្នេះដាក់សញ្ញាអញ្ញប្រកាសជានិច្ច។',
      ],
    ],
  },
  {
    id: "volume-bind-missing",
    cat: ["volume"],
    re: /bind source path does not exist|invalid mount config for type "bind"|no such file or directory.*mount|mkdir .*: (file exists|read-only file system)/i,
    sev: "error",
    c: [
      "The bind-mount source path does not exist on the host (--mount does not create it), is spelled differently, or the drive is not shared with Docker Desktop.",
      "ផ្លូវប្រភព bind-mount មិនមានលើ host (--mount មិនបង្កើតវាទេ) សរសេរខុស ឬដ្រាយមិនត្រូវបានចែករំលែកជាមួយ Docker Desktop។",
    ],
    f: [
      [
        "Create the directory first, use an absolute path or ${PWD} (PowerShell: ${PWD}; cmd: %cd%), and on Docker Desktop allow the path in Settings, Resources, File sharing.",
        "បង្កើតថតជាមុន ប្រើផ្លូវ absolute ឬ ${PWD} (PowerShell៖ ${PWD}; cmd៖ %cd%) ហើយលើ Docker Desktop អនុញ្ញាតផ្លូវក្នុង Settings, Resources, File sharing។",
      ],
    ],
  },
  {
    id: "volume-file-dir",
    cat: ["volume"],
    re: /not a directory.*(mount|trying to mount)|Are you trying to mount a directory onto a file/i,
    sev: "error",
    c: [
      "A directory is mounted onto a file or the other way round. This happens when a host file does not exist and Docker created a directory with that name.",
      "ថតត្រូវបាន mount លើឯកសារ ឬផ្ទុយមកវិញ។ វាកើតឡើងពេលឯកសារ host មិនមាន ហើយ Docker បង្កើតថតដែលមានឈ្មោះនោះ។",
    ],
    f: [
      [
        "Stop the container, remove the wrongly created directory on the host (check with ls -ld first), create the real file, and start again.",
        "បញ្ឈប់ container លុបថតដែលបង្កើតខុសលើ host (ពិនិត្យជាមួយ ls -ld ជាមុន) បង្កើតឯកសារពិត ហើយចាប់ផ្តើមម្តងទៀត។",
      ],
    ],
  },
  {
    id: "volume-in-use",
    cat: ["volume"],
    re: /volume is in use|volume .* is being used by|remove .*: volume is in use/i,
    sev: "error",
    c: [
      "A container (even a stopped one) still references the volume, so it cannot be removed.",
      "container (ទោះឈប់) នៅតែយោងទៅ volume ដូច្នេះមិនអាចលុបវា។",
    ],
    f: [
      [
        "Find the containers: docker ps -a --filter volume=NAME. Remove the volume only after you have backed it up and removed those containers.",
        "រក container៖ docker ps -a --filter volume=NAME។ លុប volume តែក្រោយបម្រុងទុក និងលុប container ទាំងនោះ។",
      ],
    ],
    cmd: ["docker ps -a --filter volume=NAME"],
  },
  {
    id: "volume-no-such",
    cat: ["volume"],
    re: /No such volume|volume .* not found/i,
    sev: "error",
    c: [
      "The volume does not exist under that name (Compose prefixes names with the project name).",
      "volume មិនមានក្រោមឈ្មោះនោះទេ (Compose បន្ថែមបុព្វបទឈ្មោះគម្រោងលើឈ្មោះ)។",
    ],
    f: [
      [
        "List volumes with docker volume ls and use the full name (project_volume), or declare it as external: true after creating it.",
        "រាយ volume ដោយ docker volume ls ហើយប្រើឈ្មោះពេញ (project_volume) ឬប្រកាសជា external: true បន្ទាប់ពីបង្កើត។",
      ],
    ],
  },
  {
    id: "pull-denied",
    cat: ["pull", "auth"],
    re: /pull access denied|repository does not exist or may require ['"]?docker login|denied: requested access to the resource is denied|denied: .*not authorized/i,
    sev: "error",
    c: [
      "The registry says the repository does not exist or you may not read it: a typo in the name, a private image without login, or a wrong registry host.",
      "registry និយាយថា repository មិនមាន ឬអ្នកមិនអាចអានវា៖ ឈ្មោះសរសេរខុស image ឯកជនដោយគ្មានការចូល ឬ host registry ខុស។",
    ],
    f: [
      [
        "Check the exact name and tag (docker search is not authoritative; open the registry page). For private images: docker login REGISTRY (use --password-stdin).",
        "ពិនិត្យឈ្មោះ និង tag ឱ្យច្បាស់ (docker search មិនមែនជាអាជ្ញាធរ៖ បើកទំព័រ registry)។ សម្រាប់ image ឯកជន៖ docker login REGISTRY (ប្រើ --password-stdin)។",
      ],
    ],
  },
  {
    id: "pull-manifest",
    cat: ["pull", "arch"],
    re: /manifest (for [\w./:-]+ )?not found|manifest unknown|no matching manifest for linux\/\w+|not found: manifest unknown/i,
    sev: "error",
    c: ["The tag does not exist, or the image has no build for your platform.", "tag មិនមាន ឬ image គ្មាន build សម្រាប់ platform របស់អ្នក។"],
    f: [
      [
        "Check the tag spelling and that it was published. For platform problems: docker buildx imagetools inspect IMAGE:TAG lists the platforms; pull with --platform linux/amd64 if only that exists.",
        "ពិនិត្យអក្ខរាវិរុទ្ធ tag និងថាវាត្រូវបានចេញផ្សាយ។ សម្រាប់បញ្ហា platform៖ docker buildx imagetools inspect IMAGE:TAG រាយ platform៖ ទាញជាមួយ --platform linux/amd64 ប្រសិនបើមានតែនោះ។",
      ],
    ],
    cmd: ["docker buildx imagetools inspect IMAGE:TAG"],
  },
  {
    id: "pull-rate-limit",
    cat: ["pull"],
    re: /toomanyrequests|reached your (unauthenticated )?pull rate limit|pull rate limit|429 Too Many Requests/i,
    sev: "error",
    c: [
      "The registry throttles anonymous or shared-IP pulls (Docker Hub applies pull limits).",
      "registry កំណត់អត្រាការទាញអនាមិក ឬ IP ចែករំលែក (Docker Hub អនុវត្តដែនកំណត់ការទាញ)។",
    ],
    f: [
      [
        "Log in (docker login with an access token via --password-stdin), use a registry mirror or your own registry cache, and avoid pulling in every CI job without caching.",
        "ចូលប្រព័ន្ធ (docker login ជាមួយ access token តាម --password-stdin) ប្រើ registry mirror ឬ cache registry ផ្ទាល់ខ្លួន ហើយចៀសវាងការទាញក្នុងគ្រប់ job CI ដោយគ្មាន cache។",
      ],
    ],
  },
  {
    id: "pull-network",
    cat: ["pull", "network"],
    re: /unexpected EOF|connection reset by peer|net\/http: request canceled|failed to do request|read: connection timed out/i,
    sev: "error",
    c: [
      "The download broke off: an unstable connection, a proxy or middlebox that closes long transfers, or a registry outage.",
      "ការទាញយកដាច់៖ ការតភ្ជាប់មិនស្ថិតស្ថេរ proxy ឬ middlebox ដែលបិទការផ្ទេរវែង ឬ registry ដាច់។",
    ],
    f: [
      [
        "Retry; if it repeats, test from the host with curl -I https://registry-1.docker.io/v2/, check the proxy settings and lower --max-concurrent-downloads in daemon.json.",
        "ព្យាយាមម្តងទៀត៖ ប្រសិនបើកើតឡើងម្តងទៀត សាកល្បងពី host ជាមួយ curl -I https://registry-1.docker.io/v2/ ពិនិត្យការកំណត់ proxy ហើយបន្ថយ max-concurrent-downloads ក្នុង daemon.json។",
      ],
    ],
  },
  {
    id: "pull-invalid-ref",
    cat: ["pull", "build"],
    re: /invalid reference format|repository name must be lowercase|invalid tag format/i,
    sev: "error",
    c: [
      "The image name is not valid: uppercase letters in the repository, spaces, an empty variable (:tag with no name) or a stray character.",
      "ឈ្មោះ image មិនត្រឹមត្រូវ៖ អក្សរធំក្នុង repository ចន្លោះ អថេរទទេ (:tag ដោយគ្មានឈ្មោះ) ឬតួអក្សរចៃដន្យ។",
    ],
    f: [
      [
        'Use lowercase letters, digits and . _ - in the repository path; tags may use upper case. Print the value if it comes from a variable: echo "$IMAGE".',
        'ប្រើអក្សរតូច ខ្ទង់ និង . _ - ក្នុងផ្លូវ repository៖ tag អាចប្រើអក្សរធំ។ បោះពុម្ពតម្លៃប្រសិនបើវាមកពីអថេរ៖ echo "$IMAGE"។',
      ],
    ],
  },
  {
    id: "push-denied",
    cat: ["push", "auth"],
    re: /denied: requested access to the resource is denied|insufficient_scope|denied: permission_denied|no basic auth credentials|denied: .*write/i,
    sev: "error",
    c: [
      "You are not logged in to that registry, the token lacks write (push) scope, or the image name does not start with a namespace you own.",
      "អ្នកមិនបានចូល registry នោះ token ខ្វះសិទ្ធិសរសេរ (push) ឬឈ្មោះ image មិនចាប់ផ្តើមដោយ namespace ដែលអ្នកជាម្ចាស់។",
    ],
    f: [
      [
        "Log in to the exact registry host, tag the image with your namespace (docker tag SRC REGISTRY/NAMESPACE/NAME:TAG) and use a token with write scope.",
        "ចូលទៅ host registry ពិតប្រាកដ tag image ជាមួយ namespace របស់អ្នក (docker tag SRC REGISTRY/NAMESPACE/NAME:TAG) ហើយប្រើ token ដែលមានសិទ្ធិសរសេរ។",
      ],
    ],
  },
  {
    id: "push-too-large",
    cat: ["push", "network"],
    re: /413 Request Entity Too Large|blob upload unknown|unexpected status.*(413|502|504)|received unexpected HTTP status: 5\d\d/i,
    sev: "error",
    c: [
      "A reverse proxy or the registry rejected a large layer upload (body size limit or timeout) or it is unavailable.",
      "reverse proxy ឬ registry បដិសេធការផ្ទុកឡើង layer ធំ (ដែនកំណត់ទំហំ body ឬ timeout) ឬមិនអាចប្រើបាន។",
    ],
    f: [
      [
        "Raise the proxy's limits in front of the registry (nginx: client_max_body_size, proxy_read_timeout) or push through a path without the limit.",
        "បង្កើនដែនកំណត់ proxy នៅពីមុខ registry (nginx៖ client_max_body_size, proxy_read_timeout) ឬ push តាមផ្លូវដែលគ្មានដែនកំណត់។",
      ],
    ],
  },
  {
    id: "push-no-tag",
    cat: ["push"],
    re: /An image does not exist locally with the tag|tag does not exist|does not exist locally/i,
    sev: "error",
    c: [
      "The name you are pushing is not a local image: the build used another tag or the tag step was skipped.",
      "ឈ្មោះដែលអ្នក push មិនមែនជា image ក្នុងម៉ាស៊ីនទេ៖ build ប្រើ tag ផ្សេង ឬជំហាន tag ត្រូវបានរំលង។",
    ],
    f: [
      [
        "List local images (docker image ls), then docker tag the correct one to the registry name before docker push.",
        "រាយ image ក្នុងម៉ាស៊ីន (docker image ls) បន្ទាប់មក docker tag មួយត្រឹមត្រូវទៅឈ្មោះ registry មុន docker push។",
      ],
    ],
  },
  {
    id: "push-immutable",
    cat: ["push"],
    re: /tag invalid:.*(already exists|immutable)|TAG_INVALID|immutable tag/i,
    sev: "error",
    c: ["The repository forbids overwriting an existing tag (immutable tags).", "repository ហាមការសរសេរជាន់ tag ដែលមាន (immutable tags)។"],
    f: [
      [
        "Push a new unique tag (a version or the commit SHA) instead of re-using one.",
        "push tag ថ្មីតែមួយគត់ (កំណែ ឬ commit SHA) ជំនួសការប្រើឡើងវិញ។",
      ],
    ],
  },
  {
    id: "auth-unauthorized",
    cat: ["auth"],
    re: /unauthorized: (incorrect username or password|authentication required)|401 Unauthorized|Error response from daemon: Get .*: unauthorized|authentication required/i,
    sev: "error",
    c: [
      "The registry did not accept the credentials: wrong or expired token, a password used where a token is required (2FA accounts), or a login for a different registry.",
      "registry មិនទទួលយកព័ត៌មានសម្ងាត់៖ token ខុស ឬផុតកំណត់ ពាក្យសម្ងាត់ប្រើកន្លែងដែលត្រូវការ token (គណនី 2FA) ឬការចូលសម្រាប់ registry ផ្សេង។",
    ],
    f: [
      [
        'Create a fresh access token, then: echo "$TOKEN" | docker login REGISTRY -u USER --password-stdin. Never put the password on the command line.',
        'បង្កើត access token ថ្មី បន្ទាប់មក៖ echo "$TOKEN" | docker login REGISTRY -u USER --password-stdin។ កុំដាក់ពាក្យសម្ងាត់លើបន្ទាត់ពាក្យបញ្ជា។',
      ],
      [
        "Check which credentials are stored: docker-credential helper or ~/.docker/config.json (look at the registry keys only, never share the file).",
        "ពិនិត្យព័ត៌មានសម្ងាត់ដែលបានរក្សាទុក៖ docker-credential helper ឬ ~/.docker/config.json (មើលតែគន្លឹះ registry កុំចែករំលែកឯកសារ)។",
      ],
    ],
  },
  {
    id: "auth-credential-helper",
    cat: ["auth"],
    re: /error getting credentials|docker-credential-[\w-]+.*(not found|executable file not found)|Error saving credentials|exec: "docker-credential|User interaction is not allowed|keychain/i,
    sev: "error",
    c: [
      "The credential helper named in ~/.docker/config.json (credsStore) is missing, not on PATH, or cannot reach the keychain (common over SSH and in CI).",
      "credential helper ដែលដាក់ឈ្មោះក្នុង ~/.docker/config.json (credsStore) បាត់ មិនស្ថិតលើ PATH ឬមិនអាចទៅដល់ keychain (ទូទៅតាម SSH និងក្នុង CI)។",
    ],
    f: [
      [
        "Install the helper (docker-credential-pass, -secretservice, -osxkeychain, -wincred) or remove the credsStore line for that environment and use a protected, short-lived token. Plain config.json stores base64, not encryption.",
        "ដំឡើង helper (docker-credential-pass, -secretservice, -osxkeychain, -wincred) ឬដកបន្ទាត់ credsStore សម្រាប់បរិស្ថាននោះ ហើយប្រើ token រយៈពេលខ្លីដែលការពារ។ config.json ធម្មតារក្សា base64 មិនមែនការអ៊ិនគ្រីបទេ។",
      ],
    ],
  },
  {
    id: "auth-expired",
    cat: ["auth"],
    re: /token (has )?expired|ExpiredToken|expired token|authorization token has expired/i,
    sev: "error",
    c: [
      "The registry token expired. Cloud registry logins (for example ECR) last hours.",
      "token របស់ registry ផុតកំណត់។ ការចូល cloud registry (ឧទាហរណ៍ ECR) មានរយៈពេលជាម៉ោង។",
    ],
    f: [
      [
        "Log in again before each push or pull in the job (the cloud CLI prints a fresh password for --password-stdin).",
        "ចូលម្តងទៀតមុន push ឬ pull នីមួយៗក្នុង job (cloud CLI បោះពុម្ពពាក្យសម្ងាត់ថ្មីសម្រាប់ --password-stdin)។",
      ],
    ],
  },
  {
    id: "tls-unknown-authority",
    cat: ["tls", "proxy", "pull"],
    re: /x509: certificate signed by unknown authority|certificate verify failed|SSL certificate problem: (unable to get local issuer|self.signed)/i,
    sev: "error",
    c: [
      "The registry or site uses a certificate from a CA this host does not trust: a private CA, or a corporate proxy that re-signs HTTPS traffic.",
      "registry ឬគេហទំព័រប្រើវិញ្ញាបនបត្រពី CA ដែល host នេះមិនទុកចិត្ត៖ CA ឯកជន ឬ proxy ក្រុមហ៊ុនដែលចុះហត្ថលេខាឡើងវិញលើ traffic HTTPS។",
    ],
    f: [
      [
        "Install the CA certificate: system trust store and /etc/docker/certs.d/REGISTRY/ca.crt (see the Corporate CA Certificate Setup tool). Do not use insecure-registries or curl -k.",
        "ដំឡើងវិញ្ញាបនបត្រ CA៖ trust store ប្រព័ន្ធ និង /etc/docker/certs.d/REGISTRY/ca.crt (មើលឧបករណ៍ Corporate CA Certificate Setup)។ កុំប្រើ insecure-registries ឬ curl -k។",
      ],
    ],
  },
  {
    id: "tls-expired",
    cat: ["tls"],
    re: /x509: certificate has expired|certificate is not yet valid|certificate has expired or is not yet valid/i,
    sev: "error",
    c: [
      "The certificate is outside its validity dates, or this machine's clock is wrong (common in VMs after sleep).",
      "វិញ្ញាបនបត្រនៅក្រៅកាលបរិច្ឆេទមានសុពលភាព ឬនាឡិការបស់ម៉ាស៊ីននេះខុស (ទូទៅក្នុង VM ក្រោយដេក)។",
    ],
    f: [
      [
        "Compare date -u with a trusted time source, then renew the certificate on the server if it really expired.",
        "ប្រៀបធៀប date -u ជាមួយប្រភពពេលវេលាដែលទុកចិត្ត បន្ទាប់មកបន្តវិញ្ញាបនបត្រលើ server ប្រសិនបើវាផុតកំណត់ពិត។",
      ],
    ],
    cmd: ["date -u"],
  },
  {
    id: "tls-hostname",
    cat: ["tls"],
    re: /x509: certificate is valid for .*, not |doesn't contain any IP SANs|x509: cannot validate certificate for [\d.]+ because it doesn't contain any IP SANs/i,
    sev: "error",
    c: [
      "The certificate does not list the host name or IP address you connect to (subject alternative names).",
      "វិញ្ញាបនបត្រមិនរាយឈ្មោះ host ឬអាសយដ្ឋាន IP ដែលអ្នកភ្ជាប់ (subject alternative names)។",
    ],
    f: [
      [
        "Connect with a name that is in the certificate (use DNS, not a raw IP), or reissue the certificate with the right SAN entries.",
        "ភ្ជាប់ជាមួយឈ្មោះដែលមានក្នុងវិញ្ញាបនបត្រ (ប្រើ DNS មិនមែន IP ឆៅ) ឬចេញវិញ្ញាបនបត្រឡើងវិញជាមួយធាតុ SAN ត្រឹមត្រូវ។",
      ],
    ],
  },
  {
    id: "tls-http-https",
    cat: ["tls", "pull"],
    re: /server gave HTTP response to HTTPS client|http: server gave HTTP response|tls: first record does not look like a TLS handshake|http response to https client/i,
    sev: "error",
    c: [
      "The client speaks HTTPS but the server answers plain HTTP (or the reverse): a registry without TLS, or a wrong port.",
      "client និយាយ HTTPS ប៉ុន្តែ server ឆ្លើយ HTTP ធម្មតា (ឬផ្ទុយ)៖ registry គ្មាន TLS ឬច្រកខុស។",
    ],
    f: [
      [
        "Prefer enabling TLS on the registry. Only for a private registry on a trusted network, add it to insecure-registries in daemon.json knowingly: it disables TLS verification for that host.",
        "ពេញចិត្តបើក TLS លើ registry។ សម្រាប់តែ registry ឯកជនលើបណ្តាញដែលទុកចិត្ត បន្ថែមវាទៅ insecure-registries ក្នុង daemon.json ដោយដឹងខ្លួន៖ វាបិទការផ្ទៀងផ្ទាត់ TLS សម្រាប់ host នោះ។",
      ],
    ],
  },
  {
    id: "proxy-connect",
    cat: ["proxy", "network"],
    re: /proxyconnect tcp|Proxy Authentication Required|\b407\b.*[Pp]roxy|proxy.*(refused|unreachable)/i,
    sev: "error",
    c: [
      "The daemon or the build goes through a proxy that is unreachable, demands authentication (407), or blocks the destination.",
      "daemon ឬ build ឆ្លងតាម proxy ដែលមិនអាចទៅដល់ ទាមទារការផ្ទៀងផ្ទាត់ (407) ឬរារាំងគោលដៅ។",
    ],
    f: [
      [
        "Check the proxy settings the daemon sees (systemctl show --property=Environment docker) and the NO_PROXY list. Keep credentials out of the unit file: ask for an allow-list entry or a token-based proxy.",
        "ពិនិត្យការកំណត់ proxy ដែល daemon ឃើញ (systemctl show --property=Environment docker) និងបញ្ជី NO_PROXY។ រក្សាព័ត៌មានសម្ងាត់ឱ្យនៅក្រៅឯកសារ unit៖ សុំធាតុ allow-list ឬ proxy ផ្អែកលើ token។",
      ],
    ],
    cmd: ["systemctl show --property=Environment docker"],
  },
  {
    id: "arch-exec-format",
    cat: ["arch", "startup"],
    re: /exec format error|exec user process caused|standard_init_linux.*exec format|no matching manifest for linux\/(amd64|arm64)/i,
    sev: "error",
    c: [
      "The binary is for another CPU architecture (for example an amd64 image on an arm64 host without emulation), or a script has no #! line.",
      "binary សម្រាប់ architecture CPU ផ្សេង (ឧទាហរណ៍ image amd64 លើ host arm64 ដោយគ្មាន emulation) ឬស្គ្រីបគ្មានបន្ទាត់ #!។",
    ],
    f: [
      [
        "Compare docker image inspect --format '{{.Architecture}}' IMAGE with uname -m. Build or pull the right platform (--platform linux/arm64) or a multi-platform image.",
        "ប្រៀបធៀប docker image inspect --format '{{.Architecture}}' IMAGE ជាមួយ uname -m។ Build ឬទាញ platform ត្រឹមត្រូវ (--platform linux/arm64) ឬ image ច្រើន platform។",
      ],
    ],
    cmd: ["uname -m", "docker image inspect --format '{{.Os}}/{{.Architecture}}' IMAGE"],
  },
  {
    id: "arch-platform-warning",
    cat: ["arch"],
    re: /requested image's platform \(linux\/\w+\) does not match the detected host platform/i,
    sev: "warning",
    c: [
      "The image was pulled for another architecture and runs under emulation (QEMU or Rosetta): slower and sometimes unstable.",
      "image ត្រូវបានទាញសម្រាប់ architecture ផ្សេង ហើយដំណើរការក្រោម emulation (QEMU ឬ Rosetta)៖ យឺតជាង និងពេលខ្លះមិនស្ថិតស្ថេរ។",
    ],
    f: [
      [
        "Use a native image if one exists (docker buildx imagetools inspect IMAGE), or keep --platform when you really need amd64 behaviour.",
        "ប្រើ image ដើមប្រសិនបើមាន (docker buildx imagetools inspect IMAGE) ឬរក្សា --platform ពេលអ្នកត្រូវការអាកប្បកិរិយា amd64 ពិតប្រាកដ។",
      ],
    ],
  },
  {
    id: "arch-emulation",
    cat: ["arch"],
    re: /qemu: uncaught target signal|rosetta error|Illegal instruction|qemu-\w+: Could not open ['"]?\/lib/i,
    sev: "error",
    c: [
      "The program crashed under CPU emulation: it uses an instruction (such as AVX) or a system call that the emulator lacks.",
      "កម្មវិធីគាំងក្រោម CPU emulation៖ វាប្រើសេចក្តីណែនាំ (ដូចជា AVX) ឬ system call ដែល emulator ខ្វះ។",
    ],
    f: [
      [
        "Use a native build for your CPU. On Apple silicon enable Rosetta for amd64 in Docker Desktop settings, or build a multi-platform image.",
        "ប្រើ build ដើមសម្រាប់ CPU របស់អ្នក។ លើ Apple silicon បើក Rosetta សម្រាប់ amd64 ក្នុងការកំណត់ Docker Desktop ឬ build image ច្រើន platform។",
      ],
    ],
  },
  {
    id: "disk-full",
    cat: ["disk", "build", "pull"],
    re: /no space left on device|ENOSPC|disk quota exceeded|Docker\.raw.*full|disk image is full/i,
    sev: "error",
    c: [
      "The disk (or the Docker data directory, or the Docker Desktop disk image) is full, or the inodes are used up.",
      "ថាស (ឬថតទិន្នន័យ Docker ឬ disk image របស់ Docker Desktop) ពេញ ឬ inode អស់។",
    ],
    f: [
      [
        "Look before you delete: docker system df -v shows what uses space; df -h and df -i show the host disk and inodes.",
        "មើលមុនលុប៖ docker system df -v បង្ហាញអ្វីដែលប្រើទំហំ៖ df -h និង df -i បង្ហាញថាស host និង inode។",
      ],
      [
        "Remove what you can name (docker image rm, docker builder prune after reading what it lists). docker system prune -a --volumes also deletes unused volumes (data): do not run it blindly.",
        "លុបអ្វីដែលអ្នកដាក់ឈ្មោះបាន (docker image rm, docker builder prune ក្រោយអានអ្វីដែលវារាយ)។ docker system prune -a --volumes ក៏លុប volume ដែលមិនប្រើ (ទិន្នន័យ)៖ កុំដំណើរការដោយងងឹតងងុល។",
      ],
    ],
    cmd: ["docker system df -v", "df -h /var/lib/docker", "df -i /var/lib/docker"],
  },
  {
    id: "cache-driver",
    cat: ["cache", "build"],
    re: /Cache export is not supported for the docker driver|cache.*not supported.*docker driver|--cache-to.*(docker driver|not supported)/i,
    sev: "error",
    c: [
      "The default 'docker' buildx driver cannot export a cache (--cache-to).",
      "driver buildx 'docker' លំនាំដើមមិនអាចនាំចេញ cache (--cache-to)។",
    ],
    f: [
      [
        "Create a builder with the docker-container driver: docker buildx create --name ci --driver docker-container --use.",
        "បង្កើត builder ជាមួយ driver docker-container៖ docker buildx create --name ci --driver docker-container --use។",
      ],
    ],
  },
  {
    id: "cache-corrupt",
    cat: ["cache", "build"],
    re: /layer does not exist|failed to get digest sha256|content digest sha256:[0-9a-f]+: not found|failed to read expected number of bytes|blob .* not found|importing cache manifest from .* failed/i,
    sev: "error",
    c: [
      "The build cache or a layer is damaged or missing: an interrupted pull, a pruned cache referenced by a remote cache manifest, or a full disk.",
      "build cache ឬ layer ខូច ឬបាត់៖ ការទាញដែលត្រូវបានរំខាន cache ដែលត្រូវបាន prune ដែល manifest cache ពីចម្ងាយយោង ឬថាសពេញ។",
    ],
    f: [
      [
        "Check free space first. Then rebuild without the cache once (--no-cache), or remove that builder's cache after reading docker buildx du: docker builder prune is limited to cache, not images or volumes.",
        "ពិនិត្យទំហំទំនេរជាមុន។ បន្ទាប់មក rebuild ដោយគ្មាន cache ម្តង (--no-cache) ឬលុប cache របស់ builder នោះក្រោយអាន docker buildx du៖ docker builder prune មានកំណត់ត្រឹម cache មិនមែន image ឬ volume ទេ។",
      ],
    ],
    cmd: ["docker buildx du", "docker system df"],
  },
  {
    id: "env-missing-var",
    cat: ["env", "compose"],
    re: /variable is not set\. Defaulting to a blank string|required variable [\w]+ is missing a value|environment variable [\w]+ (is )?(required|not set|undefined|missing)|KeyError: ['"]?[A-Z][A-Z0-9_]+|is not defined/i,
    sev: "warning",
    c: [
      "A variable the Compose file or the program expects is not set, so it is empty or the program fails.",
      "អថេរដែលឯកសារ Compose ឬកម្មវិធីរំពឹងទុកមិនត្រូវបានកំណត់ ដូច្នេះវាទទេ ឬកម្មវិធីបរាជ័យ។",
    ],
    f: [
      [
        "Define it in the .env file next to compose.yaml (interpolation), under environment: or env_file: (inside the container), or use ${VAR:?message} to fail early with a clear message. docker compose config shows what Compose resolved.",
        "កំណត់វាក្នុងឯកសារ .env ក្បែរ compose.yaml (interpolation) ក្រោម environment: ឬ env_file: (ក្នុង container) ឬប្រើ ${VAR:?message} ដើម្បីបរាជ័យឆាប់ជាមួយសារច្បាស់លាស់។ docker compose config បង្ហាញអ្វីដែល Compose ដោះស្រាយ។",
      ],
    ],
    cmd: ["docker compose config"],
  },
  {
    id: "env-file-invalid",
    cat: ["env", "compose"],
    re: /env file .* not found|couldn't find env file|invalid env file|unexpected character .* in variable name|variable '.*' has white spaces|env_file.*no such file/i,
    sev: "error",
    c: [
      "An env_file is missing or malformed: a wrong path (relative to the Compose file), a space around =, or quotes that are not allowed in that position.",
      "env_file បាត់ ឬខុសទម្រង់៖ ផ្លូវខុស (ធៀបនឹងឯកសារ Compose) ចន្លោះជុំវិញ = ឬសញ្ញាអញ្ញប្រកាសដែលមិនអនុញ្ញាតក្នុងទីតាំងនោះ។",
    ],
    f: [
      [
        "Use KEY=value lines with no spaces around =, one per line, # for comments. Mark an optional file with env_file: - path: .env.local, required: false.",
        "ប្រើបន្ទាត់ KEY=value ដោយគ្មានចន្លោះជុំវិញ = មួយក្នុងមួយបន្ទាត់ # សម្រាប់ចំណារ។ សម្គាល់ឯកសារស្រេចចិត្តដោយ env_file: - path: .env.local, required: false។",
      ],
    ],
  },
  {
    id: "env-interpolation",
    cat: ["env", "compose"],
    re: /invalid interpolation format|Invalid template|invalid .* for "-e, --env" flag|invalid env var|invalid argument .* for "-e/i,
    sev: "error",
    c: [
      "A value contains a $ that Compose tries to expand, or a -e flag is malformed.",
      "តម្លៃមាន $ ដែល Compose ព្យាយាមពង្រីក ឬទង់ -e មិនត្រឹមត្រូវ។",
    ],
    f: [
      [
        "Write $$ for a literal dollar sign in Compose files (for example in passwords: prefer a secret file instead). Use -e NAME=value or -e NAME (to pass the host value).",
        "សរសេរ $$ សម្រាប់សញ្ញាដុល្លារពិតក្នុងឯកសារ Compose (ឧទាហរណ៍ក្នុងពាក្យសម្ងាត់៖ ពេញចិត្តឯកសារ secret ជំនួស)។ ប្រើ -e NAME=value ឬ -e NAME (ដើម្បីបញ្ជូនតម្លៃ host)។",
      ],
    ],
  },
  {
    id: "selinux-denied",
    cat: ["selinux", "permission", "volume"],
    re: /avc:\s+denied|SELinux|container_t|scontext=.*container|AVC/,
    sev: "error",
    c: [
      "SELinux blocks the container from using the host path: the directory has the wrong security label.",
      "SELinux រារាំង container មិនឱ្យប្រើផ្លូវ host៖ ថតមានស្លាកសុវត្ថិភាពខុស។",
    ],
    f: [
      [
        "Add :z (shared) or :Z (private) to the bind mount, or set a persistent context with semanage fcontext + restorecon. Do not disable SELinux.",
        "បន្ថែម :z (ចែករំលែក) ឬ :Z (ឯកជន) ទៅ bind mount ឬកំណត់ context ជាប់លាប់ដោយ semanage fcontext + restorecon។ កុំបិទ SELinux។",
      ],
    ],
    cmd: ["getenforce", "ls -dZ /path", "sudo ausearch -m avc -ts recent"],
  },
  {
    id: "dep-failed",
    cat: ["dependency", "compose"],
    re: /dependency failed to start|didn't complete successfully|service_completed_successfully|exited \(\d+\) .*depend|container [\w.-]+ exited \((?!0)\d+\)/i,
    sev: "error",
    c: [
      "A service that others wait for failed, became unhealthy or exited, so Compose stopped the dependants.",
      "service ដែលអ្នកដទៃរង់ចាំបរាជ័យ ក្លាយជា unhealthy ឬចេញ ដូច្នេះ Compose បញ្ឈប់អ្នកពឹងផ្អែក។",
    ],
    f: [
      [
        "Fix the dependency first: docker compose logs DEPENDENCY, docker compose ps. The message names the failing service.",
        "ជួសជុល dependency ជាមុន៖ docker compose logs DEPENDENCY, docker compose ps។ សារដាក់ឈ្មោះ service ដែលបរាជ័យ។",
      ],
    ],
    cmd: ["docker compose ps -a", "docker compose logs --tail 50"],
  },
  {
    id: "dep-cycle",
    cat: ["dependency", "compose"],
    re: /dependency cycle|circular dependency|cycle detected|Circular import/i,
    sev: "error",
    c: ["Services depend on each other in a circle, so no start order exists.", "service ពឹងផ្អែកលើគ្នាជារង្វង់ ដូច្នេះគ្មានលំដាប់ចាប់ផ្តើម។"],
    f: [
      [
        "Break the loop: remove one depends_on, and let the application retry its connection instead.",
        "បំបែករង្វង់៖ ដក depends_on មួយ ហើយឱ្យកម្មវិធីព្យាយាមតភ្ជាប់ម្តងទៀតជំនួស។",
      ],
    ],
  },
  {
    id: "restart-loop",
    cat: ["restart", "startup"],
    re: /Restarting \(\d+\)|"RestartCount"\s*:\s*([3-9]|\d{2,})\b|restarting.*seconds ago|is restarting, wait until the container is running/i,
    sev: "error",
    c: [
      "The container keeps crashing and the restart policy restarts it: the main process exits right after start (configuration error, missing dependency, bad command, out of memory).",
      "container បន្តគាំង ហើយគោលនយោបាយចាប់ផ្តើមឡើងវិញចាប់ផ្តើមវា៖ ដំណើរការមេចេញភ្លាមក្រោយចាប់ផ្តើម (កំហុសការកំណត់ dependency បាត់ ពាក្យបញ្ជាខុស អស់អង្គចងចាំ)។",
    ],
    f: [
      [
        "Read the last exit: docker inspect --format '{{.State.ExitCode}} {{.State.OOMKilled}} {{.State.Error}}' NAME and docker logs --tail 100 NAME.",
        "អាន exit ចុងក្រោយ៖ docker inspect --format '{{.State.ExitCode}} {{.State.OOMKilled}} {{.State.Error}}' NAME និង docker logs --tail 100 NAME។",
      ],
      [
        "Stop the loop while you debug (docker update --restart=no NAME), then run the image with an interactive shell: docker run --rm -it --entrypoint sh IMAGE.",
        "បញ្ឈប់វង់ពេល debug (docker update --restart=no NAME) បន្ទាប់មកដំណើរការ image ជាមួយ shell អន្តរកម្ម៖ docker run --rm -it --entrypoint sh IMAGE។",
      ],
    ],
    cmd: ["docker logs --tail 100 NAME", "docker inspect --format '{{.State.ExitCode}} {{.State.OOMKilled}}' NAME"],
  },
  {
    id: "exited-zero",
    cat: ["startup", "restart"],
    re: /Exited \(0\)/,
    sev: "warning",
    c: [
      "Exit code 0: the main process finished successfully and the container stopped. This is normal for a one-shot job, but a service must keep a process in the foreground.",
      "Exit code 0៖ ដំណើរការមេបានបញ្ចប់ដោយជោគជ័យ ហើយ container ឈប់។ នេះជារឿងធម្មតាសម្រាប់ការងារម្តង ប៉ុន្តែ service ត្រូវតែរក្សាដំណើរការនៅផ្ទៃមុខ។",
    ],
    f: [
      [
        "Run the server in the foreground (no daemon mode, no &, no systemctl start). For nginx: daemon off;.",
        "ដំណើរការ server នៅផ្ទៃមុខ (គ្មានរបៀប daemon គ្មាន & គ្មាន systemctl start)។ សម្រាប់ nginx៖ daemon off;។",
      ],
    ],
  },
];
