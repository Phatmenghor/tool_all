import { gitLabel } from "../core/kh-table";
/* Git Remote & Synchronization Tools part 1 (agent A): URL generator, parser and validator, remote command wrappers, tracking, upstream, fetch configuration and refspec tools. */
import { gitLine, type Shell } from "../core/git-cli";
import { allLines, bo, c, fail, inp, json, line, mk, out, readLines, se, table, tx, withRelated, type GitTool } from "../core/git-common";
import { checkRefName, parseRefspec, validateRefspec } from "../core/git-refs";
import { hostName, looksLikeSecret, maskUrl, parseGitUrl, stripCredentials } from "../core/git-url";
import { cfgLine, viaCmd } from "../core/a-kit";
import { remoteMoreTools } from "./remote-more";

const R = ["git-remote", "git-cli"];
const PROVIDERS = ["github", "gitlab", "bitbucket", "azure-devops", "codeberg", "sourcehut", "custom"] as const;
const part = /^[A-Za-z0-9._~-]+$/;

const urlGen = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត URL របស់ Git Remote",
  ov: [
    "Builds the HTTPS, scp-like SSH, ssh:// and web addresses of a repository for GitHub, GitLab, Bitbucket, Azure DevOps, Codeberg, SourceHut or your own host. Credentials are never put in the URL.",
    "បង្កើតអាសយដ្ឋាន HTTPS, SSH បែប scp, ssh:// និងអាសយដ្ឋានគេហទំព័រនៃ repository សម្រាប់ GitHub, GitLab, Bitbucket, Azure DevOps, Codeberg, SourceHut ឬម៉ាស៊ីនរបស់អ្នក។ ព័ត៌មានសម្ងាត់មិនត្រូវដាក់ក្នុង URL ទេ។",
  ],
  limPlus: [
    "Path layouts follow each host's public documentation; self-hosted servers may differ.",
    "ទម្រង់ផ្លូវធ្វើតាមឯកសារសាធារណៈរបស់ម៉ាស៊ីននីមួយៗ ម៉ាស៊ីនដែលបង្ហោះដោយខ្លួនឯងអាចខុសគ្នា។",
  ],
  opts: [
    se("provider", PROVIDERS, "github", "Hosting service.", "សេវាកម្មបង្ហោះ។"),
    tx("host", "git.example.com", "Host name when the provider is custom.", "ឈ្មោះម៉ាស៊ីនពេលអ្នកផ្តល់សេវាជា custom។"),
    tx("owner", "example", "Owner, group, organization or Azure DevOps organization.", "ម្ចាស់ ក្រុម អង្គការ ឬអង្គការ Azure DevOps។"),
    tx("project", "", "Azure DevOps project name (other providers: leave empty).", "ឈ្មោះគម្រោង Azure DevOps (អ្នកផ្តល់សេវាផ្សេង៖ ទុកទទេ)។"),
    tx("repo", "app", "Repository name without .git.", "ឈ្មោះ repository ដោយគ្មាន .git។"),
    tx(
      "port",
      "",
      "SSH port when it is not 22 (turns the scp-like form into ssh://).",
      "ច្រក SSH នៅពេលវាមិនមែន 22 (ប្តូររូបភាព scp ទៅជា ssh://)។",
    ),
  ],
  s: [
    { provider: "github", owner: "example", repo: "app" },
    { provider: "azure-devops", owner: "contoso", project: "web", repo: "shop" },
  ],
  refs: [...R, "git-protocol"],
  run: (o) => {
    const p = o.choice("provider", PROVIDERS, "github");
    const owner = line(o, "owner", "", true);
    const repo = line(o, "repo", "", true).replace(/\.git$/i, "");
    const project = line(o, "project");
    const port = line(o, "port");
    for (const [n, v] of [
      ["owner", owner],
      ["repo", repo],
      ["project", project],
    ] as const)
      if (v && !(part.test(v) || (n === "owner" && /^[\w.-]+(\/[\w.-]+)*$/.test(v)))) fail("aBadValue", { name: n });
    if (port && !/^\d{1,5}$/.test(port)) fail("aBadValue", { name: "port" });
    const hosts: Record<string, string> = {
      github: "github.com",
      gitlab: "gitlab.com",
      bitbucket: "bitbucket.org",
      "azure-devops": "dev.azure.com",
      codeberg: "codeberg.org",
      sourcehut: "git.sr.ht",
    };
    const host = p === "custom" ? line(o, "host", "", true) : hosts[p];
    if (!/^[A-Za-z0-9.-]+$/.test(host)) fail("aBadValue", { name: "host" });
    let https: string;
    let ssh: string;
    let web: string;
    if (p === "azure-devops") {
      if (!project) fail("emptyInput", { name: "project" });
      https = `https://${host}/${owner}/${project}/_git/${repo}`;
      ssh = `git@ssh.dev.azure.com:v3/${owner}/${project}/${repo}`;
      web = https;
    } else if (p === "sourcehut") {
      https = `https://${host}/~${owner.replace(/^~/, "")}/${repo}`;
      ssh = `git@${host}:~${owner.replace(/^~/, "")}/${repo}`;
      web = https;
    } else {
      https = `https://${host}/${owner}/${repo}.git`;
      ssh = port ? `ssh://git@${host}:${port}/${owner}/${repo}.git` : `git@${host}:${owner}/${repo}.git`;
      web = `https://${host}/${owner}/${repo}`;
    }
    return out(
      [
        `HTTPS   : ${https}`,
        `SSH     : ${ssh}`,
        ...(port || p === "azure-devops" ? [] : [`ssh://  : ssh://git@${host}/${owner}/${repo}.git`]),
        `Browser : ${web}`,
        "",
        "Use HTTPS with a credential helper (git config --global credential.helper) or SSH with a key; never put a password or token into the URL.",
      ].join("\n"),
      "git-remote-urls.txt",
    );
  },
});

const parser = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគ URL របស់ Git Remote",
  sensitive: true,
  ov: [
    "Splits remote URLs (https, ssh://, scp-like, git://, file, local paths) into scheme, user, host, port and repository path, recognises well-known hosts and masks embedded passwords or tokens.",
    "បំបែក URL remote (https, ssh://, scp, git://, file, ផ្លូវមូលដ្ឋាន) ទៅជា scheme អ្នកប្រើ ម៉ាស៊ីន ច្រក និងផ្លូវ repository ស្គាល់ម៉ាស៊ីនល្បី និងបិទបាំងពាក្យសម្ងាត់ ឬ token ដែលបង្កប់។",
  ],
  opts: [inp("One remote URL per line, for example from git remote -v.", "URL remote មួយក្នុងមួយបន្ទាត់ ឧទាហរណ៍ពី git remote -v។"), c("format")],
  s: [
    { input: "https://github.com/example/app.git\ngit@gitlab.com:group/sub/app.git" },
    {
      input: "https://user:s3cret@git.example.com:8443/team/app.git\nssh://git@host.example:2222/srv/app.git\n/srv/git/app.git",
      format: "json",
    },
  ],
  refs: [...R, "git-protocol"],
  run: (o, text) => {
    const rows = readLines(text).map((l) => l.replace(/^\S+\s+(?=\S+:|\S+\/)/, "").replace(/\s+\((fetch|push)\)$/, ""));
    const parsed = rows.map((r) => ({ u: parseGitUrl(r), shown: maskUrl(r) }));
    if (o.str("format", "text") === "json")
      return out(
        json(
          parsed.map(({ u, shown }) => ({
            url: shown,
            form: u.form,
            user: u.user,
            password: u.password ? "***" : "",
            host: u.host,
            port: u.port,
            path: u.repoPath,
            provider: hostName(u.host),
            error: u.error ?? null,
          })),
        ),
        "git-remote-parse.json",
        {},
        "application/json",
      );
    return out(
      table(
        ["url (masked)", "form", "user", "host", "port", "repository", "provider"],
        parsed.map(({ u, shown }) => [
          shown,
          u.error ? `invalid: ${u.error}` : u.form,
          u.user ? (looksLikeSecret(u.user) ? "***" : u.user) : "-",
          u.host || "-",
          u.port || "-",
          u.repoPath || "-",
          hostName(u.host) || "-",
        ]),
      ),
      "git-remote-parse.txt",
    );
  },
});

const validator = mk({
  kind: "parse",
  kh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ URL របស់ Git Remote",
  sensitive: true,
  ov: [
    "Validates remote URLs and reports problems: unparsable form, plain http, embedded credentials (with the cleaned URL), missing .git or path, spaces, option-like values and host typos.",
    "ផ្ទៀងផ្ទាត់ URL remote ហើយរាយការណ៍បញ្ហា៖ ទម្រង់មិនអាចវិភាគ http ធម្មតា ព័ត៌មានសម្ងាត់ដែលបង្កប់ (ជាមួយ URL ស្អាត) ខ្វះផ្លូវ ចន្លោះ តម្លៃដែលដូចជម្រើស និងកំហុសវាយឈ្មោះម៉ាស៊ីន។",
  ],
  opts: [inp("One remote URL per line.", "URL remote មួយក្នុងមួយបន្ទាត់។")],
  s: [
    { input: "https://github.com/example/app.git\ngit@github.com:example/app.git" },
    { input: "http://example.com/a.git\nhttps://me:tok@example.com/a.git\n--upload-pack=x\nhttps://github.com" },
  ],
  refs: [...R, "git-credential"],
  run: (_o, text) => {
    const res: string[] = [];
    let bad = 0;
    for (const l of allLines(text)
      .map((x) => x.trim())
      .filter(Boolean)) {
      const u = parseGitUrl(l);
      const issues: string[] = [];
      if (l.startsWith("-")) issues.push("ERROR starts with a dash: Git would read it as an option");
      else if (u.error) issues.push(`ERROR ${u.error}`);
      else {
        if (u.form === "http") issues.push("WARN plain http: traffic is not encrypted; use https or ssh");
        if (u.hasCredentials && (u.password || u.form === "https" || u.form === "http"))
          issues.push(`DANGER embedded credentials; use ${stripCredentials(l)} with a credential helper or SSH`);
        if (!u.repoPath || (!u.repoPath.includes("/") && u.form !== "local" && u.form !== "file"))
          issues.push("WARN no owner/repository path");
        if (u.form === "git") issues.push("WARN git:// is unauthenticated and unencrypted");
        if (/^\d/.test(u.host) === false && /(githb|gihub|gitub|gitlb|bitbuket)/.test(u.host))
          issues.push("WARN the host name looks like a typo of a well-known host");
      }
      if (issues.some((i) => /^(ERROR|DANGER)/.test(i))) bad += 1;
      res.push(`${issues.length ? "ISSUES" : "OK    "} ${maskUrl(l)}`, ...issues.map((i) => `        ${i}`));
    }
    res.push("", `${res.filter((r) => /^(ISSUES|OK)/.test(r)).length} URL(s), ${bad} with errors or credentials.`);
    return out(res.join("\n"), "git-remote-validate.txt");
  },
});

const tracking = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Tracking Branch របស់ Git Remote",
  ov: [
    "Generates the commands that make a local branch track a remote branch: checkout from a remote branch, set or change the upstream, and verify it with git branch -vv.",
    "បង្កើតពាក្យបញ្ជាដែលធ្វើឲ្យ branch មូលដ្ឋានតាមដាន remote branch៖ checkout ពី remote branch កំណត់ ឬប្តូរ upstream និងផ្ទៀងផ្ទាត់ដោយ git branch -vv។",
  ],
  opts: [
    c("remote"),
    c("branch", "feature/login"),
    tx("localName", "", "Local branch name when it should differ from the remote one.", "ឈ្មោះ branch មូលដ្ឋានពេលវាគួរខុសពី remote។"),
    c("shell"),
  ],
  s: [
    { remote: "origin", branch: "feature/login" },
    { remote: "upstream", branch: "main", localName: "upstream-main" },
  ],
  refs: [...R, "git-branch", "git-switch"],
  run: (o) => {
    const sh = o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
    const remote = line(o, "remote", "origin", true);
    const br = line(o, "branch", "", true);
    for (const [n, v] of [
      ["remote", remote],
      ["branch", br],
    ] as const)
      if (v.startsWith("-") || !checkRefName(v, { branch: true }).ok) fail("aBadRef", { name: n, detail: "invalid name" });
    const local = line(o, "localName") || br;
    if (!checkRefName(local, { branch: true }).ok) fail("aBadRef", { name: "localName", detail: "invalid name" });
    const g = (...a: string[]) => gitLine(a, sh);
    return out(
      [
        `# Create a local branch that tracks ${remote}/${br}`,
        g("fetch", remote),
        g("switch", "--create", local, "--track", `${remote}/${br}`),
        "# Git older than 2.23:",
        g("checkout", "-b", local, "--track", `${remote}/${br}`),
        "",
        "# Or make an existing local branch track it",
        g("branch", `--set-upstream-to=${remote}/${br}`, local),
        "",
        "# Check",
        g("branch", "-vv"),
        g("status", "--short", "--branch"),
      ].join("\n"),
      "git-tracking.txt",
    );
  },
});

const upstream = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការកំណត់ Upstream របស់ Git",
  ov: [
    "Generates upstream configuration: set or unset the upstream of a branch, the matching branch.<name>.remote and merge keys, and the push.default and push.autoSetupRemote defaults.",
    "បង្កើតការកំណត់ upstream៖ កំណត់ ឬលុប upstream របស់ branch key branch.<name>.remote និង merge ដែលត្រូវគ្នា និងលំនាំដើម push.default និង push.autoSetupRemote។",
  ],
  opts: [
    c("remote"),
    c("branch", "feature/login"),
    se(
      "pushDefault",
      ["simple", "current", "upstream", "nothing", "matching"],
      "simple",
      "push.default: what a bare git push sends.",
      "push.default៖ អ្វីដែល git push ទទេផ្ញើ។",
    ),
    bo(
      "autoSetup",
      true,
      "Add push.autoSetupRemote true (Git 2.37+): the first push sets the upstream.",
      "បន្ថែម push.autoSetupRemote true (Git 2.37+)៖ ការ push ដំបូងកំណត់ upstream។",
    ),
    se("scope", ["local", "global"], "local", "Where the defaults are stored.", "កន្លែងរក្សាទុកលំនាំដើម។"),
    c("shell"),
  ],
  s: [
    { remote: "origin", branch: "main" },
    { remote: "origin", branch: "develop", pushDefault: "current", scope: "global" },
  ],
  refs: [...R, "git-push", "git-config"],
  run: (o) => {
    const sh = o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
    const remote = line(o, "remote", "origin", true);
    const br = line(o, "branch", "", true);
    if (!checkRefName(br, { branch: true }).ok) fail("aBadRef", { name: "branch", detail: "invalid name" });
    const sc = o.str("scope", "local") ?? "local";
    const pd = o.str("pushDefault", "simple") ?? "simple";
    const lines = [
      "# Upstream of one branch",
      gitLine(["push", "--set-upstream", remote, br], sh),
      gitLine(["branch", `--set-upstream-to=${remote}/${br}`, br], sh),
      "# the same, written as configuration",
      cfgLine("local", `branch.${br}.remote`, remote, sh),
      cfgLine("local", `branch.${br}.merge`, `refs/heads/${br}`, sh),
      "",
      "# Remove it",
      gitLine(["branch", "--unset-upstream", br], sh),
      "",
      `# Defaults (${sc})`,
      cfgLine(sc, "push.default", pd, sh),
    ];
    if (pd === "matching")
      lines.push(
        "# matching pushes every branch that exists on both sides: a surprise for most teams; simple is the default since Git 2.0",
      );
    if (o.bool("autoSetup", true))
      lines.push(cfgLine(sc, "push.autoSetupRemote", "true", sh), "# push.autoSetupRemote needs Git 2.37 or newer");
    return out(lines.join("\n"), "git-upstream.txt");
  },
});

const fetchCfg = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការកំណត់ Fetch របស់ Git Remote",
  ov: [
    "Generates remote.<name>.fetch configuration: all branches, one branch, tags, pull or merge request refs (GitHub, GitLab), plus fetch.prune and parallel fetch settings.",
    "បង្កើតការកំណត់ remote.<name>.fetch៖ គ្រប់ branch branch មួយ tag ref របស់ pull ឬ merge request (GitHub, GitLab) រួមទាំង fetch.prune និងការកំណត់ fetch ស្របគ្នា។",
  ],
  opts: [
    c("remote"),
    se(
      "what",
      ["all-branches", "single-branch", "tags", "github-pull-requests", "gitlab-merge-requests"],
      "all-branches",
      "Which refs the remote fetches.",
      "ref ណាមួយដែល remote ទាញយក។",
    ),
    c("branch"),
    bo("prune", true, "Add fetch.prune true.", "បន្ថែម fetch.prune true។"),
    nuParallel(),
    c("shell"),
  ],
  s: [
    { remote: "origin", what: "all-branches" },
    { remote: "origin", what: "github-pull-requests", parallel: 4 },
  ],
  refs: [...R, "git-fetch", "git-refspec"],
  run: (o) => {
    const sh = o.choice<Shell>("shell", ["bash", "powershell", "cmd"], "bash");
    const remote = line(o, "remote", "origin", true);
    const br = line(o, "branch", "main", true);
    const what = o.str("what", "all-branches") ?? "all-branches";
    const spec: Record<string, string> = {
      "all-branches": `+refs/heads/*:refs/remotes/${remote}/*`,
      "single-branch": `+refs/heads/${br}:refs/remotes/${remote}/${br}`,
      tags: "+refs/tags/*:refs/tags/*",
      "github-pull-requests": `+refs/pull/*/head:refs/remotes/${remote}/pr/*`,
      "gitlab-merge-requests": `+refs/merge-requests/*/head:refs/remotes/${remote}/mr/*`,
    };
    const key = `remote.${remote}.fetch`;
    const lines = [
      `# ${what}`,
      what === "all-branches" ? cfgLine("local", key, spec[what], sh) : gitLine(["config", "--local", "--add", key, spec[what]], sh),
    ];
    if (what === "single-branch") lines.splice(1, 1, gitLine(["config", "--local", key, spec[what]], sh));
    if (o.bool("prune", true)) lines.push(cfgLine("local", "fetch.prune", "true", sh));
    const par = o.int("parallel", 0, 0, 64);
    if (par > 0) lines.push(cfgLine("local", "fetch.parallel", String(par), sh), "# fetch.parallel needs Git 2.24 or newer");
    lines.push("", "# Check", gitLine(["config", "--get-all", key], sh), gitLine(["fetch", remote], sh));
    return out(lines.join("\n"), "git-fetch-config.txt");
  },
});
function nuParallel() {
  return {
    name: "parallel",
    type: "number" as const,
    default: 0,
    min: 0,
    max: 64,
    desc: ["Parallel fetch jobs (fetch.parallel); 0 = leave out.", "ការងារ fetch ស្របគ្នា (fetch.parallel); 0 = មិនដាក់។"] as const,
  };
}

const refspecGen = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Refspec របស់ Git",
  ov: [
    "Builds a refspec (+src:dst) for fetch or push, explains each part, checks both sides with the check-ref-format rules and shows the commands that use it.",
    "បង្កើត refspec (+src:dst) សម្រាប់ fetch ឬ push ពន្យល់ផ្នែកនីមួយៗ ពិនិត្យភាគីទាំងពីរតាមច្បាប់ check-ref-format និងបង្ហាញពាក្យបញ្ជាដែលប្រើវា។",
  ],
  opts: [
    tx(
      "src",
      "refs/heads/*",
      "Source ref or pattern (leave empty to delete the destination when pushing).",
      "ref ប្រភព ឬលំនាំ (ទុកទទេដើម្បីលុបគោលដៅពេល push)។",
    ),
    tx("dst", "refs/remotes/origin/*", "Destination ref or pattern.", "ref គោលដៅ ឬលំនាំ។"),
    bo("force", false, "Prefix + (update even when not a fast-forward).", "បុព្វបទ + (ធ្វើបច្ចុប្បន្នភាពទោះមិនមែន fast-forward)។"),
    c("remote"),
  ],
  s: [
    { src: "refs/heads/*", dst: "refs/remotes/origin/*", force: true },
    { src: "", dst: "refs/heads/old-feature", force: false },
  ],
  refs: [...R, "git-refspec"],
  run: (o) => {
    const src = line(o, "src");
    const dst = line(o, "dst");
    const remote = line(o, "remote", "origin", true);
    const spec = `${o.bool("force") && src ? "+" : ""}${src}:${dst}`;
    const bad = validateRefspec(spec);
    if (bad.length) fail("aBadRef", { name: "refspec", detail: bad[0].en });
    const r = parseRefspec(spec);
    const rows = [
      `Refspec : ${spec}`,
      `Kind    : ${r.kind === "delete" ? "delete the destination (push only)" : r.kind === "pattern" ? "pattern (one * on each side)" : "single ref"}`,
      `Force   : ${r.force ? "yes (+): updates even without fast-forward" : "no"}`,
      "",
      `${gitLabel("Fetch   ")}: git fetch ${remote} '${spec}'`,
      `${gitLabel("Push    ")}: git push ${remote} '${spec}'`,
      `${gitLabel("Config  ")}: git config --add remote.${remote}.fetch '${spec}'`,
    ];
    if (r.kind === "delete")
      rows.push("", "# Deleting a remote ref: preview first with git push --dry-run, then run it. Same as git push --delete.");
    return out(rows.join("\n"), "git-refspec.txt");
  },
});

const refspecParser = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគ Refspec របស់ Git",
  ov: [
    "Parses refspecs into force flag, source, destination and kind (single, pattern, delete) and explains what each does for fetch and push.",
    "វិភាគ refspec ទៅជា force ប្រភព គោលដៅ និងប្រភេទ (ទោល លំនាំ លុប) ហើយពន្យល់ថាវាធ្វើអ្វីសម្រាប់ fetch និង push។",
  ],
  opts: [inp("One refspec per line.", "refspec មួយក្នុងមួយបន្ទាត់។")],
  s: [
    { input: "+refs/heads/*:refs/remotes/origin/*\nmain:main" },
    { input: ":old-branch\nrefs/tags/v1.0:refs/tags/v1.0\n+HEAD:refs/heads/rescue" },
  ],
  refs: [...R, "git-refspec"],
  run: (_o, text) =>
    out(
      table(
        ["refspec", "force", "source", "destination", "kind"],
        readLines(text).map((l) => {
          const r = parseRefspec(l);
          return [l, r.force ? "+" : "-", r.src || "(none)", r.dst || (r.hasColon ? "(empty)" : "(same as source)"), r.kind];
        }),
      ),
      "git-refspec-parse.txt",
    ),
});

const refspecValidator = mk({
  kind: "parse",
  kh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ Refspec របស់ Git",
  ov: [
    "Validates refspecs against the reference name rules and the pattern rules (one asterisk per side, both sides alike) and lists every problem.",
    "ផ្ទៀងផ្ទាត់ refspec តាមច្បាប់ឈ្មោះ reference និងច្បាប់លំនាំ (មួយ * ក្នុងម្ខាង ទាំងពីរភាគីដូចគ្នា) ហើយរាយបញ្ហាទាំងអស់។",
  ],
  opts: [inp("One refspec per line.", "refspec មួយក្នុងមួយបន្ទាត់។")],
  s: [{ input: "+refs/heads/*:refs/remotes/origin/*\nmain:main" }, { input: "refs/heads/*:refs/remotes/origin/x\na b:c\nfoo..bar:baz\n:" }],
  refs: [...R, "git-refspec", "git-check-ref-format"],
  run: (_o, text) => {
    const res: string[] = [];
    for (const l of allLines(text)
      .map((x) => x.trim())
      .filter(Boolean)) {
      const p = validateRefspec(l);
      res.push(`${p.length ? gitLabel("INVALID") : gitLabel("OK").padEnd(7)} ${l}`, ...p.map((x) => `        ${x.en}`));
    }
    return out(res.join("\n"), "git-refspec-validate.txt");
  },
});

const tools: Record<string, GitTool> = {
  "git-remote-url-generator": urlGen,
  "git-remote-url-parser": parser,
  "git-remote-url-validator": validator,
  "git-remote-add-command-generator": viaCmd({
    sub: "remote",
    mode: "add",
    kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Remote Add",
    ov: [
      "Generates git remote add; credentials in the URL are removed and explained.",
      "បង្កើត git remote add៖ ព័ត៌មានសម្ងាត់ក្នុង URL ត្រូវបានលុប និងពន្យល់។",
    ],
    s: [
      { name: "origin", url: "https://github.com/example/app.git" },
      { name: "upstream", url: "git@github.com:original/app.git", fetch: true },
    ],
  }),
  "git-remote-remove-command-generator": viaCmd({
    sub: "remote",
    mode: "remove",
    kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Remote Remove",
    ov: [
      "Generates git remote remove with a preview of what is dropped, a config backup and the way back.",
      "បង្កើត git remote remove ជាមួយការមើលជាមុនអ្វីដែលត្រូវលុប ការបម្រុងទុកការកំណត់ និងវិធីត្រឡប់។",
    ],
    s: [{ name: "old-origin" }, { name: "fork", confirm: true }],
  }),
  "git-remote-rename-command-generator": viaCmd({
    sub: "remote",
    mode: "rename",
    kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Remote Rename",
    ov: [
      "Generates git remote rename, which also renames the remote-tracking branches.",
      "បង្កើត git remote rename ដែលប្តូរឈ្មោះ remote-tracking branch ផងដែរ។",
    ],
    s: [
      { name: "origin", newName: "upstream" },
      { name: "gh", newName: "github" },
    ],
  }),
  "git-remote-set-url-command-generator": viaCmd({
    sub: "remote",
    mode: "set-url",
    kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Git Remote Set-URL",
    ov: [
      "Generates git remote set-url (fetch, push-only, add or delete a URL) with credential stripping.",
      "បង្កើត git remote set-url (fetch, push ប៉ុណ្ណោះ បន្ថែម ឬលុប URL) ជាមួយការលុបព័ត៌មានសម្ងាត់។",
    ],
    s: [
      { name: "origin", url: "git@github.com:example/app.git" },
      { name: "origin", url: "git@backup.example.com:app.git", push: true },
    ],
  }),
  "git-remote-tracking-branch-generator": tracking,
  "git-upstream-configuration-generator": upstream,
  "git-remote-fetch-configuration-generator": fetchCfg,
  "git-refspec-generator": refspecGen,
  "git-refspec-parser": refspecParser,
  "git-refspec-validator": refspecValidator,
  ...remoteMoreTools,
};

export const remoteTools: Record<string, GitTool> = withRelated(tools);
