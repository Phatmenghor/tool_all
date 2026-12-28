/* Git Tools module config (agent B): network, certificates, SSH command, line endings, file mode, safe directories, performance. Part 3 of 3. */
import { SCOPE_OPT, configBlock, val, type Pair } from "../core/b-config-kit";
import { SAMPLE_EOL } from "../core/b-samples";
import { bo, clean, fail, G, inp, listOpt, mk, need, note, nu, out, rawPath, S, se, shellOf, table, tx, type GitTool } from "../core/b-kit";

const SH = se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the commands are quoted for.", "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។");
const noCreds = (what: string, v: string): void => {
  if (/\/\/[^/@]*@/.test(v) || /(token|password)=/i.test(v))
    fail("bParse", { what, detail: "do not put a user name, password or token in the URL; git asks for them or uses a credential helper" });
};

/** http.<url>.* needs a URL with a scheme: git silently ignores `http.git.corp.example.proxy`. */
const hostUrl = (host: string): string => (host && !host.includes("://") ? `https://${host}` : host);

export const configNet: Record<string, GitTool> = {
  "git-proxy-configuration-generator": mk({
    kind: "gen",
    refs: ["git-config", "git-http-ssl"],
    kh: "កម្មវិធីបង្កើតការកំណត់ Proxy Git",
    ov: [
      "Configures an HTTP/HTTPS/SOCKS proxy for Git, globally or for one host, plus the no-proxy exceptions. Credentials are never written into the URL.",
      "កំណត់ proxy HTTP/HTTPS/SOCKS សម្រាប់ Git ទូទាំង ឬសម្រាប់ម៉ាស៊ីនមួយ ព្រមទាំងការលើកលែង no-proxy។ credential មិនត្រូវបានសរសេរក្នុង URL ទេ។",
    ],
    opts: [
      tx(
        "proxy",
        "http://proxy.corp.example:8080",
        "Proxy URL: http://, https://, socks5:// or socks5h:// (DNS through the proxy). No user:password@.",
        "URL proxy៖ http://, https://, socks5:// ឬ socks5h:// (DNS តាម proxy)។ គ្មាន user:password@។",
      ),
      tx(
        "host",
        "",
        "Apply only to this host, for example https://github.com (empty = all).",
        "អនុវត្តតែលើម៉ាស៊ីននេះ ឧទាហរណ៍ https://github.com (ទទេ = ទាំងអស់)។",
      ),
      tx("noProxy", "localhost,127.0.0.1,.corp.example", "Hosts that bypass the proxy.", "ម៉ាស៊ីនដែលរំលង proxy។"),
      SCOPE_OPT,
      SH,
    ],
    s: [{}, { proxy: "socks5h://127.0.0.1:1080", host: "https://github.com", scope: "local" }],
    run: (o) => {
      const p = val(o, "proxy");
      if (!/^(https?|socks5h?|socks4a?):\/\/[^\s/@]+(:\d+)?\/?$/i.test(p))
        fail("bParse", { what: "proxy", detail: "expected scheme://host:port without credentials" });
      noCreds("proxy", p);
      const host = hostUrl(val(o, "host"));
      noCreds("host", host);
      const key = host ? `http.${host}.proxy` : "http.proxy";
      const np = val(o, "noProxy");
      const sh = shellOf(o);
      return out(
        [
          configBlock(o, [[key, p]]),
          "",
          note(o, "Bypass list: git reads the NO_PROXY environment variable"),
          sh === "bash"
            ? `export NO_PROXY='${np.replace(/'/g, "")}'`
            : sh === "powershell"
              ? `$env:NO_PROXY = '${np.replace(/'/g, "")}'`
              : `set NO_PROXY=${np.replace(/[&|<>^"]/g, "")}`,
          "",
          note(o, "If the proxy needs a login git prompts for it; to store it use a credential helper, not the URL"),
          G(o, "config", "--global", "http.proxyAuthMethod", "basic"),
          "",
          note(o, "Remove the proxy"),
          G(o, "config", `--${S(o, "scope", "global")}`, "--unset", key),
        ].join("\n"),
        "proxy.sh",
        {},
      );
    },
  }),

  "git-ssl-ca-configuration-generator": mk({
    kind: "gen",
    refs: ["git-http-ssl", "git-config"],
    kh: "កម្មវិធីបង្កើតការកំណត់ SSL CA Git",
    ov: [
      "Points Git at the right certificate authority bundle (http.sslCAInfo) for a self-signed or private CA, globally or per host. Disabling verification is shown only as a clearly labelled last resort.",
      "ចង្អុល Git ទៅកញ្ចប់ certificate authority ត្រឹមត្រូវ (http.sslCAInfo) សម្រាប់ CA ដែលចុះហត្ថលេខាខ្លួនឯង ឬឯកជន ទូទាំង ឬតាមម៉ាស៊ីន។ ការបិទការផ្ទៀងផ្ទាត់ត្រូវបានបង្ហាញជាជម្រើសចុងក្រោយដែលមានស្លាកច្បាស់លាស់ប៉ុណ្ណោះ។",
    ],
    opts: [
      tx("caFile", "/etc/ssl/certs/corp-ca.pem", "Path of the PEM file with the CA certificate(s).", "ផ្លូវឯកសារ PEM ដែលមានវិញ្ញាបនបត្រ CA។"),
      tx(
        "host",
        "",
        "Only for this host, for example https://git.corp.example (empty = all).",
        "តែសម្រាប់ម៉ាស៊ីននេះ ឧទាហរណ៍ https://git.corp.example (ទទេ = ទាំងអស់)។",
      ),
      se(
        "backend",
        ["default", "openssl", "schannel"],
        "default",
        "Windows: schannel uses the Windows certificate store, so a CA already trusted there just works.",
        "Windows៖ schannel ប្រើឃ្លាំងវិញ្ញាបនបត្ររបស់ Windows ដូច្នេះ CA ដែលបានជឿទុកចិត្តរួចដំណើរការ។",
      ),
      bo(
        "lastResort",
        false,
        "Also show the insecure last resort (disables verification for that host only).",
        "បង្ហាញជម្រើសចុងក្រោយដែលមិនសុវត្ថិភាពផងដែរ (បិទការផ្ទៀងផ្ទាត់សម្រាប់ម៉ាស៊ីននោះតែប៉ុណ្ណោះ)។",
      ),
      SCOPE_OPT,
      SH,
    ],
    s: [{}, { host: "https://git.corp.example", backend: "schannel", lastResort: true, scope: "local" }],
    run: (o) => {
      const host = hostUrl(val(o, "host"));
      noCreds("host", host);
      const be = S(o, "backend", "default");
      const e: Pair[] = [
        [host ? `http.${host}.sslCAInfo` : "http.sslCAInfo", val(o, "caFile")],
        ["http.sslBackend", be === "default" ? "" : be],
      ];
      const last = o.bool("lastResort")
        ? [
            "",
            note(
              o,
              "!!! LAST RESORT, NOT A FIX: this turns certificate checking off. Anyone on the network can read and change what you fetch and push. Use it only for one throw-away test, only for a host you control, and remove it right after.",
            ),
            note(
              o,
              host
                ? `  git config --local http.${host}.sslVerify false`
                : "  scope it to ONE host instead of everything: git config --local http.<host-url>.sslVerify false",
            ),
            note(o, "  remove: git config --local --unset http.<host-url>.sslVerify"),
          ]
        : [];
      return out(
        [
          configBlock(o, e),
          "",
          note(o, "Test the connection"),
          G(o, "ls-remote", host ? `${host}/<repo>.git` : "https://<host>/<repo>.git"),
          ...last,
        ].join("\n"),
        "ssl-ca.sh",
        {},
      );
    },
  }),

  "git-corporate-certificate-configuration-generator": mk({
    kind: "gen",
    refs: ["git-http-ssl", "git-config"],
    kh: "កម្មវិធីបង្កើតការកំណត់វិញ្ញាបនបត្រក្រុមហ៊ុន Git",
    ov: [
      'Step by step for "SSL certificate problem: unable to get local issuer certificate" behind a corporate TLS-inspecting proxy: inspect the chain, export the company root CA, build a bundle, point Git at it.',
      'ជំហានតាមជំហានសម្រាប់ "SSL certificate problem: unable to get local issuer certificate" នៅពីក្រោយ proxy ក្រុមហ៊ុនដែលពិនិត្យ TLS៖ ពិនិត្យខ្សែសង្វាក់ នាំចេញ CA ឫសក្រុមហ៊ុន បង្កើតកញ្ចប់ ចង្អុល Git ទៅវា។',
    ],
    opts: [
      tx(
        "host",
        "github.com",
        "The host that fails, for example github.com or git.corp.example.",
        "ម៉ាស៊ីនដែលបរាជ័យ ឧទាហរណ៍ github.com ឬ git.corp.example។",
      ),
      se("os", ["windows", "macos", "linux"], "windows", "Your operating system.", "ប្រព័ន្ធប្រតិបត្តិការរបស់អ្នក។"),
      tx(
        "bundle",
        "",
        "Where to store the bundle (empty = a sensible default for your OS).",
        "កន្លែងរក្សាទុកកញ្ចប់ (ទទេ = លំនាំដើមសមរម្យសម្រាប់ OS របស់អ្នក)។",
      ),
      SH,
    ],
    s: [{}, { host: "git.corp.example", os: "linux", bundle: "/etc/ssl/certs/git-ca-bundle.pem" }],
    run: (o) => {
      const host = val(o, "host", "github.com");
      if (!/^[A-Za-z0-9.-]+(:\d+)?$/.test(host)) fail("bParse", { what: "host", detail: "expected a host name such as github.com" });
      const os = S(o, "os", "windows");
      const bundle =
        val(o, "bundle") ||
        (os === "windows"
          ? "C:/certs/git-ca-bundle.pem"
          : os === "macos"
            ? "/usr/local/etc/ca/git-ca-bundle.pem"
            : "/etc/ssl/certs/git-ca-bundle.pem");
      return out(
        [
          note(o, `1. See who signs the certificate you actually receive (read-only)`),
          `openssl s_client -showcerts -connect ${host.includes(":") ? host : `${host}:443`} -servername ${host.split(":")[0]} </dev/null`,
          note(o, "   an issuer that is your company (not a public CA) means the proxy re-signs the traffic"),
          "",
          note(
            o,
            "2. Export the company ROOT certificate from your IT portal, the browser or the OS store, as PEM (Base64 text starting with -----BEGIN CERTIFICATE-----)",
          ),
          os === "macos"
            ? note(
                o,
                "   Keychain Access > System > Certificates > export as .pem; or: security find-certificate -a -p /Library/Keychains/System.keychain > corp.pem",
              )
            : os === "windows"
              ? note(o, "   certmgr.msc > Trusted Root Certification Authorities > export as Base-64 encoded X.509 (.cer)")
              : note(o, "   usually in /usr/local/share/ca-certificates/ or provided by IT"),
          note(o, "   DER (binary) file? openssl x509 -inform der -in corp.cer -out corp.pem"),
          "",
          note(o, "3. Add it to a bundle that also keeps the public CAs"),
          os === "windows"
            ? note(o, "   easiest on Windows: let git use the Windows store, which already trusts the company CA:")
            : note(o, "   cat <git's ca-bundle> corp.pem > the bundle path below"),
          os === "windows" ? G(o, "config", "--global", "http.sslBackend", "schannel") : "",
          "",
          note(o, "4. Point git at the bundle (OpenSSL backend)"),
          G(o, "config", "--global", "http.sslCAInfo", bundle),
          "",
          note(o, "5. Test"),
          G(o, "ls-remote", `https://${host.split(":")[0]}/<org>/<repo>.git`),
          "",
          note(
            o,
            "Do NOT 'fix' this by switching off certificate verification (http.sslVerify): it removes the protection the certificate gives you. The CA bundle is the real fix.",
          ),
        ]
          .filter((x) => x !== "")
          .join("\n"),
        "corporate-ca.sh",
        {},
      );
    },
  }),

  "git-ssh-command-configuration-generator": mk({
    kind: "gen",
    refs: ["git-config", "openssh-ssh-config"],
    kh: "កម្មវិធីបង្កើតការកំណត់ SSH Command Git",
    ov: [
      "Sets core.sshCommand (or the GIT_SSH_COMMAND variable) so one repository uses a specific key, port or config file. Host key checking stays on.",
      "កំណត់ core.sshCommand (ឬអថេរ GIT_SSH_COMMAND) ដើម្បីឱ្យ repository មួយប្រើគន្លឹះ port ឬឯកសារ config ជាក់លាក់។ ការពិនិត្យ host key នៅតែបើក។",
    ],
    opts: [
      tx(
        "identity",
        "~/.ssh/id_ed25519_work",
        "Private key FILE PATH (the path only; this tool never reads or shows keys).",
        "ផ្លូវឯកសារគន្លឹះឯកជន (តែផ្លូវ ឧបករណ៍នេះមិនអាន ឬបង្ហាញគន្លឹះទេ)។",
      ),
      nu("port", 0, 0, 65535, "SSH port (0 = default 22).", "port SSH (0 = លំនាំដើម 22)។"),
      bo("identitiesOnly", true, "IdentitiesOnly=yes: offer only this key.", "IdentitiesOnly=yes៖ ផ្តល់តែគន្លឹះនេះ។"),
      tx("knownHosts", "", "Separate known_hosts file (empty = default).", "ឯកសារ known_hosts ដាច់ដោយឡែក (ទទេ = លំនាំដើម)។"),
      SCOPE_OPT,
      SH,
    ],
    s: [{}, { identity: "~/.ssh/id_work", port: 2222, scope: "local", knownHosts: "~/.ssh/known_hosts_work" }],
    run: (o) => {
      const id = rawPath(o, "identity", "~/.ssh/id_ed25519_work");
      const kh = rawPath(o, "knownHosts", "");
      if (/PRIVATE KEY|^-----/.test(id)) fail("bPrivateKey");
      const parts = [
        "ssh",
        "-i",
        id,
        ...(o.bool("identitiesOnly", true) ? ["-o", "IdentitiesOnly=yes"] : []),
        ...(o.int("port", 0, 0, 65535) ? ["-p", String(o.int("port", 0, 0, 65535))] : []),
        ...(kh ? ["-o", `UserKnownHostsFile=${kh}`] : []),
      ];
      const cmd = parts.join(" ");
      const sh = shellOf(o);
      return out(
        [
          configBlock(o, [["core.sshCommand", cmd]]),
          "",
          note(o, "One-off, without changing config"),
          sh === "bash"
            ? `GIT_SSH_COMMAND='${cmd.replace(/'/g, "")}' git fetch`
            : sh === "powershell"
              ? `$env:GIT_SSH_COMMAND = '${cmd.replace(/'/g, "")}'; git fetch`
              : `set "GIT_SSH_COMMAND=${cmd.replace(/["&|<>^]/g, "")}" && git fetch`,
          "",
          note(
            o,
            "Host key checking stays ON. Never add -o StrictHostKeyChecking=no: it accepts any server. For several accounts, prefer Host aliases in ~/.ssh/config.",
          ),
        ].join("\n"),
        "ssh-command.sh",
        {},
      );
    },
  }),

  "git-line-ending-analyzer": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: ["gitattributes", "git-config"],
    kh: "កម្មវិធីវិភាគចុងបន្ទាត់ Git",
    ov: [
      "Analyses line endings: from git ls-files --eol output (index vs working tree, per file), or from pasted text (counts CRLF, LF and lone CR). Suggests the fix.",
      "វិភាគចុងបន្ទាត់៖ ពីលទ្ធផល git ls-files --eol (index ទល់នឹង working tree តាមឯកសារ) ឬពីអត្ថបទដែលបានបិទភ្ជាប់ (រាប់ CRLF, LF និង CR តែឯង)។ ណែនាំការជួសជុល។",
    ],
    opts: [inp("Output of git ls-files --eol, or a text sample.", "លទ្ធផលនៃ git ls-files --eol ឬគំរូអត្ថបទ។")],
    s: [{ input: SAMPLE_EOL }, { input: "line one\r\nline two\nline three\r\n" }],
    run: (_o, text) => {
      const t = clean(need(text));
      const lines = t.split(/\n/).filter((l) => /^i\/\S+\s+w\/\S+\s+attr\//.test(l));
      if (lines.length >= 1 && lines.length >= t.split("\n").filter(Boolean).length / 2) {
        const rows = lines
          .map((l) => {
            const m = /^i\/(\S+)\s+w\/(\S+)\s+attr\/(.*?)\s*\t(.*)$/.exec(l);
            return m ? { idx: m[1], wt: m[2], attr: m[3].trim(), file: m[4] } : null;
          })
          .filter((x): x is NonNullable<typeof x> => !!x);
        const issues = rows.filter(
          (r) =>
            r.idx === "mixed" ||
            r.idx === "crlf" ||
            (r.idx !== r.wt && !["-text", "none"].includes(r.idx) && !["-text", "none"].includes(r.wt)),
        );
        return out(
          [
            table(
              ["Index", "Work tree", "Attributes", "File"],
              rows.map((r) => [r.idx, r.wt, r.attr || "-", r.file]),
            ),
            "",
            issues.length
              ? `Attention (${issues.length}): ${issues.map((r) => `${r.file} (index ${r.idx}, tree ${r.wt})`).join("; ")}`
              : "No line ending problems visible.",
            ...(issues.some((r) => r.idx === "mixed" || r.idx === "crlf")
              ? [
                  "",
                  "CRLF or mixed endings are stored in the index. Add `* text=auto` to .gitattributes, then run: git add --renormalize .",
                ]
              : []),
            ...(issues.some((r) => r.idx === "lf" && r.wt === "crlf")
              ? ["", "LF in the index but CRLF in the working tree: that is core.autocrlf=true / eol=crlf at work; harmless if intended."]
              : []),
          ].join("\n"),
          "eol.txt",
          { files: rows.length, issues: issues.length },
        );
      }
      const crlf = (t.match(/\r\n/g) ?? []).length;
      const lf = (t.match(/(?<!\r)\n/g) ?? []).length;
      const cr = (t.match(/\r(?!\n)/g) ?? []).length;
      const kind = crlf && lf ? "MIXED" : crlf ? "CRLF (Windows)" : lf ? "LF (Unix)" : cr ? "CR (old Mac)" : "no line breaks";
      return out(
        [
          `CRLF: ${crlf}`,
          `LF only: ${lf}`,
          `lone CR: ${cr}`,
          `Verdict: ${kind}`,
          ...(crlf && lf
            ? ["", "Mixed endings produce noisy diffs. Pick one: `* text=auto eol=lf` in .gitattributes, then git add --renormalize ."]
            : []),
        ].join("\n"),
        "eol.txt",
        { crlf, lf, cr },
      );
    },
  }),

  "git-autocrlf-configuration-generator": mk({
    kind: "gen",
    refs: ["git-config", "gitattributes"],
    kh: "កម្មវិធីបង្កើតការកំណត់ Autocrlf Git",
    ov: [
      "Chooses core.autocrlf and core.safecrlf for your OS and explains true / input / false. A .gitattributes file is the more reliable team-wide answer.",
      "ជ្រើស core.autocrlf និង core.safecrlf សម្រាប់ OS របស់អ្នក ហើយពន្យល់ true / input / false។ ឯកសារ .gitattributes គឺជាចម្លើយក្រុមដែលគួរឱ្យទុកចិត្តជាង។",
    ],
    opts: [
      se("os", ["windows", "macos", "linux"], "windows", "Your operating system.", "ប្រព័ន្ធប្រតិបត្តិការរបស់អ្នក។"),
      se("mode", ["recommended", "true", "input", "false"], "recommended", "recommended picks by OS.", "recommended ជ្រើសតាម OS។"),
      bo(
        "safecrlf",
        false,
        "core.safecrlf=warn: warn when a conversion would not round-trip.",
        "core.safecrlf=warn៖ ព្រមានពេលការបម្លែងមិនអាចត្រឡប់វិញ។",
      ),
      SCOPE_OPT,
      SH,
    ],
    s: [{}, { os: "linux", mode: "false", safecrlf: true }],
    run: (o) => {
      const os = S(o, "os", "windows");
      const m = S(o, "mode", "recommended");
      const v = m === "recommended" ? (os === "windows" ? "true" : "input") : m;
      return out(
        [
          configBlock(o, [
            ["core.autocrlf", v],
            ["core.safecrlf", o.bool("safecrlf") ? "warn" : ""],
          ]),
          "",
          note(o, "true: CRLF in the working tree, LF in the repository (Windows checkouts)"),
          note(o, "input: no change on checkout, CRLF becomes LF on commit (macOS, Linux)"),
          note(o, "false: no conversion at all"),
          note(o, "Better for a team: commit a .gitattributes with `* text=auto` so everyone behaves the same whatever their setting"),
        ].join("\n"),
        "autocrlf.sh",
        {},
      );
    },
  }),

  "git-file-mode-configuration-generator": mk({
    kind: "gen",
    refs: ["git-config"],
    kh: "កម្មវិធីបង្កើតការកំណត់ File Mode Git",
    ov: [
      'Fixes spurious "old mode 100644 new mode 100755" changes: core.fileMode for Windows/WSL/NTFS shares, and how to set or reset the executable bit on purpose.',
      'ជួសជុលការផ្លាស់ប្តូរមិនពិត "old mode 100644 new mode 100755"៖ core.fileMode សម្រាប់ Windows/WSL/NTFS share និងរបៀបកំណត់ ឬកំណត់ឡើងវិញ executable bit ដោយចេតនា។',
    ],
    opts: [
      bo(
        "track",
        false,
        "Track the executable bit (core.fileMode=true). Off is right for Windows / NTFS mounts.",
        "តាមដាន executable bit (core.fileMode=true)។ បិទគឺត្រឹមត្រូវសម្រាប់ Windows / NTFS mount។",
      ),
      tx("path", "scripts/deploy.sh", "File whose executable bit you want to set.", "ឯកសារដែលអ្នកចង់កំណត់ executable bit។"),
      bo("executable", true, "Make it executable (+x), otherwise remove (-x).", "ធ្វើឱ្យវា executable (+x) បើមិនដូច្នោះលុប (-x)។"),
      SH,
    ],
    s: [{}, { track: true, path: "bin/run", executable: false }],
    run: (o) => {
      const p = val(o, "path", "scripts/deploy.sh");
      if (p.startsWith("-")) fail("bBadPath", { value: p.slice(0, 40) });
      return out(
        [
          note(o, "1. See the mode changes git thinks happened (read-only)"),
          G(o, "diff", "--summary"),
          "",
          configBlock(o, [["core.fileMode", o.bool("track") ? "true" : "false"]], { scope: "local" }),
          "",
          note(o, "2. Set the executable bit in the repository on purpose (works even with fileMode=false)"),
          G(o, "update-index", `--chmod=${o.bool("executable", true) ? "+x" : "-x"}`, "--", p),
          G(o, "commit", "-m", `Set mode of ${p}`),
          "",
          note(o, "Existing noise: after setting fileMode=false git status should be clean again"),
        ].join("\n"),
        "file-mode.sh",
        {},
      );
    },
  }),

  "git-safe-directory-configuration-generator": mk({
    kind: "gen",
    refs: ["git-config"],
    kh: "កម្មវិធីបង្កើតការកំណត់ Safe Directory Git",
    ov: [
      'Fixes "detected dubious ownership in repository": adds the directory to safe.directory (only in global or system config). The wildcard * is refused.',
      'ជួសជុល "detected dubious ownership in repository"៖ បន្ថែមថតទៅ safe.directory (តែក្នុង config សកល ឬប្រព័ន្ធ)។ ប្រើ wildcard * ត្រូវបានបដិសេធ។',
    ],
    opts: [
      tx("paths", "/srv/repos/app", "Directories to trust, one per line (absolute paths).", "ថតដែលត្រូវទុកចិត្ត មួយក្នុងមួយបន្ទាត់ (ផ្លូវដាច់ខាត)។"),
      se(
        "scope",
        ["global", "system"],
        "global",
        "safe.directory is ignored in repository config.",
        "safe.directory ត្រូវបានមិនអើពើក្នុង config របស់ repository។",
      ),
      SH,
    ],
    s: [{}, { paths: "C:/work/app\n//server/share/repo", scope: "system", shell: "powershell" }],
    run: (o) => {
      const ps = listOpt(o, "paths");
      if (!ps.length) fail("emptyInput", { name: "paths" });
      for (const p of ps) {
        if (p === "*")
          fail("bParse", {
            what: "paths",
            detail: "* turns the ownership protection off for every repository; list the directories instead",
          });
        if (/[\u0000-\u001f]/.test(p) || p.startsWith("-")) fail("bBadPath", { value: p.slice(0, 40) });
      }
      const sc = S(o, "scope", "global");
      return out(
        [
          note(o, "Why: git refuses to run in a repository owned by another user (protection against malicious hooks/config)."),
          note(o, "Only trust directories whose contents you control."),
          "",
          ...ps.map((p) => G(o, "config", `--${sc}`, "--add", "safe.directory", p)),
          "",
          note(o, "Check"),
          G(o, "config", `--${sc}`, "--get-all", "safe.directory"),
          note(o, "Better when you can: fix the owner instead (chown -R $(whoami) <dir>) or clone as the right user."),
        ].join("\n"),
        "safe-directory.sh",
        {},
      );
    },
  }),

  "git-performance-configuration-generator": mk({
    kind: "gen",
    refs: ["git-config"],
    kh: "កម្មវិធីបង្កើតការកំណត់ប្រសិទ្ធភាព Git",
    ov: [
      "Speeds up Git on big repositories: file system monitor, untracked cache, many-files feature, parallel fetch, commit graph, scheduled maintenance. Each setting is explained.",
      "បង្កើនល្បឿន Git លើ repository ធំ៖ file system monitor untracked cache feature many-files fetch ស្របគ្នា commit graph ការថែទាំតាមកាលវិភាគ។ ការកំណត់នីមួយៗត្រូវបានពន្យល់។",
    ],
    opts: [
      se("profile", ["large-repo", "monorepo", "slow-disk", "minimal"], "large-repo", "What you are optimising.", "អ្វីដែលអ្នកកំពុងធ្វើឱ្យប្រសើរ។"),
      bo(
        "maintenance",
        true,
        "Show git maintenance start (background gc, prefetch, commit-graph).",
        "បង្ហាញ git maintenance start (gc ផ្ទៃខាងក្រោយ prefetch commit-graph)។",
      ),
      SCOPE_OPT,
      SH,
    ],
    s: [{}, { profile: "monorepo", scope: "local" }],
    run: (o) => {
      const p = S(o, "profile", "large-repo");
      const base: Pair[] = [
        ["core.untrackedCache", "true"],
        ["fetch.parallel", "0"],
        ["fetch.writeCommitGraph", "true"],
        ["protocol.version", "2"],
      ];
      const more: Record<string, Pair[]> = {
        "large-repo": [
          ["core.fsmonitor", "true"],
          ["feature.manyFiles", "true"],
        ],
        monorepo: [
          ["core.fsmonitor", "true"],
          ["feature.manyFiles", "true"],
          ["core.preloadIndex", "true"],
          ["pack.threads", "0"],
        ],
        "slow-disk": [
          ["core.preloadIndex", "true"],
          ["gc.auto", "256"],
        ],
        minimal: [],
      };
      return out(
        [
          configBlock(o, [...base, ...more[p]]),
          "",
          ...(o.bool("maintenance", true) ? [note(o, "Background maintenance for this repository"), G(o, "maintenance", "start"), ""] : []),
          note(o, "Notes"),
          note(o, "core.fsmonitor: Git 2.37+ built-in daemon on Windows/macOS; do not use on network drives"),
          note(o, "feature.manyFiles: index version 4 + untracked cache; older Git versions may not read the index"),
          note(o, "fetch.parallel=0 uses a sensible number of parallel submodule/remote fetches"),
          note(o, "Measure before and after: GIT_TRACE_PERFORMANCE=1 git status"),
        ].join("\n"),
        "performance.sh",
        {},
      );
    },
  }),
};
