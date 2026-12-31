/* Khmer rendering of the explanatory comment lines (`# ...`) that the Docker generators write into scripts and Compose files.
 * One post-processing step in toEngine (core/spec.ts) instead of a patch per tool: a line is translated only when its text is
 * in the dictionary (after removing a leading "N. " / "N) " number and a "WARNING: " prefix), so commands, flags, image names
 * and unknown lines stay as written. English output is never touched. */
import { K04, K04_RE } from "./kh-k04";

const WARN_KH = "ការព្រមាន៖ ";

const DICT: Record<string, string> = {
  "## Next steps": "## ជំហានបន្ទាប់",
  "Docker Hub: anonymous pulls are rate limited": "Docker Hub៖ ការទាញដោយមិនចូលគណនីមានកម្រិតចំនួនដង",
  "Find a narrower capability.": "ជ្រើសសិទ្ធិដែលមានវិសាលភាពតូចជាងនេះ។",
  "Generated from docker run commands. Review before running; existing containers are skipped, never removed.":
    "បង្កើតពីពាក្យបញ្ជា docker run។ សូមពិនិត្យមុនដំណើរការ។ កុងតឺន័រដែលមានស្រាប់នឹងត្រូវរំលង ដោយមិនលុបឡើយ។",
  "Log in to the registry first: docker login ... --password-stdin": "ចូលឃ្លាំងរូបភាពជាមុន៖ docker login ... --password-stdin",
  "Log in first (the secret is read from stdin): docker login REGISTRY --username USER --password-stdin":
    "ចូលគណនីជាមុន (អានព័ត៌មានសម្ងាត់ពី stdin)៖ docker login REGISTRY --username USER --password-stdin",
  "Keep the archive and its checksum together; store them outside the Docker host.":
    "រក្សាឯកសារបណ្ណសារ និងតម្លៃផ្ទៀងផ្ទាត់របស់វាជាមួយគ្នា នៅក្រៅម៉ាស៊ីន Docker។",
  "Disk use before:": "ការប្រើប្រាស់ថាសមុនពេលដំណើរការ៖",
  "Docker asks 'Are you sure?' before removing. Tick 'I understand' to add --force for scripts.":
    "Docker សួរ 'Are you sure?' មុនលុប។ ធីក 'I understand' ដើម្បីបន្ថែម --force សម្រាប់ស្គ្រីប។",
  "(image default, usually root)": "(លំនាំដើមរបស់រូបភាព ជាទូទៅគឺ root)",
  "Compose equivalent:": "ទម្រង់ Compose សមមូល៖",
  "Microservices stack": "ក្រុមសេវាកម្មខ្នាតតូច",
  "Custom multi-service stack": "ក្រុមសេវាកម្មច្រើនដែលកំណត់ផ្ទាល់ខ្លួន",
  "Read-only check: which networks is the container on now?": "ពិនិត្យដោយអានតែប៉ុណ្ណោះ៖ តើកុងតឺន័រស្ថិតនៅលើបណ្ដាញណាខ្លះឥឡូវនេះ?",
  "Read-only preview: who is on the network?": "មើលជាមុនដោយអានតែប៉ុណ្ណោះ៖ តើមានអ្នកណាខ្លះលើបណ្ដាញ?",
  "The command (force flag only if you ticked the confirmation):": "ពាក្យបញ្ជា (ប្រើជម្រើសបង្ខំតែពេលអ្នកធីកបញ្ជាក់)៖",
  "- The default bridge (docker0) has no automatic name resolution; a user-defined bridge like this one does.":
    "- bridge លំនាំដើម (docker0) មិនអាចបម្លែងឈ្មោះទៅជាអាសយដ្ឋានដោយស្វ័យប្រវត្តិទេ។ bridge ដែលអ្នកបង្កើតដូចនេះអាចធ្វើបាន។",
  "- Disabling masquerade removes outbound NAT: containers can then only reach addresses you route yourself.":
    "- ការបិទ masquerade ដក NAT ចេញសម្រាប់ចរាចរណ៍ចេញ។ កុងតឺន័រអាចទៅដល់តែអាសយដ្ឋានដែលអ្នកកំណត់ផ្លូវដោយខ្លួនឯង។",
  "Platform notes:": "កំណត់សម្គាល់អំពីប្រព័ន្ធ៖",
  "Prerequisite check (read-only):": "ពិនិត្យលក្ខខណ្ឌជាមុន (អានតែប៉ុណ្ណោះ)៖",
  "- Run 'docker swarm init' on the first manager before creating an overlay network.":
    "- ដំណើរការ 'docker swarm init' លើម៉ាស៊ីនគ្រប់គ្រងដំបូង មុនបង្កើតបណ្ដាញ overlay។",
  "- Reserve the --ip-range on your DHCP server so it is not handed to other devices.":
    "- បម្រុងទុក --ip-range នៅលើម៉ាស៊ីនមេ DHCP ដើម្បីកុំឱ្យវាចែកអាសយដ្ឋានទាំងនោះទៅឧបករណ៍ផ្សេង។",
  "- Promiscuous mode may have to be enabled on the NIC or virtual switch (VMware, Hyper-V, Proxmox).":
    "- អ្នកអាចត្រូវបើកមុខងារ promiscuous នៅលើ NIC ឬស្វ៊ីចនិម្មិត (VMware, Hyper-V, Proxmox)។",
  "- Containers on this network cannot reach the internet or the host's LAN.": "- កុងតឺន័រលើបណ្ដាញនេះមិនអាចចូលអ៊ីនធឺណិត ឬបណ្ដាញ LAN របស់ម៉ាស៊ីនមេបានទេ។",
  "Counts come only from the pasted report; they say nothing about vulnerabilities the scanner did not look for.":
    "ចំនួននេះយកពីរបាយការណ៍ដែលបានបិទភ្ជាប់ប៉ុណ្ណោះ ហើយមិនបង្ហាញពីចំណុចខ្សោយដែលកម្មវិធីស្កេនមិនបានស្វែងរកទេ។",
  "The Docker socket is exposed: whoever controls the container controls the host.":
    "Docker socket ត្រូវបានបើកចំហ។ អ្នកដែលគ្រប់គ្រងកុងតឺន័រក៏គ្រប់គ្រងម៉ាស៊ីនមេដែរ។",
  "Do not mount it; use a socket proxy with a read-only allow-list, or rootless Docker.":
    "កុំភ្ជាប់វា។ ប្រើប្រូកស៊ី socket ដែលអនុញ្ញាតតែប្រតិបត្តិការអានក្នុងបញ្ជី ឬ Docker ដែលមិនប្រើសិទ្ធិ root។",
  "All Linux capabilities are added.": "បានបន្ថែមសិទ្ធិ Linux ទាំងអស់។",
  "Drop ALL and add back only what is required.": "ដកសិទ្ធិទាំងអស់ (ALL) រួចបន្ថែមវិញតែសិទ្ធិចាំបាច់។",
  "Privileged container: all capabilities, all devices, no seccomp/AppArmor confinement.":
    "កុងតឺន័រមានសិទ្ធិពេញលេញ អាចប្រើឧបករណ៍ទាំងអស់ និងគ្មានការរឹតត្បិតពី seccomp/AppArmor។",
  "Remove it; add only the capability or device you need (--cap-add, --device).": "ដកវាចេញ រួចបន្ថែមតែសិទ្ធិ ឬឧបករណ៍ចាំបាច់ (--cap-add, --device)។",
  "The Docker API listens on every interface over TCP.": "Docker API រង់ចាំការតភ្ជាប់ TCP នៅគ្រប់ចំណុចប្រទាក់បណ្ដាញ។",
  "Host network namespace: no network isolation.": "ប្រើ namespace បណ្ដាញរបស់ម៉ាស៊ីនមេ ដូច្នេះបណ្ដាញមិនដាច់ពីគ្នាទេ។",
  "Use a user-defined bridge and publish only the ports you need.": "ប្រើបណ្ដាញ bridge ដែលអ្នកកំណត់ ហើយបើកតែច្រកចាំបាច់។",
  "Seccomp filtering is switched off.": "ការត្រងដោយ Seccomp ត្រូវបានបិទ។",
  "Keep the default profile, or supply a custom profile.": "រក្សាទម្រង់លំនាំដើម ឬផ្ដល់ទម្រង់ផ្ទាល់ខ្លួន។",
  "AppArmor confinement is switched off.": "ការរឹតត្បិតដោយ AppArmor ត្រូវបានបិទ។",
  "Keep the default docker-default profile.": "រក្សាទម្រង់លំនាំដើម docker-default។",
  "Generated text: copy the parts you need. Shell commands and Compose (YAML) sections are separate; review before you run.":
    "អត្ថបទដែលបង្កើត៖ ចម្លងផ្នែកដែលអ្នកត្រូវការ។ ពាក្យបញ្ជា Shell និងផ្នែក Compose (YAML) ដាច់ដោយឡែកពីគ្នា។ សូមពិនិត្យមុនដំណើរការ។",
  "Generated text: review it before you install it.": "អត្ថបទដែលបង្កើត៖ សូមពិនិត្យមុនតំឡើង។",
  "---- .dockerignore (save as a separate file next to the Dockerfile) ----":
    "---- .dockerignore (រក្សាទុកជាឯកសារដាច់ដោយឡែកនៅក្បែរ Dockerfile) ----",
  "Compose Specification:": "ការបញ្ជាក់ Compose៖",
  "Compose Specification equivalent:": "ស្មើនឹងក្នុងការបញ្ជាក់ Compose៖",
  "Compose Specification equivalent (add to your compose file):": "ស្មើនឹងក្នុងការបញ្ជាក់ Compose (បន្ថែមទៅឯកសារ compose របស់អ្នក)៖",
  "Compose Specification, short syntax:": "ការបញ្ជាក់ Compose ទម្រង់ខ្លី៖",
  "Compose Specification, long syntax:": "ការបញ្ជាក់ Compose ទម្រង់វែង៖",
  "Compose / stack file:": "ឯកសារ Compose / stack៖",
  "Review before running. Needs sudo. Based on docs.docker.com/engine/install/.":
    "សូមពិនិត្យមុនដំណើរការ។ ត្រូវការ sudo។ ផ្អែកលើ docs.docker.com/engine/install/។",
  "Start Docker now and at boot.": "ចាប់ផ្តើម Docker ឥឡូវនេះ និងពេលបើកម៉ាស៊ីន។",
  "Check the target first: docker context ls  (and 'docker info' for the host you are on).":
    "សូមពិនិត្យគោលដៅជាមុនសិន៖ docker context ls (និង 'docker info' សម្រាប់ម៉ាស៊ីនដែលអ្នកកំពុងប្រើ)។",
  "Read-only preview: see what exists before you delete (these commands change nothing).":
    "មើលជាមុនសម្រាប់តែអាន៖ មើលអ្វីដែលមានមុនលុប (ពាក្យបញ្ជាទាំងនេះមិនផ្លាស់ប្តូរអ្វីទេ)។",
  "Prune. Docker shows the list size and asks for confirmation (y/N); no -f is added:":
    "សម្អាត។ Docker បង្ហាញទំហំបញ្ជី ហើយសុំការបញ្ជាក់ (y/N)។ មិនបន្ថែម -f ទេ៖",
  "Check the result: docker system df": "ពិនិត្យលទ្ធផល៖ docker system df",
  "Runtime stage: JRE only, non-root.": "ដំណាក់កាលដំណើរការ៖ មាន JRE តែប៉ុណ្ណោះ ហើយមិនប្រើ root។",
  "Read-only checks before you create it (nothing here changes state):": "ការត្រួតពិនិត្យសម្រាប់តែអានមុនបង្កើត (គ្មានអ្វីនៅទីនេះផ្លាស់ប្តូរស្ថានភាពទេ)៖",
  "Create the network:": "បង្កើតបណ្តាញ៖",
  "Install the engine, CLI, containerd, Buildx and Compose plugins (accept the GPG key after checking its fingerprint).":
    "តំឡើង engine, CLI, containerd, Buildx និង Compose plugin (ទទួលយកសោ GPG បន្ទាប់ពីពិនិត្យស្នាមម្រាមដៃរបស់វា)។",
  "Install the engine, CLI, containerd, Buildx and Compose plugins.": "តំឡើង engine, CLI, containerd, Buildx និង Compose plugin។",
  "Add Docker's yum repository.": "បន្ថែម yum repository របស់ Docker។",
  "Add Docker's apt repository.": "បន្ថែម apt repository របស់ Docker។",
  "Deleted objects cannot be restored, only pulled or rebuilt again.": "វត្ថុដែលបានលុបមិនអាចស្តារវិញបានទេ អាចទាញយកឬបង្កើតឡើងវិញប៉ុណ្ណោះ។",
  "docker:dind needs a privileged runner: use a dedicated runner or switch to Kaniko/BuildKit rootless.":
    "docker:dind ត្រូវការ runner ដែលមានសិទ្ធិខ្ពស់៖ សូមប្រើ runner ឯកទេស ឬប្តូរទៅ Kaniko/BuildKit rootless។",
  "docker run with the short flag:": "docker run ជាមួយជម្រើសទម្រង់ខ្លី៖",
  "docker run with --mount (explicit, recommended):": "docker run ជាមួយ --mount (ច្បាស់លាស់ និងបានណែនាំ)៖",
  "docker run:": "docker run៖",
  "Optional: run docker without sudo. WARNING: members of the docker group have root-equivalent access to this host.":
    "ជម្រើស៖ ដំណើរការ docker ដោយគ្មាន sudo។ ការព្រមាន៖ សមាជិកក្រុម docker មានសិទ្ធិស្មើ root លើម៉ាស៊ីននេះ។",
  "crontab (crontab -e). flock stops two runs overlapping.": "crontab (crontab -e)។ flock ការពារកុំឱ្យការដំណើរការពីរត្រួតគ្នា។",
  "Windows Task Scheduler": "កម្មវិធីកំណត់ពេល Windows (Task Scheduler)",
  "Log out and in again (or run: newgrp docker) for the group to apply.": "ចេញ រួចចូលម្តងទៀត (ឬដំណើរការ៖ newgrp docker) ដើម្បីឱ្យក្រុមមានប្រសិទ្ធភាព។",
  "Roll back: put the previous container back.": "ត្រឡប់ក្រោយ៖ ដាក់ container ពីមុនមកវិញ។",
  "Keep the running version as NAME-previous so a failed deploy can be rolled back.":
    "រក្សាកំណែដែលកំពុងដំណើរការជា NAME-previous ដើម្បីអាចត្រឡប់ក្រោយបាន ប្រសិនបើការដាក់ឱ្យប្រើបរាជ័យ។",
  "An older backup container: remove only that stopped container (volumes are untouched).":
    "container បម្រុងទុកចាស់ជាង៖ លុបតែ container ដែលបានឈប់នោះ (volume មិនត្រូវបានប៉ះពាល់ទេ)។",
  "this command changes or removes things. Read-only preview first (run it and check the list):":
    "ពាក្យបញ្ជានេះផ្លាស់ប្តូរ ឬលុបវត្ថុ។ មើលជាមុនសម្រាប់តែអានសិន (ដំណើរការវា ហើយពិនិត្យបញ្ជី)៖",
  "Remove unofficial packages that conflict (data under /var/lib/docker is kept).":
    "ដកកញ្ចប់មិនផ្លូវការដែលមានជម្លោះ (ទិន្នន័យក្រោម /var/lib/docker ត្រូវបានរក្សាទុក)។",
  "Remove unofficial packages that conflict (images, containers and volumes under /var/lib/docker are kept).":
    "ដកកញ្ចប់មិនផ្លូវការដែលមានជម្លោះ (image, container និង volume ក្រោម /var/lib/docker ត្រូវបានរក្សាទុក)។",
  "Named volumes hold your data. Back them up first (see the volume backup script generator) and read the preview output before you delete anything.":
    "volume ដែលមានឈ្មោះផ្ទុកទិន្នន័យរបស់អ្នក។ សូមបម្រុងទុកជាមុន (មើលឧបករណ៍បង្កើតស្គ្រីបបម្រុងទុក volume) ហើយអានលទ្ធផលមើលជាមុនមុនលុបអ្វីៗ។",
  "Deleted volumes and container layers cannot be recovered. Nothing here asks again once -f/--force is used.":
    "volume និងស្រទាប់ container ដែលបានលុបមិនអាចស្តារវិញបានទេ។ ពេលប្រើ -f/--force គ្មានអ្វីសួរម្តងទៀតឡើយ។",
  "credentials are never written here: set them with the REGISTRY_* environment variables or your secret manager":
    "ព័ត៌មានសម្ងាត់មិនត្រូវបានសរសេរនៅទីនេះទេ៖ កំណត់វាតាមអថេរបរិស្ថាន REGISTRY_* ឬកម្មវិធីគ្រប់គ្រងសម្ងាត់របស់អ្នក",
  "Tomcat runtime: the WAR is deployed as ROOT.": "ដំណាក់កាលដំណើរការ Tomcat៖ ឯកសារ WAR ត្រូវបានដាក់ឱ្យប្រើជា ROOT។",
  "Other architectures need QEMU binfmt handlers registered on the agent host":
    "ស្ថាបត្យកម្មផ្សេងទៀតត្រូវការ QEMU binfmt handler ដែលបានចុះឈ្មោះលើម៉ាស៊ីន agent",
  "Rocky Linux is RHEL-compatible: Docker documents RHEL and CentOS; the CentOS repository is used here.":
    "Rocky Linux ឆបគ្នាជាមួយ RHEL៖ Docker មានឯកសារសម្រាប់ RHEL និង CentOS ដូច្នេះប្រើ CentOS repository នៅទីនេះ។",
  "Install Docker Engine on Ubuntu from Docker's official repository.": "តំឡើង Docker Engine លើ Ubuntu ពី repository ផ្លូវការរបស់ Docker។",
  "Install Docker Engine on Rocky Linux from Docker's official repository.":
    "តំឡើង Docker Engine លើ Rocky Linux ពី repository ផ្លូវការរបស់ Docker។",
  "The secret is expanded by the shell from the environment, never by Groovy string interpolation.":
    "ពាក្យសម្ងាត់ត្រូវបាន shell ពង្រីកពីបរិស្ថាន មិនមែនតាម Groovy string interpolation ទេ។",
  "Create the service connection 'registryServiceConnection' and mark SSH/cosign variables secret.":
    "បង្កើត service connection 'registryServiceConnection' ហើយកំណត់អថេរ SSH/cosign ជាសម្ងាត់។",
};

/** Checklist items and closing advice lines (rendered as "- [ ] item" or as plain lines). */
const ITEMS: Record<string, string> = {
  "Compare with the official CIS Docker Benchmark for your Docker version. For an automated audit run docker-bench-security on a test host.":
    "ប្រៀបធៀបជាមួយ CIS Docker Benchmark ផ្លូវការសម្រាប់កំណែ Docker របស់អ្នក។ សម្រាប់ការត្រួតពិនិត្យស្វ័យប្រវត្តិ សូមដំណើរការ docker-bench-security លើម៉ាស៊ីនសាកល្បង។",
  "Keep the host OS and kernel patched": "ធ្វើបច្ចុប្បន្នភាពប្រព័ន្ធប្រតិបត្តិការ និង kernel របស់ម៉ាស៊ីនជានិច្ច",
  "Put /var/lib/docker on its own partition or volume": "ដាក់ /var/lib/docker នៅលើ partition ឬ volume ដាច់ដោយឡែក",
  "Only trusted users in the docker group (it equals root)": "មានតែអ្នកប្រើដែលទុកចិត្តបានក្នុងក្រុម docker (វាស្មើនឹង root)",
  "Audit the Docker daemon, /var/lib/docker, /etc/docker and docker.service/socket with auditd":
    "ធ្វើសវនកម្ម Docker daemon, /var/lib/docker, /etc/docker និង docker.service/socket ដោយ auditd",
  "Run the daemon rootless where possible": "ដំណើរការ daemon ជា rootless ប្រសិនបើអាច",
  "Restrict traffic between containers on the default bridge (icc=false) or use user-defined networks":
    "កំហិតចរាចរណ៍រវាង container លើ bridge លំនាំដើម (icc=false) ឬប្រើបណ្តាញដែលអ្នកកំណត់ខ្លួនឯង",
  "Log level info; do not leave debug on": "កម្រិតកំណត់ហេតុ info កុំទុក debug បើកចោល",
  "Let Docker manage iptables (do not set iptables=false)": "ទុកឱ្យ Docker គ្រប់គ្រង iptables (កុំកំណត់ iptables=false)",
  "No insecure registries": "កុំប្រើ registry ដែលមិនមានសុវត្ថិភាព",
  "Do not use the removed aufs/devicemapper storage drivers": "កុំប្រើ storage driver aufs/devicemapper ដែលត្រូវបានដកចេញ",
  "TLS with client certificates on any TCP API socket": "ប្រើ TLS ជាមួយវិញ្ញាបនបត្រអតិថិជនលើ TCP API socket ទាំងអស់",
  "Set default ulimits": "កំណត់ ulimit លំនាំដើម",
  "Use user namespace remapping where it fits": "ប្រើ user namespace remapping នៅពេលសមស្រប",
  "Send logs to a remote or rotated destination (max-size/max-file)": "ផ្ញើកំណត់ហេតុទៅកន្លែងពីចម្ងាយ ឬកន្លែងដែលបង្វិលឯកសារ (max-size/max-file)",
  "Enable live-restore": "បើក live-restore",
  "Keep the default seccomp profile; no experimental features in production": "រក្សា seccomp profile លំនាំដើម មិនប្រើមុខងារពិសោធន៍ក្នុងផលិតកម្ម",
  "Consider no-new-privileges as the daemon default": "ពិចារណាប្រើ no-new-privileges ជាលំនាំដើមរបស់ daemon",
  "docker.service and docker.socket owned by root, mode 644 or tighter":
    "docker.service និង docker.socket ជាកម្មសិទ្ធិរបស់ root ជាមួយសិទ្ធិ 644 ឬតឹងជាង",
  "/etc/docker and daemon.json owned by root, not world-writable": "/etc/docker និង daemon.json ជាកម្មសិទ្ធិរបស់ root ហើយមិនអាចសរសេរដោយអ្នកគ្រប់គ្នា",
  "/var/run/docker.sock owned root:docker, mode 660": "/var/run/docker.sock ជាកម្មសិទ្ធិ root:docker សិទ្ធិ 660",
  "TLS certificates and keys readable only by root (keys 400)": "វិញ្ញាបនបត្រ និងសោ TLS អានបានតែដោយ root (សោ 400)",
  "Containers run as a non-root USER": "container ដំណើរការជា USER ដែលមិនមែន root",
  "Use trusted, minimal, pinned base images": "ប្រើ base image ដែលទុកចិត្តបាន តូច និងចាក់សោកំណែ",
  "Scan images for vulnerabilities in CI": "ស្កេន image រកភាពងាយរងគ្រោះក្នុង CI",
  "No secrets in the image or its history; prefer COPY to ADD; no 'apt-get update' on its own line":
    "គ្មានសម្ងាត់ក្នុង image ឬប្រវត្តិរបស់វា ប្រើ COPY ជំនួស ADD មិនដាក់ 'apt-get update' នៅលើបន្ទាត់ដាច់ដោយឡែក",
  "Verify signatures (cosign / Docker Content Trust) for images you rely on":
    "ផ្ទៀងផ្ទាត់ហត្ថលេខា (cosign / Docker Content Trust) សម្រាប់ image ដែលអ្នកពឹងផ្អែក",
  "No privileged containers": "កុំប្រើ container ដែលមានសិទ្ធិខ្ពស់ (privileged)",
  "Drop capabilities; add only what is needed": "ដក capability ចេញ ហើយបន្ថែមតែអ្វីដែលចាំបាច់",
  "Do not mount sensitive host directories or the Docker socket": "កុំភ្ជាប់ថតរសើបរបស់ម៉ាស៊ីន ឬ Docker socket",
  "No sshd in containers; no host PID/IPC/UTS/network namespaces": "កុំដាក់ sshd ក្នុង container កុំប្រើ namespace PID/IPC/UTS/network របស់ម៉ាស៊ីន",
  "Publish only needed ports, bound to a specific interface": "បើកតែច្រកដែលចាំបាច់ ហើយចងភ្ជាប់នឹង interface ជាក់លាក់",
  "Set memory, CPU and pids limits": "កំណត់ដែនកំណត់ memory, CPU និង pids",
  "Read-only root file system where possible; no-new-privileges; restart policy on-failure with a limit":
    "root file system សម្រាប់តែអាន ប្រសិនបើអាច ប្រើ no-new-privileges និង restart policy on-failure ដែលមានកំណត់",
  "Keep AppArmor/SELinux profiles on; do not use the default bridge for production traffic":
    "បើក AppArmor/SELinux profile ជានិច្ច កុំប្រើ bridge លំនាំដើមសម្រាប់ចរាចរណ៍ផលិតកម្ម",
  "Remove unused images and containers regularly (image and container sprawl)":
    "លុប image និង container ដែលមិនប្រើជាប្រចាំ (ការកកស្ទះ image និង container)",
  "Back up volumes and the compose files; test the restore": "បម្រុងទុក volume និងឯកសារ compose ហើយសាកល្បងការស្ដារ",
  "Update Docker Engine and Compose on a schedule": "ធ្វើបច្ចុប្បន្នភាព Docker Engine និង Compose តាមកាលវិភាគ",
  "Enable Swarm only if you use it; mutual TLS and autolock on managers; use secrets":
    "បើក Swarm តែនៅពេលប្រើ ប្រើ mutual TLS និង autolock លើ manager ហើយប្រើ secret",
  "Keep Docker Engine, containerd and the kernel updated": "ធ្វើបច្ចុប្បន្នភាព Docker Engine, containerd និង kernel ជានិច្ច",
  "Run containers as a non-root numeric USER": "ដំណើរការ container ជា USER លេខដែលមិនមែន root",
  "Drop all capabilities, add back only what is needed (cap_drop: [ALL])": "ដក capability ទាំងអស់ ហើយបន្ថែមតែអ្វីដែលចាំបាច់ (cap_drop: [ALL])",
  "Set no-new-privileges, a read-only root file system, memory and pids limits":
    "កំណត់ no-new-privileges, root file system សម្រាប់តែអាន និងដែនកំណត់ memory និង pids",
  "Never mount the Docker socket or host root; never use --privileged": "កុំភ្ជាប់ Docker socket ឬ root របស់ម៉ាស៊ីន កុំប្រើ --privileged",
  "Publish ports on 127.0.0.1 unless they must be public (published ports bypass ufw)":
    "បើកច្រកលើ 127.0.0.1 លើកលែងតែត្រូវបើកជាសាធារណៈ (ច្រកដែលបានបើកគេចពី ufw)",
  "Keep secrets out of images, ENV and git; use secrets or a vault": "កុំដាក់សម្ងាត់ក្នុង image, ENV និង git ប្រើ secret ឬ vault",
  "Pin image versions or digests; scan images and keep an SBOM": "ចាក់សោកំណែ ឬ digest របស់ image ស្កេន image និងរក្សា SBOM",
  "Consider rootless Docker or user namespace remapping": "ពិចារណាប្រើ Docker rootless ឬ user namespace remapping",
  "No obsolete top-level version: key": "កុំប្រើ key version: កម្រិតកំពូលដែលហួសសម័យ",
  "Use secrets: and env_file kept out of git": "ប្រើ secrets: និង env_file ដែលមិនត្រូវបានដាក់ក្នុង git",
  "Healthchecks and restart policies on every service": "healthcheck និង restart policy លើគ្រប់សេវា",
  "Separate frontend and internal networks; mark backend networks internal: true":
    "បំបែកបណ្តាញ frontend និងបណ្តាញខាងក្នុង កំណត់បណ្តាញ backend ជា internal: true",
  "Scan images (Trivy, Grype or Scout) and fail on critical findings": "ស្កេន image (Trivy, Grype ឬ Scout) ហើយឱ្យបរាជ័យពេលរកឃើញបញ្ហាធ្ងន់ធ្ងរ",
  "Sign images and verify signatures at deploy time": "ចុះហត្ថលេខា image ហើយផ្ទៀងផ្ទាត់ហត្ថលេខាពេលដាក់ឱ្យប្រើ",
  "Use BuildKit secret mounts instead of build args for credentials": "ប្រើ BuildKit secret mount ជំនួស build arg សម្រាប់ព័ត៌មានសម្ងាត់",
  "Short-lived registry credentials; docker login --password-stdin": "ព័ត៌មានសម្ងាត់ registry មានអាយុខ្លី ប្រើ docker login --password-stdin",
  "TLS with a trusted certificate (no insecure-registries)": "TLS ជាមួយវិញ្ញាបនបត្រដែលទុកចិត្តបាន (មិនប្រើ insecure-registries)",
  "Authentication and per-repository access control": "ការផ្ទៀងផ្ទាត់ និងការគ្រប់គ្រងសិទ្ធិតាម repository នីមួយៗ",
  "Credential helper instead of plain config.json": "ប្រើ credential helper ជំនួស config.json អត្ថបទធម្មតា",
  "Retention and garbage collection": "ការរក្សាទុក និងការសម្អាតទិន្នន័យចាស់ (garbage collection)",
  "Prefer SSH contexts; otherwise TLS with client certificates (tlsverify)":
    "ចូលចិត្ត SSH context បើមិនដូច្នេះទេប្រើ TLS ជាមួយវិញ្ញាបនបត្រអតិថិជន (tlsverify)",
  "Never expose tcp port 2375": "កុំបើកច្រក tcp 2375",
  "Firewall the API port to known addresses": "ប្រើ firewall កំណត់ច្រក API ឱ្យតែអាសយដ្ឋានដែលស្គាល់",
  "Autolock managers; rotate join tokens": "បើក autolock លើ manager ហើយប្តូរ join token ជាប្រចាំ",
  "Use Swarm secrets and configs": "ប្រើ Swarm secret និង config",
  "Open only the Swarm ports between nodes (2377, 7946, 4789)": "បើកតែច្រក Swarm រវាង node (2377, 7946, 4789)",
  "Encrypt overlay networks that carry sensitive traffic": "អ៊ិនគ្រីបបណ្តាញ overlay ដែលដឹកចរាចរណ៍រសើប",
  "Back up named volumes before any deletion (see the volume backup script generator).":
    "បម្រុងទុក volume ដែលមានឈ្មោះមុនលុបអ្វីៗ (មើលឧបករណ៍បង្កើតស្គ្រីបបម្រុងទុក volume)។",
  "Export compose files, daemon.json and unit overrides to version control":
    "នាំចេញឯកសារ compose, daemon.json និង unit override ទៅប្រព័ន្ធគ្រប់គ្រងកំណែ",
  "Try the new version on a staging host with a copy of the data": "សាកល្បងកំណែថ្មីលើម៉ាស៊ីន staging ជាមួយច្បាប់ចម្លងទិន្នន័យ",
  "Plan a maintenance window; tell the users": "រៀបចំផែនការពេលថែទាំ ហើយជូនដំណឹងដល់អ្នកប្រើ",
  "Check live-restore in daemon.json (containers can keep running while dockerd restarts)":
    "ពិនិត្យ live-restore ក្នុង daemon.json (container អាចបន្តដំណើរការពេល dockerd ចាប់ផ្តើមឡើងវិញ)",
  "Restart the service and check: docker version, docker info": "ចាប់ផ្តើមសេវាឡើងវិញ ហើយពិនិត្យ៖ docker version, docker info",
  "docker ps: every expected container is up; docker ps --filter health=unhealthy is empty":
    "docker ps៖ container ទាំងអស់ដែលរំពឹងទុកកំពុងដំណើរការ ហើយ docker ps --filter health=unhealthy ទទេ",
  "Application smoke test and log check (docker logs --since 10m)": "សាកល្បងកម្មវិធីដោយរហ័ស និងពិនិត្យកំណត់ហេតុ (docker logs --since 10m)",
  "docker compose config -q for each project; docker compose up -d only where images changed":
    "docker compose config -q សម្រាប់គម្រោងនីមួយៗ ហើយ docker compose up -d តែកន្លែងដែល image ផ្លាស់ប្តូរ",
  "Check disk use (docker system df): older versions may keep data in a different image store":
    "ពិនិត្យការប្រើថាស (docker system df)៖ កំណែចាស់អាចរក្សាទិន្នន័យក្នុង image store ផ្សេង",
  "Record the new versions in your inventory": "កត់ត្រាកំណែថ្មីក្នុងបញ្ជីសារពើភ័ណ្ឌរបស់អ្នក",
  "Keep the previous packages or installer": "រក្សាកញ្ចប់ ឬកម្មវិធីតំឡើងមុន",
  "Know the downgrade command and that data written by a newer version may not open in an older one":
    "ដឹងពាក្យបញ្ជាបន្ទាបកំណែ ហើយដឹងថាទិន្នន័យដែលសរសេរដោយកំណែថ្មីអាចបើកមិនបានក្នុងកំណែចាស់",
  "Restore from the verified backup if the data directory was changed": "ស្តារពីការបម្រុងទុកដែលបានផ្ទៀងផ្ទាត់ ប្រសិនបើថតទិន្នន័យបានផ្លាស់ប្តូរ",
  "Close running work; Docker Desktop restarts its VM": "បិទការងារដែលកំពុងដំណើរការ ព្រោះ Docker Desktop ចាប់ផ្តើម VM របស់វាឡើងវិញ",
  "Install the new Docker Desktop release over the old one": "តំឡើង Docker Desktop ថ្មីពីលើកំណែចាស់",
};
const ITEM_RES: [RegExp, (m: RegExpExecArray) => string][] = [
  [
    /^Read the release notes of every version between (\S+) and (\S+) \(deprecations, removed flags, default changes\)$/,
    (m) => `អានកំណត់ចំណាំចេញផ្សាយនៃគ្រប់កំណែចន្លោះ ${m[1]} និង ${m[2]} (ការបដិសេធ ជម្រើសដែលត្រូវបានដកចេញ ការផ្លាស់ប្តូរលំនាំដើម)`,
  ],
  [/^Record the current state: (.*)$/, (m) => `កត់ត្រាស្ថានភាពបច្ចុប្បន្ន៖ ${m[1]}`],
  [
    /^Update the package repository metadata, then install the pinned target version of (.*)$/,
    (m) => `ធ្វើបច្ចុប្បន្នភាពទិន្នន័យ repository កញ្ចប់ បន្ទាប់មកតំឡើងកំណែគោលដៅដែលបានចាក់សោនៃ ${m[1]}`,
  ],
];

/** Diagnostic messages of the validators, analyzers and reports. A rule matches the message after an optional "id: " prefix
 * (severity, line number, service name) which is kept as written. Groups are numbered from 1 within the message. */
const MSG: [string, string][] = [
  ["(.*)@all interfaces", "$1@interface ទាំងអស់"],
  ['("[^"]*")  # use the long syntax for tmpfs size and mode', "$1  # ប្រើទម្រង់វែងសម្រាប់ទំហំ និងសិទ្ធិរបស់ tmpfs"],
  ['("[^"]*")\\s+# reachable from the host only', "$1   # ភ្ជាប់បានតែពីម៉ាស៊ីនប៉ុណ្ណោះ"],
  ["port 22: avoid SSH inside containers", "ច្រក 22៖ ជៀសវាង SSH ក្នុង container"],
  ["a floating tag: it points to different images over time", "tag អណ្តែត៖ វាចង្អុលទៅ image ផ្សេងៗគ្នាតាមពេលវេលា"],
  ["must not start with \\. or -", "មិនត្រូវចាប់ផ្តើមដោយ . ឬ -"],
  ["only letters, digits, _ \\. - are allowed", "អនុញ្ញាតតែអក្សរ លេខ _ . - ប៉ុណ្ណោះ"],
  [
    'invalid repository component "([^"]*)" \\(lowercase letters, digits and separators \\. _ __ -\\)',
    'ផ្នែក repository "$1" មិនត្រឹមត្រូវ (អក្សរតូច លេខ និងសញ្ញាបំបែក . _ __ -)',
  ],
  ["write (\\S+) \\(aliases are not accepted by every tool\\)", "សរសេរ $1 (ឈ្មោះក្លែងមិនត្រូវបានទទួលយកដោយគ្រប់ឧបករណ៍ទេ)"],
  ["add the variant: (.*)", "បន្ថែម variant៖ $1"],
  ["not pinned by digest \\(tags can be re-pushed\\)", "មិនបានចាក់សោដោយ digest (tag អាចត្រូវបាន push ម្តងទៀត)"],
  ["slim variant: fewer build tools than the full image", "variant slim៖ មានឧបករណ៍ build តិចជាង image ពេញ"],
  ["no tag: resolves to :latest", "គ្មាន tag៖ ត្រូវបានដោះស្រាយទៅជា :latest"],
  ["floating tag latest", "tag អណ្តែត latest"],
  [
    "the kernel killed it for memory \\(limit (.*?)\\): raise --memory or fix the leak",
    "kernel បានសម្លាប់វាដោយសារអស់ memory (កំណត់ $1)៖ បង្កើន --memory ឬជួសជុលការលេច memory",
  ],
  [
    "docker kill, a docker stop that timed out, or the kernel OOM killer: check OOMKilled in docker inspect and the memory limit",
    "docker kill, docker stop ដែលអស់ពេល ឬ kernel OOM killer៖ ពិនិត្យ OOMKilled ក្នុង docker inspect និងដែនកំណត់ memory",
  ],
  ["the policy looks consistent with the current state", "គោលការណ៍ហាក់ដូចជាស៊ីសង្វាក់នឹងស្ថានភាពបច្ចុប្បន្ន"],
  ["the limit of (\\d+) retries is used up: it will not restart again", "ដែនកំណត់ $1 ដងនៃការព្យាយាមត្រូវបានប្រើអស់៖ វានឹងមិនចាប់ផ្តើមឡើងវិញទៀតទេ"],
  [
    "no healthcheck is configured: Docker cannot report healthy or unhealthy",
    "មិនបានកំណត់ healthcheck ទេ៖ Docker មិនអាចរាយការណ៍ថា healthy ឬ unhealthy បានទេ",
  ],
  ["the timeout is not shorter than the interval", "timeout មិនខ្លីជាងចន្លោះពេលទេ"],
  [
    "no start_period: slow starters fail probes before they are ready \\(failures during the start period do not count\\)",
    "គ្មាន start_period៖ កម្មវិធីចាប់ផ្តើមយឺតនឹងបរាជ័យក្នុងការពិនិត្យមុនរួចរាល់ (ការបរាជ័យក្នុងអំឡុង start period មិនត្រូវបានរាប់ទេ)",
  ],
  [
    "anonymous volume \\(random name\\): data is hard to find and is not removed with the container",
    "volume អនាមិក (ឈ្មោះចៃដន្យ)៖ ទិន្នន័យពិបាករក ហើយមិនត្រូវបានលុបជាមួយ container ទេ",
  ],
  ["latest is mutable: deploy by version or digest", "latest អាចផ្លាស់ប្តូរបាន៖ សូមដាក់ឱ្យប្រើតាមកំណែ ឬ digest"],
  ["no tag: latest is used; pin a version or a digest", "គ្មាន tag៖ ប្រើ latest។ សូមចាក់សោកំណែ ឬ digest"],
  ["overlaps Docker default pool (\\S+); fine if nothing else uses it", "ត្រួតគ្នានឹង pool លំនាំដើមរបស់ Docker $1។ មិនអីទេ ប្រសិនបើគ្មានអ្វីផ្សេងប្រើវា"],
  [
    "vfs makes a full copy per layer: very slow and disk hungry; use it only when nothing else works\\.",
    "vfs ចម្លងពេញលេញក្នុងមួយ layer៖ យឺតខ្លាំង និងប្រើថាសច្រើន។ ប្រើតែនៅពេលគ្មានអ្វីផ្សេងដំណើរការ។",
  ],
  ["line is not KEY=VALUE", "បន្ទាត់មិនមែនជា KEY=VALUE ទេ"],
  ["(\\S+) was already set on line (\\d+); the last one wins", "$1 ត្រូវបានកំណត់រួចហើយនៅបន្ទាត់ $2។ តម្លៃចុងក្រោយត្រូវបានប្រើ"],
  [
    "(\\S+) holds a real-looking secret: keep this file out of git and out of images",
    "$1 មានតម្លៃដែលមើលទៅដូចសម្ងាត់ពិត៖ កុំដាក់ឯកសារនេះក្នុង git និង image",
  ],
  ["(\\S+) is not a valid variable name", "$1 មិនមែនជាឈ្មោះអថេរត្រឹមត្រូវទេ"],
  ["spaces around = \\(shells reject it; Compose trims it\\)", "មានដកឃ្លាជុំវិញ = (shell បដិសេធវា ហើយ Compose កាត់វាចោល)"],
  ["double quote is never closed", "សញ្ញាសម្រង់ពីរមិនត្រូវបានបិទទេ"],
  [
    "'export' is accepted by Compose but ignored by 'docker run --env-file' \\(it keeps the word in the key\\)",
    "'export' ត្រូវបានទទួលយកដោយ Compose ប៉ុន្តែ 'docker run --env-file' មិនអើពើ (វារក្សាពាក្យនោះក្នុង key)",
  ],
  ['"no-new-privileges": true makes it the default for containers', '"no-new-privileges": true ធ្វើឱ្យវាជាលំនាំដើមសម្រាប់ container'],
  [
    'containers on the default bridge can talk to each other; "icc": false restricts it',
    'container លើ bridge លំនាំដើមអាចនិយាយទៅកាន់គ្នាបាន៖ "icc": false កំហិតវា',
  ],
  ["removed: use data-root", "ត្រូវបានដកចេញ៖ សូមប្រើ data-root"],
  [
    "not a documented daemon\\.json option \\(dockerd refuses unknown keys\\)",
    "មិនមែនជាជម្រើស daemon.json ដែលមានឯកសារទេ (dockerd បដិសេធ key មិនស្គាល់)",
  ],
  ['values must be strings \\(("[^"]*": "[^"]*")\\)', "តម្លៃត្រូវតែជា string ($1)"],
  ["json-file without max-size grows without limit", "json-file ដែលគ្មាន max-size លូតលាស់ដោយគ្មានកំណត់"],
  [
    "'hosts' in daemon\\.json conflicts with -H in the systemd unit \\(fd://\\): use a drop-in that clears ExecStart flags or remove one",
    "'hosts' ក្នុង daemon.json ប៉ះទង្គិចនឹង -H ក្នុង systemd unit (fd://)៖ ប្រើ drop-in ដែលសម្អាតជម្រើស ExecStart ឬដកមួយចេញ",
  ],
  ["a TCP API socket without TLS gives root access to anyone who reaches it", "TCP API socket ដែលគ្មាន TLS ផ្តល់សិទ្ធិ root ដល់អ្នកដែលភ្ជាប់ដល់វា"],
  [
    "traffic to these registries is not verified; use a CA-signed or locally trusted certificate instead",
    "ចរាចរណ៍ទៅ registry ទាំងនេះមិនត្រូវបានផ្ទៀងផ្ទាត់ទេ៖ សូមប្រើវិញ្ញាបនបត្រចុះហត្ថលេខាដោយ CA ឬដែលទុកចិត្តក្នុងមូលដ្ឋានជំនួស",
  ],
  [
    '"live-restore": true keeps containers running while the daemon restarts \\(not with Swarm\\)',
    '"live-restore": true រក្សា container ឱ្យដំណើរការពេល daemon ចាប់ផ្តើមឡើងវិញ (មិនមែនជាមួយ Swarm)',
  ],
  ["experimental features are on", "មុខងារពិសោធន៍ត្រូវបានបើក"],
  ["capabilities not dropped to a minimum", "capability មិនត្រូវបានដកឱ្យនៅតិចបំផុតទេ"],
  ["writable root file system", "root file system អាចសរសេរបាន"],
  ["no memory limit", "គ្មានដែនកំណត់ memory"],
  ["no pids limit", "គ្មានដែនកំណត់ pids"],
  ["ports published on all interfaces", "ច្រកត្រូវបានបើកលើ interface ទាំងអស់"],
  ["(\\S+) is not a syscall name \\(lower case letters, digits, _\\)", "$1 មិនមែនជាឈ្មោះ syscall ទេ (អក្សរតូច លេខ _)"],
  ["Collect several snapshots under load before you change limits\\.", "ប្រមូល snapshot ច្រើនក្នុងអំឡុងបន្ទុកមុនផ្លាស់ប្តូរដែនកំណត់។"],
  ["Set --memory \\(and --cpus\\) for containers without limits\\.", "កំណត់ --memory (និង --cpus) សម្រាប់ container ដែលគ្មានដែនកំណត់។"],
  [
    "Add Prometheus and cAdvisor for history \\(see the monitoring stack generator\\)\\.",
    "បន្ថែម Prometheus និង cAdvisor សម្រាប់ប្រវត្តិ (មើលឧបករណ៍បង្កើត monitoring stack)។",
  ],
  ["No container is above 80% CPU or 85% memory\\.", "គ្មាន container ណាលើស 80% CPU ឬ 85% memory ទេ។"],
  ["Quiet period\\.", "រយៈពេលស្ងប់ស្ងាត់។"],
  ["No memory limit: (.*)", "គ្មានដែនកំណត់ memory៖ $1"],
  ["Memory in use: (.*)", "Memory ដែលកំពុងប្រើ៖ $1"],
  [
    "COPY \\. sends the whole build context: \\.git, node_modules and build output slow the build and bust the cache\\. Add a \\.dockerignore \\(the \\.dockerignore generator in this family writes one\\)\\.",
    "COPY . ផ្ញើ build context ទាំងមូល៖ .git, node_modules និងលទ្ធផល build ធ្វើឱ្យ build យឺត និងបំផ្លាញ cache។ បន្ថែម .dockerignore (ឧបករណ៍បង្កើត .dockerignore ក្នុងក្រុមនេះសរសេរមួយ)។",
  ],
  [
    "COPY \\. sends the whole build context: \\.git, node_modules and build output slow the build and bust the cache\\.",
    "COPY . ផ្ញើ build context ទាំងមូល៖ .git, node_modules និងលទ្ធផល build ធ្វើឱ្យ build យឺត និងបំផ្លាញ cache។",
  ],
  [
    "Add a \\.dockerignore \\(the \\.dockerignore generator in this family writes one\\)\\.",
    "បន្ថែម .dockerignore (ឧបករណ៍បង្កើត .dockerignore ក្នុងក្រុមនេះសរសេរមួយ)។",
  ],
  [
    "Build tools and sources stay in the final image \\(single stage\\)\\. Use a multi-stage build: build in one stage, COPY --from=build only the result into a small runtime stage\\.",
    "ឧបករណ៍ build និងកូដប្រភពនៅតែមានក្នុង image ចុងក្រោយ (មួយដំណាក់កាល)។ ប្រើ multi-stage build៖ build ក្នុងដំណាក់កាលមួយ ហើយ COPY --from=build តែលទ្ធផលទៅដំណាក់កាលដំណើរការតូច។",
  ],
  ["Build tools and sources stay in the final image \\(single stage\\)\\.", "ឧបករណ៍ build និងកូដប្រភពនៅតែមានក្នុង image ចុងក្រោយ (មួយដំណាក់កាល)។"],
  [
    "Use a multi-stage build: build in one stage, COPY --from=build only the result into a small runtime stage\\.",
    "ប្រើ multi-stage build៖ build ក្នុងដំណាក់កាលមួយ ហើយ COPY --from=build តែលទ្ធផលទៅដំណាក់កាលដំណើរការតូច។",
  ],
  [
    "Dependencies are installed after 'COPY \\. \\.' \\(line (\\d+)\\): every source change re-runs the install\\.",
    "Dependency ត្រូវបានតំឡើងក្រោយ 'COPY . .' (បន្ទាត់ $1)៖ រាល់ការផ្លាស់ប្តូរកូដប្រភពដំណើរការការតំឡើងម្តងទៀត។",
  ],
  [
    "Copy only the manifest first \\((.*)\\), install, then COPY the rest\\.",
    "ចម្លងតែ manifest ជាមុន ($1) តំឡើង ហើយបន្ទាប់មក COPY ផ្នែកដែលនៅសល់។",
  ],
  ["npm install can change the lock file and is slower than npm ci\\.", "npm install អាចផ្លាស់ប្តូរ lock file ហើយយឺតជាង npm ci។"],
  ["Use npm ci with a committed package-lock\\.json\\.", "ប្រើ npm ci ជាមួយ package-lock.json ដែលបាន commit។"],
  [
    "No BuildKit cache mount: package downloads are repeated when a layer is rebuilt\\.",
    "គ្មាន BuildKit cache mount៖ ការទាញយកកញ្ចប់ត្រូវបានធ្វើម្តងទៀតពេល layer ត្រូវបានបង្កើតឡើងវិញ។",
  ],
  [
    "Add RUN --mount=type=cache,target=<package cache dir> \\(needs BuildKit, default in current Docker\\)\\.",
    "បន្ថែម RUN --mount=type=cache,target=<package cache dir> (ត្រូវការ BuildKit ជាលំនាំដើមក្នុង Docker បច្ចុប្បន្ន)។",
  ],
  [
    "COPY \\. sends the whole build context: \\.git, node_modules and build output slow the build and bust the cache\\.",
    "COPY . ផ្ញើ build context ទាំងមូល៖ .git, node_modules និងលទ្ធផល build ធ្វើឱ្យ build យឺត និងបំផ្លាញ cache។",
  ],
  ["No CPU or memory limit: one service can starve the others\\.", "គ្មានដែនកំណត់ CPU ឬ memory៖ សេវាមួយអាចបង្អត់សេវាផ្សេងទៀត។"],
  ["Set deploy\\.resources\\.limits \\(or mem_limit / cpus\\)\\.", "កំណត់ deploy.resources.limits (ឬ mem_limit / cpus)។"],
  ["Default json-file logging has no rotation\\.", "ការកត់ត្រា json-file លំនាំដើមគ្មានការបង្វិលឯកសារទេ។"],
  [
    "Set logging options max-size and max-file \\(or set it in daemon\\.json\\)\\.",
    "កំណត់ជម្រើសកំណត់ហេតុ max-size និង max-file (ឬកំណត់ក្នុង daemon.json)។",
  ],
  ["No healthcheck: depends_on cannot wait for readiness\\.", "គ្មាន healthcheck៖ depends_on មិនអាចរង់ចាំភាពរួចរាល់បានទេ។"],
  ["Add a healthcheck and use depends_on condition: service_healthy\\.", "បន្ថែម healthcheck ហើយប្រើ depends_on condition: service_healthy។"],
  [
    "Bind mount of (\\S+): slow on Docker Desktop \\(macOS/Windows\\) for large trees such as node_modules\\.",
    "Bind mount នៃ $1៖ យឺតលើ Docker Desktop (macOS/Windows) សម្រាប់ដើមឈើធំៗដូចជា node_modules។",
  ],
  [
    "Keep dependency folders in a named volume or use Compose watch \\(develop\\.watch\\)\\.",
    "រក្សាថត dependency ក្នុង volume មានឈ្មោះ ឬប្រើ Compose watch (develop.watch)។",
  ],
  ["No pids limit\\.", "គ្មានដែនកំណត់ pids។"],
  ["Set pids_limit to contain fork bombs\\.", "កំណត់ pids_limit ដើម្បីទប់ស្កាត់ fork bomb។"],
  [
    "Deleting files in a later layer does not shrink the image: they stay in the earlier layer\\. Delete in the same RUN that created them, or use a multi-stage build\\.",
    "ការលុបឯកសារក្នុង layer ក្រោយមិនបង្រួម image ទេ៖ ពួកវានៅតែនៅ layer មុន។ សូមលុបក្នុង RUN ដូចគ្នាដែលបង្កើតវា ឬប្រើ multi-stage build។",
  ],
  ["Apply the high and medium items first\\.", "អនុវត្តធាតុ high និង medium មុនគេ។"],
  ["Measure build time and image size before and after \\((.*)\\)\\.", "វាស់ពេលវេលា build និងទំហំ image មុន និងក្រោយ ($1)។"],
  ["Re-run this review after the change\\.", "ដំណើរការការពិនិត្យនេះម្តងទៀតបន្ទាប់ពីការផ្លាស់ប្តូរ។"],
  [
    "build is ignored by docker stack deploy: build and push the image first\\.",
    "build ត្រូវបានមិនអើពើដោយ docker stack deploy៖ សូម build និង push image ជាមុន។",
  ],
  ["container_name is ignored: swarm names tasks itself\\.", "container_name ត្រូវបានមិនអើពើ៖ swarm ដាក់ឈ្មោះ task ដោយខ្លួនឯង។"],
  [
    "depends_on is ignored: start order is not enforced, make the app retry its connections\\.",
    "depends_on ត្រូវបានមិនអើពើ៖ លំដាប់ចាប់ផ្តើមមិនត្រូវបានបង្ខំទេ សូមឱ្យកម្មវិធីព្យាយាមភ្ជាប់ម្តងទៀត។",
  ],
  ["restart is ignored: use deploy\\.restart_policy\\.", "restart ត្រូវបានមិនអើពើ៖ ប្រើ deploy.restart_policy។"],
  ["image (\\S+) has no fixed version\\.", "image $1 គ្មានកំណែថេរទេ។"],
  ["no resource limits\\.", "គ្មានដែនកំណត់ធនធានទេ។"],
  [
    "no update_config \\(default stop-first, no automatic rollback\\)\\.",
    "គ្មាន update_config (លំនាំដើម stop-first គ្មានការត្រឡប់ក្រោយស្វ័យប្រវត្តិ)។",
  ],
  ["no healthcheck: updates cannot wait for healthy tasks\\.", "គ្មាន healthcheck៖ ការធ្វើបច្ចុប្បន្នភាពមិនអាចរង់ចាំ task ដែល healthy បានទេ។"],
  [
    "bind mount (\\S+): tasks may run on any node, and the path must exist on all of them \\(and replicas would share it\\)\\.",
    "bind mount $1៖ task អាចដំណើរការលើ node ណាក៏បាន ហើយផ្លូវត្រូវតែមានលើទាំងអស់ (ហើយ replica នឹងចែករំលែកវា)។",
  ],
  [
    "environment variable (\\S+) looks like a secret \\(value not shown\\): use a swarm secret and (\\S+)\\.",
    "អថេរបរិស្ថាន $1 មើលទៅដូចសម្ងាត់ (មិនបង្ហាញតម្លៃ)៖ ប្រើ swarm secret និង $2។",
  ],
  ["port (\\S+) uses the routing mesh on every node\\.", "ច្រក $1 ប្រើ routing mesh លើគ្រប់ node។"],
  ["no deploy section \\(1 replica, no limits, no update policy\\)\\.", "គ្មានផ្នែក deploy (1 replica គ្មានដែនកំណត់ គ្មានគោលការណ៍ធ្វើបច្ចុប្បន្នភាព)។"],
  ["(\\S+) holds a literal secret value in the compose file", "$1 មានតម្លៃសម្ងាត់ដោយផ្ទាល់ក្នុងឯកសារ compose"],
  [
    "64-bit Windows 10 or 11 with virtualization enabled in the firmware \\(check Task Manager, Performance, CPU: Virtualization Enabled\\)\\.",
    "Windows 10 ឬ 11 ម៉ូដ 64-bit ដែលបានបើក virtualization ក្នុង firmware (ពិនិត្យ Task Manager, Performance, CPU: Virtualization Enabled)។",
  ],
  ["WSL 2 \\(works on Home, Pro, Enterprise and Education\\)\\.", "WSL 2 (ដំណើរការលើ Home, Pro, Enterprise និង Education)។"],
  ["Restart Windows if asked\\.", "ចាប់ផ្តើម Windows ឡើងវិញ ប្រសិនបើត្រូវបានសួរ។"],
  ["Restart Windows\\.", "ចាប់ផ្តើម Windows ឡើងវិញ។"],
  [
    "Start Docker Desktop and accept the license agreement\\. Wait for the whale icon to report that Docker is running\\.",
    "បើក Docker Desktop ហើយទទួលយកកិច្ចព្រមព្រៀងអាជ្ញាប័ណ្ណ។ រង់ចាំរហូតរូបតំណាងត្រីបាឡែនរាយការណ៍ថា Docker កំពុងដំណើរការ។",
  ],
  [
    'Paths in bind mounts: use `\\$\\{PWD\\}` in PowerShell \\(`-v "\\$\\{PWD\\}:/app"`\\), `%cd%` in cmd, or /c/Users/\\.\\.\\. in Git Bash\\. Keep project files inside the WSL file system for speed\\.',
    'ផ្លូវក្នុង bind mount៖ ប្រើ `${PWD}` ក្នុង PowerShell (`-v "${PWD}:/app"`), `%cd%` ក្នុង cmd ឬ /c/Users/... ក្នុង Git Bash។ រក្សាឯកសារគម្រោងក្នុងប្រព័ន្ធឯកសារ WSL ដើម្បីល្បឿន។',
  ],
  ["From a container, the host is reachable as host\\.docker\\.internal\\.", "ពី container អាចទៅដល់ម៉ាស៊ីនតាមរយៈ host.docker.internal។"],
  [
    "Limit memory and CPUs for the WSL 2 VM with a \\.wslconfig file \\(see the WSL2 configuration tool\\)\\.",
    "កំណត់ memory និង CPU សម្រាប់ VM WSL 2 ដោយឯកសារ .wslconfig (មើលឧបករណ៍កំណត់រចនាសម្ព័ន្ធ WSL2)។",
  ],
  [
    "Switching to Windows containers: right-click the tray icon, Switch to Windows containers \\(needs Pro or higher\\)\\.",
    "ប្តូរទៅ Windows container៖ ចុចខាងស្តាំលើរូបតំណាង tray ហើយជ្រើស Switch to Windows containers (ត្រូវការ Pro ឬខ្ពស់ជាង)។",
  ],
  [
    "Docker Desktop's license may require a paid plan for larger organizations: check docker\\.com/pricing\\.",
    "អាជ្ញាប័ណ្ណ Docker Desktop អាចតម្រូវឱ្យមានផែនការបង់ប្រាក់សម្រាប់អង្គការធំៗ៖ សូមពិនិត្យ docker.com/pricing។",
  ],
  [
    "Windows Pro, Enterprise or Education with the Hyper-V feature \\(not available on Home\\)\\.",
    "Windows Pro, Enterprise ឬ Education ដែលមានមុខងារ Hyper-V (មិនមានលើ Home ទេ)។",
  ],
  ["Download Docker Desktop Installer\\.exe from (\\S+) and run it\\.", "ទាញយក Docker Desktop Installer.exe ពី $1 ហើយដំណើរការវា។"],
  ["Untick 'Use WSL 2 instead of Hyper-V'\\.", "ដក​ធីក 'Use WSL 2 instead of Hyper-V'។"],
  [
    "Memory and CPU limits are set in Docker Desktop, Settings, Resources\\.",
    "ដែនកំណត់ memory និង CPU ត្រូវបានកំណត់ក្នុង Docker Desktop, Settings, Resources។",
  ],
  [
    "Run the offline package download script \\(see the Offline Package Download Script tool\\)\\. It creates a docker-offline directory with a SHA256SUMS file\\.",
    "ដំណើរការស្គ្រីបទាញយកកញ្ចប់ក្រៅបណ្តាញ (មើលឧបករណ៍ Offline Package Download Script)។ វាបង្កើតថត docker-offline ដែលមានឯកសារ SHA256SUMS។",
  ],
  [
    "Copy docker-offline to the offline host \\(removable media or an approved file transfer\\)\\. Verify the files arrived intact:",
    "ចម្លង docker-offline ទៅម៉ាស៊ីនក្រៅបណ្តាញ (ឧបករណ៍ផ្ទុកចល័ត ឬការផ្ទេរឯកសារដែលបានអនុម័ត)។ ផ្ទៀងផ្ទាត់ថាឯកសារមកដល់គ្រប់ចំណុច៖",
  ],
  [
    "Transfer images with docker save on the online side and docker load -i on the offline host \\(see the Offline Image Transfer Script tool\\), or run a private registry inside the network\\.",
    "ផ្ទេរ image ដោយ docker save នៅខាងមានអ៊ីនធឺណិត និង docker load -i នៅលើម៉ាស៊ីនក្រៅបណ្តាញ (មើលឧបករណ៍ Offline Image Transfer Script) ឬដំណើរការ private registry ក្នុងបណ្តាញ។",
  ],
  [
    "Always match the CPU architecture \\(x86_64 or aarch64\\) of packages and images with the offline host\\.",
    "ត្រូវតែផ្គូផ្គងស្ថាបត្យកម្ម CPU (x86_64 ឬ aarch64) នៃកញ្ចប់ និង image ជាមួយម៉ាស៊ីនក្រៅបណ្តាញ។",
  ],
  ["identity is refused: the server may answer 406 if it cannot compress", "identity ត្រូវបានបដិសេធ៖ ម៉ាស៊ីនមេអាចឆ្លើយ 406 ប្រសិនបើវាមិនអាចបង្ហាប់បាន"],
];
const MSG_RE: [RegExp, string][] = MSG.map(([k, v]) => [new RegExp(`^${k}$`), v]);
/** Offsets where a message may start: the line start and after every ": ". */
function translateMsg(body: string): string | null {
  const starts = [0];
  for (let i = body.indexOf(": "); i >= 0; i = body.indexOf(": ", i + 1)) starts.push(i + 2);
  for (const at of starts) {
    const rest = body.slice(at);
    for (const [re, km] of MSG_RE) {
      if (!re.test(rest)) continue;
      const head = body.slice(0, at).replace(/(^|\s)Fix: $/, "$1ដំណោះស្រាយ៖ ");
      return head + rest.replace(re, km);
    }
  }
  return null;
}

const PREFIX: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^For: (.*?)\. Generated text: review it before you run it\.$/, (m) => `សម្រាប់៖ ${m[1]}។ អត្ថបទដែលបង្កើត៖ សូមពិនិត្យមុនដំណើរការ។`],
  [/^For: (.*?)\.$/, (m) => `សម្រាប់៖ ${m[1]}។`],
  [
    /^Variables to define in Settings > CI\/CD \(masked\/protected\): (.*)$/,
    (m) => `អថេរដែលត្រូវកំណត់ក្នុង Settings > CI/CD (បិទបាំង/ការពារ)៖ ${m[1]}`,
  ],
  [/^Linux: (\S+) \(or (\S+) for rootless\), then: (.*)$/, (m) => `Linux៖ ${m[1]} (ឬ ${m[2]} សម្រាប់ rootless) បន្ទាប់មក៖ ${m[3]}`],
];

/** Khmer text of one comment body, or null when there is no translation. */
function translateBody(body: string): string | null {
  const direct = DICT[body] ?? ITEMS[body] ?? K04[body];
  if (direct) return direct;
  for (const [re, km] of K04_RE) if (re.test(body)) return body.replace(re, km);
  for (const [re, f] of ITEM_RES) {
    const m = re.exec(body);
    if (m) return f(m);
  }
  for (const [re, f] of PREFIX) {
    const m = re.exec(body);
    if (m) return f(m);
  }
  return translateMsg(body);
}

const LINE = /^(\s*(?:\/\/\s+|#\s+|- \[ \] |- |")?)(\d+[.)]\s+)?(WARNING: )?(.*?)("?,?)$/;

/** Translates the known comment lines of a generated text into Khmer; every other line is returned unchanged. */
export function khComments(text: string): string {
  return text
    .split("\n")
    .map((l) => {
      const m = LINE.exec(l);
      if (!m) return l;
      const [, lead, num = "", warn, body, tail] = m;
      const json = lead.endsWith('"');
      const t = translateBody(json ? body.replace(/\\"/g, '"') : body);
      if (t === null) return l;
      return `${lead}${num}${warn ? WARN_KH : ""}${json ? t.replace(/"/g, '\\"') : t}${tail}`;
    })
    .join("\n");
}

/** Translates the known message strings inside a structured (JSON) result; keys, numbers and unknown strings are kept. */
export function khDeep<T>(v: T): T {
  if (typeof v === "string") return khComments(v) as unknown as T;
  if (Array.isArray(v)) return v.map(khDeep) as unknown as T;
  if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype)
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, khDeep(x)])) as T;
  return v;
}
