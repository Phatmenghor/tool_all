/* github-extra.ts (agent C): continuation of github-more.ts. */
import { O, bo, invalid, out, refName, se, sq, tool, tx, type GitTool } from "../core/c-kit";
import { ACT, TAGGED, oneLine, owner, repoName, withNote, yml } from "../core/c-gh";

const REPO = () => [
  tx("owner", "acme", "Owner (user or organization).", "ម្ចាស់ (អ្នកប្រើ ឬអង្គការ)។"),
  tx("repo", "shop", "Repository name.", "ឈ្មោះ repository។"),
];

const pages = tool({
  kh: "កម្មវិធីបង្កើត Deployment GitHub Pages",
  kind: "gen",
  subj: [
    "a GitHub Pages deployment workflow (build, upload the Pages artifact, deploy) with the settings to enable it",
    "workflow deploy GitHub Pages (build upload artifact Pages deploy) ជាមួយការកំណត់ដើម្បីបើកវា",
  ],
  options: [
    se("site", ["static", "node"], "node", "Static folder or a Node build.", "ថតឋិតិវន្ត ឬ build Node។"),
    tx("dir", "dist", "Folder that holds the finished site.", "ថតដែលមានគេហទំព័រដែលបានបញ្ចប់។"),
    O.main(),
  ],
  samples: [{}, { site: "static", dir: "public", main: "master" }],
  related: ["github-actions-deployment-workflow-generator", "github-actions-environment-generator", "github-readme-generator"],
  refs: ["github-pages", "github-actions"],
  run: (o) => {
    const dir = (o.str("dir", "dist") ?? "").trim();
    if (!/^[A-Za-z0-9._\/-]{1,80}$/.test(dir) || dir.startsWith("/") || dir.includes("..")) invalid("dir must be a relative folder");
    const main = refName(o.str("main", "main") ?? "main", "main");
    const node = o.choice("site", ["static", "node"] as const, "node") === "node";
    const doc = {
      name: "pages",
      on: { push: { branches: [main] }, workflow_dispatch: null },
      permissions: { contents: "read", pages: "write", "id-token": "write" },
      concurrency: { group: "pages", "cancel-in-progress": false },
      jobs: {
        build: {
          "runs-on": "ubuntu-latest",
          steps: [
            { uses: ACT.checkout },
            ...(node ? [{ uses: ACT.node, with: { "node-version": "22", cache: "npm" } }, { run: "npm ci && npm run build" }] : []),
            { uses: TAGGED.pagesConfig },
            { uses: TAGGED.pagesUpload, with: { path: dir } },
          ],
        },
        deploy: {
          needs: "build",
          "runs-on": "ubuntu-latest",
          environment: { name: "github-pages", url: "${{ steps.deployment.outputs.page_url }}" },
          steps: [{ id: "deployment", uses: TAGGED.pagesDeploy }],
        },
      },
    };
    return out(
      [
        withNote(yml(doc).trimEnd()),
        "",
        "# Enable: Settings > Pages > Build and deployment > Source: GitHub Actions",
        "# Pages sites are public on the internet even for private repositories on some plans: check before you publish.",
      ].join("\n"),
      "pages.yml",
    );
  },
});

const release = tool({
  kh: "កម្មវិធីបង្កើត Workflow Release របស់ GitHub",
  kind: "gen",
  subj: [
    "a release workflow that runs on a version tag, builds, and creates a GitHub release with generated notes",
    "workflow release ដែលដំណើរការលើ tag កំណែ build និងបង្កើត GitHub release ជាមួយកំណត់ចំណាំដែលបានបង្កើត",
  ],
  options: [
    tx("tagPattern", "v*.*.*", "Tag pattern that starts a release.", "លំនាំ tag ដែលចាប់ផ្តើម release។"),
    tx("assets", "dist/*", "Files to attach (a glob, empty for none).", "ឯកសារដែលត្រូវភ្ជាប់ (glob ទទេគឺគ្មាន)។"),
    bo(
      "prerelease",
      false,
      "Mark releases with a hyphen in the tag (v1.0.0-rc.1) as pre-releases.",
      "សម្គាល់ release ដែលមានសញ្ញា - ក្នុង tag (v1.0.0-rc.1) ជា pre-release។",
    ),
  ],
  samples: [{}, { tagPattern: "release-*", assets: "", prerelease: true }],
  related: ["github-actions-deployment-workflow-generator", "github-cli-command-generator", "git-tag-signature-verification-generator"],
  refs: ["github-releases", "github-actions"],
  run: (o) => {
    const pat = (o.str("tagPattern", "v*.*.*") ?? "").trim();
    if (!/^[A-Za-z0-9._*?\/-]{1,60}$/.test(pat)) invalid("tagPattern may use letters, digits and . _ - / * ?");
    const assets = (o.str("assets", "") ?? "").trim();
    if (assets && !/^[A-Za-z0-9._*\/-]{1,100}$/.test(assets)) invalid("assets must be a plain glob");
    const cmd = `gh release create "$TAG" ${assets ? `${assets} ` : ""}--generate-notes --verify-tag${o.bool("prerelease", false) ? ' $( [[ "$TAG" == *-* ]] && echo --prerelease )' : ""}`;
    const doc = {
      name: "release",
      on: { push: { tags: [pat] } },
      permissions: { contents: "read" },
      jobs: {
        release: {
          "runs-on": "ubuntu-latest",
          permissions: { contents: "write" },
          steps: [
            { uses: ACT.checkout },
            { name: "Build", run: "./scripts/build.sh" },
            { name: "Create release", env: { GH_TOKEN: "${{ github.token }}", TAG: "${{ github.ref_name }}" }, run: cmd },
          ],
        },
      },
    };
    return out(withNote(yml(doc).trimEnd()), "release.yml");
  },
});

const readme = tool({
  kh: "កម្មវិធីបង្កើត README របស់ GitHub",
  kind: "gen",
  subj: [
    "a README.md skeleton with badges, install, usage, contributing and license sections",
    "គ្រោង README.md ជាមួយ badge ការដំឡើង ការប្រើប្រាស់ ការចូលរួម និងផ្នែកអាជ្ញាប័ណ្ណ",
  ],
  options: [
    ...REPO(),
    tx("tagline", "Online shop backend", "One-line description.", "ការពិពណ៌នាមួយបន្ទាត់។"),
    tx("license", "MIT", "License identifier (SPDX).", "លេខសម្គាល់អាជ្ញាប័ណ្ណ (SPDX)។"),
    tx("install", "npm install", "Install command.", "ពាក្យបញ្ជាដំឡើង។"),
    tx("usage", "npm start", "Run command.", "ពាក្យបញ្ជាដំណើរការ។"),
  ],
  samples: [
    {},
    { owner: "acme-labs", repo: "cli", tagline: "A small CLI", license: "Apache-2.0", install: "cargo install cli", usage: "cli --help" },
  ],
  related: ["github-badge-generator", "github-issue-template-generator", "github-pages-deployment-generator"],
  refs: ["github-docs", "github-templates"],
  run: (o) => {
    const own = owner(o.str("owner", "acme") ?? "");
    const rep = repoName(o.str("repo", "shop") ?? "");
    const lic = oneLine(o.str("license", "MIT") ?? "", "license", 40);
    if (!/^[A-Za-z0-9.+-]+$/.test(lic)) invalid("license is an SPDX identifier");
    const cmd = (v: string, n: string) => {
      const s = oneLine(v, n);
      if (s.includes("```")) invalid(`${n} must not contain code fences`);
      return s;
    };
    return out(
      [
        `# ${rep}`,
        "",
        `[![CI](https://github.com/${own}/${rep}/actions/workflows/ci.yml/badge.svg)](https://github.com/${own}/${rep}/actions/workflows/ci.yml) ![License](https://img.shields.io/github/license/${own}/${rep})`,
        "",
        oneLine(o.str("tagline", "") ?? "", "tagline"),
        "",
        "## Install",
        "",
        "```sh",
        cmd(o.str("install", "") ?? "", "install"),
        "```",
        "",
        "## Usage",
        "",
        "```sh",
        cmd(o.str("usage", "") ?? "", "usage"),
        "```",
        "",
        "## Contributing",
        "",
        "Open an issue first for large changes. Pull requests should follow the template and pass CI. See CONTRIBUTING.md and SECURITY.md (report vulnerabilities privately).",
        "",
        "## License",
        "",
        `${lic}. See the LICENSE file.`,
      ].join("\n"),
      "README.md",
      {},
      "text/markdown",
    );
  },
});

const badge = tool({
  kh: "កម្មវិធីបង្កើត Badge របស់ GitHub",
  kind: "gen",
  subj: [
    "Markdown and HTML badges: workflow status, license, release, stars and issues",
    "badge ជា Markdown និង HTML៖ ស្ថានភាព workflow អាជ្ញាប័ណ្ណ release ផ្កាយ និង issue",
  ],
  options: [
    ...REPO(),
    tx("workflow", "ci.yml", "Workflow file name for the status badge.", "ឈ្មោះឯកសារ workflow សម្រាប់ badge ស្ថានភាព។"),
    tx("branch", "main", "Branch of the status badge.", "branch នៃ badge ស្ថានភាព។"),
  ],
  samples: [{}, { owner: "acme-labs", repo: "api", workflow: "test.yaml", branch: "develop" }],
  related: ["github-readme-generator", "github-repository-url-parser", "github-actions-workflow-analyzer"],
  refs: ["github-actions", "github-docs"],
  run: (o) => {
    const own = owner(o.str("owner", "acme") ?? "");
    const rep = repoName(o.str("repo", "shop") ?? "");
    const wf = (o.str("workflow", "ci.yml") ?? "").trim();
    if (!/^[A-Za-z0-9._-]{1,80}\.ya?ml$/.test(wf)) invalid("workflow must be a file name ending in .yml or .yaml");
    const br = refName(o.str("branch", "main") ?? "main", "branch");
    const base = `https://github.com/${own}/${rep}`;
    const b = [
      ["Build", `${base}/actions/workflows/${wf}/badge.svg?branch=${encodeURIComponent(br)}`, `${base}/actions/workflows/${wf}`],
      ["License", `https://img.shields.io/github/license/${own}/${rep}`, `${base}/blob/${br}/LICENSE`],
      ["Release", `https://img.shields.io/github/v/release/${own}/${rep}`, `${base}/releases`],
      ["Stars", `https://img.shields.io/github/stars/${own}/${rep}`, base],
      ["Issues", `https://img.shields.io/github/issues/${own}/${rep}`, `${base}/issues`],
    ];
    return out(
      [
        "# Markdown",
        ...b.map(([a, i, l]) => `[![${a}](${i})](${l})`),
        "",
        "# HTML",
        ...b.map(([a, i, l]) => `<a href="${l}"><img src="${i}" alt="${a}"></a>`),
        "",
        "# the Build badge is served by GitHub; the others by shields.io (an external service)",
      ].join("\n"),
      "badges.md",
      {},
      "text/markdown",
    );
  },
});

const SRC: Record<string, string[]> = {
  gitlab: [
    "Export the project (Settings > General > Advanced) as a backup",
    "Create the empty repository on GitHub (no README)",
    "git clone --mirror <gitlab-url> source.git && cd source.git",
    "git push --mirror <github-url>   # pushes ALL refs; merge request refs (refs/merge-requests/*) are not accepted and are skipped",
    "Move issues and merge requests with the GitHub Importer or gh-based scripts; they do not move with git",
    "Convert .gitlab-ci.yml to workflows (see the YAML family converter) and re-create variables as secrets",
  ],
  bitbucket: [
    "Export a mirror: git clone --mirror <bitbucket-url> source.git",
    "Create the empty repository on GitHub",
    "git push --mirror <github-url>",
    "Re-create pull request history by hand or with a migration tool: it is not part of git",
    "Convert bitbucket-pipelines.yml to workflows and re-create repository variables as secrets",
  ],
  azure: [
    "git clone --mirror <azure-devops-url> source.git",
    "Create the empty repository on GitHub",
    "git push --mirror <github-url>",
    "Work items and pull requests need the GitHub Enterprise Importer or a script",
    "Convert azure-pipelines.yml to workflows; service connections become OIDC or secrets",
  ],
  other: ["git clone --mirror <old-url> source.git", "Create the empty repository on GitHub", "git push --mirror <github-url>"],
};
const migration = tool({
  kh: "កម្មវិធីរៀបចំផែនការធ្វើចំណាកស្រុកទៅ GitHub",
  kind: "guard",
  subj: [
    "a plan to move a repository to GitHub from GitLab, Bitbucket, Azure DevOps or another host (mirror, LFS, CI, access, cut-over)",
    "ផែនការផ្លាស់ប្តូរ repository ទៅ GitHub ពី GitLab Bitbucket Azure DevOps ឬ host ផ្សេង (mirror LFS CI សិទ្ធិ ការប្តូរ)",
  ],
  extra: [
    "The plan lists steps; pushing a mirror to the new empty repository is the only write and never touches the old one.",
    "ផែនការបង្ហាញជំហាន៖ ការ push mirror ទៅ repository ទទេថ្មីជាការសរសេរតែមួយគត់ ហើយមិនប៉ះពាល់ចាស់ទេ។",
  ],
  options: [
    se("source", Object.keys(SRC), "gitlab", "Where the repository is now.", "កន្លែងដែល repository ស្ថិតនៅបច្ចុប្បន្ន។"),
    bo("lfs", false, "The repository uses Git LFS.", "repository ប្រើ Git LFS។"),
    bo("submodules", false, "The repository has submodules.", "repository មាន submodule។"),
  ],
  samples: [{}, { source: "bitbucket", lfs: true, submodules: true }],
  related: ["github-repository-configuration-generator", "github-actions-deployment-workflow-generator", "git-submodule-status-analyzer"],
  refs: ["github-docs", "github-actions"],
  run: (o) => {
    const s = o.choice("source", Object.keys(SRC), "gitlab");
    const steps = [
      ...SRC[s],
      ...(o.bool("lfs", false)
        ? ["LFS: git lfs fetch --all in the mirror, then git lfs push --all <github-url> (check the GitHub LFS storage quota first)"]
        : []),
      ...(o.bool("submodules", false)
        ? ["Submodules: update the URLs in .gitmodules to the new host in a normal commit, and move the submodule repositories too"]
        : []),
      "Verify: compare git for-each-ref in the old and new repository and the commit count per branch",
      "Set the default branch, branch protection or rulesets, CODEOWNERS and required checks",
      "Add people and teams with the lowest role that works; re-create deploy keys and webhooks (they do not move)",
      "Rotate tokens that lived in the old CI variables",
      "Announce a freeze, push once more, switch remotes (git remote set-url origin <github-url>), and archive or make the old repository read-only",
    ];
    return out(
      [
        "Plan: move to GitHub",
        "",
        ...steps.map((x, i) => `${i + 1}. ${x}`),
        "",
        "Never put credentials in the URLs: use SSH or a credential helper.",
      ].join("\n"),
      "github-migration.md",
      {},
      "text/markdown",
    );
  },
});
void sq;

export const githubExtraTools: Record<string, GitTool> = {
  "github-pages-deployment-generator": pages,
  "github-release-workflow-generator": release,
  "github-readme-generator": readme,
  "github-badge-generator": badge,
  "github-repository-migration-planner": migration,
};
