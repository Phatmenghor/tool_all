/* CI and automation configurations with local structural and reference checks. */
import type { Opts } from "../../../shared/opts";
import {
  platformMessage,
  area,
  fail,
  field,
  finding,
  generator,
  list,
  map,
  mapping,
  str,
  unknownKeys,
  validation,
  type Finding,
  type Mapping,
} from "./shared";

const jobField = field("job", "test");
const taskField = field("task", "node", ["node", "python"]);
const imageField = field("image", "");
const repoField = field("repository", "https://github.com/example/platform.git");
// Commit IDs from the checkout 7.0.1, setup-node 7.2.0 and setup-python 7.1.0 releases.
const githubActions = {
  checkout: "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
  node: "actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce",
  python: "actions/setup-python@6d4fd22b20465ccc0f7354476588e8df7c9ca0e0",
};

function identifier(value: string, name: string): string {
  if (!/^[A-Za-z][A-Za-z0-9_-]{0,62}$/.test(value)) return fail(platformMessage("identifier", { field: name }));
  return value;
}

const githubKeys = ["name", "run-name", "on", "permissions", "env", "defaults", "concurrency", "jobs"];
const githubJobKeys = [
  "name",
  "permissions",
  "needs",
  "if",
  "runs-on",
  "environment",
  "concurrency",
  "outputs",
  "env",
  "defaults",
  "steps",
  "timeout-minutes",
  "strategy",
  "continue-on-error",
  "container",
  "services",
  "uses",
  "with",
  "secrets",
];
const githubStepKeys = [
  "id",
  "if",
  "name",
  "uses",
  "run",
  "working-directory",
  "shell",
  "with",
  "env",
  "continue-on-error",
  "timeout-minutes",
];
const gitlabKeys = [
  "default",
  "include",
  "stages",
  "variables",
  "workflow",
  "image",
  "services",
  "before_script",
  "after_script",
  "cache",
  "spec",
];

function dependencies(jobs: Mapping, references: Map<string, string[]>): Finding[] {
  const results: Finding[] = [];
  const examined = new Set<string>();
  const active = new Set<string>();
  for (const [key, edges] of references)
    for (const edge of edges) {
      if (!Object.hasOwn(jobs, edge))
        results.push(finding("/jobs/" + key + "/needs", platformMessage("unknownJobDependency", { job: edge })));
    }
  // Iterative DFS keeps large hostile job graphs off the call stack.
  for (const key of references.keys()) {
    const frames = [{ key, index: 0 }];
    active.add(key);
    while (frames.length) {
      const current = frames[frames.length - 1];
      const next = (references.get(current.key) ?? [])[current.index++];
      if (next === undefined) {
        examined.add(current.key);
        active.delete(current.key);
        frames.pop();
      } else if (active.has(next)) {
        results.push(finding("/jobs/" + current.key + "/needs", platformMessage("cyclicJobDependency", { job: next })));
      } else if (!examined.has(next) && references.has(next)) {
        active.add(next);
        frames.push({ key: next, index: 0 });
      }
    }
  }
  return results;
}

function shellFindings(value: Mapping, path = ""): Finding[] {
  const results: Finding[] = [];
  const pending: [unknown, string][] = [[value, path]];
  while (pending.length) {
    const [current, at] = pending.pop()!;
    if (!mapping(current) && !Array.isArray(current)) continue;
    for (const [key, child] of Object.entries(current)) {
      const next = at + "/" + key;
      if (
        /password|access.token|api.key|client.secret/i.test(key) &&
        typeof child === "string" &&
        child.length >= 8 &&
        !/^\$(?:\{\{|\{|[A-Za-z_])/.test(child)
      )
        results.push(finding(next, platformMessage("possiblePlaintextCredentialUseThePlatform"), "warning"));
      if (typeof child === "string" && key === "run" && /\$\{\{[^}]*github\.event\./.test(child)) {
        results.push(finding(next, platformMessage("passEventDataViaEnvironmentVariables"), "warning"));
      }
      pending.push([child, next]);
    }
  }
  return results;
}

export function inspectGithub(value: unknown): Finding[] {
  if (!mapping(value)) return [finding("/", platformMessage("aWorkflowMustBeAMapping"))];
  const result = [...unknownKeys(value, githubKeys, ""), ...shellFindings(value)];
  if (!["string", "object"].includes(typeof value.on) || value.on === null || !Object.keys(Object(value.on)).length)
    result.push(finding("/on", platformMessage("defineAtLeastOneWorkflowEvent")));
  if (!mapping(value.jobs) || !Object.keys(value.jobs).length) return [...result, finding("/jobs", platformMessage("defineAtLeastOneJob"))];
  if (!Object.hasOwn(value, "permissions") || value.permissions === "write-all")
    result.push(finding("/permissions", platformMessage("declareTheLeastPrivilegesNeededBy"), "warning"));
  const references = new Map<string, string[]>();
  for (const [name, entry] of Object.entries(value.jobs)) {
    const at = "/jobs/" + name;
    if (!/^[A-Za-z_][\w-]*$/.test(name)) result.push(finding(at, platformMessage("invalidJobID")));
    if (!mapping(entry)) {
      result.push(finding(at, platformMessage("jobMustBeAMapping")));
      continue;
    }
    result.push(...unknownKeys(entry, githubJobKeys, at));
    if (!entry.uses && (!entry["runs-on"] || !list(entry.steps).length)) result.push(finding(at, platformMessage("aRunnerJobNeedsRunsOn")));
    if (entry.uses && (entry.steps || entry["runs-on"])) result.push(finding(at, platformMessage("reusableWorkflowJobsCannotAlsoDefine")));
    references.set(name, typeof entry.needs === "string" ? [entry.needs] : list(entry.needs).map(String));
    const matrix = map(entry.strategy).matrix;
    if (matrix !== undefined && !mapping(matrix) && (typeof matrix !== "string" || !matrix.startsWith("${{")))
      result.push(finding(at + "/strategy/matrix", platformMessage("matrixMustBeAMappingOr")));
    if (mapping(matrix))
      for (const [axis, members] of Object.entries(matrix)) {
        if (!Array.isArray(members)) result.push(finding(at + "/strategy/matrix/" + axis, platformMessage("matrixAxisMustBeAList")));
      }
    for (const [index, rawStep] of list(entry.steps).entries()) {
      const place = at + "/steps/" + index;
      const step = map(rawStep);
      result.push(...unknownKeys(step, githubStepKeys, place));
      if (Boolean(step.run) === Boolean(step.uses)) result.push(finding(place, platformMessage("useExactlyOneOfRunOr")));
      if (typeof step.uses === "string" && !step.uses.startsWith("./") && !step.uses.startsWith("docker://")) {
        if (!/@[a-fA-F0-9]{40}$/.test(step.uses))
          result.push(finding(place + "/uses", platformMessage("pinRemoteActionsToFullCommit"), "warning"));
        if (/^actions\/(?:checkout|setup-node|setup-python)@v[12]$/.test(step.uses))
          result.push(finding(place + "/uses", platformMessage("thisActionMajorVersionIsObsolete"), "warning"));
      }
    }
  }
  return [...result, ...dependencies(value.jobs, references)];
}

export function inspectGitlab(value: unknown): Finding[] {
  if (!mapping(value)) return [finding("/", platformMessage("ciConfigurationMustBeAMapping"))];
  const source = Object.fromEntries(Object.entries(value).filter(([key]) => !gitlabKeys.includes(key) && !key.startsWith(".")));
  const stages = value.stages === undefined ? ["build", "test", "deploy"] : list(value.stages).map(String);
  const results = shellFindings(value);
  const references = new Map<string, string[]>();
  if (!Object.keys(source).length && !value.include) results.push(finding("/", platformMessage("provideAVisibleJobOrInclude")));
  for (const [key, raw] of Object.entries(source)) {
    const path = "/" + key;
    if (!mapping(raw)) {
      results.push(finding(path, platformMessage("jobMustBeAMapping")));
      continue;
    }
    if (!raw.script && !raw.trigger && !raw.extends && !raw.run)
      results.push(finding(path, platformMessage("provideScriptRunTriggerOrExtends")));
    if (raw.stage && ![".pre", ".post", ...stages].includes(String(raw.stage)))
      results.push(finding(path + "/stage", platformMessage("stageWasNotDeclared")));
    references.set(
      key,
      list(raw.needs).flatMap((need) =>
        typeof need === "string" ? [need] : mapping(need) && !need.optional && !need.project && !need.pipeline ? [String(need.job)] : [],
      ),
    );
  }
  if (!value.include) results.push(...dependencies(source, references));
  return results;
}

function inspectAzure(value: unknown): Finding[] {
  if (!mapping(value)) return [finding("/", platformMessage("pipelineConfigurationMustBeAMapping"))];
  const found = unknownKeys(
    value,
    [
      "name",
      "appendCommitMessageToRunName",
      "trigger",
      "pr",
      "schedules",
      "parameters",
      "variables",
      "resources",
      "pool",
      "extends",
      "lockBehavior",
      "stages",
      "jobs",
      "steps",
    ],
    "",
  );
  const layouts = ["extends", "stages", "jobs", "steps"].filter((key) => Object.hasOwn(value, key));
  if (layouts.length !== 1) found.push(finding("/", platformMessage("selectExactlyOneRootLayout")));
  for (const key of layouts.filter((name) => name !== "extends")) {
    if (!list(value[key]).length) found.push(finding("/" + key, platformMessage("provideANonemptyList")));
    if (key !== "steps") {
      const jobs = Object.fromEntries(
        list(value[key]).flatMap((item) => {
          const row = map(item);
          const name = row.stage ?? row.job ?? row.deployment;
          return typeof name === "string" ? [[name, row]] : [];
        }),
      );
      found.push(
        ...dependencies(
          jobs,
          new Map(
            Object.entries(jobs).map(([key, item]) => {
              const depends = map(item).dependsOn;
              return [key, typeof depends === "string" ? [depends] : list(depends).map(String)];
            }),
          ),
        ),
      );
    }
  }
  return [...found, ...shellFindings(value)];
}

function inspectAnsible(value: unknown): Finding[] {
  if (!Array.isArray(value) || !value.length) return [finding("/", platformMessage("aPlaybookMustBeANonempty"))];
  return value.flatMap((entry, index) => {
    const path = "/" + index;
    if (!mapping(entry)) return [finding(path, platformMessage("eachPlayMustBeAMapping"))];
    if (typeof entry["ansible.builtin.import_playbook"] === "string" || typeof entry.import_playbook === "string") return [];
    if (!entry.hosts) return [finding(path + "/hosts", platformMessage("specifyHostsForThePlay"))];
    const results: Finding[] = [];
    for (const key of ["tasks", "pre_tasks", "post_tasks", "handlers"]) {
      if (entry[key] === undefined) continue;
      if (!Array.isArray(entry[key])) results.push(finding(path + "/" + key, platformMessage("expectedAListOfTasks")));
      else
        list(entry[key]).forEach((task, index) => {
          if (!mapping(task) || Object.keys(task).every((key) => ["name", "when", "vars", "tags", "register", "become"].includes(key)))
            results.push(finding(path + "/" + key + "/" + index, platformMessage("taskNeedsAnActionImportOr")));
        });
    }
    return [...results, ...shellFindings(entry, path)];
  });
}

function jobCommand(raw: string) {
  return raw === "python" ? "python -m unittest discover" : "npm ci && npm test";
}

function jobImage(options: Opts, circle = false): string {
  const python = options.choice("task", ["node", "python"] as const, "node") === "python";
  const fallback = circle ? (python ? "cimg/python:3.12" : "cimg/node:22.14") : python ? "python:3.12-alpine" : "node:22-alpine";
  return str(options, "image", fallback);
}

export const ciTools = {
  "github-actions-workflow-generator": generator([jobField, taskField, field("branch", "main")], (o) => {
    const python = o.choice("task", ["node", "python"] as const, "node") === "python";
    return {
      name: "CI",
      on: { push: { branches: [str(o, "branch", "main")] }, pull_request: {} },
      permissions: { contents: "read" },
      jobs: {
        [identifier(str(o, "job", "test"), "job")]: {
          "runs-on": "ubuntu-latest",
          steps: [
            { uses: githubActions.checkout, with: { "persist-credentials": false } },
            python
              ? { uses: githubActions.python, with: { "python-version": "3.12" } }
              : { uses: githubActions.node, with: { "node-version": "22", cache: "npm" } },
            { run: jobCommand(python ? "python" : "node") },
          ],
        },
      },
    };
  }),
  "github-actions-workflow-validator": validation(inspectGithub),
  "gitlab-ci-cd-generator": generator([jobField, imageField, taskField], (o) => ({
    stages: ["test"],
    [identifier(str(o, "job", "test"), "job")]: {
      image: jobImage(o),
      stage: "test",
      script: [jobCommand(str(o, "task", "node"))],
    },
  })),
  "gitlab-ci-cd-validator": validation(inspectGitlab),
  "azure-pipelines-generator": generator([jobField, taskField, field("branch", "main")], (o) => ({
    trigger: [str(o, "branch", "main")],
    jobs: [
      {
        job: identifier(str(o, "job", "test"), "job"),
        pool: { vmImage: "ubuntu-latest" },
        steps: [
          o.choice("task", ["node", "python"] as const, "node") === "python"
            ? { task: "UsePythonVersion@0", inputs: { versionSpec: "3.12" } }
            : { task: "UseNode@1", inputs: { version: "22.x" } },
          { script: jobCommand(str(o, "task", "node")) },
        ],
      },
    ],
  })),
  "azure-pipelines-validator": validation(inspectAzure),
  "bitbucket-pipelines-generator": generator([imageField, taskField], (o) => ({
    image: jobImage(o),
    pipelines: { default: [{ step: { name: "Run tests", script: [jobCommand(str(o, "task", "node"))] } }] },
  })),
  "circleci-config-generator": generator([jobField, imageField, taskField], (o) => {
    const job = identifier(str(o, "job", "test"), "job");
    return {
      version: 2.1,
      jobs: {
        [job]: {
          docker: [{ image: jobImage(o, true) }],
          steps: ["checkout", { run: jobCommand(str(o, "task", "node")) }],
        },
      },
      workflows: { ci: { jobs: [job] } },
    };
  }),
  "ansible-playbook-generator": generator(
    [field("hosts", "all"), field("message", "Inventory is reachable"), field("gatherFacts", false)],
    (o) => {
      const message = str(o, "message", "Inventory is reachable");
      const hosts = str(o, "hosts", "all");
      if (/[{}]/.test(message + hosts)) return fail(platformMessage("templateDelimitersAreExcludedFromThese"));
      return [
        {
          name: "Check inventory connectivity",
          hosts,
          gather_facts: o.bool("gatherFacts"),
          tasks: [
            { name: "Check connection", "ansible.builtin.ping": {} },
            { name: "Print message", "ansible.builtin.debug": { msg: message } },
          ],
        },
      ];
    },
  ),
  "ansible-playbook-validator": validation(inspectAnsible),
  "ansible-inventory-generator": generator(
    [field("group", "web"), area("hosts", "web01.example.com\nweb02.example.com"), field("remoteUser", "deploy")],
    (o) => {
      const group = identifier(str(o, "group", "web"), "group");
      const hosts = str(o, "hosts", "web01.example.com\nweb02.example.com")
        .split(/\r?\n/)
        .map((name) => name.trim())
        .filter(Boolean);
      if (hosts.some((name) => !/^[A-Za-z0-9][A-Za-z0-9.-]*$/.test(name))) return fail(platformMessage("enterOneLiteralHostNamePer"));
      const user = str(o, "remoteUser", "deploy");
      if (!/^[a-z_][a-z0-9_-]*$/.test(user)) return fail(platformMessage("enterALiteralUserName"));
      return { all: { children: { [group]: { hosts: Object.fromEntries(hosts.map((name) => [name, { ansible_user: user }])) } } } };
    },
  ),
  "argo-cd-application-generator": generator(
    [field("name", "example"), repoField, field("revision", "main"), field("repositoryPath", "manifests"), field("namespace", "default")],
    (o) => ({
      apiVersion: "argoproj.io/v1alpha1",
      kind: "Application",
      metadata: { name: str(o, "name", "example"), namespace: "argocd" },
      spec: {
        project: "default",
        source: {
          repoURL: str(o, "repository", "https://github.com/example/platform.git"),
          targetRevision: str(o, "revision", "main"),
          path: str(o, "repositoryPath", "manifests"),
        },
        destination: { server: "https://kubernetes.default.svc", namespace: str(o, "namespace", "default") },
      },
    }),
  ),
  "tekton-pipeline-generator": generator([field("name", "checks"), field("taskName", "run-tests"), field("taskRef", "run-tests")], (o) => ({
    apiVersion: "tekton.dev/v1",
    kind: "Pipeline",
    metadata: { name: str(o, "name", "checks") },
    spec: { tasks: [{ name: str(o, "taskName", "run-tests"), taskRef: { name: str(o, "taskRef", "run-tests") } }] },
  })),
  "prometheus-config-generator": generator([field("job", "app"), field("interval", "30s"), area("targets", "localhost:9090")], (o) => ({
    global: { scrape_interval: str(o, "interval", "30s") },
    scrape_configs: [
      {
        job_name: str(o, "job", "app"),
        static_configs: [
          {
            targets: str(o, "targets", "localhost:9090")
              .split(/\r?\n/)
              .map((target) => target.trim())
              .filter(Boolean),
          },
        ],
      },
    ],
  })),
  "alertmanager-config-generator": generator(
    [field("receiver", "webhook"), field("receiverUrl", "https://alerts.example.com/notify"), field("interval", "4h")],
    (o) => {
      const receiver = str(o, "receiver", "webhook");
      return {
        route: { receiver, group_by: ["alertname"], group_wait: "30s", group_interval: "5m", repeat_interval: str(o, "interval", "4h") },
        receivers: [
          { name: receiver, webhook_configs: [{ url: str(o, "receiverUrl", "https://alerts.example.com/notify"), send_resolved: true }] },
        ],
      };
    },
  ),
};
