/* Shared kit of agent C: option builders, safe quoting, ref/path guards, the destructive-operation block and the tool constructor.
 * Everything here produces text only. Nothing runs Git. */
import { Opts } from "../../shared/opts";
import { LIMITS, fail } from "./errors";
import { defineTool, out, type GitOption, type GitTool, type Pair, type Sample } from "./spec";

export { out, fail, LIMITS };
export { Opts };
export type { GitOption, GitTool, Pair, Sample };

export const invalid = (detail: string): never => fail("cInvalid", { detail });

// ------------------------------------------------------------------------------------------------- option builders
export const tx = (name: string, def: string, en: string, kh: string): GitOption => ({ name, type: "text", default: def, desc: [en, kh] });
export const bo = (name: string, def: boolean, en: string, kh: string): GitOption => ({
  name,
  type: "boolean",
  default: def,
  desc: [en, kh],
});
export const nu = (name: string, def: number, min: number, max: number, en: string, kh: string): GitOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
  desc: [en, kh],
});
export const se = (name: string, values: readonly string[], def: string, en: string, kh: string): GitOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  desc: [en, kh],
});
export const ta = (name: string, en: string, kh: string, def = ""): GitOption => ({ name, type: "textarea", default: def, desc: [en, kh] });
export const inp = (en: string, kh: string): GitOption => ({ name: "input", type: "textarea", required: true, desc: [en, kh] });

/** Frequently repeated options. */
export const O = {
  main: () => tx("main", "main", "Name of the default branch (main, master, trunk).", "ឈ្មោះ branch លំនាំដើម (main, master, trunk)។"),
  remote: () => tx("remote", "origin", "Remote name, for example origin or upstream.", "ឈ្មោះ remote ឧទាហរណ៍ origin ឬ upstream។"),
  shell: () =>
    se(
      "shell",
      ["bash", "powershell"],
      "bash",
      "Shell the commands are quoted for: bash (Linux, macOS, Git Bash, WSL) or PowerShell (Windows).",
      "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់៖ bash (Linux, macOS, Git Bash, WSL) ឬ PowerShell (Windows)។",
    ),
  confirm: () =>
    bo(
      "confirm",
      false,
      "I understand: tick this to emit the destructive form of the command. Without it only the warning, the read-only preview and the backup are shown.",
      "ខ្ញុំយល់ហើយ៖ ធីកដើម្បីបង្កើតទម្រង់ពាក្យបញ្ជាដែលបំផ្លាញទិន្នន័យ។ បើមិនធីក នឹងបង្ហាញតែការព្រមាន ការមើលជាមុន និងការបម្រុងទុកប៉ុណ្ណោះ។",
    ),
  format: () => se("format", ["text", "json"], "text", "Output format: readable text or JSON.", "ទម្រង់លទ្ធផល៖ អត្ថបទអាចអាន ឬ JSON។"),
};

// ------------------------------------------------------------------------------------------------- guards and quoting
/** Rejects NUL, control characters and (unless allowed) newlines in a single-line option value. */
export function clean(value: string, name: string, multiline = false): string {
  const bad = multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/;
  if (bad.test(value)) invalid(`${name} contains a control character or NUL`);
  if (/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(value)) invalid(`${name} contains a lone surrogate`);
  if (value.length > 4096) invalid(`${name} is too long`);
  return value;
}

/** A git ref name that is safe as a command argument (follows the rules of `git check-ref-format`, and never starts with a dash). */
export function refName(value: string, name = "branch"): string {
  const v = clean(value.trim(), name);
  if (!v) invalid(`${name} is empty`);
  if (
    v.startsWith("-") ||
    v.startsWith("/") ||
    v.endsWith("/") ||
    v.endsWith(".") ||
    v.endsWith(".lock") ||
    v === "@" ||
    v.includes("..") ||
    v.includes("//") ||
    v.includes("@{") ||
    !/^[\p{L}\p{N}._/@+=,#%-]+$/u.test(v) ||
    v.split("/").some((p) => p.startsWith(".") || p.endsWith(".lock") || p === "")
  )
    invalid(`${name} "${v.slice(0, 60)}" is not a valid Git ref name`);
  return v;
}

/** A revision expression (sha, tag, HEAD~2, main@{1}, v1.0^{commit}) that cannot be mistaken for an option. */
export function revArg(value: string, name = "revision"): string {
  const v = clean(value.trim(), name);
  if (!v) invalid(`${name} is empty`);
  if (v.startsWith("-") || v.includes("..") || !/^[A-Za-z0-9._/@~^{}+-]+$/.test(v) || v.length > 200)
    invalid(`${name} "${v.slice(0, 60)}" is not a valid revision`);
  return v;
}

/** A path that cannot be mistaken for an option and has no control characters. */
export function pathArg(value: string, name = "path"): string {
  const v = clean(value.trim(), name);
  if (!v) invalid(`${name} is empty`);
  if (v.startsWith("-")) invalid(`${name} must not start with a dash`);
  return v;
}

/** POSIX single quote. */
export const sq = (s: string): string => (/^[A-Za-z0-9_@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);
/** PowerShell single quote. */
export const psq = (s: string): string => (/^[A-Za-z0-9_@%+=:,./\\-]+$/.test(s) ? s : `'${s.replace(/'/g, "''")}'`);
export const q = (shell: string): ((s: string) => string) => (shell === "powershell" ? psq : sq);

/** User supplied command text that goes into a hook or script: single line, and none of the destructive or insecure patterns. */
const UNSAFE_CMD =
  /\brm\s+-[a-z]*r[a-z]*f|\brm\s+-[a-z]*f[a-z]*r|\bgit\s+(?:reset\s+--hard|clean\s+-[a-z]*f|push\b.*--force(?!-with-lease)|push\s+-f\b|filter-branch|filter-repo|reflog\s+expire|gc\s+--prune=now)|\|\s*(?:ba|z)?sh\b|sslVerify\s*=?\s*false|GIT_SSL_NO_VERIFY|mkfs|:\(\)\s*\{|>\s*\/dev\/sd|\bdd\s+if=|\bsudo\b/i;
export function hookCommand(value: string, name: string): string {
  const v = clean(value.trim(), name);
  if (!v) invalid(`${name} is empty`);
  if (UNSAFE_CMD.test(v)) invalid(`${name} contains a destructive or insecure command; hooks must not run those`);
  if (!/^[A-Za-z0-9_./~]/.test(v)) invalid(`${name} must start with a program name`);
  // one simple command (or commands joined by &&): no separators, pipes, redirects, substitution or backslashes
  if (/[;|`<>\\]|\$\(|(?<!&)&(?!&)|&&\s*$|^\s*&&/.test(v))
    invalid(`${name} must be one simple command (use && to chain); ; | \` < > and $( ) are not allowed`);
  return v;
}

/** Splits text into non-empty lines; rejects NUL, lone surrogates, huge lines and too many lines. */
export function lines(text: string, required = true, max = LIMITS.maxItems): string[] {
  if (text.includes("\0")) invalid("the text contains a NUL byte");
  const res: string[] = [];
  for (const raw of text.split(/\r\n|\r|\n/)) {
    if (raw.length > 20_000) fail("cLineTooLong", { max: 20_000 });
    if (!raw.trim()) continue;
    res.push(raw);
    if (res.length > max) fail("cTooMany", { max });
  }
  if (required && res.length === 0) fail("cEmpty");
  return res;
}

/** Every raw line of a text (blank lines kept), with the same safety limits. */
export function rawLines(text: string, max = 100_000): string[] {
  if (text.includes("\0")) invalid("the text contains a NUL byte");
  const all = text.split(/\r\n|\r|\n/);
  if (all.length > max) fail("cTooMany", { max });
  for (const l of all) if (l.length > 20_000) fail("cLineTooLong", { max: 20_000 });
  return all;
}

export const needText = (text: string): string => {
  if (!text.trim()) fail("cEmpty");
  return text;
};

// ------------------------------------------------------------------------------------------------- the destructive block
export interface DestructiveSpec {
  title: string;
  lost: string;
  recover: string;
  preview: readonly string[];
  backup: readonly string[];
  command: readonly string[];
  confirm: boolean;
  comment?: string;
}

/** Warning, read-only preview, backup, and the destructive command only after the explicit confirm option. */
export function destructive(s: DestructiveSpec): string {
  const c = s.comment ?? "#";
  const head = [
    `${c} WARNING: ${s.title}`,
    `${c} What is lost: ${s.lost}`,
    `${c} Recoverable: ${s.recover}`,
    `${c} Nothing below runs by itself. Read each step, run the preview first.`,
    "",
    `${c} STEP 1: read-only preview (changes nothing)`,
    ...s.preview,
    "",
    `${c} STEP 2: backup (run this before the destructive step)`,
    ...s.backup,
    "",
  ];
  if (!s.confirm)
    return [
      ...head,
      `${c} STEP 3: the destructive command is NOT shown yet.`,
      `${c} Tick "I understand" (confirm) after you have run steps 1 and 2 to emit it.`,
    ].join("\n");
  return [...head, `${c} STEP 3: destructive command (you confirmed that you understand the loss above)`, ...s.command].join("\n");
}

// ------------------------------------------------------------------------------------------------- bilingual text templates
export type Kind = "gen" | "analyze" | "ref" | "cmd" | "guard" | "scan";

const HONEST: Pair = [
  "Check the result against your Git version and your host settings before relying on it.",
  "ពិនិត្យលទ្ធផលជាមួយជំនាន់ Git និងការកំណត់របស់ host មុននឹងពឹងផ្អែកលើវា។",
];

function texts(kind: Kind, en: string, kh: string, extra?: Pair): { overview: Pair; use: Pair; limit: Pair } {
  const t: Record<Kind, { overview: Pair; use: Pair; limit: Pair }> = {
    gen: {
      overview: [
        `Generates ${en}. The result is plain text that you review and copy; the tool never runs Git, never reads a repository and never contacts a host.`,
        `បង្កើត ${kh}។ លទ្ធផលជាអត្ថបទធម្មតាដែលអ្នកពិនិត្យ និងចម្លង ឧបករណ៍មិនដំណើរការ Git មិនអាន repository និងមិនទាក់ទងម៉ាស៊ីនបម្រើទេ។`,
      ],
      use: [
        `Use it when you need ${en} and do not want to look up the syntax every time.`,
        `ប្រើនៅពេលអ្នកត្រូវការ ${kh} ហើយមិនចង់ស្វែងរកវាក្យសម្ព័ន្ធរាល់ដង។`,
      ],
      limit: [`Generated text only, nothing is executed. ${HONEST[0]}`, `បង្កើតតែអត្ថបទប៉ុណ្ណោះ គ្មានអ្វីត្រូវបានដំណើរការទេ។ ${HONEST[1]}`],
    },
    cmd: {
      overview: [
        `Builds ${en} for you to review and run in your own terminal. Nothing is executed here and no host is contacted.`,
        `បង្កើត ${kh} ដើម្បីអ្នកពិនិត្យ និងរត់ក្នុង terminal របស់អ្នកផ្ទាល់។ គ្មានអ្វីត្រូវបានដំណើរការនៅទីនេះ ហើយក៏មិនទាក់ទងម៉ាស៊ីនបម្រើដែរ។`,
      ],
      use: [`Use it to get ${en} with safe quoting for your shell.`, `ប្រើដើម្បីទទួលបាន ${kh} ដោយមានសញ្ញាសម្រង់ត្រឹមត្រូវសម្រាប់សែលរបស់អ្នក។`],
      limit: [
        `Commands are text only. Option values are validated and quoted, but you must still read a command before running it. ${HONEST[0]}`,
        `ពាក្យបញ្ជាជាអត្ថបទប៉ុណ្ណោះ។ តម្លៃជម្រើសត្រូវបានផ្ទៀងផ្ទាត់ និងដាក់សញ្ញាសម្រង់ ប៉ុន្តែអ្នកត្រូវអានពាក្យបញ្ជាមុនរត់។ ${HONEST[1]}`,
      ],
    },
    guard: {
      overview: [
        `Plans ${en}. The output starts with a warning, a read-only preview and a backup step; the destructive command is shown only after you tick the confirm option. Nothing is executed here.`,
        `រៀបចំផែនការ ${kh}។ លទ្ធផលចាប់ផ្តើមដោយការព្រមាន ការមើលជាមុនដោយមិនកែប្រែ និងជំហានបម្រុងទុក ហើយពាក្យបញ្ជាបំផ្លាញត្រូវបានបង្ហាញបន្ទាប់ពីអ្នកធីកជម្រើសបញ្ជាក់តែប៉ុណ្ណោះ។ គ្មានអ្វីត្រូវបានដំណើរការនៅទីនេះទេ។`,
      ],
      use: [`Use it before ${en}, so you know what is lost and how to go back.`, `ប្រើវាមុន ${kh} ដើម្បីដឹងថាអ្វីនឹងបាត់បង់ និងរបៀបត្រឡប់ក្រោយ។`],
      limit: [
        `This operation can lose data or rewrite shared history. Run the preview and the backup first, and agree with your team before touching shared branches. ${HONEST[0]}`,
        `ប្រតិបត្តិការនេះអាចបាត់បង់ទិន្នន័យ ឬសរសេរប្រវត្តិដែលចែករំលែកឡើងវិញ។ រត់ការមើលជាមុន និងការបម្រុងទុកជាមុន ហើយព្រមព្រៀងជាមួយក្រុមមុនប៉ះ branch ដែលចែករំលែក។ ${HONEST[1]}`,
      ],
    },
    analyze: {
      overview: [
        `Analyzes ${en} that you paste. All parsing happens in this tab; no repository is read and nothing is uploaded.`,
        `វិភាគ ${kh} ដែលអ្នកបិទភ្ជាប់។ ការវិភាគទាំងអស់ធ្វើក្នុងផ្ទាំងនេះ មិនអាន repository ហើយគ្មានអ្វីត្រូវបានផ្ទុកឡើងទេ។`,
      ],
      use: [
        `Use it to check ${en} quickly before a review, a release or a clean-up.`,
        `ប្រើដើម្បីពិនិត្យ ${kh} យ៉ាងលឿនមុនការត្រួតពិនិត្យ ការចេញផ្សាយ ឬការសម្អាត។`,
      ],
      limit: [
        `The result is based only on the text you paste and on simple rules, so it can miss things and can flag harmless ones. ${HONEST[0]}`,
        `លទ្ធផលផ្អែកតែលើអត្ថបទដែលអ្នកបិទភ្ជាប់ និងច្បាប់សាមញ្ញប៉ុណ្ណោះ ដូច្នេះអាចខកខាន ឬចង្អុលរឿងគ្មានគ្រោះថ្នាក់។ ${HONEST[1]}`,
      ],
    },
    scan: {
      overview: [
        `Scans ${en} for secrets on your device. A found secret is shown only as its type, location and a masked preview, never in full. Nothing is uploaded.`,
        `ស្កេន ${kh} ដើម្បីរកអាថ៌កំបាំងនៅលើឧបករណ៍របស់អ្នក។ អាថ៌កំបាំងដែលរកឃើញត្រូវបានបង្ហាញតែជាប្រភេទ ទីតាំង និងការមើលជាមុនដែលបិទបាំង មិនដែលបង្ហាញពេញលេញទេ។ គ្មានអ្វីត្រូវបានផ្ទុកឡើងទេ។`,
      ],
      use: [
        `Use it on ${en} before you commit, push or share it. If a real secret is found, rotate it first, then clean up.`,
        `ប្រើវាលើ ${kh} មុន commit, push ឬចែករំលែក។ បើរកឃើញអាថ៌កំបាំងពិត សូមប្តូរវា (rotate) ជាមុនសិន បន្ទាប់មកសម្អាត។`,
      ],
      limit: [
        `Secret scanning is heuristic. It uses known token formats and simple patterns, so it misses custom or encoded secrets and flags some harmless text. An empty result never proves that a repository is clean. Run a dedicated scanner such as Gitleaks or TruffleHog over the full history as well.`,
        `ការស្កេនអាថ៌កំបាំងគឺជា heuristic។ វាប្រើទម្រង់ token ដែលស្គាល់ និងលំនាំសាមញ្ញ ដូច្នេះអាចខកខានអាថ៌កំបាំងផ្ទាល់ខ្លួន ឬអ៊ិនកូដ ហើយអាចចង្អុលអត្ថបទគ្មានគ្រោះថ្នាក់។ លទ្ធផលទទេមិនបញ្ជាក់ថា repository ស្អាតទេ។ ត្រូវរត់ឧបករណ៍ស្កេនពិសេសដូចជា Gitleaks ឬ TruffleHog លើប្រវត្តិទាំងមូលផងដែរ។`,
      ],
    },
    ref: {
      overview: [
        `Explains ${en} with a comparison and a worked example. It is a reference that runs in the tab; no repository is touched.`,
        `ពន្យល់ ${kh} ជាមួយតារាងប្រៀបធៀប និងឧទាហរណ៍។ វាជាឯកសារយោងដែលដំណើរការក្នុងផ្ទាំង ហើយមិនប៉ះ repository ទេ។`,
      ],
      use: [
        `Use it to choose between options for ${en} and to see the trade-offs side by side.`,
        `ប្រើដើម្បីជ្រើសរើសរវាងជម្រើសសម្រាប់ ${kh} និងមើលការដោះដូរគ្នា។`,
      ],
      limit: [
        `A summary of common practice, not a rule for every team. Check the official documentation for your Git version and host. ${HONEST[0]}`,
        `សេចក្តីសង្ខេបនៃការអនុវត្តទូទៅ មិនមែនច្បាប់សម្រាប់គ្រប់ក្រុមទេ។ សូមពិនិត្យឯកសារផ្លូវការសម្រាប់ជំនាន់ Git និង host របស់អ្នក។ ${HONEST[1]}`,
      ],
    },
  };
  const r = t[kind];
  if (!extra) return r;
  return { ...r, limit: [`${r.limit[0]} ${extra[0]}`, `${r.limit[1]} ${extra[1]}`] };
}

export interface ToolDef {
  kh: string;
  kind: Kind;
  /** Subject phrase in English and Khmer ("a pre-commit hook script"). */
  subj: Pair;
  extra?: Pair;
  options: readonly GitOption[];
  samples: readonly [Sample, Sample];
  related: readonly string[];
  refs: readonly string[];
  input?: boolean;
  sensitive?: boolean;
  run: (o: Opts, text: string) => ReturnType<GitTool["run"]>;
}

/** One typed tool spec from a compact definition. Text-box tools (input: true) are the analyzers and scanners. */
export function tool(d: ToolDef): GitTool {
  const t = texts(d.kind, d.subj[0], d.subj[1], d.extra);
  return defineTool({
    nameKh: d.kh,
    overview: t.overview,
    use: t.use,
    limit: t.limit,
    options: d.options,
    input: d.input,
    sensitive: d.sensitive,
    samples: d.samples,
    related: d.related,
    refs: d.refs,
    // option defaults are applied here, so a sample that lists only some options behaves like the form with its defaults
    run: (o, text) => {
      const defaults: Record<string, unknown> = {};
      for (const opt of d.options) if (opt.default !== undefined && opt.name !== "input") defaults[opt.name] = opt.default;
      return d.run(
        new Opts({ ...defaults, ...Object.fromEntries(Object.entries(o.raw).filter(([, v]) => v !== undefined && v !== "")) }),
        text,
      );
    },
  });
}

export const title = (s: string, underline = "="): string => `${s}\n${underline.repeat(Math.min(s.length, 72))}`;
export const bullets = (xs: readonly string[]): string => xs.map((x) => `- ${x}`).join("\n");
