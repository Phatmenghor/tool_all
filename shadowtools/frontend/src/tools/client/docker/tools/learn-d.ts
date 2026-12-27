/* Reference pages, part 4: comparison pages ("vs") and best practices. */
import { same, sec, type RefDef } from "../core/c-learn";

const H = (a: string, b: string): [string, string] => [a, b];

export const REFS_D: Record<string, RefDef> = {
  "docker-vs-virtual-machine": {
    en: "Docker vs Virtual Machine",
    kh: "Docker ធៀបនឹងម៉ាស៊ីននិម្មិត",
    ov: [
      "A virtual machine emulates hardware and runs a full guest operating system. A container is a process isolated by the host kernel and shares that kernel.",
      "ម៉ាស៊ីននិម្មិត emulate ផ្នែករឹង ហើយដំណើរការប្រព័ន្ធប្រតិបត្តិការ guest ពេញលេញ។ Container គឺជាដំណើរការដែលដាច់ដោយឡែកដោយ kernel របស់ host ហើយចែករំលែក kernel នោះ។",
    ],
    use: ["Use it to decide between a container and a VM for a workload.", "ប្រើវាដើម្បីសម្រេចរវាង container និង VM សម្រាប់បន្ទុកការងារ។"],
    limit: [
      "Startup and size figures vary by workload, so none are given here. Containers isolate less strongly than VMs; many production setups run containers inside VMs.",
      "តួលេខចាប់ផ្តើម និងទំហំប្រែប្រួលតាមបន្ទុកការងារ ដូច្នេះមិនផ្តល់នៅទីនេះទេ។ Container ដាច់ដោយឡែកខ្សោយជាង VM៖ ការរៀបចំ production ជាច្រើនដំណើរការ container ក្នុង VM។",
    ],
    secs: [
      sec(
        "Kernel",
        "Kernel",
        "A VM brings its own kernel, so it can run a different operating system. Containers need a compatible kernel: Linux containers need a Linux kernel (Docker Desktop provides one in a VM on macOS and Windows).",
        "VM នាំ kernel ផ្ទាល់ខ្លួន ដូច្នេះវាអាចដំណើរការប្រព័ន្ធប្រតិបត្តិការផ្សេង។ Container ត្រូវការ kernel ដែលត្រូវគ្នា៖ Linux container ត្រូវការ Linux kernel (Docker Desktop ផ្តល់មួយក្នុង VM លើ macOS និង Windows)។",
      ),
      sec(
        "Security boundary",
        "ព្រំដែនសុវត្ថិភាព",
        "A hypervisor boundary is narrower than a shared-kernel boundary. For untrusted code use a VM, gVisor or Kata Containers, and still drop privileges inside.",
        "ព្រំដែន hypervisor តូចជាងព្រំដែន kernel ចែករំលែក។ សម្រាប់កូដដែលមិនទុកចិត្តប្រើ VM, gVisor ឬ Kata Containers ហើយនៅតែដកសិទ្ធិខាងក្នុង។",
      ),
    ],
    ex: {
      code: "VM:         app + libs + guest OS + kernel  ->  hypervisor  ->  hardware\nContainer:  app + libs              ->  container runtime -> host kernel -> hardware",
      note: ["The container stack has one kernel fewer.", "ជង់ container មាន kernel តិចជាងមួយ។"],
    },
    table: {
      title: ["Comparison", "ការប្រៀបធៀប"],
      head: [H("Aspect", "ទិដ្ឋភាព"), same("Docker container"), H("Virtual machine", "ម៉ាស៊ីននិម្មិត")],
      rows: [
        [H("Kernel", "Kernel"), H("shared with the host", "ចែករំលែកជាមួយ host"), H("own guest kernel", "kernel guest ផ្ទាល់ខ្លួន")],
        [H("Isolation", "ភាពដាច់ដោយឡែក"), H("namespaces and cgroups", "namespace និង cgroup"), H("hypervisor", "hypervisor")],
        [H("Unit", "ឯកតា"), H("image (layers)", "image (layer)"), H("disk image", "disk image")],
        [H("Other OS", "OS ផ្សេង"), H("same kernel family only", "តែក្រុម kernel ដូចគ្នា"), H("any supported OS", "OS ណាមួយដែលគាំទ្រ")],
        [
          H("Typical use", "ការប្រើធម្មតា"),
          H("packaging apps and services", "វេចខ្ចប់កម្មវិធី និង service"),
          H("whole machines, strong isolation", "ម៉ាស៊ីនទាំងមូល ភាពដាច់ដោយឡែករឹងមាំ"),
        ],
      ],
    },
    refs: ["engine-security"],
    urls: [["What is a container?", "https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-a-container/"]],
    related: ["docker-reference", "docker-security-reference", "docker-vs-kubernetes"],
    kw: "hypervisor",
  },
  "docker-vs-podman": {
    en: "Docker vs Podman",
    kh: "Docker ធៀបនឹង Podman",
    ov: [
      "Both run OCI containers from OCI images. Docker uses a central daemon (dockerd); Podman is daemonless, runs rootless by default and has a mostly compatible CLI.",
      "ទាំងពីរដំណើរការ OCI container ពី OCI image។ Docker ប្រើ daemon កណ្តាល (dockerd)៖ Podman គ្មាន daemon ដំណើរការ rootless ជាលំនាំដើម និង CLI ដែលភាគច្រើនត្រូវគ្នា។",
    ],
    use: [
      "Use it when choosing an engine, or when scripts written for Docker must run on Podman.",
      "ប្រើវាពេលជ្រើស engine ឬពេលស្គ្រីបដែលសរសេរសម្រាប់ Docker ត្រូវដំណើរការលើ Podman។",
    ],
    limit: [
      "Compatibility is high but not complete: docker.sock-based tools, some Compose features and Swarm differ. Test your workflow on both.",
      "ភាពត្រូវគ្នាខ្ពស់ ប៉ុន្តែមិនពេញលេញ៖ ឧបករណ៍ផ្អែកលើ docker.sock លក្ខណៈ Compose ខ្លះ និង Swarm ខុសគ្នា។ សាកល្បងលំហូរការងារលើទាំងពីរ។",
    ],
    secs: [
      sec(
        "Architecture",
        "ស្ថាបត្យកម្ម",
        "Docker: client to dockerd to containerd to runc. Podman: the CLI starts containers directly through conmon and an OCI runtime; pods group containers like Kubernetes pods.",
        "Docker៖ client ទៅ dockerd ទៅ containerd ទៅ runc។ Podman៖ CLI ចាប់ផ្តើម container ដោយផ្ទាល់តាម conmon និង OCI runtime៖ pod ដាក់ container ជាក្រុមដូច pod របស់ Kubernetes។",
      ),
      sec(
        "Compose and aliases",
        "Compose និង alias",
        "podman compose (or the docker-compose binary against Podman's socket) runs Compose files; alias docker=podman works for common commands. Podman can generate Kubernetes YAML (podman kube generate).",
        "podman compose (ឬ binary docker-compose ទល់នឹង socket របស់ Podman) ដំណើរការឯកសារ Compose៖ alias docker=podman ដំណើរការសម្រាប់ពាក្យបញ្ជាទូទៅ។ Podman អាចបង្កើត Kubernetes YAML (podman kube generate)។",
      ),
    ],
    ex: {
      code: "docker run --rm -p 8080:80 nginx:1.27-alpine\npodman run --rm -p 8080:80 docker.io/library/nginx:1.27-alpine",
      note: [
        "Same flags; Podman wants the full registry name unless short-name resolution is configured.",
        "ទង់ដូចគ្នា៖ Podman ចង់បានឈ្មោះ registry ពេញ លុះត្រាតែកំណត់ short-name resolution។",
      ],
    },
    table: {
      title: ["Comparison", "ការប្រៀបធៀប"],
      head: [H("Aspect", "ទិដ្ឋភាព"), same("Docker"), same("Podman")],
      rows: [
        [H("Daemon", "Daemon"), H("yes (dockerd)", "មាន (dockerd)"), H("no", "គ្មាន")],
        [H("Rootless", "Rootless"), H("optional mode", "របៀបស្រេចចិត្ត"), H("default for normal users", "លំនាំដើមសម្រាប់ user ធម្មតា")],
        [H("Image format", "ទម្រង់ image"), same("OCI"), same("OCI")],
        [
          H("Compose", "Compose"),
          H("docker compose (plugin)", "docker compose (plugin)"),
          H("podman compose / compatibility socket", "podman compose / socket ត្រូវគ្នា"),
        ],
        [H("Swarm", "Swarm"), H("yes", "មាន"), H("no", "គ្មាន")],
        [H("Desktop app", "កម្មវិធី Desktop"), same("Docker Desktop"), same("Podman Desktop")],
      ],
    },
    refs: ["podman", "rootless", "oci-image-spec"],
    related: ["docker-rootless-mode-reference", "docker-oci-image-reference", "docker-vs-kubernetes"],
    kw: "conmon",
  },
  "docker-vs-kubernetes": {
    en: "Docker vs Kubernetes",
    kh: "Docker ធៀបនឹង Kubernetes",
    ov: [
      "Docker builds and runs containers on one host. Kubernetes schedules and heals containers across a cluster of machines. They solve different layers and are used together.",
      "Docker build និងដំណើរការ container លើ host តែមួយ។ Kubernetes កំណត់ពេលវេលា និងព្យាបាល container ឆ្លងចង្កោមម៉ាស៊ីន។ ពួកវាដោះស្រាយស្រទាប់ផ្សេងគ្នា ហើយប្រើជាមួយគ្នា។",
    ],
    use: [
      "Use it to decide whether one host with Compose is enough or you need a cluster.",
      "ប្រើវាដើម្បីសម្រេចថា host តែមួយជាមួយ Compose គ្រប់គ្រាន់ ឬត្រូវការចង្កោម។",
    ],
    limit: [
      "Kubernetes adds real operational cost; many services run well on one or two hosts. Kubernetes runs OCI images through containerd or CRI-O, not through dockerd.",
      "Kubernetes បន្ថែមថ្លៃប្រតិបត្តិការពិតប្រាកដ៖ service ជាច្រើនដំណើរការល្អលើ host មួយ ឬពីរ។ Kubernetes ដំណើរការ OCI image តាម containerd ឬ CRI-O មិនមែនតាម dockerd ទេ។",
    ],
    secs: [
      sec(
        "What Kubernetes adds",
        "អ្វីដែល Kubernetes បន្ថែម",
        "Scheduling across nodes, self-healing, rolling updates and rollbacks, service discovery, autoscaling, and a large API for storage, ingress and policies.",
        "ការកំណត់ពេលវេលាឆ្លង node ការព្យាបាលខ្លួនឯង ការធ្វើបច្ចុប្បន្នភាព និង rollback ជាបន្តបន្ទាប់ service discovery autoscaling និង API ធំសម្រាប់ storage ingress និងគោលនយោបាយ។",
      ),
      sec(
        "Same images",
        "Image ដូចគ្នា",
        "An image built with Docker runs unchanged on Kubernetes. The deployment description changes from a Compose file to Deployment, Service and Ingress manifests (or a Helm chart).",
        "image ដែល build ដោយ Docker ដំណើរការមិនផ្លាស់ប្តូរលើ Kubernetes។ ការពិពណ៌នាការ deploy ផ្លាស់ប្តូរពីឯកសារ Compose ទៅ manifest Deployment, Service និង Ingress (ឬ Helm chart)។",
      ),
    ],
    ex: {
      code: "Compose:    services.web.deploy.replicas: 3\nKubernetes: Deployment.spec.replicas: 3 (+ a Service in front)",
      note: ["The same idea, expressed at two different levels of machinery.", "គំនិតដូចគ្នា បង្ហាញក្នុងកម្រិតយន្តការពីរផ្សេងគ្នា។"],
    },
    table: {
      title: ["Comparison", "ការប្រៀបធៀប"],
      head: [H("Aspect", "ទិដ្ឋភាព"), same("Docker (Compose)"), same("Kubernetes")],
      rows: [
        [H("Scope", "វិសាលភាព"), H("one host", "host មួយ"), H("cluster", "ចង្កោម")],
        [
          H("Self-healing", "ព្យាបាលខ្លួនឯង"),
          H("restart policy only", "តែ restart policy"),
          H("reschedules on other nodes", "កំណត់ពេលវេលាលើ node ផ្សេង"),
        ],
        [H("Config format", "ទម្រង់ការកំណត់"), same("compose.yaml"), H("YAML manifests, Helm", "YAML manifest, Helm")],
        [H("Learning curve", "ខ្សែកោងការរៀន"), H("small", "តូច"), H("large", "ធំ")],
        [
          H("Best for", "ល្អបំផុតសម្រាប់"),
          H("development, small production", "ការអភិវឌ្ឍ production តូច"),
          H("many services, many nodes", "service ច្រើន node ច្រើន"),
        ],
      ],
    },
    refs: ["kubernetes", "helm", "compose-spec"],
    related: ["docker-compose-vs-kubernetes", "docker-compose-vs-docker-swarm", "docker-vs-podman"],
    kw: "Helm",
  },
  "docker-compose-vs-kubernetes": {
    en: "Docker Compose vs Kubernetes",
    kh: "Docker Compose ធៀបនឹង Kubernetes",
    ov: [
      "Compose describes a multi-container application for one Docker host in one short file. Kubernetes describes desired state for a cluster using many resource types.",
      "Compose ពិពណ៌នាកម្មវិធីច្រើន container សម្រាប់ host Docker មួយក្នុងឯកសារខ្លីមួយ។ Kubernetes ពិពណ៌នាស្ថានភាពដែលចង់បានសម្រាប់ចង្កោមដោយប្រើប្រភេទធនធានជាច្រើន។",
    ],
    use: [
      "Use it to map a Compose service to Kubernetes objects before migrating.",
      "ប្រើវាដើម្បីផ្គូផ្គង service របស់ Compose ទៅវត្ថុ Kubernetes មុនផ្ទេរ។",
    ],
    limit: [
      "The mapping is conceptual; automatic converters (Kompose) produce a starting point that needs review of storage, secrets and ingress.",
      "ការផ្គូផ្គងជាគំនិត៖ ឧបករណ៍បម្លែងស្វ័យប្រវត្តិ (Kompose) ផលិតចំណុចចាប់ផ្តើមដែលត្រូវពិនិត្យ storage, secret និង ingress។",
    ],
    secs: [
      sec(
        "Concept map",
        "ផែនទីគំនិត",
        "A Compose service becomes a Deployment plus a Service; ports become Service or Ingress rules; volumes become PersistentVolumeClaims; environment and secrets become ConfigMaps and Secrets; healthcheck becomes probes.",
        "service របស់ Compose ក្លាយជា Deployment បូក Service៖ ports ក្លាយជាច្បាប់ Service ឬ Ingress៖ volumes ក្លាយជា PersistentVolumeClaim៖ environment និង secrets ក្លាយជា ConfigMap និង Secret៖ healthcheck ក្លាយជា probe។",
      ),
      sec(
        "What does not map",
        "អ្វីដែលមិនផ្គូផ្គង",
        "depends_on ordering has no direct equivalent (use readiness probes and init containers). build: does not exist; Kubernetes pulls prebuilt images.",
        "លំដាប់ depends_on គ្មានសមមូលដោយផ្ទាល់ (ប្រើ readiness probe និង init container)។ build: មិនមាន៖ Kubernetes ទាញ image ដែល build រួច។",
      ),
    ],
    ex: {
      code: 'services:\n  web:\n    image: nginx:1.27-alpine\n    ports: ["8080:80"]\n# ->  Deployment(web, image nginx:1.27-alpine) + Service(port 8080 -> 80)',
      note: ["One short service becomes two Kubernetes objects.", "service ខ្លីមួយក្លាយជាវត្ថុ Kubernetes ពីរ។"],
    },
    table: {
      title: ["Mapping", "ការផ្គូផ្គង"],
      head: [same("Compose"), same("Kubernetes")],
      rows: [
        [same("services.<name>"), same("Deployment + Service")],
        [same("ports"), same("Service / Ingress")],
        [same("volumes"), same("PersistentVolumeClaim")],
        [same("environment / env_file"), same("ConfigMap / Secret")],
        [same("healthcheck"), same("livenessProbe / readinessProbe")],
        [same("deploy.resources"), same("resources.requests / limits")],
        [same("restart"), same("restartPolicy (Pod)")],
      ],
    },
    refs: ["compose-spec", "kubernetes", "helm"],
    related: ["docker-vs-kubernetes", "docker-compose-specification-reference", "docker-compose-vs-docker-swarm"],
    kw: "Deployment",
  },
  "docker-compose-vs-docker-swarm": {
    en: "Docker Compose vs Docker Swarm",
    kh: "Docker Compose ធៀបនឹង Docker Swarm",
    ov: [
      "Compose runs a project on one host with docker compose up. Swarm runs services across several hosts with docker stack deploy and keeps the replicas alive.",
      "Compose ដំណើរការគម្រោងលើ host មួយជាមួយ docker compose up។ Swarm ដំណើរការ service ឆ្លង host ច្រើនជាមួយ docker stack deploy ហើយរក្សា replica ឱ្យរស់។",
    ],
    use: [
      "Use it to know which keys a stack file honours and when to leave one host.",
      "ប្រើវាដើម្បីដឹងថាគន្លឹះណាដែលឯកសារ stack គោរព និងពេលណាត្រូវចាកចេញពី host តែមួយ។",
    ],
    limit: [
      "A Compose file can usually be deployed as a stack, but build, container_name, depends_on and restart are ignored by docker stack deploy.",
      "ឯកសារ Compose ជាធម្មតាអាច deploy ជា stack ប៉ុន្តែ build, container_name, depends_on និង restart ត្រូវបានមិនអើពើដោយ docker stack deploy។",
    ],
    secs: [
      sec(
        "Same file, different engine",
        "ឯកសារដូចគ្នា engine ផ្សេង",
        "Swarm reads the deploy: section (replicas, update_config, placement, resources, restart_policy). Plain docker compose up uses only some of it (replicas, resources).",
        "Swarm អានផ្នែក deploy: (replicas, update_config, placement, resources, restart_policy)។ docker compose up ធម្មតាប្រើតែផ្នែកខ្លះ (replicas, resources)។",
      ),
      sec(
        "Images must be prebuilt",
        "Image ត្រូវ build ជាមុន",
        "Nodes pull images from a registry, so push the image first and use docker stack deploy --with-registry-auth for private registries.",
        "Node ទាញ image ពី registry ដូច្នេះ push image ជាមុន ហើយប្រើ docker stack deploy --with-registry-auth សម្រាប់ registry ឯកជន។",
      ),
    ],
    ex: {
      code: "docker compose up -d --wait\ndocker stack deploy -c compose.yaml --with-registry-auth mystack",
      note: [
        "The first runs on this host; the second schedules the services on the swarm.",
        "ទីមួយដំណើរការលើ host នេះ៖ ទីពីរកំណត់ពេលវេលា service លើ swarm។",
      ],
    },
    table: {
      title: ["Comparison", "ការប្រៀបធៀប"],
      head: [H("Aspect", "ទិដ្ឋភាព"), same("Compose"), same("Swarm")],
      rows: [
        [H("Hosts", "Host"), H("one", "មួយ"), H("many", "ច្រើន")],
        [H("Command", "ពាក្យបញ្ជា"), same("docker compose up"), same("docker stack deploy")],
        [H("build:", "build:"), H("supported", "គាំទ្រ"), H("ignored", "មិនអើពើ")],
        [H("depends_on", "depends_on"), H("supported", "គាំទ្រ"), H("ignored", "មិនអើពើ")],
        [H("Rolling updates", "ការធ្វើបច្ចុប្បន្នភាពជាបន្តបន្ទាប់"), H("no", "ទេ"), H("yes (update_config)", "បាទ/ចាស (update_config)")],
        [H("Secrets", "Secrets"), H("file-based", "ផ្អែកលើឯកសារ"), H("encrypted in Raft", "អ៊ិនគ្រីបក្នុង Raft")],
      ],
    },
    refs: ["swarm", "compose-file", "compose-cli"],
    related: ["docker-swarm-reference", "docker-swarm-stack-validator", "docker-compose-vs-kubernetes"],
    kw: "stack",
  },
  "docker-named-volume-vs-bind-mount": {
    en: "Docker Named Volume vs Bind Mount",
    kh: "Docker Named Volume ធៀបនឹង Bind Mount",
    ov: [
      "A named volume is storage created and managed by Docker. A bind mount maps an existing host file or directory into the container.",
      "named volume គឺជាកន្លែងផ្ទុកដែលបង្កើត និងគ្រប់គ្រងដោយ Docker។ bind mount ផ្គូផ្គងឯកសារ ឬថតរបស់ host ដែលមានស្រាប់ចូល container។",
    ],
    use: [
      "Use it to choose storage for a database (volume) or for live source code (bind mount).",
      "ប្រើវាដើម្បីជ្រើសកន្លែងផ្ទុកសម្រាប់មូលដ្ឋានទិន្នន័យ (volume) ឬកូដប្រភពផ្ទាល់ (bind mount)។",
    ],
    limit: [
      "Bind mounts expose the host path to the container (a writable bind of / or the Docker socket is dangerous). On macOS and Windows bind mounts cross a VM boundary and are slower.",
      "bind mount បង្ហាញផ្លូវ host ទៅ container (bind សរសេរបាននៃ / ឬ Docker socket គ្រោះថ្នាក់)។ លើ macOS និង Windows bind mount កាត់ព្រំដែន VM ហើយយឺតជាង។",
    ],
    secs: [
      sec(
        "Rule of thumb",
        "ច្បាប់ប្រមាណ",
        "Use a named volume for data the container owns (databases, uploads). Use a bind mount for files you edit on the host (source code in development, a read-only config file).",
        "ប្រើ named volume សម្រាប់ទិន្នន័យដែល container ជាម្ចាស់ (មូលដ្ឋានទិន្នន័យ ការផ្ទុកឡើង)។ ប្រើ bind mount សម្រាប់ឯកសារដែលអ្នកកែលើ host (កូដប្រភពពេលអភិវឌ្ឍ ឯកសារ config អានតែប៉ុណ្ណោះ)។",
      ),
      sec(
        "Permissions",
        "សិទ្ធិ",
        "A new named volume is initialised from the image's content at the mount path and takes its ownership. A bind mount keeps the host's owner and mode, which often causes 'permission denied' for a non-root container user; on SELinux hosts add :z or :Z.",
        "named volume ថ្មីត្រូវបាន initialise ពីមាតិកា image នៅផ្លូវ mount ហើយយកម្ចាស់របស់វា។ bind mount រក្សាម្ចាស់ និងមូដរបស់ host ដែលញឹកញាប់បង្កឱ្យ 'permission denied' សម្រាប់ user container ដែលមិនមែន root៖ លើ host SELinux បន្ថែម :z ឬ :Z។",
      ),
    ],
    ex: {
      code: 'docker run -d -v pgdata:/var/lib/postgresql/data postgres:17-alpine          # named volume\ndocker run -d -v "$PWD/conf/nginx.conf:/etc/nginx/nginx.conf:ro" nginx:1.27-alpine   # bind mount',
      note: [
        "The bind mount is read-only (:ro) so the container cannot change the host file.",
        "bind mount ជា read-only (:ro) ដូច្នេះ container មិនអាចផ្លាស់ប្តូរឯកសារ host។",
      ],
    },
    table: {
      title: ["Comparison", "ការប្រៀបធៀប"],
      head: [H("Aspect", "ទិដ្ឋភាព"), same("Named volume"), same("Bind mount")],
      rows: [
        [H("Managed by", "គ្រប់គ្រងដោយ"), same("Docker"), H("you (host path)", "អ្នក (ផ្លូវ host)")],
        [
          H("Backup", "ការបម្រុងទុក"),
          H("docker run + tar, or driver tools", "docker run + tar ឬឧបករណ៍ driver"),
          H("copy the host directory", "ចម្លងថត host"),
        ],
        [H("Portable", "ចល័ត"), H("yes (path independent)", "បាទ/ចាស (មិនអាស្រ័យផ្លូវ)"), H("no (depends on host path)", "ទេ (អាស្រ័យលើផ្លូវ host)")],
        [
          H("Initial content", "មាតិកាដំបូង"),
          H("copied from the image", "ចម្លងពី image"),
          H("host content hides the image's", "មាតិកា host លាក់របស់ image"),
        ],
        [H("Speed on Mac/Windows", "ល្បឿនលើ Mac/Windows"), H("fast", "លឿន"), H("slower", "យឺតជាង")],
      ],
    },
    refs: ["volumes", "bind-mounts"],
    related: ["docker-volume-reference", "docker-volume-mount-error-analyzer", "docker-selinux-setup-generator"],
    kw: "ownership",
  },
  "docker-bridge-vs-host-network": {
    en: "Docker Bridge vs Host Network",
    kh: "Docker Bridge Network ធៀបនឹង Host Network",
    ov: [
      "With bridge, a container gets its own network namespace and IP and ports are published with -p. With host, the container shares the host's network stack and needs no publishing.",
      "ជាមួយ bridge container ទទួល network namespace និង IP ផ្ទាល់ខ្លួន ហើយច្រកត្រូវបាន publish ដោយ -p។ ជាមួយ host container ចែករំលែក network stack របស់ host ហើយមិនត្រូវការ publish។",
    ],
    use: [
      "Use it to choose a network mode for a service and to understand why -p is ignored with host.",
      "ប្រើវាដើម្បីជ្រើសរបៀបបណ្តាញសម្រាប់ service និងយល់ពីមូលហេតុដែល -p ត្រូវបានមិនអើពើជាមួយ host។",
    ],
    limit: [
      "--network host removes network isolation and can clash with ports already used on the host. On Docker Desktop the host is the Linux VM, so it is limited; check the Docker Desktop docs for host networking support.",
      "--network host ដកភាពដាច់ដោយឡែកបណ្តាញ ហើយអាចប៉ះទង្គិចជាមួយច្រកដែល host ប្រើរួច។ លើ Docker Desktop host គឺ VM Linux ដូច្នេះមានកំណត់៖ ពិនិត្យឯកសារ Docker Desktop សម្រាប់ការគាំទ្រ host networking។",
    ],
    secs: [
      sec(
        "Isolation",
        "ភាពដាច់ដោយឡែក",
        "bridge isolates the container and exposes only the ports you publish; containers on a user-defined bridge reach each other by name. host exposes every port the process opens directly on the host.",
        "bridge ញែក container ហើយបង្ហាញតែច្រកដែលអ្នក publish៖ container លើ bridge ដែលកំណត់ដោយអ្នកប្រើចូលដល់គ្នាតាមឈ្មោះ។ host បង្ហាញគ្រប់ច្រកដែលដំណើរការបើកដោយផ្ទាល់លើ host។",
      ),
      sec(
        "When host is used",
        "ពេលប្រើ host",
        "Services that need many dynamic ports, very low network overhead or the host's real interfaces (some monitoring agents, DHCP or mDNS tools). Prefer bridge for ordinary web services.",
        "service ដែលត្រូវការច្រកថាមវន្តច្រើន ឧបករណ៍បណ្តាញខ្សែបន្ទាប់តិចតួចបំផុត ឬ interface ពិតរបស់ host (ភ្នាក់ងារឃ្លាំមើលខ្លះ ឧបករណ៍ DHCP ឬ mDNS)។ ពេញចិត្ត bridge សម្រាប់ service វ៉ិបធម្មតា។",
      ),
    ],
    ex: {
      code: "docker run -d -p 8080:80 nginx:1.27-alpine        # bridge: host 8080 -> container 80\ndocker run -d --network host nginx:1.27-alpine     # host: nginx listens on host port 80 itself",
      note: [
        "With host networking -p is ignored and port 80 of the host must be free.",
        "ជាមួយ host networking -p ត្រូវបានមិនអើពើ ហើយច្រក 80 របស់ host ត្រូវទំនេរ។",
      ],
    },
    table: {
      title: ["Comparison", "ការប្រៀបធៀប"],
      head: [H("Aspect", "ទិដ្ឋភាព"), same("bridge"), same("host")],
      rows: [
        [H("Own IP", "IP ផ្ទាល់ខ្លួន"), H("yes", "មាន"), H("no (host's)", "គ្មាន (របស់ host)")],
        [H("Port publishing", "ការ publish ច្រក"), H("needed (-p)", "ត្រូវការ (-p)"), H("not used", "មិនប្រើ")],
        [H("Isolation", "ភាពដាច់ដោយឡែក"), H("yes", "មាន"), H("none", "គ្មាន")],
        [
          H("Name resolution", "ការដោះស្រាយឈ្មោះ"),
          H("by name on user-defined bridges", "តាមឈ្មោះលើ bridge ដែលកំណត់ដោយអ្នកប្រើ"),
          H("host's DNS", "DNS របស់ host"),
        ],
        [H("Docker Desktop", "Docker Desktop"), H("fully supported", "គាំទ្រពេញលេញ"), H("limited (VM is the host)", "មានកំណត់ (VM ជា host)")],
      ],
    },
    refs: ["networking"],
    urls: [["Host network driver", "https://docs.docker.com/engine/network/drivers/host/"]],
    related: ["docker-network-reference", "docker-network-driver-reference", "docker-port-binding-error-analyzer"],
    kw: "isolation",
  },
  "docker-cmd-vs-entrypoint": {
    en: "Docker CMD vs ENTRYPOINT",
    kh: "Docker CMD ធៀបនឹង ENTRYPOINT",
    ov: [
      "ENTRYPOINT sets the executable that always runs; CMD sets the default arguments (or the default command when there is no ENTRYPOINT). Arguments after the image name in docker run replace CMD.",
      "ENTRYPOINT កំណត់ executable ដែលតែងតែដំណើរការ៖ CMD កំណត់អាគុយម៉ង់លំនាំដើម (ឬពាក្យបញ្ជាលំនាំដើមពេលគ្មាន ENTRYPOINT)។ អាគុយម៉ង់ក្រោមឈ្មោះ image ក្នុង docker run ជំនួស CMD។",
    ],
    use: ["Use it to decide how a user can override what an image runs.", "ប្រើវាដើម្បីសម្រេចថាអ្នកប្រើអាចបដិសេធអ្វីដែល image ដំណើរការដូចម្តេច។"],
    limit: [
      "Always use the exec (JSON array) form; the shell form wraps the command in /bin/sh -c and signals do not reach your program.",
      "ប្រើទម្រង់ exec (JSON array) ជានិច្ច៖ ទម្រង់ shell រុំពាក្យបញ្ជាក្នុង /bin/sh -c ហើយ signal មិនដល់កម្មវិធីរបស់អ្នកទេ។",
    ],
    secs: [
      sec(
        "Combining",
        "ការបញ្ចូលគ្នា",
        'ENTRYPOINT ["curl"] with CMD ["--help"]: docker run img runs curl --help; docker run img -I https://example.com runs curl -I https://example.com.',
        'ENTRYPOINT ["curl"] ជាមួយ CMD ["--help"]៖ docker run img ដំណើរការ curl --help៖ docker run img -I https://example.com ដំណើរការ curl -I https://example.com។',
      ),
      sec(
        "Overriding",
        "ការបដិសេធ",
        "docker run --entrypoint sh img replaces ENTRYPOINT (useful for debugging); docker run img sh replaces only CMD.",
        "docker run --entrypoint sh img ជំនួស ENTRYPOINT (មានប្រយោជន៍សម្រាប់ debug)៖ docker run img sh ជំនួសតែ CMD។",
      ),
      sec(
        "Entrypoint scripts",
        "ស្គ្រីប entrypoint",
        'A script ENTRYPOINT that prepares configuration should end with exec "$@" so the real process becomes PID 1 and receives signals.',
        'ស្គ្រីប ENTRYPOINT ដែលរៀបចំការកំណត់គួរបញ្ចប់ដោយ exec "$@" ដើម្បីឱ្យដំណើរការពិតក្លាយជា PID 1 ហើយទទួល signal។',
      ),
    ],
    ex: {
      code: 'ENTRYPOINT ["python", "-m", "http.server"]\nCMD ["8000"]\n# docker run img          -> python -m http.server 8000\n# docker run img 9000     -> python -m http.server 9000',
      note: ["ENTRYPOINT is the program, CMD is the changeable argument.", "ENTRYPOINT ជាកម្មវិធី CMD ជាអាគុយម៉ង់ដែលអាចផ្លាស់ប្តូរ។"],
    },
    table: {
      title: ["Comparison", "ការប្រៀបធៀប"],
      head: [H("Aspect", "ទិដ្ឋភាព"), same("CMD"), same("ENTRYPOINT")],
      rows: [
        [H("Purpose", "គោលបំណង"), H("default command or arguments", "ពាក្យបញ្ជា ឬអាគុយម៉ង់លំនាំដើម"), H("fixed executable", "executable ថេរ")],
        [
          H("Replaced by docker run args", "ជំនួសដោយអាគុយម៉ង់ docker run"),
          H("yes", "បាទ/ចាស"),
          H("no (arguments are appended)", "ទេ (អាគុយម៉ង់ត្រូវបានបន្ថែម)"),
        ],
        [H("Override flag", "ទង់បដិសេធ"), H("trailing command", "ពាក្យបញ្ជាខាងចុង"), same("--entrypoint")],
        [H("Last one wins", "ចុងក្រោយឈ្នះ"), H("yes", "បាទ/ចាស"), H("yes", "បាទ/ចាស")],
      ],
    },
    refs: ["dockerfile-reference", "dockerfile-best-practices"],
    related: ["dockerfile-instruction-reference", "docker-container-startup-error-analyzer", "docker-copy-vs-add"],
    kw: "exec",
  },
  "docker-copy-vs-add": {
    en: "Docker COPY vs ADD",
    kh: "Docker COPY ធៀបនឹង ADD",
    ov: [
      "COPY copies files and directories from the build context or another stage. ADD does the same and also fetches URLs and auto-extracts local tar archives.",
      "COPY ចម្លងឯកសារ និងថតពី build context ឬដំណាក់កាលផ្សេង។ ADD ធ្វើដូចគ្នា ហើយក៏ទាញ URL និងពន្លា tar archive ក្នុងម៉ាស៊ីនដោយស្វ័យប្រវត្តិ។",
    ],
    use: [
      "Use it to decide which instruction fits and to avoid ADD for remote files.",
      "ប្រើវាដើម្បីសម្រេចថាសេចក្តីណែនាំណាសមស្រប និងចៀសវាង ADD សម្រាប់ឯកសារពីចម្ងាយ។",
    ],
    limit: [
      "Docker's guidance is to prefer COPY. ADD from a URL gives no checksum verification by default and adds a layer; use --checksum or a RUN with curl and a verified digest.",
      "ការណែនាំរបស់ Docker គឺពេញចិត្ត COPY។ ADD ពី URL មិនផ្ទៀងផ្ទាត់ checksum ជាលំនាំដើមទេ ហើយបន្ថែម layer៖ ប្រើ --checksum ឬ RUN ជាមួយ curl និង digest ដែលបានផ្ទៀងផ្ទាត់។",
    ],
    secs: [
      sec(
        "Default choice",
        "ជម្រើសលំនាំដើម",
        "COPY is explicit and predictable. Use ADD only when you want a local archive extracted into the image (ADD rootfs.tar.xz /) or a Git repository as a source.",
        "COPY ច្បាស់លាស់ និងអាចទាយបាន។ ប្រើ ADD តែពេលអ្នកចង់ពន្លា archive ក្នុងម៉ាស៊ីនចូល image (ADD rootfs.tar.xz /) ឬ Git repository ជាប្រភព។",
      ),
      sec(
        "Remote files",
        "ឯកសារពីចម្ងាយ",
        'Prefer RUN curl -fsSLO URL && echo "SHA256  FILE" | sha256sum -c - in a build stage, or ADD --checksum=sha256:... URL, so a changed download fails the build.',
        'ពេញចិត្ត RUN curl -fsSLO URL && echo "SHA256  FILE" | sha256sum -c - ក្នុងដំណាក់កាល build ឬ ADD --checksum=sha256:... URL ដើម្បីឱ្យការទាញយកដែលផ្លាស់ប្តូរបំបែក build។',
      ),
    ],
    ex: {
      code: "COPY package.json package-lock.json ./\nADD --checksum=sha256:<64-hex-digest> https://example.com/tool.tar.gz /opt/",
      note: [
        "COPY for your own files; ADD with a checksum if you must download.",
        "COPY សម្រាប់ឯកសាររបស់អ្នក៖ ADD ជាមួយ checksum ប្រសិនបើត្រូវទាញយក។",
      ],
    },
    table: {
      title: ["Comparison", "ការប្រៀបធៀប"],
      head: [H("Feature", "លក្ខណៈ"), same("COPY"), same("ADD")],
      rows: [
        [H("Local files and directories", "ឯកសារ និងថតក្នុងម៉ាស៊ីន"), H("yes", "បាទ/ចាស"), H("yes", "បាទ/ចាស")],
        [H("From another stage (--from)", "ពីដំណាក់កាលផ្សេង (--from)"), H("yes", "បាទ/ចាស"), H("no", "ទេ")],
        [H("URL source", "ប្រភព URL"), H("no", "ទេ"), H("yes", "បាទ/ចាស")],
        [H("Auto-extract local tar", "ពន្លា tar ក្នុងម៉ាស៊ីនស្វ័យប្រវត្តិ"), H("no", "ទេ"), H("yes", "បាទ/ចាស")],
        [H("Predictability", "អាចទាយបាន"), H("high", "ខ្ពស់"), H("lower", "ទាបជាង")],
      ],
    },
    refs: ["dockerfile-reference", "dockerfile-best-practices"],
    related: ["dockerfile-instruction-reference", "docker-cmd-vs-entrypoint", "docker-security-best-practices"],
    kw: "checksum",
  },
  "docker-arg-vs-env": {
    en: "Docker ARG vs ENV",
    kh: "Docker ARG ធៀបនឹង ENV",
    ov: [
      "ARG exists only while the image is built. ENV is stored in the image and is present in every container started from it (and in later build steps).",
      "ARG មានតែពេល build image។ ENV ត្រូវបានរក្សាទុកក្នុង image ហើយមានក្នុងគ្រប់ container ដែលចាប់ផ្តើមពីវា (និងក្នុងជំហាន build ក្រោយ)។",
    ],
    use: [
      "Use it to choose where a value belongs: build parameter or runtime setting.",
      "ប្រើវាដើម្បីជ្រើសថាតម្លៃមួយជារបស់កន្លែងណា៖ ប៉ារ៉ាម៉ែត្រ build ឬការកំណត់ពេលដំណើរការ។",
    ],
    limit: [
      "Neither is a safe place for secrets: ARG values show in docker history and ENV values in docker inspect. Use build secrets or runtime secrets.",
      "គ្មានមួយណាជាកន្លែងសុវត្ថិភាពសម្រាប់ secret ទេ៖ តម្លៃ ARG បង្ហាញក្នុង docker history និងតម្លៃ ENV ក្នុង docker inspect។ ប្រើ build secret ឬ runtime secret។",
    ],
    secs: [
      sec(
        "Override point",
        "ចំណុចបដិសេធ",
        "ARG is overridden with docker build --build-arg; ENV is overridden with docker run -e or Compose environment. An ENV default can be set from an ARG.",
        "ARG ត្រូវបានបដិសេធដោយ docker build --build-arg៖ ENV ត្រូវបានបដិសេធដោយ docker run -e ឬ Compose environment។ លំនាំដើម ENV អាចកំណត់ពី ARG។",
      ),
      sec(
        "Cache",
        "Cache",
        "Changing an ARG value invalidates the cache from the first instruction that uses it. Declare ARGs late in the Dockerfile to keep earlier layers cached.",
        "ការផ្លាស់ប្តូរតម្លៃ ARG ធ្វើឱ្យ cache មិនមានសុពលភាពចាប់ពីសេចក្តីណែនាំដំបូងដែលប្រើវា។ ប្រកាស ARG ចុងក្រោយក្នុង Dockerfile ដើម្បីរក្សា layer មុនៗក្នុង cache។",
      ),
    ],
    ex: {
      code: 'ARG APP_VERSION=dev\nENV APP_VERSION=$APP_VERSION\nRUN echo "building $APP_VERSION"',
      note: ["ARG feeds the build; ENV keeps the value in the running container.", "ARG ផ្តល់ដល់ build៖ ENV រក្សាតម្លៃក្នុង container ដែលកំពុងរត់។"],
    },
    table: {
      title: ["Comparison", "ការប្រៀបធៀប"],
      head: [H("Aspect", "ទិដ្ឋភាព"), same("ARG"), same("ENV")],
      rows: [
        [H("Available at build", "មានពេល build"), H("yes", "បាទ/ចាស"), H("yes (after it is set)", "បាទ/ចាស (បន្ទាប់ពីកំណត់)")],
        [H("Available at run time", "មានពេលដំណើរការ"), H("no", "ទេ"), H("yes", "បាទ/ចាស")],
        [H("Set from outside", "កំណត់ពីខាងក្រៅ"), same("--build-arg"), H("-e / environment", "-e / environment")],
        [H("Visible in image history", "មើលឃើញក្នុងប្រវត្តិ image"), H("yes", "បាទ/ចាស"), H("yes", "បាទ/ចាស")],
        [H("Persisted in image config", "រក្សាក្នុង config image"), H("no", "ទេ"), H("yes", "បាទ/ចាស")],
      ],
    },
    refs: ["dockerfile-reference", "compose-env", "buildkit"],
    related: ["docker-build-argument-reference", "docker-environment-variable-reference", "docker-secrets-reference"],
    kw: "invalidates",
  },
  "docker-alpine-vs-slim-vs-distroless": {
    en: "Docker Alpine vs Slim vs Distroless",
    kh: "Docker Alpine ធៀបនឹង Slim ធៀបនឹង Distroless",
    ov: [
      "Three ways to get a small runtime image: Alpine (musl libc and BusyBox), -slim variants of Debian (glibc, fewer packages) and distroless (only the runtime and its libraries, no shell or package manager).",
      "វិធីបីដើម្បីបាន image runtime តូច៖ Alpine (musl libc និង BusyBox), ប្រភេទ -slim របស់ Debian (glibc កញ្ចប់តិច) និង distroless (តែ runtime និងបណ្ណាល័យ គ្មាន shell ឬ package manager)។",
    ],
    use: [
      "Use it to choose a base image for the last stage of a multi-stage build.",
      "ប្រើវាដើម្បីជ្រើស base image សម្រាប់ដំណាក់កាលចុងក្រោយនៃ multi-stage build។",
    ],
    limit: [
      "No sizes are quoted because they change with every release; measure with docker image ls. Alpine's musl can break glibc-only binaries and some Python wheels.",
      "មិនដកស្រង់ទំហំទេ ព្រោះវាប្រែប្រួលជាមួយកំណែនីមួយៗ៖ វាស់ជាមួយ docker image ls។ musl របស់ Alpine អាចបំបែក binary ដែលត្រូវការ glibc និង Python wheel ខ្លះ។",
    ],
    secs: [
      sec(
        "Debugging",
        "ការ debug",
        "Distroless has no shell: use the :debug tag (it includes BusyBox) or an ephemeral debug container (docker debug, or kubectl debug) instead of installing tools in production.",
        "Distroless គ្មាន shell៖ ប្រើ tag :debug (រួមមាន BusyBox) ឬ container debug បណ្តោះអាសន្ន (docker debug ឬ kubectl debug) ជំនួសការដំឡើងឧបករណ៍ក្នុង production។",
      ),
      sec(
        "Choosing",
        "ការជ្រើសរើស",
        "Static binaries (Go, Rust): distroless static or scratch. Java, Node, Python: slim or the language's distroless image. Alpine when you control all native dependencies and test on musl.",
        "binary static (Go, Rust)៖ distroless static ឬ scratch។ Java, Node, Python៖ slim ឬ image distroless របស់ភាសា។ Alpine ពេលអ្នកគ្រប់គ្រង dependency ដើមទាំងអស់ ហើយសាកល្បងលើ musl។",
      ),
    ],
    ex: {
      code: "FROM node:22-alpine              # small, musl\nFROM node:22-bookworm-slim       # glibc, smaller than the full image\nFROM gcr.io/distroless/nodejs22-debian12:nonroot   # no shell",
      note: ["Same language runtime, three trade-offs.", "runtime ភាសាដូចគ្នា ការដោះដូរបី។"],
    },
    table: {
      title: ["Comparison", "ការប្រៀបធៀប"],
      head: [H("Aspect", "ទិដ្ឋភាព"), same("Alpine"), same("Slim (Debian)"), same("Distroless")],
      rows: [
        [same("libc"), same("musl"), same("glibc"), same("glibc (or static)")],
        [
          H("Shell / package manager", "Shell / package manager"),
          H("yes (sh, apk)", "មាន (sh, apk)"),
          H("yes (bash, apt)", "មាន (bash, apt)"),
          H("no", "គ្មាន"),
        ],
        [
          H("Compatibility", "ភាពត្រូវគ្នា"),
          H("risk with glibc binaries", "ហានិភ័យជាមួយ binary glibc"),
          H("high", "ខ្ពស់"),
          H("high for supported runtimes", "ខ្ពស់សម្រាប់ runtime ដែលគាំទ្រ"),
        ],
        [H("Attack surface", "ផ្ទៃវាយប្រហារ"), H("small", "តូច"), H("medium", "មធ្យម"), H("smallest", "តូចបំផុត")],
        [H("Debuggability", "ភាពអាច debug"), H("easy", "ងាយ"), H("easy", "ងាយ"), H("needs debug image", "ត្រូវការ debug image")],
      ],
    },
    refs: ["dockerfile-best-practices", "multi-stage", "docker-scout"],
    urls: [["Distroless images", "https://github.com/GoogleContainerTools/distroless"]],
    related: ["docker-multi-stage-build-reference", "docker-image-optimization-reference", "docker-security-reference"],
    kw: "musl",
  },
  "docker-development-best-practices": {
    en: "Docker Development Best Practices",
    kh: "ការអនុវត្តល្អបំផុត Docker សម្រាប់ការអភិវឌ្ឍ",
    ov: [
      "Habits that make Docker fast and reproducible on a developer machine: Compose for the whole stack, bind mounts or watch for live code, a .dockerignore file and one Dockerfile for dev and prod.",
      "ទម្លាប់ដែលធ្វើឱ្យ Docker លឿន និងអាចផលិតឡើងវិញលើម៉ាស៊ីនអ្នកអភិវឌ្ឍ៖ Compose សម្រាប់ stack ទាំងមូល bind mount ឬ watch សម្រាប់កូដផ្ទាល់ ឯកសារ .dockerignore និង Dockerfile មួយសម្រាប់ dev និង prod។",
    ],
    use: ["Use it as a checklist when you set up a project.", "ប្រើវាជាបញ្ជីត្រួតពិនិត្យពេលរៀបចំគម្រោង។"],
    limit: [
      "Guidance, not rules: adapt it to your language and team. It does not replace the production checklist.",
      "ការណែនាំ មិនមែនច្បាប់ទេ៖ សម្របវាតាមភាសា និងក្រុមរបស់អ្នក។ វាមិនជំនួសបញ្ជីត្រួតពិនិត្យ production ទេ។",
    ],
    secs: [
      sec(
        "Live reload",
        "Reload ផ្ទាល់",
        "Use develop.watch in Compose (docker compose watch) to sync or rebuild on file changes, or a bind mount of the source with the framework's dev server. Keep node_modules in the image or a volume, not the bind mount.",
        "ប្រើ develop.watch ក្នុង Compose (docker compose watch) ដើម្បី sync ឬ rebuild ពេលឯកសារផ្លាស់ប្តូរ ឬ bind mount កូដប្រភពជាមួយ dev server របស់ framework។ រក្សា node_modules ក្នុង image ឬ volume មិនមែន bind mount។",
      ),
      sec(
        "Same image everywhere",
        "image ដូចគ្នាគ្រប់កន្លែង",
        "Use multi-stage targets (dev, test, prod) in one Dockerfile and a compose.override.yaml for developer-only settings, so what you test is what you ship.",
        "ប្រើ target multi-stage (dev, test, prod) ក្នុង Dockerfile មួយ និង compose.override.yaml សម្រាប់ការកំណត់ដែលសម្រាប់អ្នកអភិវឌ្ឍ ដូច្នេះអ្វីដែលអ្នកសាកល្បងគឺអ្វីដែលអ្នកដឹកជញ្ជូន។",
      ),
      sec(
        "Housekeeping",
        "ការថែទាំ",
        "Run docker system df now and then. Remove what you can name (docker rm, docker image rm); prune only after reading what it lists.",
        "ដំណើរការ docker system df ពីពេលមួយទៅពេលមួយ។ លុបអ្វីដែលអ្នកអាចដាក់ឈ្មោះ (docker rm, docker image rm)៖ prune តែបន្ទាប់ពីអានអ្វីដែលវារាយ។",
      ),
    ],
    ex: {
      code: "services:\n  web:\n    build: .\n    develop:\n      watch:\n        - action: sync\n          path: ./src\n          target: /app/src\n        - action: rebuild\n          path: package.json",
      note: [
        "Source edits sync into the container; a dependency change rebuilds the image.",
        "ការកែកូដប្រភព sync ចូល container៖ ការផ្លាស់ប្តូរ dependency rebuild image។",
      ],
    },
    refs: ["compose-watch", "dockerfile-best-practices", "build-cache"],
    related: ["docker-production-best-practices", "docker-image-optimization-reference", "docker-compose-command-reference"],
    kw: "watch",
  },
  "docker-production-best-practices": {
    en: "Docker Production Best Practices",
    kh: "ការអនុវត្តល្អបំផុត Docker សម្រាប់ Production",
    ov: [
      "A short list for running containers in production: immutable pinned images, non-root, health checks, limits, log rotation, secrets, scanned and signed images, monitoring and tested rollback.",
      "បញ្ជីខ្លីសម្រាប់ដំណើរការ container ក្នុង production៖ image ខ្ទាស់ដែលមិនផ្លាស់ប្តូរ non-root health check ដែនកំណត់ ការបង្វិល log secret image ដែលស្កេន និងចុះហត្ថលេខា ការឃ្លាំមើល និង rollback ដែលបានសាកល្បង។",
    ],
    use: [
      "Use it as a pre-deploy review, then fill the gaps with the generator tools.",
      "ប្រើវាជាការពិនិត្យមុន deploy បន្ទាប់មកបំពេញចន្លោះដោយឧបករណ៍ generator។",
    ],
    limit: [
      "Generic: add your compliance and data-protection requirements. Following the list does not prove a system is secure.",
      "ទូទៅ៖ បន្ថែមតម្រូវការអនុលោម និងការការពារទិន្នន័យរបស់អ្នក។ ការធ្វើតាមបញ្ជីមិនបញ្ជាក់ថាប្រព័ន្ធមានសុវត្ថិភាពទេ។",
    ],
    secs: [
      sec(
        "Images",
        "Image",
        "Pin a version tag or digest, build from a maintained minimal base, rebuild regularly for OS patches, scan before release, and never ship latest.",
        "ខ្ទាស់ tag កំណែ ឬ digest build ពី base តូចដែលថែទាំ rebuild ជាប្រចាំសម្រាប់ patch OS ស្កេនមុនចេញផ្សាយ និងកុំដឹកជញ្ជូន latest។",
      ),
      sec(
        "Runtime",
        "Runtime",
        "restart: unless-stopped, healthcheck, memory and cpu limits, pids_limit, USER non-root, read_only with tmpfs, cap_drop ALL, no-new-privileges, log rotation.",
        "restart: unless-stopped, healthcheck, ដែនកំណត់ memory និង cpu, pids_limit, USER non-root, read_only ជាមួយ tmpfs, cap_drop ALL, no-new-privileges, ការបង្វិល log។",
      ),
      sec(
        "Operations",
        "ប្រតិបត្តិការ",
        "Secrets from a secret store, backups with restore tests, monitoring and alerts on restarts and disk, a documented rollback, and the Docker socket never mounted into application containers.",
        "Secret ពីកន្លែងរក្សា secret ការបម្រុងទុកជាមួយការសាកល្បងស្តារ ការឃ្លាំមើល និងការជូនដំណឹងលើការចាប់ផ្តើមឡើងវិញ និងថាស rollback ដែលមានឯកសារ និង Docker socket មិនដែល mount ចូល container កម្មវិធី។",
      ),
    ],
    ex: {
      code: 'services:\n  api:\n    image: ghcr.io/acme/api:1.4.2\n    restart: unless-stopped\n    user: "10001:10001"\n    read_only: true\n    tmpfs: [/tmp]\n    cap_drop: [ALL]\n    security_opt: ["no-new-privileges:true"]\n    deploy:\n      resources:\n        limits: { cpus: "1.0", memory: 512M }',
      note: ["A service with the runtime hardening of this page applied.", "service ដែលបានអនុវត្តការពង្រឹង runtime នៃទំព័រនេះ។"],
    },
    refs: ["engine-security", "resource-constraints", "logging", "compose-file"],
    related: ["docker-production-deployment-reference", "docker-security-best-practices", "docker-production-deployment-generator"],
    kw: "latest",
  },
  "docker-security-best-practices": {
    en: "Docker Security Best Practices",
    kh: "ការអនុវត្តល្អបំផុតសុវត្ថិភាព Docker",
    ov: [
      "Security practices for images, containers, the daemon and the supply chain, ordered by how much risk each removes.",
      "ការអនុវត្តសុវត្ថិភាពសម្រាប់ image, container, daemon និងខ្សែសង្វាក់ផ្គត់ផ្គង់ តម្រៀបតាមហានិភ័យដែលនីមួយៗដកចេញ។",
    ],
    use: ["Use it as a review list for Dockerfiles, Compose files and hosts.", "ប្រើវាជាបញ្ជីពិនិត្យសម្រាប់ Dockerfile ឯកសារ Compose និង host។"],
    limit: [
      "No list removes all risk. Static checks find known bad patterns, not unknown vulnerabilities; keep scanning and patching.",
      "គ្មានបញ្ជីណាដកហានិភ័យទាំងអស់ទេ។ ការពិនិត្យឋិតិវន្តរកឃើញលំនាំអាក្រក់ដែលស្គាល់ មិនមែនភាពងាយរងគ្រោះដែលមិនស្គាល់ទេ៖ បន្តស្កេន និង patch។",
    ],
    secs: [
      sec(
        "Do not",
        "កុំ",
        "Do not use --privileged, mount /var/run/docker.sock, run as root, put secrets in ENV, ARG or the image, expose the daemon on tcp://0.0.0.0:2375 without TLS, or disable TLS verification (insecure registries and curl -k) to make an error go away.",
        "កុំប្រើ --privileged, mount /var/run/docker.sock, ដំណើរការជា root, ដាក់ secret ក្នុង ENV, ARG ឬ image, បង្ហាញ daemon លើ tcp://0.0.0.0:2375 ដោយគ្មាន TLS ឬបិទការផ្ទៀងផ្ទាត់ TLS (insecure registry និង curl -k) ដើម្បីឱ្យកំហុសបាត់។",
      ),
      sec(
        "Do",
        "ធ្វើ",
        "Use minimal pinned bases, a non-root USER, dropped capabilities, read-only root file system, secrets via files, Docker Scout or Trivy scans in CI, signed images, rootless mode where possible and a firewall for published ports.",
        "ប្រើ base តូចខ្ទាស់ USER non-root capability ដែលដកចេញ ប្រព័ន្ធឯកសាររូតអានតែប៉ុណ្ណោះ secret តាមឯកសារ ការស្កេន Docker Scout ឬ Trivy ក្នុង CI image ចុះហត្ថលេខា rootless mode ពេលអាច និង firewall សម្រាប់ច្រកដែលបាន publish។",
      ),
      sec(
        "Published ports bypass some firewalls",
        "ច្រកដែល publish រំលង firewall ខ្លះ",
        "Docker inserts its own iptables rules, so a published port can be reachable even if ufw says it is closed. Bind to 127.0.0.1 or restrict in the DOCKER-USER chain.",
        "Docker បញ្ចូលច្បាប់ iptables ផ្ទាល់ខ្លួន ដូច្នេះច្រកដែលបាន publish អាចចូលដល់បានទោះ ufw និយាយថាវាបិទ។ ចងទៅ 127.0.0.1 ឬកំណត់ក្នុង chain DOCKER-USER។",
      ),
    ],
    ex: {
      code: 'ports:\n  - "127.0.0.1:5432:5432"   # reachable from the host only\n# not: - "5432:5432"       # reachable from every interface',
      note: ["A database port bound to loopback cannot be reached from the network.", "ច្រកមូលដ្ឋានទិន្នន័យដែលចងទៅ loopback មិនអាចចូលដល់ពីបណ្តាញទេ។"],
    },
    refs: ["engine-security", "rootless", "docker-scout", "login-reference"],
    related: ["docker-security-reference", "docker-secrets-reference", "docker-firewall-setup-generator"],
    kw: "privileged",
  },
};
