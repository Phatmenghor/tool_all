/* Git Tools module auth (agent B): SSH keys, SSH config, agent, known_hosts and host aliases. Part 1 of 2. SSH tools never accept or show private keys. */
import { SAMPLE_KNOWN_HOSTS, SAMPLE_PUBKEY, SAMPLE_SSH_CONFIG } from "../core/b-samples";
import { parseKnownHosts, parsePubKey, randomart, rejectPrivate } from "../core/b-ssh";
import {
  bo,
  clean,
  fail,
  G,
  inp,
  listOpt,
  mk,
  need,
  note,
  nu,
  out,
  rawPath,
  S,
  section,
  se,
  shellOf,
  table,
  ta,
  tx,
  withDefaults,
  withRelated,
  type GitTool,
} from "../core/b-kit";
import { authMore } from "./auth-more";

export const SSHK = ["openssh-ssh-keygen", "openssh-ssh-config"] as const;
const SH = se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the commands are quoted for.", "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។");
export const PROVIDERS: Record<string, { host: string; user: string; docs: string; test: string }> = {
  github: { host: "github.com", user: "git", docs: "github-ssh", test: "Hi <user>! You've successfully authenticated" },
  gitlab: { host: "gitlab.com", user: "git", docs: "gitlab-ssh", test: "Welcome to GitLab, @<user>!" },
  bitbucket: { host: "bitbucket.org", user: "git", docs: "bitbucket-docs", test: "authenticated via ssh key" },
  azure: {
    host: "ssh.dev.azure.com",
    user: "git",
    docs: "azure-repos",
    test: "remote: Shell access is not supported / authentication succeeded",
  },
};

/** A host name safe to put in an ssh config or command: letters, digits, dot, dash, underscore. */
export function hostOpt(o: Parameters<typeof S>[0], name: string, def: string): string {
  const v = S(o, name, def).trim();
  if (!/^[A-Za-z0-9._-]+$/.test(v) || v.startsWith("-"))
    fail("bParse", { what: name, detail: `"${v.slice(0, 40)}" is not a valid host name or alias` });
  return v;
}

export const authTools: Record<string, GitTool> = withRelated(
  withDefaults({
    "git-ssh-key-generation-command-builder": mk({
      kind: "gen",
      refs: SSHK,
      kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាបង្កើតគន្លឹះ SSH",
      ov: [
        "Builds the ssh-keygen command for a new key (ed25519 recommended), with a passphrase prompt, the right file name and permissions. The key is created on your machine, never here.",
        "បង្កើតពាក្យបញ្ជា ssh-keygen សម្រាប់គន្លឹះថ្មី (ណែនាំ ed25519) ជាមួយការស្នើ passphrase ឈ្មោះឯកសារ និងការអនុញ្ញាតត្រឹមត្រូវ។ គន្លឹះត្រូវបានបង្កើតនៅលើម៉ាស៊ីនរបស់អ្នក មិនមែននៅទីនេះទេ។",
      ],
      opts: [
        se(
          "type",
          ["ed25519", "rsa", "ecdsa", "ed25519-sk"],
          "ed25519",
          "Key type: ed25519 is the best default; rsa only for old servers; ed25519-sk needs a hardware key.",
          "ប្រភេទគន្លឹះ៖ ed25519 ជាលំនាំដើមល្អបំផុត rsa សម្រាប់ម៉ាស៊ីនបម្រើចាស់ ed25519-sk ត្រូវការគន្លឹះផ្នែករឹង។",
        ),
        se("rsaBits", ["3072", "4096"], "4096", "RSA size.", "ទំហំ RSA។"),
        tx("comment", "dara@laptop", "Comment to identify the key (usually an e-mail or machine).", "មតិដើម្បីសម្គាល់គន្លឹះ (ជាទូទៅអ៊ីមែល ឬម៉ាស៊ីន)។"),
        tx(
          "file",
          "~/.ssh/id_ed25519_github",
          "File name of the new private key (the .pub is created next to it).",
          "ឈ្មោះឯកសារនៃគន្លឹះឯកជនថ្មី (.pub ត្រូវបានបង្កើតនៅជាប់)។",
        ),
        nu(
          "rounds",
          100,
          16,
          1000,
          "KDF rounds (-a): more = slower brute force of the passphrase.",
          "KDF rounds (-a)៖ ច្រើន = បំបែក passphrase យឺតជាង។",
        ),
        bo(
          "noPassphrase",
          false,
          'No passphrase (-N ""). Not recommended: anyone who copies the file can use the key.',
          'គ្មាន passphrase (-N "")។ មិនណែនាំ៖ អ្នកដែលចម្លងឯកសារអាចប្រើគន្លឹះ។',
        ),
        SH,
      ],
      s: [{}, { type: "rsa", rsaBits: "3072", file: "~/.ssh/id_rsa_legacy", comment: "legacy-server" }],
      run: (o) => {
        const t = S(o, "type", "ed25519");
        const f = rawPath(o, "file", "~/.ssh/id_ed25519_github");
        const c = S(o, "comment", "")
          .replace(/[\r\n]/g, " ")
          .trim();
        const args = [
          "-t",
          t === "ed25519-sk" ? "ed25519-sk" : t,
          ...(t === "rsa" ? ["-b", S(o, "rsaBits", "4096")] : t === "ecdsa" ? ["-b", "521"] : []),
          "-a",
          String(o.int("rounds", 100, 16, 1000)),
          "-C",
          c,
          "-f",
          f,
          ...(o.bool("noPassphrase") ? ["-N", ""] : []),
        ];
        return out(
          [
            note(o, "Create the key (run on YOUR machine; it asks for a passphrase)"),
            `ssh-keygen ${args.map((a) => (/^[\w@./~:+=-]+$/.test(a) ? a : shellOf(o) === "bash" ? `'${a.replace(/'/g, "")}'` : `"${a.replace(/"/g, "")}"`)).join(" ")}`,
            ...(o.bool("noPassphrase")
              ? ["", note(o, "WARNING: no passphrase. Keep the file readable only by you, and prefer a passphrase + ssh-agent.")]
              : []),
            "",
            section(o, "Permissions (ssh refuses keys that others can read)", [
              shellOf(o) === "bash"
                ? `chmod 700 ~/.ssh && chmod 600 ${f} && chmod 644 ${f}.pub`
                : note(o, 'Windows: icacls <file> /inheritance:r /grant:r "%USERNAME%:F"'),
            ]),
            section(o, "Show what to upload (the PUBLIC key only)", [
              shellOf(o) === "bash" ? `cat ${f}.pub` : shellOf(o) === "powershell" ? `Get-Content ${f}.pub` : `type ${f}.pub`,
            ]),
            note(o, "Never share the file without .pub. Check its fingerprint with: ssh-keygen -lf " + f + ".pub"),
          ].join("\n"),
          "ssh-keygen.sh",
          {},
        );
      },
    }),

    "git-ssh-key-fingerprint-calculator": mk({
      kind: "parse",
      input: true,
      sensitive: true,
      refs: SSHK,
      kh: "កម្មវិធីគណនា Fingerprint គន្លឹះ SSH",
      ov: [
        "Computes the SHA-256 and MD5 fingerprints, key type, size and randomart of a PUBLIC key, exactly like ssh-keygen -lv. Private keys are refused.",
        "គណនា fingerprint SHA-256 និង MD5 ប្រភេទគន្លឹះ ទំហំ និង randomart នៃគន្លឹះសាធារណៈ ដូច ssh-keygen -lv។ គន្លឹះឯកជនត្រូវបានបដិសេធ។",
      ],
      opts: [
        inp(
          "A public key line (the contents of a .pub file or of authorized_keys). Never a private key.",
          "បន្ទាត់គន្លឹះសាធារណៈ (មាតិកាឯកសារ .pub ឬ authorized_keys)។ មិនមែនគន្លឹះឯកជនទេ។",
        ),
        bo("art", true, "Show the randomart image.", "បង្ហាញរូបភាព randomart។"),
      ],
      s: [{ input: SAMPLE_PUBKEY }, { input: SAMPLE_PUBKEY, art: false }],
      run: (o, text) => {
        const lines = clean(need(text))
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l && !l.startsWith("#"));
        rejectPrivate(text);
        if (lines.length > 200) fail("tooManyLines", { max: 200 });
        const blocks = lines.map((l) => {
          const k = parsePubKey(l);
          return [
            `${k.bits} ${k.sha256} ${k.comment || "(no comment)"} (${k.family})`,
            `     ${k.md5}`,
            ...(k.options ? [`     options: ${k.options}`] : []),
            ...(k.weak ? [`     WARNING: ${k.weak}`] : []),
            ...(o.bool("art", true) ? [randomart(k)] : []),
          ].join("\n");
        });
        return out(
          [...blocks, "", "Compare with ssh-keygen -lf <file>.pub or with the fingerprint shown in your Git host's key settings."].join(
            "\n\n",
          ),
          "fingerprint.txt",
          { keys: blocks.length },
        );
      },
    }),

    "git-ssh-configuration-generator": mk({
      kind: "gen",
      refs: SSHK,
      kh: "កម្មវិធីបង្កើតការកំណត់ SSH",
      ov: [
        "Generates a ~/.ssh/config Host block for a Git host: user, port, one specific key (IdentitiesOnly), agent, keep-alive. Agent forwarding stays off.",
        "បង្កើតប្លុក Host ក្នុង ~/.ssh/config សម្រាប់ម៉ាស៊ីន Git៖ user port គន្លឹះជាក់លាក់មួយ (IdentitiesOnly) agent keep-alive។ agent forwarding នៅបិទ។",
      ],
      opts: [
        tx("alias", "github.com", "Host alias (the name you type; may equal the real host).", "ឈ្មោះក្លែង Host (ឈ្មោះដែលអ្នកវាយ អាចដូចម៉ាស៊ីនពិត)។"),
        tx("hostname", "github.com", "Real host name.", "ឈ្មោះម៉ាស៊ីនពិត។"),
        tx("user", "git", "SSH user (git for GitHub, GitLab, Bitbucket).", "អ្នកប្រើ SSH (git សម្រាប់ GitHub, GitLab, Bitbucket)។"),
        nu("port", 22, 1, 65535, "SSH port.", "port SSH។"),
        tx("identity", "~/.ssh/id_ed25519_github", "Private key FILE PATH (never the key itself).", "ផ្លូវឯកសារគន្លឹះឯកជន (មិនមែនគន្លឹះខ្លួនឯងទេ)។"),
        bo(
          "addKeys",
          true,
          "AddKeysToAgent yes: add the key to ssh-agent on first use.",
          "AddKeysToAgent yes៖ បន្ថែមគន្លឹះទៅ ssh-agent ពេលប្រើលើកដំបូង។",
        ),
        bo(
          "macKeychain",
          false,
          "UseKeychain yes: keep the passphrase in the macOS keychain.",
          "UseKeychain yes៖ រក្សា passphrase ក្នុង macOS keychain។",
        ),
        nu("keepAlive", 60, 0, 600, "ServerAliveInterval seconds (0 = off).", "ServerAliveInterval វិនាទី (0 = បិទ)។"),
        SH,
      ],
      s: [{}, { alias: "git.corp", hostname: "git.corp.example", port: 2222, identity: "~/.ssh/id_corp", macKeychain: true }],
      run: (o) => {
        const id = rawPath(o, "identity", "~/.ssh/id_ed25519_github");
        if (/PRIVATE KEY/.test(id)) fail("bPrivateKey");
        const L = [
          `Host ${hostOpt(o, "alias", "github.com")}`,
          `    HostName ${hostOpt(o, "hostname", "github.com")}`,
          `    User ${hostOpt(o, "user", "git")}`,
          ...(o.int("port", 22, 1, 65535) !== 22 ? [`    Port ${o.int("port", 22, 1, 65535)}`] : []),
          `    IdentityFile ${id}`,
          "    IdentitiesOnly yes",
          ...(o.bool("addKeys", true) ? ["    AddKeysToAgent yes"] : []),
          ...(o.bool("macKeychain") ? ["    UseKeychain yes"] : []),
          ...(o.int("keepAlive", 60, 0, 600) ? [`    ServerAliveInterval ${o.int("keepAlive", 60, 0, 600)}`] : []),
        ];
        return out(
          [
            note(o, "Add to ~/.ssh/config (chmod 600 ~/.ssh/config)"),
            ...L,
            "",
            note(o, "Check the effective settings"),
            `ssh -G ${hostOpt(o, "alias", "github.com")} | grep -Ei '^(hostname|user|port|identityfile|identitiesonly) '`,
          ].join("\n"),
          "ssh-config",
          {},
        );
      },
    }),

    "git-ssh-config-validator": mk({
      kind: "parse",
      input: true,
      sensitive: true,
      refs: SSHK,
      kh: "កម្មវិធីផ្ទៀងផ្ទាត់ SSH Config",
      ov: [
        "Checks a ~/.ssh/config: duplicate Host blocks, settings that an earlier Host * makes unreachable (first value wins), several keys without IdentitiesOnly, risky options (StrictHostKeyChecking no, ForwardAgent yes) and misspelled keywords.",
        "ពិនិត្យ ~/.ssh/config៖ ប្លុក Host ស្ទួន ការកំណត់ដែល Host * មុនធ្វើឱ្យមិនអាចទៅដល់ (តម្លៃដំបូងឈ្នះ) គន្លឹះច្រើនដោយគ្មាន IdentitiesOnly ជម្រើសហានិភ័យ (StrictHostKeyChecking no, ForwardAgent yes) និងពាក្យគន្លឹះវាយខុស។",
      ],
      opts: [
        inp(
          "Paste the contents of ~/.ssh/config (private key files are not read, only their paths).",
          "បិទភ្ជាប់មាតិកា ~/.ssh/config (ឯកសារគន្លឹះឯកជនមិនត្រូវបានអានទេ មានតែផ្លូវរបស់វា)។",
        ),
      ],
      s: [
        { input: SAMPLE_SSH_CONFIG },
        { input: "Host github.com\n    HostName github.com\n    User git\n    IdentityFile ~/.ssh/id_ed25519\n    IdentitiesOnly yes\n" },
      ],
      run: (_o, text) => {
        rejectPrivate(text);
        const KW = [
          "host",
          "match",
          "hostname",
          "user",
          "port",
          "identityfile",
          "identitiesonly",
          "addkeystoagent",
          "usekeychain",
          "serveraliveinterval",
          "serveralivecountmax",
          "forwardagent",
          "proxyjump",
          "proxycommand",
          "stricthostkeychecking",
          "userknownhostsfile",
          "include",
          "controlmaster",
          "controlpath",
          "controlpersist",
          "passwordauthentication",
          "pubkeyauthentication",
          "preferredauthentications",
          "identityagent",
          "compression",
          "loglevel",
          "connecttimeout",
          "hostkeyalgorithms",
          "pubkeyacceptedalgorithms",
          "certificatefile",
          "requesttty",
          "sendenv",
          "setenv",
          "tcpkeepalive",
          "hashknownhosts",
          "canonicalizehostname",
          "kexalgorithms",
          "ciphers",
          "macs",
          "addressfamily",
          "bindaddress",
          "localforward",
          "remoteforward",
          "dynamicforward",
          "forwardx11",
          "verifyhostkeydns",
          "updatehostkeys",
          "gssapiauthentication",
        ];
        const f: string[] = [];
        const hosts = new Map<string, number>();
        type Blk = { names: string[]; line: number; keys: Map<string, number>; ids: number };
        let cur: Blk | null = null as Blk | null;
        let starSeen: { line: number; keys: Set<string> } | null = null;
        const blocks: Blk[] = [];
        clean(need(text))
          .split("\n")
          .forEach((raw, i) => {
            const l = raw.replace(/\r$/, "").trim();
            if (!l || l.startsWith("#")) return;
            const m = /^(\S+?)(?:\s*=\s*|\s+)(.*)$/.exec(l);
            if (!m) return;
            const kw = m[1].toLowerCase();
            const v = m[2].trim();
            if (!KW.includes(kw))
              f.push(
                `line ${i + 1} [warn] unknown keyword "${m[1]}"${(() => {
                  const near = KW.find(
                    (k) => k.length > 4 && Math.abs(k.length - kw.length) <= 1 && [...kw].filter((c, j) => c !== k[j]).length <= 2,
                  );
                  return near ? `; did you mean ${near}?` : "";
                })()}`,
              );
            if (kw === "host") {
              cur = { names: v.split(/\s+/), line: i + 1, keys: new Map(), ids: 0 };
              blocks.push(cur);
              for (const n of cur.names) {
                if (hosts.has(n))
                  f.push(
                    `line ${i + 1} [warn] Host ${n} is defined again (first on line ${hosts.get(n)}): ssh uses the first value found for each setting, so the later block is mostly ignored`,
                  );
                else hosts.set(n, i + 1);
              }
              if (cur.names.includes("*") && !starSeen) starSeen = { line: i + 1, keys: new Set() };
              return;
            }
            if (!cur) {
              if (kw !== "include" && kw !== "match")
                f.push(`line ${i + 1} [info] "${m[1]}" is outside any Host block: it applies to every host`);
              return;
            }
            if (cur.keys.has(kw) && kw !== "identityfile" && kw !== "localforward")
              f.push(`line ${i + 1} [info] ${m[1]} is repeated in this block; only the first counts`);
            cur.keys.set(kw, i + 1);
            if (kw === "identityfile") cur.ids += 1;
            if (kw === "stricthostkeychecking" && /^no$/i.test(v))
              f.push(
                `line ${i + 1} [warn] StrictHostKeyChecking no accepts any server key: man-in-the-middle attacks go unnoticed${cur.names.includes("*") ? " (for every host!)" : ""}`,
              );
            if (kw === "forwardagent" && /^yes$/i.test(v))
              f.push(
                `line ${i + 1} [warn] ForwardAgent yes lets the remote machine use your keys${cur.names.includes("*") ? " (for every host!)" : ""}; enable it only for hosts you fully trust`,
              );
            if (kw === "userknownhostsfile" && v === "/dev/null")
              f.push(`line ${i + 1} [warn] UserKnownHostsFile /dev/null forgets host keys: no protection against a changed server`);
            if (kw === "passwordauthentication" && /^yes$/i.test(v))
              f.push(`line ${i + 1} [info] PasswordAuthentication yes: Git hosts use keys; this only matters for other servers`);
            if (kw === "protocol") f.push(`line ${i + 1} [warn] Protocol is obsolete (SSH 1 was removed)`);
            if (
              starSeen &&
              !cur.names.includes("*") &&
              starSeen.line < cur.line &&
              ["user", "port", "identityfile", "hostname"].includes(kw) &&
              [...blocks].some((b) => b.names.includes("*") && b.keys.has(kw) && b.line < cur!.line)
            )
              f.push(
                `line ${i + 1} [warn] ${m[1]} was already set by the Host * block above: that value wins and this line has no effect (put Host * last)`,
              );
          });
        for (const b of blocks)
          if (b.ids > 1 && !b.keys.has("identitiesonly"))
            f.push(
              `line ${b.line} [warn] Host ${b.names.join(" ")} lists ${b.ids} IdentityFile entries without IdentitiesOnly yes: ssh may offer other keys first and fail with "Too many authentication failures"`,
            );
        for (const b of blocks)
          if (!b.keys.has("hostname") && !b.names.some((n) => /[*?]/.test(n)) && /^[A-Za-z0-9-]+$/.test(b.names[0] ?? ""))
            f.push(`line ${b.line} [info] Host ${b.names[0]} has no HostName: the alias itself is used as the host name`);
        return out(
          [f.length ? `${f.length} finding(s)` : `OK: ${blocks.length} Host block(s), no problems.`, ...f.map((x) => `  ${x}`)].join("\n"),
          "ssh-config-check.txt",
          { blocks: blocks.length, findings: f.length },
        );
      },
    }),

    "git-ssh-multiple-account-configuration-generator": mk({
      kind: "gen",
      refs: ["openssh-ssh-config", "github-ssh"],
      kh: "កម្មវិធីបង្កើតការកំណត់ SSH គណនីច្រើន",
      ov: [
        "Several Git accounts on one machine with one key each: Host aliases (github.com-work, github.com-personal), IdentitiesOnly, and the clone / remote URLs that use them.",
        "គណនី Git ច្រើនលើម៉ាស៊ីនតែមួយ ជាមួយគន្លឹះមួយក្នុងមួយគណនី៖ alias Host (github.com-work, github.com-personal) IdentitiesOnly និង URL clone / remote ដែលប្រើវា។",
      ],
      opts: [
        ta(
          "accounts",
          "One per line: alias|hostname|identity file path   (for example work|github.com|~/.ssh/id_work)",
          "មួយក្នុងមួយបន្ទាត់៖ alias|hostname|ផ្លូវឯកសារគន្លឹះ (ឧទាហរណ៍ work|github.com|~/.ssh/id_work)",
          "work|github.com|~/.ssh/id_work\npersonal|github.com|~/.ssh/id_personal",
        ),
        tx("repo", "org/project.git", "Example repository path for the URLs.", "ផ្លូវ repository ឧទាហរណ៍សម្រាប់ URL។"),
        SH,
      ],
      s: [{}, { accounts: "corp|gitlab.com|~/.ssh/id_corp", repo: "team/app.git" }],
      run: (o) => {
        const rows = listOpt(o, "accounts").map((l) => l.split("|").map((x) => x.trim()));
        if (!rows.length) fail("emptyInput", { name: "accounts" });
        const repo = S(o, "repo", "org/project.git");
        const L: string[] = [];
        const urls: string[] = [];
        for (const [alias, host, id] of rows) {
          if (!alias || !host || !id) fail("bParse", { what: "accounts", detail: "each line needs alias|hostname|identity file" });
          if (/PRIVATE KEY/.test(id)) fail("bPrivateKey");
          if (!/^[A-Za-z0-9._-]+$/.test(alias) || !/^[A-Za-z0-9._-]+$/.test(host) || /[\s]/.test(id))
            fail("bParse", { what: "accounts", detail: `"${alias}" / "${host}" / "${id.slice(0, 30)}" contains unsupported characters` });
          const h = `${host}-${alias}`;
          L.push(`Host ${h}`, `    HostName ${host}`, "    User git", `    IdentityFile ${id}`, "    IdentitiesOnly yes", "");
          urls.push(`git clone git@${h}:${repo}`, `git remote set-url origin git@${h}:${repo}`);
        }
        return out(
          [
            note(o, "~/.ssh/config"),
            ...L,
            note(o, "Clone / switch a remote with the alias as the host"),
            ...urls,
            "",
            note(o, "Per repository identity of the commits (not the same as the SSH key):"),
            G(o, "config", "user.email", "<the e-mail of that account>"),
            note(o, "Test each alias: ssh -T git@<alias>"),
          ].join("\n"),
          "ssh-multi.sh",
          {},
        );
      },
    }),

    "git-ssh-agent-command-generator": mk({
      kind: "gen",
      refs: ["openssh-ssh-agent", "github-ssh"],
      kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា SSH Agent",
      ov: [
        "Starts ssh-agent for your OS, adds a key (with an optional lifetime), lists and removes keys, and makes it permanent (Windows service, macOS keychain, AddKeysToAgent).",
        "ចាប់ផ្តើម ssh-agent សម្រាប់ OS របស់អ្នក បន្ថែមគន្លឹះ (ជាមួយអាយុកាលតាមជម្រើស) រាយ និងលុបគន្លឹះ ហើយធ្វើឱ្យវាអចិន្ត្រៃយ៍ (សេវា Windows macOS keychain AddKeysToAgent)។",
      ],
      opts: [
        se("os", ["linux", "macos", "windows-powershell", "git-bash"], "linux", "Your system.", "ប្រព័ន្ធរបស់អ្នក។"),
        tx("key", "~/.ssh/id_ed25519", "Private key FILE PATH.", "ផ្លូវឯកសារគន្លឹះឯកជន។"),
        nu(
          "lifetime",
          0,
          0,
          86400,
          "Remove the key from the agent after N seconds (0 = keep).",
          "លុបគន្លឹះចេញពី agent បន្ទាប់ពី N វិនាទី (0 = រក្សា)។",
        ),
      ],
      s: [{}, { os: "windows-powershell", key: "$HOME\\.ssh\\id_ed25519", lifetime: 14400 }],
      run: (o) => {
        const os = S(o, "os", "linux");
        const key = rawPath(o, "key", "~/.ssh/id_ed25519");
        const t = o.int("lifetime", 0, 0, 86400) ? ` -t ${o.int("lifetime", 0, 0, 86400)}` : "";
        const L: string[] = [];
        if (os === "windows-powershell")
          L.push(
            "# Run PowerShell as Administrator once",
            "Get-Service ssh-agent | Set-Service -StartupType Automatic",
            "Start-Service ssh-agent",
            "",
            "# Then, as your user",
            `ssh-add${t} ${key}`,
          );
        else if (os === "macos")
          L.push(
            'eval "$(ssh-agent -s)"',
            `ssh-add --apple-use-keychain${t} ${key}`,
            "",
            "# ~/.ssh/config, so it works after reboot",
            "Host *",
            "    AddKeysToAgent yes",
            "    UseKeychain yes",
          );
        else
          L.push(
            'eval "$(ssh-agent -s)"',
            `ssh-add${t} ${key}`,
            ...(os === "git-bash"
              ? ["", "# Git Bash: start the agent in ~/.bashrc", "# test -f ~/.ssh/agent.env && . ~/.ssh/agent.env >/dev/null"]
              : []),
          );
        L.push(
          "",
          "# List the loaded keys (fingerprints only)",
          "ssh-add -l",
          "",
          "# Remove one key / all keys",
          `ssh-add -d ${key}`,
          "ssh-add -D",
        );
        return out([...L, "", "# The passphrase is asked by ssh-add; this tool never sees it or the key."].join("\n"), "ssh-agent.sh", {});
      },
    }),

    "git-ssh-connection-test-generator": mk({
      kind: "gen",
      refs: ["openssh-ssh-config", "github-ssh"],
      kh: "កម្មវិធីបង្កើតការសាកល្បងការតភ្ជាប់ SSH",
      ov: [
        "The commands to test SSH access to a Git host step by step: effective config, verbose handshake, the expected success message, and the port 443 fallback.",
        "ពាក្យបញ្ជាដើម្បីសាកល្បងការចូល SSH ទៅម៉ាស៊ីន Git ជាជំហានៗ៖ config ដែលមានប្រសិទ្ធភាព handshake លម្អិត សារជោគជ័យដែលរំពឹង និងជម្រើស port 443។",
      ],
      opts: [
        se("provider", ["github", "gitlab", "bitbucket", "azure", "custom"], "github", "Git host.", "ម៉ាស៊ីន Git។"),
        tx("host", "", "Host or alias for a custom server.", "ម៉ាស៊ីន ឬ alias សម្រាប់ម៉ាស៊ីនបម្រើផ្ទាល់ខ្លួន។"),
        nu("port", 22, 1, 65535, "Port.", "port។"),
      ],
      s: [{}, { provider: "custom", host: "git.corp.example", port: 2222 }],
      run: (o) => {
        const pv = S(o, "provider", "github");
        const p = PROVIDERS[pv];
        const host = p ? p.host : hostOpt(o, "host", "git.example.com");
        const port = o.int("port", 22, 1, 65535);
        const pf = port === 22 ? "" : ` -p ${port}`;
        return out(
          [
            `# 1. Which settings will ssh really use?`,
            `ssh -G ${host} | grep -Ei '^(hostname|user|port|identityfile|identitiesonly) '`,
            "",
            "# 2. Authenticate (no shell is opened)",
            `ssh -T${pf} git@${host}`,
            ...(p ? [`# expected: ${p.test}`] : []),
            "",
            "# 3. If it fails: show every step (look for 'Offering public key' and 'Authentication succeeded')",
            `ssh -vT${pf} git@${host}`,
            "",
            "# 4. First connection: compare the host key fingerprint it prints with the one in your host's documentation BEFORE typing yes",
            ...(pv === "github"
              ? [
                  "",
                  "# 5. Port 22 blocked? GitHub accepts SSH on 443:",
                  "ssh -T -p 443 git@ssh.github.com",
                  "# permanent: Host github.com / HostName ssh.github.com / Port 443 in ~/.ssh/config",
                ]
              : []),
          ].join("\n"),
          "ssh-test.sh",
          {},
        );
      },
    }),

    "git-ssh-known-hosts-inspector": mk({
      kind: "parse",
      input: true,
      sensitive: true,
      refs: ["openssh-ssh-config", "openssh-ssh-keygen"],
      kh: "កម្មវិធីត្រួតពិនិត្យ SSH Known Hosts",
      ov: [
        "Reads a known_hosts file: hosts, key types, SHA-256 fingerprints, hashed entries, markers (@revoked, @cert-authority), weak keys and duplicates. Compare the fingerprints with your host's official page.",
        "អានឯកសារ known_hosts៖ ម៉ាស៊ីន ប្រភេទគន្លឹះ fingerprint SHA-256 ធាតុ hash ម៉ាក (@revoked, @cert-authority) គន្លឹះខ្សោយ និងស្ទួន។ ប្រៀបធៀប fingerprint ជាមួយទំព័រផ្លូវការរបស់ម៉ាស៊ីនរបស់អ្នក។",
      ],
      limPlus: [
        "This tool does not know any provider's official fingerprints: it computes yours so you can compare them with the provider's documentation. Hashed host names cannot be reversed.",
        "ឧបករណ៍នេះមិនស្គាល់ fingerprint ផ្លូវការរបស់អ្នកផ្តល់សេវាណាមួយទេ៖ វាគណនារបស់អ្នកដើម្បីអ្នកប្រៀបធៀបជាមួយឯកសាររបស់អ្នកផ្តល់សេវា។ ឈ្មោះម៉ាស៊ីនដែល hash មិនអាចត្រឡប់វិញបានទេ។",
      ],
      opts: [inp("Contents of ~/.ssh/known_hosts.", "មាតិកា ~/.ssh/known_hosts។")],
      s: [
        { input: SAMPLE_KNOWN_HOSTS },
        {
          input:
            "old.example ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl\n@revoked bad.example ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl\n",
        },
      ],
      run: (_o, text) => {
        const r = parseKnownHosts(clean(need(text)));
        const seen = new Map<string, number>();
        const rows = r.hosts.map((h) => {
          const names = h.hashed ? "(hashed)" : h.hosts.join(", ");
          const dup = !h.hashed ? h.hosts.map((n) => `${n}|${h.key.type}`).find((k) => seen.has(k)) : undefined;
          if (!h.hashed) for (const n of h.hosts) seen.set(`${n}|${h.key.type}`, h.line);
          return [
            h.line,
            names.slice(0, 40),
            h.key.type,
            h.key.sha256,
            [h.marker, dup ? "duplicate" : "", h.key.weak ? "weak" : ""].filter(Boolean).join(" ") || "-",
          ];
        });
        return out(
          [
            table(["Line", "Host", "Type", "SHA-256 fingerprint", "Notes"], rows),
            "",
            `${r.hosts.length} entries, ${r.hosts.filter((h) => h.hashed).length} hashed, ${r.problems.length} unreadable line(s)`,
            ...r.problems.map((p) => `  line ${p.line}: ${p.message}`),
            "",
            "Remove a stale entry: ssh-keygen -R <host>",
            "Look up a fingerprint of a live server: ssh-keyscan -t ed25519 <host> | ssh-keygen -lf -",
          ].join("\n"),
          "known-hosts.txt",
          { entries: r.hosts.length },
        );
      },
    }),

    "git-ssh-host-alias-generator": mk({
      kind: "gen",
      refs: ["openssh-ssh-config"],
      kh: "កម្មវិធីបង្កើត Host Alias SSH",
      ov: [
        "Makes a short SSH alias for a Git server and shows how to point existing remotes at it (git remote set-url) or rewrite URLs globally (url.insteadOf).",
        "បង្កើត alias SSH ខ្លីសម្រាប់ម៉ាស៊ីនបម្រើ Git ហើយបង្ហាញរបៀបចង្អុល remote ដែលមានស្រាប់ទៅវា (git remote set-url) ឬសរសេរ URL ឡើងវិញទូទាំង (url.insteadOf)។",
      ],
      opts: [
        tx("alias", "corp", "Short alias.", "alias ខ្លី។"),
        tx("hostname", "git.corp.example", "Real host.", "ម៉ាស៊ីនពិត។"),
        nu("port", 22, 1, 65535, "Port.", "port។"),
        tx("identity", "~/.ssh/id_corp", "Private key file path.", "ផ្លូវឯកសារគន្លឹះឯកជន។"),
        tx("repo", "team/app.git", "Example repository path.", "ផ្លូវ repository ឧទាហរណ៍។"),
        SH,
      ],
      s: [{}, { alias: "gh", hostname: "github.com", repo: "org/repo.git" }],
      run: (o) => {
        const a = hostOpt(o, "alias", "corp");
        const h = hostOpt(o, "hostname", "git.corp.example");
        const port = o.int("port", 22, 1, 65535);
        return out(
          [
            note(o, "~/.ssh/config"),
            `Host ${a}`,
            `    HostName ${h}`,
            "    User git",
            ...(port !== 22 ? [`    Port ${port}`] : []),
            `    IdentityFile ${rawPath(o, "identity", "~/.ssh/id_corp")}`,
            "    IdentitiesOnly yes",
            "",
            note(o, "Use the alias"),
            `git clone git@${a}:${S(o, "repo", "team/app.git")}`,
            G(o, "remote", "set-url", "origin", `git@${a}:${S(o, "repo", "team/app.git")}`),
            "",
            note(o, "Or rewrite every https URL of that host to the alias"),
            G(o, "config", "--global", `url.git@${a}:.insteadOf`, `https://${h}/`),
          ].join("\n"),
          "ssh-alias.sh",
          {},
        );
      },
    }),

    ...authMore,
  }),
);
