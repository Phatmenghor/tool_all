/* Docker Tools: environment variables and .env files (agent B). Values of secret-looking keys are masked in reports. */
import { parse as parseYaml } from "yaml";
import {
  O,
  Opts,
  bo,
  clip,
  cmt,
  dockerName,
  fail,
  isObj,
  join,
  line,
  lim,
  listOpt,
  mk,
  needText,
  nu,
  out,
  plain,
  readLines,
  se,
  shellOf,
  ta,
  tx,
  yq,
  block,
  type DockerTool,
  type Json,
} from "../core/b-kit";
import { pick } from "../core/c-kit";
import { findSecrets } from "../core/b-sec";
import {
  SECRET_KEY,
  isSecretEntry,
  isSecretKey,
  urlPassword,
  mask,
  parseEnv,
  show,
  toMap,
  writeEnv,
  writeValue,
  type EnvEntry,
} from "../core/b-env";
import { envMoreTools } from "./env-more";

const ENV_REFS = ["compose-env", "cli-reference"];
const REVEAL = O.reveal;
const MASKS = bo(
  "maskSecrets",
  true,
  "Mask values of secret-looking keys (PASSWORD, TOKEN, KEY...) with ***.",
  "បិទបាំងតម្លៃនៃ key ដែលមើលទៅដូចសម្ងាត់ (PASSWORD, TOKEN, KEY...) ដោយ ***។",
);
const OTHER = ta("other", "The second env file to compare with or merge.", "ឯកសារ env ទីពីរសម្រាប់ប្រៀបធៀប ឬបញ្ចូល។");

/** Entries with the comment lines directly above them. */
function blocks(text: string): { comments: string[]; e: EnvEntry }[] {
  const p = parseEnv(text);
  const res: { comments: string[]; e: EnvEntry }[] = [];
  let prev = 0;
  for (const e of p.entries) {
    res.push({ comments: p.comments.filter((c) => c.line > prev && c.line < e.line).map((c) => c.text), e });
    prev = e.line;
  }
  return res;
}
function render(bl: { comments: string[]; e: { key: string; value: string } }[], o: Opts, groupBlank = false): string {
  const maskIt = o.bool("maskSecrets", true);
  const L: string[] = [];
  let lastPrefix = "";
  for (const b of bl) {
    const prefix = b.e.key.split("_")[0];
    if (groupBlank && L.length && prefix !== lastPrefix) L.push("");
    lastPrefix = prefix;
    L.push(...b.comments);
    L.push(`${b.e.key}=${writeValue(maskIt && isSecretEntry(b.e.key, b.e.value) && b.e.value ? "***" : b.e.value)}`);
  }
  return L.join("\n");
}

function parseReport(text: string, o: Opts): Record<string, unknown> {
  const p = parseEnv(text);
  const rev = o.bool("reveal", false);
  return {
    variables: p.entries.length,
    secretLooking: p.entries.filter((e) => isSecretEntry(e.key, e.value)).length,
    issues: p.issues.length,
    entries: p.entries.slice(0, 5000).map((e) => ({
      line: e.line,
      key: e.key,
      value: show(e, rev),
      quoted: e.quote,
      exported: e.exported,
      inlineComment: e.comment ? "yes" : "no",
    })),
    problems: p.issues.slice(0, 500).map((i) => `line ${i.line} ${i.code}: ${clip(i.detail, 90)}`),
  };
}

function validateReport(text: string, file: boolean): Record<string, unknown> {
  const p = parseEnv(text);
  const extra: string[] = [];
  for (const e of p.entries) {
    if (isSecretEntry(e.key, e.value) && e.value !== "" && !/^(change-?me|changeme|<.*>|\$\{.*\}|xxx+|\*+)$/i.test(e.value))
      extra.push(`line ${e.line} secretInFile: ${e.key} holds a real-looking secret: keep this file out of git and out of images`);
    if (/^["'].*["']$/.test(e.value) && e.quote === "none")
      extra.push(`line ${e.line} literalQuotes: ${e.key} value includes quote characters`);
    if (e.value.startsWith("~")) extra.push(`line ${e.line} tilde: ~ is not expanded in env files`);
  }
  if (file && p.entries.some((e) => e.exported))
    extra.push("info exportKeyword: 'export' is accepted by Compose but ignored by 'docker run --env-file' (it keeps the word in the key)");
  const all = [...p.issues.map((i) => `line ${i.line} ${i.code}: ${clip(i.detail, 90)}`), ...extra];
  const bad = p.issues.filter((i) => !["emptyValue", "literalDollar", "duplicateKey"].includes(i.code)).length;
  return {
    valid: bad === 0,
    variables: p.entries.length,
    issueCount: all.length,
    issues: all.length ? all.slice(0, 1000) : ["ok"],
    dockerRunEnvFileNote: "docker run --env-file does not strip quotes and has no interpolation; Compose env_file does",
  };
}

function compare(a: string, b: string, o: Opts): Record<string, unknown> {
  const ma = toMap(parseEnv(a).entries);
  const mb = toMap(parseEnv(needText(b, "other")).entries);
  const rev = o.bool("reveal", false);
  const v = (k: string, x: string) => show({ key: k, value: x }, rev);
  const onlyA = [...ma.keys()].filter((k) => !mb.has(k));
  const onlyB = [...mb.keys()].filter((k) => !ma.has(k));
  const changed = [...ma.keys()].filter((k) => mb.has(k) && ma.get(k) !== mb.get(k));
  const same = [...ma.keys()].filter((k) => mb.has(k) && ma.get(k) === mb.get(k));
  return {
    onlyInFirst: onlyA,
    onlyInSecond: onlyB,
    changed: changed.slice(0, 2000).map((k) => ({ key: k, first: v(k, ma.get(k) ?? ""), second: v(k, mb.get(k) ?? "") })),
    unchangedCount: same.length,
    identical: !onlyA.length && !onlyB.length && !changed.length,
  };
}

function toObject(text: string, infer: boolean): Record<string, unknown> {
  const r: Record<string, unknown> = {};
  for (const e of parseEnv(text).entries)
    r[e.key] =
      infer && /^-?\d+(\.\d+)?$/.test(e.value) ? Number(e.value) : infer && /^(true|false)$/.test(e.value) ? e.value === "true" : e.value;
  return r;
}

function flatten(v: unknown, prefix: string, sep: string, upper: boolean, outp: [string, string][], depth = 0): void {
  if (outp.length > 100_000 || depth > 20) fail("bBadValue", { name: "input", detail: "too large or too deeply nested" });
  if (isObj(v) && Object.keys(v).length)
    for (const [k, x] of Object.entries(v)) flatten(x, prefix ? `${prefix}${sep}${k}` : k, sep, upper, outp, depth + 1);
  else {
    let key = prefix.replace(/[^A-Za-z0-9_]/g, "_");
    if (upper) key = key.toUpperCase();
    if (/^\d/.test(key)) key = `_${key}`;
    outp.push([key, v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v)]);
  }
}

const SAMPLE_ENV = "# database\nDB_HOST=db\nDB_PASSWORD=s3cr3t-pass\nAPI_TOKEN='abc 123'\nDEBUG=true\nDB_PORT=5432";
const SAMPLE_ENV_B = "DB_HOST=db.prod\nDB_PORT=5432\nNEW_FLAG=1\nAPI_TOKEN=other-token";
const MASK_LIM = "Secret-looking keys are guessed from their names; a secret under a plain name is not masked.";
const MASK_LIM_KH = "key ដែលមើលទៅដូចសម្ងាត់ត្រូវបានទាយពីឈ្មោះ៖ អាថ៌កំបាំងក្រោមឈ្មោះធម្មតាមិនត្រូវបានបិទបាំងទេ។";

const maskVal = (k: string, v: string): boolean =>
  isSecretEntry(k, v) || findSecrets(v).length > 0 || (SECRET_KEY.test(v) && /[=:]/.test(v));
const hidden = (x: { k: string; v: string }): boolean => isSecretKey(x.k) || !!urlPassword(x.v) || findSecrets(`${x.k}=${x.v}`).length > 0;

export const envTools: Record<string, DockerTool> = {
  "docker-environment-variable-generator": mk({
    kh: "កម្មវិធីបង្កើតអថេរបរិស្ថាន Docker",
    ov: [
      "Turns a list of variable names (optionally NAME=default) into a .env file, a Compose environment block and docker run -e flags. Secret-looking names get empty placeholders, never invented values.",
      "ប្តូរបញ្ជីឈ្មោះអថេរ (NAME=default ជាជម្រើស) ទៅជាឯកសារ .env ប្លុក environment របស់ Compose និងទង់ docker run -e។ ឈ្មោះដែលមើលទៅដូចសម្ងាត់ទទួលបានកន្លែងទទេ មិនមែនតម្លៃបង្កើតទេ។",
    ],
    use: [
      "Use it to start an env file for a new service without typing every line.",
      "ប្រើវាដើម្បីចាប់ផ្តើមឯកសារ env សម្រាប់សេវាថ្មី ដោយមិនវាយគ្រប់បន្ទាត់។",
    ],
    lim: lim(
      "gen",
      "No value is generated or guessed: you fill them in. Compose references use ${NAME:?} so a missing value stops 'compose up'.",
      "គ្មានតម្លៃត្រូវបានបង្កើត ឬទាយទេ៖ អ្នកបំពេញវា។ ការយោង Compose ប្រើ ${NAME:?} ដូច្នេះតម្លៃបាត់បញ្ឈប់ 'compose up'។",
    ),
    opts: [tx("service", "app", "Service name for the Compose block.", "ឈ្មោះសេវាសម្រាប់ប្លុក Compose។"), O.shell],
    s: [
      { input: "DB_HOST=db\nDB_PASSWORD\nLOG_LEVEL=info" },
      { input: "API_TOKEN\nPORT=8080\nREDIS_URL=redis://redis:6379/0", service: "api", shell: "powershell" },
    ],
    sensitive: true,
    rel: ["docker-env-file-generator", "docker-env-file-validator", "docker-secrets-configuration-generator"],
    refs: ENV_REFS,
    run: (o, text) => {
      const shell = shellOf(o);
      const svc = dockerName("service", o.str("service", "app") ?? "");
      const items = readLines(text, { keepComments: false })
        .slice(0, 500)
        .map((l) => {
          const i = l.indexOf("=");
          const k = (i < 0 ? l : l.slice(0, i)).trim();
          if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) fail("bBadName", { name: "variable", value: clip(k, 40) });
          return { k, v: i < 0 ? "" : l.slice(i + 1).trim() };
        });
      return out(
        join(
          cmt(pick([
            ".env (keep out of git; commit a .env.example without values):",
            ".env (កុំបញ្ចូលក្នុង Git។ បញ្ចូលឯកសារ .env.example ដែលគ្មានតម្លៃ)៖",
          ])),
          items.map((x) => `${x.k}=${writeValue(hidden(x) ? "" : x.v)}`).join("\n"),
          cmt(pick(["Compose Specification:", "តាមលក្ខណៈបច្ចេកទេស Compose៖"])),
          `services:\n  ${yq(svc)}:\n    image: your-image:tag\n    environment:\n${items.map((x) => `      ${x.k}: \${${x.k}${hidden(x) || x.v === "" ? `:?set ${x.k}` : `:-${x.v.replace(/[}$]/g, "")}`}}`).join("\n")}`,
          cmt(pick([
            "docker run (values come from your shell, never typed here):",
            "docker run (តម្លៃមកពី shell របស់អ្នក។ កុំវាយតម្លៃនៅទីនេះ)៖",
          ])),
          block(
            shell,
            ["docker", "run", "-d"],
            items.map((x) => ["-e", x.k]),
            ["your-image:tag"],
          ),
          cmt(pick(["or: ", "ឬ៖ "]) + line(shell, "docker", "run", "--env-file", ".env", "your-image:tag")),
        ),
        "env.txt",
      );
    },
  }),

  "docker-environment-variable-parser": mk({
    kh: "កម្មវិធីញែកអថេរបរិស្ថាន Docker",
    ov: [
      "Parses KEY=VALUE text the way Compose reads env files (comments, export, quotes, multi-line) and lists each variable with its line and quoting. Secret-looking values are masked.",
      "ញែកអត្ថបទ KEY=VALUE តាមរបៀប Compose អានឯកសារ env (មតិយោបល់ export សញ្ញាសម្រង់ ច្រើនបន្ទាត់) ហើយរាយអថេរនីមួយៗជាមួយបន្ទាត់ និងការដាក់សញ្ញាសម្រង់។ តម្លៃដែលមើលទៅដូចសម្ងាត់ត្រូវបានបិទបាំង។",
    ],
    use: ["Use it to see what a Docker env file will really contain.", "ប្រើវាដើម្បីមើលអ្វីដែលឯកសារ env របស់ Docker នឹងមានពិតប្រាកដ។"],
    lim: lim("ana", MASK_LIM, MASK_LIM_KH, true),
    opts: [REVEAL],
    sensitive: true,
    s: [{ input: SAMPLE_ENV }, { input: 'export A=1\nB="line1\\nline2"\nC=val # note\nBAD LINE\nA=2' }],
    rel: ["docker-environment-variable-validator", "docker-env-file-to-json", "docker-environment-variable-masking-tool"],
    refs: ENV_REFS,
    run: (o, t) => parseReport(t, o),
  }),

  "docker-environment-variable-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់អថេរបរិស្ថាន Docker",
    ov: [
      "Validates variable names and syntax: invalid names, duplicates, unterminated quotes, spaces around =, BOM, CRLF and secrets that sit in the file.",
      "ផ្ទៀងផ្ទាត់ឈ្មោះអថេរ និងវាក្យសម្ព័ន្ធ៖ ឈ្មោះមិនត្រឹមត្រូវ ស្ទួន សញ្ញាសម្រង់មិនបិទ ចន្លោះជុំវិញ = BOM CRLF និងអាថ៌កំបាំងដែលនៅក្នុងឯកសារ។",
    ],
    use: [
      "Use it before 'docker compose up' or 'docker run --env-file' to catch the typo that silently drops a variable.",
      "ប្រើវាមុន 'docker compose up' ឬ 'docker run --env-file' ដើម្បីចាប់កំហុសវាយដែលធ្វើឲ្យអថេរបាត់ស្ងាត់ៗ។",
    ],
    lim: lim(
      "ana",
      "Syntax and hygiene only; whether a variable is the right one for your app is not known.",
      "វាក្យសម្ព័ន្ធ និងអនាម័យប៉ុណ្ណោះ ថាអថេរត្រឹមត្រូវសម្រាប់កម្មវិធីរបស់អ្នកឬអត់មិនស្គាល់ទេ។",
      true,
    ),
    sensitive: true,
    s: [{ input: SAMPLE_ENV }, { input: '1BAD=x\nA = 2\nB="open\nC=ok\nC=again' }],
    rel: ["docker-env-file-validator", "docker-environment-variable-parser", "docker-hardcoded-secret-detector"],
    refs: ENV_REFS,
    run: (_o, t) => validateReport(t, false),
  }),

  "docker-environment-variable-formatter": mk({
    kh: "កម្មវិធីរៀបចំទម្រង់អថេរបរិស្ថាន Docker",
    ov: [
      "Rewrites variables in a clean form: optional sorting, grouping by prefix, consistent quoting, comments kept.",
      "សរសេរអថេរឡើងវិញជាទម្រង់ស្អាត៖ តម្រៀបជាជម្រើស ដាក់ជាក្រុមតាមបុព្វបទ ការដាក់សញ្ញាសម្រង់ស្មើគ្នា រក្សាមតិយោបល់។",
    ],
    use: ["Use it to make diffs of env files small and readable.", "ប្រើវាដើម្បីធ្វើឲ្យ diff នៃឯកសារ env តូច និងអានបាន។"],
    lim: lim(
      "gen",
      "Duplicate keys are collapsed to the last value (as Compose does). Comments move with the variable below them.",
      "key ស្ទួនត្រូវបានបង្រួមទៅតម្លៃចុងក្រោយ (ដូច Compose)។ មតិយោបល់ផ្លាស់ជាមួយអថេរខាងក្រោម។",
      true,
    ),
    opts: [
      bo("sort", true, "Sort variables by name.", "តម្រៀបអថេរតាមឈ្មោះ។"),
      bo("group", true, "Blank line between prefix groups (DB_, REDIS_...).", "បន្ទាត់ទទេរវាងក្រុមបុព្វបទ (DB_, REDIS_...)។"),
      MASKS,
    ],
    sensitive: true,
    s: [{ input: "B=2\n# db\nA_X=1\nA_Y=two words\nB=3" }, { input: SAMPLE_ENV, sort: false, group: false, maskSecrets: true }],
    rel: ["docker-env-file-formatter", "docker-env-file-editor", "docker-env-file-comparison"],
    refs: ENV_REFS,
    run: (o, t) => formatFile(o, t),
  }),

  "docker-environment-variable-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀបអថេរបរិស្ថាន Docker",
    ov: [
      "Compares two sets of variables: keys only in one, keys with different values and unchanged keys. Values are masked unless you reveal them.",
      "ប្រៀបធៀបអថេរពីរសំណុំ៖ key មានតែក្នុងមួយ key ដែលមានតម្លៃខុសគ្នា និង key មិនផ្លាស់ប្តូរ។ តម្លៃត្រូវបានបិទបាំងលុះត្រាតែអ្នកបង្ហាញ។",
    ],
    use: ["Use it to check that staging and production define the same keys.", "ប្រើវាដើម្បីពិនិត្យថា staging និង production កំណត់ key ដូចគ្នា។"],
    lim: lim("ana", MASK_LIM, MASK_LIM_KH, true),
    opts: [OTHER, REVEAL],
    sensitive: true,
    s: [
      { input: SAMPLE_ENV, other: SAMPLE_ENV_B },
      { input: "A=1\nB=2", other: "A=1\nB=2", reveal: true },
    ],
    rel: ["docker-env-file-comparison", "docker-env-file-merger", "docker-environment-variable-parser"],
    refs: ENV_REFS,
    run: (o, t) => compare(t, o.str("other", "") ?? "", o),
  }),

  "docker-environment-variable-extractor": mk({
    kh: "កម្មវិធីស្រង់អថេរបរិស្ថានចេញពី Docker",
    ov: [
      "Finds every variable a Compose file, Dockerfile or script refers to ($VAR, ${VAR}, ${VAR:-default}, ${VAR:?error}) and tells which have defaults or are required.",
      "រកអថេរទាំងអស់ដែលឯកសារ Compose, Dockerfile ឬស្គ្រីបយោង ($VAR, ${VAR}, ${VAR:-default}, ${VAR:?error}) ហើយប្រាប់ថាមួយណាមានតម្លៃលំនាំដើម ឬចាំបាច់។",
    ],
    use: ["Use it to write the .env.example that a compose file needs.", "ប្រើវាដើម្បីសរសេរ .env.example ដែលឯកសារ compose ត្រូវការ។"],
    lim: lim(
      "ana",
      "Pattern matching on the text: it cannot tell a Compose variable from a shell variable inside a command, and $$ (an escaped dollar) is skipped.",
      "ការផ្គូផ្គងគំរូលើអត្ថបទ៖ វាមិនអាចប្រាប់អថេរ Compose ពីអថេរ shell ក្នុងពាក្យបញ្ជាទេ ហើយ $$ (ដុល្លារដែលគេចចេញ) ត្រូវបានរំលង។",
    ),
    s: [
      {
        input:
          "services:\n  db:\n    image: postgres:${PG_VERSION:-16}\n    environment:\n      POSTGRES_PASSWORD: ${DB_PASSWORD:?set it}\n      TZ: $TZ\n      PRICE: $$5",
      },
      { input: "ARG BASE=node\nFROM ${BASE}:${NODE_TAG-22}\nENV APP_HOME=/app\nRUN echo $HOME" },
    ],
    rel: ["docker-env-file-generator", "docker-environment-variable-generator", "docker-environment-variable-comparison"],
    refs: ENV_REFS,
    run: (_o, text) => {
      const found = new Map<string, { kind: string; default: string; lines: number[] }>();
      text
        .split(/\r?\n/)
        .slice(0, 100_000)
        .forEach((l, i) => {
          const clean = l.replace(/\$\$/g, "");
          for (const m of clean.matchAll(/\$\{([A-Za-z_][A-Za-z0-9_]*)(?:(:?[-?+])([^}]*))?\}|\$([A-Za-z_][A-Za-z0-9_]*)/g)) {
            const k = m[1] ?? m[4];
            const op = m[2] ?? "";
            const cur = found.get(k) ?? { kind: "plain", default: "", lines: [] };
            if (op.includes("?")) cur.kind = "required";
            else if (op.includes("-") && cur.kind !== "required") {
              cur.kind = "hasDefault";
              cur.default = clip(m[3] ?? "", 40);
            }
            if (cur.lines.length < 20) cur.lines.push(i + 1);
            found.set(k, cur);
          }
        });
      if (found.size === 0) fail("bNoData", { what: "variable reference" });
      return {
        variables: found.size,
        results: [...found.entries()]
          .slice(0, 5000)
          .map(([key, v]) => ({ key, kind: v.kind, default: v.default, lines: v.lines.join(",") })),
        envExample: [...found.keys()]
          .filter((k) => !SECRET_KEY.test(k))
          .map((k) => `${k}=`)
          .join("\n"),
      };
    },
  }),

  "docker-environment-variable-masking-tool": mk({
    kh: "ឧបករណ៍បិទបាំងអថេរបរិស្ថាន Docker",
    ov: [
      "Masks values in an env file so it can be shared in a ticket or chat: secret-looking keys only, or every value, optionally keeping the last characters.",
      "បិទបាំងតម្លៃក្នុងឯកសារ env ដើម្បីចែករំលែកក្នុង ticket ឬ chat៖ តែ key ដែលមើលទៅដូចសម្ងាត់ ឬគ្រប់តម្លៃ ជាជម្រើសរក្សាតួអក្សរចុង។",
    ],
    use: ["Use it before pasting an env file into a bug report.", "ប្រើវាមុនបិទភ្ជាប់ឯកសារ env ទៅក្នុងរបាយការណ៍កំហុស។"],
    lim: lim(
      "gen",
      "A secret stored under an innocent key name, or inside a URL of a non-secret key, can be missed: read the result before sharing. A URL password is masked wherever it appears.",
      "អាថ៌កំបាំងក្រោមឈ្មោះ key ស្លូតបូត ឬក្នុង URL នៃ key មិនសម្ងាត់ អាចខកខាន៖ អានលទ្ធផលមុនចែករំលែក។ ពាក្យសម្ងាត់ក្នុង URL ត្រូវបានបិទបាំងគ្រប់ទីកន្លែង។",
      true,
    ),
    opts: [
      se("scope", ["secrets", "all"], "secrets", "Mask secret-looking keys only, or all values.", "បិទបាំងតែ key ដែលមើលទៅដូចសម្ងាត់ ឬគ្រប់តម្លៃ។"),
      nu(
        "keepLast",
        0,
        0,
        8,
        "Keep this many trailing characters (0 = none; never more than a quarter of the value).",
        "រក្សាតួអក្សរចុងចំនួននេះ (0 = គ្មាន៖ មិនលើសមួយភាគបួននៃតម្លៃ)។",
      ),
    ],
    sensitive: true,
    s: [
      { input: SAMPLE_ENV },
      { input: "DATABASE_URL=postgres://app:hunter2@db:5432/app\nNAME=shop\nSTRIPE_KEY=sk_live_abcdef123456", scope: "all", keepLast: 2 },
    ],
    rel: ["docker-environment-variable-parser", "docker-sensitive-environment-variable-detector", "docker-hardcoded-secret-detector"],
    refs: ENV_REFS,
    run: (o, text) => {
      const all = o.choice("scope", ["secrets", "all"] as const, "secrets") === "all";
      const keep = o.int("keepLast", 0, 0, 8);
      const m = (v: string) => (v.length >= keep * 4 && keep > 0 ? `***${v.slice(-keep)}` : mask(v));
      const bl = blocks(text).map((b) => {
        let v = b.e.value;
        v = v.replace(/^([a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:)[^/\s@]+@/i, "$1***@");
        if (all || isSecretEntry(b.e.key, b.e.value)) v = m(b.e.value);
        return { comments: b.comments, e: { key: b.e.key, value: v } };
      });
      // values are already masked above; render must not mask them a second time (it would drop keepLast)
      return out(render(bl, new Opts({ maskSecrets: false })) + "\n", "env.masked.txt");
    },
  }),

  "docker-env-file-generator": mk({
    kh: "កម្មវិធីបង្កើតឯកសារ .env របស់ Docker",
    ov: [
      "Writes a commented .env.example for a common stack (Node, Django, Rails, Laravel, Postgres, MySQL, Redis, Compose project settings) with empty placeholders for secrets.",
      "សរសេរ .env.example ដែលមានមតិយោបល់សម្រាប់ stack ទូទៅ (Node, Django, Rails, Laravel, Postgres, MySQL, Redis, ការកំណត់គម្រោង Compose) ជាមួយកន្លែងទទេសម្រាប់អាថ៌កំបាំង។",
    ],
    use: ["Use it to commit a .env.example while the real .env stays out of git.", "ប្រើវាដើម្បី commit .env.example ខណៈ .env ពិតនៅក្រៅ git។"],
    lim: lim(
      "gen",
      "Variable names follow each project's usual convention; check your framework version.",
      "ឈ្មោះអថេរតាមទម្លាប់ធម្មតានៃគម្រោងនីមួយៗ៖ ពិនិត្យកំណែ framework របស់អ្នក។",
    ),
    input: false,
    opts: [
      se(
        "stack",
        ["compose", "node", "django", "rails", "laravel", "postgres", "mysql", "redis"],
        "node",
        "Stack preset.",
        "ការកំណត់ជាមុននៃ stack។",
      ),
      tx("name", "myapp", "Project name.", "ឈ្មោះគម្រោង។"),
    ],
    sensitive: true,
    s: [
      { stack: "node", name: "shop" },
      { stack: "django", name: "blog" },
    ],
    rel: ["docker-environment-variable-generator", "docker-env-file-validator", "docker-environment-variable-extractor"],
    refs: ENV_REFS,
    run: (o) => {
      const name = dockerName("name", o.str("name", "myapp") ?? "");
      const P: Record<string, string[]> = {
        compose: [`COMPOSE_PROJECT_NAME=${name}`, "COMPOSE_PROFILES=", "COMPOSE_FILE=compose.yaml"],
        node: ["NODE_ENV=production", "PORT=3000", "LOG_LEVEL=info", "DATABASE_URL=", "SESSION_SECRET="],
        django: [
          "DJANGO_SETTINGS_MODULE=config.settings",
          "DJANGO_DEBUG=0",
          "DJANGO_ALLOWED_HOSTS=localhost",
          "DJANGO_SECRET_KEY=",
          "DATABASE_URL=",
        ],
        rails: ["RAILS_ENV=production", "RAILS_LOG_TO_STDOUT=1", "SECRET_KEY_BASE=", "DATABASE_URL=", "RAILS_MASTER_KEY="],
        laravel: [
          "APP_ENV=production",
          "APP_DEBUG=false",
          "APP_KEY=",
          "APP_URL=http://localhost",
          "DB_CONNECTION=mysql",
          "DB_HOST=db",
          "DB_PORT=3306",
          "DB_DATABASE=" + name,
          "DB_USERNAME=",
          "DB_PASSWORD=",
        ],
        postgres: [`POSTGRES_DB=${name}`, "POSTGRES_USER=", "POSTGRES_PASSWORD=", "PGDATA=/var/lib/postgresql/data"],
        mysql: [`MYSQL_DATABASE=${name}`, "MYSQL_USER=", "MYSQL_PASSWORD=", "MYSQL_ROOT_PASSWORD="],
        redis: ["REDIS_HOST=redis", "REDIS_PORT=6379", "REDIS_PASSWORD="],
      };
      const stack = o.str("stack", "node") ?? "node";
      return out(
        `# .env.example for ${stack}: copy to .env and fill in the empty values. Never commit .env.\n${(P[stack] ?? P.node).join("\n")}`,
        ".env.example",
      );
    },
  }),

  "docker-env-file-editor": mk({
    kh: "កម្មវិធីកែសម្រួលឯកសារ .env របស់ Docker",
    ov: [
      "Edits an env file by rule: set or add KEY=VALUE, remove keys, rename keys. Comments and order are kept.",
      "កែឯកសារ env តាមច្បាប់៖ កំណត់ ឬបន្ថែម KEY=VALUE លុប key ប្តូរឈ្មោះ key។ មតិយោបល់ និងលំដាប់ត្រូវបានរក្សា។",
    ],
    use: ["Use it to change a few values without opening the file by hand.", "ប្រើវាដើម្បីផ្លាស់ប្តូរតម្លៃមួយចំនួនដោយមិនបើកឯកសារដោយដៃ។"],
    lim: lim(
      "gen",
      "Values you type here are part of the result; use the masking option when you share it.",
      "តម្លៃដែលអ្នកវាយនៅទីនេះជាផ្នែកនៃលទ្ធផល៖ ប្រើជម្រើសបិទបាំងពេលចែករំលែក។",
      true,
    ),
    opts: [
      ta("set", "KEY=VALUE lines to set or add.", "បន្ទាត់ KEY=VALUE ដើម្បីកំណត់ ឬបន្ថែម។"),
      ta("unset", "Keys to remove, one per line.", "key ដែលត្រូវលុប មួយក្នុងមួយបន្ទាត់។"),
      ta("rename", "OLD=NEW key renames, one per line.", "ការប្តូរឈ្មោះ key OLD=NEW មួយក្នុងមួយបន្ទាត់។"),
      MASKS,
    ],
    sensitive: true,
    s: [
      { input: SAMPLE_ENV, set: "DEBUG=false\nNEW_KEY=hello", unset: "DB_PORT" },
      { input: "A=1\nB=2", rename: "A=ALPHA", set: "ALPHA=10" },
    ],
    rel: ["docker-env-file-formatter", "docker-env-file-merger", "docker-env-file-validator"],
    refs: ENV_REFS,
    run: (o, t) => {
      let bl = blocks(t);
      for (const r of listOpt(o, "rename")) {
        const [a, b] = r.split("=");
        if (!a || !b || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(b)) fail("bBadValue", { name: "rename", detail: clip(r, 40) });
        bl = bl.map((x) => (x.e.key === a ? { ...x, e: { ...x.e, key: b } } : x));
      }
      const un = new Set(listOpt(o, "unset"));
      bl = bl.filter((x) => !un.has(x.e.key));
      for (const l of (o.str("set", "") ?? "").split(/\r?\n/).filter((x) => x.trim())) {
        const i = l.indexOf("=");
        const k = (i < 0 ? l : l.slice(0, i)).trim();
        if (i < 0 || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) fail("bBadValue", { name: "set", detail: clip(l, 30).replace(/=.*/, "") });
        const v = l.slice(i + 1);
        const at = bl.findIndex((x) => x.e.key === k);
        if (at >= 0) bl[at] = { ...bl[at], e: { ...bl[at].e, value: v } };
        else bl.push({ comments: [], e: { key: k, value: v, quote: "none", line: 0, exported: false, comment: "" } });
      }
      return out(render(bl, o) + "\n", ".env");
    },
  }),

  "docker-env-file-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ឯកសារ .env របស់ Docker",
    ov: [
      "Validates a whole .env file for Docker Compose and docker run --env-file, including the differences between the two readers.",
      "ផ្ទៀងផ្ទាត់ឯកសារ .env ទាំងមូលសម្រាប់ Docker Compose និង docker run --env-file រួមទាំងភាពខុសគ្នារវាងអ្នកអានទាំងពីរ។",
    ],
    use: ["Use it as the last check before committing or deploying an env file.", "ប្រើវាជាការត្រួតពិនិត្យចុងក្រោយមុន commit ឬដាក់ពង្រាយឯកសារ env។"],
    lim: lim("ana", "Syntax and hygiene only.", "វាក្យសម្ព័ន្ធ និងអនាម័យប៉ុណ្ណោះ។", true),
    sensitive: true,
    s: [{ input: SAMPLE_ENV }, { input: "export KEY=1\nOTHER = 2\nTOKEN=realtoken123\nTOKEN=again" }],
    rel: ["docker-environment-variable-validator", "docker-env-file-formatter", "docker-hardcoded-secret-detector"],
    refs: ENV_REFS,
    run: (_o, t) => validateReport(t, true),
  }),

  "docker-env-file-formatter": mk({
    kh: "កម្មវិធីរៀបចំទម្រង់ឯកសារ .env របស់ Docker",
    ov: [
      "Formats a .env file: sorted or original order, grouped by prefix, consistent quoting, comments kept.",
      "រៀបចំទម្រង់ឯកសារ .env៖ តម្រៀប ឬលំដាប់ដើម ដាក់ជាក្រុមតាមបុព្វបទ ការដាក់សញ្ញាសម្រង់ស្មើគ្នា រក្សាមតិយោបល់។",
    ],
    use: ["Use it before committing .env.example so diffs stay small.", "ប្រើវាមុន commit .env.example ដើម្បីឲ្យ diff នៅតូច។"],
    lim: lim("gen", "Duplicate keys collapse to the last value.", "key ស្ទួនបង្រួមទៅតម្លៃចុងក្រោយ។", true),
    opts: [
      bo("sort", false, "Sort variables by name.", "តម្រៀបអថេរតាមឈ្មោះ។"),
      bo("group", true, "Blank line between prefix groups.", "បន្ទាត់ទទេរវាងក្រុមបុព្វបទ។"),
      MASKS,
    ],
    sensitive: true,
    s: [{ input: "# app\nZ=1\nA=2\nA_B=3" }, { input: SAMPLE_ENV, sort: true, maskSecrets: true }],
    rel: ["docker-environment-variable-formatter", "docker-env-file-editor", "docker-env-file-merger"],
    refs: ENV_REFS,
    run: (o, t) => formatFile(o, t),
  }),

  "docker-env-file-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀបឯកសារ .env របស់ Docker",
    ov: [
      "Compares two .env files and lists keys missing on either side and keys whose values differ, with values masked unless revealed.",
      "ប្រៀបធៀបឯកសារ .env ពីរ ហើយរាយ key ដែលបាត់នៅម្ខាង និង key ដែលតម្លៃខុសគ្នា ជាមួយតម្លៃបិទបាំងលុះត្រាតែបង្ហាញ។",
    ],
    use: ["Use it to keep .env and .env.example in sync.", "ប្រើវាដើម្បីរក្សា .env និង .env.example ឲ្យស៊ីគ្នា។"],
    lim: lim("ana", MASK_LIM, MASK_LIM_KH, true),
    opts: [OTHER, REVEAL],
    sensitive: true,
    s: [
      { input: SAMPLE_ENV, other: SAMPLE_ENV_B },
      { input: "A=1\nB=2\nC=3", other: "A=1\nB=9" },
    ],
    rel: ["docker-environment-variable-comparison", "docker-env-file-merger", "docker-env-file-validator"],
    refs: ENV_REFS,
    run: (o, t) => compare(t, o.str("other", "") ?? "", o),
  }),

  "docker-env-file-merger": mk({
    kh: "កម្មវិធីបញ្ចូលឯកសារ .env របស់ Docker",
    ov: [
      "Merges a base env file with an override file: the override wins, and the report lists which keys it replaced or added.",
      "បញ្ចូលឯកសារ env មូលដ្ឋានជាមួយឯកសារជំនួស៖ ឯកសារជំនួសឈ្នះ ហើយរបាយការណ៍រាយ key ដែលវាជំនួស ឬបន្ថែម។",
    ],
    use: [
      "Use it to build a production env from a base file plus overrides, as Compose does with several env_file entries.",
      "ប្រើវាដើម្បីបង្កើត env production ពីឯកសារមូលដ្ឋាន និងការជំនួស ដូច Compose ធ្វើជាមួយ env_file ច្រើន។",
    ],
    lim: lim(
      "gen",
      "Later files win, like Compose env_file lists. Comments of the override file are not copied.",
      "ឯកសារក្រោយឈ្នះ ដូចបញ្ជី env_file របស់ Compose។ មតិយោបល់នៃឯកសារជំនួសមិនត្រូវបានចម្លងទេ។",
      true,
    ),
    opts: [
      OTHER.name === "other" ? ta("other", "The override env file (wins over the first).", "ឯកសារ env ជំនួស (ឈ្នះលើឯកសារទីមួយ)។") : OTHER,
      MASKS,
    ],
    sensitive: true,
    s: [
      { input: SAMPLE_ENV, other: SAMPLE_ENV_B },
      { input: "A=1", other: "B=2" },
    ],
    rel: ["docker-env-file-comparison", "docker-env-file-editor", "docker-environment-variable-formatter"],
    refs: ENV_REFS,
    run: (o, t) => {
      const base = blocks(t);
      const over = parseEnv(needText(o.str("other", "") ?? "", "other")).entries;
      let replaced = 0;
      let added = 0;
      for (const e of over) {
        const at = base.findIndex((x) => x.e.key === e.key);
        if (at >= 0) {
          base[at] = { ...base[at], e: { ...base[at].e, value: e.value } };
          replaced += 1;
        } else {
          base.push({ comments: [], e });
          added += 1;
        }
      }
      return out(`${render(base, o)}\n`, ".env", { replaced, added });
    },
  }),

  "docker-env-file-to-json": mk({
    kh: "កម្មវិធីបម្លែងឯកសារ .env ទៅ JSON",
    ov: [
      "Converts an env file to a JSON object. Values stay strings unless you ask to infer numbers and booleans.",
      "បម្លែងឯកសារ env ទៅជាវត្ថុ JSON។ តម្លៃនៅជាខ្សែអក្សរ លុះត្រាតែអ្នកស្នើឲ្យទាយលេខ និង boolean។",
    ],
    use: ["Use it to feed env values to a tool that reads JSON.", "ប្រើវាដើម្បីបញ្ជូនតម្លៃ env ទៅឧបករណ៍ដែលអាន JSON។"],
    lim: lim(
      "gen",
      "JSON has no comments: they are dropped. Duplicate keys keep the last value.",
      "JSON គ្មានមតិយោបល់៖ ពួកវាត្រូវបានលុប។ key ស្ទួនរក្សាតម្លៃចុងក្រោយ។",
      true,
    ),
    opts: [bo("inferTypes", false, "Turn 8080 into a number and true into a boolean.", "ប្តូរ 8080 ទៅជាលេខ និង true ទៅជា boolean។"), MASKS],
    sensitive: true,
    s: [{ input: SAMPLE_ENV }, { input: "PORT=8080\nDEBUG=true\nNAME=x", inferTypes: true }],
    rel: ["docker-env-file-to-yaml", "json-to-docker-env-file", "docker-environment-variable-parser"],
    refs: ENV_REFS,
    run: (o, t) => {
      const obj = toObject(t, o.bool("inferTypes", false));
      if (o.bool("maskSecrets", true)) for (const k of Object.keys(obj)) if (isSecretEntry(k, String(obj[k]))) obj[k] = "***";
      return out(JSON.stringify(obj, null, 2), "env.json", {}, "application/json");
    },
  }),

  "docker-env-file-to-yaml": mk({
    kh: "កម្មវិធីបម្លែងឯកសារ .env ទៅ YAML",
    ov: [
      "Converts an env file to a YAML mapping, or to a Compose environment block. Every value is written as a quoted string so YAML cannot turn it into a number or a boolean.",
      "បម្លែងឯកសារ env ទៅជា YAML mapping ឬប្លុក environment របស់ Compose។ តម្លៃគ្រប់យ៉ាងត្រូវបានសរសេរជាខ្សែអក្សរមានសញ្ញាសម្រង់ ដើម្បីកុំឲ្យ YAML ប្តូរវាទៅជាលេខ ឬ boolean។",
    ],
    use: [
      "Use it to move values into a compose file, a Kubernetes ConfigMap or a CI config.",
      "ប្រើវាដើម្បីផ្លាស់តម្លៃចូលឯកសារ compose, Kubernetes ConfigMap ឬ CI config។",
    ],
    lim: lim(
      "gen",
      "Comments are dropped. Compose interpolates $ in values: a literal dollar must be written $$ (the Compose option does that).",
      "មតិយោបល់ត្រូវបានលុប។ Compose បញ្ចូល $ ក្នុងតម្លៃ៖ ដុល្លារពិតត្រូវសរសេរ $$ (ជម្រើស Compose ធ្វើវា)។",
      true,
    ),
    opts: [
      se(
        "style",
        ["mapping", "compose"],
        "mapping",
        "Plain mapping or a Compose service environment block.",
        "mapping ធម្មតា ឬប្លុក environment របស់សេវា Compose។",
      ),
      MASKS,
    ],
    sensitive: true,
    s: [{ input: SAMPLE_ENV }, { input: "PRICE=$5\nNAME=x y", style: "compose" }],
    rel: ["docker-env-file-to-json", "yaml-to-docker-env-file", "docker-environment-variable-parser"],
    refs: ENV_REFS,
    run: (o, t) => {
      const compose = o.choice("style", ["mapping", "compose"] as const, "mapping") === "compose";
      const m = o.bool("maskSecrets", true);
      const L = parseEnv(t).entries.map(
        (e) =>
          `${compose ? "      " : ""}${e.key}: ${JSON.stringify(m && isSecretEntry(e.key, e.value) ? "***" : compose ? e.value.replace(/\$/g, "$$$$") : e.value)}`,
      );
      return out(compose ? `services:\n  app:\n    environment:\n${L.join("\n")}` : L.join("\n"), "env.yaml", {}, "text/yaml");
    },
  }),

  "json-to-docker-env-file": mk({
    kh: "កម្មវិធីបម្លែង JSON ទៅឯកសារ .env របស់ Docker",
    ov: [
      "Converts a JSON object to env lines; nested objects become PARENT_CHILD names and arrays are kept as JSON text.",
      "បម្លែងវត្ថុ JSON ទៅជាបន្ទាត់ env៖ វត្ថុដែលជាប់គ្នាក្លាយជាឈ្មោះ PARENT_CHILD ហើយអារេត្រូវបានរក្សាជាអត្ថបទ JSON។",
    ],
    use: ["Use it to turn a config file into variables for a container.", "ប្រើវាដើម្បីប្តូរឯកសារកំណត់ទៅជាអថេរសម្រាប់ container។"],
    lim: lim(
      "gen",
      "Invalid characters in names become underscores, so two different keys can collide: check the result.",
      "តួអក្សរមិនត្រឹមត្រូវក្នុងឈ្មោះក្លាយជា underscore ដូច្នេះ key ពីរខុសគ្នាអាចជាន់គ្នា៖ ពិនិត្យលទ្ធផល។",
      true,
    ),
    opts: [
      tx("separator", "_", "Joiner for nested names.", "តួភ្ជាប់សម្រាប់ឈ្មោះជាប់គ្នា។"),
      bo("uppercase", true, "Upper-case the names.", "ប្តូរឈ្មោះទៅអក្សរធំ។"),
      MASKS,
    ],
    sensitive: true,
    s: [
      { input: '{"db":{"host":"db","port":5432,"password":"x y"},"debug":true}' },
      { input: '{"hosts":["a","b"],"name":"shop"}', uppercase: false },
    ],
    rel: ["docker-env-file-to-json", "yaml-to-docker-env-file", "docker-env-file-validator"],
    refs: ENV_REFS,
    run: (o, t) => {
      let j: unknown;
      try {
        j = JSON.parse(needText(t));
      } catch (e) {
        fail("bBadJson", { detail: clip(e instanceof Error ? e.message : "parse error", 100) });
      }
      const res: [string, string][] = [];
      flatten(j, "", plain("separator", o.str("separator", "_") ?? "_"), o.bool("uppercase", true), res);
      return out(
        `${writeEnv(res.map(([key, value]) => ({ key, value: o.bool("maskSecrets", true) && value && maskVal(key, value) ? "***" : value })))}\n`,
        ".env",
      );
    },
  }),

  "yaml-to-docker-env-file": mk({
    kh: "កម្មវិធីបម្លែង YAML ទៅឯកសារ .env របស់ Docker",
    ov: [
      "Converts a YAML mapping, or a Compose environment: section (map or list form), to env lines.",
      "បម្លែង YAML mapping ឬផ្នែក environment: របស់ Compose (ទម្រង់ map ឬបញ្ជី) ទៅជាបន្ទាត់ env។",
    ],
    use: ["Use it to extract the environment of a service into an env_file.", "ប្រើវាដើម្បីស្រង់ environment របស់សេវាទៅជា env_file។"],
    lim: lim(
      "gen",
      "Only plain data is read (anchors are limited to 50 aliases); nested values are flattened as PARENT_CHILD.",
      "អានតែទិន្នន័យធម្មតា (anchor កំណត់ត្រឹម ៥០ alias)៖ តម្លៃដែលជាប់គ្នាត្រូវបានធ្វើឲ្យរាបស្មើជា PARENT_CHILD។",
      true,
    ),
    opts: [MASKS],
    sensitive: true,
    s: [{ input: "environment:\n  DB_HOST: db\n  DB_PORT: 5432\n  DEBUG: true" }, { input: "- A=1\n- B=two words\n- C" }],
    rel: ["json-to-docker-env-file", "docker-env-file-to-yaml", "docker-env-file-validator"],
    refs: ["compose-env", "yaml-spec"],
    run: (o, t) => {
      let y: unknown;
      try {
        y = parseYaml(needText(t), { maxAliasCount: 50, uniqueKeys: false });
      } catch (e) {
        fail("bBadValue", { name: "yaml", detail: clip(e instanceof Error ? e.message.split("\n")[0] : "parse error", 100) });
      }
      const root = isObj(y) && "environment" in y ? (y as Json).environment : y;
      let src: unknown = root;
      if (Array.isArray(root)) {
        const o2: Record<string, unknown> = {};
        for (const it of root) {
          const s = String(it);
          const i = s.indexOf("=");
          o2[i < 0 ? s : s.slice(0, i)] = i < 0 ? "" : s.slice(i + 1);
        }
        src = o2;
      }
      if (!isObj(src)) fail("bNoData", { what: "mapping" });
      const res: [string, string][] = [];
      flatten(src, "", "_", false, res);
      return out(
        `${writeEnv(res.map(([key, value]) => ({ key, value: o.bool("maskSecrets", true) && value && maskVal(key, value) ? "***" : value })))}\n`,
        ".env",
      );
    },
  }),

  ...envMoreTools,
};

function formatFile(o: Opts, t: string) {
  let bl = blocks(t);
  const seen = new Map<string, number>();
  const dedup: typeof bl = [];
  for (const b of bl) {
    const at = seen.get(b.e.key);
    if (at !== undefined) dedup[at] = { comments: dedup[at].comments, e: b.e };
    else {
      seen.set(b.e.key, dedup.length);
      dedup.push(b);
    }
  }
  bl = dedup;
  if (o.bool("sort", false)) bl = [...bl].sort((a, b) => (a.e.key < b.e.key ? -1 : a.e.key > b.e.key ? 1 : 0));
  return out(`${render(bl, o, o.bool("group", true))}\n`, ".env");
}
