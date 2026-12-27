/* Docker Tools: analysis of pasted docker inspect output (containers) plus the container generators, calculators and scripts. */
import { containerMore } from "./container-more";
import { containerScripts } from "./container-scripts";
import { containerToolsPart1 } from "./container-p1";
import { type ContainerData } from "../core/containerdata";
import { requireText, unique } from "../core/docker-common";
import { limit, mk, type DockerTool } from "../core/kit";
import { PASTED, S, first } from "./container-p1";
export * from "./container-p1";

export const containerTools: Record<string, DockerTool> = {
  ...containerToolsPart1,
  "docker-container-mount-inspector": mk({
    kh: "កម្មវិធីពិនិត្យ Mount Container Docker",
    ov: [
      "Lists the mounts of a container from inspect JSON: type, source, destination, read-write mode and propagation, and flags docker.sock, system folders, sensitive paths, read-write bind mounts and anonymous volumes.",
      "រាយ mount របស់ container ពី JSON inspect៖ ប្រភេទ ប្រភព គោលដៅ របៀបអាន-សរសេរ និង propagation ហើយសម្គាល់ docker.sock ថតប្រព័ន្ធ ផ្លូវរសើប bind mount អាន-សរសេរ និង volume អនាមិក។",
    ],
    use: ["Use it to see what host data a container can reach or change.", "ប្រើដើម្បីមើលទិន្នន័យម៉ាស៊ីនដែល container អាចចូល ឬផ្លាស់ប្តូរ។"],
    lim: PASTED,
    s: [
      { input: S },
      {
        input: JSON.stringify([
          {
            Name: "/db",
            Mounts: [
              {
                Type: "volume",
                Name: "a".repeat(64),
                Source: "/var/lib/docker/volumes/x/_data",
                Destination: "/var/lib/postgresql/data",
                RW: true,
              },
              { Type: "bind", Source: "/etc", Destination: "/host-etc", RW: false },
            ],
          },
        ]),
      },
    ],
    rel: ["docker-compose-volume-generator", "docker-container-inspect-json-analyzer", "docker-compose-security-analyzer"],
    refs: ["volumes", "bind-mounts"],
    run: (_o, t) => ({
      containers: first(t).map((c) => ({
        name: c.name,
        mounts: c.mounts.map((m) => {
          const w: string[] = [];
          if (/docker\.sock/.test(m.source)) w.push("docker.sock: root-equivalent control of the host");
          if (m.type === "bind" && m.rw && /^\/(?:etc|root|boot|proc|sys|usr|bin|sbin|var\/lib\/docker)?$/.test(m.source))
            w.push("system folder mounted read-write");
          if (m.type === "bind" && m.rw && /\.ssh|\.aws|\.kube|\.gnupg|\.docker/.test(m.source))
            w.push("credentials folder mounted read-write");
          if (m.type === "volume" && /^[0-9a-f]{64}$/.test(m.name))
            w.push("anonymous volume (random name): data is hard to find and is not removed with the container");
          if (m.type === "bind" && m.rw && w.length === 0) w.push("read-write bind mount: the container can change host files");
          return {
            type: m.type,
            source: m.name || m.source,
            destination: m.destination,
            mode: m.rw ? "read-write" : "read-only",
            propagation: m.propagation || null,
            warnings: w,
          };
        }),
      })),
    }),
  }),
  "docker-container-network-inspector": mk({
    kh: "កម្មវិធីពិនិត្យបណ្តាញ Container Docker",
    ov: [
      "Shows the network mode and every attached network of a container from inspect JSON: IP address, gateway, MAC, aliases and DNS settings, and explains what the mode means (bridge, host, none, container:, a user-defined network).",
      "បង្ហាញរបៀបបណ្តាញ និងបណ្តាញដែលភ្ជាប់ទាំងអស់របស់ container ពី JSON inspect៖ អាសយដ្ឋាន IP gateway MAC ឈ្មោះក្លែង និងការកំណត់ DNS ហើយពន្យល់អត្ថន័យនៃរបៀប (bridge host none container: បណ្តាញកំណត់ដោយអ្នកប្រើ)។",
    ],
    use: [
      "Use it when two containers cannot reach each other or you need a container's IP.",
      "ប្រើពេល container ពីរមិនអាចទាក់ទងគ្នា ឬអ្នកត្រូវការ IP របស់ container។",
    ],
    lim: PASTED,
    s: [
      { input: S },
      { input: JSON.stringify([{ Name: "/tool", HostConfig: { NetworkMode: "host" }, NetworkSettings: { Networks: { host: {} } } }]) },
    ],
    rel: ["docker-compose-network-generator", "docker-container-port-mapping-inspector", "docker-container-dependency-analyzer"],
    refs: ["networking"],
    run: (_o, t) => ({
      containers: first(t).map((c) => {
        const m = c.host.networkMode;
        const what =
          m === "host"
            ? "shares the host network stack: no isolation, published ports are ignored"
            : m === "none"
              ? "no network except loopback"
              : m.startsWith("container:")
                ? `shares the network namespace of ${m.slice(10)}`
                : m === "bridge" || m === "default"
                  ? "default bridge: containers reach each other by IP only, not by name"
                  : "user-defined network: containers reach each other by name (embedded DNS)";
        return {
          name: c.name,
          mode: m,
          meaning: what,
          networks: c.networks.map((n) => ({
            name: n.name,
            ip: n.ip ? `${n.ip}${n.prefixLen ? `/${n.prefixLen}` : ""}` : null,
            gateway: n.gateway || null,
            mac: n.mac || null,
            aliases: n.aliases,
          })),
          dns: c.host.dns,
          extraHosts: c.host.extraHosts,
          sharedWithOthersByName: c.networks.some((n) => n.aliases.length > 0),
        };
      }),
    }),
  }),
  "docker-container-dependency-analyzer": mk({
    kh: "កម្មវិធីវិភាគ Dependency Container Docker",
    ov: [
      "Builds the dependency picture of several containers from their inspect JSON (a JSON array): Compose depends_on labels, shared networks, network_mode container:, volumes shared by name and links, and lists which containers must start first.",
      "បង្កើតរូបភាព dependency នៃ container ច្រើនពី JSON inspect របស់ពួកវា (អារេ JSON)៖ ស្លាក depends_on របស់ Compose បណ្តាញចែករំលែក network_mode container: volume ចែករំលែកតាមឈ្មោះ និង links ហើយរាយ container ណាត្រូវចាប់ផ្តើមមុន។",
    ],
    use: [
      "Use it on docker inspect $(docker ps -q) to understand how a running stack is connected.",
      "ប្រើលើ docker inspect $(docker ps -q) ដើម្បីយល់ពីរបៀបដែល stack ដែលកំពុងរត់ត្រូវបានភ្ជាប់។",
    ],
    lim: limit(
      "Dependencies are inferred from labels, networks and mounts in the pasted data; calls an application makes at runtime cannot be seen.",
      "dependency ត្រូវបានសន្និដ្ឋានពីស្លាក បណ្តាញ និង mount ក្នុងទិន្នន័យដែលបានបិទភ្ជាប់៖ ការហៅដែលកម្មវិធីធ្វើពេលរត់មិនអាចមើលឃើញទេ។",
      ["pasted", "secrets"],
    ),
    sensitive: true,
    s: [
      { input: S },
      {
        input: JSON.stringify([
          {
            Name: "/db",
            Config: { Labels: {} },
            HostConfig: { NetworkMode: "shop_default" },
            Mounts: [{ Type: "volume", Name: "data", Destination: "/d" }],
            NetworkSettings: { Networks: { shop_default: {} } },
          },
          {
            Name: "/api",
            Config: { Labels: { "com.docker.compose.depends_on": "db:service_healthy:false" } },
            HostConfig: { NetworkMode: "shop_default", Links: ["db"] },
            Mounts: [{ Type: "volume", Name: "data", Destination: "/d" }],
            NetworkSettings: { Networks: { shop_default: {} } },
          },
        ]),
      },
    ],
    rel: ["docker-compose-dependency-analyzer", "docker-compose-dependency-visualizer", "docker-container-network-inspector"],
    refs: ["compose-spec", "networking"],
    run: (_o, t) => {
      const cs = first(t);
      const raw = JSON.parse(requireText(t, "docker inspect JSON")) as unknown;
      const links = (Array.isArray(raw) ? raw : [raw]).map((x) => (x as { HostConfig?: { Links?: string[] } }).HostConfig?.Links ?? []);
      const edges: { from: string; to: string; via: string }[] = [];
      cs.forEach((c, i) => {
        for (const d of (c.config.labels["com.docker.compose.depends_on"] ?? "").split(",").filter(Boolean))
          edges.push({ from: c.name, to: d.split(":")[0], via: `Compose depends_on (${d.split(":")[1] || "service_started"})` });
        if (c.host.networkMode.startsWith("container:"))
          edges.push({ from: c.name, to: c.host.networkMode.slice(10), via: "shares its network namespace" });
        for (const l of links[i] ?? []) edges.push({ from: c.name, to: l.split(":")[0].replace(/^\//, ""), via: "legacy link" });
      });
      const shared = (key: (c: ContainerData) => string[], via: string): void => {
        const m = new Map<string, string[]>();
        cs.forEach((c) => key(c).forEach((k) => m.set(k, [...(m.get(k) ?? []), c.name])));
        for (const [k, v] of m) if (v.length > 1) edges.push({ from: v.join(" + "), to: k, via });
      };
      shared(
        (c) => c.mounts.filter((m) => m.type === "volume" && m.name && !/^[0-9a-f]{64}$/.test(m.name)).map((m) => m.name),
        "share the volume",
      );
      shared((c) => c.networks.map((n) => n.name).filter((n) => !["bridge", "host", "none"].includes(n)), "share the network");
      const names = cs.map((c) => c.name);
      const order = names
        .filter((n) => !edges.some((e) => e.from === n && names.includes(e.to) && e.via.startsWith("Compose")))
        .concat(names.filter((n) => edges.some((e) => e.from === n && names.includes(e.to) && e.via.startsWith("Compose"))));
      return {
        containers: names,
        dependencies: edges,
        startOrder: unique(order),
        note: "start order follows depends_on, links and shared network namespaces only",
      };
    },
  }),
  ...containerMore,
  ...containerScripts,
};
