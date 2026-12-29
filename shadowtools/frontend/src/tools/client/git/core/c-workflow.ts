/* Branching models as data: branches, rules, day-to-day commands, protection hints and diagrams. Text only. */
import type { Opts } from "../../shared/opts";
import { O, bo, invalid, refName, se, tx, type GitOption } from "./c-kit";

export const MODEL_IDS = [
  "gitflow",
  "github-flow",
  "gitlab-flow",
  "trunk-based",
  "feature-branch",
  "forking",
  "release-branch",
  "environment-based",
  "dev-uat-prod",
] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export interface WfOpts {
  main: string;
  develop: string;
  remote: string;
  merge: "merge" | "squash" | "rebase";
  protect: boolean;
  diagram: boolean;
}

export const wfOptions = (develop = true): GitOption[] => [
  O.main(),
  ...(develop
    ? [tx("develop", "develop", "Name of the integration branch (develop, dev, next).", "ឈ្មោះ branch សម្រាប់បញ្ចូលគ្នា (develop, dev, next)។")]
    : []),
  O.remote(),
  se(
    "merge",
    ["merge", "squash", "rebase"],
    "squash",
    "How a finished branch is merged: merge commit, squash or rebase.",
    "របៀបបញ្ចូល branch ដែលបានបញ្ចប់៖ merge commit, squash ឬ rebase។",
  ),
  bo("protect", true, "Add the branch protection suggestions.", "បន្ថែមសំណើការពារ branch។"),
  bo("diagram", true, "Add a Mermaid diagram of the model.", "បន្ថែមដ្យាក្រាម Mermaid នៃម៉ូដែល។"),
];

export function readWf(o: Opts): WfOpts {
  const main = refName(o.str("main", "main") ?? "main", "main");
  const develop = refName(o.str("develop", "develop") ?? "develop", "develop");
  if (main === develop) invalid("main and develop must be different branches");
  return {
    main,
    develop,
    remote: refName(o.str("remote", "origin") ?? "origin", "remote"),
    merge: o.choice("merge", ["merge", "squash", "rebase"] as const, "squash"),
    protect: o.bool("protect", true),
    diagram: o.bool("diagram", true),
  };
}

interface Model {
  title: string;
  summary: string | ((w: WfOpts) => string);
  branches: (w: WfOpts) => string[];
  rules: (w: WfOpts) => string[];
  steps: (w: WfOpts) => string[];
  protect: (w: WfOpts) => string[];
  use: string;
  avoid: string;
  graph: (w: WfOpts) => string;
  traits: { cadence: string; complexity: string; releases: string; hotfix: string; ci: string };
}

const mergeCmd = (w: WfOpts, branch: string, into: string): string[] => {
  const ghStyle = w.merge === "merge" ? "--merge" : w.merge === "squash" ? "--squash" : "--rebase";
  return [
    `# open a pull request from ${branch} into ${into}, then merge it on the host (${ghStyle} style)`,
    `gh pr create --base ${into} --head ${branch} --fill`,
    `gh pr merge ${ghStyle} --delete-branch`,
  ];
};
const start = (w: WfOpts, from: string, name: string): string[] => [`git fetch ${w.remote}`, `git switch -c ${name} ${w.remote}/${from}`];

const MODELS: Record<ModelId, Model> = {
  gitflow: {
    title: "Git Flow",
    summary: "Two long-lived branches (main for releases, develop for integration) with feature, release and hotfix branches around them.",
    branches: (w) => [
      `${w.main}: production releases only, every commit is a tagged release`,
      `${w.develop}: integration branch for the next release`,
      `feature/<name>: from ${w.develop}, merged back into ${w.develop}`,
      `release/<version>: from ${w.develop}, stabilization, merged into ${w.main} and ${w.develop}`,
      `hotfix/<version>: from ${w.main}, merged into ${w.main} and ${w.develop}`,
    ],
    rules: (w) => [
      `Never commit directly to ${w.main} or ${w.develop}.`,
      `Release and hotfix branches are merged into both ${w.main} and ${w.develop} with --no-ff, then tagged on ${w.main}.`,
      "Only bug fixes and release notes go into a release branch.",
    ],
    steps: (w) => [
      ...start(w, w.develop, "feature/login-form"),
      "git add -p && git commit",
      ...mergeCmd(w, "feature/login-form", w.develop),
      "",
      "# cut a release",
      ...start(w, w.develop, "release/1.4.0"),
      `git switch ${w.main} && git merge --no-ff release/1.4.0 && git tag -a v1.4.0 -m "Release 1.4.0"`,
      `git switch ${w.develop} && git merge --no-ff release/1.4.0`,
    ],
    protect: (w) => [
      `${w.main} and ${w.develop}: require pull request, 1 or 2 approvals, passing checks, no force push, no deletion.`,
      "Tags v*: restrict creation to maintainers.",
    ],
    use: "Versioned products with scheduled releases and several supported versions (libraries, desktop and mobile apps).",
    avoid: "Continuous deployment of a web service: develop and release branches add delay and merge work.",
    graph: (w) =>
      `gitGraph\n   commit id: "init"\n   branch ${w.develop}\n   checkout ${w.develop}\n   commit\n   branch feature/login\n   checkout feature/login\n   commit\n   commit\n   checkout ${w.develop}\n   merge feature/login\n   branch release/1.0\n   checkout release/1.0\n   commit id: "fix"\n   checkout ${w.main}\n   merge release/1.0 tag: "v1.0"\n   checkout ${w.develop}\n   merge release/1.0`,
    traits: {
      cadence: "scheduled releases",
      complexity: "high",
      releases: "release branches",
      hotfix: "hotfix branch from main",
      ci: "needs CI on main, develop and release/*",
    },
  },
  "github-flow": {
    title: "GitHub Flow",
    summary: "One long-lived branch. Every change is a short-lived branch, a pull request, a review, a merge and a deploy.",
    branches: (w) => [`${w.main}: always deployable`, "<topic>: short-lived branch from main, one change each, deleted after merge"],
    rules: (w) => [
      `${w.main} is always deployable.`,
      "Branch names describe the work (fix/login-timeout).",
      "Open a pull request early, merge only after review and green checks.",
      "Deploy right after the merge, or deploy the branch before merging.",
    ],
    steps: (w) => [
      ...start(w, w.main, "fix/login-timeout"),
      "git add -p && git commit",
      `git push -u ${w.remote} fix/login-timeout`,
      ...mergeCmd(w, "fix/login-timeout", w.main),
      `git switch ${w.main} && git pull --ff-only`,
    ],
    protect: (w) => [`${w.main}: require pull request, required status checks, linear history if you squash or rebase, no force push.`],
    use: "Web services and teams that deploy several times a day.",
    avoid: "Products that must ship several versions in parallel.",
    graph: (w) =>
      `gitGraph\n   commit id: "init"\n   branch fix/login\n   checkout fix/login\n   commit\n   commit\n   checkout ${w.main}\n   merge fix/login\n   commit id: "deploy"`,
    traits: {
      cadence: "continuous",
      complexity: "low",
      releases: "deploy from main",
      hotfix: "same as any change",
      ci: "CI on pull requests and main",
    },
  },
  "gitlab-flow": {
    title: "GitLab Flow (environment branches)",
    summary:
      "Feature branches go into main, and main is promoted through environment branches (pre-production, production) by merge requests.",
    branches: (w) => [
      `${w.main}: integration, deployed to staging`,
      "pre-production: promoted from main, deployed to a pre-production environment",
      "production: promoted from pre-production, deployed to production",
      "feature/<name>: short-lived, merged into main by merge request",
    ],
    rules: (w) => [
      `Merge only downstream: ${w.main} to pre-production to production, never the other way.`,
      "Fixes always land in main first, then are promoted (or cherry-picked to a release branch).",
      "Use merge requests for every promotion so approvals and pipelines run.",
    ],
    steps: (w) => [
      ...start(w, w.main, "feature/search"),
      "git add -p && git commit",
      `git push -o merge_request.create -o merge_request.target=${w.main} -u ${w.remote} feature/search`,
      "",
      "# promote",
      `git switch pre-production && git merge --ff-only ${w.main}`,
      "git switch production && git merge --ff-only pre-production",
    ],
    protect: (w) => [
      `${w.main}, pre-production, production: protected, allowed to merge: maintainers only, push: no one (merge requests only).`,
    ],
    use: "Teams that cannot deploy on every merge and need staged environments.",
    avoid: "Teams with a single environment: the extra branches add no value.",
    graph: (w) =>
      `gitGraph\n   commit id: "init"\n   branch feature/search\n   commit\n   checkout ${w.main}\n   merge feature/search\n   branch pre-production\n   checkout pre-production\n   commit id: "promote"\n   branch production\n   checkout production\n   commit id: "release"`,
    traits: {
      cadence: "staged promotion",
      complexity: "medium",
      releases: "environment branches",
      hotfix: "fix in main, promote",
      ci: "pipeline per environment branch",
    },
  },
  "trunk-based": {
    title: "Trunk-based development",
    summary: "Everyone integrates into one trunk at least daily. Branches live for hours, unfinished work hides behind feature flags.",
    branches: (w) => [
      `${w.main}: the trunk, always releasable`,
      "<short>: optional branches that live less than two days",
      "release/<version>: optional, cut from the trunk only when a release needs stabilizing",
    ],
    rules: (w) => [
      `Integrate into ${w.main} at least once a day.`,
      "Keep changes small; hide unfinished work behind feature flags.",
      "A broken trunk is fixed or reverted first, before any other work.",
      "Pre-merge CI must be fast (minutes).",
    ],
    steps: (w) => [
      `git switch ${w.main} && git pull --ff-only`,
      "git switch -c small-change",
      "git add -p && git commit",
      `git fetch ${w.remote} && git rebase ${w.remote}/${w.main}`,
      `git push -u ${w.remote} small-change`,
      ...mergeCmd(w, "small-change", w.main),
    ],
    protect: (w) => [`${w.main}: required checks, require pull request (or use merge queue), no force push.`],
    use: "Teams with strong automated tests and continuous delivery.",
    avoid: "Teams without fast CI or feature flags: the trunk will break often.",
    graph: (w) =>
      `gitGraph\n   commit\n   commit\n   branch small-change\n   commit\n   checkout ${w.main}\n   merge small-change\n   commit\n   commit tag: "v1.2.0"`,
    traits: {
      cadence: "continuous",
      complexity: "low",
      releases: "tags or short release branches",
      hotfix: "fix forward on trunk",
      ci: "fast pre-merge CI is essential",
    },
  },
  "feature-branch": {
    title: "Feature branch workflow",
    summary: (w) => `Each feature or fix has its own branch from ${w.main} and returns to ${w.main} through a pull request.`,
    branches: (w) => [`${w.main}: stable code`, `feature/<name>: one per feature, from ${w.main}, deleted after merge`],
    rules: (w) => [
      `Branch from an up-to-date ${w.main}.`,
      `Rebase or merge ${w.main} into the branch before the pull request when it has moved.`,
      "One feature, one branch, one pull request.",
    ],
    steps: (w) => [
      ...start(w, w.main, "feature/export-csv"),
      "git add -p && git commit",
      `git push -u ${w.remote} feature/export-csv`,
      ...mergeCmd(w, "feature/export-csv", w.main),
    ],
    protect: (w) => [`${w.main}: pull request required, 1 approval, passing checks.`],
    use: "Small and medium teams that want reviews without a heavy process.",
    avoid: "Very long-running features: split them or use feature flags.",
    graph: (w) =>
      `gitGraph\n   commit\n   branch feature/export\n   commit\n   commit\n   checkout ${w.main}\n   commit\n   merge feature/export`,
    traits: { cadence: "per feature", complexity: "low", releases: "tag main", hotfix: "branch from main", ci: "CI on pull requests" },
  },
  forking: {
    title: "Forking workflow",
    summary:
      "Contributors work in their own server-side fork and send pull requests to the upstream repository. Maintainers never give write access.",
    branches: (w) => [
      `upstream/${w.main}: the official branch (read-only for contributors)`,
      `${w.remote}/<topic>: branches in the contributor fork`,
    ],
    rules: (w) => [
      "Add the official repository as the `upstream` remote.",
      `Keep the fork ${w.main} in sync with upstream using fast-forward only.`,
      `Open pull requests from a topic branch, never from the fork ${w.main}.`,
    ],
    steps: (w) => [
      "gh repo fork OWNER/REPO --clone",
      "cd REPO && git remote add upstream https://github.com/OWNER/REPO.git",
      `git fetch upstream && git switch ${w.main} && git merge --ff-only upstream/${w.main}`,
      `git push ${w.remote} ${w.main}`,
      ...start({ ...w, remote: "upstream" }, w.main, "fix/typo"),
      "git add -p && git commit",
      `git push -u ${w.remote} fix/typo`,
      "gh pr create --repo OWNER/REPO --fill",
    ],
    protect: (w) => [
      `Upstream ${w.main}: only maintainers merge; require review from CODEOWNERS and passing checks.`,
      "Fork workflows run with read-only tokens: do not use pull_request_target with untrusted checkout.",
    ],
    use: "Open source projects and any project with many outside contributors.",
    avoid: "Small closed teams: shared branches are simpler.",
    graph: (w) =>
      `gitGraph\n   commit id: "upstream"\n   branch fork-fix\n   commit\n   commit\n   checkout ${w.main}\n   merge fork-fix id: "PR merged"`,
    traits: {
      cadence: "per contribution",
      complexity: "medium",
      releases: "maintainers tag upstream",
      hotfix: "maintainer branch",
      ci: "CI on fork pull requests (limited secrets)",
    },
  },
  "release-branch": {
    title: "Release branch workflow",
    summary: "Development happens on main. Each release gets a long-lived release/x.y branch that receives only cherry-picked fixes.",
    branches: (w) => [
      `${w.main}: next release`,
      "release/<major.minor>: one per supported release, tags v<major.minor.patch> are cut here",
    ],
    rules: (w) => [
      `Fix in ${w.main} first, then cherry-pick to each supported release branch with git cherry-pick -x.`,
      "Release branches never merge back into main.",
      "Retire a release branch when the version is out of support.",
    ],
    steps: (w) => [
      `git switch -c release/1.4 ${w.remote}/${w.main}`,
      `git push -u ${w.remote} release/1.4`,
      'git tag -a v1.4.0 -m "Release 1.4.0"',
      "",
      "# backport a fix",
      "git switch release/1.4",
      "git switch -c backport/fix-123",
      "git cherry-pick -x <sha-from-main>",
      ...mergeCmd(w, "backport/fix-123", "release/1.4"),
    ],
    protect: (w) => [
      "release/*: protected like main, no force push, only maintainers may push or merge.",
      `${w.main}: pull request required.`,
    ],
    use: "Products with several supported versions (frameworks, server software).",
    avoid: "Single-version web services.",
    graph: (w) =>
      `gitGraph\n   commit\n   commit\n   branch release/1.0\n   checkout ${w.main}\n   commit\n   commit\n   checkout release/1.0\n   cherry-pick id: "2"\n   commit tag: "v1.0.1"`,
    traits: {
      cadence: "versioned",
      complexity: "medium",
      releases: "long-lived release/x.y",
      hotfix: "cherry-pick -x",
      ci: "CI per release branch",
    },
  },
  "environment-based": {
    title: "Environment-based branches",
    summary: "One branch per environment (dev, staging, production). A merge into an environment branch deploys to it.",
    branches: () => [
      "dev: deployed to the development environment",
      "staging: deployed to staging",
      "production: deployed to production",
      "feature/<name>: short-lived, merged into dev",
    ],
    rules: () => [
      "Promote in one direction: dev, then staging, then production.",
      "Never fix on an environment branch directly; fix upstream and promote.",
      "Every environment branch maps to exactly one deployment target.",
    ],
    steps: (w) => [
      ...start({ ...w }, "dev", "feature/billing"),
      "git add -p && git commit",
      ...mergeCmd(w, "feature/billing", "dev"),
      "",
      "# promote",
      "git switch staging && git merge --ff-only dev",
      "git switch production && git merge --ff-only staging",
    ],
    protect: () => [
      "production: merge by approval of the release manager only, deployment protected by an environment approval.",
      "staging: required checks.",
    ],
    use: "Teams that map branches to environments and want auditable promotions.",
    avoid: "Drift between environment branches causes surprises; prefer one build promoted through environments when you can.",
    graph: () =>
      `gitGraph\n   commit id: "init"\n   branch dev\n   checkout dev\n   commit\n   branch staging\n   checkout staging\n   commit id: "promote"\n   branch production\n   checkout production\n   commit id: "release"`,
    traits: {
      cadence: "per promotion",
      complexity: "medium",
      releases: "promotion merges",
      hotfix: "fix in dev, fast promote",
      ci: "one pipeline per environment branch",
    },
  },
  "dev-uat-prod": {
    title: "Development, UAT and production",
    summary: (w) =>
      `Three long-lived stages: ${w.develop} for integration, uat for acceptance testing by the business, and ${w.main} for production, each gated by approval.`,
    branches: (w) => [
      `${w.develop}: integration and developer testing`,
      `uat: user acceptance testing, promoted from ${w.develop}`,
      `${w.main}: production`,
      `feature/<name> and bugfix/<name>: from ${w.develop}`,
    ],
    rules: (w) => [
      `Promotion order: ${w.develop}, then uat, then ${w.main}. Each promotion is a pull request with a named approver.`,
      "UAT sign-off is recorded in the pull request.",
      `Hotfixes are branched from ${w.main}, merged to ${w.main}, then back-merged to uat and ${w.develop}.`,
    ],
    steps: (w) => [
      ...start(w, w.develop, "feature/invoice-export"),
      "git add -p && git commit",
      ...mergeCmd(w, "feature/invoice-export", w.develop),
      "",
      "# promote to UAT, then production",
      `git switch uat && git merge --no-ff ${w.develop}`,
      `git switch ${w.main} && git merge --no-ff uat && git tag -a v2.3.0 -m "Release 2.3.0"`,
    ],
    protect: (w) => [`uat and ${w.main}: required approvals from QA and the product owner, required checks, no force push.`],
    use: "Enterprise teams where a business user must accept each release.",
    avoid: "Small teams that deploy continuously.",
    graph: (w) =>
      `gitGraph\n   commit id: "init"\n   branch ${w.develop}\n   checkout ${w.develop}\n   commit\n   branch uat\n   checkout uat\n   commit id: "UAT"\n   checkout ${w.main}\n   merge uat tag: "v1"`,
    traits: {
      cadence: "approval gated",
      complexity: "high",
      releases: "promotion with sign-off",
      hotfix: "from main, back-merge",
      ci: "pipeline per stage",
    },
  },
};

export const modelTitle = (id: ModelId): string => MODELS[id].title;
export const modelTraits = (id: ModelId): Model["traits"] => MODELS[id].traits;
export const modelGraph = (id: ModelId, w: WfOpts): string => MODELS[id].graph(w);
export const modelBranches = (id: ModelId, w: WfOpts): string[] => MODELS[id].branches(w);

export function renderModel(id: ModelId, w: WfOpts): string {
  const m = MODELS[id];
  const parts = [
    `${m.title}`,
    "=".repeat(Math.min(72, m.title.length)),
    typeof m.summary === "function" ? m.summary(w) : m.summary,
    "",
    "Branches",
    ...m.branches(w).map((b) => `- ${b}`),
    "",
    "Rules",
    ...m.rules(w).map((r) => `- ${r}`),
    "",
    "Daily commands (review, then run in your own terminal)",
    ...m.steps(w).map((l) => (l ? `    ${l}` : "")),
  ];
  if (w.protect) parts.push("", "Branch protection", ...m.protect(w).map((r) => `- ${r}`));
  parts.push("", `Use it when: ${m.use}`, `Avoid it when: ${m.avoid}`);
  if (w.diagram) parts.push("", "Diagram (Mermaid, paste into any Mermaid renderer)", "```mermaid", m.graph(w), "```");
  return parts.join("\n");
}

/** Recommends a model from team and release answers. */
export function recommend(a: { team: string; cadence: string; versions: boolean; approvals: boolean; envs: boolean; outside: boolean }): {
  id: ModelId;
  why: string[];
  alt: ModelId[];
} {
  const score = new Map<ModelId, number>(MODEL_IDS.map((m) => [m, 0]));
  const add = (m: ModelId, n: number) => score.set(m, (score.get(m) ?? 0) + n);
  const why: string[] = [];
  if (a.outside) {
    add("forking", 6);
    why.push("outside contributors without write access fit the forking workflow");
  }
  if (a.cadence === "continuous") {
    add("trunk-based", 3);
    add("github-flow", 4);
    why.push("continuous delivery favors short branches and a deployable main");
  }
  if (a.cadence === "versioned" || a.versions) {
    add("release-branch", 4);
    add("gitflow", 3);
    why.push("several supported versions need release branches");
  }
  if (a.cadence === "scheduled") {
    add("gitflow", 2);
    add("gitlab-flow", 2);
    add("feature-branch", 1);
  }
  if (a.envs) {
    add("gitlab-flow", 3);
    add("environment-based", 2);
    why.push("staged environments fit promotion branches");
  }
  if (a.approvals) {
    add("dev-uat-prod", 4);
    why.push("a formal sign-off per release fits gated stages");
  }
  if (a.team === "solo" || a.team === "small") {
    add("feature-branch", 2);
    add("github-flow", 2);
    why.push("a small team does best with few long-lived branches");
  }
  if (a.team === "large") {
    add("trunk-based", 1);
    add("gitlab-flow", 1);
  }
  const ranked = [...score].sort((x, y) => y[1] - x[1] || MODEL_IDS.indexOf(x[0]) - MODEL_IDS.indexOf(y[0]));
  return {
    id: ranked[0][0],
    why: why.length ? why : ["no strong constraint given: the simplest model that works is recommended"],
    alt: ranked.slice(1, 3).map((r) => r[0]),
  };
}
