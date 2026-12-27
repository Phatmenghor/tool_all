/* Known Docker Swarm error patterns. */
import type { Rule } from "./c-rules";

export const RULES_S: readonly Rule[] = [
  {
    id: "swarm-not-manager",
    cat: ["swarm"],
    re: /This node is not a swarm manager|not a swarm manager|Use "docker swarm init" or "docker swarm join"/i,
    sev: "error",
    c: [
      "The command only works on a manager node, or this node is not part of a swarm.",
      "ពាក្យបញ្ជាដំណើរការតែលើ node manager ឬ node នេះមិនមែនជាផ្នែកនៃ swarm។",
    ],
    f: [
      [
        "Run swarm commands on a manager: docker node ls from a manager lists them.",
        "ដំណើរការពាក្យបញ្ជា swarm លើ manager៖ docker node ls ពី manager រាយវា។",
      ],
      [
        "If this host should be in a swarm: docker swarm init (new) or docker swarm join (existing).",
        "បើម៉ាស៊ីននេះគួរនៅក្នុង swarm៖ docker swarm init (ថ្មី) ឬ docker swarm join (មានស្រាប់)។",
      ],
    ],
    cmd: ["docker info --format '{{.Swarm.LocalNodeState}} {{.Swarm.ControlAvailable}}'"],
  },
  {
    id: "swarm-no-leader",
    cat: ["swarm"],
    re: /no leader|The swarm does not have a leader|rpc error: code = Unavailable|quorum|raft.*(lost|timeout)|context deadline exceeded.*swarm/i,
    sev: "error",
    c: [
      "The managers cannot reach a majority (quorum): too many managers are down or cannot talk to each other on 2377/tcp.",
      "manager មិនអាចទៅដល់ភាគច្រើន (quorum)៖ manager ច្រើនពេកធ្លាក់ ឬមិនអាចនិយាយគ្នាលើ 2377/tcp។",
    ],
    f: [
      [
        "Bring the failed managers back; with 3 managers 2 must be up, with 5 managers 3.",
        "នាំ manager ដែលបរាជ័យត្រឡប់មកវិញ៖ ជាមួយ manager 3 ត្រូវ 2 ដំណើរការ ជាមួយ 5 ត្រូវ 3។",
      ],
      [
        "Check the firewall between managers: 2377/tcp, 7946/tcp+udp, 4789/udp.",
        "ពិនិត្យ firewall រវាង manager៖ 2377/tcp, 7946/tcp+udp, 4789/udp។",
      ],
      [
        "Only as a last resort, and after backing up /var/lib/docker/swarm: docker swarm init --force-new-cluster on one surviving manager.",
        "ជាមធ្យោបាយចុងក្រោយ និងបន្ទាប់ពី backup /var/lib/docker/swarm៖ docker swarm init --force-new-cluster លើ manager ដែលនៅរស់មួយ។",
      ],
    ],
    cmd: ["docker node ls", "docker info --format '{{json .Swarm}}'"],
  },
  {
    id: "swarm-no-suitable-node",
    cat: ["swarm"],
    re: /no suitable node|scheduling constraints not satisfied|insufficient resources on \d+ node/i,
    sev: "error",
    c: [
      "No node satisfies the placement constraints, the resource reservations or the required platform, so the task stays pending.",
      "គ្មាន node ណាបំពេញការកំណត់ទីតាំង ការកក់ធនធាន ឬវេទិកាដែលត្រូវការទេ ដូច្នេះ task នៅរង់ចាំ។",
    ],
    f: [
      [
        "Compare the constraints with the node labels: docker node inspect --format '{{json .Spec.Labels}}' NODE.",
        "ប្រៀបធៀបការកំណត់ជាមួយ label របស់ node៖ docker node inspect --format '{{json .Spec.Labels}}' NODE។",
      ],
      [
        "Lower the reservations or add capacity; check that nodes are Active, not Drain.",
        "បន្ថយការកក់ ឬបន្ថែមសមត្ថភាព៖ ពិនិត្យថា node គឺ Active មិនមែន Drain។",
      ],
    ],
    cmd: ["docker service ps --no-trunc SERVICE", "docker node ls"],
  },
  {
    id: "swarm-locked",
    cat: ["swarm"],
    re: /Swarm is encrypted and needs to be unlocked|swarm is locked|docker swarm unlock/i,
    sev: "error",
    c: [
      "Autolock is on: after a restart the manager waits for the unlock key before it reads its encrypted Raft data.",
      "Autolock បើក៖ បន្ទាប់ពី restart manager រង់ចាំសោដោះសោមុនអានទិន្នន័យ Raft ដែលបានអ៊ីនគ្រីប។",
    ],
    f: [
      [
        "Run docker swarm unlock and enter the key from your password manager; store it outside the swarm.",
        "ដំណើរការ docker swarm unlock ហើយបញ្ចូលសោពីកម្មវិធីគ្រប់គ្រងពាក្យសម្ងាត់របស់អ្នក៖ រក្សាទុកវានៅក្រៅ swarm។",
      ],
    ],
  },
  {
    id: "swarm-advertise-addr",
    cat: ["swarm"],
    re: /could not choose an IP address to advertise|must specify a (listening|advertise) address/i,
    sev: "error",
    c: [
      "The host has several network interfaces, so Docker cannot choose which address other nodes should use.",
      "ម៉ាស៊ីនមាន interface បណ្តាញច្រើន ដូច្នេះ Docker មិនអាចជ្រើសអាសយដ្ឋានដែល node ផ្សេងគួរប្រើ។",
    ],
    f: [
      [
        "Pass it explicitly: docker swarm init --advertise-addr <ip> (and --listen-addr if needed).",
        "ផ្តល់វាច្បាស់៖ docker swarm init --advertise-addr <ip> (និង --listen-addr បើចាំបាច់)។",
      ],
    ],
  },
  {
    id: "swarm-join-token",
    cat: ["swarm"],
    re: /invalid join token|Timeout was reached before node joined|attempting to connect to the manager|rpc error: code = Unavailable desc = connection error/i,
    sev: "error",
    c: [
      "The node could not join: the token is wrong or rotated, or the manager's 2377/tcp is not reachable from this node.",
      "node មិនអាចចូលរួមបាន៖ token ខុស ឬត្រូវបានបង្វិល ឬ 2377/tcp របស់ manager មិនអាចចូលដល់ពី node នេះ។",
    ],
    f: [
      [
        "Get a fresh token on a manager: docker swarm join-token worker (or manager).",
        "យក token ថ្មីលើ manager៖ docker swarm join-token worker (ឬ manager)។",
      ],
      ["Test the port from the joining node: nc -zv MANAGER 2377.", "សាកល្បងច្រកពី node ដែលចូលរួម៖ nc -zv MANAGER 2377។"],
    ],
  },
  {
    id: "swarm-overlay-overlap",
    cat: ["swarm", "network"],
    re: /Pool overlaps with other one on this address space|overlaps with other one|could not find an available, non-overlapping IPv4 address pool/i,
    sev: "error",
    c: [
      "The subnet of the new network overlaps with an existing network or with the host's own LAN.",
      "subnet របស់បណ្តាញថ្មីត្រួតគ្នាជាមួយបណ្តាញដែលមាន ឬ LAN របស់ host ផ្ទាល់។",
    ],
    f: [
      [
        "Choose another range with --subnet, or set the default-address-pools in daemon.json before swarm init.",
        "ជ្រើសជួរផ្សេងជាមួយ --subnet ឬកំណត់ default-address-pools ក្នុង daemon.json មុន swarm init។",
      ],
    ],
    cmd: ["docker network ls", "docker network inspect NETWORK --format '{{json .IPAM.Config}}'"],
  },
  {
    id: "swarm-network-not-found",
    cat: ["swarm", "network"],
    re: /network .* not found|network .* is not (manually )?attachable|could not be found.*network|scope of the network.*swarm/i,
    sev: "error",
    c: [
      "The service references an overlay network that does not exist yet, is not attachable, or was created as local scope.",
      "service យោងបណ្តាញ overlay ដែលមិនទាន់មាន មិន attachable ឬត្រូវបានបង្កើតជាវិសាលភាពមូលដ្ឋាន។",
    ],
    f: [
      [
        "Create it on a manager: docker network create --driver overlay NAME (add --attachable for standalone containers).",
        "បង្កើតវាលើ manager៖ docker network create --driver overlay NAME (បន្ថែម --attachable សម្រាប់ container ឯករាជ្យ)។",
      ],
    ],
  },
  {
    id: "swarm-secret-missing",
    cat: ["swarm"],
    re: /secret not found|config not found|secret .* not found|no such secret|no such config/i,
    sev: "error",
    c: [
      "The stack refers to a secret or config that was not created in the swarm.",
      "stack យោង secret ឬ config ដែលមិនត្រូវបានបង្កើតក្នុង swarm។",
    ],
    f: [
      [
        "Create it first (secrets from stdin, never from a command-line value): printf '%s' \"$VALUE\" | docker secret create NAME -",
        "បង្កើតវាជាមុន (secret ពី stdin មិនមែនតម្លៃលើបន្ទាត់ពាក្យបញ្ជា)៖ printf '%s' \"$VALUE\" | docker secret create NAME -",
      ],
    ],
    cmd: ["docker secret ls", "docker config ls"],
  },
  {
    id: "swarm-name-conflict",
    cat: ["swarm"],
    re: /name conflicts with an existing object|service .* already exists|network with name .* already exists/i,
    sev: "warning",
    c: ["An object with that name already exists in the swarm.", "វត្ថុដែលមានឈ្មោះនោះមានរួចហើយក្នុង swarm។"],
    f: [
      [
        "Use docker service update (or docker stack deploy again) instead of create, or choose a new name.",
        "ប្រើ docker service update (ឬ docker stack deploy ម្តងទៀត) ជំនួស create ឬជ្រើសឈ្មោះថ្មី។",
      ],
    ],
  },
  {
    id: "swarm-update-sequence",
    cat: ["swarm"],
    re: /update out of sequence|rpc error: code = Unknown desc = update out of sequence/i,
    sev: "warning",
    c: [
      "Two changes raced: another update changed the service between your read and write.",
      "ការផ្លាស់ប្តូរពីរប្រណាំងគ្នា៖ ការធ្វើបច្ចុប្បន្នភាពផ្សេងបានផ្លាស់ប្តូរ service រវាងការអាន និងសរសេររបស់អ្នក។",
    ],
    f: [
      [
        "Wait for the other update to finish (docker service ps) and run your command again.",
        "រង់ចាំការធ្វើបច្ចុប្បន្នភាពផ្សេងបញ្ចប់ (docker service ps) ហើយដំណើរការពាក្យបញ្ជាម្តងទៀត។",
      ],
    ],
  },
  {
    id: "swarm-task-rejected",
    cat: ["swarm"],
    re: /task: non-zero exit|"?(rejected|orphaned|shutdown)"?\s+.*(starting|Failed|No such image)|started too (soon|quickly)|task .* failed/i,
    sev: "error",
    c: [
      "Tasks start and exit again, so the service keeps being rescheduled (the same as a crash loop).",
      "task ចាប់ផ្តើម ហើយចេញម្តងទៀត ដូច្នេះ service ត្រូវបានកំណត់កាលវិភាគឡើងវិញជានិច្ច (ដូច crash loop)។",
    ],
    f: [
      [
        "Read the error column: docker service ps --no-trunc SERVICE, then docker service logs SERVICE.",
        "អានជួរកំហុស៖ docker service ps --no-trunc SERVICE បន្ទាប់មក docker service logs SERVICE។",
      ],
    ],
    cmd: ["docker service ps --no-trunc SERVICE", "docker service logs --tail 100 SERVICE"],
  },
  {
    id: "swarm-node-down",
    cat: ["swarm"],
    re: /\bNode is down\b|Status\s+Down|node .* (is )?(down|unreachable)|Unreachable/i,
    sev: "warning",
    c: [
      "A node stopped reporting: the host is off, the daemon stopped, or 2377/7946/4789 is blocked.",
      "node ឈប់រាយការណ៍៖ ម៉ាស៊ីនបិទ daemon ឈប់ ឬ 2377/7946/4789 ត្រូវបានបិទ។",
    ],
    f: [
      [
        "Check the host and the daemon; tasks are rescheduled on other nodes after the node is considered down.",
        "ពិនិត្យម៉ាស៊ីន និង daemon៖ task ត្រូវបានកំណត់កាលវិភាគឡើងវិញលើ node ផ្សេងបន្ទាប់ពី node ត្រូវបានចាត់ទុកថាធ្លាក់។",
      ],
    ],
    cmd: ["docker node ls", "docker node inspect NODE --pretty"],
  },
  {
    id: "swarm-port-taken",
    cat: ["swarm", "port"],
    re: /port .* is already in use by service|published port .* already|port \d+ is already allocated.*swarm/i,
    sev: "error",
    c: [
      "The published port is already used by another service on the routing mesh (every node listens on it).",
      "ច្រកដែលបានបោះពុម្ពត្រូវបានប្រើដោយ service ផ្សេងលើ routing mesh (node ទាំងអស់ស្តាប់វា)។",
    ],
    f: [
      [
        "Pick another published port or free it: docker service ls then docker service inspect.",
        "ជ្រើសច្រកបោះពុម្ពផ្សេង ឬដោះវា៖ docker service ls បន្ទាប់មក docker service inspect។",
      ],
    ],
  },
];
