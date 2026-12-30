/* Reference pages, part 3: contexts, manifests, OCI, exit codes, troubleshooting, backup, optimization, CI/CD and deployment. */
import { same, sec, type RefDef } from "../core/c-learn";

/** Exit code to signal name for codes above 128 (128 + signal number). */
const SIGNALS: Record<number, string> = {
  1: "SIGHUP",
  2: "SIGINT",
  3: "SIGQUIT",
  6: "SIGABRT",
  9: "SIGKILL",
  11: "SIGSEGV",
  13: "SIGPIPE",
  15: "SIGTERM",
};
const signalOf = (code: number): string => (code > 128 ? (SIGNALS[code - 128] ?? `signal ${code - 128}`) : "none");

export const REFS_C: Record<string, RefDef> = {
  "docker-context-reference": {
    en: "Docker Context Reference",
    kh: "ឯកសារយោង Docker Context",
    ov: [
      "A Docker context stores how the CLI reaches an engine: a local socket, an SSH host or a TLS endpoint. Switching context points every docker command at another daemon.",
      "Docker context រក្សាទុកវិធីដែល CLI ទៅដល់ engine៖ socket ក្នុងម៉ាស៊ីន SSH host ឬ TLS endpoint។ ការប្តូរ context ចង្អុលគ្រប់ពាក្យបញ្ជា docker ទៅ daemon ផ្សេង។",
    ],
    use: [
      "Use it to manage a remote server over SSH without exposing the daemon on a TCP port.",
      "ប្រើវាដើម្បីគ្រប់គ្រង server ពីចម្ងាយតាម SSH ដោយមិនបង្ហាញ daemon លើច្រក TCP។",
    ],
    limit: [
      "Whatever context is active, commands run against that daemon: check docker context ls before a destructive command.",
      "មិនថា context ណាសកម្ម ពាក្យបញ្ជាដំណើរការលើ daemon នោះ៖ ពិនិត្យ docker context ls មុនពាក្យបញ្ជាបំផ្លាញ។",
    ],
    secs: [
      sec(
        "Create and use",
        "បង្កើត និងប្រើ",
        "docker context create prod --docker host=ssh://deploy@server.example.com creates a context; docker context use prod switches; docker --context prod ps runs one command there.",
        "docker context create prod --docker host=ssh://deploy@server.example.com បង្កើត context៖ docker context use prod ប្តូរ៖ docker --context prod ps ដំណើរការពាក្យបញ្ជាមួយនៅទីនោះ។",
      ),
      sec(
        "SSH requirements",
        "តម្រូវការ SSH",
        "The remote user needs access to the Docker socket (the docker group) and key-based SSH login. Verify the host key on first connect; do not disable host key checking.",
        "user ពីចម្ងាយត្រូវការសិទ្ធិចូល Docker socket (ក្រុម docker) និងការចូល SSH តាមសោ។ ផ្ទៀងផ្ទាត់ host key ពេលភ្ជាប់ដំបូង៖ កុំបិទការត្រួតពិនិត្យ host key។",
      ),
      sec(
        "Environment override",
        "ការបដិសេធតាមបរិស្ថាន",
        "The DOCKER_HOST and DOCKER_CONTEXT environment variables override the selected context, which is a common source of surprises.",
        "អថេរបរិស្ថាន DOCKER_HOST និង DOCKER_CONTEXT បដិសេធ context ដែលបានជ្រើស ដែលជាប្រភពនៃការភ្ញាក់ផ្អើលទូទៅ។",
      ),
    ],
    ex: {
      code: "docker context ls\ndocker context create prod --docker host=ssh://deploy@server.example.com\ndocker --context prod ps",
      note: ["The last command lists containers on the remote host only.", "ពាក្យបញ្ជាចុងក្រោយបង្ហាញ container លើ host ពីចម្ងាយតែប៉ុណ្ណោះ។"],
    },
    refs: ["cli-reference", "engine-security"],
    urls: [["Docker contexts", "https://docs.docker.com/engine/context/working-with-contexts/"]],
    related: ["docker-daemon-connection-error-analyzer", "docker-production-deployment-reference", "docker-engine-reference"],
    kw: "SSH",
  },
  "docker-manifest-reference": {
    en: "Docker Manifest Reference",
    kh: "ឯកសារយោង Docker Manifest",
    ov: [
      "An image manifest lists the config and layers of one image; a manifest list (OCI image index) lists one manifest per platform so one tag serves amd64, arm64 and others.",
      "Image manifest រាយ config និង layer នៃ image មួយ៖ manifest list (OCI image index) រាយ manifest មួយក្នុងមួយ platform ដូច្នេះ tag មួយបម្រើ amd64, arm64 និងផ្សេងទៀត។",
    ],
    use: [
      "Use it to see which platforms a tag supports and to debug 'exec format error'.",
      "ប្រើវាដើម្បីមើលថា tag គាំទ្រ platform អ្វីខ្លះ និង debug 'exec format error'។",
    ],
    limit: [
      "docker manifest is a CLI command that talks to a registry; this page only describes it. Prefer docker buildx imagetools inspect for reading.",
      "docker manifest ជាពាក្យបញ្ជា CLI ដែលនិយាយជាមួយ registry៖ ទំព័រនេះគ្រាន់តែពិពណ៌នា។ ពេញចិត្ត docker buildx imagetools inspect សម្រាប់ការអាន។",
    ],
    secs: [
      sec(
        "Reading a tag",
        "ការអាន tag",
        "docker buildx imagetools inspect nginx:1.27 prints the index with the manifest digest and platform of each entry.",
        "docker buildx imagetools inspect nginx:1.27 បោះពុម្ព index ជាមួយ digest នៃ manifest និង platform នៃធាតុនីមួយៗ។",
      ),
      sec(
        "Building an index",
        "ការបង្កើត index",
        "docker buildx build --platform ... --push creates the index for you. docker manifest create + push assembles one from separately pushed per-architecture tags.",
        "docker buildx build --platform ... --push បង្កើត index ឱ្យអ្នក។ docker manifest create + push ផ្គុំមួយពី tag ក្នុងមួយ architecture ដែលបាន push ដោយឡែក។",
      ),
      sec(
        "Platform mismatch",
        "Platform មិនត្រូវគ្នា",
        "A single-platform image run on another architecture fails with 'exec format error' or a platform warning. Select a platform with --platform linux/amd64 (emulated on Apple Silicon).",
        "image platform តែមួយដែលរត់លើ architecture ផ្សេងបរាជ័យជាមួយ 'exec format error' ឬការព្រមាន platform។ ជ្រើស platform ជាមួយ --platform linux/amd64 (emulate លើ Apple Silicon)។",
      ),
    ],
    ex: {
      code: "docker buildx imagetools inspect nginx:1.27-alpine\n# Manifests: linux/amd64, linux/arm64, linux/arm/v7, ...",
      note: ["Each line is one platform entry of the same tag.", "បន្ទាត់នីមួយៗជាធាតុ platform មួយនៃ tag ដូចគ្នា។"],
    },
    refs: ["oci-image-spec", "oci-distribution-spec"],
    urls: [["docker manifest", "https://docs.docker.com/reference/cli/docker/manifest/"]],
    related: ["docker-buildx-reference", "docker-oci-image-reference", "docker-architecture-compatibility-analyzer"],
    kw: "platform",
  },
  "docker-oci-image-reference": {
    en: "Docker OCI Image Reference",
    kh: "ឯកសារយោង Docker OCI Image",
    ov: [
      "The Open Container Initiative (OCI) image specification defines the portable image format: a manifest, a config JSON and compressed layer tarballs, all addressed by sha256 digest.",
      "លក្ខណៈបច្ចេកទេស image របស់ Open Container Initiative (OCI) កំណត់ទម្រង់ image ចល័ត៖ manifest, config JSON និង tarball layer បង្ហាប់ ទាំងអស់ត្រូវបានកំណត់អាសយដ្ឋានដោយ digest sha256។",
    ],
    use: [
      "Use it to understand why images built by Docker run on Podman, containerd and Kubernetes.",
      "ប្រើវាដើម្បីយល់ពីមូលហេតុដែល image ដែល build ដោយ Docker ដំណើរការលើ Podman, containerd និង Kubernetes។",
    ],
    limit: [
      "A summary of the OCI image and distribution specifications; the specs are the authority.",
      "សេចក្តីសង្ខេបនៃលក្ខណៈបច្ចេកទេស OCI image និង distribution៖ លក្ខណៈបច្ចេកទេសជាអាជ្ញាធរ។",
    ],
    secs: [
      sec(
        "Content addressing",
        "ការកំណត់អាសយដ្ឋានតាមមាតិកា",
        "Every blob is named by the sha256 of its bytes, so the same layer is stored once and a digest proves the content did not change.",
        "blob នីមួយៗត្រូវបានដាក់ឈ្មោះដោយ sha256 នៃ byte របស់វា ដូច្នេះ layer ដូចគ្នាត្រូវបានរក្សាទុកម្តង ហើយ digest បញ្ជាក់ថាមាតិកាមិនផ្លាស់ប្តូរ។",
      ),
      sec(
        "Layout",
        "ប្លង់",
        "An OCI image layout directory holds oci-layout, index.json and blobs/sha256/<digest>. docker save writes the Docker archive format; docker buildx build --output type=oci writes OCI layout.",
        "ថត OCI image layout មាន oci-layout, index.json និង blobs/sha256/<digest>។ docker save សរសេរទម្រង់ archive របស់ Docker៖ docker buildx build --output type=oci សរសេរ OCI layout។",
      ),
      sec(
        "Annotations",
        "ចំណារពន្យល់",
        "org.opencontainers.image.source, .version, .revision, .licenses and .created are standard labels or annotations that tools and registries read.",
        "org.opencontainers.image.source, .version, .revision, .licenses និង .created ជាស្លាក ឬចំណារពន្យល់ស្តង់ដារដែលឧបករណ៍ និង registry អាន។",
      ),
    ],
    ex: {
      code: 'LABEL org.opencontainers.image.source="https://github.com/acme/app" \\\n      org.opencontainers.image.version="1.4.2" \\\n      org.opencontainers.image.licenses="MIT"',
      note: [
        "GitHub Container Registry links the package to the repository using the source label.",
        "GitHub Container Registry ភ្ជាប់កញ្ចប់ទៅ repository ដោយប្រើស្លាក source។",
      ],
    },
    refs: ["oci-image-spec", "oci-annotations", "oci-distribution-spec", "oci-runtime-spec"],
    related: ["docker-image-reference", "docker-manifest-reference", "docker-vs-podman"],
    kw: "digest",
  },
  "docker-exit-code-reference": {
    en: "Docker Exit Code Reference",
    kh: "ឯកសារយោង Docker Exit Code",
    ov: [
      "A container's exit code is the exit status of its main process. docker ps -a shows it as Exited (N), and docker inspect shows State.ExitCode.",
      "exit code របស់ container គឺជា exit status នៃដំណើរការមេរបស់វា។ docker ps -a បង្ហាញវាជា Exited (N) ហើយ docker inspect បង្ហាញ State.ExitCode។",
    ],
    use: ["Use it to turn 'Exited (137)' into a cause and a next step.", "ប្រើវាដើម្បីប្តូរ 'Exited (137)' ទៅជាមូលហេតុ និងជំហានបន្ទាប់។"],
    limit: [
      "Codes above 128 mean 128 plus a signal number, but an application can also choose any code, so confirm in the logs.",
      "កូដលើស 128 មានន័យថា 128 បូកលេខ signal ប៉ុន្តែកម្មវិធីក៏អាចជ្រើសកូដណាមួយដែរ ដូច្នេះបញ្ជាក់ក្នុង log។",
    ],
    secs: [
      sec(
        "Docker's own codes",
        "កូដរបស់ Docker",
        "125: the docker run command itself failed (bad flag, daemon error). 126: the command was found but cannot be executed (permissions, wrong format). 127: the command was not found in the container.",
        "125៖ ពាក្យបញ្ជា docker run ខ្លួនឯងបរាជ័យ (ទង់ខុស កំហុស daemon)។ 126៖ រកឃើញពាក្យបញ្ជា ប៉ុន្តែមិនអាចប្រតិបត្តិ (សិទ្ធិ ទម្រង់ខុស)។ 127៖ រកមិនឃើញពាក្យបញ្ជាក្នុង container។",
      ),
      sec(
        "Signals: 128 + n",
        "Signal៖ 128 + n",
        "130 SIGINT (Ctrl+C), 137 SIGKILL (docker kill, the stop timeout, or the OOM killer), 139 SIGSEGV (crash), 143 SIGTERM (docker stop handled by the program). 137 plus State.OOMKilled=true means out of memory.",
        "130 SIGINT (Ctrl+C), 137 SIGKILL (docker kill, timeout នៃ stop ឬ OOM killer), 139 SIGSEGV (គាំង), 143 SIGTERM (docker stop ដែលកម្មវិធីដោះស្រាយ)។ 137 បូក State.OOMKilled=true មានន័យថាអស់អង្គចងចាំ។",
      ),
      sec(
        "0 and 1",
        "0 និង 1",
        "0 is success: a container that exits 0 finished its job (and restarts only with restart: always). 1 is a generic application error; read the logs.",
        "0 ជាជោគជ័យ៖ container ដែលចេញ 0 បានបញ្ចប់ការងារ (ហើយចាប់ផ្តើមឡើងវិញតែជាមួយ restart: always)។ 1 ជាកំហុសកម្មវិធីទូទៅ៖ អាន log។",
      ),
    ],
    ex: {
      code: "$ docker ps -a --format '{{.Names}} {{.Status}}'\nworker Exited (137) 3 minutes ago\n$ docker inspect --format '{{.State.OOMKilled}}' worker\ntrue",
      note: [
        "137 = 128 + 9 (SIGKILL) and OOMKilled=true: the kernel killed it for memory.",
        "137 = 128 + 9 (SIGKILL) និង OOMKilled=true៖ kernel សម្លាប់វាដោយសារអង្គចងចាំ។",
      ],
    },
    table: {
      title: ["Common exit codes", "Exit code ទូទៅ"],
      head: [
        ["Code", "កូដ"],
        ["Meaning", "អត្ថន័យ"],
      ],
      rows: [
        [same("0"), ["Success", "ជោគជ័យ"]],
        [same("1"), ["Application error", "កំហុសកម្មវិធី"]],
        [same("125"), ["docker run failed", "docker run បរាជ័យ"]],
        [same("126"), ["Command not executable", "ពាក្យបញ្ជាមិនអាចប្រតិបត្តិ"]],
        [same("127"), ["Command not found", "រកមិនឃើញពាក្យបញ្ជា"]],
        [same("137"), ["SIGKILL (OOM or forced stop)", "SIGKILL (OOM ឬបញ្ឈប់ដោយបង្ខំ)"]],
        [same("139"), ["SIGSEGV (segmentation fault)", "SIGSEGV (segmentation fault)"]],
        [same("143"), ["SIGTERM", "SIGTERM"]],
      ],
    },
    refs: ["run-reference", "resource-constraints"],
    related: ["docker-container-exit-code-lookup", "docker-container-oom-error-analyzer", "docker-troubleshooting-reference"],
    kw: "SIGKILL",
    check: () => signalOf(137) === "SIGKILL" && signalOf(143) === "SIGTERM" && signalOf(139) === "SIGSEGV" && signalOf(1) === "none",
  },
  "docker-troubleshooting-reference": {
    en: "Docker Troubleshooting Reference",
    kh: "ឯកសារយោង Docker Troubleshooting",
    ov: [
      "A method for diagnosing Docker problems: read the exact error, find which layer failed (client, daemon, registry, build, container, network, storage), collect read-only facts, then change one thing at a time.",
      "វិធីសាស្ត្រដើម្បីវិនិច្ឆ័យបញ្ហា Docker៖ អានកំហុសច្បាស់លាស់ រកថាស្រទាប់ណាបរាជ័យ (client, daemon, registry, build, container, network, storage) ប្រមូលការពិតដែលអានតែប៉ុណ្ណោះ បន្ទាប់មកផ្លាស់ប្តូរមួយយ៉ាងម្តងៗ។",
    ],
    use: ["Use it as a checklist before you ask for help or run a destructive command.", "ប្រើវាជាបញ្ជីត្រួតពិនិត្យមុនសុំជំនួយ ឬដំណើរការពាក្យបញ្ជាបំផ្លាញ។"],
    limit: [
      "General guidance. Never fix a problem by disabling TLS verification or running with --privileged; those hide the cause and add risk.",
      "ការណែនាំទូទៅ។ កុំដោះស្រាយបញ្ហាដោយបិទការផ្ទៀងផ្ទាត់ TLS ឬដំណើរការជាមួយ --privileged៖ ទាំងនោះលាក់មូលហេតុ និងបន្ថែមហានិភ័យ។",
    ],
    secs: [
      sec(
        "Read-only facts first",
        "ការពិតអានតែប៉ុណ្ណោះជាមុន",
        "docker version, docker info, docker ps -a, docker logs --tail 100 NAME, docker inspect NAME, docker system df, docker events --since 10m. None of these change anything.",
        "docker version, docker info, docker ps -a, docker logs --tail 100 NAME, docker inspect NAME, docker system df, docker events --since 10m។ គ្មានមួយណាផ្លាស់ប្តូរអ្វីទេ។",
      ),
      sec(
        "Where it failed",
        "កន្លែងបរាជ័យ",
        "'Cannot connect to the Docker daemon' is the client or socket. 'pull access denied' is the registry. 'failed to solve' is the build. 'Exited (N)' is the application. 'connection refused' is usually the network or a service that is not listening on 0.0.0.0.",
        "'Cannot connect to the Docker daemon' គឺ client ឬ socket។ 'pull access denied' គឺ registry។ 'failed to solve' គឺ build។ 'Exited (N)' គឺកម្មវិធី។ 'connection refused' ជាធម្មតាគឺបណ្តាញ ឬ service ដែលមិនស្តាប់លើ 0.0.0.0។",
      ),
      sec(
        "Do not do",
        "កុំធ្វើ",
        "Do not run docker system prune -a --volumes to 'clean up' while debugging: it removes stopped containers, unused images, networks and volumes, including data you may need.",
        "កុំដំណើរការ docker system prune -a --volumes ដើម្បី 'សម្អាត' ពេល debug៖ វាលុប container ដែលឈប់ image ដែលមិនប្រើ network និង volume រួមទាំងទិន្នន័យដែលអ្នកអាចត្រូវការ។",
      ),
    ],
    ex: {
      code: "docker ps -a --filter name=api\ndocker logs --tail 50 api\ndocker inspect --format '{{.State.ExitCode}} {{.State.OOMKilled}} {{.RestartCount}}' api",
      note: ["Three read-only commands usually name the cause.", "ពាក្យបញ្ជាអានតែប៉ុណ្ណោះបីជាធម្មតាដាក់ឈ្មោះមូលហេតុ។"],
    },
    refs: ["cli-reference", "prune"],
    related: ["docker-error-analyzer", "docker-exit-code-reference", "docker-system-diagnostic-script-generator"],
    kw: "read-only",
  },
  "docker-backup-and-restore-reference": {
    en: "Docker Backup and Restore Reference",
    kh: "ឯកសារយោង Docker Backup និង Restore",
    ov: [
      "Back up the data (volumes, bind mounts, databases), the configuration (Compose files, env files, daemon.json) and, if needed, the images. Containers themselves are disposable.",
      "បម្រុងទុកទិន្នន័យ (volume, bind mount, មូលដ្ឋានទិន្នន័យ) ការកំណត់ (ឯកសារ Compose, ឯកសារ env, daemon.json) និង image បើចាំបាច់។ Container ខ្លួនឯងអាចបោះចោលបាន។",
    ],
    use: ["Use it to pick a backup method per kind of data and to test a restore.", "ប្រើវាដើម្បីជ្រើសវិធីបម្រុងទុកតាមប្រភេទទិន្នន័យ និងសាកល្បងការស្តារ។"],
    limit: [
      "Copying the files of a running database can produce an inconsistent backup; use the database's own dump tool or stop it first. A backup is proven only by a restore test.",
      "ការចម្លងឯកសារនៃមូលដ្ឋានទិន្នន័យដែលកំពុងរត់អាចបង្កើតការបម្រុងទុកមិនស៊ីសង្វាក់៖ ប្រើឧបករណ៍ dump របស់មូលដ្ឋានទិន្នន័យ ឬបញ្ឈប់វាជាមុន។ ការបម្រុងទុកត្រូវបានបញ្ជាក់ដោយការសាកល្បងស្តារតែប៉ុណ្ណោះ។",
    ],
    secs: [
      sec(
        "Volume to archive",
        "Volume ទៅ archive",
        'Mount the volume read-only into a throwaway container: docker run --rm -v data:/data:ro -v "$PWD":/backup alpine tar czf /backup/data.tgz -C /data .',
        'Mount volume ជា read-only ចូល container បណ្តោះអាសន្ន៖ docker run --rm -v data:/data:ro -v "$PWD":/backup alpine tar czf /backup/data.tgz -C /data .',
      ),
      sec(
        "Restore",
        "ស្តារ",
        'Create an empty volume, then extract: docker run --rm -v data:/data -v "$PWD":/backup alpine tar xzf /backup/data.tgz -C /data. Restore into a new volume name first to compare before replacing anything.',
        'បង្កើត volume ទទេ បន្ទាប់មកពន្លា៖ docker run --rm -v data:/data -v "$PWD":/backup alpine tar xzf /backup/data.tgz -C /data។ ស្តារចូលឈ្មោះ volume ថ្មីជាមុនដើម្បីប្រៀបធៀបមុនជំនួសអ្វីមួយ។',
      ),
      sec(
        "Databases",
        "មូលដ្ឋានទិន្នន័យ",
        "docker exec db pg_dump -U app appdb > appdb.sql, mysqldump, or mongodump give a consistent logical backup. Images can be saved with docker save IMAGE | gzip > image.tar.gz.",
        "docker exec db pg_dump -U app appdb > appdb.sql, mysqldump ឬ mongodump ផ្តល់ការបម្រុងទុកតក្កសាស្ត្រដែលស៊ីសង្វាក់។ Image អាចរក្សាទុកជាមួយ docker save IMAGE | gzip > image.tar.gz។",
      ),
    ],
    ex: {
      code: 'docker run --rm -v pgdata:/data:ro -v "$PWD":/backup alpine tar czf /backup/pgdata.tgz -C /data .\ntar tzf pgdata.tgz | head',
      note: ["The second command lists the archive so you can see it is not empty.", "ពាក្យបញ្ជាទីពីររាយ archive ដើម្បីឃើញថាវាមិនទទេ។"],
    },
    refs: ["volumes", "prune"],
    urls: [
      [
        "Back up, restore, or migrate data volumes",
        "https://docs.docker.com/engine/storage/volumes/#back-up-restore-or-migrate-data-volumes",
      ],
    ],
    related: ["docker-scheduled-backup-generator", "docker-volume-reference", "docker-offline-image-transfer-script-generator"],
    kw: "restore",
  },
  "docker-image-optimization-reference": {
    en: "Docker Image Optimization Reference",
    kh: "ឯកសារយោង Docker Image Optimization",
    ov: [
      "Smaller, faster images come from a small base, multi-stage builds, good layer order, a .dockerignore file and no build tools or caches in the final image.",
      "image តូចជាង លឿនជាង មកពី base តូច multi-stage build លំដាប់ layer ល្អ ឯកសារ .dockerignore និងគ្មានឧបករណ៍ build ឬ cache ក្នុង image ចុងក្រោយ។",
    ],
    use: ["Use it as a checklist when an image is large or builds slowly.", "ប្រើវាជាបញ្ជីត្រួតពិនិត្យពេល image ធំ ឬ build យឺត។"],
    limit: [
      "Sizes depend on your application; measure with docker image ls and docker history instead of trusting rules of thumb. Alpine uses musl, which can break some binaries.",
      "ទំហំអាស្រ័យលើកម្មវិធីរបស់អ្នក៖ វាស់ជាមួយ docker image ls និង docker history ជំនួសការជឿច្បាប់ប្រមាណ។ Alpine ប្រើ musl ដែលអាចបំបែក binary ខ្លះ។",
    ],
    secs: [
      sec(
        "Order layers by change rate",
        "តម្រៀប layer តាមអត្រាផ្លាស់ប្តូរ",
        "Copy dependency manifests (package.json, go.mod, requirements.txt), install, and only then copy the source. A source change then reuses the cached dependency layer.",
        "ចម្លង manifest dependency (package.json, go.mod, requirements.txt) ដំឡើង ហើយទើបចម្លងកូដប្រភព។ ការផ្លាស់ប្តូរកូដប្រភពបន្ទាប់មកប្រើ layer dependency ដែល cache ឡើងវិញ។",
      ),
      sec(
        "Remove in the same layer",
        "លុបក្នុង layer ដូចគ្នា",
        "apt-get update && apt-get install -y --no-install-recommends pkg && rm -rf /var/lib/apt/lists/* in one RUN; deleting files in a later layer does not shrink the image.",
        "apt-get update && apt-get install -y --no-install-recommends pkg && rm -rf /var/lib/apt/lists/* ក្នុង RUN មួយ៖ ការលុបឯកសារក្នុង layer ក្រោយមិនបង្រួម image ទេ។",
      ),
      sec(
        ".dockerignore",
        ".dockerignore",
        "Exclude .git, node_modules, build output, .env and local data from the build context: it speeds up the upload and keeps secrets out of COPY . .",
        "ដកចេញ .git, node_modules, លទ្ធផល build, .env និងទិន្នន័យក្នុងម៉ាស៊ីនពី build context៖ វាពន្លឿនការផ្ទុកឡើង និងរក្សា secret ពី COPY . .",
      ),
    ],
    ex: {
      code: ".git\nnode_modules\ndist\n.env\n*.log\nDockerfile\ndocker-compose*.yml",
      note: ["A typical .dockerignore for a Node project.", ".dockerignore ធម្មតាសម្រាប់គម្រោង Node។"],
    },
    refs: ["dockerfile-best-practices", "multi-stage", "build-cache"],
    related: ["docker-multi-stage-build-reference", "docker-alpine-vs-slim-vs-distroless", "docker-development-best-practices"],
    kw: "dockerignore",
  },
  "docker-ci-cd-reference": {
    en: "Docker CI/CD Reference",
    kh: "ឯកសារយោង Docker CI/CD",
    ov: [
      "A Docker pipeline builds an image from a commit, tests it, tags it, pushes it to a registry and deploys that exact image. The image, not the source, is the artifact that moves between environments.",
      "pipeline Docker build image ពី commit សាកល្បងវា ដាក់ tag push ទៅ registry ហើយ deploy image ពិតប្រាកដនោះ។ image មិនមែនកូដប្រភពទេ ជា artifact ដែលផ្លាស់ទីរវាងបរិស្ថាន។",
    ],
    use: [
      "Use it to design tags, caching, scanning and credentials handling in CI.",
      "ប្រើវាដើម្បីរចនា tag, caching, ការស្កេន និងការគ្រប់គ្រងព័ត៌មានសម្ងាត់ក្នុង CI។",
    ],
    limit: [
      "Examples use GitHub Actions; GitLab CI, Jenkins, Azure DevOps, Bitbucket and CircleCI follow the same steps with different syntax.",
      "ឧទាហរណ៍ប្រើ GitHub Actions៖ GitLab CI, Jenkins, Azure DevOps, Bitbucket និង CircleCI ធ្វើតាមជំហានដូចគ្នាដោយវាក្យសម្ព័ន្ធខុសគ្នា។",
    ],
    secs: [
      sec(
        "Tag with the commit",
        "Tag ជាមួយ commit",
        "Tag every build with the commit SHA (and a version on release) so a deployment can be traced and rolled back. Do not deploy a moving tag such as latest.",
        "Tag គ្រប់ build ជាមួយ SHA របស់ commit (និងកំណែពេលចេញផ្សាយ) ដើម្បីតាមដាន និង rollback ការ deploy បាន។ កុំ deploy tag ដែលផ្លាស់ទីដូចជា latest។",
      ),
      sec(
        "Credentials",
        "ព័ត៌មានសម្ងាត់",
        "Store registry tokens in the CI secret store, log in with --password-stdin or the platform's login action, scope tokens to push only, and prefer short-lived OIDC credentials for cloud registries. Pin third-party actions to a commit SHA.",
        "រក្សាទុក token registry ក្នុងកន្លែងរក្សា secret របស់ CI ចូលដោយ --password-stdin ឬ login action របស់វេទិកា កំណត់ token ត្រឹម push ហើយពេញចិត្តព័ត៌មានសម្ងាត់ OIDC រយៈពេលខ្លីសម្រាប់ cloud registry។ ខ្ទាស់ action ភាគីទីបីទៅ commit SHA។",
      ),
      sec(
        "Cache, scan, sign",
        "Cache ស្កេន ចុះហត្ថលេខា",
        "Use a build cache backend (type=gha or a registry cache), scan the image before pushing to production tags, and sign or attach provenance and an SBOM.",
        "ប្រើ build cache backend (type=gha ឬ registry cache) ស្កេន image មុន push ទៅ tag production និងចុះហត្ថលេខា ឬភ្ជាប់ provenance និង SBOM។",
      ),
    ],
    ex: {
      code: "- uses: docker/build-push-action@v6\n  with:\n    push: true\n    tags: ghcr.io/${{ github.repository }}:${{ github.sha }}\n    cache-from: type=gha\n    cache-to: type=gha,mode=max",
      note: [
        "Every commit produces an immutable, traceable tag with a shared cache.",
        "គ្រប់ commit បង្កើត tag ដែលមិនផ្លាស់ប្តូរ និងអាចតាមដានបានជាមួយ cache ចែករំលែក។",
      ],
    },
    refs: ["github-actions", "buildkit", "docker-scout"],
    related: [
      "docker-github-actions-workflow-generator",
      "docker-image-tagging-strategy-generator",
      "docker-production-deployment-reference",
    ],
    kw: "credentials",
  },
  "docker-production-deployment-reference": {
    en: "Docker Production Deployment Reference",
    kh: "ឯកសារយោង Docker Production Deployment",
    ov: [
      "Running Docker in production means pinned images, health checks, restart policies, resource limits, log rotation, secrets, backups, monitoring and a tested rollback path.",
      "ការដំណើរការ Docker ក្នុង production មានន័យថា image ខ្ទាស់ health check restart policy ដែនកំណត់ធនធាន ការបង្វិល log secret ការបម្រុងទុក ការឃ្លាំមើល និងផ្លូវ rollback ដែលបានសាកល្បង។",
    ],
    use: [
      "Use it as the review list before the first production deploy and after an incident.",
      "ប្រើវាជាបញ្ជីពិនិត្យមុន deploy production ដំបូង និងក្រោយឧប្បត្តិហេតុ។",
    ],
    limit: [
      "Single-host Compose is fine for small services; it has no automatic failover. Use Swarm or Kubernetes when you need rescheduling across hosts.",
      "Compose លើ host តែមួយល្អសម្រាប់ service តូច៖ វាគ្មាន failover ស្វ័យប្រវត្តិទេ។ ប្រើ Swarm ឬ Kubernetes ពេលត្រូវការកំណត់ពេលវេលាឡើងវិញឆ្លង host។",
    ],
    secs: [
      sec(
        "Before the first deploy",
        "មុន deploy ដំបូង",
        "Pin versions, set restart: unless-stopped, add healthcheck, set memory and cpu limits, cap logs, run as non-root, bind internal services to 127.0.0.1 or an internal network and publish only the reverse proxy.",
        "ខ្ទាស់កំណែ កំណត់ restart: unless-stopped បន្ថែម healthcheck កំណត់ដែនកំណត់ memory និង cpu កំណត់ log ដំណើរការជា non-root ចង service ខាងក្នុងទៅ 127.0.0.1 ឬ network ខាងក្នុង ហើយ publish តែ reverse proxy។",
      ),
      sec(
        "Deploy and roll back",
        "Deploy និង rollback",
        "Deploy by immutable tag, wait for health (docker compose up -d --wait), keep the previous tag, and roll back by redeploying it. For a zero-downtime change run two versions side by side behind a proxy.",
        "Deploy ដោយ tag ដែលមិនផ្លាស់ប្តូរ រង់ចាំសុខភាព (docker compose up -d --wait) រក្សា tag មុន ហើយ rollback ដោយ deploy វាឡើងវិញ។ សម្រាប់ការផ្លាស់ប្តូរគ្មាន downtime ដំណើរការពីរកំណែក្បែរគ្នាក្រោយ proxy។",
      ),
      sec(
        "Operate",
        "ប្រតិបត្តិការ",
        "Monitor container state, restart counts, disk (docker system df) and logs; back up volumes and test the restore; patch the host and rebuild images regularly.",
        "ឃ្លាំមើលស្ថានភាព container ចំនួនចាប់ផ្តើមឡើងវិញ ថាស (docker system df) និង log៖ បម្រុងទុក volume និងសាកល្បងការស្តារ៖ patch host និង rebuild image ជាប្រចាំ។",
      ),
    ],
    ex: {
      code: "docker compose pull\ndocker compose config -q\ndocker compose up -d --wait\ndocker compose ps",
      note: ["Pull, validate, start and wait for health, then check the result.", "ទាញ ផ្ទៀងផ្ទាត់ ចាប់ផ្តើម ហើយរង់ចាំសុខភាព បន្ទាប់មកពិនិត្យលទ្ធផល។"],
    },
    refs: ["compose-cli", "engine-security", "logging", "resource-constraints"],
    related: ["docker-production-best-practices", "docker-production-deployment-generator", "docker-rollback-script-generator"],
    kw: "rollback",
  },
  "docker-offline-deployment-reference": {
    en: "Docker Offline Deployment Reference",
    kh: "ឯកសារយោង Docker Offline Deployment",
    ov: [
      "An air-gapped host cannot reach Docker Hub or the package repositories. You move the Docker packages and the images on removable media or through an internal registry.",
      "host ដែលដាច់ពីអ៊ីនធឺណិតមិនអាចទៅដល់ Docker Hub ឬ repository កញ្ចប់បានទេ។ អ្នកផ្លាស់ទីកញ្ចប់ Docker និង image តាមមេឌៀចល័ត ឬ registry ខាងក្នុង។",
    ],
    use: [
      "Use it to plan installation, image transfer and updates without internet access.",
      "ប្រើវាដើម្បីរៀបចំការដំឡើង ការផ្ទេរ image និងការធ្វើបច្ចុប្បន្នភាពដោយគ្មានអ៊ីនធឺណិត។",
    ],
    limit: [
      "Verify checksums and signatures on a connected machine before transfer. Images carry their own OS packages, so patch by rebuilding and moving a new image.",
      "ផ្ទៀងផ្ទាត់ checksum និងហត្ថលេខាលើម៉ាស៊ីនដែលភ្ជាប់មុនផ្ទេរ។ Image មានកញ្ចប់ OS ផ្ទាល់ខ្លួន ដូច្នេះ patch ដោយ rebuild និងផ្លាស់ទី image ថ្មី។",
    ],
    secs: [
      sec(
        "Engine packages",
        "កញ្ចប់ Engine",
        "Download the .deb/.rpm packages (docker-ce, docker-ce-cli, containerd.io, docker-buildx-plugin, docker-compose-plugin) for your exact distribution and architecture, or the static binaries tarball from download.docker.com/linux/static/stable/.",
        "ទាញយកកញ្ចប់ .deb/.rpm (docker-ce, docker-ce-cli, containerd.io, docker-buildx-plugin, docker-compose-plugin) សម្រាប់ការចែកចាយ និង architecture ពិតប្រាកដរបស់អ្នក ឬ tarball binary static ពី download.docker.com/linux/static/stable/។",
      ),
      sec(
        "Images",
        "Image",
        "docker save -o app.tar app:1.4.2 on a connected host, move the file with a sha256sum, then docker load -i app.tar on the offline host. Alternatively run a private registry inside the network and push to it.",
        "docker save -o app.tar app:1.4.2 លើ host ដែលភ្ជាប់ ផ្លាស់ទីឯកសារជាមួយ sha256sum បន្ទាប់មក docker load -i app.tar លើ host ដែលគ្មានអ៊ីនធឺណិត។ ជាជម្រើស ដំណើរការ registry ឯកជនក្នុងបណ្តាញ ហើយ push ទៅវា។",
      ),
      sec(
        "Base images and architecture",
        "Base image និង architecture",
        "Save the base images of every Dockerfile too, and save the right platform (docker pull --platform linux/amd64) because the offline host's architecture may differ from your laptop.",
        "រក្សាទុក base image នៃគ្រប់ Dockerfile ផងដែរ ហើយរក្សាទុក platform ត្រឹមត្រូវ (docker pull --platform linux/amd64) ព្រោះ architecture របស់ host ក្រៅអ៊ីនធឺណិតអាចខុសពីកុំព្យូទ័រយួរដៃរបស់អ្នក។",
      ),
    ],
    ex: {
      code: "docker pull --platform linux/amd64 nginx:1.27-alpine\ndocker save nginx:1.27-alpine | gzip > nginx.tar.gz\nsha256sum nginx.tar.gz > nginx.tar.gz.sha256\n# offline host:\nsha256sum -c nginx.tar.gz.sha256 && gunzip -c nginx.tar.gz | docker load",
      note: ["The checksum is verified before the image is loaded.", "checksum ត្រូវបានផ្ទៀងផ្ទាត់មុន load image។"],
    },
    refs: ["install", "oci-image-spec"],
    related: ["docker-offline-installation-guide-generator", "docker-offline-image-transfer-script-generator", "docker-registry-reference"],
    kw: "static",
  },
};
