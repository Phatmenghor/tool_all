/* Reference pages, part 2: variables, build tools, runtime settings, security and Swarm. */
import { same, sec, type RefDef } from "../core/c-learn";

export const REFS_B: Record<string, RefDef> = {
  "docker-environment-variable-reference": {
    en: "Docker Environment Variable Reference",
    kh: "ឯកសារយោងអថេរបរិស្ថាន Docker",
    ov: [
      "Environment variables configure a containerised program at run time. They are set with ENV in a Dockerfile, -e or --env-file in docker run, and environment or env_file in Compose.",
      "អថេរបរិស្ថានកំណត់រចនាសម្ព័ន្ធកម្មវិធីក្នុង container ពេលដំណើរការ។ វាត្រូវបានកំណត់ដោយ ENV ក្នុង Dockerfile, -e ឬ --env-file ក្នុង docker run និង environment ឬ env_file ក្នុង Compose។",
    ],
    use: ["Use it to know where a value comes from and which source wins.", "ប្រើវាដើម្បីដឹងថាតម្លៃមកពីណា និងប្រភពណាឈ្នះ។"],
    limit: [
      "Environment variables are visible in docker inspect and to every process of the container: do not use them for long-lived secrets when a secrets mechanism is available.",
      "អថេរបរិស្ថានអាចមើលឃើញក្នុង docker inspect និងដោយគ្រប់ដំណើរការនៃ container៖ កុំប្រើវាសម្រាប់ secret រយៈពេលវែង ពេលមានយន្តការ secrets។",
    ],
    secs: [
      sec(
        "Precedence",
        "អាទិភាព",
        "docker run -e overrides --env-file, which overrides ENV from the image. In Compose, environment overrides env_file, and the shell environment overrides the project .env file during interpolation.",
        "docker run -e បដិសេធ --env-file ដែលបដិសេធ ENV ពី image។ ក្នុង Compose, environment បដិសេធ env_file ហើយបរិស្ថាន shell បដិសេធឯកសារ .env របស់គម្រោងពេល interpolation។",
      ),
      sec(
        "Two different .env uses",
        "ការប្រើ .env ពីរផ្សេងគ្នា",
        "The .env file next to compose.yaml feeds ${VAR} interpolation in the Compose file itself; it is not automatically passed into containers. env_file: lists files whose variables are passed to the container.",
        "ឯកសារ .env ក្បែរ compose.yaml ផ្តល់ interpolation ${VAR} ក្នុងឯកសារ Compose ខ្លួនឯង៖ វាមិនត្រូវបានបញ្ជូនទៅ container ដោយស្វ័យប្រវត្តិទេ។ env_file: រាយឯកសារដែលអថេរត្រូវបានបញ្ជូនទៅ container។",
      ),
      sec(
        "Syntax",
        "វាក្យសម្ព័ន្ធ",
        "An env file has one KEY=value per line, # comments, and no quotes needed (quotes are part of the value in docker run --env-file). Compose accepts ${VAR:-default} and ${VAR:?error} in the Compose file.",
        "ឯកសារ env មាន KEY=value មួយក្នុងមួយបន្ទាត់ ចំណារ # និងមិនត្រូវការសញ្ញាអញ្ញប្រកាសទេ (សញ្ញាអញ្ញប្រកាសជាផ្នែកនៃតម្លៃក្នុង docker run --env-file)។ Compose ទទួល ${VAR:-default} និង ${VAR:?error} ក្នុងឯកសារ Compose។",
      ),
    ],
    ex: {
      code: "# .env\nTAG=1.4.2\n# compose.yaml\nservices:\n  api:\n    image: ghcr.io/acme/api:${TAG:-latest}\n    environment:\n      LOG_LEVEL: info",
      note: [
        "TAG is interpolated into the image name; LOG_LEVEL is passed to the container.",
        "TAG ត្រូវបាន interpolate ក្នុងឈ្មោះ image៖ LOG_LEVEL ត្រូវបានបញ្ជូនទៅ container។",
      ],
    },
    refs: ["compose-env", "compose-secrets", "run-reference"],
    related: ["docker-arg-vs-env", "docker-secrets-reference", "docker-environment-variable-error-analyzer"],
    kw: "precedence",
  },
  "docker-build-argument-reference": {
    en: "Docker Build Argument Reference",
    kh: "ឯកសារយោង Docker Build Argument",
    ov: [
      "A build argument (ARG) is a variable available only while the image is built. It is passed with docker build --build-arg NAME=value or build.args in Compose.",
      "Build argument (ARG) គឺជាអថេរដែលមានតែពេល build image។ វាត្រូវបានបញ្ជូនដោយ docker build --build-arg NAME=value ឬ build.args ក្នុង Compose។",
    ],
    use: [
      "Use it to parametrise a base image tag or a version without editing the Dockerfile.",
      "ប្រើវាដើម្បីកំណត់ប៉ារ៉ាម៉ែត្រ tag របស់ base image ឬកំណែ ដោយមិនកែ Dockerfile។",
    ],
    limit: [
      "Build arguments are stored in the image history (docker history): never pass secrets with ARG. Use RUN --mount=type=secret instead.",
      "Build argument ត្រូវបានរក្សាទុកក្នុងប្រវត្តិ image (docker history)៖ កុំបញ្ជូន secret ដោយ ARG។ ប្រើ RUN --mount=type=secret ជំនួស។",
    ],
    secs: [
      sec(
        "Scope",
        "វិសាលភាព",
        "An ARG declared before the first FROM is usable only in FROM lines. To use it inside a stage, declare ARG again after FROM. Each stage has its own ARGs.",
        "ARG ដែលប្រកាសមុន FROM ដំបូងប្រើបានតែក្នុងបន្ទាត់ FROM។ ដើម្បីប្រើក្នុងដំណាក់កាល ប្រកាស ARG ម្តងទៀតក្រោយ FROM។ ដំណាក់កាលនីមួយៗមាន ARG ផ្ទាល់ខ្លួន។",
      ),
      sec(
        "Predefined arguments",
        "Argument កំណត់ជាមុន",
        "BuildKit provides TARGETPLATFORM, TARGETOS, TARGETARCH, BUILDPLATFORM and others automatically for multi-platform builds; declare ARG TARGETARCH to read it.",
        "BuildKit ផ្តល់ TARGETPLATFORM, TARGETOS, TARGETARCH, BUILDPLATFORM និងផ្សេងទៀតដោយស្វ័យប្រវត្តិសម្រាប់ build ច្រើន platform៖ ប្រកាស ARG TARGETARCH ដើម្បីអានវា។",
      ),
      sec(
        "ARG becomes ENV",
        "ARG ក្លាយជា ENV",
        "ARG does not exist at run time. To keep a value in the running container, copy it: ARG VERSION then ENV APP_VERSION=$VERSION.",
        "ARG មិនមានពេលដំណើរការទេ។ ដើម្បីរក្សាតម្លៃក្នុង container ដែលកំពុងរត់ ចម្លងវា៖ ARG VERSION បន្ទាប់មក ENV APP_VERSION=$VERSION។",
      ),
    ],
    ex: {
      code: "ARG NODE_VERSION=22\nFROM node:${NODE_VERSION}-alpine\nARG APP_VERSION=dev\nENV APP_VERSION=$APP_VERSION\n\n# docker build --build-arg NODE_VERSION=20 --build-arg APP_VERSION=1.4.2 .",
      note: [
        "NODE_VERSION selects the base image; APP_VERSION is redeclared after FROM and copied into ENV.",
        "NODE_VERSION ជ្រើស base image៖ APP_VERSION ត្រូវបានប្រកាសឡើងវិញក្រោយ FROM ហើយចម្លងទៅ ENV។",
      ],
    },
    refs: ["dockerfile-reference", "buildkit"],
    related: ["docker-arg-vs-env", "docker-buildkit-reference", "docker-environment-variable-reference"],
    kw: "scope",
  },
  "docker-buildkit-reference": {
    en: "Docker BuildKit Reference",
    kh: "ឯកសារយោង Docker BuildKit",
    ov: [
      "BuildKit is the build engine behind docker build and docker buildx build. It builds independent stages in parallel, caches by content and adds RUN --mount, secrets, SSH forwarding and cache exports.",
      "BuildKit គឺជា build engine នៅពីក្រោយ docker build និង docker buildx build។ វា build ដំណាក់កាលឯករាជ្យស្របគ្នា cache តាមមាតិកា និងបន្ថែម RUN --mount, secret, SSH forwarding និង cache export។",
    ],
    use: [
      "Use it to speed up builds and to keep secrets out of image layers.",
      "ប្រើវាដើម្បីពន្លឿន build និងរក្សា secret ឱ្យនៅក្រៅ layer នៃ image។",
    ],
    limit: [
      "BuildKit is the default builder in current Docker Engine and Docker Desktop; very old engines need DOCKER_BUILDKIT=1.",
      "BuildKit ជា builder លំនាំដើមក្នុង Docker Engine និង Docker Desktop បច្ចុប្បន្ន៖ engine ចាស់ខ្លាំងត្រូវការ DOCKER_BUILDKIT=1។",
    ],
    secs: [
      sec(
        "Cache mounts",
        "Cache mount",
        "RUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.txt keeps the package cache between builds without storing it in a layer.",
        "RUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.txt រក្សា package cache រវាង build ដោយមិនរក្សាទុកក្នុង layer។",
      ),
      sec(
        "Secret mounts",
        "Secret mount",
        "RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci exposes the secret only for that step; build with docker build --secret id=npmrc,src=$HOME/.npmrc. It is not written to any layer.",
        "RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci បង្ហាញ secret សម្រាប់តែជំហាននោះ៖ build ជាមួយ docker build --secret id=npmrc,src=$HOME/.npmrc។ វាមិនត្រូវបានសរសេរក្នុង layer ណាមួយទេ។",
      ),
      sec(
        "Frontend syntax line",
        "បន្ទាត់ syntax frontend",
        "# syntax=docker/dockerfile:1 as the first line selects the current stable Dockerfile frontend, so new features work without upgrading the engine.",
        "# syntax=docker/dockerfile:1 ជាបន្ទាត់ទីមួយ ជ្រើស Dockerfile frontend ដែលមានស្ថេរភាពបច្ចុប្បន្ន ដូច្នេះលក្ខណៈថ្មីៗដំណើរការដោយមិនត្រូវដំឡើង engine។",
      ),
    ],
    ex: {
      code: "# syntax=docker/dockerfile:1\nFROM python:3.13-slim\nCOPY requirements.txt .\nRUN --mount=type=cache,target=/root/.cache/pip \\\n    pip install -r requirements.txt",
      note: [
        "The pip cache is reused between builds and never ends up in the image.",
        "pip cache ត្រូវបានប្រើឡើងវិញរវាង build ហើយមិនដល់ image ទេ។",
      ],
    },
    refs: ["buildkit", "build-cache", "dockerfile-best-practices"],
    related: ["docker-buildx-reference", "docker-build-argument-reference", "docker-build-cache-ci-configuration-generator"],
    kw: "secret",
  },
  "docker-buildx-reference": {
    en: "Docker Buildx Reference",
    kh: "ឯកសារយោង Docker Buildx",
    ov: [
      "Buildx is the Docker CLI plugin for BuildKit. It adds builders, multi-platform builds, cache import and export, SBOM and provenance attestations and bake files.",
      "Buildx គឺជា plugin របស់ Docker CLI សម្រាប់ BuildKit។ វាបន្ថែម builder, build ច្រើន platform, នាំចូល និងនាំចេញ cache, SBOM និង provenance attestation និងឯកសារ bake។",
    ],
    use: [
      "Use it to build one image for amd64 and arm64 and to push it as a single tag.",
      "ប្រើវាដើម្បី build image មួយសម្រាប់ amd64 និង arm64 ហើយ push ជា tag តែមួយ។",
    ],
    limit: [
      "Cross-platform builds use QEMU emulation unless you have native builders, which is much slower; the default docker driver cannot build multi-platform images on an engine without the containerd image store.",
      "build cross-platform ប្រើ QEMU emulation លុះត្រាតែអ្នកមាន builder ដើម ដែលយឺតជាងច្រើន៖ docker driver លំនាំដើមមិនអាច build image ច្រើន platform លើ engine ដែលគ្មាន containerd image store។",
    ],
    secs: [
      sec(
        "Builders",
        "Builder",
        "docker buildx create --name multi --driver docker-container --use creates a builder in its own container, which supports multi-platform output and cache export.",
        "docker buildx create --name multi --driver docker-container --use បង្កើត builder ក្នុង container ផ្ទាល់ខ្លួន ដែលគាំទ្រលទ្ធផលច្រើន platform និង cache export។",
      ),
      sec(
        "Multi-platform build",
        "Build ច្រើន platform",
        "--platform linux/amd64,linux/arm64 with --push creates a manifest list. Without --push or --load a multi-platform result stays in the build cache; --load supports a single platform.",
        "--platform linux/amd64,linux/arm64 ជាមួយ --push បង្កើត manifest list។ ដោយគ្មាន --push ឬ --load លទ្ធផលច្រើន platform នៅក្នុង build cache៖ --load គាំទ្រ platform តែមួយ។",
      ),
      sec(
        "Attestations",
        "Attestation",
        "--sbom=true and --provenance=mode=max attach a software bill of materials and build provenance to the pushed image.",
        "--sbom=true និង --provenance=mode=max ភ្ជាប់បញ្ជីសមាសភាគកម្មវិធី និង build provenance ទៅ image ដែលបាន push។",
      ),
    ],
    ex: {
      code: "docker buildx build --platform linux/amd64,linux/arm64 \\\n  -t ghcr.io/acme/app:1.4.2 --push .",
      note: [
        "One command, one tag, two architectures: pulling it on an Apple Silicon Mac or an amd64 server selects the right one.",
        "ពាក្យបញ្ជាមួយ tag មួយ architecture ពីរ៖ ការទាញវាលើ Apple Silicon Mac ឬ server amd64 ជ្រើសត្រឹមត្រូវ។",
      ],
    },
    refs: ["buildkit", "cli-reference", "github-actions"],
    urls: [["Multi-platform builds", "https://docs.docker.com/build/building/multi-platform/"]],
    related: ["docker-buildkit-reference", "docker-manifest-reference", "docker-multi-architecture-ci-build-generator"],
    kw: "platform",
  },
  "docker-multi-stage-build-reference": {
    en: "Docker Multi-Stage Build Reference",
    kh: "ឯកសារយោង Docker Multi-Stage Build",
    ov: [
      "A multi-stage Dockerfile has several FROM lines. Earlier stages build the application; the last stage copies only the result, so compilers and sources never reach the final image.",
      "Dockerfile ច្រើនដំណាក់កាលមានបន្ទាត់ FROM ច្រើន។ ដំណាក់កាលមុនៗ build កម្មវិធី៖ ដំណាក់កាលចុងក្រោយចម្លងតែលទ្ធផល ដូច្នេះ compiler និងកូដប្រភពមិនដល់ image ចុងក្រោយទេ។",
    ],
    use: [
      "Use it to shrink images and to build a test or debug target from the same file.",
      "ប្រើវាដើម្បីបង្រួម image និង build target សាកល្បង ឬ debug ពីឯកសារតែមួយ។",
    ],
    limit: [
      "Smaller does not mean secure: scan the final image and keep the runtime stage on a maintained base.",
      "តូចជាងមិនមានន័យថាមានសុវត្ថិភាពទេ៖ ស្កេន image ចុងក្រោយ ហើយរក្សាដំណាក់កាល runtime លើ base ដែលថែទាំ។",
    ],
    secs: [
      sec(
        "COPY --from",
        "COPY --from",
        "COPY --from=build /out/app /app copies a file from a named stage (FROM golang AS build) or by index, or from an external image (COPY --from=nginx:1.27 /etc/nginx/nginx.conf /).",
        "COPY --from=build /out/app /app ចម្លងឯកសារពីដំណាក់កាលដែលមានឈ្មោះ (FROM golang AS build) ឬតាមលេខ ឬពី image ខាងក្រៅ (COPY --from=nginx:1.27 /etc/nginx/nginx.conf /)។",
      ),
      sec(
        "Targets",
        "Target",
        "docker build --target test stops at the stage named test, so one Dockerfile can hold build, test and production stages. BuildKit skips stages the target does not need.",
        "docker build --target test ឈប់នៅដំណាក់កាលឈ្មោះ test ដូច្នេះ Dockerfile មួយអាចមានដំណាក់កាល build, test និង production។ BuildKit រំលងដំណាក់កាលដែល target មិនត្រូវការ។",
      ),
      sec(
        "Typical result",
        "លទ្ធផលធម្មតា",
        "A compiled program (Go, Rust, Java) ends in a small runtime image; a Node app copies node_modules and the build output into a slim stage.",
        "កម្មវិធី compile (Go, Rust, Java) បញ្ចប់ក្នុង image runtime តូច៖ កម្មវិធី Node ចម្លង node_modules និងលទ្ធផល build ទៅក្នុងដំណាក់កាល slim។",
      ),
    ],
    ex: {
      code: 'FROM golang:1.24-alpine AS build\nWORKDIR /src\nCOPY . .\nRUN CGO_ENABLED=0 go build -o /out/app ./cmd/app\n\nFROM gcr.io/distroless/static-debian12:nonroot\nCOPY --from=build /out/app /app\nENTRYPOINT ["/app"]',
      note: [
        "The Go toolchain stays in the build stage; the final image holds one static binary.",
        "Go toolchain នៅក្នុងដំណាក់កាល build៖ image ចុងក្រោយមានតែ binary static មួយ។",
      ],
    },
    refs: ["multi-stage", "dockerfile-best-practices", "buildkit"],
    related: ["docker-image-optimization-reference", "dockerfile-instruction-reference", "docker-alpine-vs-slim-vs-distroless"],
    kw: "target",
  },
  "docker-health-check-reference": {
    en: "Docker Health Check Reference",
    kh: "ឯកសារយោង Docker Health Check",
    ov: [
      "A health check is a command Docker runs inside the container at an interval. The container is starting, healthy or unhealthy depending on its exit code (0 healthy, 1 unhealthy).",
      "Health check គឺជាពាក្យបញ្ជាដែល Docker ដំណើរការក្នុង container តាមចន្លោះពេល។ Container គឺ starting, healthy ឬ unhealthy តាម exit code របស់វា (0 healthy, 1 unhealthy)។",
    ],
    use: [
      "Use it to let Compose wait for a dependency and to see a hung application.",
      "ប្រើវាដើម្បីឱ្យ Compose រង់ចាំ dependency និងមើលឃើញកម្មវិធីដែលគាំង។",
    ],
    limit: [
      "A plain Docker Engine only reports the status; it does not restart an unhealthy container (Swarm does replace it). Orchestration decides the reaction.",
      "Docker Engine ធម្មតារាយការណ៍តែស្ថានភាព៖ វាមិនចាប់ផ្តើម container unhealthy ឡើងវិញទេ (Swarm ជំនួសវា)។ ការរៀបចំសម្រេចប្រតិកម្ម។",
    ],
    secs: [
      sec(
        "Options",
        "ជម្រើស",
        "interval (default 30s), timeout (30s), start_period (0s, failures in it are not counted), start_interval (5s) and retries (3). The command runs inside the container, so it needs curl, wget or the application's own binary there.",
        "interval (លំនាំដើម 30s), timeout (30s), start_period (0s ការបរាជ័យក្នុងនោះមិនរាប់), start_interval (5s) និង retries (3)។ ពាក្យបញ្ជាដំណើរការក្នុង container ដូច្នេះវាត្រូវការ curl, wget ឬ binary របស់កម្មវិធីនៅទីនោះ។",
      ),
      sec(
        "Reading the status",
        "ការអានស្ថានភាព",
        "docker ps shows (healthy) or (unhealthy); docker inspect --format '{{json .State.Health}}' CONTAINER shows the last results and their output.",
        "docker ps បង្ហាញ (healthy) ឬ (unhealthy)៖ docker inspect --format '{{json .State.Health}}' CONTAINER បង្ហាញលទ្ធផលចុងក្រោយ និងលទ្ធផលរបស់វា។",
      ),
      sec(
        "Good checks",
        "ការត្រួតពិនិត្យល្អ",
        "Check the application's own readiness endpoint, not just that a port is open, and keep it cheap: it runs forever.",
        "ពិនិត្យ endpoint readiness របស់កម្មវិធី មិនមែនគ្រាន់តែថាច្រកបើកទេ ហើយរក្សាវាថោក៖ វាដំណើរការជានិច្ច។",
      ),
    ],
    ex: {
      code: "HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \\\n  CMD wget -qO- http://127.0.0.1:3000/health || exit 1",
      note: [
        "Three failed probes mark the container unhealthy; failures in the first 20 seconds are ignored.",
        "ការស៊ើបអង្កេតបរាជ័យបីដងសម្គាល់ container ថា unhealthy៖ ការបរាជ័យក្នុង ២០ វិនាទីដំបូងត្រូវបានមិនអើពើ។",
      ],
    },
    refs: ["dockerfile-reference", "compose-file"],
    related: ["docker-container-health-check-error-analyzer", "docker-swarm-health-check-generator", "docker-restart-policy-reference"],
    kw: "start_period",
  },
  "docker-restart-policy-reference": {
    en: "Docker Restart Policy Reference",
    kh: "ឯកសារយោង Docker Restart Policy",
    ov: [
      "A restart policy tells the daemon what to do when a container exits: no, on-failure[:max], always or unless-stopped.",
      "Restart policy ប្រាប់ daemon ថាត្រូវធ្វើអ្វីពេល container ចេញ៖ no, on-failure[:max], always ឬ unless-stopped។",
    ],
    use: [
      "Use it to keep services up after a crash or a reboot without a supervisor.",
      "ប្រើវាដើម្បីរក្សា service ឱ្យដំណើរការក្រោយការគាំង ឬការ reboot ដោយគ្មាន supervisor។",
    ],
    limit: [
      "A restart policy hides crashes: a container that restarts in a loop looks 'up'. Watch the restart count and the logs.",
      "Restart policy លាក់ការគាំង៖ container ដែលចាប់ផ្តើមឡើងវិញជាវង់មើលទៅដូចជា 'up'។ ឃ្លាំមើលចំនួនចាប់ផ្តើមឡើងវិញ និង log។",
    ],
    secs: [
      sec(
        "The four policies",
        "គោលនយោបាយទាំងបួន",
        "no never restarts. on-failure restarts on a non-zero exit (optionally up to N times). always restarts whatever the exit code, also at daemon start. unless-stopped is like always but stays stopped if you stopped it manually.",
        "no មិនចាប់ផ្តើមឡើងវិញទេ។ on-failure ចាប់ផ្តើមឡើងវិញពេល exit មិនសូន្យ (ស្រេចចិត្តរហូតដល់ N ដង)។ always ចាប់ផ្តើមឡើងវិញមិនថា exit code អ្វី ហើយពេល daemon ចាប់ផ្តើម។ unless-stopped ដូច always ប៉ុន្តែនៅឈប់ ប្រសិនបើអ្នកបានបញ្ឈប់ដោយដៃ។",
      ),
      sec(
        "Back-off",
        "ការពន្យារ",
        "The daemon doubles the delay between restarts (starting at 100 ms, up to 1 minute) and resets it after the container ran for 10 seconds.",
        "daemon ទ្វេដងការពន្យារពេលរវាងការចាប់ផ្តើមឡើងវិញ (ចាប់ពី 100 ms ដល់ ១ នាទី) ហើយកំណត់ឡើងវិញក្រោយ container ដំណើរការ ១០ វិនាទី។",
      ),
      sec(
        "Compose and Swarm",
        "Compose និង Swarm",
        "Compose uses restart: unless-stopped on the service. In Swarm mode use deploy.restart_policy (condition, delay, max_attempts, window); the restart: key is ignored by docker stack deploy.",
        "Compose ប្រើ restart: unless-stopped លើ service។ ក្នុងរបៀប Swarm ប្រើ deploy.restart_policy (condition, delay, max_attempts, window)៖ គន្លឹះ restart: ត្រូវបានមិនអើពើដោយ docker stack deploy។",
      ),
    ],
    ex: {
      code: "docker run -d --name worker --restart on-failure:5 myorg/worker:2.1\ndocker inspect --format '{{.RestartCount}} {{.State.ExitCode}}' worker",
      note: [
        "The container is restarted at most 5 times after a failure; the inspect command shows how many restarts happened.",
        "container ត្រូវបានចាប់ផ្តើមឡើងវិញយ៉ាងច្រើន ៥ ដងក្រោយការបរាជ័យ៖ ពាក្យបញ្ជា inspect បង្ហាញចំនួនដង។",
      ],
    },
    refs: ["run-reference", "compose-file", "swarm"],
    urls: [["Start containers automatically", "https://docs.docker.com/engine/containers/start-containers-automatically/"]],
    related: [
      "docker-container-restart-loop-analyzer",
      "docker-service-auto-restart-configuration-generator",
      "docker-health-check-reference",
    ],
    kw: "unless-stopped",
  },
  "docker-resource-limit-reference": {
    en: "Docker Resource Limit Reference",
    kh: "ឯកសារយោង Docker Resource Limit",
    ov: [
      "Resource limits use Linux cgroups to cap the memory, CPU, processes and I/O a container can use. Without limits a container may use all the host's resources.",
      "ដែនកំណត់ធនធានប្រើ Linux cgroup ដើម្បីកំណត់អង្គចងចាំ CPU ដំណើរការ និង I/O ដែល container អាចប្រើ។ ដោយគ្មានដែនកំណត់ container អាចប្រើធនធានទាំងអស់របស់ host។",
    ],
    use: [
      "Use it to set memory and CPU caps and to understand OOM kills (exit code 137).",
      "ប្រើវាដើម្បីកំណត់ដែនកំណត់អង្គចងចាំ និង CPU និងយល់ពីការសម្លាប់ OOM (exit code 137)។",
    ],
    limit: [
      "Memory limits are enforced by the kernel; CPU limits throttle but do not reserve. Docker Desktop is also limited by the VM size set in its settings.",
      "ដែនកំណត់អង្គចងចាំត្រូវបានអនុវត្តដោយ kernel៖ ដែនកំណត់ CPU រារាំងប៉ុន្តែមិនបម្រុងទុកទេ។ Docker Desktop ក៏ត្រូវបានកំណត់ដោយទំហំ VM ក្នុងការកំណត់របស់វា។",
    ],
    secs: [
      sec(
        "Memory",
        "អង្គចងចាំ",
        "--memory 512m is a hard limit; a process that exceeds it is killed by the OOM killer. --memory-swap sets memory plus swap; --memory-reservation is a soft limit. docker inspect shows State.OOMKilled.",
        "--memory 512m ជាដែនកំណត់រឹង៖ ដំណើរការដែលលើសត្រូវបានសម្លាប់ដោយ OOM killer។ --memory-swap កំណត់អង្គចងចាំបូក swap៖ --memory-reservation ជាដែនកំណត់ទន់។ docker inspect បង្ហាញ State.OOMKilled។",
      ),
      sec(
        "CPU",
        "CPU",
        "--cpus 1.5 allows 1.5 CPUs of time; --cpu-shares is a relative weight under contention; --cpuset-cpus pins to specific cores.",
        "--cpus 1.5 អនុញ្ញាត 1.5 CPU នៃពេលវេលា៖ --cpu-shares ជាទម្ងន់ទាក់ទងពេលមានការប្រកួតប្រជែង៖ --cpuset-cpus ខ្ទាស់ទៅ core ជាក់លាក់។",
      ),
      sec(
        "In Compose",
        "ក្នុង Compose",
        "deploy.resources.limits (cpus, memory) and reservations are applied by docker compose up and by Swarm. pids_limit caps the process count.",
        "deploy.resources.limits (cpus, memory) និង reservations ត្រូវបានអនុវត្តដោយ docker compose up និង Swarm។ pids_limit កំណត់ចំនួនដំណើរការ។",
      ),
    ],
    ex: {
      code: "docker run -d --name api --memory 512m --cpus 1.5 --pids-limit 200 myorg/api:1.4\ndocker stats --no-stream api",
      note: [
        "docker stats shows live usage against the limit; the numbers come from your own host.",
        "docker stats បង្ហាញការប្រើពិតធៀបនឹងដែនកំណត់៖ លេខមកពី host របស់អ្នកផ្ទាល់។",
      ],
    },
    refs: ["resource-constraints", "compose-file"],
    related: ["docker-container-oom-error-analyzer", "docker-swarm-resource-limit-generator", "docker-exit-code-reference"],
    kw: "OOM",
  },
  "docker-logging-driver-reference": {
    en: "Docker Logging Driver Reference",
    kh: "ឯកសារយោង Docker Logging Driver",
    ov: [
      "A logging driver decides where the stdout and stderr of a container go. The default is json-file; others include local, journald, syslog, fluentd, gelf and awslogs.",
      "Logging driver សម្រេចថា stdout និង stderr របស់ container ទៅកន្លែងណា។ លំនាំដើមគឺ json-file៖ ផ្សេងទៀតរួមមាន local, journald, syslog, fluentd, gelf និង awslogs។",
    ],
    use: [
      "Use it to stop logs from filling the disk and to ship them to a central system.",
      "ប្រើវាដើម្បីបញ្ឈប់ log មិនឱ្យពេញថាស និងបញ្ជូនវាទៅប្រព័ន្ធកណ្តាល។",
    ],
    limit: [
      "json-file has no rotation by default: set max-size and max-file. docker logs works only with some drivers (json-file, local, journald).",
      "json-file គ្មានការបង្វិលជាលំនាំដើម៖ កំណត់ max-size និង max-file។ docker logs ដំណើរការជាមួយ driver មួយចំនួនប៉ុណ្ណោះ (json-file, local, journald)។",
    ],
    secs: [
      sec(
        "Rotation",
        "ការបង្វិល",
        'In daemon.json: {"log-driver":"local"} or {"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"3"}}. The setting applies to containers created after the daemon restart.',
        'ក្នុង daemon.json៖ {"log-driver":"local"} ឬ {"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"3"}}។ ការកំណត់អនុវត្តចំពោះ container ដែលបានបង្កើតក្រោយ daemon ចាប់ផ្តើមឡើងវិញ។',
      ),
      sec(
        "Per container",
        "ក្នុងមួយ container",
        "docker run --log-driver fluentd --log-opt fluentd-address=host:24224 overrides the daemon default for one container. Compose has logging.driver and logging.options.",
        "docker run --log-driver fluentd --log-opt fluentd-address=host:24224 បដិសេធលំនាំដើមរបស់ daemon សម្រាប់ container មួយ។ Compose មាន logging.driver និង logging.options។",
      ),
      sec(
        "Log to stdout",
        "Log ទៅ stdout",
        "Applications in containers should write logs to stdout and stderr rather than to files inside the container, so the driver can collect them.",
        "កម្មវិធីក្នុង container គួរសរសេរ log ទៅ stdout និង stderr ជាជាងឯកសារក្នុង container ដូច្នេះ driver អាចប្រមូលវា។",
      ),
    ],
    ex: {
      code: 'services:\n  api:\n    image: ghcr.io/acme/api:1.4.2\n    logging:\n      driver: json-file\n      options:\n        max-size: "10m"\n        max-file: "3"',
      note: ["At most 30 MB of logs are kept for this service.", "log យ៉ាងច្រើន 30 MB ត្រូវបានរក្សាសម្រាប់ service នេះ។"],
    },
    refs: ["logging", "compose-file"],
    related: ["docker-engine-reference", "docker-disk-space-error-analyzer", "docker-troubleshooting-reference"],
    kw: "rotation",
  },
  "docker-security-reference": {
    en: "Docker Security Reference",
    kh: "ឯកសារយោង Docker Security",
    ov: [
      "Container security is layered: a trusted image, a non-root user, dropped capabilities, a read-only file system, limited resources, an isolated network and a protected daemon.",
      "សុវត្ថិភាព container មានជាស្រទាប់៖ image ដែលទុកចិត្ត user មិនមែន root, capability ដែលដកចេញ, ប្រព័ន្ធឯកសារអានតែប៉ុណ្ណោះ, ធនធានកំណត់, បណ្តាញដាច់ដោយឡែក និង daemon ដែលការពារ។",
    ],
    use: ["Use it as a hardening checklist for docker run and Compose files.", "ប្រើវាជាបញ្ជីត្រួតពិនិត្យការពង្រឹងសម្រាប់ docker run និងឯកសារ Compose។"],
    limit: [
      "A checklist, not a guarantee: a container shares the host kernel, so a kernel bug or a privileged container can break isolation.",
      "បញ្ជីត្រួតពិនិត្យ មិនមែនការធានាទេ៖ container ចែករំលែក kernel របស់ host ដូច្នេះកំហុស kernel ឬ container privileged អាចបំបែកភាពដាច់ដោយឡែក។",
    ],
    secs: [
      sec(
        "Run as non-root",
        "ដំណើរការជា non-root",
        "Add USER app (or user: 1000:1000 in Compose). Root in a container is root with the container's capabilities; a breakout then lands as root on the host.",
        "បន្ថែម USER app (ឬ user: 1000:1000 ក្នុង Compose)។ Root ក្នុង container គឺ root ជាមួយ capability របស់ container៖ ការរត់គេចបន្ទាប់មកចុះចតជា root លើ host។",
      ),
      sec(
        "Reduce privileges",
        "កាត់បន្ថយសិទ្ធិ",
        "--cap-drop ALL then --cap-add only what is needed, --security-opt no-new-privileges, --read-only with tmpfs for writable paths. Avoid --privileged and the host PID, network or IPC namespaces.",
        "--cap-drop ALL បន្ទាប់មក --cap-add តែអ្វីដែលត្រូវការ, --security-opt no-new-privileges, --read-only ជាមួយ tmpfs សម្រាប់ផ្លូវដែលសរសេរបាន។ ចៀសវាង --privileged និង namespace PID, network ឬ IPC របស់ host។",
      ),
      sec(
        "Protect the socket and the images",
        "ការពារ socket និង image",
        "Never mount /var/run/docker.sock into a container you do not fully trust. Pin image versions, scan images (Docker Scout, Trivy, Grype), and verify provenance or signatures where available.",
        "កុំ mount /var/run/docker.sock ចូល container ដែលអ្នកមិនទុកចិត្តពេញលេញ។ ខ្ទាស់កំណែ image ស្កេន image (Docker Scout, Trivy, Grype) និងផ្ទៀងផ្ទាត់ provenance ឬហត្ថលេខាពេលមាន។",
      ),
    ],
    ex: {
      code: "docker run -d --name api --user 10001:10001 --read-only --tmpfs /tmp \\\n  --cap-drop ALL --security-opt no-new-privileges:true \\\n  --pids-limit 200 --memory 512m myorg/api:1.4.2",
      note: [
        "Non-root, read-only root file system, no capabilities, no privilege escalation and bounded resources.",
        "មិនមែន root ប្រព័ន្ធឯកសាររូតអានតែប៉ុណ្ណោះ គ្មាន capability គ្មានការឡើងសិទ្ធិ និងធនធានមានព្រំដែន។",
      ],
    },
    refs: ["engine-security", "rootless", "docker-scout"],
    related: ["docker-secrets-reference", "docker-rootless-mode-reference", "docker-security-best-practices"],
    kw: "non-root",
  },
  "docker-secrets-reference": {
    en: "Docker Secrets Reference",
    kh: "ឯកសារយោង Docker Secrets",
    ov: [
      "Secrets deliver sensitive values (passwords, keys, tokens) to a container as files under /run/secrets instead of environment variables or image layers.",
      "Secrets បញ្ជូនតម្លៃរសើប (ពាក្យសម្ងាត់ សោ token) ទៅ container ជាឯកសារក្រោម /run/secrets ជំនួសអថេរបរិស្ថាន ឬ layer នៃ image។",
    ],
    use: [
      "Use it to choose between Compose secrets, Swarm secrets and BuildKit secret mounts.",
      "ប្រើវាដើម្បីជ្រើសរវាង Compose secrets, Swarm secrets និង BuildKit secret mount។",
    ],
    limit: [
      "Compose file-based secrets are bind mounts of a local file: protect that file. Only Swarm secrets are encrypted at rest in the Raft log.",
      "Compose secret ផ្អែកលើឯកសារគឺជា bind mount នៃឯកសារក្នុងម៉ាស៊ីន៖ ការពារឯកសារនោះ។ មានតែ Swarm secret ប៉ុណ្ណោះដែលត្រូវបានអ៊ិនគ្រីបនៅពេលសម្រាក់ក្នុង Raft log។",
    ],
    secs: [
      sec(
        "Compose secrets",
        "Compose secrets",
        "secrets: db_password: file: ./db_password.txt at the top level, then secrets: [db_password] on the service. The program reads /run/secrets/db_password. Many official images accept a *_FILE variable that points there.",
        "secrets: db_password: file: ./db_password.txt ក្នុងកម្រិតកំពូល បន្ទាប់មក secrets: [db_password] លើ service។ កម្មវិធីអាន /run/secrets/db_password។ image ផ្លូវការជាច្រើនទទួលអថេរ *_FILE ដែលចង្អុលទៅទីនោះ។",
      ),
      sec(
        "Swarm secrets",
        "Swarm secrets",
        "printf '%s' \"$VALUE\" | docker secret create db_password - stores the secret in the managers' encrypted Raft log and mounts it only into services that were granted it.",
        "printf '%s' \"$VALUE\" | docker secret create db_password - រក្សាទុក secret ក្នុង Raft log ដែលអ៊ិនគ្រីបរបស់ manager ហើយ mount វាតែក្នុង service ដែលបានផ្តល់ឱ្យ។",
      ),
      sec(
        "Build-time secrets",
        "Secret ពេល build",
        "Use RUN --mount=type=secret so a token needed during the build never enters a layer. ARG and ENV values are stored in the image.",
        "ប្រើ RUN --mount=type=secret ដើម្បី token ដែលត្រូវការពេល build មិនចូល layer។ តម្លៃ ARG និង ENV ត្រូវបានរក្សាទុកក្នុង image។",
      ),
    ],
    ex: {
      code: "services:\n  db:\n    image: postgres:17-alpine\n    environment:\n      POSTGRES_PASSWORD_FILE: /run/secrets/db_password\n    secrets: [db_password]\nsecrets:\n  db_password:\n    file: ./db_password.txt",
      note: [
        "The password never appears in docker inspect output of the environment.",
        "ពាក្យសម្ងាត់មិនបង្ហាញក្នុងលទ្ធផល docker inspect នៃបរិស្ថានទេ។",
      ],
    },
    refs: ["compose-secrets", "swarm-secrets", "buildkit"],
    related: ["docker-environment-variable-reference", "docker-swarm-secrets-generator", "docker-security-reference"],
    kw: "swarm",
  },
  "docker-rootless-mode-reference": {
    en: "Docker Rootless Mode Reference",
    kh: "ឯកសារយោង Docker Rootless Mode",
    ov: [
      "Rootless mode runs the Docker daemon and containers as an ordinary user inside a user namespace, so a daemon or container breakout does not give host root.",
      "Rootless mode ដំណើរការ Docker daemon និង container ជា user ធម្មតាក្នុង user namespace ដូច្នេះការរត់គេច daemon ឬ container មិនផ្តល់ root របស់ host ទេ។",
    ],
    use: [
      "Use it on shared Linux hosts where giving users the docker group (equal to root) is not acceptable.",
      "ប្រើវាលើ host Linux ចែករំលែក ដែលការផ្តល់ក្រុម docker (ស្មើ root) មិនអាចទទួលយកបាន។",
    ],
    limit: [
      "Linux only, with extra packages (newuidmap, slirp4netns or pasta) and subuid/subgid ranges. Some features are limited: ports below 1024, some storage drivers, ping, AppArmor.",
      "Linux ប៉ុណ្ណោះ ជាមួយកញ្ចប់បន្ថែម (newuidmap, slirp4netns ឬ pasta) និងជួរ subuid/subgid។ លក្ខណៈខ្លះមានកំណត់៖ ច្រកក្រោម 1024, storage driver ខ្លះ, ping, AppArmor។",
    ],
    secs: [
      sec(
        "Install",
        "ដំឡើង",
        "Install the docker-ce-rootless-extras package, then run dockerd-rootless-setuptool.sh install as the user. The socket is $XDG_RUNTIME_DIR/docker.sock; set DOCKER_HOST=unix://$XDG_RUNTIME_DIR/docker.sock.",
        "ដំឡើងកញ្ចប់ docker-ce-rootless-extras បន្ទាប់មកដំណើរការ dockerd-rootless-setuptool.sh install ជា user។ socket គឺ $XDG_RUNTIME_DIR/docker.sock៖ កំណត់ DOCKER_HOST=unix://$XDG_RUNTIME_DIR/docker.sock។",
      ),
      sec(
        "Limits to plan for",
        "ដែនកំណត់ត្រូវរៀបចំ",
        "Binding ports under 1024 needs net.ipv4.ip_unprivileged_port_start=0 or a higher port. Resource limits need cgroup v2 with systemd delegation. Data lives in ~/.local/share/docker.",
        "ការចងច្រកក្រោម 1024 ត្រូវការ net.ipv4.ip_unprivileged_port_start=0 ឬច្រកខ្ពស់ជាង។ ដែនកំណត់ធនធានត្រូវការ cgroup v2 ជាមួយ systemd delegation។ ទិន្នន័យនៅក្នុង ~/.local/share/docker។",
      ),
      sec(
        "Rootless is not userns-remap",
        "Rootless មិនមែន userns-remap",
        "userns-remap keeps a root daemon but maps container root to an unprivileged host range; rootless also runs the daemon unprivileged.",
        "userns-remap រក្សា daemon root ប៉ុន្តែផ្គូផ្គង root ក្នុង container ទៅជួរ host គ្មានសិទ្ធិ៖ rootless ក៏ដំណើរការ daemon ដោយគ្មានសិទ្ធិផងដែរ។",
      ),
    ],
    ex: {
      code: "dockerd-rootless-setuptool.sh install\nexport DOCKER_HOST=unix://$XDG_RUNTIME_DIR/docker.sock\ndocker info --format '{{.SecurityOptions}}'   # contains name=rootless",
      note: ["The last command confirms the daemon runs rootless.", "ពាក្យបញ្ជាចុងក្រោយបញ្ជាក់ថា daemon ដំណើរការ rootless។"],
    },
    refs: ["rootless", "engine-security"],
    related: ["docker-security-reference", "docker-user-permission-setup-generator", "docker-vs-podman"],
    kw: "systemd",
  },
  "docker-swarm-reference": {
    en: "Docker Swarm Reference",
    kh: "ឯកសារយោង Docker Swarm",
    ov: [
      "Swarm mode turns a group of Docker hosts into one cluster. Managers hold the cluster state (Raft); workers run tasks. You deploy services and stacks, and Swarm keeps the desired replicas running.",
      "Swarm mode ប្តូរក្រុម host Docker ទៅជាចង្កោមតែមួយ។ Manager រក្សាស្ថានភាពចង្កោម (Raft)៖ worker ដំណើរការ task។ អ្នក deploy service និង stack ហើយ Swarm រក្សា replica ដែលចង់បានឱ្យដំណើរការ។",
    ],
    use: [
      "Use it to plan manager count, ports and rolling updates for a small cluster.",
      "ប្រើវាដើម្បីរៀបចំចំនួន manager ច្រក និងការធ្វើបច្ចុប្បន្នភាពជាបន្តបន្ទាប់សម្រាប់ចង្កោមតូច។",
    ],
    limit: [
      "Swarm is maintained but much smaller than Kubernetes; stack files ignore build, container_name and depends_on. Run an odd number of managers.",
      "Swarm ត្រូវបានថែទាំ ប៉ុន្តែតូចជាង Kubernetes ច្រើន៖ ឯកសារ stack មិនអើពើ build, container_name និង depends_on។ ដំណើរការ manager ចំនួនសេស។",
    ],
    secs: [
      sec(
        "Quorum",
        "Quorum",
        "A cluster tolerates (N-1)/2 manager failures: 3 managers survive 1 loss, 5 survive 2. With 2 managers a single failure loses quorum, so use 1, 3 or 5.",
        "ចង្កោមទ្រាំទ្រ (N-1)/2 manager បរាជ័យ៖ 3 manager រស់រានពីការបាត់ 1, 5 រស់រានពី 2។ ជាមួយ 2 manager ការបរាជ័យតែមួយបាត់ quorum ដូច្នេះប្រើ 1, 3 ឬ 5។",
      ),
      sec(
        "Ports",
        "ច្រក",
        "Open TCP 2377 (cluster management), TCP/UDP 7946 (node communication) and UDP 4789 (overlay VXLAN) between nodes. Use --advertise-addr when a host has several addresses.",
        "បើក TCP 2377 (គ្រប់គ្រងចង្កោម), TCP/UDP 7946 (ការទំនាក់ទំនង node) និង UDP 4789 (overlay VXLAN) រវាង node។ ប្រើ --advertise-addr ពេល host មានអាសយដ្ឋានច្រើន។",
      ),
      sec(
        "Deploying",
        "ការ deploy",
        "docker stack deploy -c compose.yaml mystack creates services from a Compose file. Updates roll out by update_config (parallelism, delay, order, failure_action) and roll back with docker service rollback.",
        "docker stack deploy -c compose.yaml mystack បង្កើត service ពីឯកសារ Compose។ ការធ្វើបច្ចុប្បន្នភាពចេញដោយ update_config (parallelism, delay, order, failure_action) ហើយ rollback ដោយ docker service rollback។",
      ),
    ],
    ex: {
      code: "docker swarm init --advertise-addr 10.0.0.10\ndocker service create --name web --replicas 3 -p 8080:80 nginx:1.27-alpine\ndocker service ls",
      note: [
        "Three replicas of nginx are spread over the nodes and reachable on port 8080 of every node.",
        "replica បីនៃ nginx ត្រូវបានចែកចាយលើ node ហើយចូលដល់បានលើច្រក 8080 នៃគ្រប់ node។",
      ],
    },
    table: {
      title: ["Managers and fault tolerance", "Manager និងភាពអត់ធ្មត់ចំពោះកំហុស"],
      head: [
        ["Managers", "Manager"],
        ["Quorum", "Quorum"],
        ["Failures tolerated", "ការបរាជ័យទ្រាំទ្របាន"],
      ],
      rows: [
        [same("1"), same("1"), same("0")],
        [same("3"), same("2"), same("1")],
        [same("5"), same("3"), same("2")],
        [same("7"), same("4"), same("3")],
      ],
    },
    refs: ["swarm", "swarm-secrets", "compose-file"],
    related: [
      "docker-compose-vs-docker-swarm",
      "docker-swarm-initialization-command-generator",
      "docker-swarm-high-availability-configuration-generator",
    ],
    kw: "quorum",
    check: () => [1, 3, 5, 7].map((n) => (n - 1) / 2).join(",") === "0,1,2,3",
  },
};
