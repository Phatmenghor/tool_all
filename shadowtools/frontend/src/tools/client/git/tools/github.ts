/* GitHub Tools (agent C), part 1: repository settings, URL parser, gh and API commands, workflow analyzer, environments, secrets, matrix, cache, artifacts, deployment. */
import { isAlias, parseDocument, visit } from "yaml";
import { bo, inp, invalid, nu, out, pathArg, q, refName, se, sq, tool, tx, type GitTool } from "../core/c-kit";
import { ACT, csv, oneLine, owner, repoName, secretName, uses, yml } from "../core/c-gh";
import { hostName, maskUrl, parseGitUrl, toHttps, toSsh, toWeb } from "../core/git-url";
import { inspectGithub } from "../../yaml/tools/platform/ci";
import { githubMoreTools } from "./github-more";
import { githubActionTools } from "./github-actions";

const GH = ["github-docs", "github-actions"];
const REPO = (): ReturnType<typeof tx>[] => [
  tx("owner", "acme", "Owner (user or organization).", "ម្ចាស់ (អ្នកប្រើ ឬអង្គការ)។"),
  tx("repo", "shop", "Repository name.", "ឈ្មោះ repository។"),
];
const slug = (o: { str: (n: string, d: string) => string | null }) =>
  `${owner(o.str("owner", "acme") ?? "")}/${repoName(o.str("repo", "shop") ?? "")}`;

const repoConfig = tool({
  kh: "កម្មវិធីបង្កើតការកំណត់ GitHub Repository",
  kind: "cmd",
  subj: [
    "gh repo edit commands for the common repository settings (merge methods, features, topics)",
    "ពាក្យបញ្ជា gh repo edit សម្រាប់ការកំណត់ repository ទូទៅ (វិធី merge លក្ខណៈពិសេស topic)",
  ],
  options: [
    ...REPO(),
    tx("description", "Online shop backend", "Short description.", "ការពិពណ៌នាខ្លី។"),
    se("merge", ["squash", "rebase", "merge", "squash-rebase"], "squash", "Allowed merge methods.", "វិធី merge ដែលអនុញ្ញាត។"),
    bo("deleteBranch", true, "Delete head branches after merge.", "លុប head branch បន្ទាប់ពី merge។"),
    bo("wiki", false, "Enable the wiki.", "បើក wiki។"),
    bo("projects", false, "Enable projects.", "បើក projects។"),
    tx("topics", "shop, backend, typescript", "Comma-separated topics (lowercase).", "topic បំបែកដោយក្បៀស (អក្សរតូច)។"),
  ],
  samples: [{}, { owner: "acme-labs", repo: "docs", merge: "rebase", deleteBranch: false, wiki: true, topics: "docs" }],
  related: ["github-branch-protection-rule-generator", "github-repository-ruleset-generator", "github-cli-command-generator"],
  refs: GH,
  run: (o) => {
    const s = slug(o);
    const m = o.choice("merge", ["squash", "rebase", "merge", "squash-rebase"] as const, "squash");
    const desc = oneLine(o.str("description", "") ?? "", "description", 350);
    const topics = csv(o.str("topics", "")).map((t) => t.toLowerCase());
    for (const t of topics) if (!/^[a-z0-9][a-z0-9-]{0,49}$/.test(t)) invalid("topics use lowercase letters, digits and -");
    const flags = [
      `--enable-merge-commit=${m === "merge"}`,
      `--enable-squash-merge=${m === "squash" || m === "squash-rebase"}`,
      `--enable-rebase-merge=${m === "rebase" || m === "squash-rebase"}`,
      `--delete-branch-on-merge=${o.bool("deleteBranch", true)}`,
      `--enable-wiki=${o.bool("wiki", false)}`,
      `--enable-projects=${o.bool("projects", false)}`,
      ...(desc ? [`--description ${sq(desc)}`] : []),
      ...topics.map((t) => `--add-topic ${t}`),
    ];
    return out(`gh repo edit ${s} \\\n  ${flags.join(" \\\n  ")}`, "gh-repo-edit.sh");
  },
});

const urlParser = tool({
  kh: "កម្មវិធីបំបែក URL GitHub Repository",
  kind: "analyze",
  subj: [
    "a GitHub repository address (https, ssh, scp-like, a web page URL) into owner, repository and all clone forms",
    "អាសយដ្ឋាន GitHub repository (https ssh scp-like URL ទំព័របណ្តាញ) ទៅជាម្ចាស់ repository និងទម្រង់ clone ទាំងអស់",
  ],
  input: true,
  sensitive: true,
  options: [
    inp("Paste the address. Credentials inside it are masked in the result.", "បិទភ្ជាប់អាសយដ្ឋាន។ ព័ត៌មានសម្ងាត់ក្នុងវាត្រូវបានបិទបាំងក្នុងលទ្ធផល។"),
  ],
  samples: [{ input: "git@github.com:acme/shop.git" }, { input: "https://github.com/acme/shop/pull/12/files" }],
  related: ["github-cli-command-generator", "github-api-request-generator", "github-badge-generator"],
  refs: GH,
  run: (_o, text) => {
    const raw = text.trim().split(/\r?\n/)[0] ?? "";
    // web page URLs (issues, pull requests, blobs) are reduced to the repository part
    const web =
      /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?(?:\/(?:pull|issues|blob|tree|commit|actions|releases)\/?.*)?(?:[?#].*)?$/.exec(
        raw,
      );
    const u = parseGitUrl(web ? `https://github.com/${web[1]}/${web[2]}.git` : raw);
    if (u.error || !u.host) invalid(u.error ?? "not a repository address");
    if (hostName(u.host) !== "GitHub" && !/github/i.test(u.host)) invalid("this is not a GitHub address (host " + u.host + ")");
    const [own, rep] = u.repoPath.split("/");
    if (!own || !rep) invalid("the address has no owner/repository part");
    return out(
      [
        `Owner:       ${own}`,
        `Repository:  ${rep}`,
        `Host:        ${u.host}`,
        `Input form:  ${u.form}${u.hasCredentials ? " (contains credentials: remove them)" : ""}`,
        ...(web && web[0] !== raw.replace(/\.git$/, "") ? ["Page:        a web page address, reduced to the repository"] : []),
        "",
        `HTTPS:       ${toHttps(u)}`,
        `SSH:         ${toSsh(u)}`,
        `Web:         ${toWeb(u)}`,
        `API:         https://api.github.com/repos/${own}/${rep}`,
        `gh:          gh repo view ${own}/${rep}`,
        ...(u.hasCredentials
          ? [
              "",
              `Masked input: ${maskUrl(raw)}`,
              "Credentials in an address end up in shell history and .git/config. Use SSH or a credential helper, and rotate the token if it was real.",
            ]
          : []),
      ].join("\n"),
      "github-url.txt",
    );
  },
});

const GHA: Record<string, [string, string[]]> = {
  "pr-create": ["Create a pull request", ["gh pr create --base {base} --head {branch} --title {title} --body-file {file}"]],
  "pr-checkout": ["Check out a pull request", ["gh pr checkout {number}"]],
  "pr-merge": [
    "Merge a pull request after checks (squash, delete branch)",
    ["gh pr checks {number} --watch", "gh pr merge {number} --squash --delete-branch"],
  ],
  "issue-create": ["Create an issue", ["gh issue create --title {title} --body-file {file} --label bug"]],
  "repo-clone": ["Clone", ["gh repo clone {slug}"]],
  "repo-fork": ["Fork and clone", ["gh repo fork {slug} --clone"]],
  "release-create": ["Create a release with generated notes", ["gh release create {tag} --generate-notes --verify-tag"]],
  "run-watch": ["Watch the latest workflow run", ["gh run list --limit 5", "gh run watch"]],
  "workflow-run": ["Trigger a workflow", ["gh workflow run {file} --ref {branch}"]],
  "secret-set": ["Set a secret (the value is asked on the terminal)", ["gh secret set {name} --repo {slug}"]],
};
const ghCli = tool({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា GitHub CLI",
  kind: "cmd",
  subj: [
    "GitHub CLI (gh) commands for common tasks: pull requests, issues, releases, runs, secrets",
    "ពាក្យបញ្ជា GitHub CLI (gh) សម្រាប់ការងារទូទៅ៖ pull request issue release run secret",
  ],
  options: [
    se("task", Object.keys(GHA), "pr-create", "Task.", "ការងារ។"),
    ...REPO(),
    tx("branch", "feat/search", "Branch.", "branch។"),
    tx("base", "main", "Base branch.", "base branch។"),
    tx("title", "Add search", "Title.", "ចំណងជើង។"),
    nu("number", 12, 1, 9999999, "Pull request or issue number.", "លេខ pull request ឬ issue។"),
    tx("tag", "v1.2.0", "Release tag.", "tag release។"),
    tx("file", "body.md", "Body file or workflow file name.", "ឯកសារតួ ឬឈ្មោះឯកសារ workflow។"),
    tx("name", "DEPLOY_KEY", "Secret name.", "ឈ្មោះអាថ៌កំបាំង។"),
  ],
  samples: [{}, { task: "release-create", tag: "v2.0.0-rc.1", owner: "acme", repo: "shop" }],
  related: ["github-api-request-generator", "github-repository-url-parser", "github-release-workflow-generator"],
  refs: ["github-docs"],
  run: (o) => {
    const t = o.choice("task", Object.keys(GHA), "pr-create");
    const v: Record<string, string> = {
      slug: slug(o),
      branch: refName(o.str("branch", "feat/search") ?? "", "branch"),
      base: refName(o.str("base", "main") ?? "", "base"),
      title: sq(oneLine(o.str("title", "") ?? "", "title")),
      number: String(o.int("number", 12, 1, 9999999)),
      tag: refName(o.str("tag", "v1.2.0") ?? "", "tag"),
      file: sq(pathArg(o.str("file", "body.md") ?? "", "file")),
      name: secretName(o.str("name", "DEPLOY_KEY") ?? ""),
    };
    return out(
      [
        `# ${GHA[t][0]}`,
        ...GHA[t][1].map((l) => l.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "")),
        ...(t === "secret-set"
          ? ["# never pass the value on the command line: gh asks for it, or read it from a file with  < secret.txt"]
          : []),
      ].join("\n"),
      "gh-commands.sh",
    );
  },
});

const API_PATH = /^\/[A-Za-z0-9._~\/{}:@%=&?,+-]{0,300}$/;
const apiReq = tool({
  kh: "កម្មវិធីបង្កើតសំណើ GitHub API",
  kind: "cmd",
  subj: [
    "a GitHub REST API request as gh api and curl, with the token read from the environment",
    "សំណើ GitHub REST API ជា gh api និង curl ដោយអាន token ពីបរិស្ថាន",
  ],
  extra: [
    "The token is never part of the output: it is read from $GITHUB_TOKEN.",
    "token មិនមែនជាផ្នែកនៃលទ្ធផលទេ៖ វាត្រូវបានអានពី $GITHUB_TOKEN។",
  ],
  options: [
    se("method", ["GET", "POST", "PUT", "PATCH", "DELETE"], "GET", "HTTP method.", "វិធីសាស្ត្រ HTTP។"),
    tx("path", "/repos/acme/shop/pulls?state=open", "API path starting with /.", "ផ្លូវ API ចាប់ផ្តើមដោយ /។"),
    tx("body", "", "JSON body for POST, PUT and PATCH (empty for none).", "តួ JSON សម្រាប់ POST PUT PATCH (ទទេគឺគ្មាន)។"),
  ],
  samples: [{}, { method: "POST", path: "/repos/acme/shop/issues", body: '{"title":"Bug","labels":["bug"]}' }],
  related: ["github-cli-command-generator", "github-repository-url-parser", "github-branch-protection-rule-generator"],
  refs: ["github-docs", "github-pat"],
  run: (o) => {
    const m = o.choice("method", ["GET", "POST", "PUT", "PATCH", "DELETE"] as const, "GET");
    const p = (o.str("path", "") ?? "").trim();
    if (!API_PATH.test(p) || p.includes("..")) invalid("path must start with / and use URL characters only");
    const body = (o.str("body", "") ?? "").trim();
    if (body) {
      if (m === "GET" || m === "DELETE") invalid("a body needs POST, PUT or PATCH");
      try {
        JSON.parse(body);
      } catch {
        invalid("body is not valid JSON");
      }
      if (body.length > 20_000) invalid("body is too long");
    }
    const bodyArg = body ? ` --input - <<'JSON'\n${body}\nJSON` : "";
    return out(
      [
        `# gh (uses its own login)`,
        `gh api -X ${m} ${sq(p.replace(/^\//, ""))}${bodyArg}`,
        "",
        "# curl (the token comes from the environment, e.g. export GITHUB_TOKEN=... in your shell or CI secret)",
        `curl --fail-with-body -sS -X ${m} \\`,
        `  -H "Accept: application/vnd.github+json" \\`,
        `  -H "Authorization: Bearer $GITHUB_TOKEN" \\`,
        `  -H "X-GitHub-Api-Version: 2022-11-28" \\`,
        `  ${sq(`https://api.github.com${p}`)}${body ? ` \\\n  -d @- <<'JSON'\n${body}\nJSON` : ""}`,
        ...(m === "DELETE" || m === "PUT" || m === "PATCH"
          ? ["", "# this request changes data: try it on a test repository or read the endpoint docs first"]
          : []),
      ].join("\n"),
      "github-api.sh",
    );
  },
});

// ---- workflow analyzer
const RUN_UNSAFE =
  /\$\{\{\s*github\.(?:event\.(?:issue|pull_request|comment|review|review_comment|head_commit|commits|pages|discussion)[\w.[\]*]*(?:title|body|name|label|ref|message|email|login)|head_ref)\s*\}\}/;
export function analyzeWorkflow(text: string): string[] {
  const parsed = parseDocument(text);
  if (parsed.errors.length) invalid(`YAML error: ${String(parsed.errors[0].message).split("\n")[0]}`);
  let aliases = false;
  visit(parsed, {
    Alias: () => {
      aliases = true;
      return visit.BREAK;
    },
  });
  if (aliases || isAlias(parsed.contents)) invalid("YAML anchors and aliases are not analyzed: expand them first");
  const doc: unknown = parsed.toJS();
  const f: string[] = inspectGithub(doc).map((x) => `${x.severity.toUpperCase()} ${x.path}: ${x.message}`);
  const add = (s: string) => f.push(s);
  const d = (doc ?? {}) as {
    on?: unknown;
    jobs?: Record<
      string,
      { steps?: { uses?: string; run?: string; with?: Record<string, unknown> }[]; uses?: string; permissions?: unknown }
    >;
  };
  const on = d.on;
  const evs = typeof on === "string" ? [on] : Array.isArray(on) ? on.map(String) : on && typeof on === "object" ? Object.keys(on) : [];
  const prt = evs.includes("pull_request_target");
  for (const [job, j] of Object.entries(d.jobs ?? {})) {
    if (!j || typeof j !== "object") continue;
    for (const [i, s] of (Array.isArray(j.steps) ? j.steps : []).entries()) {
      const at = `jobs.${job}.steps[${i}]`;
      if (typeof s?.uses === "string" && !s.uses.startsWith("./") && !s.uses.startsWith("docker://")) {
        const ref = s.uses.split("@")[1] ?? "";
        if (!/^[0-9a-f]{40}$/.test(ref))
          add(
            `WARNING ${at}: ${s.uses.split("@")[0]} is not pinned to a commit id (${ref || "no version"}): a moved tag runs new code in your workflow`,
          );
        if (prt && /actions\/checkout/.test(s.uses) && /head\.(?:sha|ref)|pull_request\.head/.test(JSON.stringify(s.with ?? {})))
          add(`ERROR ${at}: pull_request_target checks out the pull request code: untrusted code runs with secrets and a write token`);
      }
      if (typeof s?.run === "string" && RUN_UNSAFE.test(s.run))
        add(
          `ERROR ${at}: run uses an untrusted value (${(RUN_UNSAFE.exec(s.run) ?? [""])[0]}) directly: shell injection. Pass it through an env variable and quote it`,
        );
      if (typeof s?.run === "string" && /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:ba)?sh\b/.test(s.run))
        add(`WARNING ${at}: pipes a download into a shell`);
      if (typeof s?.run === "string" && /echo\s+["']?\$\{\{\s*secrets\./.test(s.run)) add(`WARNING ${at}: echoes a secret to the log`);
    }
  }
  if (/\bsecrets:\s*inherit\b/.test(text))
    add("INFO: secrets: inherit gives the called workflow every secret: pass only the ones it needs");
  if (/runs-on:\s*self-hosted/.test(text) && evs.includes("pull_request"))
    add("WARNING: a self-hosted runner on pull_request lets forks run code on your machine");
  if (/ACTIONS_ALLOW_UNSECURE_COMMANDS|set-output|save-state/.test(text)) add("WARNING: deprecated workflow commands in use");
  return f;
}
const wfAnalyzer = tool({
  kh: "កម្មវិធីវិភាគ GitHub Actions Workflow",
  kind: "analyze",
  subj: [
    "a GitHub Actions workflow: structure (YAML family validator) plus pinning, permissions, pull_request_target and script injection checks",
    "workflow របស់ GitHub Actions៖ រចនាសម្ព័ន្ធ (កម្មវិធីផ្ទៀងផ្ទាត់ក្រុម YAML) បូកការពិនិត្យ pinning permissions pull_request_target និង script injection",
  ],
  input: true,
  options: [inp("Paste the workflow YAML (.github/workflows/*.yml).", "បិទភ្ជាប់ YAML របស់ workflow (.github/workflows/*.yml)។")],
  samples: [
    {
      input:
        'name: ci\non:\n  pull_request_target:\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          ref: ${{ github.event.pull_request.head.sha }}\n      - run: echo "${{ github.event.pull_request.title }}"\n',
    },
    {
      input: yml({
        name: "ci",
        on: { push: { branches: ["main"] } },
        permissions: { contents: "read" },
        jobs: { test: { "runs-on": "ubuntu-latest", steps: [{ uses: uses(ACT.checkout) }, { run: "npm test" }] } },
      }),
    },
  ],
  related: [
    "github-actions-deployment-workflow-generator",
    "github-actions-secret-reference-generator",
    "github-codeql-workflow-generator",
  ],
  refs: ["github-actions-security", "github-actions-workflow-syntax"],
  run: (_o, text) => {
    const f = analyzeWorkflow(text);
    return out(
      f.length
        ? [`${f.length} finding(s)`, ...f].join("\n")
        : "No findings from these checks. This does not replace a review of the actions you use.",
      "workflow-analysis.txt",
      { findings: f.length },
    );
  },
});

export const githubTools: Record<string, GitTool> = {
  "github-repository-configuration-generator": repoConfig,
  "github-repository-url-parser": urlParser,
  "github-cli-command-generator": ghCli,
  "github-api-request-generator": apiReq,
  "github-actions-workflow-analyzer": wfAnalyzer,
  ...githubMoreTools,
  ...githubActionTools,
};
void q;
