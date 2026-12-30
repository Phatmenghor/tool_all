import { expect, it } from "vitest";
import { DOCKER_ENGINES } from "..";
import { TextOut } from "../../shared/report";

async function run(slug: string, options: Record<string, unknown>, text = "") {
  return DOCKER_ENGINES[slug]({ text, options });
}

// Expected argument vectors are from the Docker CLI command synopsis. These are string checks, never daemon calls.
const commands: [string, Record<string, unknown>, string][] = [
  ["run", { image: "alpine:3.22", name: "job-k1", detach: false }, "run --name job-k1 alpine:3.22"],
  ["create", { image: "busybox:1.37", name: "cold-k1" }, "create --name cold-k1 busybox:1.37"],
  ["build", { context: "./k1-build", tag: "acme/test:3" }, "build --tag acme/test:3 ./k1-build"],
  [
    "buildx",
    { context: "./k1-cross", tag: "acme/cross:2", platform: "linux/arm64", push: true },
    "buildx build --tag acme/cross:2 --platform linux/arm64 --push ./k1-cross",
  ],
  ["start", { containers: "web-k2 work-k2" }, "start web-k2 work-k2"],
  ["stop", { containers: "web-k3", time: "29" }, "stop --time 29 web-k3"],
  ["restart", { containers: "web-k4", time: "28" }, "restart --time 28 web-k4"],
  ["kill", { containers: "worker-k5", signal: "SIGTERM", confirm: true }, "kill --signal SIGTERM worker-k5"],
  ["pause", { containers: "worker-k6" }, "pause worker-k6"],
  ["unpause", { containers: "worker-k7" }, "unpause worker-k7"],
  ["exec", { container: "worker-k8", command: "printf k1", interactive: false, tty: false }, "exec worker-k8 printf k1"],
  ["attach", { container: "worker-k9", noStdin: true }, "attach --no-stdin worker-k9"],
  ["inspect", { containers: "object-k10", format: "{{.Id}}" }, "inspect --format '{{.Id}}' object-k10"],
  ["logs", { container: "worker-k11", tail: "23", follow: false }, "logs --tail 23 worker-k11"],
  ["stats", { containers: "worker-k12", noStream: true }, "stats --no-stream worker-k12"],
  ["top", { container: "worker-k13", command: "-ef" }, "top worker-k13 -ef"],
  ["ps", { all: true, filter: "name=k1", format: "" }, "ps --all --filter name=k1"],
  ["cp", { source: "worker-k15:/tmp/output", destination: "./k1-output" }, "cp worker-k15:/tmp/output ./k1-output"],
  ["diff", { container: "worker-k16" }, "diff worker-k16"],
  ["wait", { containers: "batch-k17" }, "wait batch-k17"],
  [
    "commit",
    { container: "worker-k18", repository: "worker:k18", message: "before-upgrade" },
    "commit --message before-upgrade worker-k18 worker:k18",
  ],
  ["rename", { container: "worker-k19", newName: "retired-k19" }, "rename worker-k19 retired-k19"],
  ["update", { containers: "worker-k20", memory: "512m" }, "update --memory 512m worker-k20"],
  ["export", { container: "worker-k21", output: "k21.tar" }, "export --output k21.tar worker-k21"],
  ["import", { archiveFile: "k22.tar", repository: "restore:k22" }, "import k22.tar restore:k22"],
  ["save", { images: "redis:7 postgres:17", output: "k23.tar" }, "save --output k23.tar redis:7 postgres:17"],
  ["load", { inputFile: "k24.tar", quiet: true }, "load --input k24.tar --quiet"],
  ["pull", { image: "registry.test/team/pull:k25", platform: "linux/arm64" }, "pull --platform linux/arm64 registry.test/team/pull:k25"],
  ["push", { image: "registry.test/team/push:k26" }, "push registry.test/team/push:k26"],
  ["tag", { sourceImage: "local:k27", targetImage: "registry.test/team/service:k27" }, "tag local:k27 registry.test/team/service:k27"],
  ["logout", { server: "registry.k28.test" }, "logout registry.k28.test"],
  ["history", { image: "worker:k29", noTrunc: true }, "history --no-trunc worker:k29"],
  ["system-df", { verbose: true }, "system df --verbose"],
  ["system-events", { filter: "event=start", since: "6m" }, "system events --since 6m --filter event=start"],
  ["system-info", { format: "{{.Driver}}" }, "system info --format '{{.Driver}}'"],
  ["context", { action: "use", contextName: "staging-k1" }, "context use staging-k1"],
];

it.each(commands)("docker-%s-command-generator", async (sub, options, command) => {
  const output = await run(`docker-${sub}-command-generator`, { shell: "bash", multiline: false, ...options });
  if (!(output instanceof TextOut)) throw new Error("Expected command text");
  expect(output.text.trimEnd().split("\n")).toContain(`docker ${command}`);
});

it("docker-command-formatter", async () => {
  const output = await run(
    "docker-command-formatter",
    { multiline: false, flagStyle: "long" },
    "docker run -d -e -t alpine:3.22 cmd -t -- -e",
  );
  if (!(output instanceof TextOut)) throw new Error("Expected command text");
  expect(output.text.trim()).toBe("docker run --detach --env -t alpine:3.22 cmd -t -- -e");
});

it("docker-command-parser", async () => {
  const output = await run("docker-command-parser", {}, "docker run -i alpine:3.22 cmd -- -t");
  expect(output).toMatchObject({
    flags: [{ flag: "--interactive", value: null, known: true }],
    arguments: ["alpine:3.22", "cmd", "--", "-t"],
  });
});

it("docker-command-validator", async () => {
  const output = await run("docker-command-validator", {}, "docker run --restart=always --rm busybox:1.37");
  expect(output).toMatchObject({
    valid: false,
    errors: 1,
    findings: expect.arrayContaining([expect.objectContaining({ rule: "restartWithRm", severity: "error" })]),
  });
});

it("docker-command-builder", async () => {
  const output = await run("docker-command-builder", { subcommand: "logs", flags: "--tail 17", arguments: "k1-indexer", multiline: false });
  expect(output).toMatchObject({ text: expect.stringMatching(/^docker logs --tail 17 k1-indexer\s*$/) });
});
