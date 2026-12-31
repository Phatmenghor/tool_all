/* Docker Tools: container generators and calculators (configuration, names, limits, ulimits, scripts, graceful shutdown, backup, restore, migration). (part 1 of 2) */
import { type Shell } from "../core/docker-common";
import { fail } from "../core/errors";
import { mk, type DockerTool } from "../core/kit";

export const SHELL = ["bash", "powershell", "cmd"] as const;
export const NAME = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
export const RES = ["resource-constraints", "cli-reference"];
export const nl = (s: Shell): string => (s === "cmd" ? "\r\n" : "\n");
export const nm = (v: string, what = "name"): string => {
  const x = v.trim();
  if (!NAME.test(x)) fail("badInput", { message: `${what}: letters, digits, _ . - only (must start with a letter or digit)` });
  return x;
};
export const lines = (t: string): string[] =>
  t
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("#"));
export const CONTAINER_SAMPLE = JSON.stringify(
  [
    {
      Id: "e".repeat(64),
      Name: "/web",
      Created: "2025-01-02T03:04:05Z",
      Platform: "linux",
      Config: {
        Image: "nginx:1.27-alpine",
        User: "",
        Env: ["PATH=/usr/bin", "DB_PASSWORD=hunter2", "MODE=prod"],
        Cmd: ["nginx", "-g", "daemon off;"],
        Labels: {
          "com.docker.compose.project": "shop",
          "com.docker.compose.service": "web",
          "com.docker.compose.depends_on": "db:service_healthy:false",
        },
        ExposedPorts: { "80/tcp": {} },
        StopSignal: "SIGQUIT",
      },
      HostConfig: {
        Privileged: false,
        NetworkMode: "shop_default",
        RestartPolicy: { Name: "unless-stopped", MaximumRetryCount: 0 },
        Memory: 0,
        NanoCpus: 0,
        PortBindings: { "80/tcp": [{ HostIp: "", HostPort: "8080" }] },
        Binds: ["/var/run/docker.sock:/var/run/docker.sock"],
        ReadonlyRootfs: false,
        CapAdd: null,
        CapDrop: null,
      },
      State: {
        Status: "running",
        Running: true,
        OOMKilled: false,
        ExitCode: 0,
        StartedAt: "2025-01-02T03:04:06Z",
        Health: {
          Status: "unhealthy",
          FailingStreak: 4,
          Log: [{ ExitCode: 1, Output: "curl: (7) Failed to connect to localhost port 80", End: "2025-01-02T03:05:00Z" }],
        },
      },
      RestartCount: 3,
      Mounts: [
        { Type: "bind", Source: "/var/run/docker.sock", Destination: "/var/run/docker.sock", RW: true },
        { Type: "volume", Name: "web-data", Source: "/var/lib/docker/volumes/web-data/_data", Destination: "/data", RW: true },
      ],
      NetworkSettings: {
        Ports: { "80/tcp": [{ HostIp: "0.0.0.0", HostPort: "8080" }] },
        Networks: {
          shop_default: {
            IPAddress: "172.18.0.3",
            Gateway: "172.18.0.1",
            MacAddress: "02:42:ac:12:00:03",
            Aliases: ["web"],
            IPPrefixLen: 16,
          },
        },
      },
    },
  ],
  null,
  1,
);
export const mkc = (slug: string, d: Parameters<typeof mk>[0]): [string, DockerTool] => [slug, mk(d)];
