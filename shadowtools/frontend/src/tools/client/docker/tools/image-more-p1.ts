/* Docker Tools: image comparison, platforms, multi-architecture builds, Dockerfile based image analysis and the pull, push, backup, restore and cleanup command builders. (part 1 of 3) */
import { fail } from "../core/errors";
import { clip, parseImageRef, requireText, type Shell } from "../core/docker-common";
import { limit } from "../core/kit";

export const REFS = ["oci-image-spec", "docker-hub"];
export const SHELL = ["bash", "powershell", "cmd"] as const;
export const lines = (t: string): string[] =>
  t
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("#"));
export const GEN = limit(
  "The commands are generated and never run here; names and files are not checked against your Docker host or registry.",
  "ពាក្យបញ្ជាត្រូវបានបង្កើត ហើយមិនដំណើរការទីនេះទេ៖ ឈ្មោះ និងឯកសារមិនត្រូវបានពិនិត្យនឹងម៉ាស៊ីន Docker ឬ registry របស់អ្នកទេ។",
  ["generated"],
);
export const PLATFORMS = new Set([
  "linux/amd64",
  "linux/arm64",
  "linux/arm/v7",
  "linux/arm/v6",
  "linux/386",
  "linux/ppc64le",
  "linux/s390x",
  "linux/riscv64",
  "linux/mips64le",
  "linux/loong64",
  "windows/amd64",
  "windows/arm64",
  "darwin/amd64",
  "darwin/arm64",
]);
export const ALIAS: Record<string, string> = {
  x86_64: "amd64",
  x64: "amd64",
  "x86-64": "amd64",
  aarch64: "arm64",
  armv8: "arm64",
  armv7l: "arm/v7",
  armhf: "arm/v7",
  armv6l: "arm/v6",
  i386: "386",
  i686: "386",
  x86: "386",
  ppc64el: "ppc64le",
  mac: "darwin",
  macos: "darwin",
};
export function normalizePlatform(p: string): { value: string; changed: boolean } {
  const [os0, ...rest] = p.toLowerCase().split("/");
  const os = ALIAS[os0] ?? os0;
  const arch = rest.length === 0 ? "" : rest.join("/");
  const a = ALIAS[arch] ?? arch;
  const v = a === "" ? os : `${os}/${a}`;
  return { value: v, changed: v !== p };
}
export const need = (shell: Shell, what: string): string[] => (shell === "cmd" ? [`REM ${what}`] : [`# ${what}`]);
export const nl = (shell: Shell): string => (shell === "cmd" ? "\r\n" : "\n");
export const imageLines = (t: string, name = "image"): string[] => {
  const l = lines(requireText(t, name));
  for (const x of l) {
    const r = parseImageRef(x);
    if (r.issues.length) fail("badInput", { message: `${clip(x, 50)}: ${r.issues[0]}` });
  }
  return l;
};
export const INSPECT_A = JSON.stringify([
  {
    Id: "sha256:" + "a".repeat(64),
    RepoTags: ["app:1.0"],
    Os: "linux",
    Architecture: "amd64",
    Config: { User: "app", Env: ["MODE=prod", "API_TOKEN=one"], Cmd: ["node", "server.js"], ExposedPorts: { "3000/tcp": {} } },
    RootFS: { Layers: ["sha256:" + "1".repeat(64), "sha256:" + "2".repeat(64), "sha256:" + "3".repeat(64)] },
  },
]);
export const INSPECT_B = JSON.stringify([
  {
    Id: "sha256:" + "b".repeat(64),
    RepoTags: ["app:1.1"],
    Os: "linux",
    Architecture: "arm64",
    Config: {
      User: "",
      Env: ["MODE=dev", "API_TOKEN=two", "DEBUG=1"],
      Cmd: ["node", "server.js", "--debug"],
      ExposedPorts: { "3000/tcp": {}, "9229/tcp": {} },
    },
    RootFS: { Layers: ["sha256:" + "1".repeat(64), "sha256:" + "2".repeat(64), "sha256:" + "4".repeat(64)] },
  },
]);
export const DF =
  'FROM node:22-bookworm-slim AS build\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci\nCOPY . .\nRUN npm run build\n\nFROM gcr.io/distroless/nodejs22-debian12\nCOPY --from=build /app/dist /app\nCMD ["/app/server.js"]\n';
export const DF2 =
  'FROM ubuntu:latest\nRUN apt-get update && apt-get install -y curl git python3-pip=22.0.2 && pip install flask requests==2.31.0\nADD https://example.com/tool.tar.gz /opt/\nCOPY . /app\nCMD ["python3", "/app/main.py"]\n';

export const HIST =
  'IMAGE          CREATED        CREATED BY                                      SIZE      COMMENT\nabc123def456   2 weeks ago    CMD ["/app/server.js"]                          0B        buildkit.dockerfile.v0\n<missing>      2 weeks ago    COPY /app/dist /app # buildkit                  4.2MB     buildkit.dockerfile.v0\n<missing>      3 weeks ago    /bin/sh -c #(nop)  ADD file:abc in /            77.8MB    \n';
