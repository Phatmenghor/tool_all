import { gitLabel } from "../core/kh-table";
/* Git Tools module auth (agent B): HTTPS tokens, credential helpers, provider SSH setup, troubleshooting and the security checklist. Part 2 of 2. */
import { parseConfig } from "../core/b-config";
import { bo, clean, destructive, fail, G, inp, mk, need, note, out, S, se, shellOf, table, tx, type GitTool } from "../core/b-kit";
import { rejectPrivate } from "../core/b-ssh";
import { val } from "../core/b-config-kit";

const SH = se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the commands are quoted for.", "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។");
const HOSTS: Record<
  string,
  { host: string; docs: string; sshHost: string; urlFmt: (org: string, repo: string) => string; keyPage: string; ok: string; note: string }
> = {
  github: {
    host: "github.com",
    docs: "github-ssh",
    sshHost: "git@github.com",
    urlFmt: (o, r) => `git@github.com:${o}/${r}.git`,
    keyPage: "GitHub: Settings > SSH and GPG keys > New SSH key",
    ok: "Hi <user>! You've successfully authenticated, but GitHub does not provide shell access.",
    note: "Port 22 blocked? Use Host ssh.github.com on port 443.",
  },
  gitlab: {
    host: "gitlab.com",
    docs: "gitlab-ssh",
    sshHost: "git@gitlab.com",
    urlFmt: (o, r) => `git@gitlab.com:${o}/${r}.git`,
    keyPage: "GitLab: Preferences > SSH Keys > Add new key (set an expiry date)",
    ok: "Welcome to GitLab, @<user>!",
    note: "Self-managed GitLab: replace gitlab.com with your host.",
  },
  bitbucket: {
    host: "bitbucket.org",
    docs: "bitbucket-docs",
    sshHost: "git@bitbucket.org",
    urlFmt: (o, r) => `git@bitbucket.org:${o}/${r}.git`,
    keyPage: "Bitbucket: Personal settings > SSH keys > Add key",
    ok: "authenticated via ssh key.",
    note: "Workspace access keys can be added per repository (read only).",
  },
  azure: {
    host: "ssh.dev.azure.com",
    docs: "azure-repos",
    sshHost: "git@ssh.dev.azure.com",
    urlFmt: (o, r) => `git@ssh.dev.azure.com:v3/${o}/${r}`,
    keyPage: "Azure DevOps: User settings > SSH public keys > New Key",
    ok: "remote: Shell access is not supported.",
    note: "Azure DevOps supports RSA keys only (ed25519 is refused). URL format: v3/<organization>/<project>/<repository>.",
  },
};

function providerSetup(kind: keyof typeof HOSTS, kh: string, ovEn: string, ovKh: string): GitTool {
  const h = HOSTS[kind];
  return mk({
    kind: "gen",
    refs:
      kind === "bitbucket"
        ? ["bitbucket-docs", "openssh-ssh-keygen"]
        : kind === "azure"
          ? ["azure-repos", "openssh-ssh-keygen"]
          : [h.docs, "openssh-ssh-keygen"],
    kh,
    ov: [ovEn, ovKh],
    opts: [
      tx(
        "org",
        kind === "azure" ? "myorg/myproject" : "my-org",
        kind === "azure" ? "Organization/project." : "Organization or user.",
        kind === "azure" ? "អង្គការ/គម្រោង។" : "អង្គការ ឬអ្នកប្រើ។",
      ),
      tx("repo", "my-repo", "Repository name (without .git).", "ឈ្មោះ repository (គ្មាន .git)។"),
      tx("email", "dara@example.com", "Comment for the key.", "មតិសម្រាប់គន្លឹះ។"),
      SH,
    ],
    s: [{}, { org: kind === "azure" ? "contoso/web" : "acme", repo: "shop", email: "sok@acme.example" }],
    run: (o) => {
      const org = S(o, "org", "my-org").trim();
      const repo = S(o, "repo", "my-repo")
        .trim()
        .replace(/\.git$/, "");
      if (!/^[A-Za-z0-9._/-]+$/.test(org) || !/^[A-Za-z0-9._-]+$/.test(repo))
        fail("bParse", { what: "org/repo", detail: "letters, digits, dot, dash and underscore only" });
      // Azure DevOps accepts RSA keys only (learn.microsoft.com, "Use SSH key authentication"); the other hosts take ed25519.
      const rsa = kind === "azure";
      const key = `~/.ssh/id_${rsa ? "rsa" : "ed25519"}_${kind}`;
      const parts = kind === "azure" ? org.split("/") : [org];
      const url =
        kind === "azure"
          ? h
              .urlFmt(`${parts[0]}/${parts[1] ?? "project"}`.replace(/\/.*\//, "/"), repo)
              .replace(/v3\/([^/]+)\/([^/]+)\/(.*)$/, "v3/$1/$2/$3")
          : h.urlFmt(org, repo);
      return out(
        [
          note(o, `1. Create a key for ${h.host} (on your machine)`),
          `ssh-keygen -t ${rsa ? "rsa -b 4096" : "ed25519"} -a 100 -C "${S(o, "email", "you@example.com").replace(/["\r\n]/g, "")}" -f ${key}`,
          "",
          note(o, "2. Load it into the agent"),
          'eval "$(ssh-agent -s)"',
          `ssh-add ${key}`,
          "",
          note(o, `3. Add the PUBLIC key at: ${h.keyPage}`),
          shellOf(o) === "powershell" ? `Get-Content ${key}.pub` : `cat ${key}.pub`,
          "",
          note(o, "4. Config (~/.ssh/config)"),
          `Host ${h.host}`,
          `    HostName ${h.host}`,
          "    User git",
          `    IdentityFile ${key}`,
          "    IdentitiesOnly yes",
          "",
          note(o, "5. First connection: compare the fingerprint it shows with the one in the official documentation before typing yes"),
          `ssh -T ${h.sshHost}`,
          note(o, `   expected: ${h.ok}`),
          "",
          note(o, "6. Use SSH remotes"),
          `git clone ${url}`,
          G(o, "remote", "set-url", "origin", url),
          "",
          note(o, h.note),
        ].join("\n"),
        `${kind}-ssh.sh`,
        {},
      );
    },
  });
}

export const authMore: Record<string, GitTool> = {
  "git-https-authentication-configuration-generator": mk({
    kind: "gen",
    sensitive: true,
    refs: ["git-credential", "github-pat"],
    kh: "កម្មវិធីបង្កើតការកំណត់ HTTPS Authentication",
    ov: [
      "Sets up HTTPS access to a Git host: a clean remote URL (no credentials in it), a credential helper and the token as the password. A token is never typed into this tool.",
      "រៀបចំការចូល HTTPS ទៅម៉ាស៊ីន Git៖ URL remote ស្អាត (គ្មាន credential ក្នុងវា) credential helper និង token ជាពាក្យសម្ងាត់។ token មិនត្រូវបានវាយបញ្ចូលក្នុងឧបករណ៍នេះទេ។",
    ],
    opts: [
      se("provider", ["github", "gitlab", "bitbucket", "azure"], "github", "Git host.", "ម៉ាស៊ីន Git។"),
      tx("path", "my-org/my-repo.git", "Repository path.", "ផ្លូវ repository។"),
      tx("username", "", "Your user name on the host (optional; some hosts need it).", "ឈ្មោះអ្នកប្រើរបស់អ្នកលើម៉ាស៊ីន (ជម្រើស ម៉ាស៊ីនខ្លះត្រូវការ)។"),
      se("helper", ["manager", "osxkeychain", "libsecret", "cache"], "manager", "Where the token is stored.", "កន្លែងដែល token ត្រូវបានរក្សា។"),
      SH,
    ],
    s: [{}, { provider: "gitlab", path: "team/app.git", username: "dara", helper: "cache" }],
    run: (o) => {
      const h = HOSTS[S(o, "provider", "github")];
      const p = val(o, "path", "my-org/my-repo.git");
      if (/@|:\/\//.test(p))
        fail("bParse", { what: "path", detail: "give only org/repo.git: credentials and full URLs do not belong here" });
      const host = h.host.replace("ssh.dev.azure.com", "dev.azure.com");
      const user = val(o, "username");
      if (/[:@/\s]/.test(user)) fail("bParse", { what: "username", detail: "the user name may not contain : @ / or spaces" });
      const helper = S(o, "helper", "manager");
      return out(
        [
          note(o, "1. Clean URL (no user:password in it: it would end up in .git/config and shell history)"),
          G(o, "remote", "set-url", "origin", `https://${host}/${p}`),
          "",
          note(o, "2. Remember the credential in a safe store"),
          G(o, "config", "--global", "credential.helper", helper === "cache" ? "cache --timeout=3600" : helper),
          ...(user ? [G(o, "config", "--global", `credential.https://${host}.username`, user)] : []),
          "",
          note(
            o,
            "3. First push or fetch asks for a password: paste a personal access token (not your account password, hosts removed password logins)",
          ),
          G(o, "fetch"),
          "",
          note(o, "Create the token with the minimum scope and an expiry date; see the personal access token guide tool."),
          note(o, "A token is a password: never put it in a URL, a script, a screenshot or a chat."),
        ].join("\n"),
        "https-auth.sh",
        {},
      );
    },
  }),

  "git-personal-access-token-setup-guide": mk({
    kind: "gen",
    refs: ["github-pat", "git-credential"],
    kh: "មគ្គុទ្ទេសក៍រៀបចំ Personal Access Token",
    ov: [
      "Where and how to create a least-privilege personal access token on GitHub, GitLab, Bitbucket or Azure DevOps, which scopes to pick, how to store it, and what to do if it leaks. It never asks for the token.",
      "កន្លែង និងរបៀបបង្កើត personal access token សិទ្ធិតិចបំផុតលើ GitHub, GitLab, Bitbucket ឬ Azure DevOps ជ្រើស scope អ្វី រក្សាទុកវាយ៉ាងដូចម្តេច និងអ្វីត្រូវធ្វើបើវាលេចធ្លាយ។ វាមិនសុំ token ទេ។",
    ],
    opts: [
      se("provider", ["github", "gitlab", "bitbucket", "azure"], "github", "Git host.", "ម៉ាស៊ីន Git។"),
      se("use", ["clone-push", "read-only", "ci"], "clone-push", "What the token is for.", "អ្វីដែល token សម្រាប់។"),
    ],
    s: [{}, { provider: "gitlab", use: "ci" }],
    run: (o) => {
      const p = S(o, "provider", "github");
      const use = S(o, "use", "clone-push");
      const where: Record<string, string> = {
        github: "Settings > Developer settings > Personal access tokens > Fine-grained tokens",
        gitlab: "Preferences > Access tokens (or a project/group access token for CI)",
        bitbucket: "Repository or workspace settings > Access tokens (app passwords are being retired)",
        azure: "User settings > Personal access tokens",
      };
      const scope: Record<string, Record<string, string>> = {
        github: {
          "clone-push": "Repository access: only the repositories you need; Permissions: Contents = Read and write",
          "read-only": "Contents = Read-only",
          ci: "Prefer the built-in GITHUB_TOKEN or a deploy key; if a PAT is needed: fine-grained, one repository, Contents read",
        },
        gitlab: {
          "clone-push": "read_repository + write_repository",
          "read-only": "read_repository",
          ci: "A project access token with role Reporter and read_repository (CI jobs also have CI_JOB_TOKEN)",
        },
        bitbucket: { "clone-push": "Repository: Read + Write", "read-only": "Repository: Read", ci: "Repository access token, Read" },
        azure: {
          "clone-push": "Code: Read & write",
          "read-only": "Code: Read",
          ci: "Code: Read (and the pipeline's own System.AccessToken where possible)",
        },
      };
      return out(
        [
          `Token for ${p} (${use})`,
          "",
          `1. Create it: ${where[p]}`,
          `2. Scopes: ${scope[p][use]}`,
          "3. Expiry: choose the shortest that works (30 to 90 days); put a reminder in your calendar",
          "4. Copy it once (it is shown only once) and paste it only into the Git password prompt or your secret manager",
          "",
          "Store it",
          "  - Git Credential Manager / keychain / libsecret via credential.helper (see the HTTPS authentication tool)",
          "  - CI: a masked, protected secret variable; never committed, never echoed",
          "",
          "Never",
          "  - in a remote URL (https://token@host/...), a .gitconfig, a script or an issue",
          "  - a token with write access when read is enough",
          "",
          "If it leaked",
          "  1. revoke it on the host immediately",
          "  2. create a new one with a smaller scope",
          "  3. git credential reject (see the credential cleanup tool) and check the audit log for use",
          "  4. if it was committed: rotate first, then clean the history",
        ].join("\n"),
        "token-guide.txt",
        {},
      );
    },
  }),

  "git-credential-manager-configuration-generator": mk({
    kind: "gen",
    sensitive: true,
    refs: ["git-credential", "git-config"],
    kh: "កម្មវិធីបង្កើតការកំណត់ Git Credential Manager",
    ov: [
      "Configures Git Credential Manager (GCM): install/configure, credential store (Windows Credential Manager, macOS keychain, Secret Service, GPG pass, cache), browser or device-code sign-in, per-host options.",
      "កំណត់ Git Credential Manager (GCM)៖ ដំឡើង/កំណត់ ឃ្លាំងព័ត៌មានសម្គាល់ (Windows Credential Manager, macOS keychain, Secret Service, GPG pass, cache) ការចូលតាម browser ឬ device-code ជម្រើសតាមម៉ាស៊ីន។",
    ],
    opts: [
      se("os", ["windows", "macos", "linux"], "windows", "Your system.", "ប្រព័ន្ធរបស់អ្នក។"),
      se(
        "store",
        ["default", "wincredman", "dpapi", "keychain", "secretservice", "gpg", "cache", "plaintext"],
        "default",
        "credential.credentialStore (plaintext is not recommended).",
        "credential.credentialStore (plaintext មិនណែនាំ)។",
      ),
      bo(
        "device",
        false,
        "Headless machine: device-code / terminal prompts (credential.guiPrompt=false).",
        "ម៉ាស៊ីនគ្មានអេក្រង់៖ device-code / ស្នើក្នុង terminal (credential.guiPrompt=false)។",
      ),
      SH,
    ],
    s: [{}, { os: "linux", store: "secretservice", device: true }],
    run: (o) => {
      const st = S(o, "store", "default");
      return out(
        [
          ...(st === "plaintext"
            ? [note(o, "WARNING: plaintext stores tokens UNENCRYPTED on disk. Use only for throw-away containers."), ""]
            : []),
          note(
            o,
            "1. Install GCM: Windows installer for Git for Windows includes it; macOS: brew install --cask git-credential-manager; Linux: the .deb/.tar.gz from the project's releases",
          ),
          note(o, "2. Register it"),
          "git-credential-manager configure",
          G(o, "config", "--global", "credential.helper", "manager"),
          ...(st !== "default" ? [G(o, "config", "--global", "credential.credentialStore", st)] : []),
          ...(o.bool("device")
            ? [
                G(o, "config", "--global", "credential.guiPrompt", "false"),
                G(o, "config", "--global", "credential.gitHubAuthModes", "device pat"),
              ]
            : []),
          "",
          note(o, "3. Check what it uses"),
          "git-credential-manager diagnose",
          G(o, "config", "--show-origin", "--get-all", "credential.helper"),
          "",
          note(o, "Sign out of a host"),
          "# then type: protocol=https, host=<host>, and an empty line",
          "git-credential-manager erase",
        ].join("\n"),
        "gcm.sh",
        {},
      );
    },
  }),

  "git-credential-helper-inspector": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ["git-credential", "git-credential-store"],
    kh: "កម្មវិធីត្រួតពិនិត្យ Credential Helper Git",
    ov: [
      "Reads the output of git config --show-origin --get-all credential.helper (or a config file) and shows the helpers in order, where each is set, which store they use and the risky ones (store = plain text).",
      "អានលទ្ធផលនៃ git config --show-origin --get-all credential.helper (ឬឯកសារ config) ហើយបង្ហាញ helper តាមលំដាប់ កន្លែងដែលនីមួយៗត្រូវបានកំណត់ ឃ្លាំងដែលវាប្រើ និង helper ហានិភ័យ (store = អត្ថបទធម្មតា)។",
    ],
    opts: [
      inp(
        "Output of: git config --show-origin --get-regexp credential   (or a pasted config).",
        "លទ្ធផលនៃ៖ git config --show-origin --get-regexp credential (ឬ config ដែលបានបិទភ្ជាប់)។",
      ),
    ],
    s: [
      {
        input:
          "file:/etc/gitconfig\tcredential.helper=manager\nfile:/home/dara/.gitconfig\tcredential.helper=store\nfile:.git/config\tcredential.https://git.corp.example.helper=cache --timeout=900\n",
      },
      { input: '[credential]\n\thelper = osxkeychain\n[credential "https://github.com"]\n\tusername = dara\n' },
    ],
    run: (_o, text) => {
      const t = clean(need(text));
      const rows: string[][] = [];
      const lines = t.split("\n").filter((l) => /\tcredential\./.test(l) || /^(file|command|standard input|blob):/.test(l));
      if (lines.length) {
        for (const l of lines) {
          const [origin, kv] = l.split("\t");
          const i = (kv ?? "").indexOf("=");
          if (i > 0) rows.push([origin.replace(/^file:/, ""), kv.slice(0, i), kv.slice(i + 1)]);
        }
      } else
        for (const e of parseConfig(t).entries.filter((x) => x.section === "credential"))
          rows.push(["(pasted)", `credential${e.sub ? `.${e.sub}` : ""}.${e.key}`, e.value ?? ""]);
      const risk = (k: string, v: string): string =>
        /helper$/.test(k)
          ? /^store\b/.test(v)
            ? "plain text file ~/.git-credentials"
            : /^cache\b/.test(v)
              ? "memory only, forgotten after the timeout"
              : /^(manager|manager-core|osxkeychain|libsecret|wincred)$/.test(v)
                ? gitLabel("OS secure store")
                : v.startsWith("!")
                  ? "runs a shell command"
                  : "custom helper"
          : /usehttppath$/.test(k)
            ? "separate credentials per repository path"
            : "";
      const table2 = rows.map(([o, k, v]) => [o, k, v.replace(/\/\/[^/@\s]+:[^/@\s]+@/g, "//***@"), risk(k, v)]);
      if (!table2.length) return out("No credential settings found in the pasted text.", "credential-helpers.txt", { settings: 0 });
      const helpers = rows.filter(([, k]) => /helper$/.test(k));
      return out(
        [
          table(["Origin", "Setting", "Value", "Meaning"], table2),
          "",
          helpers.length > 1
            ? "Several helpers: git asks them in order (system, global, local; within a file top to bottom) until one answers; the first one that has no entry is skipped and every one is told to store/erase."
            : "",
          helpers.some(([, , v]) => /^store/.test(v))
            ? "WARNING: store keeps passwords unencrypted. Move to manager/osxkeychain/libsecret."
            : "",
          "",
          'Reset a helper chain for one host: git config credential.<host-url>.helper "" (an empty value clears the earlier ones).',
        ]
          .filter((x) => x !== "")
          .join("\n"),
        "credential-helpers.txt",
        { settings: rows.length },
      );
    },
  }),

  "git-credential-cleanup-guide": mk({
    kind: "gen",
    sensitive: true,
    refs: ["git-credential", "git-credential-store"],
    kh: "មគ្គុទ្ទេសក៍សម្អាត Credential Git",
    ov: [
      "Removes a saved Git credential (after rotating a token or changing account) from the credential helper, the OS store or ~/.git-credentials. File deletion is shown only after you confirm and with a backup.",
      "លុប credential Git ដែលបានរក្សាទុក (ក្រោយប្តូរ token ឬប្តូរគណនី) ពី credential helper ឃ្លាំង OS ឬ ~/.git-credentials។ ការលុបឯកសារត្រូវបានបង្ហាញបន្ទាប់ពីអ្នកបញ្ជាក់ និងជាមួយការបម្រុង។",
    ],
    opts: [
      tx("host", "github.com", "Host whose credential to forget.", "ម៉ាស៊ីនដែលត្រូវភ្លេច credential។"),
      se("os", ["windows", "macos", "linux"], "macos", "Your system.", "ប្រព័ន្ធរបស់អ្នក។"),
      bo(
        "confirm",
        false,
        "I understand: show the command that deletes ~/.git-credentials.",
        "ខ្ញុំយល់ហើយ៖ បង្ហាញពាក្យបញ្ជាដែលលុប ~/.git-credentials។",
      ),
      SH,
    ],
    s: [{}, { host: "gitlab.com", os: "windows", confirm: true }],
    run: (o) => {
      const host = S(o, "host", "github.com").trim();
      if (!/^[A-Za-z0-9.-]+(:\d+)?$/.test(host)) fail("bParse", { what: "host", detail: "expected a host name such as github.com" });
      const os = S(o, "os", "macos");
      return out(
        [
          note(o, "0. If the token may have leaked: revoke it on the host FIRST."),
          "",
          note(o, "1. Ask git to forget it through the configured helper (works for every helper)"),
          shellOf(o) === "bash"
            ? `printf 'protocol=https\\nhost=${host}\\n\\n' | git credential reject`
            : note(o, `run git credential reject, then type: protocol=https  host=${host}  and an empty line`),
          "",
          note(o, "2. OS specific store"),
          os === "macos"
            ? `security delete-internet-password -s ${host}`
            : os === "windows"
              ? `cmdkey /delete:git:https://${host}`
              : `secret-tool clear protocol https host ${host}`,
          "",
          note(o, "3. Git Credential Manager"),
          "git-credential-manager erase",
          "",
          destructive({
            warn: "Deletes ~/.git-credentials, which holds every credential saved by credential.helper=store.",
            preview: ["ls -l ~/.git-credentials", `grep -c '${host}' ~/.git-credentials`],
            backup: ["cp ~/.git-credentials ~/.git-credentials.bak  # contains secrets: delete the copy after you are done"],
            command: ["rm ~/.git-credentials"],
            confirm: o.bool("confirm"),
          }),
          "",
          note(o, "4. Next fetch/push asks for the new token"),
        ].join("\n"),
        "credential-cleanup.sh",
        {},
      );
    },
  }),

  "git-deploy-key-configuration-generator": mk({
    kind: "gen",
    refs: ["github-ssh", "openssh-ssh-config"],
    kh: "កម្មវិធីបង្កើតការកំណត់ Deploy Key",
    ov: [
      "A deploy key for one repository (CI or a server): key per repository, read-only by default, an SSH Host alias, and the clone command. The key is generated on your machine.",
      "deploy key សម្រាប់ repository មួយ (CI ឬម៉ាស៊ីនបម្រើ)៖ គន្លឹះមួយក្នុងមួយ repository សម្រាប់អានតែប៉ុណ្ណោះតាមលំនាំដើម alias Host SSH និងពាក្យបញ្ជា clone។ គន្លឹះត្រូវបានបង្កើតនៅលើម៉ាស៊ីនរបស់អ្នក។",
    ],
    opts: [
      se("provider", ["github", "gitlab", "bitbucket"], "github", "Git host.", "ម៉ាស៊ីន Git។"),
      tx("repo", "org/project", "Repository (org/name).", "repository (org/name)។"),
      bo(
        "write",
        false,
        "The key needs write access (tick Allow write access when adding it). Prefer read-only.",
        "គន្លឹះត្រូវការសិទ្ធិសរសេរ។ ណែនាំអានតែប៉ុណ្ណោះ។",
      ),
      SH,
    ],
    s: [{}, { provider: "gitlab", repo: "team/app", write: true }],
    run: (o) => {
      const h = HOSTS[S(o, "provider", "github")];
      const repo = S(o, "repo", "org/project").replace(/\.git$/, "");
      if (!/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(repo)) fail("bParse", { what: "repo", detail: "expected org/name" });
      const name = repo.replace("/", "_");
      const alias = `${h.host}-${name}`;
      return out(
        [
          note(o, "1. Create a dedicated key (no passphrase is typical for unattended use: keep the file private and read-only)"),
          `ssh-keygen -t ed25519 -a 100 -C "deploy-${name}" -f ~/.ssh/deploy_${name} -N ""`,
          "",
          note(
            o,
            `2. Add the PUBLIC key (~/.ssh/deploy_${name}.pub) to the repository: ${h.keyPage.replace(/Settings.*|Preferences.*|Personal settings.*/, "repository Settings > Deploy keys")}`,
          ),
          note(o, o.bool("write") ? "   tick: Allow write access (only if the job really pushes)" : "   leave write access OFF"),
          "",
          note(o, "3. ~/.ssh/config on the server"),
          `Host ${alias}`,
          `    HostName ${h.host}`,
          "    User git",
          `    IdentityFile ~/.ssh/deploy_${name}`,
          "    IdentitiesOnly yes",
          "",
          note(o, "4. Use it"),
          `git clone git@${alias}:${repo}.git`,
          "",
          note(
            o,
            "5. In CI, store the private key as a masked secret; never commit it. Rotate it by deleting the deploy key and creating a new one.",
          ),
        ].join("\n"),
        "deploy-key.sh",
        {},
      );
    },
  }),

  "git-github-ssh-setup-generator": providerSetup(
    "github",
    "កម្មវិធីបង្កើតការរៀបចំ SSH សម្រាប់ GitHub",
    "Complete SSH setup for GitHub: key, agent, adding the key, config, first-connection check, SSH remote URLs and the port 443 fallback.",
    "ការរៀបចំ SSH ពេញលេញសម្រាប់ GitHub៖ គន្លឹះ agent បន្ថែមគន្លឹះ config ការពិនិត្យការតភ្ជាប់ដំបូង URL remote SSH និងជម្រើស port 443។",
  ),
  "git-gitlab-ssh-setup-generator": providerSetup(
    "gitlab",
    "កម្មវិធីបង្កើតការរៀបចំ SSH សម្រាប់ GitLab",
    "Complete SSH setup for GitLab (gitlab.com or self-managed): key, agent, adding the key with an expiry, config, test and SSH remotes.",
    "ការរៀបចំ SSH ពេញលេញសម្រាប់ GitLab (gitlab.com ឬគ្រប់គ្រងដោយខ្លួនឯង)៖ គន្លឹះ agent បន្ថែមគន្លឹះជាមួយការផុតកំណត់ config សាកល្បង និង remote SSH។",
  ),
  "git-bitbucket-ssh-setup-generator": providerSetup(
    "bitbucket",
    "កម្មវិធីបង្កើតការរៀបចំ SSH សម្រាប់ Bitbucket",
    "Complete SSH setup for Bitbucket Cloud: key, agent, adding the key, config, test and SSH remotes.",
    "ការរៀបចំ SSH ពេញលេញសម្រាប់ Bitbucket Cloud៖ គន្លឹះ agent បន្ថែមគន្លឹះ config សាកល្បង និង remote SSH។",
  ),
  "git-azure-devops-ssh-setup-generator": providerSetup(
    "azure",
    "កម្មវិធីបង្កើតការរៀបចំ SSH សម្រាប់ Azure DevOps",
    "SSH setup for Azure DevOps: key, agent, adding the key, config and the v3 clone URL format. Azure DevOps accepts RSA keys only.",
    "ការរៀបចំ SSH សម្រាប់ Azure DevOps៖ គន្លឹះ agent បន្ថែមគន្លឹះ config និងទម្រង់ URL clone v3 ជាមួយចំណាំប្រភេទគន្លឹះដែលគាំទ្រ។",
  ),

  "git-authentication-troubleshooting-tool": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ["git-http-ssl", "openssh-ssh-config", "git-credential"],
    kh: "ឧបករណ៍ដោះស្រាយបញ្ហា Authentication Git",
    ov: [
      "Paste a Git or SSH error message: it is matched to the usual causes with the commands to diagnose and fix each (permission denied, host key changed, token rejected, certificate problems, blocked port ...).",
      "បិទភ្ជាប់សារកំហុស Git ឬ SSH៖ វាត្រូវបានផ្គូផ្គងទៅមូលហេតុទូទៅ ជាមួយពាក្យបញ្ជាដើម្បីវិនិច្ឆ័យ និងជួសជុលនីមួយៗ (permission denied, host key ផ្លាស់ប្តូរ, token ត្រូវបានបដិសេធ, បញ្ហាវិញ្ញាបនបត្រ, port ត្រូវបានរារាំង ...)។",
    ],
    limPlus: [
      "Pattern matching on common messages: an unusual error may match nothing. Secrets in the pasted text are masked in the output.",
      "ការផ្គូផ្គងលំនាំលើសារទូទៅ៖ កំហុសមិនធម្មតាអាចមិនផ្គូផ្គងអ្វីទេ។ អាថ៌កំបាំងក្នុងអត្ថបទដែលបានបិទភ្ជាប់ត្រូវបានបិទបាំងក្នុងលទ្ធផល។",
    ],
    opts: [inp("The error output (several lines are fine).", "លទ្ធផលកំហុស (ច្រើនបន្ទាត់បាន)។")],
    s: [
      { input: "git@github.com: Permission denied (publickey).\nfatal: Could not read from remote repository.\n" },
      {
        input:
          "fatal: unable to access 'https://git.corp.example/app.git/': SSL certificate problem: unable to get local issuer certificate",
      },
    ],
    run: (_o, text) => {
      const raw = clean(need(text));
      rejectPrivate(raw);
      const t = raw
        .replace(/(\/\/)([^/@\s:]+):([^/@\s]+)@/g, "$1$2:***@")
        .replace(/\b(gh[pousr]_|github_pat_|glpat-)[A-Za-z0-9_-]+/g, "$1***");
      const R: { re: RegExp; title: string; steps: string[] }[] = [
        {
          re: /Permission denied \(publickey/i,
          title: "SSH key not accepted",
          steps: [
            "ssh -vT git@<host>        # look for 'Offering public key' and 'Authentication succeeded'",
            "ssh-add -l                 # is a key loaded?",
            "ssh-keygen -lf ~/.ssh/<key>.pub   # compare with the fingerprint in your account's SSH keys",
            "Check the key is added to YOUR account and that ~/.ssh/config points IdentityFile at it (IdentitiesOnly yes)",
            "Wrong user in the URL? It must be git@<host>, not your account name",
          ],
        },
        {
          re: /REMOTE HOST IDENTIFICATION HAS CHANGED|Host key verification failed/i,
          title: "Host key changed or unknown",
          steps: [
            "Do NOT just delete the line. A changed key can be a server rebuild OR an attack.",
            "Compare the new fingerprint with the host's official documentation: ssh-keyscan -t ed25519 <host> | ssh-keygen -lf -",
            "If it matches, remove the old entry: ssh-keygen -R <host>",
            "Then connect again and accept the verified key",
          ],
        },
        {
          re: /Could not resolve hostname|Name or service not known|nodename nor servname/i,
          title: "Host name does not resolve",
          steps: [
            "Check the spelling of the host / Host alias in ~/.ssh/config",
            "ssh -G <alias> | grep -i hostname",
            "nslookup <host>   # DNS or VPN problem?",
          ],
        },
        {
          re: /Connection timed out|Connection refused|Network is unreachable|Operation timed out/i,
          title: "Cannot reach the server",
          steps: [
            "Is a firewall or VPN blocking port 22? Test: nc -vz <host> 22",
            "GitHub: SSH over HTTPS port: ssh -T -p 443 git@ssh.github.com (Host github.com / HostName ssh.github.com / Port 443)",
            "Corporate proxy: ProxyCommand/ProxyJump in ~/.ssh/config, or use HTTPS remotes",
          ],
        },
        {
          re: /Repository not found|does not appear to be a git repository|not found\./i,
          title: "Repository not found or no access",
          steps: [
            "Check the URL spelling and the org/user name",
            "A private repository answers 'not found' when you are not signed in as someone with access: git config --get remote.origin.url; ssh -T / git ls-remote",
            "Are you using the right account (several accounts: use Host aliases)?",
          ],
        },
        {
          re: /Authentication failed|Invalid username or password|Support for password authentication was removed|HTTP Basic: Access denied|returned error: 40[13]/i,
          title: "HTTPS login rejected",
          steps: [
            "Hosts no longer accept account passwords: use a personal access token as the password",
            "Token expired or missing scope? create a new one (see the token guide tool)",
            "Old saved credential: git credential reject (see the credential cleanup tool)",
            "403 on push but fetch works: the token lacks write access or the branch is protected",
          ],
        },
        {
          re: /SSL certificate problem|self[- ]signed certificate|unable to get local issuer certificate|certificate verify failed/i,
          title: "Certificate not trusted",
          steps: [
            "Find who signs the certificate: openssl s_client -showcerts -connect <host>:443 </dev/null",
            "Company proxy re-signing traffic? add the company root CA: git config --global http.sslCAInfo <path-to-ca.pem> (Windows: git config --global http.sslBackend schannel)",
            "Private/self-signed server: add its CA the same way, per host: http.https://<host>/.sslCAInfo",
            "LAST RESORT ONLY (insecure, for one throw-away test, one host, then remove it): git config --local http.https://<host>/.sslVerify false",
          ],
        },
        {
          re: /Bad owner or permissions|UNPROTECTED PRIVATE KEY FILE|Permissions .* are too open/i,
          title: "SSH file permissions too open",
          steps: [
            "chmod 700 ~/.ssh && chmod 600 ~/.ssh/config ~/.ssh/<private-key>",
            'Windows: icacls <file> /inheritance:r /grant:r "%USERNAME%:F"',
          ],
        },
        {
          re: /Too many authentication failures/i,
          title: "ssh offered too many keys",
          steps: [
            "Add IdentitiesOnly yes and one IdentityFile to the Host block in ~/.ssh/config",
            "ssh -o IdentitiesOnly=yes -i ~/.ssh/<key> -T git@<host>",
          ],
        },
        {
          re: /no matching host key type found|no mutual signature|sign_and_send_pubkey|Unable to negotiate/i,
          title: "Algorithm mismatch (old server or new OpenSSH)",
          steps: [
            "ssh -vT git@<host>   # read which algorithms are offered",
            "Prefer upgrading the server. For one old host only: PubkeyAcceptedAlgorithms +ssh-rsa / HostKeyAlgorithms +ssh-rsa in its Host block (not Host *)",
          ],
        },
        {
          re: /dubious ownership/i,
          title: "Repository owned by another user",
          steps: [
            "git config --global --add safe.directory <path>   (see the safe directory tool)",
            "Better: fix the owner (chown) when you can",
          ],
        },
        {
          re: /could not read Username|terminal prompts disabled/i,
          title: "Git cannot ask for credentials here",
          steps: [
            "Configure a credential helper (see the credential manager tool) or use SSH",
            "In CI use a token from a secret variable via the platform's checkout step",
          ],
        },
        {
          re: /invalid format|Load key .*: (invalid|error)|libcrypto/i,
          title: "Key file unreadable",
          steps: [
            "The file may be damaged, have Windows line endings, or lack the final newline",
            "ssh-keygen -y -f <key>   # prints the public key if the private key is intact",
          ],
        },
      ];
      const hits = R.filter((r) => r.re.test(t));
      if (!hits.length)
        return out(
          [
            "No known pattern matched.",
            "",
            "Next steps",
            "  1. GIT_TRACE=1 GIT_CURL_VERBOSE=1 git fetch   (HTTPS)  or  ssh -vvT git@<host>   (SSH)",
            "  2. git remote -v   # is the URL what you expect?",
            "  3. Search the exact message with the host's status page and documentation",
          ].join("\n"),
          "auth-diagnosis.txt",
          { matches: 0 },
        );
      return out(hits.map((h) => `${h.title}\n${h.steps.map((s) => `  - ${s}`).join("\n")}`).join("\n\n"), "auth-diagnosis.txt", {
        matches: hits.length,
      });
    },
  }),

  "git-authentication-security-checklist": mk({
    kind: "gen",
    refs: ["github-ssh", "git-credential", "openssh-ssh-keygen"],
    kh: "បញ្ជីត្រួតពិនិត្យសុវត្ថិភាព Authentication Git",
    ov: [
      "A Markdown checklist for secure Git access: keys, tokens, credential storage, host key checks, signing, CI secrets and incident steps, tailored to what you use.",
      "បញ្ជីត្រួតពិនិត្យ Markdown សម្រាប់ការចូល Git ដោយសុវត្ថិភាព៖ គន្លឹះ token ការរក្សាទុក credential ការពិនិត្យ host key ការចុះហត្ថលេខា ការសម្ងាត់ CI និងជំហានឧប្បត្តិហេតុ ប្រែប្រួលតាមអ្វីដែលអ្នកប្រើ។",
    ],
    opts: [
      bo("ssh", true, "You use SSH keys.", "អ្នកប្រើគន្លឹះ SSH។"),
      bo("https", true, "You use HTTPS with tokens.", "អ្នកប្រើ HTTPS ជាមួយ token។"),
      bo("ci", true, "CI/CD or servers pull code.", "CI/CD ឬម៉ាស៊ីនបម្រើទាញកូដ។"),
      bo("signing", false, "You sign commits.", "អ្នកចុះហត្ថលេខា commit។"),
    ],
    s: [{}, { ssh: false, https: true, ci: false, signing: true }],
    run: (o) => {
      const c = (x: string) => `- [ ] ${x}`;
      const L = ["# Git authentication security checklist", ""];
      if (o.bool("ssh", true))
        L.push(
          "## SSH keys",
          c("ed25519 (or RSA 3072+) keys only; no DSA, no RSA 1024/2048"),
          c("Every private key has a passphrase and permissions 600"),
          c("One key per device, never copied between machines"),
          c("Keys loaded through ssh-agent with a lifetime (ssh-add -t)"),
          c("Old and unused keys removed from your accounts"),
          c("Host key fingerprint checked against the official page on first connect"),
          c("No StrictHostKeyChecking no, no ForwardAgent yes for Host *"),
          "",
        );
      if (o.bool("https", true))
        L.push(
          "## HTTPS and tokens",
          c("Fine-grained tokens with the least scope and an expiry date"),
          c("Stored in a credential helper (manager / keychain / libsecret), not in plain text"),
          c("No token or password in any remote URL (git remote -v shows none)"),
          c("Two-factor authentication enabled on the account"),
          "",
        );
      if (o.bool("ci", true))
        L.push(
          "## CI and servers",
          c("Deploy keys or short-lived job tokens, one per repository, read-only unless needed"),
          c("Secrets stored as masked variables, never printed (set +x)"),
          c("Different credentials for CI and humans; rotate on staff change"),
          "",
        );
      if (o.bool("signing"))
        L.push(
          "## Commit signing",
          c("Signing key (SSH or GPG) is separate from the login key where possible"),
          c("Public signing key uploaded; commits show Verified"),
          "",
        );
      L.push(
        "## Hygiene",
        c("git config --global credential.helper is a secure store (not 'store')"),
        c("No secrets in the repository or its history (run a secret scan)"),
        c("http.sslVerify was never switched off"),
        c("Know the steps if a key or token leaks (below)"),
        "",
        "## If a key or token leaks",
        c("Revoke it on the host immediately"),
        c("Create a new one with a smaller scope"),
        c("Check the audit / security log for use"),
        c("If it was committed: rotate first, then remove from history"),
        c("Tell the team and record what happened"),
      );
      return out(L.join("\n"), "auth-checklist.md", {}, "text/markdown");
    },
  }),
};
