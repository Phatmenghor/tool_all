/* Docker Tools: command builder, parser, validator and formatter, plus the generators for run, create, build, buildx, login, logout, context and compose. The generators for the other subcommands are in commands-more.ts. */
import { commandMore } from "./commands-more";
import { comment } from "../core/cmdgen";
import { FLAG_TABLE, parseDockerWords } from "../core/cli-flags";
import { fail } from "../core/errors";
import { commandWords, joinCommand, lines } from "../core/docker-common";
import { limit, mk, O, se, ta, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { CLI, SHELL, RUN_DEF, CREATE_DEF, BUILD_DEF, BUILDX_DEF, base, contextTool, LOGOUT } from "./commands-p1";
import { composeTool, loginTool, describeCommand, validateWords, cmdInput } from "./commands-p2";
export * from "./commands-p1";
export * from "./commands-p2";

export const builderTool = mk({
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker",
  ov: [
    "Builds any docker command from a subcommand, flags (one per line as --flag value) and arguments, checks each flag against the CLI flag table for that subcommand, and prints the quoted command for bash, PowerShell or cmd.",
    "បង្កើតពាក្យបញ្ជា docker ណាមួយពី subcommand ទង់ (មួយក្នុងមួយបន្ទាត់ជា --flag value) និងអាគុយម៉ង់ ពិនិត្យទង់នីមួយៗនឹងតារាងទង់ CLI សម្រាប់ subcommand នោះ ហើយបោះពុម្ពពាក្យបញ្ជាដែលមានសញ្ញាសម្រង់សម្រាប់ bash PowerShell ឬ cmd។",
  ],
  use: [
    "Use it for subcommands that have no dedicated generator, or to assemble a command from flags you already know.",
    "ប្រើសម្រាប់ subcommand ដែលគ្មានកម្មវិធីបង្កើតជាក់លាក់ ឬដើម្បីផ្គុំពាក្យបញ្ជាពីទង់ដែលអ្នកដឹងរួចហើយ។",
  ],
  lim: limit(
    "The flag table covers the common Docker 27 subcommands; an unknown flag is allowed with a warning, not rejected. Nothing is run and values are not checked against your host.",
    "តារាងទង់គ្របដណ្តប់ subcommand ទូទៅរបស់ Docker 27៖ ទង់មិនស្គាល់ត្រូវបានអនុញ្ញាតជាមួយការព្រមាន មិនត្រូវបានបដិសេធទេ។ គ្មានអ្វីត្រូវបានដំណើរការ ហើយតម្លៃមិនត្រូវបានពិនិត្យនឹងម៉ាស៊ីនរបស់អ្នកទេ។",
    ["generated"],
  ),
  input: false,
  opts: [
    O.shell,
    O.multiline,
    se(
      "subcommand",
      Object.keys(FLAG_TABLE).filter((k) => !k.includes("prune")),
      "run",
      "Docker subcommand.",
      "subcommand របស់ Docker។",
    ),
    ta(
      "flags",
      "Flags, one per line, written as --flag value or --flag=value or -d.",
      "ទង់ មួយក្នុងមួយបន្ទាត់ សរសេរជា --flag value ឬ --flag=value ឬ -d។",
    ),
    tx(
      "arguments",
      "nginx:1.27-alpine",
      "Arguments after the flags, separated by spaces (image, container, command...).",
      "អាគុយម៉ង់បន្ទាប់ពីទង់ បំបែកដោយចន្លោះ (រូបភាព container ពាក្យបញ្ជា...)។",
    ),
  ],
  s: [
    { subcommand: "run", flags: "-d\n--name web\n-p 127.0.0.1:8080:80\n--restart unless-stopped", arguments: "nginx:1.27-alpine" },
    { subcommand: "logs", flags: "--follow\n--tail 100", arguments: "web" },
  ],
  rel: ["docker-command-validator", "docker-command-parser", "docker-command-formatter"],
  refs: CLI,
  run: (o) => {
    const shell = o.choice("shell", SHELL, "bash");
    const sub = o.choice("subcommand", Object.keys(FLAG_TABLE) as readonly string[] as readonly [string, ...string[]], "run");
    const fl = lines(o.str("flags", "") ?? "").flatMap((l) => commandWords(l, "bash"));
    const args = commandWords(o.str("arguments", "") ?? "", "bash");
    const w = ["docker", ...sub.split(" "), ...fl, ...args];
    const p = parseDockerWords(w);
    const bad = validateWords(p).filter((x) => x.severity !== "info");
    const notes = bad.map((x) => comment(shell, `${x.severity}: ${x.message}`));
    return out([...notes, joinCommand(w, shell, o.bool("multiline", true))].join("\n"), "docker-command.txt", {
      shell,
      flags: p.flags.length,
    });
  },
});

export const parserTool = mk({
  kh: "កម្មវិធីវិភាគពាក្យបញ្ជា Docker",
  ov: [
    "Splits a docker command line into its subcommand, global flags, flags with values, positional arguments and any sudo or environment prefix. Handles quotes, line continuations, -dit style clusters, --flag=value and the container command after the image. Secret values are masked in the report.",
    "បំបែកបន្ទាត់ពាក្យបញ្ជា docker ទៅជា subcommand ទង់សកល ទង់ជាមួយតម្លៃ អាគុយម៉ង់តាមទីតាំង និងបុព្វបទ sudo ឬបរិស្ថាន។ គ្រប់គ្រងសញ្ញាសម្រង់ ការបន្តបន្ទាត់ ក្រុម -dit --flag=value និងពាក្យបញ្ជា container បន្ទាប់ពីរូបភាព។ តម្លៃសម្ងាត់ត្រូវបានបិទបាំងក្នុងរបាយការណ៍។",
  ],
  use: [
    "Use it to understand a long command from a blog or a colleague before you run it.",
    "ប្រើដើម្បីយល់ពាក្យបញ្ជាវែងពី blog ឬមិត្តរួមការងារមុនអ្នកដំណើរការវា។",
  ],
  lim: limit(
    "Only the first command is parsed; pipes, && chains and shell variables are not expanded. Flags missing from the table are listed as unknown, not rejected.",
    "តែពាក្យបញ្ជាដំបូងប៉ុណ្ណោះត្រូវបានវិភាគ៖ pipe ខ្សែ && និងអថេរសែលមិនត្រូវបានពង្រីកទេ។ ទង់ដែលបាត់ពីតារាងត្រូវបានរាយជាមិនស្គាល់ មិនត្រូវបានបដិសេធទេ។",
    ["static", "secrets"],
  ),
  sensitive: true,
  opts: [O.shell],
  s: [
    {
      input:
        "sudo docker run -dit --name web -p 127.0.0.1:8080:80 -e API_KEY=abc123 --restart=unless-stopped nginx:1.27-alpine nginx -g 'daemon off;'",
      shell: "bash",
    },
    { input: "docker compose -f compose.yaml -p shop up -d --build", shell: "bash" },
  ],
  rel: ["docker-command-validator", "docker-command-formatter", "docker-run-to-docker-compose"],
  refs: CLI,
  run: (o, t) => describeCommand(parseDockerWords(cmdInput(t, o.choice("shell", SHELL, "bash")))),
});

export const validatorTool = mk({
  kh: "កម្មវិធីផ្ទៀងផ្ទាត់ពាក្យបញ្ជា Docker",
  ov: [
    "Checks a docker command for unknown subcommands and flags, missing arguments, invalid image references, conflicting flags (--restart with --rm, --push with --load) and risky options (privileged, host network, docker.sock, secrets on the command line, passwords in docker login).",
    "ពិនិត្យពាក្យបញ្ជា docker សម្រាប់ subcommand និងទង់មិនស្គាល់ អាគុយម៉ង់ដែលបាត់ ឯកសារយោងរូបភាពមិនត្រឹមត្រូវ ទង់ដែលប៉ះទង្គិចគ្នា (--restart ជាមួយ --rm --push ជាមួយ --load) និងជម្រើសគ្រោះថ្នាក់ (privileged បណ្តាញ host docker.sock ព័ត៌មានសម្ងាត់លើបន្ទាត់ពាក្យបញ្ជា ពាក្យសម្ងាត់ក្នុង docker login)។",
  ],
  use: ["Use it before running or committing a command in a script or runbook.", "ប្រើមុនដំណើរការ ឬ commit ពាក្យបញ្ជាក្នុងស្គ្រីប ឬ runbook។"],
  lim: limit(
    "It checks syntax against a flag table and a set of common mistakes. It does not know your Docker version, so a flag added in a newer release is reported as unknown (a warning); it does not contact a daemon.",
    "វាពិនិត្យវាក្យសម្ព័ន្ធនឹងតារាងទង់ និងសំណុំកំហុសទូទៅ។ វាមិនដឹងកំណែ Docker របស់អ្នកទេ ដូច្នេះទង់ដែលបន្ថែមក្នុងកំណែថ្មីជាងត្រូវបានរាយការណ៍ថាមិនស្គាល់ (ការព្រមាន)។ វាមិនទាក់ទង daemon ទេ។",
    ["static", "secrets"],
  ),
  sensitive: true,
  opts: [O.shell],
  s: [
    {
      input: "docker run -d --restart=always --rm -v /var/run/docker.sock:/var/run/docker.sock -e DB_PASSWORD=hunter2 -p 8080:80 nginx",
      shell: "bash",
    },
    { input: "docker login registry.example.com --username ci --password-stdin", shell: "bash" },
  ],
  rel: ["docker-command-parser", "docker-command-formatter"],
  refs: ["engine-security", ...CLI],
  run: (o, t) => {
    const p = parseDockerWords(cmdInput(t, o.choice("shell", SHELL, "bash")));
    const findings = validateWords(p);
    return {
      valid: !findings.some((x) => x.severity === "error"),
      errors: findings.filter((x) => x.severity === "error").length,
      warnings: findings.filter((x) => x.severity === "warning").length,
      findings,
    };
  },
});

export const FLAG_LONG = (sub: string): Map<string, string> =>
  new Map((FLAG_TABLE[sub] ?? []).filter((f) => f.short).map((f) => [f.short as string, f.long]));
export const formatterTool = mk({
  kh: "កម្មវិធីរៀបចំទម្រង់ពាក្យបញ្ជា Docker",
  ov: [
    "Rewrites a docker command in a consistent layout: one flag per line with continuations, short flags expanded to long ones (optional), and quoting adapted to bash, PowerShell or cmd. The meaning of the command is not changed.",
    "សរសេរពាក្យបញ្ជា docker ឡើងវិញក្នុងប្លង់ស្របគ្នា៖ ទង់មួយក្នុងមួយបន្ទាត់ជាមួយការបន្ត ពង្រីកទង់ខ្លីទៅជាវែង (ជាជម្រើស) និងសញ្ញាសម្រង់សមស្របនឹង bash PowerShell ឬ cmd។ អត្ថន័យនៃពាក្យបញ្ជាមិនត្រូវបានផ្លាស់ប្តូរទេ។",
  ],
  use: [
    "Use it to make commands readable in a README or to move one between shells.",
    "ប្រើដើម្បីធ្វើឲ្យពាក្យបញ្ជាអានបានក្នុង README ឬផ្លាស់ទីវារវាងសែល។",
  ],
  lim: limit(
    "Only a single command is formatted; a pipe or && chain is refused. Unknown flags are kept as they are. Secret values are kept in the output exactly as you typed them, so check before sharing it.",
    "មានតែពាក្យបញ្ជាតែមួយប៉ុណ្ណោះត្រូវបានរៀបចំ៖ ខ្សែ pipe ឬ && ត្រូវបានបដិសេធ។ ទង់មិនស្គាល់ត្រូវបានរក្សាដូចដើម។ តម្លៃសម្ងាត់ត្រូវបានរក្សាក្នុងលទ្ធផលដូចអ្វីដែលអ្នកវាយ ដូច្នេះសូមពិនិត្យមុនចែករំលែក។",
    ["static", "secrets"],
  ),
  sensitive: true,
  opts: [
    O.shell,
    se("toShell", ["same", "bash", "powershell", "cmd"], "same", "Quote the result for another shell.", "ដាក់សញ្ញាសម្រង់លទ្ធផលសម្រាប់សែលផ្សេង។"),
    O.multiline,
    se(
      "flagStyle",
      ["keep", "long"],
      "keep",
      "keep: leave flags as written; long: expand short flags (-p to --publish).",
      "keep៖ ទុកទង់ដូចដែលបានសរសេរ long៖ ពង្រីកទង់ខ្លី (-p ទៅ --publish)។",
    ),
  ],
  s: [
    {
      input: "docker run -d --name web -p 8080:80 -v data:/data --restart unless-stopped nginx:1.27-alpine",
      shell: "bash",
      toShell: "same",
      multiline: true,
      flagStyle: "long",
    },
    { input: "docker exec -it web sh", shell: "bash", toShell: "powershell", multiline: false, flagStyle: "keep" },
  ],
  rel: ["docker-command-parser", "docker-command-validator", "docker-command-to-powershell"],
  refs: CLI,
  run: (o, t) => {
    const from = o.choice("shell", SHELL, "bash");
    const to = o.choice("toShell", ["same", ...SHELL] as const, "same");
    const words = cmdInput(t, from);
    if (words.some((w) => ["|", "&&", "||", ";"].includes(w)))
      fail("badInput", { message: "enter a single docker command (no pipe, && or ;)" });
    const p = parseDockerWords(words);
    let w = words;
    if (o.choice("flagStyle", ["keep", "long"] as const, "keep") === "long") {
      const m = FLAG_LONG(p.sub);
      w = [];
      for (const x of words) w.push(/^-[a-zA-Z]$/.test(x) && m.has(x[1]) ? `--${m.get(x[1])}` : x);
    }
    return out(joinCommand(w, to === "same" ? from : to, o.bool("multiline", true)), "docker-command.txt", { flags: p.flags.length });
  },
});

export const commandTools: Record<string, DockerTool> = {
  "docker-command-builder": builderTool,
  "docker-command-parser": parserTool,
  "docker-command-validator": validatorTool,
  "docker-command-formatter": formatterTool,
  "docker-run-command-generator": base(RUN_DEF),
  "docker-build-command-generator": base(BUILD_DEF),
  "docker-buildx-command-generator": base(BUILDX_DEF),
  "docker-create-command-generator": base(CREATE_DEF),
  "docker-login-command-generator": loginTool,
  "docker-logout-command-generator": base(LOGOUT),
  "docker-context-command-generator": contextTool,
  "docker-compose-command-generator": composeTool,
  ...commandMore,
};
