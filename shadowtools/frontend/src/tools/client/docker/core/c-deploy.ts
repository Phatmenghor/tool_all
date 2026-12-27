/* Shared pieces of the deployment tools: validated `docker run` specification, the deploy-with-rollback routine and environment profiles. */
import type { Opts } from "../../shared/opts";
import { bo, envName, ident, image, invalid, items, nu, path, se, ta, tx, type DockerOption } from "./c-kit";
import { Script, ref, cat } from "./c-script";

export interface RunSpec {
  name: string;
  image: string;
  ports: string[];
  volumes: string[];
  envFile: string;
  network: string;
  restart: string;
  memory: string;
  cpus: string;
  user: string;
  readOnly: boolean;
  stopTimeout: number;
}

const PORT = /^(?:(?:\d{1,3}(?:\.\d{1,3}){3}):)?\d{1,5}(?:-\d{1,5})?(?::\d{1,5}(?:-\d{1,5})?)?(?:\/(?:tcp|udp))?$/;
export const RESTARTS = ["no", "on-failure", "unless-stopped", "always"] as const;

export function portSpec(p: string): string {
  const s = p.trim();
  if (!PORT.test(s)) invalid(`port mapping: ${s.slice(0, 40)}`);
  for (const n of s
    .replace(/\/(tcp|udp)$/, "")
    .split(/[:.-]/)
    .filter(Boolean))
    if (/^\d+$/.test(n) && Number(n) > 65535) invalid(`port mapping: ${s.slice(0, 40)}`);
  return s;
}
export function volumeSpec(v: string): string {
  const s = v.trim();
  if (!/^[^\s"'`$\u0000-\u001f]+:[^\s"'`$\u0000-\u001f]+(?::(?:ro|rw|z|Z|ro,z|ro,Z))?$/.test(s) || s.length > 300)
    invalid(`volume: ${s.slice(0, 40)}`);
  return s;
}
const MEM = /^\d{1,6}[bkmg]?$/i;

/** Option definitions shared by the run-based deployment tools. */
export const runOptions: DockerOption[] = [
  tx("name", "web", "Container name.", "ឈ្មោះ container។"),
  tx("image", "nginx:1.27-alpine", "Image reference with a version tag (avoid latest).", "ឯកសារយោង image ជាមួយ tag កំណែ (ចៀសវាង latest)។"),
  tx(
    "ports",
    "8080:80",
    "Port mappings, comma separated, for example 127.0.0.1:8080:80,443:8443.",
    "ការផ្គូផ្គងច្រក បំបែកដោយសញ្ញាក្បៀស ឧទាហរណ៍ 127.0.0.1:8080:80,443:8443។",
  ),
  ta(
    "volumes",
    "Volumes or bind mounts, one per line or comma separated: pgdata:/var/lib/data or /srv/conf:/etc/app:ro.",
    "volume ឬ bind mount មួយក្នុងមួយបន្ទាត់ ឬបំបែកដោយសញ្ញាក្បៀស៖ pgdata:/var/lib/data ឬ /srv/conf:/etc/app:ro។",
  ),
  tx(
    "envFile",
    "",
    "Optional env file on the server (never paste secret values here).",
    "ឯកសារ env ស្រេចចិត្តលើ server (កុំបិទភ្ជាប់តម្លៃសម្ងាត់នៅទីនេះ)។",
  ),
  tx("network", "", "Optional user-defined network name.", "ឈ្មោះ network ដែលកំណត់ដោយអ្នកប្រើស្រេចចិត្ត។"),
  se("restart", RESTARTS, "unless-stopped", "Restart policy of the container.", "គោលនយោបាយចាប់ផ្តើមឡើងវិញរបស់ container។"),
  tx("memory", "", "Optional memory limit such as 512m or 2g.", "ដែនកំណត់អង្គចងចាំស្រេចចិត្ត ដូចជា 512m ឬ 2g។"),
  tx("cpus", "", "Optional CPU limit such as 1.5.", "ដែនកំណត់ CPU ស្រេចចិត្ត ដូចជា 1.5។"),
  tx("user", "", "Optional user to run as, for example 10001:10001.", "user ស្រេចចិត្តដែលដំណើរការជា ឧទាហរណ៍ 10001:10001។"),
  bo(
    "readOnly",
    false,
    "Run with a read-only root file system (add tmpfs or volumes for writable paths).",
    "ដំណើរការជាមួយប្រព័ន្ធឯកសាររូតអានតែប៉ុណ្ណោះ (បន្ថែម tmpfs ឬ volume សម្រាប់ផ្លូវដែលសរសេរបាន)។",
  ),
  nu(
    "timeout",
    60,
    5,
    1800,
    "Seconds to wait for the new container to become healthy before rolling back.",
    "វិនាទីដែលត្រូវរង់ចាំ container ថ្មីឱ្យ healthy មុន rollback។",
  ),
];

export function readRunSpec(o: Opts): RunSpec & { timeout: number } {
  const mem = o.str("memory", "")!;
  if (mem && !MEM.test(mem)) invalid(`memory: ${mem.slice(0, 20)}`);
  const cpus = o.str("cpus", "")!;
  if (cpus && !/^\d{1,3}(\.\d{1,2})?$/.test(cpus)) invalid(`cpus: ${cpus.slice(0, 20)}`);
  const user = o.str("user", "")!;
  if (user && !/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,31}(:[A-Za-z0-9_][A-Za-z0-9_.-]{0,31})?$/.test(user)) invalid(`user: ${user.slice(0, 20)}`);
  const env = o.str("envFile", "")!;
  const net = o.str("network", "")!;
  return {
    name: ident(o.str("name", "web")!, "name"),
    image: image(o.str("image", "nginx:1.27-alpine")!),
    ports: items(o.str("ports", "")!, 50).map(portSpec),
    volumes: items(o.str("volumes", "")!, 50).map(volumeSpec),
    envFile: env ? path(env, "envFile") : "",
    network: net ? ident(net, "network") : "",
    restart: o.str("restart", "unless-stopped", false, RESTARTS)!,
    memory: mem,
    cpus,
    user,
    readOnly: o.bool("readOnly", false),
    stopTimeout: 30,
    timeout: o.int("timeout", 60, 5, 1800),
  };
}

/** Arguments after `docker run` for a detached, hardened container. */
export function runArgs(
  s: RunSpec,
  nameArg: string | ReturnType<typeof ref> | ReturnType<typeof cat> = s.name,
  imageArg: string | ReturnType<typeof ref> = s.image,
): (string | ReturnType<typeof ref> | ReturnType<typeof cat>)[] {
  const a: (string | ReturnType<typeof ref> | ReturnType<typeof cat>)[] = ["run", "-d", "--name", nameArg, "--restart", s.restart];
  for (const p of s.ports) a.push("-p", p);
  for (const v of s.volumes) a.push("-v", v);
  if (s.envFile) a.push("--env-file", s.envFile);
  if (s.network) a.push("--network", s.network);
  if (s.memory) a.push("--memory", s.memory);
  if (s.cpus) a.push("--cpus", s.cpus);
  if (s.user) a.push("--user", s.user);
  if (s.readOnly) a.push("--read-only", "--tmpfs", "/tmp");
  a.push("--security-opt", "no-new-privileges:true", "--stop-timeout", String(s.stopTimeout), imageArg);
  return a;
}

/** Pull, keep the previous container (renamed, never removed), start the new one, wait for health and roll back automatically on failure. */
export function deployRoutine(sc: Script, s: RunSpec & { timeout: number }, imageArg: string | ReturnType<typeof ref> = s.image): void {
  const NAME = ref("NAME");
  const PREV = cat(s.name, "-previous");
  sc.set("NAME", s.name);
  if (typeof imageArg === "string") sc.set("IMAGE", imageArg);
  const IMG = typeof imageArg === "string" ? ref("IMAGE") : imageArg;
  sc.docker("pull", IMG);
  sc.branch("docker", ["container", "inspect", NAME], () => {
    sc.comment("Keep the running version as NAME-previous so a failed deploy can be rolled back.");
    sc.docker("stop", "-t", String(s.stopTimeout), NAME);
    sc.branch("docker", ["container", "inspect", PREV], () => {
      sc.comment("An older backup container: remove only that stopped container (volumes are untouched).");
      sc.docker("rm", PREV);
    });
    sc.docker("rename", NAME, PREV);
  });
  sc.docker(...runArgs(s, NAME, IMG));
  sc.waitHealthy(NAME, s.timeout, () => {
    sc.comment("Roll back: put the previous container back.");
    sc.tolerate("docker", "stop", NAME);
    sc.tolerate("docker", "rename", NAME, cat(s.name, "-failed"));
    sc.branch("docker", ["container", "inspect", PREV], () => {
      sc.docker("rename", PREV, NAME);
      sc.docker("start", NAME);
    });
  });
  sc.echo(
    cat(
      "Deployed ",
      NAME,
      `. The previous version is kept as ${s.name}-previous until the next deploy; remove it yourself when you no longer need it.`,
    ),
  );
}

export interface Profile {
  restart: string;
  memory: string;
  cpus: string;
  loopback: boolean;
  readOnly: boolean;
  logMax: string;
  appEnv: string;
  replicas: number;
  pull: boolean;
  tagNote: [string, string];
}
export const PROFILES: Record<"production" | "development" | "uat" | "testing", Profile> = {
  production: {
    restart: "unless-stopped",
    memory: "512M",
    cpus: "1.0",
    loopback: true,
    readOnly: true,
    logMax: "10m",
    appEnv: "production",
    replicas: 2,
    pull: true,
    tagNote: ["Deploy an immutable version tag or digest, never latest.", "deploy tag កំណែដែលមិនផ្លាស់ប្តូរ ឬ digest កុំ latest។"],
  },
  development: {
    restart: "no",
    memory: "",
    cpus: "",
    loopback: false,
    readOnly: false,
    logMax: "5m",
    appEnv: "development",
    replicas: 1,
    pull: false,
    tagNote: ["A moving tag is acceptable on a developer machine.", "tag ដែលផ្លាស់ទីអាចទទួលយកបានលើម៉ាស៊ីនអ្នកអភិវឌ្ឍ។"],
  },
  uat: {
    restart: "unless-stopped",
    memory: "512M",
    cpus: "1.0",
    loopback: false,
    readOnly: false,
    logMax: "10m",
    appEnv: "uat",
    replicas: 1,
    pull: true,
    tagNote: ["Test the exact tag that production will receive.", "សាកល្បង tag ពិតប្រាកដដែល production នឹងទទួល។"],
  },
  testing: {
    restart: "no",
    memory: "1G",
    cpus: "1.0",
    loopback: true,
    readOnly: false,
    logMax: "5m",
    appEnv: "test",
    replicas: 1,
    pull: true,
    tagNote: ["Use a throwaway project name so test runs do not collide.", "ប្រើឈ្មោះគម្រោងបណ្តោះអាសន្ន ដើម្បីការដំណើរការសាកល្បងមិនប៉ះទង្គិច។"],
  },
};
export { envName };
