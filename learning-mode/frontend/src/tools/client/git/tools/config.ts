/* Git Tools module config (agent B): generators for config files, parser, editor, formatter, validator, comparison and merge. Part 1 of 3. */
import { fullKey, maskValue, parseConfig, serializeConfig, setKey, unsetKey, type CfgEntry } from "../core/b-config";
import { KEYS, suggest } from "../core/b-config-keys";
import { SCOPE_OPT, configBlock, val, type Pair } from "../core/b-config-kit";
import { SAMPLE_GITCONFIG } from "../core/b-samples";
import {
  bo,
  clean,
  fail,
  inp,
  json,
  listOpt,
  mk,
  need,
  out,
  rawPath,
  refOpt,
  S,
  se,
  splitSections,
  table,
  ta,
  tx,
  withDefaults,
  withRelated,
  type GitTool,
} from "../core/b-kit";
import { configMore } from "./config-more";

export const CR = ["git-config"] as const;
const IN_CFG = inp(
  "Paste the contents of a git config file (.gitconfig, .git/config).",
  "បិទភ្ជាប់មាតិកាឯកសារ config របស់ git (.gitconfig, .git/config)។",
);
const check = (text: string): ReturnType<typeof parseConfig> => parseConfig(clean(text));

/** Lint findings of a config: syntax, value types, risky settings, typos. */
export function lintConfig(text: string): { level: string; line: number; message: string }[] {
  const { entries, problems } = check(text);
  const res: { level: string; line: number; message: string }[] = problems.map((p) => ({
    level: p.level,
    line: p.line,
    message: p.message,
  }));
  const add = (level: string, line: number, message: string) => res.push({ level, line, message });
  const seen = new Map<string, CfgEntry>();
  for (const e of entries) {
    const k = fullKey(e);
    const std = `${e.section}.${e.key}`;
    const t = e.sub === null ? KEYS[std] : undefined;
    const v = e.value;
    if (t && v !== null) {
      if (t === "bool" && !/^(true|false|yes|no|on|off|1|0)$/i.test(v)) add("error", e.line, `${k}: "${v}" is not a boolean (true/false)`);
      else if (t === "int" && !/^-?\d+[kmg]?$/i.test(v)) add("error", e.line, `${k}: "${v}" is not a number`);
      else if (Array.isArray(t) && !t.includes(v.toLowerCase())) add("error", e.line, `${k}: "${v}" is not one of ${t.join(", ")}`);
    } else if (!t && e.sub === null && ["core", "user", "init", "pull", "push", "fetch", "merge", "rebase", "commit"].includes(e.section)) {
      const s = suggest(std);
      add(
        "warn",
        e.line,
        s
          ? `${k} is not a known setting; did you mean ${s}?`
          : `${k} is not in the list of settings this tool knows (it may still be valid)`,
      );
    }
    if (
      seen.has(k) &&
      ![
        "credential.helper",
        "safe.directory",
        "remote.origin.fetch",
        "remote.origin.push",
        "url.insteadof",
        "include.path",
        "core.whitespace",
      ].includes(k.toLowerCase()) &&
      !/\.(fetch|push|path|helper|insteadof|pushinsteadof)$/.test(k)
    )
      add("info", e.line, `${k} is set again (the later value wins); first on line ${seen.get(k)!.line}`);
    seen.set(k, e);
    if (/^http(\..+)?\.sslverify$/i.test(k) && v !== null && /^(false|no|off|0)$/i.test(v))
      add(
        "error",
        e.line,
        "sslVerify=false switches off certificate checking: anyone on the network can read or change the traffic. Set http.sslCAInfo to your company CA instead.",
      );
    if (v !== null && /\b[a-z][a-z0-9+.-]*:\/\/[^/@\s:]+:[^/@\s]+@/i.test(v))
      add("error", e.line, `${k}: a password is stored in the URL. Use an SSH remote or a credential helper.`);
    if (v !== null && /\b(?:gh[pousr]_|github_pat_|glpat-)[A-Za-z0-9_-]+/.test(v)) add("error", e.line, `${k}: contains an access token`);
    if (k === "credential.helper" && v === "store")
      add(
        "warn",
        e.line,
        "credential.helper=store keeps passwords in plain text in ~/.git-credentials; use the OS keychain or Git Credential Manager",
      );
    if (e.section === "core" && e.key === "sshcommand" && v && /StrictHostKeyChecking\s*=?\s*no/i.test(v))
      add("warn", e.line, "StrictHostKeyChecking=no accepts any host key: man-in-the-middle attacks go unnoticed");
    if (std === "safe.directory" && v === "*")
      add("warn", e.line, "safe.directory=* disables the ownership protection for every repository");
    if (e.section === "alias" && v && v.startsWith("!")) add("info", e.line, `alias ${e.key} runs a shell command`);
    if (e.section === "user" && e.key === "email" && v !== null && !/^[^@\s]+@[^@\s]+$/.test(v))
      add("warn", e.line, "user.email does not look like an e-mail address");
  }
  return res.sort((a, b) => a.line - b.line);
}

const secretsIn = (entries: readonly CfgEntry[]): number =>
  entries.filter((e) => e.value !== null && maskValue(e.key, e.value) !== e.value).length;

export const configTools: Record<string, GitTool> = withRelated(
  withDefaults({
    "git-config-generator": mk({
      kind: "gen",
      refs: CR,
      kh: "កម្មវិធីបង្កើត Git Config",
      ov: [
        "A sensible starting configuration: identity, default branch, pull/push behaviour, prune, rerere, conflict style, colours. Shows the commands and the file text.",
        "ការកំណត់ចាប់ផ្តើមសមហេតុផល៖ អត្តសញ្ញាណ branch លំនាំដើម ឥរិយាបថ pull/push prune rerere រចនាប័ទ្មជម្លោះ ពណ៌។ បង្ហាញពាក្យបញ្ជា និងអត្ថបទឯកសារ។",
      ],
      opts: [
        tx("name", "Sok Dara", "user.name: the name stored in every commit.", "user.name៖ ឈ្មោះដែលរក្សាទុកក្នុងរាល់ commit។"),
        tx("email", "dara@example.com", "user.email: the e-mail stored in every commit.", "user.email៖ អ៊ីមែលដែលរក្សាទុកក្នុងរាល់ commit។"),
        tx(
          "defaultBranch",
          "main",
          "init.defaultBranch: name of the first branch of new repositories.",
          "init.defaultBranch៖ ឈ្មោះ branch ដំបូងនៃ repository ថ្មី។",
        ),
        se(
          "pull",
          ["ff-only", "rebase", "merge"],
          "ff-only",
          "How git pull combines: ff-only is the safest.",
          "របៀប git pull បញ្ចូល៖ ff-only សុវត្ថិភាពបំផុត។",
        ),
        bo(
          "pushAutoSetup",
          true,
          "push.autoSetupRemote: first push creates the upstream.",
          "push.autoSetupRemote៖ push ដំបូងបង្កើត upstream។",
        ),
        bo("prune", true, "fetch.prune: drop remote branches deleted upstream.", "fetch.prune៖ ទម្លាក់ branch remote ដែលបានលុបនៅ upstream។"),
        bo("rerere", false, "rerere.enabled: remember conflict resolutions.", "rerere.enabled៖ ចងចាំដំណោះស្រាយជម្លោះ។"),
        se(
          "conflictStyle",
          ["merge", "diff3", "zdiff3"],
          "zdiff3",
          "merge.conflictStyle: zdiff3 shows the common base (Git 2.35+).",
          "merge.conflictStyle៖ zdiff3 បង្ហាញមូលដ្ឋានរួម (Git 2.35+)។",
        ),
        SCOPE_OPT,
        se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the commands are quoted for.", "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។"),
      ],
      s: [{}, { name: "Chan Sopheak", email: "sopheak@example.org", pull: "rebase", rerere: true, scope: "local" }],
      run: (o) => {
        const e: Pair[] = [
          ["user.name", val(o, "name")],
          ["user.email", val(o, "email")],
          ["init.defaultBranch", val(o, "defaultBranch", "main")],
          ["pull.ff", S(o, "pull", "ff-only") === "ff-only" ? "only" : ""],
          ["pull.rebase", S(o, "pull", "ff-only") === "rebase" ? "true" : ""],
          ["push.autoSetupRemote", o.bool("pushAutoSetup", true) ? "true" : ""],
          ["fetch.prune", o.bool("prune", true) ? "true" : ""],
          ["rerere.enabled", o.bool("rerere") ? "true" : ""],
          ["merge.conflictStyle", S(o, "conflictStyle", "zdiff3")],
          ["color.ui", "auto"],
        ];
        return out(configBlock(o, e), "gitconfig.sh", {});
      },
    }),

    "git-config-editor": mk({
      kind: "parse",
      input: true,
      sensitive: true,
      refs: CR,
      kh: "កម្មវិធីកែ Git Config",
      ov: [
        "Sets and unsets keys in a pasted git config and returns the cleaned file (canonical layout; comments are not kept).",
        "កំណត់ និងលុបគន្លឹះក្នុង git config ដែលបានបិទភ្ជាប់ ហើយត្រឡប់ឯកសារស្អាត (ប្លង់ស្តង់ដារ មតិមិនត្រូវបានរក្សា)។",
      ],
      limPlus: [
        "Comments in the original are lost; multi-valued keys keep all values unless you unset them.",
        "មតិក្នុងឯកសារដើមបាត់ គន្លឹះដែលមានតម្លៃច្រើនរក្សាតម្លៃទាំងអស់លុះត្រាតែអ្នកលុប។",
      ],
      opts: [
        IN_CFG,
        ta(
          "set",
          "key=value lines to set, for example user.email=me@example.com",
          "បន្ទាត់ key=value ដែលត្រូវកំណត់ ឧទាហរណ៍ user.email=me@example.com",
        ),
        ta("unset", "Keys to remove, one per line.", "គន្លឹះដែលត្រូវលុប មួយក្នុងមួយបន្ទាត់។"),
      ],
      s: [
        { input: SAMPLE_GITCONFIG, set: "user.email=new@example.com\ncore.autocrlf=false", unset: "http.sslVerify" },
        { input: "[core]\n\tbare = false\n", set: "user.name=Dara" },
      ],
      run: (o, text) => {
        let e = check(need(text)).entries;
        let n = 0;
        for (const l of listOpt(o, "set")) {
          const i = l.indexOf("=");
          if (i < 1) fail("bParse", { what: "set", detail: `"${l.slice(0, 40)}" is not key=value` });
          e = setKey(e, l.slice(0, i).trim(), l.slice(i + 1).trim());
          n += 1;
        }
        for (const k of listOpt(o, "unset")) e = unsetKey(e, k);
        return out(serializeConfig(e), "gitconfig", { set: n });
      },
    }),

    "git-config-parser": mk({
      kind: "parse",
      input: true,
      sensitive: true,
      refs: CR,
      kh: "កម្មវិធីបកស្រាយ Git Config",
      ov: [
        "Parses a git config into the flat key=value list that git config --list prints (with the line numbers), or JSON. Passwords and tokens are masked.",
        "បកស្រាយ git config ទៅជាបញ្ជី key=value ដែល git config --list បោះពុម្ព (ជាមួយលេខបន្ទាត់) ឬ JSON។ ពាក្យសម្ងាត់ និង token ត្រូវបានបិទបាំង។",
      ],
      opts: [IN_CFG, se("format", ["list", "json", "table"], "table", "Output format.", "ទម្រង់លទ្ធផល។")],
      s: [{ input: SAMPLE_GITCONFIG }, { input: SAMPLE_GITCONFIG, format: "json" }],
      run: (o, text) => {
        const p = check(need(text));
        const rows = p.entries.map((e) => ({ line: e.line, key: fullKey(e), value: e.value === null ? null : maskValue(e.key, e.value) }));
        const f = S(o, "format", "table");
        if (f === "json")
          return out(json({ entries: rows, problems: p.problems }), "gitconfig.json", { entries: rows.length }, "application/json");
        if (f === "list")
          return out(rows.map((r) => (r.value === null ? r.key : `${r.key}=${r.value}`)).join("\n"), "config-list.txt", {
            entries: rows.length,
          });
        return out(
          [
            table(
              ["Line", "Key", "Value"],
              rows.map((r) => [r.line, r.key, r.value ?? "(true)"]),
            ),
            ...(p.problems.length ? ["", ...p.problems.map((x) => `line ${x.line} [${x.level}] ${x.message}`)] : []),
          ].join("\n"),
          "config.txt",
          { entries: rows.length, secrets: secretsIn(p.entries) },
        );
      },
    }),

    "git-config-formatter": mk({
      kind: "parse",
      input: true,
      sensitive: true,
      refs: CR,
      kh: "កម្មវិធីរៀបចំទម្រង់ Git Config",
      ov: [
        "Rewrites a git config in git's own layout: [section] headers, one tab, key = value, minimal quoting, sections merged. Comments are dropped.",
        "សរសេរ git config ឡើងវិញក្នុងប្លង់របស់ git៖ ក្បាល [section] មួយ tab key = value សញ្ញាសម្រង់តិចតួច ផ្នែកត្រូវបានបញ្ចូលគ្នា។ មតិត្រូវបានលុប។",
      ],
      opts: [IN_CFG, bo("sort", false, "Sort sections and keys alphabetically.", "តម្រៀបផ្នែក និងគន្លឹះតាមអក្ខរក្រម។")],
      s: [{ input: SAMPLE_GITCONFIG }, { input: "[core]\neditor=vim\n[user]\nname=A\n[core]\nautocrlf=true\n", sort: true }],
      run: (o, text) => {
        const p = check(need(text));
        let e = p.entries;
        if (o.bool("sort"))
          e = [...e].sort(
            (a, b) => a.section.localeCompare(b.section) || (a.sub ?? "").localeCompare(b.sub ?? "") || a.key.localeCompare(b.key),
          );
        return out(serializeConfig(e), "gitconfig", { entries: e.length, secrets: secretsIn(e) });
      },
    }),

    "git-config-validator": mk({
      kind: "parse",
      input: true,
      sensitive: true,
      refs: CR,
      kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Git Config",
      ov: [
        "Checks a git config: syntax, value types (booleans, enums, numbers), typos in key names, and risky settings (sslVerify=false, passwords in URLs, plain-text credential store, safe.directory=*).",
        "ពិនិត្យ git config៖ វាក្យសម្ព័ន្ធ ប្រភេទតម្លៃ (boolean enum លេខ) ការវាយខុសឈ្មោះគន្លឹះ និងការកំណត់ហានិភ័យ (sslVerify=false ពាក្យសម្ងាត់ក្នុង URL ឃ្លាំងព័ត៌មានសម្គាល់អត្ថបទធម្មតា safe.directory=*)។",
      ],
      limPlus: [
        "The key list covers the common settings only: an unknown key is a hint, not proof of an error.",
        "បញ្ជីគន្លឹះគ្របដណ្តប់តែការកំណត់ទូទៅ៖ គន្លឹះមិនស្គាល់គឺជាជំនួយ មិនមែនភស្តុតាងកំហុសទេ។",
      ],
      opts: [IN_CFG],
      s: [{ input: SAMPLE_GITCONFIG }, { input: "[core]\n\tautocrlf = maybe\n\teditr = vim\n[push]\n\tdefault = sample\n" }],
      run: (_o, text) => {
        const f = lintConfig(need(text));
        const errs = f.filter((x) => x.level === "error").length;
        return out(
          [
            f.length ? `${f.length} finding(s), ${errs} error(s)` : "No problems found.",
            ...f.map((x) => `  line ${x.line} [${x.level}] ${x.message}`),
          ].join("\n"),
          "config-check.txt",
          { findings: f.length, errors: errs },
        );
      },
    }),

    "git-config-comparison": mk({
      kind: "parse",
      input: true,
      sensitive: true,
      refs: CR,
      kh: "ការប្រៀបធៀប Git Config",
      ov: [
        "Compares two git configs key by key: only in A, only in B and different values. Secrets are masked. Sections: === A === and === B ===.",
        "ប្រៀបធៀប git config ពីរតាមគន្លឹះ៖ មានតែក្នុង A មានតែក្នុង B និងតម្លៃខុសគ្នា។ អាថ៌កំបាំងត្រូវបានបិទបាំង។ ផ្នែក៖ === A === និង === B ===។",
      ],
      opts: [inp("Sections: === A === and === B ===.", "ផ្នែក៖ === A === និង === B ===។")],
      s: [
        {
          input: `=== A ===\n${SAMPLE_GITCONFIG}=== B ===\n[user]\n\tname = Sok Dara\n\temail = work@corp.example\n[pull]\n\trebase = true\n`,
        },
        { input: "=== A ===\n[core]\n\tbare = false\n=== B ===\n[core]\n\tbare = false\n" },
      ],
      run: (_o, text) => {
        const s = splitSections(need(text), ["A", "B"]);
        const mp = (t: string) => {
          const m = new Map<string, string[]>();
          for (const e of check(t).entries)
            m.set(fullKey(e), [...(m.get(fullKey(e)) ?? []), e.value === null ? "(true)" : maskValue(e.key, e.value)]);
          return m;
        };
        const a = mp(s.A);
        const b = mp(s.B);
        const keys = [...new Set([...a.keys(), ...b.keys()])].sort();
        const rows: string[][] = [];
        for (const k of keys) {
          const x = a.get(k)?.join(" | ");
          const y = b.get(k)?.join(" | ");
          if (x === y) continue;
          rows.push([k, x ?? "-", y ?? "-", x === undefined ? "only B" : y === undefined ? "only A" : "different"]);
        }
        return out(
          [
            rows.length ? table(["Key", "A", "B", "Result"], rows) : "The two configs are equivalent.",
            "",
            `${keys.length - rows.length} identical key(s)`,
          ].join("\n"),
          "config-compare.txt",
          { differences: rows.length },
        );
      },
    }),

    "git-config-merger": mk({
      kind: "parse",
      input: true,
      sensitive: true,
      refs: CR,
      kh: "កម្មវិធីបញ្ចូល Git Config",
      ov: [
        "Merges several git configs in order (like system, global, local): later files override earlier single-valued keys, multi-valued keys are added. Sections: === name ===.",
        "បញ្ចូល git config ច្រើនតាមលំដាប់ (ដូច system, global, local)៖ ឯកសារក្រោយបដិសេធគន្លឹះតម្លៃតែមួយមុន គន្លឹះតម្លៃច្រើនត្រូវបានបន្ថែម។ ផ្នែក៖ === name ===។",
      ],
      opts: [
        inp(
          "Several configs, each after a line === name ===, lowest priority first.",
          "config ច្រើន មួយៗបន្ទាប់ពីបន្ទាត់ === name === អាទិភាពទាបបំផុតមុន។",
        ),
      ],
      s: [
        {
          input:
            "=== global ===\n[user]\n\tname = A\n\temail = a@x.org\n[core]\n\teditor = vim\n=== local ===\n[user]\n\temail = work@x.org\n",
        },
        { input: "=== a ===\n[safe]\n\tdirectory = /a\n=== b ===\n[safe]\n\tdirectory = /b\n" },
      ],
      run: (_o, text) => {
        const multi = new Set(["safe.directory", "credential.helper", "include.path", "core.whitespace"]);
        let all: CfgEntry[] = [];
        const parts = clean(need(text))
          .split(/^={3,}\s*.+?\s*={3,}\s*$/m)
          .slice(1);
        for (const part of parts)
          for (const e of check(part).entries)
            all =
              multi.has(`${e.section}.${e.key}`) || /\.(fetch|push|insteadof|path|helper)$/.test(fullKey(e))
                ? [...all, e]
                : setKey(all, fullKey(e), e.value);
        return out(serializeConfig(all), "gitconfig", { entries: all.length });
      },
    }),

    "git-global-configuration-generator": mk({
      kind: "gen",
      refs: CR,
      kh: "កម្មវិធីបង្កើតការកំណត់ Git សកល",
      ov: [
        "Global (~/.gitconfig) settings for your own machine: identity, editor, line endings for your OS, credential helper and a few quality-of-life options.",
        "ការកំណត់សកល (~/.gitconfig) សម្រាប់ម៉ាស៊ីនរបស់អ្នក៖ អត្តសញ្ញាណ កម្មវិធីកែ ចុងបន្ទាត់សម្រាប់ OS របស់អ្នក credential helper និងជម្រើសងាយស្រួលមួយចំនួន។",
      ],
      opts: [
        tx("name", "Sok Dara", "user.name: the name stored in every commit.", "user.name៖ ឈ្មោះដែលរក្សាទុកក្នុងរាល់ commit។"),
        tx("email", "dara@example.com", "user.email: the e-mail stored in every commit.", "user.email៖ អ៊ីមែលដែលរក្សាទុកក្នុងរាល់ commit។"),
        se("os", ["windows", "macos", "linux"], "linux", "Your operating system.", "ប្រព័ន្ធប្រតិបត្តិការរបស់អ្នក។"),
        tx("editor", "code --wait", "core.editor: editor Git opens for messages.", "core.editor៖ កម្មវិធីកែដែល Git បើកសម្រាប់សារ។"),
        se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the commands are quoted for.", "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។"),
      ],
      s: [{}, { os: "windows", editor: "notepad", shell: "powershell" }],
      run: (o) => {
        const os = S(o, "os", "linux");
        const e: Pair[] = [
          ["user.name", val(o, "name")],
          ["user.email", val(o, "email")],
          ["core.editor", val(o, "editor")],
          ["init.defaultBranch", "main"],
          ["core.autocrlf", os === "windows" ? "true" : "input"],
          ["credential.helper", os === "windows" ? "manager" : os === "macos" ? "osxkeychain" : "cache --timeout=3600"],
          ["pull.ff", "only"],
          ["push.autoSetupRemote", "true"],
        ];
        return out(configBlock(o, e, { scope: "global" }), "global-config.sh", {});
      },
    }),

    "git-local-configuration-generator": mk({
      kind: "gen",
      refs: CR,
      kh: "កម្មវិធីបង្កើតការកំណត់ Git មូលដ្ឋាន",
      ov: [
        "Per-repository settings stored in .git/config: a different identity for this project, hooks path, commit template, file mode and upstream tracking.",
        "ការកំណត់ក្នុងមួយ repository ដែលរក្សាទុកក្នុង .git/config៖ អត្តសញ្ញាណផ្សេងសម្រាប់គម្រោងនេះ hooks path commit template file mode និង upstream tracking។",
      ],
      opts: [
        tx("name", "", "user.name for this repository (empty = keep the global one).", "user.name សម្រាប់ repository នេះ (ទទេ = រក្សាសកល)។"),
        tx("email", "work@example.com", "user.email for this repository.", "user.email សម្រាប់ repository នេះ។"),
        tx("hooksPath", "", "core.hooksPath, for example .githooks", "core.hooksPath ឧទាហរណ៍ .githooks"),
        tx("commitTemplate", "", "commit.template path.", "ផ្លូវ commit.template។"),
        bo("fileMode", true, "Track the executable bit (core.fileMode).", "តាមដាន executable bit (core.fileMode)។"),
        se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the commands are quoted for.", "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។"),
      ],
      s: [{}, { name: "Dara", hooksPath: ".githooks", fileMode: false }],
      run: (o) =>
        out(
          configBlock(
            o,
            [
              ["user.name", val(o, "name")],
              ["user.email", val(o, "email")],
              ["core.hooksPath", val(o, "hooksPath")],
              ["commit.template", val(o, "commitTemplate")],
              ["core.fileMode", o.bool("fileMode", true) ? "" : "false"],
            ],
            { scope: "local" },
          ),
          "local-config.sh",
          {},
        ),
    }),

    "git-system-configuration-generator": mk({
      kind: "gen",
      refs: CR,
      kh: "កម្មវិធីបង្កើតការកំណត់ Git ប្រព័ន្ធ",
      ov: [
        "System-wide settings (/etc/gitconfig) for every user on a machine: corporate CA, proxy, safe directories, credential helper. Needs administrator rights.",
        "ការកំណត់ទូទាំងប្រព័ន្ធ (/etc/gitconfig) សម្រាប់អ្នកប្រើគ្រប់គ្នាលើម៉ាស៊ីន៖ CA ក្រុមហ៊ុន proxy ថតសុវត្ថិភាព credential helper។ ត្រូវការសិទ្ធិអ្នកគ្រប់គ្រង។",
      ],
      opts: [
        tx("caBundle", "/etc/ssl/certs/corp-ca.pem", "http.sslCAInfo path (empty = skip).", "ផ្លូវ http.sslCAInfo (ទទេ = រំលង)។"),
        tx("proxy", "", "http.proxy URL without credentials (empty = none).", "URL http.proxy ដោយគ្មាន credential (ទទេ = គ្មាន)។"),
        tx("safeDirectory", "", "safe.directory path to trust (not *).", "ផ្លូវ safe.directory ដែលត្រូវទុកចិត្ត (មិនមែន *)។"),
        tx(
          "credentialHelper",
          "",
          "credential.helper (manager, osxkeychain, libsecret ...).",
          "credential.helper (manager, osxkeychain, libsecret ...)។",
        ),
        se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the commands are quoted for.", "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។"),
      ],
      s: [{}, { proxy: "http://proxy.corp.example:8080", safeDirectory: "/srv/repos/app", credentialHelper: "manager" }],
      run: (o) => {
        const proxy = val(o, "proxy");
        if (/\/\/[^/@]*@/.test(proxy)) fail("bParse", { what: "proxy", detail: "do not put a user name or password in the proxy URL" });
        const sd = val(o, "safeDirectory");
        if (sd === "*")
          fail("bParse", {
            what: "safeDirectory",
            detail: "* switches the protection off for every repository; list the directory instead",
          });
        return out(
          configBlock(
            o,
            [
              ["http.sslCAInfo", val(o, "caBundle")],
              ["http.proxy", proxy],
              ["safe.directory", sd],
              ["credential.helper", val(o, "credentialHelper")],
            ],
            { scope: "system" },
          ),
          "system-config.sh",
          {},
        );
      },
    }),

    "git-worktree-configuration-generator": mk({
      kind: "gen",
      refs: ["git-config", "git-worktree"],
      kh: "កម្មវិធីបង្កើតការកំណត់ Git Worktree",
      ov: [
        "Settings that apply to one worktree only (extensions.worktreeConfig): for example a different sparse checkout or identity per linked worktree.",
        "ការកំណត់ដែលអនុវត្តតែលើ worktree មួយ (extensions.worktreeConfig)៖ ឧទាហរណ៍ sparse checkout ឬអត្តសញ្ញាណផ្សេងសម្រាប់ worktree ដែលបានភ្ជាប់នីមួយៗ។",
      ],
      opts: [
        tx("email", "", "user.email for this worktree.", "user.email សម្រាប់ worktree នេះ។"),
        bo("sparse", false, "Enable sparse checkout for this worktree.", "បើក sparse checkout សម្រាប់ worktree នេះ។"),
        tx("path", "../feature-wt", "Path of a new linked worktree to create.", "ផ្លូវនៃ worktree ថ្មីដែលត្រូវបង្កើត។"),
        tx("branch", "feature/x", "Branch for the new worktree.", "branch សម្រាប់ worktree ថ្មី។"),
        se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the commands are quoted for.", "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។"),
      ],
      s: [{}, { email: "dara@work.example", sparse: true }],
      run: (o) =>
        out(
          `${configBlock(
            o,
            [
              ["user.email", val(o, "email")],
              ["core.sparseCheckout", o.bool("sparse") ? "true" : ""],
            ],
            { scope: "worktree" },
          )}\n\n# Create the worktree\ngit worktree add ${rawPath(o, "path", "../feature-wt")} -b ${refOpt(o, "branch", "feature/x")}`,
          "worktree-config.sh",
          {},
        ),
    }),

    ...configMore,
  }),
);
