/* Git Commit Tools part 1 (agent A): message writing, Conventional Commits, trailers and rewriting commands. */
import {} from "../core/git-cli";
import { bo, c, multi, inp, json, line, mk, need, nu, out, se, ta, tx, withRelated, type GitTool } from "../core/git-common";
import { DEFAULT_TYPES, buildConventional, parseConventional, validateConventional } from "../core/conventional";

import { commitMoreTools } from "./commit-more";
import { commitTextTools } from "./commit-text";
import { FOOT_OPTS, R, SH, TYPES, commitCmd, footerList, g, messages, oneLine, wrapText } from "../core/a-commit-kit";

const msgGen = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតសារ Git Commit",
  ov: [
    "Writes a well-formed commit message (subject up to 50 characters, blank line, body wrapped at 72, footers) from its parts and gives the git commit command that uses it.",
    "សរសេរសារ commit ត្រឹមត្រូវ (ប្រធានបទរហូតដល់ 50 តួអក្សរ បន្ទាត់ទទេ តួសារបត់ត្រឹម 72 footer) ពីផ្នែករបស់វា ហើយផ្តល់ពាក្យបញ្ជា git commit ដែលប្រើវា។",
  ],
  opts: [
    tx("subject", "Add range support to the parser", "Subject line in the imperative mood.", "បន្ទាត់ប្រធានបទជាទម្រង់បញ្ជា។"),
    ta("body", "Explain what changed and why, not how.", "ពន្យល់ថាអ្វីបានផ្លាស់ប្តូរ និងហេតុអ្វី មិនមែនដោយរបៀបណាទេ។"),
    ...FOOT_OPTS,
    nu("wrap", 72, 40, 200, "Wrap the body at this width.", "បត់តួសារត្រឹមទទឹងនេះ។"),
    c("shell"),
  ],
  s: [
    { subject: "Add range support to the parser", body: "The parser rejected ^1.2 style ranges. Support them so the CLI matches npm." },
    { subject: "Fix crash on empty config", footers: "Closes #42\nReviewed-by: Ada <ada@example.com>", shell: "powershell" },
  ],
  refs: R,
  run: (o) => {
    const subject = oneLine(o, "subject", "", true);
    const msg = [
      subject,
      wrapText(multi(o, "body"), o.int("wrap", 72, 40, 200)),
      footerList(multi(o, "footers"))
        .map((f) => `${f.token}${f.sep === ":" ? ": " : " #"}${f.value}`)
        .join("\n"),
    ]
      .filter(Boolean)
      .join("\n\n");
    const notes = [
      subject.length > 72
        ? "ERROR subject is longer than 72 characters (hard limit of most tools)"
        : subject.length > 50
          ? "WARN subject is longer than 50 characters (recommended limit)"
          : "",
      /\.$/.test(subject) ? "WARN subject ends with a period" : "",
    ].filter(Boolean);
    return out(
      [msg, "", "# ---", ...notes.map((n) => `# ${n}`), `# ${commitCmd(msg, SH(o)).split("\n").join("\n# ")}`].join("\n"),
      "commit-message.txt",
    );
  },
});
const msgValidator = mk({
  kind: "parse",
  kh: "ឧបករណ៍ផ្ទៀងផ្ទាត់សារ Git Commit",
  ov: [
    "Checks commit messages against the usual rules: subject length, blank second line, no trailing period, capital letter, imperative mood and body line length. Several messages can be separated by a line with only ---.",
    "ពិនិត្យសារ commit តាមច្បាប់ទូទៅ៖ ប្រវែងប្រធានបទ បន្ទាត់ទីពីរទទេ គ្មានចុងបញ្ចប់ដោយក្បៀស អក្សរធំ ទម្រង់បញ្ជា និងប្រវែងបន្ទាត់តួសារ។ អាចបំបែកសារច្រើនដោយបន្ទាត់ដែលមានតែ ---។",
  ],
  opts: [
    inp("Commit message(s); separate several with a line containing only ---.", "សារ commit មួយ ឬច្រើន៖ បំបែកដោយបន្ទាត់ដែលមានតែ ---។"),
    nu("subjectMax", 50, 20, 120, "Subject length that triggers a warning.", "ប្រវែងប្រធានបទដែលបង្កការព្រមាន។"),
    nu("bodyMax", 72, 40, 200, "Body line length that triggers a warning.", "ប្រវែងបន្ទាត់តួសារដែលបង្កការព្រមាន។"),
  ],
  s: [
    { input: "Add range support\n\nThe parser rejected ^1.2.\n---\nfixed stuff." },
    {
      input: "A very long subject line that keeps going well past the recommended fifty characters limit.\nno blank line here",
      subjectMax: 50,
    },
  ],
  refs: R,
  run: (o, text) => {
    const res: string[] = [];
    let n = 0;
    for (const m of messages(text)) {
      n += 1;
      const L = m.split("\n");
      const s = L[0];
      const p: string[] = [];
      if (!s.trim()) p.push("ERROR empty subject");
      if (s.length > o.int("subjectMax", 50)) p.push(`WARN subject is ${s.length} characters (limit ${o.int("subjectMax", 50)})`);
      if (s.length > 72) p.push("ERROR subject exceeds 72 characters");
      if (L.length > 1 && L[1] !== "") p.push("ERROR the second line must be blank");
      if (/[.]$/.test(s)) p.push("WARN subject ends with a period");
      if (/^[a-z]/.test(s) && !parseConventional(s).commit) p.push("WARN subject does not start with a capital letter");
      if (/^(added|fixed|updated|removed|changed|adds|fixes|updates)\b/i.test(s)) p.push("WARN use the imperative mood: Add, Fix, Update");
      if (/^(wip|tmp|stuff|fix|update|changes)\.?$/i.test(s.trim())) p.push("WARN subject says nothing: describe the change");
      L.slice(2).forEach((b, i) => {
        if (b.length > o.int("bodyMax", 72) && !/https?:\/\//.test(b)) p.push(`WARN body line ${i + 1} is ${b.length} characters`);
      });
      res.push(
        `${p.some((x) => x.startsWith("ERROR")) ? "FAIL" : p.length ? "WARN" : "OK  "} #${n} ${s.slice(0, 70)}`,
        ...p.map((x) => `       ${x}`),
      );
    }
    return out(res.join("\n"), "commit-validate.txt");
  },
});

const msgFormatter = mk({
  kind: "parse",
  kh: "ឧបករណ៍ធ្វើទ្រង់ទ្រាយសារ Git Commit",
  ov: [
    "Cleans a commit message: trims trailing spaces, strips comment lines starting with #, puts one blank line after the subject, wraps the body at the chosen width and keeps lists and indented blocks.",
    "សម្អាតសារ commit៖ កាត់ចន្លោះចុង លុបបន្ទាត់មតិយោបល់ដែលចាប់ផ្តើមដោយ # ដាក់បន្ទាត់ទទេមួយក្រោយប្រធានបទ បត់តួសារតាមទទឹងដែលបានជ្រើស និងរក្សាបញ្ជី និងប្លុកចូលបន្ទាត់។",
  ],
  opts: [
    inp("Commit message.", "សារ commit។"),
    nu("wrap", 72, 40, 200, "Wrap width.", "ទទឹងបត់។"),
    bo("stripComments", true, "Remove lines starting with #.", "លុបបន្ទាត់ដែលចាប់ផ្តើមដោយ #។"),
  ],
  s: [
    {
      input:
        "add feature  \nsecond line directly\nThis is a long paragraph that should be wrapped at the chosen width because it keeps going and going without any line breaks at all.\n# comment",
    },
    { input: "Fix bug\n\n- item one\n- item two\n\nCloses #1", wrap: 60 },
  ],
  refs: R,
  run: (o, text) => {
    const raw = need(text)
      .split("\n")
      .map((l) => l.replace(/\s+$/, ""))
      .filter((l) => !(o.bool("stripComments", true) && l.startsWith("#")));
    const subject = (raw.shift() ?? "").trim();
    const body = raw
      .join("\n")
      .replace(/^\n+/, "")
      .replace(/\n{3,}/g, "\n\n");
    return out([subject, ...(body ? ["", wrapText(body, o.int("wrap", 72))] : [])].join("\n"), "commit-message.txt");
  },
});

const msgParser = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគសារ Git Commit",
  ov: [
    "Splits a commit message into subject, body and trailers (the way git interpret-trailers sees them) and shows the lengths.",
    "បំបែកសារ commit ទៅជាប្រធានបទ តួសារ និង trailer (តាមរបៀបដែល git interpret-trailers មើលឃើញ) ហើយបង្ហាញប្រវែង។",
  ],
  opts: [inp("Commit message.", "សារ commit។"), c("format")],
  s: [
    { input: "Add range support\n\nThe parser rejected ranges.\n\nCloses: #12\nCo-authored-by: Ada <ada@example.com>" },
    { input: "wip", format: "json" },
  ],
  refs: [...R, "git-commit"],
  run: (o, text) => {
    const L = need(text).split("\n");
    const subject = L[0];
    let end = L.length;
    const tr: string[] = [];
    while (end > 1 && (/^[A-Za-z][A-Za-z0-9-]*(: | #).+/.test(L[end - 1]) || (tr.length && L[end - 1].startsWith(" ")))) {
      tr.unshift(L[end - 1]);
      end -= 1;
    }
    if (!(end > 1 && L[end - 1] === "")) {
      tr.length = 0;
      end = L.length;
    }
    const body = L.slice(2, tr.length ? end - 1 : end)
      .join("\n")
      .trim();
    const r = {
      subject,
      subjectLength: subject.length,
      body,
      trailers: tr.map((t) => {
        const m = /^([^:#]+)(?::\s*| #)(.*)$/.exec(t);
        return { key: m?.[1] ?? t, value: m?.[2] ?? "" };
      }),
    };
    return o.str("format", "text") === "json"
      ? out(json(r), "commit-message.json", {}, "application/json")
      : out(
          [
            `Subject (${r.subjectLength}): ${subject}`,
            `Body: ${body ? `\n${body}` : "(none)"}`,
            `Trailers: ${r.trailers.length ? "" : "(none)"}`,
            ...r.trailers.map((t) => `  ${t.key}: ${t.value}`),
          ].join("\n"),
          "commit-message.txt",
        );
  },
});

const template = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Template សារ Git Commit",
  ov: [
    "Generates a commit message template file (.gitmessage) with hints as comments and the git config commands that make Git open it for every commit.",
    "បង្កើតឯកសារ template សារ commit (.gitmessage) ជាមួយគន្លឹះជាមតិយោបល់ និងពាក្យបញ្ជា git config ដែលធ្វើឲ្យ Git បើកវាសម្រាប់រាល់ commit។",
  ],
  opts: [
    se("style", ["plain", "conventional"], "plain", "Template style.", "រចនាប់ម៉ាត់ template។"),
    se("scope", ["local", "global"], "global", "Where to register it.", "កន្លែងចុះឈ្មោះវា។"),
    c("shell"),
  ],
  s: [{ style: "plain" }, { style: "conventional", scope: "local" }],
  refs: [...R, "git-config"],
  run: (o) => {
    const sh = SH(o);
    const conv = o.str("style", "plain") === "conventional";
    const t = conv
      ? "# <type>(<scope>): <description>   (types: " +
        TYPES.join(", ") +
        ")\n\n# Body: what and why, wrapped at 72 characters\n\n# Footers: Closes #123 / BREAKING CHANGE: ...\n"
      : "# Subject: imperative, at most 50 characters, no period\n\n# Body: what and why (not how), wrapped at 72 characters\n\n# Footers: Closes #123, Co-authored-by: Name <email>\n";
    return out(
      [
        `# ~/.gitmessage`,
        t,
        "# Register it",
        g(sh, "config", `--${o.str("scope", "global")}`, "commit.template", "~/.gitmessage"),
        "# Lines starting with # are removed by Git when you save the message (default cleanup).",
      ].join("\n"),
      "gitmessage.txt",
    );
  },
});

const convGen = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើត Conventional Commit",
  ov: [
    "Builds a Conventional Commits 1.0.0 message from type, scope, description, body, breaking change text and footers, validates it by parsing it back and gives the git commit command.",
    "បង្កើតសារ Conventional Commits 1.0.0 ពីប្រភេទ scope ការពិពណ៌នា តួសារ អត្ថបទ breaking change និង footer ផ្ទៀងផ្ទាត់វាដោយវិភាគត្រឡប់ ហើយផ្តល់ពាក្យបញ្ជា git commit។",
  ],
  opts: [
    se("type", TYPES, "feat", "Commit type.", "ប្រភេទ commit។"),
    tx("scope", "", "Scope in parentheses, for example api.", "scope ក្នុងវង់ក្រចក ឧទាហរណ៍ api។"),
    tx("description", "add range support", "Short description, imperative, no period.", "ការពិពណ៌នាខ្លី ទម្រង់បញ្ជា គ្មានក្បៀស។"),
    ta("body", "Longer explanation.", "ការពន្យល់វែងជាង។"),
    tx(
      "breaking",
      "",
      "Breaking change text (adds ! and a BREAKING CHANGE footer).",
      "អត្ថបទ breaking change (បន្ថែម ! និង footer BREAKING CHANGE)។",
    ),
    ...FOOT_OPTS,
    c("shell"),
  ],
  s: [
    { type: "feat", scope: "parser", description: "add range support" },
    { type: "fix", description: "handle empty config", breaking: "The config file is now required.", footers: "Closes #42" },
  ],
  refs: R,
  run: (o) => {
    const msg = buildConventional({
      type: o.str("type", "feat") ?? "feat",
      scope: oneLine(o, "scope"),
      description: oneLine(o, "description", "", true),
      body: multi(o, "body"),
      breaking: Boolean(line(o, "breaking")),
      breakingText: line(o, "breaking"),
      footers: footerList(multi(o, "footers")),
    });
    const bad = validateConventional(msg);
    return out(
      [
        msg,
        "",
        ...(bad.length ? bad.map((b) => `# WARN ${b}`) : ["# valid Conventional Commit"]),
        `# ${commitCmd(msg, SH(o)).split("\n").join("\n# ")}`,
      ].join("\n"),
      "commit-message.txt",
    );
  },
});

const convValidator = mk({
  kind: "parse",
  kh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ Conventional Commit",
  ov: [
    "Validates commit messages against Conventional Commits 1.0.0 and your rules (allowed types, scope required, header length, no trailing period). Separate messages with a line holding only ---.",
    "ផ្ទៀងផ្ទាត់សារ commit តាម Conventional Commits 1.0.0 និងច្បាប់របស់អ្នក (ប្រភេទដែលអនុញ្ញាត ត្រូវការ scope ប្រវែង header គ្មានក្បៀសចុង)។ បំបែកសារដោយបន្ទាត់ដែលមានតែ ---។",
  ],
  opts: [
    inp("Commit message(s), separated by a line with only ---.", "សារ commit មួយ ឬច្រើន បំបែកដោយបន្ទាត់ដែលមានតែ ---។"),
    tx("types", DEFAULT_TYPES.join(","), "Allowed types, comma separated.", "ប្រភេទដែលអនុញ្ញាត បំបែកដោយក្បៀស។"),
    bo("scopeRequired", false, "Require a scope.", "ទាមទារ scope។"),
    nu("maxHeader", 72, 20, 200, "Maximum first line length.", "ប្រវែងអតិបរមានៃបន្ទាត់ដំបូង។"),
    bo("imperative", false, "Warn about past or -ing verbs.", "ព្រមានអំពីកិរិយាសព្ទអតីតកាល ឬ -ing។"),
  ],
  s: [
    { input: "feat(api): add export\n---\nfixed: stuff." },
    { input: "feat!: drop v1\n\nBREAKING CHANGE: v1 removed\n---\nFeat: Bad", scopeRequired: true },
  ],
  refs: R,
  run: (o, text) => {
    const rules = {
      types: line(o, "types", DEFAULT_TYPES.join(","))
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
      scopeRequired: o.bool("scopeRequired"),
      maxHeader: o.int("maxHeader", 72),
      imperative: o.bool("imperative"),
    };
    return out(
      messages(text)
        .map((m, i) => {
          const p = validateConventional(m, rules);
          return `${p.length ? "INVALID" : "OK     "} #${i + 1} ${m.split("\n")[0].slice(0, 70)}${p.map((x) => `\n        ${x}`).join("")}`;
        })
        .join("\n"),
      "conventional-validate.txt",
    );
  },
});

const convParser = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគ Conventional Commit",
  ov: [
    "Parses Conventional Commit messages into type, scope, breaking flag, description, body and footers, with the semantic version bump each one implies.",
    "វិភាគសារ Conventional Commit ទៅជាប្រភេទ scope ទង់ breaking ការពិពណ៌នា តួសារ និង footer ជាមួយការកើនជំនាន់ semantic ដែលសារនីមួយៗបង្កប់ន័យ។",
  ],
  opts: [inp("Commit message(s), separated by a line with only ---.", "សារ commit មួយ ឬច្រើន បំបែកដោយបន្ទាត់ដែលមានតែ ---។"), c("format")],
  s: [
    { input: "feat(api)!: drop v1\n\nBody text\n\nBREAKING CHANGE: v1 removed\nCloses #3" },
    { input: "fix: null check\n---\ndocs: update readme", format: "json" },
  ],
  refs: R,
  run: (o, text) => {
    const rows = messages(text).map((m) => {
      const r = parseConventional(m);
      return {
        header: m.split("\n")[0],
        valid: Boolean(r.commit),
        type: r.commit?.type ?? "",
        scope: r.commit?.scope ?? "",
        breaking: r.commit?.breaking ?? false,
        description: r.commit?.description ?? "",
        body: r.commit?.body ?? "",
        footers: r.commit?.footers ?? [],
        problems: r.problems,
      };
    });
    if (o.str("format", "text") === "json") return out(json(rows), "conventional.json", {}, "application/json");
    return out(
      rows
        .map((r, i) =>
          r.valid
            ? [
                `#${i + 1} type=${r.type} scope=${r.scope || "-"} breaking=${r.breaking ? "yes" : "no"}`,
                `   ${r.description}`,
                ...(r.body ? [`   body: ${r.body.split("\n")[0]}...`] : []),
                ...r.footers.map((f) => `   footer ${f.token}: ${f.value}`),
              ].join("\n")
            : `#${i + 1} NOT conventional: ${r.header}\n   ${r.problems.join(" ")}`,
        )
        .join("\n\n"),
      "conventional.txt",
    );
  },
});

const tools: Record<string, GitTool> = {
  "git-commit-message-generator": msgGen,
  "git-commit-message-validator": msgValidator,
  "git-commit-message-formatter": msgFormatter,
  "git-commit-message-parser": msgParser,
  "git-commit-message-template-generator": template,
  "conventional-commit-generator": convGen,
  "conventional-commit-validator": convValidator,
  "conventional-commit-parser": convParser,
  ...commitTextTools,
  ...commitMoreTools,
};

export const commitTools: Record<string, GitTool> = withRelated(tools);
