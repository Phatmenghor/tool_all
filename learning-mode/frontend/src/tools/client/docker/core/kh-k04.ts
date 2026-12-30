/* Second part of the Khmer dictionary used by kh-lines.ts: generator comments, report headings and troubleshooting notes.
 * Keys are comment or message bodies (without the "# " marker or "N. " number); commands, flags and names stay as written. */

export const K04: Record<string, string> = {
  // containers, images, ports
  "MAINTAINER is deprecated": "MAINTAINER លែងត្រូវបានណែនាំឱ្យប្រើ",
  "(none: required at build time)": "(គ្មាន៖ ត្រូវការនៅពេល build)",
  "(root: no USER set)": "(root៖ មិនបានកំណត់ USER)",
  "(all interfaces)": "(គ្រប់ចំណុចប្រទាក់បណ្ដាញ)",
  "(not shown)": "(មិនបានបង្ហាញ)",
  "(not stated)": "(មិនបានបញ្ជាក់)",
  "(not set)": "(មិនបានកំណត់)",
  "(none declared)": "(មិនបានប្រកាស)",
  "(not in the pasted JSON)": "(គ្មានក្នុង JSON ដែលបានបិទភ្ជាប់)",
  "(still running or unknown)": "(នៅដំណើរការ ឬមិនដឹង)",
  "(no successful check in the stored log)": "(គ្មានការពិនិត្យជោគជ័យក្នុងកំណត់ត្រាដែលបានរក្សាទុក)",
  "Ctrl-C is proxied to the container and may stop it; detach with Ctrl-p Ctrl-q (or set the detach keys)":
    "Ctrl-C ត្រូវបានបញ្ជូនទៅ container ហើយអាចបញ្ឈប់វា។ ផ្ដាច់ចេញដោយ Ctrl-p Ctrl-q (ឬកំណត់គ្រាប់ចុចផ្ដាច់)",
  "ECR Public tokens are only issued in us-east-1": "token របស់ ECR Public ចេញឱ្យតែក្នុង us-east-1 ប៉ុណ្ណោះ",
  // network
  "Linux only: a macvlan shim so the host can reach its macvlan containers (not persistent across reboots):":
    "សម្រាប់ Linux ប៉ុណ្ណោះ៖ ចំណុចប្រទាក់ macvlan ជំនួយ ដើម្បីឱ្យម៉ាស៊ីនមេទាក់ទង container macvlan របស់វាបាន (បាត់ក្រោយបើកម៉ាស៊ីនឡើងវិញ)៖",
  "- L3 mode has no gateway option: do not set --gateway.": "- របៀប L3 គ្មានជម្រើស gateway ទេ៖ កុំកំណត់ --gateway។",
  "- Images must already be present or pulled before the container is placed only on an internal network.":
    "- ត្រូវមាន ឬទាញ image រួចរាល់ មុនដាក់ container នៅលើតែបណ្ដាញ internal។",
  "Compose pattern: 'app' sits on both networks, the database only on the internal one:":
    "គំរូ Compose៖ 'app' ស្ថិតលើបណ្ដាញទាំងពីរ ចំណែកមូលដ្ឋានទិន្នន័យស្ថិតតែលើបណ្ដាញ internal៖",
  "Create it once if it is missing (outside Compose):": "បង្កើតវាម្ដង ប្រសិនបើមិនទាន់មាន (ក្រៅ Compose)៖",
  "In each compose file that uses it:": "ក្នុងឯកសារ compose នីមួយៗដែលប្រើវា៖",
  "Compose Specification (the subnet is declared once under networks):": "ការបញ្ជាក់ Compose (subnet ប្រកាសតែម្ដងក្រោម networks)៖",
  "Plain docker run equivalents (create the network first with a --subnet):": "ពាក្យបញ្ជា docker run សមមូល (បង្កើតបណ្ដាញជាមុនដោយមាន --subnet)៖",
  "Verify inside the container:": "ផ្ទៀងផ្ទាត់នៅក្នុង container៖",
  "Verify from another container on the same network:": "ផ្ទៀងផ្ទាត់ពី container ផ្សេងលើបណ្ដាញដូចគ្នា៖",
  "Compose Specification equivalent (IPv6 addresses must be quoted):": "ទម្រង់ Compose សមមូល (អាសយដ្ឋាន IPv6 ត្រូវដាក់ក្នុងសញ្ញាសម្រង់)៖",
  "Result in /etc/hosts of the container:": "លទ្ធផលក្នុង /etc/hosts របស់ container៖",
  "All commands below only read or probe; they change nothing.": "ពាក្យបញ្ជាខាងក្រោមទាំងអស់គ្រាន់តែអាន ឬសាកពិនិត្យ ដោយមិនផ្លាស់ប្ដូរអ្វីទេ។",
  "Is the container on a network that can see the target?": "តើ container ស្ថិតលើបណ្ដាញដែលមើលឃើញគោលដៅឬទេ?",
  "DNS from inside the container:": "DNS ពីក្នុង container៖",
  "TCP port (needs nc in the image):": "ច្រក TCP (ត្រូវការ nc ក្នុង image)៖",
  "HTTP (needs curl or wget in the image):": "HTTP (ត្រូវការ curl ឬ wget ក្នុង image)៖",
  "ICMP (many networks block it; a failed ping alone proves nothing):": "ICMP (បណ្ដាញជាច្រើនរារាំងវា ដូច្នេះ ping បរាជ័យតែមួយមុខមិនបញ្ជាក់អ្វីទេ)៖",
  "Without tools in the image: a temporary container on the same network:": "បើ image គ្មានឧបករណ៍៖ ប្រើ container បណ្ដោះអាសន្នលើបណ្ដាញដូចគ្នា៖",
  "Another container or host process already uses that host port.": "container ឬដំណើរការផ្សេងលើម៉ាស៊ីនមេកំពុងប្រើច្រកនោះរួចហើយ។",
  "The subnet you asked for overlaps an existing Docker network.": "subnet ដែលអ្នកស្នើ ជាន់គ្នាជាមួយបណ្ដាញ Docker ដែលមានស្រាប់។",
  "The name does not resolve: the containers may not share a user-defined network or DNS servers are unreachable.":
    "មិនអាចបម្លែងឈ្មោះបានទេ៖ container អាចមិនស្ថិតលើបណ្ដាញដែលអ្នកកំណត់រួមគ្នា ឬមិនអាចទៅដល់ម៉ាស៊ីនមេ DNS។",
  "Keep a second SSH session open while you test.": "រក្សា SSH session ទីពីរឱ្យបើក ពេលអ្នកកំពុងសាកល្បង។",
  "Linux, run as root. Read-only first:": "Linux ដំណើរការជា root។ ដំបូងអានតែប៉ុណ្ណោះ៖",
  "(the ACCEPT is inserted last so it sits first; container port 80 is the DNAT target)":
    "(ACCEPT ត្រូវបានបញ្ចូលចុងក្រោយ ដើម្បីឱ្យវានៅលំដាប់ទីមួយ។ ច្រក container 80 ជាគោលដៅ DNAT)",
  "Linux with firewalld: docker zone and a rich rule.": "Linux ដែលមាន firewalld៖ docker zone និង rich rule មួយ។",
  "Published ports reach containers through the docker zone; if a port stays open, add a deny rule to DOCKER-USER with firewall-cmd --direct.":
    "ច្រកដែលបានបើកទៅដល់ container តាម docker zone។ បើច្រកនៅតែបើក សូមបន្ថែមច្បាប់បដិសេធទៅ DOCKER-USER ដោយ firewall-cmd --direct។",
  // volumes
  "- Back it up before you remove the container: see the volume backup script generator.":
    "- បម្រុងទុកវាមុនលុប container៖ មើល volume backup script generator។",
  "Named volumes": "volume ដែលមានឈ្មោះ",
  "Plain docker run:": "docker run ធម្មតា៖",
  "External volumes must exist first:": "volume ខាងក្រៅត្រូវមានជាមុន៖",
  "Find the generated volume (read-only):": "ស្វែងរក volume ដែលបានបង្កើត (អានតែប៉ុណ្ណោះ)៖",
  "Anonymous volumes stay behind after 'docker rm'; use 'docker rm -v' or the volume prune generator to review and remove them.":
    "volume គ្មានឈ្មោះនៅសល់ក្រោយ 'docker rm'។ ប្រើ 'docker rm -v' ឬ volume prune generator ដើម្បីពិនិត្យ និងលុបវា។",
  "- The size counts against the container memory limit.": "- ទំហំនេះរាប់បញ្ចូលក្នុងដែនកំណត់អង្គចងចាំរបស់ container។",
  "- Contents are never written to disk and vanish on stop.": "- ខ្លឹមសារមិនត្រូវបានសរសេរទៅថាសទេ ហើយបាត់ពេលបញ្ឈប់។",
  "- Container side is read-only; the host copy can still change.": "- ខាង container អានបានតែប៉ុណ្ណោះ ប៉ុន្តែច្បាប់ចម្លងលើម៉ាស៊ីនមេនៅតែអាចផ្លាស់ប្ដូរ។",
  "Whole container read-only (stricter):": "container ទាំងមូលអានបានតែប៉ុណ្ណោះ (តឹងរ៉ឹងជាង)៖",
  "Check again with the command from step 1.": "ពិនិត្យម្ដងទៀតដោយពាក្យបញ្ជាពីជំហាន 1។",
  "Confirmation ticked: no extra flag is needed; this tool never adds --force.":
    "បានធីកបញ្ជាក់៖ មិនត្រូវការជម្រើសបន្ថែមទេ។ ឧបករណ៍នេះមិនបន្ថែម --force ឡើយ។",
  "Volume backup": "ការបម្រុងទុក volume",
  "The archives hold raw data (possibly secrets): keep them out of git and restrict access.":
    "បណ្ណសារមានទិន្នន័យដើម (អាចមានព័ត៌មានសម្ងាត់)៖ កុំដាក់ក្នុង git ហើយកម្រិតសិទ្ធិចូលប្រើ។",
  "Create the volume and extract:": "បង្កើត volume ហើយពន្លា៖",
  "The source is mounted read-only and is not deleted. Stop containers that write to it first.":
    "ប្រភពត្រូវបានភ្ជាប់បែបអានតែប៉ុណ្ណោះ ហើយមិនត្រូវបានលុបទេ។ បញ្ឈប់ container ដែលសរសេរចូលវាជាមុន។",
  "Read-only size check:": "ពិនិត្យទំហំ (អានតែប៉ុណ្ណោះ)៖",
  "Copy files": "ចម្លងឯកសារ",
  "Container to host (-a keeps owners; a trailing /. copies the directory contents):":
    "ពី container ទៅម៉ាស៊ីនមេ(-a រក្សាម្ចាស់ឯកសារ។ /. នៅខាងចុងចម្លងខ្លឹមសារថត)៖",
  "Host to container (overwrites same-name files without asking):": "ពីម៉ាស៊ីនមេទៅ container (សរសេរជាន់ឯកសារឈ្មោះដូចគ្នាដោយមិនសួរ)៖",
  "Into or out of a volume with no running container (helper container, read-only on the way out):":
    "ចូល ឬចេញពី volume ដែលគ្មាន container កំពុងដំណើរការ (ប្រើ container ជំនួយ។ ពេលចម្លងចេញ អានតែប៉ុណ្ណោះ)៖",
  "Remove selected volumes": "លុប volume ដែលបានជ្រើស",
  "Read-only preview: which containers still use them?": "មើលជាមុន (អានតែប៉ុណ្ណោះ)៖ តើ container ណាខ្លះនៅប្រើវា?",
  "Backup hint, per volume (see the volume backup script generator):": "ណែនាំការបម្រុងទុកតាម volume នីមួយៗ (មើល volume backup script generator)៖",
  "Remove (no -f: Docker refuses volumes that are in use):": "លុប (គ្មាន -f៖ Docker បដិសេធ volume ដែលកំពុងប្រើ)៖",
  "Remove (force ticked: -f added; it skips the in-use safety check):": "លុប (បានធីកបង្ខំ៖ បន្ថែម -f ដែលរំលងការពិនិត្យសុវត្ថិភាពថាកំពុងប្រើឬអត់)៖",
  "Data root is the default: make sure /var/lib/docker has its own large partition or move it with data-root in daemon.json.":
    "ប្រើ data root លំនាំដើម៖ ត្រូវប្រាកដថា /var/lib/docker មាន partition ធំដាច់ដោយឡែក ឬប្ដូរទីតាំងដោយ data-root ក្នុង daemon.json។",
  // environment, config, daemon
  "Compose Specification (no top-level version: key).": "ការបញ្ជាក់ Compose (គ្មាន key version: នៅកម្រិតលើ)។",
  "Backup retention": "រយៈពេលរក្សាទុកច្បាប់បម្រុង",
  "Create the files yourself, outside git, with restrictive permissions:": "បង្កើតឯកសារដោយខ្លួនឯង នៅក្រៅ git ដោយមានសិទ្ធិតឹងរ៉ឹង៖",
  "Add secrets/ to .gitignore.": "បន្ថែម secrets/ ទៅ .gitignore។",
  "Read-only check: docker exec CONTAINER ls -l /run/secrets": "ពិនិត្យ (អានតែប៉ុណ្ណោះ)៖ docker exec CONTAINER ls -l /run/secrets",
  "Swarm (stores the file in the cluster):": "Swarm (រក្សាទុកឯកសារក្នុង cluster)៖",
  "Read-only check: docker config ls; docker config inspect --pretty NAME":
    "ពិនិត្យ (អានតែប៉ុណ្ណោះ)៖ docker config ls; docker config inspect --pretty NAME",
  "Back up the old file first; validate with the daemon.json validator.": "បម្រុងទុកឯកសារចាស់ជាមុន ហើយផ្ទៀងផ្ទាត់ដោយ daemon.json validator។",
  "BuildKit builder config (buildkitd.toml):": "ការកំណត់ BuildKit builder (buildkitd.toml)៖",
  "A single build:": "build តែមួយ៖",
  "Docker Desktop: Settings, Resources, Proxies.": "Docker Desktop៖ Settings, Resources, Proxies។",
  "Run one command against it without switching:": "ដំណើរការពាក្យបញ្ជាមួយលើវាដោយមិនប្ដូរ context៖",
  "Rootless Docker setup (Linux, run as the normal user unless 'sudo' is shown). Read each step first.":
    "ការរៀបចំ Docker rootless (Linux ដំណើរការជាអ្នកប្រើធម្មតា លើកលែងតែមានសរសេរ 'sudo')។ អានជំហាននីមួយៗជាមុន។",
  "Prerequisite: Docker CE packages installed (docker-ce-rootless-extras) and a kernel with user namespaces.":
    "លក្ខខណ្ឌជាមុន៖ បានតំឡើង package Docker CE (docker-ce-rootless-extras) និង kernel ដែលមាន user namespaces។",
  "If a rootful daemon is running, stop it so the sockets do not clash (this stops running containers):":
    "បើ daemon ដែលប្រើ root កំពុងដំណើរការ សូមបញ្ឈប់វាដើម្បីកុំឱ្យ socket ប៉ះទង្គិចគ្នា (វាបញ្ឈប់ container ដែលកំពុងដំណើរការ)៖",
  "Install and start the rootless daemon:": "តំឡើង និងចាប់ផ្តើម daemon rootless៖",
  "Existing containers keep their old driver until they are recreated.": "container ដែលមានស្រាប់នៅប្រើ driver ចាស់ រហូតដល់បង្កើតឡើងវិញ។",
  // security
  "A port is published on every interface.": "ច្រកមួយត្រូវបានបើកលើគ្រប់ចំណុចប្រទាក់បណ្ដាញ។",
  "The root file system is writable.": "ប្រព័ន្ធឯកសារ root អាចសរសេរបាន។",
  "Use --read-only with tmpfs for the paths that must be writable.": "ប្រើ --read-only ជាមួយ tmpfs សម្រាប់ផ្លូវដែលត្រូវសរសេរ។",
  "Host PID namespace: the container can see and signal every host process.":
    "ប្រើ PID namespace របស់ម៉ាស៊ីនមេ៖ container អាចមើលឃើញ និងផ្ញើ signal ទៅគ្រប់ដំណើរការលើម៉ាស៊ីនមេ។",
  "No memory limit is set.": "មិនបានកំណត់ដែនកំណត់អង្គចងចាំ។",
  "Set --memory (and --pids-limit) to contain a runaway process.": "កំណត់ --memory (និង --pids-limit) ដើម្បីទប់ដំណើរការដែលគ្រប់គ្រងមិនបាន។",
  "Pin a version tag or a digest.": "កំណត់ tag កំណែ ឬ digest ឱ្យថេរ។",
  "Pin a version tag or digest.": "កំណត់ tag កំណែ ឬ digest ឱ្យថេរ។",
  "The final stage never sets USER: the container runs as root unless the base image says otherwise.":
    "ដំណាក់កាលចុងក្រោយមិនកំណត់ USER ទេ៖ container ដំណើរការជា root លុះត្រាតែ base image កំណត់ផ្សេង។",
  "Add a numeric non-root USER near the end.": "បន្ថែម USER ជាលេខដែលមិនមែន root នៅជិតចុង។",
  "No HEALTHCHECK in the final stage.": "ដំណាក់កាលចុងក្រោយគ្មាន HEALTHCHECK។",
  "Add a HEALTHCHECK or rely on the orchestrator probe.": "បន្ថែម HEALTHCHECK ឬពឹងលើ probe របស់ orchestrator។",
  "A downloaded script is piped straight into a shell.": "ស្គ្រីបដែលទាញយកត្រូវបានបញ្ជូនចូល shell ដោយផ្ទាល់។",
  "Download, verify a checksum or signature, then run it.": "ទាញយក ផ្ទៀងផ្ទាត់ checksum ឬហត្ថលេខា រួចទើបដំណើរការ។",
  "Use RUN curl with a checksum, or ADD --checksum.": "ប្រើ RUN curl ជាមួយ checksum ឬ ADD --checksum។",
  "SSH is exposed: containers should not run sshd.": "SSH ត្រូវបានបើកចំហ៖ container មិនគួរដំណើរការ sshd ទេ។",
  "Use docker exec instead of SSH.": "ប្រើ docker exec ជំនួស SSH។",
  "Remove it; add only needed caps or devices.": "ដកវាចេញ រួចបន្ថែមតែសិទ្ធិ ឬឧបករណ៍ចាំបាច់។",
  "Mount a narrower path read-only; avoid the Docker socket.": "ភ្ជាប់ផ្លូវដែលតូចជាងបែបអានតែប៉ុណ្ណោះ។ ចៀសវាង Docker socket។",
  "Remove it.": "ដកវាចេញ។",
  "Set a numeric non-root user.": "កំណត់អ្នកប្រើជាលេខដែលមិនមែន root។",
  "Drop all capabilities and add back only what the process needs.": "ដកសិទ្ធិទាំងអស់ រួចបន្ថែមវិញតែអ្វីដែលដំណើរការត្រូវការ។",
  "Dockerfile final stage": "ដំណាក់កាលចុងក្រោយរបស់ Dockerfile",
  "Add --cap-drop ALL and add back only what the process needs.": "បន្ថែម --cap-drop ALL រួចបន្ថែមវិញតែអ្វីដែលដំណើរការត្រូវការ។",
  "Good: ALL is dropped; only the added ones remain.": "ល្អ៖ បានដក ALL។ នៅសល់តែសិទ្ធិដែលបានបន្ថែម។",
  "Rotate every real secret listed, then remove it from history and images; use BuildKit secret mounts or runtime secrets.":
    "ប្ដូរព័ត៌មានសម្ងាត់ពិតទាំងអស់ដែលបានរាយ រួចលុបចេញពីប្រវត្តិ និង image។ ប្រើ BuildKit secret mount ឬ secret ពេលដំណើរការ។",
  "Use SSH contexts, or TLS with client certificates (tlsverify) bound to a private address.":
    "ប្រើ SSH context ឬ TLS ជាមួយវិញ្ញាបនបត្រ client (tlsverify) ដែលភ្ជាប់នឹងអាសយដ្ឋានឯកជន។",
  "Use a socket proxy limited to the calls needed, SSH contexts, or rootless Docker; never publish the API without mutual TLS.":
    "ប្រើ socket proxy ដែលកម្រិតតែការហៅចាំបាច់, SSH context ឬ Docker rootless។ កុំបើក API ដោយគ្មាន mutual TLS។",
  "Mount the narrowest path, read-only (:ro) and never the Docker socket or host root.":
    "ភ្ជាប់ផ្លូវដែលតូចបំផុត បែបអានតែប៉ុណ្ណោះ (:ro) ហើយកុំភ្ជាប់ Docker socket ឬ root របស់ម៉ាស៊ីនមេ។",
  "Windows system or user data": "ទិន្នន័យប្រព័ន្ធ ឬអ្នកប្រើ Windows",
  "The daemon runs without root.": "daemon ដំណើរការដោយគ្មាន root។",
  "Seccomp is active.": "Seccomp កំពុងដំណើរការ។",
  "No AppArmor (normal on SELinux or non-Debian hosts).": "គ្មាន AppArmor (ធម្មតាលើម៉ាស៊ីន SELinux ឬមិនមែន Debian)។",
  "No SELinux reported (normal on Debian/Ubuntu).": "មិនមានរាយការណ៍ SELinux (ធម្មតាលើ Debian/Ubuntu)។",
  "Containers get a private cgroup namespace.": "container ទទួលបាន cgroup namespace ឯកជន។",
  "Not remapped: root in a container is root on the host (unless rootless).":
    "មិនបាន remap៖ root ក្នុង container គឺ root លើម៉ាស៊ីនមេ(លើកលែងតែ rootless)។",
  "The daemon runs as root: a container escape gives host root. Consider rootless mode.":
    "daemon ដំណើរការជា root៖ ការគេចចេញពី container ផ្ដល់សិទ្ធិ root លើម៉ាស៊ីនមេ។ គួរពិចារណារបៀប rootless។",
  "AppArmor is active.": "AppArmor កំពុងដំណើរការ។",
  "No cgroupns reported.": "មិនមានរាយការណ៍ cgroupns។",
  "Docker security checklist (CIS Docker Benchmark areas)": "បញ្ជីពិនិត្យសុវត្ថិភាព Docker (ផ្នែកនានានៃ CIS Docker Benchmark)",
  "## Host configuration": "## ការកំណត់ម៉ាស៊ីនមេ",
  "## Docker daemon configuration": "## ការកំណត់ Docker daemon",
  "## Docker daemon files and permissions": "## ឯកសារ និងសិទ្ធិរបស់ Docker daemon",
  "## Container images and build files": "## image container និងឯកសារ build",
  "## Container runtime": "## ពេលដំណើរការ container",
  "## Security operations": "## ប្រតិបត្តិការសុវត្ថិភាព",
  "## Docker Swarm": "## ការគ្រប់គ្រង Docker Swarm",
  "Docker hardening checklist": "បញ្ជីពិនិត្យការពង្រឹង Docker",
  "## Remote API": "## API ពីចម្ងាយ",
  "Drop capabilities": "ដកសិទ្ធិ capability",
  "With ALL dropped add back only what you need (capability configuration generator).":
    "ពេលដក ALL ហើយ បន្ថែមវិញតែអ្វីដែលអ្នកត្រូវការ (capability configuration generator)។",
  "Keep the rest only if the app needs it.": "រក្សាអ្វីដែលនៅសល់ លុះត្រាតែកម្មវិធីត្រូវការ។",
  "Read-only root file system": "ប្រព័ន្ធឯកសារ root អានតែប៉ុណ្ណោះ",
  "If the container fails with 'Read-only file system', run it once without --read-only and list changes: docker diff NAME":
    "បើ container បរាជ័យដោយ 'Read-only file system' សូមដំណើរការម្ដងដោយគ្មាន --read-only រួចរាយការផ្លាស់ប្ដូរ៖ docker diff NAME",
  "Daemon-wide default (daemon.json, then restart dockerd):": "លំនាំដើមសម្រាប់ daemon ទាំងមូល (daemon.json រួចចាប់ផ្តើម dockerd ឡើងវិញ)៖",
  "Deny-list profile: everything is allowed except the syscalls you listed.": "ទម្រង់បញ្ជីហាម៖ អនុញ្ញាតទាំងអស់ លើកលែងតែ syscall ដែលអ្នកបានរាយ។",
  "Use (save the JSON as profile.json):": "ការប្រើ (រក្សាទុក JSON ជា profile.json)៖",
  "Allow-list profile: only listed syscalls are allowed; test thoroughly.": "ទម្រង់បញ្ជីអនុញ្ញាត៖ អនុញ្ញាតតែ syscall ដែលបានរាយ។ សូមសាកល្បងឱ្យហ្មត់ចត់។",
  "Syscalls blocked by this profile return EPERM, so a failure shows as 'operation not permitted'.":
    "syscall ដែលទម្រង់នេះរារាំងត្រឡប់ EPERM ដូច្នេះការបរាជ័យបង្ហាញជា 'operation not permitted'។",
  "Check, load and use (Linux, run as root for the first two):": "ពិនិត្យ ផ្ទុក និងប្រើ (Linux។ ពីរដំបូងដំណើរការជា root)៖",
  "Relabel while mounting (-v ...:Z):": "ដាក់ label ឡើងវិញពេលភ្ជាប់ (-v ...:Z)៖",
  "Relabel while mounting (-v ...:z):": "ដាក់ label ឡើងវិញពេលភ្ជាប់ (-v ...:z)៖",
  "Compose Specification (long syntax):": "ការបញ្ជាក់ Compose (ទម្រង់វែង)៖",
  "Or label the directory once, persistently:": "ឬដាក់ label ថតម្ដងឱ្យនៅជាអចិន្ត្រៃយ៍៖",
  "Subordinate id ranges (add only if no line exists for the user; 'default' creates these automatically):":
    "ចន្លោះ subordinate id (បន្ថែមតែពេលគ្មានបន្ទាត់សម្រាប់អ្នកប្រើនោះ។ 'default' បង្កើតវាដោយស្វ័យប្រវត្តិ)៖",
  "Opt a single container out when it needs host access:": "ដក container តែមួយចេញ ពេលវាត្រូវការចូលប្រើម៉ាស៊ីនមេ៖",
  "Run in an empty, private directory. openssl will ask you for the CA passphrase: choose a strong one and do not put it in this script.":
    "ដំណើរការក្នុងថតទទេ និងឯកជន។ openssl នឹងសួរ passphrase របស់ CA៖ ជ្រើសរើសមួយដែលរឹងមាំ ហើយកុំដាក់ក្នុងស្គ្រីបនេះ។",
  "Server certificate": "វិញ្ញាបនបត្រម៉ាស៊ីនមេ",
  "Client certificate": "វិញ្ញាបនបត្រ client",
  "Clean up and set permissions": "សម្អាត និងកំណត់សិទ្ធិ",
  "Read-only check: openssl verify -CAfile ca.pem server-cert.pem cert.pem":
    "ពិនិត្យ (អានតែប៉ុណ្ណោះ)៖ openssl verify -CAfile ca.pem server-cert.pem cert.pem",
  "Copy ca.pem, server-cert.pem, server-key.pem to the server; ca.pem, cert.pem, key.pem to clients. Never copy ca-key.pem.":
    "ចម្លង ca.pem, server-cert.pem, server-key.pem ទៅម៉ាស៊ីនមេ ហើយ ca.pem, cert.pem, key.pem ទៅ client។ កុំចម្លង ca-key.pem ឡើយ។",
  "Secret is piped through stdin:": "ព័ត៌មានសម្ងាត់ត្រូវបានបញ្ជូនតាម stdin៖",
  "Keyless signing opens a browser (or uses the CI OIDC token) and records the signature in the public Rekor log.":
    "ការចុះហត្ថលេខាដោយគ្មានសោ នឹងបើក browser (ឬប្រើ OIDC token របស់ CI) ហើយកត់ត្រាហត្ថលេខាក្នុងកំណត់ត្រា Rekor សាធារណៈ។",
  "Verify with the verification command generator.": "ផ្ទៀងផ្ទាត់ដោយ verification command generator។",
  "The image has a tag: resolve the digest first and sign that:": "image មាន tag៖ រក digest ជាមុន រួចចុះហត្ថលេខាលើ digest នោះ៖",
  "Enforce content trust for pulls in this shell:": "បង្ខំប្រើ content trust សម្រាប់ការទាញក្នុង shell នេះ៖",
  "Exit status 0 means the signature matched; use it as a deploy gate (set -e).":
    "exit status 0 មានន័យថាហត្ថលេខាត្រូវគ្នា។ ប្រើវាជាលក្ខខណ្ឌមុន deploy (set -e)។",
  "Inspect the result with the SBOM viewer tool.": "ពិនិត្យលទ្ធផលដោយឧបករណ៍ SBOM viewer។",
  "Attestations need a registry or the containerd image store; --push publishes the image.":
    "attestation ត្រូវការ registry ឬ containerd image store។ --push ផ្សាយ image នោះ។",
  "Grype (fails at or above the threshold):": "Grype (បរាជ័យនៅកម្រិតកំណត់ ឬខ្ពស់ជាង)៖",
  "Docker Scout:": "ប្រើ Docker Scout៖",
  "Trivy image scan": "ការស្កេន image ដោយ Trivy",
  "Trivy fs scan": "ការស្កេនប្រព័ន្ធឯកសារដោយ Trivy",
  "Grype scan": "ការស្កេនដោយ Grype",
  "Read the JSON report with the Grype report analyzer (use -o json).": "អានរបាយការណ៍ JSON ដោយ Grype report analyzer (ប្រើ -o json)។",
  "Docker Scout cves": "ពាក្យបញ្ជា Docker Scout cves",
  "Docker Scout compare": "ការប្រៀបធៀបដោយ Docker Scout",
  // logging, monitoring
  "Log rotation": "ការបង្វិលកំណត់ត្រា",
  "Compose Specification (per service):": "ការបញ្ជាក់ Compose (តាមសេវានីមួយៗ)៖",
  "Log retention": "រយៈពេលរក្សាកំណត់ត្រា",
  "Check the disk: this is per container, multiply by the number of containers.":
    "ពិនិត្យថាស៖ តួលេខនេះសម្រាប់ container មួយ ត្រូវគុណនឹងចំនួន container។",
  "To keep logs by TIME instead of size, send them to journald (MaxRetentionSec in journald.conf) or to a collector such as Loki, Fluentd or a syslog server and set retention there.":
    "ដើម្បីរក្សាកំណត់ត្រាតាមពេលវេលាជំនួសទំហំ សូមផ្ញើទៅ journald (MaxRetentionSec ក្នុង journald.conf) ឬទៅកម្មវិធីប្រមូលដូចជា Loki, Fluentd ឬម៉ាស៊ីនមេ syslog រួចកំណត់រយៈពេលរក្សានៅទីនោះ។",
  "Syslog logging": "ការកត់ត្រាទៅ Syslog",
  "Fluentd logging": "ការកត់ត្រាទៅ Fluentd",
  "Collector side (fluent.conf):": "ខាងកម្មវិធីប្រមូល (fluent.conf)៖",
  "GELF logging": "ការកត់ត្រាបែប GELF",
  "Read the logs:": "អានកំណត់ត្រា៖",
  "A snapshot: sample several times under load before you set a limit.": "នេះជាទិន្នន័យមួយខណៈ៖ ប្រមូលច្រើនដងពេលមានបន្ទុក មុនកំណត់ដែនកំណត់។",
  "Based on this one snapshot: peak use is higher than a quiet moment.": "ផ្អែកលើទិន្នន័យមួយខណៈនេះ៖ ការប្រើប្រាស់ពេលខ្ពស់បំផុតលើសពីពេលស្ងាត់។",
  "Health check": "ការពិនិត្យសុខភាព",
  "Compose Specification (under a service):": "ការបញ្ជាក់ Compose (ក្រោមសេវាមួយ)៖",
  "Retries consecutive checks failed: read the output above, then docker logs.":
    "ការពិនិត្យបរាជ័យជាប់គ្នាតាមចំនួន retries៖ អានលទ្ធផលខាងលើ រួចមើល docker logs។",
  "Checks pass.": "ការពិនិត្យជោគជ័យ។",
  "Docker monitoring pieces": "សមាសភាគតាមដាន Docker",
  "Send container logs: install the driver plugin once per host (needs Docker restart-free plugin enable):":
    "ផ្ញើកំណត់ត្រា container៖ តំឡើង driver plugin ម្ដងក្នុងម៉ាស៊ីននីមួយៗ (បើក plugin ដោយមិនចាំបាច់ចាប់ផ្តើម Docker ឡើងវិញ)៖",
  "## Top consumers": "## អ្នកប្រើធនធានច្រើនជាងគេ",
  "Real placement also depends on the largest single service fitting on one host and on spreading replicas for availability: add one extra host for failures.":
    "ការដាក់ជាក់ស្ដែងក៏អាស្រ័យលើសេវាធំបំផុតត្រូវដាក់ចូលម៉ាស៊ីនមួយបាន និងការចែក replica ដើម្បីភាពអាចប្រើបាន៖ បន្ថែមម៉ាស៊ីនមួយទៀតសម្រាប់ពេលខូច។",
  // Dockerfile, build, performance
  "Deleting files in a later layer does not shrink the image: they stay in the earlier layer.":
    "ការលុបឯកសារក្នុង layer ក្រោយមិនធ្វើឱ្យ image តូចទេ៖ វានៅក្នុង layer មុន។",
  "Delete in the same RUN that created them, or use a multi-stage build.": "លុបក្នុង RUN ដដែលដែលបង្កើតវា ឬប្រើ multi-stage build។",
  "Three or more RUN instructions in a row: each one is a layer.": "មានពាក្យបញ្ជា RUN បី ឬច្រើនជាប់គ្នា៖ នីមួយៗជា layer មួយ។",
  "Copy only dependency manifests first so the install layer stays cached.": "ចម្លងតែឯកសារ dependency ជាមុន ដើម្បីឱ្យ layer តំឡើងនៅក្នុង cache។",
  "The final stage should run as a non-root numeric USER.": "ដំណាក់កាលចុងក្រោយគួរដំណើរការជា USER ជាលេខដែលមិនមែន root។",
  "Check the paths of your build output before you use the skeleton.": "ពិនិត្យផ្លូវលទ្ធផល build របស់អ្នក មុនប្រើគ្រោងនេះ។",
  "A package install layer is large: use --no-install-recommends, a slim base or a multi-stage build.":
    "layer តំឡើង package មានទំហំធំ៖ ប្រើ --no-install-recommends, base បែប slim ឬ multi-stage build។",
  "Compilers were installed in the final image: build in a separate stage.":
    "compiler ត្រូវបានតំឡើងក្នុង image ចុងក្រោយ៖ សូម build ក្នុងដំណាក់កាលដាច់ដោយឡែក។",
  "Paste 'docker history' to see real layer sizes.": "បិទភ្ជាប់ 'docker history' ដើម្បីមើលទំហំ layer ពិត។",
  "Order from least to most often changed: base, system packages, dependency manifest, dependency install, source, build.":
    "រៀបតាមលំដាប់ពីកម្រផ្លាស់ប្ដូរទៅញឹកញាប់៖ base, package ប្រព័ន្ធ, ឯកសារ dependency, ការតំឡើង dependency, source, build។",
  "Layers that show 0B only change metadata.": "layer ដែលបង្ហាញ 0B ផ្លាស់ប្ដូរតែ metadata ប៉ុណ្ណោះ។",
  "Python wheels built for glibc (manylinux) are not used on musl: packages with C code (numpy, pandas, psycopg2, cryptography) may compile from source: slow build and build tools needed.":
    "Python wheel ដែល build សម្រាប់ glibc (manylinux) មិនប្រើលើ musl ទេ៖ package ដែលមានកូដ C (numpy, pandas, psycopg2, cryptography) អាចត្រូវ compile ពី source ធ្វើឱ្យ build យឺត ហើយត្រូវការឧបករណ៍ build។",
  "Use adduser -D / addgroup (busybox) syntax.": "ប្រើទម្រង់ adduser -D / addgroup (busybox)។",
  "Use sh, or apk add bash.": "ប្រើ sh ឬ apk add bash។",
  "Also check DNS (musl resolves differently), performance of musl malloc for some workloads, and that your debugging tools exist.":
    "ពិនិត្យ DNS ផងដែរ (musl បម្លែងឈ្មោះខុសពីធម្មតា) ល្បឿនរបស់ musl malloc សម្រាប់ការងារខ្លះ និងថាមានឧបករណ៍ debug របស់អ្នក។",
  "The copied files changed (or the context did): put rarely-changing files first.":
    "ឯកសារដែលបានចម្លងបានផ្លាស់ប្ដូរ (ឬ context)៖ ដាក់ឯកសារដែលកម្រផ្លាស់ប្ដូរនៅមុន។",
  "Build cache": "cache របស់ build",
  "Create a builder with it:": "បង្កើត builder ជាមួយវា៖",
  "Default builder (daemon.json) instead:": "ឬប្រើ builder លំនាំដើម (daemon.json)៖",
  "Dockerfile first line (current frontend features):": "បន្ទាត់ទីមួយរបស់ Dockerfile (មុខងារ frontend បច្ចុប្បន្ន)៖",
  "A builder that supports multi-platform output:": "builder ដែលគាំទ្រលទ្ធផលច្រើន platform៖",
  "Build and push (needs docker login):": "build ហើយ push (ត្រូវការ docker login)៖",
  "Or with Bake (docker-bake.hcl):": "ឬប្រើ Bake (docker-bake.hcl)៖",
  "Build (a multi-platform result cannot be loaded into the local image store with the classic store; use --push or --output):":
    "build (លទ្ធផលច្រើន platform មិនអាចផ្ទុកចូល image store ក្នុងម៉ាស៊ីនបែបចាស់ទេ។ ប្រើ --push ឬ --output)៖",
  "Docker build benchmark": "ការវាស់ល្បឿន Docker build",
  "No glibc requirement: alpine or distroless are possible.": "មិនត្រូវការ glibc៖ អាចប្រើ alpine ឬ distroless។",
  "Installing packages in the final image needs apt or apk: distroless/scratch cannot.":
    "ការតំឡើង package ក្នុង image ចុងក្រោយត្រូវការ apt ឬ apk៖ distroless/scratch ធ្វើមិនបានទេ។",
  "A shell is available in alpine and debian images.": "image alpine និង debian មាន shell។",
  "Always pin a version tag or digest, and rebuild regularly to get security updates.":
    "កំណត់ tag កំណែ ឬ digest ឱ្យថេរជានិច្ច ហើយ build ឡើងវិញជាប្រចាំដើម្បីទទួលការអាប់ដេតសុវត្ថិភាព។",
  "Nothing is installed in the final image: a multi-stage build can copy the result into a minimal base.":
    "គ្មានអ្វីត្រូវបានតំឡើងក្នុង image ចុងក្រោយ៖ multi-stage build អាចចម្លងលទ្ធផលចូល base តូចបំផុត។",
  "No shell needed: distroless/scratch are possible.": "មិនត្រូវការ shell៖ អាចប្រើ distroless/scratch។",
  "CPU settings": "ការកំណត់ CPU",
  "Hard limit (CFS quota):": "ដែនកំណត់ដាច់ខាត (CFS quota)៖",
  "Memory settings": "ការកំណត់អង្គចងចាំ",
  "CPU can be oversubscribed (containers share time), memory cannot: when memory is the limit, the kernel kills containers.":
    "CPU អាចបែងចែកលើសចំនួនបាន (container ចែកពេលគ្នា) តែអង្គចងចាំមិនបានទេ៖ ពេលអង្គចងចាំដល់ដែនកំណត់ kernel នឹងសម្លាប់ container។",
  "Put /var/lib/docker on its own volume so a full Docker disk does not take the OS down.":
    "ដាក់ /var/lib/docker លើ volume ដាច់ដោយឡែក ដើម្បីកុំឱ្យថាស Docker ពេញធ្វើឱ្យប្រព័ន្ធប្រតិបត្តិការគាំង។",
  "The container restarted: StartedAt is the latest start.": "container បានចាប់ផ្តើមឡើងវិញ៖ StartedAt ជាការចាប់ផ្តើមចុងក្រោយ។",
  "Docker performance review": "ការពិនិត្យប្រសិទ្ធភាព Docker",
  "Input: Dockerfile (static analysis, nothing was built or measured).": "ទិន្នន័យចូល៖ Dockerfile (វិភាគដោយមិនដំណើរការ គ្មានការ build ឬវាស់ទេ)។",
  "Input: Compose file (static analysis, nothing was built or measured).":
    "ទិន្នន័យចូល៖ ឯកសារ Compose (វិភាគដោយមិនដំណើរការ គ្មានការ build ឬវាស់ទេ)។",
  // clean-up, backup, maintenance
  "Docker clean-up": "ការសម្អាត Docker",
  "Check the list, then remove one by one, or use docker image prune --all (asks before it deletes).":
    "ពិនិត្យបញ្ជី រួចលុបម្ដងមួយ ឬប្រើ docker image prune --all (វាសួរមុនលុប)។",
  "Inspect a container before removing it: docker logs NAME and docker inspect NAME. Volumes are not removed by 'docker container rm' unless -v is given.":
    "ពិនិត្យ container មុនលុប៖ docker logs NAME និង docker inspect NAME។ 'docker container rm' មិនលុប volume ទេ លុះត្រាតែមាន -v។",
  "Volumes hold data: the reclaimable volume figure counts only volumes without a container, which may include a stopped database.":
    "volume ផ្ទុកទិន្នន័យ៖ តួលេខ volume ដែលអាចយកទំហំវិញ រាប់តែ volume គ្មាន container ដែលអាចរួមមានមូលដ្ឋានទិន្នន័យដែលបានបញ្ឈប់។",
  "Docker's estimate: shared layers may be counted twice.": "ការប៉ាន់ស្មានរបស់ Docker៖ layer រួមអាចត្រូវបានរាប់ពីរដង។",
  "Docker log clean-up": "ការសម្អាតកំណត់ត្រា Docker",
  "Last lines of one container log before you truncate it: docker logs --tail 50 NAME":
    "បន្ទាត់ចុងក្រោយនៃកំណត់ត្រា container មួយ មុនកាត់ខ្លី៖ docker logs --tail 50 NAME",
  "Permanent fix: /etc/docker/daemon.json, then 'sudo systemctl restart docker' and re-create the containers (the setting applies to new containers only).":
    "ដំណោះស្រាយអចិន្ត្រៃយ៍៖ /etc/docker/daemon.json រួច 'sudo systemctl restart docker' ហើយបង្កើត container ឡើងវិញ (ការកំណត់អនុវត្តតែលើ container ថ្មី)។",
  "Truncate (you ticked 'I understand'; no prompt):": "កាត់ខ្លី (អ្នកបានធីក 'I understand'។ គ្មានការសួរ)៖",
  "Scheduled Docker clean-up (read-only report)": "ការសម្អាត Docker តាមកាលវិភាគ (របាយការណ៍អានតែប៉ុណ្ណោះ)",
  "Safe mode: it only appends 'docker system df' to the log. Tick 'I understand' to add the prune commands.":
    "របៀបសុវត្ថិភាព៖ វាគ្រាន់តែបន្ថែម 'docker system df' ទៅកំណត់ត្រា។ ធីក 'I understand' ដើម្បីបន្ថែមពាក្យបញ្ជា prune។",
  "Scheduled Docker clean-up (UNATTENDED PRUNE)": "ការសម្អាត Docker តាមកាលវិភាគ (PRUNE ដោយគ្មានអ្នកត្រួតពិនិត្យ)",
  "Docker backup": "ការបម្រុងទុក Docker",
  "Stop the services that write to these volumes first (docker compose stop) for a consistent copy.":
    "បញ្ឈប់សេវាដែលសរសេរចូល volume ទាំងនេះជាមុន (docker compose stop) ដើម្បីបានច្បាប់ចម្លងស៊ីសង្វាក់គ្នា។",
  "Stop the services that write to these volumes first (docker compose stop).":
    "បញ្ឈប់សេវាដែលសរសេរចូល volume ទាំងនេះជាមុន (docker compose stop)។",
  "Verify Docker backups": "ផ្ទៀងផ្ទាត់ច្បាប់បម្រុង Docker",
  "Checksums (written by the backup script)": "checksum (សរសេរដោយស្គ្រីបបម្រុងទុក)",
  "Each volume archive: gzip test, then a test restore into a temporary volume":
    "បណ្ណសារ volume នីមួយៗ៖ សាកល្បង gzip រួចសាកស្ដារចូល volume បណ្ដោះអាសន្ន",
  "Test restore of each archive into a temporary volume": "សាកស្ដារបណ្ណសារនីមួយៗចូល volume បណ្ដោះអាសន្ន",
  "Docker maintenance": "ការថែទាំ Docker",
  "Read-only checks": "ការពិនិត្យបែបអានតែប៉ុណ្ណោះ",
  "Prune steps are not included. Tick 'I understand' to add age-filtered prune commands (volumes are never pruned here).":
    "មិនរួមបញ្ចូលជំហាន prune ទេ។ ធីក 'I understand' ដើម្បីបន្ថែមពាក្យបញ្ជា prune ដែលត្រងតាមអាយុ (volume មិនត្រូវបាន prune នៅទីនេះឡើយ)។",
  "## Way back": "## ផ្លូវត្រឡប់ក្រោយ",
  "BuildKit is the default builder (Linux)": "BuildKit ជា builder លំនាំដើម (Linux)",
  "Compose v2 (docker compose) as a plugin": "Compose v2 (docker compose) ជា plugin",
  "Compose 'include' element": "ធាតុ 'include' របស់ Compose",
  "Compose watch (develop.watch)": "មុខងារ Compose watch (develop.watch)",
  "Compose profiles": "មុខងារ profiles របស់ Compose",
  "Only a short, well-known list. Read the release notes for the rest.": "នេះជាបញ្ជីខ្លីដែលគេស្គាល់ប៉ុណ្ណោះ។ សូមអាន release notes សម្រាប់អ្វីផ្សេងទៀត។",
  // deployment, swarm
  "Deploy a Compose project": "deploy គម្រោង Compose",
  "Deploy an immutable version tag or digest, never latest.": "deploy tag កំណែ ឬ digest ដែលមិនប្រែប្រួល កុំប្រើ latest។",
  "A moving tag is acceptable on a developer machine.": "tag ដែលប្រែប្រួលអាចទទួលយកបានលើម៉ាស៊ីនអ្នកអភិវឌ្ឍ។",
  "Test the exact tag that production will receive.": "សាកល្បង tag ដូចគ្នាបេះបិទដែល production នឹងទទួល។",
  "Use a throwaway project name so test runs do not collide.": "ប្រើឈ្មោះគម្រោងបណ្ដោះអាសន្ន ដើម្បីកុំឱ្យការសាកល្បងប៉ះទង្គិចគ្នា។",
  "Compose start": "ចាប់ផ្តើមដោយ Compose",
  "Compose shut down": "បិទដោយ Compose",
  "Compose restart": "ចាប់ផ្តើមឡើងវិញដោយ Compose",
  "Compose rebuild": "build ឡើងវិញដោយ Compose",
  "The colour that is live is stored in the upstream file; the other colour is the target.":
    "ពណ៌ដែលកំពុងដំណើរការត្រូវបានកត់ក្នុងឯកសារ upstream។ ពណ៌មួយទៀតជាគោលដៅ។",
  "Replace only the idle colour's old container (the live one is not touched).":
    "ជំនួសតែ container ចាស់របស់ពណ៌ដែលទំនេរ (មិនប៉ះពាល់ container កំពុងដំណើរការ)។",
  "Switch traffic: rewrite the upstream, test the nginx configuration and reload only if it is valid.":
    "ប្ដូរចរាចរណ៍៖ សរសេរ upstream ឡើងវិញ សាកល្បងការកំណត់ nginx ហើយ reload តែពេលវាត្រឹមត្រូវ។",
  "Containers (run once, then reload nginx after nginx -t):": "container (ដំណើរការម្ដង រួច reload nginx ក្រោយ nginx -t)៖",
  "The previous container from the last deploy exists: bring it back.": "មាន container ពីការ deploy មុន៖ យកវាមកវិញ។",
  "Compose (service level)": "Compose (កម្រិតសេវា)",
  "Change a container that is already running (no recreate)": "ផ្លាស់ប្ដូរ container ដែលកំពុងដំណើរការ (មិនបង្កើតឡើងវិញ)",
  "Swarm (service level; the Swarm condition names differ)": "Swarm (កម្រិតសេវា។ ឈ្មោះលក្ខខណ្ឌរបស់ Swarm ខុសគ្នា)",
  "Install and start (as root):": "តំឡើង និងចាប់ផ្តើម (ជា root)៖",
  "Back up Docker volumes (volumes are mounted read-only)": "បម្រុងទុក volume Docker (volume ត្រូវបានភ្ជាប់បែបអានតែប៉ុណ្ណោះ)",
  "Deletion was requested and confirmed:": "ការលុបត្រូវបានស្នើ និងបញ្ជាក់៖",
  "Alert on unhealthy, stopped or restarting containers. The webhook URL comes from the environment.":
    "ជូនដំណឹងពេល container unhealthy, បានឈប់ ឬកំពុងចាប់ផ្តើមឡើងវិញ។ URL webhook យកពី environment។",
  "Verify a deployment (read-only)": "ផ្ទៀងផ្ទាត់ការ deploy (អានតែប៉ុណ្ណោះ)",
  "When the job is finished: docker logout": "ពេលការងារចប់៖ docker logout",
  "Needs the AWS CLI with credentials from the environment, an instance role or SSO. The password is a token valid for 12 hours.":
    "ត្រូវការ AWS CLI ដែលយកព័ត៌មានសម្ងាត់ពី environment, instance role ឬ SSO។ password ជា token មានសុពលភាព 12 ម៉ោង។",
  "After init, on this manager:": "ក្រោយ init លើ manager នេះ៖",
  "Back up /var/lib/docker/swarm after the cluster is configured (stop Docker on that manager first).":
    "បម្រុងទុក /var/lib/docker/swarm ក្រោយកំណត់ cluster រួច (បញ្ឈប់ Docker លើ manager នោះជាមុន)។",
  "Join the swarm as a worker": "ចូលរួម swarm ជា worker",
  "Join the swarm as a manager": "ចូលរួម swarm ជា manager",
  "Verify on a manager: docker node ls": "ផ្ទៀងផ្ទាត់លើ manager៖ docker node ls",
  "Check quorum first: docker node ls (managers must stay an odd number, a majority reachable)":
    "ពិនិត្យ quorum ជាមុន៖ docker node ls (manager ត្រូវមានចំនួនសេស ហើយភាគច្រើនអាចទាក់ទងបាន)",
  "Create swarm secrets (run on a manager)": "បង្កើត secret របស់ swarm (ដំណើរការលើ manager)",
  "Use in a service (the file appears at /run/secrets/NAME):": "ប្រើក្នុងសេវា (ឯកសារបង្ហាញនៅ /run/secrets/NAME)៖",
  "List (names only, values cannot be read back): docker secret ls": "រាយ (តែឈ្មោះ មិនអាចអានតម្លៃវិញបានទេ)៖ docker secret ls",
  "Mount in a service:": "ភ្ជាប់ក្នុងសេវា៖",
  "Inspect (not secret): docker config inspect --pretty NAME": "ពិនិត្យ (មិនមែនសម្ងាត់)៖ docker config inspect --pretty NAME",
  "Flags for docker service create / update:": "flag សម្រាប់ docker service create / update៖",
  "Create the labels the constraints need (on a manager):": "បង្កើត label ដែល constraint ត្រូវការ (លើ manager)៖",
  "Spread replicas of each service over the zones:": "ចែក replica នៃសេវានីមួយៗតាម zone៖",
  "Back up (on a manager, with docker stopped there): /var/lib/docker/swarm":
    "បម្រុងទុក (លើ manager ដោយបញ្ឈប់ docker នៅទីនោះ)៖ /var/lib/docker/swarm",
  "Swarm Troubleshooting": "ការដោះស្រាយបញ្ហា Swarm",
  "Extract the layers so unchanged dependencies stay cached.": "ពន្លា layer ដើម្បីឱ្យ dependency ដែលមិនប្រែប្រួលនៅក្នុង cache។",
  "Quarkus fast-jar layout: lib, app, quarkus and quarkus-run.jar.":
    "រចនាសម្ព័ន្ធ fast-jar របស់ Quarkus៖ lib, app, quarkus និង quarkus-run.jar។",
  // installation
  "With Docker's repository configured (see the Docker Engine installation tool):":
    "ដោយបានកំណត់ repository របស់ Docker រួច (មើលឧបករណ៍តំឡើង Docker Engine)៖",
  "Debian and Ubuntu": "សម្រាប់ Debian និង Ubuntu",
  "RHEL, Rocky, AlmaLinux, Fedora, CentOS Stream": "សម្រាប់ RHEL, Rocky, AlmaLinux, Fedora, CentOS Stream",
  "The next line fails (and stops the script) if the file is missing from the list or the hash differs.":
    "បន្ទាត់បន្ទាប់នឹងបរាជ័យ (ហើយបញ្ឈប់ស្គ្រីប) បើឯកសារមិនមានក្នុងបញ្ជី ឬ hash ខុសគ្នា។",
  "AlmaLinux is RHEL-compatible: Docker documents RHEL and CentOS; the CentOS repository is used here.":
    "AlmaLinux ត្រូវគ្នាជាមួយ RHEL៖ ឯកសារ Docker មានសម្រាប់ RHEL និង CentOS។ ទីនេះប្រើ repository របស់ CentOS។",
  "Docker Desktop on Windows": "ការប្រើ Docker Desktop លើ Windows",
  "## 2. Prepare the backend (PowerShell as Administrator)": "## 2. រៀបចំ backend (PowerShell ជា Administrator)",
  "## 3. Install Docker Desktop": "## 3. តំឡើង Docker Desktop",
  "## 4. Verify (PowerShell)": "## 4. ផ្ទៀងផ្ទាត់ (PowerShell)",
  "## 5. Good to know": "## 5. គួរដឹង",
  "Apply: PowerShell": "អនុវត្ត៖ PowerShell",
  "(then start Docker Desktop or your distribution again)": "(រួចចាប់ផ្តើម Docker Desktop ឬ distribution របស់អ្នកម្ដងទៀត)",
  "## 1. On an online machine": "## 1. លើម៉ាស៊ីនដែលមានអ៊ីនធឺណិត",
  "## 2. Move the files": "## 2. ផ្ទេរឯកសារ",
  "## 3. Install on the offline host": "## 3. តំឡើងលើម៉ាស៊ីនគ្មានអ៊ីនធឺណិត",
  "## 5. Load images": "## 5. ផ្ទុក image",
  "Run on a machine WITH internet access. Downloads Docker's static binaries (no package manager needed on the target).":
    "ដំណើរការលើម៉ាស៊ីនដែលមានអ៊ីនធឺណិត។ ទាញយក static binary របស់ Docker (ម៉ាស៊ីនគោលដៅមិនត្រូវការ package manager)។",
  "ONLINE side: pull and save the images": "ខាងមានអ៊ីនធឺណិត៖ ទាញ និងរក្សាទុក image",
  "OFFLINE side: verify and load the images": "ខាងគ្មានអ៊ីនធឺណិត៖ ផ្ទៀងផ្ទាត់ និងផ្ទុក image",
  "Restarting the daemon stops running containers unless live-restore is enabled.":
    "ការចាប់ផ្តើម daemon ឡើងវិញបញ្ឈប់ container កំពុងដំណើរការ លុះត្រាតែបានបើក live-restore។",
  "Containers and builds: Docker passes these to every container started by this user.":
    "container និង build៖ Docker បញ្ជូនតម្លៃទាំងនេះទៅគ្រប់ container ដែលអ្នកប្រើនេះចាប់ផ្តើម។",
  "Trust a private CA in Docker": "ឱ្យ Docker ទុកចិត្ត CA ឯកជន",
  "System trust store (Debian, Ubuntu)": "ឃ្លាំងទំនុកចិត្តរបស់ប្រព័ន្ធ (Debian, Ubuntu)",
  "System trust store (RHEL, Rocky, AlmaLinux, Fedora, CentOS)": "ឃ្លាំងទំនុកចិត្តរបស់ប្រព័ន្ធ (RHEL, Rocky, AlmaLinux, Fedora, CentOS)",
  "Docker's per-registry directory (the directory name includes the port)": "ថតរបស់ Docker សម្រាប់ registry នីមួយៗ (ឈ្មោះថតរួមបញ្ចូលច្រក)",
  "For image builds that download over HTTPS from inside the build, copy the CA into the image:":
    "សម្រាប់ build image ដែលទាញយកតាម HTTPS ពីក្នុង build សូមចម្លង CA ចូល image៖",
  "The user must log out and in again; to test in the current shell: newgrp docker":
    "អ្នកប្រើត្រូវចាកចេញ ហើយចូលម្ដងទៀត។ ដើម្បីសាកល្បងក្នុង shell បច្ចុប្បន្ន៖ newgrp docker",
  "Rootless mode: the daemon and containers run as the user, not as root.":
    "របៀប rootless៖ daemon និង container ដំណើរការជាអ្នកប្រើ មិនមែន root ទេ។",
  "Prerequisites (Debian/Ubuntu): sudo apt-get install -y uidmap dbus-user-session docker-ce-rootless-extras":
    "លក្ខខណ្ឌជាមុន (Debian/Ubuntu)៖ sudo apt-get install -y uidmap dbus-user-session docker-ce-rootless-extras",
  "In the user's shell:": "ក្នុង shell របស់អ្នកប្រើ៖",
  "Is SELinux enforcing?": "តើ SELinux កំពុង enforcing ឬទេ?",
  "Is the denial an SELinux denial? (needs the audit tools)": "តើការបដិសេធនោះមកពី SELinux ឬ? (ត្រូវការឧបករណ៍ audit)",
  "Fix for a path you manage yourself: persistent file context, then apply it":
    "ដំណោះស្រាយសម្រាប់ផ្លូវដែលអ្នកគ្រប់គ្រងខ្លួនឯង៖ កំណត់ file context អចិន្ត្រៃយ៍ រួចអនុវត្ត",
  "Package that provides the container policy (installed with docker-ce on most systems):":
    "package ដែលផ្ដល់ policy សម្រាប់ container (តំឡើងជាមួយ docker-ce លើប្រព័ន្ធភាគច្រើន)៖",
  "Diagnostic only, do not leave it: switch to permissive until the next reboot to see whether SELinux is the cause.":
    "សម្រាប់វិនិច្ឆ័យប៉ុណ្ណោះ កុំទុកចោល៖ ប្ដូរទៅ permissive រហូតដល់បើកម៉ាស៊ីនឡើងវិញ ដើម្បីដឹងថា SELinux ជាមូលហេតុឬអត់។",
  "Docker's own rules run before ufw/firewalld rules for published ports, so the filter goes in DOCKER-USER.":
    "ច្បាប់របស់ Docker ដំណើរការមុនច្បាប់ ufw/firewalld សម្រាប់ច្រកដែលបានបើក ដូច្នេះត្រូវដាក់តម្រងក្នុង DOCKER-USER។",
  "Rules in DOCKER-USER see the packet after address translation: match the ORIGINAL destination port with conntrack.":
    "ច្បាប់ក្នុង DOCKER-USER ឃើញ packet ក្រោយបកប្រែអាសយដ្ឋាន៖ ផ្គូផ្គងច្រកគោលដៅដើមដោយ conntrack។",
  "Order matters: DROP rules are inserted at position 1 one by one.": "លំដាប់សំខាន់៖ ច្បាប់ DROP ត្រូវបានបញ្ចូលនៅទីតាំង 1 ម្ដងមួយ។",
  "Log settings apply to containers created after the restart; recreate existing containers to pick them up.":
    "ការកំណត់កំណត់ត្រាអនុវត្តលើ container ដែលបង្កើតក្រោយចាប់ផ្តើមឡើងវិញ។ បង្កើត container ចាស់ឡើងវិញដើម្បីទទួលការកំណត់។",
  "Docker installation check": "ការពិនិត្យការតំឡើង Docker",
  "Record the current state": "កត់ត្រាស្ថានភាពបច្ចុប្បន្ន",
  "Upgrade (the daemon restarts; containers stop unless live-restore is enabled)":
    "ដំឡើងកំណែ (daemon ចាប់ផ្តើមឡើងវិញ។ container នឹងឈប់ លុះត្រាតែបើក live-restore)",
  "Preview (read-only): what exists on this host": "មើលជាមុន (អានតែប៉ុណ្ណោះ)៖ អ្វីដែលមានលើម៉ាស៊ីននេះ",
  "Back up the volumes you need (see the Docker Backup and Restore Reference).":
    "បម្រុងទុក volume ដែលអ្នកត្រូវការ (មើល Docker Backup and Restore Reference)។",
  "Stop the services and remove the packages (data under /var/lib/docker is kept by this step)":
    "បញ្ឈប់សេវា ហើយលុប package (ជំហាននេះរក្សាទិន្នន័យក្រោម /var/lib/docker)",
  "Delete ALL Docker data (you ticked both options). This cannot be undone.":
    "លុបទិន្នន័យ Docker ទាំងអស់ (អ្នកបានធីកជម្រើសទាំងពីរ)។ មិនអាចត្រឡប់វិញបានទេ។",
  // troubleshooting
  "Docker Build Error Analysis": "ការវិភាគកំហុស Docker build",
  "Container Startup Error Analysis": "ការវិភាគកំហុសចាប់ផ្តើម container",
  "Container Permission Error Analysis": "ការវិភាគកំហុសសិទ្ធិ container",
  "Container Network Error Analysis": "ការវិភាគកំហុសបណ្ដាញ container",
  "Container DNS Error Analysis": "ការវិភាគកំហុស DNS container",
  "Volume Mount Error Analysis": "ការវិភាគកំហុសភ្ជាប់ volume",
  "TLS Certificate Error Analysis": "ការវិភាគកំហុសវិញ្ញាបនបត្រ TLS",
  "Architecture Compatibility Analysis": "ការវិភាគភាពត្រូវគ្នានៃស្ថាបត្យកម្ម",
  "Build Cache Error Analysis": "ការវិភាគកំហុស cache របស់ build",
  "Container Restart Loop Analysis": "ការវិភាគ container ចាប់ផ្តើមឡើងវិញមិនឈប់",
  "Container OOM Analysis": "ការវិភាគ container អស់អង្គចងចាំ (OOM)",
  "Container Health Check Analysis": "ការវិភាគការពិនិត្យសុខភាព container",
  "Collect Docker diagnostics into one file (read-only).": "ប្រមូលព័ត៌មានវិនិច្ឆ័យ Docker ចូលឯកសារតែមួយ (អានតែប៉ុណ្ណោះ)។",
  "Container fails to start": "container ចាប់ផ្តើមមិនបាន",
  "## Cache mount": "## ការភ្ជាប់ cache",
  "## Secret mount": "## ការភ្ជាប់ secret",
  "## Compose secrets": "## secret ក្នុង Compose",
  "## Swarm secrets": "## secret ក្នុង Swarm",
};

/** Bodies that carry names, versions or counts. */
export const K04_RE: [RegExp, string][] = (
  [
    [
      "Generated from a Compose file \\(project (.+?)\\)\\. It approximates docker compose up; prefer Compose itself when it is available\\.",
      "បង្កើតពីឯកសារ Compose (គម្រោង $1)។ វាប្រហាក់ប្រហែលនឹង docker compose up ប៉ុណ្ណោះ។ គួរប្រើ Compose ផ្ទាល់ បើមាន។",
    ],
    ["Create network (\\S+)", "បង្កើតបណ្ដាញ $1"],
    ["Connect (\\S+) to (\\S+)", "ភ្ជាប់ $1 ទៅ $2"],
    ["Disconnect (\\S+) from (\\S+)", "ផ្ដាច់ $1 ចេញពី $2"],
    ["Host networking for (\\S+)", "ការប្រើបណ្ដាញម៉ាស៊ីនមេសម្រាប់ $1"],
    ["External network (\\S+)", "បណ្ដាញខាងក្រៅ $1"],
    ["Static IPs on (\\S+)", "IP ថេរលើ $1"],
    ["DNS settings for (\\S+)", "ការកំណត់ DNS សម្រាប់ $1"],
    ["Network aliases for (\\S+)", "ឈ្មោះហៅក្រៅក្នុងបណ្ដាញសម្រាប់ $1"],
    ["Published ports for (\\S+)", "ច្រកដែលបានបើកសម្រាប់ $1"],
    ["Volume (\\S+) \\((\\S+)\\)", "volume $1 ($2)"],
    ["Volume (\\S+)", "volume $1"],
    ["Create volume (\\S+)", "បង្កើត volume $1"],
    ["Anonymous volume at (\\S+)", "volume គ្មានឈ្មោះនៅ $1"],
    ["Set owner of volume (\\S+)", "កំណត់ម្ចាស់ volume $1"],
    ["Change owner \\(runs as root in a throw-away container\\):", "ប្ដូរម្ចាស់ (ដំណើរការជា root ក្នុង container បណ្ដោះអាសន្ន)៖"],
    ["Change owner and mode \\(runs as root in a throw-away container\\):", "ប្ដូរម្ចាស់ និង mode (ដំណើរការជា root ក្នុង container បណ្ដោះអាសន្ន)៖"],
    ["Restore volume (\\S+)", "ស្ដារ volume $1"],
    ["Restore (\\S+) into (\\S+)", "ស្ដារ $1 ចូល $2"],
    [
      "Verify then compare file counts on both sides; remove the old volume only after you have tested the new one \\((.+)\\)\\.",
      "ផ្ទៀងផ្ទាត់ រួចប្រៀបធៀបចំនួនឯកសារទាំងសងខាង។ លុប volume ចាស់តែក្រោយសាកល្បង volume ថ្មីរួច ($1)។",
    ],
    ["Docker context (\\S+)", "context របស់ Docker៖ $1"],
    ["Share \\(no secrets for ssh\\): (.+)", "ចែករំលែក (ssh គ្មានព័ត៌មានសម្ងាត់)៖ $1"],
    ["Docker TLS certificates for (\\S+)", "វិញ្ញាបនបត្រ TLS របស់ Docker សម្រាប់ $1"],
    ["Registry login (\\S+)", "ចូលគណនី registry $1"],
    ["Log out when done: (.+)", "ចាកចេញពេលរួចរាល់៖ $1"],
    ["Sign (\\S+)", "ចុះហត្ថលេខា $1"],
    ["Verify (\\S+/\\S+)", "ផ្ទៀងផ្ទាត់ $1"],
    ["SBOM for (\\S+)", "SBOM សម្រាប់ $1"],
    ["Vulnerability scan (\\S+)", "ស្កេនចំណុចខ្សោយ $1"],
    ["Docker monitoring report: (.+)", "របាយការណ៍តាមដាន Docker៖ $1"],
    ["CPU in use: ([\\d.]+) cores", "CPU កំពុងប្រើ៖ $1 core"],
    [
      "The final base '(.+)' is the full variant: consider a -slim or -alpine variant \\(check compatibility\\) or distroless\\.",
      "base ចុងក្រោយ '$1' ជាកំណែពេញ៖ គួរពិចារណាកំណែ -slim ឬ -alpine (ពិនិត្យភាពត្រូវគ្នា) ឬ distroless។",
    ],
    ["Deploy (\\S+) with rollback", "deploy $1 ដោយអាច rollback"],
    ["Deploy (\\S+) \\((\\S+)\\)", "deploy $1 ($2)"],
    ["Deploy stack (\\S+)", "deploy stack $1"],
    ["(Production|Development|UAT|Testing) Compose file for (\\S+)\\. Deploy: (.+)", "ឯកសារ Compose $1 សម្រាប់ $2។ deploy៖ $3"],
    ["Rolling deployment of (\\S+) over (\\d+) replicas", "rolling deployment របស់ $1 លើ replica $2"],
    ["Replica (\\d+) of (\\d+)", "replica ទី $1 ក្នុង $2"],
    ["Blue-green deployment of (\\S+)", "blue-green deployment របស់ $1"],
    ["Roll back (\\S+)", "ត្រឡប់ $1 ទៅកំណែមុន"],
    [
      "No NAME-previous container: start the image you asked for \\((.+)\\)\\.",
      "គ្មាន container NAME-previous៖ ចាប់ផ្តើម image ដែលអ្នកស្នើ ($1)។",
    ],
    ["Backups older than (\\d+) days \\(preview, nothing is deleted here\\):", "ច្បាប់បម្រុងចាស់ជាង $1 ថ្ងៃ (មើលជាមុន គ្មានការលុបនៅទីនេះ)៖"],
    ["Log in to (\\S+)", "ចូលគណនី $1"],
    ["When the job is finished: (.+)", "ពេលការងារចប់៖ $1"],
    ["Remove later \\(only when no service uses it\\): (.+)", "លុបពេលក្រោយ (តែពេលគ្មានសេវាប្រើវា)៖ $1"],
    ["Install Docker Engine on (.+) from Docker's official repository\\.", "តំឡើង Docker Engine លើ $1 ពី repository ផ្លូវការរបស់ Docker។"],
    ["Offline installation of Docker Engine \\((.+), packages\\)", "ការតំឡើង Docker Engine ដោយគ្មានអ៊ីនធឺណិត ($1, package)"],
    ["Offline installation of Docker Engine \\((.+), static binaries\\)", "ការតំឡើង Docker Engine ដោយគ្មានអ៊ីនធឺណិត ($1, static binary)"],
    [
      "Run on an ONLINE (\\S+) machine of the same release and architecture as the offline host, with Docker's apt repository configured\\.",
      "ដំណើរការលើម៉ាស៊ីន $1 ដែលមានអ៊ីនធឺណិត ដែលមានកំណែ និងស្ថាបត្យកម្មដូចម៉ាស៊ីនគ្មានអ៊ីនធឺណិត ហើយបានកំណត់ apt repository របស់ Docker។",
    ],
    ["Fix for one run: let Docker relabel the directory \\((:[zZ])\\)", "ដំណោះស្រាយសម្រាប់ការដំណើរការមួយដង៖ ឱ្យ Docker ដាក់ label ថតឡើងវិញ ($1)"],
    ["Upgrade Docker Engine on (.+)\\.", "ដំឡើងកំណែ Docker Engine លើ $1។"],
    ["Remove Docker Engine from (.+)\\.", "លុប Docker Engine ចេញពី $1។"],
    ["Connectivity check from container (\\S+) \\(read-only\\)", "ពិនិត្យការតភ្ជាប់ពី container $1 (អានតែប៉ុណ្ណោះ)"],
  ] as [string, string][]
).map(([k, v]) => [new RegExp(`^${k}$`), v]);
